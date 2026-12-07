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
