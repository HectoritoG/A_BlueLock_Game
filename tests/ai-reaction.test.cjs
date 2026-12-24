const test = require('node:test');
const assert = require('node:assert/strict');

const constants = require('../public/game/core/constants.js');
const math = require('../public/game/core/math.js');
const { createMatchState } = require('../public/game/core/match-state.js');
const BLAI = require('../public/game/ai.js');
const { createEntityClasses } = require('../public/game/entities.js');
const { createAIController } = require('../public/game/systems/ai-controller.js');

const noop = () => {};
const audio = new Proxy({}, { get: () => noop });

function createTestEnv(difficulty = 'normal') {
  const G = createMatchState({ selectedMatch: 'japan', selectedHero: 'isagi', difficulty });
  G.gameRunning = true;
  const rng = () => 0.5; // deterministic midpoint jitter = 1.0x

  const aiCtrl = createAIController({
    constants, math, BLAI, G, ctx: null, camera: { x: 0, y: 0 }, audio, rng,
    helpers: {
      getEffectiveDifficulty: () => G.difficulty,
      showAbilityNotif: noop,
      spawnParticles: noop,
      getActivePlayer: () => G.players.find(p => p.isHuman) || null,
      addCombo: noop
    }
  });

  const { Ball, Player } = createEntityClasses({
    constants, math, G, audio, rng,
    helpers: {
      trackShot: noop, trackPass: noop, trackTackle: noop, trackGoal: noop,
      addCombo: noop,
      suppressControlEffects: aiCtrl.suppressControlEffects,
      moveToward: aiCtrl.moveToward,
      switchToHumanPlayer: noop,
      spawnParticles: noop,
      triggerGoal: noop,
      grantAwakening: noop,
      updateShotChargeUI: noop,
      showAbilityNotif: noop
    }
  });

  G.ball = new Ball();
  return { G, aiCtrl, Ball, Player };
}

test('turnover gives defending NPCs a human reaction delay scaled by difficulty', () => {
  const delays = {};
  for (const diff of ['easy', 'normal', 'hard', 'legendary']) {
    const { G, aiCtrl, Player } = createTestEnv(diff);
    const human = new Player(600, 400, 'blue', 'hero', 'isagi', 'FWD');
    human.isHuman = true;
    const rival = new Player(750, 400, 'red', 'hero', 'karasu', 'MID');
    const rivalGk = new Player(constants.FIELD.x + constants.FIELD.w - 60, 400, 'red', 'goalkeeper', 'rival_gk', 'GK');
    G.players = [human, rival, rivalGk];

    // Rival initially has the ball
    G.ball.owner = rival; G.ball.state = 'owned'; rival.hasBall = true;
    aiCtrl.updateTeamTactics(1 / 30);
    assert.equal(rival.aiReactTimer, 0);

    // Human steals the ball (turnover!)
    rival.hasBall = false;
    G.ball.owner = human; G.ball.state = 'owned'; human.hasBall = true;
    aiCtrl.updateTeamTactics(1 / 30);

    assert.ok(rival.aiReactTimer > 0, diff + ': rival field NPC should get a human reaction delay on turnover');
    assert.equal(rivalGk.aiReactTimer, 0, diff + ': goalkeeper reflexes must not be delayed');
    assert.equal(human.aiReactTimer, 0, diff + ': human player must not get an AI reaction delay');
    delays[diff] = rival.aiReactTimer;
  }

  assert.ok(delays.easy > delays.normal, 'easy should react slower than normal');
  assert.ok(delays.normal > delays.hard, 'normal should react slower than hard');
  assert.ok(delays.hard > delays.legendary, 'hard should react slower than legendary');
});

