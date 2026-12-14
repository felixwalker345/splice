/*
 * The scrapbook keeps itself (js/scrapbook.js): one page per memory, short captions,
 * keepers survive a full book, and the photos stay inside their budget.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const M = require('../js/scrapbook.js');
const words = require('../js/words.js');

const photo = (n) => 'data:image/jpeg;base64,' + 'A'.repeat(n);
const VARS = { colour: 'green', rank: 'Postdoc', festival: 'Festival of Living Light', strain: 'Aliivibrio fischeri',
  name: 'Professor Ode', place: 'the harbour', quest: 'The lost thermometer' };

test('every caption is short and in the player\'s voice, with no braces left', () => {
  for (const kind of Object.keys(M.KINDS)) {
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const w = M.words(kind, VARS, key);
      assert.ok(words.count(w.caption) <= 10, kind + ': ' + w.caption);
      assert.ok(words.count(w.title) <= 5, kind + ': ' + w.title);
      for (const t of [w.title, w.caption, w.line]) assert.ok(!/[{}]/.test(t), t);
      assert.ok(/^(the|lantern|finishing|festival)/i.test(w.line) || w.line.startsWith(VARS.festival), w.line);
    }
  }
});

test('a memory is kept once, and the same key always reads the same', () => {
  let r = M.sanitise(null);
  const a = M.add(r, { kind: 'promotion', key: 'promotion:postdoc', vars: { rank: 'Postdoc' }, day: 4, image: photo(100) });
  assert.ok(a.page);
  assert.equal(a.page.title, 'Postdoc');
  const b = M.add(a.record, { kind: 'promotion', key: 'promotion:postdoc', vars: { rank: 'Postdoc' }, day: 9 });
  assert.equal(b.page, null);
  assert.equal(b.record.pages.length, 1);
  assert.equal(M.words('promotion', VARS, 'k1').caption, M.words('promotion', VARS, 'k1').caption);
  assert.equal(M.add(r, { kind: 'nonsense' }).page, null);
});

test('a full book lets ordinary pages go, never the keepers', () => {
  let r = M.sanitise(null);
  r = M.add(r, { kind: 'first-glow', vars: VARS, day: 1 }).record;
  for (let i = 0; i < M.MAX_PAGES + 10; i += 1) {
    r = M.add(r, { kind: 'quest', key: 'quest:' + i, vars: { quest: 'Job ' + i }, day: 2 + i }).record;
  }
  assert.equal(r.pages.length, M.MAX_PAGES);
  assert.equal(r.pages[0].kind, 'first-glow');
  assert.equal(r.pages[r.pages.length - 1].key, 'quest:' + (M.MAX_PAGES + 9));
});

test('photos stay inside the budget: old ones fade to words, the newest keeps its photo', () => {
  let r = M.sanitise(null);
  for (let i = 0; i < 25; i += 1) {
    r = M.add(r, { kind: 'quest', key: 'q' + i, vars: { quest: 'Q' + i }, day: i + 1, image: photo(M.IMAGE_MAX - 30) }).record;
  }
  assert.ok(M.imageChars(r) <= M.IMAGE_BUDGET + M.IMAGE_MAX);
  assert.ok(r.pages[r.pages.length - 1].image);
  assert.equal(r.pages[0].image, null);
  assert.equal(r.pages.length, 25);
});

test('the seam for the ending: memories oldest first, with a when', () => {
  let r = M.sanitise(null);
  r = M.add(r, { kind: 'first-glow', vars: VARS, day: 2 }).record;
  r = M.add(r, { kind: 'relit', day: 30 }).record;
  const m = M.memories(r);
  assert.deepEqual(m.map((x) => x.kind), ['first-glow', 'relit']);
  assert.equal(m[1].when, 'Day 30');
  for (const x of m) for (const k of ['id', 'kind', 'title', 'line', 'when', 'day']) assert.ok(k in x, k);
});

test('a broken save comes back clean, and junk images are refused', () => {
  assert.deepEqual(M.sanitise('nope').pages, []);
  const r = M.sanitise({ pages: [{ kind: 'relit', key: 'relit', image: 'javascript:alert(1)' }, { kind: 'bogus', key: 'x' }, null] });
  assert.equal(r.pages.length, 1);
  assert.equal(r.pages[0].image, null);
});

test('photos yellow with age, and spreads pair the pages', () => {
  assert.equal(M.ageOf({ day: 5 }, 5), 0);
  assert.equal(M.ageOf({ day: 1 }, 200), 1);
  let r = M.sanitise(null);
  for (const k of ['first-glow', 'relit', 'glow-off']) r = M.add(r, { kind: k, vars: VARS }).record;
  const s = M.spreads(r);
  assert.equal(s.length, 2);
  assert.equal(s[1][1], null);
});

test('the scrapbook is saved per player and loaded on the page', () => {
  const profiles = require('../js/profiles.js');
  assert.ok(profiles.PLAYER_KEYS.includes(M.KEY));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('js/scrapbook.js') < html.indexOf('js/scrapbook-ui.js'));
  assert.ok(html.includes('css/scrapbook.css'));
});
