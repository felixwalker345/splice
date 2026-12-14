/*
 * Tests for lab ranks and the cosmetics they unlock. Run with:  node --test
 *
 * Ranks replace the four flat titles experience used to buy. What matters here is that
 * the ladder is sane, that a rank reached is never taken away, and that every rank
 * above the first hands over something a player can actually point at.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import ranks from '../js/ranks.js';
import lessons from '../js/lessons.js';
import achievements from '../js/achievements.js';

/* ------------------------------------------------------------ the ladder */

test('the ladder runs from Undergrad to Vice-Chancellor, rising all the way', () => {
  assert.equal(ranks.RANKS[0].name, 'Undergrad');
  assert.equal(ranks.RANKS[0].at, 0, 'the first rank is free');
  assert.equal(ranks.RANKS[ranks.RANKS.length - 1].name, 'Vice-Chancellor');
  for (let i = 1; i < ranks.RANKS.length; i++) {
    assert.ok(
      ranks.RANKS[i].at > ranks.RANKS[i - 1].at,
      ranks.RANKS[i].name + ' costs more than ' + ranks.RANKS[i - 1].name
    );
  }
});

test('every rank from Postgrad to Professor opens exactly one room, and none past it', () => {
  const professor = ranks.RANKS.findIndex((r) => r.id === 'professor');
  ranks.RANKS.forEach((rank, i) => {
    if (i === 0) return;
    const opened = rank.unlocks.filter((item) => item.kind === 'room');
    assert.equal(opened.length, i <= professor ? 1 : 0, rank.id + (i <= professor ? ' opens one room' : ' opens no room'));
  });
  assert.equal(
    ranks.RANKS[0].unlocks.filter((item) => item.kind === 'room').length,
    0,
    'an undergraduate works at a borrowed bench'
  );
});

test('every rank says what it is, and every rank but the first hands something over', () => {
  for (const rank of ranks.RANKS) {
    assert.ok(rank.blurb.length > 20, rank.id + ' says what the rank is like');
    assert.ok(rank.id && rank.name, rank.id + ' is named');
  }
  for (const rank of ranks.RANKS.slice(1)) {
    assert.ok(rank.unlocks.length > 0, rank.id + ' unlocks something');
    for (const item of rank.unlocks) {
      assert.ok(
        ['bench', 'hat', 'room'].indexOf(item.kind) !== -1,
        item.id + ' is a bench dressing, a hat or a room'
      );
      assert.ok(item.name && item.desc.length > 10, item.id + ' explains itself');
    }
  }
});

test('all three kinds of unlock exist, and no id is handed over twice', () => {
  const kinds = new Set();
  const seen = new Set();
  for (const rank of ranks.RANKS) {
    for (const item of rank.unlocks) {
      kinds.add(item.kind);
      assert.equal(seen.has(item.id), false, item.id + ' is unlocked once');
      seen.add(item.id);
    }
  }
  assert.deepEqual([...kinds].sort(), ['bench', 'hat', 'room']);
});

/* -------------------------------------------------------------- rankFor */

test('experience buys exactly the rank it reaches', () => {
  assert.equal(ranks.rankFor(0).name, 'Undergrad');
  for (const rank of ranks.RANKS) {
    assert.equal(ranks.rankFor(rank.at).id, rank.id, rank.at + ' XP is ' + rank.name);
    if (rank.at > 0) {
      assert.notEqual(ranks.rankFor(rank.at - 1).id, rank.id, 'one short does not promote');
    }
  }
});

test('the bar fills across the band and the top rank is full', () => {
  const second = ranks.RANKS[1];
  const third = ranks.RANKS[2];
  const half = second.at + (third.at - second.at) / 2;
  const mid = ranks.rankFor(half);
  assert.equal(mid.id, second.id);
  assert.equal(mid.fraction, 0.5);
  assert.equal(mid.toNext, third.at - half);

  const top = ranks.rankFor(1e6);
  assert.equal(top.name, 'Vice-Chancellor');
  assert.equal(top.next, null);
  assert.equal(top.fraction, 1);
  assert.equal(top.toNext, 0);
});

test('nonsense experience reads as none rather than breaking the bar', () => {
  for (const bad of [-50, NaN, Infinity, undefined, null, 'lots']) {
    const rank = ranks.rankFor(bad);
    assert.equal(rank.index, 0);
    assert.ok(rank.fraction >= 0 && rank.fraction <= 1);
  }
});

/* ----------------------------------------------------------- cosmetics */

test('cosmetics accumulate, and nothing unlocked is ever taken away', () => {
  let held = 0;
  for (const rank of ranks.RANKS) {
    const now = ranks.unlockedCosmetics(rank.at).length;
    assert.ok(now >= held, 'nothing is lost on promotion to ' + rank.name);
    held = now;
  }
  assert.equal(ranks.unlockedCosmetics(0).length, 0);
  assert.equal(
    ranks.unlockedCosmetics(1e6).length,
    Object.keys(ranks.COSMETICS).length,
    'the professor holds the lot'
  );
});

test('a cosmetic is held exactly at the rank that hands it over', () => {
  for (const id of Object.keys(ranks.COSMETICS)) {
    const item = ranks.COSMETICS[id];
    assert.equal(ranks.hasCosmetic(item.at, id), true, id + ' is held at ' + item.at);
    assert.equal(ranks.hasCosmetic(item.at - 1, id), false, id + ' is not held before');
  }
});

