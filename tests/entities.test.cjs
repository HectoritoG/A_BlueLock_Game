const test = require('node:test');
const assert = require('node:assert/strict');

const { createEntityClasses } = require('../public/game/entities.js');
const constants = require('../public/game/core/constants.js');
const math = require('../public/game/core/math.js');

function createRuntime() {
  return {
    constants,
    math,
    G: { players: [], ball: null, trails: [], particles: [], illusions: [], yukimiyaGhosts: [] },
    audio: {
      kick() {},
      shoot() {},
      possession() {},
      intercept() {},
      cheer() {},
      tackle() {},
      hit() {},
      ability() {},
      awaken() {}
    },
    rng: () => 0.5,
    helpers: {
      trackShot() {},
      trackPass() {},
      trackTackle() {},
      trackGoal() {},
      addCombo() {},
      suppressControlEffects() {},
      moveToward() {},
      switchToHumanPlayer() {},
      spawnParticles() {},
      triggerGoal() {},
      grantAwakening() {},
      updateShotChargeUI() {},
      showAbilityNotif() {}
    }
  };
}

test('createEntityClasses returns simulation-only Ball and Player constructors', () => {
  const { Ball, Player } = createEntityClasses(createRuntime());

  assert.equal(typeof Ball, 'function');
  assert.equal(typeof Player, 'function');
  assert.equal(typeof Ball.prototype.update, 'function');
  assert.equal(typeof Player.prototype.update, 'function');
  assert.equal(typeof Ball.prototype.draw, 'undefined');
  assert.equal(typeof Player.prototype.draw, 'undefined');
});

test('Ball starts in the middle of the field', () => {
  const { Ball } = createEntityClasses(createRuntime());
  const ball = new Ball();

  assert.equal(ball.state, 'free');
  assert.equal(ball.owner, null);
  assert.equal(ball.x, constants.FIELD.x + constants.FIELD.w / 2);
  assert.equal(ball.y, constants.FIELD.y + constants.FIELD.h / 2);
  assert.equal(ball.z, 0);
});

test('Player loads hero configuration', () => {
  const { Player } = createEntityClasses(createRuntime());
  const player = new Player(100, 200, 'blue', 'hero', 'isagi', 'FWD');

  assert.equal(player.heroKey, 'isagi');
  assert.equal(player.rivalKey, null);
  assert.equal(player.team, 'blue');
  assert.equal(player.role, 'FWD');
  assert.equal(player.speed, constants.HEROES.isagi.speed);
  assert.equal(player.getName(), 'ISAGI');
  assert.equal(player.getNum(), '11');
});

test('Player normal speed uses the injected RNG', () => {
  const { Player } = createEntityClasses(createRuntime());
  const player = new Player(100, 200, 'blue', 'normal', 'normal', 'MID');

  assert.equal(player.speed, 3.7);
});

test('Karasu crow defense gives only a small speed boost', () => {
  const { Player } = createEntityClasses(createRuntime());
  const player = new Player(100, 200, 'red', 'hero', 'karasu', 'MID');

  player.useAbility();
  assert.equal(player.speedBuff, 1.08);
  assert.equal(player.crowDefenseTimer, 3.5);

  player.activeCd = 0;
  player.isAwakened = true;
  player.useAbility();
  assert.equal(player.speedBuff, 1.12);
  assert.equal(player.crowDefenseTimer, 5.0);
});

test('a player cannot pass twice inside the one second cooldown', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const passer = new Player(100, 200, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(320, 200, 'blue', 'hero', 'rin', 'FWD');
  const ball = new Ball();
  runtime.G.players = [passer, target];
  runtime.G.ball = ball;
  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;

  assert.equal(passer.doPass(target), true);
  assert.equal(passer.passCd, constants.PASS_COOLDOWN);

  // The ball is back at his feet immediately: the cooldown still blocks it.
  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;
  assert.equal(passer.doPass(target), false);

  // The timer runs down even while the player is not passing.
  passer.passCd = 0.05;
  passer.update(0.1);
  assert.equal(passer.passCd, 0);

  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;
  assert.equal(passer.doPass(target), true);
});

test('Bachira awakened immunity blocks steals from every rival steal path', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const bachira = new Player(600, 400, 'blue', 'hero', 'bachira', 'MID');
  const shidou = new Player(900, 400, 'red', 'hero', 'shidou', 'FWD');
  const reo = new Player(900, 600, 'red', 'hero', 'reo', 'MID');
  const karasu = new Player(900, 700, 'red', 'hero', 'karasu', 'MID');
  runtime.G.players = [bachira, shidou, reo, karasu];
  ball.owner = bachira; ball.state = 'owned'; bachira.hasBall = true;
  bachira.isAwakened = true;

  assert.equal(bachira.useAbility(), true);
  assert.ok(bachira.bachiraBallImmune > 0);
  assert.equal(bachira.isDispossessImmune(), true);
  assert.equal(bachira.hasBall, true, 'the initial push must not knock the ball loose');

  // Shidou's active dash is a contact steal that used to bypass Bachira's immunity.
  shidou.useAbility();
  shidou.x = bachira.x + 20; shidou.y = bachira.y;
  shidou.update(1 / 60);
  assert.equal(ball.owner, bachira, 'Shidou active dash must not steal through Bachira immunity');

  // Late in the 3s combo only the dedicated immunity timer remains (activeTimer expired).
  bachira.activeTimer = 0;
  bachira.bachiraBallImmune = 0.4;

  reo.x = bachira.x + 20; reo.y = bachira.y;
  reo.useAbility();
  assert.equal(ball.owner, bachira, 'Reo copycat must respect Bachira ball immunity');

  karasu.x = bachira.x + 15; karasu.y = bachira.y;
  karasu.useAbility();
  karasu.update(1 / 60);
  assert.equal(ball.owner, bachira, 'Karasu crow defense must respect Bachira ball immunity');
});

test('carrier shields block active dash steals', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const carrier = new Player(600, 400, 'blue', 'hero', 'kunigami', 'FWD');
  const shidou = new Player(620, 400, 'red', 'hero', 'shidou', 'FWD');
  runtime.G.players = [carrier, shidou];
  ball.owner = carrier; ball.state = 'owned'; carrier.hasBall = true;
  carrier.shieldTimer = 2.0;

  shidou.useAbility();
  shidou.update(1 / 60);
  assert.equal(ball.owner, carrier, 'Shidou must not steal through a shield');
});

test('Nagi charge immunity blocks story Naruhaya phantom steals', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const nagi = new Player(600, 400, 'blue', 'hero', 'nagi', 'FWD');
  const naruhaya = new Player(620, 400, 'red', 'hero', 'naruhaya', 'MID');
  runtime.G.players = [nagi, naruhaya];
  ball.owner = nagi; ball.state = 'owned'; nagi.hasBall = true;

  assert.equal(nagi.useAbility(), true);
  assert.ok(nagi.nagiCharge > 0);
  assert.equal(naruhaya.useAbility(), true);
  assert.ok(naruhaya.invisibleTimer > 0);
  naruhaya.update(1 / 60);
  assert.equal(ball.owner, nagi, 'Naruhaya must not steal from Nagi during the Trap charge');
});

