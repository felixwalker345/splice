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
 * The context an objective check is handed. Mirrors what app.js builds in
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
  return {
    construct: c.construct,
    chemicals: c.result.chemicals,
    environment: c.result.environment,
    final: c.result.final,
  };
}

/* A run in a dish the dials have been moved on, for the sensing lessons. */
function runWorld(construct, environment, runs) {
  const result = engine.simulate(construct, { environment: environment });
  return ctx({ result: result, construct: construct.slice(), runs: runs || [] });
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

/* -------------------------------------------------- lessons three to five */

test('lessons three, four, and five are built with the right unlocks', () => {
  assert.equal(lessons.lessonById(3).title, 'Read the room');
  assert.equal(lessons.lessonById(4).title, 'Smell of bananas');
  assert.equal(lessons.lessonById(5).title, 'Fix the broken one');
  for (const id of ['RFP', 'pHeat', 'pCold']) {
    assert.ok(lessons.unlockedThrough(3).includes(id), id + ' should unlock in lesson 3');
  }
  for (const id of ['pBAD', 'BSMT1']) {
    assert.ok(lessons.unlockedThrough(4).includes(id), id + ' should unlock in lesson 4');
  }
  for (const id of ['pTet', 'TetR']) assert.ok(lessons.unlockedThrough(5).includes(id));
  assert.deepEqual(lessons.chemicalsThrough(5), ['IPTG', 'arabinose', 'aTc']);
  assert.equal(lessons.chemicalLesson('arabinose'), 4);
  assert.equal(lessons.chemicalLesson('aTc'), 5);
});

/* The reference answer to lesson three: one colour per end of the dial. */
const ROOM = ['pHeat', 'B0034', 'RFP', 'B0015', 'pCold', 'B0034', 'GFP', 'B0015'];

test('lesson three is answered by two sensing stretches, read at both ends of the dial', () => {
  const hot = runWorld(ROOM, { temperature: 42 });
  assert.equal(objective(3, 'hot-red').check(hot), true);
  assert.equal(objective(3, 'hot-dark').check(hot), true);
  /* One run cannot show both answers: the cold half is not met yet. */
  assert.equal(objective(3, 'cold-green').check(hot), false);

  const cold = runWorld(ROOM, { temperature: 25 }, [asRun(hot)]);
  assert.equal(objective(3, 'cold-green').check(cold), true);
  assert.equal(objective(3, 'cold-dark').check(cold), true);
  /* And the hot half still counts, because it was the same construct. */
  assert.equal(objective(3, 'hot-red').check(cold), true);
});

test('lesson three ignores a run made in the middle of the dial', () => {
  const usual = runWorld(ROOM, { temperature: 37 });
  for (const id of ['hot-red', 'hot-dark', 'cold-green', 'cold-dark']) {
    assert.equal(objective(3, id).check(usual), false, id + ' at 37');
  }
  assert.match(lessons.lessonById(3).nudge(usual), /both switches are shut/);
});

test('lesson three will not take one colour for both ends', () => {
  const onlyHot = ['pHeat', 'B0034', 'RFP', 'B0015'];
  const hot = runWorld(onlyHot, { temperature: 42 });
  const cold = runWorld(onlyHot, { temperature: 25 }, [asRun(hot)]);
  assert.equal(objective(3, 'hot-red').check(cold), true);
  assert.equal(objective(3, 'cold-green').check(cold), false);
  assert.match(lessons.lessonById(3).nudge(cold), /Green is not being made/);
});

test('lesson three is unmoved by a lamp that ignores the room', () => {
  const lamp = ['J23119', 'B0034', 'GFP', 'B0015'];
  const hot = runWorld(lamp, { temperature: 42 });
  assert.equal(objective(3, 'hot-dark').check(hot), false, 'green is on when it should be dark');
  assert.equal(objective(3, 'hot-red').check(hot), false);
});

/* Run a construct in a dish with sugar in it or not, for the banana lesson. */
function runSugar(construct, sugar, runs) {
  const chemicals = sugar ? { arabinose: 0.5 } : {};
  const result = engine.simulate(construct, { chemicals: chemicals });
  return ctx({ result: result, construct: construct.slice(), runs: runs || [] });
}

test('lesson four smells of bananas on sugar and of nothing without it', () => {
  const build = ['pBAD', 'B0034', 'BSMT1', 'B0015'];
  const dry = runSugar(build, false);
  assert.equal(objective(4, 'quiet').check(dry), true);
  assert.equal(objective(4, 'bananas').check(dry), false);
  const wet = runSugar(build, true, [asRun(dry)]);
  assert.equal(objective(4, 'bananas').check(wet), true);
  assert.equal(objective(4, 'quiet').check(wet), true, 'the dry run still counts');
  assert.match(objective(4, 'bananas').progress(wet), /% of a full smell/);
});

test('lesson four is not answered by a flask that always smells', () => {
  const always = ['J23119', 'B0034', 'BSMT1', 'B0015'];
  const dry = runSugar(always, false);
  assert.equal(objective(4, 'quiet').check(dry), false);
  assert.match(lessons.lessonById(4).nudge(dry), /smells with no sugar/);
});

test('lesson four is not answered by a lamp: a glow is not a smell', () => {
  const lamp = ['pBAD', 'B0034', 'GFP', 'B0015'];
  const wet = runSugar(lamp, true);
  assert.equal(objective(4, 'bananas').check(wet), false);
  assert.match(lessons.lessonById(4).nudge(wet), /banana enzyme/);
});

test('lesson four wants the smell plain, not a trace of it', () => {
  const faint = ['pBAD', 'B0032', 'BSMT1', 'B0015'];
  const wet = runSugar(faint, true);
  assert.equal(objective(4, 'bananas').check(wet), false);
  assert.match(lessons.lessonById(4).nudge(wet), /the smell is faint/);
});

/* Run a construct with an arbitrary chemical set, for the sugar and aTc switches. */
function runChem(construct, chemicals, runs) {
  const result = engine.simulate(construct, { chemicals: chemicals });
  return ctx({ result: result, construct: construct.slice(), runs: runs || [] });
}

test('lesson five: the aTc switch is wide open until something blocks it', () => {
  const five = lessons.lessonById(5);
  /* Strip the blocker stretch out of the broken construct and it glows for nobody's sake. */
  const bare = runChem(['pTet', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(objective(5, 'dark').check(bare), false);
  assert.match(five.nudge(bare), /making too little/);

  /* A weak blocker source shuts it, and aTc opens it again. */
  const build = ['J23117', 'B0031', 'TetR', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
  const off = runChem(build, {});
  const on = runChem(build, { aTc: 0.5 }, [asRun(off)]);
  assert.equal(objective(5, 'dark').check(off), true);
  assert.equal(objective(5, 'lit').check(on), true);
  assert.equal(objective(5, 'switch').check(on), true);
});

test('lesson five: the construct as handed over cannot be rescued by aTc', () => {
  const five = lessons.lessonById(5);
  const broken = five.seed.slice();
  const on = runChem(broken, { aTc: 1.0 });
  assert.equal(objective(5, 'lit').check(on), false, 'the fault is that aTc does nothing');
  assert.match(five.nudge(on), /Make less blocker/);
  /* And the mend works: the same lamp, with the blocker made weakly. */
  const mended = ['pTet', 'B0034', 'GFP', 'B0015', 'J23117', 'B0031', 'TetR', 'B0015'];
  const off = runChem(mended, {});
  const lit = runChem(mended, { aTc: 0.5 }, [asRun(off)]);
  assert.equal(objective(5, 'switch').check(lit), true);
});

/*
 * Lesson ids are not play order: the hidden chapter five (21-23) sits below chapter
 * six (24 on), so "every lesson up to this id" used to hand the three secret parts to
 * anyone who reached chapter six. Secrets are found, never given by the campaign.
 */
test('the campaign past the hidden chapter never grants its secret parts', () => {
  const hidden = lessonsModule.CHAPTERS.find((c) => c.secret);
  const secretGrants = hidden.levels.flatMap((id) => lessonsModule.lessonById(id).unlocks || []);
  assert.ok(secretGrants.length > 0);
  for (const chapter of lessonsModule.CHAPTERS) {
    if (chapter.secret) continue;
    for (const id of chapter.levels.concat(chapter.boss ? [chapter.boss] : [])) {
      const lesson = lessonsModule.lessonById(id);
      const got = lessonsModule.unlockedThrough(lesson.grantsThrough || id);
      for (const part of secretGrants) assert.ok(!got.includes(part), 'level ' + id + ' grants secret part ' + part);
    }
  }
  /* Inside the hidden chapter itself, its own parts are on the bench. */
  for (const id of hidden.levels) {
    const own = lessonsModule.lessonById(id).unlocks || [];
    for (const part of own) assert.ok(lessonsModule.unlockedThrough(id).includes(part));
  }
});

test('chapter seven waits for chapter six\'s finale, whatever the stars say', () => {
  const seven = lessons.CHAPTERS.find((c) => c.id === 7);
  const stars = {};
  for (const c of lessons.CHAPTERS) if (c.id <= 4) for (const id of c.levels.concat([c.boss])) stars[id] = 3;
  assert.ok(lessons.totalStars(stars) >= seven.starsNeeded, 'enough stars from chapters one to four');
  assert.equal(lessons.chapterOpen(seven, stars), false);
  stars[105] = 1;
  assert.equal(lessons.chapterOpen(seven, stars), true);
});
