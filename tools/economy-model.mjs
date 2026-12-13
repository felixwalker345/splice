/*
 * A model of what a player earns, level by level, from the real economy data.
 *
 * Run it to print the curve:   node tools/economy-model.mjs
 * test/economy.test.mjs runs the same model and holds the game to docs/economy.md.
 *
 * Nothing here is invented: every payout and price is read from the modules that own
 * it (lessons, coins, ranks, upgrades, contracts, visitors, achievements, assistant,
 * secrets). What the model adds is a player, described by PLAYERS below: how many
 * stars they take, how often Dr Vance turns up and is beaten, which achievements land
 * in which chapter. Those habits are guesses, written down so they can be argued with.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lessons = require('../js/lessons.js');
const coins = require('../js/coins.js');
const ranks = require('../js/ranks.js');
const upgrades = require('../js/upgrades.js');
const contracts = require('../js/contracts.js');
const rivalry = require('../js/rivalry.js');
const achievements = require('../js/achievements.js');
const grants = require('../js/grants.js');

/*
 * The chapter (1-5) by which a player has usually earned each achievement, and
 * whether a typical player gets it at all. Untagged achievements are counted as
 * completionist-only in the last chapter, so a new one cannot inflate the typical
 * curve by accident.
 */
const ACHIEVEMENT_CHAPTER = {
  'first-light': [1, true], 'full-spectrum': [1, true], 'clean-build': [1, true],
  'minimalist': [1, true], 'three-stars': [1, true], 'survivor': [1, true],
  'under-contract': [1, true],
  'featherweight': [2, true], 'fifty-runs': [2, true], 'menagerie': [2, true],
  'curator': [2, true], 'honours': [2, false], 'corridor-rival': [2, true],
  'kitted-out': [2, true],
  'preferred-supplier': [3, true], 'well-read': [3, true], 'hardy': [3, true],
  'glowing-city': [3, true], 'mutant': [3, true], 'cat-person': [3, true],
  'gel-reader': [3, true], 'clean-slide': [3, true],
  'two-hundred-runs': [4, true], 'quartermaster': [4, false], 'cytologist': [4, false],
  'shoestring': [4, false], 'steady-hand': [4, false], 'free-hand': [4, false],
};

/*
 * Two players. `typical` passes everything, takes two stars first time and goes back
 * for the third on one level in three; `completionist` takes every star and every
 * achievement. Per-chapter extras are the small coin faucets (creatures, dailies,
 * friendly bouts, secrets, chaos, the gel bench).
 */
export const PLAYERS = {
  typical: {
    stars: (i) => (i % 3 === 2 ? 3 : 2),
    arrivalsPerLevel: 2,
    wagerWinRate: 0.5,
    contractsPerLevel: 1,
    perChapter: { creatures: 4, dailies: 2, battles: 2, secrets: 0.5, chaos: 1, gel: 1 },
    playsSecretChapter: false,
    all: false,
  },
  completionist: {
    stars: () => 3,
    arrivalsPerLevel: 3,
    wagerWinRate: 0.8,
    contractsPerLevel: 2,
    perChapter: { creatures: 9, dailies: 3, battles: 3, secrets: 1.6, chaos: 1, gel: 3 },
    playsSecretChapter: true,
    all: true,
  },
};

/* Average coins a secret pays, over the secrets that pay coins. */
function secretCoins() {
  let sum = 0;
  let n = 0;
  for (const s of require('../js/secrets.js').SECRETS || []) {
    if (s.prize && s.prize.kind === 'coins') { sum += s.prize.amount; n += 1; }
  }
  return n ? sum / n : coins.PAY.secret;
}

function achievementList() {
  return achievements.ACHIEVEMENTS || Object.values(achievements).find(Array.isArray);
}

/*
 * Walk a player through the campaign. Returns one row per level with cumulative XP,
 * coins and rank, plus chapter totals. Coin bonuses from sets are left out on purpose:
 * the curve is for a player who has bought nothing yet, so it is the floor.
 */
