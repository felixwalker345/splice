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

/*
 * Things several features lay on the floor at run time: secret notes (js/explore.js),
 * mystery finds (js/mystery.js) and swab spots (js/prospect.js). Each feature checks
 * its own lie on open floor; this checks none lands on another's tile, nor on a prop
 * you can use, since facing that tile could only ever reach one of them.
 */
test('notes, mystery finds and swab spots never share a tile with each other or a used prop', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const laid = [];
  const explore = require('../js/explore.js');
  for (const n of explore.NOTES) if (n.room) laid.push({ from: 'note ' + n.id, room: n.room, x: n.x, y: n.y });
  const mystery = require('../js/mystery.js');
  for (const f of mystery.FINDS) if (f.room && typeof f.x === 'number') laid.push({ from: 'find ' + f.id, room: f.room, x: f.x, y: f.y });
  const prospect = require('../js/prospect.js');
  for (const room of Object.keys(world.ROOMS)) {
    for (const s of prospect.spotsIn(room)) laid.push({ from: 'swab ' + s.id, room: s.room, x: s.x, y: s.y });
  }
  const at = new Map();
  for (const t of laid) {
    const k = t.room + ':' + t.x + ',' + t.y;
    assert.ok(!at.has(k), t.from + ' lies on the same tile as ' + at.get(k) + ' (' + k + ')');
    at.set(k, t.from);
    const room = world.ROOMS[t.room];
    assert.ok(room, t.from + ' is in a room that does not exist: ' + t.room);
    for (const p of room.props) {
      if (!p.use || p.wall) continue;
      assert.ok(!overlaps({ x: t.x, y: t.y, w: 1, h: 1 }, p), t.from + ' lies on ' + t.room + '/' + p.id);
    }
  }
  assert.ok(laid.length > 10);
});

test('what stops your feet stands under the drawing, not somewhere else in the room', () => {
  for (const [id, r] of Object.entries(world.ROOMS)) {
    for (const p of r.props) {
      if (!Array.isArray(p.solid)) continue;
      const [x, y, w, h] = p.solid;
      const box = { x: p.x, y: p.y, w: Math.ceil(p.w || 1), h: Math.ceil(p.h || 1) };
      assert.ok(x >= box.x && y >= box.y && x + w <= box.x + box.w && y + h <= box.y + box.h,
        id + ': ' + p.id + ' is solid at ' + p.solid.join(',') + ', away from where it is drawn');
    }
  }
});

test('every part, wild ones too, can travel in a share code', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const parts = require('../js/parts.js');
  const sharecode = require('../js/sharecode.js');
  const ids = (Array.isArray(parts.PARTS) ? parts.PARTS : Object.values(parts.PARTS)).map((p) => p.id);
  for (let i = 0; i < ids.length; i += sharecode.MAX_PARTS) {
    const chunk = ids.slice(i, i + sharecode.MAX_PARTS);
    const back = sharecode.decode(sharecode.encode(chunk), (id) => !!parts.getPart(id));
    assert.ok(back.ok, 'parts from ' + chunk[0] + ' do not round-trip: ' + back.error);
  }
});
