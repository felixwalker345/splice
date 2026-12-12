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

/* ------------------------------------------------------- counting to two */

/* The answer to level 26: the first splash clears a stopper, the second does the job. */
const COUNTER = [
  'pBAD', 'B0031', 'Bxb1', 'attB', 'B0015', 'attP',
  'J23117', 'B0032', 'phiC31', 'B0015',
  'attB31', 'J23106', 'B0034', 'GFP', 'B0015', 'attP31',
];

test('a cut stopper lets the reading carry on into the next stretch', () => {
  const ids = ['pBAD', 'B0034', 'Bxb1', 'attB', 'B0015', 'attP', 'J23117', 'B0034', 'GFP', 'B0015'];
  const shut = engine.simulate(ids, {});
  const opened = engine.simulate(ids, { chemicals: { arabinose: 1 } });
  assert.ok(opened.flips.bxb1 > 0.9, 'the stopper is cut out');
  assert.ok(opened.final.GFP > shut.final.GFP * 3,
    'with the stopper gone the sugar switch reads on into the lamp');
});

test('a cut that takes the starter with the stopper carries nothing', () => {
  /* Both ends of the lamp inside the sites: nothing is left to read on from. */
  const ids = ['attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP', 'J23117', 'B0034', 'RFP', 'B0015',
    'pBAD', 'B0034', 'Bxb1', 'B0015'];
  const run = engine.simulate(ids, { chemicals: { arabinose: 1 } });
  const calm = engine.simulate(ids, {});
  assert.ok(run.flips.bxb1 > 0.9);
  assert.ok(run.final.RFP < calm.final.RFP * 1.2, 'the red lamp is not driven by the cut');
});

test('level 26 counts to two, and a quicker first cutter counts to one', () => {
  const level = lessons.lessonById(26);
  assert.equal(level.tEnd, 600);
  assert.equal(level.events.length, 2);
  const ctxFor = (ids) => ({
    construct: ids,
    result: engine.simulate(ids, { events: level.events, tEnd: level.tEnd }),
    validation: engine.validate(ids),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
  });
  const good = ctxFor(COUNTER);
  for (const objective of level.objectives) {
    assert.ok(objective.check(good), objective.id + ' should pass');
  }
  assert.equal(level.nudge(good), null);

  const hasty = ctxFor(COUNTER.map((id, i) => (i === 1 ? 'B0034' : id)));
  assert.ok(!level.objectives[0].check(hasty), 'a quick first cutter goes out on splash one');
  assert.ok(level.nudge(hasty));

  const single = ctxFor(['attB31', 'J23106', 'B0034', 'GFP', 'B0015', 'attP31',
    'pBAD', 'B0034', 'phiC31', 'B0015']);
  assert.ok(!level.objectives[0].check(single), 'one cutter cannot tell one splash from two');
});

/* ------------------------------------------------- the load that bites */

const LAMP = (promoter, rbs, gene) => [promoter, rbs, gene, 'B0015'];
/* Four jobs at once, out of parts the lessons actually grant. */
const FOUR = [
  ...LAMP('J23119', 'B0034', 'GFP'), ...LAMP('J23119', 'B0034', 'RFP'),
  ...LAMP('J23119', 'B0034', 'BFP'), ...LAMP('J23119', 'B0034', 'BSMT1'),
];

test('under the limit nothing is slowed, and the run says so', () => {
  const run = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(run.squeeze, 1);
  assert.ok(run.load < parts.CONSTANTS.loadLimit);
});

test('past the limit the ribosomes are shared out', () => {
  const run = engine.simulate(FOUR, {});
  assert.ok(run.load > parts.CONSTANTS.loadLimit);
  assert.ok(run.squeeze < 0.8 && run.squeeze > 0.7);
  for (const name of ['GFP', 'RFP']) assert.ok(run.final[name] > 650);
  assert.ok(run.final.BFP > 500, 'blue is dimmer for the same reading');
});

