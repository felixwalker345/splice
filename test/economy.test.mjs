/*
 * The economy, held to the curve in docs/economy.md. Run with:  node --test
 *
 * These read the real payouts and prices through tools/economy-model.mjs, which walks
 * a typical player and a completionist through the campaign. If a change moves a rank,
 * a price or a payout off the curve, one of these says which and by how much. Change
 * the numbers or change the doc, but not one without the other.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { playthrough, chapterReaching, shopTotal, gearTotal } from '../tools/economy-model.mjs';

const require = createRequire(import.meta.url);
const ranks = require('../js/ranks.js');
const coins = require('../js/coins.js');
const upgrades = require('../js/upgrades.js');
const assistant = require('../js/assistant.js');
const contracts = require('../js/contracts.js');

const typical = playthrough('typical');
const completionist = playthrough('completionist');
const MAIN = 4; // chapters in the main campaign; five is the secret drawer
const levelsPerChapter = 6;
const coinsPerLevel = typical.chapters[0].coinsEarned / levelsPerChapter;

/* Where each rank should land for a typical player, in chapters (1.0 = end of chapter one). */
const TARGET = { postgrad: [0.2, 0.6], postdoc: [0.8, 1.0], lecturer: [1.8, 2.0], reader: [2.8, 3.0], professor: [3.6, 4.0] };

test('a typical player reaches each rank around the chapter it belongs to', () => {
  for (const rank of ranks.RANKS.slice(1)) {
    const [lo, hi] = TARGET[rank.id];
    const at = chapterReaching('typical', rank.at);
    assert.ok(at >= lo && at <= hi, `${rank.name} (${rank.at} XP) lands at chapter ${at.toFixed(2)}, want ${lo}-${hi}`);
  }
});

test('playing everything gets you there sooner, but never more than a chapter sooner', () => {
  for (const rank of ranks.RANKS.slice(1)) {
    const fast = chapterReaching('completionist', rank.at);
    const slow = chapterReaching('typical', rank.at);
    assert.ok(fast <= slow, rank.name + ' comes no later for the completionist');
    assert.ok(slow - fast <= 1.0, `${rank.name}: completionist ${fast.toFixed(2)} vs typical ${slow.toFixed(2)}`);
  }
  assert.ok(chapterReaching('completionist', ranks.RANKS.at(-1).at) >= 3, 'Professor is never a chapter-two rank');
});

test('no single source carries the XP curve on its own', () => {
  const total = typical.chapters[MAIN - 1].xp;
  const contractXp = contracts.CONTRACTS.reduce((n, c) => n + c.reward.xp, 0);
  assert.ok(contractXp < total * 0.3, 'contracts are a side income, not the campaign');
  for (const c of contracts.CONTRACTS) assert.ok(c.reward.xp <= 4 * 50, c.id + ' pays no more than four stars');
});

test('contracts keep turning up in every chapter of the campaign', () => {
  const opens = contracts.CONTRACTS.map((c) => c.after);
  for (const [first, last] of [[1, 5], [6, 10], [11, 15], [16, 20]]) {
    assert.ok(opens.some((a) => a >= first && a <= last), `a contract opens in levels ${first}-${last}`);
  }
});

test('the first purchase comes after a level or two, not before one and not after a chapter', () => {
  const cheapest = Math.min(...coins.ITEMS.map((i) => i.price));
  assert.ok(cheapest >= coinsPerLevel * 0.25, `cheapest item ${cheapest} vs ${coinsPerLevel.toFixed(0)} coins a level`);
  assert.ok(cheapest <= coinsPerLevel, 'something is affordable after the first level');
});

test('every ordinary item costs at most a chapter of play; the limited ones at most half again', () => {
  const chapterCoins = typical.chapters[0].coinsEarned;
  for (const item of coins.ITEMS) {
    const cap = item.limited ? chapterCoins * 0.5 : chapterCoins * 0.4;
    assert.ok(item.price <= cap, `${item.id} at ${item.price} is out of reach (${cap.toFixed(0)})`);
  }
});

test('the whole shop takes the campaign to buy, and a completionist can finish it', () => {
  const all = shopTotal();
  assert.ok(all > typical.chapters[1].coins, 'two chapters do not empty the shop');
  assert.ok(all <= completionist.chapters[MAIN - 1].coins, 'everything is buyable by the end of chapter four');
  assert.ok(all >= typical.chapters[MAIN - 1].coins * 0.9, 'a typical player still has something left to want');
});

test('a hint costs well under a level, even before the retainer', () => {
  for (const price of assistant.PRICES) assert.ok(price <= coinsPerLevel * 0.5, `hint at ${price}`);
});

test('each set bonus is worth having without paying for itself twice over', () => {
  const papers = coins.SETS.find((s) => s.bonus.kind === 'coins');
  const cost = papers.items.reduce((n, id) => n + coins.item(id).price, 0);
  /* Bought at the end of chapter two, the bonus lifts chapters three and four. */
  const later = typical.chapters[MAIN - 1].coins - typical.chapters[1].coins;
  const back = later * papers.bonus.value;
  assert.ok(back >= cost * 0.25, `the papers set returns ${back.toFixed(0)} of ${cost}`);
  assert.ok(back <= cost, 'the papers set does not print money');
  for (const set of coins.SETS) assert.ok(set.bonus.value > 0 && set.bonus.value <= 1, set.id);
  assert.ok(coins.hintDiscount(null) >= 0);
});

test('lab gear is a mid-game goal: one piece early, the lot by the end of the campaign', () => {
  const cheapest = Math.min(...upgrades.UPGRADES.map((u) => u.cost));
  assert.ok(cheapest <= typical.chapters[0].xp * 0.25, 'a first piece of gear in chapter one');
  const all = gearTotal();
  assert.ok(all > typical.chapters[1].xp, 'not everything by the end of chapter two');
  assert.ok(all <= typical.chapters[MAIN - 1].xp, 'everything by the end of chapter four');
});
