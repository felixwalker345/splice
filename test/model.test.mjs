/*
 * The three things the model was quietly getting wrong, and now does not.
 *
 *   1. A switch that is off is never all the way off.
 *   2. An untagged protein is lost by the cells dividing, so how fast they divide
 *      changes every number in the cell.
 *   3. A ring full of copies costs something to carry even when nothing on it speaks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const labbook = require('../js/labbook.js');

const GREEN = ['J23119', 'B0034', 'GFP', 'B0015'];
const SUGAR = ['pBAD', 'B0034', 'GFP', 'B0015'];
const CONSTANTS = engine.CONSTANTS;

/* ------------------------------------------------------------------ leak */

test('a promoter that waits to be switched on carries a measured floor', () => {
  for (const id of ['pBAD', 'pLux', 'pRhl']) {
    const leak = parts.getPart(id).regulation.leak;
    assert.ok(leak > 0 && leak < 0.05, id + ' has no sensible floor: ' + leak);
  }
  /* And one a blocker holds shut does not: the host's own blocker is the floor there. */
  assert.equal(parts.getPart('pLac').regulation.leak, undefined);
});

test('a sugar switch with no sugar is dim, not silent, and reads as off', () => {
  const dark = engine.simulate(SUGAR, { chemicals: { arabinose: 0 } });
  const lit = engine.simulate(SUGAR, { chemicals: { arabinose: 0.5 } });
  assert.ok(dark.final.GFP > 1, 'a real promoter is never silent: ' + dark.final.GFP);
  assert.equal(dark.state.GFP, 'off');
  const fold = lit.final.GFP / dark.final.GFP;
  assert.ok(fold > 50 && fold < 300, 'fold induction out of range: ' + fold);
});

test('the floor is a floor: half open still means half way up from it', () => {
  const pBAD = parts.getPart('pBAD');
  const leak = pBAD.regulation.leak;
  const shut = engine.regulation(pBAD, { arabinose: 0 }, {});
  const half = engine.regulation(pBAD, { arabinose: pBAD.regulation.Ks }, {});
  const open = engine.regulation(pBAD, { arabinose: 100 }, {});
  assert.ok(Math.abs(shut - leak) < 1e-12);
  assert.ok(Math.abs(half - (leak + (1 - leak) / 2)) < 1e-12);
  assert.ok(Math.abs(open - 1) < 1e-3);
});

test('an always-on promoter has no floor to speak of, because it is never off', () => {
  assert.equal(engine.regulation(parts.getPart('J23119'), {}, {}), 1);
});

/* ---------------------------------------------------------------- growth */

test('growth follows the square-root law, peaks near 40 and stops at both ends', () => {
  assert.equal(engine.growth(37), 1);
  const climb = [10, 20, 25, 30, 34, 37].map(engine.growth);
  for (let i = 1; i < climb.length; i++) {
    assert.ok(climb[i] > climb[i - 1], 'growth should climb to 37: ' + climb.join(', '));
  }
  assert.ok(engine.growth(41) > 1, 'a little warmer is a little faster');
  assert.ok(engine.growth(46) < engine.growth(41), 'too warm and they stop');
  assert.ok(engine.growth(4) <= 0.03, 'in the fridge they have stopped');
  /* Roughly the textbook figures: a cold room is two to three times slower. */
  assert.ok(engine.growth(25) > 0.3 && engine.growth(25) < 0.45, String(engine.growth(25)));
});

test('the same circuit piles up higher in the cold, because dilution is slower', () => {
  const warm = engine.simulate(GREEN, { environment: { temperature: 37 }, tEnd: 1200 });
  const cold = engine.simulate(GREEN, { environment: { temperature: 25 }, tEnd: 1200 });
  const ratio = cold.final.GFP / warm.final.GFP;
  const expected = 1 / engine.growth(25);
  assert.ok(Math.abs(ratio - expected) / expected < 0.02, 'settled ratio: ' + ratio);
  assert.equal(Math.round(warm.growth * 100) / 100, 1);
});

test('and it takes longer to get there, so four hours is not settled', () => {
  const cold = engine.simulate(GREEN, { environment: { temperature: 25 } });
  const settled = engine.simulate(GREEN, { environment: { temperature: 25 }, tEnd: 2400 });
  assert.ok(cold.final.GFP < 0.92 * settled.final.GFP, 'should still be climbing');
});

test('a tagged protein hardly notices the cold, because a protease is doing the work', () => {
  const tagged = ['J23119', 'B0034', 'GFP', 'LVA', 'B0015'];
  const warm = engine.simulate(tagged, { environment: { temperature: 37 } });
  const cold = engine.simulate(tagged, { environment: { temperature: 25 } });
  const moved = cold.final.GFP / warm.final.GFP;
  assert.ok(moved > 1 && moved < 1.1, 'a tag should hold its level: ' + moved);
});

test('a run says how fast the cells were dividing', () => {
  const run = engine.simulate(GREEN, { environment: { temperature: 30 } });
  assert.equal(run.growth, engine.growth(30));
});

test('a heat shock part way through changes the growth while it lasts', () => {
  /*
   * 45 degrees is past the peak: the cells are not racing, they are in trouble, and
   * growing at three quarters speed. So the protein they have made thins out more
   * slowly from the moment the shock lands.
   */
  assert.ok(engine.growth(45) < 0.85, 'a shock should slow them: ' + engine.growth(45));
  const shocked = engine.simulate(GREEN, {
    events: [{ from: 60, to: 1e9, set: { temperature: 45 } }],
  });
  const steady = engine.simulate(GREEN, {});
  assert.ok(shocked.final.GFP > steady.final.GFP, 'slower growth thins it out less');
});

/* ------------------------------------------------------- what a ring costs */

test('a high-copy ring costs load with nothing on it switched on', () => {
  const quiet = ['pLac', 'B0034', 'GFP', 'B0015'];
  const usual = engine.simulate(quiet.concat(['pSB3K3']));
  const many = engine.simulate(quiet.concat(['pSB1C3']));
  const extra = many.load - usual.load;
  assert.ok(extra >= CONSTANTS.ringCost * 0.9, 'carrying the ring should cost: ' + extra);
});

test('the dial costs the same as the ring, because it is the same thing', () => {
  const one = engine.simulate(GREEN, { copies: 1 });
  const two = engine.simulate(GREEN, { copies: 2 });
  const fromGenes = 2 * (one.load - CONSTANTS.ringCost * 0);
  assert.ok(two.load > fromGenes, 'the copies cost more than their mRNA: ' + two.load);
  /* Below the usual number there is nothing extra to carry. */
  const few = engine.simulate(GREEN, { copies: 0.4 });
  assert.ok(few.load < one.load);
});

test('the lab book explains where the protein goes', () => {
  const page = labbook.getPage('growth');
  assert.ok(page, 'no growth page');
  assert.ok(page.inSplice.join(' ').includes('37'));
  assert.ok(page.related.includes('degradation'));
});
