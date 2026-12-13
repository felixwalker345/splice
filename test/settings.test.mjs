/*
 * Tests for the settings store and the keyboard map. Run with:  node --test
 *
 * js/settings.js keeps its rules pure, so they can be checked without a page: what is
 * kept from storage, which key means what, and when a key must do nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import settingsModule from '../js/settings.js';
import pixelModule from '../js/pixelart.js';

const settings = settingsModule;
const pixel = pixelModule;
const here = dirname(fileURLToPath(import.meta.url));

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
  };
}

test('defaults: normal colours, full effects, shortcuts on, the new lab off', () => {
  assert.deepEqual(settings.normalise(null), { colourSafe: false, calm: false, shortcuts: true, newLab: false });
});

test('stored settings keep only known keys of the right type', () => {
  const s = settings.normalise({ colourSafe: true, calm: 'yes', shortcuts: false, extra: 1 });
  assert.deepEqual(s, { colourSafe: true, calm: false, shortcuts: false, newLab: false });
});

test('settings survive a save and load, and bad storage falls back to defaults', () => {
  const store = memoryStorage();
  settings.save(store, { colourSafe: true, calm: true, shortcuts: false, newLab: true });
  assert.deepEqual(settings.load(store), { colourSafe: true, calm: true, shortcuts: false, newLab: true });
  store.setItem(settings.STORAGE_KEY, '{not json');
  assert.deepEqual(settings.load(store), settings.DEFAULTS);
  assert.deepEqual(settings.load(null), settings.DEFAULTS);
});

const on = { shortcuts: true };
const key = (k, extra) => Object.assign({ key: k, targetTag: 'BODY' }, extra || {});

test('each shortcut key maps to its action', () => {
  assert.equal(settings.shortcutFor(key('r'), on).action, 'run');
  assert.equal(settings.shortcutFor(key('U'), on).action, 'undo');
  assert.deepEqual(settings.shortcutFor(key('3'), on), { action: 'part', n: 3 });
  assert.equal(settings.shortcutFor(key('['), on).action, 'markLeft');
  assert.equal(settings.shortcutFor(key(']'), on).action, 'markRight');
  assert.equal(settings.shortcutFor(key(','), on).action, 'settings');
  assert.equal(settings.shortcutFor(key('x'), on), null);
});

test('no shortcut fires while typing, with a modifier, or when turned off', () => {
  assert.equal(settings.shortcutFor(key('r', { targetTag: 'INPUT' }), on), null);
  assert.equal(settings.shortcutFor(key('r', { targetTag: 'textarea' }), on), null);
  assert.equal(settings.shortcutFor(key('r', { ctrlKey: true }), on), null);
  assert.equal(settings.shortcutFor(key('r', { metaKey: true }), on), null);
  assert.equal(settings.shortcutFor(key('r'), { shortcuts: false }), null);
});

test('no two shortcuts share a key', () => {
  const seen = new Map();
  for (const s of settings.SHORTCUTS) {
    for (const k of s.keys) {
      assert.ok(!seen.has(k), k + ' is used by ' + seen.get(k) + ' and ' + s.action);
      seen.set(k, s.action);
    }
  }
});

test('the key guide lists every shortcut in plain words', () => {
  for (const s of settings.SHORTCUTS.concat(settings.BUILT_IN)) {
    assert.ok(s.label && s.help && s.help.length > 8, 'guide line for ' + s.label);
  }
});

/*
 * Simulate red-green colour blindness (Machado, Oliveira and Fernandes, 2009, severity
 * 1.0, applied to linear RGB) and check every pair of glows stays clearly apart.
 */
const SIM = {
  protanopia:   [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
};
const toLinear = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const fromLinear = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function seen(hex, m) {
  const n = parseInt(hex.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(toLinear);
  return m.map((row) => fromLinear(Math.max(0, Math.min(1, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))));
}
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test('colour-safe glows are palette colours and stay apart under colour blindness', () => {
  const names = Object.values(settings.GLOWS.colourSafe);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.ok(pixel.ENDESGA32[name], name + ' is in the palette');
  for (const [kind, m] of Object.entries(SIM)) {
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const d = gap(seen(pixel.ENDESGA32[names[i]], m), seen(pixel.ENDESGA32[names[j]], m));
        assert.ok(d > 60, kind + ': ' + names[i] + ' and ' + names[j] + ' look alike (' + d.toFixed(0) + ')');
      }
    }
  }
});

test('the normal glows are the ones that clash, which is why the setting exists', () => {
  const m = SIM.deuteranopia;
  const normal = settings.GLOWS.normal;
  const safe = settings.GLOWS.colourSafe;
  const dNormal = gap(seen(pixel.ENDESGA32[normal.green], m), seen(pixel.ENDESGA32[normal.red], m));
  const dSafe = gap(seen(pixel.ENDESGA32[safe.green], m), seen(pixel.ENDESGA32[safe.red], m));
  assert.ok(dSafe > dNormal * 1.5, 'safe green and red should be much further apart');
});

test('the stylesheet sets the same glow colours the settings name', () => {
  const css = readFileSync(join(here, '..', 'css', 'splice.css'), 'utf8');
  for (const [mode, map] of Object.entries(settings.GLOWS)) {
    const block = mode === 'normal'
      ? css.slice(css.indexOf(':root'), css.indexOf('}', css.indexOf(':root')))
      : css.slice(css.indexOf('html.colour-safe {'), css.indexOf('}', css.indexOf('html.colour-safe {')));
    for (const [glow, name] of Object.entries(map)) {
      const re = new RegExp('--reporter-' + glow + ':\\s*' + pixel.ENDESGA32[name], 'i');
      assert.match(block, re, mode + ' ' + glow + ' should be ' + name);
    }
  }
});

test('colour-safe swaps the pixel glow ramps and swaps them back', () => {
  const before = pixel.RAMPS.green.slice();
  pixel.setColourSafe(true);
  assert.notDeepEqual(pixel.RAMPS.green, before);
  assert.ok(pixel.RAMPS.green.includes('sky'));
  assert.ok(pixel.RAMPS.red.includes('clay'));
  pixel.setColourSafe(false);
  assert.deepEqual(pixel.RAMPS.green, before);
});
