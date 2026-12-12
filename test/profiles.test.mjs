/*
 * Tests for player profiles. Run with:  node --test
 *
 * What matters: a save from before profiles becomes the first profile untouched, a
 * switch never loses either player, the computer's own settings never move with a
 * player, and a save file round-trips while a bad one is turned away.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import profiles from '../js/profiles.js';
import ranks from '../js/ranks.js';
import achievements from '../js/achievements.js';
import creature from '../js/creature.js';

function store(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

const V4 = JSON.stringify({
  v: 4, lessonId: 3, xp: 320, naming: 'plain', objectives: {}, stars: { 1: 3, 2: 2, 3: 1 },
  badges: { 'first-light': true }, stats: {}, failedRuns: 0, runs: [], construct: [], sandbox: [],
  screen: 'map', seenPages: {},
});
const OLD_SAVE = {
  'splice.progress.v1': V4,
  'splice.shelf.v1': '[]',
  'splice.bestiary.v1': JSON.stringify({ x: { creature: { colour: 'green' }, first: '2026-12-10', count: 4 } }),
  'splice.hat.v1': 'beanie',
  'splice.settings.v1': JSON.stringify({ colourSafe: true }),
  'splice.music.v1': 'on',
};

test('player keys and computer keys never overlap', () => {
  for (const key of profiles.DEVICE_KEYS) assert.ok(!profiles.PLAYER_KEYS.includes(key), key);
});

test('every storage key the game uses is either a player key or a computer key', () => {
  const known = new Set([...profiles.PLAYER_KEYS, ...profiles.DEVICE_KEYS, profiles.INDEX_KEY]);
  for (const file of fs.readdirSync(new URL('../js/', import.meta.url))) {
    const text = fs.readFileSync(new URL('../js/' + file, import.meta.url), 'utf8');
    for (const m of text.matchAll(/'(splice\.[a-z.-]+?\.v\d+)'/g)) {
      assert.ok(known.has(m[1]), file + ' stores ' + m[1] + ', which profiles.js does not know about');
    }
  }
});

test('a save from before profiles becomes Player 1, untouched', () => {
  const s = store(OLD_SAVE);
  const index = profiles.ensure(s, '2026-12-11T10:00:00Z');
  assert.equal(index.profiles.length, 1);
  assert.equal(index.active, 'p1');
  assert.equal(index.profiles[0].name, 'Player 1');
  for (const key of Object.keys(OLD_SAVE)) assert.equal(s.getItem(key), OLD_SAVE[key]);
});

test('switching parks one player, unparks the other, and leaves settings alone', () => {
  const s = store(OLD_SAVE);
  profiles.ensure(s);
  const made = profiles.create(s, 'Robin');
  assert.ok(made.ok);
  assert.equal(made.profile.name, 'Robin');

  const go = profiles.switchTo(s, made.profile.id, 'now');
  assert.ok(go.ok);
  for (const key of profiles.PLAYER_KEYS) assert.equal(s.getItem(key), null, key + ' should be empty for Robin');
  assert.equal(s.getItem('splice.music.v1'), 'on');
  assert.equal(s.getItem('splice.settings.v1'), OLD_SAVE['splice.settings.v1']);
  assert.equal(profiles.active(s).name, 'Robin');

  /* Robin plays a bit. */
  s.setItem('splice.progress.v1', JSON.stringify({ v: 4, xp: 50, stars: { 1: 1 } }));

  const back = profiles.switchTo(s, 'p1', 'later');
  assert.ok(back.ok);
  for (const key of profiles.PLAYER_KEYS) {
    assert.equal(s.getItem(key), OLD_SAVE[key] === undefined ? null : OLD_SAVE[key], key);
  }
  const robin = profiles.dataOf(s, made.profile.id);
  assert.equal(JSON.parse(robin['splice.progress.v1']).xp, 50);
  /* The one being played is never also parked, so it cannot go stale. */
  assert.equal(s.getItem(profiles.PARKED_PREFIX + 'p1'), null);
});

test('a switch that cannot write leaves the current player where they were', () => {
  const s = store(OLD_SAVE);
  profiles.ensure(s);
  const made = profiles.create(s, 'Robin').profile;
  s.setItem = () => { throw new Error('full'); };
  const go = profiles.switchTo(s, made.id);
  assert.equal(go.ok, false);
  assert.equal(s.getItem('splice.progress.v1'), V4);
  assert.equal(profiles.active(s).id, 'p1');
});

test('names are cleaned, and there is a limit on players', () => {
  assert.equal(profiles.cleanName('  Ada\u0007   Lovelace  '), 'Ada Lovelace');
  assert.equal(profiles.cleanName('x'.repeat(50)).length, profiles.NAME_MAX);
  assert.equal(profiles.cleanName('   ', 'Player 2'), 'Player 2');
  const s = store();
  profiles.ensure(s);
  for (let i = 1; i < profiles.MAX_PROFILES; i++) assert.ok(profiles.create(s, '').ok);
  const names = profiles.ensure(s).profiles.map((p) => p.name);
  assert.equal(new Set(names).size, names.length, 'blank names get distinct defaults');
  assert.deepEqual(profiles.create(s, 'One too many'), { ok: false, reason: 'full' });
});

