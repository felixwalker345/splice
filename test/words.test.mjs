/*
 * Rule 10: no more than 12 words on screen at once (js/words.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const words = require('../js/words.js');

test('every hand-written headline fits the budget', () => {
  for (const [code, line] of Object.entries(words.SHORT)) {
    assert.ok(words.count(line) <= words.LIMIT, code + ': ' + line);
  }
});

test('every problem the model can report has a headline', () => {
  const src = readFileSync(new URL('../js/engine.js', import.meta.url), 'utf8');
  const codes = [...src.matchAll(/code: '([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(codes.length > 10);
  for (const code of codes) assert.ok(words.SHORT[code], code);
});

test('any text comes out as a short line, with the rest kept', () => {
  const long = 'Some of the reading gets past Stop here, weak and into what follows. ' +
    'Use a strong Stop here block to hold it back.';
  const said = words.shorten(long);
  assert.ok(words.count(said.line) <= words.LIMIT, said.line);
  assert.equal(said.detail, long);
  assert.deepEqual(words.shorten('Green glow above 300 AU.'), { line: 'Green glow above 300 AU.', detail: null });
  const run = words.shorten('a b c d e f g h i j k l m n o p');
  assert.ok(words.count(run.line) <= words.LIMIT);
});

test('each tutorial bubble shows 12 words or fewer, the rest behind Why?', () => {
  const tutorial = require('../js/tutorial.js');
  for (const step of tutorial.STEPS) {
    const shown = words.count(step.title) + words.count(step.text);
    assert.ok(shown <= words.LIMIT, step.id + ' shows ' + shown + ' words');
  }
});

test('every goal on the strip fits the budget and never breaks off', async () => {
  const lessons = (await import('../js/lessons.js')).default;
  for (const l of lessons.LESSONS) {
    const g = words.goalLine(l);
    assert.ok(words.count(g.line) <= words.LIMIT, l.id + ': ' + g.line);
    assert.ok(!g.line.endsWith('…'), l.id + ' breaks off: ' + g.line);
  }
});

test('a run report shows one row: an error first, then a model warning, else the first', () => {
  const good = { kind: 'good', text: 'GFP settles at 937 AU.' };
  const xp = { kind: 'good', text: '150 XP.' };
  const warn = { kind: 'warning', text: 'The reading never stops.', code: 'no-terminator' };
  const miss = { kind: 'warning', text: 'Star missed: load.' };
  const err = { kind: 'error', text: 'Nothing starts.', code: 'no-promoter' };
  assert.equal(words.lead([good, xp]).row, good);
  assert.equal(words.lead([good, miss, warn]).row, warn);
  assert.equal(words.lead([good, warn, err]).row, err);
  assert.equal(words.lead([good, warn, err]).rest.length, 2);
  assert.equal(words.lead([]).row, null);
  /* A level's nudge leads over the plain reading, but never over an error. */
  const nudge = { kind: 'warning', mark: '→', text: 'One stretch is reading on its own.', lead: true };
  assert.equal(words.lead([good, nudge]).row, nudge);
  assert.equal(words.lead([good, nudge, warn]).row, nudge);
  assert.equal(words.lead([good, nudge, err]).row, err);
  assert.equal(words.lead([good, nudge]).rest.length, 1);
});

test('the level-passed line fits the budget whatever it carries', () => {
  const cases = [
    { gained: 150, badges: [{}, {}], missed: ['Cell load 0.4 or less'] },
    { gained: 25, badges: [], missed: [] },
    { gained: 0, badges: [{}], missed: ['GFP above 300 AU with no IPTG and no sugar in the dish at all'] },
  ];
  for (const n of cases) assert.ok(words.count(words.passLine(n)) <= words.LIMIT, words.passLine(n));
  assert.equal(words.passLine(cases[0]), '+150 XP, 2 achievements. Next star: cell load 0.4 or less.');
});

test('a line beside a heading leaves room for the heading', () => {
  const said = words.shorten('one two three four five six seven eight nine ten eleven twelve', null, 8);
  assert.ok(words.count(said.line) <= 8, said.line);
  assert.ok(said.detail);
});

test('every chapter set-up on the map comes down to one line that does not break off', async () => {
  const story = (await import('../js/story.js')).default;
  const lessons = (await import('../js/lessons.js')).default;
  for (const c of lessons.CHAPTERS) {
    const full = ((story.chapterStory(c.id) || '') + ' ' + (c.blurb || '')).trim();
    if (!full) continue;
    const line = words.chapterLine(c.id, full).line;
    assert.ok(words.count(line) <= words.LIMIT, c.id + ': ' + line);
    assert.ok(!line.endsWith('…'), c.id + ' breaks off: ' + line);
  }
});

test('every briefing idea has its own line within the budget', async () => {
  const story = (await import('../js/story.js')).default;
  const lessons = (await import('../js/lessons.js')).default;
  for (const l of lessons.LESSONS) {
    for (const b of story.briefingsFor(l.id)) {
      const said = words.ideaLine(b);
      assert.ok(words.IDEAS[b.id], b.id + ' has no short line');
      assert.ok(words.count(said.line) <= words.LIMIT, b.id + ': ' + said.line);
    }
  }
});
