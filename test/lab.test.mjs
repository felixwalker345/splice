/*
 * Tests for the lab: the contracts board, mutations, lab gear, visitors and the
 * caption plate on a photograph. The engine's mutations option is tested here too,
 * because that is what a mutation turns into.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import contracts from '../js/contracts.js';
import mutations from '../js/mutations.js';
import upgrades from '../js/upgrades.js';
import visitors from '../js/visitors.js';
import photo from '../js/photo.js';

const here = dirname(fileURLToPath(import.meta.url));
const { CONSTANTS } = parts;

const GREEN = ['J23119', 'B0034', 'GFP', 'B0015'];
const SUGAR = ['pBAD', 'B0034', 'GFP', 'B0015'];

/* A run in the shape app.js keeps them in, for judging. */
function runOf(ids, chemicals) {
  const result = engine.simulate(ids, { chemicals: chemicals || {} });
  return { construct: ids.slice(), chemicals: chemicals || {}, final: result.final };
}

function ctxOf(runs, ids) {
  const validation = engine.validate(ids);
  return {
    runs: runs,
    parts: ids.length,
    burden: validation.burden,
    offBelow: CONSTANTS.offBelow,
  };
}

/* ------------------------------------------------- the pure modules at large */

test('every pure lab module stays out of the browser', () => {
  for (const file of ['contracts.js', 'mutations.js', 'upgrades.js', 'visitors.js', 'photo.js']) {
    const src = readFileSync(join(here, '..', 'js', file), 'utf8');
    const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
    for (const banned of ['document.', 'window.', 'localStorage']) {
      assert.equal(body.includes(banned), false, file + ' must not touch ' + banned);
    }
  }
});

/* ------------------------------------------------- the engine's mutations */

test('a run with no mutations is exactly the run it always was', () => {
  const a = engine.simulate(GREEN);
  const b = engine.simulate(GREEN, { mutations: {} });
  assert.deepEqual(b.series.GFP, a.series.GFP);
});

test('a mutation on a promoter scales what that unit makes', () => {
  const plain = engine.simulate(GREEN).final.GFP;
  const half = engine.simulate(GREEN, { mutations: { 0: 0.5 } }).final.GFP;
  assert.ok(Math.abs(half - plain / 2) < plain * 0.01, half + ' should be half of ' + plain);
});

test('a dead gene makes nothing, and a lucky one makes more', () => {
  const plain = engine.simulate(GREEN).final.GFP;
  assert.equal(Math.round(engine.simulate(GREEN, { mutations: { 2: 0 } }).final.GFP), 0);
  const lucky = engine.simulate(GREEN, { mutations: { 1: 1.8 } }).final.GFP;
  assert.ok(lucky > plain * 1.7 && lucky < plain * 1.9);
});

test('a mutation on one copy of a gene leaves the other copy alone', () => {
  const two = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
  const hit = engine.simulate(two, { mutations: { 0: 0 } });
  assert.equal(Math.round(hit.final.GFP), 0);
  assert.ok(hit.final.RFP > 900);
});

/* -------------------------------------------------------------- contracts */

test('the board fills in as levels open, and never shows a finished job', () => {
  const early = contracts.boardFor(1, {});
  assert.ok(early.length >= 1);
  for (const c of early) assert.ok(c.after <= 1);
  const later = contracts.boardFor(12, {});
  assert.equal(later.length, contracts.BOARD_SIZE);
  const done = {};
  done[later[0].id] = true;
  assert.equal(contracts.boardFor(12, done).some((c) => c.id === later[0].id), false);
});

test('a bigger board shows more at once', () => {
  assert.equal(contracts.boardFor(12, {}, 5).length, 5);
});

test('every contract names a real part in its reward and a reachable level', () => {
  for (const c of contracts.CONTRACTS) {
    assert.ok(c.ask.protein, c.id + ' must ask for a protein');
    assert.ok(c.ask.band[0] < c.ask.band[1], c.id + ' needs a band');
    assert.ok(c.reward.xp > 0);
    if (c.reward.part) assert.ok(parts.getPart(c.reward.part), c.id + ' rewards ' + c.reward.part);
    assert.ok(c.after >= 1 && c.after <= 15, c.id + ' opens on a level that exists');
    assert.ok(c.brief.length > 20 && c.thanks.length > 10);
  }
});

