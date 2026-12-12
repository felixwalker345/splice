/*
 * Tests for coins, the shop, and the lab assistant. Run with:  node --test
 *
 * Coins are the only thing in the game that can be spent, so the two things worth
 * proving are that nothing is ever paid twice and that nothing can be bought for less
 * than it costs. The rest is making sure a mangled store makes a poor player rather
 * than a broken page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import coins from '../js/coins.js';
import assistant from '../js/assistant.js';
import parts from '../js/parts.js';
import engine from '../js/engine.js';

/* --------------------------------------------------------------- payouts */

test('a first clear pays the pass, its stars, and nothing twice', () => {
  const first = coins.payForRun(
    { passed: true, stars: 1, starsGained: 1, starsHeld: 1 },
    { wasPassed: false }
  );
  assert.deepEqual(first.map((l) => l.reason), ['pass', 'star']);
  assert.equal(coins.totalOf(first), coins.PAY.pass + coins.PAY.star);

  /* The same level cleared again, with nothing new, pays nothing at all. */
  const again = coins.payForRun(
    { passed: true, stars: 1, starsGained: 0, starsHeld: 1 },
    { wasPassed: true }
  );
  assert.deepEqual(again, []);
});

test('the run that completes three stars pays the bonus, once', () => {
  const lifted = coins.payForRun(
    { passed: true, stars: 3, starsGained: 2, starsHeld: 3 },
    { wasPassed: true }
  );
  assert.deepEqual(lifted.map((l) => l.reason), ['star', 'perfect']);
  assert.equal(coins.totalOf(lifted), coins.PAY.star * 2 + coins.PAY.perfect);

  const held = coins.payForRun(
    { passed: true, stars: 3, starsGained: 0, starsHeld: 3 },
    { wasPassed: true }
  );
  assert.deepEqual(held, [], 'holding three stars pays nothing on a later run');
});

test('a chapter finale pays on top, and only on the clear', () => {
  const boss = coins.payForRun(
    { passed: true, stars: 1, starsGained: 1, starsHeld: 1 },
    { wasPassed: false, boss: true }
  );
  assert.ok(boss.some((l) => l.reason === 'boss'));
  const second = coins.payForRun(
    { passed: true, stars: 2, starsGained: 1, starsHeld: 2 },
    { wasPassed: true, boss: true }
  );
  assert.ok(!second.some((l) => l.reason === 'boss'));
});

test('a failed run pays nothing', () => {
  assert.deepEqual(coins.payForRun({ passed: false, stars: 0, starsGained: 0 }, {}), []);
  assert.deepEqual(coins.payForRun(null, {}), []);
});

/* ---------------------------------------------------------------- buying */

test('nothing can be bought without the coins for it', () => {
  const poor = coins.earn(null, 10);
  const tried = coins.buy(poor, 'poster-palette');
  assert.equal(tried.ok, false);
  assert.equal(tried.reason, 'poor');
  assert.equal(tried.record.coins, 10, 'a refused purchase takes nothing');
  assert.equal(coins.owns(tried.record, 'poster-palette'), false);
});

test('buying takes the price once, and the item is kept', () => {
  const rich = coins.earn(null, 500);
  const bought = coins.buy(rich, 'poster-palette');
  const price = coins.priceFor(rich, 'poster-palette');
  assert.equal(bought.ok, true);
  assert.equal(bought.record.coins, 500 - price);
  assert.equal(bought.record.spent, price);
  assert.ok(coins.owns(bought.record, 'poster-palette'));

  const twice = coins.buy(bought.record, 'poster-palette');
  assert.equal(twice.ok, false);
  assert.equal(twice.reason, 'owned');
  assert.equal(twice.record.coins, bought.record.coins, 'buying it again costs nothing');
});

test('buying a decoration puts it up in its slot', () => {
  const rich = coins.earn(null, 500);
  const bought = coins.buy(rich, 'plant-cactus');
  assert.equal(coins.placedIn(bought.record, 'bench').id, 'plant-cactus');
  assert.equal(coins.placedIn(bought.record, 'wall'), null);
});

test('a slot holds one decoration, and the player chooses which', () => {
  let r = coins.earn(null, 500);
  r = coins.buy(r, 'poster-palette').record;
  r = coins.buy(r, 'poster-cell').record;
  assert.equal(coins.placedIn(r, 'wall').id, 'poster-cell', 'the newest goes up');
  r = coins.place(r, 'poster-palette');
  assert.equal(coins.placedIn(r, 'wall').id, 'poster-palette');
  r = coins.clear(r, 'wall');
  assert.equal(coins.placedIn(r, 'wall'), null, 'a slot can be bare again');
  assert.ok(coins.owns(r, 'poster-palette'), 'taking it down is not throwing it out');
});