test('red-team Nagi also performs the fake volley against a stealing rival', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const nagi = new Player(600, 400, 'red', 'hero', 'nagi', 'FWD');
  const defender = new Player(615, 400, 'blue', 'hero', 'isagi', 'DEF');
  runtime.G.players = [nagi, defender];
  ball.owner = nagi; ball.state = 'owned'; nagi.hasBall = true;

  assert.equal(nagi.useAbility(), true);
  assert.ok(nagi.nagiCharge > 0);
  nagi.update(1 / 60);
  assert.equal(nagi.nagiCharge, 0, 'rival Nagi must trigger the fake volley too');
  assert.ok(defender.stunTimer > 0);
});

test('winning the ball grants a grace period before it can be stolen back', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const winner = new Player(100, 200, 'blue', 'hero', 'isagi', 'MID');
  const loser = new Player(116, 200, 'red', 'hero', 'karasu', 'MID');
  const ball = new Ball();
  runtime.G.players = [winner, loser];
  runtime.G.ball = ball;
  ball.owner = loser; ball.state = 'owned'; loser.hasBall = true;

  ball.beOwnedBy(winner);
  loser.hasBall = false;
  assert.ok(winner.receiveImmunity >= constants.TURNOVER_GRACE, 'the new carrier must get a real grace period');

  // The rival presses and tries to tackle back immediately.
  loser.tackleActive = 0.3;
  loser.update(1 / 60);
  assert.equal(ball.owner, winner, 'the old owner must not recover the ball during the grace period');
  assert.equal(winner.hasBall, true);

  // Once the grace expires, a normal tackle can win it back.
  winner.receiveImmunity = 0;
  loser.tackleActive = 0.3;
  loser.stunTimer = 0; loser.tackleCd = 0;
  loser.update(1 / 60);
  assert.equal(ball.owner, loser, 'after the grace a tackle can win the ball back');
});

test('a free ball keeps the slower 60 Hz pace', () => {
  const { Ball } = createEntityClasses(createRuntime());
  const ball = new Ball();
  ball.x = constants.FIELD.x + constants.FIELD.w / 2;
  ball.y = constants.FIELD.y + constants.FIELD.h / 2;
  ball.vx = 20; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.state = 'free'; ball.owner = null;
  const startX = ball.x;

  for (let i = 0; i < 60; i++) ball.update(1 / 60);

  const travel = ball.x - startX;
  assert.ok(travel > 365 && travel < 395, 'expected about 380 px, got ' + travel.toFixed(1));
  assert.ok(Math.hypot(ball.vx, ball.vy) < 1.0, 'the ball must still settle instead of rolling forever');
});

test('a ground pass keeps enough range to reach the receiver', () => {
  const { Ball } = createEntityClasses(createRuntime());
  const ball = new Ball();
  ball.x = constants.FIELD.x + constants.FIELD.w / 2;
  ball.y = constants.FIELD.y + constants.FIELD.h / 2;
  ball.vx = 14.4; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.state = 'pass'; ball.owner = null; ball.passTarget = null;
  const startX = ball.x;

  for (let i = 0; i < 400; i++) ball.update(1 / 60);

  const travel = ball.x - startX;
  assert.ok(travel > 600, 'a max-power pass must cover the longest pass distance, got ' + travel.toFixed(1));
});

test('a shot keeps enough range to threaten from outside the box', () => {
  const { Ball } = createEntityClasses(createRuntime());
  const ball = new Ball();
  ball.x = constants.FIELD.x + constants.FIELD.w / 2;
  ball.y = constants.FIELD.y + constants.FIELD.h / 2;
  ball.vx = 14; ball.vy = 0; ball.z = 0; ball.vz = 0;
  ball.state = 'shot'; ball.owner = null;
  const startX = ball.x;

  for (let i = 0; i < 400; i++) ball.update(1 / 60);

  const travel = ball.x - startX;
  assert.ok(travel > 450, 'a normal shot must keep its range, got ' + travel.toFixed(1));
});

test('normal shots are faster and power forwards hit harder', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;

  const isagi = new Player(100, 400, 'blue', 'hero', 'isagi', 'FWD');
  isagi.hasBall = true;
  isagi.doShoot(false, 1);
  const isagiSpeed = Math.hypot(ball.vx, ball.vy);
  assert.ok(isagiSpeed >= 16, 'a normal shot must be faster than before, got ' + isagiSpeed.toFixed(1));

  const kunigami = new Player(100, 400, 'blue', 'hero', 'kunigami', 'FWD');
  kunigami.hasBall = true;
  kunigami.doShoot(false, 1);
  const kunigamiSpeed = Math.hypot(ball.vx, ball.vy);
  assert.ok(kunigamiSpeed >= 21.9 && kunigamiSpeed <= 22.1, 'a power forward must stop at the softened shot cap, got ' + kunigamiSpeed.toFixed(1));
  assert.ok(kunigamiSpeed > isagiSpeed + 3, 'shot power must still differentiate characters');
});

test('Kaiser Impact is trimmed without losing its identity', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;

  const kaiser = new Player(100, 400, 'blue', 'hero', 'kaiser', 'FWD');
  kaiser.hasBall = true;
  kaiser.doShoot(true, 1);
  const impactSpeed = Math.hypot(ball.vx, ball.vy);
  assert.ok(impactSpeed >= 25.9 && impactSpeed <= 26.1, 'Kaiser Impact must be slightly slower, got ' + impactSpeed.toFixed(1));

  kaiser.isAwakened = true;
  kaiser.hasBall = true;
  kaiser.doShoot(true, 1);
  const zeroSpeed = Math.hypot(ball.vx, ball.vy);
  assert.ok(zeroSpeed >= 22.9 && zeroSpeed <= 23.1, 'Kaiser Impact Zero must also be trimmed, got ' + zeroSpeed.toFixed(1));
});

test('ability shots keep a clear step above normal shots', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;

  const shidou = new Player(100, 400, 'red', 'hero', 'shidou', 'FWD');
  shidou.isAwakened = true;
  shidou.hasBall = true;
  shidou.doShoot(true, 1);
  assert.ok(Math.hypot(ball.vx, ball.vy) >= 36, 'the awakened Wild King shot must stay the hardest shot');
});

test('a tackle sets the shared tackle cooldown', () => {
  const { Player } = createEntityClasses(createRuntime());
  const player = new Player(100, 200, 'blue', 'hero', 'isagi', 'MID');

  assert.equal(player.canTackle(), true);
  assert.equal(player.tackle(), true);
  assert.equal(player.tackleCd, constants.TACKLE_COOLDOWN);
  assert.equal(player.canTackle(), false, 'the tackle must be blocked until the cooldown runs out');
});

