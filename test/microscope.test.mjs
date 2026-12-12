/*
 * Tests for the microscope minigame's model. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import microscope from '../js/microscope.js';
import engine from '../js/engine.js';

const here = dirname(fileURLToPath(import.meta.url));

const GLOW = ['J23119', 'B0034', 'GFP', 'B0015'];
const BOTH = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
const WITH_BLOCKER = ['J23119', 'B0034', 'LacI', 'B0015', 'J23106', 'B0034', 'GFP', 'B0015'];

function run(ids, chemicals) {
  return engine.simulate(ids, { chemicals: chemicals || {} });
}

/* ------------------------------------------------------------- separation */

test('the microscope model touches neither window nor document', () => {
  const source = readFileSync(join(here, '..', 'js', 'microscope.js'), 'utf8');
  const body = source.slice(source.indexOf('})(function (parts)'));
  assert.equal(/\bdocument\b/.test(body), false);
  assert.equal(/\bwindow\b/.test(body), false);
});

/* ------------------------------------------------------------ the species */

test('a protein the run barely makes is not on the slide', () => {
  const faint = microscope.speciesOn({ GFP: microscope.VISIBLE_ABOVE - 1 });
  assert.deepEqual(faint, []);
  const there = microscope.speciesOn({ GFP: microscope.VISIBLE_ABOVE + 1 });
  assert.equal(there.length, 1);
  assert.equal(there[0].protein, 'GFP');
});

test('species come brightest first, and a brighter protein gets more specks', () => {
  const species = microscope.speciesOn({ GFP: 900, RFP: 120 });
  assert.deepEqual(species.map((s) => s.protein), ['GFP', 'RFP']);
  assert.ok(species[0].count > species[1].count);
});

test('a reporter keeps its own glow; a blocker takes a stain', () => {
  const species = microscope.speciesOn({ GFP: 600, LacI: 400 });
  const green = species.find((s) => s.protein === 'GFP');
  const laci = species.find((s) => s.protein === 'LacI');
  assert.equal(green.kind, 'reporter');
  assert.equal(green.colour, 'green');
  assert.equal(green.stain, null);
  assert.equal(laci.kind, 'blocker');
  assert.ok(microscope.STAINS.includes(laci.stain));
  assert.equal(laci.shape, 'rod');
});

test('two blockers on one slide never share a stain', () => {
  const species = microscope.speciesOn({ LacI: 500, TetR: 400, cI: 300 });
  const stains = species.map((s) => s.stain);
  assert.equal(new Set(stains).size, 3);
});

/* -------------------------------------------------------------- the field */

test('a field is the same every time for the same run', () => {
  const result = run(BOTH);
  const a = microscope.field(result, { construct: BOTH, chemicals: {} });
  const b = microscope.field(result, { construct: BOTH, chemicals: {} });
  assert.deepEqual(a, b);
  assert.ok(a.seed > 0);
});

test('different constructs give different slides', () => {
  const a = microscope.field(run(GLOW), { construct: GLOW });
  const b = microscope.field(run(BOTH), { construct: BOTH });
  assert.notEqual(a.seed, b.seed);
});

test('every speck sits in the unit square, one to a grid cell', () => {
  const view = microscope.field(run(BOTH), { construct: BOTH });
  const cells = new Set();
  for (const spot of view.spots) {
    assert.ok(spot.x > 0 && spot.x < 1, 'x in range');
    assert.ok(spot.y > 0 && spot.y < 1, 'y in range');
    const key = spot.gx + ',' + spot.gy;
    assert.equal(cells.has(key), false, 'no two specks in one cell');
    cells.add(key);
  }
});

test('the slide carries clutter, which belongs to no protein', () => {
  const view = microscope.field(run(GLOW), { construct: GLOW });
  const clutter = view.spots.filter((s) => s.clutter);
  assert.equal(clutter.length, microscope.CLUTTER);
  for (const spot of clutter) assert.equal(spot.protein, null);
});

test('the speck count of a protein matches what the species list promised', () => {
  const view = microscope.field(run(WITH_BLOCKER), { construct: WITH_BLOCKER });
  for (const species of view.species) {
    assert.equal(microscope.target(view, species.protein).length, species.count);
  }
});

test('rounds ask only for proteins that are on the slide, faintest last', () => {
  const view = microscope.field(run(WITH_BLOCKER), { construct: WITH_BLOCKER });
  assert.ok(view.rounds.length > 0);
  const amounts = view.rounds.map(
    (protein) => view.species.find((s) => s.protein === protein).amount
  );
  for (const protein of view.rounds) {
    assert.ok(view.species.some((s) => s.protein === protein));
  }
  for (let i = 1; i < amounts.length; i++) {
    assert.ok(amounts[i] >= amounts[i - 1], 'the faintest protein is asked for first');
  }
});

test('a dark run is not worth putting under the microscope', () => {
  const dark = run(['pLac', 'B0034', 'GFP', 'B0015']);
  assert.equal(microscope.readable(dark), false);
  assert.equal(microscope.readable(run(GLOW)), true);
});

/* ---------------------------------------------------------------- tapping */

test('a tap is correct, wrong, or clutter', () => {
  const view = microscope.field(run(BOTH), { construct: BOTH });
  const green = microscope.target(view, 'GFP')[0];
  const red = microscope.target(view, 'RFP')[0];
  const junk = view.spots.find((s) => s.clutter);
  assert.equal(microscope.tap(green, 'GFP'), 'correct');
  assert.equal(microscope.tap(red, 'GFP'), 'wrong');
  assert.equal(microscope.tap(junk, 'GFP'), 'clutter');
  assert.equal(microscope.tap(null, 'GFP'), 'nothing');
});

/* --------------------------------------------------------------- the score */

test('a clean sweep is three stars; a wrong tap costs one of them', () => {
  assert.equal(microscope.score({ found: 10, total: 10, wrong: 0 }).stars, 3);
  assert.equal(microscope.score({ found: 10, total: 10, wrong: 1 }).stars, 2);
  assert.equal(microscope.score({ found: 7, total: 10, wrong: 0 }).stars, 1);
  assert.equal(microscope.score({ found: 4, total: 10, wrong: 0 }).stars, 0);
});

test('stabbing at every speck scores nothing', () => {
  const played = microscope.score({ found: 6, total: 6, wrong: 20 });
  assert.equal(played.accuracy, 0);
  assert.equal(played.stars, 0);
});

test('an empty slide scores nothing rather than dividing by zero', () => {
  const nothing = microscope.score({ found: 0, total: 0, wrong: 0 });
  assert.equal(nothing.accuracy, 0);
  assert.equal(nothing.stars, 0);
});

/* ------------------------------------------------------------ the wording */

test('the key and the hint say the same thing about a protein', () => {
  const view = microscope.field(run(WITH_BLOCKER), { construct: WITH_BLOCKER });
  for (const species of view.species) {
    const said = microscope.describe(view, species.protein, 'plain');
    assert.equal(said.colour, species.colour);
    assert.equal(said.shape, species.shape);
    assert.equal(said.count, species.count);
    assert.ok(said.text.includes(said.name));
    if (species.kind === 'blocker') assert.ok(said.text.includes(species.stain));
  }
});

test('names follow the naming setting', () => {
  assert.equal(microscope.nameFor('GFP', 'lab'), 'GFP');
  assert.equal(microscope.nameFor('GFP', 'plain'), 'Green glow');
});

test('describe says nothing about a protein that is not on the slide', () => {
  const view = microscope.field(run(GLOW), { construct: GLOW });
  assert.equal(microscope.describe(view, 'cI', 'plain'), null);
});
