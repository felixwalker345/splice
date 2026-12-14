/*
 * Tests for the outbreak: the phage, the four defences, and the arms race between
 * them. Run with:  node --test
 *
 * The point of most of these is that nothing is scripted. A defence works because the
 * engine, solved at the phage level in the water, really does make enough of the
 * protein; the phage's next move follows from which defence held it last night.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import phage from '../js/phage.js';
import parts from '../js/parts.js';
import engine from '../js/engine.js';

const here = dirname(fileURLToPath(import.meta.url));

/* A strain with scissors and one page of the phage's DNA. */
const crispr = (guide) => ['J23110', 'B0034', 'Cas9', 'B0015', 'J23110', guide, 'B0015'];
/* A strain that kills itself when something drills into it. */
const abort = ['pPsp', 'B0034', 'ccdB', 'B0015'];
/* A strain with the porin the phage lands on edited out. */
const porinless = (guide) => ['J23110', 'B0034', 'Cas9', 'B0015', 'J23110', guide, 'B0015'];
/* Mark your own DNA, shred everything else. */
const rm = ['J23110', 'B0034', 'ecoKI', 'B0034', 'ecoKIM', 'B0015'];
/* Something to eat: a plain glowing strain with no defence at all. */
const glow = ['J23110', 'B0034', 'GFP', 'B0015'];

const started = () => phage.sample(phage.start(null, 1));
const read = (construct, state) => phage.readDefences(construct, state || started());
const idsOf = (result) => result.defences.map((d) => d.id);
const stopped = (result, id) => {
  const found = result.defences.find((d) => d.id === id);
  return found ? found.stopped : 0;
};

/* ------------------------------------------------------------------ shape */

