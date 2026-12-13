import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');
const joins = createRequire(import.meta.url)('../js/strand-joins.js');

test('a join locks when the second piece is what a cell expects next', () => {
  for (const [a, b] of [['promoter', 'rbs'], ['rbs', 'cds'], ['cds', 'terminator'], ['cds', 'rbs'], ['terminator', 'promoter'], ['terminator', 'terminator']]) {
    assert.equal(joins.reads(a, b), true, a + ' then ' + b);
  }
  for (const [a, b] of [['promoter', 'cds'], ['rbs', 'terminator'], ['cds', 'cds'], ['terminator', 'rbs'], ['promoter', 'terminator']]) {
    assert.equal(joins.reads(a, b), false, a + ' then ' + b);
  }
});

test('one strand: the tray carries no DNA of its own, so only the pieces draw a helix', () => {
  assert.equal(existsSync(join(here, '..', 'assets', 'bench', 'dna-rail.png')), false);
  assert.match(read('css', 'bench-kit.css'), /strand-tray\.png/);
});

test('the cell glows instead of filling with dots, and has no ring inside it', () => {
  const scope = read('js', 'scope.js');
  assert.doesNotMatch(scope, /scope-bead|scope-ring|strand-bead/);
  assert.match(scope, /assets\/bench\/polymerase\.png/);
});

test('the bench carries no name and rank plate', () => {
  assert.doesNotMatch(read('index.html'), /id="nameplate"/);
  assert.doesNotMatch(read('js', 'ranks.js'), /id: 'nameplate'/);
});
