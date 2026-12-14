/*
 * Tests for challenge modes and the parts album: js/challenges.js, and the collectable
 * parts in js/parts.js. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import lessons from '../js/lessons.js';
import challenges from '../js/challenges.js';

const { CONSTANTS } = parts;

function ctxFor(construct, chemicals, runs, environment) {
  const validation = engine.validate(construct);
  const result = engine.simulate(construct, {
    chemicals: chemicals || {},
    environment: environment || {},
  });
  return {
    result: result,
    validation: validation,
    construct: construct.slice(),
    runs: runs || [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
  };
}

/* -------------------------------------------------------------- attempts */

test('a level one clear is recorded with its block count', () => {
  const level = lessons.lessonById(1);
  const attempt = challenges.newAttempt(1, 0);
  const miss = challenges.recordRun(attempt, level, ctxFor(['J23117', 'B0031', 'GFP', 'B0015']));
  assert.equal(miss.justCleared, false);
  const hit = challenges.recordRun(attempt, level, ctxFor(['J23119', 'B0034', 'GFP', 'B0015']));
  assert.equal(hit.justCleared, true);
  assert.equal(attempt.cleared.parts, 4);
  /* A second clear in the same attempt is not a new clear. */
  const again = challenges.recordRun(attempt, level, ctxFor(['J23119', 'B0034', 'GFP', 'B0015']));
  assert.equal(again.justCleared, false);
});

test('a switch clears only when one construct is dark and then lit', () => {
  const level = lessons.lessonById(2);
  const ids = ['pLac', 'B0034', 'GFP', 'B0015'];
  const attempt = challenges.newAttempt(2, 0);

  const darkCtx = ctxFor(ids, {});
  assert.equal(challenges.recordRun(attempt, level, darkCtx).justCleared, false);

  const runs = [{ construct: ids.slice(), chemicals: {}, final: darkCtx.result.final }];
  const lit = challenges.recordRun(attempt, level, ctxFor(ids, { IPTG: 1 }, runs));
  assert.equal(lit.justCleared, true);
  assert.equal(attempt.cleared.parts, 4);
});

test('objectives met by two different constructs do not add up to a clear', () => {
  /* Lesson three wants one colour per end of the temperature dial, from one circuit. */
  const level = lessons.lessonById(3);
  const hot = { temperature: 42 };
  const cold = { temperature: 25 };
  const attempt = challenges.newAttempt(3, 0);
  const heatOnly = ['pHeat', 'B0034', 'RFP', 'B0015'];
  const coldOnly = ['pCold', 'B0034', 'GFP', 'B0015'];
  const both = ['pHeat', 'B0034', 'RFP', 'B0015', 'pCold', 'B0034', 'GFP', 'B0015'];

  challenges.recordRun(attempt, level, ctxFor(heatOnly, {}, [], hot));
  const half = challenges.recordRun(attempt, level, ctxFor(coldOnly, {}, [], cold));
  assert.equal(half.justCleared, false, 'two circuits, one answer each, is not an answer');

  const first = ctxFor(both, {}, [], hot);
  challenges.recordRun(attempt, level, first);
  const run = {
    construct: first.construct,
    chemicals: first.result.chemicals,
    environment: first.result.environment,
    final: first.result.final,
  };
  const done = challenges.recordRun(attempt, level, ctxFor(both, {}, [run], cold));
  assert.equal(done.justCleared, true);
  assert.equal(attempt.cleared.parts, 8);
});

test('a run with no result is ignored', () => {
  const attempt = challenges.newAttempt(1, 0);
  const r = challenges.recordRun(attempt, lessons.lessonById(1), { result: null, construct: [] });
  assert.equal(r.justCleared, false);
});

/* ----------------------------------------------------------------- bests */

test('bests keep the fastest time and the fewest blocks separately', () => {
  let r = challenges.recordBest({}, 1, { ms: 42000, parts: 6 });
  assert.deepEqual(r.bests[1], { ms: 42000, parts: 6 });
  assert.equal(r.firstTime, true);

  r = challenges.recordBest(r.bests, 1, { ms: 50000, parts: 4 });
  assert.deepEqual(r.bests[1], { ms: 42000, parts: 4 });
  assert.equal(r.newTime, false);
  assert.equal(r.newParts, true);

  r = challenges.recordBest(r.bests, 1, { ms: 30000, parts: 5 });
  assert.deepEqual(r.bests[1], { ms: 30000, parts: 4 });
  assert.equal(r.newTime, true);
  assert.equal(r.firstTime, false);
});

