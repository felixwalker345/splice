/*
 * One cell at a time: the stochastic model in js/noise.js and the trench jobs in
 * js/trench.js.
 *
 * Three things are worth holding still here, and they are what most of this file is:
 *
 *   1. The average of a noisy population still agrees with the flask. If counting
 *      molecules changed the answer the bench gives, every level in the game would be
 *      a lie, so the two are checked against each other.
 *   2. The noise is the right size and comes from the right place. A bursty gene
 *      scatters, the same brightness made with a weaker landing pad scatters less, and
 *      a cell's plasmids are shared out unevenly without ever running out.
 *   3. A run watched in little bites is the same run as one taken in a single step.
 */
import test from 'node:test';
import assert from 'node:assert';
import engine from '../js/engine.js';
import noise from '../js/noise.js';
import trench from '../js/trench.js';
import parts from '../js/parts.js';

const { CONSTANTS } = parts;
const PLAIN = ['J23119', 'B0034', 'GFP', 'B0015'];

/* --------------------------------------------------------------- the draws */

test('the draws are whole numbers with the mean they claim', () => {
  const next = noise.rng(5);
  let sum = 0;
  for (let i = 0; i < 4000; i++) {
    const draw = noise.poisson(next, 3);
    assert.ok(Number.isInteger(draw) && draw >= 0, 'a count: ' + draw);
    sum += draw;
  }
  assert.ok(Math.abs(sum / 4000 - 3) < 0.15, 'mean near three: ' + sum / 4000);

  let heads = 0;
  for (let i = 0; i < 2000; i++) heads += noise.binomial(next, 10, 0.5);
  assert.ok(Math.abs(heads / 2000 - 5) < 0.2, 'ten coins average five: ' + heads / 2000);
  for (let i = 0; i < 200; i++) {
    const split = noise.binomial(next, 7, 0.5);
    assert.ok(split >= 0 && split <= 7, 'never more than there were: ' + split);
  }
});

test('the same seed plays the same way twice', () => {
  const a = noise.trench(PLAIN, { channels: 4, minutes: 90, seed: 12 });
  const b = noise.trench(PLAIN, { channels: 4, minutes: 90, seed: 12 });
  assert.equal(a.births.length, b.births.length);
  assert.deepEqual(
    a.cells().map((c) => c.count.join(',')),
    b.cells().map((c) => c.count.join(',')),
  );
  const other = noise.trench(PLAIN, { channels: 4, minutes: 90, seed: 13 });
  assert.notDeepEqual(
    a.cells().map((c) => c.count.join(',')),
    other.cells().map((c) => c.count.join(',')),
  );
});

/* ------------------------------------------------- agreeing with the flask */

test('a trench of cells averages what the flask model says', () => {
  const flask = engine.analyticSteadyState(PLAIN, {}).final.GFP;
  const run = noise.trench(PLAIN, { channels: 12, minutes: 500, seed: 3 });
  const got = noise.readOut(run, 'GFP');
  const off = Math.abs(got.mean - flask) / flask;
  assert.ok(off < 0.15, 'within a sixth of ' + Math.round(flask) + ': ' + Math.round(got.mean));
  assert.ok(got.n >= 50, 'enough cells to say so: ' + got.n);
});

test('a weaker starter makes proportionally less, cell by cell', () => {
  const strong = noise.readOut(noise.trench(PLAIN, { channels: 10, minutes: 400, seed: 4 }), 'GFP');
  const weak = noise.readOut(
    noise.trench(['J23106', 'B0034', 'GFP', 'B0015'], { channels: 10, minutes: 400, seed: 4 }),
    'GFP',
  );
  /* J23106 is 0.40 of J23119, so the family should sit at about that fraction. */
  const ratio = weak.mean / strong.mean;
  assert.ok(ratio > 0.3 && ratio < 0.52, 'about four tenths: ' + ratio.toFixed(2));
});

/* ----------------------------------------------------------- how noisy, why */

test('sisters differ, and a family is not a single number', () => {
  const run = noise.trench(PLAIN, { channels: 12, minutes: 400, seed: 6 });
  const got = noise.readOut(run, 'GFP');
  assert.ok(got.cv > 0.08, 'there is real scatter: ' + got.cv.toFixed(3));
  assert.ok(got.cv < 0.6, 'but the dish is not chaos: ' + got.cv.toFixed(3));
});

