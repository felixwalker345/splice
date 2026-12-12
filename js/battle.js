/*
 * Splice: the glow-off. Plain functions, no DOM, no storage, no randomness beyond the
 * seed it is handed, so the same two circuits always have the same bout.
 *
 * A bout is friendly and nothing is hurt: two creatures are put in a dish together and
 * show off what their circuits can do. That is the point of it. A creature that only
 * glows has one thing to show; a circuit that also swims, stains, calls out or carries
 * a poison and its antidote has more, and the bout is where the difference shows.
 * Every move comes from something the engine actually worked out about the run, never
 * from a number made up here.
 *
 * Loaded the same two ways as the engine: a classic script on the Splice namespace in
 * the browser, and require() in Node for the tests.
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const parts = inNode ? require('./parts.js') : globalThis.Splice.parts;
  const engine = inNode ? require('./engine.js') : globalThis.Splice.engine;
  const api = factory(parts, engine);
  if (inNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.battle = api;
  }
})(function (parts, engine) {
  'use strict';

  const { CONSTANTS, getPart } = parts;

  /* How many rounds a bout runs before it is called on what is left standing. */
  const ROUNDS = 10;

  /* The brightness a glow is measured against, so one reporter at full tilt is 1. */
  const GLOW_FULL = 900;

  function clamp01(v) {
    return !isFinite(v) ? 0 : Math.max(0, Math.min(1, v));
  }

  function round1(v) {
    return Math.round(v * 10) / 10;
  }

  /* --------------------------------------------------------------- stats

   What a creature brings to the dish, worked out from one run of its circuit. Every
   line of this reads the engine's own account of the run: the reporters it settled
   at, and the outcomes the effect genes produced.
  */
  function statsFor(options) {
    const opts = options || {};
    const construct = (opts.construct || []).slice();
    const result = opts.result || null;
    const final = (result && result.final) || {};
    const outcomes = opts.outcomes || (result ? engine.outcomes(result, construct) : null) || {};
    const burden = typeof opts.burden === 'number'
      ? opts.burden
      : engine.burdenOf(engine.parse(construct).units);
    const bonus = typeof opts.bonus === 'number' ? Math.max(0, opts.bonus) : 0;

    let glow = 0;
    const colours = [];
    for (const id of construct) {
      const part = getPart(id);
      if (!part || !part.reporter) continue;
      const level = final[part.protein] || 0;
      if (level <= 0) continue;
      glow += level;
      if (colours.indexOf(part.colour) === -1) colours.push(part.colour);
    }

    const poison = outcomes.poison || null;
    const lethal = (poison && poison.lethal) || CONSTANTS.lethal || 250;
    /* Antidote protein in the cell, whether or not there is a poison to answer. */
    const antidote = (outcomes.effects || [])
      .filter(function (e) { return e.kind === 'antidote'; })
      .reduce(function (sum, e) { return sum + (e.level || 0); }, 0);
    const signals = outcomes.signals || {};
    let call = 0;
    for (const name of Object.keys(signals)) call = Math.max(call, signals[name] || 0);

    const raw = {
      /* Light, which is what a glow-off is nominally about. */
      glow: clamp01(glow / GLOW_FULL),
      /* Colours held at once: a cell showing two is harder to look away from. */
      colours: colours.length,
      /* Motor protein: how hard it can move. */
      dash: clamp01(outcomes.swim || 0),
      /* Pigment: a colour that needs no lamp, and something to hide behind. */
      stain: outcomes.stain ? clamp01(outcomes.stain.strength || 0) : 0,
      /* Poison it is carrying, over whatever antidote holds it back. */
      venom: poison ? clamp01((poison.net || 0) / lethal) : 0,
      /*
       * Antidote about, which also steadies it against someone else's poison. A cell
       * can carry the antidote without the poison, which is a sensible thing to do
       * before a bout, so this counts the protein rather than the engine's net.
       */
      guard: clamp01(antidote / lethal),
      /* The crowd signal it leaks, which it can use to work itself up. */
      call: clamp01(call / 0.8),
      burden: Math.max(0, burden),
      /* A cell its own poison has already killed cannot show off at all. */
      alive: outcomes.alive === undefined ? true : !!outcomes.alive,
    };

    /*
     * Vigour is how long it keeps going. A light load leaves room to perform and an
     * antidote steadies the cell, but the biggest part of it is breadth: a circuit
     * that can do three things has three ways to stay in the bout, and a cell that
     * only glows runs out of ideas. The stage bonus from js/evolution.js lifts it a
     * little, never enough to beat a better circuit.
     */
    const breadth = [raw.dash > 0.12, raw.stain > 0.15, raw.venom > 0.08, raw.guard > 0.08,
      raw.call > 0.1, raw.colours > 1].filter(Boolean).length;
    const vigour = Math.round((52 + 24 * clamp01(1 - raw.burden / 2) + 10 * breadth) * (1 + bonus));
    const poise = round1(1 + bonus);

    return Object.assign({}, raw, {
      bonus: bonus,
      vigour: raw.alive ? Math.max(20, vigour) : 1,
      scale: poise,
      moves: movesFor(raw),
    });
  }

  /* --------------------------------------------------------------- moves

   What a creature can do, and only what its circuit gave it. Each move says where it
   came from, so the panel can tell the player which part of their build is talking.
  */
  const MOVE_SPECS = Object.freeze([
    Object.freeze({
      id: 'flash',
      name: 'Flash',
      from: 'its reporters',
      needs: function (s) { return s.glow > 0.08; },
      power: function (s) { return 8 + 18 * s.glow + (s.colours > 1 ? 3 : 0); },
      kind: 'hit',
      line: 'goes up like a bulb',
    }),
    Object.freeze({
      id: 'charge',
      name: 'Charge',
      from: 'its motor',
      needs: function (s) { return s.dash > 0.12; },
      power: function (s) { return 7 + 20 * s.dash; },
      kind: 'hit',
      /* A charge is harder to duck, so it goes through half of any cover. */
      pierce: 0.5,
      line: 'crosses the dish before anyone can look away',
    }),
    Object.freeze({
      id: 'cloud',
      name: 'Cloud',
      from: 'its poison',
      needs: function (s) { return s.venom > 0.08; },
      power: function (s) { return 6 + 11 * s.venom; },
      kind: 'poison',
      over: 3,
      line: 'lets a little of the poison go',
    }),
    Object.freeze({
      id: 'blend',
      name: 'Blend',
      from: 'its pigment',
      needs: function (s) { return s.stain > 0.15; },
      power: function (s) { return 0.35 + 0.4 * s.stain; },
      kind: 'cover',
      line: 'goes the colour of the dish',
    }),
    Object.freeze({
      id: 'rally',
      name: 'Rally',
      from: 'the crowd signal',
      needs: function (s) { return s.call > 0.1; },
      power: function (s) { return 0.18 + 0.3 * s.call; },
      kind: 'rally',
      line: 'calls, and the colony answers',
    }),
    Object.freeze({
      id: 'nudge',
      name: 'Nudge',
      from: 'sheer cheek',
      needs: function () { return true; },
      power: function () { return 7; },
      kind: 'hit',
      line: 'bumps the other one, gently',
    }),
  ]);

  /*
   * A creature's moves. A stage from js/evolution.js is not passed in here on purpose:
   * growing up gives a creature staying power, never a harder punch, so loyalty can
   * carry a close bout but never beats a circuit that is simply built better.
   */
  function movesFor(stats) {
    const out = [];
    for (const spec of MOVE_SPECS) {
      if (!spec.needs(stats)) continue;
      const power = round1(spec.power(stats));
      out.push({
        id: spec.id,
        name: spec.name,
        from: spec.from,
        kind: spec.kind,
        power: power,
        over: spec.over || 0,
        pierce: spec.pierce || 0,
        line: spec.line,
      });
    }
    return out;
  }

  /* ------------------------------------------------------------- the bout */

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function seedOf(a, b) {
    const text = (a || []).join(',') + '|' + (b || []).join(',');
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /*
   * Which move a side plays this round. Not clever, and it does not have to be: cover
   * when it has taken a beating and has cover to take, rally early if it can, poison
   * while none is working, and otherwise the hardest hit it has. The small random
   * nudge is what keeps two similar circuits from playing out identically.
   */
  function choose(side, foe, random) {
    const moves = side.stats.moves;
    const pick = function (id) { return moves.find(function (m) { return m.id === id; }); };
    const health = side.hp / side.maxHp;
    const hardest = moves.reduce(function (best, m) {
      return m.kind === 'hit' && (!best || m.power > best.power) ? m : best;
    }, null);
    /*
     * Nobody poses two turns running. A creature that spent its last turn hiding or
     * calling has to show something this turn, which is what keeps a bout moving.
     */
    if (side.passes >= 1) return hardest || moves[0];
    const cover = pick('blend');
    if (cover && side.cover <= 0 && health < 0.5 && random() < 0.7) return cover;
    const rallyMove = pick('rally');
    /* Working the colony up is only worth a turn when there is a real punch behind it. */
    if (rallyMove && side.rally < 2 && health > 0.35 && hardest && hardest.power >= 14 &&
        random() < 0.7) {
      return rallyMove;
    }
    const poisonMove = pick('cloud');
    if (poisonMove && foe.poison <= 0 && random() < 0.85) return poisonMove;
    const hits = moves.filter(function (m) { return m.kind === 'hit'; });
    hits.sort(function (x, y) { return y.power - x.power; });
    if (!hits.length) return moves[0];
    if (hits.length > 1 && random() < 0.2) return hits[1];
    return hits[0];
  }

  function newSide(name, stats) {
    return {
      name: name,
      stats: stats,
      hp: stats.vigour,
      maxHp: stats.vigour,
      cover: 0,
      coverStrength: 0,
      rally: 0,
      /* Turns in a row spent on something other than a hit. */
      passes: 0,
      poison: 0,
      poisonPower: 0,
    };
  }

  function damage(attacker, defender, move, random) {
    const lift = 1 + attacker.rally * 0.28;
    /* A small wobble, so a bout has a bit of life in it without being a coin toss. */
    const wobble = 0.9 + random() * 0.2;
    let hit = move.power * lift * wobble;
    if (defender.cover > 0) {
      const through = move.pierce || 0;
      hit *= through + (1 - through) * (1 - defender.coverStrength);
    }
    /* An antidote in the cell steadies it against everything, a little. */
    hit *= 1 - 0.25 * defender.stats.guard;
    return Math.max(1, Math.round(hit));
  }

  /*
   * Fight a bout. Both sides are { name, stats }. Returns the whole thing: every round
   * as a line of text and the numbers behind it, who won, and why.
   */
  function fight(you, rival, options) {
    const opts = options || {};
    const random = rng(opts.seed === undefined ? seedOf(opts.yourConstruct, opts.rivalConstruct) : opts.seed);
    const a = newSide(you.name || 'Yours', you.stats);
    const b = newSide(rival.name || 'Theirs', rival.stats);
    const rounds = [];

    /* A creature its own poison has killed cannot take the dish at all. */
    if (!a.stats.alive || !b.stats.alive) {
      const fallen = !a.stats.alive ? a : b;
      const standing = fallen === a ? b : a;
      return {
        rounds: [{
          n: 1,
          text: fallen.name + ' never made it to the dish: its own poison saw to that. ' +
            standing.name + ' wins by walking in.',
          you: a.hp,
          rival: b.hp,
        }],
        winner: fallen === a ? 'rival' : 'you',
        why: 'poisoned',
        you: { hp: a.stats.alive ? a.hp : 0, max: a.maxHp },
        rival: { hp: b.stats.alive ? b.hp : 0, max: b.maxHp },
      };
    }

    /* The faster creature goes first, and a tie goes to the brighter one. */
    const aFirst = a.stats.dash > b.stats.dash ||
      (a.stats.dash === b.stats.dash && a.stats.glow >= b.stats.glow);

    for (let n = 1; n <= ROUNDS && a.hp > 0 && b.hp > 0; n++) {
      const order = aFirst ? [[a, b], [b, a]] : [[b, a], [a, b]];
      for (const [side, foe] of order) {
        if (side.hp <= 0 || foe.hp <= 0) continue;
        const move = choose(side, foe, random);
        side.passes = move.kind === 'hit' ? 0 : side.passes + 1;
        const text = [];
        if (move.kind === 'hit') {
          const hit = damage(side, foe, move, random);
          foe.hp = Math.max(0, foe.hp - hit);
          text.push(side.name + ' ' + move.line + ': ' + hit + ' off ' + foe.name + '.');
        } else if (move.kind === 'poison') {
          foe.poison = move.over;
          foe.poisonPower = move.power;
          text.push(side.name + ' ' + move.line + '. ' + foe.name + ' will feel that for ' +
            move.over + ' rounds.');
        } else if (move.kind === 'cover') {
          side.cover = 2;
          side.coverStrength = Math.min(0.75, move.power);
          text.push(side.name + ' ' + move.line + '.');
        } else if (move.kind === 'rally') {
          side.rally = Math.min(2, side.rally + 1);
          text.push(side.name + ' ' + move.line + ': everything it does hits harder now.');
        }
        rounds.push({ n: n, side: side === a ? 'you' : 'rival', move: move.id, text: text.join(' '), you: a.hp, rival: b.hp });
      }
      /* End of the round: poison bites, cover fades. */
      for (const side of [a, b]) {
        if (side.poison > 0 && side.hp > 0) {
          const bite = Math.max(1, Math.round(side.poisonPower * (1 - 0.4 * side.stats.guard)));
          side.hp = Math.max(0, side.hp - bite);
          side.poison -= 1;
          rounds.push({
            n: n,
            side: side === a ? 'you' : 'rival',
            move: 'poison',
            text: side.name + ' is still carrying the poison: ' + bite + ' more off.',
            you: a.hp,
            rival: b.hp,
          });
        }
        if (side.cover > 0) side.cover -= 1;
      }
    }

    let winner = 'draw';
    let why = 'on points';
    if (a.hp <= 0 && b.hp > 0) { winner = 'rival'; why = 'knocked out'; }
    else if (b.hp <= 0 && a.hp > 0) { winner = 'you'; why = 'knocked out'; }
    else if (a.hp > b.hp) { winner = 'you'; }
    else if (b.hp > a.hp) { winner = 'rival'; }

    return {
      rounds: rounds,
      winner: winner,
      why: why,
      you: { hp: a.hp, max: a.maxHp },
      rival: { hp: b.hp, max: b.maxHp },
    };
  }

  /* ------------------------------------------------------------ the rivals

   Six benches down the corridor, each with a circuit of its own and a different thing
   to show. Their constructs are real: the stats come out of the same simulator the
   player's do, so nothing here is a boast the engine would not back up. A test plays
   each of them to be sure the ladder climbs.
  */
  const RIVALS = Object.freeze([
    Object.freeze({
      id: 'dot',
      name: 'Dot',
      who: 'A first year with one good idea.',
      blurb: 'Green, and nothing but green. They have been practising.',
      construct: Object.freeze(['J23106', 'B0032', 'GFP', 'B0015']),
      chemicals: Object.freeze({}),
    }),
    Object.freeze({
      id: 'moss',
      name: 'Moss',
      who: 'Keeps a blue colony on the windowsill.',
      blurb: 'Bright, and stained blue through, so it can go the colour of the dish when it suits.',
      construct: Object.freeze(['J23119', 'B0034', 'amilCP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015']),
      chemicals: Object.freeze({}),
    }),
    Object.freeze({
      id: 'pip',
      name: 'Pip',
      who: 'Two benches down, always in a hurry.',
      blurb: 'Hardly glows at all. Crosses the dish before you have focused.',
      construct: Object.freeze(['J23117', 'B0034', 'GFP', 'B0015', 'J23119', 'B0032', 'motA', 'B0015']),
      chemicals: Object.freeze({}),
    }),
    Object.freeze({
      id: 'quill',
      name: 'Quill',
      who: 'Writes everything down, including this.',
      blurb: 'Red, quick, and talks to its own colony until it is twice the creature.',
      construct: Object.freeze([
        'J23119', 'B0034', 'luxI', 'B0015',
        'J23119', 'B0034', 'RFP', 'B0015',
        'J23106', 'B0034', 'motA', 'B0015',
      ]),
      chemicals: Object.freeze({}),
    }),
    Object.freeze({
      id: 'vex',
      name: 'Vex',
      who: 'The safety office has a file on them.',
      blurb: 'Carries a poison and its antidote, and is not shy about either.',
      construct: Object.freeze([
        'J23106', 'B0032', 'ccdB', 'B0015',
        'J23119', 'B0034', 'ccdA', 'B0015',
        'J23119', 'B0034', 'GFP', 'B0015',
        'J23106', 'B0032', 'amilCP', 'B0015',
      ]),
      chemicals: Object.freeze({}),
    }),
    Object.freeze({
      id: 'professor',
      name: 'Professor Ode',
      who: 'Runs the lab. Does this for fun.',
      blurb: 'Bright, quick, stained, guarded, and calling the whole time. Beat this and the corridor will hear.',
      construct: Object.freeze([
        'J23119', 'B0034', 'GFP', 'B0015',
        'J23119', 'B0032', 'motA', 'B0015',
        'J23106', 'B0032', 'amilCP', 'B0015',
        'J23119', 'B0032', 'luxI', 'B0015',
        'J23106', 'B0032', 'ccdA', 'B0015',
      ]),
      chemicals: Object.freeze({}),
    }),
  ]);

  function rivalById(id) {
    return RIVALS.find(function (r) { return r.id === id; }) || null;
  }

  /* Work a rival's stats out of its own construct, the same way a player's are. */
  function rivalStats(rival) {
    const result = engine.simulate(rival.construct.slice(), { chemicals: Object.assign({}, rival.chemicals) });
    return statsFor({
      construct: rival.construct.slice(),
      result: result,
      outcomes: engine.outcomes(result, rival.construct.slice()),
    });
  }

  /* A rival is open once the one before it has been beaten. The first is always open. */
  function openRivals(beaten) {
    const won = beaten || {};
    const out = [];
    let allow = true;
    for (const rival of RIVALS) {
      out.push({ rival: rival, open: allow, beaten: !!won[rival.id] });
      allow = !!won[rival.id];
    }
    return out;
  }

  function nextRival(beaten) {
    const row = openRivals(beaten).find(function (r) { return r.open && !r.beaten; });
    return row ? row.rival : null;
  }

  /* --------------------------------------------------------------- record */

  function sanitise(data) {
    const out = { v: 1, beaten: Object.create(null), fought: 0, won: 0 };
    if (!data || typeof data !== 'object') return out;
    if (data.beaten && typeof data.beaten === 'object') {
      for (const id of Object.keys(data.beaten)) {
        if (data.beaten[id] && rivalById(id)) out.beaten[id] = true;
      }
    }
    const fought = Math.floor(data.fought);
    const won = Math.floor(data.won);
    if (isFinite(fought) && fought > 0) out.fought = Math.min(99999, fought);
    if (isFinite(won) && won > 0) out.won = Math.min(99999, won);
    if (out.won > out.fought) out.fought = out.won;
    return out;
  }

  function recordBout(data, rivalId, outcome) {
    const next = sanitise(data);
    next.fought = Math.min(99999, next.fought + 1);
    if (outcome && outcome.winner === 'you') {
      next.won = Math.min(99999, next.won + 1);
      if (rivalById(rivalId)) next.beaten[rivalId] = true;
    }
    return next;
  }

  return {
    ROUNDS: ROUNDS,
    GLOW_FULL: GLOW_FULL,
    MOVE_SPECS: MOVE_SPECS,
    RIVALS: RIVALS,
    STORAGE_KEY: 'splice.battle.v1',
    statsFor: statsFor,
    movesFor: movesFor,
    fight: fight,
    seedOf: seedOf,
    rivalById: rivalById,
    rivalStats: rivalStats,
    openRivals: openRivals,
    nextRival: nextRival,
    sanitise: sanitise,
    recordBout: recordBout,
  };
});
