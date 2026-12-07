/*
 * Tests for the Splice lesson and gamification layer. Run with:  node --test
 *
 * lessons.js is plain data and small pure functions, so it can be checked without a
 * DOM. These tests pin the current behaviour so the lesson-progression refactor and
 * later lessons cannot change it by accident. No dependencies: node:test and
 * node:assert only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessonsModule from '../js/lessons.js';

const lessons = lessonsModule;
const { CONSTANTS } = (await import('../js/parts.js')).default;

/*
 * The context an objective or badge check is handed. Mirrors what app.js builds in
 * objectiveContext, so these tests exercise the real check functions on real shapes.
 */
function ctx(overrides) {
  const base = {
    result: null,
    validation: { errors: [], warnings: [] },
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    lessonPassed: false,
  };
  return Object.assign(base, overrides || {});
}

function objective(lessonId, objId) {
  const lesson = lessons.lessonById(lessonId);
  return lesson.objectives.find(function (o) { return o.id === objId; });
}

function badge(id) {
  return lessons.BADGES.find(function (b) { return b.id === id; });
}

/* ------------------------------------------------------------- levelFor */

test('level starts at Starter with no experience', () => {
  const level = lessons.levelFor(0);
  assert.equal(level.name, 'Starter');
  assert.equal(level.index, 0);
  assert.equal(level.fraction, 0);
});

test('reaching a threshold exactly promotes to that level', () => {
  assert.equal(lessons.levelFor(100).name, 'Builder');
  assert.equal(lessons.levelFor(250).name, 'Designer');
  assert.equal(lessons.levelFor(500).name, 'Engineer');
});

test('one point short of a threshold stays on the lower level', () => {
  assert.equal(lessons.levelFor(99).name, 'Starter');
  assert.equal(lessons.levelFor(249).name, 'Builder');
  assert.equal(lessons.levelFor(499).name, 'Designer');
});

test('the fraction to the next level is linear within the band', () => {
  /* Builder at 100, Designer at 250: 175 is halfway. */
  const level = lessons.levelFor(175);
  assert.equal(level.name, 'Builder');
  assert.equal(level.fraction, 0.5);
  assert.equal(level.toNext, 75);
});

test('the top level is full and has no next', () => {
  const level = lessons.levelFor(900);
  assert.equal(level.name, 'Engineer');
  assert.equal(level.next, null);
  assert.equal(level.fraction, 1);
  assert.equal(level.toNext, 0);
});

/* --------------------------------------------------- lesson one objectives */

test('the glow objective needs a run above the ON threshold', () => {
  const glow = objective(1, 'glow');
  assert.equal(glow.check(ctx({ result: { final: { GFP: 400 } } })), true);
  assert.equal(glow.check(ctx({ result: { final: { GFP: 200 } } })), false);
  /* Exactly on the threshold does not count: the rule is strictly above. */
  assert.equal(glow.check(ctx({ result: { final: { GFP: CONSTANTS.onAbove } } })), false);
});

test('the glow objective is not met with no run at all', () => {
  const glow = objective(1, 'glow');
  assert.equal(glow.check(ctx({ result: null })), false);
  assert.equal(glow.progress(ctx({ result: null })), null);
});

test('the glow objective reports the rounded protein level', () => {
  const glow = objective(1, 'glow');
  assert.equal(glow.progress(ctx({ result: { final: { GFP: 941.4 } } })), '941 AU');
});

test('the clean objective tracks the error count', () => {
  const clean = objective(1, 'clean');
  assert.equal(clean.check(ctx({ validation: { errors: [], warnings: [] } })), true);
  assert.equal(clean.check(ctx({ validation: { errors: [{}], warnings: [] } })), false);
  assert.equal(clean.progress(ctx({ validation: { errors: [], warnings: [] } })), 'none');
  assert.equal(clean.progress(ctx({ validation: { errors: [{}], warnings: [] } })), '1 to fix');
  assert.equal(clean.progress(ctx({ validation: { errors: [{}, {}], warnings: [] } })), '2 to fix');
});

/* --------------------------------------------------------------- badges */

test('First Light is earned by any run past the ON threshold', () => {
  const b = badge('first-light');
  assert.equal(b.check(ctx({ result: { final: { GFP: 350 } } })), true);
  assert.equal(b.check(ctx({ result: { final: { GFP: 50 } } })), false);
  assert.equal(b.check(ctx({ result: null })), false);
});

test('Clean Build needs a pass with no errors and no warnings', () => {
  const b = badge('clean-build');
  assert.equal(
    b.check(ctx({ lessonPassed: true, validation: { errors: [], warnings: [] } })),
    true
  );
  /* A warning is enough to deny it, even on a pass. */
  assert.equal(
    b.check(ctx({ lessonPassed: true, validation: { errors: [], warnings: [{}] } })),
    false
  );
  /* Not passing denies it regardless. */
  assert.equal(
    b.check(ctx({ lessonPassed: false, validation: { errors: [], warnings: [] } })),
    false
  );
});

/* ------------------------------------------------------ unlockedThrough */

test('lesson one unlocks exactly the parts it lists', () => {
  const unlocked = lessons.unlockedThrough(1);
  assert.deepEqual(
    unlocked.slice().sort(),
    ['B0015', 'B0031', 'B0034', 'GFP', 'J23106', 'J23117', 'J23119'].sort()
  );
});