test('a steady-glow contract is met by a plain always-on circuit', () => {
  const c = contracts.contractById('bakery-steady');
  const run = runOf(GREEN);
  const verdict = contracts.judge(c, ctxOf([run], GREEN));
  assert.equal(verdict.met, true, 'GFP at ' + Math.round(run.final.GFP) + ' AU should fit 600 to 1000');
});

test('a switch contract needs both runs, dark and bright', () => {
  const c = contracts.contractById('brewery-sugar');
  const dark = runOf(SUGAR, {});
  const bright = runOf(SUGAR, { arabinose: 0.5 });
  assert.equal(contracts.needsTwoRuns(c.ask), true);
  assert.equal(contracts.judge(c, ctxOf([bright], SUGAR)).met, false);
  const both = contracts.judge(c, ctxOf([dark, bright], SUGAR));
  assert.equal(both.met, true, 'dark ' + Math.round(dark.final.GFP) + ', bright ' + Math.round(bright.final.GFP));
});

test('runs of another construct do not count towards a contract', () => {
  const c = contracts.contractById('brewery-sugar');
  const dark = runOf(SUGAR, {});
  const brightElsewhere = runOf(['pBAD', 'B0030', 'GFP', 'B0015'], { arabinose: 0.5 });
  const ctx = ctxOf([dark, brightElsewhere], brightElsewhere.construct);
  assert.equal(contracts.judge(c, ctx).met, false);
});

test('a contract with a block or load limit refuses a fat answer', () => {
  const c = contracts.contractById('museum-lean');
  const fat = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
  const verdict = contracts.judge(c, ctxOf([runOf(fat)], fat));
  assert.equal(verdict.met, false);
  assert.match(verdict.reason, /blocks|heavy/);
});

test('delivering a contract hands over its part once and records it', () => {
  const c = contracts.contractById('water-arsenic');
  const first = contracts.complete(contracts.sanitise(null), c);
  assert.equal(first.part, 'YFP');
  assert.equal(first.xp, c.reward.xp);
  assert.deepEqual(contracts.partsOwned(first.record), ['YFP']);
  const again = contracts.complete(first.record, c);
  assert.equal(again.part, null);
  assert.equal(again.xp, 0);
});

test('the ask reads as a sentence', () => {
  const text = contracts.askText(contracts.contractById('brewery-sugar'), CONSTANTS.offBelow);
  assert.match(text, /GFP 400 to 1400 AU with arabinose/);
  assert.match(text, /under 100 AU with no arabinose/);
});

test('a contract record survives nonsense', () => {
  const r = contracts.sanitise({ done: { nope: true, 'bakery-steady': true }, parts: { YFP: true } });
  assert.deepEqual(Object.keys(r.done), ['bakery-steady']);
  assert.deepEqual(contracts.partsOwned(r), ['YFP']);
});

/* -------------------------------------------------------------- mutations */

test('cells are left alone until they have been run a few times', () => {
  let record = mutations.sanitise(null);
  const always = () => 0;
  for (let i = 0; i < mutations.SETTLE_RUNS; i++) {
    const out = mutations.afterRun(record, GREEN, parts, always);
    record = out.record;
    assert.equal(out.appeared, null, 'run ' + (i + 1) + ' should be calm');
  }
  const out = mutations.afterRun(record, GREEN, parts, always);
  assert.ok(out.appeared, 'the run after settling can drift');
  assert.ok(out.appeared.index >= 0 && out.appeared.index < GREEN.length);
});

test('changing the construct resets the clock', () => {
  let record = mutations.sanitise(null);
  const always = () => 0;
  for (let i = 0; i < 6; i++) record = mutations.afterRun(record, GREEN, parts, always).record;
  const other = ['J23106', 'B0034', 'GFP', 'B0015'];
  const out = mutations.afterRun(record, other, parts, always);
  assert.equal(out.record.runs, 1);
  assert.equal(out.appeared, null);
});

