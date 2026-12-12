/*
 * The lab: the one-screen room, its pixel-art props and materials, and the pop-up
 * boxes. js/lab.js keeps its drawing and its decisions pure, so they load in Node.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import pixel from '../js/pixelart.js';
import lab from '../js/lab.js';
import ranks from '../js/ranks.js';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');
const PACKED = new Set(Object.values(pixel.ENDESGA32).map((hex) => pixel.pack(hex)));

function onlyPalette(p, label) {
  for (const word of p.data) {
    if (word === 0) continue; /* transparent */
    assert.ok(PACKED.has(word), label + ' uses a colour outside Endesga 32');
  }
}

test('every prop and material is drawn from the palette alone', () => {
  for (const [name, draw] of Object.entries(lab.PROPS)) {
    const p = draw({ running: true, chaos: true });
    assert.ok(p.w > 0 && p.h > 0, name);
    onlyPalette(p, name);
    assert.ok(p.data.some((w) => w !== 0), name + ' draws something');
  }
  for (const make of ['wallTexture', 'woodTexture', 'corkTexture', 'paperTexture', 'metalTexture']) {
    const p = lab[make]();
    onlyPalette(p, make);
    assert.ok(p.data.every((w) => w !== 0), make + ' tiles with no holes');
  }
});

test('every prop the page asks for has a drawing, at the size of its canvas', () => {
  const html = read('index.html');
  const canvases = [...html.matchAll(/data-prop="(\w+)" width="(\d+)" height="(\d+)"/g)];
  assert.ok(canvases.length >= 6);
  for (const [, name, w, h] of canvases) {
    assert.ok(lab.PROPS[name], name + ' has no drawing');
    const p = lab.PROPS[name]();
    assert.equal(p.w, Number(w), name + ' width');
    assert.equal(p.h, Number(h), name + ' height');
  }
});

test('the room is drawn smaller rather than spilling off a small window', () => {
  assert.equal(lab.fitScale(1920, 1080), 1);
  assert.equal(lab.fitScale(lab.DESIGN.w, lab.DESIGN.h), 1);
  const laptop = lab.fitScale(1366, 657);
  assert.ok(laptop < 1 && laptop > 0.75, 'a small laptop window scales the room down a little');
  assert.ok(lab.fitScale(100, 100) >= 0.5, 'never below half size');
});

test('the page cannot scroll: the room is sized to the window', () => {
  const css = read('css', 'lab.css');
  assert.match(css, /html, body \{ height: 100%; overflow: hidden; \}/);
  assert.match(css, /height: calc\(100dvh \/ var\(--fit, 1\)\)/);
});

test('lab.css adds no colour of its own', () => {
  const css = read('css', 'lab.css');
  assert.equal((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).length, 0, 'colours come from the palette variables');
});

test('the fonts are bundled, licensed, and the old ones are gone', () => {
  const css = read('css', 'splice.css') + read('css', 'lab.css');
  for (const url of css.matchAll(/url\('\.\.\/(assets\/fonts\/[^']+)'\)/g)) {
    assert.ok(existsSync(join(here, '..', url[1])), url[1] + ' is missing');
  }
  assert.match(css, /font-family: 'Jersey 10'/);
  assert.match(css, /font-family: 'Tiny5'/);
  assert.doesNotMatch(css, /Pixelify|Silkscreen/);
  assert.ok(existsSync(join(here, '..', 'assets', 'fonts', 'OFL-jersey-10.txt')));
  assert.ok(existsSync(join(here, '..', 'assets', 'fonts', 'OFL-tiny5.txt')));
  const credits = read('CREDITS.md');
  assert.match(credits, /Jersey 10/);
  assert.match(credits, /Tiny5/);
});

const passed = {
  level: 3, title: 'Two colours', passed: true, stars: 2, starsGained: 2, gained: 100,
  badges: [{ id: 'x', name: 'X', desc: 'Did x.', xp: 25 }], missed: ['Cell load 0.4 or less'],
  hasNext: true, xpBefore: ranks.RANKS[1].at - 100, xpAfter: ranks.RANKS[1].at,
};

test('passing a level for new stars pops up a result box, with a promotion when one happened', () => {
  const n = lab.noticeFor(passed, ranks);
  assert.equal(n.kind, 'result');
  assert.equal(n.stars, 2);
  assert.equal(n.gained, 100);
  assert.deepEqual(n.missed, ['Cell load 0.4 or less']);
  assert.equal(n.promoted.name, ranks.rankFor(passed.xpAfter).name);
  assert.ok(n.promoted.unlocks.length > 0, 'a promotion says what it hands over');
});

test('a run with nothing new pops up nothing; achievements alone are a toast', () => {
  assert.equal(lab.noticeFor({ ...passed, starsGained: 0, badges: [], xpBefore: 0, xpAfter: 0 }, ranks), null);
  const t = lab.noticeFor({ ...passed, passed: false, starsGained: 0, xpBefore: 0, xpAfter: 25 }, ranks);
  assert.equal(t.kind, 'toast');
  assert.equal(t.toasts.length, 1);
  assert.equal(lab.noticeFor({ ...passed, sandbox: true, xpBefore: 0, xpAfter: 0 }, ranks).kind, 'toast');
});

test('app.js announces what the boxes need, and lets them hold the shortcuts', () => {
  const app = read('js', 'app.js');
  for (const name of ['splice:briefings', 'splice:result', 'splice:award']) {
    assert.ok(app.includes("'" + name + "'"), name + ' is announced');
  }
  assert.match(app, /lab\.busy\(\)/);
});

test('a lit run throws its reporter colour into the room, and a dark one none', () => {
  assert.equal(lab.roomGlowFor(null), null);
  assert.equal(lab.roomGlowFor({ colour: 'none', colours: [], glow: 0 }), null);
  const green = lab.roomGlowFor({ colour: 'green', colours: ['green'], glow: 1 });
  assert.equal(green.colour, 'var(--reporter-green)');
  assert.equal(green.strength, 1);
  const dim = lab.roomGlowFor({ colour: 'red', colours: ['red'], glow: 0.1 });
  assert.ok(dim.strength >= 0.35 && dim.strength < 0.5, 'a faint glow is still seen, but softly');
  const amber = lab.roomGlowFor({ colour: 'amber', colours: ['red', 'green'], glow: 0.5 });
  assert.match(amber.colour, /--reporter-red.*--reporter-green/);
});
