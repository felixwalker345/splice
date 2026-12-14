/*
 * What a trimmed genome buys at the bench: engine.validate and engine.simulate take a
 * headroom multiplier, and js/headroom.js works it out from the smallest strain the
 * player has got to divide.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const genome = require('../js/genome.js');
const bench = require('../js/headroom.js');

const CONSTANTS = parts.CONSTANTS;

/* A construct heavy enough to be warned about: three bright genes on strong parts. */
const HEAVY = ['J23100', 'B0034', 'GFP', 'B0010', 'J23100', 'B0034', 'RFP', 'B0010',
  'J23100', 'B0034', 'YFP', 'B0010'];

test('the whole cell gives no extra room, and syn3.0 gives a quarter', () => {
  assert.equal(bench.headroomFor(genome.START.kb, genome.START.kb), 1);
  const slim = bench.headroomFor(genome.SYN3.kb, genome.START.kb);
  assert.ok(slim > 1.24 && slim < 1.26, 'syn3.0 headroom ' + slim);
  /* And it matches what the design board promises for the same design. */
  assert.equal(
    Math.round(slim * CONSTANTS.burdenLimit * 100) / 100,
    genome.allowanceOf({ cut: genome.CLUSTERS.filter((c) => c.class === 'spare').map((c) => c.id) },
      CONSTANTS.burdenLimit)
  );
});

test('a bad or missing size never buys anything', () => {
  assert.equal(bench.headroomFor(NaN, 1079), 1);
  assert.equal(bench.headroomFor(2000, 1079), 1, 'a bigger genome is not a penalty here');
  assert.ok(bench.headroomFor(0, 1079) <= 1.5, 'and nothing runs away');
});

test('validate judges burden against the headroom it was given', () => {
  const plain = engine.validate(HEAVY, {});
  assert.equal(plain.limit, CONSTANTS.burdenLimit);
  assert.ok(plain.burden > CONSTANTS.burdenLimit, 'the test construct should be heavy');
  assert.ok(plain.warnings.some((w) => w.code === 'burden'));

  const slim = engine.validate(HEAVY, { headroom: 1.25 });
  assert.ok(slim.limit > plain.limit);
  assert.equal(slim.burden, plain.burden, 'the load itself does not change');
  if (slim.burden <= slim.limit) {
    assert.ok(!slim.warnings.some((w) => w.code === 'burden'), 'under the new line, no warning');
  }
});

test('headroom is clamped, so no caller can hand over a cheat', () => {
  assert.equal(engine.validate([], { headroom: 99 }).limit, CONSTANTS.burdenLimit * 1.5);
  assert.equal(engine.validate([], { headroom: 0.1 }).limit, CONSTANTS.burdenLimit);
  assert.equal(engine.validate([], { headroom: 'lots' }).limit, CONSTANTS.burdenLimit);
});

test('the warning still fires before the squeeze bites, at any headroom', () => {
  /* The depth thread's ask: burdenLimit stays below loadLimit after scaling, so the
     bench says something before the ribosomes actually run out. Both scale alike. */
  for (const headroom of [1, 1.1, 1.25, 1.5, 99]) {
    const limit = engine.validate([], { headroom: headroom }).limit;
    const clamped = Math.max(1, Math.min(1.5, headroom));
    assert.ok(limit < CONSTANTS.loadLimit * clamped, 'at ' + headroom + ': ' + limit);
  }
});

test('a roomier cell makes more protein of the same heavy circuit', () => {
  const plain = engine.simulate(HEAVY, {});
  const slim = engine.simulate(HEAVY, { headroom: 1.25 });
  assert.ok(plain.final.GFP > 0);
  assert.ok(slim.final.GFP > plain.final.GFP, 'squeezed ' + plain.final.GFP + ' vs ' + slim.final.GFP);
  /* And a light circuit, which was never squeezed, is left exactly as it was. */
  const light = ['J23106', 'B0032', 'GFP', 'B0010'];
  assert.equal(engine.simulate(light, { headroom: 1.25 }).final.GFP,
    engine.simulate(light, {}).final.GFP);
});

test('nothing changes for a caller that passes no headroom', () => {
  const a = engine.simulate(HEAVY, {});
  const b = engine.simulate(HEAVY, { headroom: 1 });
  assert.equal(a.final.GFP, b.final.GFP);
});

test('the bench asks for room only once a strain has actually divided', () => {
  /* No store in node, so value() falls back to the cell you were given. */
  assert.equal(bench.value(), 1);
  assert.equal(bench.strainNote(), null);
  assert.deepEqual(bench.options('lab'), { naming: 'lab', headroom: 1 });
});
