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
