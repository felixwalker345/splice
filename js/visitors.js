/*
 * Splice: visitors to the lab. Plain data and pure functions; nothing here touches the
 * DOM or storage.
 *
 * Two of them.
 *
 * Pellet, the lab cat, comes by unannounced, says nothing useful, and is the best part
 * of the afternoon. She is pure flavour, except that sitting on the warm incubator
 * while a run finishes is worth a few points of nothing much at all.
 *
 * Dr Imogen Vance works down the corridor and thinks your bench is cute. She drops in
 * with a wager: clear what you are working on inside her terms and she pays; miss and
 * she tells the story at coffee. A wager is data, judged the same way a contract is.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.visitors = api;
  }
})(function () {
  'use strict';

  /* The chance, on arriving at a level, that each of them turns up. */
  const CAT_CHANCE = 0.25;
  const RIVAL_CHANCE = 0.3;
  /* A wager is worth this much experience, before the whiteboard upgrade. */
  const WAGER_XP = 70;

  const CAT_LINES = Object.freeze([
    'Pellet is asleep on the warm end of the incubator. She has views on your layout.',
    'Pellet walks the length of the bench, tail up, and sits down exactly on your notes.',
    'Pellet has brought you a bottle cap. She puts it beside the dish and waits.',
    'Pellet watches the pipette tip with the whole of her attention, then loses interest.',
    'Pellet is in the empty tip box again. She fits. Barely.',
    'Pellet purrs at the incubator fan and refuses to be moved.',
  ]);

  const CAT_RUN_LINES = Object.freeze([
    'Pellet opens one eye at the glow, decides it is fine, and goes back to sleep.',
    'Pellet puts a paw on the bench beside the dish, as though taking credit.',
    'Pellet blinks slowly at your cell. In cat, that is a compliment.',
  ]);

  /*
   * The rival's wagers. `kind` says what is measured; the panel judges them against
   * the same run context the contracts use.
   *
   *   lean      clear the level in `limit` blocks or fewer
   *   light     clear it with the load on the cell under `limit`
   *   bright    get the level's reporter above `limit` AU
   *   first     pass the level on the next run, first try from here
   */
  const WAGERS = Object.freeze([
    Object.freeze({
      id: 'lean-5',
      kind: 'lean',
      limit: 5,
      taunt: 'Five blocks. I did it in five. Go on.',
      ask: 'Pass this level with five blocks or fewer.',
      lost: 'She counts your blocks out loud, one at a time, and leaves.',
      won: 'She looks at your five blocks for a while and says nothing at all.',
    }),
    Object.freeze({
      id: 'lean-4',
      kind: 'lean',
      limit: 4,
      taunt: 'Four blocks is possible, you know. I have seen it done. By me.',
      ask: 'Pass this level with four blocks or fewer.',
      lost: 'She pins a note to your board: "four". Nothing else.',
      won: 'She takes a photograph of your bench for the group meeting. Hers.',
    }),
    Object.freeze({
      id: 'light',
      kind: 'light',
      limit: 1.0,
      taunt: 'Your poor cell is carrying a piano. Try it with a load under one.',
      ask: 'Pass this level with the load on the cell under 1.00.',
      lost: 'She pats the incubator as though consoling it.',
      won: 'She admits the cell looks healthier than hers. Out loud. Once.',
    }),
    Object.freeze({
      id: 'bright',
      kind: 'bright',
      limit: 2000,
      taunt: 'Anyone can make it glow. Make it glow so I can see it from the corridor.',
      ask: 'Get a reporter above 2000 AU on this bench.',
      lost: 'She says she will check again next week, in a tone.',
      won: 'She has to look away from the dish. You both pretend she did not.',
    }),
    Object.freeze({
      id: 'first',
      kind: 'first',
      limit: 1,
      taunt: 'Straight through, no fumbling. One run. I will wait here.',
      ask: 'Pass this level on your very next run.',
      lost: 'She was already walking away by your second run.',
      won: 'She watches the whole run without speaking, then shakes your hand.',
    }),
  ]);

  function wagerById(id) {
    return WAGERS.find(function (w) { return w.id === id; }) || null;
  }

  /* -------------------------------------------------------------- arriving */

  /*
   * Who is at the door on arriving at a level. `rng` is a function returning 0 to 1,
   * so a test can decide the afternoon. Options carry the lab's gear: catChance
   * multiplies the cat's odds.
   */
  function arrivals(levelId, record, rng, options) {
    const random = typeof rng === 'function' ? rng : Math.random;
    const r = sanitise(record);
    const opts = options || {};
    const out = { cat: null, rival: null };

    const catOdds = Math.min(1, CAT_CHANCE * (opts.catChance || 1));
    if (random() < catOdds) {
      out.cat = CAT_LINES[Math.min(CAT_LINES.length - 1, Math.floor(random() * CAT_LINES.length))];
    }

    /* She does not call on the free bench, and not twice on one level in a row. */
    const scored = levelId !== 0 && levelId !== null && levelId !== undefined;
    if (scored && r.lastWagerLevel !== levelId && random() < (opts.rivalChance || RIVAL_CHANCE)) {
      const open = WAGERS.filter(function (w) { return !r.won[w.id] || random() < 0.3; });
      const pool = open.length ? open : WAGERS;
      out.rival = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
    }
    return out;
  }

  /* -------------------------------------------------------------- judging */

  /*
   * Judge a wager. ctx is app.js's objective context plus `passed`, whether the level
   * was just passed, and `runsHere`, how many runs have been taken since she arrived.
   */
  function judge(wager, ctx) {
    const c = ctx || {};
    const parts = typeof c.parts === 'number' ? c.parts : 0;
    const burden = typeof c.burden === 'number' ? c.burden : 0;
    switch (wager.kind) {
      case 'lean':
        return !!c.passed && parts <= wager.limit;
      case 'light':
        return !!c.passed && burden <= wager.limit;
      case 'bright': {
        const final = (c.result && c.result.final) || {};
        return Object.keys(final).some(function (name) {
          return ['GFP', 'RFP', 'YFP', 'CFP'].indexOf(name) !== -1 && final[name] > wager.limit;
        });
      }
      case 'first':
        return !!c.passed && (c.runsHere || 1) <= 1;
      default:
        return false;
    }
  }

  /* A wager is lost for good once it plainly cannot be met any more. */
  function lost(wager, ctx) {
    const c = ctx || {};
    if (wager.kind === 'first') return (c.runsHere || 0) > 1 && !c.passed;
    return false;
  }

  /* What a wager pays, with the whiteboard's bonus where there is one. */
  function payout(wager, options) {
    const bonus = (options && options.rivalBonus) || 1;
    return Math.round(WAGER_XP * bonus);
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { won: Object.create(null), lost: Object.create(null), catVisits: 0, lastWagerLevel: null };
    if (!data || typeof data !== 'object') return out;
    for (const key of ['won', 'lost']) {
      if (data[key] && typeof data[key] === 'object') {
        for (const id of Object.keys(data[key])) {
          if (data[key][id] && wagerById(id)) out[key][id] = true;
        }
      }
    }
    if (typeof data.catVisits === 'number' && data.catVisits >= 0) out.catVisits = Math.floor(data.catVisits);
    if (typeof data.lastWagerLevel === 'number' || typeof data.lastWagerLevel === 'string') {
      out.lastWagerLevel = data.lastWagerLevel;
    }
    return out;
  }

  function settle(record, wager, won, levelId) {
    const next = sanitise(record);
    next[won ? 'won' : 'lost'][wager.id] = true;
    next.lastWagerLevel = levelId === undefined ? next.lastWagerLevel : levelId;
    return next;
  }

  function noteCat(record) {
    const next = sanitise(record);
    next.catVisits += 1;
    return next;
  }

  function wagersWon(record) {
    return Object.keys(sanitise(record).won).length;
  }

  /* A line for the cat when a run finishes while she is in. */
  function catRunLine(rng) {
    const random = typeof rng === 'function' ? rng : Math.random;
    return CAT_RUN_LINES[Math.min(CAT_RUN_LINES.length - 1, Math.floor(random() * CAT_RUN_LINES.length))];
  }

  return {
    CAT_CHANCE: CAT_CHANCE,
    RIVAL_CHANCE: RIVAL_CHANCE,
    WAGER_XP: WAGER_XP,
    CAT_LINES: CAT_LINES,
    CAT_RUN_LINES: CAT_RUN_LINES,
    WAGERS: WAGERS,
    wagerById: wagerById,
    arrivals: arrivals,
    judge: judge,
    lost: lost,
    payout: payout,
    sanitise: sanitise,
    settle: settle,
    noteCat: noteCat,
    wagersWon: wagersWon,
    catRunLine: catRunLine,
  };
});
