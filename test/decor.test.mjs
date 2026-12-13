import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const W = require('../js/world.js');
const D = require('../js/decor.js');
const coins = require('../js/coins.js');
const ART = readFileSync(new URL('../js/world-art.js', import.meta.url), 'utf8');

const main = W.ROOMS.main;

test('decor is pure: no window or document', () => {
  const src = readFileSync(new URL('../js/decor.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(src, /\bwindow\b|\bdocument\b/);
});

test('every shop decoration can be placed, and has art', () => {
  for (const item of coins.itemsOfKind('decoration')) {
    assert.ok(D.ITEMS[item.id], item.id + ' has no place in decor.js');
    assert.ok(ART.includes('"' + D.ITEMS[item.id].art + '"'), item.id + ' has no sprite');
  }
  for (const r of D.ROOMS) assert.ok(W.ROOMS[r], r);
});

test('a plant goes on clear floor and stands in the way', () => {
  const r = D.place(main, null, 'plant-cactus', 4, 9);
  assert.equal(r.ok, true, r.why);
  const props = D.propsFor(r.record, 'main');
  assert.equal(props.length, 1);
  assert.deepEqual(props[0].solid, [4, 9, 1, 1]);
  assert.equal(D.at(r.record, main, 4, 9), 'plant-cactus');
  assert.equal(D.propsFor(r.record, 'hall').length, 0);
});

test('not on walls, other things, or the door', () => {
  assert.equal(D.check(main, null, 'mug', 4, 2).ok, false);           // the back wall
  assert.equal(D.check(main, null, 'mug', 10, 7).ok, false);          // the bench
  assert.equal(D.check(main, null, 'mug', 8, 12).ok, false);          // the doorway
  assert.equal(D.check(main, null, 'mug', 0, 8).ok, false);           // the side wall
});

test('wall pieces hang on bare wall, not windows or other frames', () => {
  assert.equal(D.check(main, null, 'poster-cell', 9, 1).ok, true);   // bare wall
  assert.equal(D.check(main, null, 'poster-cell', 3, 1).ok, false);   // a window
  assert.equal(D.check(main, null, 'poster-cell', 5, 1).ok, false);   // the map
  assert.equal(D.check(main, null, 'poster-cell', 9, 8).ok, false);   // the floor
  assert.equal(D.check(main, null, 'poster-cell', 11, 1).ok, false);  // the whiteboard
  assert.equal(D.check(main, null, 'lamp-neon', 9, 1).ok, true);
});

test('the rug lies on floor but not over another rug', () => {
  assert.equal(D.check(main, null, 'rug', 3, 6).ok, true);
  assert.equal(D.check(main, null, 'rug', 9, 9).ok, false);
});

test('a piece that would wall off something you use is refused, and so is the way in', () => {
  // the radio (16, 8) is reached from below or its left (the glow-off screen is above it)
  let r = D.place(main, null, 'plant-spider', 16, 9);
  assert.equal(r.ok, true, r.why);
  r = D.place(main, r.record, 'plant-cactus', 13, 8);
  assert.equal(r.ok, true, r.why);
  const shut = D.check(main, r.record, 'mug', 15, 8);
  assert.equal(shut.ok, false);
  assert.equal(shut.why, 'That would block the way');
  assert.equal(D.check(main, null, 'mug', 9, 11).why, 'That is where you walk in');
});

test('a stool does not block, so it may stand anywhere free', () => {
  const r = D.place(main, null, 'stool', 14, 8);
  assert.equal(r.ok, true, r.why);
  assert.equal(D.propsFor(r.record, 'main')[0].solid, null);
});

test('moving a piece ignores its own old place; remove puts it back in the pocket', () => {
  let r = D.place(main, null, 'mug', 4, 10);
  r = D.place(main, r.record, 'mug', 4, 11);
  assert.equal(r.ok, true);
  assert.deepEqual(D.where(r.record, 'mug'), { room: 'main', x: 4, y: 11 });
  assert.deepEqual(D.pocket(r.record, { mug: true, rug: true }), ['rug']);
  const back = D.remove(r.record, 'mug');
  assert.deepEqual(D.pocket(back, { mug: true, rug: true }), ['mug', 'rug']);
  assert.notEqual(back, r.record);
});

test('only the lab and rank rooms can be decorated', () => {
  assert.equal(D.check(W.ROOMS.hall, null, 'mug', 4, 6).ok, false);
  assert.equal(D.check(W.ROOMS.campus, null, 'mug', 4, 6).ok, false);
});

test('sanitise drops junk, and lamps can be switched', () => {
  const rec = D.sanitise({ placed: { mug: { room: 'main', x: '4', y: 11 }, nope: { room: 'main', x: 1, y: 1 }, rug: { room: 'moon', x: 1, y: 1 } } });
  assert.deepEqual(rec.placed, { mug: { room: 'main', x: 4, y: 11 } });
  assert.equal(D.propOf('lamp-desk', { x: 4, y: 12 }).use, 'lamp');
  assert.equal(D.propOf('lamp-neon', { x: 4, y: 1 }).wall, true);
});

/* ---- moving the room's own furniture ---- */

test('the lab bench can move to clear floor, and the move is kept', () => {
  const room = W.ROOMS.main;
  const bench = room.props.find((p) => p.id === 'bench');
  assert.ok(D.movable(room, bench));
  const r = D.move(room, D.sanitise(null), 'bench', bench.x, bench.y + 2);
  assert.ok(r.ok, r.why);
  const moved = D.layout(r.record, 'main', room.props).find((p) => p.id === 'bench');
  assert.equal(moved.y, bench.y + 2);
  assert.equal(moved.solid[1], bench.solid[1] + 2);
  const scope = D.layout(r.record, 'main', room.props).find((p) => p.id === 'scope');
  assert.equal(scope.y, room.props.find((p) => p.id === 'scope').y + 2, 'the microscope goes with the bench');
});

test('furniture cannot block the door, sit on the wall, or leave anything out of reach', () => {
  const room = W.ROOMS.main;
  const exit = room.exits[0];
  const bench = room.props.find((p) => p.id === 'bench');
  const dy = bench.solid[1] - bench.y;
  assert.equal(D.checkMove(room, null, 'bench', exit.x, exit.y - dy).ok, false);
  assert.equal(D.checkMove(room, null, 'bench', bench.x, 0).ok, false);
  assert.equal(D.checkMove(room, null, 'frames', 3, 6).ok, false, 'wall pieces cannot come down to the floor');
});

test('the corridor is not yours to rearrange', () => {
  const hall = W.ROOMS.hall;
  assert.equal(D.movable(hall, hall.props.find((p) => p.id === 'bin')), false);
});

test('the rug, the stools and the wall pieces move too', () => {
  const room = W.ROOMS.main;
  const rug = room.props.find((p) => p.id === 'rug');
  const stool = room.props.find((p) => p.id === 'stool');
  const map = room.props.find((p) => p.id === 'map');
  assert.ok(D.checkMove(room, null, 'rug', rug.x - 1, rug.y).ok, D.checkMove(room, null, 'rug', rug.x - 1, rug.y).why);
  assert.ok(D.checkMove(room, null, 'stool', stool.x + 1, stool.y + 1).ok);
  const clock = room.props.find((p) => p.id === 'clock');
  assert.ok(D.checkMove(room, null, 'clock', clock.x + 1, clock.y).ok, 'a wall piece slides along the wall');
  assert.equal(D.checkMove(room, null, 'map', map.x, map.y + 4).ok, false, 'wall pieces stay on the wall');
});

test('room design: a click never leaves you stuck holding something (Felix: "i cant move anything")', () => {
  const rec = D.sanitise(null);
  const bench = main.props.find((p) => p.id === 'bench');
  const tv = main.props.find((p) => p.id === 'tv');
  // empty-handed, a click on furniture lifts it
  assert.equal(D.clickDoes(null, false, 'prop:bench'), 'lift');
  assert.equal(D.clickDoes(null, false, null), 'nothing');
  // a bought decoration in hand that will not fit on the bench: the click lifts the bench instead
  assert.equal(D.check(main, rec, 'mug', bench.solid[0], bench.solid[1]).ok, false);
  assert.equal(D.clickDoes('mug', false, 'prop:bench'), 'lift');
  // the bench held over a refused spot (the tv): the click takes the tv instead
  assert.equal(D.checkMove(main, rec, 'bench', tv.x, tv.y).ok, false);
  assert.equal(D.clickDoes('prop:bench', false, 'prop:tv'), 'lift');
  // over bare floor that refuses it, the piece stays in hand with the reason shown
  assert.equal(D.clickDoes('prop:bench', false, null), 'refuse');
  assert.equal(D.clickDoes('prop:bench', false, 'prop:bench'), 'refuse');
  // where it fits, it goes down
  assert.equal(D.clickDoes('prop:bench', true, 'prop:bench'), 'drop');
  assert.equal(D.clickDoes('mug', true, null), 'drop');
});
