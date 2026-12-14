/*
 * A number in a brief is quoted at 37°C. Run with:  node --test
 *
 * Growth sets how fast protein is diluted away, so the same construct in the cold room
 * settles two and a half times higher. Without this rule the cold room would hand a
 * player every bright target in the game, and the levels about sharing one cell out
 * between four jobs would stop being about anything at all.
 *
 * So every objective that asks for an amount only counts with the incubator where the
 * brief says it is. Where the world IS the puzzle the objective names its own
 * conditions, and one level in the bottom drawer leaves it open on purpose.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const { CONSTANTS } = (await import('../js/parts.js')).default;

function ctxFor(ids, temperature, level) {
  const validation = engine.validate(ids);
  const result = engine.simulate(ids, {
    environment: temperature === undefined ? {} : { temperature: temperature },
    events: (level && level.events) || [],
  });
  return {
    result: result,
    validation: validation,
    construct: ids.slice(),
    runs: [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function row(levelId, objectiveId) {
  return lessons.lessonById(levelId).objectives.find((o) => o.id === objectiveId);
}

/* Level 6: land the green glow between 250 and 350 AU. */
const DIMMED = ['J23119', 'B0032', 'GFP', 'B0015'];

test('a band hit at 37 counts, and the same build in the cold room does not', () => {
  const band = row(6, 'band');
  assert.equal(band.check(ctxFor(DIMMED, 37)), true);
  const cold = ctxFor(DIMMED, 25);
  assert.ok(engine.simulate(DIMMED, { environment: { temperature: 25 } }).final.GFP > 350,
    'the cold room overshoots the band, as it should');
  assert.equal(band.check(cold), false);
  assert.match(band.progress(cold), /not 37/);
  /* And the Set up button knows where to put the incubator back. */
  assert.deepEqual(band.setup.where, { temperature: { above: 36, below: 38 } });
});

test('the line after the run names the incubator, not the parts', () => {
  const level = lessons.lessonById(6);
  assert.match(level.nudge(ctxFor(DIMMED, 25)), /quoted at 37/);
  assert.match(level.nudge(ctxFor(['J23119', 'B0031', 'GFP', 'B0015'], 37)), /under the band/);
});

test('a band missed at 37 cannot be reached by turning the dial down', () => {
  /* The medium starter is over the band at 37 and far over it in the cold. */
  const over = ['J23106', 'B0034', 'GFP', 'B0015'];
  const band = row(6, 'band');
  assert.equal(band.check(ctxFor(over, 37)), false);
  for (const t of [25, 27, 30, 34, 42]) assert.equal(band.check(ctxFor(over, t)), false, 'at ' + t);
});

test('the sharing level keeps its point: five jobs do not fit, cold room or not', () => {
  /* Four strong stretches just manage it. A fifth takes a share from all of them. */
  const five = [
    'J23119', 'B0034', 'GFP', 'B0015',
    'J23119', 'B0034', 'RFP', 'B0015',
    'J23119', 'B0034', 'BFP', 'B0015',
    'J23119', 'B0034', 'BSMT1', 'B0015',
    'J23119', 'B0034', 'amilCP', 'B0015',
  ];
  const warm = engine.simulate(five, {});
  const cold = engine.simulate(five, { environment: { temperature: 25 } });
  assert.ok(warm.final.GFP < 650, 'five do not fit at 37: ' + warm.final.GFP);
  assert.ok(cold.final.GFP > 650, 'and the cold room would have paid for the fifth');
  for (const id of ['green', 'red', 'blue']) {
    assert.equal(row(27, id).check(ctxFor(five, 25)), false, id + ' should not count in the cold');
  }
});

test('a full set of motors is a number too, so it is read at 37', () => {
  const motors = ['J23119', 'B0034', 'motA', 'B0015'];
  const swim = row(16, 'swim');
  assert.equal(swim.check(ctxFor(motors, 37)), true);
  assert.equal(swim.check(ctxFor(motors, 25)), false);
  assert.match(swim.progress(ctxFor(motors, 25)), /not 37/);
});

test('a level whose point is the world is judged in that world, not at 37', () => {
  /* Level three wants red in the heat and green in the cold: both off 37 on purpose. */
  const room = ['pHeat', 'B0034', 'RFP', 'B0015', 'pCold', 'B0034', 'GFP', 'B0015'];
  const hot = ctxFor(room, 42);
  assert.equal(row(3, 'hot-red').check(hot), true);
  assert.equal(row(3, 'hot-red').setup.where.temperature.above, 41);
});

test('the bottom drawer leaves the cold room open, and says so in its last hint', () => {
  /*
   * Flat out asks for 1500 AU on a load no heavier than 1.2. The drawer's own promoter
   * gets there at 37; so does the bench's, in a cold room, because what the cells make
   * is thinned out by dividing and they divide slowly there. Both are answers.
   */
  const drawer = ['J23100', 'B0034', 'sfGFP', 'B0015'];
  const cells = ['J23119', 'B0034', 'sfGFP', 'B0015'];
  const level = lessons.lessonById(21);
  const plays = function (ids, t) {
    const ctx = ctxFor(ids, t, level);
    return level.objectives.every(function (o) { return o.check(ctx); });
  };
  assert.equal(plays(drawer, 37), true, 'the drawer promoter at 37');
  assert.equal(plays(cells, 37), false, 'the bench promoter is short at 37');
  assert.equal(plays(cells, 25), true, 'and gets there in the cold room');
  assert.match(level.hints[level.hints.length - 1], /cold room divides slowly/);
});
