const test = require('node:test');
const assert = require('node:assert/strict');

const constants = require('../public/game/core/constants.js');

test('Segunda Selección chapters are defined in order', () => {
  assert.ok(constants.STORY, 'STORY must be exported');
  assert.equal(constants.STORY.id, 'secondSelection');
  assert.equal(constants.STORY.chapters.length, 5);
  assert.deepEqual(constants.STORY.chapters.map(c => c.matchId), ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5']);
  assert.deepEqual(constants.STORY.chapters.map(c => c.order), [1, 2, 3, 4, 5]);
  assert.equal(constants.STORY.chapters[0].requires, null);
  assert.equal(constants.STORY.chapters[1].requires, 'second3v3');
  assert.equal(constants.STORY.chapters[2].requires, 'second2v2');
  assert.equal(constants.STORY.chapters[3].requires, 'second3v3b');
  assert.equal(constants.STORY.chapters[4].requires, 'second4v4');
});

test('story rivals always use the legendary difficulty profile', () => {
  assert.equal(constants.STORY_DIFFICULTY, 'legendary');
  assert.ok(constants.DIFFICULTY[constants.STORY_DIFFICULTY].rivalAbility >
    constants.DIFFICULTY.normal.rivalAbility, 'legendary must be sharper than normal');
  assert.ok(constants.DIFFICULTY[constants.STORY_DIFFICULTY].tactical >
    constants.DIFFICULTY.hard.tactical, 'legendary must press harder than hard');
});

test('chapter 1 is the 3 vs 3 matchup', () => {
  const match = constants.MATCHES.second3v3;
  assert.ok(match, 'match second3v3 missing');
  assert.equal(match.story.order, 1);
  assert.deepEqual(match.blueHeroes, ['rin', 'tokimitsu', 'aryu']);
  assert.deepEqual(match.redRivals, ['isagi', 'nagi', 'bachira']);
  assert.equal(match.forcedHero, 'rin');
  assert.ok(match.duration > 0);
});

test('chapter 2 is the 2 vs 2 matchup and requires chapter 1', () => {
  const match = constants.MATCHES.second2v2;
  assert.ok(match, 'match second2v2 missing');
  assert.equal(match.story.order, 2);
  assert.equal(match.story.requires, 'second3v3');
  assert.deepEqual(match.blueHeroes, ['isagi', 'nagi']);
  assert.deepEqual(match.redRivals, ['barou', 'naruhaya']);
  assert.equal(match.forcedHero, 'isagi');
  assert.ok(match.duration > 0);
});

test('chapter 3 is the 3 vs 3 matchup (Isagi, Nagi, Barou vs Reo, Kunigami, Chigiri)', () => {
  const match = constants.MATCHES.second3v3b;
  assert.ok(match, 'match second3v3b missing');
  assert.equal(match.story.order, 3);
  assert.equal(match.story.requires, 'second2v2');
  assert.deepEqual(match.blueHeroes, ['isagi', 'nagi', 'barou']);
  assert.deepEqual(match.redRivals, ['reo', 'kunigami', 'chigiri']);
  assert.equal(match.forcedHero, 'isagi');
  assert.ok(match.duration > 0);
});

test('chapter 4 is the 4 vs 4 matchup (Isagi, Barou, Nagi, Chigiri vs Rin, Bachira, Aryu, Tokimitsu)', () => {
  const match = constants.MATCHES.second4v4;
  assert.ok(match, 'match second4v4 missing');
  assert.equal(match.story.order, 4);
  assert.equal(match.story.requires, 'second3v3b');
  assert.deepEqual(match.blueHeroes, ['isagi', 'barou', 'nagi', 'chigiri']);
  assert.deepEqual(match.redRivals, ['rin', 'bachira', 'aryu', 'tokimitsu']);
  assert.equal(match.forcedHero, 'isagi');
  assert.ok(match.duration > 0);
});

test('chapter 5 is the special 5 vs 5 against the World Quintet', () => {
  const match = constants.MATCHES.second5v5;
  assert.ok(match, 'match second5v5 missing');
  assert.equal(match.story.order, 5);
  assert.equal(match.story.requires, 'second4v4');
  assert.deepEqual(match.blueHeroes, ['rin', 'bachira', 'isagi', 'aryu', 'tokimitsu']);
  assert.deepEqual(match.redRivals, ['loki', 'adam', 'luna', 'dada', 'pablo']);
  assert.equal(match.forcedHero, 'rin');
  assert.ok(match.duration > 0);
  assert.deepEqual(match.objective, { goals: 1, rivalLimit: 5 });
});

test('every story roster references known heroes and rivals', () => {
  for(const matchId of ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5']){
    const match = constants.MATCHES[matchId];
    assert.ok(match, 'missing ' + matchId);
    for(const hk of match.blueHeroes){
      assert.ok(constants.HEROES[hk], matchId + ' blue hero ' + hk);
    }
    for(const rk of match.redRivals){
      assert.ok(constants.RIVALS[rk], matchId + ' red rival ' + rk);
    }
  }
  assert.ok(constants.RIVALS.naruhaya, 'NARUHAYA must exist');
  assert.equal(constants.RIVALS.naruhaya.name, 'NARUHAYA');
  assert.equal(constants.RIVALS.naruhaya.active, 'Off ball movements');
  assert.ok(constants.NARUHAYA_OFFBALL_SPEED < 1.2, 'the off-ball boost must stay modest');
  // The first chapter is reversed: Rin's side is playable, Isagi's side is rival.
  for(const hk of ['rin', 'tokimitsu', 'aryu']) assert.ok(constants.HEROES[hk], 'playable hero ' + hk);
  for(const rk of ['isagi', 'nagi', 'bachira']) assert.ok(constants.RIVALS[rk], 'rival ' + rk);
  // New story chapters need Barou as a playable hero and Chigiri as a rival.
  assert.ok(constants.HEROES.barou, 'BAROU must exist as a playable hero');
  assert.ok(constants.RIVALS.chigiri, 'CHIGIRI must exist as a rival');
  // The World Quintet rivals must be defined with their display names.
  assert.equal(constants.RIVALS.loki.name, 'LOKI');
  assert.equal(constants.RIVALS.adam.name, 'ADAM BLAKE');
  assert.equal(constants.RIVALS.luna.name, 'LEONARDO LUNA');
  assert.equal(constants.RIVALS.dada.name, 'DADA SILVA');
  assert.equal(constants.RIVALS.pablo.name, 'PABLO CAVASOZ');
});

test('story matches define fixed slot lists', () => {
  for(const matchId of ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5']){
    const match = constants.MATCHES[matchId];
    assert.ok(Array.isArray(match.blueSlots) && match.blueSlots.length > 0, matchId + ' needs blueSlots');
    assert.ok(Array.isArray(match.redSlots) && match.redSlots.length > 0, matchId + ' needs redSlots');
    for(const slot of match.blueSlots.concat(match.redSlots)){
      assert.ok(typeof slot.key === 'string', 'slot key missing');
      assert.ok(typeof slot.role === 'string', 'slot role missing');
      assert.ok(slot.x >= 0 && slot.x <= 1, 'slot x must be a fraction of the own half');
      assert.ok(slot.y >= 0 && slot.y <= 1, 'slot y must be a fraction of the half height');
    }
    // The goalkeepers are outside the slot lists; the slots must match the
    // roster exactly (each hero appears once in the matching list).
    assert.deepEqual(match.blueSlots.map(s => s.key), match.blueHeroes, matchId + ' blueSlots must match blueHeroes');
    assert.deepEqual(match.redSlots.map(s => s.key), match.redRivals, matchId + ' redSlots must match redRivals');
  }
});

test('story-only gameplay triggers are gated so normal matches stay isolated', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'bluelock.html'), 'utf8');
  assert.match(html, /function getEffectiveDifficulty\(\)\{\s*return G\.storyMode \? STORY_DIFFICULTY : \(G\.difficulty \|\| 'normal'\);/);
  assert.match(html, /if\(G\.storyMode && player\.activeCd <= 0 && player\.aiTimer <= 0 && player\.charKey\)\{/);
  assert.match(html, /if\(player\.rivalKey === 'barou' \|\| player\.rivalKey === 'kunigami' \|\| player\.rivalKey === 'tokimitsu' \|\|/);
  assert.match(html, /\(G\.storyMode && \(player\.charKey === 'barou' \|\| player\.charKey === 'kunigami' \|\| player\.charKey === 'tokimitsu'\)\)\)/);
  assert.match(html, /G\.storyMode = !!match\.story;/);
});

test('normal mode roster keeps the original Tokimitsu ability labels', () => {
  assert.equal(constants.RIVALS.tokimitsu.active, 'Shield Charge');
  assert.equal(constants.RIVALS.tokimitsu.normalActive, 'Power Dash');
  assert.equal(constants.RIVALS.tokimitsu.normalAwakenName, 'Hero Shot');
});
