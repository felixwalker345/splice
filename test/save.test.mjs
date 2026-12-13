/*
 * Tests for the progress save (js/save.js). Run with:  node --test
 *
 * The save is pure: a payload goes in, the game's state comes out. What matters is
 * that every older payload still loads, a broken one changes nothing, and a round trip
 * gives back what went in.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import save from '../js/save.js';
import lessons from '../js/lessons.js';
import achievements from '../js/achievements.js';
import parts from '../js/parts.js';

function freshState() {
  return {
    lessonId: 1, xp: 0, naming: 'plain', objectivesMet: {}, stars: {}, badges: {},
    stats: achievements.newStats(), failedRuns: 0, runs: [], seenPages: {},
    construct: [], sandboxConstruct: [], campaignConstruct: null, screen: 'map',
  };
}

function ctxFor(state) {
  return {
    lessons, achievements, getPart: parts.getPart,
    applyLesson: function (id) { state.lessonId = id; },
    unlocked: function () { return new Set(lessons.unlockedThrough(state.lessonId)); },
    lessonPassed: function (id) {
      const lesson = lessons.lessonById(id);
      return !!lesson && lesson.objectives.every(function (o) { return state.objectivesMet[id + ':' + o.id]; });
    },
    inSandbox: function () { return state.lessonId === lessons.SANDBOX.id; },
  };
}

function memoryStorage(seed) {
  const map = new Map(Object.entries(seed || {}));
  return {
    getItem: function (k) { return map.has(k) ? map.get(k) : null; },
    setItem: function (k, v) { map.set(k, String(v)); },
  };
}

test('broken or missing saves leave the defaults alone', () => {
  for (const raw of [null, '', 'not json', '42', 'null']) {
    const state = freshState();
    const before = JSON.stringify(state);
    assert.equal(save.load(memoryStorage(raw === null ? {} : { [save.STORAGE_KEY]: raw }), state, ctxFor(state)), false);
    assert.equal(JSON.stringify(state), before);
  }
  const throwing = { getItem: function () { throw new Error('blocked'); } };
  assert.equal(save.load(throwing, freshState(), ctxFor(freshState())), false);
});

test('a round trip gives back the same progress', () => {
  const state = freshState();
  state.lessonId = 3; state.xp = 120; state.stars = { 1: 3, 2: 2 };
  state.objectivesMet = { '1:glow': true }; state.badges = { first: true };
  state.construct = ['J23119', 'B0034', 'GFP', 'B0015'];
  state.screen = 'build';
  const storage = memoryStorage();
  save.store(storage, state, { sandbox: false, custom: false });
  const back = freshState();
  assert.equal(save.load(storage, back, ctxFor(back)), true);
  for (const key of ['lessonId', 'xp', 'stars', 'objectivesMet', 'badges', 'construct', 'screen']) {
    assert.deepEqual(back[key], state[key], key);
  }
});

test('a payload 2 save with no stars earns one star per passed lesson', () => {
  const first = lessons.LESSONS[0];
  const objectives = {};
  for (const o of first.objectives) objectives[first.id + ':' + o.id] = true;
  const state = freshState();
  save.restore({ v: 2, lessonId: first.id, objectives }, state, ctxFor(state));
  assert.equal(state.stars[first.id], 1);
});

test('stars are capped, bad values dropped, and unknown parts filtered out', () => {
  const state = freshState();
  save.restore({
    stars: { 1: 99, 2: -1, 3: 'x' }, xp: -5,
    construct: ['GFP', 'no-such-part', 7], runs: [{ bad: true }],
  }, state, ctxFor(state));
  assert.deepEqual(state.stars, { 1: lessons.STARS_PER_LESSON });
  assert.equal(state.xp, 0);
  assert.ok(!state.construct.includes('no-such-part'));
  assert.deepEqual(state.runs, []);
});

test('the campaign construct is what gets saved while in the sandbox', () => {
  const state = freshState();
  state.construct = ['GFP']; state.campaignConstruct = ['B0034'];
  const data = save.snapshot(state, { sandbox: true, custom: false });
  assert.deepEqual(data.construct, ['B0034']);
  assert.deepEqual(data.sandbox, ['GFP']);
  assert.equal(data.v, save.VERSION);
});
