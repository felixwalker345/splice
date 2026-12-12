/*
 * Chapter seven: channels nobody else is using, and jobs that take two strains.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import parts from '../js/parts.js';
import engine from '../js/engine.js';
import lessons from '../js/lessons.js';

const { CONSTANTS } = parts;

const DAPG_SWITCH = ['J23117', 'B0031', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'GFP', 'B0015'];
const RELAY = ['J23117', 'B0031', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'luxI', 'B0015'];
const ANSWERER = ['J23119', 'B0031', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];

/* Build the context a level is judged in, keeping the runs before it. */
function bench(level, ids, chemicals, runs) {
  const options = { chemicals: chemicals || {} };
  const result = engine.simulate(ids, options);
  if (level.partner) result.flask = engine.coculture(ids, level.partner, options);
  const ctx = {
    construct: ids,
    result,
    runs: (runs || []).slice(),
    validation: engine.validate(ids),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
  };
  (runs || []).push({
    construct: ids,
    chemicals: Object.assign({}, options.chemicals),
    environment: result.environment,
    final: Object.assign({}, result.final),
    partner: result.flask ? Object.assign({}, result.flask.cells[1].final) : null,
    flaskSelf: result.flask ? Object.assign({}, result.flask.cells[0].final) : null,
  });
  return ctx;
}

function clear(level, ids, chemicalRuns) {
  const runs = [];
  const met = Object.create(null);
  let last = null;
  for (const chemicals of chemicalRuns) {
    last = bench(level, ids, chemicals, runs);
    for (const objective of level.objectives) {
      if (objective.check(last)) met[objective.id] = true;
    }
  }
  return { met: met, ctx: last };
}

test('a tight blocker has to be made sparingly, or its own chemical cannot lift it', () => {
  const heavy = ['J23119', 'B0034', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'GFP', 'B0015'];
  assert.ok(engine.simulate(heavy, { chemicals: { DAPG: 1 } }).final.GFP < 100,
    'too much PhlF and DAPG cannot open it');
  assert.ok(engine.simulate(DAPG_SWITCH, { chemicals: { DAPG: 1 } }).final.GFP > 600);
});

test('the DAPG channel answers nothing else on the rack', () => {
  const rack = { IPTG: 1, aTc: 0.5, arabinose: 1 };
  assert.ok(engine.simulate(DAPG_SWITCH, { chemicals: rack }).final.GFP < 100);
  assert.ok(engine.simulate(DAPG_SWITCH, {}).final.GFP < 100);
});

test('level 30 is passed by the sparing blocker and not by the heavy one', () => {
  const level = lessons.lessonById(30);
  const runs = [{}, { DAPG: 1 }, { IPTG: 1, aTc: 0.5, arabinose: 1 }];
  const good = clear(level, DAPG_SWITCH, runs);
  for (const objective of level.objectives) assert.ok(good.met[objective.id], objective.id);
  const heavy = clear(level, ['J23119', 'B0034', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'GFP', 'B0015'], runs);
  assert.ok(!heavy.met.answers, 'the heavy blocker never opens');
  assert.ok(lessons.lessonById(30).nudge(heavy.ctx));
});

test('level 31 turns a bottle on the rack into something the listener hears', () => {
  const level = lessons.lessonById(31);
  const good = clear(level, RELAY, [{}, { DAPG: 1 }]);
  for (const objective of level.objectives) assert.ok(good.met[objective.id], objective.id);
  /* A caller with no switch in front of it shouts whatever is in the dish. */
  const always = clear(level, ['J23119', 'B0034', 'luxI', 'B0015'], [{}, { DAPG: 1 }]);
  assert.ok(!always.met.silent, 'calling with nothing added fails the quiet half');
});

test('level 32 wants a cell that is dark on its own and lit in company', () => {
  const level = lessons.lessonById(32);
  const good = clear(level, ANSWERER, [{}, { arabinose: 1 }]);
  for (const objective of level.objectives) assert.ok(good.met[objective.id], objective.id);
  assert.equal(level.nudge(good.ctx), null);
  /* A cell that can call itself lights up alone, which is the thing being tested. */
  const selfish = clear(level, [...ANSWERER, 'pBAD', 'B0034', 'luxI', 'B0015'],
    [{}, { arabinose: 1 }]);
  assert.ok(!selfish.met['on-its-own'], 'it lights itself, so it was never waiting');
  assert.ok(level.nudge(selfish.ctx).includes('on its own'));
});

