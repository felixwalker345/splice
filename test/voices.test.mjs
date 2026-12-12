/*
 * Thirteen people used to share five greetings, so the brewer and the night sister and
 * the cat all said "Hello again". These tests hold the line on that: everyone has a
 * voice of their own, nobody repeats themselves in a sitting, and no two of them say
 * the same thing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const voices = require('../js/voices.js');
const friends = require('../js/friends.js');

test('voices.js is pure: no DOM, no storage, no clock', () => {
  const src = readFileSync(new URL('../js/voices.js', import.meta.url), 'utf8');
  for (const banned of ['document.', 'window.', 'localStorage', 'Math.random', 'Date.now']) {
    assert.ok(!src.includes(banned), 'voices.js must not use ' + banned);
  }
});

test('everybody in the cast has a voice of their own', () => {
  const cast = friends.characters().map((c) => c.id);
  for (const id of cast) {
    assert.ok(voices.voiceOf(id), id + ' has no voice written for them');
    assert.ok(voices.styleOf(id).length > 10, id + ' has no way of speaking described');
  }
  assert.equal(voices.ids().length, cast.length);
});

test('each of them has enough lines that you will not see one twice in a sitting', () => {
  for (const id of voices.ids()) {
    assert.ok(voices.firstLine(id), id + ' has no first meeting');
    for (const stage of voices.STAGES) {
      const pool = voices.voiceOf(id)[stage];
      assert.ok(pool.length >= 3, id + ' has fewer than three ' + stage + ' greetings');
      assert.equal(new Set(pool).size, pool.length, id + ' repeats a ' + stage + ' greeting');
    }
    assert.ok(voices.voiceOf(id).recall.length >= 2, id + ' has one way of remembering');
    assert.ok(voices.voiceOf(id).remarks.length >= 3, id + ' has little to say idly');
  }
});

test('no two people say the same thing', () => {
  const seen = new Map();
  for (const id of voices.ids()) {
    for (const line of voices.linesOf(id)) {
      assert.ok(line && line.trim(), id + ' has an empty line');
      const already = seen.get(line);
      assert.equal(already, undefined, 'both ' + already + ' and ' + id + ' say: ' + line);
      seen.set(line, id);
    }
  }
});

test('a pool is worked through in order before it comes round again', () => {
  const pool = voices.voiceOf('priya').warm;
  const run = [0, 1, 2, 3].map((n) => voices.greeting('priya', 'warm', n));
  assert.deepEqual(run.slice(0, 3), pool.slice(0, 3));
  assert.equal(run[3], pool[0], 'it should come back round, not run dry');
});

test('a recall line puts the shared fact in their own words', () => {
  const line = voices.recall('morag', 'the sugar alarm', 0);
  assert.ok(/[Tt]he sugar alarm/.test(line), line);
  assert.match(line, /^[A-Z"']/, 'a line that opens on the fact should be capitalised');
  assert.ok(!line.includes('%s'));
  assert.notEqual(voices.recall('agnes', 'the sugar alarm', 0), line, 'two people, one phrasing');
});

test('an unknown id is quiet rather than broken', () => {
  assert.equal(voices.voiceOf('nobody'), null);
  assert.equal(voices.greeting('nobody', 'warm', 0), '');
  assert.equal(voices.remark('nobody', 0), '');
  assert.equal(voices.recall('nobody', 'a thing', 0), '');
  assert.deepEqual(voices.linesOf('nobody'), []);
});

test('speaking to somebody uses their voice and spends the line', () => {
  let record = friends.sanitise(null);
  const first = friends.speak(record, 'rab');
  assert.equal(first.line, voices.firstLine('rab'), 'a first meeting is their own');

  record = friends.note(record, 'rab', friends.WORTH.contract, 'the four o\'clock loaf');
  const hello = friends.greetingFor(record, 'rab');
  assert.ok(voices.voiceOf('rab').met.includes(hello), 'the greeting is one of hers');

  const spent = friends.greeted(record, 'rab');
  assert.notEqual(friends.greetingFor(spent, 'rab'), hello, 'the same line came round again');
});

test('once you are warm they bring up what you last did together', () => {
  let record = friends.sanitise(null);
  for (let i = 0; i < 2; i += 1) {
    record = friends.note(record, 'morag', friends.WORTH.contract, 'the sugar alarm');
  }
  assert.equal(friends.levelOf(record, 'morag').id, 'warm');
  const line = friends.greetingFor(record, 'morag');
  assert.ok(
    /the sugar alarm|The sugar alarm/.test(line),
    'a warm greeting should remember: ' + line
  );
});

test('the cast carries its way of speaking, for anything that draws them', () => {
  const pellet = friends.characterById('pellet');
  assert.ok(pellet.style.includes('cat'));
  assert.ok(friends.remarkFor(friends.sanitise(null), 'pellet').length > 10);
});
