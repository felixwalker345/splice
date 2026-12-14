/*
 * Tests for the senses: promoters that read the world the dish is in rather than
 * anything poured into it, and for a readout that is a smell rather than a light.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import parts from '../js/parts.js';
import engine from '../js/engine.js';
import lessons from '../js/lessons.js';
import labbook from '../js/labbook.js';
import gel from '../js/gel.js';

const { CONSTANTS, ENVIRONMENT, DEFAULT_ENVIRONMENT } = parts;

const codes = (ids) => engine.validate(ids).warnings.map((w) => w.code);
const lamp = (promoter) => [promoter, 'B0034', 'GFP', 'B0015'];
const at = (ids, environment) =>
  engine.simulate(ids, { environment: environment || {} }).final.GFP;

/* -------------------------------------------------------------- the model */

test('every sensing promoter names a condition the bench can set', () => {
  const sensors = parts.PARTS.filter((p) => (p.regulation || {}).kind === 'sensed');
  for (const sense of Object.keys(ENVIRONMENT)) {
    assert.ok(sensors.some((p) => p.regulation.sense === sense), 'no part reads ' + sense);
  }
  for (const part of sensors) {
    const reg = part.regulation;
    const spec = ENVIRONMENT[reg.sense];
    assert.ok(spec, part.id + ' senses ' + reg.sense + ', which is not a condition');
    assert.ok(['up', 'down'].includes(reg.direction), part.id + ' needs a direction');
    assert.ok(reg.at >= spec.min && reg.at <= spec.max, part.id + ' turns outside the dial');
    assert.ok(reg.width > 0, part.id + ' needs a width to turn over');
    assert.ok(reg.leak >= 0 && reg.leak < 0.1, part.id + ' leaks too much to be a switch');
  }
});

test('an untouched dish is warm, dark, well fed, in open air and free of phage', () => {
  assert.deepEqual({ ...DEFAULT_ENVIRONMENT },
    { temperature: 37, light: 0, food: 1, oxygen: 21, phage: 0 });
});

test('a run that says nothing about the world is a run in an untouched dish', () => {
  assert.equal(at(lamp('pHeat')), at(lamp('pHeat'), { temperature: 37 }));
  /* And the run reports where the dish was, so an objective can ask about it later. */
  const run = engine.simulate(lamp('pHeat'), { environment: { temperature: 42 } });
  assert.equal(run.environment.temperature, 42);
  assert.equal(run.environment.light, 0, 'a dial nobody moved is still reported');
  assert.equal(run.chemicals.temperature, undefined, 'a condition is not a chemical');
});

test('the heat switch is shut at the usual warmth and open when it is hot', () => {
  assert.ok(at(lamp('pHeat'), { temperature: 37 }) < CONSTANTS.offBelow);
  assert.ok(at(lamp('pHeat'), { temperature: 42 }) > CONSTANTS.onAbove);
  /* And it climbs the whole way, rather than jumping: the width is real. */
  const climb = [37, 39, 39.5, 40, 42].map((t) => at(lamp('pHeat'), { temperature: t }));
  for (let i = 1; i < climb.length; i++) assert.ok(climb[i] > climb[i - 1]);
});

test('the cold switch runs the other way round', () => {
  assert.ok(at(lamp('pCold'), { temperature: 37 }) < CONSTANTS.offBelow);
  assert.ok(at(lamp('pCold'), { temperature: 25 }) > CONSTANTS.onAbove);
  assert.ok(
    at(lamp('pCold'), { temperature: 25 }) > at(lamp('pCold'), { temperature: 30 }),
    'colder should mean more of it'
  );
});

test('the light switch answers the lamp and nothing else', () => {
  assert.ok(at(lamp('pDawn'), { light: 0 }) < CONSTANTS.offBelow);
  assert.ok(at(lamp('pDawn'), { light: 1 }) > CONSTANTS.onAbove);
  /*
   * Warming the dish does not open a light switch. It does make the cells divide
   * faster, which thins out whatever they have made, so the light stays the only
   * thing the promoter answers and the growth is the only thing that moved.
   */
  const warm = at(lamp('pDawn'), { temperature: 42 });
  const usual = at(lamp('pDawn'), {});
  assert.equal(
    engine.regulation(parts.getPart('pDawn'), { temperature: 42 }, {}),
    engine.regulation(parts.getPart('pDawn'), {}, {})
  );
  assert.ok(Math.abs(warm / usual - 1 / engine.growth(42)) < 0.02, warm + ' against ' + usual);
});

test('a sensed promoter settles where the analytic solution says it does', () => {
  for (const t of [37, 42]) {
    const run = engine.simulate(lamp('pHeat'), { environment: { temperature: t } });
    const sum = engine.analyticSteadyState(lamp('pHeat'), { environment: { temperature: t } });
    /* Within half a per cent: the run stops at four hours, a hair short of settled. */
    assert.ok(
      Math.abs(run.final.GFP - sum.final.GFP) <= 0.005 * sum.final.GFP + 0.5,
      'at ' + t + ': ' + run.final.GFP + ' against ' + sum.final.GFP
    );
  }
});

