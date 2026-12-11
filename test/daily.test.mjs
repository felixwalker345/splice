/*
 * Tests for the daily puzzle, js/daily.js. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import daily from '../js/daily.js';

const { CONSTANTS } = parts;

/* Run a construct the way the game does for a puzzle, and build the check context. */
function play(puzzle, construct, chemicals, runs) {
  const level = daily.levelFor(puzzle);
  const options = { chemicals: chemicals || {} };
  if (level.events) options.events = level.events;
  const result = engine.simulate(construct, options);
  return {
    result: result,
    validation: engine.validate(construct),
    construct: construct.slice(),
    runs: runs || [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
  };
}

/* Solve a puzzle with its own hidden answer, two runs for a switch. */
function solve(puzzle) {
  if (puzzle.switchOn) {
    const dark = play(puzzle, puzzle.answer, {});
    const chem = parts.INDUCERS[puzzle.switchOn];
    const runs = [{ construct: puzzle.answer.slice(), chemicals: {}, final: dark.result.final }];
    return play(puzzle, puzzle.answer, { [puzzle.switchOn]: chem.onValue }, runs);
  }
  return play(puzzle, puzzle.answer, {});
}

const YEAR = Array.from({ length: 366 }, (_, i) => daily.shiftKey(daily.EPOCH, i));

/* ------------------------------------------------------------------ dates */

test('dates read as local calendar keys and count in whole days', () => {
  assert.equal(daily.dateKey(new Date(2026, 11, 11, 23, 59)), '2026-12-11');
  assert.equal(daily.dateKey(new Date(2027, 0, 5, 0, 1)), '2027-01-05');
  assert.equal(daily.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daily.shiftKey('2027-03-01', -1), '2027-02-28');
  assert.equal(daily.shiftKey('2028-03-01', -1), '2028-02-29');
  assert.equal(daily.numberFor(daily.EPOCH), 1);
  assert.equal(daily.numberFor('2026-12-18'), 8);
});

/* ---------------------------------------------------------------- puzzles */

test('the same day always gives the same puzzle', () => {
  const a = daily.puzzleFor('2027-02-14');
  const b = daily.puzzleFor('2027-02-14');
  assert.deepEqual(a.answer, b.answer);
  assert.deepEqual(a.bench, b.bench);
  assert.equal(a.goal, b.goal);
});

test('days differ, and every kind turns up within a week', () => {
  const week = YEAR.slice(0, 7).map(daily.puzzleFor);
  assert.deepEqual(new Set(week.map((p) => p.kind)), new Set(daily.KINDS));
  const goals = new Set(YEAR.slice(0, 60).map((p) => daily.puzzleFor(p).goal));
  assert.ok(goals.size >= 15, 'only ' + goals.size + ' different goals in 60 days');
});

test('a whole year of puzzles can each be solved by its own hidden answer', () => {
  for (const key of YEAR) {
    const puzzle = daily.puzzleFor(key);
    const ctx = solve(puzzle);
    const level = daily.levelFor(puzzle);
    for (const objective of level.objectives) {
      assert.ok(objective.check(ctx), key + ' ' + puzzle.kind + ': ' + objective.text);
    }
    assert.equal(daily.grade(puzzle, ctx), 'hit', key);
  }
});

test('the hidden answer is built only from parts on the bench', () => {
  for (const key of YEAR.slice(0, 60)) {
    const p = daily.puzzleFor(key);
    for (const id of p.answer) assert.ok(p.bench.includes(id), key + ' is missing ' + id);
    assert.ok(p.bench.length >= new Set(p.answer).size + 3, key + ' has too few decoys');
    for (const id of p.bench) assert.ok(!parts.getPart(id).collectable, id);
    assert.equal(p.maxBlocks, p.answer.length);
  }
});

test('a band puzzle is a real ask: the empty cell and a too-big build both fail', () => {
  const key = YEAR.find((k) => daily.puzzleFor(k).kind === 'band');
  const puzzle = daily.puzzleFor(key);
  const level = daily.levelFor(puzzle);
  const blocks = level.objectives.find((o) => o.id === 'blocks');
  const long = puzzle.answer.concat(['B0015']);
  assert.equal(blocks.check(play(puzzle, long, {})), false);
  const band = level.objectives[0];
  assert.equal(band.check(play(puzzle, ['J23119'], {})), false);
});

test('a switch puzzle needs the dark run and the lit run from one construct', () => {
  const key = YEAR.find((k) => daily.puzzleFor(k).kind === 'switch');
  const puzzle = daily.puzzleFor(key);
  const chem = parts.INDUCERS[puzzle.switchOn];
  const lit = play(puzzle, puzzle.answer, { [puzzle.switchOn]: chem.onValue });
  const level = daily.levelFor(puzzle);
  assert.equal(level.objectives.every((o) => o.check(lit)), false, 'lit alone is not a switch');
  assert.equal(daily.grade(puzzle, lit), 'near');
});

test('a storm puzzle always brings its chaos event', () => {
  const key = YEAR.find((k) => daily.puzzleFor(k).kind === 'storm');
  const level = daily.levelFor(daily.puzzleFor(key));
  assert.ok(Array.isArray(level.events) && level.events.length === 1);
  /* The weak promoter and weak entry site never survive. */
  const puzzle = level.daily;
  const gene = puzzle.targets[0].protein;
  const weak = play(puzzle, ['J23117', 'B0031', gene, 'B0015'], {});
  assert.equal(daily.grade(puzzle, weak), 'miss');
});

test('bands are clear of the dark and at least 80 AU wide', () => {
  for (const v of [160, 375, 941]) {
    const b = daily.bandAround(v);
    assert.ok(b.lo >= CONSTANTS.offBelow && b.lo < v && b.hi > v, JSON.stringify(b));
    assert.ok(b.hi - b.lo >= 80);
  }
});

/* ---------------------------------------------------------------- streaks */

test('a streak counts back from today, or from yesterday while today is open', () => {
  const solved = { '2027-01-01': true, '2027-01-02': true, '2027-01-03': true, '2026-12-30': true };
  assert.equal(daily.streak(solved, '2027-01-03'), 3);
  assert.equal(daily.streak(solved, '2027-01-04'), 3);
  assert.equal(daily.streak(solved, '2027-01-05'), 0);
  assert.equal(daily.bestStreak(solved), 3);
  assert.equal(daily.bestStreak({}), 0);
});

/* ------------------------------------------------------------- records */

test('a day records each run until it is solved, then stops counting', () => {
  let e = daily.recordRun(null, 'miss', 4);
  e = daily.recordRun(e, 'near', 4);
  e = daily.recordRun(e, 'hit', 4);
  assert.deepEqual(e, { runs: 3, grid: ['miss', 'near', 'hit'], solved: true, blocks: 4 });
  assert.equal(daily.recordRun(e, 'miss', 9), e);
});

test('the share text gives the result away, not the answer', () => {
  const puzzle = daily.puzzleFor(daily.EPOCH);
  const text = daily.shareText(puzzle, { runs: 3, grid: ['miss', 'near', 'hit'], solved: true, blocks: 4 }, 5);
  assert.match(text, /^Splice daily #1, 11 Dec 2026/);
  assert.ok(text.includes('⬛🟨🟩'));
  assert.ok(text.includes('Solved in 3 runs with 4 blocks.'));
  assert.ok(text.includes('Streak 5 days.'));
  for (const id of puzzle.answer) assert.ok(!text.includes(id), 'leaks ' + id);
});

test('sanitise keeps good days and drops anything odd', () => {
  const clean = daily.sanitise({
    days: {
      '2027-01-01': { runs: 2, grid: ['miss', 'hit', 'bogus'], solved: true, blocks: 4 },
      'yesterday': { runs: 1 },
      '2027-01-02': { runs: -3 },
      '2027-01-03': null,
    },
  });
  assert.deepEqual(Object.keys(clean.days), ['2027-01-01']);
  assert.deepEqual(clean.days['2027-01-01'].grid, ['miss', 'hit']);
  assert.deepEqual({ ...daily.solvedDays(clean) }, { '2027-01-01': true });
  assert.equal(Object.keys(daily.sanitise('junk').days).length, 0);
});

test('the daily module never touches the page or the clock on its own', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/daily.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(/\bdocument\b|\bwindow\b|localStorage/.test(src), false);
});
