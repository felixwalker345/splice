/* The tape: a cell that writes down what it saw (js/recorder.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const recorder = require('../js/recorder.js');
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const problems = require('../js/problems.js');
const labbook = require('../js/labbook.js');

const SNAP = [{ from: 60, to: 120, set: { temperature: 22 } }];
const tapeOf = (ids, options) => recorder.read(engine.simulate(ids, options || {}), ids);

test('recorder.js touches no window, document, clock or random', () => {
  const src = readFileSync(new URL('../js/recorder.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('})(function'));
  for (const banned of ['document', 'window', 'localStorage', 'Math.random', 'Date.now']) {
    assert.equal(body.includes(banned), false, banned + ' is not allowed in recorder.js');
  }
});

test('the writer names the work it comes from, and costs the cell something', () => {
  const part = recorder.writerPart();
  assert.ok(part, 'there is a writer part');
  assert.equal(part.type, 'cds');
  assert.match(part.source, /Shipman|Sheth/);
  assert.ok(part.effect.slots >= 8);
});

test('a build with no writer has nothing on its tape', () => {
  const tape = tapeOf(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.deepEqual(tape.marks, []);
  assert.equal(tape.line, 'Nothing on the tape.');
  assert.equal(recorder.writes(['J23119', 'GFP']), false);
});

test('marks are filed in order, and never more than the tape holds', () => {
  const tape = tapeOf(['J23119', 'B0034', 'Cas1Cas2', 'B0015']);
  assert.equal(tape.marks.length, tape.slots);
  assert.equal(tape.full, true);
  for (let i = 1; i < tape.marks.length; i++) {
    assert.ok(tape.marks[i] >= tape.marks[i - 1], 'the tape is filled in order');
  }
});

test('a sensor on the writer records when the thing happened, not that it did', () => {
  const tape = tapeOf(['pCold', 'B0034', 'Cas1Cas2', 'B0015'], { events: SNAP.slice() });
  assert.equal(recorder.countIn(tape, 0, 60), 0, 'nothing before the door opened');
  assert.ok(recorder.countIn(tape, 60, 150) >= 3, 'marks while it was cold');
});

test('a writer left always on fills the tape and loses the rest of the night', () => {
  const lazy = tapeOf(['J23119', 'B0034', 'Cas1Cas2', 'B0015'], {
    events: [{ from: 180, to: 240, set: { temperature: 22 } }],
  });
  assert.equal(lazy.full, true);
  assert.equal(recorder.countIn(lazy, 180, 240), 0, 'the late event is not on the tape');
  assert.match(lazy.line, /full/);
});

test('a tag on the writer keeps the record sharp enough for two events', () => {
  const twice = [
    { from: 30, to: 60, set: { temperature: 22 } },
    { from: 180, to: 210, set: { temperature: 22 } },
  ];
  const tagged = tapeOf(['pCold', 'B0034', 'Cas1Cas2', 'AAV', 'B0015'], { events: twice });
  const plain = tapeOf(['pCold', 'B0034', 'Cas1Cas2', 'B0015'], { events: twice });
  assert.ok(recorder.countIn(tagged, 180, 240) >= 1, 'the tagged one still has room to write');
  assert.equal(recorder.countIn(plain, 180, 240), 0, 'the plain one filled up first');
});

test('the tape reads back in twelve words or fewer', () => {
  for (const ids of [
    ['J23119', 'B0034', 'Cas1Cas2', 'B0015'],
    ['pCold', 'B0034', 'Cas1Cas2', 'AAV', 'B0015'],
    ['J23119', 'B0034', 'GFP', 'B0015'],
  ]) {
    const line = tapeOf(ids, { events: SNAP.slice() }).line;
    assert.ok(line.split(/\s+/).length <= 12, 'too many words: ' + line);
  }
});

for (const id of ['tape-night', 'tape-twice']) {
  test(id + ': its answer passes, and a lazy always-on writer does not', () => {
    const problem = problems.problemById(id);
    assert.ok(problem.goals.every((g) => g.kind === 'tape'));
    assert.equal(problems.judge(problem, problem.answer).solved, true);
    const lazy = problems.judge(problem, ['J23119', 'B0034', 'Cas1Cas2', 'B0015']);
    assert.equal(lazy.solved, false);
  });
}

test('the writer is kept out of the ordinary drawer, and the lab book explains it', () => {
  const part = recorder.writerPart();
  assert.equal(parts.isHidden(part), true, 'it comes with the case that needs it');
  const page = labbook.PAGES.find((p) => p.id === 'recording');
  assert.ok(page, 'there is a page on molecular recording');
  assert.ok(page.unlockedIn <= problems.problemById('tape-night').after);
});