test('the outbreak model touches neither window nor document nor storage', () => {
  const source = readFileSync(join(here, '..', 'js', 'phage.js'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const body = source.slice(source.indexOf('})(function (engine, parts)'));
  assert.equal(/\bdocument\b/.test(body), false);
  assert.equal(/\bwindow\b/.test(body), false);
  assert.equal(/localStorage/.test(body), false);
});

test('it leans on the engine and the parts, and nothing else', () => {
  const source = readFileSync(join(here, '..', 'js', 'phage.js'), 'utf8');
  const requires = (source.match(/require\((['"])(.*?)\1\)/g) || [])
    .map((line) => line.replace(/require\((['"])|(['"])\)/g, ''));
  assert.deepEqual([...new Set(requires)].sort(), ['./engine.js', './parts.js']);
});

test('a nonsense record comes back as a clean lab', () => {
  const junk = phage.sanitise({ titre: 'lots', receptor: 'doorbell', escaped: ['nose'], night: -4 });
  assert.equal(junk.active, false);
  assert.equal(junk.titre, 0);
  assert.equal(junk.receptor, 'LamB');
  assert.deepEqual(junk.escaped, []);
  assert.equal(junk.night, 0);
});

test('the titre on the dial is the count per cell, pressed flat and read back', () => {
  for (const perCell of [0, 0.5, 3, 40, 999]) {
    const back = phage.unpressed(phage.pressed(perCell));
    assert.ok(Math.abs(back - perCell) < 0.001, perCell + ' came back as ' + back);
  }
  assert.ok(phage.pressed(1000) <= 1);
});

/* ------------------------------------------------------- the four defences */

test('every defence names what beats it and what it costs', () => {
  assert.equal(phage.DEFENCES.length, 4);
  for (const d of phage.DEFENCES) {
    assert.ok(d.how && d.cost, d.id + ' should say how it works and what it costs');
    assert.ok(d.source, d.id + ' should name the work it comes from');
    assert.ok(phage.MOVES[d.beatenBy], d.id + ' should name a phage move that beats it');
  }
});

test('the phage-shock starter really is shut in a clean flask and open in a bad one', () => {
  const clean = engine.analyticSteadyState(abort, { environment: { phage: 0 } }).final;
  const bad = engine.analyticSteadyState(abort, { environment: { phage: 0.5 } }).final;
  assert.ok(bad.CcdB > clean.CcdB * 8, 'the trigger barely moves: ' + clean.CcdB + ' to ' + bad.CcdB);
});

test('scissors and a page of the phage genome hold it; either half alone does nothing', () => {
  assert.ok(stopped(read(crispr('gCoat')), 'crispr') > 0.5);
  assert.equal(stopped(read(['J23110', 'gCoat', 'B0015']), 'crispr'), 0, 'a page with no scissors');
  assert.equal(idsOf(read(['J23110', 'B0034', 'Cas9', 'B0015'])).includes('crispr'), false);
});

test('a louder starter on the guide holds more of the phage off', () => {
  const loud = stopped(read(crispr('gCoat')), 'crispr');
  const quiet = stopped(read(['J23114', 'B0034', 'Cas9', 'B0015', 'J23114', 'gCoat', 'B0015']), 'crispr');
  assert.ok(loud > quiet * 1.5, 'loud ' + loud + ' quiet ' + quiet);
});

test('once the phage has changed that stretch, the page reads nothing', () => {
  const blind = phage.sanitise(Object.assign(started(), { escaped: ['coat'] }));
  assert.equal(stopped(phage.readDefences(crispr('gCoat'), blind), 'crispr'), 0);
  assert.ok(stopped(phage.readDefences(crispr('gTail'), blind), 'crispr') > 0.5, 'another page still reads');
});

test('an anti-CRISPR protein takes most of the scissors away', () => {
  const held = phage.sanitise(Object.assign(started(), { acr: true }));
  const with_ = stopped(phage.readDefences(crispr('gCoat'), held), 'crispr');
  const without = stopped(read(crispr('gCoat')), 'crispr');
  assert.ok(with_ < without * 0.3, 'acr barely bit: ' + without + ' to ' + with_);
});

test('editing out the porin the phage lands on stops it dead, and the next porin does not', () => {
  assert.equal(stopped(read(porinless('gLamB')), 'receptor'), 1);
  assert.equal(stopped(read(porinless('gOmpF')), 'receptor'), 0, 'it is still using LamB');
  const moved = phage.sanitise(Object.assign(started(), { receptor: 'OmpF' }));
  assert.equal(stopped(phage.readDefences(porinless('gOmpF'), moved), 'receptor'), 1);
  assert.equal(stopped(phage.readDefences(porinless('gLamB'), moved), 'receptor'), 0);
});

test('dying for the colony saves most of it, never all of it', () => {
  const share = stopped(read(abort), 'abort');
  assert.ok(share > 0, 'the trigger never armed');
  assert.ok(share <= phage.C.abortCap, 'it saved everything, which is not how it works');
});

test('a toxin on an always-on starter is called out as killing the colony anyway', () => {
  const leaky = read(['J23119', 'B0034', 'ccdB', 'B0015']);
  assert.equal(stopped(leaky, 'abort'), 0);
  assert.match(leaky.selfHarm || '', /colony/);
});

test('a nuclease with no methylase beside it is called out as cutting your own DNA', () => {
  const bare = read(['J23110', 'B0034', 'ecoKI', 'B0015']);
  assert.equal(stopped(bare, 'rm'), 0);
  assert.match(bare.selfHarm || '', /own DNA/);
  assert.ok(stopped(read(rm), 'rm') > 0.5, 'both halves together should hold');
});

test('a phage carrying its own mark walks past the nuclease', () => {
  const marked = phage.sanitise(Object.assign(started(), { methyl: true }));
  assert.equal(stopped(phage.readDefences(rm, marked), 'rm'), 0);
});

test('each defence is another door, so two together hold more than either alone', () => {
  const both = phage.protectionOf([{ stopped: 0.6 }, { stopped: 0.5 }]);
  assert.ok(Math.abs(both - 0.8) < 1e-9, both);
  assert.equal(phage.protectionOf([]), 0);
});

/* ------------------------------------------------------------- the nights */

test('an undefended lab gets worse every night, and the vessels go clear', () => {
  let state = phage.start(null, 1);
  const vessels = [{ id: 'a', kind: 'tank', construct: glow, population: 1 }];
  const first = phage.night(state, { vessels });
  assert.ok(first.report.titre > state.titre, 'the phage should be climbing');
  assert.ok(first.report.vessels[0].loss > 0.1, 'an undefended tank should lose cells');
  assert.equal(first.report.vessels[0].protection, 0);
});

test('a lab with nothing left to infect starves the phage', () => {
  const state = phage.start(null, 1);
  const bare = phage.night(state, { vessels: [] });
  assert.ok(bare.report.titre < state.titre, 'with no cells at all the titre should fall');
});

test('the phage answers the defence that held it, and only one answer a night', () => {
  const state = phage.start(null, 1);
  const vessels = [{ id: 'a', kind: 'tank', construct: porinless('gLamB'), population: 1 }];
  const first = phage.night(state, { vessels });
  assert.equal(first.report.move.id, 'host-range', 'it should go for another porin');
  assert.equal(first.record.receptor, 'OmpF');
  const second = phage.night(first.record, { vessels });
  assert.equal(second.record.receptor, 'OmpF', 'the old edit stops working rather than being re-answered');
});

test('it blinds the page the lab is actually leaning on', () => {
  const state = phage.sample(phage.start(null, 1));
  const vessels = [{ id: 'a', kind: 'tank', construct: crispr('gTail'), population: 1 }];
  const after = phage.night(state, { vessels });
  assert.equal(after.report.move.id, 'escape');
  assert.deepEqual(after.record.escaped, ['tail'], 'it changed the stretch that was being read');
});

test('escape mutations cost it, so there are only so many', () => {
  let state = phage.sample(phage.start(null, 1));
  const spacerFor = { coat: 'gCoat', tail: 'gTail', pol: 'gPol' };
  for (let i = 0; i < 6; i++) {
    const page = Object.keys(spacerFor).find((sp) => !state.escaped.includes(sp)) || 'coat';
    state = phage.night(state, {
      vessels: [{ id: 'a', kind: 'tank', construct: crispr(spacerFor[page]), population: 1 }],
    }).record;
  }
  assert.equal(state.escapes, phage.C.escapes, 'it escaped ' + state.escapes + ' times');
  assert.deepEqual(state.escaped.sort(), ['coat', 'pol', 'tail'], 'all three pages are blind');
  /* Write a fresh page and it cannot answer with a fourth mutation: it holds the scissors instead. */
  const again = phage.night(phage.reacquire(state), {
    vessels: [{ id: 'a', kind: 'tank', construct: crispr('gCoat'), population: 1 }],
  });
  assert.equal(again.report.move.id, 'acr');
  assert.equal(again.record.escapes, phage.C.escapes, 'no fourth escape');
});

test('a new page can be written for a stretch it escaped', () => {
  let state = phage.sample(phage.start(null, 1));
  state = phage.night(state, {
    vessels: [{ id: 'a', kind: 'tank', construct: crispr('gCoat'), population: 1 }],
  }).record;
  assert.deepEqual(state.escaped, ['coat']);
  const again = phage.reacquire(state);
  assert.deepEqual(again.escaped, []);
  assert.ok(stopped(phage.readDefences(crispr('gCoat'), again), 'crispr') > 0.5);
});

test('a lab that keeps up with it clears the phage, and the prize follows the nights', () => {
  let state = phage.sample(phage.start(null, 1));
  const porinFor = { LamB: 'gLamB', OmpF: 'gOmpF', FhuA: 'gFhuA' };
  const spacerFor = { coat: 'gCoat', tail: 'gTail', pol: 'gPol' };
  let nights = 0;
  while (state.active && nights < 12) {
    if (state.escapes >= phage.C.escapes && state.escaped.length) state = phage.reacquire(state);
    const page = Object.keys(spacerFor).find((s) => !state.escaped.includes(s));
    const construct = ['J23110', 'B0034', 'Cas9', 'B0015']
      .concat(['J23110', porinFor[state.receptor], 'B0015'])
      .concat(page ? ['J23110', spacerFor[page], 'B0015'] : [])
      .concat(abort);
    state = phage.night(state, {
      vessels: [
        { id: 'a', kind: 'tank', construct, population: 1 },
        { id: 'glass', kind: 'glass', construct, population: 0.8 },
      ],
    }).record;
    nights += 1;
  }
  assert.equal(state.active, false, 'it should be possible to hold it off');
  assert.equal(state.cleared, true);
  assert.equal(state.titre, 0);
  assert.equal(state.won, 1);
  assert.ok(nights <= 8, 'it took ' + nights + ' nights, which is a slog');
  const prize = phage.prize(state);
  assert.ok(prize.coins > 0 && prize.xp > 0 && prize.title);
});

test('a lab that does nothing never clears it by accident', () => {
  let state = phage.start(null, 1);
  for (let i = 0; i < 8; i++) {
    state = phage.night(state, {
      vessels: [{ id: 'a', kind: 'tank', construct: glow, population: 1 }],
    }).record;
  }
  assert.equal(state.active, true);
  assert.ok(state.titre > 0.2, 'eight nights of nothing should be bad');
});

/* ------------------------------------------------------------ the reading */

test('you know nothing about it until you have plated it', () => {
  const fresh = phage.start(null, 1);
  assert.equal(fresh.sampled, false);
  assert.deepEqual(phage.spacersFound(fresh), []);
  const plated = phage.sample(fresh);
  assert.deepEqual(phage.spacersFound(plated), phage.SPACER_PARTS.slice());
});

test('the outbreak hands over a kit and the plate hands over the pages', () => {
  for (const id of phage.KIT_PARTS.concat(phage.SPACER_PARTS)) {
    const part = parts.getPart(id);
    assert.ok(part, id + ' is not a part');
    assert.equal(part.phage, true, id + ' should be marked as an outbreak part');
    assert.equal(parts.isHidden(part), true, id + ' should stay out of the drawer until there is an outbreak');
  }
});

test('the board keeps to its own storage key and its own screens', () => {
  const source = readFileSync(join(here, '..', 'js', 'phage-ui.js'), 'utf8');
  const keys = [...source.matchAll(/'(splice\.[a-z.0-9]+)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(keys)], [], 'it should name no storage key but the model\u2019s');
  assert.match(source, /actions\.register\('phage-open'/);
  /* The tanks and the glass are changed through their own seams, never behind them. */
  assert.equal(/localStorage\.setItem\('splice\.(cultures|terrarium)/.test(source), false);
});

test('how bad it is reads in words, worst to clean', () => {
  assert.equal(phage.severity({ titre: 0 }).id, 'clean');
  assert.equal(phage.severity({ titre: 0.9 }).id, 'everywhere');
  const told = phage.describe(phage.sample(phage.start(null, 1)));
  assert.equal(told.sampled, true);
  assert.equal(told.receptor, 'LamB');
  assert.ok(told.perCell > 0);
});
