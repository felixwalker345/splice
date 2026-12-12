/*
 * Tests for creature evolution and the friendly bout. Run with:  node --test
 *
 * The point of a bout is that it rewards a circuit that does more than glow, so these
 * play real constructs through the real simulator rather than asserting numbers from
 * memory. Two things are held here above all: a bout is the same every time for the
 * same two circuits, and breadth beats brightness.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const battle = require('../js/battle.js');
const evolution = require('../js/evolution.js');
const creature = require('../js/creature.js');

function statsOf(construct, chemicals, bonus) {
  const result = engine.simulate(construct, { chemicals: chemicals || {} });
  return battle.statsFor({
    construct: construct,
    result: result,
    outcomes: engine.outcomes(result, construct),
    bonus: bonus || 0,
  });
}

const GLOWER = ['J23119', 'B0034', 'GFP', 'B0015'];
const SWIMMER = ['J23119', 'B0034', 'motA', 'B0015', 'J23106', 'B0034', 'GFP', 'B0015'];
const BROAD = [
  'J23119', 'B0034', 'GFP', 'B0015',
  'J23119', 'B0032', 'motA', 'B0015',
  'J23106', 'B0032', 'amilCP', 'B0015',
  'J23119', 'B0032', 'luxI', 'B0015',
];

function fight(a, b, seed) {
  return battle.fight(
    { name: 'Yours', stats: statsOf(a) },
    { name: 'Theirs', stats: statsOf(b) },
    { seed: seed === undefined ? battle.seedOf(a, b) : seed }
  );
}

/* ----------------------------------------------------------------- stats */

test('a move only exists because the circuit earned it', () => {
  const plain = statsOf(GLOWER);
  assert.deepEqual(plain.moves.map((m) => m.id), ['flash', 'nudge']);

  const swimmer = statsOf(SWIMMER);
  assert.ok(swimmer.moves.some((m) => m.id === 'charge'), 'a motor gives a charge');

  const broad = statsOf(BROAD);
  const ids = broad.moves.map((m) => m.id);
  for (const id of ['flash', 'charge', 'blend', 'rally']) {
    assert.ok(ids.includes(id), 'the broad circuit can ' + id);
  }
});

test('a bare construct still has something to do', () => {
  const nothing = statsOf(['J23117', 'B0031', 'GFP', 'B0015']);
  assert.deepEqual(nothing.moves.map((m) => m.id), ['nudge']);
  assert.ok(nothing.vigour > 0);
});

test('stats come from the run, not from the parts list', () => {
  /* The same gene behind a weak starter is a far smaller creature. */
  const strong = statsOf(['J23119', 'B0034', 'motA', 'B0015']);
  const weak = statsOf(['J23117', 'B0031', 'motA', 'B0015']);
  assert.ok(strong.dash > weak.dash);
  assert.ok(strong.dash > 0.5 && weak.dash < 0.1);
});

test('a cell its own poison has killed cannot take the dish', () => {
  const dead = statsOf(['J23119', 'B0034', 'ccdB', 'B0015']);
  assert.equal(dead.alive, false);
  const out = battle.fight(
    { name: 'Yours', stats: dead },
    { name: 'Theirs', stats: statsOf(GLOWER) },
    { seed: 7 }
  );
  assert.equal(out.winner, 'rival');
  assert.equal(out.why, 'poisoned');
  assert.equal(out.rounds.length, 1);
});

test('an antidote counts even with no poison to answer', () => {
  const guarded = statsOf(['J23119', 'B0034', 'ccdA', 'B0015']);
  assert.ok(guarded.guard > 0.5);
  assert.equal(guarded.venom, 0);
});

/* ---------------------------------------------------------------- bouts */

test('the same two circuits always have the same bout', () => {
  const first = fight(SWIMMER, GLOWER);
  const second = fight(SWIMMER, GLOWER);
  assert.deepEqual(first, second);
});

