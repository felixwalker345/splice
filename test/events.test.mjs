import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const E = require('../js/events.js');
const daily = require('../js/daily.js');
const W = require('../js/world.js');

test('events is pure', () => {
  const src = readFileSync(new URL('../js/events.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /\bwindow\b|\bdocument\b/);
});

test('three events a year, apart, inside the year', () => {
  assert.equal(E.EVENTS.length, 3);
  let end = 0;
  for (const e of E.EVENTS) {
    assert.ok(e.start > end, e.id + ' overlaps the one before');
    end = e.start + e.days - 1;
    assert.ok(end <= E.YEAR);
    for (const k of e.kinds) assert.ok(daily.KINDS.includes(k), k);
  }
});

test('on() and next() follow the calendar, year after year', () => {
  assert.equal(E.on(1), null);
  assert.equal(E.on(8).event.id, 'fair');
  assert.equal(E.on(10).left, 1);
  assert.equal(E.on(11), null);
  assert.equal(E.on(30 + 18).event.id, 'conference');
  assert.equal(E.on(30 + 18).year, 2);
  assert.deepEqual([E.next(1).event.id, E.next(1).inDays], ['fair', 7]);
  assert.deepEqual([E.next(29).event.id, E.next(29).inDays, E.next(29).year], ['fair', 9, 2]);
});

test('each event sets three puzzles of its own kinds, different each year and from the dailies', () => {
  for (const e of E.EVENTS) {
    const one = E.puzzlesFor(e.id, 1), two = E.puzzlesFor(e.id, 2);
    assert.equal(one.length, E.PUZZLES);
    for (const p of one) assert.ok(e.kinds.includes(p.kind));
    assert.notDeepEqual(one.map((p) => p.key), two.map((p) => p.key));
    for (const p of one) assert.ok(p.key > '2030', 'cut from a far date, not a real daily');
    const level = E.levelFor(e.id, 1, 0);
    assert.equal(level.custom, true);
    assert.equal(level.daily, undefined);
    assert.equal(level.event.key, e.id + ':1:0');
  }
});

test('solving pays once, and the third solve wins the prize once', () => {
  let r = E.solve(null, 'fair', 1, 0);
  assert.equal(r.coins, E.PAY); assert.equal(r.won, null);
  r = E.solve(r.record, 'fair', 1, 0);
  assert.equal(r.coins, 0);
  r = E.solve(r.record, 'fair', 1, 1);
  r = E.solve(r.record, 'fair', 1, 2);
  assert.equal(r.won.id, 'fair');
  assert.equal(E.solve(r.record, 'fair', 1, 2).won, null);
  assert.equal(E.solvedCount(r.record, 'fair', 2), 0);
});

test('sanitise keeps only real keys', () => {
  assert.deepEqual(E.sanitise({ solved: { 'fair:1:0': true, 'nope:1:0': true, 'fair:x': true }, won: { 'fair:1': true } }),
    { v: 1, solved: { 'fair:1:0': true }, won: { 'fair:1': true } });
});

test('the stand stands on the campus, out of the way', () => {
  const booth = W.ROOMS.campus.props.find((p) => p.id === 'booth');
  assert.equal(booth.event, true);
  assert.equal(booth.use, 'event-open');
});