test('rebuilding the mutated block clears the mutation, and counts as a fix', () => {
  let record = mutations.sanitise(null);
  const always = () => 0;
  for (let i = 0; i <= mutations.SETTLE_RUNS; i++) record = mutations.afterRun(record, GREEN, parts, always).record;
  const live = record.live[0];
  assert.equal(live.partId, GREEN[live.index]);
  const fixed = GREEN.slice();
  fixed[live.index] = live.index === 0 ? 'J23106' : fixed[live.index];
  const swapped = GREEN.slice();
  swapped[live.index] = 'B0031';
  const out = mutations.afterRun(record, swapped, parts, always);
  assert.equal(out.record.live.length, 0);
  assert.equal(out.record.fixed, 1);
});

test('a mutation never lands twice on one block, and never more than two at once', () => {
  let record = mutations.sanitise(null);
  const always = () => 0;
  for (let i = 0; i < 40; i++) record = mutations.afterRun(record, GREEN, parts, always).record;
  assert.ok(record.live.length <= mutations.MAX_LIVE);
  const seen = record.live.map((m) => m.index);
  assert.equal(new Set(seen).size, seen.length);
});

test('a mutation turns into a factor the engine understands', () => {
  const record = mutations.sanitise({ sig: GREEN.join('+'), runs: 9, live: [{ index: 2, kind: 'dead', partId: 'GFP' }] });
  assert.deepEqual(Object.assign({}, mutations.factors(record)), { 2: 0 });
  const run = engine.simulate(GREEN, { mutations: mutations.factors(record) });
  assert.equal(Math.round(run.final.GFP), 0);
});

test('a mutation describes itself in plain words', () => {
  const text = mutations.describe({ index: 2, kind: 'weak', partId: 'GFP' }, (id) => parts.getPart(id).plain);
  assert.match(text, /slipped letter/i);
  assert.match(text, /Green glow/);
});

test('every kind only lands where it makes sense', () => {
  for (const kind of mutations.KINDS) {
    assert.ok(kind.on.length > 0);
    for (const type of kind.on) assert.ok(['promoter', 'rbs', 'cds'].includes(type));
    assert.ok(kind.factor >= 0 && kind.factor <= 2);
    assert.ok(kind.note.length > 5);
  }
});

test('a calmer chance and a longer settle keep the cells steady', () => {
  let record = mutations.sanitise(null);
  const options = { chance: 0, settle: mutations.SETTLE_RUNS + 3 };
  for (let i = 0; i < 20; i++) record = mutations.afterRun(record, GREEN, parts, () => 0, options).record;
  assert.equal(record.live.length, 0);
  assert.equal(mutations.runsToDrift(record, GREEN, mutations.SETTLE_RUNS + 3), 0);
});

test('all-good is true only when every live mutation is a gift', () => {
  const good = { sig: '', runs: 9, live: [{ index: 0, kind: 'strong', partId: 'J23119' }] };
  const mixed = { sig: '', runs: 9, live: [
    { index: 0, kind: 'strong', partId: 'J23119' },
    { index: 2, kind: 'dead', partId: 'GFP' },
  ] };
  assert.equal(mutations.allGood(good), true);
  assert.equal(mutations.allGood(mixed), false);
  assert.equal(mutations.allGood(mutations.sanitise(null)), false);
});

/* ----------------------------------------------------------------- upgrades */

test('every upgrade costs something, says what it does, and needs only real gear', () => {
  const ids = new Set(upgrades.UPGRADES.map((u) => u.id));
  for (const u of upgrades.UPGRADES) {
    assert.ok(u.cost >= 50, u.id + ' should cost something worth saving for');
    assert.ok(u.blurb.length > 20, u.id + ' needs a blurb');
    assert.ok(Object.keys(u.effect).length > 0, u.id + ' must change how the game plays');
    if (u.needs) assert.ok(ids.has(u.needs), u.id + ' needs ' + u.needs);
  }
});

