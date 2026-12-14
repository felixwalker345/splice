/*
 * The swimming dish: a circuit used as a cell's steering. Run with:  node --test
 *
 * The point of these is that none of the behaviour is scripted. A cell piles up at the
 * sugar because it stops more often where the sugar is; a lone cell is quiet and a
 * crowd is loud because the signal field is only high where callers are. So the tests
 * ask for the behaviour, not for the numbers behind it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const swim = require('../js/swim.js');
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const lessons = require('../js/lessons.js');

const MOTOR = ['J23119', 'B0034', 'motA', 'B0015'];
const SEED = 7; /* the seed the dish is played on, so a circuit either works or it does not */

/* ------------------------------------------------------------- the model */

test('the dish model touches no window, document or store', () => {
  const source = readFileSync(new URL('../js/swim.js', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('})(function (engine, parts)'));
  for (const banned of ['document', 'window', 'localStorage', 'fetch(']) {
    assert.ok(!body.includes(banned), 'js/swim.js should not mention ' + banned);
  }
});

test('the two steering genes are real genes with a real source', () => {
  for (const id of ['cheY', 'cheZ']) {
    const part = parts.PARTS.find((p) => p.id === id);
    assert.ok(part, id + ' is missing');
    assert.equal(part.effect.kind, 'tumble');
    assert.equal(part.type, 'cds');
    assert.ok(/\d{4}/.test(part.source), id + ' should name the work it comes from');
    assert.ok(lessons.unlockedThrough(99).includes(id), id + ' is granted by no lesson');
  }
  const cheZ = parts.PARTS.find((p) => p.id === 'cheZ');
  const cheY = parts.PARTS.find((p) => p.id === 'cheY');
  assert.equal(cheZ.effect.direction, 'less');
  assert.equal(cheY.effect.direction, 'more');
});

test('a cell with no motor gene drifts, and one with a full set swims', () => {
  const drifter = swim.strainOf(['J23119', 'B0034', 'GFP', 'B0015']);
  const swimmer = swim.strainOf(MOTOR);
  const cell = { levels: { MotA: 900, GFP: 900 } };
  assert.ok(swim.motion(drifter, cell).speed < 1, 'a cell with no motor should barely move');
  assert.ok(swim.motion(swimmer, cell).speed > 15, 'a full set of motors should drive it along');
});

test('cheY makes a cell stop and re-aim; cheZ makes it run on', () => {
  const plain = swim.strainOf(MOTOR);
  const spinner = swim.strainOf(MOTOR.concat(['J23119', 'B0034', 'cheY', 'B0015']));
  const runner = swim.strainOf(MOTOR.concat(['J23119', 'B0034', 'cheZ', 'B0015']));
  const cell = { levels: { MotA: 900, CheY: 900, CheZ: 900 } };
  const base = swim.motion(plain, cell).tumble;
  assert.ok(swim.motion(spinner, cell).tumble > base * 3, 'CheY should raise the tumble rate');
  assert.ok(swim.motion(runner, cell).tumble < base / 3, 'CheZ should lower it');
});

/* ----------------------------------------------------------- the water */

test('a cell reads the dish where it is standing, not where the dish is', () => {
  const arena = swim.arenaById('find-the-sugar');
  const state = swim.start(arena, 'drop', MOTOR, { seed: SEED });
  const atFood = swim.readingAt(state, 100, 35).chemicals.arabinose;
  const atHome = swim.readingAt(state, 8, 35).chemicals.arabinose;
  assert.ok(atFood > 0.3, 'there should be sugar in the drop');
  assert.ok(atHome < 0.02, 'and next to none at the other end');
});

test('the lamp reads as light, so a sensing promoter needs to know nothing about dishes', () => {
  const arena = swim.arenaById('follow-the-lamp');
  const state = swim.start(arena, 'lamp', MOTOR, { seed: SEED });
  const lit = swim.readingAt(state, 98, 20).environment.light;
  const dark = swim.readingAt(state, 10, 60).environment.light;
  assert.ok(lit > 0.4 && dark < 0.05);
  const pDawn = parts.PARTS.find((p) => p.id === 'pDawn');
  assert.ok(engine.activity(pDawn, { light: lit }, {}) > engine.activity(pDawn, { light: dark }, {}) * 5);
});

test('a crowd is loud and a lone cell is quiet, which is the whole of the quorum switch', () => {
  const arena = swim.arenaById('swarm-when-crowded');
  const caller = ['J23119', 'B0034', 'luxI', 'B0015'];
  const loudest = (trial) => {
    const state = swim.run(arena, trial, caller, { seed: SEED });
    return Math.max(...state.signals.AHL);
  };
  const alone = loudest('alone');
  const crowd = loudest('crowd');
  assert.ok(crowd > alone * 2.5, 'twenty callers should be far louder than three lonely ones');
  assert.ok(alone < parts.INDUCERS.AHL.onValue, 'a cell on its own should not hear itself');
});

/* --------------------------------------------------------- the arenas */

test('every arena opens after a lesson that has granted the parts on its bench', () => {
  for (const arena of swim.ARENAS) {
    const granted = lessons.unlockedThrough(arena.after);
    for (const id of arena.bench) {
      assert.ok(granted.includes(id), arena.id + ' offers ' + id + ' before any lesson grants it');
    }
    assert.ok(arena.brief.split(/\s+/).length <= 22, arena.id + "'s brief is too long to read");
    assert.ok(arena.trials.length >= 1);
  }
});

test('every arena can be won, and the worked answer is built only from its own bench', () => {
  for (const arena of swim.ARENAS) {
    const got = swim.attempt(arena, arena.answer, { seed: SEED });
    assert.ok(got.passed, arena.id + ' cannot be won with its own answer: '
      + got.trials.map((t) => t.says).join('; '));
    for (const id of arena.answer) {
      assert.ok(arena.bench.includes(id), arena.id + "'s answer uses " + id + ', which is not on its bench');
    }
    assert.equal(engine.validate(arena.answer).ok, true, arena.id + "'s answer does not even build");
  }
});

test('a fast cell with no steering at all wins nothing', () => {
  for (const arena of swim.ARENAS) {
    if (arena.id === 'race') continue; /* a race can be won by luck, and sometimes is */
    assert.equal(swim.attempt(arena, MOTOR, { seed: SEED }).passed, false,
      arena.id + ' is passed by a cell that only swims fast');
  }
});

test('the sugar is found by stopping in it, and a cell that never stops goes hungry', () => {
  const arena = swim.arenaById('find-the-sugar');
  const zone = arena.trials[0].goal.at;
  const stops = swim.run(arena, 'drop', arena.answer, { seed: SEED });
  const never = swim.run(arena, 'drop', MOTOR.concat(['pBAD', 'B0034', 'cheZ', 'LVA', 'B0015']), { seed: SEED });
  assert.ok(swim.inside(stops.cells, zone) > swim.inside(never.cells, zone) + 2);
});

test('a steering gene with no tag is acting on where the cell was half an hour ago', () => {
  const arena = swim.arenaById('find-the-sugar');
  const zone = arena.trials[0].goal.at;
  const tagged = swim.run(arena, 'drop', arena.answer, { seed: SEED });
  const plain = swim.run(arena, 'drop', MOTOR.concat(['pBAD', 'B0034', 'cheY', 'B0015']), { seed: SEED });
  assert.ok(swim.inside(tagged.cells, zone) > swim.inside(plain.cells, zone),
    'a short-life tag should make the difference');
});

test('a kill switch sees off a strain that gets out, and spares the one that stays', () => {
  const arena = swim.arenaById('stay-in-the-light');
  const out = swim.run(arena, 'escape', arena.answer, { seed: SEED });
  const home = swim.run(arena, 'pocket', arena.answer, { seed: SEED });
  assert.equal(swim.aliveCount(out.cells), 0, 'a cell in the dark should poison itself');
  assert.ok(swim.aliveCount(home.cells) >= 4, 'and the colony under the lamp should live');
});

test('the rival strain swims by the same rules as yours', () => {
  const arena = swim.arenaById('race');
  const state = swim.run(arena, 'sprint', arena.answer, { seed: SEED });
  assert.ok(state.theirs.length > 0);
  assert.ok(state.theirs.some((c) => Math.hypot(c.x - c.home.x, c.y - c.home.y) > 10),
    'Dr Vance’s cells should go somewhere');
});

test('the same circuit on the same dish always does the same thing', () => {
  const arena = swim.arenaById('find-the-sugar');
  const once = swim.attempt(arena, arena.answer, { seed: SEED });
  const twice = swim.attempt(arena, arena.answer, { seed: SEED });
  assert.deepEqual(once.trials.map((t) => t.says), twice.trials.map((t) => t.says));
});

/* --------------------------------------------------------- the record */

test('a broken record comes back as an empty one', () => {
  assert.deepEqual(Object.keys(swim.sanitise(null).cleared), []);
  assert.deepEqual(Object.keys(swim.sanitise({ cleared: { nonsense: { blocks: 4 } } }).cleared), []);
  const kept = swim.sanitise({ cleared: { 'find-the-sugar': { blocks: '9' } } });
  assert.equal(kept.cleared['find-the-sugar'].blocks, 9);
  assert.equal(swim.clearedCount(kept), 1);
});

test('the dish says what it is doing in a few words', () => {
  const arena = swim.arenaById('find-the-sugar');
  const state = swim.start(arena, 'drop', arena.answer, { seed: SEED });
  const line = swim.describe(state);
  assert.ok(line.length > 0 && line.split(/\s+/).length <= 8, line);
});
