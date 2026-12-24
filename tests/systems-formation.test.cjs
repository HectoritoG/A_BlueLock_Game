const test = require('node:test');
const assert = require('node:assert/strict');

const constants = require('../public/game/core/constants.js');
const math = require('../public/game/core/math.js');
const { createFormationSystem } = require('../public/game/systems/formation.js');

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); }
  };
}

test('normalizeStoryLineup preserves squad order and enforces size', () => {
  const G = { storyMode: true, storyHalf: 'first', storyLineup: null };
  const formation = createFormationSystem({ constants, math, G, storage: createMemoryStorage() });
  const match = constants.MATCHES.second6;

  const picked = ['niko', 'karasu', 'isagi', 'rin', 'nagi', 'barou', 'hiori', 'bachira'];
  const normalized = formation.normalizeStoryLineup(match, picked);
  assert.equal(normalized.length, 8);
  assert.equal(normalized[0], 'isagi');
  assert.equal(normalized[normalized.length - 1], 'niko');

  // Invalid count falls back to default 8
  const fallback = formation.normalizeStoryLineup(match, ['isagi']);
  assert.equal(fallback.length, 8);
});

test('clampFormationPosition restricts goalkeeper to goal box and field players to half', () => {
  const G = { storyMode: false, storyHalf: 'first', storyLineup: null };
  const formation = createFormationSystem({ constants, math, G, storage: createMemoryStorage() });

  const gk = formation.clampFormationPosition('gagamaru', 0.5, 0.1);
  assert.equal(gk.x, 0.08);
  assert.equal(gk.y, 0.3);

  const fwd = formation.clampFormationPosition('isagi', 1.5, -0.5);
  assert.equal(fwd.x, 0.98);
  assert.equal(fwd.y, 0.04);
});

test('save, load and clear formation positions round-trip through storage', () => {
  const G = { storyMode: false, storyHalf: 'first', storyLineup: null };
  const formation = createFormationSystem({ constants, math, G, storage: createMemoryStorage() });

  const custom = { gagamaru: { x: 0.04, y: 0.5 }, isagi: { x: 0.85, y: 0.5 } };
  formation.saveFormationPositions('japan', 'isagi', custom);
  assert.deepEqual(formation.loadFormationPositions('japan', 'isagi'), custom);

  const slots = formation.getFormationWithGK('japan', 'isagi');
  assert.equal(slots.length, 9);
  const isagiSlot = slots.find(s => s.key === 'isagi');
  assert.ok(isagiSlot && Math.abs(isagiSlot.x - (constants.FIELD.x + 0.85 * constants.FIELD.w / 2)) < 1);

  formation.clearFormationPositions('japan', 'isagi');
  assert.equal(formation.loadFormationPositions('japan', 'isagi'), null);
});
