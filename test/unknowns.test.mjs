/*
 * The unknown tubes: that every tube can actually be worked out from a plate, that a
 * right number with a thin plate behind it is refused rather than passed, and that the
 * tube Ode is wrong about is only passed by a player who says so.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const unknowns = require('../js/unknowns.js');
const assay = require('../js/assay.js');
const parts = require('../js/parts.js');

/* A plate that would answer the question, as the reader files it. */
function plate(kind) {
  return kind === 'dose'
    ? { dial: 'chemical', doses: 8, replicates: 3, blanks: 3, negatives: 3, wells: 30, withReference: false }
    : { dial: 'chemical', doses: 1, replicates: 3, blanks: 3, negatives: 3, wells: 12, withReference: true };
}

test('every tube holds a circuit the engine can run and read', () => {
  for (const tube of unknowns.TUBES) {
    const found = assay.reporterOf(tube.hidden);
    assert.ok(found, tube.id + ' has nothing that glows');
    const truth = unknowns.truthOf(tube);
    if (tube.ask === 'dose') {
      assert.equal(truth.kind, 'dose');
    } else {
      assert.ok(truth.strength > 0, tube.id + ' has no strength to report');
    }
  }
});

test('the reward of every tube is a real part that no level hands out', () => {
  for (const tube of unknowns.TUBES) {
    const part = parts.getPart(tube.reward.part);
    assert.ok(part, tube.id + ' rewards a part that does not exist: ' + tube.reward.part);
    assert.ok(!part.unlockedIn, tube.id + ' rewards ' + part.id + ', which a level already grants');
  }
});

test('a tube asking for a dose is a switch, and names its chemical', () => {
  const tube = unknowns.tubeOf('tube-31');
  const truth = unknowns.truthOf(tube);
  assert.equal(truth.inducer, 'IPTG');
  assert.ok(truth.ec50 > 0.05 && truth.ec50 < 1);
  assert.ok(truth.fold > 10);
  assert.equal(truth.colour, 'yellow');
});

test('the screen shows which chemical moves a tube and which do not', () => {
  const rows = unknowns.screen(unknowns.tubeOf('tube-55'));
  assert.equal(rows[0].id, 'aTc');
  assert.ok(rows[0].fold > 5);
  for (const row of rows.slice(1)) assert.ok(!row.fold || row.fold < 2, row.id + ' moved it too');
});

test('a right report off a good plate passes and earns the part', () => {
  const tube = unknowns.tubeOf('tube-31');
  const truth = unknowns.truthOf(tube);
  const marked = unknowns.mark(tube, {
    inducer: 'IPTG', ec50: truth.ec50 * 1.2, fold: truth.fold * 0.8,
  }, truth, plate('dose'));
  assert.equal(marked.passed, true, JSON.stringify(marked.marks));
  assert.equal(marked.reward.part, 'YFP');
});

test('the right number off a plate with no controls is refused, not passed', () => {
  const tube = unknowns.tubeOf('tube-31');
  const truth = unknowns.truthOf(tube);
  const thin = { dial: 'chemical', doses: 8, replicates: 1, blanks: 0, negatives: 0, wells: 8 };
  const marked = unknowns.mark(tube, { inducer: 'IPTG', ec50: truth.ec50, fold: truth.fold }, truth, thin);
  assert.equal(marked.passed, false);
  assert.equal(marked.refused, true);
  assert.equal(marked.got, marked.of, 'the numbers themselves were right');
  const codes = marked.evidence.faults.map((f) => f.code);
  assert.ok(codes.includes('no-blank') && codes.includes('no-negative') && codes.includes('thin'));
});

test('with no plate read at all there is nothing to refuse or accept', () => {
  const tube = unknowns.tubeOf('tube-104');
  const marked = unknowns.mark(tube, { strength: 72 }, unknowns.truthOf(tube), null);
  assert.equal(marked.passed, false);
  assert.equal(marked.evidence.faults[0].code, 'no-plate');
});

test('a strength has to come off the same plate as the reference', () => {
  const tube = unknowns.tubeOf('tube-104');
  const truth = unknowns.truthOf(tube);
  const alone = Object.assign(plate('strength'), { withReference: false });
  const marked = unknowns.mark(tube, { strength: truth.strength }, truth, alone);
  assert.ok(marked.evidence.faults.some((f) => f.code === 'no-reference'));
});

test('a dose out by a factor of five fails while the chemical still passes', () => {
  const tube = unknowns.tubeOf('tube-55');
  const truth = unknowns.truthOf(tube);
  const marked = unknowns.mark(tube, {
    inducer: 'aTc', ec50: truth.ec50 * 5, fold: truth.fold,
  }, truth, plate('dose'));
  const byId = Object.fromEntries(marked.marks.map((m) => [m.id, m]));
  assert.equal(byId.inducer.ok, true);
  assert.equal(byId.ec50.ok, false);
  assert.ok(byId.ec50.note.includes('5'));
  assert.equal(marked.passed, false);
});

test('the tube Ode calls a switch is not one, and only saying so passes', () => {
  const tube = unknowns.tubeOf('tube-00');
  const truth = unknowns.truthOf(tube);
  assert.equal(truth.flat, true);
  const wrong = unknowns.mark(tube, { inducer: 'IPTG', ec50: 0.2 }, truth, plate('dose'));
  assert.equal(wrong.passed, false);
  const right = unknowns.mark(tube, { flat: true }, truth, plate('dose'));
  assert.equal(right.passed, true);
});

test('Mirren is wrong about the dead one: it is weak, not dead', () => {
  const truth = unknowns.truthOf(unknowns.tubeOf('tube-113'));
  assert.ok(truth.strength > 0, 'a dead promoter would make nothing at all');
  assert.ok(truth.strength < 10, 'and it is very weak indeed');
});

test('tubes are handed over in order, as levels are passed', () => {
  assert.equal(unknowns.openTubes(0).length, 0);
  assert.equal(unknowns.openTubes(6).length, 1);
  assert.ok(unknowns.openTubes(99).length === unknowns.TUBES.length);
  let last = 0;
  for (const tube of unknowns.TUBES) {
    assert.ok(tube.after >= last, 'tubes come out of order at ' + tube.id);
    last = tube.after;
  }
});

test('a passed tube writes a short page of its own numbers', () => {
  const tube = unknowns.tubeOf('tube-31');
  const page = unknowns.page(tube, unknowns.truthOf(tube), plate('dose'));
  assert.equal(page.part, 'YFP');
  assert.ok(page.lines.length >= 2);
  for (const line of page.lines) assert.ok(line.split(/\s+/).length <= 12, line);
});

test('nothing here touches a window or a document', () => {
  const src = require('node:fs').readFileSync(new URL('../js/unknowns.js', import.meta.url), 'utf8');
  assert.ok(!/\bdocument\./.test(src));
  assert.ok(!/\bwindow\./.test(src));
});
