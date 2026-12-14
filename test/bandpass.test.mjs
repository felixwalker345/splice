/*
 * Level 35, Only in the middle: a band-pass. Run with:  node --test
 *
 * The first brief whose answer is a no said twice. Both sensing starters shut the same
 * lamp, so what is left lit is the gap between the two of them, and the difficulty is
 * that both of them leak: made too hard, the leak alone holds the lamp down
 * everywhere, and made too faintly it never goes out at all.
 *
 * As everywhere else in the campaign, each design here is run through the real
 * simulator against the real objectives, so a level that cannot be solved fails here
 * rather than in front of a player.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const parts = (await import('../js/parts.js')).default;
const { CONSTANTS } = parts;
const LEVEL = lessons.lessonById(35);

function asRun(ids, temperature) {
  const result = engine.simulate(ids, { environment: { temperature: temperature } });
  return {
    construct: ids.slice(),
    chemicals: result.chemicals,
    environment: result.environment,
    final: Object.assign({}, result.final),
  };
}

/* Every objective met across runs of one construct at the temperatures given. */
function plays(ids, temperatures) {
  const met = Object.create(null);
  const earlier = [];
  for (const t of temperatures) {
    const result = engine.simulate(ids, { environment: { temperature: t } });
    const validation = engine.validate(ids);
    const ctx = {
      result: result,
      validation: validation,
      construct: ids.slice(),
      runs: earlier.slice(),
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
      parts: ids.length,
      burden: validation.burden,
    };
    for (const o of LEVEL.objectives) if (o.check(ctx)) met[o.id] = true;
    earlier.push(asRun(ids, t));
  }
  return LEVEL.objectives.every(function (o) { return met[o.id]; });
}

function at(ids, temperature) {
  return engine.simulate(ids, { environment: { temperature: temperature } }).final.GFP || 0;
}

const DIAL = [25, 37, 42];

/* Three answers that work, by three different routes. */
const TETR = [
  'pTet', 'B0034', 'GFP', 'B0015',
  'pHeat', 'B0033', 'TetR', 'LVA', 'B0015',
  'pCold', 'B0033', 'TetR', 'LVA', 'B0015',
];
const LAMBDA = [
  'pLam', 'B0034', 'GFP', 'B0015',
  'pHeat', 'B0033', 'cI', 'LVA', 'B0015',
  'pCold', 'B0033', 'cI', 'LVA', 'B0015',
];
const DAPG_CHANNEL = [
  'pPhlF', 'B0034', 'GFP', 'B0015',
  'pHeat', 'B0033', 'PhlF', 'LVA', 'B0015',
  'pCold', 'B0033', 'PhlF', 'LVA', 'B0015',
];
/* And a fourth, for a player who has found the bottom drawer: a quicker tag. */
const FAST_TAG = [
  'pTet', 'B0034', 'GFP', 'B0015',
  'pHeat', 'B0031', 'TetR', 'DAS', 'B0015',
  'pCold', 'B0031', 'TetR', 'DAS', 'B0015',
];

test('the level is built, sits in chapter three, and asks for nothing new', () => {
  assert.ok(LEVEL, 'level 35 is built');
  assert.equal(LEVEL.chapter, 3);
  assert.deepEqual(LEVEL.unlocks, []);
  assert.deepEqual(LEVEL.chemicals, []);
  const three = lessons.CHAPTERS.find((c) => c.id === 3);
  assert.ok(three.levels.includes(35));
  /* Everything its answers need has been granted by the time the chapter opens. */
  const owned = lessons.unlockedThrough(15);
  for (const id of TETR.concat(LAMBDA, DAPG_CHANNEL)) {
    assert.ok(owned.includes(id), id + ' is not in the drawer yet');
  }
});

