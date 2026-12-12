/*
 * Splice: Priya, the lab assistant. Plain data and pure functions, no DOM, no storage.
 *
 * The game already gives hints away, after enough failed runs. Priya sells the same
 * hints sooner, for coins, which is the whole of the trade: you can wait and get it
 * free, or pay and get on. She charges more for each hint on a level, so the third one
 * is a decision rather than a reflex, and the retainer in the shop halves the lot.
 *
 * She also reads the bench out loud for a flat fee, which costs nothing to the puzzle
 * and quite often ends the argument: it says what the construct does, not what to do.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.assistant = api;
  }
})(function () {
  'use strict';

  const NAME = 'Priya';

  /* What each hint on a level costs, in order. Past the list, the last price stands. */
  const PRICES = Object.freeze([20, 30, 45]);

  /* The read-out: what the construct on the bench is doing, at a flat price. */
  const READ_PRICE = 15;

  /* How she greets you, by how far along you are. Flavour; never a hint. */
  const GREETINGS = Object.freeze([
    Object.freeze({
      upTo: 5,
      lines: Object.freeze([
        'Priya, second year, two benches down. I know where everything is kept, which is ' +
          'more than the people who are paid to.',
        'If you get stuck, I charge. Not much, and not for the first thing I would have ' +
          'told you anyway.',
      ]),
    }),
    Object.freeze({
      upTo: 10,
      lines: Object.freeze([
        'You are getting requests from other benches now. That happens about a fortnight ' +
          'before the requests get unreasonable.',
        'Same deal as before. I am cheaper than an afternoon.',
      ]),
    }),
    Object.freeze({
      upTo: 99,
      lines: Object.freeze([
        'People ask me what you are building. I tell them it is none of their business, ' +
          'then I tell them, because it is interesting.',
        'You hardly need me any more. Buy a hint anyway, I am saving for a centrifuge.',
      ]),
    }),
  ]);

  /* What she says when she has nothing left to sell on a level. */
  const EXHAUSTED = 'That is everything I know about this one. The rest is yours.';

  /* What she says in the sandbox, where there is nothing to be stuck on. */
  const SANDBOX = 'Nothing is being marked. I am not charging you to play.';

  function clampIndex(n) {
    const i = Math.floor(n);
    return isFinite(i) && i > 0 ? i : 0;
  }

  /* Round a discounted price up to the nearest coin, and never below one. */
  function round(price, discount) {
    const d = typeof discount === 'number' && discount > 0 ? discount : 1;
    return Math.max(1, Math.ceil(price * d));
  }

  /*
   * What the next hint on a level costs, given how many have been bought there already.
   * discount is what coins.hintDiscount() returns: 1 at full price, 0.5 on a retainer.
   */
  function priceFor(bought, discount) {
    const i = clampIndex(bought);
    const base = PRICES[Math.min(PRICES.length - 1, i)];
    return round(base, discount);
  }

  function readPrice(discount) {
    return round(READ_PRICE, discount);
  }

  /*
   * How many hints she has to sell on a level: the lesson's own list, minus the ones
   * already bought. A level with no hints, such as the sandbox or the daily puzzle,
   * has nothing for sale.
   */
  function leftFor(level, bought) {
    const hints = (level && level.hints) || [];
    return Math.max(0, hints.length - clampIndex(bought));
  }

  /* The next hint's text on a level, or null when there is none left. */
  function hintFor(level, bought) {
    const hints = (level && level.hints) || [];
    const i = clampIndex(bought);
    return i < hints.length ? hints[i] : null;
  }

  function greeting(lessonId) {
    const id = isFinite(lessonId) ? lessonId : 1;
    for (const g of GREETINGS) {
      if (id <= g.upTo) return g.lines;
    }
    return GREETINGS[GREETINGS.length - 1].lines;
  }

  /*
   * The read-out: what the construct on the bench does, in plain words, worked out from
   * a run rather than from an answer. Takes the validation and the result app.js
   * already has, and a naming of 'plain' or 'lab' for how parts are spoken of.
   *
   * It says nothing about the objective, so it cannot give a level away: a player who
   * buys it learns what they built, which is exactly the thing that is hard to see.
   */
  function readOut(options) {
    const opts = options || {};
    const validation = opts.validation;
    const result = opts.result;
    const onAbove = opts.onAbove === undefined ? 300 : opts.onAbove;
    const offBelow = opts.offBelow === undefined ? 100 : opts.offBelow;
    const lines = [];

    if (!validation || !opts.construct || !opts.construct.length) {
      lines.push('There is nothing on the bench. Put some parts down and I will have a look.');
      return lines;
    }
    if (validation.errors && validation.errors.length) {
      lines.push('This will not run yet. ' + validation.errors[0].text);
      return lines;
    }
    if (!result) {
      lines.push('Run it once and I will tell you what it did.');
      return lines;
    }

    const names = Object.keys(result.final || {});
    const reporters = [];
    for (const gene of result.genes || []) {
      if (gene.cds && gene.cds.reporter && reporters.indexOf(gene.protein) === -1) {
        reporters.push(gene.protein);
      }
    }
    if (!reporters.length) {
      lines.push('Nothing in here glows, so there is nothing to see down a microscope. ' +
        'It is still making protein: ' + (names.length ? names.join(', ') : 'nothing at all') + '.');
    } else {
      for (const name of reporters) {
        const level = Math.round(result.final[name] || 0);
        const says = level > onAbove ? 'on' : level < offBelow ? 'off' : 'neither on nor off';
        lines.push(name + ' settles at ' + level + ' AU, which reads as ' + says + '.');
      }
    }
    const blockers = [];
    for (const gene of result.genes || []) {
      if (gene.cds && gene.cds.blocks && blockers.indexOf(gene.protein) === -1) {
        blockers.push(gene.protein);
      }
    }
    if (blockers.length) {
      lines.push('It makes its own blocker' + (blockers.length === 1 ? '' : 's') + ': ' +
        blockers.join(', ') + '. Whatever those shut is shut by your own circuit, not by the cell.');
    }
    const burden = validation.burden || 0;
    lines.push('The load on the cell is ' + burden.toFixed(2) + ', which is ' +
      (burden > 1.5 ? 'a lot to ask' : burden > 0.8 ? 'fair' : 'light') + '.');
    return lines;
  }

  /* ------------------------------------------------------------- storage */

  /*
   * Her record: how many hints have been bought on each level, and how much has gone
   * her way. Tidied the same way as everything else, so an odd save costs nothing.
   */
  function sanitise(data) {
    const out = { v: 1, bought: Object.create(null), paid: 0, reads: 0 };
    if (!data || typeof data !== 'object') return out;
    if (data.bought && typeof data.bought === 'object') {
      for (const key of Object.keys(data.bought)) {
        const n = Math.floor(data.bought[key]);
        if (isFinite(n) && n > 0) out.bought[key] = Math.min(99, n);
      }
    }
    const paid = Math.floor(data.paid);
    if (isFinite(paid) && paid > 0) out.paid = Math.min(999999, paid);
    const reads = Math.floor(data.reads);
    if (isFinite(reads) && reads > 0) out.reads = Math.min(99999, reads);
    return out;
  }

  function boughtOn(record, levelId) {
    return clampIndex(record && record.bought ? record.bought[levelId] : 0);
  }

  /*
   * Record a hint sold. Returns a new record, never changing the one passed in.
   */
  function recordHint(record, levelId, paid) {
    const next = sanitise(record);
    next.bought[levelId] = boughtOn(next, levelId) + 1;
    next.paid = Math.min(999999, next.paid + Math.max(0, Math.floor(paid) || 0));
    return next;
  }

  function recordRead(record, paid) {
    const next = sanitise(record);
    next.reads += 1;
    next.paid = Math.min(999999, next.paid + Math.max(0, Math.floor(paid) || 0));
    return next;
  }

  return {
    NAME: NAME,
    PRICES: PRICES,
    READ_PRICE: READ_PRICE,
    EXHAUSTED: EXHAUSTED,
    SANDBOX: SANDBOX,
    STORAGE_KEY: 'splice.assistant.v1',
    priceFor: priceFor,
    readPrice: readPrice,
    leftFor: leftFor,
    hintFor: hintFor,
    greeting: greeting,
    readOut: readOut,
    sanitise: sanitise,
    boughtOn: boughtOn,
    recordHint: recordHint,
    recordRead: recordRead,
  };
});
