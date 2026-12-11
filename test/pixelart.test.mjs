/*
 * Tests for the pixel art layer. Run with:  node --test
 *
 * js/pixelart.js keeps its drawing maths pure, so the parts that decide which colour
 * a pixel gets can be checked without a browser. The rule they protect: every pixel
 * the game draws, and every colour the stylesheet names, is one of the Endesga 32.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import pixelModule from '../js/pixelart.js';

const pixel = pixelModule;
const here = dirname(fileURLToPath(import.meta.url));

const PALETTE = new Set(Object.values(pixel.ENDESGA32).map((h) => h.toLowerCase()));
const PACKED = new Set([...PALETTE].map((h) => pixel.pack(h)));

test('the palette is the thirty two Endesga colours, each once', () => {
  assert.equal(Object.keys(pixel.ENDESGA32).length, 32);
  assert.equal(PALETTE.size, 32);
});

test('every ramp is built only from palette names', () => {
  for (const [key, ramp] of Object.entries(pixel.RAMPS)) {
    assert.ok(ramp.length >= 3, key + ' is too short to shade with');
    for (const name of ramp) assert.ok(pixel.ENDESGA32[name], key + ' names ' + name);
  }
});

test('the stylesheet declares the palette and uses no other hex colour', () => {
  const css = readFileSync(join(here, '..', 'css', 'splice.css'), 'utf8');
  const used = new Set((css.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toLowerCase()));
  for (const hex of used) assert.ok(PALETTE.has(hex), hex + ' is not in Endesga 32');
  for (const hex of PALETTE) assert.ok(used.has(hex), hex + ' is not declared in :root');
  assert.equal((css.match(/#[0-9a-fA-F]{3}\b/g) || []).length, 0, 'no short hex colours');
});

test('dithering is a proper 4 by 4 ordered threshold', () => {
  const seen = new Set();
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const t = pixel.bayer(x, y);
      assert.ok(t > 0 && t < 1);
      seen.add(t);
      assert.equal(pixel.bayer(x + 4, y + 8), t, 'the pattern tiles');
    }
  }
  assert.equal(seen.size, 16);
});

test('shading ends at the ramp ends and dithers between neighbours only', () => {
  const ramp = pixel.RAMPS.warm;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      assert.equal(pixel.shadeName('warm', 0, x, y), ramp[0]);
      assert.equal(pixel.shadeName('warm', 1, x, y), ramp[ramp.length - 1]);
      const mid = pixel.shadeName('warm', 0.5, x, y);
      assert.ok([ramp[2], ramp[3]].includes(mid));
    }
  }
});

test('the chrome images use only palette colours or transparency', () => {
  const images = [
    pixel.panelTexture(32, 'panel', 7),
    pixel.frameImage(4, 16, { rivet: true }),
    pixel.frameImage(3, 10, { face: 'slate' }),
    pixel.glowImage(18, 16, 'cyan', 1),
  ];
  for (const img of images) {
    for (const word of img.data) {
      if (word === 0) continue;
      assert.ok(PACKED.has(word), 'colour ' + word.toString(16) + ' is off palette');
    }
  }
});

test('a frame has notched corners and a solid outline', () => {
  const f = pixel.frameImage(4, 16, {});
  const size = f.w;
  assert.equal(f.get(0, 0), 0, 'the very corner is cut away');
  assert.equal(f.get(size - 1, size - 1), 0);
  assert.equal(f.get(size >> 1, 0), pixel.pack(pixel.ENDESGA32.ink), 'the outline is ink');
});

test('the cell view static layer is deterministic and covers the frame', () => {
  const a = pixel.buildCellStatic();
  const b = pixel.buildCellStatic();
  assert.equal(a.value.length, pixel.ART_W * pixel.ART_H);
  assert.deepEqual(Array.from(a.value.slice(0, 500)), Array.from(b.value.slice(0, 500)));
  /* the cell is inside the left part of the frame, as in the cutaway SVG */
  assert.ok(a.cx * pixel.CELL_SCALE > pixel.LAYOUT.cell.x);
  assert.ok(a.cx * pixel.CELL_SCALE < pixel.LAYOUT.cell.x + pixel.LAYOUT.cell.w);
});

test('the pixel art layer matches the cutaway layout in app.js', () => {
  const app = readFileSync(join(here, '..', 'js', 'app.js'), 'utf8');
  const L = pixel.LAYOUT;
  assert.match(app, new RegExp('const CELL = \\{ x: ' + L.cell.x + ', y: ' + L.cell.y + ', w: ' + L.cell.w + ', h: ' + L.cell.h));
  assert.match(app, new RegExp('const BACKBONE_Y = ' + L.backbone + ';'));
  assert.match(app, new RegExp('const MRNA_Y = ' + L.mrna + ';'));
  assert.match(app, /const VIEW = \{ w: 900, h: 320 \}/);
  assert.equal(pixel.ART_W * pixel.CELL_SCALE, 900);
  assert.equal(pixel.ART_H * pixel.CELL_SCALE, 320);
});

test('torchlight flicker stays close to one', () => {
  for (let t = 0; t < 20000; t += 137) {
    const f = pixel.flicker(t, 1);
    assert.ok(f > 0.75 && f < 1.15);
  }
});
