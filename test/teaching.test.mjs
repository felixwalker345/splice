/*
 * The teaching pass: the step-through replay reads a traced run, so the trace must
 * leave the run itself exactly as it was and follow every starter through it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');

const INVERTER = ['pLac', 'B0034', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
const SPLASH = [{ from: 60, to: 240, add: { IPTG: 1 } }];

test('a trace follows every starter at every step of the run', () => {
  const run = engine.simulate(INVERTER, { trace: true, events: SPLASH });
  assert.equal(run.unitSeries.length, run.units.length);
  for (const line of run.unitSeries) assert.equal(line.length, run.time.length);
  /* Before the splash pLac is held shut by the host's LacI; after it, wide open. */
  assert.ok(run.unitSeries[0][100] < 0.1);
  assert.ok(run.unitSeries[0][1000] > 0.9);
  /* And pTet follows a step behind, shut once TetR has built up. */
  assert.ok(run.unitSeries[1][0] > 0.9);
  assert.ok(run.unitSeries[1][1200] < 0.01);
  /* The last sample is the reading the run already reports. */
  run.unitSeries.forEach(function (line, u) {
    assert.ok(Math.abs(line[line.length - 1] - run.unitActivity[u]) < 1e-9);
  });
});

test('tracing a run changes nothing in it', () => {
  const plain = engine.simulate(INVERTER, { events: SPLASH });
  const traced = engine.simulate(INVERTER, { trace: true, events: SPLASH });
  assert.equal(plain.unitSeries, null);
  assert.deepEqual(traced.final, plain.final);
  assert.deepEqual(traced.series, plain.series);
});

test('the bench has the replay controls the app looks for', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['replay', 'replay-play', 'replay-back', 'replay-step', 'replay-scrub',
    'replay-time', 'replay-chart', 'replay-now']) {
    assert.ok(html.includes('id="' + id + '"'), id);
  }
});

/* ---------------------------------------------------------------- the glossary */

const labbook = require('../js/labbook.js');

test('every glossary word points at a real lab book page', () => {
  for (const id of Object.keys(labbook.TERMS)) {
    assert.ok(labbook.getPage(id), id);
    assert.ok(labbook.define(id).summary.length > 0, id);
  }
});

test('glossary words are marked once each, longest first, and only whole words', () => {
  const pieces = labbook.markTerms(
    'The polymerase reads the transcription unit; a blocker holds the promoter. ' +
    'Promoter again, then pLac and GFP at 40 AU. A geneticist is not a gene.'
  );
  const marked = pieces.filter(function (p) { return p.id; });
  assert.deepEqual(marked.map(function (p) { return p.text; }),
    ['polymerase', 'transcription unit', 'blocker', 'promoter', 'pLac', 'GFP', 'AU', 'gene']);
  assert.equal(marked.find(function (p) { return p.text === 'blocker'; }).id, 'repressor');
  /* Nothing is lost: the pieces put back together are the text. */
  assert.equal(pieces.map(function (p) { return p.text; }).join(''),
    'The polymerase reads the transcription unit; a blocker holds the promoter. ' +
    'Promoter again, then pLac and GFP at 40 AU. A geneticist is not a gene.');
});

test('a word already marked in the same block is not marked again', () => {
  const seen = new Set();
  labbook.markTerms('a promoter', seen);
  const second = labbook.markTerms('another promoter', seen);
  assert.ok(second.every(function (p) { return !p.id; }));
});

test('a definition follows the naming in use', () => {
  assert.equal(labbook.define('rbs', 'plain').title, 'Start here blocks');
  assert.equal(labbook.define('rbs', 'lab').title, 'Ribosome entry sites');
  assert.equal(labbook.define('nope'), null);
});
