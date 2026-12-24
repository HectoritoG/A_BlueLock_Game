const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const constants = require('../public/game/core/constants.js');

test('Segunda Selección chapters are defined in order', () => {
  assert.ok(constants.STORY, 'STORY must be exported');
  assert.equal(constants.STORY.id, 'secondSelection');
  assert.equal(constants.STORY.chapters.length, 6);
  assert.deepEqual(constants.STORY.chapters.map(c => c.matchId), ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5', 'second6']);
  assert.deepEqual(constants.STORY.chapters.map(c => c.order), [1, 2, 3, 4, 5, 6]);
  assert.equal(constants.STORY.chapters[0].requires, null);
  assert.equal(constants.STORY.chapters[1].requires, 'second3v3');
  assert.equal(constants.STORY.chapters[2].requires, 'second2v2');
  assert.equal(constants.STORY.chapters[3].requires, 'second3v3b');
  assert.equal(constants.STORY.chapters[4].requires, 'second4v4');
  assert.equal(constants.STORY.chapters[5].requires, 'second5v5');
  assert.equal(constants.STORY.chapters[5].matchId, 'second6');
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
  assert.equal(match.duration, 180, 'chapter 4 lasts 3 minutes');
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

test('chapter 6 is the final 8 vs 8 match against U20 with a 5 minute duration', () => {
  const match = constants.MATCHES.second6;
  assert.ok(match, 'match second6 missing');
  assert.equal(match.name, 'BLUE LOCK VS U20');
  assert.equal(match.story.order, 6);
  assert.equal(match.story.requires, 'second5v5');
  assert.equal(match.duration, 300, 'chapter 6 lasts 5 minutes');
  assert.equal(constants.STORY.chapters[constants.STORY.chapters.length - 1].matchId, 'second6');
});

test('chapter 6 defines the 10 player Blue Lock squad and 8-of-10 lineup selection', () => {
  const match = constants.MATCHES.second6;
  assert.deepEqual(match.lineupSelect, { size: 8, hero: true });
  assert.deepEqual(match.blueSquad, ['isagi', 'rin', 'nagi', 'chigiri', 'barou', 'yukimiya', 'bachira', 'hiori', 'karasu', 'niko']);
  assert.equal(new Set(match.blueSquad).size, 10, 'the squad must have 10 unique players');
  assert.equal(match.blueHeroes.length, 8);
  for (const key of match.blueHeroes) assert.ok(match.blueSquad.includes(key), key + ' must be in the squad');
  assert.equal(match.defaultHero, 'isagi');
  assert.equal(match.forcedHero, undefined, 'chapter 6 lets the user choose the controlled hero');
  assert.ok(Array.isArray(match.blueSlotPool));
  assert.equal(match.blueSlotPool.length, 10);
  assert.deepEqual(new Set(match.blueSlotPool.map(s => s.key)), new Set(match.blueSquad));
  for (const slot of match.blueSlotPool) {
    assert.ok(typeof slot.key === 'string', 'slot key missing');
    assert.ok(typeof slot.role === 'string', 'slot role missing');
    assert.ok(slot.x >= 0 && slot.x <= 1, 'slot x must be a fraction of the own half');
    assert.ok(slot.y >= 0 && slot.y <= 1, 'slot y must be a fraction of the half height');
  }
  assert.equal(constants.BLUE_ROLES.karasu, 'MID');
  assert.equal(constants.BLUE_ROLES.niko, 'DEF');
});

test('chapter 6 defines U20 first-half and second-half rosters', () => {
  const match = constants.MATCHES.second6;
  assert.deepEqual(match.redRivals, ['aiku', 'sae', 'neru', 'darai', 'niou', 'hayate', 'kitsunezato', 'sendou']);
  assert.deepEqual(match.redRivalsSecondHalf, ['aiku', 'sae', 'neru', 'darai', 'niou', 'shidou', 'kitsunezato', 'sendou']);
  assert.equal(match.redRivalsSecondHalf.length, match.redRivals.length);
  const hayateIndex = match.redRivals.indexOf('hayate');
  assert.ok(hayateIndex >= 0);
  assert.equal(match.redRivalsSecondHalf[hayateIndex], 'shidou');
  assert.ok(!match.redRivalsSecondHalf.includes('hayate'), 'Hayate is replaced at half time');
  assert.deepEqual(match.redSlots.map(s => s.key), match.redRivals);
  assert.deepEqual(match.redSlotsSecondHalf.map(s => s.key), match.redRivalsSecondHalf);
  for (const slot of match.redSlots.concat(match.redSlotsSecondHalf)) {
    assert.ok(slot.x >= 0 && slot.x <= 1, 'slot x must be a fraction of the own half');
    assert.ok(slot.y >= 0 && slot.y <= 1, 'slot y must be a fraction of the half height');
  }
});

test('every story roster references known heroes and rivals', () => {
  for (const matchId of ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5', 'second6']) {
    const match = constants.MATCHES[matchId];
    assert.ok(match, 'missing ' + matchId);
    for (const hk of match.blueHeroes) {
      assert.ok(constants.HEROES[hk], matchId + ' blue hero ' + hk);
    }
    for (const rk of match.redRivals) {
      assert.ok(constants.RIVALS[rk], matchId + ' red rival ' + rk);
    }
  }
  for (const hk of constants.MATCHES.second6.blueSquad) {
    assert.ok(constants.HEROES[hk], 'chapter 6 squad hero ' + hk);
  }
  for (const rk of constants.MATCHES.second6.redRivalsSecondHalf) {
    assert.ok(constants.RIVALS[rk], 'chapter 6 second-half rival ' + rk);
  }
  assert.ok(constants.RIVALS.naruhaya, 'NARUHAYA must exist');
  assert.equal(constants.RIVALS.naruhaya.name, 'NARUHAYA');
  assert.equal(constants.RIVALS.naruhaya.active, 'Off ball movements');
  assert.ok(constants.NARUHAYA_OFFBALL_SPEED < 1.2, 'the off-ball boost must stay modest');
  // The first chapter is reversed: Rin's side is playable, Isagi's side is rival.
  for (const hk of ['rin', 'tokimitsu', 'aryu']) assert.ok(constants.HEROES[hk], 'playable hero ' + hk);
  for (const rk of ['isagi', 'nagi', 'bachira']) assert.ok(constants.RIVALS[rk], 'rival ' + rk);
  // New story chapters need Barou as a playable hero and Chigiri as a rival.
  assert.ok(constants.HEROES.barou, 'BAROU must exist as a playable hero');
  assert.ok(constants.RIVALS.chigiri, 'CHIGIRI must exist as a rival');
  // The World Quintet rivals must be defined with their display names.
  assert.equal(constants.RIVALS.loki.name, 'LOKI');
  assert.equal(constants.RIVALS.adam.name, 'ADAM BLAKE');
  assert.equal(constants.RIVALS.luna.name, 'LEONARDO LUNA');
  assert.equal(constants.RIVALS.dada.name, 'DADA SILVA');
  assert.equal(constants.RIVALS.pablo.name, 'PABLO CAVASOZ');
  // Chapter 6 heroes and U20 rivals.
  assert.equal(constants.HEROES.karasu.name, 'KARASU');
  assert.equal(constants.HEROES.niko.name, 'NIKO');
  assert.equal(constants.RIVALS.neru.name, 'NERU');
  assert.equal(constants.RIVALS.darai.name, 'DARAI');
  assert.equal(constants.RIVALS.niou.name, 'NIOU');
  assert.equal(constants.RIVALS.kitsunezato.name, 'KITSUNEZATO');
  assert.equal(constants.RIVALS.sendou.name, 'SENDOU');
  assert.equal(constants.RIVALS.hayate.name, 'HAYATE');
  assert.equal(constants.RIVALS.hayate.active, 'Read Intercept');
});

test('story matches define fixed slot lists', () => {
  for (const matchId of ['second3v3', 'second2v2', 'second3v3b', 'second4v4', 'second5v5']) {
    const match = constants.MATCHES[matchId];
    assert.ok(Array.isArray(match.blueSlots) && match.blueSlots.length > 0, matchId + ' needs blueSlots');
    assert.ok(Array.isArray(match.redSlots) && match.redSlots.length > 0, matchId + ' needs redSlots');
    for (const slot of match.blueSlots.concat(match.redSlots)) {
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

test('normal mode rosters keep their original lineups', () => {
  assert.deepEqual(constants.MATCHES.japan.blueHeroes, ['isagi', 'rin', 'nagi', 'bachira', 'chigiri', 'yukimiya', 'kurona', 'hiori']);
  assert.deepEqual(constants.MATCHES.japan.redRivals, ['aiku', 'karasu', 'otoya', 'sae', 'reo', 'kunigami', 'barou', 'shidou']);
  assert.deepEqual(constants.MATCHES.pxg.blueHeroes, ['kaiser', 'isagi', 'ness', 'kunigami', 'kiyora', 'yukimiya', 'kurona', 'hiori']);
  assert.deepEqual(constants.MATCHES.pxg.redRivals, ['karasu', 'tokimitsu', 'loki', 'nanase', 'charles', 'zantetsu', 'rinpxg', 'shidou']);
  assert.equal(constants.MATCHES.japan.story, undefined);
  assert.equal(constants.MATCHES.pxg.story, undefined);
  assert.equal(constants.MATCHES.japan.lineupSelect, undefined);
  assert.equal(constants.MATCHES.pxg.lineupSelect, undefined);
  assert.ok(!constants.MATCHES.japan.blueHeroes.includes('karasu'));
  assert.ok(!constants.MATCHES.japan.blueHeroes.includes('niko'));
  assert.ok(!constants.MATCHES.pxg.blueHeroes.includes('karasu'));
  assert.ok(!constants.MATCHES.pxg.blueHeroes.includes('niko'));
});

test('story-only gameplay triggers are gated so normal matches stay isolated', () => {
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'main.js'), 'utf8');
  const aiCtrl = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'systems', 'ai-controller.js'), 'utf8');
  const storyUi = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'ui', 'story.js'), 'utf8');
  const entities = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'entities.js'), 'utf8');
  const abilities = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'abilities', 'registry.js'), 'utf8');
  assert.match(mainJs, /function getEffectiveDifficulty\(\)\{\s*return G\.storyMode \? STORY_DIFFICULTY : \(G\.difficulty \|\| 'normal'\);/);
  assert.match(aiCtrl, /if\(G\.storyMode && player\.activeCd <= 0 && player\.aiTimer <= 0 && player\.charKey\)\{/);
  assert.match(aiCtrl, /if\(player\.rivalKey === 'barou' \|\| player\.rivalKey === 'kunigami' \|\| player\.rivalKey === 'tokimitsu' \|\|/);
  assert.match(aiCtrl, /\(G\.storyMode && \(player\.charKey === 'barou' \|\| player\.charKey === 'kunigami' \|\| player\.charKey === 'tokimitsu'\)\)\)/);
  assert.match(mainJs, /G\.storyMode = !!match\.story;/);
  assert.match(aiCtrl, /if\(G\.storyMode && player\.team === 'blue' && !player\.hasBall && player\.activeCd <= 0/);
  assert.match(aiCtrl, /if\(G\.storyMode && player\.team === 'red' && player\.hasBall && player\.activeCd <= 0/);
  assert.match(aiCtrl, /\/\/ === STORY CHAPTER 6: U20 JAPÓN DEFENSIVE ABILITIES ===\s*\n\s*if\(G\.storyMode\)\{/);
  // New hero and U20 rival ability branches must stay behind the story gate.
  assert.match(abilities, /G\.storyMode && this\.heroKey === 'karasu'/);
  assert.match(abilities, /G\.storyMode && this\.heroKey === 'niko'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'neru'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'darai'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'niou'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'kitsunezato'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'sendou'/);
  assert.match(abilities, /G\.storyMode && this\.rivalKey === 'hayate'/);
  assert.ok(entities.includes('abilityRegistry.activate'), 'entities.js must delegate useAbility to abilityRegistry');
  // The half-time flow only exists for story matches with a second-half rival roster.
  assert.match(mainJs, /if\(G\.gameRunning && G\.storyMode && storyMatch && storyMatch\.redRivalsSecondHalf &&/);
  assert.match(storyUi, /function triggerStoryHalftime\(\)\{/);
  assert.match(storyUi, /function applyStoryHalftime\(lineupKeys, heroKey\)\{/);
  assert.match(mainJs, /if\(G\.halftimeModalOpen\) return;/);
});

test('normal mode roster keeps the original Tokimitsu ability labels', () => {
  assert.equal(constants.RIVALS.tokimitsu.active, 'Shield Charge');
  assert.equal(constants.RIVALS.tokimitsu.normalActive, 'Power Dash');
  assert.equal(constants.RIVALS.tokimitsu.normalAwakenName, 'Hero Shot');
});

test('cancelling the chapter 6 lineup modal cannot leak story state into normal matches', () => {
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'main.js'), 'utf8');
  const storyUi = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'ui', 'story.js'), 'utf8');
  // The menu cards must launch the match they render instead of trusting G.selectedMatch.
  assert.match(mainJs, /startGame\(hk, \{ matchId: matchId \}\)/);
  // Opening the lineup modal must not mutate the selected match/duration before confirm.
  const storyStart = storyUi.slice(storyUi.indexOf('function startStoryChapter(matchId){'));
  const branch = storyStart.slice(storyStart.indexOf('if(match.lineupSelect){'), storyStart.indexOf('openLineupModal(match.id,'));
  assert.ok(branch.length > 0, 'chapter 6 lineup branch must exist');
  assert.doesNotMatch(branch, /G\.selectedMatch\s*=/, 'opening the lineup modal must not change G.selectedMatch');
  assert.doesNotMatch(branch, /G\.matchDuration\s*=/, 'opening the lineup modal must not change G.matchDuration');
  // Confirming still selects the story match right before kick off.
  const confirm = storyUi.slice(storyUi.indexOf('function confirmLineupModal(){'), storyUi.indexOf('function closeLineupModal(){'));
  assert.match(confirm, /G\.selectedMatch = match\.id;/);
  assert.match(confirm, /if\(match\.duration\) G\.matchDuration = match\.duration;/);
  assert.match(confirm, /startGame\(heroKey, \{ matchId: match\.id,/);
});

test('normal menu launches ignore story-selected match and duration leftovers', () => {
  const mainJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'main.js'), 'utf8');
  const formationEditorJs = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'ui', 'formation-editor.js'), 'utf8');
  const matchFn = mainJs.match(/function getMenuMatchId\(\)\{[\s\S]*?\n  \}/);
  const durationFn = mainJs.match(/function getMenuMatchDuration\(\)\{[\s\S]*?\n  \}/);
  assert.ok(matchFn && durationFn, 'menu match/duration helpers must exist');
  const build = doc => new Function(
    'MATCHES', 'MATCH_TIME', 'document',
    matchFn[0] + '\n' + durationFn[0] + '\nreturn { getMenuMatchId, getMenuMatchDuration };'
  )(constants.MATCHES, constants.MATCH_TIME, doc);
  const docFor = (match, duration) => ({
    querySelector(selector) {
      if (selector.indexOf('#matchPills') === 0) return match ? { dataset: { match } } : null;
      if (selector.indexOf('#durPills') === 0) return duration != null ? { dataset: { dur: String(duration) } } : null;
      return null;
    }
  });

  const pxg = build(docFor('pxg', 300));
  assert.equal(pxg.getMenuMatchId(), 'pxg');
  assert.equal(pxg.getMenuMatchDuration(), 300);
  assert.equal(build(docFor('second6', 300)).getMenuMatchId(), 'japan',
    'story matches can never become the menu match');
  const fallback = build(docFor(null, null));
  assert.equal(fallback.getMenuMatchId(), 'japan');
  assert.equal(fallback.getMenuMatchDuration(), constants.MATCH_TIME);
  assert.equal(build(docFor('japan', 'nope')).getMenuMatchDuration(), constants.MATCH_TIME);

  const openFormation = formationEditorJs.slice(
    formationEditorJs.indexOf('function openFormationEditor()'),
    formationEditorJs.indexOf('function saveFormationEditor()')
  );
  assert.match(openFormation, /const menuMatchId = getMenuMatchId\(\);/);
  assert.doesNotMatch(openFormation, /G\.selectedMatch/);
  assert.match(mainJs, /const matchDuration = \(startOptions\.matchDuration != null\)\s*\? startOptions\.matchDuration\s*: \(match\.story && match\.duration \? match\.duration : getMenuMatchDuration\(\)\);/);
  assert.match(mainJs, /startGame\(settings\.hostHero, \{ matchId: netMatchId, matchDuration: netDuration,/);
});

test('intercept and catch characters trigger their abilities on nearby loose balls', () => {
  const aiCtrl = fs.readFileSync(path.join(__dirname, '..', 'public', 'game', 'systems', 'ai-controller.js'), 'utf8');
  const aiku = aiCtrl.slice(
    aiCtrl.indexOf('function checkAikuIntercept(){'),
    aiCtrl.indexOf('function checkDefensiveAbilities(){')
  );
  assert.match(aiku, /if\(!G\.ball\.owner && \(G\.ball\.state === 'free' \|\| G\.ball\.state === 'pass'\) &&/);
  assert.match(aiku, /p\.aiTimer <= 0 && dist\(p, G\.ball\) < 200 && rng\(\) < 0\.18 \* abMult/);
  const carrierStart = aiku.indexOf('if(G.ball.owner && G.ball.owner.team !== p.team');
  const carrierEnd = aiku.indexOf('// ...and when a loose ball is nearby');
  assert.ok(carrierStart >= 0 && carrierEnd > carrierStart);
  assert.doesNotMatch(aiku.slice(carrierStart, carrierEnd), /dist\(p, G\.ball\)/,
    'the loose-ball trigger must not be unreachable inside the carrier branch');

  const storyTrigger = aiCtrl.match(/\/\/ === STORY INTERCEPT\/CATCH LOOSE-BALL TRIGGERS[\s\S]*?for\(const p of G\.players\)\{\s*if\(p\.team !== 'red'/);
  assert.ok(storyTrigger, 'story loose-ball trigger block must exist');
  const block = storyTrigger[0];
  assert.match(block, /if\(G\.storyMode && G\.ball\)\{/);
  assert.match(block, /if\(p\.charKey === 'aryu'\)\{[\s\S]*?const looseNear = \(G\.ball\.state === 'free' \|\| G\.ball\.state === 'pass' \|\| G\.ball\.state === 'shot'\) &&\s*G\.ball\.z < 70 && dist\(p, G\.ball\) < 220;/);
  assert.match(block, /else if\(p\.rivalKey === 'hayate'\)\{[\s\S]*?const looseNear = \(G\.ball\.state === 'free' \|\| G\.ball\.state === 'pass' \|\| G\.ball\.state === 'shot'\) &&\s*G\.ball\.z < 60 && dist\(p, G\.ball\) < 300;/);
});

test('bluelock.html script and stylesheet cache-busting version is consistent', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'bluelock.html'), 'utf8');
  const scriptVersions = [...html.matchAll(/<script src="\.\/game\/[^"]+\?v=([^"]+)"><\/script>/g)].map(m => m[1]);
  const styleVersions = [...html.matchAll(/<link rel="stylesheet" href="\.\/game\/[^"]+\?v=([^"]+)">/g)].map(m => m[1]);
  assert.ok(scriptVersions.length > 15, 'expected the game scripts to be versioned');
  assert.ok(styleVersions.length >= 1, 'expected the game stylesheet to be versioned');
  assert.deepEqual([...new Set([...scriptVersions, ...styleVersions])], ['20261223g']);
  assert.match(html, /<span id="roomBuildLabel">20261223g<\/span>/);
});
