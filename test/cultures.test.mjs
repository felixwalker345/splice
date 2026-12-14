/*
 * Tests for in-game days, energy and the culture tanks: the promises in js/days.js and
 * js/cultures.js (always able to sleep, nothing lost by being away, firsts-only coins).
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import days from '../js/days.js';
import cultures from '../js/cultures.js';
import creature from '../js/creature.js';
import profiles from '../js/profiles.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const KIND = creature.TYPES[1].id;

/* Grow a tank through `nights`, running the given experiments each day. */
function grow(rec, slot, perDay, nights) {
  let r = rec;
  for (let n = 0; n < nights; n++) {
    for (const t of perDay[n % perDay.length]) {
      const step = cultures.tend(r, slot, t);
      assert.ok(step.ok, 'tend ' + t);
      r = step.record;
    }
    r = cultures.night(r).record;
  }
  return r;
}

function planted(kind = KIND) {
  return cultures.plant(null, 0, kind, 1).record;
}

/* ------------------------------------------------------------------ days */

test('a new player wakes on day one with full energy', () => {
  const r = days.sanitise(null);
  assert.equal(r.day, 1);
  assert.equal(r.energy, days.MAX_ENERGY);
  assert.equal(days.phaseOf(r).id, 'morning');
});

test('energy is spent per action and refuses to go below nothing', () => {
  let r = days.sanitise(null);
  let spent = 0;
  while (days.canAfford(r, 'plant')) {
    const step = days.spend(r, 'plant');
    assert.ok(step.ok);
    r = step.record;
    spent++;
  }
  assert.equal(spent, Math.floor(days.MAX_ENERGY / days.COSTS.plant));
  const refused = days.spend(r, 'plant');
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, 'tired');
  assert.equal(refused.record.energy, r.energy);
  assert.equal(days.spend(r, 'nonsense').ok, false);
});

test('harvesting never costs energy, so a reward never waits', () => {
  const r = { energy: 0 };
  assert.equal(days.COSTS.harvest, 0);
  assert.ok(days.spend(r, 'harvest').ok);
});

test('you can always sleep, and the next day starts full', () => {
  for (const energy of [0, 3, days.MAX_ENERGY]) {
    const out = days.sleep({ day: 4, energy, woke: '2026-12-12' }, '2026-12-12');
    assert.equal(out.day, 5);
    assert.equal(out.record.energy, days.MAX_ENERGY);
    assert.equal(out.rested, false);
  }
});

test('a new real day brings a well-rested morning, never a penalty', () => {
  const tired = { day: 9, energy: 0, woke: '2026-12-01' };
  const back = days.sleep(tired, '2027-03-30');
  assert.ok(back.rested);
  assert.equal(back.record.energy, days.MAX_ENERGY + days.RESTED_BONUS);
  assert.equal(back.day, 10, 'a long absence moves the calendar by one night, no more');
  const again = days.sleep(back.record, '2027-03-30');
  assert.equal(again.rested, false);
  assert.equal(again.record.energy, days.MAX_ENERGY);
});

test('the phase of the day follows the energy spent', () => {
  assert.equal(days.phaseOf({ energy: 10, cap: 10 }).id, 'morning');
  assert.equal(days.phaseOf({ energy: 5, cap: 10 }).id, 'afternoon');
  assert.equal(days.phaseOf({ energy: 2, cap: 10 }).id, 'evening');
  assert.equal(days.phaseOf({ energy: 0, cap: 10 }).id, 'night');
});

test('days survive junk in storage', () => {
  for (const junk of [null, 7, 'x', { day: -3, energy: 1e9, woke: 'tuesday' }]) {
    const r = days.sanitise(junk);
    assert.ok(r.day >= 1);
    assert.ok(r.energy >= 0 && r.energy <= r.cap);
    assert.equal(r.woke, null);
  }
});

/* ------------------------------------------------------------- cultures */

test('you can only plant a kind you have grown, in an open empty tank', () => {
  const known = [KIND];
  assert.equal(cultures.plant(null, 0, 'made-up', 1).reason, 'unknown-kind');
  assert.equal(cultures.plant(null, 0, creature.TYPES[5].id, 1, { known }).reason, 'not-found-yet');
  assert.equal(cultures.plant(null, cultures.BASE_TANKS, KIND, 1, { known }).reason, 'no-tank');
  const one = cultures.plant(null, 0, KIND, 1, { known });
  assert.ok(one.ok);
  assert.equal(cultures.plant(one.record, 0, KIND, 1, { known }).reason, 'occupied');
  const roomy = cultures.tanksFor({ culture: true });
  assert.equal(roomy, cultures.GREENHOUSE_FIRST);
  assert.ok(cultures.plant(null, roomy - 1, KIND, 1, { tanks: roomy }).ok);
  assert.equal(cultures.plant(null, roomy, KIND, 1, { tanks: roomy }).reason, 'no-tank');
});

