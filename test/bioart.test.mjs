/*
 * Splice: the bio-art dish. These tests care about one thing above all: that the
 * circuit a strain carries changes where the light lands, rather than the painting.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import bioart from '../js/bioart.js';
import parts from '../js/parts.js';
import lessons from '../js/lessons.js';

/* A filled block in the middle of the dish, painted with one strain. */
function blockDish(programme, colour) {
  const dish = bioart.blank();
  const ink = bioart.addInk(dish, colour || 'green', programme);
  const mid = Math.floor(dish.w / 2);
  for (let y = mid - 4; y <= mid + 4; y++) {
    for (let x = mid - 4; x <= mid + 4; x++) bioart.paint(dish, x, y, ink, 0);
  }
  return dish;
}

function at(field, x, y) {
  return field.light[y * field.w + x];
}

test('a blank dish grows nothing and is worth nothing', () => {
  const dish = bioart.blank();
  const field = bioart.grow(dish, 2);
  assert.equal(field.light.every((v) => v === 0), true);
  assert.equal(bioart.score(dish, field), 0);
});

test('the dish is round: paint does not reach the corners', () => {
  const dish = bioart.blank();
  const ink = bioart.addInk(dish, 'green', 'plain');
  bioart.paint(dish, 0, 0, ink, 2);
  assert.equal(bioart.painted(dish), 0);
  assert.equal(bioart.inDish(dish, 0, 0), false);
  assert.equal(bioart.inDish(dish, 14, 14), true);
});

test('a plain strain lights where it was painted', () => {
  const dish = blockDish('plain');
  const field = bioart.grow(dish, 1);
  const mid = Math.floor(dish.w / 2);
  assert.ok(at(field, mid, mid) > 0.8, 'the middle of the block glows');
  assert.ok(at(field, mid + 9, mid) < 0.2, 'well clear of it stays dark');
});

test('an edge strain lights the border and leaves the middle dark', () => {
  const dish = blockDish('edge');
  const field = bioart.grow(dish, 1);
  const mid = Math.floor(dish.w / 2);
  const middle = at(field, mid, mid);
  let border = 0;
  for (let x = mid - 7; x <= mid + 7; x++) border = Math.max(border, at(field, x, mid));
  assert.ok(border > 0.4, 'the border glows, got ' + border);
  assert.ok(middle < border / 2, 'the middle is darker than the border');
});

test('a bullseye strain lights a ring away from the paint', () => {
  const dish = blockDish('bullseye');
  const field = bioart.grow(dish, 2);
  const mid = Math.floor(dish.w / 2);
  const middle = at(field, mid, mid);
  let ring = 0, ringAt = 0;
  for (let d = 1; d < 12; d++) {
    const v = at(field, mid + d, mid);
    if (v > ring) { ring = v; ringAt = d; }
  }
  assert.ok(ring > 0.4, 'a ring appears, got ' + ring);
  assert.ok(ringAt >= 4, 'the ring sits off the paint, at ' + ringAt);
  assert.ok(middle < 0.2, 'the senders themselves stay dark');
});

test('a stripes strain breaks the light up rather than filling it', () => {
  const dish = blockDish('stripes');
  const field = bioart.grow(dish, 2);
  const plain = bioart.describe(blockDish('plain'), bioart.grow(blockDish('plain'), 2));
  const striped = bioart.describe(dish, field);
  assert.ok(striped.lit > 0.01, 'something glows');
  assert.ok(striped.detail > plain.detail, 'stripes carry more detail than a solid block');
});

test('a rings strain lays down bands, and another night moves them', () => {
  const dish = blockDish('rings');
  const one = bioart.grow(dish, 1);
  const two = bioart.grow(dish, 2);
  const mid = Math.floor(dish.w / 2);
  const row = (f) => { const out = []; for (let x = mid - 8; x <= mid + 8; x++) out.push(at(f, x, mid) > 0.3 ? 1 : 0); return out.join(''); };
  assert.ok(/10*1/.test(row(two)), 'more than one band across the dish: ' + row(two));
  assert.notEqual(row(one), row(two), 'a second night changes the bands');
});