test('Yukimiya boba dash covers more ground', () => {
  const runtime = createRuntime();
  const { Player } = createEntityClasses(runtime);
  const player = new Player(100, 200, 'blue', 'hero', 'yukimiya', 'MID');
  runtime.G.players = [player];

  assert.equal(player.useAbility(), true);
  assert.ok(Math.hypot(player.vx, player.vy) > 23.9, 'the boba dash must be stronger than before');
});

test('ball damping gives the same result at 60 Hz and 120 Hz', () => {
  const { Ball } = createEntityClasses(createRuntime());

  function run(hz) {
    const ball = new Ball();
    ball.x = constants.FIELD.x + constants.FIELD.w / 2;
    ball.y = constants.FIELD.y + constants.FIELD.h / 2;
    ball.vx = 20; ball.vy = 0; ball.z = 0; ball.vz = 0;
    ball.state = 'free'; ball.owner = null;
    const startX = ball.x;
    for (let i = 0; i < hz; i++) ball.update(1 / hz);
    return { travel: ball.x - startX, speed: Math.hypot(ball.vx, ball.vy) };
  }

  const at60 = run(60);
  const at120 = run(120);
  assert.ok(Math.abs(at60.travel - at120.travel) < 7, 'travel must not depend on the step rate');
  assert.ok(Math.abs(at60.speed - at120.speed) < 0.02, 'speed must not depend on the step rate');
});

test('player movement damping gives the same result at 60 Hz and 120 Hz', () => {
  const { Player } = createEntityClasses(createRuntime());

  function run(hz) {
    const player = new Player(
      constants.FIELD.x + constants.FIELD.w / 2,
      constants.FIELD.y + constants.FIELD.h / 2,
      'blue', 'normal', 'normal', 'MID'
    );
    player.vx = 10; player.vy = 0;
    for (let i = 0; i < Math.round(hz * 0.25); i++) player.update(1 / hz);
    return Math.hypot(player.vx, player.vy);
  }

  const at60 = run(60);
  const at120 = run(120);
  assert.ok(Math.abs(at60 - at120) < 0.02, 'player damping must not depend on the step rate');
});

test('Tokimitsu shield charge pushes nearby rivals and grants a shield in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const tokimitsu = new Player(100, 400, 'red', 'hero', 'tokimitsu', 'MID');
  const rival = new Player(130, 400, 'blue', 'hero', 'isagi', 'MID');
  runtime.G.players = [tokimitsu, rival];

  assert.equal(tokimitsu.useAbility(), true);
  assert.ok(tokimitsu.shieldTimer >= 2.5, 'the charge must grant a tackle-blocking shield');
  assert.ok(Math.hypot(rival.vx, rival.vy) > 0, 'nearby rivals must be pushed away');
  assert.ok(rival.stunTimer > 0, 'nearby rivals must be stunned by the charge');
});

test('Aryu claims nearby aerial balls with his long reach and mini dashes in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const aryu = new Player(100, 400, 'red', 'hero', 'aryu', 'MID');
  runtime.G.players = [aryu];
  ball.state = 'shot'; ball.x = 180; ball.y = 400; ball.z = 40; ball.vx = -20; ball.vy = 0;

  assert.equal(aryu.useAbility(), true);
  assert.equal(ball.owner, aryu, 'Graceful Tackle must claim a nearby aerial ball');
  assert.equal(aryu.hasBall, true);
  assert.ok(Math.hypot(aryu.vx, aryu.vy) > 5, 'claiming the ball must flow into a mini dash');
  assert.ok(aryu.dashTimer > 0);
});

test('Aryu intercepts an aerial shot without using the ability in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const shooter = new Player(600, 400, 'blue', 'hero', 'isagi', 'FWD');
  const aryu = new Player(240, 400, 'red', 'hero', 'aryu', 'MID');
  runtime.G.players = [shooter, aryu];
  ball.state = 'shot'; ball.x = 240; ball.y = 400; ball.z = 45; ball.vx = -12; ball.vy = 0;
  ball.lastShooter = shooter;

  ball.update(1 / 60);
  assert.equal(ball.owner, aryu, 'Aryu must stop a high shot inside his reach');
});

test('Naruhaya is faster off the ball and vanishes to steal on contact in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const naruhaya = new Player(100, 400, 'red', 'hero', 'naruhaya', 'MID');
  const carrier = new Player(140, 400, 'blue', 'hero', 'isagi', 'MID');
  carrier.hasBall = true;
  ball.owner = carrier; ball.state = 'owned';
  runtime.G.players = [naruhaya, carrier];

  naruhaya.update(1 / 60);
  assert.ok(Math.abs(naruhaya.speed - constants.NARUHAYA_OFFBALL_SPEED * naruhaya.charData.speed) < 1e-6,
    'off-ball speed must use the tuned multiplier');

  assert.equal(naruhaya.useAbility(), true);
  assert.ok(naruhaya.invisibleTimer > 0, 'the ability must make him invisible');

  naruhaya.update(1 / 60);
  assert.equal(carrier.hasBall, false, 'contact must strip the carrier');
  assert.equal(ball.owner, naruhaya);
  assert.equal(naruhaya.invisibleTimer, 0, 'the steal ends the invisibility');
  assert.equal(naruhaya.speed, naruhaya.charData.speed, 'carrying the ball drops the speed boost');
});

test('Naruhaya passes to Barou before vanishing in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const naruhaya = new Player(100, 400, 'red', 'hero', 'naruhaya', 'MID');
  const barou = new Player(500, 400, 'red', 'hero', 'barou', 'FWD');
  runtime.G.players = [naruhaya, barou];
  ball.owner = naruhaya; ball.state = 'owned'; naruhaya.hasBall = true;

  assert.equal(naruhaya.useAbility(), true);
  assert.equal(naruhaya.hasBall, false, 'he must give the ball away');
  assert.equal(ball.state, 'pass');
  assert.equal(ball.passTarget, barou);
  assert.ok(naruhaya.invisibleTimer > 0, 'he vanishes after the pass');
});

test('Naruhaya phantom pass becomes interceptable after its first second', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const naruhaya = new Player(100, 400, 'red', 'hero', 'naruhaya', 'MID');
  const barou = new Player(3500, 400, 'red', 'hero', 'barou', 'FWD');
  const defender = new Player(750, 400, 'blue', 'hero', 'isagi', 'MID');
  runtime.G.players = [naruhaya, barou, defender];
  ball.owner = naruhaya; ball.state = 'owned'; naruhaya.hasBall = true;

  assert.equal(naruhaya.useAbility(), true);
  assert.equal(ball.naruhayaPassTimer, 1.0);
  assert.equal(ball.perfectHoming, true);
  assert.equal(ball.uninterceptablePass, true);

  for (let i = 0; i < 55; i++) ball.update(1 / 60);
  assert.equal(ball.owner, null, 'the pass cannot be intercepted during its first second');
  assert.equal(ball.perfectHoming, true);

  for (let i = 0; i < 10; i++) ball.update(1 / 60);
  assert.equal(ball.owner, null, 'the defender is not on the ball yet');
  assert.equal(ball.naruhayaPassTimer, 0, 'the immunity timer must expire after one second');
  assert.equal(ball.perfectHoming, false, 'the pass stops being a perfect-homing pass');
  assert.equal(ball.uninterceptablePass, false, 'the pass becomes interceptable after its first second');

  for (let i = 0; i < 180 && !ball.owner; i++) ball.update(1 / 60);
  assert.equal(ball.owner, defender, 'the pass must become interceptable after its first second');
});

