/*
 * Tests for the rooms a rank opens, and the promotion scenes that hand them over.
 * Run with:  node --test
 *
 * What matters here: the rooms line up with the rank ladder and nothing is left
 * without a drawing, a line or a reason to walk in; what a room is worth only ever
 * grows; the scene plays once, on the run that crosses the line, and never again; and
 * the extra slots a room earns are honoured by the shelf and the cassette drawer.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';


import rooms from '../js/rooms.js';
import ranks from '../js/ranks.js';
import shelf from '../js/shelf.js';
import editor from '../js/editor.js';
import lab from '../js/lab.js';

/* ------------------------------------------------------------- the rooms */

test('every rank above the first opens one room, in the order of the ladder', () => {
  const opened = ranks.RANKS.filter((rank) => rank.unlocks.some((item) => item.kind === 'room')).map((rank) => rank.id);
  assert.deepEqual(rooms.ROOMS.map((room) => room.rank), opened);
  for (let i = 1; i < rooms.ROOMS.length; i++) {
    assert.ok(rooms.ROOMS[i].at > rooms.ROOMS[i - 1].at, rooms.ROOMS[i].id + ' comes later');
  }
});

test('a room says what it is, what is in it and what it is worth', () => {
  for (const room of rooms.ROOMS) {
    assert.ok(room.name && room.blurb.length > 20, room.id + ' explains itself');
    assert.ok(room.holds.length >= 2, room.id + ' has at least two things in it');
    assert.ok(Object.keys(room.perk).length > 0, room.id + ' is worth something');
    assert.equal(room.rankName, ranks.rankById(room.rank).name);
  }
});

test('every room has a drawing, and js/lab.js draws it', () => {
  for (const room of rooms.ROOMS) {
    assert.ok(room.art, room.id + ' names a drawing');
    assert.equal(typeof lab.PROPS[room.art], 'function', room.art + ' is drawn');
    const picture = lab.PROPS[room.art]();
    assert.ok(picture.w > 0 && picture.h > 0, room.art + ' draws something');
  }
  assert.equal(typeof lab.PROPS.door, 'function', 'the corridor door is drawn too');
});

test('a room is open once its rank is reached, and never shuts again', () => {
  for (const room of rooms.ROOMS) {
    const open = rooms.openRooms(room.at).map((r) => r.id);
    assert.ok(open.indexOf(room.id) !== -1, room.id + ' is open at ' + room.at);
    const short = rooms.openRooms(room.at - 1).map((r) => r.id);
    assert.equal(short.indexOf(room.id), -1, 'one XP short and the door is shut');
  }
  assert.equal(rooms.openRooms(0).length, 0, 'an undergraduate has no room of their own');
  assert.equal(rooms.openRooms(1e6).length, rooms.ROOMS.length, 'a professor has them all');
});

test('the next room says how far there is to go', () => {
  const first = rooms.ROOMS[0];
  assert.equal(rooms.nextRoom(0).room.id, first.id);
  assert.equal(rooms.nextRoom(0).toGo, first.at);
  assert.equal(rooms.nextRoom(first.at).room.id, rooms.ROOMS[1].id);
  assert.equal(rooms.nextRoom(1e6), null, 'nothing left down the corridor');
});

/* ------------------------------------------------------------- what they are worth */

test('what the rooms are worth only grows, and is nothing at all to start with', () => {
  const none = rooms.perksFor(0);
  assert.deepEqual(none, {
    keepSlots: 0, cassetteSlots: 0, lectern: false, culture: false, archive: false,
  });
  let last = none;
  for (const room of rooms.ROOMS) {
    const now = rooms.perksFor(room.at);
    assert.ok(now.keepSlots >= last.keepSlots, 'shelf slots never shrink');
    assert.ok(now.cassetteSlots >= last.cassetteSlots, 'cassette slots never shrink');
    for (const flag of ['lectern', 'culture', 'archive']) {
      assert.ok(!last[flag] || now[flag], flag + ' is never taken away');
    }
    last = now;
  }
  const all = rooms.perksFor(1e6);
  assert.ok(all.keepSlots > 0 && all.cassetteSlots > 0);
  assert.ok(all.lectern && all.culture && all.archive);
});