test('the same brightness is quieter from a weak landing pad than a loud one', () => {
  /*
   * Ozbudak et al. 2002. Protein arrives one parcel per message and the landing pad
   * sets the parcel size, so the build that makes its light with many small parcels
   * scatters less than the one that makes it with few large ones - at the same mean.
   */
  const loud = [];
  const quiet = [];
  for (const seed of [1, 2, 3, 4]) {
    loud.push(noise.readOut(noise.trench(['J23110', 'B0034', 'GFP', 'B0015'], { channels: 20, minutes: 600, seed }), 'GFP'));
    quiet.push(noise.readOut(noise.trench(['J23119', 'B0032', 'GFP', 'B0015'], { channels: 20, minutes: 600, seed }), 'GFP'));
  }
  const mean = (list, key) => list.reduce((a, b) => a + b[key], 0) / list.length;
  const loudMean = mean(loud, 'mean');
  const quietMean = mean(quiet, 'mean');
  assert.ok(Math.abs(loudMean - quietMean) / loudMean < 0.2, 'the same brightness: ' + Math.round(loudMean) + ' vs ' + Math.round(quietMean));
  assert.ok(mean(quiet, 'cv') < mean(loud, 'cv') * 0.8, 'and plainly quieter: ' + mean(quiet, 'cv').toFixed(3) + ' vs ' + mean(loud, 'cv').toFixed(3));
});

test('plasmids are shared out unevenly, and no line ever loses them', () => {
  const run = noise.trench(PLAIN, { channels: 16, minutes: 900, seed: 8 });
  const rings = run.cells().map((c) => c.dna);
  const spread = noise.spreadOf(rings);
  assert.ok(spread.cv > 0.03, 'the split is a coin toss: ' + spread.cv.toFixed(3));
  assert.ok(Math.min(...rings) > 0, 'but nobody ends up empty: ' + Math.min(...rings));
  /* Copy number control holds the count near its set point rather than wandering off. */
  assert.ok(Math.abs(spread.mean - noise.TUNE.rings) / noise.TUNE.rings < 0.25, 'near the set point: ' + spread.mean.toFixed(1));
});

/* ------------------------------------------------------- dividing properly */

test('a cell divides on time and hands over about half of everything', () => {
  const plan = noise.plan(PLAIN);
  const next = noise.rng(2);
  const cell = noise.newCell(plan, {});
  const world = { chemicals: {}, t: 0 };
  let split = null;
  let t = 0;
  while (!split && t < 200) {
    split = noise.stepCell(plan, cell, world, 0.2, next);
    t += 0.2;
  }
  assert.ok(split, 'it divided');
  /* At 37 degrees that is half an hour, give or take the step. */
  assert.ok(Math.abs(t - noise.TUNE.cycle) < 1.5, 'after about half an hour: ' + t.toFixed(1));
  const kept = split.mother.count[0];
  const given = split.daughter.count[0];
  assert.ok(kept > 0 && given > 0, 'both got some: ' + kept + '/' + given);
  assert.ok(Math.abs(kept - given) / (kept + given) < 0.2, 'roughly half each: ' + kept + '/' + given);
  assert.equal(split.daughter.generation, split.mother.generation);
  assert.equal(split.daughter.parent, split.mother.id);
});

test('the cold room slows the cycle down, as the flask model says it should', () => {
  const warm = noise.trench(PLAIN, { channels: 4, minutes: 240, seed: 9 });
  const cold = noise.trench(PLAIN, { channels: 4, minutes: 240, seed: 9, chemicals: { temperature: 25 } });
  assert.ok(cold.births.length < warm.births.length * 0.6, 'fewer divisions in the cold: ' + cold.births.length + ' vs ' + warm.births.length);
  /* And what it makes piles higher, because nothing is diluting it as fast. */
  const warmLevel = noise.readOut(warm, 'GFP').mean;
  const coldLevel = noise.readOut(cold, 'GFP').mean;
  assert.ok(coldLevel > warmLevel * 1.4, 'and piles up: ' + Math.round(coldLevel) + ' vs ' + Math.round(warmLevel));
});

test('a run watched in small bites is the same run as one taken whole', () => {
  const whole = noise.trench(PLAIN, { channels: 5, minutes: 120, seed: 21 });
  const bitten = noise.start(PLAIN, { channels: 5, minutes: 120, seed: 21 });
  while (bitten.t < bitten.minutes) noise.advance(bitten, bitten.step * 3);
  assert.equal(bitten.births.length, whole.births.length);
  assert.deepEqual(
    bitten.cells().map((c) => c.count.join(',')),
    whole.cells().map((c) => c.count.join(',')),
  );
});

/* -------------------------------------------------------------- the trench */

test('the trench keeps the mother and washes the far daughters out', () => {
  const run = noise.trench(PLAIN, { channels: 3, minutes: 400, seed: 10, keep: 4 });
  for (const lane of run.lanes) {
    assert.equal(lane.line[0], lane.mother, 'the mother is still at the closed end');
    assert.ok(lane.line.length <= 5, 'the channel holds five: ' + lane.line.length);
    assert.ok(lane.washed.length > 0, 'and the rest have gone past the picture');
    assert.ok(lane.mother.divisions >= 8, 'she has divided a dozen times: ' + lane.mother.divisions);
  }
  /* Every birth names a mother the tree can hang it from. */
  const known = new Set(run.lanes.map((l) => l.mother.id));
  for (const birth of run.births) known.add(birth.daughter);
  for (const birth of run.births) assert.ok(known.has(birth.mother), 'a known mother: ' + birth.mother);
});

/* --------------------------------------------------------------- the jobs */

