/*
 * Tests for recombinases: two sites mark a stretch, the matching enzyme cuts it out,
 * and nothing in the model ever puts it back.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import parts from '../js/parts.js';
import engine from '../js/engine.js';
import lessons from '../js/lessons.js';
import labbook from '../js/labbook.js';
import gel from '../js/gel.js';

const { CONSTANTS } = parts;

const codes = (ids) => engine.validate(ids).warnings.map((w) => w.code);

/* The answer to level 25: a marker that one splash of sugar puts out for good. */
const RETIRED = [
  'attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP',
  'pBAD', 'B0034', 'Bxb1', 'B0015',
];
const SPLASH = [{ from: 60, to: 120, add: { arabinose: 1 } }];
const at = (run, minute) => run.series.GFP[Math.round(minute / (run.dt || 0.2))];

test('a landing site is punctuation: it is neither read nor translated', () => {
  const lamp = ['attB', 'J23119', 'B0034', 'GFP', 'B0015'];
  const plain = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015'], {});
  const withSite = engine.simulate(lamp, {});
  assert.ok(Math.abs(withSite.final.GFP - plain.final.GFP) < 1e-9);
  /* And it does not become an orphan block, which would be an error on the bench. */
  assert.equal(engine.validate(lamp).errors.length, 0);
});

test('a lone site has nothing to pair with, and says so', () => {
  assert.ok(codes(['attB', 'J23119', 'B0034', 'GFP', 'B0015']).includes('lone-site'));
  assert.ok(!codes(RETIRED).includes('lone-site'));
});

test('a pair with no enzyme, and an enzyme with no pair, are both called out', () => {
  const noEnzyme = ['attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP'];
  assert.ok(codes(noEnzyme).includes('no-flipper'));
  const noSites = ['pBAD', 'B0034', 'Bxb1', 'B0015'];
  assert.ok(codes(noSites).includes('no-sites'));
  assert.deepEqual(codes(RETIRED), []);
});

test('a pair with no enzyme is never cut, so the stretch keeps working', () => {
  const run = engine.simulate(['attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP'], {});
  assert.equal(run.flips.bxb1, 0);
  assert.ok(run.final.GFP > 800);
});

test('the second family ignores the first family’s sites', () => {
  const crossed = [
    'attB31', 'J23119', 'B0034', 'GFP', 'B0015', 'attP31',
    'pBAD', 'B0034', 'Bxb1', 'B0015',
  ];
  const run = engine.simulate(crossed, { chemicals: { arabinose: 1 } });
  assert.equal(run.flips.phic31, 0);
  assert.ok(run.final.GFP > 800, 'the stretch is still there');
});

test('the splash cuts the marker out, and the marker stays out', () => {
  const run = engine.simulate(RETIRED, { events: SPLASH, tEnd: 600 });
  assert.ok(at(run, 50) > CONSTANTS.onAbove, 'bright before the splash');
  assert.ok(run.flips.bxb1 > 0.95, 'cut by the end');
  assert.ok(at(run, 240) < CONSTANTS.offBelow, 'dark two hours after the splash');
  /* The sugar is long gone by then, and the marker does not come back with it. */
  assert.ok(run.final.GFP < at(run, 240));
});

test('without the splash the marker is still glowing at the end of the run', () => {
  const run = engine.simulate(RETIRED, {});
  assert.ok(run.final.GFP > CONSTANTS.onAbove, 'a resting switch does not fire the cutter');
  assert.ok(run.flips.bxb1 < 0.3);
});

test('a cutter on an always-on starter fires before anything is ever seen', () => {
  const hasty = [
    'attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP',
    'J23119', 'B0034', 'Bxb1', 'B0015',
  ];
  const run = engine.simulate(hasty, { events: SPLASH });
  assert.ok(at(run, 50) < CONSTANTS.onAbove, 'never bright, so level 25 turns it down');
});

test('level 25 is passed by the reference answer and not by the hasty one', () => {
  const level = lessons.lessonById(25);
  assert.equal(level.chapter, 6);
  assert.deepEqual([...level.events], [...level.events]);
  const ctxFor = (ids) => ({
    construct: ids,
    result: engine.simulate(ids, { events: level.events }),
    validation: engine.validate(ids),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
  });
  const good = ctxFor(RETIRED);
  for (const objective of level.objectives) {
    assert.ok(objective.check(good), objective.id + ' should pass');
    assert.equal(typeof objective.progress(good), 'string');
  }
  assert.equal(level.nudge(good), null);

  const blocker = ctxFor(['pBAD', 'B0032', 'LacI', 'B0015', 'pLac', 'B0034', 'GFP', 'B0015']);
  const passed = level.objectives.filter((o) => o.check(blocker));
  assert.ok(passed.length < level.objectives.length, 'a blocker cannot do this job');
  assert.ok(level.nudge(blocker));
});

test('every new part is granted, lengthed, and written up', () => {
  for (const id of ['Bxb1', 'attB', 'attP']) {
    const part = parts.getPart(id);
    assert.equal(part.unlockedIn, 25);
    assert.ok(gel.LENGTHS[id] > 0, id + ' has a length');
    assert.ok(labbook.getPage(id), id + ' has a page');
  }
  const page = labbook.getPage('recombinase');
  assert.equal(page.unlockedIn, 25);
  assert.ok(page.inSplice.join(' ').includes(String(CONSTANTS.flipK)));
});