test('unlocks accumulate: a later lesson keeps the earlier grants', () => {
  const through1 = lessons.unlockedThrough(1);
  const through3 = lessons.unlockedThrough(3);
  for (const id of through1) {
    assert.ok(through3.includes(id), id + ' should still be unlocked at lesson 3');
  }
  assert.ok(through3.length >= through1.length);
});

test('unbuilt later lessons add nothing beyond what is built', () => {
  /* Only lesson one is built, so asking past it returns the same set. */
  const built = lessons.LESSONS.map(function (l) { return l.id; });
  const top = Math.max.apply(null, built);
  assert.deepEqual(lessons.unlockedThrough(top), lessons.unlockedThrough(99));
});

test('a lesson id below the first grants nothing', () => {
  assert.deepEqual(lessons.unlockedThrough(0), []);
});

test('unlockedThrough never returns a duplicate', () => {
  const unlocked = lessons.unlockedThrough(99);
  assert.equal(new Set(unlocked).size, unlocked.length);
});

/* ------------------------------------------------------------ lesson two */

const engine = (await import('../js/engine.js')).default;

/* Run a construct through the real engine and return a context as app.js builds it. */
function runCtx(construct, iptg, runs) {
  const chemicals = { IPTG: iptg };
  const result = engine.simulate(construct, { chemicals: chemicals });
  return ctx({
    result: result,
    construct: construct.slice(),
    runs: runs || [],
  });
}

function asRun(c) {
  return { construct: c.construct, chemicals: c.result.chemicals, final: c.result.final };
}

const SWITCH = ['pLac', 'B0034', 'GFP', 'B0015'];

test('lesson two is built, and grants the IPTG switch, its blocker, and IPTG', () => {
  const two = lessons.lessonById(2);
  assert.ok(two, 'lesson two should exist');
  assert.equal(two.title, 'Switch it on');
  for (const id of ['pLac', 'B0032', 'LacI']) {
    assert.ok(lessons.unlockedThrough(2).includes(id), id + ' should unlock in lesson 2');
  }
  assert.deepEqual(lessons.chemicalsThrough(1), []);
  assert.deepEqual(lessons.chemicalsThrough(2), ['IPTG']);
  assert.equal(lessons.chemicalLesson('IPTG'), 2);
});

test('every lesson seed uses only parts that lesson has unlocked', () => {
  for (const lesson of lessons.LESSONS) {
    const unlocked = lessons.unlockedThrough(lesson.id);
    for (const id of lesson.seed) {
      assert.ok(unlocked.includes(id), id + ' in the seed of lesson ' + lesson.id);
    }
  }
});

test('the IPTG switch is dark without IPTG and lit with it', () => {
  const dark = runCtx(SWITCH, 0);
  const lit = runCtx(SWITCH, 1.0);
  assert.equal(objective(2, 'dark').check(dark), true);
  assert.equal(objective(2, 'lit').check(dark), false);
  assert.equal(objective(2, 'lit').check(lit), true);
  assert.equal(objective(2, 'dark').check(lit), false);
});

test('running the same construct both ways meets the switch objective', () => {
  const first = runCtx(SWITCH, 0);
  assert.equal(objective(2, 'switch').check(first), false);
  const second = runCtx(SWITCH, 1.0, [asRun(first)]);
  assert.equal(objective(2, 'switch').check(second), true);
});

test('swapping parts between the dark run and the lit run does not count', () => {
  /* A weak always-on starter is dark; a strong one is lit with IPTG in. Not a switch. */
  const weak = runCtx(['J23117', 'B0031', 'GFP', 'B0015'], 0);
  assert.equal(objective(2, 'dark').check(weak), true);
  const strong = runCtx(['J23119', 'B0034', 'GFP', 'B0015'], 1.0, [asRun(weak)]);
  assert.equal(objective(2, 'lit').check(strong), true);
  assert.equal(objective(2, 'switch').check(strong), false);
});

test('an always-on starter never counts as dark', () => {
  const c = runCtx(['J23119', 'B0034', 'GFP', 'B0015'], 0);
  assert.equal(objective(2, 'dark').check(c), false);
  assert.match(lessons.lessonById(2).nudge(c), /nothing is switching it/);
});

test('a construct with no green glow is not dark, it is empty', () => {
  const c = runCtx(['pLac', 'B0034', 'LacI', 'B0015'], 0);
  assert.equal(objective(2, 'dark').check(c), false);
});

test('the medium start block lands just short of lit, as the hint says', () => {
  const c = runCtx(['pLac', 'B0032', 'GFP', 'B0015'], 1.0);
  assert.equal(objective(2, 'lit').check(c), false);
  assert.match(lessons.lessonById(2).nudge(c), /still under/);
});

test('the lesson two nudge says what to do next after each half', () => {
  const two = lessons.lessonById(2);
  const dark = runCtx(SWITCH, 0);
  assert.match(two.nudge(dark), /press IPTG/);
  const lit = runCtx(SWITCH, 1.0);
  assert.match(two.nudge(lit), /take the IPTG away/);
  const done = runCtx(SWITCH, 1.0, [asRun(dark)]);
  assert.equal(two.nudge(done), null);
});
