/*
 * Field trips: six real places off campus, each with a problem that can be solved with
 * the bench they lend you, by the time the bus will take you there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const trips = require('../js/trips.js');
const parts = require('../js/parts.js');
const lessons = require('../js/lessons.js');
const engine = require('../js/engine.js');
const words = require('../js/words.js');

test('every place is solved by an answer built from its own bench', () => {
  for (const trip of trips.TRIPS) {
    const verdict = trips.judge(trip, trip.answer);
    const missed = verdict.rows.filter((r) => !r.met).map((r) => r.id);
    assert.equal(verdict.solved, true, trip.id + ' is unsolved by its own answer: ' + missed.join(', '));
    for (const id of trip.answer) {
      assert.ok(trip.bench.indexOf(id) !== -1, trip.id + ' needs ' + id + ', which is not on its bench');
    }
    assert.equal(engine.validate(trip.answer, {}).errors.length, 0, trip.id + "'s answer has errors");
  }
});

test('a place asks for nothing the player has not been given by then', () => {
  const grantedBy = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const id of lesson.unlocks || []) if (!grantedBy.has(id)) grantedBy.set(id, lesson.id);
  }
  for (const trip of trips.TRIPS) {
    for (const id of trip.bench) {
      const at = grantedBy.get(id);
      assert.ok(at !== undefined, trip.id + ': no lesson grants ' + id);
      assert.ok(at <= trip.after, trip.id + ' opens after ' + trip.after + ' levels but needs ' + id + ' from level ' + at);
    }
    for (const id of trip.chemicals || []) {
      assert.ok(parts.INDUCERS[id], trip.id + ' names a chemical that does not exist: ' + id);
    }
  }
});

test('a glowing do-nothing strain solves none of them', () => {
  for (const trip of trips.TRIPS) {
    assert.equal(trips.judge(trip, ['J23119', 'B0034', 'GFP', 'B0015']).solved, false, trip.id);
  }
});

test('each place keeps its own mechanic: no two answers are the same', () => {
  const seen = new Set();
  for (const trip of trips.TRIPS) {
    const key = trip.answer.join(',');
    assert.equal(seen.has(key), false, trip.id + ' repeats another place');
    seen.add(key);
  }
});

test('the bus opens them one at a time, and says where it goes next', () => {
  assert.deepEqual(trips.openTrips(0), []);
  assert.equal(trips.nextTrip(0).id, trips.TRIPS[0].id);
  const afters = trips.TRIPS.map((t) => t.after);
  assert.deepEqual(afters.slice().sort((a, b) => a - b), afters, 'places open in order');
  assert.equal(trips.openTrips(99).length, trips.TRIPS.length);
  assert.equal(trips.nextTrip(99), null);
});

test('every place has somebody, a postcard and something for the shelf', () => {
  const ids = new Set();
  for (const trip of trips.TRIPS) {
    assert.ok(trip.person && trip.person.name && trip.person.role, trip.id);
    assert.ok(trip.greeting && trip.postcard && trip.travel, trip.id);
    assert.ok(trip.souvenir && trip.souvenir.name, trip.id);
    assert.equal(ids.has(trip.souvenir.id), false, 'two places give ' + trip.souvenir.id);
    ids.add(trip.souvenir.id);
  }
});

test('what the board shows stays inside the word budget', () => {
  for (const trip of trips.TRIPS) {
    assert.ok(words.count(trip.place) <= words.LIMIT, trip.id + ': ' + trip.place);
    assert.ok(words.count(trip.title) <= words.LIMIT, trip.id + ': ' + trip.title);
    for (const goal of trip.goals) {
      assert.ok(words.count(goal.text) <= words.LIMIT, trip.id + ': ' + goal.text);
    }
  }
});

test('the record only keeps places that exist, and counts the souvenirs', () => {
  const kept = trips.sanitise({ done: { spring: { blocks: 4 }, nowhere: { blocks: 2 }, marsh: 'no' } });
  assert.deepEqual(Object.keys(kept.done), ['spring']);
  assert.equal(trips.doneCount(kept), 1);
  assert.equal(trips.souvenirs(kept).length, 1);
  assert.equal(trips.souvenirs(kept)[0].from, 'Cairn Geyser');
  assert.deepEqual(Object.keys(trips.sanitise(null).done), []);
  assert.deepEqual(trips.sanitise({ done: { spring: { blocks: -3 } } }).done.spring, { blocks: null });
});

test('the level the bench plays names the trip and nothing is seeded', () => {
  for (const trip of trips.TRIPS) {
    const level = trips.levelFor(trip);
    assert.equal(level.trip, trip.id);
    assert.equal(level.id, 'trip-' + trip.id);
    assert.deepEqual(level.seed, []);
    assert.equal(level.objectives.length, trip.goals.length);
    assert.equal(level.hints.length, 0);
  }
});

test('the bus stop opens the board, and the player record is saved with the player', () => {
  const world = require('../js/world.js');
  const stop = world.ROOMS.campus.props.find((p) => p.id === 'busstop');
  assert.equal(stop.use, 'trips');
  const profiles = readFileSync(new URL('../js/profiles.js', import.meta.url), 'utf8');
  assert.ok(profiles.includes("'splice.trips.v1'"));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('js/trips.js') && html.includes('js/trips-ui.js'));
  assert.ok(html.includes('css/trips.css'));
});
