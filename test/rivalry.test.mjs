/*
 * Tests for the long argument with Dr Imogen Vance: that her wagers arrive in order
 * and get harder, that each one is judged on the terms it states, that the glow-off
 * can be won and can be lost, and that a loss leaves a rematch in it.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import engine from '../js/engine.js';
import rivalry from '../js/rivalry.js';

const here = dirname(fileURLToPath(import.meta.url));

/* The bench, in the shape app.js hands its objectives, plus the wager's own fields. */
function benchOf(ids, options) {
  const opts = options || {};
  const result = engine.simulate(ids, { chemicals: opts.chemicals || {} });
  const validation = engine.validate(ids);
  return {
    result: result,
    construct: ids.slice(),
    parts: ids.length,
    burden: validation.burden,
    passed: opts.passed !== false,
    runsHere: opts.runsHere || 1,
  };
}

const TIDY = ['J23119', 'B0034', 'GFP', 'B0015'];
const LOUD = ['J23119', 'B0034', 'sfGFP', 'B0015', 'J23119', 'B0034', 'sfGFP', 'B0015'];

/* -------------------------------------------------------------- the module */

test('rivalry.js stays out of the browser', () => {
  const src = readFileSync(join(here, '..', 'js', 'rivalry.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(body.includes(banned), false, 'rivalry.js must not touch ' + banned);
  }
});

test('she has an act for every stage of the game, and one finale', () => {
  assert.ok(rivalry.ACTS.length >= 5);
  const finales = rivalry.ACTS.filter(function (a) { return a.finale; });
  assert.equal(finales.length, 1);
  assert.equal(finales[0].id, 'glow-off');
  let last = -1;
  for (const act of rivalry.ACTS) {
    assert.ok(act.after > last, act.id + ' arrives out of order');
    last = act.after;
    assert.ok(act.taunt && act.ask && act.won && act.lost, act.id + ' is short of words');
    assert.ok(act.terms.length >= 1, act.id + ' asks for nothing');
    assert.ok(act.xp > 0);
  }
});

test('the wagers get more valuable as they get harder', () => {
  const xp = rivalry.ACTS.map(function (a) { return a.xp; });
  for (let i = 1; i < xp.length; i += 1) assert.ok(xp[i] > xp[i - 1]);
});

/* ------------------------------------------------------------- when she calls */

test('she brings one act at a time, in order, and never on the free bench', () => {
  let record = rivalry.sanitise(null);
  assert.equal(rivalry.due(record, 0, 20), null, 'the sandbox is nobody else\'s business');
  assert.equal(rivalry.due(record, 1, 1), null, 'nothing is due in the first level');

  const first = rivalry.due(record, 3, 3);
  assert.equal(first.id, 'tidy');
  record = rivalry.settle(record, first, true, 3);
  assert.equal(rivalry.due(record, 3, 3), null, 'the next one waits for the game to open up');
  assert.equal(rivalry.due(record, 6, 6).id, 'kind');
});

test('a settled wager does not come round again, but the glow-off does', () => {
  let record = rivalry.sanitise(null);
  const tidy = rivalry.actById('tidy');
  record = rivalry.settle(record, tidy, false, 3);
  assert.notEqual(rivalry.due(record, 4, 4), tidy, 'a lost wager is lost');

  /* Everything else won, so the glow-off is the only thing left to be due. */
  const finale = rivalry.finaleAct();
  for (const act of rivalry.ACTS) {
    if (!act.finale) record = rivalry.settle(record, act, true, 3);
  }
  record = rivalry.settle(record, finale, false, 17);
  assert.equal(rivalry.due(record, 17, 20), null, 'not again on the level she won on');
  assert.equal(rivalry.due(record, 18, 20).id, 'glow-off', 'there is a rematch in it');
});

/* ---------------------------------------------------------------- judging */

test('a wager is met only when every one of its terms is', () => {
  const act = rivalry.actById('tidy');
  assert.equal(rivalry.judge(act, benchOf(TIDY)), true);
  assert.equal(rivalry.judge(act, benchOf(TIDY, { passed: false })), false);
  const fat = TIDY.concat(['J23119', 'B0034', 'RFP', 'B0015']);
  assert.equal(rivalry.judge(act, benchOf(fat)), false, 'eight blocks is not five');
});

test('both-at-once needs the block count and the load together', () => {
  const act = rivalry.actById('both');
  const heavy = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
  assert.equal(rivalry.judge(act, benchOf(heavy)), false, 'eight blocks, and heavy with it');
  assert.equal(rivalry.judge(act, benchOf(TIDY)), true);
  const terms = rivalry.termState(act, benchOf(heavy));
  assert.deepEqual(terms.map(function (t) { return t.met; }), [true, false, false]);
});

test('the brightness term counts every reporter in the dish', () => {
  const act = rivalry.actById('loud');
  assert.equal(rivalry.judge(act, benchOf(TIDY)), false, '937 AU is not from the corridor');
  assert.equal(rivalry.judge(act, benchOf(LOUD)), true);
});

test('the first-run wager is lost on the second run, and not before', () => {
  const act = rivalry.actById('nerve');
  assert.equal(rivalry.judge(act, benchOf(TIDY, { runsHere: 1 })), true);
  assert.equal(rivalry.judge(act, benchOf(TIDY, { runsHere: 2 })), false);
  assert.equal(rivalry.lostNow(act, benchOf(TIDY, { passed: false, runsHere: 1 })), true);
  assert.equal(rivalry.lostNow(act, benchOf(TIDY, { runsHere: 1 })), false, 'a win is not a loss');
});

/* --------------------------------------------------------------- the glow-off */

test('her entry is a good answer, and losing to it is the common case', () => {
  const her = rivalry.herScore();
  assert.ok(her > 800, 'she is not bringing a torch: ' + her);
  const finale = rivalry.finaleAct();
  assert.equal(rivalry.judge(finale, benchOf(TIDY)), false, 'one plain unit should lose');
  assert.equal(rivalry.scoreOf(benchOf(LOUD)), her, 'her own entry ties, and a tie is hers');
});

test('the glow-off can be won by stacking what she brought', () => {
  const three = LOUD.concat(['J23119', 'B0034', 'sfGFP', 'B0015']);
  const finale = rivalry.finaleAct();
  assert.ok(rivalry.scoreOf(benchOf(three)) > rivalry.herScore());
  assert.equal(rivalry.judge(finale, benchOf(three)), true);
});

test('the glow-off is hers after three runs that do not beat her', () => {
  const finale = rivalry.finaleAct();
  assert.equal(rivalry.runsAllowed(finale), rivalry.GLOW_OFF_RUNS);
  assert.equal(rivalry.lostNow(finale, benchOf(TIDY, { runsHere: 2 })), false);
  assert.equal(rivalry.lostNow(finale, benchOf(TIDY, { runsHere: 3 })), true);
});

test('the score rewards light over load, which is the whole argument', () => {
  assert.equal(rivalry.scoreOfRun({ GFP: 1000 }, 0), 1000);
  assert.equal(rivalry.scoreOfRun({ GFP: 1000 }, 1), 500);
  assert.equal(rivalry.scoreOfRun({ GFP: 0, RFP: 600 }, 0.5), 400);
  assert.equal(rivalry.scoreOfRun({}, 0), 0);
});

/* ------------------------------------------------------------ the record */

test('the record keeps the tally, the best score and nothing invented', () => {
  let record = rivalry.sanitise({ won: { nope: true, tidy: true }, best: 12.6, lostOn: 4 });
  assert.deepEqual(Object.keys(record.won), ['tidy']);
  assert.equal(record.best, 13);
  assert.equal(record.lostOn, 4);

  record = rivalry.noteScore(record, 400);
  record = rivalry.noteScore(record, 100);
  assert.equal(record.best, 400, 'the best bench stands');

  record = rivalry.settle(record, rivalry.actById('kind'), false, 6);
  assert.equal(rivalry.actsWon(record), 1);
  assert.equal(rivalry.standing(record).lost, 1);

  /* Winning a rematch clears the loss rather than counting twice. */
  record = rivalry.settle(record, rivalry.actById('kind'), true, 7);
  assert.equal(rivalry.standing(record).lost, 0);
  assert.equal(rivalry.standing(record).won, 2);
});

test('the standing line says where the argument stands', () => {
  const fresh = rivalry.standing(null);
  assert.equal(fresh.settled, 0);
  assert.match(fresh.line, /lost a bet/);

  let record = rivalry.settle(rivalry.sanitise(null), rivalry.finaleAct(), true, 17);
  assert.equal(rivalry.standing(record).finale, 'won');
  assert.match(rivalry.standing(record).line, /friend/);

  record = rivalry.settle(rivalry.sanitise(null), rivalry.finaleAct(), false, 17);
  assert.equal(rivalry.standing(record).finale, 'lost');
  assert.match(rivalry.standing(record).line, /rematch/);
});

test('the whiteboard still lifts what she pays', () => {
  const act = rivalry.actById('tidy');
  assert.equal(rivalry.payout(act), act.xp);
  assert.equal(rivalry.payout(act, { rivalBonus: 1.5 }), Math.round(act.xp * 1.5));
});
