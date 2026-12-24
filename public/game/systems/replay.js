(function(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BLReplay = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';

  const REPLAY_FRAME_LIMIT = 150;   // 2.5 s at 60 Hz
  const REPLAY_STEP = 1 / 60;       // one simulation step
  const REPLAY_SLOWMO = 0.8;        // 80% speed keeps the play readable
  const REPLAY_END_HOLD = 0.6;      // hold the last frame before the celebration

  function replayAngleLerp(a, b, t) {
    let diff = (b - a) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function createReplaySystem(runtime) {
    const {
      G, FIELD, clamp, camera, viewport,
      audio, document: doc, onReplayEnd
    } = runtime;

    function recordReplayFrame() {
      if (G.replayMode || !G.ball) return;
      const ball = G.ball;
      const frame = {
        ball: {
          x: ball.x, y: ball.y, z: ball.z,
          rotation: ball.rotation || 0,
          state: ball.state,
          massDestructionShot: !!ball.massDestructionShot,
          shidouShot: !!ball.shidouShot,
          shidouGuaranteed: !!ball.shidouGuaranteed,
          saeGuaranteed: !!ball.saeGuaranteed
        },
        players: G.players.map(p => ({
          x: p.x, y: p.y, facingAngle: p.facingAngle,
          charKey: p.charKey, team: p.team, heroKey: p.heroKey, rivalKey: p.rivalKey,
          size: p.size, hasBall: p.hasBall, isAwakened: p.isAwakened,
          tackleActive: p.tackleActive > 0, dashTimer: p.dashTimer > 0,
          activeTimer: p.activeTimer > 0, nagiCharge: p.nagiCharge > 0
        }))
      };
      G.replayFrames.push(frame);
      if (G.replayFrames.length > REPLAY_FRAME_LIMIT) G.replayFrames.shift();
    }

    function snapReplayCamera() {
      const goalCX = G.replayGoalX || (FIELD.x + FIELD.w / 2);
      const goalCY = FIELD.y + FIELD.h / 2;
      const viewW = viewport.w / viewport.scale;
      const viewH = viewport.h / viewport.scale;
      const targetX = G.ball.x * 0.7 + goalCX * 0.3 - viewW / 2;
      const targetY = G.ball.y * 0.7 + goalCY * 0.3 - viewH / 2;
      camera.x = clamp(targetX, FIELD.x - 60, FIELD.x + FIELD.w - viewW + 60);
      camera.y = clamp(targetY, FIELD.y - 40, FIELD.y + FIELD.h - viewH + 40);
    }

    function applyReplayPose(a, b, t) {
      const ball = G.ball;
      const ba = a.ball;
      const bb = b.ball;
      ball.x = ba.x + (bb.x - ba.x) * t;
      ball.y = ba.y + (bb.y - ba.y) * t;
      ball.z = ba.z + (bb.z - ba.z) * t;
      ball.vx = bb.x - ba.x;
      ball.vy = bb.y - ba.y;
      ball.vz = bb.z - ba.z;
      ball.rotation = (ba.rotation || 0) + ((bb.rotation || 0) - (ba.rotation || 0)) * t;
      ball.state = ba.state === 'owned' ? 'free' : (ba.state || 'free');
      ball.owner = null;
      ball.passTarget = null;
      ball.perfectHoming = false;
      ball.uninterceptablePass = false;
      ball.naruhayaPassTimer = 0;
      ball.planetaryHotline = null;
      ball.massDestructionShot = !!ba.massDestructionShot;
      ball.shidouShot = !!ba.shidouShot;
      ball.shidouGuaranteed = !!ba.shidouGuaranteed;
      ball.saeGuaranteed = !!ba.saeGuaranteed;

      const count = Math.min(G.players.length, a.players.length, b.players.length);
      for (let i = 0; i < count; i++) {
        const p = G.players[i];
        const pa = a.players[i];
        const pb = b.players[i];
        p.x = pa.x + (pb.x - pa.x) * t;
        p.y = pa.y + (pb.y - pa.y) * t;
        p.facingAngle = replayAngleLerp(pa.facingAngle, pb.facingAngle, t);
        p.hasBall = !!pa.hasBall;
        p.isAwakened = !!pa.isAwakened;
        p.tackleActive = pa.tackleActive ? 0.2 : 0;
        p.dashTimer = pa.dashTimer ? 0.2 : 0;
        p.activeTimer = pa.activeTimer ? 0.2 : 0;
        p.nagiCharge = pa.nagiCharge ? 0.2 : 0;
        p.vx = 0;
        p.vy = 0;
      }
    }

    function restoreReplayFrame(frame) {
      applyReplayPose(frame, frame, 0);
    }

    function startGoalReplay(team) {
      if (G.replayFrames.length === 0) {
        if (onReplayEnd) onReplayEnd(team);
        return;
      }
      G.replayMode = true;
      G.replayTeam = team;
      G.replayFrameIdx = 0;
      G.replayTimer = 0;
      restoreReplayFrame(G.replayFrames[0]);
      snapReplayCamera();
      const banner = doc && doc.getElementById ? doc.getElementById('replayBanner') : null;
      if (banner) {
        banner.classList.remove('show');
        void banner.offsetWidth;
        banner.classList.add('show');
      }
      if (audio && audio.whistle) audio.whistle(false);
    }

    function endGoalReplay() {
      G.replayMode = false;
      G.replayFrames = [];
      const banner = doc && doc.getElementById ? doc.getElementById('replayBanner') : null;
      if (banner) banner.classList.remove('show');
      if (onReplayEnd) onReplayEnd(G.replayTeam);
    }

    function updateGoalReplay(dt) {
      const frames = G.replayFrames;
      const lastIdx = frames.length - 1;
      if (lastIdx <= 0) {
        endGoalReplay();
        return;
      }
      G.replayTimer += dt * REPLAY_SLOWMO;
      const totalTime = lastIdx * REPLAY_STEP;
      const t = Math.min(G.replayTimer, totalTime);
      const pos = t / REPLAY_STEP;
      const i0 = Math.min(Math.floor(pos), lastIdx);
      const i1 = Math.min(i0 + 1, lastIdx);
      const alpha = Math.min(pos - i0, 1);
      applyReplayPose(frames[i0], frames[i1], alpha);
      G.replayFrameIdx = i1;
      const speed = Math.hypot(G.ball.vx, G.ball.vy);
      if (speed > 4 && G.trails.length < 100) {
        G.trails.push({
          x: G.ball.x, y: G.ball.y, z: G.ball.z,
          life: 0.45, maxLife: 0.45,
          color: G.replayTeam === 'blue' ? '#00d9ff' : '#ff2e63'
        });
      }
      if (G.replayTimer >= totalTime + REPLAY_END_HOLD) endGoalReplay();
    }

    return {
      recordReplayFrame,
      startGoalReplay,
      snapReplayCamera,
      replayAngleLerp,
      applyReplayPose,
      restoreReplayFrame,
      updateGoalReplay,
      endGoalReplay
    };
  }

  return {
    REPLAY_FRAME_LIMIT,
    REPLAY_STEP,
    REPLAY_SLOWMO,
    REPLAY_END_HOLD,
    replayAngleLerp,
    createReplaySystem
  };
});
