/*
 * Tests for the gel: lengths, the digest, how far a band runs, and whether a puzzle
 * can actually be read. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import gel from '../js/gel.js';
import parts from '../js/parts.js';

const here = dirname(fileURLToPath(import.meta.url));

const GLOW = ['J23119', 'B0034', 'GFP', 'B0015'];
const TWO = ['J23119', 'B0034', 'GFP', 'B0015', 'pLac', 'B0032', 'RFP', 'B0010'];

/* ------------------------------------------------------------- separation */

test('the gel touches neither window nor document', () => {
  const source = readFileSync(join(here, '..', 'js', 'gel.js'), 'utf8');
  const body = source.slice(source.indexOf('})(function (parts)'));
  assert.equal(/\bdocument\b/.test(body), false);
  assert.equal(/\bwindow\b/.test(body), false);
});

/* ---------------------------------------------------------------- lengths */

test('every part a player can hold has a length, or its band would vanish', () => {
  for (const part of parts.PARTS) {
    if (!part.shown) continue;
    assert.ok(
      gel.LENGTHS[part.id] !== undefined,
      part.id + ' has no length in js/gel.js. Add one when you add a part.'
    );
    assert.ok(gel.LENGTHS[part.id] > 0, part.id + ' is longer than nothing');
  }
});

test('a gene is the long part of any piece, and a stopper the short one', () => {
  assert.ok(gel.lengthOf('GFP') > 10 * gel.lengthOf('B0034'));
  assert.ok(gel.lengthOf('B0015') < gel.lengthOf('GFP'));
  assert.equal(gel.lengthOf('nothing-like-this'), 0);
});

/* ---------------------------------------------------------------- the cut */

test('the cut falls in front of every promoter, so a piece is one stretch', () => {
  const bands = gel.digest(GLOW);
  assert.deepEqual(bands, [gel.BACKBONE, 35 + 12 + 720 + 129]);
  const two = gel.digest(TWO);
  assert.equal(two.length, 3, 'two stretches and the backbone');
  assert.equal(two[0], gel.BACKBONE);
});

test('the backbone band is on every lane, and carries anything before the first promoter', () => {
  assert.deepEqual(gel.digest([]), [gel.BACKBONE]);
  const loose = gel.digest(['B0034', 'GFP'].concat(GLOW));
  assert.equal(loose[0], gel.BACKBONE + 12 + 720);
});

test('bands come back longest first, and a part the library does not know is ignored', () => {
  const bands = gel.digest(TWO.concat(['nonsense']));
  const sorted = bands.slice().sort((a, b) => b - a);
  assert.deepEqual(bands, sorted);
  assert.deepEqual(bands, gel.digest(TWO));
});

/* ------------------------------------------------------------- migration */

test('short pieces run further, and the scale is logarithmic', () => {
  assert.ok(gel.migration(100) > gel.migration(1000));
  assert.ok(gel.migration(1000) > gel.migration(3000));
  const a = gel.migration(2000) - gel.migration(4000);
  const b = gel.migration(1000) - gel.migration(2000);
  assert.ok(Math.abs(a - b) < 0.01, 'every halving moves the band the same distance');
});

test('nothing runs off either end of the gel', () => {
  for (const bp of [1, 50, 80, 4000, 100000]) {
    const d = gel.migration(bp);
    assert.ok(d >= 0 && d <= 1, bp + ' lands at ' + d);
  }
  assert.equal(gel.migration(gel.GEL_TOP), 0);
  assert.equal(gel.migration(gel.GEL_BOTTOM), 1);
});

/* ------------------------------------------------------------ reading it */

test('bands closer together than the gel resolves run as one', () => {
  assert.equal(gel.separable(1000, 1000 * (1 + gel.RESOLUTION + 0.01)), true);
  assert.equal(gel.separable(1000, 1020), false);
  assert.deepEqual(gel.merge([1000, 1020, 400]), [1020, 400], 'the longer of two that cannot be told apart stands for both');
});

