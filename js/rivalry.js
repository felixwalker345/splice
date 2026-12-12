/*
 * Splice: Dr Imogen Vance, and the long argument.
 *
 * She works down the corridor. She is three years ahead of you, two inches shorter
 * than she stands, and quite certain that your bench is a charming hobby. For most of
 * the game she turns up with a wager. The wagers get harder, and they get personal,
 * because each one is pitched at the thing she has just watched you fail or just
 * watched you do beautifully, and she takes both badly.
 *
 * It ends in the glow-off: she pins her own construct to the board and you have to
 * beat it on the bench, brightness against the load the cell is carrying. You can win
 * that and you can lose it. Losing is not the end of anything except her silence.
 *
 * Plain data and pure functions. Nothing here touches the DOM, storage or the clock;
 * the panel in js/lab-ui.js does all of that. The glow-off needs a number for her
 * entry, so this module reads the simulator the same way js/battle.js does.
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const api = factory(inNode ? require('./engine.js') : globalThis.Splice.engine);
  if (inNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.rivalry = api;
  }
})(function (engine) {
  'use strict';

  /* Every protein that shows up as light in a dish, for the brightness terms. */
  const REPORTERS = Object.freeze([
    'GFP', 'sfGFP', 'RFP', 'mCherry', 'eforRed', 'YFP', 'CFP', 'BFP', 'amilCP',
  ]);

  /*
   * Her entry for the glow-off: two copies of the bright green, run flat out. It is a
   * good answer and she knows it. Beating it means noticing that the score rewards
   * copies, because the load is divided into the light rather than subtracted from it.
   */
  const HER_ENTRY = Object.freeze([
    'J23119', 'B0034', 'sfGFP', 'B0015', 'J23119', 'B0034', 'sfGFP', 'B0015',
  ]);

  /*
   * The acts, in order. `after` is the highest level reached at which she will come
   * knocking with it, so the argument tracks the campaign rather than the calendar.
   *
   * terms are all judged against app.js's objective context:
   *   pass    the level cleared on this run
   *   lean    no more than `limit` blocks on the bench
   *   light   load on the cell at or under `limit`
   *   bright  some reporter above `limit` AU
   *   first   cleared on the first run since she arrived
   *   beat    out-score her entry in the glow-off
   */
  const ACTS = Object.freeze([
    Object.freeze({
      id: 'tidy',
      after: 2,
      title: 'The tidiness of it',
      taunt: 'Oh, you are still on this one. I did it in five blocks. Over lunch. ' +
        'Half a lunch.',
      ask: 'Clear this level with five blocks or fewer.',
      terms: Object.freeze([
        Object.freeze({ kind: 'pass' }),
        Object.freeze({ kind: 'lean', limit: 5 }),
      ]),
      xp: 70,
      won: 'She counts your blocks twice, in case one of them is hiding. ' +
        '"Fine," she says, and pays.',
      lost: 'She counts your blocks out loud, one at a time, all the way to the door.',
    }),
    Object.freeze({
      id: 'kind',
      after: 5,
      title: 'Be kind to it',
      taunt: 'Your poor cell is carrying a piano up a stair. Mine barely notices it ' +
        'is working. Load under one, or do not talk to me about yields.',
      ask: 'Clear this level with the load on the cell at 1.00 or under.',
      terms: Object.freeze([
        Object.freeze({ kind: 'pass' }),
        Object.freeze({ kind: 'light', limit: 1.0 }),
      ]),
      xp: 90,
      won: 'She puts a hand on the incubator like a vet with good news, and pays up.',
      lost: 'She pats the incubator twice on her way out, consoling it.',
    }),
    Object.freeze({
      id: 'loud',
      after: 8,
      title: 'From the corridor',
      taunt: 'Anyone can make a cell glow. I want to see this one from the corridor ' +
        'with the lights on and the door shut.',
      ask: 'Clear this level with a reporter above 1200 AU.',
      terms: Object.freeze([
        Object.freeze({ kind: 'pass' }),
        Object.freeze({ kind: 'bright', limit: 1200 }),
      ]),
      xp: 110,
      won: 'She stands in the corridor, sees it, comes back in, and does not mention ' +
        'the corridor again.',
      lost: 'She looks at it from the doorway, squints theatrically, and says "where?"',
    }),
    Object.freeze({
      id: 'nerve',
      after: 11,
      title: 'Straight through',
      taunt: 'Here is the one you will not take. No fumbling, no second go. One run. ' +
        'I will stand right here while you do it.',
      ask: 'Clear this level on your very next run, first time.',
      terms: Object.freeze([
        Object.freeze({ kind: 'pass' }),
        Object.freeze({ kind: 'first', limit: 1 }),
      ]),
      xp: 130,
      won: 'She watches the whole run without a word, then shakes your hand like a ' +
        'referee and leaves before her face does anything.',
      lost: 'She was already in the corridor by your second run, whistling.',
    }),
    Object.freeze({
      id: 'both',
      after: 14,
      title: 'Both at once',
      taunt: 'Anybody can be neat or be gentle. My thesis committee wanted both and ' +
        'they were right. Six blocks. Load under one and a third. Go.',
      ask: 'Clear this level in six blocks or fewer, with the load under 1.30.',
      terms: Object.freeze([
        Object.freeze({ kind: 'pass' }),
        Object.freeze({ kind: 'lean', limit: 6 }),
        Object.freeze({ kind: 'light', limit: 1.3 }),
      ]),
      xp: 170,
      won: 'She reads the bench twice. "That is the one I could not get," she says, ' +
        'to herself, out loud, which is worse for her than for you.',
      lost: 'She leaves the terms written on your board in her handwriting, which is ' +
        'immaculate.',
    }),
    Object.freeze({
      id: 'glow-off',
      after: 16,
      finale: true,
      title: 'The glow-off',
      taunt: 'Enough corridors. My entry is on the board: two copies, flat out, and I ' +
        'am not ashamed of it. Brightness over load, best dish wins, and whoever loses ' +
        'buys the coffee for a year.',
      ask: 'Out-score her entry on your own bench. Light counts; the load the cell is ' +
        'carrying divides it.',
      terms: Object.freeze([Object.freeze({ kind: 'beat' })]),
      xp: 300,
      won: 'She looks at your dish for a long time. "Right," she says. "Mine is in ' +
        'tomorrow, and I want yours beside it." The coffee arrives for a year.',
      lost: 'She wins, and is unbearable about it for exactly four minutes, and then ' +
        'says the thing she has never said: "Go again. I will wait."',
    }),
  ]);

  /* How many runs the glow-off allows before she takes it. */
  const GLOW_OFF_RUNS = 3;

  function actById(id) {
    return ACTS.find(function (a) { return a.id === id; }) || null;
  }

  function finaleAct() {
    return ACTS.find(function (a) { return a.finale; }) || null;
  }

  /* --------------------------------------------------------------- the score */

  /*
   * The glow-off score: the brightest reporter in the dish, divided by what the cell
   * is carrying. One good unit scores well; copies score better, which is the whole
   * lesson of her entry and the way past it.
   */
  function scoreOfRun(final, burden) {
    const best = brightest(final);
    if (!best) return 0;
    return Math.round(best / (1 + Math.max(0, burden || 0)));
  }

  function brightest(final) {
    let best = 0;
    if (!final) return 0;
    for (const name of REPORTERS) {
      if (typeof final[name] === 'number' && final[name] > best) best = final[name];
    }
    return best;
  }

  /* Her entry, scored by the same rule. Needs the simulator, so it is worked out once. */
  let herScoreCache = null;
  function herScore() {
    if (herScoreCache !== null) return herScoreCache;
    if (!engine || typeof engine.simulate !== 'function') return 946;
    const result = engine.simulate(HER_ENTRY.slice(), { chemicals: {} });
    const validation = engine.validate(HER_ENTRY.slice());
    herScoreCache = scoreOfRun(result.final, validation.burden);
    return herScoreCache;
  }

  /* The score of the run the player has just taken. */
  function scoreOf(ctx) {
    const c = ctx || {};
    const final = (c.result && c.result.final) || {};
    const burden = typeof c.burden === 'number' ? c.burden : 0;
    return scoreOfRun(final, burden);
  }

  /* --------------------------------------------------------------- the acts */

  /*
   * The act she is due to bring, for a player who has reached `highest` and is
   * standing on level `level`. Nothing is due on the free bench, and nothing twice:
   * an act settled either way is finished, except the glow-off, which she will offer
   * again after a loss once another level has gone by.
   */
  function due(record, level, highest) {
    const r = sanitise(record);
    const scored = level !== 0 && level !== null && level !== undefined;
    if (!scored) return null;
    const reach = typeof highest === 'number' ? highest : (typeof level === 'number' ? level : 1);
    for (const act of ACTS) {
      if (act.after > reach) continue;
      if (r.won[act.id]) continue;
      if (!r.lost[act.id]) return act;
      /* Lost. Only the glow-off comes back, and not on the level it was lost on. */
      if (act.finale && r.lostOn !== level) return act;
    }
    return null;
  }

  /* How many runs an act allows once she is standing there. */
  function runsAllowed(act) {
    if (!act) return 0;
    if (act.finale) return GLOW_OFF_RUNS;
    if (act.terms.some(function (t) { return t.kind === 'first'; })) return 1;
    return 0; /* no limit */
  }

  /* -------------------------------------------------------------- judging */

  /*
   * ctx is app.js's objective context plus `passed`, whether the level was cleared on
   * this run, and `runsHere`, how many runs have been taken since she arrived.
   */
  function judge(act, ctx) {
    if (!act) return false;
    return act.terms.every(function (term) { return meets(term, ctx); });
  }

  function meets(term, ctx) {
    const c = ctx || {};
    const parts = typeof c.parts === 'number' ? c.parts : 0;
    const burden = typeof c.burden === 'number' ? c.burden : 0;
    switch (term.kind) {
      case 'pass':
        return !!c.passed;
      case 'lean':
        return parts > 0 && parts <= term.limit;
      case 'light':
        return burden <= term.limit;
      case 'bright':
        return brightest((c.result && c.result.final) || {}) > term.limit;
      case 'first':
        return (c.runsHere || 1) <= 1;
      case 'beat':
        return scoreOf(c) > herScore();
      default:
        return false;
    }
  }

  /* An act is lost once it plainly cannot be met any more. */
  function lostNow(act, ctx) {
    if (!act) return false;
    const c = ctx || {};
    const runs = c.runsHere || 0;
    const limit = runsAllowed(act);
    if (!limit) return false;
    return runs >= limit && !judge(act, ctx);
  }

  /* Which terms are met and which are not, for the panel's running score. */
  function termState(act, ctx) {
    if (!act) return [];
    return act.terms.map(function (term) {
      return { kind: term.kind, limit: term.limit, met: meets(term, ctx), text: termText(term) };
    });
  }

  function termText(term) {
    switch (term.kind) {
      case 'pass': return 'clear the level';
      case 'lean': return term.limit + ' blocks or fewer';
      case 'light': return 'load at ' + term.limit.toFixed(2) + ' or under';
      case 'bright': return 'a reporter above ' + term.limit + ' AU';
      case 'first': return 'first run, no second go';
      case 'beat': return 'score above her ' + herScore();
      default: return term.kind;
    }
  }

  /* What an act pays. The whiteboard upgrade still lifts it. */
  function payout(act, options) {
    const bonus = (options && options.rivalBonus) || 1;
    return Math.round((act && act.xp ? act.xp : 0) * bonus);
  }

  /* ------------------------------------------------------------- standing */

  /*
   * Where the argument stands: how many each way, and the line she is carrying it
   * with. Used for the heading above her in the panel.
   */
  function standing(record) {
    const r = sanitise(record);
    const won = Object.keys(r.won).length;
    const lost = Object.keys(r.lost).length;
    const finale = r.won['glow-off'] ? 'won' : (r.lost['glow-off'] ? 'lost' : null);
    return {
      won: won,
      lost: lost,
      settled: won + lost,
      total: ACTS.length,
      finale: finale,
      line: standingLine(won, lost, finale),
    };
  }

  function standingLine(won, lost, finale) {
    if (finale === 'won') return 'The glow-off is yours. She is, alarmingly, a friend now.';
    if (finale === 'lost') return 'She took the glow-off. There is a rematch in it.';
    if (!won && !lost) return 'She has not lost a bet in this building. Her words.';
    if (won && !lost) return 'You are ' + won + ' up on her, and she has started arriving early.';
    if (!won && lost) return 'She is ' + lost + ' up, and keeping the tally on her own board.';
    return 'The tally stands at ' + won + ' to you, ' + lost + ' to her.';
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = {
      won: Object.create(null),
      lost: Object.create(null),
      lostOn: null,
      best: 0,
    };
    if (!data || typeof data !== 'object') return out;
    for (const key of ['won', 'lost']) {
      if (data[key] && typeof data[key] === 'object') {
        for (const id of Object.keys(data[key])) {
          if (data[key][id] && actById(id)) out[key][id] = true;
        }
      }
    }
    if (typeof data.lostOn === 'number' || typeof data.lostOn === 'string') out.lostOn = data.lostOn;
    if (typeof data.best === 'number' && data.best > 0) out.best = Math.round(data.best);
    return out;
  }

  function settle(record, act, won, levelId) {
    const next = sanitise(record);
    if (won) {
      next.won[act.id] = true;
      delete next.lost[act.id];
    } else {
      next.lost[act.id] = true;
      next.lostOn = levelId === undefined ? next.lostOn : levelId;
    }
    return next;
  }

  /* Keep the best glow-off score the bench has ever posted. */
  function noteScore(record, score) {
    const next = sanitise(record);
    if (score > next.best) next.best = Math.round(score);
    return next;
  }

  function actsWon(record) {
    return Object.keys(sanitise(record).won).length;
  }

  return {
    ACTS: ACTS,
    REPORTERS: REPORTERS,
    HER_ENTRY: HER_ENTRY,
    GLOW_OFF_RUNS: GLOW_OFF_RUNS,
    actById: actById,
    finaleAct: finaleAct,
    herScore: herScore,
    scoreOf: scoreOf,
    scoreOfRun: scoreOfRun,
    brightest: brightest,
    due: due,
    runsAllowed: runsAllowed,
    judge: judge,
    lostNow: lostNow,
    termState: termState,
    termText: termText,
    payout: payout,
    standing: standing,
    sanitise: sanitise,
    settle: settle,
    noteScore: noteScore,
    actsWon: actsWon,
  };
});
