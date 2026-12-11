/*
 * Tests for the achievements. Run with:  node --test
 *
 * js/achievements.js is plain data and pure functions, so everything here runs
 * without a DOM. The point of these tests is that each achievement can actually be
 * earned by something a player could do, that none can be earned twice, and that the
 * ones depending on another module stay unearned until that module says so.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import achievements from '../js/achievements.js';
import lessons from '../js/lessons.js';
import engine from '../js/engine.js';
import partsModule from '../js/parts.js';

const { CONSTANTS, PARTS, INDUCERS } = partsModule;

/* A view of one run, shaped exactly as app.js builds it. */
function view(overrides) {
  const o = overrides || {};
  const base = {
    ctx: Object.assign({
      result: null,
      validation: { errors: [], warnings: [] },
      construct: [],
      runs: [],
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
      parts: 0,
      burden: 0,
      lessonPassed: false,
    }, o.ctx || {}),
    level: o.level === undefined ? lessons.lessonById(1) : o.level,
    outcome: o.outcome || { passed: false, stars: 0 },
    stats: o.stats || achievements.newStats(),
    sandbox: !!o.sandbox,
    chapters: o.chapters || lessons.CHAPTERS,
  };
  return base;
}

function ids(list) {
  return list.map(function (a) { return a.id; });
}

/* Run a real construct, so the checks see real numbers. */
function runOf(construct, chemicals) {
  return engine.simulate(construct, { chemicals: chemicals || {} });
}

const GREEN = ['J23106', 'B0034', 'GFP', 'B0015'];
const BOTH = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];

/* ------------------------------------------------------------- the stats */

test('a run is counted, and what it used is remembered', () => {
  const result = runOf(GREEN);
  const stats = achievements.recordRun(achievements.newStats(), view({
    ctx: { result: result, construct: GREEN.slice(), parts: 4, burden: 0.4 },
    outcome: { passed: true, stars: 3 },
  }));
  assert.equal(stats.runs, 1);
  assert.equal(stats.cleanRuns, 1);
  assert.deepEqual(stats.levelsCleared, [1]);
  assert.deepEqual(stats.threeStarred, [1]);
  assert.deepEqual(stats.partsUsed.slice().sort(), GREEN.slice().sort());
  assert.equal(stats.leanestBlocks, 4);
  assert.equal(stats.lightestLoad, 0.4);
});

test('recordRun does not touch the stats it is handed', () => {
  const before = achievements.newStats();
  const after = achievements.recordRun(before, view({}));
  assert.equal(before.runs, 0);
  assert.equal(after.runs, 1);
});

test('a failed run still counts as a run, but clears no level', () => {
  const stats = achievements.recordRun(achievements.newStats(), view({
    ctx: { validation: { errors: [{ message: 'no' }], warnings: [] } },
  }));
  assert.equal(stats.runs, 1);
  assert.equal(stats.cleanRuns, 0);
  assert.deepEqual(stats.levelsCleared, []);
  assert.equal(stats.leanestBlocks, null);
});

test('a sandbox run is counted apart, and clears nothing', () => {
  const stats = achievements.recordRun(achievements.newStats(), view({
    ctx: { construct: GREEN.slice(), parts: 4 },
    outcome: { passed: true, stars: 3 },
    sandbox: true,
  }));
  assert.equal(stats.sandboxRuns, 1);
  assert.deepEqual(stats.levelsCleared, []);
  assert.deepEqual(stats.threeStarred, []);
});

test('only a chemical actually added counts as tried', () => {
  const result = runOf(['pBAD', 'B0034', 'GFP', 'B0015'], { ara: 0.2, IPTG: 0 });
  const stats = achievements.recordRun(achievements.newStats(), view({
    ctx: { result: result },
  }));
  assert.deepEqual(stats.chemicalsUsed, ['ara']);
});

test('the leanest and lightest are kept at their best', () => {
  let stats = achievements.recordRun(achievements.newStats(), view({
    ctx: { construct: BOTH.slice(), parts: 6, burden: 1.2 },
    outcome: { passed: true, stars: 1 },
  }));
  stats = achievements.recordRun(stats, view({
    ctx: { construct: GREEN.slice(), parts: 4, burden: 0.4 },
    outcome: { passed: true, stars: 1 },
  }));
  /* A scruffier answer afterwards must not spoil the record. */
  stats = achievements.recordRun(stats, view({
    ctx: { construct: BOTH.slice(), parts: 6, burden: 1.9 },
    outcome: { passed: true, stars: 1 },
  }));
  assert.equal(stats.leanestBlocks, 4);
  assert.equal(stats.lightestLoad, 0.4);
});