test('two patterns are readable when a band moves, or when a band appears', () => {
  assert.equal(gel.readable([2686, 900], [2686, 500]), true);
  assert.equal(gel.readable([2686, 900], [2686, 910]), false);
  assert.equal(gel.readable([2686, 900], [2686, 900, 400]), true);
});

/* -------------------------------------------------------------- puzzles */

test('a puzzle is the same every time, and holds its own answer', () => {
  const a = gel.puzzle(42);
  const b = gel.puzzle(42);
  assert.deepEqual(a, b);
  assert.deepEqual(a.choices[a.answerAt], a.answer);
  assert.equal(gel.check(a, a.answerAt), true);
  assert.equal(gel.check(a, (a.answerAt + 1) % a.choices.length), false);
  assert.equal(gel.check(null, 0), false);
});

test('the bands shown are the bands of the answer, as the gel would show them', () => {
  const puz = gel.puzzle(11);
  assert.deepEqual(puz.bands, gel.merge(gel.digest(puz.answer)));
});

test('no puzzle is a coin toss: every pair of plasmids can be told apart', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const puz = gel.puzzle(seed, { choices: 4, units: 2, tags: true });
    assert.ok(puz.choices.length >= 2, 'seed ' + seed + ' gave nothing to choose between');
    for (let i = 0; i < puz.choices.length; i++) {
      for (let j = i + 1; j < puz.choices.length; j++) {
        assert.ok(
          gel.readable(gel.digest(puz.choices[i]), gel.digest(puz.choices[j])),
          'seed ' + seed + ': plasmids ' + i + ' and ' + j + ' look the same on the gel'
        );
      }
    }
  }
});

test('every plasmid on the bench is one that would build', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const puz = gel.puzzle(seed, { units: 2 });
    for (const choice of puz.choices) {
      const types = choice.map((id) => parts.getPart(id).type);
      for (let i = 0; i < types.length; i += 4) {
        assert.deepEqual(types.slice(i, i + 4), ['promoter', 'rbs', 'cds', 'terminator']);
      }
    }
  }
});

test('puzzles are built from parts every player has, never from collectables', () => {
  const collectable = new Set(parts.PARTS.filter((p) => p.collectable).map((p) => p.id));
  for (let seed = 1; seed <= 60; seed++) {
    for (const choice of gel.puzzle(seed, { units: 2, tags: true }).choices) {
      for (const id of choice) assert.equal(collectable.has(id), false, id + ' is a collectable');
    }
  }
});

test('the bench gets harder as puzzles are solved', () => {
  assert.equal(gel.difficultyAt(0).units, 1);
  assert.ok(gel.difficultyAt(20).units >= gel.difficultyAt(5).units);
  for (let i = 1; i < gel.DIFFICULTIES.length; i++) {
    assert.ok(gel.DIFFICULTIES[i].at > gel.DIFFICULTIES[i - 1].at);
    assert.match(gel.DIFFICULTIES[i].name, /\S/);
  }
});

test('puzzle number n is always puzzle number n', () => {
  assert.deepEqual(gel.puzzleFor(5, 5), gel.puzzleFor(5, 5));
  assert.notDeepEqual(gel.puzzleFor(5, 5).answer, gel.puzzleFor(6, 5).answer);
  const hard = gel.puzzleFor(20, 20);
  assert.equal(hard.number, 20);
  assert.equal(hard.difficulty.units, 3);
  assert.ok(hard.choices.length === 4);
});

/* ------------------------------------------------------------ the wording */

test('a construct can be described in either set of names, with its bands', () => {
  const plain = gel.describe(GLOW, 'plain');
  const lab = gel.describe(GLOW, 'lab');
  assert.equal(plain.names[2], 'Green glow');
  assert.equal(lab.names[2], 'GFP');
  assert.deepEqual(plain.bands, gel.merge(gel.digest(GLOW)));
});

test('a band is labelled by the ladder rung it lands nearest', () => {
  assert.equal(gel.nearestRung(980), 1000);
  assert.equal(gel.nearestRung(120), 100);
  assert.ok(gel.LADDER.includes(gel.nearestRung(2686)));
});
