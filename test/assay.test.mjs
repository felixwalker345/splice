/*
 * The plate reader: that a plate without controls is refused, that repeats give error
 * bars, that the fit finds the dose the model was built with, and that a flat plate is
 * reported as flat rather than fitted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const assay = require('../js/assay.js');
const engine = require('../js/engine.js');

const SWITCH = ['pLac', 'B0034', 'GFP', 'B0015'];
const ALWAYS = ['J23106', 'B0034', 'GFP', 'B0015'];
const LADDER = [0, 0.03, 0.06, 0.12, 0.25, 0.5, 1, 2];

function good(construct = SWITCH, values = LADDER) {
  return assay.plan({
    construct, vary: { kind: 'chemical', id: 'IPTG', values },
    replicates: 3, blanks: 3, negatives: 3,
  });
}

test('a plate with no controls and no repeats is refused, and says why', () => {
  const thin = assay.plan({
    construct: SWITCH, vary: { kind: 'chemical', id: 'IPTG', values: [0, 1] },
    replicates: 1, blanks: 0, negatives: 0,
  });
  assert.equal(thin.ok, false);
  const codes = thin.errors.map((e) => e.code);
  for (const code of ['too-few-doses', 'no-replicates', 'no-blank', 'no-negative']) {
    assert.ok(codes.includes(code), 'missing ' + code);
  }
  /* Every refusal is a sentence a player can act on, inside the word budget. */
  for (const err of thin.errors) assert.ok(err.text.split(/\s+/).length <= 12, err.text);
});

test('a good plate lays out, and fits on the plate', () => {
  const design = good();
  assert.deepEqual(design.errors, []);
  assert.equal(design.ok, true);
  assert.equal(design.wells.length, LADDER.length * 3 + 6);
  assert.ok(design.wells.length <= assay.WELLS);
  assert.equal(design.reporter, 'GFP');
  /* The negative control is the same circuit with the reporter gene out of it. */
  assert.deepEqual(design.negative, ['pLac', 'B0034', 'B0015']);
});

test('more wells than a plate holds is refused', () => {
  const big = assay.plan({
    construct: SWITCH,
    vary: { kind: 'chemical', id: 'IPTG', values: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2] },
    replicates: 8, blanks: 4, negatives: 4,
  });
  assert.ok(big.errors.some((e) => e.code === 'plate-full' || e.code === 'column-full'));
});

test('two wells of the same dose do not read the same', () => {
  const reading = assay.read(good(), { seed: 3 });
  const top = reading.wells.filter((w) => w.kind === 'sample' && w.dose === 2).map((w) => w.value);
  assert.equal(top.length, 3);
  assert.ok(new Set(top.map((v) => Math.round(v))).size > 1, 'repeats are copies: ' + top);
  /* And the same seed gives the same plate, or the experiment cannot be repeated. */
  const again = assay.read(good(), { seed: 3 });
  assert.deepEqual(again.wells.map((w) => w.value), reading.wells.map((w) => w.value));
});

test('a blank well reads the instrument, not the cells', () => {
  const reading = assay.read(good(), { seed: 5 });
  const blanks = reading.wells.filter((w) => w.kind === 'blank').map((w) => w.value);
  const negatives = reading.wells.filter((w) => w.kind === 'negative').map((w) => w.value);
  assert.ok(assay.mean(blanks) < assay.mean(negatives), 'a blank should be darker than cells');
  assert.ok(assay.mean(blanks) > 1, 'a reader is never truly dark');
});

test('each dose comes out with a spread and an error on the mean', () => {
  const summary = assay.summarise(assay.read(good(), { seed: 7 }));
  assert.equal(summary.points.length, LADDER.length);
  for (const point of summary.points) {
    assert.equal(point.n, 3);
    assert.ok(point.sd > 0);
    assert.ok(point.sem < point.sd, 'the error on a mean is smaller than the spread');
  }
  /* The blank is taken off the samples, and the cells' own light is reported apart. */
  assert.ok(summary.blank > 1);
  assert.ok(summary.negative > 1);
});

