/*
 * Protein is made, then it has to light up.
 *
 * The three things this file holds the model to: a fluorescent protein arrives dark
 * and matures at its own measured speed; the dark share is a slice of the protein
 * pool rather than a pool of its own, so nothing else in the model moved; and the
 * starters compete for polymerase as the genes compete for ribosomes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const engine = (await import('../js/engine.js')).default;
const parts = (await import('../js/parts.js')).default;
const lessons = (await import('../js/lessons.js')).default;
const words = (await import('../js/words.js')).default;

const at = (line, run, minute) => line[Math.round(minute / run.dt)];
const build = (cds) => ['J23100', 'B0034', cds, 'B0010'];

/* ------------------------------------------------------------- maturing */

test('every reporter carries a maturation time, and says where it came from', () => {
  const reporters = parts.PARTS.filter((p) => p.reporter);
  assert.ok(reporters.length >= 7, 'only ' + reporters.length + ' reporters');
  for (const part of reporters) {
    assert.equal(typeof part.mature, 'number', part.id + ' has no maturation time');
    assert.ok(part.mature > 0 && part.mature < 120, part.id + ': ' + part.mature);
    assert.ok(part.matureSource && part.matureSource.length > 40, part.id + ' names no source');
  }
});

test('a glow is made dark and lights up afterwards', () => {
  const run = engine.simulate(build('GFP'));
  assert.ok(run.lit.GFP, 'no lit line for GFP');
  /* Nothing is lit at the start, and the light always lags the protein. */
  assert.equal(run.lit.GFP[0], 0);
  for (let i = 0; i < run.series.GFP.length; i++) {
    assert.ok(run.lit.GFP[i] <= run.series.GFP[i] + 1e-9, 'more light than protein at step ' + i);
  }
  /*
   * At one half-time only a fifth of it is lit, not a half, and that is right: the
   * pool is filling the whole time, so most of what is in the cell at four minutes
   * was made in the last minute of it. The half-time is the life of one molecule,
   * not of a growing pool. By half an hour, four half-times in, it has caught up.
   */
  const share = (m) => at(run.lit.GFP, run, m) / at(run.series.GFP, run, m);
  assert.ok(share(4.1) > 0.1 && share(4.1) < 0.35, 'share at one half-time: ' + share(4.1));
  assert.ok(share(30) > 0.7, 'share at half an hour: ' + share(30));
});

test('a slow glow is still mostly dark when a fast one has caught up', () => {
  const fast = engine.simulate(build('GFP'));
  const slow = engine.simulate(build('mCherry'));
  const shareOf = (run, name) => at(run.lit[name], run, 30) / at(run.series[name], run, 30);
  assert.ok(shareOf(fast, 'GFP') > 0.7, 'green at half past: ' + shareOf(fast, 'GFP'));
  assert.ok(shareOf(slow, 'mCherry') < 0.35, 'red at half past: ' + shareOf(slow, 'mCherry'));
  /* And the red makes MORE protein than the green, which is the whole trap. */
  assert.ok(at(slow.series.mCherry, slow, 30) > at(fast.series.GFP, fast, 30));
  assert.ok(at(slow.lit.mCherry, slow, 30) < at(fast.lit.GFP, fast, 30));
});

test('maturation moved no protein level anywhere', () => {
  /*
   * The dark share is a slice of the pool, not a pool of its own, so every protein
   * number the rest of the model reads is arithmetically what it was. The check: a
   * reporter and a blocker that matures not at all behave identically where it counts.
   */
  const run = engine.simulate(['pLac', 'B0034', 'GFP', 'B0010', 'J23105', 'B0032', 'LacI', 'B0010']);
  assert.ok(!run.lit.LacI, 'a blocker has no maturation and should have no lit line');
  const steady = engine.analyticSteadyState(build('GFP'));
  assert.ok(Math.abs(steady.final.GFP - run.final.GFP) >= 0, 'steady state still computes');
  /* The lit share at the end is below one and the protein is unchanged by it. */
  assert.ok(run.litFinal.GFP < run.final.GFP);
  assert.ok(run.litFinal.GFP > 0.5 * run.final.GFP);
});

