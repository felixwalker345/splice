/* The companion cell (js/companion.js): born from a glowing run, built from your circuits. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../js/companion.js');
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const creature = require('../js/creature.js');
const words = require('../js/words.js');

const glowing = { creature: { colour: 'green', colours: ['green'], freckles: 0, alive: true }, construct: ['pLac', 'B0034', 'GFP', 'B0015'], series: {}, passed: false };

test('a dark run hatches nothing; a glowing one hatches a named cell', () => {
  const dark = C.feed(null, { creature: { colour: 'none' }, construct: [] });
  assert.equal(C.hatched(dark.rec), false);
  const res = C.feed(null, glowing);
  assert.ok(res.hatched);
  assert.ok(C.NAMES.includes(res.rec.name));
  assert.equal(res.rec.colour, 'green');
  assert.deepEqual(res.keepsakes, ['born']);
});

test('the senses it learns are the switches in the construct', () => {
  const run = Object.assign({}, glowing, { construct: ['pCold', 'B0034', 'GFP', 'B0015'], part: parts.getPart });
  const res = C.feed(null, run);
  assert.equal(res.rec.senses.cold, 'up');
  assert.ok(res.keepsakes.includes('cold'));
  const sun = C.feed(res.rec, Object.assign({}, run, { construct: ['pDawn', 'B0034', 'GFP'] }));
  assert.deepEqual(sun.learnt, ['light']);
  assert.equal(sun.rec.senses.cold, 'up', 'keeps what it learnt before');
});

test('a cold-sensing cell shines in the cold room and dims in the incubator room', () => {
  const rec = C.feed(null, Object.assign({}, glowing, { construct: ['pCold'], part: parts.getPart })).rec;
  const cold = C.sense(rec, { room: 'cold-room', hour: 12 });
  const warm = C.sense(rec, { room: 'culture-room', hour: 12 });
  assert.ok(cold.glow > 0.9 && warm.glow < 0.3, cold.glow + ' ' + warm.glow);
  assert.equal(cold.mood, 'chilly');
  assert.ok(cold.shiver);
});

test('a light-sensing cell glows by day outside and dims at night', () => {
  const rec = C.feed(null, Object.assign({}, glowing, { construct: ['pDawn'], part: parts.getPart })).rec;
  assert.ok(C.sense(rec, { room: 'campus', outdoor: true, night: 0, hour: 12 }).glow > 0.9);
  assert.ok(C.sense(rec, { room: 'campus', outdoor: true, night: 1, hour: 1 }).glow < 0.3);
});

test('a ringing circuit gives it a clock', () => {
  const ring = [];
  for (let i = 0; i < 200; i++) ring.push(20 + 15 * Math.sin(i / 8));
  assert.ok(C.swings(ring) >= 2);
  assert.equal(C.swings([1, 2, 3, 4, 5]), 0);
  const res = C.feed(null, Object.assign({}, glowing, { series: { GFP: ring } }));
  assert.ok(res.rec.clock);
});

test('meals grow it through the stages, with a keepsake at each', () => {
  let rec = C.feed(null, glowing).rec;
  const grew = [];
  for (let i = 0; i < 40; i++) { const r = C.feed(rec, Object.assign({}, glowing, { passed: true })); rec = r.rec; if (r.grew) grew.push(r.grew); }
  assert.deepEqual(grew, ['rod', 'pair', 'colony']);
  assert.equal(C.stageOf(rec).id, 'colony');
  assert.equal(C.toNext(rec), 0);
  for (const k of ['rod', 'pair', 'colony']) assert.ok(rec.keepsakes.includes(k));
});

test('a new room feeds it once', () => {
  const rec = C.feed(null, glowing).rec;
  const a = C.visit(rec, 'library');
  assert.ok(a.fresh);
  assert.equal(a.rec.fed, rec.fed + 1);
  assert.equal(C.visit(a.rec, 'library').fresh, false);
  assert.equal(C.visit(null, 'library').fresh, false, 'nothing to feed before it hatches');
});

test('a note nearby makes it curious; night makes it sleepy', () => {
  const rec = C.feed(null, glowing).rec;
  assert.equal(C.sense(rec, { room: 'main', near: 'note', hour: 12 }).emote, 'spark');
  assert.equal(C.sense(rec, { room: 'main', hour: 2 }).mood, 'sleepy');
  assert.equal(C.sense(rec, { room: 'hall', near: 'rival', hour: 12 }).mood, 'wary');
});

test('sanitise survives junk and keeps a good record', () => {
  assert.deepEqual(C.sanitise('nope'), C.blank());
  const rec = C.feed(null, glowing).rec;
  assert.deepEqual(C.sanitise(JSON.parse(JSON.stringify(rec))), rec);
});

test('everything it says fits the 12-word budget', () => {
  let rec = C.feed(null, Object.assign({}, glowing, { construct: ['pCold', 'pDawn', 'pHeat'], part: parts.getPart })).rec;
  rec.clock = true;
  for (const mood of ['content', 'curious', 'happy', 'wary', 'chilly', 'cosy', 'sleepy']) {
    const c = C.card(rec, { mood: mood });
    assert.ok(words.count(c.title + ' ' + c.text) <= words.LIMIT, c.title + ' ' + c.text);
  }
  const news = [{ hatched: true }, { grew: 'colony' }, ...['heat', 'cold', 'light', 'clock', 'freckles', 'motor', 'calling'].map((l) => ({ learnt: [l] }))];
  for (const n of news) { const s = C.news(rec, n); assert.ok(words.count(s.title + ' ' + s.text) <= words.LIMIT, s.text); }
});

test('a real run of the glow circuit hatches it', () => {
  const ids = ['J23119', 'B0034', 'GFP', 'B0015'];
  const run = engine.simulate(ids, {});
  const res = C.feed(null, { creature: creature.describe(run, ids), construct: ids, series: run.series, part: parts.getPart });
  assert.ok(res.hatched, 'glow circuit hatches');
});

test('renaming keeps it to 1-12 tidy letters', () => {
  const rec = C.feed(null, glowing).rec;
  assert.equal(C.rename(rec, '  Sir  Glowsalot the Third ').name, 'Sir Glowsalo');
  assert.equal(C.rename(rec, '<b>!!</b>').name, 'bb');
  assert.equal(C.rename(rec, '!!!').name, rec.name, 'nothing usable keeps the old name');
  assert.equal(C.rename(null, 'Pip').name, null, 'an unhatched cell has no name to change');
});

test('the shelf lists every keepsake, and the stage line fits the budget', () => {
  const rec = C.feed(null, glowing).rec;
  const shelf = C.shelf(rec);
  assert.equal(shelf.length, Object.keys(C.KEEPSAKES).length);
  assert.ok(shelf.find((k) => k.id === 'born').got);
  assert.equal(C.stageLine(rec), 'Cell. 5 meals to rod.');
  for (const k of shelf) assert.ok(words.count(k.name) <= 3);
});

test('on a festival night it shines whatever its switches say', () => {
  const rec = C.feed(null, Object.assign({}, glowing, { construct: ['pHeat'], part: parts.getPart })).rec;
  assert.ok(C.sense(rec, { room: 'campus', outdoor: true, night: 1, hour: 21 }).glow < 0.3);
  const lit = C.sense(rec, { room: 'campus', outdoor: true, night: 1, hour: 21, festival: 'living-light' });
  assert.equal(lit.glow, 1);
  assert.equal(lit.mood, 'festive');
});
