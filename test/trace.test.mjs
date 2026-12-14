/* The shape of a run, and how close it is to the one you wanted (js/trace.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const trace = require('../js/trace.js');
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const problems = require('../js/problems.js');

const IPTG = parts.INDUCERS.IPTG.onValue;

test('trace.js touches no window, document, clock or random', () => {
  const src = readFileSync(new URL('../js/trace.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('})(function'));
  for (const banned of ['document', 'window', 'localStorage', 'Math.random', 'Date.now']) {
    assert.equal(body.includes(banned), false, banned + ' is not allowed in trace.js');
  }
});

test('a curve is scaled to its own peak, so only the shape is left', () => {
  const dim = trace.normalise([0, 5, 10, 5, 0]);
  const bright = trace.normalise([0, 500, 1000, 500, 0]);
  assert.deepEqual(dim.points, bright.points);
  assert.equal(dim.peak, 10);
  assert.equal(bright.peak, 1000);
});

test('an empty run is a flat curve, not a crash', () => {
  const curve = trace.curveOf(null, 'green');
  assert.equal(curve.peak, 0);
  assert.equal(curve.points.every((v) => v === 0), true);
});

test('brightness counts: sfGFP shines 1.5 times as hard as GFP', () => {
  const run = engine.simulate(['J23119', 'B0034', 'sfGFP', 'B0015'], {});
  const plain = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015'], {});
  const bright = trace.curveOf(run, 'green').peak;
  assert.ok(bright > trace.curveOf(plain, 'green').peak * 1.3);
});

test('a flat cell is not the shape of a pulse', () => {
  const flat = engine.simulate(['J23119', 'B0034', 'sfGFP', 'B0015'], {});
  const c = trace.compare(flat, 'pulse', { minPeak: 150 });
  assert.equal(c.same, false);
  assert.ok(c.closeness < 0.6);
  assert.equal(c.note, 'It never comes down.');
});

test('a dark dish is told to get brighter before it is told about shape', () => {
  const dark = engine.simulate(['J23119', 'B0034', 'TetR', 'B0015'], {});
  const c = trace.compare(dark, 'pulse', { minPeak: 150 });
  assert.equal(c.bright, false);
  assert.equal(c.same, false);
  assert.match(c.note, /brighter/);
});

/* The three shape requests on the problem board, each a real circuit idea. */
const ANSWERS = {
  'shape-pulse': {},
  'shape-slow-burn': {},
  'shape-quick-fade': { chemicals: { IPTG: IPTG } },
};

for (const id of Object.keys(ANSWERS)) {
  test(id + ': the answer follows the curve, and says so', () => {
    const problem = problems.problemById(id);
    assert.ok(problem, id + ' is posted');
    assert.equal(problem.goals[0].kind, 'shape');
    const options = Object.assign({}, ANSWERS[id]);
    if (problem.events) options.events = problem.events.slice();
    const run = engine.simulate(problem.answer, options);
    const goal = problem.goals[0];
    const c = trace.compare(run, goal.shape, { colour: goal.colour, minPeak: goal.minPeak });
    assert.equal(c.same, true, id + ' scored only ' + Math.round(c.closeness * 100) + '%');
  });

  test(id + ': a plain bright build does not pass it', () => {
    const problem = problems.problemById(id);
    const options = Object.assign({}, ANSWERS[id]);
    if (problem.events) options.events = problem.events.slice();
    const run = engine.simulate(['J23119', 'B0034', 'sfGFP', 'B0015'], options);
    const goal = problem.goals[0];
    const c = trace.compare(run, goal.shape, { colour: goal.colour, minPeak: goal.minPeak });
    assert.equal(c.same, false);
  });

  test(id + ': every part of the answer is on the bench for it', () => {
    const problem = problems.problemById(id);
    for (const part of problem.answer) {
      assert.ok(problem.bench.includes(part), part + ' is missing from the ' + id + ' bench');
    }
  });
}

test('a hand-drawn curve is tidied to the same shape a target has', () => {
  const drawn = trace.sanitise([0, 2, -1, 0.5, 'x', 1]);
  assert.equal(drawn.length, trace.POINTS);
  assert.equal(drawn.every((v) => v >= 0 && v <= 1), true);
  assert.equal(trace.drawn(drawn), true);
  assert.equal(trace.drawn(trace.blank()), false);
});

test('the pulse answer matches the drawn curve as well as the named one', () => {
  const problem = problems.problemById('shape-pulse');
  const run = engine.simulate(problem.answer, {});
  const curve = trace.curveOf(run, 'green');
  const drawn = trace.sanitise(trace.SHAPES.pulse);
  assert.ok(trace.closeness(curve.points, drawn) >= trace.MATCH);
});

test('a shape goal is judged on the run on the bench, in the right dish', () => {
  const problem = problems.problemById('shape-quick-fade');
  const verdict = problems.judge(problem, problem.answer);
  assert.equal(verdict.solved, true);
  const wrongDish = engine.simulate(problem.answer, { events: problem.events.slice() });
  const objective = problems.objectiveFor(problem.goals[0], problem);
  wrongDish.construct = problem.answer.slice();
  assert.equal(objective.check({ construct: problem.answer.slice(), runs: [wrongDish], result: wrongDish }), false);
});

test('every shape a problem names exists, and nothing is drawn that nobody asks for', () => {
  const asked = problems.PROBLEMS.filter((p) => p.shape).map((p) => p.shape);
  for (const name of asked) assert.ok(trace.shapeNamed(name), name + ' has no curve');
  for (const name of Object.keys(trace.SHAPES)) {
    assert.ok(asked.includes(name), name + ' is a curve nobody asks for');
  }
});
