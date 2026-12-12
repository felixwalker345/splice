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

const lamp = (promoter) => [promoter, 'B0034', 'GFP', 'B0015'];
const at = (ids, environment) =>
  engine.simulate(ids, { environment: environment || {} }).final.GFP;

/* -------------------------------------------------------------- the model */

test('every sensing promoter names a condition the bench can set', () => {
  const sensors = parts.PARTS.filter((p) => (p.regulation || {}).kind === 'sensed');
  assert.ok(sensors.length >= 6, 'there should be a sense for each condition');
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

test('an untouched dish is warm, dark, neutral and airy', () => {
  assert.equal(DEFAULT_ENVIRONMENT.temperature, 37);
  assert.equal(DEFAULT_ENVIRONMENT.light, 0);
  assert.equal(DEFAULT_ENVIRONMENT.pH, 7);
  assert.equal(DEFAULT_ENVIRONMENT.oxygen, 1);
  assert.equal(DEFAULT_ENVIRONMENT.metal, 0);
});

test('a run that says nothing about the world is a run in an untouched dish', () => {
  assert.equal(at(lamp('pHeat')), at(lamp('pHeat'), { temperature: 37 }));
  /* And the run reports where the dish was, so an objective can ask about it later. */
  const run = engine.simulate(lamp('pHeat'), { environment: { temperature: 42 } });
  assert.equal(run.environment.temperature, 42);
  assert.equal(run.environment.pH, 7, 'a dial nobody moved is still reported');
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
  assert.equal(at(lamp('pDawn'), { temperature: 42 }), at(lamp('pDawn'), {}));
});

test('the senses kept out of the palette still work in the model', () => {
  assert.ok(at(lamp('pAsr'), { pH: 4.5 }) > CONSTANTS.onAbove);
  assert.ok(at(lamp('pAsr'), { pH: 7 }) < CONSTANTS.offBelow);
  assert.ok(at(lamp('pVgb'), { oxygen: 0 }) > CONSTANTS.onAbove);
  assert.ok(at(lamp('pVgb'), { oxygen: 1 }) < CONSTANTS.offBelow);
  assert.ok(at(lamp('pZntA'), { metal: 1 }) > CONSTANTS.onAbove);
  assert.ok(at(lamp('pZntA'), { metal: 0 }) < CONSTANTS.offBelow);
});

test('a sensed promoter settles where the analytic solution says it does', () => {
  for (const t of [25, 37, 42]) {
    const run = engine.simulate(lamp('pHeat'), { environment: { temperature: t } });
    const sum = engine.analyticSteadyState(lamp('pHeat'), { environment: { temperature: t } });
    /* Within half a per cent: the run stops at four hours, a hair short of settled. */
    assert.ok(
      Math.abs(run.final.GFP - sum.final.GFP) <= 0.005 * sum.final.GFP + 0.5,
      'at ' + t + ': ' + run.final.GFP + ' against ' + sum.final.GFP
    );
  }
});

/* -------------------------------------------------------------- the smell */

test('the banana enzyme is read as a smell, not a light', () => {
  const build = ['pBAD', 'B0034', 'BSMT1', 'B0015'];
  const dry = engine.outcomes(engine.simulate(build, { chemicals: {} }), build);
  assert.equal(dry.scent.level, 0);
  assert.equal(dry.scent.strength, 0);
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
