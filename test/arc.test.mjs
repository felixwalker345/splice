/*
 * Tests for the storyline: that the beats hang off moments the game actually reaches,
 * that each is told once and in order, and that the arc says the same thing from the
 * first day to the last line.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import arc from '../js/arc.js';
import lessons from '../js/lessons.js';

const here = dirname(fileURLToPath(import.meta.url));

test('arc.js stays out of the browser', () => {
  const src = readFileSync(join(here, '..', 'js', 'arc.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(body.includes(banned), false, 'arc.js must not touch ' + banned);
  }
});

test('every beat hangs off a moment the game reaches', () => {
  const kinds = ['start', 'chapter', 'boss', 'term', 'glow-off', 'finale', 'epilogue'];
  const chapters = lessons.CHAPTERS.map(function (c) { return c.id; });
  const bosses = lessons.CHAPTERS.map(function (c) { return c.boss; }).filter(Boolean);
  for (const beat of arc.BEATS) {
    assert.ok(kinds.includes(beat.at.kind), beat.id + ' waits on nothing: ' + beat.at.kind);
    assert.ok(beat.title && beat.who, beat.id + ' has no title or nobody speaking');
    assert.ok(beat.lines.length >= 3, beat.id + ' is too short to be a scene');
    if (beat.at.kind === 'chapter') {
      assert.ok(chapters.includes(beat.at.key), beat.id + ' names no chapter');
    }
    if (beat.at.kind === 'boss') {
      assert.ok(bosses.includes(beat.at.key), beat.id + ' names no boss: ' + beat.at.key);
    }
  }
});

test('the arc runs from the first day to the last line, one of each ending', () => {
  const ids = arc.BEATS.map(function (b) { return b.id; });
  assert.equal(ids[0], 'first-day');
  assert.equal(ids[ids.length - 1], 'kept');
  const once = ['start', 'glow-off', 'finale', 'epilogue'];
  for (const kind of once) {
    const found = arc.BEATS.filter(function (b) { return b.at.kind === kind; });
    assert.equal(found.length, 1, 'there should be exactly one ' + kind + ' beat');
  }
  /* Chapter beats come after the chapter before them has had its boss. */
  const order = arc.BEATS.map(function (b) { return b.at; });
  const chapterAt = order.filter(function (a) { return a.kind === 'chapter'; })
    .map(function (a) { return a.key; });
  assert.deepEqual(chapterAt, [2, 3, 4, 6, 7],
    'chapter one is the opening, and chapter five is the secret drawer');
});

test('the story runs the whole campaign, not only the first half', () => {
  /* Every chapter the map teaches has an opening, bar the first (the opening) and the
     secret drawer (which has no story to tell until it is found). */
  for (const chapter of lessons.CHAPTERS) {
    if (chapter.id === 1 || chapter.secret) continue;
    assert.ok(arc.beatAt('chapter', chapter.id),
      'chapter ' + chapter.id + ' opens with no scene');
  }
  /* And every finale is answered, including the two after the midpoint. */
  for (const chapter of lessons.CHAPTERS) {
    if (!chapter.boss) continue;
    assert.ok(arc.beatAt('boss', chapter.boss),
      'boss ' + chapter.boss + ' passes with no scene');
  }
});

test('the ending waits for the last boss in the game', () => {
  const ids = arc.BEATS.map(function (b) { return b.id; });
  const bosses = lessons.CHAPTERS.map(function (c) { return c.boss; }).filter(Boolean);
  const last = Math.max.apply(null, bosses);
  const lastBossBeat = arc.beatAt('boss', last);
  const finale = arc.BEATS.findIndex(function (b) { return b.at.kind === 'finale'; });
  const epilogue = arc.BEATS.findIndex(function (b) { return b.at.kind === 'epilogue'; });
  assert.ok(ids.indexOf(lastBossBeat.id) < finale, 'the open day comes after the last boss');
  assert.ok(finale < epilogue, 'the epilogue comes last');
  /* The midpoint is a reprieve, not the verdict: the verdict is the epilogue. */
  const mid = arc.beatById('a-year-to-prove-it').lines.join(' ');
  assert.match(mid, /year/i, 'the midpoint buys time rather than ending the story');

  /* The UI has to be told which boss the ending hangs off. */
  const ui = readFileSync(join(here, '..', 'js', 'arc-ui.js'), 'utf8');
  const named = /LAST_BOSS\s*=\s*(\d+)/.exec(ui);
  assert.ok(named, 'arc-ui.js names a last boss');
  assert.equal(Number(named[1]), last, 'arc-ui.js waits on the last boss in the game');
});

test('the stakes are set on the first day and paid off at the end', () => {
  const first = arc.beatById('first-day').lines.join(' ');
  assert.match(first, /review/i, 'the first day says what is at stake');
  const open = arc.beatById('the-open-day').lines.join(' ');
  assert.match(open, /2003|windowsill|dish/i, "the open day pays off the professor's dish");
  const end = arc.beatById('kept').lines.join(' ');
  assert.match(end, /retained|kept/i, 'the ending says how the review went');
  assert.match(arc.PREMISE, /review/i);
});

test('a beat is told once, and the story so far keeps its order', () => {
  let record = arc.sanitise(null);
  assert.ok(arc.due(record, 'start'));
  record = arc.tell(record, 'first-day');
  assert.equal(arc.due(record, 'start'), null, 'the first day is not told twice');
  assert.equal(arc.isTold(record, 'first-day'), true);

  record = arc.tell(record, 'the-memo');
  record = arc.tell(record, 'word-gets-round');
  assert.deepEqual(arc.told(record).map(function (b) { return b.id; }),
    ['first-day', 'the-memo', 'word-gets-round']);
  assert.deepEqual(arc.progress(record), { told: 3, of: arc.BEATS.length });

  /* Telling it again changes nothing. */
  const again = arc.tell(record, 'the-memo');
  assert.equal(arc.told(again).length, 3);
});

test('a beat is picked by what just happened', () => {
  const record = arc.sanitise(null);
  assert.equal(arc.due(record, 'chapter', 3).id, 'cold-room-night');
  assert.equal(arc.due(record, 'boss', 102).id, 'the-offer');
  assert.equal(arc.due(record, 'boss', 999), null);
  assert.equal(arc.due(record, 'term', 1).id, 'first-review');
  assert.equal(arc.due(record, 'term', 2), null, 'not every term has a scene');
  assert.equal(arc.due(record, 'glow-off').id, 'the-glow-off');
});

test('the terms are counted, because they are the clock the review runs on', () => {
  let record = arc.sanitise(null);
  record = arc.noteTerm(record);
  assert.equal(arc.sanitise(record).terms, 1);
  record = arc.noteTerm(record);
  assert.equal(arc.sanitise(record).terms, 2);
});

test('a record from somewhere else is read as far as it makes sense', () => {
  const record = arc.sanitise({ order: ['kept', 'nope', 'kept'], told: { nope: true }, terms: -4 });
  assert.deepEqual(record.order, ['kept']);
  assert.equal(record.terms, 0);
});