test('a bout ends, and every round says what happened', () => {
  const out = fight(BROAD, SWIMMER);
  assert.ok(out.rounds.length > 0);
  assert.ok(out.rounds.length < 60, 'a bout cannot run forever');
  for (const row of out.rounds) {
    assert.ok(row.text && row.text.length > 10, 'each round reads as a sentence');
    assert.ok(row.you >= 0 && row.rival >= 0);
  }
  assert.ok(['you', 'rival', 'draw'].includes(out.winner));
});

test('a circuit that does more than glow beats one that only glows', () => {
  const out = fight(BROAD, GLOWER);
  assert.equal(out.winner, 'you');
});

test('nobody poses two turns running', () => {
  const out = fight(BROAD, BROAD, 11);
  let posesInARow = { you: 0, rival: 0 };
  for (const row of out.rounds) {
    if (row.move === 'poison') continue;
    const hit = ['flash', 'charge', 'cloud', 'nudge'].includes(row.move);
    posesInARow[row.side] = hit ? 0 : posesInARow[row.side] + 1;
    assert.ok(posesInARow[row.side] <= 1, 'a side kept posing: ' + row.text);
  }
});

test('growing a kind makes it stronger, but not unbeatable', () => {
  const fresh = statsOf(GLOWER);
  const elder = statsOf(GLOWER, {}, evolution.STAGES[evolution.STAGES.length - 1].bonus);
  assert.ok(elder.vigour > fresh.vigour);
  /* An Elder of a plain circuit still loses to a broad one. */
  const out = battle.fight(
    { name: 'Elder', stats: elder },
    { name: 'Broad', stats: statsOf(BROAD) },
    { seed: 5 }
  );
  assert.equal(out.winner, 'rival');
});

/* --------------------------------------------------------------- rivals */

test('every rival is a construct the engine accepts and nothing kills itself', () => {
  for (const rival of battle.RIVALS) {
    const validation = engine.validate(rival.construct.slice(), {});
    assert.equal(validation.errors.length, 0, rival.name + ' builds: ' +
      validation.errors.map((e) => e.text).join('; '));
    const stats = battle.rivalStats(rival);
    assert.equal(stats.alive, true, rival.name + ' survives its own circuit');
    assert.ok(stats.vigour > 30, rival.name + ' is worth fighting');
  }
});

test('the ladder climbs: each rival beats the one before it', () => {
  for (let i = 1; i < battle.RIVALS.length; i++) {
    const earlier = battle.RIVALS[i - 1];
    const later = battle.RIVALS[i];
    const out = battle.fight(
      { name: later.name, stats: battle.rivalStats(later) },
      { name: earlier.name, stats: battle.rivalStats(earlier) },
      { seed: battle.seedOf(later.construct, earlier.construct) }
    );
    assert.equal(out.winner, 'you', later.name + ' should see off ' + earlier.name);
  }
});

test('the first rival can be beaten by a first lesson answer', () => {
  const out = battle.fight(
    { name: 'Yours', stats: statsOf(GLOWER) },
    { name: 'Dot', stats: battle.rivalStats(battle.rivalById('dot')) },
    { seed: battle.seedOf(GLOWER, battle.rivalById('dot').construct) }
  );
  assert.equal(out.winner, 'you');
});

test('the last rival turns away a circuit that only glows', () => {
  const ode = battle.rivalById('professor');
  const out = battle.fight(
    { name: 'Yours', stats: statsOf(GLOWER) },
    { name: ode.name, stats: battle.rivalStats(ode) },
    { seed: battle.seedOf(GLOWER, ode.construct) }
  );
  assert.equal(out.winner, 'rival');
});

test('rivals open one at a time, and a win opens the next', () => {
  const none = battle.openRivals({});
  assert.equal(none[0].open, true);
  assert.equal(none[1].open, false);
  assert.equal(battle.nextRival({}).id, battle.RIVALS[0].id);

  const beatenFirst = { [battle.RIVALS[0].id]: true };
  const after = battle.openRivals(beatenFirst);
  assert.equal(after[0].beaten, true);
  assert.equal(after[1].open, true);
  assert.equal(battle.nextRival(beatenFirst).id, battle.RIVALS[1].id);
});

