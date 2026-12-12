/*
 * Splice: coins, and the shop they are spent in. Plain data and pure functions, no
 * DOM, no storage, no randomness.
 *
 * Stars and experience measure how well you did. Coins are different: they are what
 * the work paid, and they are spent on things that are nobody's idea of necessary.
 * Keeping them pure here means the prices, the payouts and the stock list can all be
 * tested, and the browser side in js/shop-ui.js only has to draw them.
 *
 * Loaded two ways, with no build step: as a classic script on the shared Splice
 * namespace, and through require() for the tests.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.coins = api;
  }
})(function () {
  'use strict';

  /* --------------------------------------------------------------- payouts

   What a piece of work pays. A star pays the most, because a star is the thing the
   game actually asks for; the rest are small change on top, so that an hour spent in
   the shop is always an hour that was earned at the bench.
  */
  const PAY = Object.freeze({
    pass: 12, //          the first clear of a level
    star: 15, //          each star, the first time it is held
    perfect: 25, //       on top, the run that first takes a level to three stars
    boss: 40, //          on top, the first clear of a chapter's finale
    chaosSurvived: 8, //  the first time a circuit survives a given chaos event
    creature: 6, //       a creature type nobody has grown before
    daily: 20, //         the daily puzzle, solved
    battle: 18, //        a friendly bout won
    secret: 30, //        something hidden, found
  });

  /* The most that can sit in the purse, so a long save cannot overflow anything. */
  const PURSE_LIMIT = 999999;

  /* ------------------------------------------------------------- the stock

   Four kinds of thing, and each kind is bought once and kept:

     part        a collectable part, straight into the palette
     decoration  something for the lab, worn in one of the slots below
     hat         a hat for your creature, drawn by js/creature-view.js
     service     the lab assistant's retainer: cheaper hints from then on

   A decoration names the slot it sits in. One decoration can be shown per slot, and
   buying a second for the same slot is fine: you choose which is up.
  */
  const SLOTS = Object.freeze([
    Object.freeze({ id: 'wall', name: 'The wall', note: 'Above the bench.' }),
    Object.freeze({ id: 'bench', name: 'The bench', note: 'Beside your construct.' }),
    Object.freeze({ id: 'floor', name: 'The floor', note: 'In the corner.' }),
    Object.freeze({ id: 'ceiling', name: 'The ceiling', note: 'Over the lot.' }),
  ]);

  const ITEMS = Object.freeze([
    /* ------------------------------------------------------------- posters */
    Object.freeze({
      id: 'poster-palette',
      kind: 'decoration',
      slot: 'wall',
      name: 'Promoter chart',
      price: 60,
      desc: 'Every starter in the drawer, printed in order of strength. Mostly it hides a stain.',
    }),
    Object.freeze({
      id: 'poster-cell',
      kind: 'decoration',
      slot: 'wall',
      name: 'Cutaway poster',
      price: 90,
      desc: 'A cell the size of a door, with everything labelled. Half the labels are wrong.',
    }),
    Object.freeze({
      id: 'poster-creature',
      kind: 'decoration',
      slot: 'wall',
      name: 'Your first creature',
      price: 140,
      desc: 'Blown up, framed, and slightly flattering.',
    }),
    /* --------------------------------------------------------- the bench */
    Object.freeze({
      id: 'plant-spider',
      kind: 'decoration',
      slot: 'bench',
      name: 'Spider plant',
      price: 50,
      desc: 'Hard to kill, which is the only quality the lab asks of anything.',
    }),
    Object.freeze({
      id: 'plant-cactus',
      kind: 'decoration',
      slot: 'bench',
      name: 'Cactus',
      price: 75,
      desc: 'It has been here longer than anyone. Nobody waters it; it does not seem to mind.',
    }),
    Object.freeze({
      id: 'mug',
      kind: 'decoration',
      slot: 'bench',
      name: 'Chipped mug',
      price: 25,
      desc: 'Says WORLD’S OKAYEST SCIENTIST. Somebody meant it kindly.',
    }),
    /* --------------------------------------------------------- the floor */
    Object.freeze({
      id: 'trophy-wall',
      kind: 'decoration',
      slot: 'floor',
      name: 'Trophy cabinet',
      price: 120,
      desc: 'A glass case for your stars, your achievements and the creatures you have found. ' +
        'It fills itself as you go.',
      trophy: true,
    }),
    Object.freeze({
      id: 'rug',
      kind: 'decoration',
      slot: 'floor',
      name: 'Threadbare rug',
      price: 45,
      desc: 'Covers the bit of floor the last tenant melted.',
    }),
    /* ------------------------------------------------------- the ceiling */
    Object.freeze({
      id: 'lamp-desk',
      kind: 'decoration',
      slot: 'ceiling',
      name: 'Warm lamp',
      price: 70,
      desc: 'A pool of yellow light that makes the whole bench look like somebody chose it.',
    }),
    Object.freeze({
      id: 'lamp-neon',
      kind: 'decoration',
      slot: 'ceiling',
      name: 'Neon tube',
      price: 110,
      desc: 'Hums. Flickers. Entirely worth it.',
    }),
    /* ------------------------------------------------------------- hats */
    Object.freeze({
      id: 'hat-sou-wester',
      kind: 'hat',
      hat: 'sou-wester',
      name: 'Sou’wester',
      price: 80,
      desc: 'For a creature that swims in weather.',
    }),
    Object.freeze({
      id: 'hat-flower',
      kind: 'hat',
      hat: 'flower',
      name: 'Single flower',
      price: 65,
      desc: 'Worn behind where an ear would be, if it had one.',
    }),
    Object.freeze({
      id: 'hat-crown',
      kind: 'hat',
      hat: 'crown',
      name: 'Paper crown',
      price: 150,
      desc: 'From a cracker, three Christmases ago. It has not been off since.',
    }),
    Object.freeze({
      id: 'hat-goggles',
      kind: 'hat',
      hat: 'goggles',
      name: 'Tiny goggles',
      price: 120,
      desc: 'Safety first, even at this size.',
    }),
    /* ------------------------------------------------------------ parts */
    Object.freeze({
      id: 'part-B0030',
      kind: 'part',
      part: 'B0030',
      name: 'Start here, fairly strong',
      price: 160,
      desc: 'A landing pad between the strong one and the medium one. Stores had one left.',
    }),
    Object.freeze({
      id: 'part-J23104',
      kind: 'part',
      part: 'J23104',
      name: 'Always-on, fairly strong',
      price: 180,
      desc: 'Three quarters of full speed, for when full speed is too much.',
    }),
    Object.freeze({
      id: 'part-J23105',
      kind: 'part',
      part: 'J23105',
      name: 'Always-on, gentle',
      price: 180,
      desc: 'A quarter speed. Quietly useful.',
    }),
    /* ---------------------------------------------------------- service */
    Object.freeze({
      id: 'assistant-retainer',
      kind: 'service',
      name: 'Keep the assistant on',
      price: 200,
      desc: 'Priya stops charging you full price. Every hint she sells is half of what it was.',
    }),
  ]);

  const byId = Object.freeze(ITEMS.reduce(function (acc, item) {
    acc[item.id] = item;
    return acc;
  }, Object.create(null)));

  function item(id) {
    return byId[id] || null;
  }

  function itemsOfKind(kind) {
    return ITEMS.filter(function (i) { return i.kind === kind; });
  }

  function itemsForSlot(slot) {
    return ITEMS.filter(function (i) { return i.kind === 'decoration' && i.slot === slot; });
  }

  /* --------------------------------------------------------------- payouts */

  function clamp(n, lo, hi) {
    if (!isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, Math.floor(n)));
  }

  /*
   * What a scored run paid, as a list of lines. outcome is the one app.js hands the run
   * hook: passed, stars, starsGained, starsHeld. `was` is what was true before this
   * run, so a level cannot be paid twice for the same clear: pass pays on the run that
   * first passes, and each star pays once.
   *
   * perLevel is how many stars a level has, and boss says whether this level is a
   * chapter finale. The caller knows both; this does not read the lesson list.
   */
  function payForRun(outcome, options) {
    const opts = options || {};
    const out = [];
    if (!outcome) return out;
    const perLevel = opts.starsPerLevel || 3;
    const firstPass = !!outcome.passed && !opts.wasPassed;
    if (firstPass) {
      out.push({
        reason: 'pass',
        amount: PAY.pass,
        text: 'Level passed for the first time.',
      });
    }
    const gained = clamp(outcome.starsGained || 0, 0, perLevel);
    if (gained > 0) {
      out.push({
        reason: 'star',
        amount: PAY.star * gained,
        text: gained === 1 ? 'A star earned.' : gained + ' stars earned.',
      });
    }
    const held = clamp(outcome.starsHeld === undefined ? outcome.stars : outcome.starsHeld, 0, perLevel);
    if (gained > 0 && held >= perLevel) {
      out.push({
        reason: 'perfect',
        amount: PAY.perfect,
        text: 'All three stars on this level.',
      });
    }
    if (firstPass && opts.boss) {
      out.push({
        reason: 'boss',
        amount: PAY.boss,
        text: 'A chapter finished. The lab notices.',
      });
    }
    return out;
  }

  /* The whole of a list of payout lines, which is what goes into the purse. */
  function totalOf(lines) {
    let sum = 0;
    for (const line of lines || []) sum += clamp(line.amount, 0, PURSE_LIMIT);
    return sum;
  }

  /* --------------------------------------------------------------- buying */

  function owns(record, id) {
    return !!(record && record.owned && record.owned[id]);
  }

  function canAfford(record, id) {
    const spec = item(id);
    if (!spec) return false;
    return (record ? record.coins : 0) >= priceFor(record, spec);
  }

  /*
   * What an item costs this player. Only the assistant's retainer changes a price, and
   * only her hints, so the shop price is the plain one; a hint's price is worked out in
   * js/assistant.js, which asks hintDiscount() below.
   */
  function priceFor(record, spec) {
    const it = typeof spec === 'string' ? item(spec) : spec;
    return it ? it.price : 0;
  }

  /* Half price hints once the retainer is bought. */
  function hintDiscount(record) {
    return owns(record, 'assistant-retainer') ? 0.5 : 1;
  }

  /*
   * Buy an item. Returns a new record and what happened, never changing the one passed
   * in, so a refused purchase cannot half-apply. A decoration is put up in its slot
   * straight away, because that is plainly what buying a poster is for.
   */
  function buy(record, id) {
    const spec = item(id);
    const now = sanitise(record);
    if (!spec) return { record: now, ok: false, reason: 'unknown' };
    if (owns(now, id)) return { record: now, ok: false, reason: 'owned' };
    const price = priceFor(now, spec);
    if (now.coins < price) return { record: now, ok: false, reason: 'poor', short: price - now.coins };
    const next = sanitise(now);
    next.coins = now.coins - price;
    next.spent = clamp(now.spent + price, 0, PURSE_LIMIT);
    next.owned[id] = true;
    if (spec.kind === 'decoration') next.placed[spec.slot] = id;
    return { record: next, ok: true, reason: 'bought', item: spec, paid: price };
  }

  /* Put a decoration up, or take the slot back to bare with a null id. */
  function place(record, id) {
    const next = sanitise(record);
    if (id === null || id === undefined) return next;
    const spec = item(id);
    if (!spec || spec.kind !== 'decoration' || !owns(next, id)) return next;
    next.placed[spec.slot] = id;
    return next;
  }

  function clear(record, slot) {
    const next = sanitise(record);
    if (slot && next.placed[slot]) delete next.placed[slot];
    return next;
  }

  /* What is up in a slot, as an item, or null when the slot is bare. */
  function placedIn(record, slot) {
    const id = record && record.placed ? record.placed[slot] : null;
    return id ? item(id) : null;
  }

  /* Add coins to the purse. Earning is always allowed; the purse simply caps. */
  function earn(record, amount) {
    const next = sanitise(record);
    const n = clamp(amount, 0, PURSE_LIMIT);
    next.coins = clamp(next.coins + n, 0, PURSE_LIMIT);
    next.earned = clamp(next.earned + n, 0, PURSE_LIMIT);
    return next;
  }

  /*
   * Spend coins directly, which is how a hint is paid for: nothing is owned at the end
   * of it. Refuses rather than going below nothing.
   */
  function spend(record, amount) {
    const now = sanitise(record);
    const n = clamp(amount, 0, PURSE_LIMIT);
    if (now.coins < n) return { record: now, ok: false, short: n - now.coins };
    const next = sanitise(now);
    next.coins = now.coins - n;
    next.spent = clamp(now.spent + n, 0, PURSE_LIMIT);
    return { record: next, ok: true, paid: n };
  }

  /* Every part id the shop has sold, for the palette. */
  function boughtParts(record) {
    return ITEMS.filter(function (i) {
      return i.kind === 'part' && owns(record, i.id);
    }).map(function (i) { return i.part; });
  }

  /* Every hat id the shop has sold, for the creature view. */
  function boughtHats(record) {
    return ITEMS.filter(function (i) {
      return i.kind === 'hat' && owns(record, i.id);
    }).map(function (i) { return i.hat; });
  }

  /* --------------------------------------------------------------- storage */

  /*
   * Tidy whatever came out of storage into a record this module will work with.
   * Anything unexpected is dropped rather than trusted, so a hand-edited or ancient
   * save makes a poor player rather than a broken page.
   */
  function sanitise(data) {
    const out = {
      v: 1,
      coins: 0,
      earned: 0,
      spent: 0,
      owned: Object.create(null),
      placed: Object.create(null),
    };
    if (!data || typeof data !== 'object') return out;
    out.coins = clamp(data.coins, 0, PURSE_LIMIT);
    out.earned = clamp(data.earned, 0, PURSE_LIMIT);
    out.spent = clamp(data.spent, 0, PURSE_LIMIT);
    if (data.owned && typeof data.owned === 'object') {
      for (const id of Object.keys(data.owned)) {
        if (data.owned[id] && byId[id]) out.owned[id] = true;
      }
    }
    if (data.placed && typeof data.placed === 'object') {
      for (const slot of SLOTS) {
        const id = data.placed[slot.id];
        const spec = id ? byId[id] : null;
        if (spec && spec.kind === 'decoration' && spec.slot === slot.id && out.owned[id]) {
          out.placed[slot.id] = id;
        }
      }
    }
    /* Earned can never be less than what is in hand plus what has gone out. */
    if (out.earned < out.coins + out.spent) out.earned = clamp(out.coins + out.spent, 0, PURSE_LIMIT);
    return out;
  }

  function serialise(record) {
    const r = sanitise(record);
    return {
      v: 1,
      coins: r.coins,
      earned: r.earned,
      spent: r.spent,
      owned: Object.assign({}, r.owned),
      placed: Object.assign({}, r.placed),
    };
  }

  /* A purse, in words, for a status line. */
  function pretty(n) {
    const c = clamp(n, 0, PURSE_LIMIT);
    return c + (c === 1 ? ' coin' : ' coins');
  }

  return {
    PAY: PAY,
    ITEMS: ITEMS,
    SLOTS: SLOTS,
    PURSE_LIMIT: PURSE_LIMIT,
    STORAGE_KEY: 'splice.coins.v1',
    item: item,
    itemsOfKind: itemsOfKind,
    itemsForSlot: itemsForSlot,
    payForRun: payForRun,
    totalOf: totalOf,
    owns: owns,
    canAfford: canAfford,
    priceFor: priceFor,
    hintDiscount: hintDiscount,
    buy: buy,
    place: place,
    clear: clear,
    placedIn: placedIn,
    earn: earn,
    spend: spend,
    boughtParts: boughtParts,
    boughtHats: boughtHats,
    sanitise: sanitise,
    serialise: serialise,
    pretty: pretty,
  };
});