test('the greenhouse opens two warm beds, whatever your rank', () => {
  const G = cultures.GREENHOUSE_FIRST;
  assert.deepEqual(cultures.openSlots(null, false), [0, 1, 2]);
  assert.deepEqual(cultures.openSlots(null, true), [0, 1, 2, G, G + 1]);
  assert.deepEqual(cultures.openSlots({ culture: true }, true), [0, 1, 2, 3, 4, G, G + 1]);
  assert.equal(cultures.MAX_TANKS, G + cultures.GREENHOUSE_TANKS);
  const open = cultures.openSlots(null, true);
  assert.ok(cultures.plant(null, G + 1, KIND, 1, { open }).ok);
  assert.equal(cultures.plant(null, 3, KIND, 1, { open }).reason, 'no-tank');   // the culture room's, still shut
  assert.equal(cultures.plant(null, G, KIND, 1, { open: cultures.openSlots(null, false) }).reason, 'no-tank');
});

test('a warm bed grows two steps a night, so it is ready a night sooner', () => {
  const G = cultures.GREENHOUSE_FIRST;
  const open = cultures.openSlots(null, true);
  let r = cultures.plant(null, G, KIND, 1, { open }).record;
  r = cultures.plant(r, 0, KIND, 1, { open }).record;
  r = cultures.night(r).record;
  assert.equal(r.tanks[G].growth, 2);
  assert.equal(r.tanks[0].growth, 1);
  r = cultures.tend(r, G, 'feed').record;
  r = cultures.tend(r, 0, 'feed').record;
  const out = cultures.night(r);
  assert.deepEqual(out.ready, [G]);
  assert.equal(out.record.tanks[G].growth, cultures.GROW_NIGHTS);   // never past ready
  assert.equal(cultures.readyCount(out.record, open), 1);
  assert.equal(cultures.readyCount(out.record, cultures.openSlots(null, false)), 0);
});

test('planting counts as the first day of care', () => {
  const out = cultures.night(planted());
  assert.deepEqual(out.grew, [0]);
  assert.equal(out.record.tanks[0].growth, 1);
});

test('an untended tank waits exactly as it was, for any number of nights', () => {
  let r = cultures.night(planted()).record;
  const before = JSON.stringify(r.tanks[0]);
  for (let i = 0; i < 200; i++) r = cultures.night(r).record;
  assert.equal(JSON.stringify(r.tanks[0]), before);
});

test('a ready culture waits for ever and is never lost', () => {
  let r = grow(planted(), 0, [['warm']], cultures.GROW_NIGHTS);
  assert.equal(cultures.stateOf(r.tanks[0]), 'ready');
  for (let i = 0; i < 200; i++) r = cultures.night(r).record;
  assert.equal(cultures.stateOf(r.tanks[0]), 'ready');
  assert.ok(cultures.harvest(r, 0, 300).ok);
});

test('two experiments a day per tank, one of each kind, none once ready', () => {
  let r = planted();
  r = cultures.tend(r, 0, 'warm').record;
  assert.equal(cultures.tend(r, 0, 'warm').reason, 'done-today');
  r = cultures.tend(r, 0, 'feed').record;
  assert.equal(cultures.tend(r, 0, 'light').reason, 'enough-today');
  assert.equal(cultures.tend(r, 1, 'light').reason, 'empty');
  r = grow(cultures.night(r).record, 0, [['light']], cultures.GROW_NIGHTS - 1);
  assert.equal(cultures.tend(r, 0, 'uv').reason, 'ready');
});

test('each recipe grows its own variant', () => {
  const cases = [
    [[[]], 'hearty'],
    [[['warm']], 'giant'],
    [[['feed']], 'swift'],
    [[['light']], 'radiant'],
    [[['uv']], 'sport'],
    [[['uv', 'warm'], ['uv'], ['uv', 'feed']], 'sport'],
    [[['warm', 'feed'], ['light', 'uv'], []], 'prismatic'],
    [[['warm', 'feed'], [], []], 'hearty'],
  ];
  for (const [plan, want] of cases) {
    const r = grow(planted(), 0, plan, cultures.GROW_NIGHTS);
    assert.equal(cultures.variantOf(r.tanks[0]).id, want, JSON.stringify(plan));
  }
  /* UV that leads but has not had three doses is only hearty. */
  const t = { kind: KIND, growth: 3, care: { warm: 0, feed: 0, light: 0, uv: 2 } };
  assert.equal(cultures.variantOf(t).id, 'hearty');
});

