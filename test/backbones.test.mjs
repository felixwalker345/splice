/*
 * Plasmid backbones: the ring the construct rides in sets how many copies the cell
 * carries, so everything on it gets louder or quieter together.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const labbook = require('../js/labbook.js');
const gel = require('../js/gel.js');

const GREEN = ['J23119', 'B0034', 'GFP', 'B0015'];
const RINGS = parts.PARTS.filter((p) => p.type === 'backbone');

test('there are three rings, each naming its Registry part and origin', () => {
  assert.equal(RINGS.length, 3);
  for (const ring of RINGS) {
    assert.match(ring.registry, /^BBa_pSB/);
    assert.ok(ring.origin, ring.id + ' names no origin of replication');
    assert.ok(ring.realCopies, ring.id + ' names no real copy number');
    assert.ok(ring.copies > 0);
    assert.ok(gel.lengthOf(ring.id) > 1000, ring.id + ' is a whole ring, so it is long');
  }
});

test('no ring leaves the cell carrying the usual number, as every older level assumed', () => {
  const plain = engine.simulate(GREEN);
  const usual = engine.simulate(GREEN.concat(['pSB3K3']));
  assert.equal(Math.round(plain.final.GFP), Math.round(usual.final.GFP));
  assert.equal(usual.copies, 1);
});

test('a high-copy ring is brighter and heavier, a low-copy one quieter and lighter', () => {
  const few = engine.simulate(GREEN.concat(['pSB4K5']));
  const usual = engine.simulate(GREEN.concat(['pSB3K3']));
  const many = engine.simulate(GREEN.concat(['pSB1C3']));
  assert.ok(few.final.GFP < usual.final.GFP);
  assert.ok(many.final.GFP > usual.final.GFP);
  assert.ok(few.load < usual.load);
  assert.ok(many.load > usual.load);
});

test('on a full construct, twice the copies is well under twice the protein', () => {
  /* Two strong genes already fill the cell, so doubling the ring runs it out of ribosomes. */
  const heavy = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
  const usual = engine.simulate(heavy.concat(['pSB3K3']));
  const many = engine.simulate(heavy.concat(['pSB1C3']));
  assert.ok(many.squeeze < 0.9, 'the high-copy ring should run the ribosomes out');
  assert.ok(many.final.GFP < usual.final.GFP * 1.6, 'two times the ring, well under two times the light');
});

test('the ring is not read: it adds no gene, no warning and no stray block', () => {
  const check = engine.validate(GREEN.concat(['pSB1C3']));
  assert.deepEqual(check.errors, []);
  assert.deepEqual(check.warnings, []);
  assert.ok(check.ok);
});

test('a ring on its own, with no starter, still says what an empty construct says', () => {
  const check = engine.validate(['pSB1C3']);
  assert.ok(check.errors.map((e) => e.code).includes('no-promoter'));
});

test('two rings is an error, and it points at the second one', () => {
  const ids = GREEN.concat(['pSB1C3', 'pSB4K5']);
  const check = engine.validate(ids);
  const error = check.errors.find((e) => e.code === 'two-backbones');
  assert.ok(error, 'two rings should be refused');
  assert.deepEqual(error.indices, [5]);
  /* The run still happens on the first ring named, rather than on none. */
  assert.equal(engine.simulate(ids).copies, 2);
});

test('the lab book explains the rings, and each ring has its own page', () => {
  const page = labbook.getPage('backbone');
  assert.ok(page, 'no backbone page');
  assert.ok(page.inSplice.join(' ').includes('2.00'));
  for (const ring of RINGS) {
    const own = labbook.getPage(ring.id);
    assert.ok(own, ring.id + ' has no page');
    assert.equal(own.section, 'backbone');
    assert.ok(own.inSplice.join(' ').includes(ring.registry), ring.id + ' page names no source');
  }
});

/* ------------------------------------------------- where a part comes from */

test('every part whose name is a Registry part name says so, with no invented ids', () => {
  for (const part of parts.PARTS) {
    if (!part.registry) continue;
    assert.match(part.registry, /^BBa_[A-Za-z0-9]+$/, part.id);
    /* The id is the Registry name itself, so nothing here can be made up. */
    assert.equal(part.registry, 'BBa_' + part.lab.replace(/^BBa_/, ''), part.id);
  }
});

test('the Anderson promoters carry the strength the Registry publishes', () => {
  const measured = parts.PARTS.filter((p) => p.measured);
  assert.ok(measured.length >= 10, 'only ' + measured.length + ' promoters carry a figure');
  for (const part of measured) {
    assert.match(part.measured, /^\d\.\d\d of J23100$/, part.id);
    /* Album and secret parts have no page until they are found. */
    const page = labbook.getPage(part.id);
    if (!page) continue;
    const text = page.inSplice.join(' ');
    assert.ok(text.includes(part.registry), part.id + ' page names no Registry part');
    assert.ok(text.includes('TG1'), part.id + ' page does not say how it was measured');
  }
});

test('a part with no source admits it rather than inventing one', () => {
  const page = labbook.getPage('GFP');
  assert.ok(page.inSplice.join(' ').includes('Not traced'), 'GFP claims a source it has not got');
});
