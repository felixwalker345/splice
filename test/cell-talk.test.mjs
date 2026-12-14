/*
 * The cell talks back: every line fits the 12-word budget and the first break
 * points at the right part.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const words = require('../js/words.js');
const talk = require('../js/cell-talk.js');

function runOf(construct) {
  const validation = engine.validate(construct);
  const result = validation.errors.length ? {} : engine.simulate(construct);
  return { construct, validation, result, getPart: parts.getPart };
}

test('a working gene says what it makes, in budget', () => {
  const run = runOf(['J23119', 'B0034', 'GFP', 'B0015']);
  for (let i = 0; i < run.construct.length; i++) {
    const line = talk.lineFor(i, run);
    assert.ok(line.length > 0);
    assert.ok(words.count(line) <= words.LIMIT, line);
  }
  assert.match(talk.lineFor(0, run), /Reading/);
  assert.match(talk.lineFor(2, run), /^Making .*AU\.$/);
  assert.equal(talk.firstBreak(run), null);
});

test('the first break points at the gene missing its start', () => {
  const run = runOf(['J23119', 'GFP', 'B0015']);
  const broken = talk.firstBreak(run);
  assert.equal(broken.index, 1);
  assert.ok(words.count(broken.line) <= words.LIMIT);
});

test('a shut starter is the break only when every starter is shut', () => {
  /* At 37 degrees both sensor stretches are shut: point at the first starter. */
  const both = runOf(['pHeat', 'B0034', 'RFP', 'B0015', 'pCold', 'B0034', 'GFP', 'B0015']);
  const broken = talk.firstBreak(both);
  assert.equal(broken.index, 0);
  assert.match(broken.line, /^Start/);
  assert.ok(words.count(broken.line) <= words.LIMIT);
  /* One stretch reading and one shut is a sensor doing its job, not a break. */
  const one = runOf(['J23119', 'B0034', 'RFP', 'B0015', 'pCold', 'B0034', 'GFP', 'B0015']);
  assert.equal(talk.firstBreak(one), null);
});