test('a decoration that is not owned cannot be put up', () => {
  const r = coins.place(coins.sanitise(null), 'poster-cell');
  assert.equal(coins.placedIn(r, 'wall'), null);
});

test('spending refuses rather than going below nothing', () => {
  const r = coins.earn(null, 10);
  const no = coins.spend(r, 20);
  assert.equal(no.ok, false);
  assert.equal(no.short, 10);
  assert.equal(no.record.coins, 10);
  const yes = coins.spend(r, 10);
  assert.equal(yes.ok, true);
  assert.equal(yes.record.coins, 0);
  assert.equal(yes.record.spent, 10);
});

test('every item in the shop is one the rest of the game can honour', () => {
  const slots = coins.SLOTS.map((s) => s.id);
  const hats = new Set();
  for (const item of coins.ITEMS) {
    assert.ok(item.price > 0, item.id + ' costs something');
    assert.ok(item.name && item.desc, item.id + ' says what it is');
    assert.ok(['decoration', 'hat', 'part', 'service'].includes(item.kind), item.id + ' has a kind');
    if (item.kind === 'decoration') {
      assert.ok(slots.includes(item.slot), item.id + ' sits in a slot that exists');
    }
    if (item.kind === 'part') {
      const part = parts.getPart(item.part);
      assert.ok(part, item.id + ' names a real part');
      assert.ok(part.collectable, item.id + ' sells a collectable part, not a lesson part');
    }
    if (item.kind === 'hat') {
      assert.ok(!hats.has(item.hat), item.hat + ' is sold once');
      hats.add(item.hat);
    }
  }
  /* Every slot has something to put in it, or the slot is pointless. */
  for (const slot of coins.SLOTS) {
    assert.ok(coins.itemsForSlot(slot.id).length > 0, slot.id + ' has stock');
  }
});

test('a part bought in the shop lands in the palette, and a hat on the creature', () => {
  let r = coins.earn(null, 900);
  r = coins.buy(r, 'part-B0030').record;
  r = coins.buy(r, 'hat-crown').record;
  assert.deepEqual(coins.boughtParts(r), ['B0030']);
  assert.deepEqual(coins.boughtHats(r), ['crown']);
});

/* --------------------------------------------------------------- storage */

test('a mangled store makes a poor player, not a broken one', () => {
  const r = coins.sanitise({
    coins: 'lots',
    earned: -5,
    spent: NaN,
    owned: { 'poster-palette': true, 'not-a-thing': true },
    placed: { wall: 'not-a-thing', bench: 'poster-palette', ceiling: 'lamp-neon' },
  });
  assert.equal(r.coins, 0);
  assert.ok(coins.owns(r, 'poster-palette'));
  assert.equal(coins.owns(r, 'not-a-thing'), false);
  assert.equal(coins.placedIn(r, 'wall'), null, 'an unknown decoration is not up');
  assert.equal(coins.placedIn(r, 'bench'), null, 'a poster is not on the bench');
  assert.equal(coins.placedIn(r, 'ceiling'), null, 'an unowned lamp is not on');
});

test('a record survives a trip through storage unchanged', () => {
  let r = coins.earn(null, 400);
  r = coins.buy(r, 'lamp-neon').record;
  const back = coins.sanitise(JSON.parse(JSON.stringify(coins.serialise(r))));
  assert.deepEqual(back, coins.sanitise(r));
});

test('earning cannot pass the purse limit', () => {
  const r = coins.earn(null, coins.PURSE_LIMIT + 1000);
  assert.equal(r.coins, coins.PURSE_LIMIT);
});

/* ------------------------------------------------------- the assistant */

test('her hints cost more as she sells them', () => {
  assert.equal(assistant.priceFor(0, 1), assistant.PRICES[0]);
  assert.equal(assistant.priceFor(1, 1), assistant.PRICES[1]);
  assert.equal(assistant.priceFor(2, 1), assistant.PRICES[2]);
  assert.equal(assistant.priceFor(9, 1), assistant.PRICES[assistant.PRICES.length - 1],
    'past her list, the last price stands');
  assert.ok(assistant.priceFor(1, 1) > assistant.priceFor(0, 1));
});

test('the retainer halves her prices, and never below a coin', () => {
  let r = coins.earn(null, 500);
  assert.equal(coins.hintDiscount(r), 1);
  r = coins.buy(r, 'assistant-retainer').record;
  assert.equal(coins.hintDiscount(r), 0.5);
  assert.equal(assistant.priceFor(0, 0.5), Math.ceil(assistant.PRICES[0] / 2));
  assert.ok(assistant.priceFor(0, 0.0001) >= 1);
});