test('two strains share a dish, each keeping its own colour', () => {
  const dish = bioart.blank();
  const green = bioart.addInk(dish, 'green', 'plain');
  const red = bioart.addInk(dish, 'red', 'plain');
  assert.equal(green, 1);
  assert.equal(red, 2);
  bioart.paint(dish, 10, 14, green, 2);
  bioart.paint(dish, 18, 14, red, 2);
  const field = bioart.grow(dish, 1);
  assert.equal(bioart.inkOf(dish, field.ink[14 * dish.w + 10]).colour, 'green');
  assert.equal(bioart.inkOf(dish, field.ink[14 * dish.w + 18]).colour, 'red');
  const seen = bioart.describe(dish, field).colours.slice().sort();
  assert.deepEqual(seen, ['green', 'red']);
});

test('a dish survives the round trip through a save file', () => {
  const dish = blockDish('edge', 'cyan');
  const text = bioart.encode(dish);
  const back = bioart.decode(text, dish.inks, 2);
  assert.deepEqual(back.cells, dish.cells);
  assert.deepEqual(back.inks, dish.inks);
  assert.equal(back.nights, 2);
  assert.ok(text.length < 400, 'the encoding is short, got ' + text.length);
});

test('junk in the save file comes back as an empty dish', () => {
  const back = bioart.decode('nonsense', 'nope', 99);
  assert.equal(bioart.painted(back), 0);
  assert.deepEqual(back.inks, []);
  const record = bioart.sanitise({ hung: 'no', pending: 7, made: -3 });
  assert.deepEqual(record, { pending: null, hung: [], made: 0, paid: {} });
});

test('a dish develops over two nights and then hangs on the wall', () => {
  const dish = blockDish('edge');
  let record = bioart.sanitise(null);
  const put = bioart.incubate(record, dish, 4);
  assert.equal(put.ok, true);
  record = put.record;
  assert.equal(bioart.incubate(record, dish, 4).ok, false, 'one incubator, one dish');

  const first = bioart.night(record);
  assert.equal(first.done, null);
  assert.ok(first.growing, 'it is still coming on');
  const second = bioart.night(first.record);
  assert.ok(second.done, 'the second morning develops it');
  record = second.record;
  assert.equal(record.pending, null);
  assert.equal(record.hung.length, 1);
  assert.equal(record.hung[0].name, 'Outline in green');
  assert.ok(record.hung[0].coins > 0);
  assert.equal(record.made, 1);
  assert.ok(bioart.dishFrom(record, record.hung[0].id), 'the wall can redraw it');
});

test('the wall holds the last eight pictures', () => {
  let record = bioart.sanitise(null);
  for (let i = 0; i < bioart.MAX_HUNG + 3; i++) {
    record = bioart.incubate(record, blockDish('plain'), i + 1).record;
    record = bioart.night(record).record;
    record = bioart.night(record).record;
  }
  assert.equal(record.hung.length, bioart.MAX_HUNG);
  assert.equal(record.made, bioart.MAX_HUNG + 3);
});

test('a picture can be given away once', () => {
  let record = bioart.sanitise(null);
  record = bioart.incubate(record, blockDish('plain'), 1).record;
  record = bioart.night(bioart.night(record).record).record;
  const id = record.hung[0].id;
  const gift = bioart.giftTo(record, id, 'priya');
  assert.equal(gift.ok, true);
  assert.equal(gift.record.hung[0].gifted, 'priya');
  assert.equal(bioart.giftTo(gift.record, id, 'morag').ok, false);
  assert.equal(bioart.giftTo(gift.record, 'nope', 'morag').ok, false);
});

