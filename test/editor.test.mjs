/*
 * The editing layer: selections, stretch operations, history and cassettes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const editor = require('../js/editor.js');

const UNIT = ['J23119', 'B0034', 'GFP', 'B0015'];

test('the editor module touches neither window nor document', () => {
  const raw = readFileSync(new URL('../js/editor.js', import.meta.url), 'utf8');
  /* Strip comments, so the rule is about the code rather than the prose about it. */
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false, 'editor.js must not use document');
  assert.equal(/\bwindow\b/.test(source), false, 'editor.js must not use window');
});

/* ------------------------------------------------------------- selection */

test('a range comes back sorted and clamped, whichever way it was made', () => {
  assert.deepEqual(editor.range({ anchor: 3, head: 1 }, 4), { from: 1, to: 3 });
  assert.deepEqual(editor.range({ anchor: 1, head: 3 }, 4), { from: 1, to: 3 });
  assert.deepEqual(editor.range({ anchor: 0, head: 99 }, 4), { from: 0, to: 3 });
  assert.equal(editor.range(null, 4), null);
  assert.equal(editor.range({ anchor: 0, head: 0 }, 0), null);
});

test('a selection keeps its direction when it is clamped', () => {
  assert.deepEqual(editor.clampSelection({ anchor: 0, head: 9 }, 3), { anchor: 0, head: 2 });
  assert.deepEqual(editor.clampSelection({ anchor: 9, head: 0 }, 3), { anchor: 2, head: 0 });
  assert.equal(editor.clampSelection({ anchor: 0, head: 1 }, 0), null);
});

test('a range of one block counts as one', () => {
  assert.equal(editor.rangeSize({ anchor: 2, head: 2 }, 4), 1);
  assert.equal(editor.rangeSize({ anchor: 0, head: 3 }, 4), 4);
  assert.equal(editor.rangeSize(null, 4), 0);
});

/* ------------------------------------------------------------ operations */

test('taking a stretch out leaves the rest in order, and the input alone', () => {
  const ids = UNIT.slice();
  assert.deepEqual(editor.removeRange(ids, 1, 2), ['J23119', 'B0015']);
  assert.deepEqual(ids, UNIT);
});

test('a stretch goes in at the gap, and past the end lands at the end', () => {
  assert.deepEqual(editor.insertMany(['a', 'b'], 1, ['x', 'y']), ['a', 'x', 'y', 'b']);
  assert.deepEqual(editor.insertMany(['a', 'b'], 99, ['x']), ['a', 'b', 'x']);
  assert.deepEqual(editor.insertMany(['a', 'b'], null, ['x']), ['a', 'b', 'x']);
});

test('duplicating a stretch lays the copy down right after it and selects the copy', () => {
  const out = editor.duplicateRange(UNIT, 0, 3);
  assert.deepEqual(out.ids, UNIT.concat(UNIT));
  assert.deepEqual([out.from, out.to], [4, 7]);
});

test('moving a stretch to a later gap puts it after what it jumped over', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const out = editor.moveRange(ids, 0, 1, 4);
  assert.deepEqual(out.ids, ['c', 'd', 'a', 'b']);
  assert.deepEqual([out.from, out.to], [2, 3]);
});

test('moving a stretch to an earlier gap puts it in front', () => {
  const out = editor.moveRange(['a', 'b', 'c', 'd'], 2, 3, 0);
  assert.deepEqual(out.ids, ['c', 'd', 'a', 'b']);
  assert.deepEqual([out.from, out.to], [0, 1]);
});

test('a gap inside the stretch itself moves nothing', () => {
  for (const gap of [1, 2, 3]) {
    const out = editor.moveRange(['a', 'b', 'c', 'd'], 1, 2, gap);
    assert.deepEqual(out.ids, ['a', 'b', 'c', 'd']);
    assert.deepEqual([out.from, out.to], [1, 2]);
  }
});

test('a nudge is one step, and stops at each end', () => {
  const right = editor.nudgeRange(['a', 'b', 'c'], 0, 0, 1);
  assert.deepEqual(right.ids, ['b', 'a', 'c']);
  assert.deepEqual([right.from, right.to], [1, 1]);
  const left = editor.nudgeRange(['a', 'b', 'c'], 1, 2, -1);
  assert.deepEqual(left.ids, ['b', 'c', 'a']);
  assert.equal(editor.nudgeRange(['a', 'b'], 0, 1, -1), null);
  assert.equal(editor.nudgeRange(['a', 'b'], 0, 1, 1), null);
});

