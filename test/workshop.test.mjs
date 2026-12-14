/*
 * The level workshop (js/workshop.js): templates, the snag check, share codes, the
 * daily puzzle (always solvable) and the "beat my best" records.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const W = require('../js/workshop.js');
const words = require('../js/words.js');
const profiles = require('../js/profiles.js');

const NIGHT = ['pDawn', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'];
const ANSWERS = {
  band: ['J23106', 'B0034', 'GFP', 'B0015'],
  switch: ['pLac', 'B0034', 'GFP', 'B0015'],
  pair: ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'],
  lean: ['J23119', 'B0034', 'GFP', 'B0015'],
  sense: NIGHT,
};

function puzzleFor(id, params) {
  const t = W.templateById(id);
  return W.sanitise({
    template: id, params: Object.assign({}, t.params, params || {}),
    parts: ANSWERS[id].concat(['B0032', 'J23119']), best: ANSWERS[id].length,
  });
}

test('every template makes goals, a short brief, and judges a real answer', () => {
  for (const t of W.TEMPLATES) {
    const tweak = t.id === 'band' ? { lo: 10, hi: 3000 } : t.id === 'lean' ? { lo: 100, blocks: 6 } : null;
    const p = puzzleFor(t.id, tweak);
    assert.ok(W.goalsFor(p).length > 0, t.id);
    assert.ok(words.count(W.briefOf(p)) <= words.LIMIT, W.briefOf(p));
    assert.equal(W.judge(p, ANSWERS[t.id]).solved, true, t.id + ' answer fails');
    assert.equal(W.judge(p, []).solved, false, t.id + ' solved by nothing');
  }
});

test('a lean puzzle refuses a build over its block budget', () => {
  const p = puzzleFor('lean', { lo: 100, blocks: 3 });
  assert.equal(W.judge(p, ANSWERS.lean).solved, false);
  assert.equal(W.judge(puzzleFor('lean', { lo: 100, blocks: 4 }), ANSWERS.lean).solved, true);
});

test('a switch puzzle needs both dishes to be right', () => {
  const p = puzzleFor('switch');
  assert.equal(W.judge(p, ['pLac', 'B0034', 'GFP', 'B0015']).solved, true);
  assert.equal(W.judge(p, ['J23119', 'B0034', 'GFP', 'B0015']).solved, false, 'an always-on circuit passed a switch');
});

test('anything from outside is tidied up, and nonsense is refused', () => {
  assert.equal(W.sanitise({ template: 'nope' }), null);
  const p = W.sanitise({
    title: 'A <script> name that runs on and on and on', template: 'band',
    params: { colour: 'mauve', lo: 500, hi: 100 }, parts: ['GFP', 'GFP', 'nosuchpart', 'B0015'],
    best: 999, author: 'Felix99',
  });
  assert.ok(p.title.length <= 28);
  assert.equal(/[<>]/.test(p.title), false);
  assert.equal(p.params.colour, 'green');
  assert.ok(p.params.hi > p.params.lo);
  assert.deepEqual(p.parts, ['GFP', 'B0015']);
  assert.equal(p.best, null);
  assert.equal(p.author, 'Felix');
});

test('the snag check names what the drawer cannot do', () => {
  const bare = W.sanitise({ template: 'band', params: { colour: 'red' }, parts: ['GFP', 'B0015'] });
  const snags = W.snags(bare);
  assert.ok(snags.some((s) => /starter/.test(s)), snags.join('; '));
  assert.ok(snags.some((s) => /red/.test(s)), snags.join('; '));
  assert.equal(W.snags(puzzleFor('band')).length, 0);
  const noFeel = W.sanitise({ template: 'switch', params: { chemical: 'IPTG' }, parts: ['J23119', 'B0034', 'GFP', 'B0015'] });
  assert.ok(W.snags(noFeel).some((s) => /IPTG/.test(s)));
  assert.ok(W.snags(W.sanitise({ template: 'sense', params: { sense: 'light' }, parts: ['J23119', 'B0034', 'GFP', 'B0015'] })).some((s) => /light/.test(s)));
});

test('a proven puzzle travels as a code, and a broken code is refused', () => {
  const p = W.sanitise({
    title: 'Night light', template: 'sense', params: { colour: 'green', sense: 'light', when: 'low' },
    parts: NIGHT.concat(['J23119']), best: 9, author: 'Felix',
  });
  const code = W.encode(p);
  assert.match(code, /^PZL-/);
  const got = W.decode('have a go at this one: ' + code + ' good luck');
  assert.equal(got.ok, true, got.error);
  assert.deepEqual(got.puzzle, p);
  assert.equal(W.decode(W.linkFor(p, 'https://example.com/index.html')).ok, true);
  const typo = code.slice(0, 8) + (code[8] === 'a' ? 'b' : 'a') + code.slice(9);
  assert.equal(W.decode(typo).error, 'check');
  assert.equal(W.decode(code.slice(0, -4)).error, 'none', 'a code cut short has no code in it');
  assert.equal(W.decode('no code here').error, 'none');
  assert.equal(W.decode(code, (id) => id !== 'pDawn').error, 'unknown');
  /* A draft nobody has solved cannot be shared. */
  assert.equal(W.encode(Object.assign({}, p, { best: null })), '');
});