test('the shelf holds what the rooms have earned it, and no more', () => {
  const perks = rooms.perksFor(1e6);
  const limit = shelf.LIMIT + perks.keepSlots;
  let list = [];
  for (let i = 0; i < limit + 5; i++) {
    list = shelf.addEntry(list, shelf.createEntry({
      id: 'e' + i, name: 'Keep ' + i, construct: ['J23119', 'B0034', 'GFP', 'B0015'],
    }), limit);
  }
  assert.equal(list.length, limit, 'the earned limit is the limit');
  assert.ok(limit > shelf.LIMIT, 'and it is more than the corner bench held');

  /* With no limit passed, the bench's own forty still applies. */
  let plain = [];
  for (let i = 0; i < shelf.LIMIT + 5; i++) {
    plain = shelf.addEntry(plain, shelf.createEntry({
      id: 'p' + i, name: 'Keep ' + i, construct: ['J23119', 'B0034', 'GFP', 'B0015'],
    }));
  }
  assert.equal(plain.length, shelf.LIMIT);
  /* A shelf saved at the earned size is read back whole, whatever rank reads it. */
  assert.equal(shelf.parse(shelf.serialise(list)).length, limit);
});

test('the cold room holds what it has earned, and a saved drawer is read back whole', () => {
  const limit = editor.CASSETTE_LIMIT + rooms.perksFor(1e6).cassetteSlots;
  let list = [];
  for (let i = 0; i < limit + 5; i++) {
    list = editor.addCassette(list, editor.createCassette({
      id: 'c' + i, name: 'Cassette ' + i, parts: ['J23119', 'B0034', 'GFP', 'B0015'], at: 1000 + i,
    }), limit);
  }
  assert.equal(list.length, limit);
  assert.ok(limit > editor.CASSETTE_LIMIT);
  assert.equal(editor.readCassettes(editor.writeCassettes(list)).length, limit);

  let plain = [];
  for (let i = 0; i < editor.CASSETTE_LIMIT + 5; i++) {
    plain = editor.addCassette(plain, editor.createCassette({
      id: 'd' + i, parts: ['J23119', 'B0034', 'GFP', 'B0015'], at: 2000 + i,
    }));
  }
  assert.equal(plain.length, editor.CASSETTE_LIMIT, 'the drawer on the bench is unchanged');
});

/* ------------------------------------------------------------- the scene */

test('every room has a scene, and the professor does the talking', () => {
  for (const room of rooms.ROOMS) {
    const scene = rooms.sceneFor(room.id);
    assert.equal(scene.who, rooms.WHO);
    assert.match(rooms.WHO, /Professor/);
    assert.ok(scene.beats.length >= 3, room.id + ' has a scene worth watching');
    for (const beat of scene.beats) assert.ok(beat.length > 20, 'a beat says something');
    assert.equal(scene.room.id, room.id);
    assert.deepEqual(rooms.sceneFor(room.rank), scene, 'a rank id finds the same scene');
  }
  assert.equal(rooms.sceneFor('nowhere'), null);
});

test('the scene plays on the run that crosses the line, and only then', () => {
  const first = rooms.ROOMS[0];
  assert.equal(rooms.promotionFor(0, first.at - 1), null, 'one short is not a promotion');
  const crossed = rooms.promotionFor(first.at - 10, first.at);
  assert.equal(crossed.room.id, first.id);
  assert.equal(rooms.promotionFor(first.at, first.at + 50), null, 'no second scene');
  /* A run that jumps two ranks plays the scene for the one it landed on. */
  const second = rooms.ROOMS[1];
  assert.equal(rooms.promotionFor(0, second.at).room.id, second.id);
  assert.equal(rooms.promotionFor(1e6, 1e6), null, 'the professor is promoted no further');
});

test('a room can be looked up, by its own id and by the rank that opens it', () => {
  assert.equal(rooms.roomById('cold-room').rank, 'postdoc');
  assert.equal(rooms.roomOfRank('postdoc').id, 'cold-room');
  assert.equal(rooms.roomById('broom-cupboard'), null);
  assert.equal(rooms.roomOfRank('undergrad'), null);
});

test('rooms touches neither window nor document', () => {
  const source = readSource('../js/rooms.js');
  assert.equal(/\bwindow\b/.test(source), false, 'no window');
  assert.equal(/\bdocument\b/.test(source), false, 'no document');
});

function readSource(relative) {
  const url = new URL(relative, import.meta.url);
  const text = fs.readFileSync(url, 'utf8');
  /*
   * Comments and the rooms' own prose mention windows and doors; the code must not
   * touch the browser's. Strip both, then look.
   */
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
}
