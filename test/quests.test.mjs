/*
 * Tests for the noticeboard: that a quest's steps are in order and only the step it is
 * waiting on can be met, that "three runs of one build" means three of the same, that
 * every build step is a job that exists, and that finishing one pays only a keepsake.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import quests from '../js/quests.js';
import contracts from '../js/contracts.js';
import friends from '../js/friends.js';

const here = dirname(fileURLToPath(import.meta.url));

/* Walk a quest to the end, doing exactly what each step asks for. */
function play(quest, record) {
  let r = record || quests.sanitise(null);
  for (const step of quest.steps) {
    if (step.kind === 'see') {
      r = quests.advance(r, { kind: 'see', who: step.who }).record;
    } else if (step.kind === 'contract') {
      r = quests.advance(r, { kind: 'contract', contract: step.contract }).record;
    } else {
      for (let i = 0; i < step.count; i += 1) {
        r = quests.advance(r, { kind: 'run', construct: ['J23119', 'B0034', 'GFP', 'B0015'] }).record;
      }
    }
  }
  return r;
}

test('quests.js stays out of the browser', () => {
  const src = readFileSync(join(here, '..', 'js', 'quests.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage']) {
    assert.equal(body.includes(banned), false, 'quests.js must not touch ' + banned);
  }
});

test('every quest is somebody you can meet, asking for jobs that exist', () => {
  assert.ok(quests.QUESTS.length >= 4);
  for (const quest of quests.QUESTS) {
    assert.ok(friends.storiesOf(quest.who).length, quest.id + ' comes from nobody');
    assert.ok(quest.hook && quest.end, quest.id + ' is short of words');
    assert.ok(quest.steps.length >= 3, quest.id + ' is a contract wearing a hat');
    assert.ok(quest.keepsake && quest.keepsake.id, quest.id + ' ends with nothing');
    for (const step of quest.steps) {
      assert.ok(step.brief && step.done, quest.id + ' has a step with no words');
      if (step.kind === 'contract') {
        const c = contracts.contractById(step.contract);
        assert.ok(c, quest.id + ' asks for a job nobody is offering: ' + step.contract);
        assert.equal(c.who, quest.who, quest.id + ' asks for somebody else’s job');
      } else if (step.kind === 'see') {
        assert.ok(friends.storiesOf(step.who).length, quest.id + ' sends you to nobody');
      } else {
        assert.equal(step.kind, 'runs', quest.id + ' has a step of an unknown kind');
        assert.ok(step.count >= 2);
      }
    }
    /* A quest opens no earlier than the first job it asks for. */
    for (const step of quest.steps) {
      if (step.kind !== 'contract') continue;
      assert.ok(contracts.contractById(step.contract).after >= 1);
    }
  }
});

test('a quest is a side of the game that pays nothing but a keepsake', () => {
  for (const quest of quests.QUESTS) {
    assert.equal(quest.xp, undefined, quest.id + ' pays experience');
    assert.equal(quest.coins, undefined, quest.id + ' pays coins');
    assert.equal(quest.keepsake.part, undefined, quest.id + ' hands over a part');
  }
});

test('the steps are in order: only the one it is waiting on counts', () => {
  const quest = quests.questById('vat-four');
  let record = quests.sanitise(null);
  assert.equal(quests.stepOf(record, quest).kind, 'see');

  /* Delivering the job first does nothing: she has not shown you the vat yet. */
  record = quests.advance(record, { kind: 'contract', contract: 'brewery-sugar' }).record;
  assert.equal(quests.progress(record, quest).at, 0);

  const out = quests.advance(record, { kind: 'see', who: 'morag' });
  assert.equal(out.moved.length, 1);
  assert.equal(quests.progress(out.record, quest).at, 1);
  assert.equal(quests.stepOf(out.record, quest).kind, 'contract');
});

test('three runs means three of the same build', () => {
  const quest = quests.questById('vat-four');
  let record = quests.advance(quests.sanitise(null), { kind: 'see', who: 'morag' }).record;
  record = quests.advance(record, { kind: 'contract', contract: 'brewery-sugar' }).record;
  assert.equal(quests.stepOf(record, quest).kind, 'runs');

  const one = ['J23119', 'B0034', 'GFP', 'B0015'];
  const other = ['J23106', 'B0034', 'RFP', 'B0015'];
  record = quests.advance(record, { kind: 'run', construct: one }).record;
  record = quests.advance(record, { kind: 'run', construct: other }).record;
  record = quests.advance(record, { kind: 'run', construct: one }).record;
  assert.equal(quests.progress(record, quest).at, 2, 'changing the build starts the count again');

  record = quests.advance(record, { kind: 'run', construct: one }).record;
  const out = quests.advance(record, { kind: 'run', construct: one });
  assert.equal(quests.progress(out.record, quest).at, 3);
  assert.equal(quests.stepOf(out.record, quest).kind, 'contract');
});

test('a quest finishes once, and says so', () => {
  const quest = quests.questById('night-ward');
  const record = play(quest);
  assert.equal(quests.isDone(record, quest), true);
  assert.equal(quests.stepOf(record, quest), null);
  assert.equal(quests.doneCount(record), 1);

  const again = quests.advance(record, { kind: 'see', who: 'agnes' });
  assert.deepEqual(again.finished, [], 'a finished quest does not finish twice');
  assert.deepEqual(quests.keepsakes(record).map((k) => k.gift.id), ['ward-badge']);
});

test('all four can be played through, and the board sorts the unfinished first', () => {
  let record = quests.sanitise(null);
  for (const quest of quests.QUESTS) record = play(quest, record);
  assert.equal(quests.doneCount(record), quests.QUESTS.length);

  const half = play(quests.questById('vat-four'));
  const board = quests.board(20, half);
  assert.equal(board[board.length - 1].id, 'vat-four', 'the finished one goes last');
  assert.equal(quests.board(4, half).length, 1, 'the board fills in as levels open');
});

test('what a step is waiting on reads as a sentence', () => {
  const quest = quests.questById('borehole-round');
  assert.equal(quests.waitingOn(quest.steps[0], { iain: 'Iain Rattray' }), 'Talk to Iain Rattray.');
  assert.match(quests.waitingOn(quest.steps[1], {}), /Deliver: An arsenic sniffer\./);
  assert.equal(quests.waitingOn(quest.steps[2], {}), '4 runs of one build.');
  assert.equal(quests.waitingOn(null, {}), '');
});

test('a record from somewhere else is read as far as it makes sense', () => {
  const record = quests.sanitise({ step: { 'vat-four': 99, nope: 3 }, done: { nope: true }, runs: -2 });
  assert.equal(record.step['vat-four'], quests.questById('vat-four').steps.length);
  assert.equal(record.step.nope, undefined);
  assert.deepEqual(Object.keys(record.done), []);
  assert.equal(record.runs, 0);
});