test('Naruhaya pass immunity timer clears on possession, new pass and loose ball', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const naruhaya = new Player(100, 400, 'red', 'hero', 'naruhaya', 'MID');
  const barou = new Player(800, 400, 'red', 'hero', 'barou', 'FWD');
  runtime.G.players = [naruhaya, barou];
  ball.owner = naruhaya; ball.state = 'owned'; naruhaya.hasBall = true;

  assert.equal(naruhaya.useAbility(), true);
  assert.equal(ball.naruhayaPassTimer, 1.0);
  ball.beOwnedBy(barou);
  assert.equal(ball.state, 'owned');
  assert.equal(ball.naruhayaPassTimer, 0);
  assert.equal(ball.perfectHoming, false);
  assert.equal(ball.uninterceptablePass, false);

  ball.owner = naruhaya; ball.state = 'owned'; naruhaya.hasBall = true;
  ball.pass(naruhaya, barou, 14);
  assert.equal(ball.state, 'pass');
  assert.equal(ball.perfectHoming, false);
  assert.equal(ball.uninterceptablePass, false);
  assert.equal(ball.naruhayaPassTimer, 0);

  ball.state = 'pass';
  ball.perfectHoming = true;
  ball.uninterceptablePass = true;
  ball.naruhayaPassTimer = 0.5;
  ball.x = 2000; ball.y = 400;
  ball.vx = 0; ball.vy = 0; ball.z = 0;
  runtime.G.players = [];
  ball.update(1 / 60);
  assert.equal(ball.state, 'free');
  assert.equal(ball.naruhayaPassTimer, 0);
  assert.equal(ball.perfectHoming, false);
  assert.equal(ball.uninterceptablePass, false);
});

test('Aryu claims an enemy pass with his story reach, but not a perfect-homing pass', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(2000, 400, 'blue', 'hero', 'nagi', 'FWD');
  const aryu = new Player(330, 400, 'red', 'hero', 'aryu', 'MID');
  runtime.G.players = [passer, target, aryu];
  ball.state = 'pass';
  ball.x = 200; ball.y = 400; ball.z = 0; ball.vx = 8; ball.vy = 0;
  ball.passTarget = target; ball.lastPasser = passer;
  ball.perfectHoming = true;

  assert.equal(aryu.useAbility(), true);
  ball.update(1 / 60);
  assert.equal(ball.owner, null, 'a perfect-homing pass stays uninterceptable');

  ball.perfectHoming = false;
  ball.update(1 / 60);
  assert.equal(ball.owner, aryu, 'Aryu must claim an enemy pass inside his active reach');
});

test('Barou zigzag charge keeps a contained range with sharp lateral turns in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const startX = 1000;
  const barou = new Player(startX, 400, 'blue', 'hero', 'barou', 'FWD');
  runtime.G.players = [barou];
  ball.owner = barou; ball.state = 'owned'; barou.hasBall = true;

  assert.equal(barou.useAbility(), true);
  assert.equal(barou.barouZigzag, true);

  // The whole 2.2s charge: the forward range must stay contained.
  for(let i = 0; i < 132; i++) barou.update(1 / 60);
  const forwardRange = barou.x - startX;
  assert.ok(forwardRange > 600, 'the charge must still advance');
  assert.ok(forwardRange < 1200, 'the charge must not fly across the pitch');

  // Fresh charge for the lateral profile: square wave = constant lateral
  // magnitude that flips sign, never a smooth pass through zero.
  const barou2 = new Player(startX, 400, 'blue', 'hero', 'barou', 'FWD');
  runtime.G.players = [barou2];
  ball.owner = barou2; ball.state = 'owned'; barou2.hasBall = true;
  assert.equal(barou2.useAbility(), true);
  const samples = [];
  for(let i = 0; i < 60; i++){
    barou2.update(1 / 60);
    samples.push({ x: barou2.x, y: barou2.y, vx: barou2.vx, vy: barou2.vy });
  }

  const avgVx = samples.reduce((s, p) => s + p.vx, 0) / samples.length;
  assert.ok(avgVx > 5 && avgVx < 9, 'the forward charge is slower than before');
  const lateral = samples.map(p => p.vy);
  assert.ok(Math.max(...lateral) > 5 && Math.min(...lateral) < -5, 'the lateral velocity must swing clearly both ways');
  assert.ok(Math.min(...lateral.map(Math.abs)) > 4.5, 'the lateral velocity flips hard instead of easing through zero');
  const minY = Math.min(...samples.map(p => p.y));
  const maxY = Math.max(...samples.map(p => p.y));
  assert.ok(maxY - minY > 70, 'the path must visibly snake across the field');
  let turns = 0;
  for(let i = 1; i < lateral.length; i++){
    if(Math.sign(lateral[i]) !== Math.sign(lateral[i - 1])) turns++;
  }
  assert.ok(turns >= 3, 'the lateral direction must flip several times (hard zigzag turns)');
});

test('blue Tokimitsu and Aryu keep their kits on the playable side in story mode', () => {
  const runtime = createRuntime();
  runtime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(runtime);
  runtime.G.ball = new Ball();
  const tokimitsu = new Player(100, 400, 'blue', 'hero', 'tokimitsu', 'MID');
  const aryu = new Player(300, 400, 'blue', 'hero', 'aryu', 'MID');
  const rival = new Player(130, 400, 'red', 'hero', 'isagi', 'MID');
  runtime.G.players = [tokimitsu, aryu, rival];

  assert.equal(tokimitsu.useAbility(), true);
  assert.ok(tokimitsu.shieldTimer > 0, 'blue Tokimitsu gets the shield too');

  runtime.G.ball.state = 'shot';
  runtime.G.ball.x = aryu.x + 80;
  runtime.G.ball.y = aryu.y;
  runtime.G.ball.z = 40;
  runtime.G.ball.vx = -20;
  assert.equal(aryu.useAbility(), true);
  assert.equal(runtime.G.ball.owner, aryu, 'blue Aryu claims aerial balls too');
});

