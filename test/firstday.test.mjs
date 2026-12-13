/*
 * The first day: the lesson-one script, what it opens up beat by beat, the note by the
 * rail that ticks itself, and Mirren's nudges.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const firstday = require('../js/firstday.js');

test('the first-day module touches neither window nor document', () => {
  const raw = readFileSync(new URL('../js/firstday.js', import.meta.url), 'utf8');
  /*
   * Strip comments and quoted copy, so the rule is about the code rather than the prose
   * about it or the lines people say. Ode asks someone to open a window.
   */
  const source = raw
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '')
    .replace(/'(?:[^'\\]|\\.)*'/g, "''");
  assert.equal(/\bdocument\b/.test(source), false, 'firstday.js must not use document');
  assert.equal(/\bwindow\b/.test(source), false, 'firstday.js must not use window');
  assert.equal(/\blocalStorage\b/.test(source), false, 'firstday.js must not use localStorage');
});

/* ------------------------------------------------------------------- the beats */

test('only the starter drawer and the bench are open on the first beat', () => {
  const v = firstday.visible(firstday.start(null));
  assert.deepEqual(v.drawers, ['start']);
  assert.deepEqual(v.stations, ['bench']);
});

test('each beat opens at least as much as the one before it', () => {
  let seen = 0;
  let state = firstday.start(null);
  for (const beat of firstday.BEATS) {
    state = firstday.goTo(state, beat.id);
    const open = firstday.visible(state).drawers.length + firstday.visible(state).stations.length;
    assert.ok(open >= seen, beat.id + ' takes something away');
    seen = open;
  }
});

test('placing the gene opens the stop drawer', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  assert.ok(firstday.visible(s).drawers.includes('stop'));
});

test('the incubator opens only once there is a stop on the rail', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  assert.equal(firstday.visible(s).stations.includes('incubator'), false);
  s = firstday.advance(s, { kind: 'placed', role: 'stop' });
  assert.ok(firstday.visible(s).stations.includes('incubator'));
});

test('the scope opens once the tube has been incubated', () => {
  let s = firstday.start(null);
  for (const role of ['start', 'make', 'stop']) s = firstday.advance(s, { kind: 'placed', role });
  s = firstday.advance(s, { kind: 'sealed' });
  s = firstday.advance(s, { kind: 'incubated' });
  assert.ok(firstday.visible(s).stations.includes('scope'));
});

test('the lesson is only done once the cell has been seen glowing', () => {
  let s = firstday.start(null);
  for (const role of ['start', 'make', 'stop']) s = firstday.advance(s, { kind: 'placed', role });
  s = firstday.advance(s, { kind: 'sealed' });
  s = firstday.advance(s, { kind: 'incubated' });
  assert.equal(firstday.done(s), false);
  s = firstday.advance(s, { kind: 'glowed' });
  assert.equal(firstday.done(s), true);
});

test('the conditions bench is uncovered only at the very end', () => {
  let s = firstday.start(null);
  assert.equal(firstday.visible(s).stations.includes('conditions'), false);
  for (const role of ['start', 'make', 'stop']) s = firstday.advance(s, { kind: 'placed', role });
  s = firstday.advance(s, { kind: 'sealed' });
  s = firstday.advance(s, { kind: 'incubated' });
  s = firstday.advance(s, { kind: 'glowed' });
  assert.ok(firstday.visible(s).stations.includes('conditions'));
});

/* -------------------------------------------------------------------- the note */

test('the note is pinned up from the first beat and starts unticked', () => {
  const note = firstday.visible(firstday.start(null)).note;
  assert.equal(note.title, 'Make it glow.');
  assert.equal(note.ticked, 0);
  assert.ok(note.lines.length >= 2);
});

test('the note gains its first tick when a gene joins a starter', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  assert.equal(firstday.visible(s).note.ticked, 0);
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  assert.equal(firstday.visible(s).note.ticked, 1);
});

test('a ticked line never unticks', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  s = firstday.advance(s, { kind: 'lifted', role: 'make' });
  assert.equal(firstday.visible(s).note.ticked, 1);
});

test('the last line ticks when the cell glows', () => {
  let s = firstday.start(null);
  for (const role of ['start', 'make', 'stop']) s = firstday.advance(s, { kind: 'placed', role });
  s = firstday.advance(s, { kind: 'sealed' });
  s = firstday.advance(s, { kind: 'incubated' });
  s = firstday.advance(s, { kind: 'glowed' });
  const note = firstday.visible(s).note;
  assert.equal(note.ticked, note.lines.length);
});

/* ------------------------------------------------------------------ the voices */

test('nobody ever says more than two lines at once', () => {
  for (const beat of firstday.BEATS) {
    for (const said of beat.lines || []) {
      assert.ok(said.lines.length <= 2, beat.id + ': ' + said.who + ' says too much at once');
    }
  }
});

test('only Mirren and Ode speak in lesson one', () => {
  for (const beat of firstday.BEATS) {
    for (const said of beat.lines || []) {
      assert.ok(['mirren', 'ode'].includes(said.who), said.who);
    }
  }
});

/* ------------------------------------------------------------------- the nudge */

test('a nudge waits twenty seconds and then escalates to being told', () => {
  const s = firstday.start(null);
  assert.equal(firstday.nudge(s, 5), null);
  const first = firstday.nudge(s, 20);
  assert.ok(first);
  const told = firstday.nudge(firstday.nudged(firstday.nudged(s)), 20);
  assert.ok(told);
  assert.notEqual(told, first);
});

/* -------------------------------------------------------------------- the save */

test('a saved state restores the same beat and the same ticks', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  const again = firstday.start(firstday.save(s));
  assert.deepEqual(firstday.save(again), firstday.save(s));
  assert.equal(firstday.visible(again).note.ticked, 1);
});

test('a saved state from a future version does not throw', () => {
  const s = firstday.start({ beat: 'nothing-like-this', ticks: 'rubbish', nudges: -4 });
  assert.ok(firstday.visible(s).note);
});

test('advancing never changes the state it was given', () => {
  const s = firstday.start(null);
  firstday.advance(s, { kind: 'placed', role: 'start' });
  assert.deepEqual(firstday.save(s), firstday.save(firstday.start(null)));
});
