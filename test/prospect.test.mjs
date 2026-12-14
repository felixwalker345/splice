/*
 * Tests for bioprospecting: js/prospect.js, and the places on the campus it swabs.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import prospect from '../js/prospect.js';
import parts from '../js/parts.js';
import world from '../js/world.js';
import days from '../js/days.js';
import friends from '../js/friends.js';
import labbook from '../js/labbook.js';

const fresh = () => prospect.sanitise(null);
const roll = (v) => () => v;

/* ---------------------------------------------------------------- the data */

test('every wild part is carried by exactly one strain, and every strain is findable', () => {
  const wild = parts.PARTS.filter((p) => p.wild).map((p) => p.id);
  const carried = [];
  for (const strain of prospect.STRAINS) for (const id of strain.parts) carried.push(id);
  assert.deepEqual(carried.slice().sort(), wild.slice().sort(), 'the drawer and the ground agree');
  assert.equal(new Set(carried).size, carried.length, 'no part comes from two strains');
  for (const strain of prospect.STRAINS) {
    const spots = prospect.SPOTS.filter((s) => s.pool.some((e) => e[0] === strain.id));
    assert.ok(spots.length >= 1, strain.id + ' grows nowhere');
    for (const id of strain.parts) {
      assert.equal(parts.getPart(id).found, strain.id, id + ' names the strain that carries it');
    }
  }
});

test('every wild chemical arrives with the strain whose sensor needs it', () => {
  const wild = Object.keys(parts.INDUCERS).filter((id) => parts.INDUCERS[id].wild);
  const carried = [];
  for (const strain of prospect.STRAINS) for (const id of strain.chemicals) carried.push(id);
  assert.deepEqual(carried.slice().sort(), wild.slice().sort());
});

test('every spot is a real place in the walkable world, and says what it is', () => {
  for (const spot of prospect.SPOTS) {
    const room = world.ROOMS[spot.room];
    assert.ok(room, spot.id + ' names no room');
    const row = room.tiles[spot.y];
    assert.ok(row && row[spot.x] !== undefined, spot.id + ' is off the edge of ' + spot.room);
    assert.ok(spot.name && spot.verb && spot.line, spot.id + ' has nothing to say');
    assert.ok(spot.verb.split(' ').length <= 6, spot.verb + ' is too long for a prompt');
    assert.ok(spot.pool.length >= 2, spot.id + ' always gives the same thing');
  }
});

test('nothing can be swabbed out of thin air: a spot can only give what lives there', () => {
  for (const spot of prospect.SPOTS) {
    for (const entry of spot.pool) {
      assert.ok(prospect.strainById(entry[0]), spot.id + ' names an unknown strain');
      assert.ok(entry[1] > 0, spot.id + ' has a weightless entry');
    }
  }
});

test('swabbing costs a little of the day', () => {
  assert.equal(days.costOf(prospect.ACTION), 1);
});

/* --------------------------------------------------------------- the loop */

test('a swab streaks a plate, and what grew was decided when you swabbed', () => {
  const step = prospect.swab(fresh(), 'river-mud', 3, roll(0.01));
  assert.equal(step.ok, true);
  assert.equal(step.record.plates.length, 1);
  assert.equal(step.record.plates[0].day, 3);
  assert.ok(prospect.strainById(step.record.plates[0].strain), 'the plate knows what is on it');
});

test('one swab a day a spot, so the campus is not stripped in an afternoon', () => {
  const first = prospect.swab(fresh(), 'grit-bin', 2, roll(0.5));
  assert.equal(prospect.refusal(first.record, 'grit-bin', 2), 'done');
  assert.equal(prospect.canSwab(first.record, 'grit-bin', 3), true, 'tomorrow is another day');
  assert.equal(prospect.canSwab(first.record, 'river-mud', 2), true, 'other spots are untouched');
});

test('a spot that wants the dark is refused by daylight', () => {
  const spot = prospect.SPOTS.find((s) => s.night);
  assert.ok(spot, 'there is somewhere worth going at night');
  assert.equal(prospect.refusal(fresh(), spot.id, 1, { night: false }), 'day');
  assert.equal(prospect.refusal(fresh(), spot.id, 1, { night: true }), null);
});

test('the incubator holds only so many plates', () => {
  let rec = fresh();
  const spots = prospect.SPOTS.slice(0, prospect.PLATES);
  for (const spot of spots) rec = prospect.swab(rec, spot.id, 1, roll(0.5), { night: true }).record;
  assert.equal(rec.plates.length, prospect.PLATES);
  const over = prospect.SPOTS[prospect.PLATES];
  assert.equal(prospect.refusal(rec, over.id, 1, { night: true }), 'full');
});