export function playthrough(kind) {
  const p = PLAYERS[kind] || PLAYERS.typical;
  const rows = [];
  const chapters = [];
  let xp = 0;
  let purse = 0;
  let done = {};
  let index = 0;
  let funds = 0;
  let terms = [];
  let tally = { stars: 0, badges: 0, contracts: 0, creatures: 0 };
  const secretPay = secretCoins();
  for (const chapter of lessons.CHAPTERS) {
    if (chapter.secret && !p.playsSecretChapter) continue;
    const start = { xp, coins: purse };
    const ids = chapter.levels.concat(chapter.boss ? [chapter.boss] : []);
    /* Achievements and creatures for the grant panel, spread evenly over the chapter. */
    let chapterBadges = 0;
    for (const a of achievementList()) {
      const tag = ACHIEVEMENT_CHAPTER[a.id] || [4, false];
      if (Math.min(tag[0], 4) === Math.min(chapter.id, 4) && (tag[1] || p.all) && !chapter.secret) chapterBadges += 1;
    }
    for (const id of ids) {
      const stars = p.stars(index);
      index += 1;
      const isBoss = id === chapter.boss;
      xp += stars * lessons.XP_PER_STAR;
      purse += coins.totalOf(coins.payForRun(
        { passed: true, stars, starsGained: stars, starsHeld: stars },
        { wasPassed: false, boss: isBoss, starsPerLevel: lessons.STARS_PER_LESSON },
      ));
      /*
       * Dr Vance: she brings each act once, on the level after it comes due, and the
       * player wins it at their own rate. Expected value, not a coin toss.
       */
      for (const act of rivalry.ACTS) {
        if (act.after + 1 !== id) continue;
        xp += Math.round(act.xp * p.wagerWinRate);
        purse += Math.round(act.xp * p.wagerWinRate / 2);
      }
      /* Contracts: the board offers what this level allows, cheapest first. */
      const board = contracts.boardFor(isBoss ? ids[ids.length - 2] : id, done, contracts.BOARD_SIZE);
      for (const c of board.slice(0, p.contractsPerLevel)) {
        done = Object.assign({}, done, { [c.id]: true });
        xp += c.reward.xp;
        purse += c.reward.coins || 0;
        tally.contracts += 1;
      }
      tally.stars += stars;
      tally.badges += chapterBadges / ids.length;
      tally.creatures += p.perChapter.creatures / ids.length;
      /* Grant season: a term closes every TERM_LENGTH levels passed. */
      if (index % grants.TERM_LENGTH === 0) {
        const r = grants.review({
          stars: tally.stars, contracts: tally.contracts,
          badges: Math.round(tally.badges), creatures: Math.round(tally.creatures),
        });
        funds += r.funding;
        terms.push({ chapter: chapter.id, score: r.score, grade: r.grade.name, funding: r.funding, funds });
        tally = { stars: 0, badges: 0, contracts: 0, creatures: 0 };
      }
      rows.push({ chapter: chapter.id, level: id, boss: isBoss, xp, coins: purse, rank: ranks.rankFor(xp).name });
    }
    for (const a of achievementList()) {
      const tag = ACHIEVEMENT_CHAPTER[a.id] || [4, false];
      const lands = Math.min(tag[0], 4) === Math.min(chapter.id, 4);
      if (lands && (tag[1] || p.all) && !chapter.secret) xp += a.xp;
    }
    const x = p.perChapter;
    purse += Math.round(
      x.creatures * coins.PAY.creature + x.dailies * coins.PAY.daily + x.battles * coins.PAY.battle +
      x.secrets * secretPay + (chapter.id <= 3 ? x.chaos * coins.PAY.chaosSurvived : 0) + x.gel * 6,
    );
    rows[rows.length - 1].xp = xp;
    rows[rows.length - 1].coins = purse;
    rows[rows.length - 1].rank = ranks.rankFor(xp).name;
    chapters.push({ id: chapter.id, title: chapter.title, xp, coins: purse, funds, xpEarned: xp - start.xp, coinsEarned: purse - start.coins, rank: ranks.rankFor(xp).name });
  }
  return { rows, chapters, terms, xp, coins: purse, funds };
}

/* The chapter, counted as a fraction (2.4 = two fifths through chapter three), at which XP first reaches `at`. */
export function chapterReaching(kind, at, field = 'xp') {
  const { rows } = playthrough(kind);
  let before = 0;
  let chapterRows = {};
  for (const r of rows) (chapterRows[r.chapter] = chapterRows[r.chapter] || []).push(r);
  for (const [id, list] of Object.entries(chapterRows)) {
    for (let i = 0; i < list.length; i++) {
      if (list[i][field] >= at) return Number(id) - 1 + (i + 1) / list.length;
    }
    before = Number(id);
  }
  return Infinity;
}

/*
 * Where a rank lands: when its XP is banked, or, for a rank held for a finale
 * (`after`), the end of that finale's chapter if that is later.
 */
export function rankReaching(kind, rank) {
  const byXp = chapterReaching(kind, rank.at);
  if (!rank.after) return byXp;
  const chapter = lessons.CHAPTERS.find((c) => c.boss === rank.after);
  return Math.max(byXp, chapter ? chapter.id : Infinity);
}

/* Everything the shop sells once, at list price. */
export function shopTotal() {
  return coins.ITEMS.filter((s) => !s.rank).reduce((n, s) => n + s.price, 0);
}

/* The late shop: what only a Head of Department or a Dean is sold. */
export function lateShopTotal() {
  return coins.ITEMS.filter((s) => s.rank).reduce((n, s) => n + s.price, 0);
}

export function campusTotal() {
  return grants.CAMPUS.reduce((n, c) => n + c.cost, 0);
}

export function gearTotal() {
  return upgrades.UPGRADES.reduce((n, u) => n + u.cost, 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const kind of Object.keys(PLAYERS)) {
    const run = playthrough(kind);
    console.log(`\n${kind}`);
    for (const c of run.chapters) {
      console.log(`  ch${c.id}  +${c.xpEarned} XP (${c.xp}, ${c.rank})   +${c.coinsEarned} coins (${c.coins})   funding £${c.funds}k`);
    }
    console.log('  terms: ' + run.terms.map((t) => `${t.grade} ${t.score} £${t.funding}k`).join(', '));
  }
  console.log('\nranks', ranks.RANKS.map((r) => `${r.name} ${r.at}`).join(', '));
  for (const r of ranks.RANKS.slice(1)) {
    console.log(`  ${r.name}: typical ch ${rankReaching('typical', r).toFixed(2)}, completionist ch ${rankReaching('completionist', r).toFixed(2)}`);
  }
  console.log('shop total', shopTotal(), ' late shop', lateShopTotal(), ' gear total', gearTotal(), ' campus total', campusTotal());
}
