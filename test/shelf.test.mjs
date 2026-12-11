/*
 * Tests for the shelf, where kept constructs live. Run with:  node --test
 *
 * The shelf is pure data: what matters is that an entry never shares a reference with
 * the bench it came from, that a malformed or hostile store cannot break the game, and
 * that the shelf cannot grow without bound.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import shelf from '../js/shelf.js';

function entry(fields) {
  return shelf.createEntry(Object.assign({
    name: 'A build',
    construct: ['J23119', 'B0034', 'GFP', 'B0015'],
    chemicals: {},
    source: 1,
    sourceTitle: 'Make it glow',
    stars: 3,
    burden: 1.0,
    at: Date.UTC(2026, 11, 10, 9, 30),
  }, fields || {}));
}

/* ------------------------------------------------------------- entries */

test('an entry copies what it is given, rather than holding on to it', () => {
  const construct = ['J23119', 'B0034', 'GFP', 'B0015'];
  const chemicals = { IPTG: 1 };
  const e = entry({ construct: construct, chemicals: chemicals });
  construct.push('B0015');
  chemicals.IPTG = 0.1;
  assert.equal(e.construct.length, 4, 'the entry kept its own list');
  assert.equal(e.chemicals.IPTG, 1, 'the entry kept its own chemicals');
});

test('a chemical that is not in is not recorded', () => {
  const e = entry({ chemicals: { IPTG: 0, aTc: 0.5, arabinose: -1 } });
  assert.deepEqual(Object.keys(e.chemicals), ['aTc']);
});

test('a name is tidied, capped, and never empty', () => {
  assert.equal(entry({ name: '  two   spaces  ' }).name, 'two spaces');
  assert.equal(entry({ name: '' }).name, 'Untitled');
  assert.equal(entry({ name: null }).name, 'Untitled');
  assert.equal(entry({ name: 'x'.repeat(200) }).name.length, shelf.NAME_LIMIT);
});

test('stars cannot be inflated and never go below zero', () => {
  assert.equal(entry({ stars: 99 }).stars, 3);
  assert.equal(entry({ stars: -5 }).stars, 0);
  assert.equal(entry({ stars: 'lots' }).stars, 0);
});

test('two entries made in the same millisecond still differ', () => {
  const a = shelf.createEntry({ construct: ['GFP'], at: 1000 });
  const b = shelf.createEntry({ construct: ['GFP'], at: 1000 });
  assert.notEqual(a.id, b.id);
});

/* ---------------------------------------------------------- the shelf */

test('a kept construct goes to the front', () => {
  const first = entry({ name: 'first' });
  const second = entry({ name: 'second' });
  const list = shelf.addEntry(shelf.addEntry([], first), second);
  assert.deepEqual(list.map(function (e) { return e.name; }), ['second', 'first']);
});

test('the shelf does not grow without bound, and the oldest fall off', () => {
  let list = [];
  for (let i = 0; i < shelf.LIMIT + 10; i++) {
    list = shelf.addEntry(list, entry({ name: 'build ' + i }));
  }
  assert.equal(list.length, shelf.LIMIT);
  assert.equal(list[0].name, 'build ' + (shelf.LIMIT + 9), 'newest first');
});

test('keeping an entry again moves it rather than doubling it', () => {
  const one = entry({ name: 'one' });
  const two = entry({ name: 'two' });
  let list = shelf.addEntry(shelf.addEntry([], one), two);
  list = shelf.addEntry(list, one);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'one');
});

test('throwing one out leaves the rest alone', () => {
  const one = entry({ name: 'one' });
  const two = entry({ name: 'two' });
  const list = shelf.removeEntry(shelf.addEntry(shelf.addEntry([], one), two), one.id);
  assert.deepEqual(list.map(function (e) { return e.name; }), ['two']);
  assert.equal(shelf.findEntry(list, two.id).name, 'two');
  assert.equal(shelf.findEntry(list, 'nonsense'), null);
});

test('the shelf can say whether it already holds an answer', () => {
  const build = ['J23119', 'B0034', 'GFP', 'B0015'];
  const list = shelf.addEntry([], entry({ construct: build, source: 1 }));
  assert.equal(shelf.holds(list, build, 1), true);
  assert.equal(shelf.holds(list, build, 2), false, 'a different level is a different answer');
  assert.equal(shelf.holds(list, build.slice(0, 3), 1), false);
  assert.equal(shelf.holds([], build, 1), false);
});

/* ------------------------------------------------------------ storage */

test('a shelf survives a round trip', () => {
  const list = shelf.addEntry([], entry({ name: 'round trip', chemicals: { IPTG: 1 } }));
  const back = shelf.parse(shelf.serialise(list));
  assert.equal(back.length, 1);
  assert.equal(back[0].name, 'round trip');
  assert.deepEqual(back[0].construct, list[0].construct);
  assert.deepEqual(back[0].chemicals, { IPTG: 1 });
  assert.equal(back[0].id, list[0].id, 'an entry keeps its id, so it can still be thrown out');
});

test('an unreadable or hostile store gives an empty shelf rather than an error', () => {
  assert.deepEqual(shelf.parse(null), []);
  assert.deepEqual(shelf.parse(''), []);
  assert.deepEqual(shelf.parse('{'), []);
  assert.deepEqual(shelf.parse('[]'), []);
  assert.deepEqual(shelf.parse('{"entries":"lots"}'), []);
  assert.deepEqual(shelf.parse('{"entries":[null,{},{"construct":[]}]}'), []);
});

test('a stored entry missing its fields is filled in rather than trusted', () => {
  const back = shelf.parse('{"entries":[{"construct":["GFP"],"stars":77}]}');
  assert.equal(back.length, 1);
  assert.equal(back[0].name, 'Untitled');
  assert.equal(back[0].stars, 3);
  assert.equal(back[0].source, 0);
  assert.equal(typeof back[0].at, 'number');
});

/* -------------------------------------------------------------- words */

test('the summary says what it is made of', () => {
  const line = shelf.summarise(entry({ chemicals: { IPTG: 1 } }));
  assert.match(line, /4 blocks/);
  assert.match(line, /load 1\.00/);
  assert.match(line, /with IPTG/);
  assert.match(line, /3 of 3 stars/);
});

test('a sandbox build is not graded in its summary', () => {
  const line = shelf.summarise(entry({ source: 0, stars: 0 }));
  assert.ok(line.indexOf('stars') === -1);
  assert.equal(shelf.sourceLine(entry({ source: 0 })), 'From the sandbox');
  assert.equal(shelf.sourceLine(entry()), 'From level 1, Make it glow');
});

test('one block is a block, not blocks', () => {
  assert.match(shelf.summarise(entry({ construct: ['GFP'] })), /^1 block /);
});

test('today says the time, and an older day says the date', () => {
  const now = Date.UTC(2026, 11, 10, 18, 0);
  assert.match(shelf.when(entry({ at: now - 60000 }), now), /^Today, /);
  assert.match(shelf.when(entry({ at: Date.UTC(2026, 10, 2, 9, 0) }), now), /Nov/);
});
