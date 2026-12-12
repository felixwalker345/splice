/*
 * Splice: the contracts board. Plain data and pure functions; nothing here touches the
 * DOM or storage.
 *
 * A contract is a job pinned to the board by somebody outside the lab: a brewery that
 * wants a cell that glows when there is sugar about, a hospital that wants a dark
 * cell that lights up to order. Each one asks for a measurable thing, the same way a
 * level's objectives do, and pays in experience and sometimes a rare part.
 *
 * An ask is data, not a function, so it can be read, tested and shown to the player:
 *
 *   { protein, band: [low, high], with: chemId, without: chemId,
 *     maxParts, maxBurden }
 *
 * band is in AU, with and without name a chemical that must be in the dish (above
 * zero) or out of it. A contract whose ask names both `with` and `without` needs two
 * runs of the same construct, which is why judging reads the recent runs, not one.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.contracts = api;
  }
})(function () {
  'use strict';

  /* How many contracts are pinned up at once, before any upgrade widens the board. */
  const BOARD_SIZE = 3;

  /*
   * The pool. `after` is the level a contract may first appear on, so nobody is asked
   * for a switch before they have met one. reward.part names a collectable from
   * parts.js; the board hands over only one the player does not already have.
   */
  const CONTRACTS = Object.freeze([
    {
      id: 'brewery-sugar',
      client: 'Ninewells Brewery',
      title: 'A sugar alarm',
      brief: 'Our vats need a cell that sits dark and goes bright green the moment ' +
        'there is sugar in the wash.',
      after: 6,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([400, 1400]),
        with: 'arabinose', without: 'arabinose',
      }),
      reward: Object.freeze({ xp: 120, coins: 40 }),
      thanks: 'The brewers say the vats have never been so easy to read.',
    },
    {
      id: 'ward-nightlight',
      client: "St Mungo's children's ward",
      title: 'A gentle night light',
      brief: 'Something that glows softly, all night, and never gets bright enough ' +
        'to wake a sleeping child. Red, please.',
      after: 4,
      ask: Object.freeze({
        protein: 'RFP', band: Object.freeze([320, 600]), maxBurden: 1.2,
      }),
      reward: Object.freeze({ xp: 90, coins: 30 }),
      thanks: 'The ward sister says the children have named it the sleepy jellyfish.',
    },
    {
      id: 'water-arsenic',
      client: 'Tayside Water',
      title: 'An arsenic sniffer',
      brief: 'A bacterium that stays dark in clean water and lights up when there is ' +
        'something in it. Use the aTc switch as our stand-in for the metal.',
      after: 8,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([500, 2000]),
        with: 'aTc', without: 'aTc',
      }),
      reward: Object.freeze({ xp: 150, part: 'YFP', coins: 60 }),
      thanks: 'The water board has it in six boreholes and wants a hundred more.',
    },
    {
      id: 'museum-lean',
      client: 'The Pitt Museum',
      title: 'A lean exhibit',
      brief: 'Our display cells must live for weeks on a crumb of food. Keep the load ' +
        'on the cell light and the green honest.',
      after: 2,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([320, 900]), maxBurden: 0.8, maxParts: 4,
      }),
      reward: Object.freeze({ xp: 110, coins: 35 }),
      thanks: 'The curators say the exhibit has outlived two of the labels beside it.',
    },
    {
      id: 'theatre-footlights',
      client: 'Dundee Rep',
      title: 'Footlights for the stalls',
      brief: 'We want two colours from one cell for the second act: red loud, green ' +
        'barely there.',
      after: 11,
      ask: Object.freeze({
        protein: 'RFP', band: Object.freeze([700, 2500]),
        also: Object.freeze({ protein: 'GFP', band: Object.freeze([1, 250]) }),
      }),
      reward: Object.freeze({ xp: 160, part: 'J23104', coins: 55 }),
      thanks: 'The lighting desk has retired two gels and kept your dish.',
    },
    {
      id: 'school-switch',
      client: 'Harris Academy',
      title: 'A switch the class can see',
      brief: 'Third years. They need a cell that is plainly off, then plainly on, with ' +
        'nothing in between to argue about.',
      after: 3,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([900, 3000]),
        with: 'IPTG', without: 'IPTG',
      }),
      reward: Object.freeze({ xp: 100, coins: 30 }),
      thanks: 'The class voted it better than the volcano.',
    },
    {
      id: 'bakery-steady',
      client: 'Fisher & Donaldson',
      title: 'A steady proving light',
      brief: 'A cell that holds one brightness, always the same, whatever we put in ' +
        'the dough. No switches.',
      after: 1,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([600, 1000]), maxParts: 4,
      }),
      reward: Object.freeze({ xp: 80, coins: 25 }),
      thanks: 'The bakers have it over the proving drawer, next to the clock.',
    },
    {
      id: 'reef-pair',
      client: 'Oban Marine Station',
      title: 'Two lamps, one cell',
      brief: 'Red and green together, both strong, for a tank nobody can get a cable ' +
        'into.',
      after: 13,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([600, 3000]),
        also: Object.freeze({ protein: 'RFP', band: Object.freeze([600, 3000]) }),
      }),
      reward: Object.freeze({ xp: 170, part: 'CFP', coins: 65 }),
      thanks: 'The divers say the tank looks like a fairground.',
    },
    {
      id: 'farm-inverter',
      client: 'Balgay Farm',
      title: 'A light that means trouble',
      brief: 'Back to front, this one: bright while the feed additive is there, dark ' +
        'the moment it runs out. Use IPTG as the additive.',
      after: 16,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([400, 3000]),
        with: null, without: 'IPTG', invert: true,
      }),
      reward: Object.freeze({ xp: 200, part: 'B0030', coins: 80 }),
      thanks: 'The farm has one in every feed hopper and a photograph of you in the office.',
    },
  ]);

  function contractById(id) {
    return CONTRACTS.find(function (c) { return c.id === id; }) || null;
  }

  /* -------------------------------------------------------------- the board */

  /*
   * Which contracts are open to a player who has reached `level` and has already
   * finished `done`. Deterministic: the jobs a player can take, simplest first, cut to
   * the size of the board, so it fills in as the game opens up and never shuffles a job
   * away from under somebody halfway through it.
   */
  function boardFor(level, done, size) {
    const want = Math.max(1, Math.floor(size || BOARD_SIZE));
    const open = CONTRACTS.filter(function (c) {
      return !(done && done[c.id]) && c.after <= (level || 1);
    });
    open.sort(function (a, b) {
      return a.after - b.after || a.reward.xp - b.reward.xp || (a.id < b.id ? -1 : 1);
    });
    return open.slice(0, want);
  }

  /* How many are left to take, ever. */
  function remaining(done) {
    return CONTRACTS.filter(function (c) { return !(done && done[c.id]); }).length;
  }

  /* ------------------------------------------------------------- judging */

  function inBand(value, band) {
    return typeof value === 'number' && value >= band[0] && value <= band[1];
  }

  function chemIn(run, id) {
    return !!(run && run.chemicals && run.chemicals[id] > 0);
  }

  function levelOf(run, protein) {
    if (!run || !run.final) return undefined;
    return run.final[protein];
  }

  /*
   * A run meets the bright half of an ask: every named protein inside its band, and
   * the chemical the ask asks for present.
   */
  function brightIn(run, ask) {
    if (!inBand(levelOf(run, ask.protein), ask.band)) return false;
    if (ask.also && !inBand(levelOf(run, ask.also.protein), ask.also.band)) return false;
    if (ask.with && !chemIn(run, ask.with)) return false;
    if (ask.invert && ask.without && chemIn(run, ask.without)) return false;
    return true;
  }

  /* And the dark half, where there is one: the chemical out, the reporter under the line. */
  function darkIn(run, ask, offBelow) {
    if (!ask.without) return true;
    if (ask.invert) {
      /* Back to front: dark is the run WITH the chemical in it. */
      if (!chemIn(run, ask.without)) return false;
    } else if (chemIn(run, ask.without)) {
      return false;
    }
    const v = levelOf(run, ask.protein);
    return typeof v === 'number' && v < offBelow;
  }

  function needsTwoRuns(ask) {
    return !!ask.without;
  }

  /*
   * Judge a contract against a player's recent runs.
   *
   * ctx is { runs, parts, burden, offBelow }, the same shape app.js hands its
   * objectives: runs is a list of { construct, chemicals, final }, newest last.
   * Only runs of one construct count, the construct of the newest run, because a
   * contract is for one cell line, not for a scrapbook of attempts.
   */
  function judge(contract, ctx) {
    const ask = contract.ask;
    const runs = (ctx && ctx.runs) || [];
    const offBelow = (ctx && ctx.offBelow) || 100;
    const latest = runs[runs.length - 1];
    if (!latest) return { met: false, bright: false, dark: false, reason: 'No run yet.' };
    const key = (latest.construct || []).join('+');
    const same = runs.filter(function (r) { return (r.construct || []).join('+') === key; });

    const parts = typeof ctx.parts === 'number' ? ctx.parts : (latest.construct || []).length;
    const burden = typeof ctx.burden === 'number' ? ctx.burden : 0;
    if (typeof ask.maxParts === 'number' && parts > ask.maxParts) {
      return { met: false, bright: false, dark: false, reason: 'Too many blocks: ' + parts + ' of ' + ask.maxParts + ' allowed.' };
    }
    if (typeof ask.maxBurden === 'number' && burden > ask.maxBurden) {
      return {
        met: false, bright: false, dark: false,
        reason: 'Too heavy on the cell: ' + burden.toFixed(2) + ' against ' + ask.maxBurden.toFixed(2) + ' allowed.',
      };
    }

    const bright = same.some(function (r) { return brightIn(r, ask); });
    const dark = same.some(function (r) { return darkIn(r, ask, offBelow); });
    const met = bright && dark;
    return {
      met: met,
      bright: bright,
      dark: dark,
      reason: met ? 'Done.'
        : !bright ? 'The bright run is not there yet.'
        : 'The dark run is not there yet.',
    };
  }

  /* The ask in a sentence, for the board. */
  function askText(contract, offBelow) {
    const ask = contract.ask;
    const off = offBelow || 100;
    const name = function (p) { return p; };
    const band = function (b) { return b[0] + ' to ' + b[1] + ' AU'; };
    const bits = [name(ask.protein) + ' ' + band(ask.band)];
    if (ask.also) bits.push(name(ask.also.protein) + ' ' + band(ask.also.band));
    let out = bits.join(' and ');
    if (ask.with) out += ' with ' + ask.with;
    if (ask.without) {
      out += ask.invert
        ? ', and under ' + off + ' AU with ' + ask.without + ' in the dish'
        : ', and under ' + off + ' AU with no ' + ask.without;
    }
    if (typeof ask.maxParts === 'number') out += ', in ' + ask.maxParts + ' blocks or fewer';
    if (typeof ask.maxBurden === 'number') out += ', load under ' + ask.maxBurden.toFixed(2);
    return out + '.';
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { done: Object.create(null), parts: Object.create(null), seen: false };
    if (!data || typeof data !== 'object') return out;
    if (data.done && typeof data.done === 'object') {
      for (const id of Object.keys(data.done)) {
        if (contractById(id)) out.done[id] = true;
      }
    }
    if (data.parts && typeof data.parts === 'object') {
      for (const id of Object.keys(data.parts)) {
        if (data.parts[id]) out.parts[id] = true;
      }
    }
    out.seen = !!data.seen;
    return out;
  }

  /* Mark one finished, and hand over its rare part if it carries one. Pure. */
  function complete(record, contract) {
    const next = sanitise(record);
    if (next.done[contract.id]) return { record: next, xp: 0, part: null, coins: 0 };
    next.done[contract.id] = true;
    let part = null;
    if (contract.reward.part && !next.parts[contract.reward.part]) {
      part = contract.reward.part;
      next.parts[part] = true;
    }
    return {
      record: next,
      xp: contract.reward.xp,
      coins: contract.reward.coins || 0,
      part: part,
    };
  }

  /* Every part the contracts have handed over, for the palette. */
  function partsOwned(record) {
    return Object.keys((record && record.parts) || {});
  }

  return {
    BOARD_SIZE: BOARD_SIZE,
    CONTRACTS: CONTRACTS,
    contractById: contractById,
    boardFor: boardFor,
    remaining: remaining,
    judge: judge,
    askText: askText,
    needsTwoRuns: needsTwoRuns,
    sanitise: sanitise,
    complete: complete,
    partsOwned: partsOwned,
  };
});
