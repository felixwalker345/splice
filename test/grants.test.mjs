/*
 * Grant season: terms, the panel's marks, funding and the campus. Run with:  node --test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import grants from '../js/grants.js';
import coins from '../js/coins.js';

test('rules are pure: no document, window or storage', () => {
  const src = readFileSync(new URL('../js/grants.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''");
  assert.doesNotMatch(src, /\b(document|window|localStorage)\b/);
});

test('a term is three levels passed, and terms are named in order', () => {
  assert.equal(grants.termOf(0), 0);
  assert.equal(grants.termOf(2), 0);
  assert.equal(grants.termOf(3), 1);
  assert.equal(grants.termName(0), 'Michaelmas term, year 1');
  assert.equal(grants.termName(3), 'Michaelmas term, year 2');
});

test('the marks add to 100 and a perfect term pays the most', () => {
  assert.equal(grants.CRITERIA.reduce((n, c) => n + c.weight, 0), 100);
  const best = grants.review({ stars: 99, badges: 99, contracts: 99, creatures: 99 });
  assert.equal(best.score, 100);
  assert.equal(best.grade.id, 'outstanding');
  const none = grants.review({});
  assert.equal(none.score, 0);
  assert.equal(none.grade.id, 'promising', 'nobody fails a review');
  assert.equal(none.funding, grants.FUNDING_FLOOR);
  assert.ok(best.funding > none.funding);
  for (const line of best.lines) assert.ok(line.remark.length > 10, line.id + ' has a remark');
});

test('more work never scores less', () => {
  let last = -1;
  for (let s = 0; s <= 9; s++) {
    const r = grants.review({ stars: s, badges: 1, contracts: 0, creatures: 1 });
    assert.ok(r.score >= last);
    last = r.score;
  }
});

test('an old save starts its first term now, without back pay', () => {
  const r = grants.begin(null, 10);
  assert.equal(r.reviewed, 3);
  assert.equal(grants.close(r, 11).review, null);
  const out = grants.close(r, 12);
  assert.ok(out.review);
  assert.equal(out.term, 3);
});

test('closing a term pays funding once, resets the tally and keeps history', () => {
  let r = grants.begin(null, 0);
  r = grants.tallyUp(r, 'stars', 7);
  r = grants.tallyUp(r, 'creatures', 2);
  const out = grants.close(r, 3);
  assert.ok(out.review);
  assert.equal(out.record.funds, out.review.funding);
  assert.equal(out.record.tally.stars, 0);
  assert.equal(out.record.history.length, 1);
  assert.equal(grants.close(out.record, 3).review, null, 'the same term is not paid twice');
});

test('building spends funding, refuses when poor or twice, and bonuses follow', () => {
  let r = grants.sanitise({ started: true, funds: 20 });
  const poor = grants.build(r, 'greenhouse');
  assert.equal(poor.ok, false);
  assert.equal(poor.reason, 'poor');
  const ok = grants.build(r, 'kettle');
  assert.equal(ok.ok, true);
  assert.equal(ok.record.funds, 5);
  assert.equal(grants.build(ok.record, 'kettle').reason, 'owned');
  assert.equal(grants.bonusFor(ok.record, 'vigour'), 0.03);
  assert.deepEqual(grants.bonuses(ok.record), { vigour: 0.03 });
});

test('campus bonuses use kinds the shop already reads, and the shop adds them in', () => {
  const kinds = new Set(coins.SETS.map((s) => s.bonus.kind));
  for (const c of grants.CAMPUS) if (c.bonus) assert.ok(kinds.has(c.bonus.kind), c.id);
  const purse = coins.earn(null, 0);
  assert.equal(coins.bonusFor(purse, 'hints'), 0);
  assert.equal(coins.bonusFor(Object.assign({}, purse, { campus: { hints: 0.15 } }), 'hints'), 0.15);
  const wider = coins.stallFor('2026-12-20', Object.assign({}, purse, { campus: { stall: 1 } }));
  assert.equal(wider.size, coins.STALL_SIZE + 1);
  assert.ok(!JSON.stringify(coins.serialise(Object.assign({}, purse, { campus: { coins: 1 } }))).includes('campus'), 'never saved');
});

test('a mangled record comes back safe', () => {
  const r = grants.sanitise({ funds: -5, owned: { kettle: 1, nonsense: true }, tally: { stars: 'x' }, history: [{ score: 900 }] });
  assert.equal(r.funds, 0);
  assert.deepEqual(r.owned, { kettle: true });
  assert.equal(r.tally.stars, 0);
  assert.equal(r.history[0].score, 100);
});
