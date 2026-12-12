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