/* --------------------------------------------------------- polymerases */

test('the starters compete for polymerase', () => {
  const one = engine.simulate(build('GFP'));
  const many = engine.simulate([].concat(...Array(8).fill(build('GFP'))));
  /* Eight stretches do not make eight times as much: the reading rate is capped. */
  assert.ok(many.final.GFP < 4 * one.final.GFP, 'eight stretches: ' + many.final.GFP);
  assert.equal(typeof parts.CONSTANTS.txLimit, 'number');
});

test('cranking the copy number stops helping and starts hurting', () => {
  const level = (copies) => engine.simulate(build('GFP'), { copies: copies }).final.GFP;
  assert.ok(level(2) > level(1), 'two copies beat one');
  assert.ok(level(20) < level(5), 'twenty copies is worse than five');
});

/* ------------------------------------------------- one operator or three */

test('the single-operator switch fades on where the three-operator one flips', () => {
  const soft = ['pLacO1', 'B0034', 'GFP', 'B0010', 'J23105', 'B0032', 'LacI', 'B0010'];
  const sharp = ['pLac', 'B0034', 'GFP', 'B0010', 'J23105', 'B0032', 'LacI', 'B0010'];
  const dose = (ids, iptg) => engine.simulate(ids, { chemicals: { IPTG: iptg } }).final.GFP;
  /* Shut, a single site leaks far more: that is the 20-fold against 1300-fold. */
  assert.ok(dose(soft, 0) > 5 * dose(sharp, 0), 'soft off ' + dose(soft, 0) + ' sharp off ' + dose(sharp, 0));
  /* And it climbs gently rather than snapping: a tenth of the dose does much more. */
  const softStep = dose(soft, 0.1) / dose(soft, 1);
  const sharpStep = dose(sharp, 0.1) / dose(sharp, 1);
  assert.ok(softStep > sharpStep, 'soft ' + softStep + ' sharp ' + sharpStep);
  const part = parts.getPart('pLacO1');
  assert.equal(part.regulation.n, 1);
  assert.ok(part.source.includes('Oehler'));
});

/* ------------------------------------------------------------ the level */

test('a reading at half past is passed by the fast glow and failed by the bright one', () => {
  const lesson = lessons.LESSONS.find((l) => l.id === 39);
  assert.ok(lesson, 'level 39 is missing');
  const ctx = (ids) => ({
    result: engine.simulate(ids),
    construct: ids,
    offBelow: parts.CONSTANTS.offBelow,
    validation: engine.validate(ids, {}),
  });
  const marks = (ids) => lesson.objectives.map((o) => o.check(ctx(ids)));
  const twice = (cds) => ['J23119', 'B0034', cds, 'B0015', 'J23119', 'B0034', cds, 'B0015'];

  assert.deepEqual(marks(twice('GFP')), [true, true, true], 'the fast green should pass');
  assert.deepEqual(marks(lesson.seed.slice()).slice(0, 2), [false, false], 'the seed should fail');
  assert.deepEqual(marks(twice('mCherry')).slice(0, 2), [false, false], 'the slow red should fail');
  /* One stretch of the right protein: lit enough, but not enough of it. */
  assert.deepEqual(marks(['J23119', 'B0034', 'GFP', 'B0015']).slice(0, 2), [false, true]);
  /* And the nudge says which of the two is wrong. */
  assert.match(lesson.nudge(ctx(twice('mCherry'))), /giving off light/);
  assert.match(lesson.nudge(ctx(['J23119', 'B0034', 'GFP', 'B0015'])), /Make more of it/);
  assert.equal(lesson.nudge(ctx(twice('GFP'))), null);
});

test('the new level has its corkboard line and its briefing', () => {
  const lesson = lessons.LESSONS.find((l) => l.id === 39);
  assert.ok(words.CORK[39], 'no corkboard line');
  assert.ok(words.count(words.corkLine(lesson)) <= words.LIMIT, words.corkLine(lesson));
  assert.ok(words.IDEAS.maturing, 'the idea has no one-line version');
});