test('plates grow overnight and not before', () => {
  const streaked = prospect.swab(fresh(), 'allotment-soil', 4, roll(0.01)).record;
  const sameDay = prospect.grow(streaked, 4);
  assert.deepEqual(sameDay.grown, [], 'nothing grows while you watch it');
  assert.equal(sameDay.record.plates.length, 1);
  const morning = prospect.grow(streaked, 5);
  assert.equal(morning.grown.length, 1);
  assert.equal(morning.record.plates.length, 0, 'the plate is read and cleared');
  assert.equal(morning.grown[0].isNew, true);
  assert.ok(morning.grown[0].coins > 0);
});

test('a strain pays and hands over its part once; after that it is a repeat', () => {
  let rec = prospect.swab(fresh(), 'boathouse-timbers', 1, roll(0.01)).record;
  const first = prospect.grow(rec, 2);
  const strain = prospect.strainById(first.grown[0].strain);
  assert.deepEqual(first.grown[0].parts, strain.parts.slice());
  assert.equal(first.grown[0].coins, strain.coins);
  rec = prospect.swab(first.record, 'boathouse-timbers', 2, roll(0.01)).record;
  const again = prospect.grow(rec, 3);
  assert.equal(again.grown[0].strain, strain.id);
  assert.equal(again.grown[0].isNew, false);
  assert.deepEqual(again.grown[0].parts, [], 'you already have the part');
  assert.ok(again.grown[0].coins < strain.coins && again.grown[0].coins >= 0);
  assert.equal(prospect.sanitise(again.record).found[strain.id], 2, 'the notes count both');
});

test('the bench is handed every part and chemical on the shelf, and nothing else', () => {
  const rec = prospect.grow(prospect.swab(fresh(), 'old-pump', 1, roll(0.01)).record, 2).record;
  assert.deepEqual(prospect.partsFound(rec), ['ArsR', 'pArs']);
  assert.deepEqual(prospect.chemicalsFound(rec), ['arsenite']);
  assert.deepEqual(prospect.partsFound(fresh()), [], 'an empty shelf hands over nothing');
});

test('a loaded die lands on the weight it is pointed at', () => {
  const pool = [['a', 1], ['b', 3]];
  assert.equal(prospect.draw(pool, roll(0.1)), 'a');
  assert.equal(prospect.draw(pool, roll(0.9)), 'b');
});

/* -------------------------------------------------------------- tip-offs */

test('a tip-off can name the best place for anything still missing', () => {
  const left = prospect.missing(fresh());
  assert.equal(left.length, prospect.carriers().length, 'at the start it is all still out there');
  for (const strain of left) {
    const spot = prospect.bestSpotFor(strain.id);
    assert.ok(spot, strain.id + ' has nowhere worth being sent');
    assert.ok(spot.pool.some((e) => e[0] === strain.id));
  }
});

test('every tip-off comes from somebody real and names somewhere real', () => {
  const cast = new Set(friends.characters().map((c) => c.id));
  for (const id of Object.keys(prospect.TIPS)) {
    assert.ok(cast.has(id), id + ' is nobody on this campus');
    const tip = prospect.TIPS[id];
    assert.ok(prospect.spotById(tip.spot), id + ' points at no spot');
    for (const strain of prospect.STRAINS) {
      const latin = (strain.latin || '').split(' ')[0];
      if (latin) assert.equal(tip.line.includes(latin), false, id + ' names an organism; a tip names a place');
    }
  }
});

test('a tip-off goes quiet once you have had the good out of that place', () => {
  const tip = prospect.tipFrom(fresh(), 'agnes');
  assert.ok(tip && tip.spot.id === 'glow-stones');
  /* Culture everything that place can give you, and she has nothing left to say. */
  let rec = fresh();
  for (const entry of tip.spot.pool) {
    const strain = prospect.strainById(entry[0]);
    if (strain.parts.length) rec.found[strain.id] = 1;
  }
  assert.equal(prospect.tipFrom(rec, 'agnes'), null);
  assert.equal(prospect.tipFrom(fresh(), 'ode'), null, 'not everybody knows a spot');
});

test('the lab book explains why anybody goes outside', () => {
  const page = labbook.getPage('bioprospecting');
  assert.ok(page, 'there is a page on it');
  assert.equal(page.section, 'cell');
  assert.ok(page.body.join(' ').length > 400);
});

test('a rubbish save cannot invent a plate, a find or a part', () => {
  const rec = prospect.sanitise({
    v: 1, found: { fischeri: 3, nonesuch: 9 }, swabbed: { nowhere: 4, 'grit-bin': 2 },
    plates: [{ spot: 'nowhere', strain: 'fischeri', day: 1 }, { spot: 'grit-bin', strain: 'nonesuch', day: 2 }],
  });
  assert.deepEqual(Object.keys(rec.found), ['fischeri']);
  assert.deepEqual(Object.keys(rec.swabbed), ['grit-bin']);
  assert.deepEqual(rec.plates, []);
  assert.deepEqual(prospect.partsFound(rec), ['luxCDABE']);
});
