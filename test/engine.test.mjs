/*
 * Tests for the Splice model. Run with:  node --test
 *
 * No dependencies: the built in node:test runner and node:assert only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import engineModule from '../js/engine.js';
import partsModule from '../js/parts.js';

const engine = engineModule;
const parts = partsModule;
const { CONSTANTS } = parts;

const here = dirname(fileURLToPath(import.meta.url));

/* The circuit from the brief: always-on strong, strong start, green glow, strong stop. */
const GLOW = ['J23119', 'B0034', 'GFP', 'B0015'];
const SWITCHED = ['pLac', 'B0034', 'GFP', 'B0015'];

function relative(actual, expected) {
  return Math.abs(actual - expected) / Math.abs(expected);
}

/* ------------------------------------------------------------ separation */

test('the model file touches no browser globals', () => {
  const raw = readFileSync(join(here, '..', 'js', 'engine.js'), 'utf8');
  /* Strip comments, so the rule is about the code rather than the prose about it. */
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false, 'engine.js must not use document');
  assert.equal(/\bwindow\b/.test(source), false, 'engine.js must not use window');
  /* Its only dependency is the parts library. */
  const requires = source.match(/require\((['"])(.*?)\1\)/g) || [];
  assert.deepEqual(requires, ["require('./parts.js')"]);
});

/* -------------------------------------------------------------- parsing */

test('a promoter starts a unit, which collects start and gene pairs', () => {
  const tree = engine.parse(GLOW);
  assert.equal(tree.units.length, 1);
  const unit = tree.units[0];
  assert.equal(unit.promoter.id, 'J23119');
  assert.equal(unit.genes.length, 1);
  assert.equal(unit.genes[0].protein, 'GFP');
  assert.equal(unit.genes[0].strength, 1.0);
  assert.equal(unit.terminator.id, 'B0015');
  assert.equal(tree.orphans.length, 0);
});

test('a stopper ends a unit and the next promoter starts another', () => {
  const tree = engine.parse([
    'J23119', 'B0034', 'GFP', 'B0015',
    'J23106', 'B0031', 'RFP', 'B0015',
  ]);
  assert.equal(tree.units.length, 2);
  assert.equal(tree.units[1].promoter.id, 'J23106');
  assert.equal(tree.units[1].genes[0].protein, 'RFP');
  assert.equal(tree.units[1].genes[0].strength, 0.07);
});

test('a promoter with no stopper still closes when the next promoter arrives', () => {
  const tree = engine.parse(['J23119', 'B0034', 'GFP', 'J23106', 'B0034', 'RFP']);
  assert.equal(tree.units.length, 2);
  assert.equal(tree.units[0].terminator, null);
  assert.equal(tree.units[0].genes.length, 1);
});

test('blocks before the first promoter belong to no unit', () => {
  const tree = engine.parse(['B0034', 'GFP', 'J23119', 'B0034', 'GFP', 'B0015']);
  assert.deepEqual(tree.orphans.map((b) => b.id), ['B0034', 'GFP']);
  assert.equal(tree.units.length, 1);
  assert.equal(tree.units[0].genes.length, 1);
});

test('two genes in one unit each need their own start block', () => {
  const tree = engine.parse(['J23119', 'B0034', 'GFP', 'RFP', 'B0015']);
  const unit = tree.units[0];
  assert.equal(unit.genes.length, 1);
  assert.deepEqual(unit.genesWithoutRbs.map((b) => b.id), ['RFP']);
});

/* ------------------------------------------------------ host background */

test('the host supplies LacI but no TetR', () => {
  const levels = engine.blockerLevels({});
  assert.equal(levels.LacI, 1.0);
  assert.equal(levels.TetR, 0.0);
});

test('an aTc switch sits fully on, because the host makes no TetR', () => {
  const pTet = parts.getPart('pTet');
  const reg = engine.regulation(pTet, {}, engine.blockerLevels({}));
  assert.equal(reg, 1);
});

test('a blocker the circuit makes itself adds to the host background', () => {
  const levels = engine.blockerLevels({ TetR: 500 });
  assert.equal(levels.TetR, 500);
  const reg = engine.regulation(parts.getPart('pTet'), {}, levels);
  assert.ok(reg < 1e-5, 'expressing TetR should shut an aTc switch, got ' + reg);
});

/* ------------------------------------------------------- the test values
 *
 * The figures quoted in the brief are steady states: the value the equations settle
 * to, given by Pmax / kdm for mRNA and ktl * rbs * m / kdp for protein. A 240 minute
 * run does not quite reach them, because protein is lost by dilution with a time
 * constant of 1 / kdp, which is 43.3 minutes, and 240 minutes is only 5.5 of those.
 * The run therefore lands about 0.39 percent short. Both facts are asserted below:
 * the steady state matches the brief exactly, and the run matches the steady state
 * to well inside the one percent the brief allows.
 */

test('always-on strong, strong start, green glow: mRNA steady state is 4.35 AU', () => {
  const exact = engine.analyticSteadyState(GLOW);
  assert.ok(Math.abs(exact.mrna[0] - 4.35) < 0.01, 'expected 4.35 AU, got ' + exact.mrna[0]);
  /* Which is Pmax / kdm. */
  assert.ok(relative(exact.mrna[0], 1.0 / CONSTANTS.kdm) < 1e-12);

  /* mRNA turns over in 4.3 minutes, so the run does reach this. */
  const run = engine.simulate(GLOW);
  assert.ok(Math.abs(run.finalMrna[0] - 4.35) < 0.01);
});

test('always-on strong, strong start, green glow: GFP steady state is 941 AU', () => {
  const exact = engine.analyticSteadyState(GLOW);
  assert.ok(Math.abs(exact.final.GFP - 941) < 1, 'expected 941 AU, got ' + exact.final.GFP);
  /* Which is ktl * rbs * m / kdp. */
  assert.ok(
    relative(exact.final.GFP, (CONSTANTS.ktl * 1.0 * (1.0 / CONSTANTS.kdm)) / CONSTANTS.kdp) < 1e-12
  );

  const run = engine.simulate(GLOW);
  assert.ok(relative(run.final.GFP, exact.final.GFP) < 0.01);
  assert.equal(run.state.GFP, 'on');
});

test('an IPTG switch with no IPTG has a regulation of 0.0220', () => {
  const reg = engine.regulation(
    parts.getPart('pLac'),
    { IPTG: 0 },
    engine.blockerLevels({})
  );
  assert.ok(Math.abs(reg - 0.0220) < 0.0001, 'expected about 0.0220, got ' + reg);
});

test('an IPTG switch with no IPTG leaves GFP off, at about 21 AU', () => {
  const exact = engine.analyticSteadyState(SWITCHED, { chemicals: { IPTG: 0 } });
  assert.equal(Math.round(exact.final.GFP), 21);

  const run = engine.simulate(SWITCHED, { chemicals: { IPTG: 0 } });
  assert.equal(Math.round(run.final.GFP), 21);
  assert.equal(run.state.GFP, 'off');
  assert.ok(run.final.GFP < CONSTANTS.offBelow);
});

test('an IPTG switch at 1.0 mM has a regulation of 0.996', () => {
  const reg = engine.regulation(
    parts.getPart('pLac'),
    { IPTG: 1.0 },
    engine.blockerLevels({})
  );
  assert.ok(Math.abs(reg - 0.996) < 0.001, 'expected about 0.996, got ' + reg);
});

test('an IPTG switch at 1.0 mM turns GFP on, at about 937 AU', () => {
  const chemicals = { IPTG: 1.0 };
  const exact = engine.analyticSteadyState(SWITCHED, { chemicals });
  assert.ok(Math.abs(exact.final.GFP - 937) < 1, 'expected 937 AU, got ' + exact.final.GFP);

  const run = engine.simulate(SWITCHED, { chemicals });
  assert.ok(relative(run.final.GFP, exact.final.GFP) < 0.01);
  assert.equal(run.state.GFP, 'on');
  assert.ok(run.final.GFP > CONSTANTS.onAbove);
});

/* ------------------------------------------------------ the integrator */

test('RK4 agrees with the analytic steady state to within one percent', () => {
  const cases = [
    { ids: GLOW, chemicals: {} },
    { ids: ['J23106', 'B0034', 'GFP', 'B0015'], chemicals: {} },
    { ids: ['J23117', 'B0031', 'GFP', 'B0015'], chemicals: {} },
    { ids: SWITCHED, chemicals: { IPTG: 1.0 } },
    { ids: ['pBAD', 'B0034', 'GFP', 'B0015'], chemicals: { arabinose: 0.5 } },
  ];
  for (const c of cases) {
    const run = engine.simulate(c.ids, { chemicals: c.chemicals });
    const exact = engine.analyticSteadyState(c.ids, { chemicals: c.chemicals });
    const error = relative(run.final.GFP, exact.final.GFP);
    assert.ok(
      error < 0.01,
      c.ids.join(' + ') + ': integrated ' + run.final.GFP +
        ' against exact ' + exact.final.GFP + ', off by ' + (error * 100).toFixed(3) + '%'
    );
  }
});

test('halving the step changes the answer by less than 0.1 percent', () => {
  const coarse = engine.simulate(GLOW, { dt: CONSTANTS.dt });
  const fine = engine.simulate(GLOW, { dt: CONSTANTS.dt / 2 });
  const error = relative(fine.final.GFP, coarse.final.GFP);
  assert.ok(error < 0.001, 'step halving moved the answer by ' + error * 100 + '%');
  assert.equal(coarse.time[coarse.time.length - 1], CONSTANTS.tEnd);
  assert.equal(fine.time[fine.time.length - 1], CONSTANTS.tEnd);
});

test('the run returns a full time course that starts empty and rises', () => {
  const run = engine.simulate(GLOW);
  assert.equal(run.series.GFP.length, run.time.length);
  assert.equal(run.series.GFP.length, CONSTANTS.tEnd / CONSTANTS.dt + 1);
  assert.equal(run.series.GFP[0], 0);
  for (let i = 1; i < run.series.GFP.length; i++) {
    assert.ok(run.series.GFP[i] >= run.series.GFP[i - 1], 'GFP should rise monotonically');
  }
});

/* ------------------------------------------------------------ the parts */

test('promoter strength orders the output as the registry does', () => {
  const strong = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015']).final.GFP;
  const medium = engine.simulate(['J23106', 'B0034', 'GFP', 'B0015']).final.GFP;
  const weak = engine.simulate(['J23117', 'B0034', 'GFP', 'B0015']).final.GFP;
  assert.ok(strong > medium && medium > weak);
  assert.ok(relative(medium / strong, 0.40) < 0.001);
  assert.ok(relative(weak / strong, 0.06) < 0.001);
});

test('a weak start block scales the protein, not the mRNA', () => {
  const strong = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015']);
  const weak = engine.simulate(['J23119', 'B0031', 'GFP', 'B0015']);
  assert.ok(relative(weak.finalMrna[0], strong.finalMrna[0]) < 0.0001);
  assert.ok(relative(weak.final.GFP / strong.final.GFP, 0.07) < 0.001);
});

test('a sugar switch stays off with no sugar and turns on with it', () => {
  const ids = ['pBAD', 'B0034', 'GFP', 'B0015'];
  const off = engine.simulate(ids, { chemicals: { arabinose: 0 } });
  const on = engine.simulate(ids, { chemicals: { arabinose: 0.5 } });
  assert.equal(off.final.GFP, 0);
  assert.equal(off.state.GFP, 'off');
  assert.equal(on.state.GFP, 'on');
  /* At Ks the promoter should sit at half its maximum. */
  const half = engine.regulation(parts.getPart('pBAD'), { arabinose: 0.20 }, {});
  assert.ok(Math.abs(half - 0.5) < 1e-12);
});

test('two copies of the same gene add together', () => {
  const one = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015']);
  const two = engine.simulate([
    'J23119', 'B0034', 'GFP', 'B0015',
    'J23119', 'B0034', 'GFP', 'B0015',
  ]);
  assert.ok(relative(two.final.GFP, 2 * one.final.GFP) < 0.001);
});

/* --------------------------------------------------------- validation */

function codes(list) {
  return list.map((item) => item.code);
}

test('no promoter is an error that says what to do', () => {
  const result = engine.validate(['B0034', 'GFP', 'B0015']);
  assert.equal(result.ok, false);
  assert.ok(codes(result.errors).includes('no-promoter'));
  assert.equal(
    result.errors[0].message,
    'Nothing will be transcribed. Add a promoter at the start.'
  );
});

test('a gene with no start block in front of it is an error', () => {
  const result = engine.validate(['J23119', 'GFP', 'B0015']);
  assert.equal(result.ok, false);
  const error = result.errors.find((e) => e.code === 'cds-without-rbs');
  assert.equal(
    error.message,
    'Nothing will be made from Green glow. Put a Start here block in front of it.'
  );
  assert.deepEqual(error.indices, [1]);
});

test('that same error can be read in lab words', () => {
  const result = engine.validate(['J23119', 'GFP', 'B0015'], { naming: 'lab' });
  const error = result.errors.find((e) => e.code === 'cds-without-rbs');
  assert.equal(
    error.message,
    'Nothing will be made from GFP. Put a Start here block in front of it.'
  );
});

test('blocks stranded before the first promoter are an error', () => {
  const result = engine.validate(['B0034', 'GFP', 'J23119', 'B0034', 'GFP', 'B0015']);
  const error = result.errors.find((e) => e.code === 'before-promoter');
  assert.equal(error.message, 'These blocks are doing nothing. Move them after a promoter.');
  assert.deepEqual(error.indices, [0, 1]);
});

test('a start block with nothing after it is an error', () => {
  const result = engine.validate(['J23119', 'B0034', 'GFP', 'B0034', 'B0015']);
  const error = result.errors.find((e) => e.code === 'rbs-without-cds');
  assert.equal(
    error.message,
    'This Start here block has nothing to start. Put a gene after it.'
  );
});

test('a working construct has no errors and no warnings', () => {
  const result = engine.validate(GLOW);
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

test('a missing stopper is a warning, not an error', () => {
  const result = engine.validate(['J23119', 'B0034', 'GFP']);
  assert.equal(result.ok, true);
  const warning = result.warnings.find((w) => w.code === 'no-terminator');
  assert.equal(
    warning.message,
    'Transcription runs on past Green glow into whatever comes next. Add a Stop here block.'
  );
});

test('the same gene twice is a warning', () => {
  const result = engine.validate([
    'J23119', 'B0034', 'GFP', 'B0015',
    'J23119', 'B0034', 'GFP', 'B0015',
  ]);
  assert.equal(result.ok, true);
  const warning = result.warnings.find((w) => w.code === 'duplicate-cds');
  assert.equal(warning.message, 'Green glow appears twice. The two copies add together.');
});

test('a heavy load is a warning, and the threshold is where the brief puts it', () => {
  const light = engine.validate(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(light.burden, 1.0);
  assert.equal(codes(light.warnings).includes('burden'), false);

  const heavy = engine.validate([
    'J23119', 'B0034', 'GFP', 'B0015',
    'J23119', 'B0034', 'RFP', 'B0015',
    'pTet', 'B0034', 'GFP', 'B0015',
  ]);
  assert.ok(heavy.burden > CONSTANTS.burdenLimit);
  const warning = heavy.warnings.find((w) => w.code === 'burden');
  assert.equal(warning.message, 'This is a heavy load on the cell. A real one would grow slowly.');
});

test('an empty construct reports nothing at all', () => {
  const result = engine.validate([]);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
});

/* --------------------------------------------------------- fixing order */

test('a gene placed before its start block can be fixed by sorting', () => {
  const broken = ['J23119', 'GFP', 'B0034', 'B0015'];
  assert.equal(engine.validate(broken).ok, false);
  const fixed = engine.suggestFix(broken);
  assert.deepEqual(fixed, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(engine.validate(fixed).ok, true);
});

test('blocks stranded before the promoter are moved after it', () => {
  const broken = ['B0034', 'GFP', 'J23119', 'B0015'];
  const fixed = engine.suggestFix(broken);
  assert.deepEqual(fixed, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(engine.validate(fixed).ok, true);
});

test('a construct that is already right is not offered a fix', () => {
  assert.equal(engine.suggestFix(GLOW), null);
});

test('a construct with no promoter cannot be fixed by sorting', () => {
  assert.equal(engine.suggestFix(['B0034', 'GFP']), null);
});

test('sorting only reorders, it never adds or drops a block', () => {
  const broken = ['GFP', 'B0015', 'J23119', 'B0034'];
  const fixed = engine.suggestFix(broken);
  assert.deepEqual([...fixed].sort(), [...broken].sort());
});

test('insertAt puts a part in at any position without touching the rest', () => {
  const base = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.deepEqual(engine.insertAt(base, 0, 'pLac'), ['pLac', 'J23119', 'B0034', 'GFP', 'B0015']);
  assert.deepEqual(engine.insertAt(base, 2, 'B0032'), ['J23119', 'B0034', 'B0032', 'GFP', 'B0015']);
  assert.deepEqual(engine.insertAt(base, 4, 'B0010'), ['J23119', 'B0034', 'GFP', 'B0015', 'B0010']);
  /* Out of range clamps to the ends; null means the end. */
  assert.deepEqual(engine.insertAt(base, 99, 'X'), base.concat(['X']));
  assert.deepEqual(engine.insertAt(base, null, 'X'), base.concat(['X']));
  assert.deepEqual(engine.insertAt(base, -3, 'X'), ['X'].concat(base));
  /* The input is never mutated. */
  assert.deepEqual(base, ['J23119', 'B0034', 'GFP', 'B0015']);
});

test('removeAt takes a part out from any position', () => {
  const base = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.deepEqual(engine.removeAt(base, 0), ['B0034', 'GFP', 'B0015']);
  assert.deepEqual(engine.removeAt(base, 1), ['J23119', 'GFP', 'B0015']);
  assert.deepEqual(engine.removeAt(base, 3), ['J23119', 'B0034', 'GFP']);
  /* Out of range changes nothing, and the input is never mutated. */
  assert.deepEqual(engine.removeAt(base, 9), base);
  assert.deepEqual(base, ['J23119', 'B0034', 'GFP', 'B0015']);
});
