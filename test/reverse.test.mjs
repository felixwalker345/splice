/*
 * Reverse engineering: every case is solvable, judged on behaviour rather than parts,
 * and the readings come from the engine so they cannot drift away from the simulation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const reverse = require('../js/reverse.js');
const parts = require('../js/parts.js');
const lessons = require('../js/lessons.js');

const { CONSTANTS } = parts;

test('every case is solved by its own hidden circuit', () => {
  for (const c of reverse.CASES) {
    const verdict = reverse.judge(c, c.hidden);
    assert.equal(verdict.solved, true, c.id + ' is not solved by its own answer');
  }
});

test('every case reads differently in at least two conditions', () => {
  for (const c of reverse.CASES) {
    if (c.constant) continue; /* on purpose: this one is the same in every dish */
    const readings = reverse.readingsFor(c);
    const colours = reverse.coloursIn(readings);
    assert.ok(colours.length > 0, c.id + ' shows no colour at all');
    const different = readings.some(function (row) {
      return readings.some(function (other) {
        return colours.some(function (colour) {
          return !reverse.same(row.lights[colour] || 0, other.lights[colour] || 0);
        });
      });
    });
    assert.ok(different, c.id + ' reads the same in every condition, so there is nothing to work out');
  }
});

test('the bench a case hands you contains an answer, and nothing it cannot use', () => {
  for (const c of reverse.CASES) {
    for (const id of c.hidden) {
      assert.ok(c.bench.indexOf(id) !== -1, c.id + ' hides ' + id + ' but never puts it on the bench');
    }
    for (const id of c.bench) {
      assert.ok(parts.getPart(id), c.id + ' offers ' + id + ', which is not a part');
    }
  }
});

test('a case only asks for parts the player has been given by then', () => {
  /* `after` counts passed levels. A part is fair game once a lesson up to that
     number grants it, or once it is one of the host's own. */
  const grantedBy = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const id of lesson.unlocks || []) {
      if (!grantedBy.has(id)) grantedBy.set(id, lesson.id);
    }
  }
  for (const c of reverse.CASES) {
    for (const id of c.bench) {
      const at = grantedBy.get(id);
      assert.ok(at !== undefined, c.id + ': no lesson grants ' + id);
      assert.ok(at <= c.after, c.id + ' opens after ' + c.after + ' levels but needs ' + id + ' from level ' + at);
    }
  }
});

test('a different circuit with the same behaviour also solves a case', () => {
  /* The plain glow: a stronger promoter on a weaker site lands in the same place. */
  const plain = reverse.caseById('always-on');
  const theirs = reverse.judge(plain, plain.hidden);
  assert.equal(theirs.solved, true);
  /* A leakier stopper is a different circuit; the plate reads the same. */
  const mine = ['J23106', 'B0034', 'GFP', 'B0010'];
  assert.notDeepEqual(mine, plain.hidden);
  assert.equal(reverse.judge(plain, mine).solved, true, 'another way to the same reading was refused');

  /* The late case is built to have several: a dial on a strong starter, a middling
     starter on its own, and a weaker dial on the strongest starter all land together. */
  const many = reverse.caseById('many-ways');
  for (const answer of [
    ['J23106', 'B0034', 'GFP', 'B0015'],
    ['J23111', 'B0034', 'GFP', 'B0015'],
    many.hidden.slice(),
  ]) {
    assert.equal(reverse.judge(many, answer).solved, true, answer.join(' ') + ' was refused');
  }
});

