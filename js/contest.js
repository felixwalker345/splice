/*
 * Splice: the bench-off. Four open competitions, each with one number to beat.
 *
 * A competition states a rule for scoring and nothing else: build whatever you like and
 * post a score. The department's own entries are real constructs, scored by the same
 * engine at the same moment, so the ladder cannot drift away from the simulation and
 * nobody's entry is a number somebody typed in. Everything stays on this machine:
 * no score ever leaves it.
 *
 * Plain data and pure functions. Scores are always "higher is better", so one table
 * draws them all, and a score is read off runs of one construct, as the levels are.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), engine: require('./engine.js') }
    : { parts: globalThis.Splice.parts, engine: globalThis.Splice.engine };
  const api = factory(deps.parts, deps.engine);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.contest = api;
  }
})(function (parts, engine) {
  'use strict';

  const { CONSTANTS, PARTS } = parts;

  const REPORTERS = (function () {
    const out = Object.create(null);
    for (const part of PARTS) {
      if (part.type === 'cds' && part.reporter && part.protein) out[part.protein] = part.colour;
    }
    return Object.freeze(out);
  })();

  const OPEN_BENCH = Object.freeze([
    'J23119', 'J23111', 'J23110', 'J23106', 'J23116', 'J23117', 'J23114',
    'B0034', 'B0032', 'B0031', 'B0033', 'GFP', 'sfGFP', 'RFP', 'BFP',
    'B0015', 'B0010', 'pLac', 'LacI', 'pTet', 'TetR', 'LVA', 'AAV',
  ]);

  /* --------------------------------------------------------------- reading */

  function lightsOf(run) {
    const out = Object.create(null);
    const final = (run && run.final) || {};
    for (const protein of Object.keys(final)) {
      const colour = REPORTERS[protein];
      if (!colour) continue;
      out[colour] = (out[colour] || 0) + final[protein];
    }
    return out;
  }

  function greenOf(run) {
    return lightsOf(run).green || 0;
  }

  function loadOf(run) {
    return run && typeof run.load === 'number' ? run.load : 0;
  }

  function hasChem(run, id) {
    const chems = (run && run.chemicals) || {};
    return (chems[id] || 0) > 0;
  }

  /* The first minute a colour crosses the ON line, or null if it never does. */
  function crossesAt(run, colour) {
    const series = (run && run.series) || null;
    const time = (run && run.time) || null;
    if (!series || !time) return null;
    for (let i = 0; i < time.length; i++) {
      let light = 0;
      for (const protein of Object.keys(series)) {
        if (REPORTERS[protein] === colour) light += series[protein][i] || 0;
      }
      if (light >= CONSTANTS.onAbove) return time[i];
    }
    return null;
  }

  /* ---------------------------------------------------------------- events */

  /*
   * Each event scores a set of runs of one construct. A run that was never made, or a
   * circuit that cannot do the job at all, scores zero rather than failing.
   */
  const EVENTS = Object.freeze([
    {
      id: 'per-block',
      after: 12,
      title: 'Brightest per block',
      rule: 'Green in a plain dish, divided by the blocks you used.',
      unit: 'AU a block',
      chemicals: [],
      score: function (runs) {
        let best = 0;
        for (const run of runs) {
          const blocks = (run.construct || []).length;
          if (!blocks) continue;
          best = Math.max(best, greenOf(run) / blocks);
        }
        return best;
      },
      entries: [
        { name: 'Agnes', construct: ['J23106', 'B0034', 'GFP', 'B0015'] },
        { name: 'Mirren', construct: ['J23119', 'B0034', 'GFP', 'B0015'] },
        { name: 'Dr Vance', construct: ['J23119', 'B0034', 'sfGFP', 'B0015'] },
      ],
    },
    {
      id: 'both-colours',
      after: 12,
      title: 'Both colours at once',
      rule: 'One cell, green and red together. Your score is the weaker of the two.',
      unit: 'AU',
      chemicals: [],
      score: function (runs) {
        let best = 0;
        for (const run of runs) {
          const lights = lightsOf(run);
          best = Math.max(best, Math.min(lights.green || 0, lights.red || 0));
        }
        return best;
      },
      entries: [
        { name: 'Agnes', construct: ['J23111', 'B0034', 'GFP', 'B0015', 'J23111', 'B0034', 'RFP', 'B0015'] },
        { name: 'Mirren', construct: ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'] },
        { name: 'Dr Vance', construct: ['J23119', 'B0034', 'sfGFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'] },
      ],
    },
    {
      id: 'widest',
      after: 12,
      title: 'The widest switch',
      rule: 'Green with IPTG in, less green without. The gap is your score.',
      unit: 'AU',
      chemicals: ['IPTG'],
      score: function (runs) {
        let lit = 0;
        let dark = Infinity;
        for (const run of runs) {
          const green = greenOf(run);
          if (hasChem(run, 'IPTG')) lit = Math.max(lit, green);
          else dark = Math.min(dark, green);
        }
        if (!lit || dark === Infinity) return 0;
        return Math.max(0, lit - dark);
      },
      entries: [
        { name: 'Agnes', construct: ['pLac', 'B0032', 'GFP', 'B0015'] },
        { name: 'Mirren', construct: ['pLac', 'B0034', 'GFP', 'B0015'] },
        { name: 'Dr Vance', construct: ['pLac', 'B0032', 'sfGFP', 'B0015'] },
      ],
      /* Scored across both dishes, so the ladder runs each entry twice. */
      dishes: [{}, { IPTG: 1 }],
    },
    {
      id: 'quickest',
      after: 12,
      title: 'Quickest to the line',
      rule: 'How soon green passes 300 AU. The sooner it does, the higher the score.',
      unit: 'points',
      chemicals: [],
      score: function (runs) {
        let best = 0;
        for (const run of runs) {
          const at = crossesAt(run, 'green');
          if (at === null) continue;
          best = Math.max(best, Math.max(0, 240 - at));
        }
        return best;
      },
      entries: [
        { name: 'Agnes', construct: ['J23106', 'B0034', 'GFP', 'B0015'] },
        { name: 'Mirren', construct: ['J23110', 'B0034', 'sfGFP', 'B0015'] },
        { name: 'Dr Vance', construct: ['J23111', 'B0034', 'GFP', 'B0015'] },
      ],
    },
  ].map(function (event) {
    return Object.freeze(Object.assign({ bench: OPEN_BENCH, dishes: [{}] }, event));
  }));

  function eventById(id) {
    return EVENTS.find(function (e) { return e.id === id; }) || null;
  }

  function openEvents(passed) {
    return EVENTS.filter(function (e) { return passed >= e.after; });
  }

  /* -------------------------------------------------------------- the ladder */

  /* Run a construct in every dish the event is scored over. */
  function runsOf(event, ids) {
    return event.dishes.map(function (dish) {
      const result = engine.simulate(ids, { chemicals: Object.assign({}, dish) });
      result.construct = ids.slice();
      return result;
    });
  }

  /* What a construct scores in an event, by the event's own rule. */
  function scoreOf(event, ids) {
    if (!ids || !ids.length) return 0;
    if (engine.validate(ids, {}).errors.length) return 0;
    return event.score(runsOf(event, ids));
  }

  /*
   * The ladder: the department's entries, scored now, with yours put in by score. Your
   * row is marked, so the table can show where you stand without a second list.
   */
  function ladder(event, mine) {
    const rows = event.entries.map(function (entry) {
      return { name: entry.name, score: scoreOf(event, entry.construct), you: false };
    });
    if (mine && typeof mine.score === 'number' && mine.score > 0) {
      rows.push({ name: 'You', score: mine.score, you: true, blocks: mine.blocks });
    }
    rows.sort(function (a, b) { return b.score - a.score; });
    return rows.map(function (row, i) { return Object.assign({ place: i + 1 }, row); });
  }

  /* The score to beat: the best of the department's entries. */
  function markToBeat(event) {
    return event.entries.reduce(function (top, entry) {
      return Math.max(top, scoreOf(event, entry.construct));
    }, 0);
  }

  function pretty(score) {
    if (score >= 100) return String(Math.round(score));
    if (score >= 10) return score.toFixed(1);
    return score.toFixed(2);
  }

  /* ---------------------------------------------------------- the objective */

  function sameConstruct(ctx) {
    const key = ctx.construct.join(',');
    const out = (ctx.runs || []).filter(function (r) {
      return r.construct && r.construct.join(',') === key;
    });
    /* The live run carries no construct of its own; it is the bench's. */
    if (ctx.result) {
      const live = ctx.result;
      if (!live.construct) live.construct = ctx.construct.slice();
      if (out.indexOf(live) === -1) out.push(live);
    }
    return out;
  }

  /* What the player's runs of the construct on the bench score, right now. */
  function scoreFrom(event, ctx) {
    const runs = sameConstruct(ctx);
    return runs.length ? event.score(runs) : 0;
  }

  function levelFor(event) {
    const mark = markToBeat(event);
    return Object.freeze({
      id: 'contest-' + event.id,
      custom: true,
      contest: event.id,
      eyebrow: 'Bench-off',
      title: event.title,
      goal: event.rule,
      intro: event.rule + ' The bench is open: build whatever you like.',
      unlocks: Object.freeze(event.bench.slice()),
      chemicals: Object.freeze(event.chemicals.slice()),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      objectives: Object.freeze([Object.freeze({
        id: 'beat',
        text: 'Beat the bench: ' + pretty(mark) + ' ' + event.unit,
        check: function (ctx) { return scoreFrom(event, ctx) > mark; },
        progress: function (ctx) {
          const score = scoreFrom(event, ctx);
          return score > 0 ? pretty(score) + ' ' + event.unit : null;
        },
        setup: null,
      })]),
    });
  }

  /* --------------------------------------------------------------- records */

  function sanitise(data) {
    const out = { v: 1, best: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.best || typeof data.best !== 'object') return out;
    for (const id of Object.keys(data.best)) {
      if (!eventById(id)) continue;
      const d = data.best[id];
      if (!d || typeof d !== 'object' || typeof d.score !== 'number' || !isFinite(d.score) || d.score <= 0) continue;
      out.best[id] = {
        score: d.score,
        blocks: typeof d.blocks === 'number' && isFinite(d.blocks) ? Math.floor(d.blocks) : null,
        construct: Array.isArray(d.construct) ? d.construct.filter(function (id2) { return typeof id2 === 'string'; }) : [],
      };
    }
    return out;
  }

  /* A posted score, kept only when it beats what is already on the board. */
  function post(record, eventId, score, construct) {
    const was = record.best[eventId];
    if (!(score > 0) || (was && was.score >= score)) return { record: record, kept: false, was: was || null };
    const next = { v: record.v, best: Object.assign(Object.create(null), record.best) };
    next.best[eventId] = { score: score, blocks: construct.length, construct: construct.slice() };
    return { record: next, kept: true, was: was || null };
  }

  return {
    EVENTS, OPEN_BENCH, REPORTERS,
    eventById, openEvents, runsOf, scoreOf, ladder, markToBeat, pretty,
    scoreFrom, levelFor, sanitise, post, lightsOf, crossesAt,
  };
});
