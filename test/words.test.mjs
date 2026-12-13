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
