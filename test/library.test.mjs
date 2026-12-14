/*
 * The library plate: which blocks can be varied, what plate that makes, and whether
 * the screen actually picks the dish a biologist would pick.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const library = require('../js/library.js');
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');

const OWNED = ['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0015', 'B0010',
  'GFP', 'RFP', 'pLac', 'LacI', 'LVA', 'AAV'];
const BRIGHT = ['J23119', 'B0034', 'GFP', 'B0015'];

test('only the knobs can be varied, never the genes', () => {
  const slots = library.swapsFor(BRIGHT, OWNED);
  const types = slots.map((s) => s.type).sort();
  assert.deepEqual(types, ['promoter', 'rbs', 'terminator']);
  assert.equal(slots.some((s) => s.type === 'cds'), false);
  /* The gene's own index is nowhere in the list. */
  assert.equal(slots.some((s) => s.index === 2), false);
});

test('a slot needs two choices to be a slot at all', () => {
  const slots = library.swapsFor(BRIGHT, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.deepEqual(slots, []);
});

test('alternatives come out weakest-to-loudest, as the parts list has them', () => {
  const slot = library.swapsFor(BRIGHT, OWNED).find((s) => s.type === 'rbs');
  assert.deepEqual(slot.options, ['B0034', 'B0032', 'B0031']);
});

test('a plate is every combination, the construct as it stands first', () => {
  const plate = library.combos(BRIGHT, { 0: ['J23119', 'J23106'], 1: ['B0034', 'B0032'] });
  assert.equal(plate.total, 4);
  assert.equal(plate.dishes.length, 4);
  assert.equal(plate.dishes[0].same, true);
  assert.deepEqual(plate.dishes[0].ids, BRIGHT);
  /* Every dish is a real construct of the same length, differing only in the slots. */
  for (const dish of plate.dishes) {
    assert.equal(dish.ids.length, BRIGHT.length);
    assert.equal(dish.ids[2], 'GFP');
  }
  const seen = new Set(plate.dishes.map((d) => d.ids.join(',')));
  assert.equal(seen.size, 4);
});

test('a plate holds eight dishes and says how many it left off', () => {
  const plate = library.combos(BRIGHT, {
    0: ['J23119', 'J23106', 'J23117'],
    1: ['B0034', 'B0032', 'B0031'],
  });
  assert.equal(plate.total, 9);
  assert.equal(plate.dishes.length, library.PLATE);
  assert.equal(plate.over, 1);
});

test('a dish is labelled by what is different about it, with the family stripped off', () => {
  const plate = library.combos(BRIGHT, { 1: ['B0034', 'B0031'] }, 8, 'plain');
  assert.deepEqual(plate.dishes.map((d) => d.label), ['strong', 'weak']);
  assert.equal(library.tagOf('B0032', 'plain'), 'medium');
  assert.equal(library.tagOf('B0032', 'lab'), 'B0032');
});

test('nothing marked is no plate', () => {
  assert.deepEqual(library.combos(BRIGHT, {}).dishes, []);
  assert.deepEqual(library.combos(BRIGHT, { 9: ['B0034'] }).dishes, []);
});

/* --------------------------------------------------- screening for real */

function runAll(plate, options) {
  return plate.dishes.map((dish) => Object.assign({}, dish, {
    runs: { on: engine.simulate(dish.ids, options || {}) },
  }));
}

test('brightest picks the loudest starter and the strongest landing pad', () => {
  const plate = library.combos(BRIGHT, {
    0: ['J23119', 'J23117'],
    1: ['B0034', 'B0031'],
  });
  const rows = runAll(plate).map((row) => Object.assign(row, {
    score: library.score('brightest', row.runs, 'GFP'),
  }));
  const ranked = library.rank(rows, 'brightest');
  assert.deepEqual(ranked[0].choice, { 0: 'J23119', 1: 'B0034' });
  assert.deepEqual(ranked[ranked.length - 1].choice, { 0: 'J23117', 1: 'B0031' });
  assert.equal(ranked[0].best, true);
  assert.match(ranked[0].score.text, /AU$/);
  /* And the plate really is spread out, not eight dishes of the same thing. */
  assert.ok(ranked[0].score.value > ranked[ranked.length - 1].score.value * 5);
});

test('leanest that works throws out the dishes that are too dark', () => {
  const plate = library.combos(BRIGHT, { 0: ['J23119', 'J23117'] });
  const rows = runAll(plate).map((row) => Object.assign(row, {
    score: library.score('lean', row.runs, 'GFP'),
  }));
  const ranked = library.rank(rows, 'lean');
  /* The weak starter is the leanest of all, and is thrown out for being dark. */
  const weak = ranked.find((r) => r.choice[0] === 'J23117');
  assert.equal(weak.score.ok, false);
  assert.equal(weak.score.text, 'too dark');
  assert.equal(ranked[0].choice[0], 'J23119');
});

test('biggest switch reads the pair of runs, and a dish with nothing to switch is unranked', () => {
  const switched = ['pLac', 'B0034', 'GFP', 'B0015'];
  const plate = library.combos(switched, { 1: ['B0034', 'B0031'] });
  const rows = plate.dishes.map((dish) => {
    const runs = {
      on: engine.simulate(dish.ids, { chemicals: { IPTG: 1 } }),
      off: engine.simulate(dish.ids, {}),
    };
    return Object.assign({}, dish, { runs: runs, score: library.score('switch', runs, 'GFP') });
  });
  const ranked = library.rank(rows, 'switch');
  assert.equal(ranked[0].score.ok, true);
  assert.match(ranked[0].score.text, /^×/);
  assert.ok(ranked[0].score.value > 1);

  const dark = library.score('switch', { on: engine.simulate(['B0034', 'GFP'], {}), off: null }, 'GFP');
  assert.equal(dark.ok, false);
});

test('quickest will not time a dish that never got going', () => {
  const nothing = library.score('quickest', { on: engine.simulate(['J23117', 'B0031', 'GFP', 'B0015'], {}) }, 'RFP');
  assert.equal(nothing.ok, false);
  assert.equal(nothing.text, 'never got going');
});

test('unrankable dishes keep their own order at the back of the plate', () => {
  const rows = [
    { n: 0, score: { value: 0, ok: false } },
    { n: 1, score: { value: 5, ok: true } },
    { n: 2, score: { value: 0, ok: false } },
    { n: 3, score: { value: 9, ok: true } },
  ];
  const ranked = library.rank(rows, 'brightest');
  assert.deepEqual(ranked.map((r) => r.n), [3, 1, 0, 2]);
  assert.equal(ranked[0].place, 1);
});

test('the summary says what the plate found in a line', () => {
  const rows = library.rank([
    { n: 0, score: { value: 100, text: '100 AU', ok: true } },
    { n: 1, score: { value: 400, text: '400 AU', ok: true } },
  ], 'brightest');
  const line = library.summary(rows, 'brightest');
  assert.match(line, /400 AU/);
  assert.match(line, /×4/);
  assert.ok(line.split(/\s+/).length <= 12, line);
  assert.equal(library.summary([{ n: 0, score: { ok: false } }], 'brightest'),
    'Nothing on the plate worked.');
});

test('every measure is named, blurbed and says whether it needs a second run', () => {
  for (const measure of library.MEASURES) {
    assert.ok(measure.name.length);
    assert.ok(measure.blurb.length);
    assert.equal(typeof measure.off, 'boolean');
    assert.ok(measure.better === 'high' || measure.better === 'low');
    assert.equal(library.measureById(measure.id), measure);
  }
  assert.equal(library.MEASURES.filter((m) => m.off).length, 1);
});

test('the module is pure: no window, no document, no storage', () => {
  const src = require('node:fs').readFileSync(new URL('../js/library.js', import.meta.url), 'utf8');
  for (const word of ['document', 'window', 'localStorage']) {
    assert.equal(src.includes(word), false, 'library.js must not mention ' + word);
  }
  assert.ok(parts.PARTS.length > 0);
});

test('a starter is only swapped for one that listens for the same thing', () => {
  const owned = OWNED.concat(['pTet', 'pBAD']);
  const always = library.swapsFor(BRIGHT, owned).find((s) => s.type === 'promoter');
  for (const id of always.options) {
    assert.equal(parts.getPart(id).regulation.kind, 'constitutive', id);
  }
  /* And a switch stays a switch of the same kind: never an always-on, never pTet. */
  const switched = library.swapsFor(['pLac', 'B0034', 'GFP', 'B0015'], owned)
    .find((s) => s.type === 'promoter');
  assert.equal(switched, undefined, 'one switch of a kind is not a library');
});
