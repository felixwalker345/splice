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
      price: 35,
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
      price: 55,
      desc: 'Covers the bit of floor the last tenant melted.',
    }),
    Object.freeze({
      id: 'stool',
      kind: 'decoration',
      slot: 'floor',
      name: 'A good stool',
      price: 85,
      desc: 'Three legs, one of them shorter. You stop noticing after a week.',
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
    /*
     * Limited stock. Stores will not order these: they turn up on the stall for a
     * day and then they are gone again, which is the only reason anybody wants them.
     * `limited` means a thing cannot be bought unless it is on the stall today.
     */
    Object.freeze({
      id: 'photo-ode',
      kind: 'decoration',
      slot: 'wall',
      name: 'Signed photograph',
      price: 240,
      limited: true,
      desc: 'Professor Ode, mid-sentence, holding a plate. Signed to somebody whose name ' +
        'has been crossed out and replaced with yours.',
    }),
    Object.freeze({
      id: 'meteorite',
      kind: 'decoration',
      slot: 'bench',
      name: 'Chip of meteorite',
      price: 280,
      limited: true,
      desc: 'In a little case, with a label nobody can read. Older than the building, ' +
        'the city, and the argument about the thermostat.',
    }),
    Object.freeze({
      id: 'lamp-lava',
      kind: 'decoration',
      slot: 'ceiling',
      name: 'Lava lamp',
      price: 260,
      limited: true,
      desc: 'Hung from the ceiling, which is not what it was designed for. Nobody has ' +
        'got any work done since it went up.',
    }),
    /*
     * The late shop. Sold only to the two ranks past Professor (`rank`), so chapters
     * six and seven have something to spend on: about a thousand coins, which is what a
     * typical player banks after the ordinary list is bought (docs/economy.md).
     */
    Object.freeze({
      id: 'orrery',
      kind: 'decoration',
      slot: 'floor',
      name: 'Brass orrery',
      price: 400,
      rank: 'head-of-department',
      desc: 'The planets on wires, wound by a key. Every head of department has one; ' +
        'none of them has ever said why.',
    }),
    Object.freeze({
      id: 'portrait-oils',
      kind: 'decoration',
      slot: 'wall',
      name: 'The last head, in oils',
      price: 380,
      rank: 'head-of-department',
      desc: 'Your predecessor, gilt-framed and faintly disapproving. It comes with the job ' +
        'if you pay for the frame.',
    }),
    Object.freeze({
      id: 'gown-stand',
      kind: 'decoration',
      slot: 'floor',
      name: 'Gown and tam',
      price: 380,
      rank: 'dean',
      desc: 'Black and gold, on a coat stand by the door, for the days you hand out degrees.',
    }),
    /*
     * Chapter eight's stock, for the lab that has started earning rather than
     * applying. Held behind the last rank, as the two above are.
     */
    Object.freeze({
      id: 'dye-press',
      kind: 'decoration',
      slot: 'floor',
      name: 'A dye press',
      price: 320,
      rank: 'vice-chancellor',
      desc: 'Cast iron, with a wheel, for pressing a batch into cakes the way the dye ' +
        'house does it. It came with the first invoice.',
    }),
    Object.freeze({
      id: 'pigment-shelf',
      kind: 'decoration',
      slot: 'wall',
      name: 'A shelf of pigments',
      price: 300,
      rank: 'vice-chancellor',
      desc: 'Stoppered jars in a row, purple through to orange, every one of them made ' +
        'in this room by something alive.',
    }),
    /*
     * Chapter nine's stock. A lab that has started weighing its cultures wants the
     * instruments for it, and both of them are plain brass-and-glass bench kit.
     */
    Object.freeze({
      id: 'shaker',
      kind: 'decoration',
      slot: 'floor',
      name: 'An orbital shaker',
      price: 230,
      rank: 'vice-chancellor',
      desc: 'A flat brass table that swings flasks in small circles all day, so the cells ' +
        'in them never want for air.',
    }),
    Object.freeze({
      id: 'growth-chart',
      kind: 'decoration',
      slot: 'wall',
      name: 'A growth curve, framed',
      price: 190,
      rank: 'vice-chancellor',
      desc: 'Somebody\u2019s culture, plotted by hand on squared paper: the wait, the climb, ' +
        'the long flat top. Initialled, and dated eighteen years ago.',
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
      name: 'Volume, fairly strong',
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


  /* ----------------------------------------------------------- the sets

   Decorations come in sets. Finishing one is worth something beyond the look of it,
   and each bonus is small, plain, and about the thing the set is: papers on the wall
   make the lab look like work, so the work pays a little better; plants make Priya
   want to stay and talk; lamps mean the stall is still open when you get there; and
   somewhere to sit means your creature turns up to a bout rested.
  */
  const SETS = Object.freeze([
    Object.freeze({
      id: 'papers',
      name: 'Paper trail',
      items: Object.freeze(['poster-palette', 'poster-cell', 'poster-creature']),
      bonus: Object.freeze({ kind: 'coins', value: 0.1 }),
      note: 'Every run pays a tenth more.',
    }),
    Object.freeze({
      id: 'greenery',
      name: 'Something living',
      items: Object.freeze(['plant-spider', 'plant-cactus', 'mug']),
      bonus: Object.freeze({ kind: 'hints', value: 0.25 }),
      note: 'Priya knocks a quarter off her hints.',
    }),
    Object.freeze({
      id: 'nightshift',
      name: 'The night shift',
      items: Object.freeze(['lamp-desk', 'lamp-neon']),
      bonus: Object.freeze({ kind: 'stall', value: 1 }),
      note: 'One more thing on the stall each day.',
    }),
    Object.freeze({
      id: 'comforts',
      name: 'Somewhere to sit',
      items: Object.freeze(['trophy-wall', 'rug', 'stool']),
      bonus: Object.freeze({ kind: 'vigour', value: 0.05 }),
      note: 'Your creature comes to a glow-off rested: a little more vigour.',
    }),
  ]);

  /* How far along a set is, and whether its bonus is yours. */
  function setProgress(record, set) {
    const spec = typeof set === 'string' ? setById(set) : set;
    if (!spec) return null;
    const held = spec.items.filter(function (id) { return owns(record, id); });
    return {
      set: spec,
      held: held.length,
      total: spec.items.length,
      missing: spec.items.filter(function (id) { return !owns(record, id); }),
      complete: held.length === spec.items.length,
    };
  }

  function setById(id) {
    return SETS.find(function (s) { return s.id === id; }) || null;
  }

  function setsFor(record) {
    return SETS.map(function (set) { return setProgress(record, set); });
  }

  /*
   * The bonus of one kind that the finished sets add up to. Only one set carries each
   * kind today, but adding them means a later set of the same kind simply works.
   */
  function bonusFor(record, kind) {
    let total = 0;
    for (const set of SETS) {
      if (set.bonus.kind !== kind) continue;
      if (setProgress(record, set).complete) total += set.bonus.value;
    }
    /* Bonuses from elsewhere (the campus grants buy) ride on the record, unsaved. */
    const extra = record && record.campus && Number(record.campus[kind]);
    if (extra > 0 && isFinite(extra)) total += extra;
    return total;
  }

  /* ---------------------------------------------------------- the stall

   A stall of the day: a few things at a quarter off, and at most one of the limited
   pieces, which cannot be bought at all unless they are on it. Everything here is
   worked out from the date alone, so two people on the same day see the same stall,
   and tomorrow's is already decided.
  */
  const STALL_SIZE = 3;
  const STALL_OFF = 0.25;

  function hashKey(text) {
    let h = 2166136261;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function limitedItems() {
    return ITEMS.filter(function (i) { return i.limited; });
  }

  /* The day as a number, so the limited pieces come round in turn rather than at random. */
  function dayNumber(dateKey) {
    const parts = String(dateKey || '').split('-').map(Number);
    if (parts.length === 3 && parts.every(function (n) { return isFinite(n); })) {
      return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
    }
    return hashKey(dateKey) % 100000;
  }

  /*
   * Today's stall. Everything already owned is left off it, so the stall is always
   * something to look at rather than a list of what you have. Returns the deals, the
   * limited piece if one is in today, and the discount, so the panel can say why.
   */
  function stallFor(dateKey, record) {
    const now = sanitise(record);
    const random = rng(hashKey(dateKey));
    const size = STALL_SIZE + Math.round(bonusFor(Object.assign({}, now, { campus: record && record.campus }), 'stall'));

    /* The ordinary stock, shuffled by the day and cut down to what is not owned. */
    const pool = ITEMS.filter(function (i) {
      return !i.limited && !owns(now, i.id) && rankOpen(i, record && record.reached);
    });
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const swap = pool[i];
      pool[i] = pool[j];
      pool[j] = swap;
    }
    const deals = pool.slice(0, Math.max(0, size)).map(function (spec) {
      return {
        id: spec.id,
        item: spec,
        price: Math.max(1, Math.round(spec.price * (1 - STALL_OFF))),
        was: spec.price,
      };
    });

    /*
     * The limited piece. One is in every third day, and they take it in turns, so a
     * piece missed today comes round again rather than being gone for good.
     */
    const limited = limitedItems();
    let rare = null;
    const day = dayNumber(dateKey);
    if (limited.length && day % 3 === 0) {
      const spec = limited[Math.floor(day / 3) % limited.length];
      if (!owns(now, spec.id)) rare = { id: spec.id, item: spec, price: spec.price, was: spec.price };
    }

    return {
      key: String(dateKey || ''),
      deals: deals,
      rare: rare,
      offered: deals.map(function (d) { return d.id; }).concat(rare ? [rare.id] : []),
      discount: STALL_OFF,
      size: size,
    };
  }

  /* What a stall charges for something, or its usual price when it is not on today. */
  function stallPrice(stall, id) {
    if (!stall) return null;
    for (const row of stall.deals) if (row.id === id) return row.price;
    if (stall.rare && stall.rare.id === id) return stall.rare.price;
    return null;
  }

  /* True for a piece that can only be had while it is on the stall. */
  function isLimited(id) {
    const spec = item(id);
    return !!(spec && spec.limited);
  }

  /*
   * Whether a rank's own stock is open: `reached` is the rank ids a player holds (the
   * shop hands it in as record.reached, like record.campus). Everything else is open.
   */
  function rankOpen(spec, reached) {
    return !spec || !spec.rank || (Array.isArray(reached) && reached.indexOf(spec.rank) !== -1);
  }

  /* Whether something can be bought at all today: limited stock, only while it is in. */
  function onSale(id, stall) {
    if (!isLimited(id)) return true;
    return !!(stall && stall.offered.indexOf(id) !== -1);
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

  function canAfford(record, id, stall) {
    const spec = item(id);
    if (!spec) return false;
    return (record ? record.coins : 0) >= priceFor(record, spec, stall);
  }

  /*
   * What an item costs this player today. The shop price is the plain one unless the
   * thing is on the day's stall, which takes a quarter off. A hint's price is worked
   * out in js/assistant.js, which asks hintDiscount() below.
   */
  function priceFor(record, spec, stall) {
    const it = typeof spec === 'string' ? item(spec) : spec;
    if (!it) return 0;
    const deal = stallPrice(stall, it.id);
    return deal === null ? it.price : deal;
  }

  /*
   * What Priya charges, as a fraction of her list price: half with the retainer, a
   * quarter off with the plants, and both together if you have both.
   */
  function hintDiscount(record) {
    const retainer = owns(record, 'assistant-retainer') ? 0.5 : 1;
    return retainer * (1 - Math.min(0.9, bonusFor(record, 'hints')));
  }

  /*
   * Buy an item. Returns a new record and what happened, never changing the one passed
   * in, so a refused purchase cannot half-apply. A decoration is put up in its slot
   * straight away, because that is plainly what buying a poster is for.
   */
  function buy(record, id, stall) {
    const spec = item(id);
    const now = sanitise(record);
    if (!spec) return { record: now, ok: false, reason: 'unknown' };
    if (owns(now, id)) return { record: now, ok: false, reason: 'owned' };
    if (!rankOpen(spec, record && record.reached)) return { record: now, ok: false, reason: 'rank', item: spec };
    /* Limited stock is not stock at all unless it is on the stall today. */
    if (!onSale(id, stall)) return { record: now, ok: false, reason: 'not-today', item: spec };
    const price = priceFor(now, spec, stall);
    if (now.coins < price) return { record: now, ok: false, reason: 'poor', short: price - now.coins };
    const next = sanitise(now);
    next.coins = now.coins - price;
    next.spent = clamp(now.spent + price, 0, PURSE_LIMIT);
    next.owned[id] = true;
    if (spec.kind === 'decoration') next.placed[spec.slot] = id;
    /* A set finished by this purchase is worth saying out loud. */
    const finished = SETS.filter(function (set) {
      return set.items.indexOf(id) !== -1 && setProgress(next, set).complete;
    });
    return {
      record: next,
      ok: true,
      reason: 'bought',
      item: spec,
      paid: price,
      saved: spec.price - price,
      finished: finished,
    };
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
    SETS: SETS,
    STALL_SIZE: STALL_SIZE,
    STALL_OFF: STALL_OFF,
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
    setById: setById,
    setProgress: setProgress,
    setsFor: setsFor,
    bonusFor: bonusFor,
    stallFor: stallFor,
    stallPrice: stallPrice,
    isLimited: isLimited,
    onSale: onSale,
    limitedItems: limitedItems,
    rankOpen: rankOpen,
    boughtParts: boughtParts,
    boughtHats: boughtHats,
    sanitise: sanitise,
    serialise: serialise,
    pretty: pretty,
  };
});
