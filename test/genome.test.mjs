/*
 * The minimal genome. Every claim the screen makes about a design is checked here,
 * including the ones that come from the real papers: the sizes, the three classes, and
 * the two unknown-function clusters nobody could have predicted.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const genome = require('../js/genome.js');

function design(ids) {
  let r = genome.sanitise(null);
  for (const id of ids) {
    const step = genome.cut(r, id);
    assert.equal(step.ok, true, 'cut ' + id);
    r = step.record;
  }
  return r;
}

const byClass = (cls) => genome.CLUSTERS.filter((c) => c.class === cls).map((c) => c.id);
const spare = byClass('spare');
const quasi = byClass('quasi');

test('the whole genome adds up to JCVI-syn1.0', () => {
  const kb = genome.CLUSTERS.reduce((n, c) => n + c.kb, 0);
  const genes = genome.CLUSTERS.reduce((n, c) => n + c.genes, 0);
  assert.equal(kb, genome.START.kb);
  assert.equal(genes, genome.START.genes);
});

test('what is left when every spare cluster goes is syn3.0', () => {
  /* Hutchison 2016: 531 kb, 473 genes. The essential and quasi-essential genes. */
  const size = genome.sizeOf(design(spare));
  assert.equal(size.kb, genome.SYN3.kb);
  assert.equal(size.genes, genome.SYN3.genes);
});

test('a third of the genes have no known function', () => {
  const unknown = genome.CLUSTERS.filter((c) => c.unknown).reduce((n, c) => n + c.genes, 0);
  assert.ok(unknown / genome.START.genes > 0.2, 'unknown share ' + unknown);
  /* And they are not all the same class, which is the whole point. */
  const classes = new Set(genome.CLUSTERS.filter((c) => c.unknown).map((c) => c.class));
  assert.ok(classes.has('essential') && classes.has('quasi') && classes.has('spare'));
});

test('every cluster names where it comes from', () => {
  for (const c of genome.CLUSTERS) {
    assert.ok(c.real && c.real.length > 8, c.id + ' has no source');
    assert.ok(c.note && c.cutNote, c.id + ' has no notes');
  }
});

test('cutting an essential cluster kills the cell', () => {
  for (const id of byClass('essential')) {
    const result = genome.build(design([id]));
    assert.equal(result.alive, false, id + ' should be fatal');
    assert.deepEqual(result.killedBy, [id]);
    assert.equal(result.outcome, 'dead-essential');
  }
});

test('cutting every spare cluster leaves a cell that still divides', () => {
  const result = genome.build(design(spare));
  assert.equal(result.alive, true);
  assert.equal(result.shape, 'normal');
  assert.equal(result.minimal, true);
  assert.equal(result.outcome, 'divides');
});

test('the minimal cell is slower than the one you started from', () => {
  /* syn3.0 doubles in about three hours where syn1.0 took one. */
  const slim = genome.build(design(spare));
  const whole = genome.build(genome.sanitise(null));
  assert.equal(whole.doubling, genome.START.doubling);
  assert.ok(slim.doubling > whole.doubling * 1.5, 'minimal doubling ' + slim.doubling);
});

test('cutting too many quasi-essential clusters leaves it alive and useless', () => {
  const result = genome.build(design(spare.concat(quasi)));
  assert.equal(result.alive, false);
  assert.equal(result.outcome, 'dead-slow');
  assert.deepEqual(result.killedBy, []);
  assert.ok(result.doubling > 600);
});

test('losing the division genes gives filaments, not death', () => {
  for (const id of genome.CLUSTERS.filter((c) => c.divides).map((c) => c.id)) {
    const result = genome.build(design([id]));
    assert.equal(result.alive, true, id);
    assert.equal(result.shape, 'blobs', id);
    assert.equal(result.outcome, 'no-division', id);
    assert.equal(result.minimal, false, id);
  }
});

test('one unknown cluster is why it divides at all', () => {
  /* Pelletier 2021: two of the seven genes needed for normal division were unannotated. */
  const hidden = genome.CLUSTERS.filter((c) => c.unknown && c.divides);
  assert.equal(hidden.length, 1);
  assert.equal(genome.build(design([hidden[0].id])).shape, 'blobs');
});

test('an unknown cluster keeps its class secret until it is screened', () => {
  const unknown = genome.CLUSTERS.find((c) => c.unknown);
  let r = genome.sanitise(null);
  assert.equal(genome.classOf(r, unknown.id), 'unscreened');
  assert.equal(genome.classOf(r, 'ribosome'), 'essential');
  const step = genome.screen(r, unknown.id);
  assert.equal(step.ok, true);
  assert.equal(step.result, unknown.class);
  assert.equal(genome.classOf(step.record, unknown.id), unknown.class);
  assert.equal(genome.screen(step.record, unknown.id).ok, false);
  assert.equal(genome.screen(r, 'ribosome').ok, false, 'no screen needed for a known one');
});