test('during reaction window an NPC does not immediately snap onto the new carrier or tackle', () => {
  const { G, aiCtrl, Player } = createTestEnv('normal');
  const human = new Player(600, 400, 'blue', 'hero', 'isagi', 'FWD');
  human.isHuman = true;
  const rival = new Player(640, 400, 'red', 'hero', 'karasu', 'MID');
  // Rival was previously moving away to the right before the turnover
  rival.aiTarget = { x: 900, y: 400, kind: 'support' };
  G.players = [human, rival];

  G.ball.owner = rival; G.ball.state = 'owned'; rival.hasBall = true;
  aiCtrl.updateTeamTactics(1 / 30);

  // Human wins the ball
  rival.hasBall = false;
  G.ball.owner = human; G.ball.state = 'owned'; human.hasBall = true;
  human.receiveImmunity = 0; // even without immunity, reaction window prevents instant frame-0 tackle
  aiCtrl.updateTeamTactics(1 / 30);

  assert.ok(rival.aiReactTimer > 0.2);
  aiCtrl.updateAI(rival, 1 / 60);
  assert.ok(rival.vx >= 0, 'during reaction delay rival should still drift toward prior target instead of snapping left at human');
  assert.equal(rival.tackleActive, 0, 'rival must not frame-0 tackle during reaction delay');

  // After reaction delay expires, rival locks onto the human carrier and presses
  for (let i = 0; i < 30; i++) {
    aiCtrl.updateAI(rival, 1 / 60);
    rival.update(1 / 60);
  }
  assert.equal(rival.aiReactTimer, 0);
  assert.equal(rival.aiTarget.kind, 'press', 'after reaction window rival should switch to pressing');
  assert.ok(rival.vx < 0, 'after reaction window rival should accelerate left toward human');
});

test('pass receivers still react immediately without being blocked by aiReactTimer', () => {
  const { G, aiCtrl, Player } = createTestEnv('normal');
  const passer = new Player(300, 400, 'blue', 'hero', 'isagi', 'MID');
  const receiver = new Player(700, 400, 'blue', 'hero', 'rin', 'FWD');
  receiver.aiReactTimer = 0.35;
  G.players = [passer, receiver];
  G.ball.x = 640; G.ball.y = 400; G.ball.z = 0;
  G.ball.vx = 10; G.ball.vy = 0;
  G.ball.state = 'pass';
  G.ball.passTarget = receiver;

  aiCtrl.updateAI(receiver, 1 / 60);
  assert.equal(receiver.aiTarget.kind, 'receive', 'intended pass receiver must still step to receive the ball');
});

test('goalkeeper limits pass range and power instead of sniping a far striker across the pitch', () => {
  const { G, aiCtrl, Player } = createTestEnv('normal');
  const gk = new Player(constants.FIELD.x + 60, 700, 'blue', 'goalkeeper', 'gagamaru', 'GK');
  const defender = new Player(constants.FIELD.x + 650, 620, 'blue', 'hero', 'kurona', 'DEF');
  const farStriker = new Player(constants.FIELD.x + 2600, 700, 'blue', 'hero', 'isagi', 'FWD');
  G.players = [gk, defender, farStriker];
  G.ball.owner = gk; G.ball.state = 'owned'; gk.hasBall = true;

  assert.ok(gk.getPassPower(farStriker) <= 15, 'GK ground pass power must be capped at 15');

  aiCtrl.updateTeamTactics(1 / 30);
  aiCtrl.updateAI(gk, 1 / 60);
  assert.equal(G.ball.state, 'pass');
  assert.equal(G.ball.passTarget, defender, 'GK must distribute to an open defender in range instead of a far striker');
  assert.equal(G.ball.gkPass, true);
  assert.ok(Math.hypot(G.ball.vx, G.ball.vy) <= 16.5, 'GK pass launch speed must stay bounded');

  // When only a far striker exists (> 1150 px), GK clears as a loose ball instead of a guided pass
  G.players = [gk, farStriker];
  G.ball.owner = gk; G.ball.state = 'owned'; gk.hasBall = true; gk.aiTimer = 0;
  aiCtrl.updateAI(gk, 1 / 60);
  assert.equal(G.ball.state, 'free', 'GK with no teammate in range must clear as a loose ball, not a cross-field guided pass');
  assert.equal(G.ball.passTarget, null);
});
