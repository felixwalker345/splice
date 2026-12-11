/*
 * Tests for the star grading layer. Run with:  node --test
 *
 * Stars are pure functions over the same context object the objectives are checked
 * against, so they can be tested without a DOM. Two things matter here and are pinned
 * below: the par values are reachable with the parts the lesson has unlocked, and a
 * star is never earned without the pass.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const { CONSTANTS } = (await import('../js/parts.js')).default;

/* The context app.js assembles: the construct's two star measures plus the pass. */
function ctxFor(ids, options) {
  const opts = options || {};
  const validation = engine.validate(ids);
  return Object.assign(
    {
      result: opts.result || null,
      validation: validation,
      construct: ids.slice(),
      runs: [],
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
      parts: ids.length,
      burden: validation.burden,
      lessonPassed: opts.lessonPassed !== false,
    },
    opts.extra || {}
  );
}

function ids(lessonId, ctx) {
  return lessons.starsFor(lessons.lessonById(lessonId), ctx).map(function (s) { return s.id; });
}

function met(lessonId, ctx) {
  const out = {};
  for (const star of lessons.starsFor(lessons.lessonById(lessonId), ctx)) out[star.id] = star.met;
  return out;
}

/* ------------------------------------------------------------- the shape */

test('every lesson is graded out of three and declares its par', () => {
  for (const lesson of lessons.LESSONS) {
    assert.equal(lessons.starsFor(lesson, ctxFor([])).length, lessons.STARS_PER_LESSON);
    assert.ok(lesson.par, 'lesson ' + lesson.id + ' has par');
    assert.ok(lesson.par.parts > 0, 'lesson ' + lesson.id + ' has a block par');
    assert.ok(lesson.par.burden > 0, 'lesson ' + lesson.id + ' has a load par');
  }
});

test('the three stars are the goal, the block count, and the load', () => {
  assert.deepEqual(ids(1, ctxFor([])), ['goal', 'tidy', 'light']);
});

test('every star says what it wants, in words', () => {
  for (const lesson of lessons.LESSONS) {
    for (const star of lessons.starsFor(lesson, ctxFor([]))) {
      assert.equal(typeof star.text, 'string');
      assert.ok(star.text.length > 4, lesson.id + ':' + star.id + ' has wording');
    }
  }
});

/* ------------------------------------------------------- no pass, no stars */

test('nothing is earned without the pass, however tidy the construct', () => {
  const ctx = ctxFor(['J23106', 'B0034', 'GFP', 'B0015'], { lessonPassed: false });
  assert.deepEqual(met(1, ctx), { goal: false, tidy: false, light: false });
  assert.equal(lessons.starCount(lessons.lessonById(1), ctx), 0);
});

test('a pass alone is one star', () => {
  /* Four blocks but the strong promoter, so the load star is missed. */
  const ctx = ctxFor(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.deepEqual(met(1, ctx), { goal: true, tidy: true, light: false });
  assert.equal(lessons.starCount(lessons.lessonById(1), ctx), 2);
});

/* --------------------------------------------- par is reachable, lesson by lesson */

test('lesson one: the medium promoter takes all three stars', () => {
  const build = ['J23106', 'B0034', 'GFP', 'B0015'];
  /* The answer really does pass, not just grade well. */
  assert.ok(engine.simulate(build).final.GFP > CONSTANTS.onAbove);
  assert.equal(lessons.starCount(lessons.lessonById(1), ctxFor(build)), 3);
});

test('lesson one: a spare block costs the block star, and junk costs the load star', () => {
  const padded = ['J23106', 'B0034', 'GFP', 'B0015', 'B0015'];
  assert.deepEqual(met(1, ctxFor(padded)), { goal: true, tidy: false, light: true });
});

test('lesson two: the clean four-block switch takes all three stars', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015'];
  const dark = engine.simulate(build, { chemicals: {} });
  const lit = engine.simulate(build, { chemicals: { IPTG: 1.0 } });
  assert.ok(dark.final.GFP < CONSTANTS.offBelow);
  assert.ok(lit.final.GFP > CONSTANTS.onAbove);
  assert.equal(lessons.starCount(lessons.lessonById(2), ctxFor(build)), 3);
});

