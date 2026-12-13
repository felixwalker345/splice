/* The free build's self-set goals: what is offered, and when each is met. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const goals = require('../js/goals.js');
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');

const EVERYTHING = {
  parts: parts.PARTS.filter((p) => p.shown).map((p) => p.id),
  chemicals: Object.keys(parts.INDUCERS),
};
const LESSON_ONE = { parts: ['J23119', 'B0034', 'GFP', 'B0015'], chemicals: [] };

function run(ids, options) {
  return goals.record(engine.simulate(ids, options || {}), ids);
}

test('the catalogue only offers goals the drawer can answer', () => {
  const early = goals.catalogue(LESSON_ONE);
  assert.ok(early.length > 0);
  assert.ok(early.every((g) => g.kind !== 'switch' && g.kind !== 'invert'),
    'no chemical goal before a chemical is owned');
  assert.ok(!early.some((g) => g.id === 'duo'), 'no two-colour goal with one colour');

  const all = goals.catalogue(EVERYTHING);
  assert.ok(all.some((g) => g.id === 'switch-IPTG'));
  assert.ok(all.some((g) => g.id === 'duo'));
  assert.ok(all.some((g) => g.id === 'thermometer'));
  assert.equal(new Set(all.map((g) => g.id)).size, all.length, 'ids are unique');
});

test('with no reporter at all there is nothing to aim at', () => {
  assert.deepEqual(goals.catalogue({ parts: ['J23119', 'B0034'], chemicals: [] }), []);
});

test('every goal says what it wants in a dozen words or fewer', () => {
  for (const goal of goals.catalogue(EVERYTHING)) {
    assert.ok(goal.text.split(/\s+/).length <= 12, goal.id + ': ' + goal.text);
    assert.ok(goal.why && goal.why.length > 0, goal.id + ' says why');
  }
});

test('a bright goal is met by a bright run and not by a quiet one', () => {
  const goal = goals.catalogue(LESSON_ONE).find((g) => g.id === 'bright-GFP');
  const loud = run(['J23119', 'B0034', 'GFP', 'B0015']);
  const quiet = run(['J23117', 'B0031', 'GFP', 'B0015']);
  assert.equal(goals.check(goal, [quiet]).met, false);
  assert.equal(goals.check(goal, [loud]).met, true);
  assert.match(goals.check(goal, [loud]).progress, /AU$/);
});

test('an unrun goal reads as not met, with nothing to report', () => {
  const goal = goals.catalogue(LESSON_ONE)[0];
  assert.deepEqual(goals.check(goal, []), { met: false, progress: null });
});

test('a switch goal needs both runs, the dark one and the lit one', () => {
  const goal = goals.catalogue(EVERYTHING).find((g) => g.id === 'switch-IPTG');
  const ids = ['pLac', 'B0034', 'GFP', 'B0015'];
  const off = run(ids, { chemicals: {} });
  const on = run(ids, { chemicals: { IPTG: 1 } });
  assert.equal(goals.check(goal, [on]).met, false, 'lit alone is not a switch');
  assert.equal(goals.check(goal, [off]).met, false, 'dark alone is not a switch');
  assert.equal(goals.check(goal, [off, on]).met, true);
  assert.match(goals.check(goal, [off]).progress, /dark ✓, lit —/);
});

test('an inverter goal wants the chemical to put the light out', () => {
  const goal = goals.catalogue(EVERYTHING).find((g) => g.id === 'invert-aTc');
  /* IPTG-free: LacI off pTet is held down by aTc coming in, so green dies with aTc. */
  const ids = ['J23119', 'B0034', 'TetR', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
  const plain = run(ids, { chemicals: {} });
  const dosed = run(ids, { chemicals: { aTc: 0.5 } });
  /* The construct above is the wrong way round: aTc lifts TetR, so it lights up. */
  assert.equal(goals.check(goal, [plain, dosed]).met, false);
});

test('a lean goal counts the load, not only the light', () => {
  const goal = goals.catalogue(LESSON_ONE).find((g) => g.id === 'lean');
  const lean = run(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.ok(lean.final.GFP > 800 && lean.load < 1.5);
  assert.equal(goals.check(goal, [lean]).met, true);
  const heavy = Object.assign({}, lean, { load: 2.4 });
  assert.equal(goals.check(goal, [heavy]).met, false);
  assert.match(goals.check(goal, [heavy]).progress, /load 2\.40/);
});

test('a small goal counts the blocks on the bench', () => {
  const goal = goals.catalogue(LESSON_ONE).find((g) => g.id === 'small');
  const four = run(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(goals.check(goal, [four]).met, true);
  const five = run(['J23119', 'B0034', 'GFP', 'B0034', 'GFP', 'B0015']);
  assert.equal(goals.check(goal, [five]).met, false);
});

test('a two-colour goal wants both lit in the same run', () => {
  const goal = goals.catalogue(EVERYTHING).find((g) => g.id === 'duo');
  const green = run(['J23119', 'B0034', 'GFP', 'B0015']);
  const red = run(['J23119', 'B0034', 'RFP', 'B0015']);
  assert.equal(goals.check(goal, [green, red]).met, false, 'one at a time is not both');
  const both = run(['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015']);
  assert.equal(goals.check(goal, [both]).met, true);
});

test('offer gives distinct goals and never one already met', () => {
  const seq = [0, 0, 0, 0, 0];
  let i = 0;
  const picks = goals.offer(EVERYTHING, 3, ['bright-GFP'], () => seq[i++ % seq.length]);
  assert.equal(picks.length, 3);
  assert.equal(new Set(picks.map((g) => g.id)).size, 3);
  assert.ok(!picks.some((g) => g.id === 'bright-GFP'));
});

test('offer asks for no more than there are', () => {
  assert.ok(goals.offer(LESSON_ONE, 99, [], () => 0).length <= goals.catalogue(LESSON_ONE).length);
});