test('normal Tokimitsu keeps the original Power Dash without a story shield', () => {
  const runtime = createRuntime();
  const notes = [];
  runtime.helpers.showAbilityNotif = text => notes.push(text);
  const { Ball, Player } = createEntityClasses(runtime);
  runtime.G.ball = new Ball();
  const tokimitsu = new Player(100, 400, 'red', 'hero', 'tokimitsu', 'MID');
  const rival = new Player(130, 400, 'blue', 'hero', 'isagi', 'MID');
  runtime.G.players = [tokimitsu, rival];

  assert.equal(tokimitsu.useAbility(), true);
  assert.equal(tokimitsu.shieldTimer, 0, 'the story shield must not leak into normal mode');
  assert.ok(Math.hypot(rival.vx, rival.vy) > 0, 'the dash still pushes nearby rivals');
  assert.ok(rival.stunTimer > 0, 'the dash still stuns nearby rivals');
  assert.ok(notes.includes('POWER DASH!'));
  assert.ok(!notes.includes('SHIELD CHARGE!'));

  const awakened = new Player(100, 400, 'red', 'hero', 'tokimitsu', 'MID');
  awakened.isAwakened = true;
  runtime.G.players = [awakened];
  notes.length = 0;
  assert.equal(awakened.useAbility(), true);
  assert.equal(awakened.shieldTimer, 0);
  assert.ok(notes.includes('HERO SHOT!'));
  assert.ok(!notes.includes('HERO SHIELD!'));
});

test('normal Aryu keeps the original tackle-dash kit without story aerial reach', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const aryu = new Player(100, 400, 'red', 'hero', 'aryu', 'MID');
  const shooter = new Player(600, 400, 'blue', 'hero', 'isagi', 'FWD');
  runtime.G.players = [aryu, shooter];
  ball.state = 'shot';
  ball.x = 180;
  ball.y = 400;
  ball.z = 40;
  ball.vx = -20;
  ball.vy = 0;
  ball.lastShooter = shooter;

  assert.equal(aryu.useAbility(), true);
  assert.equal(aryu.interceptActive, 0, 'Graceful Tackle must not arm the story aerial window');
  assert.equal(ball.owner, null, 'normal Aryu must not claim an aerial ball');
  assert.equal(aryu.hasBall, false);
  assert.equal(aryu.tackleCd, 2.0);
  assert.equal(aryu.tackleActive, 0.5);
  assert.ok(Math.hypot(aryu.vx, aryu.vy) > 20, 'normal Graceful Tackle keeps the fast dash');

  ball.update(1 / 60);
  assert.notEqual(ball.owner, aryu, 'normal Aryu must not intercept high shots automatically');
});

test('normal Naruhaya does not get the story off-ball boost, invisibility or phantom steal', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const naruhaya = new Player(100, 400, 'red', 'hero', 'naruhaya', 'MID');
  const carrier = new Player(140, 400, 'blue', 'hero', 'isagi', 'MID');
  carrier.hasBall = true;
  ball.owner = carrier;
  ball.state = 'owned';
  runtime.G.players = [naruhaya, carrier];

  naruhaya.update(1 / 60);
  assert.equal(naruhaya.speed, naruhaya.charData.speed, 'normal Naruhaya keeps his base speed');

  assert.equal(naruhaya.useAbility(), true);
  assert.equal(naruhaya.invisibleTimer, 0, 'the story invisibility must not activate in normal mode');

  naruhaya.update(1 / 60);
  assert.equal(carrier.hasBall, true, 'normal Naruhaya must not steal on contact');
  assert.equal(ball.owner, carrier);
});

test('normal Barou keeps the additive zigzag path and shield charge baseline', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const startX = 1000;
  const barou = new Player(startX, 400, 'red', 'hero', 'barou', 'FWD');
  runtime.G.players = [barou];
  ball.owner = barou;
  ball.state = 'owned';
  barou.hasBall = true;

  assert.equal(barou.useAbility(), true);
  assert.equal(barou.barouZigzag, true);
  assert.ok(barou.shieldTimer > 0, 'the original Barou charge keeps its shield');
  assert.equal(barou.barouZigzagPhase, 0);

  for (let i = 0; i < 60; i++) {
    barou.update(1 / 60);
    assert.equal(barou.barouZigzagPhase, 0, 'the story square-wave timer must stay unused in normal mode');
  }
  assert.ok(startX - barou.x > 300, 'the normal charge still travels toward the rival goal');
});

test('normal mode does not apply the story World Quintet fallback burst', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  runtime.G.ball = new Ball();
  const adam = new Player(500, 400, 'red', 'hero', 'adam', 'MID');
  const rival = new Player(530, 400, 'blue', 'hero', 'isagi', 'MID');
  runtime.G.players = [adam, rival];

  assert.equal(adam.useAbility(), true);
  assert.equal(adam.vx, 0, 'the generic story burst must not move normal entities');
  assert.equal(adam.vy, 0);
  assert.equal(rival.stunTimer, 0, 'the generic story shockwave must not stun in normal mode');
});

test('hero Karasu uses Crow Defense only in story mode', () => {
  const storyRuntime = createRuntime();
  storyRuntime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(storyRuntime);
  storyRuntime.G.ball = new Ball();
  const hero = new Player(100, 400, 'blue', 'hero', 'karasu', 'MID');
  storyRuntime.G.players = [hero];

  assert.equal(hero.useAbility(), true);
  assert.ok(hero.crowDefenseTimer > 0, 'hero Karasu must get the Crow Defense window');
  assert.equal(hero.speedBuff, 1.08);
  assert.equal(storyRuntime.G.karasuCrow.player, hero);

  hero.activeCd = 0;
  hero.isAwakened = true;
  assert.equal(hero.useAbility(), true);
  assert.equal(hero.crowDefenseTimer, 5.0);
  assert.equal(hero.speedBuff, 1.12);

  const normalRuntime = createRuntime();
  const { Player: NormalPlayer } = createEntityClasses(normalRuntime);
  const normalHero = new NormalPlayer(100, 400, 'blue', 'hero', 'karasu', 'MID');
  assert.equal(normalHero.useAbility(), true);
  assert.equal(normalHero.crowDefenseTimer, 0, 'normal hero Karasu must not receive the story kit');
  assert.equal(normalHero.speedBuff, 1);
  assert.equal(normalRuntime.G.karasuCrow, undefined);
});

test('hero Niko Time Stop freezes and slows rivals only in story mode', () => {
  const storyRuntime = createRuntime();
  storyRuntime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(storyRuntime);
  storyRuntime.G.ball = new Ball();
  const niko = new Player(100, 400, 'blue', 'hero', 'niko', 'DEF');
  const rival = new Player(160, 400, 'red', 'hero', 'sendou', 'FWD');
  const teammate = new Player(130, 400, 'blue', 'hero', 'isagi', 'FWD');
  storyRuntime.G.players = [niko, rival, teammate];

  assert.equal(niko.useAbility(), true);
  assert.ok(rival.freezeTimer > 0, 'nearby rivals must be frozen');
  assert.ok(rival.slowTimer > 0, 'nearby rivals must be slowed');
  assert.equal(teammate.freezeTimer, 0, 'teammates must not be frozen');

  niko.activeCd = 0;
  niko.isAwakened = true;
  const farRival = new Player(100 + 320, 400, 'red', 'hero', 'neru', 'DEF');
  const nearRival = new Player(100 + 60, 400, 'red', 'hero', 'sendou', 'FWD');
  storyRuntime.G.players = [niko, nearRival, farRival];
  assert.equal(niko.useAbility(), true);
  assert.ok(nearRival.freezeTimer > 1.2, 'awakened Time Stop freezes longer');
  assert.ok(farRival.freezeTimer > 0, 'awakened Time Stop reaches farther');

  const normalRuntime = createRuntime();
  const { Ball: NormalBall, Player: NormalPlayer } = createEntityClasses(normalRuntime);
  normalRuntime.G.ball = new NormalBall();
  const normalNiko = new NormalPlayer(100, 400, 'blue', 'hero', 'niko', 'DEF');
  const normalRival = new NormalPlayer(130, 400, 'red', 'hero', 'sendou', 'FWD');
  normalRuntime.G.players = [normalNiko, normalRival];
  assert.equal(normalNiko.useAbility(), true);
  assert.equal(normalRival.freezeTimer, 0, 'normal mode must not freeze rivals');
  assert.equal(normalRival.slowTimer, 0, 'normal mode must not slow rivals');
});

