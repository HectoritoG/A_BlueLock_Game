const test = require('node:test');
const assert = require('node:assert/strict');

const constants = require('../public/game/core/constants.js');
const math = require('../public/game/core/math.js');
const { createAbilityRegistry, BALL_REQUIRED_KEYS } = require('../public/game/abilities/registry.js');

function noop() {}

function makeRegistry(storyMode) {
  const G = {
    storyMode: !!storyMode,
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, state: 'free', owner: null },
    illusions: [],
    yukimiyaGhosts: [],
    hioriSnowfields: [],
    kuronaBlackHoles: [],
    karasuCrow: null,
    cameraShake: 0
  };
  return createAbilityRegistry({
    constants,
    math,
    G,
    audio: { ability: noop, kick: noop, tackle: noop, pass: noop, whistle: noop },
    rng: () => 0.5,
    helpers: {
      trackShot: noop, trackPass: noop, trackTackle: noop, trackGoal: noop,
      addCombo: noop, suppressControlEffects: noop, moveToward: noop,
      switchToHumanPlayer: noop, spawnParticles: noop, triggerGoal: noop,
      grantAwakening: noop, updateShotChargeUI: noop, showAbilityNotif: noop
    }
  });
}

test('ability registry exports ball-required keys and registers all character handlers', () => {
  assert.deepEqual(BALL_REQUIRED_KEYS, ['rin', 'bachira', 'hiori', 'ness', 'kurona']);
  const reg = makeRegistry(false);
  const ids = reg.getHandlerIds();
  assert.ok(ids.length >= 35, 'expected all character ability handlers to be registered');
});

test('story-gated handlers only match when storyMode is enabled', () => {
  const normalReg = makeRegistry(false);
  const storyReg = makeRegistry(true);

  const heroNiko = { charKey: 'niko', heroKey: 'niko', rivalKey: null };
  const rivalHayate = { charKey: 'hayate', heroKey: null, rivalKey: 'hayate' };

  assert.equal(normalReg.findHandler(heroNiko), null);
  assert.ok(storyReg.findHandler(heroNiko));

  assert.equal(normalReg.findHandler(rivalHayate), null);
  assert.ok(storyReg.findHandler(rivalHayate));
});
