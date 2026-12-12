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

/* ---------------------------------------------------------------- the notebook */

const shelf = require('../js/shelf.js');

test('a kept build remembers what it made and whether it worked', () => {
  const e = shelf.createEntry({
    construct: ['J23119', 'B0034', 'GFP', 'B0015'], source: 1,
    levels: { GFP: 937.4, '<b>': 3, RFP: NaN, cI: -1 }, worked: true,
  });
  assert.deepEqual(e.levels, { GFP: 937 });
  assert.equal(e.worked, true);
  assert.match(shelf.summarise(e), /made GFP 937 AU/);
  /* An old shelf with neither field still reads. */
  const old = shelf.parse(JSON.stringify({ entries: [{ construct: ['J23119'], source: 2 }] }));
  assert.deepEqual(old[0].levels, {});
  assert.equal(old[0].worked, false);
  /* And both survive a save. */
  const back = shelf.parse(shelf.serialise([e]))[0];
  assert.deepEqual(back.levels, { GFP: 937 });
  assert.equal(back.worked, true);
});

test('the notebook reads the shelf by level, what worked first, sandbox last', () => {
  const list = [
    shelf.createEntry({ construct: ['a'], source: 0, at: 9 }),
    shelf.createEntry({ construct: ['b'], source: 5, sourceTitle: 'Fix it', at: 8 }),
    shelf.createEntry({ construct: ['c'], source: 5, at: 1, worked: true }),
    shelf.createEntry({ construct: ['d'], source: 2, at: 3 }),
  ];
  const book = shelf.notebook(list);
  assert.deepEqual(book.map(function (g) { return g.source; }), [2, 5, 0]);
  assert.equal(book[2].title, 'The sandbox');
  assert.deepEqual(shelf.forSource(list, 5).map(function (e) { return e.construct[0]; }), ['c', 'b']);
});