test('she only sells the hints a level actually has', () => {
  const level = { id: 1, hints: ['one', 'two'] };
  assert.equal(assistant.leftFor(level, 0), 2);
  assert.equal(assistant.hintFor(level, 0), 'one');
  assert.equal(assistant.hintFor(level, 1), 'two');
  assert.equal(assistant.hintFor(level, 2), null);
  assert.equal(assistant.leftFor(level, 5), 0);
  assert.equal(assistant.leftFor({ id: 0, hints: [] }, 0), 0, 'the sandbox has nothing to sell');
});

test('her record counts hints per level and survives storage', () => {
  let rec = assistant.sanitise(null);
  rec = assistant.recordHint(rec, 3, 20);
  rec = assistant.recordHint(rec, 3, 30);
  rec = assistant.recordHint(rec, 4, 20);
  assert.equal(assistant.boughtOn(rec, 3), 2);
  assert.equal(assistant.boughtOn(rec, 4), 1);
  assert.equal(assistant.boughtOn(rec, 9), 0);
  assert.equal(rec.paid, 70);
  const back = assistant.sanitise(JSON.parse(JSON.stringify(rec)));
  assert.deepEqual(back, rec);
  const junk = assistant.sanitise({ bought: { 3: -2, 4: 'two' }, paid: 'lots' });
  assert.deepEqual(Object.keys(junk.bought), []);
  assert.equal(junk.paid, 0);
});

test('her read-out says what the construct does and never what to build', () => {
  const construct = ['J23119', 'B0034', 'GFP', 'B0015'];
  const validation = engine.validate(construct, {});
  const result = engine.simulate(construct, { chemicals: {} });
  const lines = assistant.readOut({
    construct: construct,
    validation: validation,
    result: result,
    onAbove: parts.CONSTANTS.onAbove,
    offBelow: parts.CONSTANTS.offBelow,
  });
  const text = lines.join(' ');
  assert.match(text, /GFP settles at \d+ AU/);
  assert.match(text, /load on the cell is/);
  for (const word of ['should', 'try', 'instead', 'swap']) {
    assert.ok(!text.toLowerCase().includes(word), 'she does not tell you what to do: ' + word);
  }
});

test('her read-out copes with an empty or broken bench', () => {
  assert.match(assistant.readOut({ construct: [], validation: {} })[0], /nothing on the bench/i);
  const broken = ['B0034', 'GFP'];
  const lines = assistant.readOut({
    construct: broken,
    validation: engine.validate(broken, {}),
    result: null,
  });
  assert.match(lines[0], /will not run yet/i);
});

test('she greets you differently as the lab gets used to you', () => {
  const early = assistant.greeting(1).join(' ');
  const late = assistant.greeting(15).join(' ');
  assert.notEqual(early, late);
  assert.ok(assistant.greeting(999).length > 0, 'she has something to say at any level');
});

/* ------------------------------------------------- the stall, and the sets */

test('the stall is worked out from the date alone, so two players see the same one', () => {
  const purse = coins.sanitise(null);
  const a = coins.stallFor('2026-12-12', purse);
  const b = coins.stallFor('2026-12-12', purse);
  assert.deepEqual(a.offered, b.offered);
  const other = coins.stallFor('2026-12-13', purse);
  assert.notDeepEqual(a.offered, other.offered, 'and tomorrow it has turned over');
});

test('the stall takes a quarter off, and never offers what you already own', () => {
  let purse = coins.sanitise(null);
  const stall = coins.stallFor('2026-12-12', purse);
  assert.ok(stall.deals.length > 0);
  for (const deal of stall.deals) {
    assert.equal(deal.price, Math.max(1, Math.round(deal.was * (1 - coins.STALL_OFF))));
    assert.ok(deal.price < deal.was);
  }
  const first = stall.deals[0].id;
  purse = coins.earn(purse, 9000);
  purse = coins.buy(purse, first, stall).record;
  const later = coins.stallFor('2026-12-12', purse);
  assert.ok(later.offered.indexOf(first) === -1, 'what you own is off the stall');
});

test('a limited piece can only be bought on a day it is out', () => {
  const limited = coins.limitedItems();
  assert.ok(limited.length >= 3, 'there are some rare things to want');
  let purse = coins.earn(coins.sanitise(null), 9000);

  /* Find the day each piece is in, and prove it cannot be had on any other. */
  let found = null;
  for (let day = 0; day < 40 && !found; day++) {
    const key = '2026-12-' + String(day + 1).padStart(2, '0');
    const stall = coins.stallFor(key, purse);
    if (stall.rare) found = { key: key, stall: stall };
  }
  assert.ok(found, 'a limited piece turns up within the month');
  const id = found.stall.rare.id;
  assert.ok(coins.isLimited(id));
  assert.equal(coins.buy(purse, id, null).reason, 'not-today');
  const shut = coins.stallFor('2026-12-13', purse);
  if (shut.rare === null || shut.rare.id !== id) {
    assert.equal(coins.buy(purse, id, shut).reason, 'not-today');
  }
  const done = coins.buy(purse, id, found.stall);
  assert.equal(done.ok, true);
  assert.equal(done.paid, coins.item(id).price, 'rare things are not discounted');
});

