const test = require('node:test');
const assert = require('node:assert/strict');

const {
  REPLAY_FRAME_LIMIT,
  replayAngleLerp,
  createReplaySystem
} = require('../public/game/systems/replay.js');
const { clamp } = require('../public/game/core/math.js');
const { FIELD } = require('../public/game/core/constants.js');

test('replayAngleLerp interpolates across the -PI/PI wrap using the shortest arc', () => {
  const a = Math.PI - 0.1;
  const b = -Math.PI + 0.1;
  const mid = replayAngleLerp(a, b, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.01, 'midpoint should cross PI, not 0');
});

test('replay system records frames up to REPLAY_FRAME_LIMIT and plays back to completion', () => {
  const G = {
    replayMode: false,
    replayFrames: [],
    replayTimer: 0,
    replayFrameIdx: 0,
    replayTeam: null,
    replayGoalX: FIELD.x + FIELD.w,
    trails: [],
    ball: { x: 100, y: 200, z: 0, vx: 0, vy: 0, vz: 0, rotation: 0, state: 'shot' },
    players: [{ x: 90, y: 200, vx: 0, vy: 0, facingAngle: 0, charKey: 'isagi', team: 'blue', size: 1, hasBall: false, isAwakened: false, tackleActive: 0, dashTimer: 0, activeTimer: 0, nagiCharge: 0 }]
  };
  const camera = { x: 0, y: 0 };
  let endedTeam = null;
  const replay = createReplaySystem({
    G,
    FIELD,
    clamp,
    camera,
    viewport: { w: 1280, h: 720, scale: 1 },
    audio: { whistle() {} },
    document: null,
    onReplayEnd: (team) => { endedTeam = team; }
  });

  for (let i = 0; i < REPLAY_FRAME_LIMIT + 10; i++) {
    G.ball.x = 100 + i * 5;
    replay.recordReplayFrame();
  }
  assert.equal(G.replayFrames.length, REPLAY_FRAME_LIMIT);

  replay.startGoalReplay('blue');
  assert.equal(G.replayMode, true);
  assert.equal(G.ball.x, 150, 'should restore oldest retained frame');

  // Advance through the whole replay + hold time
  for (let i = 0; i < 300 && G.replayMode; i++) {
    replay.updateGoalReplay(1 / 60);
  }
  assert.equal(G.replayMode, false);
  assert.equal(endedTeam, 'blue');
});
