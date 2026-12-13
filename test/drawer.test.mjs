/*
 * The parts drawer, browsed by role (js/drawer.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const drawer = require('../js/drawer.js');

test('every shown part has a role with a tab', () => {
  const ids = new Set(drawer.ROLES.map((r) => r.id));
  for (const part of parts.PARTS.filter((p) => p.shown)) {
    assert.ok(ids.has(drawer.roleOf(part)), part.id + ' has no tab');
  }
});

test('always-on promoters start, regulated ones switch', () => {
  assert.equal(drawer.roleOf(parts.getPart('J23119')), 'start');
  assert.equal(drawer.roleOf(parts.getPart('pLac')), 'switch');
});

test('the drawer follows the order of a gene', () => {
  const after = (id) => drawer.nextRole(id && parts.getPart(id));
  assert.equal(after(null), 'start');
  assert.equal(after('J23119'), 'volume');
  assert.equal(after('pLac'), 'volume');
  assert.equal(after('B0034'), 'make');
  assert.equal(after('GFP'), 'stop');
  assert.equal(after('B0015'), 'start');
});

test('each role leads with one short idea (12-word budget)', () => {
  for (const role of drawer.ROLES) {
    assert.ok(role.theme.split(/\s+/).length <= 12, role.id);
  }
});

test('a family of names becomes a heading and short tile labels', () => {
  const got = drawer.groupNames([
    'Always-on, strong', 'Always-on, middling strong', 'Always-on, quiet',
  ]);
  assert.deepEqual(got.map((g) => g.head), ['Always-on', 'Always-on', 'Always-on']);
  assert.deepEqual(got.map((g) => g.label), ['Strong', 'Middling strong', 'Quiet']);
});

test('a name on its own keeps all of itself', () => {
  const got = drawer.groupNames(['Volume, strong', 'Volume, weak', 'Dial: half']);
  assert.deepEqual(got.map((g) => g.label), ['Strong', 'Weak', 'Dial: half']);
  assert.equal(got[2].head, null);
});

test('names with no family are left alone, lab words included', () => {
  const got = drawer.groupNames(['J23119', 'J23106', 'pLac']);
  assert.deepEqual(got.map((g) => g.label), ['J23119', 'J23106', 'pLac']);
  assert.ok(got.every((g) => g.head === null));
});

test('every switch in the game shortens to the signal it waits for', () => {
  const switches = parts.PARTS.filter((p) => p.shown && drawer.roleOf(p) === 'switch');
  const got = drawer.groupNames(switches.map((p) => p.plain));
  assert.ok(got.filter((g) => g.head === 'Switch').length >= 4);
  for (const g of got) assert.ok(g.label.length <= 24, g.label);
});
