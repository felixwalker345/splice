/*
 * Cross-feature invariants: the places where two features landing at once can fight
 * over the same thing (a prop id, a tile, a shortcut key, a storage key). Each feature's
 * own tests check itself; these check the features against each other.
 * The browser half of this is tools/integration.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import world from '../js/world.js';
import settings from '../js/settings.js';

const overlaps = (a, b) =>
  a.x < b.x + (b.w || 1) && b.x < a.x + (a.w || 1) && a.y < b.y + (b.h || 1) && b.y < a.y + (a.h || 1);

test('no room holds two props with one id', () => {
  for (const [id, r] of Object.entries(world.ROOMS)) {
    const seen = new Set();
    for (const p of r.props) {
      assert.ok(!seen.has(p.id), id + ' has two props called ' + p.id);
      seen.add(p.id);
    }
  }
});

test('every prop stands inside its room', () => {
  for (const [id, r] of Object.entries(world.ROOMS)) {
    const h = r.tiles.length, w = r.tiles[0].length;
    for (const p of r.props) {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + (p.w || 1) <= w && p.y + (p.h || 1) <= h, id + ': ' + p.id + ' is outside the room');
    }
  }
});

test('two things you can use never share a tile, unless one sits on the other', () => {
  for (const [id, r] of Object.entries(world.ROOMS)) {
    const used = r.props.filter((p) => p.use && !p.decal);
    for (let i = 0; i < used.length; i++) {
      for (let j = i + 1; j < used.length; j++) {
        const a = used[i], b = used[j];
        if (!!a.wall !== !!b.wall || a.over || b.over) continue;
        assert.ok(!overlaps(a, b), id + ': ' + a.id + ' and ' + b.id + ' are on the same tile, so only one can be used');
      }
    }
  }
});

test('no single key does two shortcuts, and none is a walking key', () => {
  const walking = new Set(['w', 'a', 's', 'd', 'e', 'W', 'A', 'S', 'D', 'E']);
  const owner = new Map();
  for (const s of settings.SHORTCUTS) {
    for (const k of s.keys) {
      assert.ok(!owner.has(k), k + ' is both ' + owner.get(k) + ' and ' + s.action);
      assert.ok(!walking.has(k), k + ' is a shortcut and a walking key');
      owner.set(k, s.action);
    }
  }
});
