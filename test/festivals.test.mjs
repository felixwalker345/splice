import { test } from 'node:test';
import assert from 'node:assert/strict';
import F from '../js/festivals.js';
import seasons from '../js/seasons.js';
import voices from '../js/voices.js';
import profiles from '../js/profiles.js';

test('every festival has a keeper, a place and lines', () => {
  for (const f of seasons.FESTIVALS) {
    assert.ok(F.WHERE[f.id], f.id);
    assert.ok(F.KEEPER_LINES[f.id] && F.KEEPER_LINES[f.id].hello && F.KEEPER_LINES[f.id].again, f.id);
    assert.ok(F.FESTIVAL_TALK[f.id].eve && F.FESTIVAL_TALK[f.id].day, f.id);
  }
});

test('questions have three answers and the right one moves about', () => {
  const places = new Set();
  for (let y = 0; y < 6; y++) {
    for (const q of F.openDayQuestions(y).concat(F.conferenceQuestions(y))) {
      assert.equal(q.answers.length, 3);
      assert.equal(new Set(q.answers).size, 3);
      places.add(q.right);
    }
    assert.equal(F.openDayQuestions(y).length, 3);
    assert.equal(F.conferenceQuestions(y).length, 2);
  }
  assert.equal(places.size, 3);
  // the right answer is the bank's first, wherever it lands
  const q = F.openDayQuestions(1)[0];
  assert.ok(F.VISITOR_QUESTIONS.some((b) => b.q === q.q && b.a[0] === q.answers[q.right]));
});

test('a new year asks different questions', () => {
  assert.notDeepEqual(F.openDayQuestions(0).map((q) => q.q), F.openDayQuestions(1).map((q) => q.q));
});

test('pay is small and bounded', () => {
  assert.equal(F.openDayPay(0), 0);
  assert.equal(F.openDayPay(3), 20);
  assert.equal(F.openDayPay(99), 20);
  assert.equal(F.conferencePay(2), 30);
  assert.equal(F.livingLightPay([]), 10);
  assert.equal(F.livingLightPay(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']), 28);
  assert.equal(F.ribbonFor(0).id, 'commended');
  assert.equal(F.ribbonFor(F.fairScore(10, 3)).id, 'gold');
  assert.equal(F.ribbonFor(F.fairScore(4, 0)).id, 'bronze');
  // a whole year of festivals is worth less than one chapter's coins (645, docs/economy.md)
  assert.ok(F.openDayPay(3) + F.conferencePay(2) + F.livingLightPay(Array(6)) + F.RIBBONS[0].coins < 645 / 4);
});

test('lantern colours come from the bestiary, in a fixed order, without none or mixed', () => {
  const book = { 'cyan-plain-darter': {}, 'green-freckled-drifter': {}, 'none-plain-darter': {}, 'mixed-plain-darter': {}, 'green-plain-darter': {} };
  assert.deepEqual(F.glowingColours(book), ['green', 'cyan']);
  assert.deepEqual(F.glowingColours(null), []);
});

test('each festival pays once a year', () => {
  let r = F.sanitise(null);
  const a = F.join(r, 'open-day', 0, 20);
  assert.ok(a.ok);
  const b = F.join(a.record, 'open-day', 0, 20);
  assert.equal(b.ok, false);
  assert.ok(F.join(a.record, 'open-day', 1, 20).ok);
  assert.ok(F.joined(a.record, 'open-day', 0));
});

test('remarks are heard once, and old years are forgotten', () => {
  let r = F.hear(null, 'season-winter-ode', 0);
  assert.ok(F.heardIt(r, 'season-winter-ode', 0));
  assert.ok(!F.heardIt(r, 'season-winter-ode', 1));
  r = F.hear(r, 'season-autumn-ode', 1);
  assert.ok(!F.heardIt(r, 'season-winter-ode', 0));
});

test('everyone with a voice has a line for every season, and festival talk comes first', () => {
  assert.ok(voices.ids().length >= 13);
  for (const id of voices.ids()) {
    for (const s of seasons.SEASON_IDS) assert.ok(F.SEASON_LINES[id] && F.SEASON_LINES[id][s], id + ' ' + s);
  }
  assert.match(F.remark('ode', 'winter', 'living-light', null).line, /Bex/);
  assert.match(F.remark('ode', 'winter', null, 'living-light').line, /midwinter/);
  assert.equal(F.remark('nobody', 'winter', null, null), null);
});

test('the festivals record travels with the player', () => {
  assert.ok(profiles.PLAYER_KEYS.includes(F.STORAGE_KEY));
  assert.deepEqual(F.sanitise({ done: { 'x:1': 3, bad: 1 }, lantern: 'pink' }), { done: { 'x:1': 3 }, heard: {}, lantern: null });
});