test('a dropped block finds the nearest gap along the strip', () => {
  const centres = [50, 150, 250];
  assert.equal(editor.nearestGap(centres, 0), 0);
  assert.equal(editor.nearestGap(centres, 99), 1);
  assert.equal(editor.nearestGap(centres, 210), 2);
  assert.equal(editor.nearestGap(centres, 999), 3);
});

/* --------------------------------------------------------------- history */

test('stepping back and forward walks the same path', () => {
  const h = editor.createHistory(10);
  let ids = [];
  editor.record(h, ids);
  ids = ['a'];
  editor.record(h, ids);
  ids = ['a', 'b'];

  assert.equal(editor.canUndo(h), true);
  assert.equal(editor.canRedo(h), false);

  ids = editor.undo(h, ids);
  assert.deepEqual(ids, ['a']);
  ids = editor.undo(h, ids);
  assert.deepEqual(ids, []);
  assert.equal(editor.canUndo(h), false);
  assert.equal(editor.undo(h, ids), null);

  ids = editor.redo(h, ids);
  assert.deepEqual(ids, ['a']);
  ids = editor.redo(h, ids);
  assert.deepEqual(ids, ['a', 'b']);
  assert.equal(editor.redo(h, ids), null);
});

test('a fresh edit throws the forward path away', () => {
  const h = editor.createHistory(10);
  editor.record(h, ['a']);
  const back = editor.undo(h, ['a', 'b']);
  assert.deepEqual(back, ['a']);
  assert.equal(editor.canRedo(h), true);
  editor.record(h, back);
  assert.equal(editor.canRedo(h), false);
});

test('the history holds at its limit, oldest first out', () => {
  const h = editor.createHistory(3);
  for (const n of [1, 2, 3, 4, 5]) editor.record(h, [String(n)]);
  assert.equal(h.past.length, 3);
  assert.deepEqual(h.past[0], ['3']);
});

test('the history never shares a list with its caller', () => {
  const h = editor.createHistory(5);
  const ids = ['a'];
  editor.record(h, ids);
  ids.push('b');
  assert.deepEqual(editor.undo(h, ids), ['a']);
});

/* ------------------------------------------------------------- cassettes */

test('a cassette keeps only parts the library knows, and never comes back empty', () => {
  const made = editor.createCassette({ parts: ['J23119', 'nonsense', 'GFP'], at: 1 });
  assert.deepEqual(made.parts, ['J23119', 'GFP']);
  assert.equal(editor.createCassette({ parts: ['nonsense'] }), null);
  assert.equal(editor.createCassette({}), null);
});

test('an unnamed cassette names itself after its promoter and what it makes', () => {
  assert.equal(editor.suggestName(UNIT), 'Always-on, strong → Green glow');
  assert.equal(editor.suggestName(UNIT, 'lab'), 'J23119 → GFP');
  assert.equal(editor.suggestName(['B0034', 'GFP']), 'Green glow');
  assert.equal(editor.suggestName(['J23119']), 'Always-on, strong');
});

test('a cassette name is trimmed and capped', () => {
  const made = editor.createCassette({ parts: ['GFP'], name: '  my\n  favourite  ' });
  assert.equal(made.name, 'my favourite');
  const long = editor.createCassette({ parts: ['GFP'], name: 'x'.repeat(200) });
  assert.equal(long.name.length, editor.NAME_LIMIT);
});

test('the newest cassette is first, a resave replaces, and the list holds at its limit', () => {
  let list = [];
  for (let i = 0; i < editor.CASSETTE_LIMIT + 4; i++) {
    list = editor.addCassette(list, editor.createCassette({ parts: ['GFP'], name: 'n' + i, at: i }));
  }
  assert.equal(list.length, editor.CASSETTE_LIMIT);
  assert.equal(list[0].name, 'n' + (editor.CASSETTE_LIMIT + 3));

  const again = editor.createCassette({ id: list[2].id, parts: ['RFP'], name: 'again' });
  list = editor.addCassette(list, again);
  assert.equal(list[0].name, 'again');
  assert.equal(list.filter(function (e) { return e.id === again.id; }).length, 1);

  list = editor.removeCassette(list, again.id);
  assert.equal(list.some(function (e) { return e.id === again.id; }), false);
});