test('a design cut blind counts the clusters it is guessing about', () => {
  const unknowns = genome.CLUSTERS.filter((c) => c.unknown).map((c) => c.id);
  const d = genome.describe(design(unknowns.slice(0, 2)));
  assert.equal(d.blind, 2);
  assert.equal(d.unscreened, unknowns.length);
});

test('conditions are lost only by the clusters that kept them', () => {
  const result = genome.build(design(['transport']));
  assert.ok(result.lost.includes('poor'));
  assert.ok(result.keeps.includes('heat'));
  const whole = genome.build(genome.sanitise(null));
  assert.equal(whole.lost.length, 0);
  assert.equal(whole.keeps.length, genome.CONDITIONS.length);
});

test('the junk cuts buy stability rather than speed', () => {
  const junk = genome.CLUSTERS.filter((c) => c.helps).map((c) => c.id);
  const before = genome.build(genome.sanitise(null));
  const after = genome.build(design(junk));
  assert.ok(after.stability > before.stability);
  assert.equal(after.alive, true);
  assert.equal(after.shape, 'normal');
});

test('freed space raises what your own circuit may load', () => {
  const whole = genome.allowanceOf(genome.sanitise(null), 2.0);
  const slim = genome.allowanceOf(design(spare), 2.0);
  assert.equal(whole, 2.0);
  assert.ok(slim > whole, 'allowance ' + slim);
  assert.ok(slim < 3.0, 'allowance should not be a cheat code');
});

test('restoring a cluster puts its genes back', () => {
  let r = design(['prophage']);
  assert.ok(genome.isCut(r, 'prophage'));
  const back = genome.restore(r, 'prophage');
  assert.equal(back.ok, true);
  assert.equal(genome.sizeOf(back.record).kb, genome.START.kb);
  assert.equal(genome.restore(back.record, 'prophage').ok, false);
  assert.equal(genome.sizeOf(genome.restoreAll(design(spare)).record).kb, genome.START.kb);
});

test('the record keeps the smallest design that divided', () => {
  let r = genome.sanitise(null);
  r = genome.file(r, genome.build(design(spare)));
  assert.equal(r.divided, true);
  assert.equal(r.best.kb, genome.SYN3.kb);
  /* A bigger success does not overwrite a smaller one. */
  r = genome.file(r, genome.build(design(['prophage'])));
  assert.equal(r.best.kb, genome.SYN3.kb);
  assert.equal(r.builds, 2);
  /* Nor does a failure. */
  r = genome.file(r, genome.build(design(['ribosome'])));
  assert.equal(r.best.kb, genome.SYN3.kb);
});

test('a scene only lands once', () => {
  let r = genome.sanitise(null);
  assert.equal(genome.sawScene(r, 'first-division'), false);
  r = genome.seeScene(r, 'first-division');
  assert.equal(genome.sawScene(r, 'first-division'), true);
  assert.equal(genome.seeScene(r, 'first-division').seen.length, 1);
});

test('a build is a consequence, never a dice roll', () => {
  const ids = spare.slice(0, 4);
  const one = genome.build(design(ids));
  const two = genome.build(design(ids.slice().reverse()));
  one.cut.sort();
  two.cut.sort();
  assert.deepEqual(one, two);
});

test('a broken or hostile save comes back as an empty design', () => {
  const bad = genome.sanitise({ cut: ['nonsense', 42, null, 'prophage', 'prophage'], known: 'no',
    builds: -5, best: { kb: 'x' }, seen: [1, 'a'] });
  assert.deepEqual(bad.cut, ['prophage']);
  assert.deepEqual(bad.known, []);
  assert.equal(bad.builds, 0);
  assert.equal(bad.best, null);
  assert.deepEqual(bad.seen, ['a']);
  assert.deepEqual(genome.sanitise(null).cut, []);
  assert.deepEqual(genome.sanitise('nope').cut, []);
});

test('every headline fits the word budget', () => {
  const designs = [[], spare, spare.concat(quasi), ['ribosome'], ['division']];
  for (const ids of designs) {
    const words = genome.headline(genome.build(design(ids))).split(/\s+/).length;
    assert.ok(words <= 12, 'headline too long: ' + words);
  }
});

test('the model never touches the window', () => {
  const src = require('node:fs').readFileSync(new URL('../js/genome.js', import.meta.url), 'utf8');
  for (const word of ['document', 'window', 'localStorage']) {
    assert.ok(!src.includes(word + '.'), 'genome.js should not use ' + word);
  }
});
