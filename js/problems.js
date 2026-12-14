/*
 * Splice: the problem board. Stated biological problems, outside the campaign.
 *
 * A problem says what the cell has to do and leaves how to it entirely. Nothing is
 * seeded, no reference answer is shown, and a problem is judged on what the dish does,
 * so anything that behaves right is right. They are harder than the levels they sit
 * beside on purpose: a level teaches one idea, a problem asks for a working strain.
 *
 * Plain data and pure functions. Each goal is a small spec, turned into an objective
 * of the shape the mission panel already draws:
 *
 *   reading  a colour, on or off or inside a band, in named conditions
 *   scent    how plainly the flask smells, with the lid off
 *   budget   blocks used, with no errors
 *   load     what the circuit costs the cell
 *   hold     a reading that is still there late in the run, after a wash
 *   tune     the run, heard as music (js/sonify.js), sounds like the answer's tune
 *   shape    the curve of the light over the run follows a wanted shape (js/trace.js)
 *   tape     what the cell wrote down while nobody watched (js/recorder.js)
 *
 * A goal is judged on a run in a living cell unless it says `in: 'tube'`, which asks
 * for the same build run cell-free (engine options.tube).
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? {
      parts: require('./parts.js'), engine: require('./engine.js'),
      sonify: require('./sonify.js'), trace: require('./trace.js'),
      recorder: require('./recorder.js'),
    }
    : {
      parts: globalThis.Splice.parts, engine: globalThis.Splice.engine,
      sonify: globalThis.Splice.sonify, trace: globalThis.Splice.trace,
      recorder: globalThis.Splice.recorder,
    };
  const api = factory(deps.parts, deps.engine, deps.sonify, deps.trace, deps.recorder);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.problems = api;
  }
})(function (parts, engine, sonify, trace, recorder) {
  'use strict';

  const { CONSTANTS, INDUCERS, PARTS } = parts;
  const ON = CONSTANTS.onAbove;
  const OFF = CONSTANTS.offBelow;

  /* Which protein glows which colour, read off the parts list. */
  const REPORTERS = (function () {
    const out = Object.create(null);
    for (const part of PARTS) {
      if (part.type === 'cds' && part.reporter && part.protein) out[part.protein] = part.colour;
    }
    return Object.freeze(out);
  })();

  /* ------------------------------------------------------------- the board */

  /*
   * `after` is how many levels must be passed before a problem is posted, which also
   * keeps a problem from asking for a part the player has not been given. `bench` is
   * what is in the drawer for it: a working set, not a shortlist of the answer.
   */
  const COMMON = Object.freeze(['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0015', 'B0010', 'GFP', 'RFP']);
  const LOGIC = Object.freeze(COMMON.concat(['pLac', 'pBAD', 'pTet', 'LacI', 'TetR', 'LVA', 'AAV', 'ASV']));

  const PROBLEMS = Object.freeze([
    {
      id: 'cold-smell',
      after: 7,
      title: 'You can smell the cold room',
      brief: 'Nobody notices the cold room door left open. Make a flask that smells of bananas below 30 °C.',
      bench: COMMON.concat(['pCold', 'pHeat', 'pDawn', 'BSMT1']),
      chemicals: [],
      goals: [
        { kind: 'scent', id: 'smell-cold', text: 'Bananas in the cold room', name: 'bananas', above: 0.4, environment: { temperature: 25 } },
        { kind: 'scent', id: 'quiet-warm', text: 'Nothing in the incubator', name: 'bananas', below: 0.1, environment: { temperature: 37 } },
      ],
      answer: ['pCold', 'B0034', 'BSMT1', 'B0015'],
    },
    {
      id: 'night-light',
      after: 11,
      title: 'A light for the dark',
      brief: 'The plant room is checked after dark. Green when the lamp is off, dark when it is on.',
      bench: COMMON.concat(['pDawn', 'pHeat', 'pCold', 'pLac', 'LacI', 'TetR', 'pTet', 'LVA']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'dark-lit', text: 'Green under the lamp: off', colour: 'green', want: 'off', environment: { light: 1 } },
        { kind: 'reading', id: 'lit-dark', text: 'Green in the dark: on', colour: 'green', want: 'on', environment: { light: 0 } },
      ],
      answer: ['pDawn', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
    },
    {
      id: 'lean-and-bright',
      after: 12,
      title: 'Bright, and cheap',
      brief: 'It has to glow hard and still grow. Past 800 AU of green, on a load under 1.5.',
      bench: COMMON.concat(['sfGFP', 'J23111', 'J23110', 'J23116']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'bright', text: 'Green past 800 AU', colour: 'green', want: 'band', lo: 800 },
        { kind: 'load', id: 'cheap', text: 'A load under 1.5', max: 1.5 },
      ],
      answer: ['J23119', 'B0034', 'sfGFP', 'B0015'],
    },
    {
      id: 'four-blocks',
      after: 12,
      title: 'Four blocks, no more',
      brief: 'Everything on the plasmid costs the cell. Settle green between 280 and 320 AU, in four blocks.',
      bench: COMMON.concat(['J23111', 'J23110', 'J23116', 'J23114', 'B0033', 'sfGFP', 'BFP']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'band', text: 'Green between 280 and 320 AU', colour: 'green', want: 'band', lo: 280, hi: 320 },
        { kind: 'budget', id: 'four', text: 'Four blocks, no errors', blocks: 4 },
      ],
      answer: ['J23110', 'B0034', 'GFP', 'B0015'],
    },
    {
      id: 'both-or-nothing',
      after: 15,
      title: 'Both, or nothing',
      brief: 'Green only when the sugar and the crowd signal are both in the dish. One alone is not enough.',
      bench: COMMON.concat(['pBAD', 'pLac', 'pLux', 'LuxR', 'pPhlF', 'PhlF', 'LacI', 'TetR', 'pTet', 'LVA']),
      chemicals: ['arabinose', 'AHL'],
      goals: [
        { kind: 'reading', id: 'both', text: 'Both in: green on', colour: 'green', want: 'on', chemicals: { arabinose: 0.5, AHL: 0.5 } },
        { kind: 'reading', id: 'sugar-only', text: 'Sugar alone: green off', colour: 'green', want: 'off', chemicals: { arabinose: 0.5 } },
        { kind: 'reading', id: 'signal-only', text: 'Signal alone: green off', colour: 'green', want: 'off', chemicals: { AHL: 0.5 } },
      ],
      answer: ['pBAD', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'],
    },
    {
      id: 'own-wire',
      after: 38,
      title: 'A wire nobody else can read',
      brief:
        'Every starter in the drawer is one your own cell can read. Build a stretch ' +
        'that only a polymerase you make yourself can read: red when both signals are ' +
        'in the dish, and dark with neither.',
      bench: COMMON.concat(['pLac', 'pBAD', 'pTet', 'T7n', 'T7c', 'pT7', 'GFPn', 'GFPc']),
      chemicals: ['IPTG', 'arabinose'],
      goals: [
        { kind: 'reading', id: 'wired', text: 'Both in: red on', colour: 'red', want: 'on', chemicals: { IPTG: 1, arabinose: 1 } },
        { kind: 'reading', id: 'quiet', text: 'Nothing in: red off', colour: 'red', want: 'off', chemicals: {} },
      ],
      answer: ['pLac', 'B0034', 'T7n', 'B0015', 'pBAD', 'B0034', 'T7c', 'B0015',
        'pT7', 'B0032', 'RFP', 'B0015'],
    },
    {
      id: 'remembers',
      after: 15,
      title: 'It has to remember',
      brief: 'A splash of aTc at 60 minutes, washed out at 120. Green to begin with, red for good after it.',
      bench: LOGIC.concat(['pLam', 'cI']),
      chemicals: ['aTc'],
      events: [
        { from: 60, to: 120, add: { aTc: 0.5 } },
        { from: 120, to: 240, set: { aTc: 0 } },
      ],
      goals: [
        { kind: 'hold', id: 'green-first', text: 'Green past 200 AU before the splash', colour: 'green', want: 'band', lo: 200, at: 55 },
        { kind: 'hold', id: 'still-red', text: 'Red past 150 AU at the end', colour: 'red', want: 'band', lo: 150, at: 230 },
        { kind: 'hold', id: 'green-last', text: 'Green off at the end', colour: 'green', want: 'off', at: 230 },
      ],
      answer: ['pTet', 'B0032', 'cI', 'AAV', 'B0034', 'RFP', 'B0015', 'pLam', 'B0034', 'TetR', 'LVA', 'B0034', 'GFP', 'B0015'],
    },

    /*
     * Shape requests: the target is a curve over time, drawn on the sketchpad beside
     * the cell. What matters is WHEN the light does things, not how bright it gets, so
     * the scoring scales both curves to their own peak first (see js/trace.js). Each
     * one is a thing real circuits are built to do, and none of them can be reached by
     * turning a promoter up.
     */
    {
      id: 'shape-pulse',
      after: 12,
      shape: 'pulse',
      title: 'One flash, then dark',
      brief: 'Nothing outside the dish changes. Green must flash early and be gone by halfway.',
      bench: COMMON.concat(['sfGFP', 'pTet', 'TetR', 'B0033', 'J23114', 'LVA', 'AAV']),
      chemicals: [],
      goals: [{ kind: 'shape', id: 'pulse', text: 'Green follows the curve', shape: 'pulse', colour: 'green', minPeak: 150 }],
      /* An incoherent feed-forward loop: the reporter and its own repressor start
         together, and the repressor arrives second (Basu et al., PNAS 2004). */
      answer: ['J23117', 'B0033', 'TetR', 'B0015', 'pTet', 'B0034', 'sfGFP', 'B0015'],
    },
    {
      id: 'shape-slow-burn',
      after: 18,
      shape: 'slow-burn',
      title: 'Nothing, nothing, then everything',
      brief: 'Dark for most of the run, then it takes off on its own and stays up.',
      bench: COMMON.concat(['sfGFP', 'pLux', 'LuxR', 'luxI', 'pPhlF', 'PhlF']),
      chemicals: [],
      /* Autoinduction: the cell makes its own crowd signal, which opens the promoter
         that makes more of it. Positive feedback, so the climb is slow then sudden. */
      answer: ['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'luxI', 'B0015', 'pLux', 'B0034', 'sfGFP', 'B0015'],
      goals: [{ kind: 'shape', id: 'burn', text: 'Green follows the curve', shape: 'slow-burn', colour: 'green', minPeak: 300 }],
    },
    {
      id: 'shape-quick-fade',
      after: 12,
      shape: 'quick-fade',
      title: 'Gone in twenty minutes',
      brief: 'Sugar from the start, washed out at minute 120. Green must be dark soon after.',
      bench: LOGIC.concat(['sfGFP']),
      chemicals: ['IPTG'],
      events: [{ from: 120, to: 100000, set: { IPTG: 0 } }],
      /* A short-lived protein: the ssrA tags (Andersen et al., 1998) hand it to the
         cell's own shredder, so the light goes out when the making stops. */
      answer: ['pLac', 'B0034', 'sfGFP', 'LVA', 'B0015'],
      goals: [{
        kind: 'shape', id: 'fade', text: 'Green follows the curve', shape: 'quick-fade',
        colour: 'green', minPeak: 100, chemicals: { IPTG: INDUCERS.IPTG.onValue },
      }],
    },

    /*
     * Tube work: the same build run cell-free, with no cells in it at all. Nothing
     * divides, so nothing is watered down and protein piles up; nothing feeds itself
     * either, so the reaction runs down and stops. Both of these ask for one build
     * that answers in a tube and in a cell, which is how the real thing is used:
     * prototype in the tube, prove it alive (Noireaux and Libchaber, PNAS 2004).
     */
    {
      id: 'tube-fast',
      after: 12,
      tube: true,
      title: 'Before the fuel goes',
      brief: 'Read it in the tube by minute 120, past 600 AU. The same build must sit between 300 and 600 in a cell.',
      bench: COMMON.concat(['sfGFP', 'J23110', 'J23111', 'J23114', 'J23116', 'LVA', 'AAV', 'ASV', 'B0033']),
      chemicals: [],
      goals: [
        { kind: 'hold', id: 'quick', text: 'Past 600 AU in the tube by minute 120', colour: 'green', want: 'band', lo: 600, at: 120, in: 'tube' },
        { kind: 'reading', id: 'alive', text: 'Between 300 and 600 AU in a cell', colour: 'green', want: 'band', lo: 300, hi: 600 },
      ],
      answer: ['J23106', 'B0034', 'GFP', 'B0015'],
    },
    {
      id: 'tube-not-a-cell',
      after: 14,
      tube: true,
      title: 'The tube is not a cell',
      brief: 'A build that is dark in a spent tube and still glowing in a cell. Past 300 AU alive, under 100 in the tube.',
      bench: COMMON.concat(['sfGFP', 'J23110', 'J23111', 'LVA', 'AAV', 'ASV', 'B0033']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'alive', text: 'Past 300 AU in a cell', colour: 'green', want: 'band', lo: 300 },
        { kind: 'reading', id: 'spent', text: 'Under 100 AU at the end in the tube', colour: 'green', want: 'off', in: 'tube' },
      ],
      /* A tagged protein is replaced as fast as it is lost in a cell, and not
         replaced at all once the tube has stopped making anything. */
      answer: ['J23119', 'B0034', 'GFP', 'ASV', 'B0015'],
    },

    /*
     * Recordings: nobody is watching the dish, so the cell has to write it down
     * itself. The writer is Cas1-Cas2, the pair a cell files attackers with; drive it
     * from a sensor and it files your story instead (Sheth et al., Science 2017).
     */
    {
      id: 'tape-night',
      after: 13,
      tape: true,
      title: 'What happened in the night?',
      brief: 'The cold room door was open at some point last night. Leave a cell that writes down when.',
      bench: COMMON.concat(['Cas1Cas2', 'pCold', 'pHeat', 'pDawn', 'LVA', 'AAV', 'ASV', 'B0032', 'B0033']),
      chemicals: [],
      events: [{ from: 60, to: 120, set: { temperature: 22 } }],
      goals: [
        { kind: 'tape', id: 'when', text: 'Marks after the first hour', from: 60, to: 150, atLeast: 3 },
        { kind: 'tape', id: 'quiet', text: 'Nothing much before it', from: 0, to: 60, atMost: 1 },
      ],
      answer: ['pCold', 'B0034', 'Cas1Cas2', 'B0015'],
    },
    {
      id: 'tape-twice',
      after: 16,
      tape: true,
      title: 'It happened twice',
      brief: 'The door was opened early and again late. The tape holds twelve marks. Show both.',
      bench: COMMON.concat(['Cas1Cas2', 'pCold', 'pHeat', 'pDawn', 'LVA', 'AAV', 'ASV', 'B0032', 'B0033']),
      chemicals: [],
      events: [
        { from: 30, to: 60, set: { temperature: 22 } },
        { from: 180, to: 210, set: { temperature: 22 } },
      ],
      goals: [
        { kind: 'tape', id: 'early', text: 'A mark while the door was open early', from: 30, to: 90, atLeast: 1 },
        { kind: 'tape', id: 'late', text: 'A mark while it was open again late', from: 180, to: 240, atLeast: 1 },
        { kind: 'tape', id: 'room', text: 'The tape still has room at the end', full: false },
      ],
      /* Tagged, so the writer is gone between the two: an untagged one fills the tape
         on the first opening and the rest of the night is lost. */
      answer: ['pCold', 'B0034', 'Cas1Cas2', 'AAV', 'B0015'],
    },

    /*
     * Tune requests: the target is a sound. The player hears the answer's run as
     * music and builds anything that plays the same tune (see js/sonify.js).
     */
    {
      id: 'tune-duet',
      after: 5,
      tune: true,
      title: 'A duet',
      brief: 'Hear the tune: green sings high, red hums low under it. Build a cell that plays it.',
      bench: COMMON,
      chemicals: [],
      goals: [{ kind: 'tune', id: 'duet', text: 'Sounds like the tune' }],
      answer: ['J23119', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'RFP', 'B0015'],
    },
    {
      id: 'tune-lullaby',
      after: 12,
      tune: true,
      title: 'A lullaby',
      brief: 'Hear the tune: blue hums alone, then sugar arrives at minute 120 and green sings.',
      bench: COMMON.concat(['BFP', 'pBAD', 'pLac', 'pTet']),
      chemicals: [],
      events: [{ from: 120, to: 100000, add: { arabinose: 1 } }],
      goals: [{ kind: 'tune', id: 'lullaby', text: 'Sounds like the tune' }],
      answer: ['J23117', 'B0034', 'BFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'],
    },
    {
      id: 'tune-beat',
      after: 14,
      tune: true,
      title: 'Keep time',
      brief: 'Hear the tune: a green melody over a steady beat. Only a clock in the cell keeps time.',
      bench: LOGIC.concat(['cI', 'pLam']),
      chemicals: [],
      goals: [{ kind: 'tune', id: 'beat', text: 'Sounds like the tune' }],
      answer: [
        'pLac', 'B0034', 'TetR', 'AAV', 'B0015', 'pTet', 'B0034', 'cI', 'AAV', 'B0015',
        'pLam', 'B0034', 'LacI', 'AAV', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015',
      ],
    },
  ].map(Object.freeze).sort(function (a, b) { return a.after - b.after; }));

  function problemById(id) {
    return PROBLEMS.find(function (p) { return p.id === id; }) || null;
  }

  function openProblems(passed) {
    return PROBLEMS.filter(function (p) { return passed >= p.after; });
  }

  /* --------------------------------------------------------------- reading */

  /* What the dish shows, by colour. */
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

  /* The same, at one minute of the time course, for a goal that waits. */
  function lightsAt(run, minute) {
    const series = (run && run.series) || null;
    const time = (run && run.time) || null;
    if (!series || !time) return null;
    let index = 0;
    for (let i = 0; i < time.length; i++) if (time[i] <= minute) index = i;
    const out = Object.create(null);
    for (const protein of Object.keys(series)) {
      const colour = REPORTERS[protein];
      if (!colour) continue;
      out[colour] = (out[colour] || 0) + (series[protein][index] || 0);
    }
    return out;
  }

  function held(value, want, goal) {
    const v = value || 0;
    if (want === 'on') return v > ON;
    if (want === 'off') return v < OFF;
    return v >= (goal.lo === undefined ? -Infinity : goal.lo) &&
      v <= (goal.hi === undefined ? Infinity : goal.hi);
  }

  /* The dish a run was made in, against what a goal asks for. */
  function inConditions(run, goal) {
    /* Where it was run: in a cell unless the goal says a tube. A goal that says
       nothing means a cell, so nothing older can be answered in a tube. */
    if (!!(run && run.tube) !== (goal.in === 'tube')) return false;
    const chemicals = (run && run.chemicals) || {};
    const wanted = goal.chemicals || {};
    for (const id of Object.keys(INDUCERS)) {
      const want = wanted[id] || 0;
      const got = chemicals[id] || 0;
      if (want === 0 ? got > 0 : Math.abs(got - want) > 0.011) return false;
    }
    const where = (run && run.environment) || {};
    for (const key of Object.keys(goal.environment || {})) {
      const usual = parts.DEFAULT_ENVIRONMENT[key];
      const got = where[key] === undefined ? usual : where[key];
      if (Math.abs(got - goal.environment[key]) > 0.6) return false;
    }
    return true;
  }

  /* The runs of the construct on the bench now, this one included. */
  function sameConstruct(ctx) {
    const key = ctx.construct.join(',');
    const out = (ctx.runs || []).filter(function (r) {
      return r.construct && r.construct.join(',') === key;
    });
    if (ctx.result && out.indexOf(ctx.result) === -1) out.push(ctx.result);
    return out;
  }

  /*
   * How plainly a run smells. The engine reads a smell off the construct as well as the
   * run, and a live result does not carry its own construct, so the bench's is passed in.
   */
  function scentOf(run, construct) {
    if (!run || !run.final) return null;
    const ids = (run.construct && run.construct.length ? run.construct : construct) || [];
    if (!ids.length) return null;
    try {
      return engine.outcomes(run, ids).scent;
    } catch (e) {
      return null;
    }
  }

  function strengthOf(run, construct, name) {
    const scent = scentOf(run, construct);
    return scent && scent.name === name ? scent.strength : 0;
  }

  /* -------------------------------------------------------------- the goals */

  /* The tune a tune request asks for: its answer's run, heard as music. Cached. */
  const tunes = Object.create(null);
  function tuneOf(problem) {
    if (!sonify || !problem || !problem.answer) return null;
    if (!tunes[problem.id]) {
      const run = engine.simulate(problem.answer, { events: (problem.events || []).slice() });
      tunes[problem.id] = { run: run, score: sonify.score(run) };
    }
    return tunes[problem.id];
  }

  function objectiveFor(goal, problem) {
    if (goal.kind === 'tune') {
      const heard = function (ctx) {
        const target = tuneOf(problem);
        return ctx.result && target ? sonify.compare(sonify.score(ctx.result), target.score) : null;
      };
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) { const c = heard(ctx); return !!c && c.same; },
        progress: function (ctx) { const c = heard(ctx); return c ? Math.round(c.closeness * 100) + '% alike' : null; },
        setup: null,
      };
    }

    if (goal.kind === 'shape') {
      /* Judged on the time course of the run on the bench: a shape is not a reading,
         and a kept run of the same construct does not carry its own minutes. */
      const seen = function (ctx) {
        if (!ctx.result || !inConditions(ctx.result, goal)) return null;
        return trace.compare(ctx.result, goal.shape, { colour: goal.colour, minPeak: goal.minPeak });
      };
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) { const c = seen(ctx); return !!c && c.same; },
        progress: function (ctx) {
          const c = seen(ctx);
          return c ? Math.round(c.closeness * 100) + '% alike' : null;
        },
        setup: setupFor(goal),
      };
    }

    if (goal.kind === 'tape') {
      /* Read off the run on the bench: a tape is a time course, not a reading. */
      const tapeOf = function (ctx) {
        if (!ctx.result || !inConditions(ctx.result, goal)) return null;
        return recorder.read(ctx.result, ctx.construct);
      };
      const counted = function (tape) {
        return goal.full === undefined ? recorder.countIn(tape, goal.from, goal.to) : null;
      };
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          const tape = tapeOf(ctx);
          if (!tape) return false;
          if (goal.full !== undefined) return tape.full === goal.full;
          const marks = counted(tape);
          if (goal.atLeast !== undefined && marks < goal.atLeast) return false;
          if (goal.atMost !== undefined && marks > goal.atMost) return false;
          return true;
        },
        progress: function (ctx) {
          const tape = tapeOf(ctx);
          if (!tape) return null;
          if (goal.full !== undefined) return tape.full ? 'full' : tape.marks.length + ' of ' + tape.slots;
          return counted(tape) + ' marks';
        },
        setup: null,
      };
    }

    if (goal.kind === 'budget') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          return ctx.construct.length <= goal.blocks && ctx.validation && ctx.validation.errors.length === 0;
        },
        progress: function (ctx) { return ctx.construct.length + ' of ' + goal.blocks; },
        setup: null,
      };
    }

    if (goal.kind === 'load') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          return sameConstruct(ctx).some(function (run) {
            return typeof run.load === 'number' && run.load <= goal.max;
          });
        },
        progress: function (ctx) {
          const run = sameConstruct(ctx).pop();
          return run && typeof run.load === 'number' ? run.load.toFixed(2) : null;
        },
        setup: null,
      };
    }

    if (goal.kind === 'scent') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          return sameConstruct(ctx).some(function (run) {
            if (!inConditions(run, goal)) return false;
            if (!scentOf(run, ctx.construct)) return false; /* nothing to read: not an answer */
            const strength = strengthOf(run, ctx.construct, goal.name);
            return goal.above === undefined ? strength < goal.below : strength > goal.above;
          });
        },
        progress: function (ctx) {
          const runs = sameConstruct(ctx).filter(function (run) { return inConditions(run, goal); });
          if (!runs.length) return null;
          return Math.round(strengthOf(runs[runs.length - 1], ctx.construct, goal.name) * 100) + '%';
        },
        setup: setupFor(goal),
      };
    }

    if (goal.kind === 'hold') {
      /* Judged on the time course of the run on the bench, because the wash is
         scripted and a kept run does not carry its own minutes. */
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          if (!inConditions(ctx.result, goal)) return false;
          const lights = lightsAt(ctx.result, goal.at);
          return !!lights && held(lights[goal.colour], goal.want, goal);
        },
        progress: function (ctx) {
          const lights = lightsAt(ctx.result, goal.at);
          return lights ? Math.round(lights[goal.colour] || 0) + ' AU' : null;
        },
        setup: null,
      };
    }

    return {
      id: goal.id,
      text: goal.text,
      check: function (ctx) {
        return sameConstruct(ctx).some(function (run) {
          return inConditions(run, goal) && held(lightsOf(run)[goal.colour], goal.want, goal);
        });
      },
      progress: function (ctx) {
        const runs = sameConstruct(ctx).filter(function (run) { return inConditions(run, goal); });
        if (!runs.length) return null;
        return Math.round(lightsOf(runs[runs.length - 1])[goal.colour] || 0) + ' AU';
      },
      setup: setupFor(goal),
    };
  }

  /* What the rack and the dish must be set to, for the Set up button. */
  function setupFor(goal) {
    const chemicals = Object.create(null);
    for (const id of Object.keys(INDUCERS)) {
      const want = (goal.chemicals || {})[id];
      if (want) chemicals[id] = want === INDUCERS[id].onValue ? 'on' : want;
    }
    const where = Object.create(null);
    for (const key of Object.keys(goal.environment || {})) {
      const want = goal.environment[key];
      const usual = parts.DEFAULT_ENVIRONMENT[key];
      where[key] = want > usual ? { above: want } : { below: want };
    }
    return Object.freeze({ chemicals: Object.freeze(chemicals), where: Object.freeze(where) });
  }

  /* The level the bench plays for a problem. */
  function levelFor(problem) {
    return Object.freeze({
      id: 'problem-' + problem.id,
      custom: true,
      problem: problem.id,
      eyebrow: 'Problem',
      title: problem.title,
      goal: problem.brief,
      intro: problem.brief,
      unlocks: Object.freeze(problem.bench.slice()),
      chemicals: Object.freeze((problem.chemicals || []).slice()),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      events: problem.events ? Object.freeze(problem.events.map(Object.freeze)) : null,
      objectives: Object.freeze(problem.goals.map(function (g) { return objectiveFor(g, problem); }).map(Object.freeze)),
    });
  }

  /*
   * Judge a construct against a whole problem, by running it in each dish the goals
   * ask for. The game judges run by run through the objectives; this is for the tests
   * and for anything that wants a verdict without playing.
   */
  function judge(problem, ids) {
    const level = levelFor(problem);
    const runs = [];
    for (const goal of problem.goals) {
      const options = {
        chemicals: Object.assign({}, goal.chemicals || {}),
        environment: Object.assign({}, goal.environment || {}),
      };
      /* A goal that asks for the tube is judged on a cell-free run of the same build. */
      if (goal.in === 'tube') options.tube = true;
      if (problem.events) options.events = problem.events.slice();
      const result = engine.simulate(ids, options);
      result.construct = ids.slice();
      runs.push(result);
    }
    const validation = engine.validate(ids, {});
    const rows = level.objectives.map(function (objective, i) {
      const ctx = {
        construct: ids.slice(), runs: runs, result: runs[i], validation: validation,
        onAbove: ON, offBelow: OFF, parts: ids.length, burden: validation.burden,
      };
      return { id: objective.id, text: objective.text, met: objective.check(ctx) };
    });
    return { solved: rows.every(function (r) { return r.met; }), rows: rows };
  }

  /* --------------------------------------------------------------- records */

  function sanitise(data) {
    const out = { v: 1, solved: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.solved || typeof data.solved !== 'object') return out;
    for (const id of Object.keys(data.solved)) {
      if (!problemById(id)) continue;
      const d = data.solved[id];
      if (!d || typeof d !== 'object') continue;
      const blocks = Math.floor(d.blocks);
      out.solved[id] = { blocks: isFinite(blocks) && blocks > 0 ? blocks : null };
    }
    return out;
  }

  function solvedCount(record) {
    return Object.keys(record.solved).length;
  }

  return {
    PROBLEMS, REPORTERS,
    problemById, openProblems, levelFor, judge, objectiveFor, lightsOf, lightsAt, tuneOf,
    inConditions, setupFor, sanitise, solvedCount,
  };
});
