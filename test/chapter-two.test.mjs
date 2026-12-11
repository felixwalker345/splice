/*
 * Tests for chapter two, the five challenge levels. Run with:  node --test
 *
 * Every level here is a target rather than a lesson, so the thing worth pinning is
 * that the target can actually be hit with the parts the five lessons unlocked, and
 * that it cannot be hit by accident. Each test builds the intended answer, runs it
 * through the real simulator, and checks the real objectives.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const { CONSTANTS } = (await import('../js/parts.js')).default;

/* One run of a construct, in the shape app.js keeps and hands to the checks. */
function asRun(ids, chemicals) {
  const result = engine.simulate(ids, { chemicals: chemicals || {} });
  return {
    construct: ids.slice(),
    chemicals: chemicals || {},
    final: Object.assign({}, result.final),
  };
}

/* The context after running ids with these chemicals, carrying the earlier runs. */
function ctxFor(ids, chemicals, earlier) {
  const validation = engine.validate(ids);
  const result = engine.simulate(ids, { chemicals: chemicals || {} });
  return {
    result: Object.assign({}, result, { chemicals: chemicals || {} }),
    validation: validation,
    construct: ids.slice(),
    runs: (earlier || []).slice(),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function objective(lessonId, objId) {
  return lessons.lessonById(lessonId).objectives.find(function (o) { return o.id === objId; });
}

/* Whether a set of runs, played in order, finishes every objective of a level. */
function plays(lessonId, ids, doses) {
  const lesson = lessons.lessonById(lessonId);
  const met = Object.create(null);
  const earlier = [];
  for (const dose of doses) {
    const ctx = ctxFor(ids, dose, earlier);
    for (const o of lesson.objectives) {
      if (o.check(ctx)) met[o.id] = true;
    }
    earlier.push(asRun(ids, dose));
  }
  return lesson.objectives.every(function (o) { return met[o.id]; });
}

/* ------------------------------------------------------------ the shape */

test('chapter two holds five levels, all of them built', () => {
  const two = lessons.CHAPTERS.find(function (c) { return c.id === 2; });
  assert.equal(two.levels.length, 5);
  for (const id of two.levels) {
    const lesson = lessons.lessonById(id);
    assert.ok(lesson, 'level ' + id + ' is built');
    assert.equal(lesson.chapter, 2);
    assert.ok(lesson.par, 'level ' + id + ' declares par');
    assert.ok(lesson.hints.length > 0, 'level ' + id + ' has hints');
  }
});

test('chapter two unlocks nothing new, because the lessons granted it all', () => {
  const throughFive = lessons.unlockedThrough(5);
  assert.deepEqual(lessons.unlockedThrough(10), throughFive);
  assert.deepEqual(lessons.chemicalsThrough(10), lessons.chemicalsThrough(5));
});

test('chapter two opens on stars, not on order', () => {
  const two = lessons.CHAPTERS.find(function (c) { return c.id === 2; });
  assert.ok(two.starsNeeded > 0);
  assert.equal(lessons.chapterOpen(two, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }), false);
  assert.equal(lessons.chapterOpen(two, { 1: 3, 2: 3, 3: 2 }), true);
  /* Chapter one is open to everybody. */
  assert.equal(lessons.chapterOpen(lessons.CHAPTERS[0], {}), true);
});

test('stars are totalled across the levels and cannot be inflated', () => {
  assert.equal(lessons.totalStars({ 1: 3, 2: 2 }), 5);
  assert.equal(lessons.totalStars({ 1: 99 }), lessons.STARS_PER_LESSON);
  assert.equal(lessons.totalStars({ 1: -4 }), 0);
  assert.equal(lessons.totalStars({ 404: 3 }), 0, 'a level that does not exist scores nothing');
  assert.equal(lessons.totalStars(null), 0);
});

/* ------------------------------------------------------- six: dim the lights */

test('six: the strong starter with the medium start block lands in the band', () => {
  const build = ['J23119', 'B0032', 'GFP', 'B0015'];
  assert.equal(plays(6, build, [{}]), true);
  assert.equal(lessons.starCount(lessons.lessonById(6),
    Object.assign(ctxFor(build, {}), { lessonPassed: true })), 3);
});

test('six: the obvious bright answer overshoots, and says so', () => {
  const ctx = ctxFor(['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(objective(6, 'band').check(ctx), false);
  assert.match(lessons.lessonById(6).nudge(ctx), /over the top/);
});

test('six: a dim answer is under the band, and says so', () => {
  const ctx = ctxFor(['J23106', 'B0032', 'GFP', 'B0015'], {});
  assert.equal(objective(6, 'band').check(ctx), false);
  assert.match(lessons.lessonById(6).nudge(ctx), /under the band/);
});

/* --------------------------------------------------- seven: bright and faint */

test('seven: strong green and medium red in one stretch passes', () => {
  const build = ['J23119', 'B0034', 'GFP', 'B0032', 'RFP', 'B0015'];
  const out = engine.simulate(build).final;
  assert.ok(out.GFP > 600 && out.RFP >= 100 && out.RFP <= 300);
  assert.equal(plays(7, build, [{}]), true);
});

test('seven: two strong start blocks make the red too bright', () => {
  const ctx = ctxFor(['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'], {});
  assert.equal(objective(7, 'faint').check(ctx), false);
  assert.match(lessons.lessonById(7).nudge(ctx), /too bright/);
});

test('seven: no red at all is named as the thing missing', () => {
  const ctx = ctxFor(['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.match(lessons.lessonById(7).nudge(ctx), /add Red glow/i);
});

/* ------------------------------------------------------ eight: either will do */

test('eight: two switches feeding one colour passes in three runs', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'];
  assert.equal(plays(8, build, [{}, { IPTG: 1.0 }, { arabinose: 1.0 }]), true);
});

test('eight: one switch alone cannot answer both chemicals', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015'];
  assert.equal(plays(8, build, [{}, { IPTG: 1.0 }, { arabinose: 1.0 }]), false);
});

test('eight: changing the construct between runs does not count', () => {
  const dark = asRun(['pLac', 'B0034', 'GFP', 'B0015'], {});
  const other = ['pBAD', 'B0034', 'GFP', 'B0015'];
  const ctx = ctxFor(other, { arabinose: 1.0 }, [dark]);
  assert.equal(objective(8, 'dark').check(ctx), false, 'the dark run was a different construct');
});

test('eight: both chemicals at once is called out', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'];
  const ctx = ctxFor(build, { IPTG: 1.0, arabinose: 1.0 });
  assert.match(lessons.lessonById(8).nudge(ctx), /one at a time/);
  assert.equal(objective(8, 'iptg').check(ctx), false, 'sugar was in too, so this run says nothing');
});

/* ------------------------------------------------------- nine: traffic lights */

test('nine: a colour per chemical passes across two runs', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'RFP', 'B0015'];
  assert.equal(plays(9, build, [{ IPTG: 1.0 }, { arabinose: 1.0 }]), true);
});

