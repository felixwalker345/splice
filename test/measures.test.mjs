/*
 * The five measures a characterisation reports (js/measures.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const measures = require('../js/measures.js');
const labbook = require('../js/labbook.js');

const STRONG = ['J23119', 'B0034', 'GFP', 'B0015'];
const WEAK = ['J23117', 'B0032', 'GFP', 'B0015'];
const SWITCH = ['pLac', 'B0034', 'GFP', 'B0015'];

test('response time is when the run reached nine tenths of where it settled', () => {
  const run = engine.simulate(STRONG);
  const at = measures.responseTime(run, 'GFP');
  assert.ok(at > 0 && at < run.time[run.time.length - 1], 'inside the run, got ' + at);
  const level = run.series.GFP[Math.round(at / run.dt)];
  assert.ok(level >= run.final.GFP * 0.88, 'nine tenths of the way there');
});

test('a tagged protein, which clears faster, is quicker to settle than an untagged one', () => {
  const plain = measures.responseTime(engine.simulate(STRONG), 'GFP');
  const tagged = measures.responseTime(engine.simulate(['J23119', 'B0034', 'GFP', 'LVA', 'B0015']), 'GFP');
  assert.ok(tagged < plain, 'tagged ' + tagged + ' should beat untagged ' + plain);
});

test('nothing made means no response time rather than a made-up one', () => {
  assert.equal(measures.responseTime(engine.simulate(['J23119', 'B0034', 'LacI', 'B0015']), 'GFP'), null);
});

test('background is the same construct with nothing added, and the ratio comes off it', () => {
  const on = engine.simulate(SWITCH, { chemicals: { IPTG: 1 } });
  const off = engine.simulate(SWITCH);
  const leak = measures.leak(on, off, 'GFP');
  assert.ok(leak.switched);
  assert.ok(leak.off < leak.on, 'the switch should be darker with nothing added');
  assert.ok(leak.ratio > 2, 'ratio ' + leak.ratio);
});

test('an always-on circuit reports a ratio of one, which is the truth about it', () => {
  const run = engine.simulate(STRONG);
  const leak = measures.leak(run, engine.simulate(STRONG), 'GFP');
  assert.equal(leak.switched, false);
  assert.ok(Math.abs(leak.ratio - 1) < 0.001);
});

test('reliability reads the flask: how many are on, and how wide the spread is', () => {
  const spread = engine.spread(STRONG, {}, { count: 12, noise: 0.25, seed: 3 });
  const seen = measures.variation(spread, 'GFP', parts.CONSTANTS.onAbove);
  assert.equal(seen.of, 12);
  assert.ok(seen.lowest <= seen.mean && seen.mean <= seen.highest);
  assert.ok(seen.cv > 0 && seen.cv < 1);
  const quiet = measures.variation(engine.spread(STRONG, {}, { count: 12, noise: 0.05, seed: 3 }), 'GFP');
  assert.ok(quiet.cv < seen.cv, 'less wobble should read as a tighter spread');
});

test('resource use is the load against the limit, and says when it bites', () => {
  const light = measures.resources(engine.simulate(WEAK));
  const heavy = measures.resources(engine.simulate([
    'J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015',
    'J23119', 'B0034', 'BFP', 'B0015', 'J23119', 'B0034', 'mCherry', 'B0015',
  ]));
  assert.ok(light.load < heavy.load);
  assert.equal(light.limit, parts.CONSTANTS.loadLimit);
  assert.ok(heavy.squeeze < 1, 'four strong genes should run the cell out');
});

test('the card headlines in a few words and keeps every measure behind it', () => {
  const words = require('../js/words.js');
  const on = engine.simulate(SWITCH, { chemicals: { IPTG: 1 } });
  const card = measures.card({
    result: on, name: 'GFP', off: engine.simulate(SWITCH),
    spread: engine.spread(SWITCH, { chemicals: { IPTG: 1 } }, { count: 8, noise: 0.15, seed: 7 }),
  });
  /* "Readings" sits beside the line, so the line itself gets the rest of the budget. */
  assert.ok(words.count(card.line) + 1 <= words.LIMIT, card.line);
  const keys = card.rows.map((r) => r.key);
  assert.deepEqual(keys, ['strength', 'response', 'leak', 'ratio', 'reliability', 'resources']);
  for (const row of card.rows) {
    assert.ok(row.value && row.detail, row.key + ' says nothing');
  }
});

test('an always-on circuit drops the two switch rows and keeps the rest', () => {
  const card = measures.card({ result: engine.simulate(STRONG), name: 'GFP', off: engine.simulate(STRONG) });
  assert.deepEqual(card.rows.map((r) => r.key), ['strength', 'response', 'resources']);
});

test('the lab book has a page on what the measures mean', () => {
  const page = labbook.getPage('measuring');
  assert.ok(page, 'no measuring page');
  const text = page.body.concat(page.inSplice).join(' ');
  for (const word of ['Response time', 'background', 'on/off ratio', 'load']) {
    assert.ok(text.includes(word), 'the page never says ' + word);
  }
});
