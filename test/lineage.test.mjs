/*
 * Tests for how a circuit dies of old age. Run with:  node --test
 *
 * The thing worth protecting here is that nothing is scripted. A construct does not
 * fail because the game decided it would; it fails because two identical parts in it
 * recombine at a rate the literature gives, and because the cell that loses them grows
 * faster than the cell that keeps them. Change either of those and the failure moves.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import lineage from '../js/lineage.js';
import engine from '../js/engine.js';
import parts from '../js/parts.js';

/* The same job built twice: once out of one part repeated, once out of distinct parts. */
const repeated = ['pTet', 'B0034', 'GFP', 'B0015', 'pTet', 'B0034', 'RFP', 'B0015'];
const distinct = ['pTet', 'B0034', 'GFP', 'B0015', 'pLac', 'B0032', 'RFP', 'B0010'];
const single = ['pTet', 'B0034', 'GFP', 'B0015'];

test('a repeated part is seen, a distinct build has none', () => {
  const reps = lineage.repeatsIn(repeated);
  assert.ok(reps.length >= 3, 'pTet, B0034 and B0015 are each in there twice');
  assert.deepEqual(lineage.repeatsIn(distinct), []);
});

test('a repeat deletes everything between its copies', () => {
  const r = lineage.repeatsIn(repeated).find((x) => x.id === 'pTet');
  assert.deepEqual(r.at, [0, 4]);
  assert.equal(r.spacer, 4);
});

test('a longer repeat recombines faster, and a short one not at all', () => {
  assert.ok(lineage.repeatRate(740, 4) > lineage.repeatRate(95, 4));
  assert.ok(lineage.repeatRate(95, 4) > lineage.repeatRate(18, 4));
  assert.equal(lineage.repeatRate(12, 4), 0, 'too short for RecA to hold');
});

test('repeats beat point mutations by orders of magnitude', () => {
  const list = lineage.hazards(repeated, { antibiotic: true });
  const repeat = list.find((h) => h.kind === 'repeat');
  const point = list.find((h) => h.kind === 'point');
  assert.ok(repeat.rate / point.rate > 100, 'this is the whole reason repeats matter');
});

test('burden is a selection coefficient, and it is the published size', () => {
  /* Ceroni et al. 2015: a heavy construct costs a tenth to a fifth of the growth rate. */
  const heavy = lineage.costOf(4, 1);
  assert.ok(heavy > 0.05 && heavy < 0.2, 'got ' + heavy);
  assert.ok(lineage.costOf(0, 1) > 0, 'carrying anything at all costs something');
  assert.ok(lineage.costOf(2, 2) > lineage.costOf(2, 1), 'more copies cost more');
});

test('the same job built out of distinct parts lasts far longer', () => {
  const bad = lineage.survey(repeated, { antibiotic: true });
  const good = lineage.survey(distinct, { antibiotic: true });
  assert.ok(good.halfLife > bad.halfLife * 1.8, bad.halfLife + ' -> ' + good.halfLife);
  assert.ok(good.score > bad.score);
});

test('a cheap circuit outlasts a greedy one', () => {
  const quiet = lineage.survey(['pTet', 'B0031', 'GFP', 'B0015'], { antibiotic: true });
  const loud = lineage.survey(['pTet', 'B0034', 'GFP', 'B0015'], { antibiotic: true });
  assert.ok(quiet.halfLife > loud.halfLife);
});

test('dropping the antibiotic adds a way to fail; adding it takes one away', () => {
  const kinds = (o) => lineage.hazards(single, o).map((h) => h.kind);
  assert.ok(kinds({}).includes('loss'));
  assert.ok(!kinds({ antibiotic: true }).includes('loss'));
  assert.ok(lineage.survey(single, { antibiotic: true }).halfLife
    > lineage.survey(single, {}).halfLife);
});

test('a genome with no jumping genes left cannot be hopped into', () => {
  const kinds = (o) => lineage.hazards(single, o).map((h) => h.kind);
  assert.ok(kinds({ antibiotic: true }).includes('hop'));
  assert.ok(!kinds({ antibiotic: true, isFree: true }).includes('hop'));
});

test('a high-copy ring resists point mutations and costs more to carry', () => {
  const low = lineage.hazards(single, { antibiotic: true, copies: 1 });
  const high = lineage.hazards(single, { antibiotic: true, copies: 6 });
  const point = (l) => l.find((h) => h.kind === 'point').rate;
  assert.ok(point(high) < point(low), 'a recessive loss has to beat every copy');
  assert.ok(high[0].s > low[0].s, 'and the carrying costs more');
});

