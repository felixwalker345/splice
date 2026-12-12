/*
 * Tests for the people who send the work: that every job on the board belongs to
 * somebody, that a second job waits for the first, that a client remembers what you
 * built for them, and that every one of the new jobs can actually be delivered.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import contracts from '../js/contracts.js';
import clients from '../js/clients.js';

const here = dirname(fileURLToPath(import.meta.url));
const { CONSTANTS } = parts;

/*
 * A reference answer for every job that follows another, so a client's second ask is
 * never one the bench cannot meet. Each is a construct and the chemicals to run it
 * with; a job with a dark half gets both runs.
 */
const ANSWERS = {
  'brewery-finish': {
    ids: ['pBAD', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'RFP', 'B0015'],
    runs: [{}, { arabinose: 1 }],
  },
  'brewery-crate': {
    ids: ['pBAD', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'RFP', 'B0015'],
    runs: [{}, { arabinose: 1 }],
  },
  'ward-dimmer': { ids: ['J23116', 'B0034', 'RFP', 'B0015'], runs: [{}] },
  'water-pair': {
    ids: ['J23116', 'B0034', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015',
      'J23114', 'B0034', 'BFP', 'B0015'],
    runs: [{}, { aTc: 1 }],
  },
  'school-notgate': {
    ids: ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
    runs: [{}, { IPTG: 1 }],
  },
  'theatre-encore': {
    ids: ['J23119', 'B0034', 'GFP', 'B0015', 'J23114', 'B0034', 'RFP', 'B0015'],
    runs: [{}],
  },
  'museum-century': { ids: ['J23116', 'B0034', 'GFP', 'B0015'], runs: [{}] },
};

function ctxFor(answer) {
  const validation = engine.validate(answer.ids);
  const runs = answer.runs.map(function (chemicals) {
    const result = engine.simulate(answer.ids, { chemicals: chemicals });
    return { construct: answer.ids.slice(), chemicals: chemicals, final: result.final };
  });
  return {
    runs: runs,
    parts: answer.ids.length,
    burden: validation.burden,
    offBelow: CONSTANTS.offBelow,
  };
}

/* ------------------------------------------------------------- the people */

test('clients.js stays out of the browser', () => {
  const src = readFileSync(join(here, '..', 'js', 'clients.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(body.includes(banned), false, 'clients.js must not touch ' + banned);
  }
});

test('every job on the board comes from somebody with a name and a job of their own', () => {
  for (const c of contracts.CONTRACTS) {
    assert.ok(c.who, c.id + ' needs a client');
    const person = clients.personById(c.who);
    assert.ok(person, c.id + ' names a client nobody knows: ' + c.who);
    assert.ok(person.name.split(' ').length >= 2, person.id + ' needs a full name');
    assert.ok(person.role && person.place, person.id + ' needs a job and somewhere to be');
    assert.ok(person.hello && person.again, person.id + ' needs both greetings');
  }
});

test('every person on the books has work, and every chain hangs together', () => {
  const roster = clients.roster(contracts.CONTRACTS, {});
  assert.equal(roster.length, clients.PEOPLE.length, 'nobody is listed without a job');
  for (const row of roster) {
    const chain = contracts.chainOf(row.person.id);
    assert.equal(chain.length, row.jobs, row.person.id + "'s chain misses a job");
  }
});

test('at least four clients ring back, and the brewer rings three times', () => {
  const repeat = clients.PEOPLE.filter(function (p) {
    return contracts.chainOf(p.id).length > 1;
  });
  assert.ok(repeat.length >= 4, 'only ' + repeat.length + ' clients come back');
  assert.deepEqual(contracts.chainOf('morag').map(function (c) { return c.id; }),
    ['brewery-sugar', 'brewery-finish', 'brewery-crate']);
});

/* ------------------------------------------------------------- the board */

test('a second job is not pinned up until the first is delivered', () => {
  const open = contracts.boardFor(20, {}, 50).map(function (c) { return c.id; });
  assert.equal(open.includes('brewery-sugar'), true);
  assert.equal(open.includes('brewery-finish'), false, 'she cannot ring back about nothing');

  const after = contracts.boardFor(20, { 'brewery-sugar': true }, 50)
    .map(function (c) { return c.id; });
  assert.equal(after.includes('brewery-finish'), true);
  assert.equal(after.includes('brewery-crate'), false, 'the third waits for the second');
});

test('a client who has worked with you before says so, and remembers the last job', () => {
  const second = contracts.contractById('brewery-finish');
  const fresh = clients.introduce(second, contracts.CONTRACTS, {});
  assert.equal(fresh.recall, '', 'nothing to remember before the first job lands');
  assert.equal(fresh.greeting, clients.personById('morag').hello);

  const known = clients.introduce(second, contracts.CONTRACTS, { 'brewery-sugar': true });
  assert.equal(known.delivered, 1);
  assert.equal(known.greeting, clients.personById('morag').again);
  assert.match(known.recall, /sugar alarm/);
  assert.match(known.who, /Morag Bain, head brewer, Ninewells Brewery/);
  assert.equal(known.regard.id, 'known');
});

test('regard grows with the work, and stops at a friend of the lab', () => {
  assert.equal(clients.regardFor(0).id, 'new');
  assert.equal(clients.regardFor(2).id, 'regular');
  assert.equal(clients.regardFor(9).id, 'friend');
});

/* --------------------------------------------------- the jobs are doable */

test('every job that follows another has a reference answer that delivers it', () => {
  const follows = contracts.CONTRACTS.filter(function (c) { return c.follows; });
  assert.ok(follows.length >= 6, 'only ' + follows.length + ' follow-up jobs');
  for (const c of follows) {
    const answer = ANSWERS[c.id];
    assert.ok(answer, c.id + ' has no reference answer in this test');
    const verdict = contracts.judge(c, ctxFor(answer));
    assert.equal(verdict.met, true, c.id + ': ' + verdict.reason);
  }
});

test('a follow-up job is refused by a construct that misses its terms', () => {
  const lean = contracts.contractById('museum-century');
  const fat = { ids: ['J23119', 'B0034', 'GFP', 'B0015'], runs: [{}] };
  assert.equal(contracts.judge(lean, ctxFor(fat)).met, false, 'the loud one is too loud');
});