test('the fit finds the dose the model switches at, and the fold change', () => {
  const summary = assay.summarise(assay.read(good(), { seed: 11 }));
  const fit = assay.fit(summary.points);
  assert.ok(fit.turned, 'a switch should turn');
  /* The engine's own half point, from a dense noiseless run of the same circuit. */
  const dense = [];
  for (let i = 0; i <= 18; i += 1) {
    const dose = (2 * i) / 18;
    dense.push({ dose, mean: engine.simulate(SWITCH, { chemicals: { IPTG: dose }, tEnd: 240 }).final.GFP, n: 1 });
  }
  const truth = assay.fit(dense);
  const factor = fit.ec50 > truth.ec50 ? fit.ec50 / truth.ec50 : truth.ec50 / fit.ec50;
  assert.ok(factor < 1.6, 'read ' + fit.ec50 + ' against ' + truth.ec50);
  assert.ok(fit.fold > 10, 'a switch with this little leak moves a long way');
  assert.ok(fit.r2 > 0.9);
});

test('a circuit that answers to nothing is reported flat, not fitted', () => {
  const summary = assay.summarise(assay.read(good(ALWAYS), { seed: 13 }));
  const fit = assay.fit(summary.points);
  assert.equal(fit.turned, false);
});

test('the plate can vary the world and the copy number, not only a chemical', () => {
  const heat = assay.plan({
    construct: ['pHeat', 'B0034', 'GFP', 'B0015'],
    vary: { kind: 'environment', id: 'temperature', values: [25, 30, 33, 37, 40, 42] },
    replicates: 3, blanks: 2, negatives: 2,
  });
  assert.equal(heat.ok, true);
  const summary = assay.summarise(assay.read(heat, { seed: 2 }));
  const cold = summary.points[0].mean;
  const hot = summary.points[summary.points.length - 1].mean;
  assert.ok(hot > cold * 4, 'a heat promoter should answer the incubator');

  const rings = assay.plan({
    construct: SWITCH, vary: { kind: 'copies', id: 'copies', values: [1, 2, 4, 8, 16] },
    replicates: 2, blanks: 2, negatives: 2,
  });
  assert.equal(rings.ok, true);
});

test('single cells make a histogram the average hides', () => {
  const spread = engine.spread(SWITCH, { chemicals: { IPTG: 0.25 } }, { count: 150, noise: 0.5, seed: 4 });
  const hist = assay.histogram(spread.cells.map((c) => c.final.GFP));
  assert.equal(hist.n, 150);
  assert.ok(hist.cv > 0.1, 'cells differ');
  assert.ok(hist.bins.reduce((n, b) => n + b.count, 0) === 150, 'every cell lands in a bin');
  assert.ok(hist.highest > hist.lowest);
});

test('a time course is read at the times asked for, scatter and all', () => {
  const run = engine.simulate(SWITCH, { chemicals: { IPTG: 1 }, tEnd: 300 });
  const course = assay.timeCourse(run, 'GFP', { every: 20, seed: 1 });
  assert.equal(course.points.length, 16);
  assert.equal(course.points[0].t, 0);
  assert.equal(course.points[course.points.length - 1].t, 300);
  const rise = course.points[course.points.length - 1].value - course.points[0].value;
  assert.ok(rise > 100);
});

test('closeness is judged on how many times out, not how far', () => {
  assert.ok(assay.closeTo(0.26, 0.25).closeness > 0.9);
  assert.ok(assay.closeTo(0.5, 0.25).closeness > 0.4);
  assert.ok(assay.closeTo(4, 0.25).closeness === 0);
  assert.equal(assay.closeTo(0, 0.25).closeness, 0);
});

test('nothing here touches a window or a document', () => {
  const src = require('node:fs').readFileSync(new URL('../js/assay.js', import.meta.url), 'utf8');
  assert.ok(!/\bdocument\./.test(src));
  assert.ok(!/\bwindow\./.test(src));
  assert.ok(!/globalThis\.(document|window)/.test(src));
});