test('experience to spend is everything earned minus everything spent', () => {
  let record = upgrades.sanitise(null);
  assert.equal(upgrades.available(record, 300), 300);
  const bed = upgrades.upgradeById('catbed');
  const out = upgrades.buy(record, 300, bed);
  assert.equal(out.bought, true);
  assert.equal(upgrades.available(out.record, 300), 300 - bed.cost);
  /* Earning more later leaves the purse where it was, plus the new experience. */
  assert.equal(upgrades.available(out.record, 500), 500 - bed.cost);
});

test('an upgrade cannot be bought twice, nor out of order, nor without the XP', () => {
  const bed = upgrades.upgradeById('catbed');
  const once = upgrades.buy(upgrades.sanitise(null), 300, bed);
  const twice = upgrades.buy(once.record, 300, bed);
  assert.equal(twice.bought, false);
  assert.match(twice.why, /already/i);

  const whiteboard = upgrades.upgradeById('whiteboard');
  const early = upgrades.buy(upgrades.sanitise(null), 9000, whiteboard);
  assert.equal(early.bought, false);
  assert.match(early.why, /notice board/i);

  const poor = upgrades.buy(upgrades.sanitise(null), 10, bed);
  assert.equal(poor.bought, false);
  assert.match(poor.why, /more XP/);
});

test('the gear adds up, and the kindest number wins', () => {
  let record = upgrades.sanitise(null);
  assert.deepEqual(upgrades.effects(record).animationScale, 1);
  record = upgrades.buy(record, 9000, upgrades.upgradeById('incubator')).record;
  record = upgrades.buy(record, 9000, upgrades.upgradeById('shelf')).record;
  record = upgrades.buy(record, 9000, upgrades.upgradeById('quiet-room')).record;
  const e = upgrades.effects(record);
  assert.equal(e.animationScale, 0.35);
  assert.equal(e.mutationChance, 0.35);
  assert.equal(e.settleBonus, 3);
  assert.equal(upgrades.ownedCount(record), 3);
});

test('a record of gear that does not exist is thrown away', () => {
  const r = upgrades.sanitise({ owned: { nonsense: true, catbed: true }, spent: 5 });
  assert.deepEqual(Object.keys(r.owned), ['catbed']);
  assert.equal(r.spent, upgrades.upgradeById('catbed').cost);
});

/* ----------------------------------------------------------------- visitors */

test('nobody visits the free bench, and the cat can visit anywhere else', () => {
  const always = () => 0;
  const free = visitors.arrivals(0, null, always);
  assert.ok(free.cat, 'the cat goes where she likes');
  assert.equal(free.rival, null, 'the rival does not call on the sandbox');
  const level = visitors.arrivals(3, null, always);
  assert.ok(level.rival, 'she calls on a real level');
});

test('nobody visits when the dice say so', () => {
  const never = () => 0.99;
  const out = visitors.arrivals(3, null, never);
  assert.equal(out.cat, null);
  assert.equal(out.rival, null);
});

test('the cat bed brings her round more often', () => {
  const rng = () => 0.6;
  assert.equal(visitors.arrivals(3, null, rng).cat, null);
  assert.ok(visitors.arrivals(3, null, rng, { catChance: 3 }).cat);
});

test('she does not bring a wager to the same level twice running', () => {
  const always = () => 0;
  const record = visitors.sanitise({ lastWagerLevel: 3 });
  assert.equal(visitors.arrivals(3, record, always).rival, null);
  assert.ok(visitors.arrivals(4, record, always).rival);
});

test('a lean wager is won by a lean pass and lost by a fat one', () => {
  const wager = visitors.wagerById('lean-5');
  assert.equal(visitors.judge(wager, { passed: true, parts: 4 }), true);
  assert.equal(visitors.judge(wager, { passed: true, parts: 8 }), false);
  assert.equal(visitors.judge(wager, { passed: false, parts: 4 }), false);
});

test('a bright wager reads the reporters, not the level', () => {
  const wager = visitors.wagerById('bright');
  const low = { result: { final: { GFP: 900 } } };
  const high = { result: { final: { GFP: 2400 } } };
  const other = { result: { final: { LacI: 9000 } } };
  assert.equal(visitors.judge(wager, low), false);
  assert.equal(visitors.judge(wager, high), true);
  assert.equal(visitors.judge(wager, other), false);
});

