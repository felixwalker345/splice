/*
 * Tests for chaos events: the engine's events option, and the rules in js/chaos.js.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import chaos from '../js/chaos.js';

const { CONSTANTS } = parts;

const STRONG = ['J23119', 'B0034', 'GFP', 'B0015'];
const LEAN = ['J23106', 'B0034', 'GFP', 'B0015'];
const SUGAR = ['pBAD', 'B0034', 'GFP', 'B0015'];
const TWO = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];

function run(ids, event, chemicals) {
  return engine.simulate(ids, { chemicals: chemicals || {}, events: chaos.simEvents(event) });
}

/* ----------------------------------------------------- the engine's events */

test('a run with no events is exactly the run it always was', () => {
  const a = engine.simulate(STRONG);
  const b = engine.simulate(STRONG, { events: [] });
  assert.deepEqual(b.series.GFP, a.series.GFP);
  assert.equal(Math.round(a.final.GFP), 937);
});

test('an event outside the run changes nothing', () => {
  const a = engine.simulate(STRONG);
  const b = engine.simulate(STRONG, { events: [{ from: 500, to: 600, scale: { kdp: 10 } }] });
  assert.deepEqual(b.series.GFP, a.series.GFP);
});

test('an event leaves the run untouched before it starts', () => {
  const a = engine.simulate(STRONG);
  const b = run(STRONG, chaos.eventById('heat'));
  const before = Math.round(140 / CONSTANTS.dt);
  assert.deepEqual(b.series.GFP.slice(0, before), a.series.GFP.slice(0, before));
  assert.ok(b.series.GFP[before + 50] < a.series.GFP[before + 50]);
});

test('scaling the loss rate settles where the equations say', () => {
  /* With kdp four times as large for the whole run, the steady state is a quarter. */
  const r = engine.simulate(STRONG, { tEnd: 600, events: [{ from: 0, to: 1e9, scale: { kdp: 4 } }] });
  const expected = 941.3 / 4;
  assert.ok(Math.abs(r.final.GFP - expected) / expected < 0.01, String(r.final.GFP));
});

test('an event can pour a chemical in', () => {
  const calm = engine.simulate(SUGAR);
  const fed = engine.simulate(SUGAR, { events: [{ from: 0, to: 1e9, add: { arabinose: 0.5 } }] });
  const dosed = engine.simulate(SUGAR, { chemicals: { arabinose: 0.5 } });
  assert.ok(calm.final.GFP < engine.CONSTANTS.offBelow / 10, 'unfed: ' + calm.final.GFP);
  assert.ok(Math.abs(fed.final.GFP - dosed.final.GFP) < 1e-6);
});

test('overlapping events multiply their scales', () => {
  const c = engine.conditionsAt([
    { from: 0, to: 10, scale: { kdp: 2 } },
    { from: 5, to: 10, scale: { kdp: 3, ktl: 0.5 }, add: { IPTG: 1 } },
  ], 6);
  assert.equal(c.kdp, 6);
  assert.equal(c.ktl, 0.5);
  assert.equal(c.add.IPTG, 1);
  assert.equal(engine.conditionsAt([], 6).kdp, 1);
});

/* ------------------------------------------------------------ the events */

test('there are three events, each with a window inside the run', () => {
  assert.deepEqual(chaos.EVENTS.map((e) => e.id), ['virus', 'heat', 'sugar']);
  for (const e of chaos.EVENTS) {
    assert.ok(e.from > 0 && e.to > e.from && e.to < CONSTANTS.tEnd, e.id);
    assert.ok(e.desc.length > 20);
  }
});

test('the strong answer survives every event, the lean one survives none', () => {
  const calmStrong = engine.simulate(STRONG);
  const calmLean = engine.simulate(LEAN);
  for (const e of chaos.EVENTS) {
    const strong = chaos.judge(calmStrong, run(STRONG, e), CONSTANTS.onAbove);
    const lean = chaos.judge(calmLean, run(LEAN, e), CONSTANTS.onAbove);
    assert.equal(strong.applies, true);
    assert.equal(strong.survived, true, e.id + ' should spare the strong circuit');
    assert.equal(lean.applies, true);
    assert.equal(lean.survived, false, e.id + ' should sink the lean circuit');
    assert.deepEqual(lean.lost, ['GFP']);
  }
});

test('every event leaves a visible dip', () => {
  const calm = engine.simulate(STRONG);
  for (const e of chaos.EVENTS) {
    const verdict = chaos.judge(calm, run(STRONG, e), CONSTANTS.onAbove);
    const low = verdict.levels.GFP.low;
    assert.ok(low > 100 && low < 500, e.id + ' dips to ' + low);
  }
});

test('a dark run has nothing to lose, so chaos does not apply', () => {
  const calm = engine.simulate(SUGAR);
  const verdict = chaos.judge(calm, run(SUGAR, chaos.eventById('sugar')), CONSTANTS.onAbove);
  assert.equal(verdict.applies, false);
  assert.equal(verdict.survived, false);
});

test('a two colour cell has to keep both colours', () => {
  const calm = engine.simulate(TWO);
  assert.deepEqual(chaos.litReporters(calm, CONSTANTS.onAbove), ['GFP', 'RFP']);
  const verdict = chaos.judge(calm, run(TWO, chaos.eventById('virus')), CONSTANTS.onAbove);
  assert.equal(verdict.survived, true);
});

test('blockers are not reporters, so they are never judged', () => {
  const ids = ['pTet', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'TetR', 'B0015'];
  const calm = engine.simulate(ids);
  assert.deepEqual(chaos.litReporters(calm, CONSTANTS.onAbove), []);
});

test('pick spreads over every event', () => {
  assert.equal(chaos.pick(() => 0).id, 'virus');
  assert.equal(chaos.pick(() => 0.5).id, 'heat');
  assert.equal(chaos.pick(() => 0.999).id, 'sugar');
});

test('allSurvived wants every event', () => {
  assert.equal(chaos.allSurvived({ virus: true, heat: true }), false);
  assert.equal(chaos.allSurvived({ virus: true, heat: true, sugar: true }), true);
});