test('in the cold room four hours is not long enough to settle', () => {
  /*
   * Protein is thinned out by the cells dividing, and in the cold they divide slowly,
   * so the circuit climbs for far longer. Where the run lands is what the equations
   * say it should after four hours of it, not where it is heading.
   */
  const run = engine.simulate(lamp('pHeat'), { environment: { temperature: 25 } });
  const sum = engine.analyticSteadyState(lamp('pHeat'), { environment: { temperature: 25 } });
  const loss = engine.CONSTANTS.kdp * engine.growth(25);
  const reached = 1 - Math.exp(-loss * run.tEnd);
  assert.ok(reached < 0.92, 'nowhere near settled: ' + reached);
  assert.ok(
    Math.abs(run.final.GFP - sum.final.GFP * reached) <= 0.02 * sum.final.GFP,
    'at 25: ' + run.final.GFP + ' against ' + sum.final.GFP * reached
  );
});

/* -------------------------------------------------------------- the smell */

test('the banana enzyme is read as a smell, not a light', () => {
  const build = ['pBAD', 'B0034', 'BSMT1', 'B0015'];
  const dry = engine.outcomes(engine.simulate(build, { chemicals: {} }), build);
  /* The sugar switch leaks, so there is a trace of enzyme. Nowhere near a smell. */
  assert.ok(dry.scent.level > 0 && dry.scent.strength < 0.05, JSON.stringify(dry.scent));
  const wet = engine.outcomes(
    engine.simulate(build, { chemicals: { arabinose: 0.5 } }),
    build
  );
  assert.equal(wet.scent.name, 'bananas');
  assert.ok(wet.scent.strength >= 0.6);
  assert.equal(wet.stain, null, 'a smell is not a stain');
  assert.equal(wet.swim, 0, 'and it does not make the cell swim');
});

test('a circuit with no scent gene has no smell at all', () => {
  const build = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.equal(engine.outcomes(engine.simulate(build), build).scent, null);
});

/* ------------------------------------------------------- the rest of the game */

test('the new parts are granted, drawn on a gel, and written up in the lab book', () => {
  const granted = lessons.unlockedThrough(99);
  for (const id of ['pHeat', 'pCold', 'pDawn', 'BSMT1']) {
    assert.ok(granted.includes(id), id + ' is granted by no lesson');
    assert.ok(gel.LENGTHS[id] > 0, id + ' has no length for its band');
    assert.ok(labbook.getPage(id), id + ' has no lab book page');
  }
  for (const id of ['sensing', 'scent', 'debugging']) {
    const page = labbook.getPage(id);
    assert.ok(page, id + ' should be a lab book page');
    assert.ok(page.unlockedIn <= 5, id + ' should open in chapter one');
  }
});

test('the heat switch page says which way it turns and where', () => {
  const page = labbook.getPage('pHeat');
  const text = page.body.join(' ');
  assert.match(text, /climbs past 39\.5/);
  assert.match(text, /untouched dish sits at 37/);
});

/* --------------------------------------------------- scissors that cannot cut */

const MARKER = ['J23119', 'B0034', 'GFP', 'B0015'];
const SILENCER = MARKER.concat([
  'J23119', 'B0034', 'dCas9', 'B0015',
  'pLac', 'gAnderson', 'B0015',
]);

test('a guide needs no landing pad, and is never translated', () => {
  const v = engine.validate(SILENCER);
  assert.equal(v.errors.length, 0, JSON.stringify(v.errors));
  const run = engine.simulate(SILENCER, { chemicals: { IPTG: 1 } });
  assert.ok(run.guides.gAnderson > 0, 'the guide is made');
  assert.equal(run.final.gAnderson, undefined, 'and it is not a protein');
});

test('a guide and the blunt scissors silence a starter nothing else can touch', () => {
  const lit = engine.simulate(SILENCER, { chemicals: {} }).final.GFP;
  const shut = engine.simulate(SILENCER, { chemicals: { IPTG: 1 } }).final.GFP;
  assert.ok(lit > CONSTANTS.onAbove, 'lit with no IPTG: ' + lit);
  assert.ok(shut < CONSTANTS.offBelow, 'silenced with IPTG: ' + shut);
});

test('neither half of CRISPR does anything on its own, and each says so', () => {
  const guideOnly = MARKER.concat(['pLac', 'gAnderson', 'B0015']);
  const scissorsOnly = MARKER.concat(['J23119', 'B0034', 'dCas9', 'B0015']);
  assert.ok(
    engine.simulate(guideOnly, { chemicals: { IPTG: 1 } }).final.GFP > CONSTANTS.onAbove,
    'a guide with nothing to carry silences nothing'
  );
  assert.ok(
    engine.simulate(scissorsOnly, {}).final.GFP > CONSTANTS.onAbove,
    'scissors with nowhere to go silence nothing'
  );
  assert.ok(codes(guideOnly).includes('no-scissors'));
  assert.ok(codes(scissorsOnly).includes('no-guide'));
});

test('a guide leaves every starter it does not name exactly as it was', () => {
  const other = ['pTet', 'B0034', 'RFP', 'B0015'].concat(
    ['J23119', 'B0034', 'dCas9', 'B0015', 'J23119', 'gAnderson', 'B0015']
  );
  const alone = engine.simulate(['pTet', 'B0034', 'RFP', 'B0015'], {}).final.RFP;
  const beside = engine.simulate(other, {}).final.RFP;
  assert.ok(Math.abs(alone - beside) < 1, 'the aTc switch is untouched: ' + alone + ' against ' + beside);
});

test('level 24 is answered by building around the marker, not by changing it', () => {
  const level = lessons.lessonById(24);
  assert.deepEqual(level.seed, MARKER);
  const untouched = level.objectives.find((o) => o.id === 'untouched');
  assert.equal(untouched.check({ construct: SILENCER }), true);
  assert.equal(untouched.check({ construct: ['pLac', 'B0034', 'GFP', 'B0015'] }), false);
});