test('cassettes survive a round trip, and rubbish in storage reads as nothing', () => {
  const list = [editor.createCassette({ parts: UNIT, name: 'glow', at: 7 })];
  const back = editor.readCassettes(editor.writeCassettes(list));
  assert.equal(back.length, 1);
  assert.deepEqual(back[0].parts, UNIT);
  assert.equal(back[0].name, 'glow');
  assert.deepEqual(editor.readCassettes('{not json'), []);
  assert.deepEqual(editor.readCassettes(null), []);
  assert.deepEqual(editor.readCassettes('{"cassettes":[{"parts":["nope"]}]}'), []);
});

test('a cassette says which of its parts the bench has not got', () => {
  const entry = editor.createCassette({ parts: UNIT });
  assert.deepEqual(editor.missingFrom(entry, new Set(UNIT)), []);
  assert.deepEqual(editor.missingFrom(entry, new Set(['J23119', 'B0034'])), ['GFP', 'B0015']);
  assert.deepEqual(editor.missingFrom(entry, ['J23119', 'B0034', 'GFP', 'B0015']), []);
});

/* --------------------------------------------------------------- inspect */

test('inspecting a gene says what it makes and what drives it', () => {
  const out = editor.inspect(UNIT, 2, {});
  assert.equal(out.title, 'Green glow');
  assert.equal(out.unit, 1);
  assert.ok(out.lines.some((l) => l.includes('Makes GFP')));
  assert.ok(out.lines.some((l) => l.includes('Untagged')));
  assert.deepEqual(out.notes, []);
});

test('inspecting a tagged gene reports its half life', () => {
  const ids = ['J23119', 'B0034', 'GFP', 'LVA', 'B0015'];
  const out = editor.inspect(ids, 2, {});
  assert.ok(out.lines.some((l) => /half gone every 2 minutes/.test(l)));
  const tag = editor.inspect(ids, 3, {});
  assert.ok(tag.lines.some((l) => /2 minutes/.test(l)));
});

test('a gene driven through a leaky stopper is told so', () => {
  const ids = ['J23119', 'B0034', 'GFP', 'B0010', 'J23117', 'B0034', 'RFP', 'B0015'];
  const out = editor.inspect(ids, 6, {});
  assert.ok(out.lines.some((l) => /Driven by/.test(l)), out.lines.join(' | '));
});

test('inspecting a block before any promoter says it does nothing', () => {
  const out = editor.inspect(['B0034', 'GFP', 'J23119'], 0, {});
  assert.equal(out.unit, null);
  assert.ok(out.lines[0].includes('no stretch'));
});

test('a block the checker flagged carries that note', () => {
  const out = editor.inspect(['J23119', 'GFP', 'B0015'], 1, {});
  assert.equal(out.notes.length, 1);
  assert.equal(out.notes[0].kind, 'error');
  assert.ok(out.notes[0].text.includes('Volume'));
});

test('a promoter is described by how it is held', () => {
  assert.ok(editor.inspect(UNIT, 0, {}).lines.some((l) => /all the time/.test(l)));
  assert.ok(editor.inspect(['pLac', 'B0034', 'GFP'], 0, {}).lines.some((l) => /LacI/.test(l)));
});

test('inspecting an empty gap gives nothing back', () => {
  assert.equal(editor.inspect([], 0, {}), null);
  assert.equal(editor.inspect(UNIT, 99, {}), null);
});

test('every block of a stretch belongs to it, the stopper included', () => {
  const engine = require('../js/engine.js');
  const tree = engine.parse(['J23119', 'B0034', 'GFP', 'LVA', 'B0015']);
  assert.deepEqual(editor.blocksOf(tree.units[0]).sort((a, b) => a - b), [0, 1, 2, 3, 4]);
});

test('a clicked block swaps for a part that does the same job, and only then', () => {
  const typeOf = (id) => ({ J23119: 'promoter', pLac: 'promoter', B0034: 'rbs', GFP: 'cds' })[id];
  const ids = ['J23119', 'B0034', 'GFP'];
  assert.deepEqual(editor.swapIn(ids, 0, 'pLac', typeOf), ['pLac', 'B0034', 'GFP']);
  assert.equal(editor.swapIn(ids, 1, 'pLac', typeOf), null, 'a starter does not replace a Volume');
  assert.equal(editor.swapIn(ids, null, 'pLac', typeOf), null, 'nothing clicked, nothing swapped');
  assert.equal(editor.swapIn(ids, 0, 'J23119', typeOf), null, 'the same part is not a swap');
  assert.deepEqual(ids, ['J23119', 'B0034', 'GFP'], 'the list it was given is left alone');
});
