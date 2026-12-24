(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLAbilities = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const BALL_REQUIRED_KEYS = ['rin', 'bachira', 'hiori', 'ness', 'kurona'];

  function createAbilityRegistry(ctx) {
    const {
      constants, math, G, audio, rng, helpers
    } = ctx;
    const {
      HEROES, RIVALS, FIELD, AREA, GOAL_W, PLAYER_R, BALL_R,
      SAE_OFF_BALANCE_RANGE
    } = constants;
    const { dist, lerp, clamp, angleTo, normalize, pointToSegmentDistance } = math;
    const {
      trackShot, trackPass, trackTackle, trackGoal, addCombo,
      suppressControlEffects, moveToward, switchToHumanPlayer,
      spawnParticles, triggerGoal, grantAwakening, updateShotChargeUI,
      showAbilityNotif
    } = helpers;

    const handlers = [
    {
      id: "bachira",
      match() { return this.charKey === 'bachira'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // BACHIRA: Scissors Dribble (Normal) / Elastic Sombrero Combo (Awakened)
        // Both forms cleanse control effects on activation. Only the awakened
        // combo keeps immunity afterward.
        this.stunTimer = 0;
        this.slowTimer = 0;
        this.kuronaSlowTimer = 0;
        this.freezeTimer = 0;
        this.bachiraCombo = true; this.bachiraComboPhase = 0; this.bachiraComboTimer = 0;
        this.bachiraBallImmune = this.isAwakened ? 3.0 : 0;
        this.dashTimer = this.isAwakened ? 3.0 : 1.5;
        spawnParticles(this.x, this.y, this.isAwakened ? '#ff00ff' : config.color, 30);
        showAbilityNotif(this.isAwakened ? 'SCISSORS!' : 'SCISSORS!', this.isAwakened ? '#ff00ff' : config.color);
        G.cameraShake = 4;
        // Initial push
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(dist(this, p) < 80){
            const ang = angleTo(this, p);
            p.vx += Math.cos(ang) * 8; p.vy += Math.sin(ang) * 8;
            p.stunTimer = Math.max(p.stunTimer, 0.4);
            spawnParticles(p.x, p.y, this.isAwakened ? '#ff00ff' : '#ffd700', 8);
          }
        }
      }
    },
    {
      id: "chigiri",
      match() { return this.charKey === 'chigiri'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.dashTimer = config.activeDuration;
        spawnParticles(this.x, this.y, '#e8365d', 25);
        // Chigiri awakened: mini dash burst (half tackle)
        if(this.isAwakened){
          const dashDir = (Math.hypot(this.vx, this.vy) > 0.1) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
          this.vx += dashDir.x * 10;
          this.vy += dashDir.y * 10;
          spawnParticles(this.x, this.y, '#e8365d', 15);
        }
      }
    },
    {
      id: "hero:kurona",
      match() { return this.heroKey === 'kurona'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // PLANETARY HOTLINE: Kurona dashes forward, starts a give-and-go, and
        // leaves a 3s black hole that slows rivals caught in its gravity well.
        this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
        const hotlineColor = this.isAwakened ? '#ff00ff' : config.color;
        G.kuronaBlackHoles.push({
          x: this.x, y: this.y,
          radius: this.isAwakened ? 250 : 220,
          life: 3.0, maxLife: 3.0,
          team: this.team,
          hit: new Set(),
          spin: rng() * Math.PI * 2
        });
        spawnParticles(this.x, this.y, '#b026ff', 24);
        spawnParticles(this.x, this.y, '#00e5ff', 18);
        const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        this.vx += Math.cos(goalAng) * 14;
        this.vy += Math.sin(goalAng) * 14;
        spawnParticles(this.x, this.y, hotlineColor, 28);
        G.cameraShake = Math.max(G.cameraShake || 0, 5);
        let target = this.findBestPassTarget();
        if(!target){
          const mates = G.players.filter(p => p.team === this.team && p !== this && p.type !== 'goalkeeper');
          let bestD = Infinity;
          for(const m of mates){
            const d = dist(this, m);
            if(d > 30 && d < 1200 && d < bestD){ bestD = d; target = m; }
          }
        }
        if(target && this.hasBall){
          this.doPass(target, true, { ignoreLane: true });
          G.ball.perfectHoming = true;
          G.ball.planetaryHotline = 'outbound';
          showAbilityNotif(this.isAwakened ? 'APEX HOTLINE!' : 'PLANETARY HOTLINE!', hotlineColor);
        } else {
          showAbilityNotif('PLANETARY DASH!', hotlineColor);
        }
      }
    },
    {
      id: "hero:yukimiya",
      match() { return this.heroKey === 'yukimiya'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // LA BOBA: Awakened does three quick, shorter phantom feints in a row.
        this.yukimiyaBobaSide = 1;
        this.yukimiyaControlImmune = Math.max(this.yukimiyaControlImmune, config.activeDuration);
        suppressControlEffects(this);
        if(this.isAwakened){
          this.yukimiyaBobaQueue = 2;
          this.yukimiyaBobaTimer = 0.5;
        } else {
          this.yukimiyaBobaQueue = 0;
          this.yukimiyaBobaTimer = 0;
        }
        // Each boba (including all three awakened follow-ups) performs its dash.
        this.spawnYukimiyaBoba();
        spawnParticles(this.x, this.y, this.isAwakened ? '#ff00ff' : config.color, 30);
        showAbilityNotif(this.isAwakened ? 'PHANTOM FEINT x3!' : 'LA BOBA!', this.isAwakened ? '#ff00ff' : config.color);
        audio.ability();
      }
    },
    {
      id: "nagi",
      match() { return this.charKey === 'nagi'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        if(!this.hasBall){
          // Off-ball Trap: dash toward the ball. Catching it during the dash
          // stuns nearby rivals and fires the normal Trap Shot.
          const ballAng = angleTo(this, G.ball);
          const dashSpeed = this.isAwakened ? 24 : 22;
          this.vx = Math.cos(ballAng) * dashSpeed;
          this.vy = Math.sin(ballAng) * dashSpeed;
          this.facingAngle = ballAng;
          this.nagiTrapDash = 0.5;
          this.dashTimer = Math.max(this.dashTimer, 0.5);
          spawnParticles(this.x, this.y, config.color, 22);
          showAbilityNotif('TRAP!', config.color);
        } else {
          // Trap: charge the normal trap shot. If a rival tries to steal during
          // the charge, Nagi feints with the fake-volley dash instead.
          this.nagiCharge = 0.6;
          this.vx *= 0.5; this.vy *= 0.5;
          showAbilityNotif('TRAP', config.color);
        }
      }
    },
    {
      id: "rin",
      match() { return this.charKey === 'rin'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // RIN: charge a curved shot while slowing everyone else
        if(this.hasBall){
          const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
          const goalAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2});
          const chargeDuration = this.isAwakened ? 1.0 : 0.6;
          this.rinChargeDuration = chargeDuration;
          if(this.isAwakened){
            // AWAKENED: time-freeze charge — stay in place, then fire the curved shot
            this.vx *= 0.5; this.vy *= 0.5;
            this.facingAngle = goalAng;
            for(const p of G.players){
              if(p === this) continue;
              if(p.isControlImmune()) continue;
              p.freezeTimer = Math.max(p.freezeTimer, chargeDuration + 0.15);
              p.vx *= 0.2; p.vy *= 0.2;
            }
            spawnParticles(this.x, this.y, '#00e5ff', 12);
            spawnParticles(this.x, this.y, '#ff00ff', 12);
            G.cameraShake = Math.max(G.cameraShake, 10);
          } else {
            this.vx *= 0.5; this.vy *= 0.5;
            for(const p of G.players){
              if(p === this) continue;
              if(p.isControlImmune()) continue;
              p.slowTimer = Math.max(p.slowTimer, chargeDuration + 0.1);
            }
            spawnParticles(this.x, this.y, config.color, 10);
          }
          this.nagiCharge = chargeDuration; // Charge then fire
          spawnParticles(this.x, this.y, config.color, 20);
          showAbilityNotif(this.isAwakened ? 'PULVERIZE CURVE — TIME FREEZE!' : 'PULVERIZE!', this.isAwakened ? '#ff00ff' : config.color);
          return true;
        }
        this.doShoot(true);
      }
    },
    {
      id: "isagi",
      match() { return this.charKey === 'isagi'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // ISAGI: Off-ball ability.
        // 1) If a loose ball is very close, fire the base Direct Shot immediately.
        // 2) Otherwise, arm the automatic shot for the next reception.
        const looseBallRange = 150;
        const looseBallNear = !this.hasBall && G.ball && G.ball.state === 'free' && dist(this, G.ball) < looseBallRange;
        if(looseBallNear){
          const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
          const goalY = FIELD.y + FIELD.h/2;
          let shotAngle = angleTo(this, {x:goalX, y:goalY});
          const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
          if(gk){
            const topAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2 - GOAL_W/2 + 20});
            const botAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2 + GOAL_W/2 - 20});
            shotAngle = Math.abs(topAng - shotAngle) < Math.abs(botAng - shotAngle) ? topAng : botAng;
          }
          const power = 18; const height = 3; const curve = 0;
          G.ball.shoot(this, power, shotAngle, height, curve, true);
          spawnParticles(this.x, this.y, this.isAwakened ? '#ff00ff' : config.color, 25);
          G.cameraShake = Math.max(G.cameraShake || 0, 8);
          showAbilityNotif(this.isAwakened ? "WORLD'S BEST SHOT!" : 'DIRECT SHOT!', this.isAwakened ? '#ff00ff' : config.color);
          return true;
        }
        this.isagiAutoTimer = this.isAwakened ? 5.0 : 4.0;
        this.isagiAutoPending = false;
        if(this.isAwakened){
          let dashDir;
          const ballDx = G.ball ? G.ball.x - this.x : 0;
          const ballDy = G.ball ? G.ball.y - this.y : 0;
          if(G.ball && G.ball.state === 'pass' && G.ball.passTarget === this && Math.hypot(ballDx, ballDy) > 5){
            // Dash toward the incoming pass instead of away from it.
            dashDir = normalize({x:ballDx, y:ballDy});
          } else if(Math.hypot(this.vx, this.vy) > 0.5){
            dashDir = normalize({x:this.vx, y:this.vy});
          } else {
            const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
            const goalAng = angleTo(this, {x:goalX, y:FIELD.y + FIELD.h/2});
            dashDir = {x:Math.cos(goalAng), y:Math.sin(goalAng)};
          }
          this.vx += dashDir.x * 14;
          this.vy += dashDir.y * 14;
          this.dashTimer = Math.max(this.dashTimer, 0.5);
          G.cameraShake = Math.max(G.cameraShake || 0, 7);
          spawnParticles(this.x, this.y, '#ff00ff', 30);
          showAbilityNotif("WORLD'S BEST DASH!", '#ff00ff');
        } else {
          spawnParticles(this.x, this.y, config.color, 20);
          showAbilityNotif('DIRECT SHOT READY!', config.color);
        }
      }
    },
    {
      id: "hero:hiori",
      match() { return this.heroKey === 'hiori'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        const hioriColor = '#87ceeb';
        if(this.isAwakened){
          // Awakened Cold Pass: create a light-blue snowflake area.
          // Rivals hit by the area are frozen for 1.5s and slowed for 3s.
          G.hioriSnowfields.push({
            x: this.x, y: this.y,
            radius: 240,
            life: 1.5, maxLife: 1.5,
            team: this.team,
            hit: new Set()
          });
          spawnParticles(this.x, this.y, '#00e5ff', 22);
          spawnParticles(this.x, this.y, '#c8ffff', 16);
          G.cameraShake = Math.max(G.cameraShake || 0, 6);
          showAbilityNotif('SYSTEM OVERRIDE: FROST FIELD!', '#00e5ff');
        } else {
          // Slow all opponents
          for(const p of G.players){
            if(p.team === this.team) continue;
            if(p.isControlImmune()) continue;
            p.slowTimer = Math.max(p.slowTimer, 1.5);
            spawnParticles(p.x, p.y, hioriColor, 8);
          }
        }
        const mates = G.players.filter(p => p.team === this.team && p !== this);
        let best = null, bestAdv = -Infinity;
        const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
        for(const m of mates){
          const adv = this.team === 'blue' ? m.x : -m.x;
          if(adv > bestAdv){ bestAdv = adv; best = m; }
        }
        // Allied Hiori prefers the human player when you are in a useful forward position
        const human = G.players.find(p => p.isHuman && p.team === this.team && p !== this);
        if(human && human.type !== 'goalkeeper' && dist(this, human) < 1400){
          const humanForward = this.team === 'blue' ? human.x >= this.x - 200 : human.x <= this.x + 200;
          if(humanForward) best = human;
        }
        if(best && this.hasBall){
          const ang = angleTo(this, best);
          G.ball.shoot(this, 12, ang, 4, this.isAwakened ? 2.5 : 1.5, true);
          G.ball.state = 'pass'; G.ball.uninterceptablePass = false; G.ball.passTarget = best; G.ball.perfectHoming = true; this.hasBall = false;
          spawnParticles(this.x, this.y, hioriColor, 20);
        }
      }
    },
    {
      id: "rival:sae",
      match() { return this.rivalKey === 'sae'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // SAE OFF-BALL: Off Balance freezes the ball carrier; otherwise Genius Flow.
        if(!this.hasBall){
          const ballOwner = G.ball.owner;
          if(ballOwner && ballOwner.team !== this.team && !ballOwner.isControlImmune() && dist(this, ballOwner) <= SAE_OFF_BALANCE_RANGE){
            // OFF BALANCE: freeze the ball carrier for 1s and dash toward them.
            ballOwner.freezeTimer = Math.max(ballOwner.freezeTimer, 1.0);
            ballOwner.vx = 0; ballOwner.vy = 0;
            if(typeof ballOwner.cancelShotCharge === 'function') ballOwner.cancelShotCharge();
            const targetAng = angleTo(this, ballOwner);
            this.vx += Math.cos(targetAng) * 8;
            this.vy += Math.sin(targetAng) * 8;
            this.dashTimer = Math.max(this.dashTimer, 0.6);
            // Off Balance is a guaranteed 1s freeze, so it needs a much longer
            // cooldown than the other Sae branches.
            this.activeCd = 10.0;
            spawnParticles(ballOwner.x, ballOwner.y, '#7ffcff', 30);
            spawnParticles(this.x, this.y, '#ff8c00', 18);
            showAbilityNotif('OFF BALANCE!', '#7ffcff');
            G.cameraShake = Math.max(G.cameraShake || 0, 7);
            audio.ability(); audio.hit();
            return true;
          }
          // GENIUS FLOW: awakening + speed boost, but with a longer cooldown.
          this.isAwakened = true; this.awakening = 0; this.awakeningTimer = this.awakenDuration;
          this.saeFlowTimer = Math.max(this.saeFlowTimer, 3.5);
          this.activeTimer = Math.max(this.activeTimer, 3.5);
          this.dashTimer = Math.max(this.dashTimer, 0.6);
          this.activeCd = 8.0;
          spawnParticles(this.x, this.y, '#ff8c00', 40);
          showAbilityNotif('GENIUS FLOW!', '#ff8c00');
          G.cameraShake = Math.max(G.cameraShake || 0, 8);
          audio.awaken(); audio.cheer(0.25);
          return true;
        }
        // SAE ON-BALL AWAKENED: Divine Destruction dribble + shot combo.
        if(this.isAwakened){
          this.saeCombo = true; this.saeComboPhase = 0; this.saeComboTimer = 0;
          this.saeBallImmune = 2.4;
          this.dashTimer = Math.max(this.dashTimer, 2.4);
          this.activeTimer = 2.4;
          this.activeCd = 2.5; // Awakened Sae can chain Divine Destruction much sooner.
          this.aiTimer = 2.4;
          spawnParticles(this.x, this.y, '#ff8c00', 35);
          showAbilityNotif('TIJERAS!', '#ff8c00');
          G.cameraShake = Math.max(G.cameraShake || 0, 10);
          audio.ability(); audio.cheer(0.3);
          return true;
        }
        // SAE ON-BALL BASE: Genius Command — stun, dribble push, and pass to Shidou.
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(p.isControlImmune()) continue;
          const d = dist(this, p);
          if(d < 130){
            // Stun, knockback and slow nearby opponents (dribble effect)
            const ang = angleTo(this, p);
            p.vx += Math.cos(ang) * 10;
            p.vy += Math.sin(ang) * 10;
            p.stunTimer = Math.max(p.stunTimer, 0.8);
            p.slowTimer = Math.max(p.slowTimer, 3.0);
          }
        }
        const shidou = G.players.find(p => p.team === this.team && p.rivalKey === 'shidou');
        if(shidou){
          shidou.commandRun = 3.0;
          shidou.aiTimer = 0;
          if(this.hasBall && G.ball.owner === this && G.ball.state === 'owned'){
            // Use the regular pass system: no spin or bouncing, so the ball cannot
            // orbit Shidou or keep spinning after a missed command pass.
            const commandPower = clamp(dist(this, shidou) * 0.03 + 8, 8, 22);
            const commandPassType = this.choosePassType(shidou, { power: commandPower });
            if(commandPassType) G.ball.pass(this, shidou, commandPower, { passType: commandPassType });
          }
        }
        // Epic dribble visual
        this.dashTimer = config.activeDuration;
        G.cameraShake = 8;
        spawnParticles(this.x, this.y, '#ff8c00', 40);
        showAbilityNotif('GENIUS COMMAND!', '#ff8c00');
        audio.ability(); audio.cheer(0.25);
      }
    },
    {
      id: "rival:shidou",
      match() { return this.rivalKey === 'shidou'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Shidou animation
        G.shidouAnimActive = true;
        G.shidouAnimTimer = 0.8;
        G.shidouAnimPlayer = this;
        // If awaken + in rival half: guaranteed goal
        if(this.isAwakened && this.hasBall){
          const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
          const inRivalHalf = (this.team === 'red') ? (this.x < FIELD.x + FIELD.w/2) : (this.x > FIELD.x + FIELD.w/2);
          if(inRivalHalf){
            // Guaranteed goal shot — low and fast, straight into the goal
            const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
            let aimY = FIELD.y + FIELD.h/2;
            if(gk){
              aimY = gk.y < FIELD.y + FIELD.h/2 ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 20) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 20);
            }
            const goalAng = angleTo(this, {x: goalX, y: aimY});
            G.ball.shoot(this, 34, goalAng, 2, 0, true);
            G.ball.vx = Math.cos(goalAng) * 34;
            G.ball.vy = Math.sin(goalAng) * 34;
            G.ball.vz = 2; // Keep the ball LOW — no more flying over the goal
            G.ball.spin = 0; // No curve, straight shot
            G.ball.shidouGuaranteed = true;
            G.cameraShake = 18;
            for(let i = 0; i < 40; i++) spawnParticles(this.x, this.y, '#ff0000', 2);
            showAbilityNotif('🔥 WILD KING GUARANTEED 🔥', '#ff0000');
            audio.shoot(); audio.cheer(0.35);
            return true;
          }
        }
        this.doShoot(true);
        G.cameraShake = 12;
      }
    },
    {
      id: "rival:aiku",
      match() { return this.rivalKey === 'aiku'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.interceptActive = 4.0;
        spawnParticles(this.x, this.y, '#00ff88', 30);
      }
    },
    {
      id: "rival:kunigami",
      match() { return this.rivalKey === 'kunigami'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Kunigami active: POWER DASH — dash forward and push nearby rivals
        const dashDir = (Math.hypot(this.vx, this.vy) > 0.5) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
        const dashSpeed = this.isAwakened ? 16 : 12;
        this.vx += dashDir.x * dashSpeed;
        this.vy += dashDir.y * dashSpeed;
        this.dashTimer = this.activeTimer;
        // Push and stun nearby enemies on activation
        const pushRadius = this.isAwakened ? 200 : 160;
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(p.isControlImmune()) continue;
          const d = dist(this, p);
          if(d < pushRadius){
            const ang = angleTo(this, p);
            const pushPower = this.isAwakened ? 22 : 16;
            p.vx += Math.cos(ang) * pushPower;
            p.vy += Math.sin(ang) * pushPower;
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 2.2 : 1.4);
            spawnParticles(p.x, p.y, '#ff8c00', 10);
          }
        }
        G.cameraShake = 10;
        spawnParticles(this.x, this.y, '#ff8c00', 35);
        showAbilityNotif(this.isAwakened ? 'POWER DASH!' : 'POWER DASH!', this.isAwakened ? '#ff00ff' : '#ff8c00');
        audio.ability();
      }
    },
    {
      id: "story:hero:karasu",
      match() { return this.rivalKey === 'karasu' || this.rivalKey === 'reo' || (G.storyMode && this.heroKey === 'karasu'); },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.dashTimer = config.activeDuration;
        // Karasu: CROW DEFENSE — a big speed boost for a few seconds plus a
        // steal on contact with the rival ball carrier.
        if(this.rivalKey === 'karasu' || (G.storyMode && this.heroKey === 'karasu')){
          const crowLife = this.isAwakened ? 1.8 : 1.5;
          G.karasuCrow = {
            player: this,
            x: this.x,
            y: this.y,
            life: crowLife,
            maxLife: crowLife,
            team: this.team
          };
          this.crowDefenseTimer = this.isAwakened ? 5.0 : 3.5;
          // The crow form is about positioning and the steal, not raw speed.
          // Keep only a small acceleration so it no longer outruns the whole team.
          this.speedBuff = this.isAwakened ? 1.12 : 1.08;
          G.cameraShake = Math.max(G.cameraShake || 0, this.isAwakened ? 12 : 8);
          spawnParticles(this.x, this.y, '#b14aed', 26);
          spawnParticles(this.x, this.y, '#ff4fd8', 18);
          spawnParticles(this.x, this.y, '#00e5ff', 10);
          showAbilityNotif('⚡ CROW DEFENSE ⚡', '#b14aed');
        }
        // Reo: copycat dash — if near ball carrier, steal the ball
        if(this.rivalKey === 'reo' && !this.hasBall){
          const owner = G.ball.owner;
          if(owner && owner.team !== this.team){
            const d = dist(this, owner);
            if(d < PLAYER_R * (this.size + owner.size) + 30){
              let stealChance = 0.75;
              if(owner.activeTimer > 0 || owner.isDispossessImmune()) stealChance = 0;
              if(rng() < stealChance){
                owner.hasBall = false; G.ball.beOwnedBy(this);
                spawnParticles(this.x, this.y, '#b14aed', 20);
                audio.tackle();
                // Immediately look for a forward to pass to
                const forwards = G.players.filter(p => p.team === this.team && p !== this && p.type !== 'goalkeeper' && p.role === 'FWD');
                const target = forwards.length > 0 ? forwards.reduce((best, f) => {
                  const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
                  const adv = this.team === 'red' ? -f.x : f.x;
                  const bestAdv = this.team === 'red' ? -best.x : best.x;
                  return adv < bestAdv ? f : best;
                }) : null;
                if(target){ this.doPass(target, true); }
              }
            }
          }
          showAbilityNotif('⚡ COPYCAT STEAL ⚡', '#b14aed');
        }
        if(this.rivalKey === 'reo') showAbilityNotif('⚡ COPYCAT ⚡', '#b14aed');
        spawnParticles(this.x, this.y, config.color, 25);
      }
    },
    {
      id: "barou",
      match() { return this.charKey === 'barou'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Barou active: zigzag shield charge toward goal
        this.dashTimer = config.activeDuration;
        this.shieldTimer = config.activeDuration;
        this.barouZigzag = true;
        this.barouZigzagPhase = 0;
        spawnParticles(this.x, this.y, '#ffd700', 35);
        showAbilityNotif('CHARGING KING!', '#ffd700');
        audio.ability();
      }
    },
    {
      id: "rival:otoya",
      match() { return this.rivalKey === 'otoya'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        const dir = this.team === 'red' ? -1 : 1; this.x += dir * (this.isAwakened ? 180 : 100); this.x = clamp(this.x, FIELD.x + PLAYER_R, FIELD.x + FIELD.w - PLAYER_R); spawnParticles(this.x, this.y, config.color, 15);
      }
    },
    {
      id: "hero:kaiser",
      match() { return this.heroKey === 'kaiser'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // KAISER: Off-ball = Emperor's Route zigzag dash, then a 2s Kaiser Impact window.
        // With ball = direct Kaiser Impact; awakened direct version is a dash + curved shot.
        if(!this.hasBall){
          const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
          const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
          this.kaiserRouteTimer = this.isAwakened ? 0.82 : 0.68;
          this.kaiserRouteShotTimer = 2.0;
          this.kaiserRoutePhase = 0;
          this.activeTimer = 2.0;
          this.dashTimer = this.kaiserRouteTimer;
          const launchPower = this.isAwakened ? 10 : 8;
          this.vx += Math.cos(goalAng) * launchPower;
          this.vy += Math.sin(goalAng) * launchPower;
          spawnParticles(this.x, this.y, '#ff4fd8', 16);
          spawnParticles(this.x, this.y, '#4fc3f7', 16);
          G.cameraShake = 5;
          showAbilityNotif(this.isAwakened ? 'RUTA DEL EMPERADOR: ZERO!' : 'RUTA DEL EMPERADOR!', this.isAwakened ? '#ff00ff' : '#ff4fd8');
        } else if(this.isAwakened){
          const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
          const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
          this.vx += Math.cos(goalAng) * 12; this.vy += Math.sin(goalAng) * 12;
          for(const p of G.players){ if(p.team === this.team) continue; if(p.isControlImmune()) continue; if(dist(this, p) < 90){ p.stunTimer = Math.max(p.stunTimer, 1.5); } }
          G.cameraShake = 8; spawnParticles(this.x, this.y, '#e040fb', 25);
          showAbilityNotif('KAISER IMPACT ZERO!', '#ff00ff');
          this.pendingShot = 0.3;
        } else {
          spawnParticles(this.x, this.y, '#e040fb', 20);
          G.cameraShake = 6;
          showAbilityNotif('KAISER IMPACT!', '#e040fb');
          this.doShoot(true);
        }
      }
    },
    {
      id: "hero:ness",
      match() { return this.heroKey === 'ness'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // NESS: Uninterceptable pass. Normal resets the receiver's cooldown; awakened grants them the awakening.
        const target = nessTarget;
        const passColor = this.isAwakened ? '#ff00ff' : '#4488ff';
        this.doPass(target, true, { ignoreLane: true });
        G.ball.perfectHoming = true;
        G.ball.uninterceptablePass = true;
        spawnParticles(this.x, this.y, passColor, 24);
        G.cameraShake = Math.max(G.cameraShake || 0, 5);
        if(this.isAwakened){
          if(!grantAwakening(target)) showAbilityNotif('WORLD CLASS PASS · ' + target.getName(), passColor);
        } else {
          target.activeCd = 0;
          showAbilityNotif('COOLDOWN RESET · ' + target.getName(), passColor);
        }
        if(this.isHuman) switchToHumanPlayer(target);
      }
    },
    {
      id: "hero:kiyora",
      match() { return this.heroKey === 'kiyora'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        const awakened = this.isAwakened;
        const hasBallNow = this.hasBall;
        const stunDuration = hasBallNow ? (awakened ? 2.3 : 1.3) : (awakened ? 2.8 : 1.8);
        const stunRadius = hasBallNow ? (awakened ? 260 : 220) : (awakened ? 240 : 200);
        this.kiyoraSpinTimer = hasBallNow ? 0.6 : 0.4;
        this.kiyoraSpinPassPending = hasBallNow;
        this.kiyoraSpinAngle = this.facingAngle;
        this.vx = 0; this.vy = 0;
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(p.isControlImmune()) continue;
          if(dist(this, p) < stunRadius){
            p.stunTimer = Math.max(p.stunTimer, stunDuration);
            spawnParticles(p.x, p.y, awakened ? '#ff00ff' : '#00e5a0', 4);
          }
        }
        if(!hasBallNow){
          const owner = G.ball.owner;
          if(owner && owner.team !== this.team) owner.hasBall = false;
          const clearGoalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
          let clearAng = angleTo(this, {x: clearGoalX, y: FIELD.y + FIELD.h/2});
          clearAng += (rng() - 0.5) * 0.5;
          G.ball.state = 'free'; G.ball.owner = null; G.ball.passTarget = null;
          G.ball.perfectHoming = false; G.ball.uninterceptablePass = false; G.ball.naruhayaPassTimer = 0;
          G.ball.x = this.x + Math.cos(clearAng) * (PLAYER_R * this.size + BALL_R + 2);
          G.ball.y = this.y + Math.sin(clearAng) * (PLAYER_R * this.size + BALL_R + 2);
          G.ball.z = 4; G.ball.vx = Math.cos(clearAng) * (awakened ? 22 : 18);
          G.ball.vy = Math.sin(clearAng) * (awakened ? 22 : 18); G.ball.vz = 2;
          G.ball.spin = 0.15; G.ball.shotPower = 0;
          spawnParticles(G.ball.x, G.ball.y, awakened ? '#ff00ff' : '#00e5a0', 15);
        }
        if(awakened){
          for(let i = 0; i < 3; i++){
            G.illusions.push({x:this.x, y:this.y, vx:(rng()-0.5)*4, vy:(rng()-0.5)*4, life:1.2, maxLife:1.2});
          }
        }
        spawnParticles(this.x, this.y, awakened ? '#ff00ff' : '#00e5a0', 24);
        G.cameraShake = awakened ? 8 : 6;
        showAbilityNotif(hasBallNow ? (awakened ? 'BREAKDANCE STORM!' : 'BREAKDANCE SPIN!') : 'RECHAZO!', awakened ? '#ff00ff' : config.color);
      }
    },
    {
      id: "hero:kunigami",
      match() { return this.heroKey === 'kunigami'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.shieldTimer = Math.max(this.shieldTimer, this.isAwakened ? 4.0 : 2.5);
        this.dashTimer = this.isAwakened ? 1.5 : 1.0;
        const goalX = this.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        this.vx += Math.cos(goalAng) * 14; this.vy += Math.sin(goalAng) * 14;
        spawnParticles(this.x, this.y, config.color, 15); audio.ability();
      }
    },
    // === NEW RIVAL ABILITIES ===
    {
      id: "rival:snuffy",
      match() { return this.rivalKey === 'snuffy'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        if(this.hasBall){ const target = this.findBestPassTarget(); if(target && this.doPass(target, true, { ignoreLane: true })) G.ball.perfectHoming = true; }
        for(const p of G.players){ if(p.team === this.team && dist(this, p) < 200){ p.slowTimer = 0; p.kuronaSlowTimer = 0; } }
        spawnParticles(this.x, this.y, '#ff4444', 15);
      }
    },
    {
      id: "aryu",
      match() { return this.charKey === 'aryu'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        const dashDir = (Math.hypot(this.vx, this.vy) > 0.1) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
        if(G.storyMode){
          // GRACEFUL TACKLE: open the long aerial reach and grab a ball that is
          // already close, then flow straight into a mini dash.
          this.interceptActive = Math.max(this.interceptActive, this.isAwakened ? 1.6 : 1.0);
          this.tackleCd = 2.0; this.tackleActive = 0.5;
          const ball = G.ball;
          const stealablePass = !!(ball && ball.state === 'pass' && !ball.perfectHoming && !ball.uninterceptablePass &&
            !(ball.passTarget && ball.passTarget.team === this.team) &&
            !(ball.lastPasser && ball.lastPasser.team === this.team));
          if(ball && (ball.state === 'free' || ball.state === 'shot' || stealablePass) && !ball.shidouGuaranteed && !ball.saeGuaranteed &&
             ball.z < 70 && !(ball.lastShooter && ball.lastShooter.team === this.team) &&
             dist(this, ball) < PLAYER_R * this.size + BALL_R + (this.isAwakened ? 150 : 110)){
            ball.beOwnedBy(this);
            this.aryuMiniDash();
            this.aryuReachCd = 1.5;
            this.interceptActive = 0;
            showAbilityNotif('AERIAL STEAL!', '#ff66aa');
          }
          this.vx += dashDir.x * 12; this.vy += dashDir.y * 12;
        } else {
          // Normal mode: original Graceful Tackle (tackle + fast dash).
          this.tackleCd = 2.0; this.tackleActive = 0.5;
          this.vx += dashDir.x * 25; this.vy += dashDir.y * 25;
        }
        spawnParticles(this.x, this.y, '#ff66aa', 12); audio.tackle();
      }
    },
    {
      id: "rival:niko",
      match() { return this.rivalKey === 'niko'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        for(const p of G.players){ if(p.team !== this.team && !p.isControlImmune() && dist(this, p) < 200){ p.slowTimer = Math.max(p.slowTimer, this.isAwakened ? 3.0 : 2.0); } }
        spawnParticles(this.x, this.y, '#66ccff', 20);
      }
    },
    {
      id: "story:hero:niko",
      match() { return G.storyMode && this.heroKey === 'niko'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // NIKO: TIME STOP — freezes and slows nearby rivals. Awakened widens the
        // area and extends both control effects.
        const radius = this.isAwakened ? 340 : 220;
        const freezeTime = this.isAwakened ? 1.4 : 0.7;
        const slowTime = this.isAwakened ? 4.0 : 2.5;
        for(const p of G.players){
          if(p.team === this.team || p.isControlImmune()) continue;
          if(dist(this, p) < radius){
            p.freezeTimer = Math.max(p.freezeTimer, freezeTime);
            p.slowTimer = Math.max(p.slowTimer, slowTime);
            spawnParticles(p.x, p.y, '#66ccff', 8);
          }
        }
        spawnParticles(this.x, this.y, '#66ccff', this.isAwakened ? 30 : 20);
        G.cameraShake = Math.max(G.cameraShake || 0, this.isAwakened ? 9 : 5);
        showAbilityNotif(this.isAwakened ? 'ETERNAL LAG!' : 'TIME STOP!', '#66ccff');
        audio.ability();
      }
    },
    // === U20 JAPÓN ABILITIES (FINAL STORY CHAPTER) ===
    {
      id: "story:rival:neru",
      match() { return G.storyMode && this.rivalKey === 'neru'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // NERU: BLITZ STEP — instant acceleration burst toward the rival goal.
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        const burst = this.isAwakened ? 24 : 18;
        this.vx += Math.cos(goalAng) * burst;
        this.vy += Math.sin(goalAng) * burst;
        this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
        this.speedBuff = this.isAwakened ? 1.32 : 1.22;
        this.burstTimer = this.isAwakened ? 2.4 : config.activeDuration;
        spawnParticles(this.x, this.y, '#00d4ff', 26);
        G.cameraShake = Math.max(G.cameraShake || 0, 4);
        showAbilityNotif(this.isAwakened ? 'BLITZ OVERDRIVE!' : 'BLITZ STEP!', '#00d4ff');
      }
    },
    {
      id: "story:rival:darai",
      match() { return G.storyMode && this.rivalKey === 'darai'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // DARAI: SHADOW GLIDE — vanishes from the pitch and glides forward.
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        const burst = this.isAwakened ? 20 : 15;
        this.vx += Math.cos(goalAng) * burst;
        this.vy += Math.sin(goalAng) * burst;
        this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
        this.invisibleTimer = Math.max(this.invisibleTimer, this.isAwakened ? 2.6 : 1.5);
        if(this.isAwakened){
          for(let i = 0; i < 2; i++) G.illusions.push({ x: this.x, y: this.y, vx: (rng()-0.5)*3, vy: (rng()-0.5)*3, life: 1.2, maxLife: 1.2 });
        }
        spawnParticles(this.x, this.y, '#7f8cff', 22);
        showAbilityNotif(this.isAwakened ? 'PHANTOM STRIDE!' : 'SHADOW GLIDE!', '#7f8cff');
      }
    },
    {
      id: "story:rival:niou",
      match() { return G.storyMode && this.rivalKey === 'niou'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // NIOU: IRON PUSH — physical shield plus a shove that stuns nearby rivals.
        const radius = this.isAwakened ? 200 : 150;
        for(const p of G.players){
          if(p.team === this.team || p.isControlImmune()) continue;
          if(dist(this, p) < radius){
            const ang = angleTo(this, p);
            const pushPower = this.isAwakened ? 20 : 15;
            p.vx += Math.cos(ang) * pushPower;
            p.vy += Math.sin(ang) * pushPower;
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 1.8 : 1.2);
            spawnParticles(p.x, p.y, '#ff7a59', 8);
          }
        }
        this.shieldTimer = Math.max(this.shieldTimer, this.isAwakened ? 3.5 : 2.5);
        this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
        this.vx *= 0.8; this.vy *= 0.8;
        spawnParticles(this.x, this.y, '#ff7a59', 28);
        G.cameraShake = Math.max(G.cameraShake || 0, 5);
        showAbilityNotif(this.isAwakened ? 'ABSOLUTE WALL!' : 'IRON PUSH!', '#ff7a59');
      }
    },
    {
      id: "story:rival:kitsunezato",
      match() { return G.storyMode && this.rivalKey === 'kitsunezato'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // KITSUNEZATO: PHANTOM FEINT — sharp lateral feint, stuns pursuers and
        // leaves afterimages while darting toward the goal.
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        const side = rng() < 0.5 ? 1 : -1;
        const perpAng = goalAng + side * Math.PI / 2;
        const forward = this.isAwakened ? 17 : 13;
        const lateral = this.isAwakened ? 16 : 12;
        this.vx += Math.cos(goalAng) * forward + Math.cos(perpAng) * lateral;
        this.vy += Math.sin(goalAng) * forward + Math.sin(perpAng) * lateral;
        this.dashTimer = Math.max(this.dashTimer, config.activeDuration);
        for(let i = 0; i < (this.isAwakened ? 3 : 2); i++){
          G.illusions.push({ x: this.x, y: this.y, vx: (rng()-0.5)*3, vy: (rng()-0.5)*3, life: 1.1, maxLife: 1.1 });
        }
        const stunRadius = this.isAwakened ? 130 : 95;
        for(const p of G.players){
          if(p.team === this.team || p.isControlImmune()) continue;
          if(dist(this, p) < stunRadius){
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 1.3 : 0.8);
            spawnParticles(p.x, p.y, '#ffb347', 6);
          }
        }
        spawnParticles(this.x, this.y, '#ffb347', 24);
        showAbilityNotif(this.isAwakened ? 'NINE TAILS!' : 'PHANTOM FEINT!', '#ffb347');
      }
    },
    {
      id: "story:rival:sendou",
      match() { return G.storyMode && this.rivalKey === 'sendou'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // SENDOU: STAR SHOT — a high-power, precise shot into the far corner.
        if(this.hasBall){
          this.doShoot(true);
          G.cameraShake = Math.max(G.cameraShake || 0, 8);
          for(let i = 0; i < 16; i++) spawnParticles(this.x, this.y, '#ffd166', 1);
          showAbilityNotif(this.isAwakened ? 'SUPER STAR SHOT!' : 'STAR SHOT!', '#ffd166');
        } else {
          const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
          const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
          const burst = this.isAwakened ? 16 : 12;
          this.vx += Math.cos(goalAng) * burst;
          this.vy += Math.sin(goalAng) * burst;
          this.dashTimer = Math.max(this.dashTimer, 0.7);
          spawnParticles(this.x, this.y, '#ffd166', 16);
          showAbilityNotif('STAR RUN!', '#ffd166');
        }
      }
    },
    {
      id: "story:rival:hayate",
      match() { return G.storyMode && this.rivalKey === 'hayate'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // HAYATE: READ INTERCEPT — opens his read window to claim passes, loose
        // balls and shots near him (resolved in Ball.update).
        this.interceptActive = Math.max(this.interceptActive, this.isAwakened ? 2.6 : 2.0);
        this.dashTimer = Math.max(this.dashTimer, 0.6);
        spawnParticles(this.x, this.y, '#88d8b0', 24);
        showAbilityNotif(this.isAwakened ? 'TOTAL READ!' : 'READ INTERCEPT!', '#88d8b0');
      }
    },
    {
      id: "rival:donlorenzo",
      match() { return this.rivalKey === 'donlorenzo'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.shieldTimer = Math.max(this.shieldTimer, this.isAwakened ? 4.0 : 2.5);
        this.commandRun = 1.5;
        spawnParticles(this.x, this.y, '#ffaa00', 15);
      }
    },
    {
      id: "rival:shiguma",
      match() { return this.rivalKey === 'shiguma'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        this.dashTimer = 2.0;
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        this.vx += Math.cos(goalAng) * 10; this.vy += Math.sin(goalAng) * 10;
        spawnParticles(this.x, this.y, '#888888', 8);
      }
    },
    // === PXG ABILITIES ===
    {
      id: "rival:rinpxg",
      match() { return this.rivalKey === 'rinpxg'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        if(this.isAwakened){
          // MASS DESTRUCTION: Guaranteed curved goal + stun ALL 1s + epic turquoise-green animation
          // 1. Stun ALL players on the field for 1 second
          for(const p of G.players){
            if(p === this) continue;
            if(p.isControlImmune()) continue;
            p.stunTimer = Math.max(p.stunTimer, 1.0);
            spawnParticles(p.x, p.y, '#2dd4a8', 5);
          }
          // 2. Epic turquoise-green particles explosion
          for(let i = 0; i < 60; i++) spawnParticles(this.x, this.y, i % 3 === 0 ? '#00ffcc' : (i % 3 === 1 ? '#2dd4a8' : '#0affce'), 1);
          G.cameraShake = 20;
          // 3. Guaranteed curved goal shot (like Shidou's guaranteed but curved)
          const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
          const gk = G.players.find(p => p.team !== this.team && p.type === 'goalkeeper');
          let aimY = FIELD.y + FIELD.h/2;
          if(gk){
            aimY = gk.y < FIELD.y + FIELD.h/2 ? (FIELD.y + FIELD.h/2 + GOAL_W/2 - 20) : (FIELD.y + FIELD.h/2 - GOAL_W/2 + 20);
          }
          const goalAng = angleTo(this, {x: goalX, y: aimY});
          G.ball.shoot(this, 32, goalAng, 3, 1.0, true);
          G.ball.vx = Math.cos(goalAng) * 32;
          G.ball.vy = Math.sin(goalAng) * 32;
          G.ball.vz = 3;
          G.ball.rinCurved = true;
          G.ball.rinFarPostY = aimY;
          G.ball.saeGuaranteed = true; // Use saeGuaranteed to bypass GK
          G.ball.massDestructionShot = true; // Turquoise-green visual
          G.cameraShake = 22;
          showAbilityNotif('⚡ MASS DESTRUCTION ⚡', '#2dd4a8');
          audio.shoot(); audio.cheer(0.35);
        } else {
          // Normal: Same as playable Rin's AWAKENED ability (mini dash + stun + curved shot)
          const dashDir = (Math.hypot(this.vx, this.vy) > 0.1) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
          this.vx += dashDir.x * 10;
          this.vy += dashDir.y * 10;
          for(const p of G.players){
            if(p.team === this.team) continue;
            if(p.isControlImmune()) continue;
            if(dist(this, p) < 130){ // More area than playable Rin
              p.stunTimer = Math.max(p.stunTimer, 2.0);
              spawnParticles(p.x, p.y, '#2dd4a8', 10);
            }
          }
          this.nagiCharge = 0.6;
          this.vx *= 0.7; this.vy *= 0.7;
          G.cameraShake = 10;
          spawnParticles(this.x, this.y, '#2dd4a8', 30);
          showAbilityNotif('PULVERIZE!', '#2dd4a8');
          audio.ability();
        }
      }
    },
    {
      id: "rival:loki",
      match() { return this.rivalKey === 'loki'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Loki: Phantom Sprint — massive speed burst + afterimages
        this.dashTimer = config.activeDuration;
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        const burstSpeed = this.isAwakened ? 20 : 16;
        this.vx += Math.cos(goalAng) * burstSpeed;
        this.vy += Math.sin(goalAng) * burstSpeed;
        // Afterimages
        for(let i = 0; i < (this.isAwakened ? 3 : 1); i++){
          G.illusions.push({x:this.x, y:this.y, vx:(rng()-0.5)*2, vy:(rng()-0.5)*2, life:1.5, maxLife:1.5});
        }
        spawnParticles(this.x, this.y, '#00e5ff', 25);
        G.cameraShake = 5;
        showAbilityNotif(this.isAwakened ? 'PHANTOM GOD!' : 'PHANTOM SPRINT!', '#00e5ff');
        audio.ability();
      }
    },
    {
      id: "rival:charles",
      match() { return this.rivalKey === 'charles'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Charles Chevalier: Perfect pass to Loki or Shidou (speed boost to receiver)
        const loki = G.players.find(p => p.team === this.team && p.rivalKey === 'loki');
        const shidou = G.players.find(p => p.team === this.team && p.rivalKey === 'shidou');
        const target = loki || shidou;
        if(target && this.hasBall){
          const ang = angleTo(this, target);
          const passPow = 14;
          G.ball.shoot(this, passPow, ang, 0, 0, true);
          G.ball.state = 'pass'; G.ball.uninterceptablePass = false; G.ball.passTarget = target; G.ball.perfectHoming = true; this.hasBall = false;
          // Slight speed boost to receiver
          target.dashTimer = Math.max(target.dashTimer, 1.5);
          // Epic pass particles
          for(let i = 0; i < 20; i++) spawnParticles(this.x, this.y, '#e0e060', 1);
          showAbilityNotif(this.isAwakened ? 'GENIUS LASER!' : 'LASER PASS!', '#e0e060');
        } else {
          spawnParticles(this.x, this.y, '#e0e060', 15);
          showAbilityNotif('LASER PASS!', '#e0e060');
        }
        audio.ability();
      }
    },
    {
      id: "rival:nanase",
      match() { return this.rivalKey === 'nanase'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Nanase: Interceptable pass to Rin PXG that gives 1s shield
        const rinpxg = G.players.find(p => p.team === this.team && p.rivalKey === 'rinpxg');
        if(rinpxg && this.hasBall){
          const passPow = 10;
          // Read the passing lane first: go over a defender with a lob when the
          // ground lane is blocked, and hold the ball if no lane is clean.
          const passType = this.choosePassType(rinpxg, { power: passPow });
          if(passType === 'lofted'){
            G.ball.pass(this, rinpxg, passPow, { passType: 'lofted' });
          } else if(passType === 'ground'){
            // Pass is interceptable (not perfectHoming)
            const ang = angleTo(this, rinpxg);
            G.ball.shoot(this, passPow, ang, 0, 0, true);
            G.ball.state = 'pass'; G.ball.passType = 'ground'; G.ball.uninterceptablePass = false; G.ball.passTarget = rinpxg; this.hasBall = false;
          }
          if(passType){
            // Rin PXG gets 1s shield when receiving
            rinpxg._nanaseShieldPending = true;
            spawnParticles(this.x, this.y, '#88ccaa', 15);
            showAbilityNotif(this.isAwakened ? 'PERFECT SHIELD PASS!' : 'SHIELD PASS!', '#88ccaa');
          } else {
            showAbilityNotif('LANE BLOCKED!', '#88ccaa');
          }
        } else {
          spawnParticles(this.x, this.y, '#88ccaa', 10);
          showAbilityNotif('SHIELD PASS!', '#88ccaa');
        }
        audio.ability();
      }
    },
    {
      id: "tokimitsu",
      match() { return this.charKey === 'tokimitsu'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Power Dash (normal) / Shield Charge (story): bulldoze past nearby
        // rivals; story mode also keeps a shield that blocks tackles.
        const dashDir = (Math.hypot(this.vx, this.vy) > 0.5) ? normalize({x:this.vx, y:this.vy}) : {x:Math.cos(this.facingAngle), y:Math.sin(this.facingAngle)};
        const dashSpeed = this.isAwakened ? 16 : 12;
        this.vx += dashDir.x * dashSpeed;
        this.vy += dashDir.y * dashSpeed;
        this.dashTimer = this.activeTimer;
        if(G.storyMode) this.shieldTimer = Math.max(this.shieldTimer, this.isAwakened ? 4.0 : 2.5);
        const pushRadius = this.isAwakened ? 200 : 160;
        for(const p of G.players){
          if(p.team === this.team) continue;
          if(p.isControlImmune()) continue;
          const d = dist(this, p);
          if(d < pushRadius){
            const ang = angleTo(this, p);
            const pushPower = this.isAwakened ? 22 : 16;
            p.vx += Math.cos(ang) * pushPower;
            p.vy += Math.sin(ang) * pushPower;
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 2.2 : 1.4);
            spawnParticles(p.x, p.y, '#44aa44', 10);
          }
        }
        G.cameraShake = 10;
        spawnParticles(this.x, this.y, '#44aa44', 35);
        if(G.storyMode){
          showAbilityNotif(this.isAwakened ? 'HERO SHIELD!' : 'SHIELD CHARGE!', this.isAwakened ? '#ff00ff' : '#44aa44');
        } else {
          showAbilityNotif(this.isAwakened ? 'HERO SHOT!' : 'POWER DASH!', this.isAwakened ? '#ff00ff' : '#44aa44');
        }
        audio.ability();
      }
    },
    {
      id: "story:naruhaya",
      match() { return this.charKey === 'naruhaya' && G.storyMode; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // PHANTOM PASS: lay the ball off to Barou, then vanish. While invisible
        // he is faster off the ball and steals it on contact (Player.update).
        const barou = G.players.find(p => p.team === this.team && p !== this && p.charKey === 'barou');
        let passed = false;
        if(this.hasBall && barou){
          passed = true;
          const ang = angleTo(this, barou);
          G.ball.shoot(this, 14, ang, 0, 0, true);
          G.ball.state = 'pass';
          G.ball.uninterceptablePass = true;
          G.ball.perfectHoming = true;
          G.ball.naruhayaPassTimer = 1.0;
          G.ball.passTarget = barou;
          this.hasBall = false;
        }
        this.invisibleTimer = Math.max(this.invisibleTimer, this.isAwakened ? config.awakenDuration * 0.75 : config.activeDuration);
        const carrier = G.ball && G.ball.owner;
        if(carrier && carrier.team !== this.team && dist(this, carrier) < 220){
          const ang = angleTo(this, carrier);
          this.vx += Math.cos(ang) * 8; this.vy += Math.sin(ang) * 8;
        }
        spawnParticles(this.x, this.y, '#9ad1d4', 24);
        showAbilityNotif(passed ? 'PHANTOM PASS!' : (this.isAwakened ? 'PERFECT PHANTOM!' : 'INVISIBLE STEAL!'), '#9ad1d4');
        audio.ability();
      }
    },
    {
      id: "rival:zantetsu",
      match() { return this.rivalKey === 'zantetsu'; },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Zantetsu: Same as Otoya (teleport forward)
        const dir = this.team === 'red' ? -1 : 1;
        this.x += dir * (this.isAwakened ? 180 : 100);
        this.x = clamp(this.x, FIELD.x + PLAYER_R, FIELD.x + FIELD.w - PLAYER_R);
        spawnParticles(this.x, this.y, config.color, 15);
        showAbilityNotif(this.isAwakened ? 'SHADOW NINJA!' : 'SHADOW STEP!', config.color);
        audio.ability();
      }
    },
    {
      id: "story:adam",
      match() { return G.storyMode && (this.charKey === 'adam' || this.charKey === 'luna' || this.charKey === 'dada' || this.charKey === 'pablo'); },
      execute(config, extra) {
        const nessTarget = extra ? extra.nessTarget : null;
        // Generic world-class ability for extra rivals without a dedicated kit
        // (the World Quintet): forward burst + small shockwave.
        const goalX = this.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
        const goalAng = angleTo(this, {x: goalX, y: FIELD.y + FIELD.h/2});
        const burst = this.isAwakened ? 16 : 12;
        this.vx += Math.cos(goalAng) * burst;
        this.vy += Math.sin(goalAng) * burst;
        this.dashTimer = Math.max(this.dashTimer, 0.9);
        const radius = this.isAwakened ? 190 : 150;
        for(const p of G.players){
          if(p.team === this.team || p.isControlImmune()) continue;
          if(dist(this, p) < radius){
            const ang = angleTo(this, p);
            p.vx += Math.cos(ang) * 10; p.vy += Math.sin(ang) * 10;
            p.stunTimer = Math.max(p.stunTimer, this.isAwakened ? 1.5 : 1.0);
            spawnParticles(p.x, p.y, config.color, 8);
          }
        }
        spawnParticles(this.x, this.y, config.color, 25);
        G.cameraShake = Math.max(G.cameraShake || 0, 6);
      }
    }
    ];

    function findHandler(player) {
      for (let i = 0; i < handlers.length; i++) {
        if (handlers[i].match.call(player)) return handlers[i];
      }
      return null;
    }

    function activate(player, config, extra) {
      const handler = findHandler(player);
      if (!handler) return false;
      handler.execute.call(player, config, extra);
      return true;
    }

    function getHandlerIds() {
      return handlers.map(h => h.id);
    }

    return {
      BALL_REQUIRED_KEYS,
      findHandler,
      activate,
      getHandlerIds
    };
  }

  return {
    BALL_REQUIRED_KEYS,
    createAbilityRegistry
  };
});
