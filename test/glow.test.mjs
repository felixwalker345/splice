/*
 * The line about a light that has not lit up yet (js/glow-note.js), and the cell view
 * drawing the protein apart from the light it gives off (js/scope.js).
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');
const engine = require('../js/engine.js');
const words = require('../js/words.js');

/* The note is a browser file hanging off app.on('run'); this is the seam it hangs on. */
function hook() {
  const hooks = Object.create(null);
  globalThis.Splice = {
    parts: require('../js/parts.js'),
    app: {
      on: function (name, fn) { hooks[name] = fn; },
      naming: function () { return 'plain'; },
    },
  };
  new Function(read('js', 'glow-note.js'))();
  assert.equal(typeof hooks.run, 'function', 'glow-note.js registers a run hook');
  return hooks.run;
}

const lineFor = (ids) => {
  const result = engine.simulate(ids);
  const lines = hook()({ result: result, construct: ids });
  return { result: result, lines: lines };
};

test('a slow red is still half dark at the end, and the run says so', () => {
  const { result, lines } = lineFor(['J23100', 'B0034', 'mCherry', 'B0010']);
  assert.equal(lines.length, 1);
  const line = lines[0];
  assert.equal(line.kind, 'warning');
  assert.equal(line.code, 'glow');
  /* The numbers said are the run's own, not a sum worked out in the note. */
  const there = Math.round(result.final.mCherry);
  const glowing = Math.round(result.litFinal.mCherry);
  assert.ok(glowing < there * 0.85, 'the test strand should be well behind: ' + glowing + ' of ' + there);
  assert.match(line.text, new RegExp('holds ' + there + ' AU'));
  assert.match(line.text, new RegExp('only ' + glowing + ' AU'));
  assert.match(line.text, new RegExp(Math.round(100 * glowing / there) + '% of it'));
  /* And how long it takes, in the plain words the game uses. */
  assert.match(line.text, new RegExp('about ' + Math.round(result.matures[0].minutes) + ' minutes to half light up'));
  assert.match(line.text, /shared out between daughter cells/);
  assert.ok(!/chromophore|maturation|fluoroph/i.test(line.text), 'no jargon the game has not taught');
});

test('the line it leads with keeps to the word budget (rule 10)', () => {
  const { lines } = lineFor(['J23100', 'B0034', 'mCherry', 'B0010']);
  const said = words.shorten(lines[0].text, lines[0].code);
  assert.ok(words.count(said.line) <= words.LIMIT, said.line);
  assert.ok(said.detail, 'the rest of it is kept behind the line');
});

test('nothing matures, nothing is said', () => {
  /* A protein that is not a light at all. */
  const { result, lines } = lineFor(['J23100', 'B0034', 'LacI', 'B0010']);
  assert.deepEqual(Object.keys(result.lit), []);
  assert.equal(result.matures.length, 0);
  assert.equal(lines, null);
});

test('a light that has caught up by the end is left alone', () => {
  /* GFPmut3 folds in minutes, so after a four-hour run nearly all of it glows. */
  const { result, lines } = lineFor(['J23100', 'B0034', 'GFP', 'B0010']);
  assert.ok(result.matures.length, 'GFP matures');
  assert.ok(result.litFinal.GFP / result.final.GFP > 0.85);
  assert.equal(lines, null);
});

test('one line per protein, however many genes make it', () => {
  const ids = ['J23100', 'B0034', 'mCherry', 'B0010', 'J23100', 'B0034', 'mCherry', 'B0010'];
  const { lines } = lineFor(ids);
  assert.equal(lines.length, 1);
});

test('the cell view draws the protein apart from the light it gives off', () => {
  const src = read('js', 'scope.js');
  /* The share comes from the run's own lit lines, never from a sum in the drawing. */
  assert.match(src, /f\.run && f\.run\.lit/);
  assert.match(src, /glowFrac = frac \* litShare/);
  /* The light follows what is glowing; the body's colour follows what is there. */
  assert.match(src, /const g = glowFrac \* breath/);
  assert.match(src, /const body = frac \* breath/);
  assert.ok(src.split('\n').length < 800, 'scope.js stays under 800 lines (rule 15)');
});

test('the note is loaded in the page, beside the other run lines', () => {
  const html = read('index.html');
  assert.ok(html.includes('src="js/glow-note.js"'));
  assert.ok(html.indexOf('src="js/app.js"') < html.indexOf('src="js/glow-note.js"'),
    'the note hangs off the hook seam, so it loads after app.js');
});

test('the note touches nothing but the hook seam, so app.js keeps shrinking (rule 15)', () => {
  const src = read('js', 'glow-note.js');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(src.includes(banned), false, 'glow-note.js must not use ' + banned);
  }
});