/* -------------------------------------------------------------- the notes */

test('a note holding a number is kept at its highest', () => {
  let stats = achievements.note(achievements.newStats(), 'cells-lit', 120);
  stats = achievements.note(stats, 'cells-lit', 200);
  stats = achievements.note(stats, 'cells-lit', 3);
  assert.equal(achievements.noteValue(stats, 'cells-lit'), 200);
});

test('a note with no value is a plain fact', () => {
  const stats = achievements.note(achievements.newStats(), 'chaos-survived');
  assert.equal(achievements.noted(stats, 'chaos-survived'), true);
  assert.equal(achievements.noted(stats, 'chaos-all-survived'), false);
});

test('a note of zero is not a fact', () => {
  const stats = achievements.note(achievements.newStats(), 'cells-lit', 0);
  assert.equal(achievements.noted(stats, 'cells-lit'), false);
});

/* ------------------------------------------------------ earning them once */

test('First Light comes from a green run past the ON threshold', () => {
  const earned = achievements.earnedNow(view({ ctx: { result: runOf(GREEN) } }), null);
  assert.ok(ids(earned).includes('first-light'));
});

test('a dark run earns nothing', () => {
  const earned = achievements.earnedNow(view({}), null);
  assert.deepEqual(earned, []);
});

test('Full Spectrum needs both colours in the one run', () => {
  const both = achievements.earnedNow(view({ ctx: { result: runOf(BOTH) } }), null);
  assert.ok(ids(both).includes('full-spectrum'));
  const green = achievements.earnedNow(view({ ctx: { result: runOf(GREEN) } }), null);
  assert.ok(!ids(green).includes('full-spectrum'));
});

test('an achievement already held is never offered again', () => {
  const v = view({ ctx: { result: runOf(GREEN) } });
  const held = { 'first-light': true };
  assert.ok(!ids(achievements.earnedNow(v, held)).includes('first-light'));
});

test('Clean Build wants a pass with nothing flagged at all', () => {
  const pass = { passed: true, stars: 1 };
  const clean = view({ ctx: { result: runOf(GREEN) }, outcome: pass });
  assert.ok(ids(achievements.earnedNow(clean, null)).includes('clean-build'));
  const warned = view({
    ctx: { result: runOf(GREEN), validation: { errors: [], warnings: [{ message: 'hm' }] } },
    outcome: pass,
  });
  assert.ok(!ids(achievements.earnedNow(warned, null)).includes('clean-build'));
});

test('Minimalist and Featherweight read the construct, not the run', () => {
  const v = view({
    ctx: { result: runOf(GREEN), construct: GREEN.slice(), parts: 4, burden: 0.4 },
    outcome: { passed: true, stars: 3 },
  });
  const got = ids(achievements.earnedNow(v, null));
  assert.ok(got.includes('minimalist'));
  assert.ok(got.includes('featherweight'));
});

test('neither is given for a run that did not pass', () => {
  const v = view({
    ctx: { result: runOf(GREEN), construct: GREEN.slice(), parts: 4, burden: 0.4 },
    outcome: { passed: false, stars: 0 },
  });
  const got = ids(achievements.earnedNow(v, null));
  assert.ok(!got.includes('minimalist'));
  assert.ok(!got.includes('featherweight'));
});

test('Full Marks comes from three stars on any level', () => {
  let stats = achievements.newStats();
  stats = achievements.recordRun(stats, view({
    ctx: { construct: GREEN.slice(), parts: 4 },
    outcome: { passed: true, stars: 3 },
  }));
  const got = ids(achievements.earnedNow(view({ stats: stats }), null));
  assert.ok(got.includes('three-stars'));
});

