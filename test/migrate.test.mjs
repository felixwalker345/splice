/*
 * Tests for the whole-save version (js/migrate.js) and how js/profiles.js applies it:
 * old saves keep working, parked players and save files are upgraded too, and a save
 * from a newer game is never rewritten.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import migrate from '../js/migrate.js';
import profiles from '../js/profiles.js';

function store(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

const V = migrate.VERSION_KEY;
const PROGRESS = JSON.stringify({ v: 4, lessonId: 3, xp: 320, stars: { 1: 3 } });
const OLD = { 'splice.progress.v1': PROGRESS, 'splice.hat.v1': 'beanie', 'splice.music.v1': 'on' };

test('the version key is a player key, and steps climb one at a time', () => {
  assert.ok(profiles.PLAYER_KEYS.includes(V));
  assert.ok(!profiles.DEVICE_KEYS.includes(V));
  migrate.STEPS.forEach(function (step, i) { assert.equal(step.to, i + 1); });
  assert.equal(migrate.SAVE_VERSION, migrate.STEPS.length);
});

test('versionOf reads 0 for unstamped or junk versions', () => {
  for (const raw of [undefined, '', 'x', '-1', '1.5', '{}']) {
    assert.equal(migrate.versionOf(raw === undefined ? {} : { [V]: raw }), 0);
  }
  assert.equal(migrate.versionOf(null), 0);
  assert.equal(migrate.versionOf({ [V]: '1' }), 1);
});

test('an unstamped save is stamped and keeps every key as it was', () => {
  const got = migrate.upgrade(OLD);
  assert.equal(got.from, 0);
  assert.equal(got.to, migrate.SAVE_VERSION);
  assert.equal(got.changed, true);
  for (const key of Object.keys(OLD)) assert.equal(got.data[key], OLD[key]);
  assert.equal(got.data[V], String(migrate.SAVE_VERSION));
  assert.equal(migrate.upgrade(got.data).changed, false, 'a second run changes nothing');
});

test('steps run in order from the saved version, and only the missing ones', () => {
  const seen = [];
  const steps = [
    { to: 1, run: (d) => { seen.push(1); return d; } },
    { to: 2, run: (d) => { seen.push(2); d.b = (d.a || '') + '+2'; delete d.a; return d; } },
    { to: 3, run: (d) => { seen.push(3); d.b += '+3'; return d; } },
  ];
  const got = migrate.upgrade({ a: 'x', [V]: '1' }, steps);
  assert.deepEqual(seen, [2, 3]);
  assert.deepEqual(got.data, { b: 'x+2+3', [V]: '3' });
  const original = { a: 'x' };
  migrate.upgrade(original, steps);
  assert.deepEqual(original, { a: 'x' }, 'the input is not changed in place');
});

test('a save from a newer game is left exactly alone', () => {
  const newer = { ...OLD, [V]: String(migrate.SAVE_VERSION + 1) };
  const got = migrate.upgrade(newer);
  assert.equal(got.changed, false);
  assert.deepEqual(got.data, newer);
  assert.equal(migrate.isNewer(newer), true);
  assert.equal(migrate.isNewer(OLD), false);
});

test('upgradeAll stamps the active player and every parked one, and leaves device keys', () => {
  const s = store(OLD);
  profiles.ensure(s, '2026-12-13');
  const made = profiles.create(s, 'Bea', '2026-12-13', { 'splice.progress.v1': PROGRESS });
  assert.ok(made.ok);
  s.setItem('splice.profile.p9', 'not json'); /* junk under a parked-looking key */

  assert.equal(profiles.upgradeAll(s), 2);
  assert.equal(s.getItem(V), String(migrate.SAVE_VERSION));
  assert.equal(s.getItem('splice.progress.v1'), PROGRESS);
  assert.equal(s.getItem('splice.music.v1'), 'on');
  const parked = JSON.parse(s.getItem('splice.profile.' + made.profile.id));
  assert.equal(parked[V], String(migrate.SAVE_VERSION));
  assert.equal(parked['splice.progress.v1'], PROGRESS);
  assert.equal(s.getItem('splice.profile.p9'), 'not json');

  assert.equal(profiles.upgradeAll(s), 0, 'nothing left to do the second time');
});

test('a fresh computer with nothing saved upgrades quietly', () => {
  const s = store();
  profiles.upgradeAll(s);
  assert.equal(s.getItem(V), String(migrate.SAVE_VERSION));
  assert.equal(s.getItem(profiles.INDEX_KEY), null, 'no profile index is made by upgrading');
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem() {} };
  assert.doesNotThrow(() => profiles.upgradeAll(blocked));
});

test('export carries the version; an old file imports and upgrades; a newer one is refused', () => {
  const s = store(OLD);
  profiles.upgradeAll(s);
  const text = profiles.exportFile(s, null, '2026-12-13T21:00:00Z');
  const read = profiles.parseFile(text);
  assert.ok(read.ok);
  assert.equal(read.data[V], String(migrate.SAVE_VERSION));

  /* A file exported before the version existed. */
  const old = JSON.stringify({ format: 'splice-save', version: 1, name: 'Old', data: OLD });
  const oldRead = profiles.parseFile(old);
  assert.ok(oldRead.ok);
  const t = store();
  profiles.ensure(t);
  assert.ok(profiles.replaceActive(t, oldRead.data).ok);
  assert.equal(t.getItem(V), null);
  profiles.upgradeAll(t); /* what the reload after an import does */
  assert.equal(t.getItem(V), String(migrate.SAVE_VERSION));
  assert.equal(t.getItem('splice.progress.v1'), PROGRESS);

  const newer = JSON.stringify({ format: 'splice-save', version: 1, name: 'Future',
    data: { ...OLD, [V]: String(migrate.SAVE_VERSION + 1) } });
  assert.deepEqual(profiles.parseFile(newer), { ok: false, reason: 'newer' });
});

test('the upgrade runs before any other script reads storage', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script src="js\/([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts.slice(0, 3), ['migrate.js', 'profiles.js', 'save-boot.js']);
});

test('migrate.js stays pure', () => {
  const code = fs.readFileSync(new URL('../js/migrate.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\bwindow\b|\bdocument\b|localStorage/.test(code));
});

test('a save file holding only the version counts as empty', () => {
  const only = JSON.stringify({ format: 'splice-save', version: 1, name: 'X', data: { [V]: '1' } });
  assert.deepEqual(profiles.parseFile(only), { ok: false, reason: 'empty' });
});