test('a gene that is held shut costs the others nothing', () => {
  /* The blocker's own gene is on, but what it holds shut is not being made. */
  const shut = engine.simulate([...FOUR, 'pLac', 'B0034', 'TetR', 'B0015'], {});
  const open = engine.simulate([...FOUR, 'pLac', 'B0034', 'TetR', 'B0015'],
    { chemicals: { IPTG: 1 } });
  assert.ok(open.load > shut.load + 0.5, 'opening the switch adds to the load');
  assert.ok(shut.final.GFP > open.final.GFP, 'and takes light from the colours');
});

test('one more gene takes its share from every colour', () => {
  const four = engine.simulate(FOUR, {});
  const five = engine.simulate([...FOUR, 'J23119', 'B0034', 'TetR', 'B0015'], {});
  for (const name of ['GFP', 'RFP', 'BFP', 'BSMT1']) {
    assert.ok(five.final[name] < four.final[name] * 0.85, name + ' loses its share');
  }
});

test('level 27 asks only for parts a lesson grants', () => {
  const granted = lessons.unlockedThrough(27);
  for (const id of FOUR) assert.ok(granted.includes(id), id + ' is granted by level 27');
});

test('level 27 wants all four, and a spare gene costs it', () => {
  const level = lessons.lessonById(27);
  const ctxFor = (ids) => ({
    construct: ids, result: engine.simulate(ids, {}), validation: engine.validate(ids),
    runs: [],
    onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow,
  });
  const good = ctxFor(FOUR);
  for (const objective of level.objectives) assert.ok(objective.check(good), objective.id);
  assert.equal(level.nudge(good), null);
  const spare = ctxFor([...FOUR, 'J23119', 'B0034', 'TetR', 'B0015']);
  const colours = level.objectives.filter((o) => o.id !== 'bananas');
  assert.ok(colours.every((o) => !o.check(spare)), 'every colour loses its bar');
  assert.ok(level.nudge(spare).includes('share'));
});

/* ------------------------------------------------------------ the dials */

test('copy number is a knob on the whole circuit, balance and all', () => {
  const ids = ['J23110', 'B0034', 'RFP', 'B0015', 'J23110', 'B0034', 'GFP', 'B0015'];
  const one = engine.simulate(ids, {});
  const three = engine.simulate(ids, { copies: 3 });
  assert.equal(three.squeeze, 1, 'still inside what the cell can make');
  assert.ok(Math.abs(three.final.RFP / one.final.RFP - 3) < 0.02, 'three times as loud');
  /* And the balance has not moved an inch. */
  assert.ok(Math.abs(three.final.RFP / three.final.GFP - one.final.RFP / one.final.GFP) < 0.01);
  assert.ok(three.load > one.load * 2.5, 'and it costs the cell that much more');
});

