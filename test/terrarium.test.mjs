/*
 * The terrarium (js/terrarium.js): strains living together in one glass.
 *
 * Every test here is about something the model is not told: who wins the food, who
 * lights up, when the glass crashes. All of it comes out of the engine and the maths.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const terrarium = require('../js/terrarium.js');
const engine = require('../js/engine.js');

const GLOWER = ['J23119', 'B0034', 'GFP', 'B0015'];
const LISTENER = ['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
const CALLER = ['J23119', 'B0034', 'luxI', 'B0015'];
const QUIET = ['J23117', 'B0033', 'GFP', 'B0015'];
const HEAVY = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0034', 'motA', 'B0015'];
const SUICIDE = ['J23119', 'B0034', 'ccdB', 'B0015'];

function glassWith(...strains) {
  let glass = terrarium.sanitise(null);
  for (const [name, ids] of strains) glass = terrarium.introduce(glass, { name, ids }).glass;
  return glass;
}

test('an empty glass is a glass, and nothing in storage cannot break it', () => {
  for (const junk of [null, undefined, 7, 'no', { residents: 'x', pool: 3, sugar: -5 }]) {
    const glass = terrarium.sanitise(junk);
    assert.equal(glass.residents.length, 0);
    assert.ok(glass.sugar >= 0);
    assert.equal(terrarium.describe(glass).state, 'empty');
  }
});

test('a step never touches the glass it was handed', () => {
  const glass = glassWith(['Glower', GLOWER]);
  const before = JSON.stringify(glass);
  terrarium.step(glass);
  assert.equal(JSON.stringify(glass), before);
});

test('the glass holds four strains and no more', () => {
  let glass = terrarium.sanitise(null);
  for (let i = 0; i < 6; i++) glass = terrarium.introduce(glass, { name: 'S' + i, ids: GLOWER }).glass;
  assert.equal(glass.residents.length, terrarium.LIMIT);
  assert.equal(terrarium.introduce(glass, { name: 'More', ids: GLOWER }).added, false);
});

test('a strain planted in fed glass grows, and the sugar goes down', () => {
  const after = terrarium.run(glassWith(['Glower', GLOWER]), 12);
  assert.ok(after.glass.residents[0].pop > terrarium.C.seed * 2, 'it grew');
  assert.ok(after.glass.sugar < terrarium.C.sugarStart, 'it ate');
});

test('a quorum strain is dark alone and lights up when a caller moves in', () => {
  const alone = terrarium.run(glassWith(['Listener', LISTENER]), 24);
  const aloneGlow = terrarium.describe(alone.glass).residents[0].glow;
  assert.ok(aloneGlow < engine.CONSTANTS.offBelow, 'dark on its own: ' + aloneGlow);

  const together = terrarium.run(glassWith(['Listener', LISTENER], ['Caller', CALLER]), 24);
  const read = terrarium.describe(together.glass);
  const listener = read.residents.find((r) => r.name === 'Listener');
  assert.ok(read.signals.AHL > 0, 'the caller leaked a signal');
  assert.ok(listener.glow > engine.CONSTANTS.onAbove, 'it heard it: ' + listener.glow);
});

test('the signal fades once the caller is gone', () => {
  const together = terrarium.run(glassWith(['Listener', LISTENER], ['Caller', CALLER]), 24);
  const loud = together.glass.pool.AHL;
  const gone = terrarium.run(terrarium.remove(together.glass, 1), 8);
  const quiet = gone.glass.pool.AHL || 0;
  assert.ok(quiet < loud / 4, 'it decayed: ' + loud + ' to ' + quiet);
});

test('a light circuit out-grows a heavy one in the same glass', () => {
  const after = terrarium.run(glassWith(['Light', QUIET], ['Heavy', HEAVY]), 36);
  const read = terrarium.describe(after.glass);
  const light = read.residents.find((r) => r.name === 'Light');
  const heavy = read.residents.find((r) => r.name === 'Heavy');
  assert.ok(light.pop > heavy.pop, 'light ' + light.pop + ' vs heavy ' + heavy.pop);
  assert.ok(heavy.burden > light.burden);
});

test('four hungry strains eat the glass out and growth stops', () => {
  const full = glassWith(['A', GLOWER], ['B', GLOWER], ['C', GLOWER], ['D', GLOWER]);
  const after = terrarium.run(full, 72);
  const read = terrarium.describe(after.glass);
  assert.ok(after.glass.sugar < terrarium.C.ks / 4, 'the sugar went: ' + after.glass.sugar);
  assert.equal(read.state, 'starving');
  const next = terrarium.step(after.glass);
  const crowd = terrarium.describe(next.glass).crowd;
  assert.ok(crowd <= read.crowd + 1e-9, 'starving glass does not grow');
});

test('a sprinkle of sugar brings a starved glass back', () => {
  const starved = terrarium.run(glassWith(['A', GLOWER], ['B', GLOWER]), 96).glass;
  const before = terrarium.describe(starved).crowd;
  const fed = terrarium.run(terrarium.feed(starved), 6);
  assert.ok(terrarium.describe(fed.glass).crowd > before, 'it picked up again');
});

test('nobody ever fills more glass than there is', () => {
  const after = terrarium.run(glassWith(['A', GLOWER], ['B', QUIET]), 200);
  for (let i = 0; i < 40; i++) {
    const read = terrarium.describe(terrarium.feed(after.glass));
    assert.ok(read.crowd <= terrarium.C.cap + 1e-6, 'crowd ' + read.crowd);
    for (const r of read.residents) assert.ok(r.pop >= 0);
  }
});

test('a strain that poisons itself dies out, and says so', () => {
  const after = terrarium.run(glassWith(['Doomed', SUICIDE], ['Safe', QUIET]), 48);
  const names = after.glass.residents.map((r) => r.name);
  assert.ok(!names.includes('Doomed'), 'it saw itself off: ' + names.join(', '));
  assert.ok(names.includes('Safe'));
});

test('what you pour in reaches every strain', () => {
  const switched = ['pLac', 'B0034', 'GFP', 'B0015'];
  const dark = terrarium.describe(terrarium.run(glassWith(['Switch', switched]), 6).glass);
  assert.ok(dark.residents[0].glow < engine.CONSTANTS.offBelow);
  const poured = terrarium.pour(glassWith(['Switch', switched]), 'IPTG', 1);
  const lit = terrarium.describe(terrarium.run(poured, 6).glass);
  assert.ok(lit.residents[0].glow > engine.CONSTANTS.onAbove, 'it switched on');
});

test('the day and the night come round', () => {
  const read = terrarium.describe(terrarium.run(glassWith(['A', GLOWER]), 25).glass);
  assert.equal(read.day, 2);
  assert.equal(read.night, true);
  assert.equal(terrarium.describe(terrarium.run(glassWith(['A', GLOWER]), 12).glass).night, false);
});

test('every headline fits the word budget', async () => {
  const words = require('../js/words.js');
  const glasses = [
    terrarium.sanitise(null),
    terrarium.run(glassWith(['A', GLOWER]), 4).glass,
    terrarium.run(glassWith(['A', GLOWER], ['B', GLOWER], ['C', GLOWER], ['D', GLOWER]), 80).glass,
    terrarium.run(glassWith(['Listener', LISTENER], ['Caller', CALLER]), 24).glass,
  ];
  const seen = new Set();
  for (const glass of glasses) {
    const read = terrarium.describe(glass);
    seen.add(read.state);
    assert.ok(words.count(read.headline) <= words.LIMIT, read.headline);
  }
  assert.ok(seen.size >= 3, 'different glasses read differently: ' + [...seen].join(', '));
});

test('the glass belongs to the player, not the computer', () => {
  const profiles = require('../js/profiles.js');
  assert.ok(profiles.PLAYER_KEYS.includes(terrarium.STORAGE_KEY));
});

test('the glass has achievements of its own', () => {
  const achievements = require('../js/achievements.js');
  const ids = achievements.ACHIEVEMENTS.map((a) => a.id);
  assert.ok(ids.includes('glass-world'));
  assert.ok(ids.includes('overheard'));
});

const COLD = ['pCold', 'B0034', 'GFP', 'B0015'];
const DAWN = ['pDawn', 'B0034', 'RFP', 'B0015'];

test('the glass keeps time: it cools overnight and takes the window light by day', () => {
  const glass = glassWith(['Cold', COLD]);
  const dawn = terrarium.weather(terrarium.run(glass, 6).glass);
  const noon = terrarium.weather(terrarium.run(glass, 13).glass);
  const dark = terrarium.weather(terrarium.run(glass, 24).glass);
  assert.ok(noon.temperature > dawn.temperature, 'warmer by the afternoon');
  assert.ok(dark.temperature < dawn.temperature, 'colder in the small hours');
  assert.ok(noon.light > 0 && dark.light === 0, 'the window only gives light by day');
});

test('a cold-sensing strain glows at night and dims by day, with nothing switched', () => {
  const glass = glassWith(['Cold', COLD]);
  const night = terrarium.describe(terrarium.run(glass, 24).glass).residents[0].glow;
  const noon = terrarium.describe(terrarium.run(glass, 12).glass).residents[0].glow;
  assert.ok(night > noon * 1.5, 'night ' + Math.round(night) + ' vs noon ' + Math.round(noon));
});

test('the lamp stands in for the sun, and a light-sensing strain believes it', () => {
  const dark = terrarium.describe(terrarium.run(glassWith(['Dawn', DAWN]), 24).glass).residents[0];
  assert.ok(dark.glow < engine.CONSTANTS.offBelow, 'dark at night: ' + dark.glow);
  const lit = terrarium.describe(
    terrarium.run(terrarium.setWeather(glassWith(['Dawn', DAWN]), 'light', 1), 24).glass
  ).residents[0];
  assert.ok(lit.glow > engine.CONSTANTS.onAbove, 'the lamp did it: ' + lit.glow);
});

test('the warmth dial stays where it is put, inside what a room can do', () => {
  const warm = terrarium.setWeather(terrarium.sanitise(null), 'temperature', 40);
  assert.equal(warm.environment.temperature, 40);
  assert.equal(terrarium.setWeather(warm, 'temperature', 900).environment.temperature, 42);
});

test('a strain that holds its own for a day can be bottled, once', () => {
  const day = terrarium.run(glassWith(['Keeper', QUIET]), 30);
  const read = terrarium.describe(day.glass);
  assert.equal(read.residents[0].ready, true, 'held ' + read.residents[0].held + ' hours');
  const first = terrarium.bottle(day.glass, 0);
  assert.equal(first.ok, true);
  assert.equal(first.isNew, true);
  assert.equal(first.coins, terrarium.C.bottleCoins);
  assert.equal(first.uses, terrarium.C.bottleUses);
  assert.equal(first.glass.residents.length, 0, 'it came out of the glass');

  /* The same kind again pays nothing: coins come from finding, not from waiting. */
  const again = terrarium.run(terrarium.introduce(first.glass, { name: 'Keeper', ids: QUIET }).glass, 30);
  const second = terrarium.bottle(again.glass, 0);
  assert.equal(second.ok, true);
  assert.equal(second.isNew, false);
  assert.equal(second.coins, 0);
});

