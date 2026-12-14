/*
 * The assay plate (js/assay.js): laying out a sweep, reading the wells back, and
 * fitting the curve. The fits are checked against the engine itself, so a change to
 * the model that moves a real EC50 shows up here rather than in a screenshot.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const assay = require('../js/assay.js');

const SWITCH = ['pLac', 'B0034', 'GFP', 'B0015'];
const ALWAYS = ['J23119', 'B0034', 'GFP', 'B0015'];

/* Run a planned plate against the model and hand back the readings, well by well. */
function runPlate(sheet, construct, extra) {
  const kinds = construct.map(function (id) { return parts.getPart(id).type; });
  const maps = assay.wobble(kinds, { count: sheet.replicates, noise: 0.18, seed: 7 });
  return sheet.wells.map(function (well) {
    const options = Object.assign({ chemicals: {}, environment: {} }, extra || {});
    options.chemicals = Object.assign({}, options.chemicals);
    options.environment = Object.assign({}, options.environment);
    if (sheet.as === 'chemical') options.chemicals[sheet.chemical] = well.dose;
    else if (sheet.as === 'environment') options.environment[sheet.variable] = well.dose;
    else options.copies = well.dose;
    options.mutations = maps[well.replicate];
    return engine.simulate(construct, options).final.GFP;
  });
}

test('a dose sweep lays out a nothing-added well and then climbs in logs', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3 });
  assert.equal(sheet.doses[0], 0, 'the first well has nothing added');
  assert.equal(sheet.doses.length, 6);
  assert.equal(sheet.doses[sheet.doses.length - 1], 2, 'the last well is the top dose');
  /* Each step up is the same multiple, which is what spacing in logs means. */
  const steps = [];
  for (let i = 2; i < sheet.doses.length; i++) steps.push(sheet.doses[i] / sheet.doses[i - 1]);
  for (const step of steps) assert.ok(Math.abs(step - steps[0]) < 0.05, 'even in logs, got ' + step);
  assert.equal(sheet.wells.length, 18, 'six doses by three repeats');
  assert.equal(sheet.wells.filter(function (w) { return w.control === 'nothing-added'; }).length, 3);
});

test('a plate never runs more wells than a plate has', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', points: 8, replicates: 4 });
  assert.ok(sheet.wells.length <= assay.WELLS, 'got ' + sheet.wells.length);
});

test('repeats of one dose land apart, and the first repeat is the textbook cell', () => {
  const kinds = SWITCH.map(function (id) { return parts.getPart(id).type; });
  const maps = assay.wobble(kinds, { count: 3, noise: 0.2, seed: 3 });
  for (const key of Object.keys(maps[0])) assert.equal(maps[0][key], 1, 'no wobble on the first');
  const second = Object.keys(maps[1]).map(function (k) { return maps[1][k]; });
  assert.ok(second.some(function (v) { return Math.abs(v - 1) > 0.02; }), 'the second wobbles');
  /* The terminator is not a thing that wobbles, so it carries no factor. */
  assert.equal(maps[1][3], undefined, 'the stopper is left alone');
  const again = assay.wobble(kinds, { count: 3, noise: 0.2, seed: 3 });
  assert.deepEqual(again[1], maps[1], 'the same seed gives the same plate');
});

test('summarising gives one point per dose, with the spread of its repeats', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 5, replicates: 3 });
  const points = assay.summarise(sheet, runPlate(sheet, SWITCH));
  assert.equal(points.length, 5);
  for (const point of points) assert.equal(point.n, 3, 'three readings behind each point');
  const top = points[points.length - 1];
  assert.ok(top.sd > 0, 'repeats of one dose are not identical');
  assert.ok(top.sem < top.sd, 'the error of the mean is smaller than the spread');
});

