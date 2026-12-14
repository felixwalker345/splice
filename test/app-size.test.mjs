/*
 * Rule 15: app.js only shrinks, and files split out of it stay under 800 lines.
 * Lower APP_MAX whenever app.js gets smaller; never raise it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const APP_MAX = 3662;
const SPLIT_OUT = ['save.js', 'map-ui.js', 'labbook-ui.js', 'glyphs.js'];

function lines(name) {
  return readFileSync(new URL('../js/' + name, import.meta.url), 'utf8').split('\n').length - 1;
}

test('app.js only shrinks', () => {
  assert.ok(lines('app.js') <= APP_MAX, 'app.js has ' + lines('app.js') + ' lines, the ceiling is ' + APP_MAX);
});

test('files split out of app.js stay under 800 lines', () => {
  for (const name of SPLIT_OUT) assert.ok(lines(name) < 800, name + ' has ' + lines(name) + ' lines');
});
