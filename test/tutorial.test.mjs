/*
 * Tests for the tutorial (js/tutorial.js). Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tutorial = require('../js/tutorial.js');
const parts = require('../js/parts.js');
const lessons = require('../js/lessons.js');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('every step points at something on the page', () => {
  for (const s of tutorial.STEPS) {
    const id = /^#([a-z-]+)/.exec(s.at)[1];
    assert.ok(html.includes('id="' + id + '"'), s.id + ' points at #' + id + ', which is not in index.html');
    const part = /data-part="([^"]+)"/.exec(s.at);
    if (part) {
      assert.ok(parts.getPart(part[1]), s.id + ' names a part that does not exist');
      assert.ok(lessons.unlockedThrough(s.level).includes(part[1]), s.id + ' asks for a part level ' + s.level + ' does not give');
    }
  }
});

test('level one is hands on: build a whole stretch, then Run, nothing to just read', () => {
  const ids = tutorial.stepsFor(1).map((s) => s.id);
  assert.deepEqual(ids, ['start-here', 'recipe', 'stopper', 'run']);
});

test('a step waits until it is done, and each step waits for the player to do it', () => {
  const seen = new Set();
  const bench = (construct, result) => ({ construct, result: result || null });
  assert.equal(tutorial.nextStep(1, bench(['J23119']), seen).id, 'start-here');
  assert.equal(tutorial.nextStep(1, bench(['J23119', 'B0034', 'GFP']), seen).id, 'stopper');
  const whole = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.equal(tutorial.nextStep(1, bench(whole), seen).id, 'run');
  assert.equal(tutorial.nextStep(1, bench(whole, { ok: true }), seen), null);
  assert.equal(tutorial.nextStep(9, bench(whole), seen), null);
});

test('level 2 walks the player through swapping the starter, not adding a second one', () => {
  const seen = new Set();
  const seed = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.equal(tutorial.nextStep(2, { construct: seed, selected: null }, seen).id, 'pick-old');
  assert.equal(tutorial.nextStep(2, { construct: seed, selected: 0 }, seen).id, 'new-parts');
  assert.equal(tutorial.nextStep(2, { construct: ['pLac'].concat(seed), selected: 0 }, seen).id, 'pick-old');
  assert.equal(tutorial.nextStep(2, { construct: ['pLac', 'B0034', 'GFP', 'B0015'], selected: 0 }, seen).id, 'reagents');
});