test('a real IPTG sweep fits a Hill curve, with the half-way dose inside the plate', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3 });
  const points = assay.summarise(sheet, runPlate(sheet, SWITCH));
  const fit = assay.fit(sheet, points);
  assert.equal(fit.kind, 'hill');
  assert.ok(fit.ok, 'the wells sit on a curve, r2 ' + fit.r2);
  assert.ok(fit.inside, 'the half-way dose is one the plate actually ran');
  assert.ok(fit.ec50 > 0.05 && fit.ec50 < 1, 'EC50 near the switch Ki, got ' + fit.ec50);
  assert.ok(fit.top > fit.bottom * 5, 'the switch turns on, ' + fit.bottom + ' to ' + fit.top);
  assert.ok(fit.n >= 1, 'a two-site blocker makes a sharp switch, n ' + fit.n);
  assert.ok(assay.describe(fit, 'mM').split(' ').length <= 12, 'twelve words at most');
});

test('a weaker landing pad lowers the ceiling but not the half-way dose', () => {
  /* EC50 belongs to the switch — the promoter and what pulls its blocker off. How loud
     it gets belongs to the landing pad. A plate should be able to tell those apart. */
  const plan = function () {
    return assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 2 });
  };
  const loud = plan();
  const quiet = plan();
  const loudFit = assay.fit(loud, assay.summarise(loud, runPlate(loud, SWITCH)));
  const quietFit = assay.fit(quiet, assay.summarise(quiet, runPlate(quiet, ['pLac', 'B0032', 'GFP', 'B0015'])));
  assert.ok(quietFit.ok, 'the quiet plate fits too, r2 ' + quietFit.r2);
  assert.ok(quietFit.top < loudFit.top * 0.7, 'a weaker pad has a lower ceiling');
  const apart = Math.abs(Math.log10(quietFit.ec50) - Math.log10(loudFit.ec50));
  assert.ok(apart < 0.35, 'the half-way dose barely moves: ' + loudFit.ec50 + ' vs ' + quietFit.ec50);
});

test('a plate with nothing to switch does not report a switch', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 2 });
  const fit = assay.fit(sheet, assay.summarise(sheet, runPlate(sheet, ALWAYS)));
  assert.equal(fit.ok, false, 'a promoter that ignores IPTG has no curve to fit');
});

test('a warmth sweep reports where the cell did best, and says when that is the edge', () => {
  const sheet = assay.plan({ variable: 'temperature', points: 7, replicates: 2 });
  const points = assay.summarise(sheet, runPlate(sheet, ALWAYS));
  const fit = assay.fit(sheet, points);
  assert.equal(fit.kind, 'peak');
  assert.ok(fit.ok);
  /* A plain glow is brightest where the cells divide slowest, which is the cold end. */
  assert.equal(fit.at, sheet.doses[0], 'brightest in the cold, got ' + fit.at);
  assert.equal(fit.edge, true, 'and that is the edge of the sweep');
  assert.match(assay.describe(fit, '°C'), /no peak inside/);
});

test('a heat-sensing circuit does have a peak inside the sweep', () => {
  const sheet = assay.plan({ variable: 'temperature', from: 30, to: 44, points: 8, replicates: 2 });
  const hot = ['pHeat', 'B0034', 'GFP', 'B0015'];
  const fit = assay.fit(sheet, assay.summarise(sheet, runPlate(sheet, hot)));
  assert.ok(fit.at > 30, 'a heat switch is brightest when warm, got ' + fit.at);
});

test('a copy-number sweep sees the line bend once the load bites', () => {
  const sheet = assay.plan({ variable: 'copies', points: 6, replicates: 2 });
  const fit = assay.fit(sheet, assay.summarise(sheet, runPlate(sheet, ALWAYS)));
  assert.equal(fit.kind, 'line');
  assert.ok(fit.bends, 'twice the copies is not twice the glow');
  assert.ok(fit.lateRise < fit.firstRise, 'the second half gains less than the first');
  assert.match(assay.describe(fit), /flattens/);
});