test('the player being played cannot be deleted; a parked one can', () => {
  const s = store(OLD_SAVE);
  profiles.ensure(s);
  const robin = profiles.create(s, 'Robin').profile;
  assert.equal(profiles.remove(s, 'p1').reason, 'active');
  assert.ok(profiles.remove(s, robin.id).ok);
  assert.equal(s.getItem(profiles.PARKED_PREFIX + robin.id), null);
  assert.equal(profiles.ensure(s).profiles.length, 1);
});

test('rename keeps the old name when given nothing', () => {
  const s = store();
  profiles.ensure(s);
  profiles.rename(s, 'p1', 'Felix');
  assert.equal(profiles.active(s).name, 'Felix');
  profiles.rename(s, 'p1', '   ');
  assert.equal(profiles.active(s).name, 'Felix');
});

test('a mangled index is repaired rather than trusted', () => {
  const s = store({ [profiles.INDEX_KEY]: JSON.stringify({ active: 'zz', profiles: [{ id: 'p2', name: 5 }, { id: 'p2' }, { id: '../x' }] }) });
  const index = profiles.ensure(s);
  assert.equal(index.profiles.length, 1);
  assert.equal(index.active, 'p2');
  const t = store({ [profiles.INDEX_KEY]: '{not json' });
  assert.equal(profiles.ensure(t).profiles[0].id, 'p1');
});

test('a save file round-trips into a new profile and into the current one', () => {
  const s = store(OLD_SAVE);
  profiles.ensure(s);
  profiles.rename(s, 'p1', 'Felix');
  const text = profiles.exportFile(s, null, '2026-12-11T12:00:00Z');
  const read = profiles.parseFile(text);
  assert.ok(read.ok);
  assert.equal(read.name, 'Felix');
  assert.equal(read.data['splice.music.v1'], undefined, 'computer settings stay out of the file');

  /* Browser storage cleared, then the file brought back. */
  const fresh = store();
  profiles.ensure(fresh);
  assert.ok(profiles.replaceActive(fresh, read.data).ok);
  for (const key of profiles.PLAYER_KEYS) {
    assert.equal(fresh.getItem(key), OLD_SAVE[key] === undefined ? null : OLD_SAVE[key], key);
  }

  const made = profiles.create(s, read.name, 'now', read.data);
  assert.ok(made.ok);
  assert.deepEqual(profiles.dataOf(s, made.profile.id), read.data);
});

test('bad save files are turned away with a reason a player can read', () => {
  const good = JSON.parse(profiles.exportFile(store(OLD_SAVE), null, 'now'));
  const cases = [
    ['', 'unreadable'],
    ['{nope', 'unreadable'],
    [JSON.stringify({ format: 'other' }), 'not-splice'],
    [JSON.stringify({ ...good, version: 99 }), 'newer'],
    [JSON.stringify({ ...good, data: { 'evil.key': 'x' } }), 'empty'],
    [JSON.stringify({ ...good, data: { 'splice.progress.v1': '[1,2]' } }), 'damaged'],
    ['x'.repeat(2000001), 'big'],
  ];
  for (const [text, reason] of cases) {
    const got = profiles.parseFile(text);
    assert.equal(got.ok, false);
    assert.equal(got.reason, reason, text.slice(0, 40));
    assert.ok(profiles.REASONS[reason]);
  }
  /* Unknown keys are dropped, known ones kept. */
  const mixed = profiles.parseFile(JSON.stringify({ ...good, data: { ...good.data, 'splice.settings.v1': '{}', junk: 1 } }));
  assert.ok(mixed.ok);
  assert.deepEqual(Object.keys(mixed.data).sort(), Object.keys(good.data).sort());
});

test('a summary reads name, rank, stars, achievements and creatures from the save', () => {
  const sum = profiles.summarise(OLD_SAVE, { ranks, achievements, creature });
  assert.equal(sum.started, true);
  assert.equal(sum.xp, 320);
  assert.equal(sum.stars, 6);
  assert.equal(sum.rank, ranks.rankFor(320).name);
  assert.equal(sum.achievements, 1);
  assert.equal(sum.achievementsMax, achievements.ACHIEVEMENTS.length);
  assert.equal(sum.creaturesMax, creature.progress({}).total);
  assert.equal(sum.hat, 'beanie');
  assert.deepEqual(sum.mascot, { colour: 'green' });

  const empty = profiles.summarise({}, {});
  assert.equal(empty.started, false);
  assert.equal(empty.stars, 0);
  assert.equal(empty.rank, null);
});

test('the file name is tidy', () => {
  assert.equal(profiles.fileName('Ada Lovelace!', '2026-12-11T12:00:00Z'), 'splice-ada-lovelace-2026-12-11.json');
  assert.equal(profiles.fileName('***'), 'splice-player.json');
});

test('profiles.js stays pure', () => {
  const text = fs.readFileSync(new URL('../js/profiles.js', import.meta.url), 'utf8');
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\bwindow\b|\bdocument\b|localStorage/.test(code));
});