test('U20 rivals use their abilities in story mode and stay inert in normal mode', () => {
  function makeStoryPlayer(key, role) {
    const runtime = createRuntime();
    runtime.G.storyMode = true;
    const { Ball, Player } = createEntityClasses(runtime);
    runtime.G.ball = new Ball();
    const player = new Player(100, 400, 'red', 'hero', key, role || 'DEF');
    runtime.G.players = [player];
    return { runtime, player, Player, Ball };
  }

  const neru = makeStoryPlayer('neru');
  assert.equal(neru.player.useAbility(), true);
  assert.ok(Math.hypot(neru.player.vx, neru.player.vy) > 10, 'Neru must burst forward');
  assert.ok(neru.player.burstTimer > 0);
  assert.ok(neru.player.speedBuff > 1);
  assert.ok(neru.player.dashTimer > 0);

  const darai = makeStoryPlayer('darai');
  assert.equal(darai.player.useAbility(), true);
  assert.ok(darai.player.invisibleTimer > 0, 'Darai must glide invisibly');
  assert.ok(Math.hypot(darai.player.vx, darai.player.vy) > 5);
  darai.player.activeCd = 0;
  darai.player.isAwakened = true;
  assert.equal(darai.player.useAbility(), true);
  assert.ok(darai.runtime.G.illusions.length >= 2, 'awakened Darai leaves illusions');

  const niou = makeStoryPlayer('niou');
  const niouRival = new niou.Player(130, 400, 'blue', 'hero', 'isagi', 'MID');
  niou.runtime.G.players = [niou.player, niouRival];
  assert.equal(niou.player.useAbility(), true);
  assert.ok(niou.player.shieldTimer > 0);
  assert.ok(niouRival.stunTimer > 0, 'Iron Push must stun nearby rivals');
  assert.ok(Math.hypot(niouRival.vx, niouRival.vy) > 0, 'Iron Push must shove nearby rivals');

  const kitsune = makeStoryPlayer('kitsunezato', 'FWD');
  const kitsuneRival = new kitsune.Player(130, 400, 'blue', 'hero', 'isagi', 'MID');
  kitsune.runtime.G.players = [kitsune.player, kitsuneRival];
  assert.equal(kitsune.player.useAbility(), true);
  assert.ok(Math.hypot(kitsune.player.vx, kitsune.player.vy) > 5);
  assert.ok(kitsune.runtime.G.illusions.length >= 2, 'Phantom Feint leaves afterimages');
  assert.ok(kitsuneRival.stunTimer > 0, 'Phantom Feint stuns pursuers');

  const sendou = makeStoryPlayer('sendou', 'FWD');
  sendou.player.hasBall = true;
  sendou.runtime.G.ball.owner = sendou.player;
  sendou.runtime.G.ball.state = 'owned';
  assert.equal(sendou.player.useAbility(), true);
  assert.equal(sendou.runtime.G.ball.state, 'shot', 'Star Shot must fire at goal');
  assert.ok(Math.hypot(sendou.runtime.G.ball.vx, sendou.runtime.G.ball.vy) > 10);

  // Normal mode: the same rivals must not activate the story kits.
  for (const key of ['neru', 'darai', 'niou', 'kitsunezato', 'sendou']) {
    const runtime = createRuntime();
    const { Ball, Player } = createEntityClasses(runtime);
    runtime.G.ball = new Ball();
    const player = new Player(100, 400, 'red', 'hero', key, 'DEF');
    const rival = new Player(130, 400, 'blue', 'hero', 'isagi', 'MID');
    runtime.G.players = [player, rival];
    assert.equal(player.useAbility(), true);
    assert.equal(player.vx, 0, key + ' must not burst in normal mode');
    assert.equal(player.vy, 0, key + ' must not burst in normal mode');
    assert.equal(player.invisibleTimer, 0, key + ' must not turn invisible in normal mode');
    assert.equal(player.shieldTimer, 0, key + ' must not get a story shield in normal mode');
    assert.equal(player.interceptActive, 0, key + ' must not arm a story intercept in normal mode');
    assert.equal(player.dashTimer, 0, key + ' must not dash in normal mode');
    assert.equal(rival.stunTimer, 0, key + ' must not stun in normal mode');
  }
});

test('Hayate Read Intercept claims nearby passes only in story mode', () => {
  const storyRuntime = createRuntime();
  storyRuntime.G.storyMode = true;
  const { Ball, Player } = createEntityClasses(storyRuntime);
  const ball = new Ball();
  storyRuntime.G.ball = ball;
  const hayate = new Player(100, 400, 'red', 'hero', 'hayate', 'DEF');
  const passer = new Player(400, 400, 'blue', 'hero', 'isagi', 'MID');
  storyRuntime.G.players = [passer, hayate];
  ball.state = 'pass';
  ball.x = 150; ball.y = 400; ball.z = 0; ball.vx = -8; ball.vy = 0;
  ball.lastPasser = passer;

  assert.equal(hayate.useAbility(), true);
  assert.ok(hayate.interceptActive > 0);
  ball.update(1 / 60);
  assert.equal(ball.owner, hayate, 'Hayate must claim a pass inside his read window');
  assert.equal(hayate.hasBall, true);
  assert.equal(hayate.interceptActive, 0, 'the read window is consumed on the claim');

  const normalRuntime = createRuntime();
  const { Ball: NormalBall, Player: NormalPlayer } = createEntityClasses(normalRuntime);
  const normalBall = new NormalBall();
  normalRuntime.G.ball = normalBall;
  const normalHayate = new NormalPlayer(100, 400, 'red', 'hero', 'hayate', 'DEF');
  const normalPasser = new NormalPlayer(400, 400, 'blue', 'hero', 'isagi', 'MID');
  normalRuntime.G.players = [normalPasser, normalHayate];
  normalBall.state = 'pass';
  normalBall.x = 150; normalBall.y = 400; normalBall.z = 0; normalBall.vx = -8; normalBall.vy = 0;
  normalBall.lastPasser = normalPasser;

  assert.equal(normalHayate.useAbility(), true);
  assert.equal(normalHayate.interceptActive, 0, 'normal Hayate must not arm the read window');
  normalBall.update(1 / 60);
  assert.notEqual(normalBall.owner, normalHayate, 'normal Hayate must not claim passes with a story read');
});