test('the controls a plate is missing are named, not silently allowed', () => {
  const lone = assay.plan({ variable: 'dose', chemical: 'IPTG', points: 4, replicates: 1 });
  const checks = assay.controls(lone);
  assert.equal(checks.ok, false);
  assert.ok(checks.notes.includes('no-replicates'), checks.notes.join(','));
  /* A sweep with no blank and no negative control draws a curve, and the curve cannot
     carry a claim: both are named. */
  const uncorrected = assay.plan({ variable: 'dose', chemical: 'IPTG', points: 6, replicates: 3 });
  assert.deepEqual(assay.controls(uncorrected).notes, ['no-blank', 'no-negative']);
  assert.equal(assay.controls(uncorrected).claimable, false);
  const good = assay.plan({
    variable: 'dose', chemical: 'IPTG', points: 6, replicates: 3, blanks: 2, negatives: 2,
  });
  assert.equal(assay.controls(good).ok, true);
  assert.equal(assay.controls(good).claimable, true);
});

test('two doses are only told apart when the gap beats the wobble', () => {
  const sheet = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3 });
  const points = assay.summarise(sheet, runPlate(sheet, SWITCH));
  const blank = points[0];
  const top = points[points.length - 1];
  assert.equal(assay.differ(blank, top).told, true, 'on beats off');
  assert.equal(assay.differ(blank, blank).told, false, 'a well cannot differ from itself');
  const single = assay.plan({ variable: 'dose', chemical: 'IPTG', to: 2, points: 5, replicates: 1 });
  const alone = assay.summarise(single, runPlate(single, SWITCH));
  assert.equal(assay.differ(alone[0], alone[4]).why, 'no-replicates');
});

