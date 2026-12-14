/*
 * Tests for chapter four, where the cell stops glowing for a living. Run with:
 *   node --test
 *
 * As in the chapters before it, each test builds the answer the hints point at, runs
 * it through the real simulator, and checks the real objectives, so a level that
 * cannot be solved fails here rather than in front of a player. These five are the
 * first that are judged on what the cell does rather than on how brightly it glows,
 * so the reference answers also pin the numbers behind swim, stain, call and poison.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';
import story from '../js/story.js';

const { CONSTANTS } = (await import('../js/parts.js')).default;

function asRun(ids, chemicals, crowd) {
  const options = { chemicals: chemicals || {}, crowd: crowd === undefined ? 1 : crowd };
  const result = engine.simulate(ids, options);
  return {
    construct: ids.slice(),
    chemicals: chemicals || {},
    crowd: options.crowd,
    signals: Object.assign({}, result.signals),
    final: Object.assign({}, result.final),
  };
}

function ctxFor(ids, chemicals, crowd, earlier) {
  const options = { chemicals: chemicals || {}, crowd: crowd === undefined ? 1 : crowd };
  const validation = engine.validate(ids);
  const result = engine.simulate(ids, options);
  return {
    result: Object.assign({}, result, { chemicals: options.chemicals, construct: ids.slice() }),
    validation: validation,
    construct: ids.slice(),
    runs: (earlier || []).concat([asRun(ids, chemicals, crowd)]),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function met(levelId, ctx) {
  const lesson = lessons.lessonById(levelId);
  const out = Object.create(null);
  for (const objective of lesson.objectives) out[objective.id] = objective.check(ctx);
  return out;
}

function allMet(levelId, ctx) {
  const results = met(levelId, ctx);
  return Object.keys(results).every(function (id) { return results[id]; });
}

/* The answers the hints point at. */
const SWIMMER = ['J23119', 'B0034', 'motA', 'B0015'];
const STAIN = ['J23119', 'B0034', 'amilCP', 'B0015'];
const CALLER = [
  'J23119', 'B0034', 'luxI', 'B0015',
  'J23119', 'B0032', 'LuxR', 'B0015',
  'pLux', 'B0034', 'GFP', 'B0015',
];
const WAITER = [
  'J23119', 'B0034', 'luxI', 'B0015',
  'J23119', 'B0031', 'LuxR', 'B0015',
  'pLux', 'B0034', 'GFP', 'B0015',
];
const CONTAINED = [
  'pLac', 'B0031', 'TetR', 'LVA', 'B0015',
  'pTet', 'B0034', 'ccdB', 'B0015',
  'J23119', 'B0034', 'GFP', 'B0015',
];

/* ------------------------------------------------------------- the shape */

test('chapter four holds five levels and a finale, and opens on stars', () => {
  const chapter = lessons.CHAPTERS.find((c) => c.id === 4);
  assert.deepEqual(chapter.levels.slice(), [16, 17, 18, 19, 20]);
  assert.equal(chapter.boss, 104);
  assert.ok(chapter.starsNeeded > lessons.CHAPTERS.find((c) => c.id === 3).starsNeeded);
  for (const id of chapter.levels) {
    const lesson = lessons.lessonById(id);
    assert.equal(lesson.chapter, 4);
    assert.ok(lesson.goal.length > 20, id + ' says what it wants');
    assert.ok(lesson.hints.length >= 3, id + ' has hints');
    assert.ok(story.storyFor(id).length > 40, id + ' has a story line');
    assert.ok(story.briefingsFor(id).length >= 1, id + ' introduces an idea');
  }
});

test('chapter four grants the genes that do a job, one level at a time', () => {
  const before = lessons.unlockedThrough(15);
  const added = lessons.unlockedThrough(20).filter((id) => before.indexOf(id) === -1);
  assert.deepEqual(added, ['motA', 'cheZ', 'cheY', 'amilCP', 'luxI', 'ccdB', 'ccdA']);
  /* The quorum switch and its helper came with chapter three, so this chapter only
     has to add the gene that calls out. */
  assert.ok(before.includes('pLux') && before.includes('LuxR'));
});

/* ------------------------------------------------------------ the levels */

test('16: a strong motor gene drives the cell flat out', () => {
  const ctx = ctxFor(SWIMMER, {});
  assert.ok(allMet(16, ctx), JSON.stringify(met(16, ctx)));
  const what = engine.outcomes(ctx.result, SWIMMER);
  assert.equal(what.swim, 1);
  assert.ok(what.motor > 900);
  /* Both pars are reachable with that answer, which is what a teaching level wants. */
  const lesson = lessons.lessonById(16);
  assert.ok(SWIMMER.length <= lesson.par.parts);
  assert.ok(ctx.burden <= lesson.par.burden);
});

test('16: a weak motor is not enough, and is told so', () => {
  const ctx = ctxFor(['J23117', 'B0031', 'motA', 'B0015'], {});
  assert.equal(met(16, ctx).swim, false);
  assert.match(lessons.lessonById(16).nudge(ctx), /full set is 500/);
});