test('Honours wants three stars on every level in chapter one', () => {
  const chapter = lessons.CHAPTERS.find(function (c) { return c.id === 1; });
  let stats = achievements.newStats();
  for (const id of chapter.levels.slice(0, -1)) {
    stats = achievements.recordRun(stats, view({
      level: lessons.lessonById(id),
      outcome: { passed: true, stars: 3 },
    }));
  }
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('honours'));
  const last = chapter.levels[chapter.levels.length - 1];
  stats = achievements.recordRun(stats, view({
    level: lessons.lessonById(last),
    outcome: { passed: true, stars: 3 },
  }));
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('honours'));
});

test('Well Read wants every chemical tried', () => {
  let stats = achievements.newStats();
  for (const id of Object.keys(INDUCERS)) {
    assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('well-read'));
    stats = achievements.note(stats, 'unused', true);
    stats.chemicalsUsed.push(id);
  }
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('well-read'));
});

test('Quartermaster wants every part in the drawer used', () => {
  const stats = achievements.newStats();
  for (const part of PARTS) {
    if (part.shown) stats.partsUsed.push(part.id);
  }
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('quartermaster'));
  stats.partsUsed.pop();
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('quartermaster'));
});

test('the counting achievements land exactly on their number', () => {
  const stats = achievements.newStats();
  stats.runs = 49;
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('fifty-runs'));
  stats.runs = 50;
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('fifty-runs'));
  stats.kept = 10;
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('curator'));
  stats.sandboxRuns = 20;
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('free-hand'));
});

test('a kept construct is counted', () => {
  const stats = achievements.recordKeep(achievements.newStats());
  assert.equal(stats.kept, 1);
});

/* --------------------------------------------- the ones other modules know */

test('the chaos achievements wait for a note', () => {
  let stats = achievements.newStats();
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('survivor'));
  stats = achievements.note(stats, 'chaos-survived');
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('survivor'));
  stats = achievements.note(stats, 'chaos-all-survived');
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('hardy'));
});

test('Shoestring wants a lean circuit, not just any survival', () => {
  let stats = achievements.note(achievements.newStats(), 'chaos-survived-leanest', 7);
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('shoestring'));
  /* The note is kept at its highest, so the leanest is reported on its own id. */
  stats = achievements.newStats();
  stats = achievements.note(stats, 'chaos-survived-leanest', 4);
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('shoestring'));
});

test('the creature achievements wait for their numbers', () => {
  let stats = achievements.note(achievements.newStats(), 'creatures-found', 5);
  assert.ok(!ids(achievements.earnedNow(view({ stats: stats }), null)).includes('menagerie'));
  stats = achievements.note(stats, 'creatures-found', 6);
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('menagerie'));
  stats = achievements.note(stats, 'cells-lit', 200);
  assert.ok(ids(achievements.earnedNow(view({ stats: stats }), null)).includes('glowing-city'));
});

/* -------------------------------------------------------------- the shape */

test('every achievement says what it is and what it wants', () => {
  const seen = new Set();
  for (const item of achievements.ACHIEVEMENTS) {
    assert.ok(item.id && !seen.has(item.id), 'ids are unique: ' + item.id);
    seen.add(item.id);
    assert.ok(item.name && item.name.length < 24, item.id + ' has a short name');
    assert.ok(item.desc && /\.$/.test(item.desc), item.id + ' describes itself in a sentence');
    assert.ok(item.wants && /\.$/.test(item.wants), item.id + ' says what to aim at');
    assert.equal(typeof item.xp, 'number');
    assert.ok(item.xp > 0 && item.xp % 25 === 0, item.id + ' pays a round amount');
    assert.equal(typeof item.check, 'function');
    if (item.needs) assert.ok(['chaos', 'creatures'].includes(item.needs));
    assert.equal(achievements.byId(item.id), item);
  }
  assert.equal(achievements.byId('nothing-like-this'), null);
});

test('the three badges that came before kept their ids, so old saves keep them', () => {
  for (const id of ['first-light', 'full-spectrum', 'clean-build']) {
    assert.ok(achievements.byId(id), id + ' is still there');
  }
});

test('a check that throws never breaks a run', () => {
  const broken = view({});
  broken.ctx = null; /* every check reads ctx, so all of them will throw */
  assert.deepEqual(achievements.earnedNow(broken, null), []);
});

test('what they are all worth together', () => {
  assert.equal(achievements.totalXp(), achievements.ACHIEVEMENTS.reduce(function (sum, a) {
    return sum + a.xp;
  }, 0));
  assert.ok(achievements.totalXp() > 500);
});
