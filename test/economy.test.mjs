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
import { playthrough, chapterReaching, rankReaching, shopTotal, lateShopTotal, gearTotal } from '../tools/economy-model.mjs';

const require = createRequire(import.meta.url);
const ranks = require('../js/ranks.js');
const lessons = require('../js/lessons.js');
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
const TARGET = { postgrad: [0.2, 0.6], postdoc: [0.8, 1.0], lecturer: [1.8, 2.0], reader: [2.8, 3.0], professor: [3.6, 4.0],
  /* Past the main campaign: chapter six's and seven's finales (five is the secret drawer). */
  'head-of-department': [6.0, 6.0], dean: [7.0, 7.0], 'vice-chancellor': [8.0, 8.0] };

test('a typical player reaches each rank around the chapter it belongs to', () => {
  for (const rank of ranks.RANKS.slice(1)) {
    const [lo, hi] = TARGET[rank.id];
    const at = rankReaching('typical', rank);
    assert.ok(at >= lo && at <= hi, `${rank.name} (${rank.at} XP) lands at chapter ${at.toFixed(2)}, want ${lo}-${hi}`);
  }
});

test('playing everything gets you there sooner, but never more than a chapter sooner', () => {
  for (const rank of ranks.RANKS.slice(1)) {
    const fast = rankReaching('completionist', rank);
    const slow = rankReaching('typical', rank);
    assert.ok(fast <= slow, rank.name + ' comes no later for the completionist');
    assert.ok(slow - fast <= 1.0, `${rank.name}: completionist ${fast.toFixed(2)} vs typical ${slow.toFixed(2)}`);
  }
  assert.ok(chapterReaching('completionist', ranks.rankById('professor').at) >= 3, 'Professor is never a chapter-two rank');
});

test('the ranks past Professor wait for chapter six and seven finales, so the late game has them to chase', () => {
  for (const id of ['head-of-department', 'dean']) {
    const rank = ranks.rankById(id);
    const chapter = lessons.CHAPTERS.find((c) => c.boss === rank.after);
    assert.ok(chapter && chapter.id >= 6, id + ' is held for a late finale');
    assert.equal(rankReaching('completionist', rank), chapter.id, id + ' lands on that finale even for a completionist');
    assert.ok(chapterReaching('typical', rank.at) <= chapter.id, id + ': a typical player has the XP by the finale');
  }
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
  for (const item of coins.ITEMS.filter((i) => !i.rank)) {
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

test('chapters six and seven have a shop of their own to spend into', () => {
  const late = coins.ITEMS.filter((i) => i.rank);
  assert.ok(late.length >= 3, 'the late ranks are sold something');
  const lateCoins = (p) => p.chapters.find((c) => c.id === 6).coinsEarned;
  for (const item of late) {
    assert.ok(ranks.rankById(item.rank).after, item.id + ' belongs to a rank held for a late finale');
    assert.ok(item.price <= lateCoins(typical) * 0.75, `${item.id} at ${item.price} is under most of a late chapter`);
  }
  const end = (p) => p.chapters[p.chapters.length - 1].coins;
  const everything = shopTotal() + lateShopTotal();
  assert.ok(end(typical) < everything, 'a typical player finishing chapter seven still has something left to want');
  assert.ok(end(typical) >= everything * 0.9, 'but nearly all of it');
  assert.ok(end(completionist) >= everything, 'and a completionist can have the lot');
});

test('the late stock is hidden and refused until you hold its rank', () => {
  const item = coins.ITEMS.find((i) => i.rank === 'dean');
  const rich = { coins: 5000 };
  assert.equal(coins.buy(Object.assign({ reached: ['undergrad', 'professor'] }, rich), item.id).reason, 'rank');
  assert.ok(coins.buy(Object.assign({ reached: ['dean'] }, rich), item.id).ok);
  const stall = coins.stallFor('day-1', Object.assign({ reached: [] }, rich));
  assert.ok(!stall.offered.some((id) => coins.item(id).rank), 'nor is it on the stall');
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

/* ----------------------------------------------------------- grant season */

const grantsMod = require('../js/grants.js');

test('a typical player scores well at reviews, and only the completionist is outstanding', () => {
  for (const t of typical.terms) assert.ok(t.score >= 50 && t.score < 85, `typical term scored ${t.score}`);
  const main = completionist.terms.filter((t) => t.chapter <= MAIN);
  for (const t of main) assert.ok(t.score >= 85, `completionist term scored ${t.score}`);
});

test('the campus is a campaign-long goal: something after the first review, all of it by the end', () => {
  const costs = grantsMod.CAMPUS.map((c) => c.cost);
  assert.ok(Math.min(...costs) <= typical.terms[0].funding, 'the first review buys something');
  const all = costs.reduce((a, b) => a + b, 0);
  const at = (run, id) => run.chapters.find((c) => c.id === id).funds;
  const last = typical.chapters[typical.chapters.length - 1];
  assert.ok(all > at(typical, 4), 'something is still to buy after chapter four');
  assert.ok(all > at(typical, 6), 'and still after chapter six, so chapter seven funds the last piece');
  assert.ok(all <= last.funds, 'all of it by the end of the campaign');
  assert.ok(last.funds - all < 30, 'no more than one term left over at the end');
});

test('sets and campus together never lift coins or hints too far', () => {
  const sum = (kind) =>
    coins.SETS.filter((s) => s.bonus.kind === kind).reduce((n, s) => n + s.bonus.value, 0) +
    grantsMod.CAMPUS.filter((c) => c.bonus && c.bonus.kind === kind).reduce((n, c) => n + c.bonus.value, 0);
  assert.ok(sum('coins') <= 0.1 + 1e-9, 'coins lift ' + sum('coins'));
  for (const c of grantsMod.CAMPUS) assert.ok(!c.bonus || !['coins', 'xp'].includes(c.bonus.kind), c.id + ' adds no income');
  assert.ok(sum('hints') <= 0.5, 'hint discount ' + sum('hints'));
  assert.ok(sum('stall') <= 2);
  assert.ok(sum('vigour') <= 0.1);
  /* Everything bought by chapter two's end: the lift over chapters three and four stays modest. */
  const later = typical.chapters[MAIN - 1].coins - typical.chapters[1].coins;
  assert.ok(later * sum('coins') < later * 0.2);
});
