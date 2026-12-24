(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLAIController = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  function createAIController(runtime) {
    const {
      constants, math, BLAI, G, ctx, camera,
      audio: SFX,
      rng = Math.random,
      helpers
    } = runtime;
    const {
      FIELD, AREA, GOAL_W, PLAYER_R, BALL_R,
      SAE_OFF_BALANCE_RANGE, DIFFICULTY
    } = constants;
    const { dist, lerp, clamp, angleTo, normalize } = math;
    const TACTICS = BLAI.TACTICS;
    const {
      getEffectiveDifficulty, showAbilityNotif, spawnParticles,
      getActivePlayer, addCombo
    } = helpers;

    function suppressControlEffects(p){
      if(p && p.heroKey === 'yukimiya' && p.yukimiyaControlImmune > 0){
        p.stunTimer = 0;
        p.slowTimer = 0;
        p.kuronaSlowTimer = 0;
        p.freezeTimer = 0;
      }
    }
    
    function getSlowMultiplier(p){
      if(!p) return 1;
      if(p.slowTimer > 0) return 0.3;
      if(p.kuronaSlowTimer > 0) return 0.55;
      return 1;
    }
    
    
    function getReactionTime(player, scale){
      const diff = DIFFICULTY[getEffectiveDifficulty()] || DIFFICULTY.normal;
      const base = player.team === 'red' ? (diff.reaction || 0.30) : 0.20;
      const jitter = 0.78 + rng() * 0.44; // ±22% so NPCs do not pivot in robotic unison
      return base * (scale == null ? 1 : scale) * jitter;
    }

    function applyReactionDelay(players, scale, predicate){
      if(!players) return;
      for(const p of players){
        if(!p || p.type === 'goalkeeper' || p.isHuman || p.isRemoteHuman) continue;
        if(predicate && !predicate(p)) continue;
        const delay = getReactionTime(p, scale);
        p.aiReactTimer = Math.max(p.aiReactTimer || 0, delay);
      }
    }

    function updateAI(player, dt){
      suppressControlEffects(player);
      if(player.isHuman || player.isRemoteHuman || player.stunTimer > 0 || player.nagiCharge > 0 || player.kiyoraSpinTimer > 0) return;
      if(player.freezeTimer > 0) return; // Frozen by awakened Rin's time freeze
      player.aiTimer -= dt;
      if(player.aiReactTimer > 0){
        player.aiReactTimer = Math.max(0, player.aiReactTimer - dt);
      }
      const goalX = player.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
      const ownGoalX = player.team === 'blue' ? FIELD.x : FIELD.x + FIELD.w;
      const isReacting = player.type !== 'goalkeeper' && player.aiReactTimer > 0;
    
      if(!isReacting && !player.isAwakened && player.awakening >= 100 && player.aiTimer <= 0){
        const isOwner = G.ball.owner === player;
        if((isOwner && dist(player, {x:goalX, y:FIELD.y+FIELD.h/2}) < 450) || (player.type === 'goalkeeper' && dist(player, G.ball) < 120)){
          player.isAwakened = true; player.awakening = 0; player.awakeningTimer = player.awakenDuration;
          showAbilityNotif('AWAKENING ' + player.getName(), '#ff00ff'); spawnParticles(player.x, player.y, '#ff00ff', 30);
          G.cameraShake = 8; SFX.awaken(); SFX.cheer(0.3);
        }
      }
    
      // SAE OFF-BALL DEFENSE: Off Balance freezes the ball carrier so Sae can win the ball.
      if(!isReacting && player.rivalKey === 'sae' && !player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0 && player.stunTimer <= 0 && player.freezeTimer <= 0){
        const owner = G.ball.owner;
        if(owner && owner.team !== player.team && !owner.isControlImmune() && dist(player, owner) <= SAE_OFF_BALANCE_RANGE && rng() < 0.45 * DIFFICULTY[getEffectiveDifficulty()].rivalAbility){
          player.useAbility();
          player.aiTimer = 1.0;
        }
      }
    
      // SAE OFF-BALL ATTACK: Genius Flow is now a rare, longer-cooldown tool.
      if(player.rivalKey === 'sae' && !player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0 && player.stunTimer <= 0 && player.freezeTimer <= 0){
        const owner = G.ball.owner;
        const teamHasBall = !!owner && owner.team === player.team;
        if(teamHasBall && rng() < 0.05 * DIFFICULTY[getEffectiveDifficulty()].rivalAbility){
          player.useAbility();
          player.aiTimer = 1.0;
        }
      }
    
      // SAE AWAKENED ON-BALL: Divine Destruction is his default attacking move.
      if(player.rivalKey === 'sae' && player.isAwakened && player.hasBall && !player.saeCombo && player.activeCd <= 0 && player.aiTimer <= 0 && player.stunTimer <= 0 && player.freezeTimer <= 0){
        const dToGoal = Math.abs(player.x - goalX);
        if(dToGoal < 1200 && rng() < 0.9 * DIFFICULTY[getEffectiveDifficulty()].rivalAbility){
          player.useAbility();
          player.aiTimer = 1.5;
        }
      }
    
      // === STORY CHAPTER 6: BLUE LOCK HEROES OFF THE BALL ===
      // Karasu and Niko are called up for the U20 match. Their AI only uses the
      // story kits, so normal matches keep their original behavior.
      if(G.storyMode && player.team === 'blue' && !player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0 && player.stunTimer <= 0 && player.freezeTimer <= 0){
        const owner = G.ball.owner;
        if(player.heroKey === 'karasu'){
          const carrierNear = owner && owner.team !== player.team && dist(player, owner) < 300;
          const looseNear = (G.ball.state === 'free' || G.ball.state === 'pass') && dist(player, G.ball) < 240;
          if((carrierNear || looseNear) && rng() < 0.45){
            player.useAbility();
            player.aiTimer = 0.9;
          }
        }
        if(player.heroKey === 'niko'){
          const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 230);
          const carrierNear = owner && owner.team !== player.team && dist(player, owner) < 230;
          if((opps.length >= 2 || (carrierNear && opps.length >= 1)) && rng() < 0.4){
            player.useAbility();
            player.aiTimer = 1.0;
          }
        }
      }
    
      if(player.type === 'goalkeeper'){
        const distToBall = dist(player, G.ball);
        const gkTarget = computeGoalkeeperTarget(player, distToBall);
        // NERF: Blue GK (Gagamaru) moves slower
        const gkSpeedMult = player.team === 'blue' ? 0.85 : 1.05;
        moveToward(player, gkTarget.x, gkTarget.y, gkTarget.speed * gkSpeedMult);
        if(G.ball.state === 'shot' && distToBall < PLAYER_R * player.size + BALL_R + 12 && G.ball.z < 35){
          // GUARANTEED SHOTS bypass saves entirely
          if(G.ball.shidouGuaranteed || G.ball.saeGuaranteed){
            // Cannot save this shot
            return;
          }
          let saveBonus = player.charKey === 'gagamaru' ? 0.08 : 0;
          // Difficulty: rival GK (red) saves more on hard/legendary; blue GK saves less (NERFED)
          const diffMod = player.team === 'red' ? DIFFICULTY[getEffectiveDifficulty()].rivalGKSave : DIFFICULTY[getEffectiveDifficulty()].blueGKSave - 0.08;
          let saveChance = clamp(0.85 - G.ball.shotPower * 0.04 + saveBonus + diffMod, 0.10, 0.90);
          
          if(G.ball.shidouShot) saveChance *= 0.35;
          
          if(G.ball.nagiAwakened){
            saveChance = 0; G.ball.vx *= 0.5; G.ball.vy *= 0.5; G.ball.vz = 0;
            const goalDir = player.team === 'blue' ? 1 : -1; G.ball.vx = goalDir * 6; G.ball.vy = (rng()-0.5)*3; G.ball.state = 'shot';
            spawnParticles(player.x, player.y, '#b14aed', 20); return;
          }
          if(G.ball.isagiAwakened) saveChance *= 0.2;
          if(rng() < saveChance){ G.ball.vx *= -0.3; G.ball.vy = (rng() - 0.5) * 4; G.ball.vz = 3; G.ball.state = 'free'; G.ball.uninterceptablePass = false; G.ball.perfectHoming = false; G.ball.naruhayaPassTimer = 0; G.ball.lastShooter = null; G.ball.lastPasser = null; G.ball.lastPassTime = 0; G.ball.spin = 0; G.ball.shidouShot = false; G.ball.shidouGuaranteed = false; G.ball.saeGuaranteed = false; G.ball.massDestructionShot = false; G.ball.rinCurved = false; G.ball.nagiAwakened = false; G.ball.isagiAwakened = false; G.ball.shotPower = 0; spawnParticles(player.x, player.y, '#ffff00', 15); G.cameraShake = 0; SFX.save(); SFX.cheer(0.18); G.recentSave = { team: player.team, timer: 3.0 }; }
        }
        if(player.hasBall && player.aiTimer <= 0){
          const GK_MAX_PASS_RANGE = 1150;
          const mates = G.players.filter(p => p.team === player.team && p.type !== 'goalkeeper');
          let best = null, bestScore = -Infinity;
          for(const m of mates){
            const d = dist(player, m);
            if(d < 40 || d > GK_MAX_PASS_RANGE) continue;
            const passType = player.choosePassType(m);
            if(!passType) continue;
            // Prefer open defenders/midfielders in build-up range over long hail-marys.
            const forwardDist = player.team === 'blue' ? (m.x - player.x) : (player.x - m.x);
            let score = forwardDist * 0.04 - d * 0.035;
            if(m.role === 'DEF' || m.role === 'MID') score += 8;
            if(passType === 'lofted') score -= 4;
            for(const opp of G.players){
              if(opp.team === player.team) continue;
              if(dist(m, opp) < 110) score -= 12;
            }
            if(score > bestScore){ bestScore = score; best = m; }
          }
          if(best && player.doPass(best)){ /* distributed to a teammate within GK range */ }
          else {
            // No safe target in range: clear the ball upfield as a loose clearance
            // rather than firing a laser-guided pass to a far striker.
            const clearDir = player.team === 'blue' ? 0 : Math.PI;
            const clearAng = clearDir + (rng() - 0.5) * 0.45;
            G.ball.shoot(player, 15, clearAng, 5.5, 0, false);
            G.ball.state = 'free';
          }
          player.aiTimer = 1.0;
        }
        return;
      }
    
      if(player.commandRun > 0){
        if(player.hasBall && dist(player, {x:goalX, y:FIELD.y+FIELD.h/2}) < 250){
          player.doShoot();
        }
        return;
      }
    
      const isOwner = G.ball.owner === player;
      const ballFree = G.ball.state === 'free' || G.ball.state === 'pass';
      const ballIsShot = G.ball.state === 'shot';
      const ctx = getTeamContext(player.team);
      // A pass in flight still belongs to the passing team: the attacking shape
      // must not collapse while the ball travels.
      const ourPassInFlight = G.ball.state === 'pass' && G.ball.passTarget && G.ball.passTarget.team === player.team;
      const teamHasBall = (G.ball.owner && G.ball.owner.team === player.team) || ourPassInFlight;
      const passIncoming = G.ball.state === 'pass' && G.ball.passTarget === player;
      // ISAGI AI: keep Direct Shot armed when he is dangerous in the rival area.
      if(player.charKey === 'isagi' && !player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0){
        const passIncoming = G.ball.state === 'pass' && G.ball.passTarget === player;
        const looseBallNear = G.ball.state === 'free' && dist(player, G.ball) < 150;
        const inRivalArea = player.team === 'blue'
          ? player.x > FIELD.x + FIELD.w - 900
          : player.x < FIELD.x + 900;
        if(passIncoming || looseBallNear || (inRivalArea && rng() < 0.35)){
          player.useAbility();
          player.aiTimer = 0.5;
        }
      }
      if(isOwner) handleBallOwner(player, dt, goalX);
      else if(passIncoming) handleReceivePass(player, dt, ctx);
      else if(isReacting){
        // Human reaction window: keep drifting toward the previous target with
        // reduced acceleration instead of snapping instantly to the new carrier.
        if(player.aiTarget){
          moveToTarget(player, player.aiTarget.x, player.aiTarget.y, 0.45, { arriveRadius: 40 });
        }
      }
      else if(teamHasBall) handleSupport(player, dt, goalX, ctx);
      else if(ballFree) handleChase(player, dt, ctx);
      else if(ballIsShot) handleShotReact(player, dt, ownGoalX, goalX, ctx);
      else handleDefend(player, dt, ownGoalX, ctx);
    }
    
    // === TACTICAL LAYER =======================================================
    // The team shape is computed once per frame and shared by every player, so
    // the block moves as one instead of as nine independent individuals.
    function getTeamContext(team){ return G.tactics[team]; }
    
    function updateTeamTactics(dt){
      const ball = G.ball;
      if(!ball) return;
      const owner = ball.owner;
      const loose = !owner && (ball.state === 'free' || ball.state === 'pass');
      const possessionTeam = owner ? owner.team : (ball.lastTouchTeam || null);
    
      // Lanes come from the formation slot, so custom formations are respected.
      for(const p of G.players){
        if(p.type === 'goalkeeper') continue;
        p.tacticalLane = BLAI.playerLane(p, FIELD);
      }
    
      // One shared prediction of the ball path for the whole frame.
      let path = null;
      if(loose){
        const friction = ball.state === 'pass'
          ? (ball.z > 0.5 ? 0.994 : 0.978)
          : (ball.z > 0.5 ? 0.990 : (ball.state === 'shot' ? 0.972 : 0.950));
        path = BLAI.predictBallPath(ball, FIELD, { friction: friction, horizon: TACTICS.interceptHorizon, step: TACTICS.interceptStep });
      }
      G.tactics.path = path;
    
      const prevOwner = G.tactics._lastBallOwner || null;
      const prevState = G.tactics._lastBallState || null;
      const ownerChanged = owner !== prevOwner;
      const becameLoose = prevState === 'owned' && (ball.state === 'free' || ball.state === 'shot');
      if(ownerChanged && owner){
        const turnover = !!(prevOwner && prevOwner.team !== owner.team);
        if(turnover){
          // Turnover! The team that just lost the ball needs a human beat to
          // recognize the steal before sprinting at the new carrier.
          applyReactionDelay(G.players, 1.0, p => p.team !== owner.team);
        } else {
          // New carrier on the opposing team (e.g. completed pass or loose pickup):
          // defenders take a shorter re-focus beat to pivot toward the new carrier.
          applyReactionDelay(G.players, 0.6, p => p.team !== owner.team);
        }
      } else if(becameLoose){
        // Ball suddenly deflected, shot, or knocked free: brief reaction beat
        // for field players before sprinting to the new loose trajectory.
        applyReactionDelay(G.players, 0.55);
      }
      G.tactics._lastBallOwner = owner || null;
      G.tactics._lastBallState = ball.state;

      const human = getActivePlayer();
      for(const team of ['blue','red']){
        const ctx = G.tactics[team];
        const dir = team === 'blue' ? 1 : -1;
        ctx.attackDir = dir;
        ctx.goalY = FIELD.y + FIELD.h/2;
        ctx.goalW = GOAL_W;
        ctx.ownGoalX = dir > 0 ? FIELD.x : FIELD.x + FIELD.w;
        ctx.oppGoalX = dir > 0 ? FIELD.x + FIELD.w : FIELD.x;
        ctx.ball.x = ball.x; ctx.ball.y = ball.y; ctx.ball.vx = ball.vx; ctx.ball.vy = ball.vy; ctx.ball.z = ball.z; ctx.ball.state = ball.state;
        ctx.lastTouchTeam = ball.lastTouchTeam || null;
        ctx.aggression = team === 'red' ? (DIFFICULTY[getEffectiveDifficulty()].tactical || 1) : 1;
        ctx.human = human;
        ctx.humanIsCarrier = !!(owner && owner.isHuman && owner.team === team);
        ctx.phase = owner ? (owner.team === team ? 'attack' : 'defend') : 'loose';
    
        // A change of possession opens a short transition window.
        ctx.counterPressTime = TACTICS.counterPressTime * ctx.aggression;
        ctx.counterPressPlayers = TACTICS.counterPressPlayers + (ctx.aggression > 1 ? 1 : 0);
        if(ctx.possessionTeam !== possessionTeam){
          if(ctx.possessionTeam) ctx.transitionTimer = ctx.counterPressTime;
          ctx.possessionTeam = possessionTeam;
        } else if(ctx.transitionTimer > 0){
          ctx.transitionTimer = Math.max(0, ctx.transitionTimer - dt);
        }
        ctx.looseTimer = loose ? ctx.looseTimer + dt : 0;
    
        ctx.teammates.length = 0; ctx.opponents.length = 0;
        for(const p of G.players){
          if(p.team === team) ctx.teammates.push(p); else ctx.opponents.push(p);
        }
        ctx.carrier = owner && owner.team === team ? owner : null;
    
        // Loose ball roles: who chases it and who covers him.
        ctx.chaser = null; ctx.cover = null; ctx.intercept = null;
        if(loose){
          const candidates = ctx.teammates.filter(p => p.type !== 'goalkeeper' && p.stunTimer <= 0 && p.freezeTimer <= 0 && p.nagiCharge <= 0 && p.kiyoraSpinTimer <= 0);
          const roles = BLAI.chooseLooseBallRoles(candidates, path, FIELD);
          ctx.chaser = roles.chaser; ctx.cover = roles.cover; ctx.intercept = roles.intercept;
        }
        // Team shape: attacking targets and defensive targets for every team mate.
        const helpers = ctx.teammates.filter(p => p.type !== 'goalkeeper' && !p.isHuman && !p.isRemoteHuman);
        ctx.attackTargets = BLAI.assignSupportTargets(helpers, ctx, FIELD);
        ctx.defenseTargets = BLAI.assignDefensiveTargets(helpers, ctx, FIELD);
        if(ctx.humanIsCarrier) applyHumanSupport(ctx);
      }
    }
    
    // Adjusts the shape when the human player is the one carrying the ball.
    function applyHumanSupport(ctx){
      const human = ctx.human;
      if(!human || !ctx.attackTargets) return;
      const helpers = [];
      ctx.attackTargets.forEach(function(t, p){ helpers.push(p); });
      if(!helpers.length) return;
    
      // Under pressure: the closest helper comes down to offer a short pass.
      let pressured = false;
      for(const o of ctx.opponents){ if(dist(o, human) < 115){ pressured = true; break; } }
      ctx.pressureOnHuman = pressured;
      if(pressured){
        let best = null, bestD = Infinity;
        for(const p of helpers){
          const t = ctx.attackTargets.get(p);
          if(!t || t.kind === 'rest') continue;
          // A helper that is already ahead of the human keeps his attacking spot:
          // the one that comes down is the player behind the play.
          if((t.x - human.x) * ctx.attackDir > 50) continue;
          const d = dist(p, human);
          if(d < bestD){ bestD = d; best = p; }
        }
        // Only a helper that is close enough can come down in time.
        if(best && bestD < 420){
          const t = ctx.attackTargets.get(best);
          const dir = ctx.attackDir;
          t.x = clamp(human.x - dir * 60, FIELD.x + 40, FIELD.x + FIELD.w - 40);
          t.y = clamp(human.y + (human.y > ctx.goalY ? -160 : 160), FIELD.y + 40, FIELD.y + FIELD.h - 40);
          t.kind = 'support';
        }
      }
    
      // Human wide: one forward attacks the near post, the other waits the cutback.
      const wide = Math.abs(human.y - ctx.goalY) > 200;
      const forwards = helpers.filter(p => p.role === 'FWD');
      if(wide && forwards.length >= 2){
        const boxX = ctx.oppGoalX - ctx.attackDir * TACTICS.strikerBoxDepth;
        const nearPostY = human.y < ctx.goalY ? ctx.goalY - 110 : ctx.goalY + 110;
        const farPostY = human.y < ctx.goalY ? ctx.goalY + 130 : ctx.goalY - 130;
        ctx.attackTargets.set(forwards[0], { x: boxX, y: nearPostY, kind: 'box' });
        ctx.attackTargets.set(forwards[1], { x: boxX - ctx.attackDir * 90, y: farPostY, kind: 'box' });
      }
    }
    
    // Steering helper: slows down when it arrives and sprints when the target is
    // far away, so the AI stops jittering around its position.
    function moveToTarget(player, tx, ty, factor, opts){
      const o = opts || {};
      const dx = tx - player.x, dy = ty - player.y;
      const d = Math.hypot(dx, dy);
      if(d < 6) return 0;
      let f = factor;
      if(o.arriveRadius && d < o.arriveRadius) f *= clamp(d / o.arriveRadius, 0.4, 1);
      if(o.sprintFactor && d > (o.sprintDistance || 99999)) f = Math.max(f, o.sprintFactor);
      f *= getSlowMultiplier(player);
      f = Math.min(f, TACTICS.maxSpeedFactor);
      moveToward(player, tx, ty, f);
      return f;
    }
    
    // === DEBUG OVERLAY (F3) ===
    // Shows the tactical shape: the target of every player, the predicted ball
    // path and the role each AI is playing.
    function toggleDebugAI(){ G.debugAI = !G.debugAI; showAbilityNotif(G.debugAI ? 'AI DEBUG ON' : 'AI DEBUG OFF', '#00e5ff'); }
    
    function drawAiDebug(){
      if(!G.debugAI) return;
      const path = G.tactics.path;
      if(path && path.points.length > 1){
        ctx.save();
        ctx.strokeStyle = 'rgba(255,235,59,0.6)';
        ctx.setLineDash([5, 7]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(path.points[0].x - camera.x, path.points[0].y - camera.y);
        for(let i = 1; i < path.points.length; i++){ ctx.lineTo(path.points[i].x - camera.x, path.points[i].y - camera.y); }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,235,59,0.95)';
        ctx.font = 'bold 11px Orbitron';
        ctx.fillText('PREDICT', path.points[0].x - camera.x + 8, path.points[0].y - camera.y - 8);
        ctx.restore();
      }
      ctx.save();
      ctx.font = 'bold 10px Orbitron';
      for(const p of G.players){
        if(p.isHuman || p.isRemoteHuman || !p.aiTarget) continue;
        const sx = p.x - camera.x, sy = p.y - camera.y;
        const tx = p.aiTarget.x - camera.x, ty = p.aiTarget.y - camera.y;
        const color = p.team === 'blue' ? 'rgba(0,217,255,0.9)' : 'rgba(255,46,99,0.9)';
        ctx.strokeStyle = color; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(tx, ty, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillText((p.aiTarget.kind || '').toUpperCase(), tx + 7, ty - 6);
      }
      ctx.restore();
    }
    
    // Goalkeeper positioning: stay on the line, but come out for a slow ball
    // inside the area and hunt the rebound after its own save.
    function computeGoalkeeperTarget(player, distToBall){
      const goalY = FIELD.y + FIELD.h/2;
      const ballComing = (player.team === 'blue' && G.ball.vx < -1) || (player.team === 'red' && G.ball.vx > 1);
      let targetY = goalY + (G.ball.y - goalY) * 0.4;
      targetY = clamp(targetY, goalY - GOAL_W/2 + 6, goalY + GOAL_W/2 - 6);
      let targetX = player.team === 'blue' ? FIELD.x + 35 : FIELD.x + FIELD.w - 35;
      let speed = 1.2;
      let kind = 'line';
    
      const claim = BLAI.gkClaimTarget(player, G.ball, G.tactics.path, FIELD, GOAL_W);
      if(claim){
        let rivalCloser = false;
        for(const o of G.players){
          if(o.team === player.team || o.type === 'goalkeeper') continue;
          if(dist(o, G.ball) < dist(player, G.ball) - 20){ rivalCloser = true; break; }
        }
        if(!rivalCloser){
          targetX = claim.x; targetY = claim.y; speed = TACTICS.gkRushSpeed; kind = 'claim';
          player.gkRushTimer = 0.8;
        }
      }
    
      if(kind === 'line' && G.recentSave.timer > 0 && G.recentSave.team === player.team && G.ball.state === 'free' && distToBall < 800){
        const reach = BLAI.reachablePoint(player, (G.tactics.path && G.tactics.path.points) || []);
        targetX = reach.point.x; targetY = reach.point.y; speed = TACTICS.gkRushSpeed; kind = 'rebound';
        player.gkRushTimer = 0.8;
      }
    
      if(kind === 'line'){
        if(distToBall < 120 && G.ball.z < 20){
          targetX = G.ball.x; targetY = G.ball.y;
          if(G.ball.owner && G.ball.owner.team !== player.team && G.ball.owner.receiveImmunity <= 0 && distToBall < PLAYER_R * (player.size + G.ball.owner.size) + 10 && player.canTackle()){
            player.tackle();
          }
        }
        if(ballComing && Math.abs(G.ball.x - player.x) < 300){ targetY = clamp(G.ball.y, goalY - GOAL_W/2 + 6, goalY + GOAL_W/2 - 6); }
      }
      player.aiTarget = { x: targetX, y: targetY, kind: kind };
      return { x: targetX, y: targetY, speed: speed };
    }
    
    // The receiver of a pass runs to the landing spot for high lofted passes,
    // or directly onto the ball once it is low and close so he claims it cleanly.
    function handleReceivePass(player, dt, ctx){
      if(G.ball && G.ball.passType === 'lofted' && G.ball.z > 24 && G.ball.passLandingX != null && G.ball.passLandingY != null){
        player.aiTarget = { x: G.ball.passLandingX, y: G.ball.passLandingY, kind: 'receive' };
        moveToTarget(player, G.ball.passLandingX, G.ball.passLandingY, 1.25, { arriveRadius: 16 });
        return;
      }
      if(G.ball && dist(player, G.ball) < 110 && G.ball.z < 26){
        player.aiTarget = { x: G.ball.x, y: G.ball.y, kind: 'receive' };
        moveToTarget(player, G.ball.x, G.ball.y, 1.25, { arriveRadius: 12 });
        return;
      }
      const points = (G.tactics.path && G.tactics.path.points) || [];
      const reach = BLAI.reachablePoint(player, points);
      const target = reach.point;
      player.aiTarget = { x: target.x, y: target.y, kind: 'receive' };
      moveToTarget(player, target.x, target.y, 1.25, { arriveRadius: 20 });
    }
    
    function handleBallOwner(player, dt, goalX){
      const dToGoal = Math.abs(player.x - goalX);
      const goalY = FIELD.y + FIELD.h/2;
      // Boost shooting chance for all rival players
      const isRival = player.team === 'red';
      const shootMult = isRival ? 2.5 : 1.0;
      const allyAI = player.team === 'blue' && !player.isHuman;
      const shootRange = allyAI ? 1100 : 450;
      const abilityRange = allyAI ? 2600 : 450;
    
      // Allied Hiori is eager to use Cold Pass when the human player is a good forward target
      if(player.heroKey === 'hiori' && player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0){
        const prevOwner = G.tactics._lastBallOwner || null;
      const prevState = G.tactics._lastBallState || null;
      const ownerChanged = owner !== prevOwner;
      const becameLoose = prevState === 'owned' && (ball.state === 'free' || ball.state === 'shot');
      if(ownerChanged && owner){
        const turnover = !!(prevOwner && prevOwner.team !== owner.team);
        if(turnover){
          // Turnover! The team that just lost the ball needs a human beat to
          // recognize the steal before sprinting at the new carrier.
          applyReactionDelay(G.players, 1.0, p => p.team !== owner.team);
        } else {
          // New carrier on the opposing team (e.g. completed pass or loose pickup):
          // defenders take a shorter re-focus beat to pivot toward the new carrier.
          applyReactionDelay(G.players, 0.6, p => p.team !== owner.team);
        }
      } else if(becameLoose){
        // Ball suddenly deflected, shot, or knocked free: brief reaction beat
        // for field players before sprinting to the new loose trajectory.
        applyReactionDelay(G.players, 0.55);
      }
      G.tactics._lastBallOwner = owner || null;
      G.tactics._lastBallState = ball.state;

      const human = getActivePlayer();
        const humanForward = human && human.team === player.team && human !== player &&
          (player.team === 'blue' ? human.x >= player.x - 250 : human.x <= player.x + 250);
        if(humanForward && rng() < 0.65){
          player.useAbility();
          player.aiTimer = 0.5;
          return;
        }
      }
    
      // Defensive story rivals do not need to be near the opposing goal to use
      // their kit: Aryu claims balls, Naruhaya passes to Barou and vanishes, and
      // Tokimitsu bulldozes anyone close to him.
      if(G.storyMode && player.activeCd <= 0 && player.aiTimer <= 0 && player.charKey){
        const defAbMult = player.rivalKey ? DIFFICULTY[getEffectiveDifficulty()].rivalAbility : (player.team === 'blue' && !player.isHuman ? 3.0 : 1);
        if(player.charKey === 'aryu'){
          const ball = G.ball;
          const ballClose = ball && (ball.state === 'shot' || ball.state === 'free') && ball.z < 70 &&
            dist(player, ball) < 170 && !(ball.lastShooter && ball.lastShooter.team === player.team);
          const carrier = G.players.some(p => p.team !== player.team && p.hasBall && dist(player, p) < 140);
          if((ballClose || carrier) && rng() < 0.35 * defAbMult){ player.useAbility(); player.aiTimer = 0.8; return; }
        }
        if(player.charKey === 'naruhaya'){
          const barou = G.players.some(p => p.team === player.team && p.charKey === 'barou');
          const carrier = G.players.some(p => p.team !== player.team && p.hasBall && dist(player, p) < 190);
          const chance = player.hasBall && barou ? 0.55 : (carrier ? 0.45 : 0.06);
          if(rng() < chance * defAbMult){ player.useAbility(); player.aiTimer = 0.8; return; }
        }
        if(player.charKey === 'tokimitsu'){
          const crowd = G.players.some(p => p.team !== player.team && dist(player, p) < 170);
          if(crowd && rng() < 0.30 * defAbMult){ player.useAbility(); player.aiTimer = 0.9; return; }
        }
      }
    
      // === STORY CHAPTER 6: U20 JAPÓN ON-BALL ABILITIES ===
      if(G.storyMode && player.team === 'red' && player.hasBall && player.activeCd <= 0 && player.aiTimer <= 0){
        const u20Mult = DIFFICULTY[getEffectiveDifficulty()].rivalAbility;
        if(player.rivalKey === 'neru' && dToGoal > 140){
          if(rng() < 0.30 * u20Mult){ player.useAbility(); player.aiTimer = 0.9; return; }
        }
        if(player.rivalKey === 'darai'){
          const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 220);
          if((opps.length >= 1 || dToGoal < 700) && rng() < 0.25 * u20Mult){ player.useAbility(); player.aiTimer = 0.9; return; }
        }
        if(player.rivalKey === 'niou'){
          const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 170);
          if(opps.length >= 1 && rng() < 0.30 * u20Mult){ player.useAbility(); player.aiTimer = 1.0; return; }
        }
        if(player.rivalKey === 'kitsunezato'){
          const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 190);
          if((opps.length >= 1 || dToGoal < 600) && rng() < 0.28 * u20Mult){ player.useAbility(); player.aiTimer = 0.9; return; }
        }
        if(player.rivalKey === 'sendou' && dToGoal < 520){
          if(rng() < 0.40 * u20Mult){ player.useAbility(); player.aiTimer = 1.0; return; }
        }
      }
    
      if(dToGoal < abilityRange && player.aiTimer <= 0){
        let chance = 0;
        if(dToGoal < shootRange){
          chance = 0.015 * shootMult;
          if(dToGoal < 350) chance = 0.04 * shootMult;
          if(dToGoal < 240) chance = 0.10 * shootMult;
          if(dToGoal < 140) chance = 0.25 * shootMult;
          if(dToGoal < 70) chance = 0.5 * shootMult;
          if(player.charKey === 'rin') chance *= 2.5;
          if(player.charKey === 'isagi' && dToGoal < 300) chance *= 2;
          if(player.rivalKey === 'shidou') chance *= 3.5;
          if(player.rivalKey === 'barou' || player.rivalKey === 'kunigami' || player.rivalKey === 'tokimitsu' ||
             (G.storyMode && (player.charKey === 'barou' || player.charKey === 'kunigami' || player.charKey === 'tokimitsu'))) chance *= 2.5;
          if(player.rivalKey === 'rinpxg') chance *= 3.0;
        }
    
        if(player.activeCd <= 0 && player.charKey){
          const abMult = player.rivalKey ? DIFFICULTY[getEffectiveDifficulty()].rivalAbility : (allyAI ? 3.0 : 1.0);
          if(player.charKey === 'rin' && dToGoal < 350){ if(rng() < 0.1 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.charKey === 'nagi' && dToGoal < 240){ if(rng() < 0.08 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.charKey === 'bachira'){
            const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < (allyAI ? 90 : 60));
            if(opps.length >= (allyAI ? 1 : 2) && rng() < 0.08 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; }
          }
          if(player.charKey === 'chigiri' && dToGoal > 100){
            const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < (allyAI ? 90 : 70));
            if(opps.length > 0 && rng() < 0.06 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; }
          }
          if(player.heroKey === 'yukimiya'){
            const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < (allyAI ? 90 : 60));
            if(opps.length > 0 && rng() < 0.06 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; }
          }
          if(player.heroKey === 'kurona' && dToGoal > 100){
            const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < (allyAI ? 90 : 70));
            if((allyAI || opps.length > 0) && rng() < 0.08 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; }
          }
          if(player.heroKey === 'hiori' && dToGoal > 180){ if(rng() < 0.05 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.heroKey === 'kaiser' && dToGoal < 450){ if(rng() < 0.10 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.heroKey === 'ness' && player.hasBall && dToGoal > 150 && player.findNessPassTarget()){ if(rng() < 0.06 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.heroKey === 'kiyora'){
            const ballOwner = G.ball.owner;
            const rivalHasBall = !!ballOwner && ballOwner.team !== player.team && dist(player, G.ball) < 200;
            if(player.hasBall || rivalHasBall){
              const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < (allyAI ? 110 : 90));
              if(opps.length > 0 && rng() < 0.08 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; }
            }
          }
          if(player.heroKey === 'kunigami' && dToGoal < 700){ if(rng() < 0.25 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'shidou' && dToGoal < 600){ if(rng() < 0.55 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'kunigami' && dToGoal < 600){ if(rng() < 0.35 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.charKey === 'barou' && dToGoal < 450){ if(rng() < 0.30 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'sae'){ 
            // Awakened Sae: Divine Destruction dribble + shot combo near goal.
            if(player.isAwakened && player.hasBall && player.team === 'red' && player.x < FIELD.x + FIELD.w/2){
              if(rng() < 0.95 * abMult){ player.useAbility(); player.aiTimer = 1.5; return; } 
            }
            const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 120); if(opps.length >= 1 && rng() < 0.30 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } 
          }
          if(player.rivalKey === 'reo' && dToGoal < 400){ if(rng() < 0.14 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'karasu' && dToGoal < 500){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 120); if(opps.length >= 1 && rng() < 0.18 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'otoya' && dToGoal > 100){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 80); if(opps.length >= 1 && rng() < 0.18 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'snuffy' && dToGoal < 500){ if(rng() < 0.15 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.charKey === 'aryu'){ const opps = G.players.filter(p => p.team !== player.team && p.hasBall && dist(player, p) < 100); if(opps.length > 0 && rng() < 0.20 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'niko'){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 200); if(opps.length >= 2 && rng() < 0.12 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'donlorenzo'){ const opps = G.players.filter(p => p.team !== player.team && p.hasBall && dist(player, p) < 250); if(opps.length > 0 && rng() < 0.22 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'shiguma' && dToGoal < 500){ if(rng() < 0.05 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          // === PXG AI TRIGGERS ===
          if(player.rivalKey === 'rinpxg' && dToGoal < 500){ if(rng() < 0.40 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'loki' && dToGoal < 400){ if(rng() < 0.15 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.hasBall && (player.rivalKey === 'adam' || player.rivalKey === 'luna' || player.rivalKey === 'dada' || player.rivalKey === 'pablo') && dToGoal < 500){ if(rng() < 0.20 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'charles' && dToGoal > 200){ if(rng() < 0.30 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'nanase' && dToGoal > 150){ if(rng() < 0.45 * abMult){ player.useAbility(); player.aiTimer = 0.5; return; } }
          if(player.charKey === 'tokimitsu' && dToGoal < 600){ if(rng() < 0.35 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(player.rivalKey === 'zantetsu' && dToGoal > 100){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 80); if(opps.length >= 1 && rng() < 0.18 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          // Chapter 6 called-up Blue Lock heroes when controlled by the AI.
          if(G.storyMode && player.heroKey === 'karasu'){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 160); if(opps.length >= 1 && rng() < 0.25 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
          if(G.storyMode && player.heroKey === 'niko'){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 180); if(opps.length >= 1 && rng() < 0.22 * abMult){ player.useAbility(); player.aiTimer = 1.0; return; } }
        }
        if(rng() < chance){ player.doShoot(); player.aiTimer = 1.0; return; } 
      }
      if(player.aiTimer <= 0){ const opps = G.players.filter(p => p.team !== player.team && dist(player, p) < 60); if(opps.length > 0 || dToGoal > 350){ const target = player.findBestPassTarget(); if(target && rng() < 0.05 && player.doPass(target)){ player.aiTimer = 1.0; return; } } }
      // KARASU, REO & AIKU: Immediately pass to best forward when they get the ball
      if((player.rivalKey === 'karasu' || player.rivalKey === 'reo' || player.rivalKey === 'aiku') && player.aiTimer <= 0 && dToGoal > 250){
        const forwards = G.players.filter(p => p.team === player.team && p !== player && p.type !== 'goalkeeper' && p.role === 'FWD');
        if(forwards.length > 0){
          // Find the forward closest to the opponent's goal with a clear lane
          const goalX = player.team === 'red' ? FIELD.x : FIELD.x + FIELD.w;
          let bestFwd = null, bestDist = Infinity;
          for(const f of forwards){
            const dF = Math.abs(f.x - goalX);
            if(dF >= bestDist) continue;
            if(!player.choosePassType(f)) continue;
            bestDist = dF; bestFwd = f;
          }
          if(bestFwd && rng() < 0.35 && player.doPass(bestFwd)){
            player.aiTimer = 1.0;
            return;
          }
        }
      }
      // CHARLES: Always pass to Loki or Shidou aggressively
      if(player.rivalKey === 'charles' && player.aiTimer <= 0 && player.hasBall){
        const loki = G.players.find(p => p.team === player.team && p.rivalKey === 'loki');
        const shidou = G.players.find(p => p.team === player.team && p.rivalKey === 'shidou');
        const target = loki || shidou;
        if(target && rng() < 0.40 && player.doPass(target)){
          player.aiTimer = 1.0;
          return;
        }
      }
      // NANASE: Frequently pass to Rin PXG
      if(player.rivalKey === 'nanase' && player.aiTimer <= 0 && player.hasBall){
        const rinpxg = G.players.find(p => p.team === player.team && p.rivalKey === 'rinpxg');
        if(rinpxg && rng() < 0.45 && player.doPass(rinpxg)){
          player.aiTimer = 0.5;
          return;
        }
      }
      let dir = normalize({x: goalX - player.x, y: goalY - player.y});
      for(const opp of G.players){ if(opp.team === player.team) continue; const d = dist(player, opp); if(d < 55){ const away = normalize({x: player.x - opp.x, y: player.y - opp.y}); dir.x += away.x * 0.6; dir.y += away.y * 0.6; } }
      dir = normalize(dir); let speed = player.speed * 0.95;
      speed *= getSlowMultiplier(player);
      if(player.activeTimer > 0 && player.charKey === 'chigiri') speed *= (player.isAwakened ? 1.7 : 1.3);
      if(player.activeTimer > 0 && player.charKey === 'bachira') speed *= 1.0; // No speed boost, only pushback
      if(player.activeTimer > 0 && player.heroKey === 'kiyora') speed *= (player.isAwakened ? 1.4 : 1.3);
      speed *= getIsagiDirectShotSpeedMult(player);
      if(player.rivalKey === 'sae' && player.saeFlowTimer > 0) speed *= 1.35;
      if(player.dashTimer > 0 && player.charKey === 'barou') speed *= 1.6;
      if(player.dashTimer > 0 && player.rivalKey === 'kunigami') speed *= 1.5;
      if(player.dashTimer > 0 && player.heroKey === 'yukimiya') speed *= 1.0; // No speed boost, only feint/stun
      player.vx += dir.x * speed * AI_MOVE_ACCEL; player.vy += dir.y * speed * AI_MOVE_ACCEL;
    }
    
    // === ATTACKING SUPPORT ===
    // The team shape is computed in updateTeamTactics; here every player just
    // walks to the spot reserved for him.
    function handleSupport(player, dt, goalX, ctx){
      const t = (ctx.attackTargets && ctx.attackTargets.get(player)) || null;
      if(!t){
        const owner = ctx.carrier || G.ball.owner;
        if(owner) moveToward(player, owner.x, owner.y, 0.9);
        return;
      }
      player.aiTarget = { x: t.x, y: t.y, kind: t.kind };
      let factor = (t.kind === 'run' || t.kind === 'box') ? TACTICS.supportRunSpeed : TACTICS.supportSpeed;
      // A team mate that is behind the play has to catch up with the attack.
      if(BLAI.behindBall(player, ctx) > TACTICS.supportSprintGap) factor = Math.max(factor, TACTICS.supportSprintFactor);
      moveToTarget(player, t.x, t.y, factor, {
        arriveRadius: TACTICS.arriveRadius
      });
    }
    
    // === LOOSE BALL ===
    // One player chases the ball, one covers him and everybody else keeps the
    // team shape instead of running back to their formation spots.
    function handleChase(player, dt, ctx){
      const ball = G.ball;
    
      // Our own pass in flight: the receiver goes for the ball, the rest keep
      // pushing forward instead of collapsing.
      if(ball.state === 'pass' && ball.passTarget && ball.passTarget.team === player.team){
        if(ball.passTarget === player){ handleReceivePass(player, dt, ctx); return; }
        const t = ctx.attackTargets && ctx.attackTargets.get(player);
        if(t){
          player.aiTarget = { x: t.x, y: t.y, kind: t.kind };
          moveToTarget(player, t.x, t.y, TACTICS.supportSpeed, { arriveRadius: TACTICS.arriveRadius });
          return;
        }
      }
    
      const rebound = ctx.looseTimer < TACTICS.chaseReboundTime || (G.recentSave.timer > 0 && G.recentSave.team === player.team);
      const ourBall = ctx.lastTouchTeam === player.team;
    
      // DON LORENZO: always goes straight for the ball carrier.
      if(player.rivalKey === 'donlorenzo' && ball.owner){
        moveToward(player, ball.owner.x, ball.owner.y, 1.3 * ctx.aggression);
        player.aiTarget = { x: ball.owner.x, y: ball.owner.y, kind: 'press' };
        if(ball.owner.receiveImmunity <= 0 && dist(player, ball.owner) < PLAYER_R * (player.size + ball.owner.size) + 12 && player.canTackle()){ player.tackle(); }
        return;
      }
    
      if(player === ctx.chaser){
        const distToBall = dist(player, ball);
        if(distToBall < TACTICS.chaseMaxDistance){
          const target = ctx.intercept || { x: ball.x, y: ball.y };
          player.aiTarget = { x: target.x, y: target.y, kind: 'chase' };
          const factor = (rebound ? TACTICS.chaseReboundBoost : TACTICS.chaseSpeed) * ctx.aggression;
          moveToTarget(player, target.x, target.y, factor, { arriveRadius: 30 });
          return;
        }
      }
    
      if(player === ctx.cover && !ourBall){
        const ownGoalX = ctx.ownGoalX;
        const tx = ownGoalX + (ball.x - ownGoalX) * TACTICS.coverRatio;
        const ty = ball.y + (ctx.goalY - ball.y) * TACTICS.coverRatio;
        player.aiTarget = { x: tx, y: ty, kind: 'cover' };
        moveToTarget(player, tx, ty, TACTICS.coverSpeed, { arriveRadius: 40 });
        return;
      }
    
      // Everybody else keeps the shape: the team that touched the ball last
      // pushes up, the other one recovers.
      const map = ourBall ? ctx.attackTargets : ctx.defenseTargets;
      const t = map && map.get(player);
      if(t){
        player.aiTarget = { x: t.x, y: t.y, kind: t.kind };
        let factor = ourBall ? TACTICS.supportSpeed : TACTICS.pressSpeed;
        if(!ourBall && BLAI.behindBall(player, ctx) > TACTICS.supportSprintGap) factor = Math.max(factor, TACTICS.recoverySpeed);
        moveToTarget(player, t.x, t.y, factor, {
          arriveRadius: TACTICS.arriveRadius
        });
        return;
      }
      moveToward(player, ball.x, ball.y, 0.9);
    }
    
    // === DEFENDING ===
    // The closest players press the carrier, the rest hold the defensive line and
    // everybody that pushed too far up comes back to the goal side of the ball.
    function handleDefend(player, dt, ownGoalX, ctx){
      const owner = G.ball.owner; if(!owner) return;
      const distToOwner = dist(player, owner);
      let closer = 0;
      for(const m of ctx.teammates){
        if(m === player || m.type === 'goalkeeper') continue;
        if(dist(m, owner) < distToOwner) closer++;
      }
      let markDist = 160; let pressSpeed = TACTICS.pressSpeed;
      const profile = BLAI.profileOf(player);
      // KARASU, REO & AIKU: Enhanced defensive behavior — larger range, faster press
      const isDefensiveHero = player.rivalKey === 'karasu' || player.rivalKey === 'reo' || player.rivalKey === 'aiku' ||
        (G.storyMode && player.heroKey === 'karasu');
      if(isDefensiveHero){ markDist = 350; pressSpeed = 1.3; }
      if(profile === 'centralDefender'){
        // Aiku and Karasu defend the middle: they only leave their zone to press
        // a carrier that enters it, otherwise they pick up their rival.
        markDist = 480; pressSpeed = 1.3;
      }
      else if(profile === 'hybrid'){
        // Reo steps out of his line to press and to start the counter attack.
        markDist = 380; pressSpeed = 1.3;
      }
      else if(profile === 'presser'){
        // Karasu is a defensive midfielder that hunts the ball: he presses from
        // far away and traps the carrier together with Reo.
        markDist = 520; pressSpeed = 1.3;
      }
      else if(profile === 'striker'){
        // Shidou and Barou press high and look for the counter attack.
        markDist = 300; pressSpeed = 1.1;
      }  if(ctx.transitionTimer > 0 && closer < ctx.counterPressPlayers){
        // Counter press: the ball is won back before the rival can build.
        markDist = TACTICS.counterPressMarkDist;
        pressSpeed = TACTICS.recoverySpeed;
      }
      else if(player.role === 'DEF') { markDist = Math.max(markDist, 360); pressSpeed = Math.max(pressSpeed, 1.2); }
      else if(player.role === 'MID') { markDist = Math.max(markDist, 300); pressSpeed = Math.max(pressSpeed, 1.1); }
      else if(player.role === 'FWD') { const oppHalf = player.team === 'blue' ? owner.x > FIELD.x + FIELD.w/2 : owner.x < FIELD.x + FIELD.w/2; if(oppHalf) { markDist = 220; pressSpeed = 1.05; } else { markDist = 160; pressSpeed = 0.95; } }
      pressSpeed *= ctx.aggression * getSlowMultiplier(player);
      // Right after a carrier wins/receives the ball, give a brief natural
      // breathing beat instead of full-speed swarm pressure.
      if(owner.receiveImmunity > 0) pressSpeed *= 0.85;
      pressSpeed = Math.min(pressSpeed, TACTICS.maxSpeedFactor);
      // A central defender does not chase the carrier all over the pitch: he
      // protects his zone and marks his rival. He does come out when the carrier
      // enters the zone he defends, which goes well past the goal area.
      const carrierInZone = Math.abs(owner.x - ctx.ownGoalX) < TACTICS.centralDefenderZone;
      const canPress = profile !== 'centralDefender' || carrierInZone || distToOwner < 180;
      if(distToOwner < markDist && canPress){
        // Two pressers trap the carrier: the second one covers his escape side.
        let trapOffset = 0;
        if(profile === 'presser' || profile === 'hybrid'){
          for(const m of ctx.teammates){
            if(m === player || m.type === 'goalkeeper') continue;
            const mp = BLAI.profileOf(m);
            if(mp !== 'presser' && mp !== 'hybrid') continue;
            if(dist(m, owner) < distToOwner){ trapOffset = 90; break; }
          }
        }
        const tx = owner.x, ty = owner.y + (trapOffset ? (owner.y > ctx.goalY ? -trapOffset : trapOffset) : 0);
        player.aiTarget = { x: tx, y: ty, kind: 'press' };
        moveToward(player, tx, ty, pressSpeed);
        if(owner.receiveImmunity <= 0 && distToOwner < PLAYER_R * (player.size + owner.size) + 10 && player.canTackle()){ player.tackle(); }
        return;
      }
      if(distToOwner < markDist){
        player.aiTarget = { x: owner.x, y: owner.y, kind: 'press' };
        moveToward(player, owner.x, owner.y, pressSpeed);
        if(owner.receiveImmunity <= 0 && distToOwner < PLAYER_R * (player.size + owner.size) + 10 && player.canTackle()){ player.tackle(); }
        return;
      }
      const t = ctx.defenseTargets && ctx.defenseTargets.get(player);
      if(t){
        player.aiTarget = { x: t.x, y: t.y, kind: t.kind };
        let factor = pressSpeed * 0.9;
        // A player that pushed too far up sprints back to his position.
        if(BLAI.behindBall(player, ctx) > TACTICS.supportSprintGap) factor = Math.max(factor, TACTICS.recoverySpeed);
        moveToTarget(player, t.x, t.y, factor, { arriveRadius: TACTICS.arriveRadius });
        return;
      }
      const bp = getBasePos(player);
      const tx = bp.x + (G.ball.x - bp.x) * 0.45; const ty = bp.y + (G.ball.y - bp.y) * 0.55;
      moveToward(player, tx, ty, pressSpeed * 0.85);
    }
    
    // === SHOT REACTION: AI behavior when ball is in 'shot' state (no owner) ===
    function handleShotReact(player, dt, ownGoalX, goalX, ctx){
      const ballGoingToOwnGoal = (player.team === 'blue' && G.ball.vx < -0.5) || (player.team === 'red' && G.ball.vx > 0.5);
      const ballGoingToOppGoal = (player.team === 'blue' && G.ball.vx > 0.5) || (player.team === 'red' && G.ball.vx < -0.5);
    
      // If shot is heading toward own goal, defenders/mid track back urgently
      if(ballGoingToOwnGoal && !G.ball.shidouGuaranteed && !G.ball.saeGuaranteed){
        if(player.role === 'DEF' || player.role === 'MID'){
          // Move toward a position between ball trajectory and own goal
          const t = Math.max(0, Math.min(1, (ownGoalX - G.ball.x) / Math.max(1, Math.abs(G.ball.vx) * 15)));
          const predictedY = G.ball.y + G.ball.vy * t * 15;
          const targetX = ownGoalX + (G.ball.x - ownGoalX) * 0.3;
          const targetY = clamp(predictedY, FIELD.y + FIELD.h/2 - GOAL_W/2 - 40, FIELD.y + FIELD.h/2 + GOAL_W/2 + 40);
          const speed = player.team === 'red' ? 1.25 : 1.0;
          player.aiTarget = { x: targetX, y: targetY, kind: 'block' };
          moveToward(player, targetX, targetY, speed * ctx.aggression);
          return;
        }
        if(player.role === 'FWD'){
          // Forwards lightly shift back toward center
          const bp = getBasePos(player);
          const tx = bp.x + (G.ball.x - bp.x) * 0.2;
          const ty = bp.y + (G.ball.y - bp.y) * 0.25;
          player.aiTarget = { x: tx, y: ty, kind: 'recover' };
          moveToward(player, tx, ty, 0.7);
          return;
        }
      }
    
      // If shot is heading toward opponent's goal (teammate shot), position for rebound
      if(ballGoingToOppGoal){
        if(player.role === 'FWD'){
          // Forwards push toward the goal area for rebounds
          const t = Math.max(0, Math.min(1, (goalX - G.ball.x) / Math.max(1, Math.abs(G.ball.vx) * 15)));
          const predictedY = G.ball.y + G.ball.vy * t * 15;
          const targetX = goalX + (G.ball.x - goalX) * 0.15;
          const targetY = clamp(predictedY + (rng() - 0.5) * 60, FIELD.y + 40, FIELD.y + FIELD.h - 40);
          player.aiTarget = { x: targetX, y: targetY, kind: 'rebound' };
          moveToward(player, targetX, targetY, 1.1);
          return;
        }
      }
    
      // Otherwise keep the team shape instead of drifting to the base position.
      const map = ctx.lastTouchTeam === player.team ? ctx.attackTargets : ctx.defenseTargets;
      const t = map && map.get(player);
      if(t){
        player.aiTarget = { x: t.x, y: t.y, kind: t.kind };
        moveToTarget(player, t.x, t.y, 1.0, { arriveRadius: TACTICS.arriveRadius });
        return;
      }
      const bp = getBasePos(player);
      const tx = bp.x + (G.ball.x - bp.x) * 0.3;
      const ty = bp.y + (G.ball.y - bp.y) * 0.35;
      moveToward(player, tx, ty, 0.8);
    }
    
    function checkAikuIntercept(){
      const abMult = DIFFICULTY[getEffectiveDifficulty()].rivalAbility;
      for(const p of G.players){
        if(p.rivalKey !== 'aiku' || p.activeCd > 0 || p.stunTimer > 0 || p.isHuman || p.isRemoteHuman) continue;
        if(G.ball.state === 'shot' && G.ball.z < 40){
          const ballGoingToGoal = (p.team === 'red' && G.ball.vx < -1) || (p.team === 'blue' && G.ball.vx > 1);
          if(ballGoingToGoal){
            // He reads the shot: as soon as he detects that it is going to pass
            // near him, he raises the wall to block it.
            if(BLAI.shotPassesNear(p, G.ball) && rng() < 0.85){
              p.useAbility();
              p.aiTimer = 0.8;
              continue;
            }
            if(dist(p, G.ball) < 500 && rng() < 0.30){
              p.useAbility();
            }
          }
        }
        // Aiku also proactively uses intercept when an opponent ball carrier is near
        if(G.ball.owner && G.ball.owner.team !== p.team && p.aiTimer <= 0){
          const ownGoalX = p.team === 'red' ? FIELD.x + FIELD.w : FIELD.x;
          const dToOwnGoal = Math.abs(G.ball.owner.x - ownGoalX);
          if(dToOwnGoal < 900 && dist(p, G.ball.owner) < 300 && rng() < 0.3){
            p.useAbility(); p.aiTimer = 1.0;
          }
        }
        // ...and when a loose ball is nearby, even if nobody owns it.
        if(!G.ball.owner && (G.ball.state === 'free' || G.ball.state === 'pass') &&
           p.aiTimer <= 0 && dist(p, G.ball) < 200 && rng() < 0.18 * abMult){
          p.useAbility(); p.aiTimer = 1.0;
        }
      }
    }
    
    // === KARASU & REO DEFENSIVE ABILITY TRIGGERS ===
    function checkDefensiveAbilities(){
      const abMult = DIFFICULTY[getEffectiveDifficulty()].rivalAbility;
      // === STORY INTERCEPT/CATCH LOOSE-BALL TRIGGERS (ARYU & HAYATE) ===
      // They read a loose ball near them and activate their intercept window
      // even when nobody owns the ball. Their kits stay story-only and can be on
      // either team, so this pass is not limited to red rivals.
      if(G.storyMode && G.ball){
        for(const p of G.players){
          if(p.activeCd > 0 || p.hasBall || p.isHuman || p.isRemoteHuman || p.stunTimer > 0) continue;
          if(p.charKey === 'aryu'){
            if(p.aryuReachCd > 0) continue;
            const looseNear = (G.ball.state === 'free' || G.ball.state === 'pass' || G.ball.state === 'shot') &&
              G.ball.z < 70 && dist(p, G.ball) < 220;
            const ownAttack = (G.ball.state === 'pass' &&
              ((G.ball.passTarget && G.ball.passTarget.team === p.team) || (G.ball.lastPasser && G.ball.lastPasser.team === p.team))) ||
              (G.ball.state === 'shot' && G.ball.lastShooter && G.ball.lastShooter.team === p.team);
            if(looseNear && !ownAttack && rng() < 0.35 * abMult){
              p.useAbility();
              p.aiTimer = 0.8;
            }
          } else if(p.rivalKey === 'hayate'){
            const looseNear = (G.ball.state === 'free' || G.ball.state === 'pass' || G.ball.state === 'shot') &&
              G.ball.z < 60 && dist(p, G.ball) < 300;
            const ownAttack = (G.ball.state === 'pass' &&
              ((G.ball.passTarget && G.ball.passTarget.team === p.team) || (G.ball.lastPasser && G.ball.lastPasser.team === p.team))) ||
              (G.ball.state === 'shot' && G.ball.lastShooter && G.ball.lastShooter.team === p.team);
            if(looseNear && !ownAttack && rng() < 0.35 * abMult){
              p.facingAngle = angleTo(p, G.ball);
              p.useAbility();
              p.aiTimer = 1.2;
            }
          }
        }
      }
      for(const p of G.players){
        if(p.team !== 'red' || p.activeCd > 0 || p.hasBall || p.isHuman || p.isRemoteHuman) continue;
        if(p.aiReactTimer > 0) continue;
        
        // KARASU: CROW DEFENSE — speed boost and steal on contact, used to hunt
        // the rival carrier or to reach a loose ball faster.
        if(p.rivalKey === 'karasu'){
          const owner = G.ball.owner;
          if(owner && owner.team !== p.team){
            const dToOwner = dist(p, owner);
            // Trigger when the enemy carrier is close enough to be robbed.
            if(dToOwner < 280 && rng() < 0.22 * abMult){
              p.useAbility();
              p.aiTimer = 1.5;
            }
          }
          // Also use it to run down a loose ball.
          if((G.ball.state === 'free' || G.ball.state === 'pass') && dist(p, G.ball) < 220 && rng() < 0.14 * abMult){
            p.useAbility();
            p.aiTimer = 1.0;
          }
        }
        
        // AIKU: Use iron wall intercept when enemy ball carrier is nearby (defensive playstyle)
        if(p.rivalKey === 'aiku'){
          const owner = G.ball.owner;
          if(owner && owner.team !== p.team){
            const dToOwner = dist(p, owner);
            if(dToOwner < 260 && rng() < 0.28 * abMult){
              p.useAbility();
              p.aiTimer = 1.5;
            }
          }
        }
    
        // KUNIGAMI: Use power dash when near enemies (works with or without ball)
        if(p.rivalKey === 'kunigami'){
          // When near enemy ball carrier — dash into them
          const owner = G.ball.owner;
          if(owner && owner.team !== p.team){
            const dToOwner = dist(p, owner);
            if(dToOwner < 250 && rng() < 0.20 * abMult){
              // Face toward the ball carrier before dashing
              p.facingAngle = angleTo(p, owner);
              p.useAbility();
              p.aiTimer = 1.5;
            }
          }
          // When ball is free and nearby — dash toward it and push anyone near
          if((G.ball.state === 'free' || G.ball.state === 'pass') && dist(p, G.ball) < 200){
            const nearOpps = G.players.filter(o => o.team !== p.team && dist(p, o) < 200);
            if(nearOpps.length > 0 && rng() < 0.18 * abMult){
              p.facingAngle = angleTo(p, G.ball);
              p.useAbility();
              p.aiTimer = 1.2;
            }
          }
          // When enemies are very close even without ball nearby — use as pure physical push
          if(!owner){
            const nearOpps = G.players.filter(o => o.team !== p.team && dist(p, o) < 120);
            if(nearOpps.length > 0 && rng() < 0.12 * abMult){
              p.facingAngle = angleTo(p, nearOpps[0]);
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
        }
    
        // REO: Use copycat steal when near enemy ball carrier
        if(p.rivalKey === 'reo'){
          const owner = G.ball.owner;
          if(owner && owner.team !== p.team){
            const dToOwner = dist(p, owner);
            // More aggressive: use when somewhat close to ball carrier
            if(dToOwner < 180 && rng() < 0.12 * abMult){
              p.useAbility();
              p.aiTimer = 1.5;
            }
          }
          // When ball is free, dash toward it and potentially steal
          if(G.ball.state === 'free' && dist(p, G.ball) < 150 && rng() < 0.10 * abMult){
            p.useAbility();
            p.aiTimer = 1.0;
          }
        }
    
        // === STORY CHAPTER 6: U20 JAPÓN DEFENSIVE ABILITIES ===
        if(G.storyMode){
          if(p.rivalKey === 'niou'){
            const owner = G.ball.owner;
            if(owner && owner.team !== p.team && dist(p, owner) < 200 && rng() < 0.30 * abMult){
              p.useAbility();
              p.aiTimer = 1.2;
            } else if((G.ball.state === 'free' || G.ball.state === 'pass') && dist(p, G.ball) < 190 && rng() < 0.18 * abMult){
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
          if(p.rivalKey === 'hayate'){
            const owner = G.ball.owner;
            const carrierNear = owner && owner.team !== p.team && dist(p, owner) < 240;
            if(carrierNear && rng() < 0.35 * abMult){
              p.facingAngle = angleTo(p, G.ball);
              p.useAbility();
              p.aiTimer = 1.2;
            }
          }
          if(p.rivalKey === 'neru'){
            const owner = G.ball.owner;
            const looseNear = (G.ball.state === 'free' || G.ball.state === 'pass') && dist(p, G.ball) < 220;
            const carrierNear = owner && owner.team !== p.team && dist(p, owner) < 220;
            if((looseNear || carrierNear) && rng() < 0.28 * abMult){
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
          if(p.rivalKey === 'darai'){
            const owner = G.ball.owner;
            const looseNear = (G.ball.state === 'free' || G.ball.state === 'pass') && dist(p, G.ball) < 220;
            const carrierNear = owner && owner.team !== p.team && dist(p, owner) < 200;
            if((looseNear || carrierNear) && rng() < 0.24 * abMult){
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
          if(p.rivalKey === 'kitsunezato'){
            const owner = G.ball.owner;
            const carrierNear = owner && owner.team !== p.team && dist(p, owner) < 170;
            if(carrierNear && rng() < 0.22 * abMult){
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
          if(p.rivalKey === 'sendou'){
            const owner = G.ball.owner;
            const carrierNear = owner && owner.team !== p.team && dist(p, owner) < 150;
            if(carrierNear && rng() < 0.18 * abMult){
              p.useAbility();
              p.aiTimer = 1.0;
            }
          }
        }
      }
    }
    
    // Movement is acceleration based. Player.update damps the velocity by 0.82
    // every step, so the terminal speed is accel / (1 - 0.82) * 60. Keeping the AI
    // below the human value makes the NPCs slower and less frantic without touching
    // every tactical factor.
    const HUMAN_MOVE_ACCEL = 0.17;
    const AI_MOVE_ACCEL = 0.11;
    
    function moveToward(player, tx, ty, factor) {
      const dx = tx - player.x;
      const dy = ty - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        let speed = player.speed * factor * getIsagiDirectShotSpeedMult(player);
        if (player.rivalKey === 'sae' && player.saeFlowTimer > 0) speed *= 1.35;
        player.vx += (dx / d) * speed * AI_MOVE_ACCEL;
        player.vy += (dy / d) * speed * AI_MOVE_ACCEL;
      }
    }
    
    function getIsagiDirectShotSpeedMult(player){
      return player && player.charKey === 'isagi' && player.isagiAutoTimer > 0
        ? (player.isAwakened ? 1.3 : 1.2)
        : 1;
    }
    function getBasePos(player) {
      if (player.team === 'blue' && player.formationHome) {
        return { x: player.formationHome.x, y: player.formationHome.y };
      }
      const t = player.team === 'blue' ? 1 : -1;
      const cx = FIELD.x + FIELD.w / 2;
      let baseX = cx;
      if (player.role === 'DEF') baseX = cx - t * 1050;
      else if (player.role === 'MID') baseX = cx - t * 520;
      else if (player.role === 'FWD') baseX = cx - t * 120;
      const baseY = FIELD.y + FIELD.h / 2 + (player.y - (FIELD.y + FIELD.h / 2)) * 0.5;
      return { x: baseX, y: baseY };
    }

    return {
      HUMAN_MOVE_ACCEL,
      AI_MOVE_ACCEL,
      suppressControlEffects,
      getSlowMultiplier,
      updateAI,
      getTeamContext,
      updateTeamTactics,
      applyHumanSupport,
      moveToTarget,
      toggleDebugAI,
      drawAiDebug,
      computeGoalkeeperTarget,
      handleReceivePass,
      handleBallOwner,
      handleSupport,
      handleChase,
      handleDefend,
      handleShotReact,
      checkAikuIntercept,
      checkDefensiveAbilities,
      moveToward,
      getIsagiDirectShotSpeedMult,
      getBasePos
    };
  }

  return { createAIController };
});
