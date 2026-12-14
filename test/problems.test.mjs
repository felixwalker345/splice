/*
 * The problem board: stated problems, open answers, judged on behaviour. Every problem
 * must be solvable with the parts it hands you, by the time it is posted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const problems = require('../js/problems.js');
const parts = require('../js/parts.js');
const lessons = require('../js/lessons.js');
const engine = require('../js/engine.js');
const recorder = require('../js/recorder.js');

test('every problem is solved by an answer built from its own bench', () => {
  for (const problem of problems.PROBLEMS) {
    const verdict = problems.judge(problem, problem.answer);
    const missed = verdict.rows.filter(function (r) { return !r.met; }).map(function (r) { return r.id; });
    assert.equal(verdict.solved, true, problem.id + ' is unsolved by its own answer: ' + missed.join(', '));
    for (const id of problem.answer) {
      assert.ok(problem.bench.indexOf(id) !== -1, problem.id + ' needs ' + id + ', which is not on its bench');
    }
    assert.equal(engine.validate(problem.answer, {}).errors.length, 0, problem.id + "'s answer has errors");
  }
});

test('a problem asks for nothing the player has not been given by then', () => {
  const grantedBy = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const id of lesson.unlocks || []) if (!grantedBy.has(id)) grantedBy.set(id, lesson.id);
  }
  for (const problem of problems.PROBLEMS) {
    for (const id of problem.bench) {
      /* A recorder part comes with the case that needs it, not with a lesson. */
      if (recorder.RECORDER_PARTS.includes(id)) continue;
      const at = grantedBy.get(id);
      assert.ok(at !== undefined, problem.id + ': no lesson grants ' + id);
      assert.ok(at <= problem.after, problem.id + ' is posted after ' + problem.after + ' levels but needs ' + id + ' from level ' + at);
    }
    for (const id of problem.chemicals || []) {
      assert.ok(parts.INDUCERS[id], problem.id + ' names a chemical that does not exist: ' + id);
    }
  }
});

test('a problem is refused by a circuit that does the wrong thing', () => {
  const night = problems.problemById('night-light');
  /* Always on: green in the dark, but green under the lamp too. */
  const verdict = problems.judge(night, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(verdict.solved, false);
  assert.equal(verdict.rows.find(function (r) { return r.id === 'dark-lit'; }).met, false);

  /* The right idea the wrong way round: lit by the lamp instead of by the dark. */
  const wrongWay = problems.judge(night, ['pDawn', 'B0034', 'GFP', 'B0015']);
  assert.equal(wrongWay.solved, false);
});

test('the budget and the load are judged on the construct, not on luck', () => {
  const small = problems.problemById('four-blocks');
  assert.equal(problems.judge(small, ['J23110', 'B0034', 'GFP', 'B0015']).solved, true);
  /* The same reading in more blocks is refused. */
  const padded = problems.judge(small, ['J23110', 'B0034', 'GFP', 'B0015', 'B0010']);
  assert.equal(padded.rows.find(function (r) { return r.id === 'four'; }).met, false);

  const lean = problems.problemById('lean-and-bright');
  /* Bright but expensive: four strong stretches clear 800 AU and blow the load. */
  const heavy = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'B0034', 'sfGFP', 'B0015'];
  assert.equal(problems.judge(lean, heavy).rows.find(function (r) { return r.id === 'cheap'; }).met, false);
});

test('a problem that scripts a wash judges the time course, not the end', () => {
  const latch = problems.problemById('remembers');
  assert.ok(latch.events.length, 'the wash is not scripted');
  /* A plain red glow is red at the end but was never green to start with. */
  const verdict = problems.judge(latch, ['J23119', 'B0034', 'RFP', 'B0015']);
  assert.equal(verdict.rows.find(function (r) { return r.id === 'green-first'; }).met, false);
  /* A switch that follows the aTc rather than remembering it goes out after the wash. */
  const follower = problems.judge(latch, ['pTet', 'B0034', 'RFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(follower.solved, false);
});

test('levels built from problems carry their goals, bench and wash', () => {
  for (const problem of problems.PROBLEMS) {
    const level = problems.levelFor(problem);
    assert.equal(level.custom, true);
    assert.equal(level.problem, problem.id);
    assert.equal(level.objectives.length, problem.goals.length);
    assert.deepEqual(level.unlocks.slice(), problem.bench.slice());
    if (problem.events) assert.equal(level.events.length, problem.events.length);
    for (const objective of level.objectives) {
      assert.ok(objective.text.length > 0);
      assert.equal(typeof objective.check, 'function');
    }
  }
});

test('problems are posted in order, and the board fills as the game is played', () => {
  const afters = problems.PROBLEMS.map(function (p) { return p.after; });
  for (let i = 1; i < afters.length; i++) assert.ok(afters[i] >= afters[i - 1]);
  assert.equal(problems.openProblems(0).length, 0);
  assert.equal(problems.openProblems(99).length, problems.PROBLEMS.length);
});

test('the board stays inside the word budget for a brief', () => {
  for (const problem of problems.PROBLEMS) {
    const words = problem.brief.split(/\s+/).length;
    assert.ok(words <= 40, problem.id + "'s brief runs to " + words + ' words');
    for (const goal of problem.goals) {
      assert.ok(goal.text.split(/\s+/).length <= 10, problem.id + '/' + goal.id + ' is a long line');
    }
  }
});

test('records keep only problems that exist', () => {
  const clean = problems.sanitise({ solved: { 'four-blocks': { blocks: 4 }, nope: { blocks: 2 } } });
  assert.equal(clean.solved['four-blocks'].blocks, 4);
  assert.equal(clean.solved.nope, undefined);
  assert.equal(problems.solvedCount(clean), 1);
});

test('the module is pure: no window, no document, no storage', () => {
  const src = require('node:fs').readFileSync(new URL('../js/problems.js', import.meta.url), 'utf8');
  for (const word of ['document', 'localStorage', 'window.']) {
    assert.equal(src.includes(word), false, 'js/problems.js mentions ' + word);
  }
});
