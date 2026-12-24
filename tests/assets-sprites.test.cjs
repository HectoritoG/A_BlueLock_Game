const test = require('node:test');
const assert = require('node:assert/strict');

const { CHAR_SPRITE_SPECS, createCharacterImages, createSprites } = require('../public/game/assets/sprites.js');

test('createCharacterImages builds base and awaken entries including webp overrides', () => {
  class FakeImage {
    constructor() { this.src = ''; }
  }
  const images = createCharacterImages({ Image: FakeImage });
  assert.equal(Object.keys(images).length, CHAR_SPRITE_SPECS.length * 2);
  assert.equal(images.isagi.src, 'characters/isagi.jpg');
  assert.equal(images.isagi_awaken.src, 'characters/isagi_awaken.jpg');
  assert.equal(images.gagamaru.src, 'characters/gagamaru.jpg');
  assert.equal(images.gagamaru_awaken.src, 'characters/gagamaru_awaken.webp');
});

test('createSprites degrades safely without a browser DOM', () => {
  const { charImages, vfx } = createSprites({ Image: null, document: null });
  assert.ok(charImages.rin);
  assert.equal(vfx.hioriSnowflake.ready, false);
  assert.equal(vfx.kuronaBlackHole.ready, false);
  assert.equal(vfx.karasuCrow.ready, false);
  assert.equal(vfx.barouLion.ready, false);
});