test('a circuit that behaves differently is refused, and says where', () => {
  const sw = reverse.caseById('switch');
  /* Always on: right colour, wrong behaviour. */
  const verdict = reverse.judge(sw, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(verdict.solved, false);
  const dry = verdict.rows.find(function (r) { return r.id === 'dry'; });
  assert.equal(dry.matched, false);
  assert.equal(dry.misses[0].colour, 'green');
  assert.ok(dry.misses[0].got > CONSTANTS.offBelow);

  /* The right behaviour in the wrong colour is refused too. */
  const wrongColour = reverse.judge(sw, ['pLac', 'B0034', 'RFP', 'B0015']);
  assert.equal(wrongColour.solved, false);
});

test('an extra colour nobody asked for is caught', () => {
  const plain = reverse.caseById('always-on');
  const withRed = plain.hidden.concat(['J23119', 'B0034', 'RFP', 'B0015']);
  const verdict = reverse.judge(plain, withRed);
  assert.equal(verdict.solved, false);
  assert.ok(verdict.rows.some(function (row) {
    return row.misses.some(function (m) { return m.colour === 'red'; });
  }));
});

test('two dark dishes count as the same reading, whatever the number', () => {
  assert.equal(reverse.same(3, 61), true);
  assert.equal(reverse.same(3, 400), false);
  assert.equal(reverse.same(400, 420), true);
  assert.equal(reverse.same(400, 600), false);
});

test('objectives tick off runs in the right dish only', () => {
  const sw = reverse.caseById('switch');
  const level = reverse.levelFor(sw);
  assert.equal(level.custom, true);
  assert.equal(level.objectives.length, sw.tests.length);

  const engine = require('../js/engine.js');
  const construct = sw.hidden.slice();
  const dry = engine.simulate(construct, { chemicals: {} });
  const fed = engine.simulate(construct, { chemicals: { IPTG: 1 } });
  const runs = [
    { construct: construct.slice(), chemicals: {}, environment: {}, final: Object.assign({}, dry.final) },
    { construct: construct.slice(), chemicals: { IPTG: 1 }, environment: {}, final: Object.assign({}, fed.final) },
  ];
  const ctx = { construct: construct.slice(), runs: runs, result: null, validation: { errors: [], burden: 0 } };
  for (const objective of level.objectives) {
    assert.equal(objective.check(ctx), true, objective.id + ' was not ticked by the answer');
    assert.ok(objective.progress(ctx), objective.id + ' showed no reading');
  }

  /* The lit row is not met by a dish with no IPTG in it. */
  const dryOnly = { construct: construct.slice(), runs: [runs[0]], result: null, validation: { errors: [], burden: 0 } };
  const lit = level.objectives.find(function (o) { return o.id === 'row-fed'; });
  assert.equal(lit.check(dryOnly), false);
});

test('objective lines say what to set up, so the Set up button can do it', () => {
  const cold = reverse.caseById('cold');
  const level = reverse.levelFor(cold);
  const row = level.objectives.find(function (o) { return o.id === 'row-cold'; });
  assert.equal(row.setup.where.temperature, 25);
  const sw = reverse.levelFor(reverse.caseById('switch'));
  assert.equal(sw.objectives.find(function (o) { return o.id === 'row-fed'; }).setup.chemicals.IPTG, 'on');
});

test('cases open in order, and none opens before the bench exists', () => {
  const afters = reverse.CASES.map(function (c) { return c.after; });
  for (let i = 1; i < afters.length; i++) {
    assert.ok(afters[i] >= afters[i - 1], 'cases are not in opening order');
  }
  assert.equal(reverse.openCases(0).length, 0);
  assert.equal(reverse.openCases(99).length, reverse.CASES.length);
  assert.equal(reverse.openCases(4).every(function (c) { return c.after <= 4; }), true);
});

test('records are kept per case and survive nonsense', () => {
  const clean = reverse.sanitise({ cases: { switch: { runs: 2, solved: true, blocks: 4 }, nope: { runs: 1 } } });
  assert.equal(clean.cases.switch.blocks, 4);
  assert.equal(clean.cases.nope, undefined);
  assert.equal(reverse.solvedCount(clean), 1);
  const after = reverse.recordRun(clean.cases.switch, false, 9);
  assert.equal(after.runs, 3);
  assert.equal(after.solved, true);
  assert.equal(after.blocks, 4, 'the first solve is the one that is kept');
  const first = reverse.recordRun(null, true, 6);
  assert.deepEqual(first, { runs: 1, solved: true, blocks: 6 });
});

test('the module is pure: no window, no document, no storage', () => {
  const src = require('node:fs').readFileSync(new URL('../js/reverse.js', import.meta.url), 'utf8');
  for (const word of ['document', 'localStorage', 'window.']) {
    assert.equal(src.includes(word), false, 'js/reverse.js mentions ' + word);
  }
});
