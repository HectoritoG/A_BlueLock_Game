(function() {
  'use strict';

  // === SHARED CORE (classic bridge until main.js is modularized) ===
  const {
    HEROES, RIVALS, RIVAL_GK_NAMES, RIVAL_ROLE_OVERRIDES, MATCHES, MATCH_ORDER, STORY, STORY_DIFFICULTY,
    FIELD, AREA, SMALL_AREA, PENALTY_SPOT, PENALTY_ARC_R, CENTER_CIRCLE_R, CORNER_ARC_R,
    GOAL_W, GOAL_DEPTH, PLAYER_R, BALL_R, MATCH_TIME,
    AWAKEN_CHARGE_EXTRA_TIME, SHOT_CHARGE_TIME, SAE_OFF_BALANCE_RANGE,
    SHOT_MIN_POWER, DIFFICULTY, BLUE_ROLES, FORMATION_STORAGE_PREFIX,
    FORMATION_DEFAULT_SLOTS, POWERUP_TYPES, MAX_PARTICLES
  } = window.BLConstants;
  const { dist, pointToSegmentDistance, lerp, clamp, angleTo, normalize } = window.BLMath;
  const { visualRng } = window.BLRng;
  const simRng = () => Math.random();
  const { createMatchState } = window.BLMatchState;
  const BLAI = window.BLAI;
  const TACTICS = BLAI.TACTICS;
  const BLNetTransport = window.BLNetTransport;
  const BLRoom = window.BLRoom;
  const BLSnapshot = window.BLNetSnapshot;
  const BLLobby = window.BLLobby;
  
  // === CHARACTER PORTRAITS & VFX SPRITES ===
  const { charImages: CHAR_IMAGES, vfx: VFX_SPRITES } = window.BLSprites.createSprites({
    Image,
    document
  });
  
  
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  
  let W = window.innerWidth, H = window.innerHeight, camX = 0, camY = 0;
  let GAME_SCALE = 1.0; // 1.0 = normal, <1.0 = zoomed out (more visible)
  
  
  const session = window.BLSession.createLocalSession({
    createMatchState,
    options: {
      isMobile: ('ontouchstart' in window || navigator.maxTouchPoints > 0),
      matchDuration: MATCH_TIME
    }
  });
  const G = session.state;
  G.netMode = 'local';
  G.localPlayerId = null;
  G.remoteGuestId = null;
  // Story chapters force hard rivals regardless of the menu difficulty.
  function getEffectiveDifficulty(){
    return G.storyMode ? STORY_DIFFICULTY : (G.difficulty || 'normal');
  }
  const hud = window.BLHud.createHud({
    G,
    HEROES,
    RIVALS,
    FIELD,
    POWERUP_TYPES,
    clamp,
    getActivePlayer,
    getMVP,
    camera: {
      get x() { return camX; },
      get y() { return camY; },
      get scale() { return GAME_SCALE; }
    }
  });
  const {
    updateScoreUI, updateTimerUI, updateHeroPanel, updateCooldownUI,
    updateShotChargeUI, showAbilityNotif, updatePosIndicator,
    updateBallOwnerTag, updatePossessionBar, showMatchStats,
    showPowerupHud, updatePowerupHud, clearPowerupHud
  } = hud;
  const keys = {};
  
  // === PRIVATE 1v1 NETWORK SESSION ===
  let netRoom = null;
  let netRole = null;
  let netMatchReady = false;
  let netInputTimer = 0;
  let netSnapshotAt = 0;
  let netLatestSnapshot = null;
  let netRemoteInput = { up:false, down:false, left:false, right:false };
  let netRemoteActions = [];
  let netHostLeft = false;
  let lobby = null;
  let rafScheduled = false;
  const NET_INPUT_INTERVAL = 1 / 30;
  const NET_SNAPSHOT_INTERVAL = 1 / 15;
  // The tactical context is rebuilt at 30 Hz while the movement and the
  // per-player decisions keep running at display rate.
  const TACTICS_TICK_INTERVAL = 1 / 30;
  const netInterpolator = window.BLNetInterpolation
    ? window.BLNetInterpolation.createSnapshotInterpolator({ delayMs: 90 })
    : { push: function(){}, sample: function(){ return null; }, reset: function(){} };
  
  // === FORMATION SYSTEM ===
  const formationSystem = window.BLFormation.createFormationSystem({
    constants: window.BLConstants,
    math: window.BLMath,
    G,
    storage: typeof localStorage !== 'undefined' ? localStorage : null
  });
  const {
    getFormationFieldHeroes, orderLineupKeys, normalizeStoryLineup,
    getStoryBlueLineup, getStoryBlueSlots, getActiveRedRoster, getActiveRedSlots,
    getBlueFormation, getFormationStorageKey, formationPosToAbsolute,
    absoluteToFormationPos, loadFormationPositions, saveFormationPositions,
    clearFormationPositions, getFormationWithGK, getDefaultFormationPositions,
    clampFormationPosition
  } = formationSystem;
  
  const formationEditorApi = window.BLFormationEditor.createFormationEditor({
    G,
    MATCHES,
    HEROES,
    charImages: CHAR_IMAGES,
    formation: formationSystem,
    getMenuMatchId: () => getMenuMatchId(),
    audio: { get ctx() { return SFX.ctx; }, ui: () => SFX.ui() },
    document
  });
  const formationEditor = formationEditorApi.state;
  const {
    openFormationEditor, closeFormationEditor, saveFormationEditor,
    resetFormationEditor, setupFormationEditor, renderFormationEditor
  } = formationEditorApi;
  
  // === MATCH STATS HELPERS ===
  function trackShot(player){
    if(!player) return;
    const team = player.team;
    if(team === 'blue') G.stats.shotsBlue++; else G.stats.shotsRed++;
    const ck = player.charKey;
    if(ck){
      if(!G.stats.playerStats[ck]) G.stats.playerStats[ck] = {goals:0, shots:0, tackles:0, assists:0, name:player.getName(), team};
      G.stats.playerStats[ck].shots++;
    }
  }
  function trackPass(player){
    if(!player) return;
    if(player.team === 'blue') G.stats.passesBlue++; else G.stats.passesRed++;
  }
  function trackTackle(player){
    if(!player) return;
    if(player.team === 'blue') G.stats.tacklesBlue++; else G.stats.tacklesRed++;
    const ck = player.charKey;
    if(ck){
      if(!G.stats.playerStats[ck]) G.stats.playerStats[ck] = {goals:0, shots:0, tackles:0, assists:0, name:player.getName(), team:player.team};
      G.stats.playerStats[ck].tackles++;
    }
  }
  function getMatchObjective(matchId){
    const match = MATCHES[matchId || G.selectedMatch];
    return (match && match.objective) ? match.objective : null;
  }
  function updateObjectiveHud(){
    const el = document.getElementById('matchObjective');
    if(!el) return;
    const objective = getMatchObjective();
    const endScreen = document.getElementById('endScreen');
    if(!objective || !G.gameRunning || (endScreen && endScreen.classList.contains('show'))){
      el.style.display = 'none';
      return;
    }
    const goals = objective.goals || 1;
    const limit = objective.rivalLimit || 5;
    el.textContent = 'OBJETIVO: ANOTA ' + goals + (goals === 1 ? ' GOL' : ' GOLES') +
      ' · TÚ ' + Math.min(G.scoreBlue, goals) + '/' + goals +
      ' · RIVAL ' + Math.min(G.scoreRed, limit) + '/' + limit;
    el.style.display = 'block';
  }
  function checkObjectiveAfterGoal(scorerTeam){
    const objective = getMatchObjective();
    if(!objective) return;
    const goals = objective.goals || 1;
    const limit = objective.rivalLimit || 5;
    // Special chapter: reaching the rival goal limit before the first blue
    // goal ends the match as a defeat (after the goal celebration finishes).
    if(scorerTeam === 'red' && G.scoreBlue < goals && G.scoreRed >= limit){
      G.pendingMatchEnd = true;
    }
    updateObjectiveHud();
  }
  function trackGoal(scorerTeam, lastShooter, lastPasser){
    if(scorerTeam === 'blue') G.scoreBlue++; else G.scoreRed++;
    if(lastShooter && lastShooter.team === scorerTeam){
      const ck = lastShooter.charKey;
      if(ck){
        if(!G.stats.playerStats[ck]) G.stats.playerStats[ck] = {goals:0, shots:0, tackles:0, assists:0, name:lastShooter.getName(), team:lastShooter.team};
        G.stats.playerStats[ck].goals++;
      }
    }
    // Asistencia: último pasador del mismo equipo, distinto del goleador y dentro de 10s.
    if(lastPasser && lastShooter && lastPasser !== lastShooter && lastPasser.team === scorerTeam && lastPasser.charKey){
      const assistAge = performance.now() - G.ball.lastPassTime;
      if(assistAge < 10000){
        const ak = lastPasser.charKey;
        if(!G.stats.playerStats[ak]) G.stats.playerStats[ak] = {goals:0, shots:0, tackles:0, assists:0, name:lastPasser.getName(), team:lastPasser.team};
        G.stats.playerStats[ak].assists++;
      }
    }
    checkObjectiveAfterGoal(scorerTeam);
  }
  function getMVP(){
    let best = null, bestScore = -1;
    for(const ck in G.stats.playerStats){
      const s = G.stats.playerStats[ck];
      // weight: goals x4, assists x2, tackles x1, shots x0.3
      const score = s.goals*4 + s.assists*2 + s.tackles*1 + s.shots*0.3;
      if(score > bestScore){ bestScore = score; best = {ck, ...s, score}; }
    }
    return best;
  }
  
  
  function spawnPowerup(){
    const types = Object.keys(POWERUP_TYPES);
    const type = types[Math.floor(simRng() * types.length)];
    const margin = 300;
    const x = FIELD.x + margin + simRng() * (FIELD.w - margin * 2);
    const y = FIELD.y + 100 + simRng() * (FIELD.h - 200);
    G.powerups.push({ x, y, type, life: 18.0, phase: 0, collected:false });
    spawnParticles(x, y, POWERUP_TYPES[type].color, 12);
  }
  
  function checkPowerupPickups(){
    for(const pu of G.powerups){
      if(pu.collected) continue;
      pu.phase += 0.05;
      for(const p of G.players){
        if(p.type === 'goalkeeper') continue;
        if(dist(p, pu) < PLAYER_R * p.size + 22){
          applyPowerup(p, pu.type);
          pu.collected = true;
          spawnParticles(pu.x, pu.y, POWERUP_TYPES[pu.type].color, 25);
          SFX.ability();
          showComboText(pu.x, pu.y - 30, POWERUP_TYPES[pu.type].name, POWERUP_TYPES[pu.type].color, 22);
          break;
        }
      }
    }
    G.powerups = G.powerups.filter(pu => !pu.collected && pu.life > 0);
  }
  
  function applyPowerup(player, type){
    const cfg = POWERUP_TYPES[type];
    if(type === 'speed'){
      player.activeTimer = Math.max(player.activeTimer, cfg.duration);
      player.dashTimer = Math.max(player.dashTimer, cfg.duration);
    } else if(type === 'shield'){
      player.shieldTimer = cfg.duration;
    } else if(type === 'cooldown'){
      player.activeCd = 0;
    } else if(type === 'heal'){
      player.awakening = clamp(player.awakening + 30, 0, 100);
    }
    // Show HUD badge for human player
    if(player.isHuman) showPowerupHud(type, cfg.duration);
  }
  
  
  function tracePuzzlePiecePath(c, size, tab){
    c.beginPath();
    c.moveTo(-size, -size);
    c.lineTo(-tab, -size);
    c.arc(0, -size, tab, Math.PI, Math.PI * 2, false);
    c.lineTo(size, -size);
    c.lineTo(size, -tab);
    c.arc(size, 0, tab, -Math.PI / 2, Math.PI / 2, false);
    c.lineTo(size, size);
    c.lineTo(tab, size);
    c.arc(0, size, tab, 0, Math.PI, true);
    c.lineTo(-size, size);
    c.lineTo(-size, tab);
    c.arc(-size, 0, tab, Math.PI / 2, -Math.PI / 2, true);
    c.closePath();
  }
  
  function drawPowerups(){
    for(const pu of G.powerups){
      if(pu.collected) continue;
      const cfg = POWERUP_TYPES[pu.type];
      const sx = pu.x - camX, sy = pu.y - camY;
      if(sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) continue;
      const float = Math.sin(pu.phase) * 6;
      const pulse = 1 + Math.sin(pu.phase * 2) * 0.15;
      ctx.save();
      ctx.translate(sx, sy + float);
      // Soft colored halo behind the piece.
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = cfg.color;
      ctx.shadowColor = cfg.color;
      ctx.shadowBlur = 24;
      ctx.beginPath(); ctx.arc(0, 0, 28 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      // Puzzle-piece body in the modifier color.
      ctx.shadowColor = cfg.color; ctx.shadowBlur = 18;
      ctx.fillStyle = cfg.color + '55';
      tracePuzzlePiecePath(ctx, 15 * pulse, 6 * pulse);
      ctx.fill();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = cfg.color;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Modifier symbol inside the piece.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 19px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 4;
      ctx.fillText(cfg.icon, 0, 1);
      ctx.restore();
      // Life bar
      if(pu.life < 5){
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '9px Orbitron';
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.fillText(pu.life.toFixed(1), sx, sy + float + 30);
      }
    }
  }
  
  // === COMBO SYSTEM ===
  function addCombo(team, action, x, y){
    // Only track meaningful combos for the human (blue) team to avoid spam
    if(team !== 'blue') return;
    // Only count tackles and shots (not passes — too frequent)
    if(action !== 'tackle' && action !== 'shot') return;
    const c = G.combo[team];
    c.count++; c.timer = 4.0;
    if(c.count >= 2){
      const labels = { tackle:'ROBO', shot:'TIRO' };
      const txt = 'x' + c.count + ' ' + (labels[action] || 'COMBO');
      const color = '#00d9ff';
      const size = 18 + Math.min(c.count * 3, 20);
      showComboText(x, y - 40, txt, color, size);
      if(c.count >= 3) SFX.cheer(0.12 + c.count * 0.02);
    }
  }
  
  function showComboText(worldX, worldY, text, color, size){
    const el = document.createElement('div');
    el.className = 'combo-text';
    el.textContent = text;
    el.style.color = color;
    el.style.fontSize = (size || 18) + 'px';
    const sx = (worldX - camX) * GAME_SCALE, sy = (worldY - camY) * GAME_SCALE;
    el.style.left = sx + 'px'; el.style.top = sy + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1500);
  }
  
  function updateCombos(dt){
    for(const team of ['blue','red']){
      const c = G.combo[team];
      if(c.timer > 0){ c.timer -= dt; if(c.timer <= 0) c.count = 0; }
    }
  }
  
  // === PAUSE SYSTEM ===
  function togglePause(){
    if(!G.gameRunning) return;
    if(G.halftimeModalOpen) return;
    if(G.netMode === 'guest'){
      if(netHostLeft){ showAbilityNotif('EL ANFITRIÓN SE DESCONECTÓ', '#ff2e63'); return; }
      if(netRoom) netRoom.sendInput(readGuestInput(), ['pause']);
      return;
    }
    const paused = session.togglePause();
    const ps = document.getElementById('pauseScreen');
    if(paused){
      const p = getActivePlayer(); if(p) p.cancelShotCharge();
      ps.classList.add('show'); SFX.ui();
    }
    else { ps.classList.remove('show'); resetFrameClock(); SFX.ui(); }
    if(G.netMode === 'host'){
      // Drop input/actions queued before the pause so the guest does not fire a
      // stale pass or shot the moment the match resumes.
      netRemoteActions = [];
      netRemoteInput = { up:false, down:false, left:false, right:false };
      const guestPlayer = G.players.find(p => p.id === G.remoteGuestId);
      if(guestPlayer) guestPlayer.cancelShotCharge();
      if(netRoom) netRoom.sendPause(paused);
    }
  }
  function applyNetworkPause(paused){
    if(G.netMode !== 'guest') return;
    netInterpolator.reset();
    G.paused = !!paused;
    const p = getActivePlayer(); if(p) p.cancelShotCharge();
    const ps = document.getElementById('pauseScreen');
    if(!ps) return;
    if(G.paused){ ps.classList.add('show'); }
    else { ps.classList.remove('show'); resetFrameClock(); }
  }
  function quitToMenu(){
    if(netRoom){ try { netRoom.close(); } catch(e) {} netRoom = null; }
    if(lobby){ try { lobby.destroy(); } catch(e) {} }
    session.end();
    document.getElementById('pauseScreen').classList.remove('show');
    document.getElementById('mobileControls').classList.remove('active');
    document.getElementById('btnMobilePause').classList.remove('active');
    const fsMobileBtn = document.getElementById('btnMobileFullscreen');
    if(fsMobileBtn) fsMobileBtn.classList.remove('active');
    const swMobileBtn = document.getElementById('btnSwitch');
    if(swMobileBtn) swMobileBtn.classList.remove('active');
    location.reload();
  }
  
  // === GOAL REPLAY SYSTEM ===
  const replaySystem = window.BLReplay.createReplaySystem({
    G,
    FIELD,
    clamp,
    camera: {
      get x() { return camX; }, set x(v) { camX = v; },
      get y() { return camY; }, set y(v) { camY = v; }
    },
    viewport: { get w() { return W; }, get h() { return H; }, get scale() { return GAME_SCALE; } },
    audio: { whistle: (big) => SFX.whistle(big) },
    document,
    onReplayEnd: (team) => triggerGoalCelebration(team)
  });
  const {
    recordReplayFrame, startGoalReplay, snapReplayCamera,
    replayAngleLerp, applyReplayPose, restoreReplayFrame,
    updateGoalReplay, endGoalReplay
  } = replaySystem;
  
  // ============================================================
  //  SOUND MANAGER (Web Audio API, procedurally generated)
  // ============================================================
  const SFX = window.BLAudio.createSfx();
  
  
  // === AI CONTROLLER ===
  const aiController = window.BLAIController.createAIController({
    constants: window.BLConstants,
    math: window.BLMath,
    BLAI,
    G,
    ctx,
    camera: { get x() { return camX; }, get y() { return camY; } },
    audio: SFX,
    rng: simRng,
    helpers: {
      getEffectiveDifficulty,
      showAbilityNotif: (text, color) => showAbilityNotif(text, color),
      spawnParticles: (x, y, color, count) => spawnParticles(x, y, color, count),
      getActivePlayer: () => getActivePlayer(),
      addCombo: (team, action, x, y) => addCombo(team, action, x, y)
    }
  });
  const {
    HUMAN_MOVE_ACCEL, AI_MOVE_ACCEL,
    suppressControlEffects, getSlowMultiplier, updateAI,
    getTeamContext, updateTeamTactics, applyHumanSupport,
    moveToTarget, toggleDebugAI, drawAiDebug,
    computeGoalkeeperTarget, handleReceivePass, handleBallOwner,
    handleSupport, handleChase, handleDefend, handleShotReact,
    checkAikuIntercept, checkDefensiveAbilities, moveToward,
    getIsagiDirectShotSpeedMult, getBasePos
  } = aiController;
  
  function updateCamera(){
    // The goal tick starts the replay from inside ball.update, before simulate
    // reaches its camera call. Keep the snapped replay framing instead of letting
    // the live camera overwrite it for one frame.
    if(G.replayMode) return;
    const activePlayer = getViewPlayer();
    if(!activePlayer) return;
    const viewW = W / GAME_SCALE, viewH = H / GAME_SCALE;
    let targetX = activePlayer.x - viewW/2;
    let targetY = activePlayer.y - viewH/2;
    const lookAhead = G.isMobile ? 160 : 300;
    targetX += Math.cos(activePlayer.facingAngle) * lookAhead;
    targetX = clamp(targetX, FIELD.x - 60, FIELD.x + FIELD.w - viewW + 60);
    targetY = clamp(targetY, FIELD.y - 40, FIELD.y + FIELD.h - viewH + 40);
    if(FIELD.h < viewH){ targetY = FIELD.y + FIELD.h/2 - viewH/2; }
    const cameraSmooth = (G.netMode === 'guest' || G.isMobile) ? 0.14 : 0.08;
    camX = lerp(camX, targetX, cameraSmooth);
    camY = lerp(camY, targetY, cameraSmooth);
  }
  
  function updateReplayCamera(){
    const goalCX = G.replayGoalX || (FIELD.x + FIELD.w/2);
    const goalCY = FIELD.y + FIELD.h/2;
    const viewW = W / GAME_SCALE, viewH = H / GAME_SCALE;
    const targetX = G.ball.x * 0.7 + goalCX * 0.3 - viewW/2;
    const targetY = G.ball.y * 0.7 + goalCY * 0.3 - viewH/2;
    const clampedX = clamp(targetX, FIELD.x - 60, FIELD.x + FIELD.w - viewW + 60);
    const clampedY = clamp(targetY, FIELD.y - 40, FIELD.y + FIELD.h - viewH + 40);
    camX = lerp(camX, clampedX, 0.12);
    camY = lerp(camY, clampedY, 0.12);
  }
  
  function syncReplayBanner(){
    const banner = document.getElementById('replayBanner');
    if(!banner) return;
    if(G.replayMode && !banner.classList.contains('show')){
      banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
    } else if(!G.replayMode && banner.classList.contains('show')){
      banner.classList.remove('show');
    }
  }
  
  // The host announces the goal with a DOM overlay that the guest never sees,
  // because the guest only receives match state. The replay flag is the signal
  // used to replay that moment on the guest side.
  let netGoalOverlayShown = false;
  function syncGoalOverlay(){
    const msg = document.getElementById('goalMsg');
    if(!msg) return;
    if(G.replayMode && !netGoalOverlayShown){
      netGoalOverlayShown = true;
      const ownGoal = G.replayTeam === 'red';
      const color = ownGoal ? '#ff2e63' : '#00d9ff';
      msg.textContent = ownGoal ? '¡GOAL!' : '¡GOAL RIVAL!';
      msg.style.color = color;
      msg.style.textShadow = `0 0 30px ${color}, 0 0 60px ${color}`;
      msg.classList.remove('show'); void msg.offsetWidth; msg.classList.add('show');
      const flash = document.getElementById('screenFlash');
      if(flash){
        flash.style.background = color;
        flash.classList.remove('flash'); void flash.offsetWidth; flash.classList.add('flash');
      }
      SFX.goal(); SFX.cheer(0.35);
    } else if(!G.replayMode && netGoalOverlayShown){
      netGoalOverlayShown = false;
      msg.classList.remove('show');
    }
  }
  
  function getViewPlayer(){
    if(G.netMode === 'guest' && G.localPlayerId){
      const guest = G.players.find(p => p.id === G.localPlayerId);
      if(guest) return guest;
    }
    return getActivePlayer();
  }
  function getActivePlayer(){
    if(G.netMode === 'guest' && G.localPlayerId){
      const guest = G.players.find(p => p.id === G.localPlayerId);
      if(guest){ G._cachedHuman = guest; return guest; }
    }
    if(G._cachedHuman && G._cachedHuman.isHuman) return G._cachedHuman;
    G._cachedHuman = G.players.find(p => p.isHuman) || null;
    return G._cachedHuman;
  }
  function switchHero(){
    const current = getActivePlayer();
    if(!current) return;
    const heroes = G.players.filter(p => p.team === 'blue' && p.type === 'hero');
    const idx = heroes.indexOf(current);
    const next = heroes[(idx + 1) % heroes.length];
    if(next) switchToHumanPlayer(next);
  }
  function switchToHumanPlayer(player){
    if(!player || player.team !== 'blue' || player.type !== 'hero') return false;
    const current = getActivePlayer();
    if(current === player){ G._cachedHuman = player; return true; }
    if(current){ current.cancelShotCharge(); current.isHuman = false; }
    player.isHuman = true;
    G._cachedHuman = player;
    updateHeroPanel(player);
    return true;
  }
  function updateHumanPlayer(dt){
    const p = getActivePlayer();
    if(!p) return;
    suppressControlEffects(p);
    if(p.stunTimer > 0 || p.nagiCharge > 0 || p.freezeTimer > 0 || p.kiyoraSpinTimer > 0) return;
    let mx = 0, my = 0;
    const kbUp = !!(keys['KeyW'] || keys['ArrowUp']);
    const kbDown = !!(keys['KeyS'] || keys['ArrowDown']);
    const kbLeft = !!(keys['KeyA'] || keys['ArrowLeft']);
    const kbRight = !!(keys['KeyD'] || keys['ArrowRight']);
    const hasAnalog = (typeof keys['_mX'] === 'number' && typeof keys['_mY'] === 'number' && (keys['_mX'] !== 0 || keys['_mY'] !== 0));
    if(!kbUp && !kbDown && !kbLeft && !kbRight && hasAnalog){
      mx = keys['_mX'];
      my = keys['_mY'];
    } else {
      if(kbUp || keys['_mW']) my -= 1;
      if(kbDown || keys['_mS']) my += 1;
      if(kbLeft || keys['_mA']) mx -= 1;
      if(kbRight || keys['_mD']) mx += 1;
    }
    if(mx !== 0 || my !== 0){
      const l = Math.hypot(mx, my);
      if(l > 1 || !hasAnalog || kbUp || kbDown || kbLeft || kbRight){
        mx /= l; my /= l;
      }
      let speed = p.speed;
      if(p.activeTimer > 0 && p.charKey === 'chigiri') speed *= (p.isAwakened ? 1.5 : 1.3);
      if(p.activeTimer > 0 && p.charKey === 'bachira') speed *= 1.0;
      if(p.activeTimer > 0 && p.heroKey === 'kiyora') speed *= (p.isAwakened ? 1.4 : 1.3);
      speed *= getIsagiDirectShotSpeedMult(p);
      if(p.rivalKey === 'sae' && p.saeFlowTimer > 0) speed *= 1.35;
      if(p.dashTimer > 0 && p.heroKey === 'yukimiya') speed *= 1.0;
      if(p.hasBall && p.charKey !== 'bachira' && p.charKey !== 'chigiri' && p.charKey !== 'yukimiya' && p.charKey !== 'kurona' && p.charKey !== 'kiyora') speed *= 0.9;
      speed *= getSlowMultiplier(p);
      p.vx += mx * speed * HUMAN_MOVE_ACCEL;
      p.vy += my * speed * HUMAN_MOVE_ACCEL;
    }
  }
  
  function readGuestInput(){
    return {
      up: !!(keys['KeyW'] || keys['ArrowUp'] || keys['_mW']),
      down: !!(keys['KeyS'] || keys['ArrowDown'] || keys['_mS']),
      left: !!(keys['KeyA'] || keys['ArrowLeft'] || keys['_mA']),
      right: !!(keys['KeyD'] || keys['ArrowRight'] || keys['_mD'])
    };
  }
  function inputRemoteAction(action){
    if(G.netMode !== 'guest' || !netRoom) return;
    netRoom.sendInput(readGuestInput(), [action]);
  }
  function sendGuestInput(dt){
    if(G.netMode !== 'guest' || !netRoom) return;
    netInputTimer += dt;
    if(netInputTimer < NET_INPUT_INTERVAL) return;
    netInputTimer = 0;
    netRoom.sendInput(readGuestInput(), []);
  }
  function applyLatestSnapshot(now){
    if(G.netMode !== 'guest') return;
    let snapshot = netInterpolator.sample(now);
    // Fallback for an old host that does not stamp snapshots.
    if(!snapshot && netLatestSnapshot) snapshot = netLatestSnapshot;
    if(!snapshot) return;
    const wasPaused = !!G.paused;
    BLSnapshot.applyMatch(G, snapshot, { Player, Ball });
    if(G.localPlayerId){
      G._cachedHuman = G.players.find(p => p.id === G.localPlayerId) || null;
    }
    if(!!snapshot.paused !== wasPaused) applyNetworkPause(!!snapshot.paused);
  }
  function sendHostSnapshot(dt){
    if(G.netMode !== 'host' || !netRoom || !netMatchReady) return;
    // The cadence follows the wall clock instead of the frame delta, so the
    // guest always receives samples at a steady rate even when the host drops
    // frames. A steady cadence keeps the interpolation free of stutters.
    const now = performance.now();
    if(now - netSnapshotAt < NET_SNAPSHOT_INTERVAL * 1000) return;
    netSnapshotAt = now;
    const snapshot = BLSnapshot.serializeMatch(G);
    snapshot.hostTime = now;
    snapshot.seq = (G.netSnapshotSeq = (G.netSnapshotSeq || 0) + 1);
    netRoom.sendSnapshot(BLSnapshot.packSnapshot(snapshot));
  }
  function processRemoteAction(p, action){
    if(!p) return;
    if(action === 'pass'){
      if(p.hasBall && p.nagiCharge <= 0){
        const target = p.findBestPassTarget();
        if(target) p.doPass(target);
      } else if(p.nagiCharge <= 0){
        const mates = G.players.filter(m => m.team === p.team && m.hasBall);
        if(mates.length > 0){
          const mate = mates[0];
          const d = dist(mate, p);
          if(d > 40 && d < 550) mate.doPass(p);
        }
      }
      return;
    }
    if(action === 'shootStart'){
      if(p.hasBall && p.nagiCharge <= 0) p.startShotCharge();
      return;
    }
    if(action === 'shootRelease'){
      if(p.shotCharging) p.releaseShotCharge();
      return;
    }
    if(action === 'shootCancel'){ p.cancelShotCharge(); return; }
    if(action === 'ability'){
      p.cancelShotCharge();
      if(p.nagiCharge <= 0) p.useAbility();
      return;
    }
    if(action === 'tackle'){
      p.cancelShotCharge();
      if(!p.hasBall) p.tackle();
      return;
    }
    if(action === 'awaken'){
      if(p.awakening >= 100 && !p.isAwakened) grantAwakening(p);
      return;
    }
    if(action === 'pause'){ togglePause(); return; }
  }
  function updateRemotePlayer(dt){
    if(G.netMode !== 'host' || !G.remoteGuestId) return;
    const p = G.players.find(player => player.id === G.remoteGuestId);
    if(!p) return;
    suppressControlEffects(p);
    if(p.stunTimer > 0 || p.nagiCharge > 0 || p.freezeTimer > 0 || p.kiyoraSpinTimer > 0) return;
    const input = netRemoteInput;
    let mx = 0, my = 0;
    if(input.up) my -= 1;
    if(input.down) my += 1;
    if(input.left) mx -= 1;
    if(input.right) mx += 1;
    if(mx !== 0 || my !== 0){
      const l = Math.hypot(mx, my);
      mx /= l; my /= l;
      let speed = p.speed;
      if(p.activeTimer > 0 && p.charKey === 'chigiri') speed *= (p.isAwakened ? 1.5 : 1.3);
      if(p.activeTimer > 0 && p.heroKey === 'kiyora') speed *= (p.isAwakened ? 1.4 : 1.3);
      speed *= getIsagiDirectShotSpeedMult(p);
      if(p.rivalKey === 'sae' && p.saeFlowTimer > 0) speed *= 1.35;
      speed *= getSlowMultiplier(p);
      p.vx += mx * speed * HUMAN_MOVE_ACCEL;
      p.vy += my * speed * HUMAN_MOVE_ACCEL;
    }
    while(netRemoteActions.length > 0){
      processRemoteAction(p, netRemoteActions.shift());
    }
  }
  
  // === FIELD & VFX RENDERERS ===
  const fieldRenderer = window.BLFieldRenderer.createFieldRenderer({
    constants: window.BLConstants,
    math: window.BLMath,
    G,
    ctx,
    camera: { get x() { return camX; }, get y() { return camY; } },
    viewport: { get w() { return W; }, get h() { return H; }, get scale() { return GAME_SCALE; } },
    document
  });
  const { drawField, drawGoal, drawMinimap } = fieldRenderer;
  
  const vfxRenderer = window.BLVfx.createVfxRenderer({
    constants: window.BLConstants,
    math: window.BLMath,
    G,
    ctx,
    camera: { get x() { return camX; }, get y() { return camY; } },
    viewport: { get w() { return W; }, get h() { return H; }, get scale() { return GAME_SCALE; } },
    vfxSprites: VFX_SPRITES,
    visualRng
  });
  const {
    spawnParticles, updateParticles, drawParticles,
    updateHioriSnowfields, drawHioriSnowfields,
    updateKuronaBlackHoles, drawKuronaBlackHoles,
    updateKarasuCrow, drawKarasuCrow,
    isBarouLionActive, updateBarouLionAura, drawBarouLionAura,
    drawNagiSkull
  } = vfxRenderer;
  
  function triggerGoal(team){
    updateScoreUI();
    G.illusions = [];
    G.nagiSkull = null;
    // Capture the exact goal frame before switching into replay mode: the ball
    // update runs checkGoal before simulate records its normal frame, so without
    // this the replay stopped just before the ball crossed the line.
    recordReplayFrame();
    // Show goal celebration IMMEDIATELY (banner + flash + sfx)
    showGoalCelebration(team);
    // Then start replay with camera aimed at the goal area
    G.replayGoalX = team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
    startGoalReplay(team);
  }
  
  function showGoalCelebration(team){
    const msg = document.getElementById('goalMsg');
    msg.textContent = team === 'blue' ? '¡GOAL!' : '¡GOAL RIVAL!';
    msg.style.color = team === 'blue' ? '#00d9ff' : '#ff2e63';
    msg.style.textShadow = `0 0 30px ${team === 'blue' ? '#00d9ff' : '#ff2e63'}, 0 0 60px ${team === 'blue' ? '#00d9ff' : '#ff2e63'}`;
    msg.classList.remove('show'); void msg.offsetWidth; msg.classList.add('show');
    // Screen flash
    const goalColor = team === 'blue' ? '#00d9ff' : '#ff2e63';
    const flash = document.getElementById('screenFlash');
    flash.style.background = goalColor;
    flash.classList.remove('flash'); void flash.offsetWidth; flash.classList.add('flash');
    SFX.goal(); SFX.cheer(0.35);
  }
  
  function triggerGoalCelebration(team){
    G.goalCelebrating = true; G.goalTimer = 3.0;
    // Confetti burst (delayed visual, no duplicate text/sfx)
    const goalColor = team === 'blue' ? '#00d9ff' : '#ff2e63';
    for(let i = 0; i < 80; i++){
      const ang = visualRng() * Math.PI * 2; const sp = 2 + visualRng() * 8;
      G.particles.push({ x:G.ball.x, y:G.ball.y, vx:Math.cos(ang)*sp, vy:Math.sin(ang)*sp - 3, life:1.0 + visualRng()*0.8, maxLife:1.8, color: visualRng() < 0.5 ? goalColor : (visualRng() < 0.5 ? '#ffd700' : '#ffffff'), size:3 + visualRng()*4, gravity:0.15 });
    }
    for(let i = 0; i < 30; i++){ spawnParticles(G.ball.x, G.ball.y, goalColor, 1); }
    G.cameraShake = 14;
    updateScoreUI(); G.illusions = [];
    // Combo bonus for scoring team
    addCombo(team, 'shot', G.ball.x, G.ball.y);
  }
  
  function grantAwakening(player){
    if(!player || player.isAwakened) return false;
    player.isAwakened = true; player.awakening = 0; player.awakeningTimer = player.awakenDuration;
    showAbilityNotif('AWAKENING ' + player.getName(), '#ff00ff');
    spawnParticles(player.x, player.y, '#ff00ff', 30);
    G.cameraShake = 8; SFX.awaken(); SFX.cheer(0.3);
    return true;
  }
  
  function resetPlayerState(p){
    p.resetForKickoff();
  }
  
  function resetPositions(){
    const cx = FIELD.x + FIELD.w/2;
    const formationSlots = getFormationWithGK(G.selectedMatch, G.selectedHero);
    let blueIdx = 0;
    G.players.forEach(p => {
      if(p.team !== 'blue') return;
      const slot = formationSlots[blueIdx++];
      if(!slot) return;
      p.x = slot.x; p.y = slot.y; p.role = slot.role;
      p.formationHome = { x: slot.x, y: slot.y };
      resetPlayerState(p);
      if(p.charKey === 'gagamaru') p.size = 1.35;
    });
    const redSlotList = getRivalSlots(G.selectedMatch);
    let redIdx = 1;
    G.players.forEach(p => {
      if(p.team !== 'red') return;
      if(p.type === 'goalkeeper'){
        p.x = FIELD.x + FIELD.w - 60;
        p.y = FIELD.y + FIELD.h/2;
        p.role = 'GK';
      } else {
        const f = redSlotList[redIdx++];
        p.x = f.x; p.y = f.y;
        p.role = f.role;
      }
      // Some characters play a different role than the slot they occupy.
      if(RIVAL_ROLE_OVERRIDES[p.rivalKey]) p.role = RIVAL_ROLE_OVERRIDES[p.rivalKey];
      p.formationHome = { x: p.x, y: p.y };
      resetPlayerState(p);
    });
    G.ball.resetForKickoff(cx, FIELD.y + FIELD.h / 2);
    G.illusions = []; G.yukimiyaGhosts = []; G.hioriSnowfields = []; G.kuronaBlackHoles = [];
    G.karasuCrow = null; G.particles = []; G.trails = []; G.cameraShake = 0;
    G.recentSave = { team: null, timer: 0 };
    G.shidouAnimActive = false; G.shidouAnimTimer = 0; G.shidouAnimPlayer = null;
    resetTactics();
    SFX.whistle(false);
  }
  
  // Clears the tactical context so a new kick off starts from a clean slate.
  function resetTactics(){
    G.tactics.path = null;
    for(const team of ['blue','red']){
      const ctx = G.tactics[team];
      ctx.possessionTeam = null;
      ctx.phase = 'loose';
      ctx.looseTimer = 0;
      ctx.transitionTimer = 0;
      ctx.carrier = null;
      ctx.lastTouchTeam = null;
      ctx.chaser = null; ctx.cover = null; ctx.intercept = null;
      ctx.attackTargets = null; ctx.defenseTargets = null;
      ctx.pressureOnHuman = false;
    }
  }
  
  
  function getRivalSlots(matchId){
    const match = MATCHES[matchId] || MATCHES.japan;
    const redSlotDefs = getActiveRedSlots(match);
    if(redSlotDefs){
      // Story matches use their fixed redSlots (x is a fraction of the red
      // own half, so it is mirrored to get the absolute field position).
      const slots = [{
        key:'rival_gk',
        role:'GK',
        x: FIELD.x + FIELD.w - 60,
        y: FIELD.y + FIELD.h/2
      }];
      for(const slot of redSlotDefs){
        const absX = FIELD.x + FIELD.w - slot.x * (FIELD.w / 2);
        slots.push({ key:slot.key, role:RIVAL_ROLE_OVERRIDES[slot.key] || slot.role, x: absX, y: FIELD.y + slot.y * FIELD.h });
      }
      return slots;
    }
    // Default positions for the full matches (japan / pxg).
    const cx = FIELD.x + FIELD.w/2;
    const redHeroPos = [
      {x: cx + 1050, y: FIELD.y + 160, role:'DEF'},
      {x: cx + 1050, y: FIELD.y + FIELD.h/2, role:'DEF'},
      {x: cx + 1050, y: FIELD.y + FIELD.h - 160, role:'DEF'},
      {x: cx + 520, y: FIELD.y + 160, role:'MID'},
      {x: cx + 520, y: FIELD.y + FIELD.h/2, role:'MID'},
      {x: cx + 520, y: FIELD.y + FIELD.h - 160, role:'MID'},
      {x: cx + 120, y: FIELD.y + FIELD.h/2 - 140, role:'FWD'},
      {x: cx + 120, y: FIELD.y + FIELD.h/2 + 140, role:'FWD'}
    ];
    const slots = [{
      key:'rival_gk',
      role:'GK',
      x: FIELD.x + FIELD.w - 60,
      y: FIELD.y + FIELD.h/2
    }];
    match.redRivals.forEach((rk, i) => {
      const pos = redHeroPos[i];
      slots.push({ key:rk, role:RIVAL_ROLE_OVERRIDES[rk] || pos.role, x:pos.x, y:pos.y });
    });
    return slots;
  }
  
  function createPlayers(){
    G.players = []; G._cachedHuman = null; G.remoteGuestId = null;
    const match = MATCHES[G.selectedMatch];
    const formationSlots = getFormationWithGK(G.selectedMatch, G.selectedHero);
    let nextPlayerId = 0;
    formationSlots.forEach(slot => {
      const isGK = slot.key === 'gagamaru';
      const p = new Player(slot.x, slot.y, 'blue', isGK ? 'goalkeeper' : 'hero', slot.key, slot.role);
      p.id = 'b' + (nextPlayerId++);
      p.formationHome = { x: slot.x, y: slot.y };
      if(!isGK && slot.key === G.selectedHero) p.isHuman = true;
      G.players.push(p);
    });
    const gkName = RIVAL_GK_NAMES[Math.floor(simRng() * RIVAL_GK_NAMES.length)];
    const rivalGK = new Player(FIELD.x + FIELD.w - 60, FIELD.y + FIELD.h/2, 'red', 'goalkeeper', 'rival_gk', 'GK');
    rivalGK.id = 'r' + (nextPlayerId++);
    rivalGK.gkName = gkName;
    G.players.push(rivalGK);
    const redSlots = getRivalSlots(G.selectedMatch);
    const redOrder = getActiveRedRoster(match);
    redOrder.forEach((rk, i) => {
      const pos = redSlots[i + 1]; // index 0 is the rival GK
      const p = new Player(pos.x, pos.y, 'red', 'hero', rk, pos.role);
      p.id = 'r' + (nextPlayerId++);
      // Some characters play a different role than the slot they occupy.
      if(RIVAL_ROLE_OVERRIDES[rk]) p.role = RIVAL_ROLE_OVERRIDES[rk];
      p.formationHome = { x: pos.x, y: pos.y };
      G.players.push(p);
    });
    // The difficulty speed multiplier is for the AI rivals only. It stays at
    // 1.00 so rivals match the allied NPCs; difficulty comes from the tactical
    // multiplier and ability values now.
    let guestPlayer = null;
    if(G.netMode === 'host' && G.remoteGuestHero){
      guestPlayer = G.players.find(p => p.team === 'red' && p.type === 'hero' && p.rivalKey === G.remoteGuestHero) || null;
      if(!guestPlayer) guestPlayer = G.players.find(p => p.team === 'red' && p.type === 'hero' && p.role === 'FWD') || null;
      if(!guestPlayer) guestPlayer = G.players.find(p => p.team === 'red' && p.type === 'hero') || null;
    }
    const speedMult = DIFFICULTY[getEffectiveDifficulty()].rivalSpeed;
    for(const p of G.players){
      if(p.team === 'red' && p.type === 'hero' && p !== guestPlayer) p.speed *= speedMult;
    }
    if(guestPlayer){
      guestPlayer.isRemoteHuman = true;
      G.remoteGuestId = guestPlayer.id;
    }
  }
  
  function processHostPauseActions(){
    // The guest can ask the host to pause or resume. The action is handled here
    // so it also works while the host tab is in the background and the browser
    // pauses requestAnimationFrame.
    if(G.netMode !== 'host' || !netRemoteActions.length) return false;
    const actions = netRemoteActions.splice(0);
    if(actions.includes('pause')){ togglePause(); return true; }
    return false;
  }
  
  // One fixed simulation rate for every player. The physics is calibrated at
  // 60 Hz, so a 60, 120, 144 or 240 Hz monitor all run the same match at the same
  // pace. The render is capped near 60 fps because extra display frames only add
  // fill rate and make the authoritative host stutter.
  const SIM_HZ = 60;
  const SIM_STEP_MS = 1000 / SIM_HZ;
  const SIM_STEP_SECONDS = SIM_STEP_MS / 1000;
  const RENDER_INTERVAL_MS = SIM_STEP_MS;
  // A small tolerance keeps a 60 Hz display rendering every frame even when the
  // measured interval jitters a little below 16.7 ms.
  const RENDER_THRESHOLD_MS = RENDER_INTERVAL_MS - 1.6;
  const simLoop = window.BLFixedStepLoop
    ? window.BLFixedStepLoop.createFixedStepLoop({ stepMs: SIM_STEP_MS, maxSteps: 4, maxFrameMs: 250 })
    : {
        advance: function(ms){ return Math.min(4, Math.floor(ms / SIM_STEP_MS)); },
        reset: function(){}
      };
  let renderAccumulator = 0;
  let lastRenderNow = 0;
  let renderFrameCount = 0;
  window.__blSimHz = SIM_HZ;
  
  function resetFrameClock(){
    G.lastTime = performance.now();
    renderAccumulator = 0;
    lastRenderNow = 0;
    if(simLoop && simLoop.reset) simLoop.reset();
  }
  
  function updateAdaptiveQuality(now){
    if(!lastRenderNow){
      lastRenderNow = now;
      return;
    }
    const interval = now - lastRenderNow;
    lastRenderNow = now;
    if(!(interval > 0) || interval > 250) return;
    G.frameAvg = G.frameAvg ? G.frameAvg * 0.92 + interval * 0.08 : interval;
    if(G.frameAvg > 24 && !G.lowFx){ G.lowFx = true; G.lowFxTimer = 0; }
    else if(G.frameAvg < 15 && G.lowFx){
      G.lowFxTimer = (G.lowFxTimer || 0) + interval / 1000;
      if(G.lowFxTimer > 3){ G.lowFx = false; G.lowFxTimer = 0; }
    } else { G.lowFxTimer = 0; }
  }
  
  function animate(now){
    // Keep exactly one requestAnimationFrame chain alive. A slow watchdog below
    // can call animate() when the tab is hidden and the browser pauses rAF, which
    // is important for the authoritative host in a private room.
    if(!rafScheduled){
      rafScheduled = true;
      requestAnimationFrame(function(nextNow){ rafScheduled = false; animate(nextNow); });
    }
    const previousTime = G.lastTime;
    const elapsed = Math.min(Math.max(now - previousTime, 0), 250);
    if(now > previousTime) G.lastTime = now;
    const steps = simLoop.advance(elapsed);
    if(G.gameRunning){
      for(let i = 0; i < steps; i++){
        simulate(SIM_STEP_SECONDS);
        // A pause request handled in this batch must stop the remaining steps.
        if(G.paused) break;
      }
    }
    // Hidden tabs do not paint, so rendering there is wasted work. The host
    // still simulates and sends snapshots thanks to the watchdog.
    if(document.hidden) return;
    renderAccumulator += elapsed;
    if(renderAccumulator < RENDER_THRESHOLD_MS) return;
    renderAccumulator -= RENDER_INTERVAL_MS;
    if(renderAccumulator < 0) renderAccumulator = 0;
    if(renderAccumulator > RENDER_INTERVAL_MS) renderAccumulator = RENDER_INTERVAL_MS;
    renderFrame(now);
    updateAdaptiveQuality(now);
  }
  
  function simulate(dt){
    if(!G.gameRunning) return;
    // === PAUSE ===
    if(G.paused){
      // A guest can still ask to resume while the host is paused. Only pause
      // actions are honoured here; stale movement/action input is dropped.
      processHostPauseActions();
      return;
    }
    // === GOAL REPLAY MODE (host/local only) ===
    // The guest receives the host's replay positions through normal snapshots
    // and renders them in the guest branch below. It must not run the replay
    // player (it has no local replay frames).
    if(G.replayMode && G.netMode !== 'guest'){
      updateGoalReplay(dt);
      updateParticles(dt);
      updateHioriSnowfields(dt);
      updateKuronaBlackHoles(dt);
      updateKarasuCrow(dt);
      updateBarouLionAura(dt);
      updateReplayCamera();
      if(G.netMode === 'host') sendHostSnapshot(dt);
      return;
    }
    if(G.netMode === 'guest'){
      // The guest never simulates. It only sends its input; the snapshot is
      // sampled at render time so the interpolation follows the display.
      sendGuestInput(dt);
      return;
    }
    if(!G.goalCelebrating){
      G.timeLeft -= dt;
      if(G.timeLeft <= 0){ G.timeLeft = 0; endGame(); }
      const storyMatch = MATCHES[G.selectedMatch] || null;
      if(G.gameRunning && G.storyMode && storyMatch && storyMatch.redRivalsSecondHalf &&
         !G.storyHalftimeDone && G.timeLeft <= G.matchDuration / 2){
        G.timeLeft = G.matchDuration / 2;
        triggerStoryHalftime();
        updateTimerUI();
        return;
      }
      updateTimerUI();
    }
    updateHumanPlayer(dt);
    if(G.netMode === 'host') updateRemotePlayer(dt);
    // The tactical context (team shape, ball path prediction, roles) is
    // rebuilt at 30 Hz because it is deterministic and slightly stale
    // information is harmless. The per-player AI keeps running every frame
    // so the chance based decisions (shots, abilities) stay identical.
    G.tacticsTick = (G.tacticsTick || 0) + dt;
    if(G.tacticsTick >= TACTICS_TICK_INTERVAL){
      updateTeamTactics(G.tacticsTick);
      G.tacticsTick = 0;
    }
    for(const p of G.players) updateAI(p, dt);
    for(const p of G.players) p.update(dt);
    G.ball.update(dt); updateParticles(dt); updateHioriSnowfields(dt); updateKuronaBlackHoles(dt); updateKarasuCrow(dt); updateBarouLionAura(dt); updateCamera();
    // === SHIDOU ANIMATION TIMER ===
    if(G.shidouAnimActive){
      G.shidouAnimTimer -= dt;
      if(G.shidouAnimTimer <= 0) G.shidouAnimActive = false;
    }
    checkAikuIntercept();
    checkDefensiveAbilities();
    // === POWER-UPS ===
    G.powerupSpawnTimer -= dt;
    if(G.powerupSpawnTimer <= 0 && G.powerups.length < 3 && !G.goalCelebrating){
      spawnPowerup();
      G.powerupSpawnTimer = 10 + simRng() * 8;
    }
    for(const pu of G.powerups) pu.life -= dt;
    checkPowerupPickups();
    updatePowerupHud();
    // === COMBOS ===
    updateCombos(dt);
    // Record replay frame (for goal replay)
    recordReplayFrame();
    // Track possession time
    if(G.ball.owner && !G.goalCelebrating){
      if(G.ball.owner.team === 'blue') G.stats.possBlueTime += dt; else G.stats.possRedTime += dt;
    }
    updatePossessionBar();
    if(G.cameraShake > 0) G.cameraShake *= 0.9; if(G.cameraShake < 0.1) G.cameraShake = 0;
    updateCooldownUI(); updateShotChargeUI(); updatePosIndicator(); updateBallOwnerTag();
    if(G.goalCelebrating){ G.goalTimer -= dt; if(G.goalTimer <= 0){ G.goalCelebrating = false; resetPositions(); if(G.pendingMatchEnd){ G.pendingMatchEnd = false; endGame(); } } }
    if(G.recentSave.timer > 0){ G.recentSave.timer -= dt; if(G.recentSave.timer <= 0) G.recentSave.team = null; }
    if(G.netMode === 'host') sendHostSnapshot(dt);
  }
  
  function renderFrame(now){
    if(G.netMode === 'guest' && G.gameRunning && !G.paused){
      // The guest samples the snapshot buffer at render time. The interpolation
      // delay is measured against the wall clock, so it follows the display.
      applyLatestSnapshot(now);
      syncReplayBanner();
      syncGoalOverlay();
      if(G.replayMode){
        if(G.replayCamSnap){ G.replayCamSnap = false; snapReplayCamera(); }
        updateReplayCamera();
      } else updateCamera();
      updateScoreUI(); updateTimerUI(); updateHeroPanel(getActivePlayer());
      updateCooldownUI(); updateShotChargeUI(); updatePosIndicator(); updateBallOwnerTag();
      updatePossessionBar();
    }
    ctx.save();
    // Always clear the entire physical canvas before scaling/shaking so zoomed-out
    // mobile viewports never leave smeared frames along the bottom or right edges.
    ctx.fillStyle = '#0a1e12';
    ctx.fillRect(0, 0, W, H);
    // Apply game scale (zoom out on mobile to match PC/laptop FOV without shifting origin)
    if(GAME_SCALE !== 1.0){
      ctx.scale(GAME_SCALE, GAME_SCALE);
    }
    if(G.cameraShake > 0 && !G.paused){ ctx.translate((visualRng() - 0.5) * G.cameraShake, (visualRng() - 0.5) * G.cameraShake); }
    drawField(); drawParticles();
    drawPowerups();
    drawHioriSnowfields();
    drawKuronaBlackHoles();
    drawKarasuCrow();
    drawBarouLionAura();
    for(let i = 0; i < G.players.length; i++){ drawPlayer(G.players[i]); } drawBall(G.ball); drawNagiSkull();
    drawAiDebug();
    // === SHIDOU ANIMATION VISUAL ===
    if(G.shidouAnimActive && G.shidouAnimPlayer){
      const sp = G.shidouAnimPlayer;
      const sx = sp.x - camX, sy = sp.y - camY;
      ctx.save();
      const animProgress = 1.0 - (G.shidouAnimTimer / 0.8);
      const radius = 40 + animProgress * 80;
      ctx.strokeStyle = `rgba(255,46,99,${1.0 - animProgress})`;
      ctx.lineWidth = 6 * (1.0 - animProgress);
      ctx.shadowColor = '#ff0000';
      ctx.shadowBlur = 25;
      ctx.beginPath(); ctx.arc(sx, sy, radius, 0, Math.PI * 2); ctx.stroke();
      const radius2 = 20 + animProgress * 50;
      ctx.strokeStyle = `rgba(255,165,0,${0.8 - animProgress * 0.8})`;
      ctx.lineWidth = 3 * (1.0 - animProgress);
      ctx.beginPath(); ctx.arc(sx, sy, radius2, 0, Math.PI * 2); ctx.stroke();
      if(animProgress < 0.4){
        ctx.fillStyle = `rgba(255,0,0,${1.0 - animProgress / 0.4})`;
        ctx.font = 'bold 32px Orbitron';
        ctx.textAlign = 'center';
        ctx.fillText('WILD KING', sx, sy - 60 - animProgress * 30);
      }
      ctx.restore();
    }
    // === RIN CHARGE ANIMATION VISUAL ===
    const rinCharging = G.players.find(p => p.charKey === 'rin' && p.nagiCharge > 0);
    if(rinCharging){
      const rp = rinCharging;
      const sx = rp.x - camX, sy = rp.y - camY;
      const chargeMax = rp.rinChargeDuration || 0.6;
      const chargeProgress = clamp(1.0 - (rp.nagiCharge / chargeMax), 0, 1);
      const chargeColor = rp.isAwakened ? '#ff00ff' : '#00d9ff';
      ctx.save();
      // Energy circle closing in
      const radius = 80 * (1.0 - chargeProgress * 0.7);
      ctx.strokeStyle = rp.isAwakened
        ? `rgba(255,0,255,${0.3 + chargeProgress * 0.7})`
        : `rgba(0,217,255,${0.3 + chargeProgress * 0.7})`;
      ctx.lineWidth = 4 + chargeProgress * 4;
      ctx.shadowColor = chargeColor;
      ctx.shadowBlur = 12 + chargeProgress * 10;
      ctx.beginPath(); ctx.arc(sx, sy, radius, 0, Math.PI * 2 * chargeProgress); ctx.stroke();
      // Inner pulsing ring
      const innerR = 25 + chargeProgress * 15;
      ctx.strokeStyle = `rgba(255,255,255,${chargeProgress * 0.6})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, innerR, 0, Math.PI * 2); ctx.stroke();
      // Energy lines converging to player
      for(let i = 0; i < 3; i++){
        const a = (i / 3) * Math.PI * 2 + performance.now() * 0.005;
        const outerR = 70 - chargeProgress * 45;
        ctx.strokeStyle = rp.isAwakened
          ? `rgba(255,0,255,${0.2 + chargeProgress * 0.5})`
          : `rgba(0,217,255,${0.2 + chargeProgress * 0.5})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * outerR, sy + Math.sin(a) * outerR);
        ctx.lineTo(sx + Math.cos(a) * 20, sy + Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
    if(G.gameRunning && ++renderFrameCount % 3 === 0) drawMinimap();
  }
  
  function showGameUI(){
    document.getElementById('startScreen').style.display = 'none';
    if(window.stopStartBg) window.stopStartBg();
    document.getElementById('hud').style.display = 'flex';
    document.getElementById('heroPanel').style.display = 'block';
    document.getElementById('controlsPanel').style.display = G.isMobile ? 'none' : 'block';
    document.getElementById('minimap').style.display = G.isMobile ? 'none' : 'block';
    document.getElementById('posIndicator').style.display = 'block';
    document.getElementById('soundToggle').style.display = 'flex';
    document.getElementById('possessionBar').classList.add('show');
    if(G.isMobile){
      document.getElementById('mobileControls').classList.add('active');
      document.getElementById('btnMobilePause').classList.add('active');
      const fsMobileBtn = document.getElementById('btnMobileFullscreen');
      if(fsMobileBtn) fsMobileBtn.classList.toggle('active', isFullscreenSupported());
      const swMobileBtn = document.getElementById('btnSwitch');
      if(swMobileBtn) swMobileBtn.classList.add('active');
    } else {
      document.getElementById('mobileControls').classList.remove('active');
      document.getElementById('btnMobilePause').classList.remove('active');
      const fsMobileBtn = document.getElementById('btnMobileFullscreen');
      if(fsMobileBtn) fsMobileBtn.classList.remove('active');
      const swMobileBtn = document.getElementById('btnSwitch');
      if(swMobileBtn) swMobileBtn.classList.remove('active');
    }
    document.getElementById('statsPanel').classList.remove('show');
    document.getElementById('pauseScreen').classList.remove('show');
    const pauseTitle = document.querySelector('#pauseScreen .pause-title');
    if(pauseTitle) pauseTitle.textContent = 'PAUSA';
  }
  function getMenuMatchId(){
    const activeMatch = (typeof document !== 'undefined') ? document.querySelector('#matchPills .option-pill.active') : null;
    const matchId = activeMatch ? activeMatch.dataset.match : null;
    return (matchId && MATCHES[matchId] && !MATCHES[matchId].story) ? matchId : 'japan';
  }
  function getMenuMatchDuration(){
    // Normal menu launches read the selected duration pill instead of the
    // mutable G.matchDuration, which a story chapter may have overwritten.
    const activeDur = (typeof document !== 'undefined') ? document.querySelector('#durPills .option-pill.active') : null;
    const parsed = activeDur ? parseInt(activeDur.dataset.dur, 10) : NaN;
    return (Number.isFinite(parsed) && parsed > 0) ? parsed : MATCH_TIME;
  }
  function startGame(heroKey, options){
    const startOptions = options || {};
    const match = MATCHES[startOptions.matchId || G.selectedMatch] || MATCHES.japan;
    SFX.init(); SFX.resume();
    if(G.isMobile) requestMobileFullscreen();
    G.storyMode = !!match.story;
    G.pendingMatchEnd = false;
    let storyLineup = null;
    let selectedHero = heroKey;
    if(match.story && match.lineupSelect){
      storyLineup = normalizeStoryLineup(match, startOptions.storyLineup) || normalizeStoryLineup(match, match.blueHeroes);
      if(storyLineup && !storyLineup.includes(selectedHero)){
        selectedHero = storyLineup.includes(match.defaultHero) ? match.defaultHero : storyLineup[0];
      }
    }
    G.storyLineup = storyLineup;
    G.storyHalf = 'first';
    G.storyHalftimeDone = false;
    G.halftimeModalOpen = false;
    closeLineupModal();
    const matchDuration = (startOptions.matchDuration != null)
      ? startOptions.matchDuration
      : (match.story && match.duration ? match.duration : getMenuMatchDuration());
    session.start({
      selectedHero: selectedHero,
      selectedMatch: match ? match.id : undefined,
      matchDuration: matchDuration
    });
    G.netMode = startOptions.netMode || 'local';
    G.localPlayerId = null;
    G.remoteGuestId = null;
    G.remoteGuestHero = startOptions.guestHero || null;
    netHostLeft = false;
    netLatestSnapshot = null;
    netInterpolator.reset();
    G.netSnapshotSeq = 0;
    netRemoteActions = [];
    netRemoteInput = { up:false, down:false, left:false, right:false };
    netInputTimer = 0;
    netSnapshotAt = 0;
    clearPowerupHud();
    resizeCanvas(); G.ball = new Ball(); createPlayers(); resetTactics();
    if(G.netMode === 'host'){
      const hostPlayer = getActivePlayer();
      G.localPlayerId = hostPlayer ? hostPlayer.id : null;
    }
    camX = FIELD.x + FIELD.w/2 - W/2; camY = FIELD.y + FIELD.h/2 - H/2;
    showGameUI();
    updateScoreUI(); updateTimerUI(); updateHeroPanel(getActivePlayer()); updateShotChargeUI();
    G.gameRunning = true; updateObjectiveHud(); resetFrameClock(); animate(G.lastTime);
    SFX.whistle(true); SFX.startCrowd(); SFX.cheer(0.22);
  }
  function startGuestMatch(payload){
    const data = payload || {};
    const settings = data.settings || {};
    const roster = data.roster || [];
    G.storyMode = false;
    G.storyLineup = null;
    G.storyHalf = 'first';
    G.storyHalftimeDone = false;
    G.halftimeModalOpen = false;
    closeLineupModal();
    netRoom = data.room || netRoom;
    netRole = 'guest';
    netMatchReady = true;
    netHostLeft = false;
    netLatestSnapshot = null;
    netInterpolator.reset();
    G.netSnapshotSeq = 0;
    netRemoteActions = [];
    netInputTimer = 0;
    netSnapshotAt = 0;
    SFX.init(); SFX.resume();
    session.start({
      selectedHero: settings.guestHero,
      selectedMatch: settings.matchId,
      difficulty: settings.difficulty,
      matchDuration: settings.duration
    });
    G.netMode = 'guest';
    G.localPlayerId = data.localPlayerId || null;
    G.remoteGuestId = null;
    G.remoteGuestHero = null;
    G.selectedMatch = settings.matchId || G.selectedMatch;
    G.difficulty = settings.difficulty || G.difficulty;
    G.matchDuration = settings.duration || G.matchDuration;
    G.timeLeft = G.matchDuration;
    G.gameRunning = true;
    resetFrameClock();
    G._cachedHuman = null;
    clearPowerupHud();
    resizeCanvas();
    G.players = BLSnapshot.createPlayersFromRoster(Player, roster, G.localPlayerId);
    G.ball = new Ball();
    resetTactics();
    camX = FIELD.x + FIELD.w/2 - W/2; camY = FIELD.y + FIELD.h/2 - H/2;
    showGameUI();
    updateScoreUI(); updateTimerUI(); updateHeroPanel(getActivePlayer()); updateShotChargeUI();
    animate(G.lastTime);
    SFX.whistle(true); SFX.startCrowd(); SFX.cheer(0.22);
  }
  function startNetworkMatch(payload){
    const data = payload || {};
    const settings = data.settings || {};
    netRoom = data.room || netRoom;
    netRole = 'host';
    netMatchReady = false;
    netInputTimer = 0;
    netSnapshotAt = 0;
    netRemoteInput = { up:false, down:false, left:false, right:false };
    netRemoteActions = [];
    const netMatchId = settings.matchId || G.selectedMatch;
    const netDuration = (settings.duration != null) ? settings.duration : G.matchDuration;
    G.selectedMatch = netMatchId;
    G.difficulty = settings.difficulty || G.difficulty;
    G.matchDuration = netDuration;
    startGame(settings.hostHero, { matchId: netMatchId, matchDuration: netDuration, netMode: 'host', guestHero: settings.guestHero });
    const hostPlayer = getActivePlayer();
    const guestPlayer = G.players.find(p => p.isRemoteHuman);
    if(netRoom){
      netRoom.startMatch({
        settings,
        roster: BLSnapshot.buildRoster(G.players),
        hostPlayerId: hostPlayer ? hostPlayer.id : null,
        guestPlayerId: guestPlayer ? guestPlayer.id : null,
        localPlayerId: guestPlayer ? guestPlayer.id : null
      });
    }
    netMatchReady = true;
  }
  function handleRoomEvent(event){
    if(!event) return;
    if(event.type === 'input' && G.netMode === 'host'){
      // Pause is handled immediately: the host's own animation loop is stopped
      // while paused, so queuing it would leave the guest unable to resume.
      if(Array.isArray(event.actions) && event.actions.includes('pause')){
        togglePause();
        return;
      }
      if(event.input) netRemoteInput = event.input;
      if(Array.isArray(event.actions) && event.actions.length) netRemoteActions.push(...event.actions);
      return;
    }
    if(event.type === 'snapshot' && G.netMode === 'guest'){
      const snapshot = BLSnapshot.unpackSnapshot(event.snapshot);
      if(!snapshot) return;
      // Replay starts/ends with a teleport between live play and the recorded
      // frames. Clear the buffer so the guest snaps once instead of sliding.
      if(!!snapshot.replayMode !== !!G.replayMode){
        netInterpolator.reset();
        // Snap the guest camera once when the replay starts, matching the host.
        G.replayCamSnap = !!snapshot.replayMode;
      }
      netLatestSnapshot = snapshot;
      netInterpolator.push(snapshot, performance.now());
      return;
    }
    if(event.type === 'pause' && G.netMode === 'guest'){
      applyNetworkPause(event.paused);
      return;
    }
    if(event.type === 'end' && G.netMode === 'guest'){
      G.scoreBlue = event.scoreBlue || 0;
      G.scoreRed = event.scoreRed || 0;
      if(event.stats) G.stats = event.stats;
      endGame();
      return;
    }
    if(event.type === 'leave'){
      netInterpolator.reset();
      if(G.netMode === 'host'){
        const guestPlayer = G.players.find(p => p.id === G.remoteGuestId);
        if(guestPlayer){ guestPlayer.isRemoteHuman = false; guestPlayer.isHuman = false; }
        G.remoteGuestId = null;
        G.netMode = 'local';
        netRoom = null;
        showAbilityNotif('INVITADO DESCONECTADO', '#ff2e63');
      } else if(G.netMode === 'guest'){
        netHostLeft = true;
        const pauseTitle = document.querySelector('#pauseScreen .pause-title');
        if(pauseTitle) pauseTitle.textContent = 'DESCONECTADO';
        showAbilityNotif('ANFITRIÓN DESCONECTADO', '#ff2e63');
        applyNetworkPause(true);
      }
      return;
    }
  }
  function endGame(){
    netInterpolator.reset();
    if(G.netMode === 'host' && netRoom){
      netRoom.sendEnd({ scoreBlue: G.scoreBlue, scoreRed: G.scoreRed, stats: G.stats });
    }
    const activePlayer = getActivePlayer(); if(activePlayer) activePlayer.cancelShotCharge();
    session.end(); const es = document.getElementById('endScreen'); const et = document.getElementById('endTitle'); const esc = document.getElementById('endScore');
    const storyMatch = MATCHES[G.selectedMatch] || null;
    const objective = (storyMatch && storyMatch.objective) ? storyMatch.objective : null;
    const matchWon = G.scoreBlue > G.scoreRed;
    const matchLost = G.scoreRed > G.scoreBlue;
    // Special story chapters win by objective (e.g. scoring once against the
    // World Quintet), even if the rival ends up winning the match itself.
    const chapterWon = objective ? (G.scoreBlue >= (objective.goals || 1)) : matchWon;
    if(chapterWon && objective && !matchWon){
      et.textContent = '¡OBJETIVO CUMPLIDO!'; et.style.color = '#ffd700'; et.style.textShadow = '0 0 30px #ffd700'; esc.style.color = '#ffd700'; SFX.cheer(0.4);
    }
    else if(matchWon){ et.textContent = '¡VICTORIA!'; et.style.color = '#00d9ff'; et.style.textShadow = '0 0 30px #00d9ff'; esc.style.color = '#00d9ff'; SFX.cheer(0.4); }
    else if(objective || matchLost){ et.textContent = 'DERROTA'; et.style.color = '#ff2e63'; et.style.textShadow = '0 0 30px #ff2e63'; esc.style.color = '#ff2e63'; }
    else { et.textContent = 'EMPATE'; et.style.color = '#ffd700'; et.style.textShadow = '0 0 30px #ffd700'; esc.style.color = '#ffd700'; }
    esc.textContent = `${G.scoreBlue} - ${G.scoreRed}`; es.classList.add('show');
    // Story mode: a chapter unlocks the next one when the chapter is won.
    if(storyMatch && storyMatch.story){
      const chapters = (STORY && STORY.chapters) || [];
      const index = chapters.findIndex(c => c.matchId === storyMatch.id);
      if(index >= 0 && chapterWon){
        completeStoryChapter(storyMatch.id);
        const next = chapters[index + 1];
        document.getElementById('endStoryNote').textContent = next ? 'CAPÍTULO COMPLETADO · Desbloquea el capítulo siguiente' : 'SEGUNDA SELECCIÓN COMPLETA';
      } else {
        document.getElementById('endStoryNote').textContent = objective
          ? 'Capítulo no superado · Anota al menos 1 gol antes de que te anoten 5'
          : 'Capítulo no superado · Vuelve a intentarlo';
      }
      const endRestart = document.querySelector('#endScreen .end-btn');
      if(endRestart) endRestart.textContent = 'CONTINUAR';
      try{ sessionStorage.setItem('bluelockOpenStory','1'); } catch(e){}
    }
    updateObjectiveHud();
    showMatchStats();
    SFX.whistle(true);
  }
  // === MOBILE FULLSCREEN & ORIENTATION HELPERS ===
  function isFullscreenSupported(){
    const el = document.documentElement;
    return !!(el && (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function isFullscreenActive(){
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }
  function lockLandscapeIfPossible(){
    try {
      if(screen && screen.orientation && typeof screen.orientation.lock === 'function'){
        const p = screen.orientation.lock('landscape');
        if(p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch(e) {}
  }
  function requestMobileFullscreen(){
    if(!isFullscreenSupported() || isFullscreenActive()) return;
    const el = document.documentElement;
    try {
      const req = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen();
      if(req && typeof req.then === 'function'){
        req.then(() => { lockLandscapeIfPossible(); resizeCanvas(); }).catch(() => {});
      } else {
        lockLandscapeIfPossible();
      }
    } catch(e) {}
  }
  function toggleMobileFullscreen(){
    if(!isFullscreenSupported()) return;
    if(isFullscreenActive()){
      try {
        const exit = document.exitFullscreen ? document.exitFullscreen() : (document.webkitExitFullscreen ? document.webkitExitFullscreen() : null);
        if(exit && typeof exit.catch === 'function') exit.catch(() => {});
      } catch(e) {}
    } else {
      requestMobileFullscreen();
    }
  }
  function updateFullscreenButtons(){
    const supported = isFullscreenSupported();
    const active = isFullscreenActive();
    const startFsBtn = document.getElementById('fullscreenBtn');
    if(startFsBtn){
      if(!supported){
        startFsBtn.style.display = 'none';
      } else {
        startFsBtn.textContent = active ? '✕ Salir pantalla completa' : '⛶ Pantalla completa';
      }
    }
    const mobileFsBtn = document.getElementById('btnMobileFullscreen');
    if(mobileFsBtn){
      mobileFsBtn.textContent = active ? '⤢' : '⛶';
      mobileFsBtn.title = active ? 'Salir de pantalla completa' : 'Pantalla completa';
    }
  }
  document.addEventListener('fullscreenchange', () => { updateFullscreenButtons(); resizeCanvas(); });
  document.addEventListener('webkitfullscreenchange', () => { updateFullscreenButtons(); resizeCanvas(); });
  const startFsBtn = document.getElementById('fullscreenBtn');
  if(startFsBtn) startFsBtn.addEventListener('click', () => { SFX.init(); SFX.resume(); SFX.ui(); toggleMobileFullscreen(); });
  const mobileFsBtn = document.getElementById('btnMobileFullscreen');
  if(mobileFsBtn){
    mobileFsBtn.addEventListener('click', (e) => { e.preventDefault(); toggleMobileFullscreen(); });
  }
  updateFullscreenButtons();

  function resizeCanvas(){
    const vv = window.visualViewport;
    W = Math.round((vv && vv.width) ? vv.width : window.innerWidth);
    H = Math.round((vv && vv.height) ? vv.height : window.innerHeight);
    canvas.width = W; canvas.height = H;
    // Mobile: match PC/laptop field of view (~1480x860 world units so the full
    // 800px pitch height and wide tactical view fit comfortably in landscape).
    if(G.isMobile){
      GAME_SCALE = clamp(Math.min(W / 1480, H / 860), 0.42, 1.0);
    } else {
      GAME_SCALE = 1.0;
    }
  }
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
  if(window.visualViewport){
    window.visualViewport.addEventListener('resize', resizeCanvas);
  }
  
  // === DYNAMIC MATCH CARD GENERATION ===
  function generateMatchCards(matchId){
    const match = MATCHES[matchId]; if(!match) return;
    const container = document.getElementById('heroCardsContainer'); if(!container) return;
    container.innerHTML = '';
    document.getElementById('matchVs').textContent = match.blueLabel + ' vs ' + match.redLabel;
    match.blueHeroes.forEach(hk => {
      const c = HEROES[hk]; if(!c) return;
      const card = document.createElement('div');
      card.className = 'hero-card'; card.dataset.hero = hk;
      card.style.setProperty('--card-color', c.color);
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `Jugar con ${c.name}`);
      const roleLabel = BLUE_ROLES[hk] === 'FWD' ? 'Delantero' : BLUE_ROLES[hk] === 'MID' ? 'Mediocampo' : 'Lateral';
      card.innerHTML = `<div class="hero-rarity">${c.rarity||'R'}</div><div class="hero-num-row"><div class="hero-num">${c.num}</div><img class="hero-card-img" data-img="${hk}" src="" alt=""></div><div class="hero-name">${c.name}</div><div class="hero-role">${roleLabel}</div><div class="ability-block"><div class="ability-label">Pasiva</div><div class="ability-name">${c.passive}</div><div class="ability-desc">${c.passiveDesc||''}</div></div><div class="ability-block"><div class="ability-label">Activa - E</div><div class="ability-name">${c.active}</div><div class="ability-desc">${c.activeDesc||''}</div></div><div class="awaken-block"><div class="awaken-label">Despertar - R</div><div class="ability-name">${c.awakenName}</div><div class="ability-desc">${c.awakenDesc||''}</div></div>`;
      card.querySelectorAll('.ability-desc').forEach(el => { el.title = el.textContent; });
      // Launch the match shown on these cards, never a story match that a
      // previously opened chapter modal may have left in G.selectedMatch.
      const launch = () => { SFX.init(); SFX.resume(); SFX.ui(); startGame(hk, { matchId: matchId }); };
      card.addEventListener('click', launch);
      card.addEventListener('keydown', event => {
        if(event.key === 'Enter' || event.key === ' '){ event.preventDefault(); launch(); }
      });
      container.appendChild(card);
    });
    // Re-init card images
    if(typeof initCardImages === 'function') initCardImages();
  }
  generateMatchCards('japan');
  
  // Match pill handlers (inside options-row)
  document.querySelectorAll('#matchPills .option-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#matchPills .option-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      G.selectedMatch = pill.dataset.match;
      generateMatchCards(G.selectedMatch);
      if(SFX.ctx) SFX.ui();
    });
  });
  
  document.getElementById('soundToggle').addEventListener('click', function(){ if(!SFX.ctx){ SFX.init(); SFX.resume(); SFX.ui(); return; } if(SFX.master.gain.value > 0.01){ SFX.setVolume(0); this.classList.add('muted'); this.innerHTML = '&#128263;'; if(SFX.crowdGain) SFX.crowdGain.gain.value = 0; } else { SFX.setVolume(0.55); this.classList.remove('muted'); this.innerHTML = '&#128266;'; if(SFX.crowdGain) SFX.crowdGain.gain.value = 0.08; SFX.ui(); } });
  document.getElementById('resumeBtn').addEventListener('click', () => togglePause());
  document.getElementById('quitBtn').addEventListener('click', () => quitToMenu());
  
  // === MINI MODO HISTORIA (SEGUNDA SELECCIÓN) ===
  const storyUI = window.BLStoryUI.createStoryUI({
    G,
    MATCHES,
    HEROES,
    STORY,
    BLUE_ROLES,
    formation: formationSystem,
    audio: SFX,
    document,
    localStorage: typeof localStorage !== 'undefined' ? localStorage : null,
    sessionStorage: typeof sessionStorage !== 'undefined' ? sessionStorage : null,
    helpers: {
      getActivePlayer,
      createPlayers,
      resetPositions,
      updateScoreUI,
      updateTimerUI,
      updateHeroPanel,
      updateCooldownUI,
      updateShotChargeUI,
      showAbilityNotif,
      resetFrameClock,
      startGame
    }
  });
  const {
    STORY_STORAGE_KEY, lineupEditor,
    getStoryProgress, setStoryProgress, completeStoryChapter,
    isStoryChapterUnlocked, formatStoryDuration,
    openLineupModal, renderLineupModal, toggleLineupPlayer,
    confirmLineupModal, closeLineupModal, cancelLineupModal,
    setupLineupModal, triggerStoryHalftime, applyStoryHalftime,
    renderStoryChapters, openStoryScreen, closeStoryScreen,
    startStoryChapter
  } = storyUI;
  
  // === DIFFICULTY & DURATION SELECTOR LOGIC ===
  (function(){
    const diffPills = document.querySelectorAll('#diffPills .option-pill');
    const durPills = document.querySelectorAll('#durPills .option-pill');
    const diffDesc = document.getElementById('diffDesc');
    diffPills.forEach(pill => {
      pill.addEventListener('click', () => {
        diffPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        G.difficulty = pill.dataset.diff;
        if(diffDesc) diffDesc.textContent = DIFFICULTY[G.difficulty].label;
        SFX.ui();
      });
    });
    durPills.forEach(pill => {
      pill.addEventListener('click', () => {
        durPills.forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        G.matchDuration = parseInt(pill.dataset.dur, 10);
        SFX.ui();
      });
    });
  })();
  
  // === ANIMATED START SCREEN BACKGROUND (particle field) ===
  (function(){
    const bgCanvas = document.getElementById('startBgCanvas');
    if(!bgCanvas) return;
    const bctx = bgCanvas.getContext('2d');
    let bgW, bgH, particles = [];
    let bgRunning = true;
    function resize(){ bgW = bgCanvas.width = window.innerWidth; bgH = bgCanvas.height = window.innerHeight; initParticles(); }
    function initParticles(){
      particles = [];
      const count = Math.min(80, Math.floor(bgW * bgH / 18000));
      for(let i = 0; i < count; i++){
        particles.push({
          x: visualRng() * bgW, y: visualRng() * bgH,
          vx: (visualRng() - 0.5) * 0.3, vy: -0.2 - visualRng() * 0.5,
          size: 1 + visualRng() * 2.5, alpha: 0.2 + visualRng() * 0.5,
          color: visualRng() < 0.5 ? '#00d9ff' : (visualRng() < 0.5 ? '#ff00ff' : '#4fc3f7'),
          phase: visualRng() * Math.PI * 2
        });
      }
    }
    function tick(){
      if(!bgRunning) return;
      bctx.clearRect(0, 0, bgW, bgH);
      // subtle grid
      bctx.strokeStyle = 'rgba(0,217,255,0.04)'; bctx.lineWidth = 1;
      for(let x = 0; x < bgW; x += 60){ bctx.beginPath(); bctx.moveTo(x, 0); bctx.lineTo(x, bgH); bctx.stroke(); }
      for(let y = 0; y < bgH; y += 60){ bctx.beginPath(); bctx.moveTo(0, y); bctx.lineTo(bgW, y); bctx.stroke(); }
      for(const p of particles){
        p.x += p.vx; p.y += p.vy; p.phase += 0.03;
        if(p.y < -10){ p.y = bgH + 10; p.x = visualRng() * bgW; }
        if(p.x < -10) p.x = bgW + 10; if(p.x > bgW + 10) p.x = -10;
        const flicker = 0.7 + Math.sin(p.phase) * 0.3;
        bctx.fillStyle = p.color; bctx.globalAlpha = p.alpha * flicker;
        bctx.shadowColor = p.color; bctx.shadowBlur = 8;
        bctx.beginPath(); bctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); bctx.fill();
      }
      bctx.globalAlpha = 1; bctx.shadowBlur = 0;
      requestAnimationFrame(tick);
    }
    window.stopStartBg = function(){
      bgRunning = false;
      const el = document.getElementById('startBg');
      if(el) el.style.display = 'none';
      bctx.clearRect(0, 0, bgW, bgH);
    };
    window.addEventListener('resize', resize);
    resize(); tick();
  })();
  // === INIT CARD IMAGES ===
  function initCardImages(){
    document.querySelectorAll('.hero-card-img').forEach(img => {
      const key = img.dataset.img;
      if(CHAR_IMAGES[key] && CHAR_IMAGES[key].src){
        img.src = CHAR_IMAGES[key].src;
      }
    });
  }
  // Run on initial load
  if(typeof CHAR_IMAGES !== 'undefined') initCardImages();
  
  setupFormationEditor();
  setupLineupModal();
  resizeCanvas();
  // === ENTITY CLASSES (simulation layer) ===
  const { Ball, Player } = window.BLEntities.createEntityClasses({
    constants: window.BLConstants,
    math: window.BLMath,
    G,
    audio: SFX,
    rng: simRng,
    abilities: window.BLAbilities,
    helpers: {
      trackShot, trackPass, trackTackle, trackGoal, addCombo,
      suppressControlEffects, moveToward, switchToHumanPlayer,
      spawnParticles, triggerGoal, grantAwakening, updateShotChargeUI,
      showAbilityNotif
    }
  });
  
  // === ENTITY RENDERER ===
  const entityRenderer = window.BLEntityRenderer.createEntityRenderer({
    constants: window.BLConstants,
    math: window.BLMath,
    G,
    ctx,
    charImages: CHAR_IMAGES,
    camera: {
      get x() { return camX; },
      get y() { return camY; },
      get scale() { return GAME_SCALE; }
    },
    viewport: {
      get w() { return W; },
      get h() { return H; },
      get scale() { return GAME_SCALE; }
    }
  });
  const drawBall = entityRenderer.drawBall;
  const drawPlayer = entityRenderer.drawPlayer;
  
  const input = window.BLInput.createInput({
    G,
    keys,
    isMobile: G.isMobile,
    getActivePlayer,
    dist,
    HEROES,
    RIVALS,
    canvas,
    isRemote: () => G.netMode === 'guest',
    actions: {
      togglePause,
      switchHero,
      grantAwakening,
      toggleDebugAI,
      remote: inputRemoteAction
    }
  });
  input.setup();
  
  // === PRIVATE 1v1 LOBBY ===
  lobby = window.BLLobby.createLobby({
    G,
    MATCHES,
    window,
    document,
    createTransport: window.BLNetTransport.createTransport,
    createRoomSession: window.BLRoom.createRoomSession,
    generateRoomCode: window.BLNetTransport.generateRoomCode,
    normalizeRoomCode: window.BLNetTransport.normalizeRoomCode,
    onHostStart: startNetworkMatch,
    onGuestStart: startGuestMatch,
    onRoomEvent: handleRoomEvent,
    audio: SFX
  });
  const multiplayerBtn = document.getElementById('multiplayerBtn');
  if(multiplayerBtn) multiplayerBtn.addEventListener('click', () => { SFX.ui(); lobby.open(); });
  
  // If the browser throttles requestAnimationFrame because the host switched
  // tabs, keep the authoritative simulation and network snapshots alive.
  setInterval(() => {
    if(!G.gameRunning) return;
    const now = performance.now();
    const hidden = document.hidden || document.visibilityState === 'hidden';
    // Hidden tabs pause requestAnimationFrame. The host still needs to simulate
    // and send snapshots, and a guest can still ask to resume, so animate()
    // keeps running at ~20 Hz. When visible, only recover from a genuinely
    // stalled frame loop.
    if(hidden ? now - G.lastTime > 40 : now - G.lastTime > 250) animate(now);
  }, 50);
})();
