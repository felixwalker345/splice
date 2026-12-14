/*
 * What the cell can afford. These tests pin the two growth laws to the numbers they
 * were measured with, because the whole point of the model is that it is not invented:
 * if someone retunes a constant until a level feels nicer, one of these should go red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const physiology = require('../js/physiology.js');

const C = parts.CONSTANTS;

test('an empty cell in rich broth doubles in about half an hour', () => {
  const a = physiology.allocate({ load: 0, food: 1 });
  assert.ok(a.doubling > 28 && a.doubling < 34, 'doubling ' + a.doubling);
  /* And on minimal salts it takes about twice as long. */
  const poor = physiology.allocate({ load: 0, food: 0 });
  assert.ok(poor.doubling > a.doubling * 1.6, 'poor doubling ' + poor.doubling);
});

test('ribosomes rise with growth rate, which is the first growth law', () => {
  const rich = physiology.allocate({ load: 0, food: 1 });
  const poor = physiology.allocate({ load: 0, food: 0 });
  assert.ok(rich.ribosomes > poor.ribosomes);
  /* phiR = phiR0 + lambda / gamma, to the digit, on every food there is. */
  for (const food of [0, 0.2, 0.5, 0.8, 1]) {
    const a = physiology.allocate({ load: 0, food: food });
    const predicted = C.phiR0 + a.lambda / C.gammaFull;
    assert.ok(Math.abs(a.ribosomes - predicted) < 1e-9, 'food ' + food);
  }
});

test('growth falls in a straight line as the circuit takes the cell', () => {
  const shares = [0, 0.1, 0.2, 0.3, 0.4];
  const rates = shares.map((s) => physiology.allocate({ share: s, food: 1 }).lambda);
  const steps = [];
  for (let i = 1; i < rates.length; i++) steps.push(rates[i - 1] - rates[i]);
  for (const step of steps) assert.ok(Math.abs(step - steps[0]) < 1e-9, 'steps ' + steps);
  /* Zero at the end of the room there was: Scott's 48 per cent of useless protein. */
  assert.ok(Math.abs(physiology.ROOM - 0.48) < 1e-9, 'room ' + physiology.ROOM);
  assert.equal(physiology.allocate({ share: physiology.ROOM, food: 1 }).lambda, 0);
});

test('the three slices always make one whole cell', () => {
  for (const load of [0, 1, 2, 4, 6, 99]) {
    const a = physiology.allocate({ load: load, food: 0.5 });
    const whole = a.housekeeping + a.ribosomes + a.circuit;
    assert.ok(whole <= 1 + 1e-9, 'load ' + load + ' sums to ' + whole);
    assert.ok(a.circuit <= physiology.ROOM + 1e-9, 'circuit share capped');
    assert.ok(a.ribosomes >= C.phiR0 - 1e-9, 'ribosomes never below the idle share');
  }
});

test('the load the bench already measures maps onto the cell honestly', () => {
  /* A circuit at the old hard limit has taken about half the room there was. */
  const atLimit = physiology.allocate({ load: C.loadLimit, food: 1 });
  assert.ok(atLimit.taken > 0.4 && atLimit.taken < 0.6, 'taken ' + atLimit.taken);
  assert.equal(atLimit.tight, true);
  /* One bright reporter costs the cell something a player can see, and not the earth. */
  const one = physiology.allocate({ load: 1, food: 1 });
  assert.ok(one.relative > 0.75 && one.relative < 0.9, 'relative ' + one.relative);
  assert.equal(one.tight, false);
});

test('cold slows the growing without changing what the cell builds', () => {
  const warm = physiology.allocate({ load: 1, food: 1, heat: 1 });
  const cold = physiology.allocate({ load: 1, food: 1, heat: 0.4 });
  assert.equal(cold.ribosomes, warm.ribosomes);
  assert.ok(Math.abs(cold.lambda - warm.lambda * 0.4) < 1e-9);
  assert.ok(cold.doubling > warm.doubling * 2.4);
});

test('roomFor answers the brief: how strong a circuit still leaves them growing', () => {
  const half = physiology.roomFor(0.5, 1);
  const kept = physiology.allocate({ share: half.share, food: 1 });
  assert.ok(Math.abs(kept.relative - 0.5) < 1e-9, 'relative ' + kept.relative);
  assert.ok(half.load > 0);
});

test('a flask finds its own lag, log and stationary phases', () => {
  const flask = physiology.batch({ load: 0, food: 1, minutes: 600 });
  assert.equal(flask.phase, 'stationary');
  assert.ok(flask.lag > 10 && flask.lag < 60, 'lag ' + flask.lag);
  assert.ok(flask.reached.log < flask.reached.slowing);
  assert.ok(flask.reached.slowing < flask.reached.stationary);
  assert.ok(flask.density > 0.95, 'it filled the flask');
  assert.ok(flask.food < C.foodK, 'and ate the food');
  /* The phases are in order along the series, and never go backwards. */
  const order = ['lag', 'log', 'slowing', 'stationary'];
  let at = 0;
  for (const point of flask.series) {
    const here = order.indexOf(point.phase);
    assert.ok(here >= at, 'phase went backwards at ' + point.minute);
    at = here;
  }
});

test('the lag is longer when the circuit has taken more of the cell', () => {
  const light = physiology.batch({ load: 0.5, food: 1, minutes: 600 });
  const heavy = physiology.batch({ load: 2.5, food: 1, minutes: 600 });
  assert.ok(heavy.lag > light.lag + 10, light.lag + ' then ' + heavy.lag);
  assert.ok(heavy.doubling > light.doubling);
});

test('the alarm molecule is high at both ends of the run and low in the middle', () => {
  const flask = physiology.batch({ load: 0.5, food: 1, minutes: 600 });
  const at = (m) => flask.series.find((p) => p.minute >= m);
  assert.ok(at(0).ppGpp > 0.3, 'high while the ribosomes are down');
  assert.ok(at(150).ppGpp < 0.15, 'low mid-run');
  assert.ok(flask.series[flask.series.length - 1].ppGpp > 0.5, 'high once the food is gone');
});

test('a poor flask takes longer and a spent cell never fills it', () => {
  const rich = physiology.batch({ load: 1, food: 1, minutes: 600 });
  const poor = physiology.batch({ load: 1, food: 0, minutes: 600 });
  assert.ok(poor.doubling > rich.doubling * 1.4);
  const spent = physiology.batch({ load: 5.5, food: 0.2, minutes: 600 });
  assert.ok(spent.density < 0.5, 'density ' + spent.density);
});

test('every phase has a word for the screen', () => {
  for (const phase of ['lag', 'log', 'slowing', 'stationary']) {
    assert.equal(typeof physiology.phaseWord(phase), 'string');
    assert.ok(physiology.phaseWord(phase).length > 2);
  }
});
