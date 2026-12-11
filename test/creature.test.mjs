/*
 * Tests for creatures and the petri dish model. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import creatureModule from '../js/creature.js';
import engineModule from '../js/engine.js';
import partsModule from '../js/parts.js';

const creature = creatureModule;
const engine = engineModule;
const { CONSTANTS } = partsModule;

const here = dirname(fileURLToPath(import.meta.url));

const GLOW = ['J23119', 'B0034', 'GFP', 'B0015'];
const RED = ['J23119', 'B0034', 'RFP', 'B0015'];
const BOTH = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
const SWITCHED = ['pLac', 'B0034', 'GFP', 'B0015'];
const SELF_BLOCK = ['J23119', 'B0034', 'LacI', 'B0015', 'J23106', 'B0034', 'GFP', 'B0015'];

function run(ids, chemicals) {
  return engine.simulate(ids, { chemicals: chemicals || {} });
}

/* ------------------------------------------------------------ separation */

test('the creature model touches no browser globals and leans only on the model', () => {
  const raw = readFileSync(join(here, '..', 'js', 'creature.js'), 'utf8');
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false);
  assert.equal(/\bwindow\b/.test(source), false);
  const requires = source.match(/require\((['"])(.*?)\1\)/g) || [];
  assert.deepEqual(requires, ["require('./parts.js')", "require('./engine.js')"]);
});

/* ------------------------------------------------------------- creatures */

test('a strong green circuit grows a bright green creature', () => {
  const c = creature.describe(run(GLOW), GLOW);
  assert.equal(c.colour, 'green');
  assert.ok(c.glow > 0.99, 'glow ' + c.glow);
  assert.equal(c.freckles, 0);
  assert.equal(c.tails, 1);
  assert.match(c.lines[0], /^Glows green, at 93\d AU\.$/);
});

test('describe takes a whole run or only its final levels, and agrees', () => {
  const r = run(GLOW);
  assert.deepEqual(creature.describe(r, GLOW), creature.describe(r.final, GLOW));
});

test('red glows red, and red with green glows amber', () => {
  assert.equal(creature.describe(run(RED), RED).colour, 'red');
  const both = creature.describe(run(BOTH), BOTH);
  assert.equal(both.colour, 'amber');
  assert.equal(both.tails, 2);
});

test('a switch with no IPTG stays dark, and IPTG lights it', () => {
  const dark = creature.describe(run(SWITCHED), SWITCHED);
  assert.equal(dark.colour, 'none');
  assert.match(dark.lines[0], /^Stays dark/);
  const lit = creature.describe(run(SWITCHED, { IPTG: 1.0 }), SWITCHED);
  assert.equal(lit.colour, 'green');
});

test('a circuit that makes its own blocker wears freckles', () => {
  const c = creature.describe(run(SELF_BLOCK), SELF_BLOCK);
  const made = c.levels.LacI;
  assert.equal(c.freckles, Math.min(creature.MAX_FRECKLES, Math.floor(made / creature.FRECKLE_AU)));
  assert.ok(c.freckles > 0);
  assert.match(c.name, /^Freckled /);
});

test('swimming slows as the load climbs', () => {
  const light = creature.describe(run(['J23117', 'B0031', 'GFP', 'B0015']), ['J23117', 'B0031', 'GFP', 'B0015']);
  const heavy = creature.describe(run(BOTH), BOTH);
  assert.ok(light.swim > heavy.swim);
  assert.equal(light.swim, 1 - light.load / CONSTANTS.burdenLimit);
  assert.match(light.name, /Darter$/);
  assert.equal(heavy.swim, 0);
  assert.match(heavy.name, /Drifter$/);
});

test('the same circuit always grows the same creature, and it survives JSON', () => {
  const a = creature.describe(run(GLOW), GLOW);
  const b = creature.describe(run(GLOW), GLOW);
  assert.deepEqual(a, b);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
});

test('a construct feels only the chemicals its switches answer to', () => {
  assert.deepEqual(creature.chemicalsFor(GLOW), []);
  assert.deepEqual(creature.chemicalsFor(SWITCHED), ['IPTG']);
  assert.deepEqual(creature.chemicalsFor(['pBAD', 'pTet', 'pLac']), ['IPTG', 'aTc', 'arabinose']);
});

/* ---------------------------------------------------------------- the dish */

test('the dish doubling time is the one the dilution rate assumes', () => {
  assert.ok(Math.abs(creature.DOUBLING - 30.0) < 0.01);
});

test('a drop spreads out but keeps its total amount', () => {
  const drop = [{ chemical: 'IPTG', x: 0, y: 0, time: 0, peak: 1 }];
  const total = function (time) {
    let sum = 0;
    for (let x = -60; x <= 60; x += 1) {
      for (let y = -60; y <= 60; y += 1) {
        sum += creature.concentrationAt(drop, {}, x, y, time).IPTG || 0;
      }
    }
    return sum;
  };
  const early = total(0);
  const later = total(20);
  assert.ok(Math.abs(later - early) / early < 0.02, early + ' vs ' + later);
  const centreEarly = creature.concentrationAt(drop, {}, 0, 0, 0).IPTG;
  const centreLater = creature.concentrationAt(drop, {}, 0, 0, 20).IPTG;
  assert.equal(centreEarly, 1);
  assert.ok(centreLater < centreEarly);
});

test('chemical levels on the dish never pass the slider maximum', () => {
  const drops = [
    { chemical: 'IPTG', x: 0, y: 0, time: 0, peak: 2 },
    { chemical: 'IPTG', x: 0, y: 0, time: 0, peak: 2 },
  ];
  assert.equal(creature.concentrationAt(drops, { IPTG: 1 }, 0, 0, 0).IPTG, 2);
});

test('a colony grows from one cell, doubling about every 30 minutes', () => {
  const colony = creature.createColony(['J23117', 'B0031', 'GFP', 'B0015']);
  assert.equal(colony.cells.length, 1);
  for (let t = 0; t < 120; t += 1) creature.stepColony(colony, 1);
  /* About four doublings, slowed a touch by the load: 8 to 16 cells. */
  assert.ok(colony.cells.length >= 8 && colony.cells.length <= 20, String(colony.cells.length));
  for (const c of colony.cells) {
    assert.ok(Math.hypot(c.x, c.y) <= creature.DISH.radius);
  }
});

test('a colony stops at the most cells the dish shows', () => {
  const colony = creature.createColony(GLOW);
  for (let t = 0; t < 600; t += 5) creature.stepColony(colony, 5);
  assert.equal(colony.cells.length, creature.DISH.maxCells);
});

test('a heavy load grows more slowly', () => {
  const light = creature.createColony(['J23117', 'B0031', 'GFP', 'B0015']);
  const heavy = creature.createColony(BOTH);
  for (let t = 0; t < 150; t += 1) {
    creature.stepColony(light, 1);
    creature.stepColony(heavy, 1);
  }
  assert.ok(heavy.cells.length < light.cells.length);
});

test('cells head for the level the model predicts', () => {
  const colony = creature.createColony(GLOW);
  for (let t = 0; t < 400; t += 2) creature.stepColony(colony, 2);
  const steady = engine.simulate(GLOW, { dt: 1 }).final.GFP;
  let sum = 0;
  for (const c of colony.cells) sum += c.levels.GFP / c.noise;
  const mean = sum / colony.cells.length;
  assert.ok(Math.abs(mean - steady) / steady < 0.05, mean + ' vs ' + steady);
  assert.equal(creature.litCount(colony) > colony.cells.length / 2, true);
});

test('a drop of IPTG lights the cells near it first', () => {
  const colony = creature.createColony(SWITCHED);
  for (let t = 0; t < 240; t += 4) creature.stepColony(colony, 4);
  assert.equal(creature.litCount(colony), 0);
  const edge = colony.cells.reduce(function (a, b) { return a.x > b.x ? a : b; });
  creature.drip(colony, 'IPTG', edge.x, edge.y);
  for (let t = 0; t < 60; t += 2) creature.stepColony(colony, 2);
  const near = colony.cells.filter(function (c) { return Math.hypot(c.x - edge.x, c.y - edge.y) < 5; });
  const far = colony.cells.filter(function (c) { return Math.hypot(c.x - edge.x, c.y - edge.y) > 15; });
  const mean = function (list) {
    return list.reduce(function (s, c) { return s + (c.levels.GFP || 0); }, 0) / list.length;
  };
  assert.ok(near.length && far.length);
  assert.ok(mean(near) > 3 * mean(far), mean(near) + ' vs ' + mean(far));
});

test('the same construct grows the same colony', () => {
  const a = creature.createColony(GLOW);
  const b = creature.createColony(GLOW);
  for (let t = 0; t < 100; t += 2) {
    creature.stepColony(a, 2);
    creature.stepColony(b, 2);
  }
  assert.deepEqual(
    a.cells.map(function (c) { return [c.x, c.y]; }),
    b.cells.map(function (c) { return [c.x, c.y]; })
  );
});

/* ------------------------------------------------------ yellow and cyan */

const YELLOW = ['J23119', 'B0034', 'YFP', 'B0015'];
const CYAN = ['J23119', 'B0034', 'CFP', 'B0015'];
const CYAN_GREEN = ['J23119', 'B0034', 'CFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];

test('the rare yellow and cyan reporters show their own colours', () => {
  const y = creature.describe(run(YELLOW), YELLOW);
  assert.equal(y.colour, 'yellow');
  assert.deepEqual(y.colours, ['yellow']);
  assert.match(y.lines[0], /^Glows yellow, at /);
  assert.match(y.name, /^(Lemon|Buttercup|Primrose|Sunny) /);
  const c = creature.describe(run(CYAN), CYAN);
  assert.equal(c.colour, 'cyan');
  assert.match(c.lines[0], /^Glows cyan, at /);
});

test('a blend other than green with red is worn as stripes', () => {
  const c = creature.describe(run(CYAN_GREEN), CYAN_GREEN);
  assert.equal(c.colour, 'mixed');
  assert.deepEqual([...c.colours].sort(), ['cyan', 'green']);
  assert.match(c.lines[0], /^Glows in stripes of (cyan and green|green and cyan), at /);
  /* Green with red stays amber, as before. */
  assert.equal(creature.describe(run(BOTH), BOTH).colour, 'amber');
});

test('every reporter in the parts library maps to a colour of light', () => {
  for (const p of partsModule.PARTS) {
    if (p.type === 'cds' && p.reporter) assert.ok(creature.LIGHTS.includes(p.colour), p.id);
  }
});

/* ------------------------------------------------------------ the bestiary */

test('there are 42 creature types, each with a hint and a unique id', () => {
  assert.equal(creature.TYPES.length, 42);
  assert.equal(new Set(creature.TYPES.map(function (t) { return t.id; })).size, 42);
  for (const t of creature.TYPES) assert.match(t.hint, /\.$/);
});

test('every creature falls into one of the types', () => {
  const ids = new Set(creature.TYPES.map(function (t) { return t.id; }));
  for (const construct of [GLOW, RED, BOTH, SWITCHED, SELF_BLOCK, YELLOW, CYAN, CYAN_GREEN]) {
    const id = creature.typeOf(creature.describe(run(construct), construct));
    assert.ok(ids.has(id), id);
  }
  assert.equal(creature.typeOf(creature.describe(run(GLOW), GLOW)), 'green-plain-paddler');
});

test('the bestiary keeps the first of each type and counts the rest', () => {
  const first = creature.describe(run(GLOW), GLOW);
  let step = creature.record({}, first, '2026-12-11');
  assert.equal(step.isNew, true);
  const book = step.book;
  step = creature.record(book, creature.describe(run(GLOW), GLOW), '2026-12-12');
  assert.equal(step.isNew, false);
  assert.equal(step.book[step.type].count, 2);
  assert.equal(step.book[step.type].first, '2026-12-11');
  /* The book passed in is left alone. */
  assert.equal(book[step.type].count, 1);
  step = creature.record(step.book, creature.describe(run(CYAN), CYAN));
  assert.deepEqual(creature.progress(step.book), { found: 2, total: 42 });
  assert.deepEqual(JSON.parse(JSON.stringify(step.book)), step.book);
});
