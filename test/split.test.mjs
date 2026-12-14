/*
 * Split proteins: an AND gate made of protein, and a wire of the cell's own.
 *
 * What these have to prove is that half a protein really is nothing, that the scarcer
 * half sets the whole, and that a starter only your own polymerase can read is dark
 * until that polymerase has been put back together.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import lessons from '../js/lessons.js';
import problems from '../js/problems.js';

const { CONSTANTS, HOST } = parts;

const AND = ['pLac', 'B0034', 'GFPn', 'B0015', 'pBAD', 'B0034', 'GFPc', 'B0015'];
const WIRE = ['pLac', 'B0034', 'T7n', 'B0015', 'pBAD', 'B0034', 'T7c', 'B0015',
  'pT7', 'B0032', 'RFP', 'B0015'];

const at = (ids, chemicals) => engine.simulate(ids, { chemicals: chemicals || {} });

test('half a protein is dark, and both halves together are not', () => {
  const alone = at(['pLac', 'B0034', 'GFPn', 'B0015'], { IPTG: 1 });
  assert.ok((alone.final['GFP-N'] || 0) > 500, 'the half is made: ' + alone.final['GFP-N']);
  assert.ok(!(alone.final.GFP > 1), 'but nothing glows: ' + alone.final.GFP);

  const both = at(AND, { IPTG: 1, arabinose: 1 });
  assert.ok(both.final.GFP > 300, 'both halves: ' + both.final.GFP);
});

test('it is an AND gate: either signal alone leaves it dark', () => {
  const none = at(AND, {});
  const iptg = at(AND, { IPTG: 1 });
  const sugar = at(AND, { arabinose: 1 });
  const both = at(AND, { IPTG: 1, arabinose: 1 });
  for (const [what, r] of [['nothing', none], ['IPTG', iptg], ['sugar', sugar]]) {
    assert.ok(r.final.GFP < CONSTANTS.offBelow, what + ' alone lit it: ' + r.final.GFP);
  }
  assert.ok(both.final.GFP > 10 * Math.max(iptg.final.GFP, sugar.final.GFP));
});

test('the scarcer half sets the whole, at the yield the constants name', () => {
  const run = at(AND, { IPTG: 1, arabinose: 1 });
  const least = Math.min(run.final['GFP-N'], run.final['GFP-C']);
  assert.ok(Math.abs(run.final.GFP - CONSTANTS.splitYield * least) < 1,
    run.final.GFP + ' should be ' + CONSTANTS.splitYield + ' of ' + least);
  /* Weaken one half's landing pad and the whole follows it down, not the other one. */
  const lopsided = ['pLac', 'B0034', 'GFPn', 'B0015', 'pBAD', 'B0031', 'GFPc', 'B0015'];
  const weak = at(lopsided, { IPTG: 1, arabinose: 1 });
  assert.ok(weak.final.GFP < run.final.GFP / 2, weak.final.GFP + ' vs ' + run.final.GFP);
  assert.ok(weak.final['GFP-N'] > weak.final['GFP-C']);
});

test('the whole protein shows in the time course, not only at the end', () => {
  const run = at(AND, { IPTG: 1, arabinose: 1 });
  const line = run.series.GFP;
  assert.equal(line.length, run.time.length);
  assert.equal(line[0], 0);
  assert.ok(line[line.length - 1] > 300);
  /* It only ever rises here: nothing is switching off part way through. */
  for (let i = 1; i < line.length; i++) assert.ok(line[i] >= line[i - 1] - 1e-9);
});

test('one half with nothing making the other is a warning', () => {
  const codes = engine.validate(['pLac', 'B0034', 'GFPn', 'B0015']).warnings.map((w) => w.code);
  assert.deepEqual(codes, ['half-a-protein']);
  assert.equal(engine.validate(AND).warnings.length, 0);
});

test('a starter only your own polymerase reads is dark until it is assembled', () => {
  assert.equal(HOST.regulators.T7pol, 0, 'the host makes none of it');
  const none = at(WIRE, {});
  const half = at(WIRE, { IPTG: 1 });
  const whole = at(WIRE, { IPTG: 1, arabinose: 1 });
  assert.ok(none.final.RFP < 20, 'nothing in: ' + none.final.RFP);
  assert.ok(half.final.RFP < CONSTANTS.onAbove, 'one half: ' + half.final.RFP);
  assert.ok(whole.final.RFP > 400, 'assembled: ' + whole.final.RFP);
  assert.ok(whole.final.T7pol > 300);
});

test('a polymerase of your own reads harder than anything the cell owns', () => {
  const mine = at(WIRE, { IPTG: 1, arabinose: 1 });
  const theirs = at(['J23119', 'B0032', 'RFP', 'B0015'], {});
  assert.ok(mine.final.RFP > theirs.final.RFP, mine.final.RFP + ' vs ' + theirs.final.RFP);
  /* And it is paid for: two long genes and a hard-read stretch cost the cell. */
  assert.ok(mine.load > theirs.load * 3);
});

test('nothing without a split protein in it has moved', () => {
  const plain = at(['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(Math.round(plain.final.GFP), 937);
  assert.equal(plain.final['GFP-N'], undefined);
});

test('level 38 teaches it and the tidiest answer passes', () => {
  const lesson = lessons.LESSONS.find((l) => l.id === 38);
  assert.ok(lesson);
  assert.ok(lessons.CHAPTERS.find((c) => c.id === 6).levels.includes(38));
  for (const id of ['GFPn', 'GFPc', 'T7n', 'T7c', 'pT7']) {
    assert.ok(lesson.unlocks.includes(id), id + ' should be granted by level 38');
  }
  const runs = [{}, { IPTG: 1 }, { arabinose: 1 }, { IPTG: 1, arabinose: 1 }].map((chemicals) => {
    const r = engine.simulate(AND, { chemicals: chemicals });
    r.construct = AND.slice();
    return r;
  });
  const ctx = {
    result: runs[3], runs: runs, construct: AND, validation: engine.validate(AND),
    onAbove: CONSTANTS.onAbove, offBelow: CONSTANTS.offBelow, stars: {},
  };
  for (const objective of lesson.objectives) {
    assert.equal(objective.check(ctx), true, objective.id + ' should pass');
  }
  assert.ok(AND.length <= lesson.par.parts);
});

test('the problem board asks for the private wire, and its own answer solves it', () => {
  const problem = problems.PROBLEMS.find((p) => p.id === 'own-wire');
  assert.ok(problem);
  for (const id of problem.answer) assert.ok(problem.bench.includes(id), id + ' is not on the bench');
  const both = at(problem.answer, { IPTG: 1, arabinose: 1 });
  const none = at(problem.answer, {});
  assert.ok(both.final.RFP > CONSTANTS.onAbove, 'both: ' + both.final.RFP);
  assert.ok(none.final.RFP < CONSTANTS.offBelow, 'none: ' + none.final.RFP);
});

test('every split part names its paper, and says what it is half of', () => {
  for (const id of ['GFPn', 'GFPc', 'T7n', 'T7c']) {
    const part = parts.getPart(id);
    assert.ok(part.half && part.half.of, id + ' should say what it is half of');
    assert.equal(part.reporter, false, id + ' must not glow on its own');
    assert.ok(part.source.length > 20, id + ' should name its source');
  }
  const promoter = parts.getPart('pT7');
  assert.equal(promoter.regulation.kind, 'driven');
  assert.equal(promoter.regulation.by, 'T7pol');
});