test('every job is playable, and its own answer passes it', () => {
  for (const job of trench.JOBS) {
    assert.ok(job.title && job.brief && job.note, job.id + ' says what it wants');
    assert.ok(job.goal.split(/\s+/).length <= 12, job.id + ' goal is within the word budget');
    assert.ok(job.marks.length >= 2, job.id + ' is marked on more than one thing');
    const played = trench.play(job, job.answer, {});
    assert.equal(played.result.passed, true, job.id + ': ' + JSON.stringify(played.result.marks));
  }
});

test('a job opens only once the lesson behind it is done', () => {
  assert.deepEqual(trench.jobsFor(0), []);
  assert.deepEqual(trench.jobsFor(11).map((j) => j.id), ['sisters']);
  assert.equal(trench.jobsFor(30).length, trench.JOBS.length);
});

test('quiet it down refuses the loud way of making the same light', () => {
  const job = trench.jobById('quiet');
  const loud = trench.play(job, ['J23110', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(loud.result.passed, false, 'the loud build is in the band but scatters');
  assert.equal(loud.result.marks.find((m) => m.id === 'band').met, true);
  assert.equal(loud.result.marks.find((m) => m.id === 'tight').met, false);
});

test('both minds at once needs a latch, not two colours side by side', () => {
  const job = trench.jobById('split');
  const one = trench.play(job, ['J23110', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(one.result.passed, false, 'one colour is not a split');
  const two = trench.play(job, ['J23110', 'B0034', 'GFP', 'B0015', 'J23106', 'B0034', 'RFP', 'B0015'], {});
  assert.equal(two.result.passed, false, 'two colours that ignore each other are not either');
  /* The latch, though, splits the family and every daughter keeps her mother's side. */
  const latch = trench.play(job, job.answer, {});
  const held = noise.inheritance(latch.run);
  assert.ok(held.share > 0.9, 'a decision is inherited: ' + held.share.toFixed(2));
  const sides = trench.twoColours(latch.run);
  assert.ok(sides.green > 0.25 && sides.red > 0.25, 'and both sides are there: ' + JSON.stringify(sides));
});

test('the few that live: the dose kills everyone who was not already holding it', () => {
  const job = trench.jobById('persist');
  const none = trench.play(job, ['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(none.result.passed, false, 'a strain with no antidote is wiped out');
  assert.equal(none.run.cells().filter((c) => c.alive).length, 0, 'nothing is left');
  assert.equal(none.run.births.filter((b) => b.at >= job.challenge.at).length, 0, 'and nothing divides after it');

  /* The other extreme: everybody holding one. They live, and they lose the race. */
  const all = trench.play(job, ['J23119', 'B0034', 'ccdA', 'B0015'], {});
  assert.equal(all.result.passed, false, 'paying for it in every cell is not the answer');
  assert.equal(all.run.doseReport.share, 1, 'they were all ready');
  const hedged = trench.play(job, job.answer, {});
  assert.ok(hedged.run.doseReport.share < 0.45, 'the answer hedges: ' + hedged.run.doseReport.share.toFixed(2));
  assert.ok(
    hedged.run.births.filter((b) => b.at < job.challenge.at).length
      > all.run.births.filter((b) => b.at < job.challenge.at).length,
    'and grows faster while the dish is kind',
  );
  assert.equal(hedged.result.passed, true);
});

test('holding a defence costs the cell growth', () => {
  const free = noise.trench(['J23119', 'B0034', 'ccdA', 'B0015'], { channels: 6, minutes: 300, seed: 14 });
  const taxed = noise.trench(['J23119', 'B0034', 'ccdA', 'B0015'], {
    channels: 6, minutes: 300, seed: 14, cost: { protein: 'CcdA', full: 300, slow: 0.5 },
  });
  assert.ok(taxed.births.length < free.births.length * 0.75, 'it divides less: ' + taxed.births.length + ' vs ' + free.births.length);
});

/* ------------------------------------------------------------- the record */

test('the record only keeps jobs that exist, and counts what is done', () => {
  const clean = trench.sanitise({ cleared: { quiet: { blocks: 4 }, invented: { blocks: 9 } } });
  assert.deepEqual(Object.keys(clean.cleared), ['quiet']);
  assert.equal(trench.clearedCount(clean), 1);
  assert.equal(trench.clearedCount(trench.sanitise(null)), 0);
  assert.equal(trench.clearedCount(trench.sanitise('nonsense')), 0);
});

test('a cell reads out in the same units the bench does', () => {
  const plan = noise.plan(PLAIN);
  const cell = noise.newCell(plan, { count: { 0: Math.round(900 * noise.TUNE.bornAt) } });
  const level = noise.levels(plan, cell).GFP;
  assert.ok(Math.abs(level - 900) < 1, 'nine hundred AU is nine hundred AU: ' + level.toFixed(1));
  assert.ok(Math.abs(noise.glow(plan, cell) - 1) < 0.01, 'and reads as a bright cell');
  assert.ok(noise.shades(plan, cell).green > 0.9, 'in green');
  assert.ok(level > CONSTANTS.onAbove, 'which is on');
});