test('a colour is only on the easel once its reporter is granted', () => {
  assert.deepEqual(bioart.availableColours(lessons.unlockedThrough(1)), ['green']);
  const late = bioart.availableColours(lessons.unlockedThrough(34));
  assert.deepEqual(late, ['green', 'red', 'blue'], 'the lessons grant three of them');
  const collected = bioart.availableColours(lessons.unlockedThrough(34).concat(['YFP', 'CFP']));
  assert.deepEqual(collected.slice().sort(), bioart.COLOURS.slice().sort(), 'the album brings the rest');
  for (const id of Object.values(bioart.COLOUR_PARTS)) assert.ok(parts.getPart(id), id + ' is a real reporter');
});

test('a pattern is only on the shelf once its parts are granted', () => {
  assert.deepEqual(bioart.available([]).map((p) => p.id), ['plain']);
  const late = bioart.available(lessons.unlockedThrough(34)).map((p) => p.id);
  assert.deepEqual(late, bioart.PROGRAMMES.map((p) => p.id), 'every pattern by the end');
  const mid = bioart.available(lessons.unlockedThrough(15)).map((p) => p.id);
  assert.ok(mid.includes('edge'), 'the quorum lesson opens the edge detector');
});

test('every pattern names real parts and cites where it came from', () => {
  for (const programme of bioart.PROGRAMMES) {
    assert.ok(programme.source, programme.id + ' says where it came from');
    assert.ok(programme.line.split(/\s+/).length <= 12, programme.id + ' keeps inside the word budget');
    for (const id of programme.needs) {
      assert.ok(parts.getPart(id), programme.id + ' needs a real part: ' + id);
    }
  }
});

test('detail and colour pay better than a flat block', () => {
  const flat = blockDish('plain');
  const fancy = blockDish('stripes');
  assert.ok(bioart.score(fancy, bioart.grow(fancy, 2)) > bioart.score(flat, bioart.grow(flat, 2)));
});

test('somebody asks for a picture, the same one all day', () => {
  const people = [{ id: 'priya', name: 'Priya' }, { id: 'morag', name: 'Morag' }];
  const owned = lessons.unlockedThrough(34);
  const ask = bioart.commissionFor(4, people, owned);
  assert.deepEqual(ask, bioart.commissionFor(4, people, owned), 'it does not change under you');
  assert.ok(people.some((p) => p.id === ask.who), 'somebody you know asks');
  assert.ok(bioart.availableColours(owned).includes(ask.colour), 'in a colour you can make');
  assert.ok(bioart.available(owned).some((p) => p.id === ask.programme), 'a pattern you can build');
  assert.ok(ask.coins >= 40);
  assert.notDeepEqual(bioart.commissionFor(5, people, owned), ask, 'a new one in the morning');
  assert.equal(bioart.commissionFor(4, [], owned), null, 'nobody you know, nobody asking');
  assert.equal(bioart.commissionFor(4, people, []), null, 'nothing you can paint, nobody asking');
});

test('the picture they asked for pays, and only once', () => {
  const ask = { id: 'ask-9', who: 'priya', name: 'Priya', colour: 'green', programme: 'edge', coins: 120 };
  let record = bioart.sanitise(null);
  record = bioart.incubate(record, blockDish('edge', 'green'), 9).record;
  record = bioart.night(bioart.night(record).record).record;
  record = bioart.incubate(record, blockDish('plain', 'green'), 9).record;
  record = bioart.night(bioart.night(record).record).record;
  const [right, wrong] = record.hung;
  assert.equal(bioart.answers(right, ask), true);
  assert.equal(bioart.answers(wrong, ask), false, 'the right colour is not enough');

  const toSomeoneElse = bioart.giftTo(record, right.id, 'morag', ask);
  assert.equal(toSomeoneElse.paid, 0, 'it has to go to the one who asked');

  const paid = bioart.giftTo(record, right.id, 'priya', ask);
  assert.equal(paid.paid, ask.coins);
  const again = bioart.giftTo(paid.record, wrong.id, 'priya', ask);
  assert.equal(again.paid, 0, 'one payment per request');
});
