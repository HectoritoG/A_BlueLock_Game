(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLEntities = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  // Browser-facing simulation classes. Rendering lives in render/entities.js.
  // Audio is injected through runtime.audio and randomness goes through
  // runtime.rng when a deterministic seed is available.
  function createEntityClasses(runtime) {
    const {
      HEROES,
      RIVALS,
      FIELD,
      GOAL_W,
      GOAL_DEPTH,
      PLAYER_R,
      BALL_R,
      AWAKEN_CHARGE_EXTRA_TIME,
      SHOT_CHARGE_TIME,
      SAE_OFF_BALANCE_RANGE,
      SHOT_MIN_POWER,
      PASS_COOLDOWN,
      TACKLE_COOLDOWN,
      POSSESSION_GRACE,
      TURNOVER_GRACE,
      NAGI_GRACE_BONUS,
      DIFFICULTY,
      STORY_DIFFICULTY,
      NARUHAYA_OFFBALL_SPEED,
      MAX_PARTICLES
    } = runtime.constants;
    const {
      dist,
      pointToSegmentDistance,
      lerp,
      clamp,
      angleTo,
      normalize
    } = runtime.math;
    const G = runtime.G;
    const audio = runtime.audio || runtime.SFX;
    const rng = typeof runtime.rng === 'function' ? runtime.rng : () => Math.random();
    // Story chapters force hard rivals even when the menu has another level
    // selected. Everywhere else the menu difficulty still applies.
    const difficulty = () => DIFFICULTY[G.storyMode ? STORY_DIFFICULTY : (G.difficulty || 'normal')];
    const {
      trackShot,
      trackPass,
      trackTackle,
      trackGoal,
      addCombo,
      suppressControlEffects,
      moveToward,
      switchToHumanPlayer,
      spawnParticles,
      triggerGoal,
      grantAwakening,
      updateShotChargeUI,
      showAbilityNotif
    } = runtime.helpers;

    const abilitiesMod = runtime.abilities ||
      (typeof require === 'function' ? require('./abilities/registry.js') : (typeof globalThis !== 'undefined' ? globalThis.BLAbilities : null));
    const abilityRegistry = abilitiesMod.createAbilityRegistry({
      constants: runtime.constants,
      math: runtime.math,
      G,
      audio,
      rng,
      helpers: {
        trackShot,
        trackPass,
        trackTackle,
        trackGoal,
        addCombo,
        suppressControlEffects,
        moveToward,
        switchToHumanPlayer,
        spawnParticles,
        triggerGoal,
        grantAwakening,
        updateShotChargeUI,
        showAbilityNotif
      }
    });

    // The physics was originally written as a multiplier applied once per
    // frame. Converting it to a time based decay keeps the same pace at any
    // simulation rate. The base values are calibrated for 60 Hz.
    const PHYSICS_HZ = 60;
    function frameDamp(base, dt){
      return Math.pow(base, dt * PHYSICS_HZ);
    }

    // Lofted passes arc over defenders. These mirror the fixed 60 Hz gravity
    // and drag in Ball.update so the lane evaluator and the pass launch agree
    // on where the ball will be. Ground and air friction are the pass-state
    // values used by Ball.update.
    const PASS_GROUND_FRICTION = 0.978;
    const PASS_AIR_FRICTION = 0.994;
    const PASS_GRAVITY_STEP = 0.4;
    const LOFT_HEIGHT_FACTOR = PASS_GRAVITY_STEP * 0.5;
    const LOFT_MIN_FRAMES = 18;
    const LOFT_MAX_FRAMES = 38;
    const LOFT_STORY_HIGH_MAX_FRAMES = 52;
    const PASS_LANE_MARGIN = 4;
    const PASS_RECEIVE_MAX_Z = 24;
    const PASS_BOUNCE_RESTITUTION = 0.25;
    const PASS_GROUND_MAX_POWER = 22;
    const PASS_GK_MAX_POWER = 15;
    const PASS_LOFT_MAX_SPEED = 24;
    const PASS_GK_LOFT_MAX_SPEED = 16;
    const PASS_MAX_LEAD_GROUND = 110;
    const PASS_MAX_LEAD_LOFT = 120;
    const PASS_MAX_DURATION_GROUND = 2.8;
    const PASS_MAX_DURATION_LOFT = 3.2;
    const PASS_MAX_DURATION_PERFECT = 4.0;
    const PASS_PERFECT_MIN_SPEED = 9.5;
    function loftTravelFactor(frames){
      return (1 - Math.pow(PASS_AIR_FRICTION, frames)) / (1 - PASS_AIR_FRICTION);
    }
    function clampLeadPoint(baseX, baseY, dx, dy, maxLead){
      const leadLen = Math.hypot(dx, dy);
      if(leadLen > maxLead && leadLen > 0.001){
        const scale = maxLead / leadLen;
        dx *= scale;
        dy *= scale;
      }
      return {
        x: clamp(baseX + dx, FIELD.x + PLAYER_R, FIELD.x + FIELD.w - PLAYER_R),
        y: clamp(baseY + dy, FIELD.y + PLAYER_R, FIELD.y + FIELD.h - PLAYER_R)
      };
    }
    function computePassLaunch(passer, target, power, options){
      const opts = options || {};
      const lofted = opts.passType === 'lofted';
      const d = dist(passer, target);
      const startOffset = PLAYER_R * (passer.size || 1) + BALL_R + 3;
      if(lofted){
        // A loft's height should depend on the distance, not on the passer's
        // power: strong passers hit it harder, not flatter. Keep normal lobs
        // crisp so they clear ground defenders without soaring 200px high; only
        // lift higher in story mode when an aerial specialist is on the pitch.
        const hasStoryAerialOpp = !!(G.storyMode && (G.players || []).some(p =>
          p && p.team !== passer.team && p.stunTimer <= 0 && p.freezeTimer <= 0 &&
          ((p.charKey === 'aryu' && !(p.aryuReachCd > 0)) || (p.rivalKey === 'hayate' && p.interceptActive > 0))
        ));
        const frames = hasStoryAerialOpp
          ? clamp(Math.round(opts.arcFrames || (Math.sqrt(Math.max(d, 1)) * 2.3)), 28, LOFT_STORY_HIGH_MAX_FRAMES)
          : clamp(Math.round(opts.arcFrames || (Math.sqrt(Math.max(d, 1)) * 1.45)), LOFT_MIN_FRAMES, LOFT_MAX_FRAMES);
        const lead = clampLeadPoint(
          target.x,
          target.y,
          (target.vx || 0) * frames * 0.55,
          (target.vy || 0) * frames * 0.55,
          Math.min(d * 0.35, PASS_MAX_LEAD_LOFT)
        );
        const angle = angleTo(passer, lead);
        const travel = Math.max(8, Math.hypot(lead.x - passer.x, lead.y - passer.y) - startOffset);
        const maxLoftSpeed = passer.type === 'goalkeeper' ? PASS_GK_LOFT_MAX_SPEED : PASS_LOFT_MAX_SPEED;
        const speed = Math.min(travel / Math.max(loftTravelFactor(frames), 0.001), maxLoftSpeed);
        return {
          x: passer.x + Math.cos(angle) * startOffset,
          y: passer.y + Math.sin(angle) * startOffset,
          z: 0,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          vz: LOFT_HEIGHT_FACTOR * (frames - 1),
          frames,
          leadX: lead.x,
          leadY: lead.y,
          passType: 'lofted'
        };
      }
      const maxGroundRange = power / (1 - PASS_GROUND_FRICTION);
      let flightTime;
      if(d < maxGroundRange * 0.95){
        flightTime = Math.log(1 - (d * (1 - PASS_GROUND_FRICTION)) / Math.max(power, 0.001)) / Math.log(PASS_GROUND_FRICTION);
      } else {
        flightTime = d / Math.max(power, 1);
      }
      flightTime = clamp(flightTime, 1, 90);
      const lead = clampLeadPoint(
        target.x,
        target.y,
        (target.vx || 0) * flightTime * 0.65,
        (target.vy || 0) * flightTime * 0.65,
        Math.min(d * 0.35, PASS_MAX_LEAD_GROUND)
      );
      const angle = angleTo(passer, lead);
      return {
        x: passer.x + Math.cos(angle) * startOffset,
        y: passer.y + Math.sin(angle) * startOffset,
        z: 0,
        vx: Math.cos(angle) * power,
        vy: Math.sin(angle) * power,
        vz: 0,
        frames: flightTime,
        leadX: lead.x,
        leadY: lead.y,
        passType: 'ground'
      };
    }
    function getPassInterceptProfile(opponent){
      if(!opponent || opponent.stunTimer > 0 || opponent.freezeTimer > 0) return null;
      if(opponent.type === 'goalkeeper'){
        return { reach: PLAYER_R * (opponent.size || 1) + BALL_R + 12, maxZ: 15 };
      }
      let reach = PLAYER_R * (opponent.size || 1) + BALL_R + 3;
      let maxZ = 10;
      // Story-only aerial specialists can pluck passes out of the air. Keep
      // these extra reaches behind G.storyMode so normal matches stay as-is.
      if(G.storyMode){
        if(opponent.charKey === 'aryu' && !(opponent.aryuReachCd > 0)){
          const aryuReach = PLAYER_R * (opponent.size || 1) + BALL_R +
            (opponent.interceptActive > 0 ? (opponent.isAwakened ? 150 : 110) : 55);
          reach = Math.max(reach, aryuReach);
          maxZ = Math.max(maxZ, 70);
        }
        if(opponent.rivalKey === 'hayate' && opponent.interceptActive > 0){
          const hayateReach = PLAYER_R * (opponent.size || 1) + BALL_R + (opponent.isAwakened ? 130 : 85);
          reach = Math.max(reach, hayateReach);
          maxZ = Math.max(maxZ, 60);
        }
      }
      return { reach, maxZ };
    }

class Ball {
  constructor(){
    this.x = FIELD.x + FIELD.w/2; this.y = FIELD.y + FIELD.h/2; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0; this.spin = 0;
    this.state = 'free'; this.owner = null; this.passTarget = null; this.perfectHoming = false; this.uninterceptablePass = false;
    this.passType = 'ground';
    // Naruhaya's phantom pass is only uninterceptable during its first second.
    this.naruhayaPassTimer = 0;
    this.lastShooter = null; this.shotPower = 0; this.rotation = 0;
    this.lastPasser = null; this.lastPassTime = 0;
    // Last player that touched the ball. The AI uses it to know which team
    // should push up and which one should recover when the ball is loose.
    this.lastTouch = null; this.lastTouchTeam = null; this.lastTouchTime = 0;
    this.dribbleOffset = {x:0, y:0}; this.dribblePhase = 0;
    this.nagiAwakened = false; this.isagiAwakened = false;
    this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false; this.massDestructionShot = false;
    this.rinCurved = false; this.rinFarPostY = 0;
    this.planetaryHotline = null;
    this.passAge = 0;
    this.passMinDist = Infinity;
    this._trackedPassTarget = null;
    this.passLandingX = null;
    this.passLandingY = null;
    this.gkPass = false;
  }

  releasePassToFree(){
    this.state = 'free';
    this.spin = 0;
    this.passTarget = null;
    this.perfectHoming = false;
    this.uninterceptablePass = false;
    this.naruhayaPassTimer = 0;
    this.planetaryHotline = null;
    this.passAge = 0;
    this.passMinDist = Infinity;
    this._trackedPassTarget = null;
    this.passLandingX = null;
    this.passLandingY = null;
    this.gkPass = false;
  }

  update(dt){
    if(this.state === 'owned' && this.owner){
      const o = this.owner;
      
      if(o.nagiCharge > 0){
        this.x = o.x; this.y = o.y;
        this.z = lerp(this.z, 45, 0.2);
        this.rotation += 0.3;
        return;
      }

      const ang = o.facingAngle;
      const baseOff = PLAYER_R * o.size * 0.9;
      let offX = Math.cos(ang) * baseOff, offY = Math.sin(ang) * baseOff;
      this.dribblePhase += dt * 8;
      const style = o.heroKey ? HEROES[o.heroKey].dribbleStyle : (o.rivalKey ? RIVALS[o.rivalKey].dribbleStyle : 'normal');
      switch(style){
        case 'zigzag': this.dribbleOffset.x = Math.cos(this.dribblePhase * 1.5) * 9; this.dribbleOffset.y = Math.sin(this.dribblePhase * 2) * 6; break;
        case 'sticky': this.dribbleOffset.x = Math.cos(this.dribblePhase) * 3; this.dribbleOffset.y = Math.sin(this.dribblePhase) * 3; break;
        case 'aggressive': this.dribbleOffset.x = Math.cos(this.dribblePhase * 3) * 12; this.dribbleOffset.y = Math.sin(this.dribblePhase * 3) * 7; break;
        case 'speed': offX *= 1.4; this.dribbleOffset.x = Math.cos(this.dribblePhase * 2) * 5; this.dribbleOffset.y = Math.sin(this.dribblePhase * 2) * 3; break;
        case 'calculated': this.dribbleOffset.x = Math.cos(this.dribblePhase) * 4; this.dribbleOffset.y = Math.sin(this.dribblePhase * 0.8) * 4; break;
        case 'precise': this.dribbleOffset.x = Math.cos(this.dribblePhase) * 3; this.dribbleOffset.y = Math.sin(this.dribblePhase) * 3; break;
        case 'wild': this.dribbleOffset.x = Math.cos(this.dribblePhase * 2.5) * 11; this.dribbleOffset.y = Math.sin(this.dribblePhase * 3) * 7; break;
        case 'defensive': this.dribbleOffset.x = Math.cos(this.dribblePhase * 0.8) * 3; this.dribbleOffset.y = Math.sin(this.dribblePhase * 0.8) * 3; break;
        case 'tactical': this.dribbleOffset.x = Math.cos(this.dribblePhase * 1.2) * 5; this.dribbleOffset.y = Math.sin(this.dribblePhase) * 5; break;
        case 'ninja': this.dribbleOffset.x = Math.cos(this.dribblePhase * 3) * 7; this.dribbleOffset.y = Math.sin(this.dribblePhase * 4) * 5; break;
        default: this.dribbleOffset.x = Math.cos(this.dribblePhase) * 4; this.dribbleOffset.y = Math.sin(this.dribblePhase) * 4;
      }
      const bachiraSombrero = o.charKey === 'bachira' && o.bachiraCombo && o.bachiraComboPhase === 2;
      const saeHeelLift = o.rivalKey === 'sae' && o.saeCombo && o.saeComboPhase === 1;
      const targetX = o.x + offX + this.dribbleOffset.x + (bachiraSombrero ? o.bachiraVisualX : 0) + (saeHeelLift ? o.saeVisualX : 0);
      const targetY = o.y + offY + this.dribbleOffset.y + (bachiraSombrero ? o.bachiraVisualY : 0) + (saeHeelLift ? o.saeVisualY : 0);
      this.x = lerp(this.x, targetX, 0.4); this.y = lerp(this.y, targetY, 0.4);
      if(bachiraSombrero){
        const sombreroT = clamp(o.bachiraComboTimer / 1.0, 0, 1);
        this.z = Math.sin(sombreroT * Math.PI) * 72;
        this.rotation += 0.2;
      } else if(saeHeelLift){
        const heelT = clamp(o.saeComboTimer / 0.8, 0, 1);
        this.z = Math.sin(heelT * Math.PI) * 72;
        this.rotation += 0.2;
      } else {
        this.z = 0;
      }
      const oSpeed = Math.hypot(o.vx, o.vy); this.rotation += oSpeed * 0.08 * dt * 60;
      return;
    }

    const prevX = this.x, prevY = this.y;
    this.x += this.vx * dt * 60; this.y += this.vy * dt * 60; this.z += this.vz * dt * 60;

    if(Math.abs(this.spin) > 0.01 && this.z < 6){
      const speed = Math.hypot(this.vx, this.vy);
      if(speed > 0.5){
        const ang = Math.atan2(this.vy, this.vx); const perp = ang + Math.PI/2;
        this.vx += Math.cos(perp) * this.spin * 0.08 * dt * 60;
        this.vy += Math.sin(perp) * this.spin * 0.08 * dt * 60;
      }
      this.spin *= frameDamp(0.99, dt);
    }
    // Rin curved shot: perfect homing toward far post
    if(this.rinCurved && this.state === 'shot' && this.z < 25 && this.lastShooter){
      const goalX = this.lastShooter.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
      const dToGoalX = Math.abs(this.x - goalX);
      if(dToGoalX > 20){
        const speed = Math.hypot(this.vx, this.vy);
        if(speed > 1){
          const desiredAng = Math.atan2(this.rinFarPostY - this.y, goalX - this.x);
          const curAng = Math.atan2(this.vy, this.vx);
          let angDiff = desiredAng - curAng;
          while(angDiff > Math.PI) angDiff -= Math.PI * 2;
          while(angDiff < -Math.PI) angDiff += Math.PI * 2;
          // Homing gets stronger near the goal for a natural bending effect
          const totalDist = Math.abs(goalX - (this.lastShooter ? this.lastShooter.x : this.x));
          const progress = 1.0 - clamp(dToGoalX / Math.max(totalDist, 1), 0, 1);
          const homingStr = 0.02 + progress * 0.04; // 0.02 at start → 0.06 near goal
          const newAng = curAng + angDiff * homingStr;
          this.vx = Math.cos(newAng) * speed;
          this.vy = Math.sin(newAng) * speed;
        }
      }
    }
    if(this.z > 0) this.vz -= 0.4 * dt * 60;
    if(this.z <= 0){
      this.z = 0;
      if(this.vz < 0){
        const restitution = this.state === 'pass' ? PASS_BOUNCE_RESTITUTION : 0.45;
        this.vz = -this.vz * restitution;
        if(Math.abs(this.vz) < 0.5) this.vz = 0;
      }
    }

    // Ground balls keep a little friction so rebounds still settle, but not so
    // much that passes stop halfway, shots lose their range or a clearance dies
    // in front of the box. Passes grip the least because they must reach the
    // receiver, shots keep more of their punch and free balls roll the longest.
    // These 60 Hz values keep the slower pace the game had on high refresh
    // displays while preserving range.
    const groundFriction = this.state === 'pass' ? 0.978 : (this.state === 'free' ? 0.950 : 0.972);
    const airFriction = this.state === 'free' ? 0.990 : 0.994;
    const friction = frameDamp(this.z > 0.5 ? airFriction : groundFriction, dt);
    this.vx *= friction; this.vy *= friction;
    const speed = Math.hypot(this.vx, this.vy);
    this.rotation += speed * 0.03 * dt * 60;

    if(this.y < FIELD.y + BALL_R){ this.y = FIELD.y + BALL_R; this.vy = Math.abs(this.vy) * 0.6; }
    if(this.y > FIELD.y + FIELD.h - BALL_R){ this.y = FIELD.y + FIELD.h - BALL_R; this.vy = -Math.abs(this.vy) * 0.6; }

    const inGoalZone = this.y > FIELD.y + FIELD.h/2 - GOAL_W/2 && this.y < FIELD.y + FIELD.h/2 + GOAL_W/2;
    if(this.x < FIELD.x + BALL_R){ if(inGoalZone && this.x > FIELD.x - GOAL_DEPTH){} else { this.x = FIELD.x + BALL_R; this.vx = Math.abs(this.vx) * 0.6; if(this.state === 'shot'){ this.state = 'free'; this.spin = 0; this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false; this.massDestructionShot = false; this.rinCurved = false; this.nagiAwakened = false; this.isagiAwakened = false; this.lastShooter = null; this.lastPasser = null; this.lastPassTime = 0; } } }
    if(this.x > FIELD.x + FIELD.w - BALL_R){ if(inGoalZone && this.x < FIELD.x + FIELD.w + GOAL_DEPTH){} else { this.x = FIELD.x + FIELD.w - BALL_R; this.vx = -Math.abs(this.vx) * 0.6; if(this.state === 'shot'){ this.state = 'free'; this.spin = 0; this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false; this.massDestructionShot = false; this.rinCurved = false; this.nagiAwakened = false; this.isagiAwakened = false; this.lastShooter = null; this.lastPasser = null; this.lastPassTime = 0; } } }

    const postPositions = [
      {x: FIELD.x, y: FIELD.y + FIELD.h/2 - GOAL_W/2}, {x: FIELD.x, y: FIELD.y + FIELD.h/2 + GOAL_W/2},
      {x: FIELD.x + FIELD.w, y: FIELD.y + FIELD.h/2 - GOAL_W/2}, {x: FIELD.x + FIELD.w, y: FIELD.y + FIELD.h/2 + GOAL_W/2}
    ];
    for(const pp of postPositions){
      const d = Math.hypot(this.x - pp.x, this.y - pp.y);
      if(d < BALL_R + 5){
        const ang = Math.atan2(this.y - pp.y, this.x - pp.x);
        this.x = pp.x + Math.cos(ang) * (BALL_R + 5); this.y = pp.y + Math.sin(ang) * (BALL_R + 5);
        const dot = this.vx * Math.cos(ang) + this.vy * Math.sin(ang);
        this.vx -= 2 * dot * Math.cos(ang) * 0.7; this.vy -= 2 * dot * Math.sin(ang) * 0.7;
        if(this.state === 'shot' || this.state === 'pass'){
          // A post rebound is a loose ball, not a shot/pass that can keep
          // spinning or bypass the normal loose-ball trapping logic.
          this.releasePassToFree();
          this.shidouShot = false;
          this.shidouGuaranteed = false;
          this.saeGuaranteed = false;
          this.massDestructionShot = false;
          this.rinCurved = false;
          this.nagiAwakened = false;
          this.isagiAwakened = false;
          this.lastShooter = null;
          this.lastPasser = null;
          this.lastPassTime = 0;
        }
        spawnParticles(pp.x, pp.y, '#ffffff', 6);
      }
    }

    this.checkGoal();

    if(speed < 0.05 && this.z === 0){ this.vx = 0; this.vy = 0; this.spin = 0; if(this.state === 'pass' || this.state === 'shot'){ this.releasePassToFree(); } }

    if(this.state === 'pass' && this.naruhayaPassTimer > 0){
      this.naruhayaPassTimer -= dt;
      if(this.naruhayaPassTimer <= 0){
        this.naruhayaPassTimer = 0;
        this.perfectHoming = false;
        this.uninterceptablePass = false;
      }
    }

    if(this.state === 'pass' && this.passTarget){
      if(this._trackedPassTarget !== this.passTarget){
        this._trackedPassTarget = this.passTarget;
        this.passAge = 0;
        this.passMinDist = dist(this, this.passTarget);
      }
      this.passAge += dt;
      const dToTarget = dist(this, this.passTarget);
      if(dToTarget < this.passMinDist) this.passMinDist = dToTarget;

      const receiveRadius = PLAYER_R * this.passTarget.size + BALL_R + 14;
      // Continuous check: a high-power pass can cross the receiver between
      // two frames. Use the swept segment so it still registers as received.
      const targetHit = dToTarget < receiveRadius ||
        pointToSegmentDistance(this.passTarget.x, this.passTarget.y, prevX, prevY, this.x, this.y) < receiveRadius;
      const canClaimHeight = this.z < 12 ||
        (this.z < PASS_RECEIVE_MAX_Z && (this.vz <= 1.2 || this.perfectHoming || this.passType === 'lofted'));
      if(targetHit && canClaimHeight){
        this.beOwnedBy(this.passTarget);
        spawnParticles(this.x, this.y, this.passTarget.team === 'blue' ? '#00d9ff' : '#ff2e63', 8);
        return;
      }

      const maxDuration = this.perfectHoming
        ? PASS_MAX_DURATION_PERFECT
        : (this.passType === 'lofted' ? PASS_MAX_DURATION_LOFT : PASS_MAX_DURATION_GROUND);
      if(this.passAge > maxDuration || (!this.perfectHoming && speed < 0.65 && this.z <= 0.5)){
        this.releasePassToFree();
        return;
      }

      const toX = this.passTarget.x - this.x;
      const toY = this.passTarget.y - this.y;
      const forwardDot = (speed > 0.05 && dToTarget > 0.05)
        ? ((this.vx * toX + this.vy * toY) / (speed * dToTarget))
        : 1;
      const stepScale = Math.min(dt * 60, 1.5);

      if(this.perfectHoming){
        // Damp residual spin as the pass approaches so ability passes like
        // Hiori's Cold Pass lock straight in instead of curving in orbits.
        if(dToTarget < 220 && Math.abs(this.spin) > 0.01){
          this.spin *= frameDamp(0.75, dt);
        }
        if(dToTarget < receiveRadius + 30 && !canClaimHeight){
          const damp = frameDamp(0.82, dt);
          this.vx = this.vx * damp + (toX / Math.max(dToTarget, 1)) * 0.65 * stepScale;
          this.vy = this.vy * damp + (toY / Math.max(dToTarget, 1)) * 0.65 * stepScale;
          this.vz = Math.min(this.vz, -1.8);
        } else if(dToTarget > 8){
          const desiredAng = Math.atan2(toY, toX);
          const curAng = speed > 0.5 ? Math.atan2(this.vy, this.vx) : desiredAng;
          let angDiff = desiredAng - curAng;
          while(angDiff > Math.PI) angDiff -= Math.PI * 2;
          while(angDiff < -Math.PI) angDiff += Math.PI * 2;
          const homingStrength = clamp(0.9 * stepScale, 0, 1);
          const brake = (forwardDot < 0.2 && dToTarget < 140) ? frameDamp(0.88, dt) : 1;
          // Keep a minimum pursuit speed so ability passes (Hiori, Kurona, Ness)
          // still reach a sprinting receiver instead of stalling behind them,
          // while preserving Naruhaya's 1-second phantom pass pacing.
          const minSpeed = this.naruhayaPassTimer > 0 ? 0 : PASS_PERFECT_MIN_SPEED;
          const targetSpeed = Math.max(speed * brake, minSpeed);
          const newAng = curAng + angDiff * homingStrength;
          this.vx = Math.cos(newAng) * targetSpeed;
          this.vy = Math.sin(newAng) * targetSpeed;
        }
      } else {
        // Never release a lofted pass while it is still high in the air; once
        // low, release immediately on overshoot so it never orbits the receiver.
        const highInAir = this.passType === 'lofted' && this.z > PASS_RECEIVE_MAX_Z;
        const passedTarget = !highInAir && (
          (this.passMinDist < 140 && dToTarget > this.passMinDist + 10) ||
          (this.passAge > 0.15 && dToTarget < 220 && forwardDot < 0.3 && this.z <= PASS_RECEIVE_MAX_Z)
        );
        if(passedTarget){
          this.releasePassToFree();
          return;
        }
        const risingLoft = this.passType === 'lofted' && this.z > 18 && this.vz > 0;
        const maxHomingDist = this.gkPass ? 130 : 360;
        if(!risingLoft && dToTarget > 18 && dToTarget < maxHomingDist && forwardDot > 0.6 && speed > 0.5){
          const desiredAng = Math.atan2(toY, toX);
          const curAng = Math.atan2(this.vy, this.vx);
          let angDiff = desiredAng - curAng;
          while(angDiff > Math.PI) angDiff -= Math.PI * 2;
          while(angDiff < -Math.PI) angDiff += Math.PI * 2;
          const finalSnap = !this.gkPass && dToTarget < receiveRadius + 45 && forwardDot > 0.65 && canClaimHeight;
          const baseRate = this.gkPass ? 0.04 : ((dToTarget < 110 && Math.abs(angDiff) < 0.65) ? 0.14 : 0.06);
          const homingRate = finalSnap ? 0.28 : baseRate;
          const maxTurn = (finalSnap ? 0.22 : (this.gkPass ? 0.04 : 0.09)) * stepScale;
          const deltaAng = clamp(angDiff * homingRate * stepScale, -maxTurn, maxTurn);
          const newAng = curAng + deltaAng;
          this.vx = Math.cos(newAng) * speed;
          this.vy = Math.sin(newAng) * speed;
        }
      }
      for(const p of G.players){
        if(this.uninterceptablePass) break;
        if(p.team === this.passTarget.team || p.stunTimer > 0 || p.freezeTimer > 0) continue;
        if(p.type === 'goalkeeper' && p.team !== this.passTarget.team){ const d = dist(this, p); if(d < PLAYER_R + BALL_R + 12 && this.z < 15){ this.beOwnedBy(p); spawnParticles(this.x, this.y, '#ffff00', 10); audio.intercept(); return; } continue; }
        if(this.perfectHoming) continue; // Perfect homing passes cannot be intercepted by field players
        const d = dist(this, p);
        if(d < PLAYER_R * p.size + BALL_R + 3 && this.z < 10){ this.beOwnedBy(p); spawnParticles(this.x, this.y, '#ff8800', 10); audio.intercept(); return; }
      }
    }

    // === INTERCEPTACIÓN DE AIKU ===
    if(this.state === 'shot' && this.z < 25 && !this.shidouGuaranteed && !this.saeGuaranteed){
      for(const p of G.players){
        if(p.rivalKey !== 'aiku' || p.stunTimer > 0) continue;
        if(p.interceptActive > 0){
          const d = dist(this, p);
          // The wall covers a wide area, and even more when he is awakened.
          const reach = PLAYER_R * p.size + BALL_R + (p.isAwakened ? 95 : 65);
          if(d < reach){
            this.vx *= -0.4; this.vy *= 0.3; this.vz = 3;
            this.state = 'free'; this.spin = 0;
            this.shidouShot = false; this.massDestructionShot = false; this.rinCurved = false;
            this.nagiAwakened = false; this.isagiAwakened = false;
            this.lastShooter = null; this.lastPasser = null; this.lastPassTime = 0;
            p.interceptActive = 0;
            spawnParticles(p.x, p.y, '#00ff88', 30);
            G.cameraShake = 6;
            showAbilityNotif('INTERCEPTED!', '#00ff88');
            audio.intercept(); audio.cheer(0.2);
            return;
          }
        }
      }
    }

    // === ARYU: long reach + aerial dominance ===
    // Unlike the normal trap check (z < 15), Aryu can claim balls and shots
    // out of the air. His tall frame makes the reach generous even before he
    // activates Graceful Tackle, which widens it even more.
    if(G.storyMode && (this.state === 'shot' || this.state === 'free' || this.state === 'pass') && this.z < 70 &&
       !this.shidouGuaranteed && !this.saeGuaranteed && !this.uninterceptablePass && !this.perfectHoming){
      for(const p of G.players){
        if(p.charKey !== 'aryu' || p.stunTimer > 0 || p.freezeTimer > 0 || p.aryuReachCd > 0) continue;
        if(this.lastShooter && this.lastShooter.team === p.team) continue; // never stop his own shot
        if(this.state === 'pass' && ((this.passTarget && this.passTarget.team === p.team) ||
           (this.lastPasser && this.lastPasser.team === p.team))) continue;
        const reach = PLAYER_R * p.size + BALL_R + (p.interceptActive > 0 ? (p.isAwakened ? 150 : 110) : 55);
        if(dist(this, p) < reach){
          this.beOwnedBy(p);
          p.aryuMiniDash();
          p.aryuReachCd = 1.5;
          p.interceptActive = 0;
          spawnParticles(p.x, p.y, '#ff66aa', 20);
          G.cameraShake = Math.max(G.cameraShake || 0, 5);
          showAbilityNotif('AERIAL INTERCEPT!', '#ff66aa');
          audio.intercept();
          return;
        }
      }
    }

    // === HAYATE: Read Intercept (U20 chapter) ===
    // While his read window is open he steps into passes and loose balls near
    // him and claims shots aimed at his goal.
    if(G.storyMode && (this.state === 'free' || this.state === 'pass' || this.state === 'shot') && this.z < 60 &&
       !this.shidouGuaranteed && !this.saeGuaranteed && !this.uninterceptablePass && !this.perfectHoming){
      for(const p of G.players){
        if(p.rivalKey !== 'hayate' || p.stunTimer > 0 || p.freezeTimer > 0 || p.interceptActive <= 0) continue;
        if(this.lastShooter && this.lastShooter.team === p.team) continue;
        if(this.lastPasser && this.lastPasser.team === p.team) continue;
        const reach = PLAYER_R * p.size + BALL_R + (p.isAwakened ? 130 : 85);
        if(dist(this, p) < reach){
          this.beOwnedBy(p);
          p.interceptActive = 0;
          spawnParticles(p.x, p.y, '#88d8b0', 22);
          G.cameraShake = Math.max(G.cameraShake || 0, 4);
          showAbilityNotif(p.isAwakened ? 'TOTAL READ!' : 'READ INTERCEPT!', '#88d8b0');
          audio.intercept();
          return;
        }
      }
    }

    if((this.state === 'free' || this.state === 'shot') && this.z < 15){
      // Guaranteed shots cannot be intercepted by field players
      if((this.shidouGuaranteed || this.saeGuaranteed) && this.state === 'shot') { /* skip interception */ }
      else {
        const interceptSpeed = this.state === 'free' ? 7.0 : 10.0;
        for(const p of G.players){
          if(p.stunTimer > 0 || p.freezeTimer > 0 || (p.nagiCharge > 0 && p.team !== this.team)) continue;
          const d = dist(this, p);
          let controlRange = PLAYER_R * p.size + BALL_R + 4;
          if(p.charKey === 'nagi') controlRange += 10;
          if(p.rivalKey === 'sae') controlRange += 5;
          if(d >= controlRange) continue;
          let canControl = speed < interceptSpeed;
          if(!canControl && this.state === 'free' && speed < 30){
            // Fast loose balls can still be trapped. Better ball control and
            // lower speed increase the chance, so clearances do not roll past
            // every NPC until they stop.
            const trapChance = clamp(0.65 - speed * 0.02 + p.ballControl * 0.08, 0.05, 0.85);
            canControl = rng() < trapChance;
          }
          if(canControl){
            this.beOwnedBy(p);
            spawnParticles(this.x, this.y, p.team === 'blue' ? '#00d9ff' : '#ff2e63', 6);
            break;
          }
        }
      }
    }

    if(speed > 3 && this.state !== 'owned' && G.trails.length < 80){ G.trails.push({x:this.x, y:this.y, z:this.z, life:0.3, maxLife:0.3, color:this.massDestructionShot ? '#2dd4a8' : (this.perfectHoming ? '#00ced1' : this.state === 'shot' ? '#ffaa00' : '#ffffff')}); }
    if(this.perfectHoming && this.state === 'pass' && rng() < 0.3 && G.particles.length < MAX_PARTICLES){ spawnParticles(this.x, this.y, '#00ced1', 1); }
    // MASS DESTRUCTION: Extra epic particles
    if(this.massDestructionShot && this.state === 'shot' && G.particles.length < MAX_PARTICLES){ spawnParticles(this.x + (rng()-0.5)*20, this.y + (rng()-0.5)*20, rng() < 0.5 ? '#00ffcc' : '#0affce', 1); }
  }

  beOwnedBy(player){
    const prevTeam = this.owner ? this.owner.team : null;
    if(this.lastPasser && this.lastPasser.team !== player.team){ this.lastPasser = null; this.lastPassTime = 0; }
    const prevOwnerKey = prevTeam ? (prevTeam.heroKey || prevTeam.rivalKey || null) : null; const prevNagiCharging = prevTeam && prevTeam.nagiCharge > 0;
    const turnover = !!prevTeam && prevTeam !== player.team;
    this.state = 'owned'; this.owner = player; player.hasBall = true; player.receiveImmunity = (turnover ? TURNOVER_GRACE : POSSESSION_GRACE) + (player.charKey === 'nagi' ? NAGI_GRACE_BONUS : 0); this.vx = 0; this.vy = 0; this.vz = 0; this.spin = 0; this.passType = 'ground'; this.nagiAwakened = false; this.isagiAwakened = false; this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false; this.massDestructionShot = false; this.perfectHoming = false; this.uninterceptablePass = false; this.naruhayaPassTimer = 0; this.passAge = 0; this.passMinDist = Infinity; this._trackedPassTarget = null; this.rinCurved = false; this.rinFarPostY = 0; if(prevTeam && prevTeam !== player.team){ audio.possession(); }
    this.lastTouch = player; this.lastTouchTeam = player.team; this.lastTouchTime = performance.now();
  if(player.charKey === 'isagi' && player.isagiAutoTimer > 0) player.isagiAutoPending = true;
  // KAISER: receiving the ball during Emperor's Route arms an automatic Kaiser Impact.
  if(player.heroKey === 'kaiser' && player.kaiserRouteShotTimer > 0){
    player.kaiserRouteShotTimer = 0;
    player.kaiserRouteTimer = 0;
    player.pendingShot = Math.max(player.pendingShot, 0.16);
    showAbilityNotif(player.isAwakened ? 'KAISER IMPACT ZERO!' : 'KAISER IMPACT!', player.isAwakened ? '#ff00ff' : '#ff4fd8');
    spawnParticles(player.x, player.y, '#ff4fd8', 14);
    spawnParticles(player.x, player.y, '#4fc3f7', 14);
    G.cameraShake = Math.max(G.cameraShake || 0, 4);
  }
  // NAGI: catching the ball during Trap's off-ball dash stuns nearby rivals
  // and fires the normal Trap Shot.
  if(player.charKey === 'nagi' && player.nagiTrapDash > 0){
    player.nagiTrapDash = 0;
    player.nagiOffBallShot = true;
    player.nagiSkullShot = false;
    player.nagiFakeCount = 0;
    player.nagiVolleyLock = 0;
    player.pendingShot = 0;
    // Reuse the Trap charge animation: the ball rises/spins and Nagi braces
    // before the ground-hugging Trap Shot is fired.
    player.nagiCharge = 0.45;
    for(const p of G.players){
      if(p.team === player.team) continue;
      if(p.isControlImmune()) continue;
      if(dist(player, p) < 240){
        p.stunTimer = Math.max(p.stunTimer, 1.5);
        spawnParticles(p.x, p.y, '#b14aed', 10);
      }
    }
    spawnParticles(player.x, player.y, '#b14aed', 24);
    showAbilityNotif('TRAP CATCH!', '#b14aed');
    G.cameraShake = Math.max(G.cameraShake || 0, 6);
  }
  // === RIVAL ON-BALL-DRIBBLE TRIGGER: Sae and Barou auto-use ability when gaining ball ===
  if(player.team === 'red' && player.activeCd <= 0 && !player.isHuman && prevTeam && prevTeam !== player.team){
    if(player.charKey === 'barou'){
      // Barou: Immediately activate zigzag shield charge
      player.useAbility();
    }
    else if(player.rivalKey === 'sae'){
      // Sae: Only auto-start Divine Destruction when the shot can reach the goal.
      const abMult = difficulty().rivalAbility;
      const goalX = player.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
      const dToGoal = Math.abs(player.x - goalX);
      const divineChance = player.isAwakened ? 1.0 : 0.65;
      if(dToGoal < 1200 && rng() < divineChance * abMult){
        player.useAbility();
      }
    }
    else if(player.rivalKey === 'shidou'){
      // Shidou: Use ability aggressively when getting ball
      const abMult = difficulty().rivalAbility;
      const goalX = player.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
      const dToGoal = Math.abs(player.x - goalX);
      if(dToGoal < 600 && rng() < 0.50 * abMult){
        player.useAbility();
      }
    }
  }
  // === LOKI PASSIVE: Auto-dash to rival goal when receiving ball ===
  if(player.rivalKey === 'loki'){
    const goalX = player.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
    const goalAng = angleTo(player, {x: goalX, y: FIELD.y + FIELD.h/2});
    player.vx += Math.cos(goalAng) * 18;
    player.vy += Math.sin(goalAng) * 18;
    player.dashTimer = 2.0;
    spawnParticles(player.x, player.y, '#00e5ff', 15);
  }
  // === NANASE SHIELD PASS: Apply shield to Rin PXG when he receives the ball ===
  if(player.rivalKey === 'rinpxg' && player._nanaseShieldPending){
    player._nanaseShieldPending = false;
    player.shieldTimer = Math.max(player.shieldTimer, 1.0);
    spawnParticles(player.x, player.y, '#88ccaa', 12);
    showAbilityNotif('SHIELD ACTIVE!', '#88ccaa');
  }
  // === KURONA PLANETARY HOTLINE: the receiver dashes and returns the pass ===
  const hotlineStage = this.planetaryHotline;
  if(hotlineStage === 'outbound'){
    this.planetaryHotline = null;
    if(this.lastPasser && this.lastPasser.heroKey === 'kurona' && this.lastPasser.team === player.team && player !== this.lastPasser){
      const returnTarget = this.lastPasser;
      const awakenedHotline = !!(returnTarget.isAwakened && returnTarget.heroKey === 'kurona');
      const attackGoalX = player.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
      const dashAng = angleTo(player, {x: attackGoalX, y: FIELD.y + FIELD.h/2});
      const dashPower = awakenedHotline ? 20 : 12;
      player.vx += Math.cos(dashAng) * dashPower;
      player.vy += Math.sin(dashAng) * dashPower;
      player.dashTimer = Math.max(player.dashTimer, awakenedHotline ? 0.95 : 0.55);
      spawnParticles(player.x, player.y, awakenedHotline ? '#ff00ff' : '#c27890', awakenedHotline ? 30 : 20);
      G.cameraShake = Math.max(G.cameraShake || 0, awakenedHotline ? 6 : 4);
      if(player.hasBall){
        player.doPass(returnTarget, true, { ignoreLane: true });
        if(this.state === 'pass'){
          this.perfectHoming = true;
          this.planetaryHotline = 'return';
          showAbilityNotif(awakenedHotline ? 'APEX HOTLINE RETURN!' : 'HOTLINE RETURN!', awakenedHotline ? '#ff00ff' : '#c27890');
        }
      }
    }
  } else if(hotlineStage === 'return'){
    this.planetaryHotline = null;
  }
  }
  resetForKickoff(cx, cy){
    this.x = cx; this.y = cy; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.state = 'free'; this.owner = null; this.passTarget = null;
    this.perfectHoming = false; this.uninterceptablePass = false; this.naruhayaPassTimer = 0;
    this.lastShooter = null; this.lastPasser = null; this.lastPassTime = 0;
    this.shotPower = 0; this.spin = 0; this.rotation = 0; this.dribblePhase = 0;
    this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false;
    this.massDestructionShot = false; this.nagiAwakened = false; this.isagiAwakened = false;
    this.rinCurved = false; this.rinFarPostY = 0; this.planetaryHotline = null;
    this.passAge = 0; this.passMinDist = Infinity; this._trackedPassTarget = null; this.gkPass = false;
    this.lastTouch = null; this.lastTouchTeam = null; this.lastTouchTime = 0;
  }

  checkGoal(){
    if(G.goalCelebrating) return;
    const goalY1 = FIELD.y + FIELD.h/2 - GOAL_W/2, goalY2 = FIELD.y + FIELD.h/2 + GOAL_W/2;
    if(this.x < FIELD.x - 2 && this.y > goalY1 && this.y < goalY2 && this.z < 50){ trackGoal('red', this.lastShooter, this.lastPasser); triggerGoal('red'); }
    if(this.x > FIELD.x + FIELD.w + 2 && this.y > goalY1 && this.y < goalY2 && this.z < 50){ trackGoal('blue', this.lastShooter, this.lastPasser); triggerGoal('blue'); }
  }

  shoot(shooter, power, angle, height, curve, isAbility){
    this.x = shooter.x + Math.cos(angle) * (PLAYER_R * shooter.size + BALL_R + 3);
    this.y = shooter.y + Math.sin(angle) * (PLAYER_R * shooter.size + BALL_R + 3);
    this.z = shooter.nagiCharge > 0 ? 45 : 0; 
    this.vx = Math.cos(angle) * power; this.vy = Math.sin(angle) * power; this.vz = height;
    this.spin = curve; this.state = 'shot'; this.owner = null; this.passTarget = null; this.passType = 'ground'; this.lastShooter = shooter; this.shotPower = power; this.perfectHoming = false; this.uninterceptablePass = false; this.naruhayaPassTimer = 0; this.planetaryHotline = null;
    this.passAge = 0; this.passMinDist = Infinity; this._trackedPassTarget = null; this.gkPass = false;
    shooter.hasBall = false;
    this.lastTouch = shooter; this.lastTouchTeam = shooter.team; this.lastTouchTime = performance.now();
    spawnParticles(shooter.x, shooter.y, isAbility ? (shooter.heroKey ? HEROES[shooter.heroKey].color : RIVALS[shooter.rivalKey].color) : '#ffaa00', 12);
    G.cameraShake = isAbility ? 8 : 0;
    for(let i=0; i<5; i++){ G.trails.push({x:this.x, y:this.y, z:this.z, life:0.5, maxLife:0.5, color: isAbility ? (shooter.heroKey ? HEROES[shooter.heroKey].color : RIVALS[shooter.rivalKey].color) : '#ffaa00'}); }
    this.nagiAwakened = shooter.isAwakened && shooter.charKey === 'nagi';
    this.isagiAwakened = shooter.isAwakened && shooter.charKey === 'isagi';
    this.shidouShot = shooter.rivalKey === 'shidou' && isAbility;
    if(this.isagiAwakened){
      G.illusions = [
        {x:this.x, y:this.y - 25, vx:this.vx, vy:this.vy, life:1.0},
        {x:this.x, y:this.y + 25, vx:this.vx, vy:this.vy, life:1.0}
      ];
    }
    if(isAbility) audio.shoot(); else audio.kick();
    trackShot(shooter);
    addCombo(shooter.team, 'shot', shooter.x, shooter.y);
  }

  pass(passer, target, power, options){
    const launch = computePassLaunch(passer, target, power, options || {});
    this.x = launch.x; this.y = launch.y; this.z = launch.z;
    this.vx = launch.vx; this.vy = launch.vy; this.vz = launch.vz; this.spin = 0;
    this.gkPass = passer.type === 'goalkeeper';
    if(this.gkPass && target){
      // Goalkeeper clearances/passes are less laser-accurate at longer distance.
      const passDist = dist(passer, target);
      const spread = clamp((passDist - 220) / 900, 0, 1) * 0.14;
      if(spread > 0){
        const jitter = (rng() - 0.5) * 2 * spread;
        const spd = Math.hypot(this.vx, this.vy);
        const ang = Math.atan2(this.vy, this.vx) + jitter;
        this.vx = Math.cos(ang) * spd;
        this.vy = Math.sin(ang) * spd;
      }
    }
    this.passType = launch.passType;
    this.state = 'pass'; this.owner = null; this.passTarget = target; this.uninterceptablePass = false; this.perfectHoming = !!(passer.activeTimer > 0 && passer.heroKey === 'kurona'); this.naruhayaPassTimer = 0; passer.hasBall = false;
    // A pass must start from a clean ball state. Leftover shot flags can make a
    // later Sae pass behave like a shot, bypass interceptions, or spin oddly.
    this.lastShooter = null; this.shotPower = 0;
    this.shidouShot = false; this.shidouGuaranteed = false; this.saeGuaranteed = false; this.massDestructionShot = false;
    this.rinCurved = false; this.rinFarPostY = 0; this.nagiAwakened = false; this.isagiAwakened = false;
    this.planetaryHotline = null;
    this.passAge = 0;
    this._trackedPassTarget = target;
    this.passMinDist = target ? dist(this, target) : Infinity;
    this.passLandingX = launch.leadX;
    this.passLandingY = launch.leadY;
    this.lastPasser = passer; this.lastPassTime = performance.now();
    this.lastTouch = passer; this.lastTouchTeam = passer.team; this.lastTouchTime = performance.now();
    audio.kick();
    trackPass(passer);
    addCombo(passer.team, 'pass', passer.x, passer.y);
  }

}

class Player {
  constructor(x, y, team, type, charKey, role){
    this.x = x; this.y = y; this.vx = 0; this.vy = 0;
    this.team = team; this.type = type;
    this.heroKey = (team === 'blue' && type === 'hero') ? charKey : null;
    this.rivalKey = (team === 'red' && type === 'hero') ? charKey : null;
    this.charKey = charKey; this.role = role;
    this.facingAngle = team === 'blue' ? 0 : Math.PI;
    this.hasBall = false; this.tackleCd = 0; this.passCd = 0; this.activeCd = 0; this.activeTimer = 0; this.stunTimer = 0;
    this.isHuman = false; this.size = 1.0; this.speed = 3.5; this.ballControl = 1.0;
    this.passPower = 1.2; this.passAccuracy = 1.2; this.shotPower = 1.2; this.shotAccuracy = 1.2;
    this.aiState = 'idle'; this.aiTimer = 0; this.aiReactTimer = 0;
    this.awakening = 0; this.isAwakened = false; this.awakeningTimer = 0; this.awakenDuration = 8.0;
    this.tackleActive = 0; 
    this.nagiCharge = 0; 
    this.nagiFakeCount = 0; this.nagiSkullShot = false; this.nagiVolleyLock = 0;
    this.nagiTrapDash = 0; this.nagiOffBallShot = false;
    this.dashTimer = 0; 
    this.slowTimer = 0; 
    this.kuronaSlowTimer = 0;
    this.freezeTimer = 0;
    this.rinChargeDuration = 0.6;
    this.commandRun = 0; 
    this.interceptActive = 0;
    this.aryuReachCd = 0;
    this.invisibleTimer = 0; 
    this.gkRushTimer = 0;
    this.crowDefenseTimer = 0;
    this.burstTimer = 0;
    this.speedBuff = 1;
    this.aiTarget = null; this.tacticalLane = null;
    this.shieldTimer = 0;
    this.barouZigzag = false;
    this.barouZigzagPhase = 0;
    this.bachiraCombo = false; this.bachiraComboPhase = 0; this.bachiraComboTimer = 0; this.bachiraBallImmune = 0; this.bachiraVisualX = 0; this.bachiraVisualY = 0;
    this.saeCombo = false; this.saeComboPhase = 0; this.saeComboTimer = 0; this.saeBallImmune = 0; this.saeVisualX = 0; this.saeVisualY = 0; this.saeFlowTimer = 0;
    this.yukimiyaBobaQueue = 0; this.yukimiyaBobaTimer = 0; this.yukimiyaBobaSide = 1;
    this.yukimiyaControlImmune = 0;
    this.kiyoraSpinTimer = 0; this.kiyoraSpinPassPending = false; this.kiyoraSpinAngle = 0;
    this.receiveImmunity = 0;
    this.pendingShot = 0;
    this.shotCharge = 0; this.shotCharging = false;
    this.isagiAutoTimer = 0; this.isagiAutoPending = false;
    this.kaiserRouteTimer = 0; this.kaiserRouteShotTimer = 0; this.kaiserRoutePhase = 0;
    this.homeY = y;

    const config = this.getConfig();
    if(config){
      this.speed = config.speed; this.ballControl = config.ballControl; this.passPower = config.passPower;
      this.passAccuracy = config.passAccuracy; this.shotPower = config.shotPower; this.shotAccuracy = config.shotAccuracy;
      this.size = config.size; this.charData = config; this.awakenDuration = config.awakenDuration || 8.0;
    }
    if(type === 'goalkeeper'){ this.speed = 3.5; this.size = charKey === 'gagamaru' ? 1.35 : 1.2; this.ballControl = 1.0; }
    else if(type === 'normal'){ this.speed = 3.5 + rng() * 0.4; this.size = 1.0; }
  }

  resetForKickoff(){
    this.vx = 0; this.vy = 0;
    this.facingAngle = this.team === 'blue' ? 0 : Math.PI;
    this.hasBall = false;
    this.tackleCd = 0; this.passCd = 0; this.activeCd = 0; this.activeTimer = 0; this.stunTimer = 0;
    this.tackleActive = 0; this.nagiCharge = 0; this.dashTimer = 0; this.slowTimer = 0; this.kuronaSlowTimer = 0;
    this.freezeTimer = 0; this.rinChargeDuration = 0.6;
    this.nagiFakeCount = 0; this.nagiSkullShot = false; this.nagiVolleyLock = 0;
    this.nagiTrapDash = 0; this.nagiOffBallShot = false;
    this.commandRun = 0; this.interceptActive = 0; this.aryuReachCd = 0; this.invisibleTimer = 0; this.shieldTimer = 0;
    this.pendingShot = 0; this.shotCharge = 0; this.shotCharging = false;
    this.barouZigzag = false; this.barouZigzagPhase = 0;
    this.kaiserRouteTimer = 0; this.kaiserRouteShotTimer = 0; this.kaiserRoutePhase = 0;
    this.isagiAutoTimer = 0; this.isagiAutoPending = false;
    this.aiState = 'idle'; this.aiTimer = 0; this.aiReactTimer = 0; this.aiTarget = null; this.tacticalLane = null;
    this.gkRushTimer = 0; this.crowDefenseTimer = 0; this.burstTimer = 0; this.speedBuff = 1;
    this.bachiraCombo = false; this.bachiraComboPhase = 0; this.bachiraComboTimer = 0; this.bachiraBallImmune = 0;
    this.yukimiyaBobaQueue = 0; this.yukimiyaBobaTimer = 0; this.yukimiyaBobaSide = 1;
    this.yukimiyaControlImmune = 0;
    this.kiyoraSpinTimer = 0; this.kiyoraSpinPassPending = false; this.kiyoraSpinAngle = 0;
    this.receiveImmunity = 0;
    this.bachiraVisualX = 0; this.bachiraVisualY = 0;
    this.saeCombo = false; this.saeComboPhase = 0; this.saeComboTimer = 0; this.saeBallImmune = 0;
    this.saeVisualX = 0; this.saeVisualY = 0; this.saeFlowTimer = 0;
    this._nanaseShieldPending = false;
    // The awakening charge persists between goals; only the active awaken state ends.
    this.isAwakened = false; this.awakeningTimer = 0;
    this.homeY = this.y;
  }

  getConfig(){ if(this.heroKey && HEROES[this.heroKey]) return HEROES[this.heroKey]; if(this.rivalKey && RIVALS[this.rivalKey]) return RIVALS[this.rivalKey]; return null; }
  getName(){ if(this.heroKey) return HEROES[this.heroKey].name; if(this.rivalKey) return RIVALS[this.rivalKey].name; if(this.type === 'goalkeeper') return this.charKey === 'gagamaru' ? 'GAGAMARU' : (this.gkName || 'GK'); return 'PLAYER'; }
  getColor(){ if(this.heroKey) return HEROES[this.heroKey].color; if(this.rivalKey) return RIVALS[this.rivalKey].color; return this.team === 'blue' ? '#0088cc' : '#cc2244'; }
  getNum(){ if(this.heroKey) return HEROES[this.heroKey].num; if(this.rivalKey) return RIVALS[this.rivalKey].num; if(this.type === 'goalkeeper') return 'GK'; return this.team === 'blue' ? 'B' : 'R'; }

  update(dt){
    // Naruhaya is a phantom off the ball: he runs faster until he takes control
    // of it. Set the speed absolutely every frame so it never compounds.
    if(G.storyMode && this.charKey === 'naruhaya' && this.charData){
      this.speed = this.charData.speed * (this.hasBall ? 1 : NARUHAYA_OFFBALL_SPEED);
    }
    if(this.tackleCd > 0) this.tackleCd -= dt * (this.isAwakened && (this.charKey === 'isagi' || this.heroKey === 'hiori' || this.heroKey === 'kurona') ? 1.4 : 1.0);
    if(this.activeCd > 0) this.activeCd -= dt;
    if(this.activeTimer > 0) this.activeTimer -= dt;
    if(this.kiyoraSpinTimer > 0){
      this.kiyoraSpinTimer -= dt;
      this.kiyoraSpinAngle += dt * 14;
      this.facingAngle = this.kiyoraSpinAngle % (Math.PI * 2);
      this.vx = 0; this.vy = 0;
      if(rng() < 0.35) spawnParticles(this.x + (rng()-0.5)*36, this.y + (rng()-0.5)*36, this.isAwakened ? '#ff00ff' : '#00e5a0', 1);
      if(this.kiyoraSpinTimer <= 0){
        this.kiyoraSpinTimer = 0;
        if(this.kiyoraSpinPassPending){
          this.kiyoraSpinPassPending = false;
          if(this.hasBall){
            const target = this.findKiyoraPassTarget();
            if(target) this.doPass(target, true);
          }
        }
      }
    }
    if(this.yukimiyaControlImmune > 0) this.yukimiyaControlImmune -= dt;
    suppressControlEffects(this);
    if(this.isagiAutoTimer > 0){
      this.isagiAutoTimer -= dt;
      if(this.isagiAutoPending && this.hasBall && this.stunTimer <= 0 && this.nagiCharge <= 0){
        this.isagiAutoPending = false;
        this.isagiAutoTimer = 0;
        this.doShoot(true);
      }
      if(this.isagiAutoTimer <= 0){
        this.isagiAutoTimer = 0;
        this.isagiAutoPending = false;
      }
    }
    if(this.isControlImmune()){
      // Bachira's dribble combo is uninterruptible: clear any control effect
      // that slipped through before it can slow him down.
      this.stunTimer = 0;
      this.freezeTimer = 0;
      this.slowTimer = 0;
      this.kuronaSlowTimer = 0;
    }
    if(this.stunTimer > 0){ this.stunTimer -= dt; this.vx *= 0.5; this.vy *= 0.5; }
    if(this.tackleActive > 0) this.tackleActive -= dt;
    if(this.dashTimer > 0) this.dashTimer -= dt;
    if(this.slowTimer > 0) this.slowTimer -= dt;
    if(this.kuronaSlowTimer > 0) this.kuronaSlowTimer -= dt;
    if(this.freezeTimer > 0){
      this.freezeTimer -= dt;
      // Time-freeze: nearly stop any velocity the AI or player just added.
      this.vx *= 0.05; this.vy *= 0.05;
    }
    // NAGI OFF-BALL TRAP: home toward the ball and catch it if possible.
    if(this.nagiTrapDash > 0){
      this.nagiTrapDash = Math.max(0, this.nagiTrapDash - dt);
      if(!this.hasBall && this.stunTimer <= 0 && this.freezeTimer <= 0){
        const ballAng = angleTo(this, G.ball);
        const dashSpeed = this.isAwakened ? 24 : 22;
        this.vx = lerp(this.vx, Math.cos(ballAng) * dashSpeed, 0.35);
        this.vy = lerp(this.vy, Math.sin(ballAng) * dashSpeed, 0.35);
        this.facingAngle = ballAng;
        if(rng() < 0.6) spawnParticles(this.x + (rng()-0.5)*18, this.y + (rng()-0.5)*18, '#b14aed', 1);
        const canCatch = !G.ball.uninterceptablePass && !G.ball.perfectHoming && G.ball.state !== 'owned' && (G.ball.state !== 'shot' || Math.hypot(G.ball.vx, G.ball.vy) < 12);
        if(canCatch && G.ball.z < 15 && dist(this, G.ball) < PLAYER_R * this.size + BALL_R + 10){
          G.ball.beOwnedBy(this);
        }
      }
    }
    if(this.nagiVolleyLock > 0) this.nagiVolleyLock = Math.max(0, this.nagiVolleyLock - dt);
    if(this.commandRun > 0) this.commandRun -= dt;
    if(this.interceptActive > 0) this.interceptActive -= dt;
    if(this.aryuReachCd > 0) this.aryuReachCd -= dt;
    if(this.invisibleTimer > 0) this.invisibleTimer -= dt;
    if(this.gkRushTimer > 0) this.gkRushTimer -= dt;
    if(this.shieldTimer > 0) this.shieldTimer -= dt;
    if(this.bachiraBallImmune > 0) this.bachiraBallImmune -= dt;
    if(this.saeBallImmune > 0) this.saeBallImmune -= dt;
    if(this.saeFlowTimer > 0) this.saeFlowTimer -= dt;
    if(this.receiveImmunity > 0) this.receiveImmunity -= dt;
    if(this.passCd > 0){ this.passCd = Math.max(0, this.passCd - dt); }
    if(this.shotCharging){
      if(!this.hasBall || this.stunTimer > 0 || this.freezeTimer > 0 || this.kiyoraSpinTimer > 0 || this.nagiCharge > 0 || this.pendingShot > 0 || this.isagiAutoPending){
        this.cancelShotCharge();
      } else {
        this.shotCharge = Math.min(1, this.shotCharge + dt / SHOT_CHARGE_TIME);
      }
    }
    if(this.pendingShot > 0){
      this.pendingShot -= dt;
      if(this.pendingShot <= 0){
        this.pendingShot = 0;
        if(this.hasBall) this.doShoot(true);
        else if(this.charKey === 'nagi'){ this.nagiFakeCount = 0; this.nagiSkullShot = false; this.nagiOffBallShot = false; }
      }
    }
    if(this.kaiserRouteTimer > 0){
      this.kaiserRouteTimer -= dt;
      if(this.kaiserRouteTimer < 0) this.kaiserRouteTimer = 0;
    }
    if(this.kaiserRouteShotTimer > 0){
      this.kaiserRouteShotTimer -= dt;
      if(this.kaiserRouteShotTimer < 0) this.kaiserRouteShotTimer = 0;
    }

    // === CROW DEFENSE (Karasu) ===
    // A short speed boost plus a steal when he touches the rival carrier.
    if(this.crowDefenseTimer > 0){
      this.crowDefenseTimer -= dt;
      if(this.crowDefenseTimer <= 0){ this.crowDefenseTimer = 0; if(this.burstTimer <= 0) this.speedBuff = 1; }
    }
    if(this.burstTimer > 0){
      this.burstTimer -= dt;
      if(this.burstTimer <= 0){ this.burstTimer = 0; if(this.crowDefenseTimer <= 0) this.speedBuff = 1; }
    }
    if(this.crowDefenseTimer > 0 && !this.hasBall && this.stunTimer <= 0 && this.freezeTimer <= 0){
      const owner = G.ball.owner;
      if(owner && owner.team !== this.team && !owner.isControlImmune()){
        const d = dist(this, owner);
        if(d < PLAYER_R * (this.size + owner.size) + 18){
          const blocked = owner.activeTimer > 0 || owner.isDispossessImmune();
          if(!blocked){
            owner.hasBall = false;
            G.ball.beOwnedBy(this);
            spawnParticles(this.x, this.y, '#b14aed', 22);
            spawnParticles(owner.x, owner.y, '#ff4fd8', 14);
            audio.tackle();
            // Look for a forward to start the counter attack.
            const forwards = G.players.filter(p => p.team === this.team && p !== this && p.type !== 'goalkeeper' && p.role === 'FWD');
            let best = null;
            for(const f of forwards){
              const adv = this.team === 'red' ? -f.x : f.x;
              const bestAdv = best ? (this.team === 'red' ? -best.x : best.x) : -Infinity;
              if(adv > bestAdv) best = f;
            }
            if(best) this.doPass(best, true);
          }
        }
      }
    }

    if(this.nagiCharge > 0){
      // Check if any opponent is trying to steal — trigger fake volley feint
      let feintTriggered = false;
      if(this.charKey === 'nagi' && !this.nagiOffBallShot){
        for(const opp of G.players){
          if(opp.team === this.team) continue;
          const d = dist(this, opp);
          if(d < PLAYER_R * (this.size + opp.size) + 25){
            // Opponent too close — cancel shot as fake volley
            feintTriggered = true;
            this.nagiFakeVolley(opp);
            break;
          }
        }
      }
      if(!feintTriggered){
        const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
        const goalAng = angleTo(this, {x:goalX, y:FIELD.y+FIELD.h/2});
        if(this.charKey === 'rin'){
          // RIN: the slow/freeze is applied once when the ability starts.
          this.vx *= 0.8; this.vy *= 0.8;
        } else {
          this.vx *= 0.8; this.vy *= 0.8;
        }
        this.facingAngle = goalAng;
        this.nagiCharge -= dt;
        if(this.nagiCharge <= 0){
          const offBallTrapShot = this.nagiOffBallShot;
          this.doShoot(true);
          G.cameraShake = 10;
          const chargeColor = this.charKey === 'rin' ? (HEROES.rin.color) : (HEROES.nagi.color);
          const particleCount = this.charKey === 'rin' ? 30 : 40;
          spawnParticles(this.x, this.y, chargeColor, particleCount);
          audio.shoot(); audio.cheer(0.15);
          if(offBallTrapShot) showAbilityNotif('TRAP SHOT!', '#b14aed');
        }
      }
    }

    if(this.commandRun > 0){
      // While the command pass is travelling toward Shidou, run to meet it
      // instead of sprinting away and letting the pass die behind him.
      const passToMe = !this.hasBall && G.ball.state === 'pass' && G.ball.passTarget === this;
      const targetX = passToMe ? G.ball.x : (this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w);
      const targetY = passToMe ? G.ball.y : FIELD.y + FIELD.h/2;
      const dir = normalize({x: targetX - this.x, y: targetY - this.y});
      const runAccel = passToMe ? 0.11 : 0.18;
      this.vx += dir.x * this.speed * runAccel;
      this.vy += dir.y * this.speed * runAccel;
      spawnParticles(this.x, this.y, '#ff8c00', 2);
    }

    // BAROU ZIGZAG SHIELD CHARGE
    if(this.barouZigzag && this.activeTimer > 0){
      const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
      const goalY = FIELD.y + FIELD.h/2;
      const toGoal = normalize({x: goalX - this.x, y: goalY - this.y});
      const perpX = -toGoal.y;
      const perpY = toGoal.x;
      if(G.storyMode){
        // Story mode: sharp, angular zigzag. The lateral direction flips at
        // fixed intervals (square wave) instead of a smooth sine, so the
        // charge traces straight diagonal segments with hard turns (~90°
        // between segments). Velocity is set directly each frame so each
        // segment stays straight, and the forward speed is tuned down so the
        // charge covers about 40% of the old range instead of flying across
        // the whole pitch.
        this.barouZigzagPhase += dt;
        const segDuration = this.isAwakened ? 0.18 : 0.22;
        const lateralDir = (Math.floor(this.barouZigzagPhase / segDuration) % 2 === 0) ? 1 : -1;
        const forwardSpeed = this.isAwakened ? 8.2 : 7.0;
        const lateralSpeed = this.isAwakened ? 7.6 : 6.5;
        if(this.stunTimer <= 0 && this.freezeTimer <= 0){
          this.vx = (toGoal.x * forwardSpeed) + (perpX * lateralSpeed * lateralDir);
          this.vy = (toGoal.y * forwardSpeed) + (perpY * lateralSpeed * lateralDir);
        }
      } else {
        // Normal mode keeps the original additive zigzag charge.
        const zigzagFreq = 4.0;
        const zigzagAmp = 6.0;
        const zigzagPhase = performance.now() * 0.008 * zigzagFreq;
        const zigzagOff = Math.sin(zigzagPhase) * zigzagAmp;
        const chargeSpeed = this.speed * 0.4;
        this.vx += (toGoal.x * chargeSpeed) + (perpX * zigzagOff * 0.15);
        this.vy += (toGoal.y * chargeSpeed) + (perpY * zigzagOff * 0.15);
      }
      // Shield visual
      spawnParticles(this.x + (rng()-0.5)*30, this.y + (rng()-0.5)*30, '#ffd700', 1);
      if(this.activeTimer <= 0 || !this.hasBall) this.barouZigzag = false;
    }

    // KAISER: Emperor's Route zigzag dash (off-ball activation)
    if(this.heroKey === 'kaiser' && this.kaiserRouteTimer > 0 && !this.hasBall){
      const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
      const goalY = FIELD.y + FIELD.h/2;
      const routeAng = angleTo(this, {x: goalX, y: goalY});
      const forwardX = Math.cos(routeAng), forwardY = Math.sin(routeAng);
      const perpX = -forwardY, perpY = forwardX;
      this.kaiserRoutePhase += dt;
      const zig = Math.sin(this.kaiserRoutePhase * 27);
      const dashMult = this.isAwakened ? 1.18 : 1.0;
      this.vx += (forwardX * 0.72 + perpX * zig * 0.9) * dashMult;
      this.vy += (forwardY * 0.72 + perpY * zig * 0.9) * dashMult;
      this.facingAngle = Math.atan2(forwardY + perpY * zig * 0.55, forwardX + perpX * zig * 0.55);
      if(rng() < 0.85){
        const routeColor = rng() < 0.5 ? '#ff4fd8' : '#4fc3f7';
        spawnParticles(this.x + (rng()-0.5)*18, this.y + (rng()-0.5)*18, routeColor, 1);
      }
    }

    if(this.isAwakened){
      this.awakeningTimer -= dt;
      if(rng() < 0.5) spawnParticles(this.x, this.y, '#ff00ff', 1);
      if(this.awakeningTimer <= 0){
        this.isAwakened = false;
        if(this.charKey === 'nagi'){ this.nagiFakeCount = 0; this.nagiSkullShot = false; }
        if(this.charKey === 'gagamaru') this.size = 1.5; 
      }
    } else {
      let gainRate = 4.0;
      if(this.hasBall) gainRate = 10.0;
      if(this.type === 'goalkeeper' && G.ball.state === 'shot' && dist(this, G.ball) < 120) gainRate = 25.0;
      if(this.stunTimer > 0) gainRate = 2.0;
      // Keep the same relative charge pace, but make a full bar take 1 extra second.
      gainRate = 100 / (100 / gainRate + AWAKEN_CHARGE_EXTRA_TIME);
      this.awakening = clamp(this.awakening + dt * gainRate, 0, 100);
    }

    this.x += this.vx * dt * 60 * (this.speedBuff || 1); this.y += this.vy * dt * 60 * (this.speedBuff || 1);
    const movementDamping = frameDamp(0.82, dt);
    this.vx *= movementDamping; this.vy *= movementDamping;
    this.x = clamp(this.x, FIELD.x + PLAYER_R, FIELD.x + FIELD.w - PLAYER_R);
    this.y = clamp(this.y, FIELD.y + PLAYER_R, FIELD.y + FIELD.h - PLAYER_R);

    if(this.type === 'goalkeeper'){
      // A keeper that is hunting a loose ball can leave his line a little.
      const rushing = this.gkRushTimer > 0;
      const maxOut = rushing ? 320 : 100;
      const halfWidth = rushing ? GOAL_W/2 + 130 : GOAL_W/2 + 25;
      if(this.team === 'blue'){ this.x = clamp(this.x, FIELD.x + 5, FIELD.x + maxOut); this.y = clamp(this.y, FIELD.y + FIELD.h/2 - halfWidth, FIELD.y + FIELD.h/2 + halfWidth); }
      else { this.x = clamp(this.x, FIELD.x + FIELD.w - maxOut, FIELD.x + FIELD.w - 5); this.y = clamp(this.y, FIELD.y + FIELD.h/2 - halfWidth, FIELD.y + FIELD.h/2 + halfWidth); }
    }

    if(Math.hypot(this.vx, this.vy) > 0.3 && this.nagiCharge <= 0) this.facingAngle = Math.atan2(this.vy, this.vx);
    // === BACHIRA COMBO ANIMATION ===
    this.bachiraVisualX = 0; this.bachiraVisualY = 0;
    if(this.bachiraCombo){
      this.bachiraComboTimer += dt;
      const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
      const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
      if(this.isAwakened){
        // AWAKENED COMBO: Scissors → Elastico → Sombrero
        if(this.bachiraComboPhase === 0){
          // SCISSORS (0 - 1.0s): Side-to-side oscillation
          const t = this.bachiraComboTimer;
          const perpAng = goalAng + Math.PI/2;
          this.bachiraVisualX = Math.sin(t * 16) * 18 * Math.cos(perpAng);
          this.bachiraVisualY = Math.sin(t * 16) * 18 * Math.sin(perpAng);
          // Push nearby opponents
          if(rng() < 0.15){
            for(const p of G.players){
              if(p.team === this.team) continue;
              if(dist(this, p) < 90){
                const ang = angleTo(this, p);
                p.vx += Math.cos(ang) * 6; p.vy += Math.sin(ang) * 6;
                p.stunTimer = Math.max(p.stunTimer, 0.3);
                spawnParticles(p.x, p.y, '#ffd700', 3);
              }
            }
          }
          if(this.bachiraComboTimer >= 1.0){
            this.bachiraComboPhase = 1; this.bachiraComboTimer = 0;
            showAbilityNotif('ELÁSTICA!', '#ff00ff');
            spawnParticles(this.x, this.y, '#ff00ff', 20);
          }
        } else if(this.bachiraComboPhase === 1){
          // ELASTICO (1.0 - 2.0s): Forward-back-forward feint
          const t = this.bachiraComboTimer;
          const fwdAmt = Math.sin(t * 14) * 15;
          this.bachiraVisualX = Math.cos(goalAng) * fwdAmt;
          this.bachiraVisualY = Math.sin(goalAng) * fwdAmt;
          // Bigger push
          if(rng() < 0.2){
            for(const p of G.players){
              if(p.team === this.team) continue;
              if(dist(this, p) < 100){
                const ang = angleTo(this, p);
                p.vx += Math.cos(ang) * 10; p.vy += Math.sin(ang) * 10;
                p.stunTimer = Math.max(p.stunTimer, 0.5);
                spawnParticles(p.x, p.y, '#ff00ff', 5);
              }
            }
          }
          if(this.bachiraComboTimer >= 1.0){
            this.bachiraComboPhase = 2; this.bachiraComboTimer = 0;
            const fwdX = Math.cos(goalAng), fwdY = Math.sin(goalAng);
            this.vx += fwdX * 9; this.vy += fwdY * 9;
            this.dashTimer = Math.max(this.dashTimer, 0.65);
            showAbilityNotif('SOMBRERITO!', '#ffd700');
            spawnParticles(this.x, this.y, '#ffd700', 30);
          }
        } else if(this.bachiraComboPhase === 2){
          // SOMBRERITO (2.0 - 3.0s): lifts the ball and surges forward
          const t = Math.min(1, this.bachiraComboTimer / 1.0);
          const lunge = Math.sin(t * Math.PI) * 42;
          this.bachiraVisualX = Math.cos(goalAng) * lunge;
          this.bachiraVisualY = Math.sin(goalAng) * lunge;
          if(rng() < 0.35){
            for(const p of G.players){
              if(p.team === this.team) continue;
              if(dist(this, p) < 120){
                const ang = angleTo(this, p);
                p.vx += Math.cos(ang) * 14; p.vy += Math.sin(ang) * 14;
                p.stunTimer = Math.max(p.stunTimer, 0.8);
                spawnParticles(p.x, p.y, '#ffd700', 6);
              }
            }
          }
          if(this.hasBall && rng() < 0.35 && G.particles.length < MAX_PARTICLES){
            spawnParticles(G.ball.x, G.ball.y - 30, '#ffd700', 1);
          }
          if(this.bachiraComboTimer >= 1.0){
            this.bachiraCombo = false; this.bachiraBallImmune = 0;
          }
        }
      } else {
        // NORMAL: Just scissors (oscillate side to side for 1.5s)
        if(this.bachiraComboTimer < 1.5){
          const t = this.bachiraComboTimer;
          const perpAng = goalAng + Math.PI/2;
          this.bachiraVisualX = Math.sin(t * 14) * 14 * Math.cos(perpAng);
          this.bachiraVisualY = Math.sin(t * 14) * 14 * Math.sin(perpAng);
          // Push opponents
          if(rng() < 0.12){
            for(const p of G.players){
              if(p.team === this.team) continue;
              if(dist(this, p) < 80){
                const ang = angleTo(this, p);
                p.vx += Math.cos(ang) * 5; p.vy += Math.sin(ang) * 5;
                p.stunTimer = Math.max(p.stunTimer, 0.3);
                spawnParticles(p.x, p.y, '#ffd700', 2);
              }
            }
          }
        } else {
          this.bachiraCombo = false;
        }
      }
    }

    // === SAE: DIVINE DESTRUCTION COMBO (Scissors → Heel Lift → Elastica → Shot) ===
    this.saeVisualX = 0; this.saeVisualY = 0;
    if(this.saeCombo){
      if(!this.hasBall || this.stunTimer > 0 || this.freezeTimer > 0){
        this.saeCombo = false; this.saeBallImmune = 0;
      } else {
        this.saeComboTimer += dt;
        const saeGoalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
        const saeGoalY = FIELD.y + FIELD.h / 2;
        const saeGoalAng = angleTo(this, { x: saeGoalX, y: saeGoalY });
        const saePerpAng = saeGoalAng + Math.PI / 2;
        const saePush = (radius, force, stun) => {
          for(const p of G.players){
            if(p.team === this.team) continue;
            if(p.isControlImmune()) continue;
            if(dist(this, p) < radius){
              const ang = angleTo(this, p);
              p.vx += Math.cos(ang) * force;
              p.vy += Math.sin(ang) * force;
              p.stunTimer = Math.max(p.stunTimer, stun);
              spawnParticles(p.x, p.y, '#ff8c00', 5);
            }
          }
        };
        if(this.saeComboPhase === 0){
          // TIJERAS (0 - 0.8s): side-to-side scissors.
          const t = this.saeComboTimer;
          this.saeVisualX = Math.sin(t * 18) * 18 * Math.cos(saePerpAng);
          this.saeVisualY = Math.sin(t * 18) * 18 * Math.sin(saePerpAng);
          if(rng() < 0.18) saePush(95, 7, 0.35);
          if(this.saeComboTimer >= 0.8){
            this.saeComboPhase = 1; this.saeComboTimer = 0;
            showAbilityNotif('HEEL LIFT!', '#ff8c00');
            spawnParticles(this.x, this.y, '#ff8c00', 20);
          }
        } else if(this.saeComboPhase === 1){
          // SOMBRERITO / HEEL LIFT (0.8 - 1.6s): lift the ball and surge forward.
          const t = Math.min(1, this.saeComboTimer / 0.8);
          const lunge = Math.sin(t * Math.PI) * 42;
          this.saeVisualX = Math.cos(saeGoalAng) * lunge;
          this.saeVisualY = Math.sin(saeGoalAng) * lunge;
          if(rng() < 0.28) saePush(115, 10, 0.55);
          if(this.saeComboTimer >= 0.8){
            this.saeComboPhase = 2; this.saeComboTimer = 0;
            this.vx += Math.cos(saeGoalAng) * 8;
            this.vy += Math.sin(saeGoalAng) * 8;
            this.dashTimer = Math.max(this.dashTimer, 0.7);
            showAbilityNotif('ELÁSTICA!', '#ff8c00');
            spawnParticles(this.x, this.y, '#ff8c00', 26);
          }
        } else if(this.saeComboPhase === 2){
          // ELÁSTICA (1.6 - 2.4s): forward-back-forward feint, then shoot.
          const t = this.saeComboTimer;
          const feint = Math.sin(t * 16) * 16;
          this.saeVisualX = Math.cos(saeGoalAng) * feint;
          this.saeVisualY = Math.sin(saeGoalAng) * feint;
          if(rng() < 0.22) saePush(105, 8, 0.45);
          if(this.saeComboTimer >= 0.8){
            this.saeCombo = false; this.saeBallImmune = 0;
            const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
            let aimY = saeGoalY;
            if(gk) aimY = gk.y < saeGoalY ? saeGoalY + GOAL_W / 2 - 30 : saeGoalY - GOAL_W / 2 + 30;
            const shotAng = angleTo(this, { x: saeGoalX, y: aimY });
            G.ball.shoot(this, 34, shotAng, 2, 1.5, true);
            G.ball.saeGuaranteed = true;
            G.cameraShake = 16;
            spawnParticles(this.x, this.y, '#ff8c00', 45);
            showAbilityNotif('DIVINE DESTRUCTION!', '#ff8c00');
            audio.shoot(); audio.cheer(0.35);
          }
        }
      }
    }

    // === YUKIMIYA: three sequential La Boba feints on awakening ===
    if(this.yukimiyaBobaQueue > 0){
      if(!this.isAwakened){
        this.yukimiyaBobaQueue = 0;
        this.yukimiyaBobaTimer = 0;
      } else {
        this.yukimiyaBobaTimer -= dt;
        while(this.yukimiyaBobaQueue > 0 && this.yukimiyaBobaTimer <= 0){
          this.yukimiyaBobaQueue--;
          this.yukimiyaBobaTimer += 0.5;
          this.spawnYukimiyaBoba();
        }
      }
    }

    if(this.tackleActive > 0){
      spawnParticles(this.x, this.y, '#ff8c00', 2);
      for(const opp of G.players){
        if(opp.team === this.team || !opp.hasBall) continue;
        if(opp.nagiCharge > 0 && opp.charKey === 'nagi'){
          this.tackleActive = 0;
          opp.nagiFakeVolley(this);
          return;
        }
        if(dist(this, opp) < PLAYER_R * (this.size + opp.size) + 8){
          let chance = 0.85 - opp.ballControl * 0.05;
          if(opp.isDispossessImmune()) chance = 0;
          if(opp.activeTimer > 0 && opp.charKey === 'bachira' && opp.isAwakened) chance = 0;
          if(opp.charKey === 'barou' && opp.activeTimer > 0) chance = 0;
          if(rng() < chance){
            opp.hasBall = false; G.ball.beOwnedBy(this); spawnParticles(this.x, this.y, '#00ff88', 15);
            this.tackleActive = 0; audio.tackle(); trackTackle(this); addCombo(this.team, 'tackle', this.x, this.y); return;
          } else {
            this.stunTimer = 0.5; spawnParticles(this.x, this.y, '#ff4444', 8);
            this.tackleActive = 0; audio.hit(); return;
          }
        }
      }
    }

    // NARUHAYA: while invisible (or inside his active window) he steals the
    // ball instantly on contact with the carrier.
    if(G.storyMode && this.charKey === 'naruhaya' && (this.invisibleTimer > 0 || this.activeTimer > 0) && !this.hasBall){
      for(const opp of G.players){
        if(opp.team === this.team || !opp.hasBall) continue;
        if(opp.isDispossessImmune()) continue;
        if(dist(this, opp) < PLAYER_R * (this.size + opp.size) + 12){
          opp.hasBall = false;
          G.ball.beOwnedBy(this);
          if(this.charData) this.speed = this.charData.speed; // off-ball boost drops immediately
          this.invisibleTimer = 0;
          this.activeTimer = 0;
          spawnParticles(this.x, this.y, '#9ad1d4', 20);
          showAbilityNotif('PHANTOM STEAL!', '#9ad1d4');
          audio.intercept();
          trackTackle(this);
          addCombo(this.team, 'tackle', this.x, this.y);
          return;
        }
      }
    }

    if(this.activeTimer > 0){
      if(this.charKey === 'barou'){
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(p.isControlImmune()) continue;
          const d = dist(this, p);
          if(d < PLAYER_R * this.size + PLAYER_R * p.size + 5){
            const ang = angleTo(this, p); p.vx += Math.cos(ang) * 8; p.vy += Math.sin(ang) * 8;
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 2.0 : 0.5);
          }
        }
      }
      if(this.charKey === 'chigiri' || this.heroKey === 'kurona' || this.rivalKey === 'shidou'){
        for(const opp of G.players){
          if(opp.team === this.team || !opp.hasBall) continue;
          if(opp.isDispossessImmune()) continue;
          if(dist(this, opp) < PLAYER_R * (this.size + opp.size) + 6){ opp.hasBall = false; G.ball.beOwnedBy(this); spawnParticles(this.x, this.y, '#00ff00', 12); break; }
        }
      }
      if(this.rivalKey === 'karasu' || (G.storyMode && this.heroKey === 'karasu')){
        for(const p of G.players){ if(p.team === this.team) continue; if(p.isControlImmune()) continue; if(dist(this, p) < 100){ p.vx *= 0.7; p.vy *= 0.7; } }
      }
    }

    if(this.rivalKey === 'aiku' && this.interceptActive > 0 && G.ball.state === 'shot' && G.ball.z < 25){
      const goingToOurGoal = (this.team === 'red' && G.ball.vx < -1) || (this.team === 'blue' && G.ball.vx > 1);
      if(goingToOurGoal){
        // He moves to the point of the trajectory that is closest to him:
        // that is where the wall stops the ball.
        const len = Math.hypot(G.ball.vx, G.ball.vy);
        if(len > 0.5){
          const nx = G.ball.vx / len, ny = G.ball.vy / len;
          const rx = this.x - G.ball.x, ry = this.y - G.ball.y;
          const along = Math.max(0, rx * nx + ry * ny);
          moveToward(this, G.ball.x + nx * along, G.ball.y + ny * along, 2.0);
        }
      }
    }
    // Aryu reads shots the same way but with his long reach: he steps into
    // the trajectory while his graceful tackle window is open.
    if(G.storyMode && this.charKey === 'aryu' && this.interceptActive > 0 && G.ball.state === 'shot' && G.ball.z < 70){
      const goingToOurGoal = (this.team === 'red' && G.ball.vx < -1) || (this.team === 'blue' && G.ball.vx > 1);
      if(goingToOurGoal){
        const len = Math.hypot(G.ball.vx, G.ball.vy);
        if(len > 0.5){
          const nx = G.ball.vx / len, ny = G.ball.vy / len;
          const rx = this.x - G.ball.x, ry = this.y - G.ball.y;
          const along = Math.max(0, rx * nx + ry * ny);
          moveToward(this, G.ball.x + nx * along, G.ball.y + ny * along, 1.5);
        }
      }
    }
    // HAYATE: while Read Intercept is active he steps toward the predicted
    // ball path so his read window can claim passes, loose balls and shots.
    if(G.storyMode && this.rivalKey === 'hayate' && this.interceptActive > 0 && G.ball.state !== 'owned'){
      moveToward(this, G.ball.x + G.ball.vx * 5, G.ball.y + G.ball.vy * 5, 1.35);
    }
  }

  aryuMiniDash(){
    // Short burst forward right after Aryu claims a ball with his long reach.
    const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
    const ang = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
    const power = this.isAwakened ? 13 : 10;
    this.vx += Math.cos(ang) * power;
    this.vy += Math.sin(ang) * power;
    this.dashTimer = Math.max(this.dashTimer, this.isAwakened ? 0.5 : 0.35);
    spawnParticles(this.x, this.y, '#ff66aa', 10);
  }

  canTackle(){ return this.tackleCd <= 0 && this.stunTimer <= 0 && !this.hasBall && this.tackleActive <= 0; }

  tackle(){
    if(!this.canTackle()) return false;
    this.tackleCd = TACKLE_COOLDOWN;
    this.tackleActive = 0.3;
    
    const dashDir = (Math.hypot(this.vx, this.vy) > 0.1) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
    const dashPower = this.heroKey === 'kurona' ? 22 : 20;
    this.vx += dashDir.x * dashPower;
    this.vy += dashDir.y * dashPower;
    spawnParticles(this.x, this.y, '#ff8c00', 10);
    audio.tackle();
    return true;
  }

  // Trap feint: when a rival tries to steal during Nagi's charge, he dashes away.
  // Awakened chains four fake volleys before queuing the Five Stage Volley.
  nagiFakeVolley(opponent){
    if(this.charKey !== 'nagi') return;
    if(opponent && !opponent.isControlImmune()){
      opponent.stunTimer = Math.max(opponent.stunTimer, 1.6);
      opponent.slowTimer = Math.max(opponent.slowTimer, 2.0);
      spawnParticles(opponent.x, opponent.y, '#00e5ff', 8);
    }
    this.nagiCharge = 0;
    const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    const goalAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2});
    this.vx = Math.cos(goalAng) * 18;
    this.vy = Math.sin(goalAng) * 18;
    this.facingAngle = goalAng;
    if(this.isAwakened){
      this.nagiFakeCount = Math.min(this.nagiFakeCount + 1, 4);
      spawnParticles(this.x, this.y, '#00e5ff', 24);
      showAbilityNotif('FAKE VOLLEY ' + this.nagiFakeCount + '/4', '#00e5ff');
      if(this.nagiFakeCount >= 4){
        this.nagiSkullShot = true;
        this.nagiVolleyLock = 0.35;
        this.pendingShot = 0.22;
        G.cameraShake = Math.max(G.cameraShake, 9);
        spawnParticles(this.x, this.y, '#7ffcff', 20);
      }
    } else {
      spawnParticles(this.x, this.y, '#b14aed', 18);
      showAbilityNotif('FAKE VOLLEY!', '#b14aed');
    }
    audio.hit();
  }

  spawnYukimiyaBoba(){
    const config = HEROES.yukimiya;
    const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
    const spread = this.isAwakened ? this.yukimiyaBobaSide * 0.6 : 0;
    const ghostSpeed = this.speed * (this.isAwakened ? 0.65 : 1.2);
    const ghostAng = goalAng + spread;
    // Every boba includes the same sideways dash as the normal ability. The
    // impulse is bigger than a tackle dash so the feint actually covers ground
    // and can escape a press instead of barely nudging him sideways.
    const dashAng = goalAng + (rng() < 0.5 ? Math.PI/2 : -Math.PI/2);
    const dashPower = this.isAwakened ? 28 : 24;
    this.vx += Math.cos(dashAng) * dashPower;
    this.vy += Math.sin(dashAng) * dashPower;
    this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
    this.yukimiyaBobaSide *= -1;
    G.yukimiyaGhosts.push({
      x: this.x, y: this.y,
      vx: Math.cos(ghostAng) * ghostSpeed,
      vy: Math.sin(ghostAng) * ghostSpeed,
      life: 1.2, maxLife: 1.2,
      color: config.color,
      size: this.isAwakened ? this.size : this.size * 1.3
    });
    const stunRadius = this.isAwakened ? 150 : 120;
    const stunDuration = this.isAwakened ? 1.2 : 0.8;
    for(const p of G.players){
      if(p.team === this.team) continue;
      if(p.isControlImmune()) continue;
      if(dist(this, p) < stunRadius){
        p.stunTimer = Math.max(p.stunTimer, stunDuration);
        spawnParticles(p.x, p.y, config.color, 8);
      }
    }
    spawnParticles(this.x, this.y, this.isAwakened ? '#ff00ff' : config.color, this.isAwakened ? 12 : 18);
  }

  isControlImmune(){
    // Only awakened Bachira's combo is control-immune. His base ability just
    // cleanses existing control effects on activation. The dedicated ball
    // immunity timer keeps the combo protected even if awakening expires
    // while the three-part animation is still running.
    return this.charKey === 'bachira' && (this.bachiraBallImmune > 0 || (this.isAwakened && this.bachiraCombo));
  }
  isDispossessImmune(){
    // Single source of truth for "this carrier cannot be tackled/robbed".
    // Every steal path (tackles, dashes, crow defense, copycat, phantom steal)
    // must respect these timers so an invulnerability never leaks through.
    return this.receiveImmunity > 0 || this.shieldTimer > 0 ||
      this.isControlImmune() || this.bachiraBallImmune > 0 || this.saeBallImmune > 0 ||
      (this.nagiCharge > 0 && this.charKey === 'nagi') ||
      (this.nagiCharge > 0 && this.charKey === 'rin' && this.isAwakened);
  }

  useAbility(){
    if(this.activeCd > 0 || !this.charKey) return false;
    if(this.charKey === 'nagi' && this.nagiVolleyLock > 0) return false;
    const config = this.getConfig(); if(!config) return false;
    // Habilidades de disparo/regate necesitan balón; las de movimiento/defensa no.
    const needsBall = ['rin','bachira','hiori','ness','kurona'].includes(this.charKey);
    if(needsBall && !this.hasBall) return false;
    if(this.heroKey === 'kiyora'){
      if(this.hasBall){
        if(!this.findKiyoraPassTarget()){ showAbilityNotif('SIN RECEPTOR', config.color); return false; }
      } else {
        const ballOwner = G.ball.owner;
        const canClear = !!ballOwner && ballOwner.team !== this.team && dist(this, G.ball) < 200;
        if(!canClear){ showAbilityNotif('SIN RIVAL CON BALÓN', config.color); return false; }
      }
    }
    let nessTarget = null;
    if(this.heroKey === 'ness'){
      nessTarget = this.findNessPassTarget();
      if(!nessTarget){ showAbilityNotif('SIN RECEPTOR', config.color); return false; }
    }
    const offBallNagiTrap = this.charKey === 'nagi' && !this.hasBall;
    this.activeTimer = config.activeDuration;
    // Awakened Nagi keeps the on-ball ability ready until the fourth fake volley
    // fires the Five Stage Volley. The off-ball Trap dash is a separate entry,
    // so it does start the cooldown even while awakened.
    this.activeCd = (this.charKey === 'nagi' && this.isAwakened && !offBallNagiTrap) ? 0 : config.activeCooldown;
    const displayActive = (!G.storyMode && config.normalActive) ? config.normalActive : config.active;
    if(this.heroKey !== 'kaiser' && this.rivalKey !== 'sae' && !offBallNagiTrap) showAbilityNotif((this.isAwakened ? 'AWAKENED ' : '') + displayActive, this.isAwakened ? '#ff00ff' : config.color);
    audio.ability();
    
    abilityRegistry.activate(this, config, { nessTarget });
    return true;
  }

  startShotCharge(){
    if(G.replayMode || G.goalCelebrating) return false;
    if(!this.hasBall || this.nagiCharge > 0 || this.pendingShot > 0 || this.isagiAutoPending || this.stunTimer > 0 || this.freezeTimer > 0 || this.kiyoraSpinTimer > 0) return false;
    this.shotCharging = true;
    this.shotCharge = 0;
    updateShotChargeUI();
    return true;
  }

  releaseShotCharge(){
    if(!this.shotCharging) return false;
    const charge = clamp(this.shotCharge, 0, 1);
    this.shotCharging = false;
    this.shotCharge = 0;
    if(this.hasBall) this.doShoot(false, charge);
    updateShotChargeUI();
    return true;
  }

  cancelShotCharge(){
    this.shotCharging = false;
    this.shotCharge = 0;
    updateShotChargeUI();
  }

  doShoot(isAbility = false, charge = 1){
    if(!this.hasBall) return;
    const isNagiSkullShot = this.charKey === 'nagi' && this.isAwakened && this.nagiSkullShot;
    const isNagiOffBallShot = this.charKey === 'nagi' && this.nagiOffBallShot;
    if(this.charKey === 'nagi' && this.isAwakened && !isNagiSkullShot) this.nagiFakeCount = 0;
    const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    const goalY = FIELD.y + FIELD.h/2;
    let angle = angleTo(this, {x:goalX, y:goalY});
    const accuracy = this.shotAccuracy * (isAbility ? 1.5 : 1.0);
    
    // BAROU PASSIVE: Aim far from goalkeeper
    if(this.charKey === 'barou'){
      const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
      if(gk){
        const gkY = gk.y;
        // Aim to the side farthest from the GK
        const farPost = gkY < goalY ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
        const targetAngle = angleTo(this, {x: goalX, y: farPost});
        // Blend between normal aim and far-post aim (stronger when closer)
        const dToGoal = dist(this, {x:goalX, y:goalY});
        const blendFactor = clamp(1.0 - dToGoal / 800, 0.3, 0.9);
        angle = angle * (1 - blendFactor) + targetAngle * blendFactor;
        // Much more power (Center Shot King)
        if(!isAbility) { /* power will be set below with boosted shotPower */ }
      }
    }
    
    if(!isAbility){ const d = dist(this, {x:goalX, y:goalY}); const noise = (1 - clamp(accuracy, 0, 1.5)) * 0.15 * (d / 400); angle += (rng() - 0.5) * noise; }
    let power, height, curve;
    if(isAbility){
      if(this.charKey === 'rin'){
        // Far post based on SHOOTER position (not GK)
        const shooterAboveCenter = this.y < goalY;
        // Far post = the one furthest from the shooter's vertical position
        const farPostY = shooterAboveCenter 
          ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15)  // Shooter above → far post is bottom
          : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15); // Shooter below → far post is top
        const targetAng = angleTo(this, {x: goalX, y: farPostY});
        angle = angle * 0.25 + targetAng * 0.75;
        curve = 0; // No spin — homing handles the curve
        power = this.isAwakened ? 22 : 18;
        height = 2;
      }
      else if(this.charKey === 'nagi'){ 
        if(this.isAwakened && !isNagiOffBallShot){
          if(isNagiSkullShot){
            // FIVE STAGE VOLLEY: seek the corner like the normal trap shot, but keep awakened power
            power = 34; height = 4; curve = 0;
            const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
            if(gk){
              const farPost = gk.y < goalY ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
              const targetAng = angleTo(this, {x: goalX, y: farPost});
              angle = angle * 0.2 + targetAng * 0.8;
            }
            for(let i = 0; i < 25; i++) spawnParticles(this.x, this.y, '#00e5ff', 1);
            G.cameraShake = 8;
          } else {
            // GENIUS TRAP: same power as the normal trap shot, with extreme curve
            power = 24; height = 4;
            const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
            if(gk){ curve = gk.y < FIELD.y + FIELD.h/2 ? 3.0 : -3.0; }
            else { curve = (this.y < FIELD.y + FIELD.h/2) ? 3.0 : -3.0; }
            for(let i = 0; i < 25; i++) spawnParticles(this.x, this.y, '#b14aed', 1);
            G.cameraShake = 6;
          }
        } else {
          // TRAP SHOT: Ground-hugging low shot that slides along the grass
          power = 24; height = 0; curve = 0;
          // Accuracy boost: aim closer to corners
          const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
          if(gk){
            const farPost = gk.y < goalY ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
            const targetAng = angleTo(this, {x: goalX, y: farPost});
            angle = angle * 0.3 + targetAng * 0.7;
          }
        }
      } 
      else if(this.charKey === 'isagi'){ const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper'); if(gk){ const topAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2 - GOAL_W/2 + 20}); const botAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2 + GOAL_W/2 - 20}); angle = Math.abs(topAng - angle) < Math.abs(botAng - angle) ? topAng : botAng; } power = 18; height = 3; curve = 0; }
      else if(this.heroKey === 'kaiser'){
        if(this.isAwakened){
          // AWAKENED: Curved shot toward far post (uses rinCurved homing)
          const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
          if(gk){ const farPost = gk.y < goalY ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15); const targetAng = angleTo(this, {x: goalX, y: farPost}); angle = angle * 0.25 + targetAng * 0.75; }
          power = 23; height = 3; curve = 0.8; G.ball.rinCurved = true; G.ball.rinFarPostY = goalY;
        } else {
          // NORMAL: Super powerful STRAIGHT shot, no curve
          const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
          if(gk){ const farPost = gk.y < goalY ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15); const targetAng = angleTo(this, {x: goalX, y: farPost}); angle = angle * 0.4 + targetAng * 0.6; }
          power = 26; height = 2; curve = 0;
        }
      }
      else if(this.rivalKey === 'shidou'){ 
        power = this.isAwakened ? 36 : 30; 
        height = this.isAwakened ? 5 : 3; 
        curve = this.isAwakened ? 1.2 : 0.5; 
        for(let i = 0; i < 20; i++) spawnParticles(this.x, this.y, '#ff2e63', 1);
      }
      else if(this.rivalKey === 'kunigami'){ power = this.isAwakened ? 31 : 27; height = 0; curve = 0; }
      else if(this.rivalKey === 'rinpxg'){
        // Rin PXG normal active: curved shot like Rin awakened (wider stun area)
        const shooterAboveCenter = this.y < goalY;
        const farPostY = shooterAboveCenter
          ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15)
          : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
        const targetAng = angleTo(this, {x: goalX, y: farPostY});
        angle = angle * 0.2 + targetAng * 0.8;
        power = 21; height = 2; curve = 0;
      }
      else if(G.storyMode && this.rivalKey === 'sendou'){
        // SENDOU: Star Shot — aims for the far corner with high power and curve.
        const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
        let farPostY = this.y < goalY
          ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 18)
          : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 18);
        if(gk && gk.y >= FIELD.y + FIELD.h/2) farPostY = FIELD.y + FIELD.h/2 - GOAL_W/2 + 18;
        else if(gk) farPostY = FIELD.y + FIELD.h/2 + GOAL_W/2 - 18;
        const targetAng = angleTo(this, {x: goalX, y: farPostY});
        angle = angle * 0.15 + targetAng * 0.85;
        power = this.isAwakened ? 30 : 25;
        height = this.isAwakened ? 3 : 2;
        curve = this.isAwakened ? 1.4 : 0.7;
        for(let i = 0; i < 14; i++) spawnParticles(this.x, this.y, '#ffd166', 1);
      }
      else { power = 18; height = 2; curve = 0; }
    } else {
      const chargeAmount = clamp(charge, 0, 1);
      const chargeMult = SHOT_MIN_POWER + (1 - SHOT_MIN_POWER) * chargeAmount;
      // Base shot is much faster now, but the very high shotPower characters
      // (Kunigami, Shidou, Barou...) no longer run away with it: the cap is a
      // touch lower so their normal shot stays strong without feeling broken.
      power = clamp(13 * this.shotPower, 11, 22) * chargeMult;
      height = (rng() < 0.3 ? 3 + rng() * 4 : 1) * (0.45 + 0.55 * chargeAmount);
      curve = (rng() - 0.5) * 0.6 * this.shotAccuracy;
    }
    
    // Skip normal shoot if guaranteed shot is already set (Shidou awaken)
    if(G.ball && G.ball.shidouGuaranteed){
      if(isNagiOffBallShot) this.nagiOffBallShot = false;
      return;
    }
    
    G.ball.shoot(this, power, angle, height, curve, isAbility);
    if(isNagiOffBallShot) this.nagiOffBallShot = false;

    if(isNagiSkullShot){
      this.nagiSkullShot = false;
      this.nagiFakeCount = 0;
      this.pendingShot = 0;
      this.nagiVolleyLock = 0;
      // The Five Stage Volley is the moment the awakened ability finally goes on cooldown.
      this.activeCd = HEROES.nagi.activeCooldown;
      G.nagiSkull = { x: G.ball.x, y: G.ball.y, z: G.ball.z, life: 1.35, maxLife: 1.35 };
      G.cameraShake = Math.max(G.cameraShake, 18);
      spawnParticles(this.x, this.y, '#00e5ff', 40);
      for(let i = 0; i < 10; i++){ G.trails.push({x:G.ball.x, y:G.ball.y, z:G.ball.z, life:0.7, maxLife:0.7, color:'#00e5ff'}); }
      showAbilityNotif('FIVE STAGE VOLLEY', '#00e5ff');
      audio.ability();
    }
    
    // Rin curved shot: set homing target to far post based on shooter position
    if(isAbility && this.charKey === 'rin'){
      const goalYC = FIELD.y + FIELD.h / 2;
      const shooterAboveCenter = this.y < goalYC;
      G.ball.rinCurved = true;
      G.ball.rinFarPostY = shooterAboveCenter
        ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15)
        : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
    }
    // Rin PXG normal active: same homing
    if(isAbility && this.rivalKey === 'rinpxg' && !this.isAwakened){
      const goalYC = FIELD.y + FIELD.h / 2;
      const shooterAboveCenter = this.y < goalYC;
      G.ball.rinCurved = true;
      G.ball.rinFarPostY = shooterAboveCenter
        ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 15)
        : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 15);
    }
  }

  getPassPower(target){
    // Goalkeepers distribute within their half / midfield rather than sniping
    // strikers on the far end of the pitch; field players keep the controlled
    // passing cap so build-up play stays crisp without orbiting.
    const maxPower = this.type === 'goalkeeper' ? 13 : 12;
    const speedCap = this.type === 'goalkeeper' ? PASS_GK_MAX_POWER : PASS_GROUND_MAX_POWER;
    return Math.min(clamp(dist(this, target) * 0.08 + 4, 4, maxPower) * (this.passPower || 1), speedCap);
  }
  analyzePassLane(target, options){
    if(!target) return { blocked: true, passType: 'ground', threat: null };
    const opts = options || {};
    const passType = opts.passType === 'lofted' ? 'lofted' : 'ground';
    const power = opts.power != null ? opts.power : this.getPassPower(target);
    const launch = computePassLaunch(this, target, power, { passType, arcFrames: opts.arcFrames });
    const opponents = (G.players || []).filter(opp =>
      opp && opp !== this && opp !== target && opp.team !== this.team
    );
    if(!opponents.length) return { blocked: false, passType, threat: null };
    let bx = launch.x, by = launch.y, bz = launch.z;
    let vx = launch.vx, vy = launch.vy, vz = launch.vz;
    const receiveRadius = PLAYER_R * (target.size || 1) + BALL_R + 14;
    const maxFrames = passType === 'lofted' ? launch.frames + 4 : 260;
    for(let frame = 1; frame <= maxFrames; frame++){
      const prevX = bx, prevY = by;
      bx += vx; by += vy; bz += vz;
      if(bz > 0) vz -= PASS_GRAVITY_STEP;
      if(bz <= 0){ bz = 0; if(vz < 0){ vz = -vz * PASS_BOUNCE_RESTITUTION; if(Math.abs(vz) < 0.5) vz = 0; } }
      // Mirror Ball.update's forward-only capped homing so the evaluated path
      // matches the one the pass will actually travel.
      const toX = target.x - bx, toY = target.y - by;
      const targetDist = Math.hypot(toX, toY);
      const speed = Math.hypot(vx, vy);
      const forwardDot = (speed > 0.05 && targetDist > 0.05) ? ((vx * toX + vy * toY) / (speed * targetDist)) : 1;
      const risingLoft = passType === 'lofted' && bz > 18 && vz > 0;
      if(!risingLoft && targetDist > 18 && targetDist < 360 && forwardDot > 0.6 && speed > 0.5){
        const desiredAng = Math.atan2(toY, toX);
        const curAng = Math.atan2(vy, vx);
        let angDiff = desiredAng - curAng;
        while(angDiff > Math.PI) angDiff -= Math.PI * 2;
        while(angDiff < -Math.PI) angDiff += Math.PI * 2;
        const homingRate = (targetDist < 110 && Math.abs(angDiff) < 0.65) ? 0.14 : 0.06;
        const deltaAng = clamp(angDiff * homingRate, -0.09, 0.09);
        const newAng = curAng + deltaAng;
        vx = Math.cos(newAng) * speed; vy = Math.sin(newAng) * speed;
      }
      const friction = bz > 0.5 ? PASS_AIR_FRICTION : PASS_GROUND_FRICTION;
      vx *= friction; vy *= friction;
      // The receiver is checked before interceptions in Ball.update, so a
      // defender marking him tightly does not block a pass he can claim first.
      const targetHit = targetDist < receiveRadius ||
        pointToSegmentDistance(target.x, target.y, prevX, prevY, bx, by) < receiveRadius;
      const canClaimHeight = bz < 12 || (bz < PASS_RECEIVE_MAX_Z && (vz <= 1.2 || passType === 'lofted'));
      if(targetHit && canClaimHeight) return { blocked: false, passType, threat: null, frame };
      for(const opp of opponents){
        const profile = getPassInterceptProfile(opp);
        if(!profile || bz >= profile.maxZ) continue;
        const d = Math.hypot(opp.x - bx, opp.y - by);
        if(d < profile.reach + PASS_LANE_MARGIN){
          return {
            blocked: true,
            passType,
            frame,
            threat: {
              opponent: opp,
              distance: d,
              reach: profile.reach,
              margin: profile.reach + PASS_LANE_MARGIN - d
            }
          };
        }
      }
      if(passType === 'lofted'){
        if(frame >= launch.frames) break;
      } else {
        const dLead = Math.hypot(launch.leadX - bx, launch.leadY - by);
        if(dLead < 12 || Math.hypot(vx, vy) < 0.05) break;
      }
    }
    return { blocked: false, passType, threat: null };
  }
  isPassLaneBlocked(target, passType, options){
    return this.analyzePassLane(target, Object.assign({}, options || {}, { passType: passType || 'ground' })).blocked;
  }
  choosePassType(target, options){
    const opts = options || {};
    if(!this.isPassLaneBlocked(target, 'ground', opts)) return 'ground';
    if(!this.isPassLaneBlocked(target, 'lofted', opts)) return 'lofted';
    return null;
  }
  doPass(targetPlayer, ignoreCooldown, options){
    if(!this.hasBall || !targetPlayer || targetPlayer === this || targetPlayer.team !== this.team) return false;
    if(G.ball.owner !== this || G.ball.state !== 'owned') return false;
    // A short cooldown stops pass spam and gives the possession change a beat
    // to read. Ability passes that must chain (hotline returns, special passes)
    // opt out so the hero kits keep working.
    if(this.passCd > 0 && !ignoreCooldown) return false;
    const opts = options || {};
    let passType = opts.passType === 'lofted' ? 'lofted' : 'ground';
    if(!opts.passType && !opts.ignoreLane){
      passType = this.choosePassType(targetPlayer, { power: opts.power });
      // Neither a ground pass nor a lofted pass has a clean lane: hold the
      // ball and let the AI dribble or look for another option.
      if(!passType) return false;
    }
    const passPower = opts.power != null ? opts.power : this.getPassPower(targetPlayer);
    this.passCd = PASS_COOLDOWN;
    this.lastPassType = passType;
    G.ball.pass(this, targetPlayer, passPower, { passType, arcFrames: opts.arcFrames });
    return true;
  }
  findBestPassTarget(){
    const mates = G.players.filter(p => p.team === this.team && p !== this && p.type !== 'goalkeeper');
    let best = null, bestScore = -Infinity; const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    for(const m of mates){
      const d = dist(this, m); if(d < 40 || d > 550) continue;
      let lanePenalty = 0;
      if(this.isPassLaneBlocked(m, 'ground')){
        // A blocked ground lane can still be played over the defenders.
        if(this.isPassLaneBlocked(m, 'lofted')) continue;
        lanePenalty = 6;
      }
      const dirToMate = normalize({x:m.x-this.x, y:m.y-this.y});
      const dirToGoal = normalize({x:goalX-this.x, y:FIELD.y+FIELD.h/2-this.y});
      const alignment = dirToMate.x * dirToGoal.x + dirToMate.y * dirToGoal.y;
      let score = alignment * 15 - d * 0.04;
      const adv = this.team === 'blue' ? (m.x - this.x) : (this.x - m.x); score += adv * 0.08;
      for(const opp of G.players){ if(opp.team === this.team) continue; if(dist(m, opp) < 55) score -= 5; }
      if(this.charKey === 'isagi' || this.heroKey === 'hiori') score += 5;
      if(this.rivalKey === 'sae') score += 5;
      score -= lanePenalty;
      if(score > bestScore){ bestScore = score; best = m; }
    }
    return best;
  }

  findNessPassTarget(){
    const mates = G.players.filter(p => p.team === this.team && p !== this && p.type === 'hero' && p.stunTimer <= 0 && p.freezeTimer <= 0);
    if(!mates.length) return null;
    const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    let best = null, bestScore = -Infinity;
    for(const m of mates){
      const d = dist(this, m);
      if(d < 30 || d > 900) continue;
      const dirToMate = normalize({x:m.x-this.x, y:m.y-this.y});
      const dirToGoal = normalize({x:goalX-this.x, y:FIELD.y+FIELD.h/2-this.y});
      let score = (dirToMate.x * dirToGoal.x + dirToMate.y * dirToGoal.y) * 10 - d * 0.015;
      const adv = this.team === 'blue' ? (m.x - this.x) : (this.x - m.x); score += adv * 0.05;
      for(const opp of G.players){ if(opp.team === this.team) continue; if(dist(m, opp) < 80) score -= 6; }
      if(this.isAwakened){
        if(!m.isAwakened) score += 12;
      } else {
        score += Math.max(0, Math.min(m.activeCd, 12)) * 1.2;
      }
      if(m.role === 'FWD') score += 4;
      if(score > bestScore){ bestScore = score; best = m; }
    }
    if(best) return best;
    let nearest = null, nearestD = Infinity;
    for(const m of mates){ const d = dist(this, m); if(d < nearestD){ nearestD = d; nearest = m; } }
    return nearest;
  }

  findKiyoraPassTarget(){
    const best = this.findBestPassTarget();
    if(best) return best;
    const mates = G.players.filter(p => p.team === this.team && p !== this && p.type !== 'goalkeeper');
    if(!mates.length) return null;
    let nearest = null, nearestD = Infinity;
    for(const m of mates){ const d = dist(this, m); if(d < nearestD){ nearestD = d; nearest = m; } }
    return nearest;
  }

}

    return { Ball, Player };
  }

  return { createEntityClasses };
});