test('17: the stain passes only once the glow is gone', () => {
  const ctx = ctxFor(STAIN, {});
  assert.ok(allMet(17, ctx), JSON.stringify(met(17, ctx)));

  const withGlow = ctxFor(STAIN.concat(['J23119', 'B0034', 'GFP', 'B0015']), {});
  const results = met(17, withGlow);
  assert.equal(results.stain, true);
  assert.equal(results.nolight, false, 'a reporter in the construct fails the second half');
});

test('17: the seed it opens with does not already pass', () => {
  const seed = lessons.lessonById(17).seed.slice();
  assert.equal(allMet(17, ctxFor(seed, {})), false);
});

test('18: the cell lights itself with nothing added', () => {
  const ctx = ctxFor(CALLER, {});
  assert.ok(allMet(18, ctx), JSON.stringify(met(18, ctx)));
  assert.ok(ctx.result.signals.AHL >= 0.3, 'the call is the cell’s own');
  assert.ok(ctx.result.final.GFP > CONSTANTS.onAbove);
  const lesson = lessons.lessonById(18);
  assert.ok(CALLER.length <= lesson.par.parts && ctx.burden <= lesson.par.burden);
});

test('18: pouring the signal in instead does not count', () => {
  const poured = ['J23119', 'B0032', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  const ctx = ctxFor(poured, { AHL: 0.5 });
  assert.equal(met(18, ctx).lit, false);
  assert.match(lessons.lessonById(18).nudge(ctx), /slider is on/);
});

test('19: the same construct is dark alone and lit in a crowd', () => {
  const alone = asRun(WAITER, {}, 0.05);
  const ctx = ctxFor(WAITER, {}, 1, [alone]);
  assert.ok(allMet(19, ctx), JSON.stringify(met(19, ctx)));
  assert.ok(alone.final.GFP < CONSTANTS.offBelow, 'alone it is dark: ' + alone.final.GFP);
  assert.ok(ctx.result.final.GFP > CONSTANTS.onAbove, 'crowded it is lit');
});

test('19: a strong helper opens the switch even alone, which fails it', () => {
  const alone = asRun(CALLER, {}, 0.05);
  const ctx = ctxFor(CALLER, {}, 1, [alone]);
  assert.equal(met(19, ctx).alone, false, 'the strong helper answers to almost no signal');
  assert.equal(met(19, ctx).crowded, true);
});

test('19: one run on its own can never clear both halves', () => {
  assert.equal(allMet(19, ctxFor(WAITER, {}, 1)), false);
  assert.equal(allMet(19, ctxFor(WAITER, {}, 0.05)), false);
});

test('20: fed it lives and glows, starved it kills itself', () => {
  const starved = asRun(CONTAINED, {});
  const ctx = ctxFor(CONTAINED, { IPTG: 1 }, 1, [starved]);
  assert.ok(allMet(20, ctx), JSON.stringify(met(20, ctx)));

  const loose = engine.outcomes(engine.simulate(CONTAINED, {}), CONTAINED);
  assert.equal(loose.poison.dead, true);
  assert.ok(loose.poison.at > 0 && loose.poison.at < 60, 'it dies early: ' + loose.poison.at);

  const fed = engine.outcomes(engine.simulate(CONTAINED, { chemicals: { IPTG: 1 } }), CONTAINED);
  assert.equal(fed.alive, true);
});

test('20: a poison with nothing holding it back fails the fed half', () => {
  const always = ['J23119', 'B0034', 'ccdB', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  const ctx = ctxFor(always, { IPTG: 1 }, 1, [asRun(always, {})]);
  const results = met(20, ctx);
  assert.equal(results.fed, false, 'it dies while it is being fed');
  assert.equal(results.loose, true);
  assert.match(lessons.lessonById(20).nudge(ctx), /wrong way round/);
});

test('20: the strong entry site in front of the blocker leaks the switch shut', () => {
  const leaky = [
    'pLac', 'B0034', 'TetR', 'LVA', 'B0015',
    'pTet', 'B0034', 'ccdB', 'B0015',
    'J23119', 'B0034', 'GFP', 'B0015',
  ];
  const ctx = ctxFor(leaky, {}, 1, []);
  assert.equal(met(20, ctx).loose, false, 'the leak alone holds the poison off');
});

/* -------------------------------------------------------------- the stars */

test('every chapter four level can be three starred by the answer the hints point at', () => {
  const cases = [
    [16, SWIMMER, {}, 1, []],
    [17, STAIN, {}, 1, []],
    [18, CALLER, {}, 1, []],
    [19, WAITER, {}, 1, [asRun(WAITER, {}, 0.05)]],
    [20, CONTAINED, { IPTG: 1 }, 1, [asRun(CONTAINED, {})]],
  ];
  for (const [id, ids, chemicals, crowd, earlier] of cases) {
    const ctx = ctxFor(ids, chemicals, crowd, earlier);
    ctx.lessonPassed = true;
    const lesson = lessons.lessonById(id);
    assert.ok(allMet(id, ctx), 'level ' + id + ' passes');
    assert.equal(lessons.starCount(lesson, ctx), lessons.STARS_PER_LESSON,
      'level ' + id + ' gives three stars: ' + ids.length + ' blocks, burden ' + ctx.burden.toFixed(2));
  }
});