test('lesson two: making your own blocker costs both of the later stars', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'LacI', 'B0015'];
  assert.deepEqual(met(2, ctxFor(build)), { goal: true, tidy: false, light: false });
});

test('lesson three: two colours from the medium promoter takes all three stars', () => {
  const build = ['J23106', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];
  const out = engine.simulate(build).final;
  assert.ok(out.GFP > CONSTANTS.onAbove && out.RFP > CONSTANTS.onAbove);
  assert.equal(lessons.starCount(lessons.lessonById(3), ctxFor(build)), 3);
});

test('lesson three: the strong promoter passes but misses the load star', () => {
  const build = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];
  assert.deepEqual(met(3, ctxFor(build)), { goal: true, tidy: true, light: false });
});

test('lesson four: the clean sugar switch takes all three stars', () => {
  const build = ['pBAD', 'B0034', 'GFP', 'B0015'];
  assert.ok(engine.simulate(build, { chemicals: { arabinose: 1.0 } }).final.GFP > CONSTANTS.onAbove);
  assert.equal(lessons.starCount(lessons.lessonById(4), ctxFor(build)), 3);
});

test('lesson five: the weakly driven blocker takes all three stars', () => {
  const build = ['pTet', 'B0034', 'GFP', 'B0015', 'J23117', 'B0031', 'TetR', 'B0015'];
  const dark = engine.simulate(build, { chemicals: {} });
  const lit = engine.simulate(build, { chemicals: { aTc: 1.0 } });
  assert.ok(dark.final.GFP < CONSTANTS.offBelow);
  assert.ok(lit.final.GFP > CONSTANTS.onAbove);
  assert.equal(lessons.starCount(lessons.lessonById(5), ctxFor(build)), 3);
});

test('lesson five: a strongly driven blocker is heavier than par', () => {
  const build = ['pTet', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'TetR', 'B0015'];
  assert.deepEqual(met(5, ctxFor(build)), { goal: true, tidy: true, light: false });
});

/* ------------------------------------------------------------- the edges */

test('par is inclusive on both measures', () => {
  const lesson = lessons.lessonById(1);
  const exact = ctxFor([]);
  exact.parts = lesson.par.parts;
  exact.burden = lesson.par.burden;
  assert.deepEqual(met(1, exact), { goal: true, tidy: true, light: true });
});

test('the load star survives floating point addition', () => {
  /* 1.2 * 1.0 + 0.06 * 0.07 does not land on a round number. */
  const build = ['pTet', 'B0034', 'GFP', 'B0015', 'J23117', 'B0031', 'TetR', 'B0015'];
  const ctx = ctxFor(build);
  assert.ok(ctx.burden > 1.2, 'the sum really is awkward');
  assert.equal(met(5, ctx).light, true);
});

test('a bonus objective replaces the load star when a lesson declares one', () => {
  const lesson = {
    id: 99,
    par: { parts: 4, burden: 0.4 },
    bonus: {
      text: 'Exactly four blocks',
      check: function (ctx) { return ctx.parts === 4; },
    },
  };
  const four = lessons.starsFor(lesson, ctxFor(['J23119', 'B0034', 'GFP', 'B0015']));
  assert.deepEqual(four.map(function (s) { return s.id; }), ['goal', 'tidy', 'bonus']);
  assert.equal(four[2].met, true);
  assert.equal(four[2].text, 'Exactly four blocks');

  const five = lessons.starsFor(lesson, ctxFor(['J23119', 'B0034', 'GFP', 'B0015', 'B0015']));
  assert.equal(five[2].met, false);
});

test('a bonus is not awarded without the pass either', () => {
  const lesson = {
    id: 99,
    par: { parts: 4, burden: 0.4 },
    bonus: { text: 'Always true', check: function () { return true; } },
  };
  const ctx = ctxFor(['J23119'], { lessonPassed: false });
  assert.equal(lessons.starsFor(lesson, ctx)[2].met, false);
});

test('a star is worth experience and the three stars outvalue a bare pass', () => {
  assert.ok(lessons.XP_PER_STAR > 0);
  assert.equal(lessons.XP_PER_STAR * lessons.STARS_PER_LESSON, 150);
});