test('the creature wears the newest hat, and none before the first one', () => {
  const hats = [];
  for (const rank of ranks.RANKS) {
    for (const item of rank.unlocks) {
      if (item.kind === 'hat') hats.push(ranks.COSMETICS[item.id]);
    }
  }
  assert.equal(ranks.hatFor(0), null, 'no hat to begin with');
  for (const hat of hats) {
    assert.equal(ranks.hatFor(hat.at).id, hat.id, hat.id + ' is worn once unlocked');
  }
  assert.equal(ranks.hatFor(1e6).id, hats[hats.length - 1].id, 'the last hat wins');
});

test('bench dressing, hats and rooms can be asked for apart', () => {
  const top = 1e6;
  const bench = ranks.cosmeticsOfKind(top, 'bench');
  const hats = ranks.cosmeticsOfKind(top, 'hat');
  const rooms = ranks.cosmeticsOfKind(top, 'room');
  assert.ok(bench.length > 0 && hats.length > 0 && rooms.length > 0);
  assert.equal(
    bench.length + hats.length + rooms.length,
    Object.keys(ranks.COSMETICS).length
  );
  assert.ok(bench.every(function (i) { return i.kind === 'bench'; }));
  assert.deepEqual(ranks.cosmeticsOfKind(top, 'nonsense'), []);
});

test('the next promotion says what it hands over', () => {
  assert.deepEqual(
    ranks.nextUnlocks(0).map(function (i) { return i.id; }),
    ranks.RANKS[1].unlocks.map(function (i) { return i.id; })
  );
  assert.deepEqual(ranks.nextUnlocks(1e6), [], 'the professor has nothing left to come');
});

test('a rank can be looked up by id', () => {
  assert.equal(ranks.rankById('professor').name, 'Professor');
  assert.equal(ranks.rankById('emeritus'), null);
});

/* -------------------------------------------------------- reachability */

test('Professor is reachable from what the game can actually pay out', () => {
  /*
   * The ranks are drawn against the main campaign, chapters one to four, which is
   * where docs/economy.md puts the last promotion. Later chapters are played past
   * Professor, so counting their stars here would push the top rank up every time a
   * level is added and march it off the curve the economy test holds it to.
   */
  const main = lessons.CHAPTERS.filter(function (c) { return c.id <= 4 && !c.secret; });
  const campaign = main.reduce(function (n, c) {
    return n + c.levels.length + (c.boss ? 1 : 0);
  }, 0);
  const fromStars = campaign * lessons.STARS_PER_LESSON * lessons.XP_PER_STAR;
  const everyStar = lessons.LESSONS.length * lessons.STARS_PER_LESSON * lessons.XP_PER_STAR;
  const fromAchievements = achievements.totalXp();
  const top = ranks.rankById('professor');
  assert.ok(
    fromStars < top.at,
    'the top rank asks for more than the campaign\u2019s stars alone, so the achievements matter'
  );
  assert.ok(
    top.at <= fromStars + fromAchievements,
    'but it can be reached by the end of the campaign, on every star and every achievement'
  );
  assert.ok(top.at < everyStar, 'and nobody who has played all of it is left short of it');
});

test('the ranks past Professor are reachable by playing the later chapters', () => {
  /* Contracts, bouts and the rest pay XP too; tools/economy-model.mjs and
     test/economy.test.mjs place these at chapter six's and seven's finales. */
  const everyStar = lessons.LESSONS.length * lessons.STARS_PER_LESSON * lessons.XP_PER_STAR;
  const professor = ranks.rankById('professor');
  for (const id of ['head-of-department', 'dean']) {
    const rank = ranks.rankById(id);
    assert.ok(rank.at > professor.at, id + ' comes after Professor');
    assert.ok(rank.at <= everyStar + achievements.totalXp(), id + ' is within reach of every star and achievement');
  }
});

test('a rank held for a finale waits for it, and says so', () => {
  const passed = new Set();
  ranks.setPassed((id) => passed.has(id));
  try {
    const hod = ranks.rankById('head-of-department');
    let r = ranks.rankFor(hod.at + 50);
    assert.equal(r.id, 'professor', 'the XP alone does not make you Head of Department');
    assert.equal(r.waiting, hod.after);
    assert.equal(r.toNext, 0);
    assert.match(ranks.nextLine(r, () => 'The hand-over'), /^Pass The hand-over to become Head of Department\.$/);
    assert.ok(!ranks.hasCosmetic(hod.at + 50, 'hard-hat'), 'nor hands over its hat');
    passed.add(hod.after);
    r = ranks.rankFor(hod.at + 50);
    assert.equal(r.id, 'head-of-department');
    assert.equal(r.waiting, null);
    /* Dean's finale passed before Head of Department's still waits for the rank below. */
    passed.clear(); passed.add(ranks.rankById('dean').after);
    assert.equal(ranks.rankFor(99999).id, 'professor');
  } finally {
    ranks.setPassed(null);
  }
  assert.equal(ranks.rankFor(99999).id, 'vice-chancellor', 'with no check set, the XP decides as before');
});