test('nine: a colour that is never made reads as dark, which is what the level wants', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'RFP', 'B0015'];
  const ctx = ctxFor(build, { IPTG: 1.0 });
  assert.equal(objective(9, 'no-red').check(ctx), true);
  assert.equal(objective(9, 'green').check(ctx), true);
  assert.equal(objective(9, 'red').check(ctx), false);
});

test('nine: wiring both colours to one switch fails the level', () => {
  const build = ['pLac', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];
  assert.equal(plays(9, build, [{ IPTG: 1.0 }, { arabinose: 1.0 }]), false);
});

/* ------------------------------------------------------- ten: hold it steady */

test('ten: a dialled dose lands the glow in the band', () => {
  const build = ['pBAD', 'B0034', 'GFP', 'B0015'];
  const level = engine.simulate(build, { chemicals: { arabinose: 0.15 } }).final.GFP;
  assert.ok(level >= 300 && level <= 350, 'the hint names a dose that works: ' + level);
  assert.equal(plays(10, build, [{ arabinose: 0.15 }]), true);
});

test('ten: a full dose runs past the band', () => {
  const ctx = ctxFor(['pBAD', 'B0034', 'GFP', 'B0015'], { arabinose: 1.0 });
  assert.equal(objective(10, 'steady').check(ctx), false);
  assert.match(lessons.lessonById(10).nudge(ctx), /over the top/);
});

test('ten: landing in the band with no chemical in does not count', () => {
  /* The band is reachable without a switch at all, so the level asks for a dose. */
  const ctx = ctxFor(['J23106', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(objective(10, 'dosed').check(ctx), false);
});

/* --------------------------------------------------------------- the whole lot */

test('every chapter two level is solvable with the parts the lessons unlocked', () => {
  const answers = {
    6: [['J23119', 'B0032', 'GFP', 'B0015'], [{}]],
    7: [['J23119', 'B0034', 'GFP', 'B0032', 'RFP', 'B0015'], [{}]],
    8: [['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'],
        [{}, { IPTG: 1.0 }, { arabinose: 1.0 }]],
    9: [['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'RFP', 'B0015'],
        [{ IPTG: 1.0 }, { arabinose: 1.0 }]],
    10: [['pBAD', 'B0034', 'GFP', 'B0015'], [{ arabinose: 0.15 }]],
  };
  const unlocked = new Set(lessons.unlockedThrough(5));
  for (const id of Object.keys(answers)) {
    const [build, doses] = answers[id];
    for (const part of build) {
      assert.ok(unlocked.has(part), 'level ' + id + ' uses ' + part + ', which is unlocked');
    }
    assert.equal(engine.validate(build).errors.length, 0, 'level ' + id + ' answer is valid');
    assert.equal(plays(Number(id), build, doses), true, 'level ' + id + ' is solvable');
  }
});

test('the three star par of every chapter two level is reachable by its answer', () => {
  const answers = {
    6: ['J23119', 'B0032', 'GFP', 'B0015'],
    7: ['J23119', 'B0034', 'GFP', 'B0032', 'RFP', 'B0015'],
    8: ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'],
    9: ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'RFP', 'B0015'],
    10: ['pBAD', 'B0034', 'GFP', 'B0015'],
  };
  for (const id of Object.keys(answers)) {
    const build = answers[id];
    const ctx = Object.assign(ctxFor(build, {}), { lessonPassed: true });
    assert.equal(
      lessons.starCount(lessons.lessonById(Number(id)), ctx), 3,
      'level ' + id + ' can be three-starred'
    );
  }
});

/* ---------------------------------------------------------------- sandbox */

test('the sandbox is a level in shape with nothing to meet', () => {
  const s = lessons.SANDBOX;
  assert.equal(s.id, 0);
  assert.deepEqual(s.objectives, []);
  assert.deepEqual(s.hints, []);
  assert.equal(s.par, null);
  assert.deepEqual(s.seed, []);
  assert.equal(s.unlocks.length, 0, 'the interface grants it everything, not the data');
});

test('the sandbox is in no chapter, so it never scores', () => {
  assert.equal(lessons.chapterOf(0), null);
  assert.equal(lessons.totalStars({ 0: 3 }), 0);
  assert.equal(lessons.lessonById(0), null, 'it is not one of the levels');
});
