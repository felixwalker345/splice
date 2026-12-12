/*
 * Tests for chapter three, the logic levels. Run with:  node --test
 *
 * These five turn the model's newest parts into problems: degradation tags, an
 * inverter, a two-colour latch, a blinker, and the leaky stopper. As in chapter two,
 * each test builds the intended answer, runs it through the real simulator, and checks
 * the real objectives, so a level that cannot be solved fails here rather than in
 * front of a player.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const { CONSTANTS } = (await import('../js/parts.js')).default;

function asRun(ids, chemicals) {
  const result = engine.simulate(ids, { chemicals: chemicals || {} });
  return {
    construct: ids.slice(),
    chemicals: chemicals || {},
    final: Object.assign({}, result.final),
  };
}

function ctxFor(ids, chemicals, earlier) {
  const validation = engine.validate(ids);
  const result = engine.simulate(ids, { chemicals: chemicals || {} });
  return {
    result: Object.assign({}, result, { chemicals: chemicals || {} }),
    validation: validation,
    construct: ids.slice(),
    runs: (earlier || []).slice(),
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function plays(lessonId, ids, doses) {
  const lesson = lessons.lessonById(lessonId);
  const met = Object.create(null);
  const earlier = [];
  for (const dose of doses) {
    const ctx = ctxFor(ids, dose, earlier);
    for (const o of lesson.objectives) {
      if (o.check(ctx)) met[o.id] = true;
    }
    earlier.push(asRun(ids, dose));
  }
  return lesson.objectives.every(function (o) { return met[o.id]; });
}

/* The intended answers. Every one of these was checked against the simulator. */
const DIM = ['J23119', 'B0034', 'GFP', 'LVA', 'B0015'];
const INVERTER = ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
const LATCH = [
  'pLac', 'B0031', 'TetR', 'LVA', 'B0034', 'RFP', 'B0015',
  'pTet', 'B0031', 'LacI', 'LVA', 'B0032', 'GFP', 'B0015',
];
const BLINKER = [
  'pLac', 'B0034', 'TetR', 'AAV', 'B0015',
  'pTet', 'B0034', 'cI', 'AAV', 'B0015',
  'pLam', 'B0034', 'LacI', 'AAV', 'B0015',
  'pTet', 'B0034', 'GFP', 'B0015',
];
const LEAKY = ['J23119', 'B0034', 'GFP', 'B0010', 'J23117', 'B0034', 'RFP', 'B0015'];
const SEALED = ['J23119', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'RFP', 'B0015'];

/* ------------------------------------------------------------ the shape */

test('chapter three holds five levels, all of them built', () => {
  const three = lessons.CHAPTERS.find((c) => c.id === 3);
  assert.equal(three.levels.length, 5);
  assert.ok(three.starsNeeded > lessons.CHAPTERS.find((c) => c.id === 2).starsNeeded);
  for (const id of three.levels) {
    const lesson = lessons.lessonById(id);
    assert.ok(lesson, 'level ' + id + ' is built');
    assert.equal(lesson.chapter, 3);
    assert.ok(lesson.par, 'level ' + id + ' declares par');
    assert.ok(lesson.hints.length > 0, 'level ' + id + ' has hints');
    assert.ok(lesson.goal && lesson.intro, 'level ' + id + ' says what it wants');
  }
});

test('chapter three grants the tags, the lambda pair, and the rest of the library', () => {
  const before = lessons.unlockedThrough(10);
  const after = lessons.unlockedThrough(15);
  const added = after.filter((id) => before.indexOf(id) === -1);
  assert.deepEqual(added, [
    'LVA', 'AAV', 'ASV', 'J23110', 'J23116', 'B0033', 'J23111', 'J23114', 'sfGFP', 'BFP',
    'cI', 'pLam', 'B0011', 'PhlF', 'pPhlF', 'LuxR', 'pLux',
    /* The genes that do a job rather than glow, until chapter four teaches them. */
    'motA', 'amilCP', 'luxI', 'ccdB', 'ccdA',
  ]);
  /* Nothing chapter three adds changes what its own levels ask for: they are all extra. */
  for (const id of ['LVA', 'AAV', 'ASV', 'cI', 'pLam']) assert.ok(added.includes(id), id);
});

/* ------------------------------------------------------- the five levels */

test('level 11: a tag is what holds a bright circuit down and makes it quick', () => {
  assert.equal(plays(11, DIM, [{}]), true);
  /* The same parts without a tag are far too bright. */
  assert.equal(plays(11, ['J23119', 'B0034', 'GFP', 'B0015'], [{}]), false);
  /* A weak build lands in the band but is still slow, so it misses the second mark. */
  assert.equal(plays(11, ['J23117', 'B0032', 'GFP', 'B0015'], [{}]), false);
});

test('level 12: the inverter is lit on its own and dark with IPTG', () => {
  assert.equal(plays(12, INVERTER, [{}, { IPTG: 1.0 }]), true);
  const lit = engine.simulate(INVERTER, {}).final.GFP;
  const dark = engine.simulate(INVERTER, { chemicals: { IPTG: 1.0 } }).final.GFP;
  assert.ok(lit > CONSTANTS.onAbove, 'lit at ' + lit);
  assert.ok(dark < CONSTANTS.offBelow, 'dark at ' + dark);
});

test('level 12: without a tag the blocker never clears, so the gate stays dark', () => {
  const untagged = ['pLac', 'B0031', 'TetR', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
  assert.equal(plays(12, untagged, [{}, { IPTG: 1.0 }]), false);
});

test('level 13: the latch shows one colour at a time, chosen by IPTG', () => {
  assert.equal(plays(13, LATCH, [{}, { IPTG: 1.0 }]), true);
  const off = engine.simulate(LATCH, {}).final;
  const on = engine.simulate(LATCH, { chemicals: { IPTG: 1.0 } }).final;
  assert.ok(off.GFP > 300 && off.RFP < 100, 'green alone: ' + JSON.stringify(off));
  assert.ok(on.RFP > 300 && on.GFP < 100, 'red alone: ' + JSON.stringify(on));
});

test('level 13: two colours that ignore each other do not count as a latch', () => {
  const both = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'];
  assert.equal(plays(13, both, [{}, { IPTG: 1.0 }]), false);
});

test('level 14: the ring of three blockers blinks, and a steady circuit does not', () => {
  assert.equal(plays(14, BLINKER, [{}]), true);
  assert.equal(plays(14, ['J23119', 'B0034', 'GFP', 'B0015'], [{}]), false);
  assert.equal(plays(14, INVERTER, [{}]), false);
});

test('level 15: the leaky stopper is the bug, and a strong one is the fix', () => {
  assert.equal(plays(15, SEALED, [{}]), true);
  assert.equal(plays(15, LEAKY, [{}]), false);
  /* The level opens on the broken construct, so the bug is in front of the player. */
  assert.deepEqual(lessons.lessonById(15).seed, LEAKY);
});
