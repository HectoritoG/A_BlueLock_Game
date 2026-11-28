const test = require('node:test');
const assert = require('node:assert/strict');

const { createFixedStepLoop, resolveSimHz, DEFAULTS } = require('../../public/game/core/loop.js');

function runFor(loop, hz, seconds) {
  const frameMs = 1000 / hz;
  const frames = Math.round(hz * seconds);
  let steps = 0;
  for (let i = 0; i < frames; i++) steps += loop.advance(frameMs);
  return steps;
}

test('a 60 Hz display runs one simulation step per frame', () => {
  const loop = createFixedStepLoop();
  assert.equal(loop.advance(1000 / 60), 1);
  assert.equal(loop.advance(1000 / 60), 1);
  assert.equal(runFor(createFixedStepLoop(), 60, 1), 60);
});

test('a 144 Hz display still runs 60 simulation steps per second', () => {
  const steps = runFor(createFixedStepLoop(), 144, 1);
  assert.ok(steps === 60 || steps === 59, 'expected about 60 steps, got ' + steps);
});

test('a 240 Hz display still runs 60 simulation steps per second', () => {
  const steps = runFor(createFixedStepLoop(), 240, 1);
  assert.ok(steps === 60 || steps === 59, 'expected about 60 steps, got ' + steps);
});

test('a loop configured for 144 Hz runs 144 simulation steps per second', () => {
  const loop = createFixedStepLoop({ stepMs: 1000 / 144, maxSteps: 9 });
  const steps = runFor(loop, 144, 1);
  assert.ok(steps === 144 || steps === 143, 'expected about 144 steps, got ' + steps);
});

test('a 30 Hz display catches up with two steps per frame', () => {
  const loop = createFixedStepLoop();
  assert.equal(loop.advance(1000 / 30), 2);
  assert.equal(runFor(createFixedStepLoop(), 30, 1), 60);
});

test('a long stall is capped instead of fast-forwarding the match', () => {
  const loop = createFixedStepLoop();
  const steps = loop.advance(2000);
  assert.equal(steps, DEFAULTS.maxSteps);
  assert.ok(loop.getDroppedSteps() > 0);
  assert.equal(loop.getAccumulator(), 0);
});

test('an invalid elapsed time is ignored', () => {
  const loop = createFixedStepLoop();
  assert.equal(loop.advance(-50), 0);
  assert.equal(loop.advance(NaN), 0);
  assert.equal(loop.advance(undefined), 0);
  assert.equal(loop.getAccumulator(), 0);
});

test('reset clears the pending accumulator', () => {
  const loop = createFixedStepLoop();
  loop.advance(10);
  assert.ok(loop.getAccumulator() > 0);
  loop.reset();
  assert.equal(loop.getAccumulator(), 0);
});

test('the accumulated remainder is carried to the next frame', () => {
  const loop = createFixedStepLoop();
  // Two 10 ms frames do not reach a step; the third one does.
  assert.equal(loop.advance(10), 0);
  assert.equal(loop.advance(10), 1);
  assert.ok(loop.getAccumulator() > 0);
});

test('a measured refresh rate snaps to a common display rate', () => {
  assert.equal(resolveSimHz(143.9), 144);
  assert.equal(resolveSimHz(59.8), 60);
  assert.equal(resolveSimHz(119.6), 120);
  assert.equal(resolveSimHz(164.2), 165);
  assert.equal(resolveSimHz(72), 75);
});

test('an unusual refresh rate is kept instead of snapped', () => {
  assert.equal(resolveSimHz(110), 110);
});

test('the simulation rate is clamped to the safe range', () => {
  assert.equal(resolveSimHz(30), 60);
  assert.equal(resolveSimHz(240), 165);
  assert.equal(resolveSimHz(30, { minHz: 60, maxHz: 144 }), 60);
  assert.equal(resolveSimHz(240, { minHz: 60, maxHz: 144 }), 144);
});

test('an invalid refresh measurement falls back to 60 Hz', () => {
  assert.equal(resolveSimHz(NaN), 60);
  assert.equal(resolveSimHz(0), 60);
  assert.equal(resolveSimHz(undefined), 60);
});