test('the plate module stays pure', () => {
  const source = require('node:fs').readFileSync(new URL('../js/assay.js', import.meta.url), 'utf8');
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\bdocument\b/.test(code), 'no page in a pure module');
  assert.ok(!/\brequire\(|\bsimulate\(/.test(code), 'it is handed readings, it does not run the model');
});

/* ------------------------------------------------------------- the controls

   What a blank and a negative control are for, and what a plate without them gets
   wrong. These run the plate through the reader as the bench does, instrument scatter
   and all, rather than handing the fit the model's own numbers. */

/* The same plate as runPlate, but read through the instrument: cells' own glow, dark
   count and gain error on every well, and no cells at all in a blank. */
function readPlate(sheet, construct, options) {
  const opts = options || {};
  const kinds = construct.map(function (id) { return parts.getPart(id).type; });
  const maps = assay.wobble(kinds, { count: sheet.replicates, noise: 0.18, seed: 7 });
  let seed = opts.seed === undefined ? 5 : opts.seed;
  const next = function () {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return sheet.wells.map(function (well) {
    if (well.control === 'blank') return assay.readWell(0, next, false);
    const ids = well.control === 'negative' ? opts.negative : construct;
    const run = { chemicals: {}, environment: {}, mutations: maps[well.replicate] };
    const dose = well.control === 'negative' ? sheet.doses[sheet.doses.length - 1] : well.dose;
    if (sheet.as === 'chemical') run.chemicals[sheet.chemical] = dose;
    else if (sheet.as === 'environment') run.environment[sheet.variable] = dose;
    else run.copies = dose;
    const made = ids && ids.length ? engine.simulate(ids, run).final.GFP || 0 : 0;
    return assay.readWell(made, next, true);
  });
}

const PROMOTERLESS = ['pLac', 'B0034', 'B0015'];

test('a blank well reads the instrument and a negative reads the cells', () => {
  const sheet = assay.plan({
    variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3, blanks: 3, negatives: 3,
  });
  const readings = readPlate(sheet, SWITCH, { negative: PROMOTERLESS });
  const blanks = sheet.wells.filter((w) => w.control === 'blank').map((w) => readings[w.index]);
  const negatives = sheet.wells.filter((w) => w.control === 'negative').map((w) => readings[w.index]);
  assert.ok(Math.min(...blanks) > 1, 'a reader is never truly dark');
  assert.ok(Math.max(...blanks) < Math.min(...negatives), 'cells glow more than empty medium');
  /* And no two repeats of one well read the same, which is why repeats exist. */
  assert.equal(new Set(blanks.map((v) => Math.round(v))).size > 1, true);
});

test('the controls are taken off the samples, and say so', () => {
  const sheet = assay.plan({
    variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3, blanks: 3, negatives: 3,
  });
  const points = assay.summarise(sheet, readPlate(sheet, SWITCH, { negative: PROMOTERLESS }));
  assert.equal(points.corrected, true);
  assert.ok(points.blank > 10 && points.blank < 30, 'the instrument, roughly its dark count');
  assert.ok(points.autoGlow > 10, 'the cells, with no reporter in them');
  /* Nothing added should come out near the circuit's real leak, not near 60 AU. */
  const truth = engine.simulate(SWITCH, { chemicals: { IPTG: 0 } }).final.GFP;
  assert.ok(Math.abs(points[0].mean - truth) < 15, points[0].mean + ' against ' + truth);
});

test('without the controls the floor is wrong, and the fold change with it', () => {
  const spec = { variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3 };
  const bare = assay.plan(spec);
  const full = assay.plan(Object.assign({ blanks: 3, negatives: 3 }, spec));
  const bareFold = assay.foldOf(assay.summarise(bare, readPlate(bare, SWITCH)));
  const fullFold = assay.foldOf(assay.summarise(full, readPlate(full, SWITCH, { negative: PROMOTERLESS })));
  const truth = engine.simulate(SWITCH, { chemicals: { IPTG: 2 } }).final.GFP
    / engine.simulate(SWITCH, { chemicals: { IPTG: 0 } }).final.GFP;
  assert.ok(fullFold > truth / 2 && fullFold < truth * 2, 'corrected: ' + fullFold + ' against ' + truth);
  assert.ok(bareFold < truth / 2, 'uncorrected should read far too low: ' + bareFold);
});

test('fold change comes off the plate, not off the fitted floor', () => {
  const points = [{ dose: 0, mean: 20 }, { dose: 1, mean: 200 }, { dose: 2, mean: 400 }];
  assert.equal(assay.foldOf(points), 20);
  assert.equal(assay.foldOf([{ dose: 0, mean: 0.2 }, { dose: 1, mean: 50 }]), null, 'nothing to divide by');
});

test('single cells make a histogram the average hides', () => {
  const spread = engine.spread(SWITCH, { chemicals: { IPTG: 0.25 } }, { count: 150, noise: 0.5, seed: 4 });
  const hist = assay.histogram(spread.cells.map((c) => c.final.GFP));
  assert.equal(hist.n, 150);
  assert.equal(hist.bins.reduce((n, b) => n + b.count, 0), 150, 'every cell lands in a bin');
  assert.ok(hist.cv > 0.1, 'cells differ');
  assert.ok(hist.highest > hist.lowest);
  assert.equal(assay.histogram([]), null);
});

test('closeness is judged in times out, not in units', () => {
  assert.ok(assay.closeTo(0.26, 0.25).closeness > 0.9);
  assert.ok(assay.closeTo(0.5, 0.25).closeness > 0.4);
  assert.equal(assay.closeTo(4, 0.25).closeness, 0);
  assert.equal(assay.closeTo(0, 0.25).closeness, 0);
  assert.equal(assay.closeTo(0.5, 0.25).factor, 2);
});

test('a flat plate is reported flat, not fitted as a switch', () => {
  const sheet = assay.plan({
    variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3, blanks: 2, negatives: 2,
  });
  const points = assay.summarise(sheet, readPlate(sheet, ALWAYS, { negative: ['J23119', 'B0034', 'B0015'] }));
  const fit = assay.fit(sheet, points);
  assert.equal(fit.turned, false, 'a promoter that ignores IPTG has no curve');
  assert.equal(fit.ok, false);
  assert.match(assay.describe(fit, 'mM'), /Flat/);
  /* And a real switch still turns. */
  const real = assay.plan({
    variable: 'dose', chemical: 'IPTG', to: 2, points: 6, replicates: 3, blanks: 2, negatives: 2,
  });
  const curve = assay.fit(real, assay.summarise(real, readPlate(real, SWITCH, { negative: PROMOTERLESS })));
  assert.equal(curve.turned, true);
});
