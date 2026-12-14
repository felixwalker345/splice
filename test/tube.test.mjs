/* The tube: the same build run cell-free (engine options.tube). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const problems = require('../js/problems.js');

const GFP = ['J23119', 'B0034', 'GFP', 'B0015'];
const TAGGED = ['J23119', 'B0034', 'GFP', 'ASV', 'B0015'];
const endOf = (run) => run.final.GFP || 0;
const peakOf = (run) => run.series.GFP.reduce((a, b) => (b > a ? b : a), 0);

test('a run says whether it was in a tube, and an ordinary run is not', () => {
  assert.equal(engine.simulate(GFP, {}).tube, false);
  assert.equal(engine.simulate(GFP, { tube: true }).tube, true);
});

test('nothing divides in a tube, so protein piles up instead of settling', () => {
  const cell = engine.simulate(GFP, {});
  const tube = engine.simulate(GFP, { tube: true });
  assert.ok(endOf(tube) > endOf(cell) * 2, 'the tube should end far higher');
  assert.equal(tube.growth, 0, 'nothing is growing in a tube');
});

test('the fuel runs out: making stops, and a tagged protein is not replaced', () => {
  const tube = engine.simulate(TAGGED, { tube: true });
  assert.ok(peakOf(tube) > 400, 'it got going first');
  assert.ok(endOf(tube) < peakOf(tube) * 0.2, 'and was gone by the end');
  const cell = engine.simulate(TAGGED, {});
  assert.ok(endOf(cell) > 300, 'the same build holds steady in a cell');
});

test('reading stops before making does', () => {
  const tube = engine.simulate(GFP, { tube: true, trace: true });
  const mrna = tube.mrna[0];
  const half = Math.floor(mrna.length / 2);
  assert.ok(mrna[half] < mrna[Math.floor(half / 2)], 'mRNA is falling by halfway');
  assert.ok(tube.series.GFP[half] < tube.series.GFP[mrna.length - 1], 'protein is still climbing');
});

test('a tube leaves no mark on the events the player was shown', () => {
  const wash = [{ from: 120, to: 1000, set: { IPTG: 0 } }];
  const tube = engine.simulate(GFP, { tube: true, events: wash.slice() });
  assert.equal(tube.events.length, 1, 'only the wash is reported');
  assert.equal(tube.events[0].from, 120);
});

test('an ordinary run is exactly the run it always was', () => {
  const before = engine.simulate(GFP, {});
  const after = engine.simulate(GFP, { tube: false });
  assert.equal(endOf(before), endOf(after));
});

for (const id of ['tube-fast', 'tube-not-a-cell']) {
  test(id + ': its answer passes, and the obvious build does not', () => {
    const problem = problems.problemById(id);
    assert.ok(problem.goals.some((g) => g.in === 'tube'), 'it asks for a tube run');
    assert.equal(problems.judge(problem, problem.answer).solved, true);
    assert.equal(problems.judge(problem, GFP).solved, false);
  });
}

test('a goal says nothing about where, so it cannot be answered in a tube', () => {
  const goal = { kind: 'reading', id: 'x', colour: 'green', want: 'on' };
  assert.equal(problems.inConditions(engine.simulate(GFP, {}), goal), true);
  assert.equal(problems.inConditions(engine.simulate(GFP, { tube: true }), goal), false);
});