test('chapter seven asks only for parts its levels grant by then', () => {
  for (const id of [30, 31, 32]) {
    const granted = lessons.unlockedThrough(id);
    const level = lessons.lessonById(id);
    for (const part of (level.partner || [])) {
      assert.ok(granted.includes(part), part + ' is granted by level ' + id);
    }
  }
  for (const id of [...DAPG_SWITCH, ...RELAY, ...ANSWERER]) {
    assert.ok(lessons.unlockedThrough(30).includes(id), id + ' is in hand by chapter seven');
  }
});

/* ------------------------------------------------- the second channel */

const ROUND_TRIP = [
  'pBAD', 'B0034', 'luxI', 'B0015',
  'J23119', 'B0034', 'RhlR', 'B0015',
  'pRhl', 'B0034', 'GFP', 'B0015',
];
const SPLIT = [
  'J23119', 'B0034', 'BFP', 'B0015',
  'J23119', 'B0034', 'YFP', 'B0015',
  'J23119', 'B0034', 'BSMT1', 'B0015',
];

test('the two channels cannot hear each other', () => {
  const luxOnly = ['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  const rhlOnly = ['J23119', 'B0034', 'RhlR', 'B0015', 'pRhl', 'B0034', 'GFP', 'B0015'];
  assert.ok(engine.simulate(luxOnly, { chemicals: { AHL: 1 } }).final.GFP > 600, 'lux hears its own');
  assert.ok(engine.simulate(luxOnly, { chemicals: { C4: 1 } }).final.GFP < 100, 'lux is deaf to the second');
  assert.ok(engine.simulate(rhlOnly, { chemicals: { C4: 1 } }).final.GFP > 600, 'rhl hears its own');
  assert.ok(engine.simulate(rhlOnly, { chemicals: { AHL: 1 } }).final.GFP < 100, 'rhl is deaf to the crowd signal');
});

test('level 33 takes a call out and an answer back, and does nothing on its own', () => {
  const level = lessons.LESSONS.find((l) => l.id === 33);
  const { met } = clear(level, ROUND_TRIP, [{ arabinose: 1 }, {}]);
  for (const objective of level.objectives) {
    assert.ok(met[objective.id], objective.id + ' is met by the round trip');
  }
  /* Half a round trip is not a round trip: listening without calling never lights up. */
  const listenOnly = ROUND_TRIP.slice(4);
  const half = clear(level, listenOnly, [{ arabinose: 1 }, {}]);
  assert.ok(!half.met['round-trip'], 'nothing answers a cell that never called');
  /* Nor is answering yourself: that one lights up alone, which the brief forbids. */
  const selfTalk = ['J23119', 'B0034', 'rhlI', 'B0015'].concat(ROUND_TRIP.slice(4));
  const alone = clear(level, selfTalk, [{ arabinose: 1 }]);
  assert.ok(!alone.met['nobody-home'], 'a cell that answers itself glows in an empty flask');
});

test('level 34 is only passed by leaving the other strain its half', () => {
  const level = lessons.LESSONS.find((l) => l.id === 34);
  const { met } = clear(level, SPLIT, [{}]);
  for (const objective of level.objectives) {
    assert.ok(met[objective.id], objective.id + ' is met by the split');
  }
  /* All five in one cell: the ribosomes run out and nothing is bright enough. */
  const greedy = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'].concat(SPLIT);
  const one = engine.simulate(greedy, { chemicals: {} });
  assert.ok(one.squeeze < 0.7, 'five strong genes squeeze the cell');
  const greedyRun = clear(level, greedy, [{}]);
  assert.ok(!greedyRun.met.blue || !greedyRun.met.yellow, 'and at least one colour falls short');
});

test('the second channel reaches the player on the level that needs it', () => {
  for (const id of ['pRhl', 'RhlR', 'rhlI']) {
    assert.ok(lessons.unlockedThrough(33).includes(id), id + ' is in hand by level 33');
    assert.ok(!lessons.unlockedThrough(32).includes(id), id + ' is not in hand before it');
  }
  const level = lessons.LESSONS.find((l) => l.id === 33);
  assert.ok(level.chemicals.includes('C4'), 'and the bottle comes with them');
});