test('every variant can be grown inside the usual three nights', () => {
  const seen = new Set();
  const plans = [[[]], [['warm']], [['feed']], [['light']], [['uv']], [['warm', 'feed'], ['light', 'uv'], []]];
  for (const plan of plans) {
    const r = grow(planted(), 0, plan, cultures.GROW_NIGHTS);
    seen.add(cultures.variantOf(r.tanks[0]).id);
  }
  /* The open window lets in the season it was planted in. */
  for (const day of [1, 8, 15, 22]) {
    const r = grow(cultures.plant(null, 0, KIND, day).record, 0, [['window']], cultures.GROW_NIGHTS);
    seen.add(cultures.variantOf(r.tanks[0]).id);
  }
  assert.deepEqual([...seen].sort(), cultures.VARIANTS.map((v) => v.id).sort());
});

test('harvesting fills the album, pays only the first find, and frees the tank', () => {
  let r = grow(planted(), 0, [['light']], 3);
  const first = cultures.harvest(r, 0, 4);
  assert.ok(first.ok && first.isNewVariant && first.isNewPair);
  assert.equal(first.variant.id, 'radiant');
  assert.equal(first.coins, cultures.variant('radiant').coins);
  assert.equal(first.record.tanks[0], null);
  assert.equal(cultures.progress(first.record).found, 1);
  r = cultures.plant(first.record, 0, KIND, 5).record;
  r = grow(r, 0, [['light']], 3);
  const again = cultures.harvest(r, 0, 8);
  assert.equal(again.coins, 0);
  assert.equal(again.isNewVariant, false);
  assert.equal(again.record.album.radiant.kinds[KIND], 2);
  assert.equal(cultures.harvest(again.record, 0, 9).reason, 'empty');
  assert.equal(cultures.harvest(cultures.plant(null, 0, KIND, 1).record, 0, 1).reason, 'not-ready');
});

test('a harvested variant lifts its kind a little in the glow-off, rarer lifts more', () => {
  let r = grow(planted(), 0, [['warm']], 3);
  r = cultures.harvest(r, 0, 4).record;
  assert.equal(cultures.boutBonus(r, KIND), cultures.variant('giant').bonus);
  assert.equal(cultures.boutBonus(r, creature.TYPES[7].id), 0);
  r = cultures.plant(r, 0, KIND, 5).record;
  r = cultures.harvest(grow(r, 0, [['uv']], 3), 0, 8).record;
  assert.equal(cultures.bestVariant(r, KIND).id, 'sport');
  const bonuses = cultures.VARIANTS.map((v) => v.bonus);
  assert.ok(Math.max(...bonuses) <= 0.05, 'never more than the comforts set gives');
});

test('the tanks pay a small, bounded number of coins (docs/economy.md)', () => {
  /* Under a fifth of one chapter's coins for a typical player (645), however long you play. */
  assert.ok(cultures.totalCoins() <= 645 / 5, String(cultures.totalCoins()));
  const doc = readFileSync(join(root, 'docs/economy.md'), 'utf8');
  assert.match(doc, /Culture tanks/);
  assert.match(doc, new RegExp(String(cultures.totalCoins())));
});

test('cultures survive junk in storage', () => {
  for (const junk of [null, 'x', { tanks: [{ kind: 'nope' }, 5, { kind: KIND, growth: 99, today: ['zap', 'warm', 'feed', 'uv'] }] }]) {
    const r = cultures.sanitise(junk);
    assert.equal(r.tanks.length, cultures.MAX_TANKS);
    for (const t of r.tanks) {
      if (!t) continue;
      assert.ok(t.growth <= cultures.GROW_NIGHTS);
      assert.ok(t.today.length <= cultures.PER_DAY);
    }
  }
});

test('days and cultures are pure, and their storage keys belong to the player', () => {
  for (const file of ['js/days.js', 'js/cultures.js']) {
    const src = readFileSync(join(root, file), 'utf8');
    for (const banned of ['document.', 'window.', 'localStorage', 'Date.now', 'new Date']) {
      assert.ok(!src.includes(banned), file + ' uses ' + banned);
    }
  }
  assert.ok(profiles.PLAYER_KEYS.includes(days.STORAGE_KEY));
  assert.ok(profiles.PLAYER_KEYS.includes(cultures.STORAGE_KEY));
});

test('the open window brings the season in, and is not one of the four for prismatic', () => {
  const strain = (day) => cultures.variantOf(grow(cultures.plant(null, 0, KIND, day).record, 0, [['window']], 3).tanks[0]);
  assert.deepEqual([1, 8, 15, 22, 29].map((d) => strain(d).id), ['leafmould', 'frost', 'petrichor', 'thermo', 'leafmould']);
  for (const v of cultures.VARIANTS) if (v.season) assert.equal(v.coins, 0, v.id + ' pays nothing: the bound on tank coins holds');
  const four = grow(planted(), 0, [['warm', 'feed'], ['light', 'uv'], []], 3);
  assert.equal(cultures.variantOf(four.tanks[0]).id, 'prismatic');
});