test('a blocker made faintly off both sensors glows only in the middle', () => {
  assert.equal(plays(TETR, DIAL), true);
  assert.ok(at(TETR, 37) > CONSTANTS.onAbove, 'lit at 37: ' + at(TETR, 37));
  assert.ok(at(TETR, 25) < CONSTANTS.offBelow, 'dark in the cold: ' + at(TETR, 25));
  assert.ok(at(TETR, 42) < CONSTANTS.offBelow, 'dark in the heat: ' + at(TETR, 42));
});

test('three channels answer it, so the brief has more than one answer', () => {
  assert.equal(plays(LAMBDA, DIAL), true, 'the lambda blocker');
  assert.equal(plays(DAPG_CHANNEL, DIAL), true, 'the DAPG blocker');
  /* And a fourth way for anyone who found the bottom drawer: read harder, spoil faster. */
  assert.equal(plays(FAST_TAG, DIAL), true, 'a quicker tag on a louder pad');
});

test('the window has two edges, and the lamp goes out at both of them', () => {
  const curve = [25, 27, 30, 34, 37, 39, 41, 42].map((t) => at(TETR, t));
  const peak = Math.max.apply(null, curve);
  assert.equal(peak, Math.max(curve[3], curve[4]), 'the peak is in the middle of the dial');
  assert.ok(curve[0] < peak / 10, 'the cold edge falls away');
  assert.ok(curve[7] < peak / 10, 'the hot edge falls away');
});

test('one sensor is not enough: it is dark in the heat and blazing in the cold', () => {
  const half = ['pTet', 'B0034', 'GFP', 'B0015', 'pHeat', 'B0033', 'TetR', 'LVA', 'B0015'];
  assert.equal(plays(half, DIAL), false);
  assert.ok(at(half, 42) < CONSTANTS.offBelow, 'the hot end is covered');
  assert.ok(at(half, 25) > CONSTANTS.onAbove, 'and the cold end is not');
});

test('a blocker made hard shuts the lamp everywhere, because the sensors leak', () => {
  const loud = [
    'pTet', 'B0034', 'GFP', 'B0015',
    'pHeat', 'B0032', 'TetR', 'LVA', 'B0015',
    'pCold', 'B0032', 'TetR', 'LVA', 'B0015',
  ];
  assert.equal(plays(loud, DIAL), false);
  assert.ok(at(loud, 37) < CONSTANTS.offBelow, 'even at 37 it is dark: ' + at(loud, 37));
  /* And that is the leak doing it: both sensors are shut at 37. */
  assert.ok(engine.regulation(parts.getPart('pHeat'), { temperature: 37 }, {}) > 0, 'a floor');
  assert.ok(engine.regulation(parts.getPart('pHeat'), { temperature: 37 }, {}) < 0.05, 'a small one');
});

test('a lamp that ignores the room fails, however bright it is', () => {
  const lamp = ['J23119', 'B0034', 'GFP', 'B0015'];
  assert.equal(plays(lamp, DIAL), false);
});

test('the nudge says which end is still wrong', () => {
  const half = ['pTet', 'B0034', 'GFP', 'B0015', 'pHeat', 'B0033', 'TetR', 'LVA', 'B0015'];
  const ctx = function (ids, t) {
    return {
      result: engine.simulate(ids, { environment: { temperature: t } }),
      validation: engine.validate(ids),
      construct: ids.slice(),
      runs: [],
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
    };
  };
  assert.match(LEVEL.nudge(ctx(half, 25)), /cold room/i);
  assert.match(LEVEL.nudge(ctx(TETR, 37)), /lit at 37/i);
  assert.match(LEVEL.nudge(ctx(['J23119', 'B0034', 'RFP', 'B0015'], 37)), /Green glow/);
});

test('par is the tidiest answer, and the answers are within it', () => {
  assert.equal(LEVEL.par.parts, TETR.length);
  const burden = engine.validate(TETR).burden;
  assert.ok(burden <= LEVEL.par.burden, 'the reference answer is inside par: ' + burden);
});