test('copy number is read off the backbone when there is one', () => {
  assert.equal(lineage.hazards(['pSB1C3'].concat(single), {}).length > 0, true);
  const many = lineage.survey(['pSB1C3'].concat(single), { antibiotic: true });
  const few = lineage.survey(['pSB4K5'].concat(single), { antibiotic: true });
  assert.ok(few.copies < many.copies);
  assert.ok(few.halfLife > many.halfLife, 'fewer copies, cheaper to keep, lasts longer');
});

test('a passage returns a mutation map the engine already takes', () => {
  const run = lineage.passage(repeated, { days: 30, antibiotic: true, seed: 7 });
  assert.ok(run.working < 0.1, 'gone by day thirty: ' + run.working);
  const keys = Object.keys(run.mutations);
  assert.ok(keys.length > 0);
  for (const k of keys) {
    assert.ok(Number.isInteger(Number(k)) && Number(k) >= 0 && Number(k) < repeated.length);
    assert.equal(typeof run.mutations[k], 'number');
  }
  /* And the engine runs it without being told anything new. */
  const fresh = engine.simulate(repeated, { tEnd: 300 });
  const aged = engine.simulate(repeated, { tEnd: 300, mutations: run.mutations });
  const of = (r, name) => (r.final && r.final[name]) || 0;
  assert.ok(of(fresh, 'RFP') > 10, 'it worked on day one');
  assert.ok(of(aged, 'RFP') < of(fresh, 'RFP') / 10, 'and it does not on day thirty');
});

test('the same construct on day one is untouched', () => {
  const run = lineage.passage(repeated, { days: 0, antibiotic: true, seed: 7 });
  assert.equal(run.working, 1);
  assert.deepEqual(run.mutations, {});
});

test('a passage log names the day and the reason', () => {
  const run = lineage.passage(repeated, { days: 40, antibiotic: true, seed: 3 });
  assert.ok(run.log.length > 0);
  const first = run.log[0];
  assert.ok(Number.isFinite(first.day));
  assert.ok(first.text.length > 10);
  assert.ok(run.log.some((e) => e.kind === 'repeat'));
});

test('a passage is the same passage twice over', () => {
  const a = lineage.passage(repeated, { days: 25, antibiotic: true, seed: 11 });
  const b = lineage.passage(repeated, { days: 25, antibiotic: true, seed: 11 });
  assert.deepEqual(a.mutations, b.mutations);
  assert.equal(a.working, b.working);
});

test('a screen of twelve colonies finds survivors early and none late', () => {
  const early = lineage.colonies(repeated, { days: 10, antibiotic: true, seed: 5 });
  const late = lineage.colonies(repeated, { days: 60, antibiotic: true, seed: 5 });
  const fine = (list) => list.filter((c) => c.cell === 'fine').length;
  assert.ok(fine(early) > fine(late), fine(early) + ' vs ' + fine(late));
  assert.equal(early.length, 12);
});

test('a flask only ever loses ground', () => {
  let last = 1;
  lineage.sweep(lineage.hazards(repeated, { antibiotic: true }), 400, (g, working) => {
    assert.ok(working <= last + 1e-12, 'working fraction rose at generation ' + g);
    assert.ok(working >= 0);
    last = working;
  });
});

test('mutagenesis makes everything break faster', () => {
  const calm = lineage.survey(single, { antibiotic: true });
  const hot = lineage.survey(single, { antibiotic: true, mutagen: 100 });
  assert.ok(hot.halfLife < calm.halfLife);
});

test('directed evolution climbs, and then stops climbing', () => {
  const one = lineage.evolve({ rounds: 1, seed: 4 });
  const six = lineage.evolve({ rounds: 6, seed: 4 });
  assert.ok(six.gain > one.gain);
  assert.ok(six.gain <= lineage.EVOLVE_CAP + 1e-9);
  const steps = six.rounds.map((r) => r.step);
  assert.ok(steps[0] >= steps[steps.length - 1], 'the easy gains go first');
});

test('evolution with no mutagen barely moves', () => {
  const dull = lineage.evolve({ rounds: 4, mutagen: 1, batch: 8, seed: 2 });
  const hot = lineage.evolve({ rounds: 4, mutagen: 150, batch: 48, seed: 2 });
  assert.ok(hot.gain > dull.gain);
});

test('a passage is counted in real passages', () => {
  assert.ok(Math.abs(lineage.GENS_PER_DAY - Math.log2(100)) < 0.01,
    'one morning, a hundredfold dilution');
  const run = lineage.passage(single, { days: 10, antibiotic: true });
  assert.equal(run.generations, Math.round(10 * lineage.GENS_PER_DAY));
});

test('the grade says the same thing as the half-life', () => {
  assert.equal(lineage.gradeOf(null), 'Stable');
  assert.equal(lineage.gradeOf(10 * lineage.GENS_PER_DAY), 'Holds a week');
  assert.equal(lineage.gradeOf(2 * lineage.GENS_PER_DAY), 'Gone by Friday');
});