test('the limited pieces take it in turns, so a missed one comes round again', () => {
  const purse = coins.sanitise(null);
  const seen = new Set();
  for (let day = 1; day <= 60; day++) {
    const key = '2027-01-' + String(((day - 1) % 28) + 1).padStart(2, '0');
    const stall = coins.stallFor(key, purse);
    if (stall.rare) seen.add(stall.rare.id);
  }
  for (const spec of coins.limitedItems()) {
    assert.ok(seen.has(spec.id), spec.id + ' comes round');
  }
});

test('finishing a set pays its bonus, and an unfinished one pays nothing', () => {
  let purse = coins.earn(coins.sanitise(null), 9000);
  const papers = coins.setById('papers');
  assert.equal(coins.bonusFor(purse, 'coins'), 0);
  for (let i = 0; i < papers.items.length; i++) {
    const before = coins.setProgress(purse, 'papers');
    assert.equal(before.held, i);
    assert.equal(before.complete, false);
    const done = coins.buy(purse, papers.items[i], null);
    assert.equal(done.ok, true);
    purse = done.record;
    if (i < papers.items.length - 1) {
      assert.equal(coins.bonusFor(purse, 'coins'), 0, 'part of a set is worth nothing');
      assert.equal(done.finished.length, 0);
    } else {
      assert.deepEqual(done.finished.map((s) => s.id), ['papers'], 'the last one says so');
    }
  }
  assert.equal(coins.setProgress(purse, 'papers').complete, true);
  assert.equal(coins.bonusFor(purse, 'coins'), papers.bonus.value);
});

test('the plants set makes Priya cheaper, and stacks with her retainer', () => {
  let purse = coins.earn(coins.sanitise(null), 9000);
  assert.equal(coins.hintDiscount(purse), 1);
  for (const id of coins.setById('greenery').items) purse = coins.buy(purse, id, null).record;
  const plants = coins.hintDiscount(purse);
  assert.equal(plants, 0.75);
  purse = coins.buy(purse, 'assistant-retainer', null).record;
  assert.equal(coins.hintDiscount(purse), 0.375, 'both together, not one or the other');
});

test('the lamps set puts one more thing on the stall', () => {
  let purse = coins.earn(coins.sanitise(null), 9000);
  const plain = coins.stallFor('2026-12-14', purse).size;
  assert.equal(plain, coins.STALL_SIZE);
  for (const id of coins.setById('nightshift').items) purse = coins.buy(purse, id, null).record;
  assert.equal(coins.stallFor('2026-12-14', purse).size, coins.STALL_SIZE + 1);
});

test('every set asks only for things the shop sells, and every bonus has a kind', () => {
  const kinds = new Set(['coins', 'hints', 'stall', 'vigour']);
  for (const set of coins.SETS) {
    assert.ok(set.name && set.note, set.id + ' says what it is');
    assert.ok(kinds.has(set.bonus.kind), set.id + ' has a bonus anything can read');
    assert.ok(set.bonus.value > 0);
    for (const id of set.items) {
      const spec = coins.item(id);
      assert.ok(spec, set.id + ' wants ' + id + ', which is on sale');
      assert.ok(!spec.limited, set.id + ' does not hang on a rare piece');
    }
  }
  assert.deepEqual(coins.setsFor(coins.sanitise(null)).map((r) => r.set.id),
    coins.SETS.map((s) => s.id));
});

test('a stall price is only for what is out, and buying on it saves coins', () => {
  const purse = coins.earn(coins.sanitise(null), 9000);
  const stall = coins.stallFor('2026-12-12', purse);
  const deal = stall.deals[0];
  const off = coins.itemsOfKind('decoration').find((i) => !i.limited &&
    stall.offered.indexOf(i.id) === -1);
  assert.equal(coins.priceFor(purse, deal.id, stall), deal.price);
  assert.equal(coins.priceFor(purse, off.id, stall), off.price, 'not on the stall, full price');
  assert.equal(coins.priceFor(purse, deal.id, null), coins.item(deal.id).price);
  const done = coins.buy(purse, deal.id, stall);
  assert.equal(done.paid, deal.price);
  assert.equal(done.saved, deal.was - deal.price);
  assert.equal(done.record.coins, purse.coins - deal.price);
});
