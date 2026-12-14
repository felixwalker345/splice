import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');
const ps = require('../js/pixel-scale.js');

function pngSize(path) {
  const b = readFileSync(join(here, '..', path));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test('the UI pixel is 3 CSS px, landing on whole device pixels', () => {
  assert.equal(ps.ui(1), 3);
  assert.equal(ps.ui(2), 3);
  for (const r of [1, 1.25, 1.5, 2, 3]) assert.ok(Number.isInteger(ps.ui(r) * r), 'dpr ' + r);
});

test('the sky covers the window at a whole scale, never a fraction', () => {
  assert.equal(ps.cover(480, 270, 1280, 800, 1), 3);
  assert.equal(ps.cover(480, 270, 1920, 1080, 1), 4);
  assert.equal(ps.cover(480, 270, 1440, 810, 1), 3);
  for (const [vw, vh, r] of [[1280, 800, 2], [1366, 768, 1.25], [1000, 700, 1.5]]) {
    const s = ps.cover(480, 270, vw, vh, r);
    assert.ok(Number.isInteger(s * r) && 480 * s >= vw && 270 * s >= vh, vw + 'x' + vh + '@' + r);
  }
});

test('nothing pixelated is stretched to cover or to a fraction', () => {
  const css = read('css', 'world-backdrop.css');
  assert.doesNotMatch(css, /\/\s*cover/);
  assert.doesNotMatch(css, /var\(--px[^)]*\)\s*\*\s*0\.\d/);
  assert.doesNotMatch(read('js', 'world-ambience.js'), /--bird|setProperty\('--px'/);
});

test('the scope draws every sprite at six units an art pixel (one UI pixel)', () => {
  const src = read('js', 'scope.js');
  const lens = pngSize('assets/bench/scope-pixel.png');
  assert.match(src, new RegExp('w: ' + lens[0] * 6));
  const body = pngSize('assets/bench/cell-body.png');
  assert.deepEqual(pngSize('assets/bench/cell-flagella.png'), body);
  assert.match(src, new RegExp('SPRITE = \\{[^}]*w: ' + body[0] * 6 + ', h: ' + body[1] * 6));
  const mini = pngSize('assets/bench/cell-peri.png');
  assert.match(src, new RegExp("cell-peri\\.png'[^}]*width: " + mini[0] * 6 + ', height: ' + mini[1] * 6));
  const partner = pngSize('assets/bench/cell-peri-partner.png');
  assert.match(src, new RegExp("cell-peri-partner\\.png'[^}]*width: " + partner[0] * 6 + ', height: ' + partner[1] * 6));
});

test('the creature draws its cell at three canvas pixels an art pixel, unscaled', () => {
  const src = read('js', 'creature-view.js');
  const body = pngSize('assets/bench/cell-body.png');
  const m = src.match(/CELL_ART = \{ w: (\d+), h: (\d+), px: (\d+)/);
  assert.ok(m);
  assert.equal(+m[1], body[0] * +m[3]);
  assert.equal(+m[2], body[1] * +m[3]);
  assert.equal(+m[3], 3);
  assert.doesNotMatch(src, /ctx\.scale\(size/);
});

test('the pixel scale loads before the world', () => {
  const html = read('index.html');
  const at = html.indexOf('src="js/pixel-scale.js"');
  assert.ok(at > 0 && at < html.indexOf('src="js/world-ambience.js"'));
});

test("the corkboard and the creator wear the room's wood and parchment", () => {
  assert.match(read('index.html'), /href="css\/corkboard-kit\.css"/);
  assert.match(read('css', 'popup-kit.css'), /\.profile-dialog, \.creator,/);
  assert.match(read('css', 'bench-kit.css'), /:has\(#map:not\(\[hidden\]\)\)\) \.app/);
  /* The creator's preview is at the world pixel: 144 by 126 art px in a 288 by 252 box. */
  assert.match(read('js', 'creator-ui.js'), /preview\.width = 144; preview\.height = 126;/);
  assert.match(read('css', 'entry.css'), /\.creator-preview \{\s*width: 288px;\s*height: 252px;/);
});

test('while the cell runs, the bench hides its editing tools and the final reading', () => {
  const css = read('css', 'bench-kit.css');
  const rule = css.match(/body:has\(#run\.is-running\) #columns :is\(([^)]*)\)/);
  assert.ok(rule, 'a running-bench rule');
  for (const id of ['#readings', '#undo', '#redo', '#bench-more', '#selection-bar']) assert.ok(rule[1].includes(id), id);
  assert.match(read('js', 'app.js'), /el\.run\.classList\.add\('is-running'\)/);
});