test('a strain just put in cannot be bottled', () => {
  const fresh = glassWith(['New', QUIET]);
  assert.equal(terrarium.describe(fresh).residents[0].ready, false);
  const no = terrarium.bottle(fresh, 0);
  assert.equal(no.ok, false);
  assert.equal(no.glass.residents.length, 1);
});

test('the glass keeps its own record book', () => {
  const after = terrarium.run(glassWith(['A', QUIET], ['B', GLOWER]), 40);
  const best = terrarium.describe(after.glass).best;
  assert.ok(best.crowd > 0.2, 'crowd ' + best.crowd);
  assert.ok(best.glow > 0, 'it remembers the brightest hour');
  assert.equal(best.together, 2);
  assert.ok(best.days >= 1);
  /* Records only ever go up: a crash does not take them away. */
  const crashed = terrarium.run(after.glass, 120);
  const later = terrarium.describe(crashed.glass).best;
  assert.ok(later.crowd >= best.crowd && later.glow >= best.glow);
});

test('a bottled strain is a creature kind, the same as one grown at the bench', () => {
  const creature = require('../js/creature.js');
  const day = terrarium.run(glassWith(['Glower', GLOWER]), 30);
  const out = terrarium.bottle(day.glass, 0);
  assert.ok(creature.TYPES.some((t) => t.id === out.kind), out.kind);
});
