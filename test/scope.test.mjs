import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');

test('the scope loads before app.js, which hands it the drawing', () => {
  const html = read('index.html');
  const scope = html.indexOf('src="js/scope.js"');
  assert.ok(scope > 0 && scope < html.indexOf('src="js/app.js"'));
  assert.match(read('js', 'app.js'), /Splice\.scope\.build\(/);
});

test('the scope stays a small file and draws only abstract things itself (rules 3, 15)', () => {
  const src = read('js', 'scope.js');
  assert.ok(src.split('\n').length < 800);
  for (const sprite of ['cell-body.png', 'cell-flagella.png', 'cell-peri.png', 'scope-pixel.png']) {
    assert.match(src, new RegExp('assets/bench/' + sprite.replace('.', '\\.')));
  }
});

test('the old cutaway is gone', () => {
  const app = read('js', 'app.js');
  assert.doesNotMatch(app, /const VIEW = \{ w: 900/);
  assert.doesNotMatch(read('index.html'), /cutaway-art/);
});