test('each template survives the round trip', () => {
  for (const t of W.TEMPLATES) {
    const p = puzzleFor(t.id);
    const got = W.decode(W.encode(p));
    assert.equal(got.ok, true, t.id + ': ' + got.error);
    assert.deepEqual(got.puzzle, p, t.id);
  }
});

test('a year of daily puzzles can all be solved by the answer they were built from', () => {
  const kinds = new Set();
  for (let i = 0; i < 400; i++) {
    const key = W.dateKey(new Date(2027, 0, 1 + i));
    const day = W.dailyFor(key);
    assert.equal(W.judge(day.puzzle, day.answer).solved, true, key + ': ' + W.briefOf(day.puzzle));
    assert.ok(day.puzzle.best > 0, key + ' has no par');
    assert.ok(words.count(W.briefOf(day.puzzle)) <= words.LIMIT, W.briefOf(day.puzzle));
    for (const id of day.answer) assert.ok(day.puzzle.parts.includes(id), key + ' drawer lacks ' + id);
    kinds.add(day.puzzle.template);
  }
  assert.equal(kinds.size, W.TEMPLATES.length, 'some kinds never come up');
});

test('the same date always gives the same puzzle, and neighbouring dates differ', () => {
  const a = W.dailyFor('2027-03-04');
  assert.deepEqual(a.puzzle, W.dailyFor('2027-03-04').puzzle);
  let same = 0;
  for (let i = 0; i < 30; i++) {
    const one = W.dailyFor(W.dateKey(new Date(2027, 2, 1 + i)));
    const next = W.dailyFor(W.dateKey(new Date(2027, 2, 2 + i)));
    if (W.idOf(one.puzzle) === W.idOf(next.puzzle)) same += 1;
  }
  assert.ok(same < 8, same + ' days in a row repeated');
});

test('records keep your puzzles, theirs, and the best to beat', () => {
  let record = W.emptyRecord();
  const mine = puzzleFor('band');
  record = W.keep(record, mine);
  assert.equal(record.mine.length, 1);
  /* Editing a kept puzzle replaces it rather than piling up. */
  const edited = W.sanitise(Object.assign({}, mine, { title: 'Rename' }));
  record = W.keep(record, edited, W.idOf(mine));
  assert.equal(record.mine.length, 1);
  assert.equal(record.mine[0].title, 'Rename');

  const theirs = W.sanitise(Object.assign({}, puzzleFor('pair'), { best: 8, author: 'Mirren' }));
  let out = W.receive(record, theirs);
  assert.equal(out.added, true);
  record = out.record;
  out = W.receive(record, theirs);
  assert.equal(out.added, false);
  assert.equal(out.record.got.length, 1);
  /* Your own puzzle coming back to you is not added twice. */
  assert.equal(W.receive(record, edited).mine, true);

  const id = W.idOf(theirs);
  let posted = W.post(record, id, 10, theirs.best);
  assert.deepEqual([posted.first, posted.beatTheirs], [true, false]);
  record = posted.record;
  posted = W.post(record, id, 6, theirs.best);
  assert.deepEqual([posted.improved, posted.beatTheirs], [true, true]);
  assert.equal(posted.record.best[id], 6);
  /* A worse run never replaces your best. */
  assert.equal(W.post(posted.record, id, 12, theirs.best).record.best[id], 6);
});

test('a saved record is read back, and rubbish in it is dropped', () => {
  const record = W.keep(W.emptyRecord(), puzzleFor('band'));
  const back = W.sanitiseRecord(JSON.parse(JSON.stringify(record)));
  assert.deepEqual(back.mine, record.mine);
  const dirty = W.sanitiseRecord({ mine: [{ template: 'nope' }], got: 'lots', best: { 'w1': 'many', 'bad key!': 3, ok: 4 }, daily: null });
  assert.deepEqual(dirty.mine, []);
  assert.deepEqual(dirty.got, []);
  assert.deepEqual(Object.keys(dirty.best), ['ok']);
});

test('the workshop is pure, offline, and carried between players', () => {
  const src = readFileSync(new URL('../js/workshop.js', import.meta.url), 'utf8');
  for (const word of ['document', 'window.', 'localStorage', 'fetch(', 'XMLHttpRequest', 'WebSocket']) {
    assert.equal(src.includes(word), false, 'js/workshop.js mentions ' + word);
  }
  const ui = readFileSync(new URL('../js/workshop-ui.js', import.meta.url), 'utf8');
  for (const word of ['fetch(', 'XMLHttpRequest', 'WebSocket']) {
    assert.equal(ui.includes(word), false, 'js/workshop-ui.js mentions ' + word);
  }
  assert.ok(profiles.PLAYER_KEYS.includes('splice.workshop.v1'), 'the record is not a per-player key');
});
