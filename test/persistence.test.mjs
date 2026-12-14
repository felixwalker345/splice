/*
 * Level 36, Wait and see: a persistence detector. Run with:  node --test
 *
 * The lamp over the bench is on the level's own timer: ten minutes on, a long dark
 * stretch, then up for the rest. A circuit that reads the light answers both, because
 * a flicker is the same light as a morning, only shorter. The only way to tell them
 * apart is to need two things at once and let the slowness of that do the timing: a
 * short signal makes a little of each half, and a little of each multiplied together
 * is nothing.
 *
 * Mangan and Alon called this the feed-forward loop's sign-sensitive delay (PNAS 100:
 * 11980, 2003). Here it is built out of the quorum switch, which already needs its
 * helper and its signal together.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';

const parts = (await import('../js/parts.js')).default;
const { CONSTANTS } = parts;
const LEVEL = lessons.lessonById(36);

function ctxFor(ids, light) {
  const environment = { light: light === undefined ? 0 : light };
  const validation = engine.validate(ids);
  return {
    result: engine.simulate(ids, { environment: environment, events: LEVEL.events }),
    validation: validation,
    construct: ids.slice(),
    runs: [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function plays(ids, light) {
  const ctx = ctxFor(ids, light);
  return LEVEL.objectives.every(function (o) { return o.check(ctx); });
}

function trace(ids) {
  const run = ctxFor(ids).result;
  const first = Math.round(60 / run.dt);
  return {
    peak: Math.max.apply(null, run.series.GFP.slice(0, first + 1)),
    end: run.final.GFP,
  };
}

/* Both halves of the gate off one sensing starter: the tidiest answer, ten blocks. */
const GATE = ['pDawn', 'B0034', 'LuxR', 'B0034', 'luxI', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
/* The same idea on two stretches, which is what most players will build first. */
const TWO_STRETCHES = [
  'pDawn', 'B0034', 'LuxR', 'B0015',
  'pDawn', 'B0034', 'luxI', 'B0015',
  'pLux', 'B0034', 'GFP', 'B0015',
];
/* And on the other channel, which works exactly as well once chapter seven opens it. */
const REPLY = ['pDawn', 'B0034', 'RhlR', 'B0034', 'rhlI', 'B0015', 'pRhl', 'B0034', 'GFP', 'B0015'];
/* What everyone tries first, and what the level is about. */
const PLAIN = ['pDawn', 'B0034', 'GFP', 'B0015'];

test('the level is built, holds the lamp to its own timer, and asks for nothing new', () => {
  assert.ok(LEVEL, 'level 36 is built');
  assert.equal(LEVEL.chapter, 6);
  assert.deepEqual(LEVEL.unlocks, []);
  assert.ok(lessons.CHAPTERS.find((c) => c.id === 6).levels.includes(36));
  /* Ten minutes of light, then dark, then light again from two hours on. */
  assert.equal(LEVEL.events.length, 2);
  assert.deepEqual(LEVEL.events[0].set, { light: 0.8 });
  assert.equal(LEVEL.events[0].to, 10);
  assert.equal(LEVEL.events[1].from, 120);
  const owned = lessons.unlockedThrough(26);
  for (const id of GATE) assert.ok(owned.includes(id), id + ' is not in the drawer yet');
});

test('a gate that needs two things at once sleeps through the flicker', () => {
  assert.equal(plays(GATE, 0), true);
  const t = trace(GATE);
  assert.ok(t.end > 600, 'awake by the end: ' + t.end);
  assert.ok(t.peak < t.end / 10, 'the flicker barely shows: ' + t.peak + ' against ' + t.end);
  /* And it is genuinely waiting, not merely dim: it is still dark an hour in. */
  assert.ok(t.peak < CONSTANTS.offBelow, 'dark through the first hour: ' + t.peak);
});

test('two stretches answer it just as well, and so does the second channel later', () => {
  assert.equal(plays(TWO_STRETCHES, 0), true);
  /* The reply channel is chapter seven's, so this is a thing to come back with. */
  assert.equal(plays(REPLY, 0), true);
  assert.ok(!lessons.unlockedThrough(26).includes('RhlR'), 'not yet in the drawer');
});

test('reading the light straight through fails, however it is tuned', () => {
  assert.equal(plays(PLAIN, 0), false);
  /*
   * And not because it is too bright or too dim: the share of the morning that the
   * flicker gets is the same at every gain, which is the whole point of the brief.
   */
  const bright = trace(PLAIN);
  const faint = trace(['pDawn', 'B0030', 'GFP', 'B0015']);
  assert.ok(Math.abs(bright.peak / bright.end - faint.peak / faint.end) < 0.01, 'the same share');
  assert.ok(bright.peak / bright.end > 0.1, 'and it is over a tenth: ' + bright.peak / bright.end);
});

test('a gate made too faintly waits, and then is still waiting at the end', () => {
  const lean = ['pDawn', 'B0032', 'LuxR', 'B0032', 'luxI', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  const t = trace(lean);
  assert.ok(t.peak < t.end / 10, 'it certainly ignores the flicker');
  assert.ok(t.end < 600, 'but it never properly wakes up: ' + t.end);
  assert.equal(plays(lean, 0), false);
});

test('turning the dish lamp up is not an answer: the objectives want it dark', () => {
  assert.equal(plays(GATE, 0.8), false);
  assert.match(LEVEL.nudge(ctxFor(GATE, 0.8)), /light dial/);
});

test('the nudge names whichever half is wrong', () => {
  assert.match(LEVEL.nudge(ctxFor(PLAIN, 0)), /answering it straight away/);
  const lean = ['pDawn', 'B0032', 'LuxR', 'B0032', 'luxI', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  assert.match(LEVEL.nudge(ctxFor(lean, 0)), /too faintly/);
  assert.equal(LEVEL.nudge(ctxFor(GATE, 0)), null);
});

test('par is the ten-block answer, and the level pays its own way in burden', () => {
  assert.equal(LEVEL.par.parts, GATE.length);
  assert.ok(engine.validate(GATE).burden <= LEVEL.par.burden);
});
