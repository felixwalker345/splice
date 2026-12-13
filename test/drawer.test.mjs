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
