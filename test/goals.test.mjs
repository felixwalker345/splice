/* Each goal is passed by a sensible circuit and refused by a near miss. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const goals = require('../js/goals.js');

const runner = (ids) => (chemicals) => engine.simulate(ids, { chemicals: chemicals || {} });
const passes = (id, ids) => goals.passing(runner(ids)).includes(id);
const goal = (id) => goals.GOALS.find((g) => g.id === id);

const ANSWERS = {
  green: ['J23100', 'B0034', 'GFP', 'B0015'],
  red: ['J23100', 'B0034', 'RFP', 'B0015'],
  dim: ['J23106', 'B0032', 'GFP', 'B0015'],
  both: ['J23106', 'B0034', 'GFP', 'B0015', 'J23106', 'B0034', 'RFP', 'B0015'],
  switch: ['pLac', 'B0034', 'GFP', 'B0015'],
  inverter: ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
};

test('every goal has an answer that passes it', () => {
  for (const g of goals.GOALS) {
    assert.ok(ANSWERS[g.id], g.id + ' has no reference answer');
    assert.ok(passes(g.id, ANSWERS[g.id]), g.id + ' is not passed by its own answer');
  }
});

test('an empty strand passes nothing', () => {
  assert.deepEqual(goals.passing(runner([])), []);
});

test('a green cell is not a red one', () => {
  assert.ok(!passes('red', ANSWERS.green));
  assert.ok(!passes('green', ANSWERS.red));
});

test('a bright green is too bright to be faint', () => {
  assert.ok(!passes('dim', ANSWERS.green));
});

test('an always-on glow is neither switch nor inverter', () => {
  assert.ok(!passes('switch', ANSWERS.green), 'always on should not pass the switch');
  assert.ok(!passes('inverter', ANSWERS.green), 'always on should not pass the inverter');
});

test('the switch and the inverter are opposites', () => {
  assert.ok(!passes('inverter', ANSWERS.switch));
  assert.ok(!passes('switch', ANSWERS.inverter));
});

test('goals come in order, and run out', () => {
  assert.equal(goals.current([]).id, 'green');
  assert.equal(goals.current(['green', 'red']).id, 'dim');
  assert.equal(goals.current(goals.GOALS.map((g) => g.id)), null);
});

test('no goal says more than twelve words', () => {
  for (const g of goals.GOALS) {
    assert.ok(g.text.split(/\s+/).length <= 12, g.id + ' is too wordy: ' + g.text);
  }
});

test('goals hold no simulation maths of their own', () => {
  assert.ok(typeof goal('green').check === 'function');
  const raw = require('node:fs').readFileSync(new URL('../js/goals.js', import.meta.url), 'utf8');
  assert.ok(!/window|document/.test(raw), 'goals.js must stay pure');
});