test('NPC pass selection avoids a blocked lane and prefers an open teammate', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const blockedMate = new Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const openMate = new Player(500, 620, 'blue', 'hero', 'nagi', 'FWD');
  const defender = new Player(300, 400, 'red', 'hero', 'aiku', 'DEF');
  runtime.G.players = [passer, blockedMate, openMate, defender];
  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;

  assert.equal(passer.isPassLaneBlocked(blockedMate, 'ground'), true, 'the defender is in the direct lane');
  assert.equal(passer.choosePassType(blockedMate), 'lofted', 'a blocked ground lane can be cleared with a lob');
  assert.equal(passer.findBestPassTarget(), openMate, 'the open teammate must be preferred over a blocked lane');
});

test('NPC lofts a pass over a defender in the ground lane', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const defender = new Player(300, 400, 'red', 'hero', 'aiku', 'DEF');
  runtime.G.players = [passer, target, defender];
  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;

  assert.equal(passer.isPassLaneBlocked(target, 'ground'), true);
  assert.equal(passer.isPassLaneBlocked(target, 'lofted'), false);
  assert.equal(passer.doPass(target), true);
  assert.equal(ball.passType, 'lofted');
  assert.ok(ball.vz > 0, 'the lofted pass must leave the ground');

  let maxZ = 0;
  for (let i = 0; i < 240 && !ball.owner; i++) {
    ball.update(1 / 60);
    maxZ = Math.max(maxZ, ball.z);
    assert.notEqual(ball.owner, defender, 'the lane defender must not intercept the lofted pass');
  }
  assert.ok(maxZ > 10, 'the ball must arc above ground interception height');
  assert.equal(ball.owner, target, 'the receiver must claim the lofted pass');
});

test('NPC holds the ball when both the ground and lofted lanes are blocked', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const marker = new Player(130, 400, 'red', 'hero', 'sae', 'DEF');
  const defender = new Player(300, 400, 'red', 'hero', 'aiku', 'DEF');
  runtime.G.players = [passer, target, marker, defender];
  ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;

  assert.equal(passer.isPassLaneBlocked(target, 'ground'), true);
  assert.equal(passer.isPassLaneBlocked(target, 'lofted'), true, 'a marker on the passer stops a lob from clearing');
  assert.equal(passer.findBestPassTarget(), null);
  assert.equal(passer.doPass(target), false);
  assert.equal(passer.hasBall, true);
  assert.equal(passer.passCd, 0, 'a refused pass must not consume the cooldown');
  assert.equal(ball.state, 'owned');
});

test('stunned or frozen defenders do not block a pass lane', () => {
  for (const effect of ['stunTimer', 'freezeTimer']) {
    const runtime = createRuntime();
    const { Ball, Player } = createEntityClasses(runtime);
    const ball = new Ball();
    runtime.G.ball = ball;
    const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
    const target = new Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
    const defender = new Player(300, 400, 'red', 'hero', 'aiku', 'DEF');
    defender[effect] = 1;
    runtime.G.players = [passer, target, defender];
    ball.owner = passer; ball.state = 'owned'; passer.hasBall = true;

    assert.equal(passer.isPassLaneBlocked(target, 'ground'), false, effect + ' defender is not a lane threat');
    assert.equal(passer.doPass(target), true);
    assert.equal(ball.passType, 'ground');
  }
});

test('story Aryu and Hayate aerial pass lanes stay gated to story mode', () => {
  const storyRuntime = createRuntime();
  storyRuntime.G.storyMode = true;
  const Story = createEntityClasses(storyRuntime);
  const storyBall = new Story.Ball();
  storyRuntime.G.ball = storyBall;
  const storyPasser = new Story.Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const storyTarget = new Story.Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const storyAryu = new Story.Player(300, 460, 'red', 'hero', 'aryu', 'DEF');
  storyRuntime.G.players = [storyPasser, storyTarget, storyAryu];
  storyBall.owner = storyPasser; storyBall.state = 'owned'; storyPasser.hasBall = true;

  assert.equal(storyPasser.isPassLaneBlocked(storyTarget, 'ground'), true, 'story Aryu has his long aerial reach');
  assert.equal(storyPasser.choosePassType(storyTarget), 'lofted', 'a high lob clears story Aryu reach');
  assert.equal(storyPasser.doPass(storyTarget), true);
  assert.equal(storyBall.passType, 'lofted');

  const storyHayateRuntime = createRuntime();
  storyHayateRuntime.G.storyMode = true;
  const StoryHayate = createEntityClasses(storyHayateRuntime);
  const hayateBall = new StoryHayate.Ball();
  storyHayateRuntime.G.ball = hayateBall;
  const hayatePasser = new StoryHayate.Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const hayateTarget = new StoryHayate.Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const hayate = new StoryHayate.Player(300, 460, 'red', 'hero', 'hayate', 'DEF');
  storyHayateRuntime.G.players = [hayatePasser, hayateTarget, hayate];
  hayateBall.owner = hayatePasser; hayateBall.state = 'owned'; hayatePasser.hasBall = true;
  assert.equal(hayate.useAbility(), true);
  assert.ok(hayate.interceptActive > 0);
  assert.equal(hayatePasser.isPassLaneBlocked(hayateTarget, 'ground'), true, 'active Hayate read blocks the lane');

  const normalRuntime = createRuntime();
  const Normal = createEntityClasses(normalRuntime);
  const normalBall = new Normal.Ball();
  normalRuntime.G.ball = normalBall;
  const normalPasser = new Normal.Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const normalTarget = new Normal.Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  const normalAryu = new Normal.Player(300, 460, 'red', 'hero', 'aryu', 'DEF');
  const normalHayate = new Normal.Player(320, 460, 'red', 'hero', 'hayate', 'DEF');
  normalRuntime.G.players = [normalPasser, normalTarget, normalAryu, normalHayate];
  normalBall.owner = normalPasser; normalBall.state = 'owned'; normalPasser.hasBall = true;
  normalHayate.useAbility();

  assert.equal(normalPasser.isPassLaneBlocked(normalTarget, 'ground'), false,
    'normal mode keeps the base pass interception reach');
  assert.equal(normalPasser.doPass(normalTarget), true);
  assert.equal(normalBall.passType, 'ground');
});

