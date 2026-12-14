/*
 * Tests for the storyline and the first-time explanations. Run with:  node --test
 *
 * The story is colour and the briefings are explanation, and the rules that keep them
 * honest are testable: every level has a line, every idea is introduced exactly once
 * and before it is needed, and a briefing never tells the player the answer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { readFileSync } from 'node:fs';

import story from '../js/story.js';
import lessons from '../js/lessons.js';

/* ---------------------------------------------------------------- story */

test('every built level has a line of story', () => {
  for (const lesson of lessons.LESSONS) {
    const line = story.storyFor(lesson.id);
    assert.ok(line, 'level ' + lesson.id + ' has a story line');
    assert.ok(line.length > 40, 'level ' + lesson.id + ' says something');
  }
});

test('every chapter has a line, and the sandbox has one too', () => {
  for (const chapter of lessons.CHAPTERS) {
    assert.ok(story.chapterStory(chapter.id), 'chapter ' + chapter.id + ' has a line');
  }
  assert.ok(story.SANDBOX_STORY.length > 20);
  assert.ok(story.OPENING.lines.length > 0);
});

test('the story names nothing that does not exist', () => {
  assert.equal(story.storyFor(99), null);
  assert.equal(story.chapterStory(99), null);
});

test('the story never carries an instruction the player needs', () => {
  /* Colour, not teaching: a story line must not name a part id. */
  const partIds = ['J23119', 'J23106', 'J23117', 'pLac', 'pTet', 'pBAD', 'B0034',
    'B0032', 'B0031', 'B0015', 'B0010'];
  for (const lesson of lessons.LESSONS) {
    const line = story.storyFor(lesson.id);
    for (const id of partIds) {
      assert.ok(line.indexOf(id) === -1, 'level ' + lesson.id + ' story avoids ' + id);
    }
  }
});

/* ------------------------------------------------------------ briefings */

test('every teaching level introduces at least one idea, and every idea exists', () => {
  for (const lesson of lessons.LESSONS) {
    const items = story.briefingsFor(lesson.id);
    /* A boss teaches nothing new on purpose: it asks for what you already know. */
    if (lesson.boss) {
      assert.equal(items.length, 0, 'a boss introduces no new idea');
      continue;
    }
    assert.ok(items.length > 0, 'level ' + lesson.id + ' introduces something');
    for (const item of items) {
      assert.equal(typeof item.line, 'string');
      assert.ok(item.title.length > 3, item.id + ' has a title');
      assert.ok(item.line.length > 40, item.id + ' explains itself');
      assert.ok(item.lab, item.id + ' points at a lab book page');
    }
  }
});

test('an idea is introduced once, on one level only', () => {
  const seen = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const item of story.briefingsFor(lesson.id)) {
      assert.equal(
        seen.has(item.id), false,
        item.id + ' is introduced on level ' + lesson.id + ' and again on ' + seen.get(item.id)
      );
      seen.set(item.id, lesson.id);
    }
  }
  /* Nothing is written and then never shown. */
  for (const item of story.BRIEFINGS) {
    assert.ok(seen.has(item.id), item.id + ' is introduced somewhere');
  }
});

test('an idea is introduced no later than the level that leans on it', () => {
  const where = Object.create(null);
  for (const lesson of lessons.LESSONS) {
    for (const item of story.briefingsFor(lesson.id)) where[item.id] = lesson.id;
  }
  /* Each of these is the level whose goal cannot be met without the idea. */
  const needed = {
    unit: 1, reporter: 1, repressor: 2, inducer: 2, sensing: 3, 'two-genes': 3,
    activator: 4, scent: 4, feedback: 5, debugging: 5, band: 6, budget: 7,
    'two-inputs': 8, routing: 9, dose: 10, noise: 10,
  };
  for (const id of Object.keys(needed)) {
    assert.ok(where[id] !== undefined, id + ' is introduced');
    assert.ok(where[id] <= needed[id], id + ' arrives by level ' + needed[id]);
  }
});

test('a briefing explains the idea without handing over the answer', () => {
  const partIds = ['J23119', 'J23106', 'J23117', 'pLac', 'pTet', 'pBAD', 'B0034',
    'B0032', 'B0031', 'B0015'];
  for (const item of story.BRIEFINGS) {
    for (const id of partIds) {
      assert.ok(item.line.indexOf(id) === -1, item.id + ' avoids naming ' + id);
    }
  }
});

test('briefings accumulate, which is what a reference page wants', () => {
  const throughOne = story.briefingsThrough(1);
  const throughTwo = story.briefingsThrough(2);
  assert.deepEqual(throughOne, story.briefingsFor(1));
  assert.ok(throughTwo.length > throughOne.length);
  for (const item of throughOne) {
    assert.ok(throughTwo.indexOf(item) !== -1, 'nothing met is forgotten later');
  }
  assert.equal(story.briefingsThrough(0).length, 0);
  const last = Math.max(...lessons.LESSONS.map((l) => l.id));
  assert.equal(
    story.briefingsThrough(last).length, story.BRIEFINGS.length,
    'by the last level every idea has been met'
  );
});

test('an idea can be looked up on its own', () => {
  const one = story.briefingById('burden');
  assert.ok(one);
  assert.equal(one.id, 'burden');
  assert.equal(story.briefingById('nonsense'), null);
  assert.deepEqual(story.briefingsFor(99), []);
});

test('the opening is one short line (rule 10), and the title card has no second hook', async () => {
  const words = (await import('../js/words.js')).default;
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(words.count(story.OPENING.title + ' ' + story.OPENING.lines.join(' ')) <= words.LIMIT, 'the opening and its title share one corkboard panel');
  assert.ok(html.indexOf('title-hook') === -1, 'the tagline says it; no hook beneath it');
});
