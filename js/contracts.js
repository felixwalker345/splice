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
      who: 'morag',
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
      who: 'agnes',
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
      who: 'iain',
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
      who: 'lorna',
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
      who: 'bex',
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
      who: 'coll',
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
      who: 'rab',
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
      who: 'eilidh',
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
      who: 'sandy',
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

    /*
     * The second jobs. Each one `follows` the job that earned it, so it is not pinned
     * up until that one is delivered, and `recall` is what the client says about the
     * thing you built for them last time.
     */
    {
      id: 'brewery-finish',
      who: 'morag',
      client: 'Ninewells Brewery',
      follows: 'brewery-sugar',
      recall: 'Your sugar alarm has been on vat four since March. Morag has named it.',
      title: 'The other half of it',
      brief: 'Grand, so now I can see when the sugar is in. I want to see when it is ' +
        'gone, because that is when the beer is ready and nobody tells me. Red for done.',
      after: 11,
      ask: Object.freeze({
        protein: 'RFP', band: Object.freeze([400, 3000]),
        with: null, without: 'arabinose', invert: true,
      }),
      reward: Object.freeze({ xp: 190, coins: 70 }),
      thanks: 'Morag says the night shift now knows when to stop, which is new.',
    },
    {
      id: 'brewery-crate',
      who: 'morag',
      client: 'Ninewells Brewery',
      follows: 'brewery-finish',
      recall: 'Both of Morag\'s lights work. They are also both the size of a shoebox.',
      title: 'Make it fit the crate',
      brief: 'Same red, same job, but it has to travel in a crate to the Aberdeen site ' +
        'and the crate is not getting bigger. Keep it under nine blocks and go easy ' +
        'on the cell, it is a long drive.',
      after: 14,
      ask: Object.freeze({
        protein: 'RFP', band: Object.freeze([400, 3000]),
        with: null, without: 'arabinose', invert: true,
        maxParts: 9, maxBurden: 1.3,
      }),
      reward: Object.freeze({ xp: 220, part: 'mCherry', coins: 90 }),
      thanks: 'Aberdeen has it. Morag has sent a crate back, with beer in it.',
    },
    {
      id: 'ward-dimmer',
      who: 'agnes',
      client: "St Mungo's children's ward",
      follows: 'ward-nightlight',
      recall: 'The sleepy jellyfish is still on the ward and still called that.',
      title: 'Dimmer, for the little room',
      brief: 'The small room beside the desk needs the same light, but softer, and it ' +
        'must live on nothing at all because nobody will remember to feed it. Four ' +
        'blocks, and be very gentle with the cell.',
      after: 11,
      ask: Object.freeze({
        protein: 'RFP', band: Object.freeze([100, 360]), maxBurden: 0.5, maxParts: 4,
      }),
      reward: Object.freeze({ xp: 140, coins: 50 }),
      thanks: 'Sister Dall says the little room has stopped being frightening.',
    },
    {
      id: 'water-pair',
      who: 'iain',
      client: 'Tayside Water',
      follows: 'water-arsenic',
      recall: 'Iain has your arsenic sniffer in nine boreholes and one in the van.',
      title: 'Tell me it is alive',
      brief: 'The problem with a dark cell is I cannot tell a clean borehole from a ' +
        'dead dish. Keep the green switch, and give me a steady blue that is always on ' +
        'so I know the thing is breathing.',
      after: 12,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([600, 2500]),
        with: 'aTc', without: 'aTc',
        also: Object.freeze({ protein: 'BFP', band: Object.freeze([40, 400]) }),
      }),
      reward: Object.freeze({ xp: 230, part: 'B0012', coins: 85 }),
      thanks: 'Iain says he can read a borehole from the van now, in the rain.',
    },
    {
      id: 'school-notgate',
      who: 'coll',
      client: 'Harris Academy',
      follows: 'school-switch',
      recall: 'The third years still have your switch. It beat the volcano.',
      title: 'The one that argues back',
      brief: 'They have got switches. Now half of them insist a cell cannot be made to ' +
        'go dark when you add something. Settle it for me: bright on its own, dark the ' +
        'moment IPTG goes in.',
      after: 11,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([300, 3000]),
        with: null, without: 'IPTG', invert: true,
      }),
      reward: Object.freeze({ xp: 180, coins: 60 }),
      thanks: 'Mr Henderson reports the class is now arguing about something else.',
    },
    {
      id: 'theatre-encore',
      who: 'bex',
      client: 'Dundee Rep',
      follows: 'theatre-footlights',
      recall: 'Your footlights ran the whole run, including the night the board died.',
      title: 'The encore, in reverse',
      brief: 'We are reviving it and the director has swapped the acts. So: green loud ' +
        'this time, red barely there. Same cell, same dish, do not ask me why.',
      after: 12,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([700, 3000]),
        also: Object.freeze({ protein: 'RFP', band: Object.freeze([1, 250]) }),
      }),
      reward: Object.freeze({ xp: 200, part: 'J23105', coins: 75 }),
      thanks: 'Bex says the revival looks better than the original and is blaming you.',
    },
    {
      id: 'museum-century',
      who: 'lorna',
      client: 'The Pitt Museum',
      follows: 'museum-lean',
      recall: 'Your lean exhibit has outlived two labels and one curator.',
      title: 'A hundred years of it',
      brief: 'We are putting the case in the long gallery, where nobody goes and nobody ' +
        'waters anything. Dimmer than before, lighter on the cell than before, and four ' +
        'blocks at most. I want it alive when I am not.',
      after: 12,
      ask: Object.freeze({
        protein: 'GFP', band: Object.freeze([100, 400]), maxBurden: 0.4, maxParts: 4,
      }),
      reward: Object.freeze({ xp: 210, coins: 80 }),
      thanks: 'Dr Fyfe has had a brass label made. It has your name spelled correctly.',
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
      if (done && done[c.id]) return false;
      if (c.after > (level || 1)) return false;
      /* A second job waits for the first: a client cannot ring back about nothing. */
      if (c.follows && !(done && done[c.follows])) return false;
      return true;
    });
    open.sort(function (a, b) {
      return a.after - b.after || a.reward.xp - b.reward.xp || (a.id < b.id ? -1 : 1);
    });
    return open.slice(0, want);
  }

  /* The jobs one person has sent, in the order they arrive. */
  function chainOf(personId) {
    const theirs = CONTRACTS.filter(function (c) { return c.who === personId; });
    const byId = Object.create(null);
    for (const c of theirs) byId[c.id] = c;
    const first = theirs.filter(function (c) { return !c.follows || !byId[c.follows]; });
    const out = [];
    for (let c = first[0]; c; c = theirs.find(function (n) { return n.follows === c.id; })) {
      out.push(c);
      if (out.length > theirs.length) break;
    }
    return out;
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
    chainOf: chainOf,
    remaining: remaining,
    judge: judge,
    askText: askText,
    needsTwoRuns: needsTwoRuns,
    sanitise: sanitise,
    complete: complete,
    partsOwned: partsOwned,
  };
});