test('a first-run wager is lost once a second run goes by', () => {
  const wager = visitors.wagerById('first');
  assert.equal(visitors.judge(wager, { passed: true, runsHere: 1 }), true);
  assert.equal(visitors.judge(wager, { passed: true, runsHere: 2 }), false);
  assert.equal(visitors.lost(wager, { passed: false, runsHere: 2 }), true);
  assert.equal(visitors.lost(wager, { passed: false, runsHere: 1 }), false);
});

test('the whiteboard pays half again', () => {
  const wager = visitors.wagerById('lean-5');
  assert.equal(visitors.payout(wager), visitors.WAGER_XP);
  assert.equal(visitors.payout(wager, { rivalBonus: 1.5 }), Math.round(visitors.WAGER_XP * 1.5));
});

test('settling a wager keeps it, and the cat is counted', () => {
  let record = visitors.sanitise(null);
  record = visitors.settle(record, visitors.wagerById('lean-5'), true, 3);
  assert.equal(visitors.wagersWon(record), 1);
  assert.equal(record.lastWagerLevel, 3);
  record = visitors.noteCat(record);
  record = visitors.noteCat(record);
  assert.equal(record.catVisits, 2);
  assert.equal(visitors.sanitise(record).catVisits, 2);
});

test('every wager says what it wants and how it ends', () => {
  for (const w of visitors.WAGERS) {
    assert.ok(['lean', 'light', 'bright', 'first'].includes(w.kind));
    assert.ok(w.taunt.length > 10 && w.ask.length > 10);
    assert.ok(w.won.length > 10 && w.lost.length > 10);
  }
  for (const line of visitors.CAT_LINES) assert.match(line, /Pellet/);
});

/* -------------------------------------------------------------- photo mode */

test('the caption plate says what it is, where it came from and when', () => {
  const plate = photo.caption({
    creature: { name: 'Glowing Darter', tails: 2, swim: 0.75 },
    levelEyebrow: 'Level 3',
    levelTitle: 'Dial it down',
    final: { GFP: 812.4, RFP: 40 },
    construct: GREEN,
    rank: 'Postgrad',
    date: new Date(Date.UTC(2026, 11, 11)),
  });
  assert.equal(plate.title, 'Glowing Darter');
  assert.equal(plate.subtitle, 'Level 3, Dial it down');
  assert.match(plate.lines[0], /GFP 812/);
  assert.ok(plate.lines.some((l) => /2 tails/.test(l)));
  assert.ok(plate.lines.some((l) => /4 blocks/.test(l)));
  assert.equal(plate.lines[plate.lines.length - 1], '11 December 2026');
});

test('an empty dish still makes a photograph', () => {
  const plate = photo.caption({});
  assert.equal(plate.title, 'An empty dish');
  assert.equal(plate.subtitle, 'The free bench');
  assert.ok(plate.lines.length >= 1);
});

test('the file name is one a person can find again', () => {
  const name = photo.filename({
    creature: { name: 'Freckled Paddler' },
    date: new Date(Date.UTC(2026, 0, 5)),
  });
  assert.equal(name, 'splice-freckled-paddler-2026-01-05.png');
  assert.match(photo.filename({}), /^splice-[a-z-]+-\d{4}-\d{2}-\d{2}\.png$/);
});

test('the printed frames come with the tripod', () => {
  assert.equal(photo.framesFor(false).length, 1);
  assert.ok(photo.framesFor(true).length > 1);
  assert.equal(photo.frameById('polaroid', false).id, 'plain');
  assert.equal(photo.frameById('polaroid', true).id, 'polaroid');
  assert.equal(photo.frameById('nonsense', true).id, 'plain');
});

test('the share line is one sentence about the creature', () => {
  const text = photo.shareText({
    creature: { name: 'Glowing Darter', tails: 1, swim: 0.9 },
    levelEyebrow: 'Level 1',
    levelTitle: 'Make it glow',
    final: { GFP: 900 },
    construct: GREEN,
  });
  assert.match(text, /^Glowing Darter — Level 1, Make it glow/);
  assert.match(text, /Grown in Splice\.$/);
});