test('the record counts bouts and keeps who has been beaten', () => {
  let rec = battle.sanitise(null);
  rec = battle.recordBout(rec, 'dot', { winner: 'rival' });
  assert.equal(rec.fought, 1);
  assert.equal(rec.won, 0);
  assert.equal(rec.beaten.dot, undefined);
  rec = battle.recordBout(rec, 'dot', { winner: 'you' });
  assert.equal(rec.fought, 2);
  assert.equal(rec.won, 1);
  assert.equal(rec.beaten.dot, true);
  const back = battle.sanitise(JSON.parse(JSON.stringify(rec)));
  assert.deepEqual(back, rec);
  const junk = battle.sanitise({ beaten: { 'not-a-rival': true }, fought: -3, won: 'two' });
  assert.deepEqual(Object.keys(junk.beaten), []);
  assert.equal(junk.fought, 0);
});

/* ------------------------------------------------------------ evolution */

test('a kind grows by being used, and each kind keeps its own count', () => {
  let rec = evolution.sanitise(null);
  const kind = 'green-plain-darter';
  for (let i = 0; i < 3; i++) rec = evolution.record(rec, kind).record;
  assert.equal(evolution.usesOf(rec, kind), 3);
  assert.equal(evolution.stageFor(3).level, 2);
  assert.equal(evolution.usesOf(rec, 'red-plain-drifter'), 0);
  assert.equal(evolution.stageFor(0).level, 1);
});

test('the run that lifts a kind to a new stage says so, once', () => {
  let rec = evolution.sanitise(null);
  const kind = 'cyan-freckled-paddler';
  let grewOn = [];
  for (let i = 1; i <= 10; i++) {
    const step = evolution.record(rec, kind);
    rec = step.record;
    if (step.grew) grewOn.push(i);
  }
  assert.deepEqual(grewOn, [3, 8], 'it grows at the thresholds and nowhere else');
});

test('the stages climb and the bonus never runs away with it', () => {
  let last = -1;
  for (const stage of evolution.STAGES) {
    assert.ok(stage.at > last, 'thresholds climb');
    last = stage.at;
    assert.ok(stage.bonus >= 0 && stage.bonus <= 0.3, 'the bonus stays small');
    assert.ok(stage.title && stage.note);
  }
  assert.equal(evolution.nextFor(0).stage.level, 2);
  assert.equal(evolution.nextFor(999), null, 'the top stage has nothing after it');
});

test('a title says the stage, and a fresh creature is called by its own name', () => {
  let rec = evolution.sanitise(null);
  const kind = 'yellow-plain-darter';
  assert.equal(evolution.titleFor(rec, kind, 'Little Lamp'), 'Little Lamp');
  for (let i = 0; i < 8; i++) rec = evolution.record(rec, kind).record;
  assert.equal(evolution.titleFor(rec, kind, 'Little Lamp'), 'Seasoned Little Lamp');
});

test('a mangled record is an empty one', () => {
  const junk = evolution.sanitise({ kinds: { a: -1, b: 'lots', c: 4 } });
  assert.deepEqual(Object.keys(junk.kinds), ['c']);
  assert.equal(evolution.usesOf(junk, 'c'), 4);
});

test('the kinds it counts are the kinds creatures actually come in', () => {
  const result = engine.simulate(GLOWER, { chemicals: {} });
  const c = creature.describe(result, GLOWER);
  const kind = creature.typeOf(c);
  const rec = evolution.record(null, kind).record;
  assert.equal(evolution.usesOf(rec, kind), 1);
  assert.ok(creature.TYPES.some((t) => t.id === kind), 'the kind is one the bestiary lists');
});

test('the roster puts the most used kind first', () => {
  let rec = evolution.sanitise(null);
  for (let i = 0; i < 5; i++) rec = evolution.record(rec, 'green-plain-darter').record;
  for (let i = 0; i < 9; i++) rec = evolution.record(rec, 'red-plain-drifter').record;
  const list = evolution.ranked(rec);
  assert.equal(list[0].kind, 'red-plain-drifter');
  assert.equal(list[0].stage.level, 3);
  assert.equal(list[1].kind, 'green-plain-darter');
});
