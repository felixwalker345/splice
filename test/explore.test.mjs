import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const W = require('../js/world.js');
const D = require('../js/decor.js');
const X = require('../js/explore.js');
const secrets = require('../js/secrets.js');

test('explore is pure', () => {
  const src = readFileSync(new URL('../js/explore.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /\bwindow\b|\bdocument\b/);
});

test('every secret has exactly one note passing on its rumour', () => {
  for (const s of secrets.SECRETS) {
    assert.equal(X.NOTES.filter((n) => n.secret === s.id).length, 1, s.id);
  }
});

test('every note on the ground lies on open floor you can reach', () => {
  for (const n of X.NOTES) {
    if (!n.room) continue;
    const room = W.ROOMS[n.room];
    assert.ok(room, n.id);
    assert.equal(W.blocked(room, n.x, n.y), false, n.id + ' is inside something');
    // reachable: put a solid pretend prop on the note and check nothing else is cut off,
    // then check the note's tile itself joins the doors
    const probe = { id: 'probe', x: n.x, y: n.y, w: 1, h: 1, use: 'probe', solid: null };
    assert.ok(D.reachable(room, room.props.concat([probe])), n.id + ' cannot be reached');
  }
});

test('the hidden garden is hedged in, with one way in', () => {
  const c = W.ROOMS.campus;
  for (let x = 45; x <= 53; x++) assert.equal(W.tileAt(c, x, 3), 'T');
  assert.equal(W.tileAt(c, 54, 3), '.');
  assert.equal(W.tileAt(c, 45, 2), 'T');
});

test('picking up pays once and counts', () => {
  let r = X.pickUp(null, 'pond-card');
  assert.equal(r.isNew, true); assert.equal(r.coins, X.PAY); assert.equal(r.total, 1);
  r = X.pickUp(r.record, 'pond-card');
  assert.equal(r.isNew, false); assert.equal(r.coins, 0); assert.equal(r.total, 1);
  assert.deepEqual(X.lyingIn(r.record, 'campus').map((n) => n.id).includes('pond-card'), false);
});

test('the shed opens after enough notes, pays once, and hands over the last note', () => {
  let rec = null;
  assert.equal(X.openShed(rec).ok, false);
  const ground = X.NOTES.filter((n) => n.room);
  for (const n of ground.slice(0, X.SHED_NEEDS - 1)) rec = X.pickUp(rec, n.id).record;
  assert.equal(X.shedOpen(rec), false);
  rec = X.pickUp(rec, ground[X.SHED_NEEDS - 1].id).record;
  assert.equal(X.shedOpen(rec), true);
  const first = X.openShed(rec);
  assert.equal(first.coins, X.SHED_PAY);
  assert.equal(X.has(first.record, 'shed-note'), true);
  assert.equal(X.openShed(first.record).coins, 0);
});

test('sanitise keeps only known notes', () => {
  assert.deepEqual(X.sanitise({ found: { 'pond-card': true, bogus: true }, shed: 'yes' }), { v: 1, found: { 'pond-card': true }, shed: false });
});
