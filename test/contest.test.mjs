/*
 * The bench-off: four scored competitions. Every entry is a real construct scored by
 * the engine, every ladder can be beaten, and nothing leaves the machine.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const contest = require('../js/contest.js');
const engine = require('../js/engine.js');
const lessons = require('../js/lessons.js');

test('every entry on every ladder is a circuit that works', () => {
  for (const event of contest.EVENTS) {
    assert.ok(event.entries.length >= 3, event.id + ' has too short a ladder');
    for (const entry of event.entries) {
      assert.equal(engine.validate(entry.construct, {}).errors.length, 0, event.id + ': ' + entry.name + "'s entry has errors");
      assert.ok(contest.scoreOf(event, entry.construct) > 0, event.id + ': ' + entry.name + ' scores nothing');
      for (const id of entry.construct) {
        assert.ok(event.bench.indexOf(id) !== -1, event.id + ': ' + entry.name + ' used ' + id + ', which is not on the bench');
      }
    }
  }
});

test('every ladder can be beaten, so the table is worth entering', () => {
  const beats = {
    'per-block': ['J23119', 'B0034', 'sfGFP'],
    'both-colours': ['J23119', 'B0034', 'sfGFP', 'J23119', 'B0034', 'RFP', 'B0015'],
    widest: ['pLac', 'B0034', 'sfGFP', 'B0015'],
    quickest: ['J23119', 'B0034', 'GFP', 'B0015'],
  };
  for (const event of contest.EVENTS) {
    const answer = beats[event.id];
    assert.ok(answer, 'no known way to beat ' + event.id);
    assert.ok(
      contest.scoreOf(event, answer) > contest.markToBeat(event),
      event.id + ' cannot be beaten: the mark is ' + contest.markToBeat(event)
    );
  }
});

test('a broken or empty construct scores nothing rather than throwing', () => {
  for (const event of contest.EVENTS) {
    assert.equal(contest.scoreOf(event, []), 0);
    assert.equal(contest.scoreOf(event, ['B0034', 'GFP']), 0, event.id + ' scored a construct with no starter');
  }
});

test('scores come from the engine, so the ladder follows the simulation', () => {
  const event = contest.eventById('per-block');
  const strong = ['J23119', 'B0034', 'GFP', 'B0015'];
  const expected = engine.simulate(strong, {}).final.GFP / strong.length;
  assert.ok(Math.abs(contest.scoreOf(event, strong) - expected) < 0.001);
});

test('the ladder puts you in by score, and marks your row', () => {
  const event = contest.eventById('per-block');
  const top = contest.markToBeat(event);
  const rows = contest.ladder(event, { score: top + 10, blocks: 3 });
  assert.equal(rows[0].you, true);
  assert.equal(rows[0].place, 1);
  const low = contest.ladder(event, { score: 1, blocks: 9 });
  assert.equal(low[low.length - 1].you, true);
  /* No entry of your own, no row of your own. */
  assert.equal(contest.ladder(event, null).some(function (r) { return r.you; }), false);
});

test('a level built from an event is open, and asks you to beat the mark', () => {
  for (const event of contest.EVENTS) {
    const level = contest.levelFor(event);
    assert.equal(level.custom, true);
    assert.equal(level.contest, event.id);
    assert.equal(level.objectives.length, 1);
    assert.deepEqual(level.unlocks.slice(), event.bench.slice());
    assert.equal(level.seed.length, 0, event.id + ' seeds the bench; an open build should not');

    const beating = event.entries[0].construct;
    const runs = contest.runsOf(event, beating);
    const ctx = { construct: beating.slice(), runs: runs, result: runs[runs.length - 1], validation: engine.validate(beating, {}) };
    assert.ok(level.objectives[0].progress(ctx), event.id + ' shows no score');
  }
});

test('only a better score is kept, and nonsense never reaches the board', () => {
  let record = contest.sanitise(null);
  let out = contest.post(record, 'per-block', 100, ['a', 'b']);
  assert.equal(out.kept, true);
  record = out.record;
  assert.equal(record.best['per-block'].blocks, 2);

  out = contest.post(record, 'per-block', 90, ['a']);
  assert.equal(out.kept, false, 'a worse score took the board');
  out = contest.post(record, 'per-block', 120, ['a', 'b', 'c']);
  assert.equal(out.kept, true);
  assert.equal(out.record.best['per-block'].score, 120);

  const dirty = contest.sanitise({ best: { 'per-block': { score: 'lots' }, nope: { score: 5 }, widest: { score: 7, blocks: 4, construct: ['pLac', 3] } } });
  assert.equal(dirty.best['per-block'], undefined);
  assert.equal(dirty.best.nope, undefined);
  assert.deepEqual(dirty.best.widest.construct, ['pLac']);
});

test('an event is posted only once its bench has been handed out', () => {
  const grantedBy = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const id of lesson.unlocks || []) if (!grantedBy.has(id)) grantedBy.set(id, lesson.id);
  }
  for (const event of contest.EVENTS) {
    for (const id of event.bench) {
      const at = grantedBy.get(id);
      assert.ok(at !== undefined, event.id + ': no lesson grants ' + id);
      assert.ok(at <= event.after, event.id + ' opens after ' + event.after + ' levels but needs ' + id + ' from level ' + at);
    }
  }
  assert.equal(contest.openEvents(0).length, 0);
  assert.equal(contest.openEvents(99).length, contest.EVENTS.length);
});

test('the module is pure, and nothing in it talks to a network', () => {
  const src = require('node:fs').readFileSync(new URL('../js/contest.js', import.meta.url), 'utf8');
  for (const word of ['document', 'localStorage', 'window.', 'fetch(', 'XMLHttpRequest', 'WebSocket']) {
    assert.equal(src.includes(word), false, 'js/contest.js mentions ' + word);
  }
  const ui = require('node:fs').readFileSync(new URL('../js/contest-ui.js', import.meta.url), 'utf8');
  for (const word of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'navigator.send']) {
    assert.equal(ui.includes(word), false, 'js/contest-ui.js mentions ' + word);
  }
});
