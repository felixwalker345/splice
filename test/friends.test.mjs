/*
 * Tests for the people who come to know you: that a friendship warms with the work,
 * that each of them tells you their story a piece at a time and never twice, that
 * gifts are handed over once, and that the cast can be placed in the walkable lab.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import friends from '../js/friends.js';
import clients from '../js/clients.js';
import contracts from '../js/contracts.js';
import parts from '../js/parts.js';

const here = dirname(fileURLToPath(import.meta.url));

/* Work together until they are at the level asked for. */
function warmTo(id, levelId, fact) {
  const want = friends.LEVELS.find((l) => l.id === levelId).at;
  let record = friends.sanitise(null);
  record = friends.note(record, id, want, fact || 'a long afternoon');
  return record;
}

test('friends.js stays out of the browser', () => {
  const src = readFileSync(join(here, '..', 'js', 'friends.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(body.includes(banned), false, 'friends.js must not touch ' + banned);
  }
});

test('everybody in the cast has a story, a place and a look', () => {
  const cast = friends.characters();
  assert.equal(cast.length, friends.everyone().length);
  const rooms = ['main', 'hall', 'campus', 'own-bench', 'cold-room', 'teaching-room',
    'culture-room', 'corner-office', 'lodge', 'library', 'chapel', 'dininghall', 'buttery', 'tower',
    'college-room', 'common-room'];
  for (const c of cast) {
    assert.ok(c.name && c.name !== c.id, c.id + ' has no name');
    assert.ok(rooms.includes(c.room), c.id + ' stands in no room: ' + c.room);
    assert.ok(c.look && c.look.accent && c.look.accent.startsWith('--'), c.id + ' has no colour');
    assert.ok(friends.storiesOf(c.id).length >= 2, c.id + ' has nothing to say');
  }
});

test('the clients are the same people here as on the board, named once', () => {
  for (const person of clients.PEOPLE) {
    assert.equal(friends.nameOf(person.id), person.name, person.id + ' is named twice, differently');
    assert.ok(friends.storiesOf(person.id).length, person.id + ' can be worked with but not known');
  }
  for (const c of contracts.CONTRACTS) {
    assert.ok(friends.storiesOf(c.who).length, c.id + "'s client cannot be befriended");
  }
});

test('a friendship warms with the work, and the level names say where it stands', () => {
  let record = friends.sanitise(null);
  assert.equal(friends.levelOf(record, 'morag').id, 'met');
  record = friends.note(record, 'morag', friends.WORTH.contract, 'the sugar alarm');
  assert.equal(friends.pointsOf(record, 'morag'), 4);
  record = friends.note(record, 'morag', friends.WORTH.contract, 'the other half of it');
  assert.equal(friends.levelOf(record, 'morag').id, 'warm');
  assert.deepEqual(friends.factsOf(record, 'morag'), ['the sugar alarm', 'the other half of it']);
});

test('nobody keeps more than a few things in mind, and not the same thing twice', () => {
  let record = friends.sanitise(null);
  for (const fact of ['one', 'two', 'three', 'four']) {
    record = friends.note(record, 'iain', 1, fact);
  }
  assert.deepEqual(friends.factsOf(record, 'iain'), ['two', 'three', 'four']);
  record = friends.note(record, 'iain', 1, 'four');
  assert.deepEqual(friends.factsOf(record, 'iain'), ['two', 'three', 'four']);
});

test('a story comes out a piece at a time, as they warm up', () => {
  assert.deepEqual(friends.storiesTold(friends.sanitise(null), 'priya'), []);
  const warm = warmTo('priya', 'warm');
  assert.equal(friends.storiesTold(warm, 'priya').length, 1);
  const close = warmTo('priya', 'close');
  assert.equal(friends.storiesTold(close, 'priya').length, 3);
});

test('what somebody says next is a gift, then a story, then a greeting that remembers', () => {
  let record = friends.note(friends.sanitise(null), 'pellet', friends.WORTH.visit * 5,
    'an afternoon on the incubator');
  const first = friends.speak(record, 'pellet');
  assert.equal(first.kind, 'gift');
  assert.equal(first.gift.id, 'bottle-cap');
  record = friends.claim(record, 'pellet', first.gift);

  const second = friends.speak(record, 'pellet');
  assert.equal(second.kind, 'story');
  record = friends.hear(record, 'pellet');

  const third = friends.speak(record, 'pellet');
  assert.equal(third.kind, 'greeting');
  assert.match(third.line, /incubator/, 'a greeting carries what you last did together');
  assert.equal(friends.speak(record, 'pellet').kind, 'greeting', 'a story is told once');
});

test('a gift is handed over once, and a part goes into the palette', () => {
  let record = warmTo('priya', 'close');
  const due = friends.giftsDue(record, 'priya');
  assert.equal(due.length, 1);
  assert.equal(due[0].kind, 'part');
  assert.ok(parts.getPart(due[0].part), 'the gift is a real part');
  record = friends.claim(record, 'priya', due[0]);
  assert.deepEqual(friends.giftsDue(record, 'priya'), []);
  assert.deepEqual(friends.partsGiven(record), ['J23113']);
});

test('keepsakes go on the shelf, and pay in nothing else', () => {
  let record = warmTo('morag', 'warm');
  const gift = friends.giftsDue(record, 'morag')[0];
  record = friends.claim(record, 'morag', gift);
  const shelf = friends.keepsakes(record);
  assert.equal(shelf.length, 1);
  assert.equal(shelf[0].who, 'morag');
  for (const id of friends.everyone()) {
    for (const g of friends.giftsOf(id)) {
      assert.ok(['part', 'keepsake'].includes(g.kind), id + ' gives something unaccounted for');
      assert.equal(g.xp, undefined, 'a friendship does not pay experience');
      assert.equal(g.coins, undefined, 'a friendship does not pay coins');
    }
  }
});

test('the roster lists the warmest first, with what is owed and what was said', () => {
  let record = friends.note(friends.sanitise(null), 'coll', 4, 'the switch');
  record = friends.note(record, 'ode', 12, 'a bout at the dish');
  const roster = friends.roster(record, { coll: 'Coll Henderson', ode: 'Professor Ode' });
  assert.deepEqual(roster.map((r) => r.id), ['ode', 'coll']);
  assert.equal(roster[0].level.id, 'friend');
  assert.equal(roster[0].due.length, 1, 'the professor is holding something');
  assert.equal(roster[1].next.id, 'warm');
  assert.equal(friends.friendCount(record), 1);
});

test('a record from somewhere else is read as far as it makes sense and no further', () => {
  const record = friends.sanitise({
    people: {
      nobody: { points: 500 },
      morag: { points: -3, facts: ['a job', 7], given: { 'first-batch': true }, heard: 2 },
    },
  });
  assert.deepEqual(Object.keys(record.people), ['morag']);
  assert.equal(record.people.morag.points, 0);
  assert.deepEqual(record.people.morag.facts, ['a job']);
  assert.equal(record.people.morag.heard, 2);
});

test('somebody you have never worked with introduces themselves, in their own voice', () => {
  const line = friends.greetingFor(friends.sanitise(null), 'morag');
  assert.match(line, /Morag Bain/, 'she should say who she is: ' + line);
  /*
   * At `met` she is still being polite and the greeting stands alone; once she has
   * warmed up she brings up what you last did together.
   */
  const warm = friends.note(friends.sanitise(null), 'morag', 8, 'the sugar alarm');
  assert.match(friends.greetingFor(warm, 'morag'), /sugar alarm/i);
});