test('an untimed clear can still set the fewest blocks', () => {
  const r = challenges.recordBest({}, 2, { parts: 4 });
  assert.deepEqual(r.bests[2], { parts: 4 });
  assert.equal(r.newTime, false);
});

test('recordBest never changes the map it was given', () => {
  const before = { 1: { ms: 1000, parts: 4 } };
  challenges.recordBest(before, 1, { ms: 10, parts: 3 });
  assert.deepEqual(before, { 1: { ms: 1000, parts: 4 } });
});

test('times read as minutes, seconds and tenths', () => {
  assert.equal(challenges.formatTime(0), '0:00.0');
  assert.equal(challenges.formatTime(42350), '0:42.3');
  assert.equal(challenges.formatTime(725000), '12:05.0');
  assert.equal(challenges.formatTime(undefined), '-');
});

/* ----------------------------------------------------------------- album */

test('the album holds nine collectable parts, none of them granted by a lesson', () => {
  assert.deepEqual(challenges.COLLECTABLES,
    ['pLacO1', 'YFP', 'CFP', 'J23104', 'J23105', 'B0030', 'B0012', 'mCherry', 'J23113']);
  const granted = lessons.unlockedThrough(99);
  for (const id of challenges.COLLECTABLES) {
    const part = parts.getPart(id);
    assert.equal(part.unlockedIn, null, id);
    assert.ok(part.rarity, id);
    assert.equal(granted.indexOf(id), -1, id + ' must not be granted by a lesson');
  }
});

test('collectable parts work in the model', () => {
  const r = engine.simulate(['J23104', 'B0030', 'YFP', 'B0012']);
  /* 0.72 / kdm * ktl * 0.6 / kdp at steady state, 0.39 percent short after 240 minutes. */
  const steady = (0.72 / CONSTANTS.kdm) * CONSTANTS.ktl * 0.6 / CONSTANTS.kdp;
  assert.ok(Math.abs(r.final.YFP - steady * 0.9961) / steady < 0.002, String(r.final.YFP));
  assert.equal(engine.validate(['J23105', 'B0034', 'CFP', 'B0015']).ok, true);
});

test('drops come only from parts not yet owned, and stop when the album is full', () => {
  const owned = {};
  const random = challenges.seeded(7);
  const seen = [];
  for (let i = 0; i < challenges.COLLECTABLES.length; i++) {
    const id = challenges.drop(owned, random);
    assert.ok(id && !owned[id]);
    owned[id] = true;
    seen.push(id);
  }
  assert.equal(new Set(seen).size, challenges.COLLECTABLES.length);
  assert.equal(challenges.drop(owned, random), null);
});

test('a drop is earned on the run that first reaches three stars', () => {
  assert.equal(challenges.reachedThree({ starsHeld: 3, starsGained: 1 }), true);
  assert.equal(challenges.reachedThree({ starsHeld: 3, starsGained: 0 }), false);
  assert.equal(challenges.reachedThree({ starsHeld: 2, starsGained: 2 }), false);
  assert.equal(challenges.reachedThree({ passed: true }), false);
});

/* --------------------------------------------------------------- storage */

test('sanitise keeps good records and drops anything odd', () => {
  const clean = challenges.sanitise({
    chaosOn: true,
    bests: { 1: { ms: 1234.4, parts: 4 }, 2: { ms: -1, parts: 'x' }, 3: null },
    survived: { virus: true, heat: 'yes' },
    album: { YFP: true, GFP: true, Nope: true },
    drops: { 'level:1': 'YFP', bad: 3 },
  });
  assert.equal(clean.chaosOn, true);
  assert.deepEqual({ ...clean.bests }, { 1: { ms: 1234, parts: 4 } });
  assert.deepEqual({ ...clean.survived }, { virus: true });
  assert.deepEqual({ ...clean.album }, { YFP: true });
  assert.deepEqual({ ...clean.drops }, { 'level:1': 'YFP' });
  assert.equal(challenges.sanitise(null).chaosOn, false);
  assert.equal(challenges.sanitise('junk').v, 1);
});

test('the seeded random source repeats', () => {
  const a = challenges.seeded(42);
  const b = challenges.seeded(42);
  for (let i = 0; i < 5; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});