test('advice names the repeat before anything else', () => {
  const s = lineage.survey(repeated, { antibiotic: true });
  assert.ok(/B0015|pTet|B0034/.test(s.advice[0]), s.advice[0]);
  const clean = lineage.survey(['pTet', 'B0031', 'GFP', 'B0015'], { antibiotic: true, isFree: true });
  assert.ok(/outlive|Nothing to fix/.test(clean.advice.join(' ')), clean.advice.join(' '));
});

test('an empty bench has nothing to say and does not throw', () => {
  assert.deepEqual(lineage.hazards([], {}), []);
  assert.deepEqual(lineage.repeatsIn([]), []);
  const run = lineage.passage([], { days: 30 });
  assert.equal(run.working, 1);
});

test('an unknown id is skipped rather than guessed at', () => {
  assert.deepEqual(lineage.blocks(['not-a-part']), []);
  assert.equal(lineage.blocks(['pTet']).length, 1);
});

test('every part type the drawer shows has a target size', () => {
  const types = new Set();
  for (const p of parts.PARTS) types.add(p.type);
  for (const t of types) {
    assert.ok(Object.prototype.hasOwnProperty.call(lineage.TARGET, t), 'no target for ' + t);
    assert.ok(Object.prototype.hasOwnProperty.call(lineage.LENGTH, t), 'no length for ' + t);
  }
});

test('the model touches no browser', () => {
  const src = readFileSync(new URL('../js/lineage.js', import.meta.url), 'utf8');
  for (const forbidden of ['document.', 'window.', 'localStorage']) {
    assert.ok(!src.includes(forbidden), 'js/lineage.js mentions ' + forbidden);
  }
});

test('saved state survives anything thrown at it', () => {
  assert.deepEqual(lineage.sanitise(null).strains, []);
  const kept = lineage.sanitise({
    strains: [{ name: 'x'.repeat(99), ids: ['pTet'], generations: -4, mutagen: 9999 }],
    evolved: -2,
  });
  assert.equal(kept.strains[0].name.length, 40);
  assert.equal(kept.strains[0].generations, 0);
  assert.equal(kept.strains[0].mutagen, 200);
  assert.equal(kept.evolved, 0);
});

/* ------------------------------------------------- level 39, "Built to last" */

import lessons from '../js/lessons.js';

const level39 = lessons.lessonById(48);
const ctxFor = (ids) => ({ construct: ids, result: engine.simulate(ids, { tEnd: 300 }) });
const objective = (id) => level39.objectives.find((o) => o.id === id);

test('holdsFor agrees with a passage of the same length', () => {
  const held = lineage.holdsFor(repeated, { antibiotic: false }, 30);
  const run = lineage.passage(repeated, { days: 30, antibiotic: false });
  assert.ok(Math.abs(held - run.working) < 0.002, held + ' vs ' + run.working);
});

test('the level seed works today and is gone in a month', () => {
  const ctx = ctxFor(level39.seed.slice());
  assert.equal(objective('colours').check(ctx), true, 'it works on day one');
  assert.equal(objective('lasts').check(ctx), false, 'and not on day thirty');
  assert.ok(lineage.holdsFor(level39.seed, { antibiotic: false }, 30) < 0.05);
});

test('the same job out of distinct, quieter parts passes both', () => {
  const answer = ['J23111', 'B0032', 'GFP', 'B0015', 'J23116', 'B0034', 'RFP', 'B0010'];
  const ctx = ctxFor(answer);
  assert.equal(objective('colours').check(ctx), true);
  assert.equal(objective('lasts').check(ctx), true);
});

test('the level cannot be passed by simply turning everything down', () => {
  const faint = ['J23110', 'B0031', 'GFP', 'B0015', 'J23113', 'B0033', 'RFP', 'B0010'];
  const ctx = ctxFor(faint);
  assert.equal(objective('colours').check(ctx), false, 'too faint to sell');
  assert.equal(objective('lasts').check(ctx), true, 'but it would last forever');
});

test('the nudge names the repeat first, then the cost', () => {
  assert.ok(/pTet|B0034|B0015|J23119/.test(level39.nudge(ctxFor(level39.seed.slice()))));
  const loud = ['J23119', 'B0034', 'GFP', 'B0015', 'J23104', 'B0030', 'RFP', 'B0010'];
  const said = level39.nudge(ctxFor(loud));
  assert.ok(said === null || /cost|grows faster/.test(said), said);
});

test('its objectives are cheap enough to check on every run', () => {
  const started = Date.now();
  for (let i = 0; i < 40; i++) objective('lasts').check({ construct: repeated });
  assert.ok(Date.now() - started < 2000, 'forty checks took ' + (Date.now() - started) + 'ms');
});