test('copies past what the cell can make give less than they cost', () => {
  const ids = ['J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  const three = engine.simulate(ids, { copies: 3 });
  const one = engine.simulate(ids, {});
  assert.ok(three.squeeze < 0.6, 'the ribosomes have run out');
  assert.ok(three.final.RFP < one.final.RFP * 1.6, 'three times the copies, half again the light');
});

test('a dial turns one starter down and leaves the others alone', () => {
  const plain = ['J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  const dialled = ['J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'dialHalf', 'B0034', 'GFP', 'B0015'];
  const a = engine.simulate(plain, {});
  const b = engine.simulate(dialled, {});
  assert.ok(Math.abs(b.final.RFP - a.final.RFP) < 1, 'red untouched');
  assert.ok(Math.abs(b.final.GFP / a.final.GFP - 0.5) < 0.01, 'green halved');
  /* A dialled starter asks less of the cell, so the load it adds falls with it. */
  assert.ok(engine.validate(dialled).burden < engine.validate(plain).burden);
});

test('a dial anywhere but right after a starter is an error', () => {
  const stray = engine.validate(['J23119', 'B0034', 'dialHalf', 'GFP', 'B0015']);
  assert.ok(stray.errors.map((e) => e.code).includes('dial-without-promoter'));
  const twice = engine.validate(['J23119', 'dialHalf', 'dialTenth', 'B0034', 'GFP', 'B0015']);
  assert.ok(twice.errors.map((e) => e.code).includes('dial-without-promoter'));
});

test('level 28 takes both dials, and neither on its own', () => {
  const level = lessons.lessonById(28);
  assert.equal(level.copies, true);
  const ctxFor = (ids, copies) => ({
    construct: ids,
    result: engine.simulate(ids, { copies }),
    validation: engine.validate(ids),
    onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow,
  });
  const answer = ['J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'dialHalf', 'B0034', 'GFP', 'B0015'];
  const good = ctxFor(answer, 0.6);
  for (const objective of level.objectives) assert.ok(objective.check(good), objective.id);
  assert.equal(level.nudge(good), null);
  /* The balance is right and the volume is wrong: the copy dial is the fix. */
  const loud = ctxFor(answer, 1);
  assert.ok(level.nudge(loud).includes('Fewer copies'));
  /* The volume is reachable and the balance is not: no copy number saves it. */
  const flat = ['J23119', 'B0034', 'RFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  for (let c = 0.2; c <= 4; c += 0.05) {
    const ctx = ctxFor(flat, c);
    assert.ok(!level.objectives.every((o) => o.check(ctx)), 'no copy number fixes the balance');
  }
});

/* ----------------------------------------------------- two in one flask */

const LISTENER = ['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
const COLD_CALLER = ['pCold', 'B0034', 'luxI', 'B0015'];

test('only the small molecules cross between two strains', () => {
  const flask = engine.coculture(['J23119', 'B0034', 'RFP', 'B0015'], LISTENER, {});
  assert.ok(flask.cells[0].final.RFP > 800, 'your cell makes its own protein');
  assert.equal(flask.cells[1].final.RFP, undefined, 'and the other one has none of it');
  assert.ok(flask.cells[1].final.GFP < 100, 'nothing called, so nothing answered');
});

test('a strain can light a strain it never touches', () => {
  const warm = engine.coculture(COLD_CALLER, LISTENER, { environment: { temperature: 37 } });
  const cold = engine.coculture(COLD_CALLER, LISTENER, { environment: { temperature: 25 } });
  assert.ok(warm.cells[1].final.GFP < 100);
  assert.ok(cold.cells[1].final.GFP > 300);
  assert.ok(cold.signals.AHL > warm.signals.AHL * 10, 'the call is what crossed');
  /* And the listener on its own, with nobody calling, stays dark in either room. */
  assert.ok(engine.simulate(LISTENER, { environment: { temperature: 25 } }).final.GFP < 100);
});

test('a strain that is a sliver of the flask calls more quietly', () => {
  const even = engine.coculture(COLD_CALLER, LISTENER,
    { environment: { temperature: 25 }, share: [0.5, 0.5] });
  const sliver = engine.coculture(COLD_CALLER, LISTENER,
    { environment: { temperature: 25 }, share: [0.02, 0.98] });
  assert.ok(sliver.signals.AHL < even.signals.AHL / 10);
  assert.ok(sliver.cells[1].final.GFP < even.cells[1].final.GFP);
});

test('level 29 is passed by calling only in the cold', () => {
  const level = lessons.lessonById(29);
  const runs = [];
  const ctxFor = (ids, temperature) => {
    const environment = { temperature };
    const result = engine.simulate(ids, { environment });
    result.flask = engine.coculture(ids, level.partner, { environment });
    const ctx = {
      construct: ids, result, runs: runs.slice(), chemicals: {},
      validation: engine.validate(ids),
      onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow,
    };
    runs.push({
      construct: ids, environment, chemicals: {},
      final: result.final, partner: result.flask.cells[1].final,
    });
    return ctx;
  };
  ctxFor(COLD_CALLER, 37);
  const cold = ctxFor(COLD_CALLER, 25);
  for (const objective of level.objectives) assert.ok(objective.check(cold), objective.id);
  assert.equal(level.nudge(cold), null);

  /* Calling all the time lights the flask on the bench too, which the brief forbids. */
  const loud = [];
  const always = ['J23119', 'B0034', 'luxI', 'B0015'];
  const result = engine.simulate(always, { environment: { temperature: 37 } });
  result.flask = engine.coculture(always, level.partner, { environment: { temperature: 37 } });
  const ctx = {
    construct: always, result, runs: loud, chemicals: {},
    validation: engine.validate(always),
    onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow,
  };
  assert.ok(!level.objectives[0].check(ctx), 'the bench is lit when it should be dark');
  assert.ok(level.nudge(ctx).includes('bench'));
});