test('an overshot ground pass releases to free instead of orbiting the receiver', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const target = new Player(500, 400, 'blue', 'hero', 'rin', 'FWD');
  runtime.G.players = [target];

  ball.x = 460;
  ball.y = 495; // passes ~95 px beside the receiver (outside receive radius ~48 px)
  ball.z = 0;
  ball.vx = 16;
  ball.vy = 0;
  ball.state = 'pass';
  ball.passType = 'ground';
  ball.passTarget = target;
  ball.perfectHoming = false;

  let passedFrames = 0;
  for (let i = 0; i < 180; i++) {
    if (ball.state === 'pass') passedFrames++;
    ball.update(1 / 60);
    if (ball.state !== 'pass') break;
  }

  assert.equal(ball.state, 'free', 'a missed ground pass must release to free instead of looping around the receiver');
  assert.equal(ball.passTarget, null);
  assert.ok(passedFrames < 45, 'missed pass should release promptly after overshooting, took ' + passedFrames + ' frames');
});

test('high passPower players (Sae) are capped and connect cleanly to a moving teammate', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const sae = new Player(200, 400, 'red', 'hero', 'sae', 'MID');
  const shidou = new Player(650, 400, 'red', 'hero', 'shidou', 'FWD');
  shidou.vx = 0;
  shidou.vy = 3;
  runtime.G.players = [sae, shidou];
  ball.owner = sae;
  ball.state = 'owned';
  sae.hasBall = true;

  const power = sae.getPassPower(shidou);
  assert.ok(power <= 22, 'field pass speed must be capped at 22, got ' + power);
  assert.equal(sae.doPass(shidou), true);

  let frames = 0;
  while (frames < 120 && !ball.owner) {
    shidou.x += shidou.vx;
    shidou.y += shidou.vy;
    ball.update(1 / 60);
    frames++;
  }
  assert.equal(ball.owner, shidou, 'Sae pass should connect cleanly to a moving teammate');
  assert.ok(frames < 90, 'Sae pass should arrive promptly, took ' + frames + ' frames');
});

test('a lofted pass lands softly and is claimed without bouncing over the receiver to orbit', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(540, 400, 'blue', 'hero', 'nagi', 'FWD');
  const defender = new Player(320, 400, 'red', 'hero', 'aiku', 'DEF');
  runtime.G.players = [passer, target, defender];
  ball.owner = passer;
  ball.state = 'owned';
  passer.hasBall = true;

  assert.equal(passer.doPass(target, false, { passType: 'lofted' }), true);
  let maxZ = 0;
  let frames = 0;
  while (frames < 180 && !ball.owner) {
    ball.update(1 / 60);
    maxZ = Math.max(maxZ, ball.z);
    frames++;
    assert.notEqual(ball.owner, defender, 'lofted pass must clear the defender');
  }
  assert.ok(maxZ > 15, 'lofted pass must arc in the air');
  assert.equal(ball.owner, target, 'lofted pass must be claimed cleanly by the receiver');
  assert.ok(frames < 100, 'lofted pass must settle promptly, took ' + frames + ' frames');
});

test('Hiori Cold Pass locks onto the receiver without orbiting or ping-ponging overhead', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const hiori = new Player(200, 400, 'blue', 'hero', 'hiori', 'MID');
  const target = new Player(600, 400, 'blue', 'hero', 'isagi', 'FWD');
  runtime.G.players = [hiori, target];
  ball.owner = hiori;
  ball.state = 'owned';
  hiori.hasBall = true;

  assert.equal(hiori.useAbility(), true);
  assert.equal(ball.state, 'pass');
  assert.equal(ball.passTarget, target);
  assert.equal(ball.perfectHoming, true);

  let frames = 0;
  while (frames < 120 && !ball.owner) {
    ball.update(1 / 60);
    frames++;
  }
  assert.equal(ball.owner, target, 'Hiori Cold Pass must be received cleanly');
  assert.ok(frames < 90, 'Hiori Cold Pass must arrive promptly without orbiting, took ' + frames + ' frames');
});

test('Hiori Cold Pass keeps pursuit speed and reaches a sprinting receiver', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const hiori = new Player(200, 400, 'blue', 'hero', 'hiori', 'MID');
  const chigiri = new Player(700, 400, 'blue', 'hero', 'chigiri', 'FWD');
  chigiri.isHuman = true;
  runtime.G.players = [hiori, chigiri];
  ball.owner = hiori;
  ball.state = 'owned';
  hiori.hasBall = true;

  assert.equal(hiori.useAbility(), true);
  let frames = 0;
  while (frames < 120 && !ball.owner) {
    chigiri.x += 4.2;
    ball.update(1 / 60);
    frames++;
  }
  assert.equal(ball.owner, chigiri, 'Hiori Cold Pass must catch up to a sprinting receiver');
  assert.ok(frames < 90, 'Hiori Cold Pass should arrive promptly, took ' + frames + ' frames');
});

test('lofted pass stays crisp and stores landing coordinates for the receiver AI', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(100, 400, 'blue', 'hero', 'isagi', 'MID');
  const target = new Player(550, 400, 'blue', 'hero', 'rin', 'FWD');
  const defender = new Player(325, 400, 'red', 'hero', 'aiku', 'DEF');
  runtime.G.players = [passer, target, defender];
  ball.owner = passer;
  ball.state = 'owned';
  passer.hasBall = true;

  assert.equal(passer.doPass(target, true, { passType: 'lofted' }), true);
  assert.ok(Number.isFinite(ball.passLandingX) && Number.isFinite(ball.passLandingY), 'lofted pass must record landing coordinates');

  let maxZ = 0;
  let frames = 0;
  while (frames < 90 && !ball.owner) {
    ball.update(1 / 60);
    maxZ = Math.max(maxZ, ball.z);
    frames++;
  }
  assert.equal(ball.owner, target, 'lofted pass must be claimed cleanly by target');
  assert.ok(maxZ < 85, 'normal lofted pass should stay crisp instead of soaring 130-200px high, got ' + maxZ.toFixed(1));
  assert.ok(frames <= 45, 'normal lofted pass should arrive promptly, took ' + frames + ' frames');
});

test('pass lead calculation clamps aim point inside field bounds near touchlines', () => {
  const runtime = createRuntime();
  const { Ball, Player } = createEntityClasses(runtime);
  const ball = new Ball();
  runtime.G.ball = ball;
  const passer = new Player(constants.FIELD.x + 600, constants.FIELD.y + 200, 'blue', 'hero', 'isagi', 'MID');
  const winger = new Player(constants.FIELD.x + 900, constants.FIELD.y + 60, 'blue', 'hero', 'chigiri', 'FWD');
  winger.vx = 0;
  winger.vy = -12; // sprinting straight toward top touchline
  runtime.G.players = [passer, winger];
  ball.owner = passer;
  ball.state = 'owned';
  passer.hasBall = true;

  assert.equal(passer.doPass(winger, false, { ignoreLane: true }), true);
  assert.ok(ball.vy < 0, 'pass should still lead upward toward the winger');
  const speed = Math.hypot(ball.vx, ball.vy);
  const dirY = ball.vy / speed;
  const expectedTopY = constants.FIELD.y + constants.PLAYER_R;
  const angleToClampedTop = Math.sin(Math.atan2(expectedTopY - passer.y, winger.x - passer.x));
  assert.ok(dirY >= angleToClampedTop - 0.05, 'pass aim must not lead outside the top touchline');
});

