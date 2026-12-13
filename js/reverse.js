/*
 * Splice: reverse engineering. Plain data and pure functions, no DOM, no storage.
 *
 * A case file is somebody else's circuit, hidden. You are given the readings their
 * dish gave under a handful of conditions, and you have to build something that does
 * the same thing. Nothing compares your parts with theirs: a case is solved when your
 * dish reads the same, so a weak promoter on a strong site and a strong promoter on a
 * weak site are both right if the light comes out the same.
 *
 * Readings are never written down by hand. Each case carries a hidden construct, and
 * the numbers you are shown come from running it through the engine at load, so a
 * change to the simulation moves the case rather than making it unsolvable.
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
    ns.reverse = api;
  }
})(function (parts, engine) {
  'use strict';

  const { CONSTANTS, PARTS, INDUCERS, getPart } = parts;

  /* How close counts as the same reading. A quarter either way, or 40 AU on a dim
     dish, whichever is kinder: two dishes of the same circuit never match to the unit. */
  const TOLERANCE = 0.25;
  const FLOOR = 40;

  /* Which protein glows which colour, read off the parts list so it cannot drift. */
  const COLOUR_OF = (function () {
    const out = Object.create(null);
    for (const part of PARTS) {
      if (part.type === 'cds' && part.reporter && part.protein) out[part.protein] = part.colour;
    }
    return Object.freeze(out);
  })();

  /* ------------------------------------------------------------------ cases */

  /*
   * Each case names the conditions its dish was read in. `after` is how many levels
   * must be passed before the case appears, which is also what keeps a case from
   * asking for a part the player has not been given yet.
   */
  const CASES = Object.freeze([
    {
      id: 'always-on',
      after: 2,
      /* The one case whose readings are meant to be the same in both dishes: what
         there is to work out is the strength, and that nothing switches it. */
      constant: true,
      title: 'A plain glow',
      note: 'An old plate from the back of the fridge. It glows the same in every dish we have tried.',
      hidden: ['J23106', 'B0034', 'GFP', 'B0015'],
      tests: [
        { id: 'plain', label: 'A plain dish', chemicals: {} },
        { id: 'sugar', label: 'With sugar', chemicals: { arabinose: 0.5 } },
      ],
      bench: ['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'GFP', 'B0015'],
    },
    {
      id: 'switch',
      after: 4,
      title: "Somebody's switch",
      note: 'Dark on the shelf, green once we fed it. Nobody wrote down what is in it.',
      hidden: ['pLac', 'B0034', 'GFP', 'B0015'],
      tests: [
        { id: 'dry', label: 'No IPTG', chemicals: {} },
        { id: 'fed', label: 'IPTG in the dish', chemicals: { IPTG: 1 } },
      ],
      bench: ['pLac', 'pBAD', 'J23119', 'J23106', 'B0034', 'B0032', 'B0031', 'GFP', 'RFP', 'B0015', 'LacI'],
    },
    {
      id: 'two-colours',
      after: 6,
      title: 'Two colours, one dish',
      note: 'Faintly red on its own. Add the sugar and it comes up green as well.',
      hidden: ['J23117', 'B0034', 'RFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'],
      tests: [
        { id: 'dry', label: 'No sugar', chemicals: {} },
        { id: 'sugar', label: 'With sugar', chemicals: { arabinose: 0.5 } },
      ],
      bench: ['J23119', 'J23106', 'J23117', 'pBAD', 'pLac', 'B0034', 'B0032', 'B0031', 'GFP', 'RFP', 'B0015'],
    },
    {
      id: 'dose',
      after: 8,
      title: 'The dose curve',
      note: 'Four plates, four amounts of sugar. Somebody read them all and lost the recipe.',
      hidden: ['pBAD', 'B0032', 'GFP', 'B0015'],
      tests: [
        { id: 'none', label: 'No sugar', chemicals: {} },
        { id: 'trace', label: 'A trace of sugar', chemicals: { arabinose: 0.05 } },
        { id: 'some', label: 'Some sugar', chemicals: { arabinose: 0.2 } },
        { id: 'lots', label: 'Plenty of sugar', chemicals: { arabinose: 0.8 } },
      ],
      bench: ['pBAD', 'pLac', 'J23119', 'J23106', 'B0034', 'B0032', 'B0031', 'GFP', 'RFP', 'B0015'],
    },
    {
      id: 'backwards',
      after: 11,
      title: 'The backwards one',
      note: 'This one goes out when you feed it. We have read it twice to be sure.',
      hidden: ['pLac', 'B0031', 'TetR', 'LVA', 'pTet', 'B0034', 'GFP', 'B0015'],
      tests: [
        { id: 'dry', label: 'No IPTG', chemicals: {} },
        { id: 'fed', label: 'IPTG in the dish', chemicals: { IPTG: 1 } },
      ],
      bench: ['pLac', 'pTet', 'J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'TetR', 'LacI', 'LVA', 'AAV', 'GFP', 'B0015'],
    },
    {
      id: 'cold',
      after: 13,
      title: 'The cold room plate',
      note: 'Nothing in the incubator. Red in the cold room. No chemicals went anywhere near it.',
      hidden: ['pCold', 'B0034', 'RFP', 'B0015'],
      tests: [
        { id: 'warm', label: 'In the incubator', chemicals: {}, environment: { temperature: 37 } },
        { id: 'cold', label: 'In the cold room', chemicals: {}, environment: { temperature: 25 } },
      ],
      bench: ['pCold', 'pHeat', 'pDawn', 'J23119', 'J23106', 'B0034', 'B0032', 'B0031', 'GFP', 'RFP', 'B0015'],
    },
    {
      id: 'many-ways',
      after: 28,
      constant: true,
      title: 'Half of something strong',
      note: 'A visiting student left this behind. Their note says only: there is more than one way to this plate.',
      hidden: ['J23119', 'dialHalf', 'B0034', 'GFP', 'B0015'],
      tests: [
        { id: 'plain', label: 'A plain dish', chemicals: {} },
        { id: 'sugar', label: 'With sugar', chemicals: { arabinose: 0.5 } },
      ],
      bench: ['J23119', 'J23111', 'J23110', 'J23106', 'J23116', 'dialHalf', 'dialQuarter', 'dialTenth',
        'B0034', 'B0032', 'B0031', 'B0033', 'GFP', 'B0015', 'B0011'],
    },
  ].map(Object.freeze));

  function caseById(id) {
    return CASES.find(function (c) { return c.id === id; }) || null;
  }

  /* ------------------------------------------------------------- the readings */

  /* What the dish shows, by colour: every reporter's protein added into its colour. */
  function lightsOf(result) {
    const out = Object.create(null);
    const final = (result && result.final) || {};
    for (const protein of Object.keys(final)) {
      const colour = COLOUR_OF[protein];
      if (!colour) continue;
      out[colour] = (out[colour] || 0) + final[protein];
    }
    return out;
  }

  function runWith(ids, test) {
    return engine.simulate(ids, {
      chemicals: Object.assign({}, test.chemicals || {}),
      environment: Object.assign({}, test.environment || {}),
    });
  }

  /*
   * The case as the player sees it: one row per condition, with what the hidden
   * circuit read in that condition. The hidden parts never leave this function.
   */
  function readingsFor(caseDef) {
    return Object.freeze(caseDef.tests.map(function (test) {
      const lights = lightsOf(runWith(caseDef.hidden, test));
      const colours = Object.keys(lights).filter(function (c) { return lights[c] >= 1; });
      return Object.freeze({
        id: test.id,
        label: test.label,
        chemicals: Object.freeze(Object.assign({}, test.chemicals || {})),
        environment: Object.freeze(Object.assign({}, test.environment || {})),
        lights: Object.freeze(lights),
        colours: Object.freeze(colours.sort()),
      });
    }));
  }

  /* Every colour the hidden dish ever shows, so an extra colour can be called out. */
  function coloursIn(readings) {
    const seen = new Set();
    for (const row of readings) for (const colour of row.colours) seen.add(colour);
    return Array.from(seen).sort();
  }

  /* ---------------------------------------------------------------- judging */

  /* Is one reading the same as another? Dark and dark is the same, whatever the number. */
  function same(mine, theirs) {
    const a = mine || 0;
    const b = theirs || 0;
    if (a < CONSTANTS.offBelow && b < CONSTANTS.offBelow) return true;
    return Math.abs(a - b) <= Math.max(FLOOR, b * TOLERANCE);
  }

  /* How wide the window is on a reading, for the notebook's "give or take" line. */
  function windowFor(value) {
    return Math.round(Math.max(FLOOR, (value || 0) * TOLERANCE));
  }

  /*
   * Does a row match? Every colour the hidden dish shows must read the same in yours,
   * and your dish must show no colour of its own that theirs never showed.
   */
  function matchRow(row, mine, allColours) {
    const misses = [];
    for (const colour of allColours) {
      const theirs = row.lights[colour] || 0;
      const ours = mine[colour] || 0;
      if (!same(ours, theirs)) misses.push({ colour: colour, wanted: theirs, got: ours });
    }
    for (const colour of Object.keys(mine)) {
      if (allColours.indexOf(colour) !== -1) continue;
      if (mine[colour] >= CONSTANTS.offBelow) misses.push({ colour: colour, wanted: 0, got: mine[colour] });
    }
    return misses;
  }

  /*
   * Judge a construct against a whole case, by running it in every condition. Used by
   * the tests and by the notebook; the game itself judges run by run, through the
   * objectives below, so the player's own runs are what count.
   */
  function judge(caseDef, ids) {
    const readings = readingsFor(caseDef);
    const colours = coloursIn(readings);
    const rows = readings.map(function (row) {
      const mine = lightsOf(runWith(ids, row));
      const misses = matchRow(row, mine, colours);
      return { id: row.id, label: row.label, lights: mine, misses: misses, matched: misses.length === 0 };
    });
    return { solved: rows.every(function (r) { return r.matched; }), rows: rows };
  }

  /* ------------------------------------------------------------- objectives */

  const COLOUR_WORDS = Object.freeze({ green: 'Green', red: 'Red', yellow: 'Yellow', cyan: 'Cyan', blue: 'Blue' });

  function colourWord(colour) {
    return COLOUR_WORDS[colour] || colour.charAt(0).toUpperCase() + colour.slice(1);
  }

  /* The conditions of a row, as a phrase for the objective line. */
  function conditionWord(row) {
    return row.label.charAt(0).toLowerCase() + row.label.slice(1);
  }

  /* What a row wants, in a few words: "green near 420 AU" or "dark". */
  function wantedText(row, colours) {
    const bits = [];
    for (const colour of colours) {
      const value = row.lights[colour] || 0;
      if (value < CONSTANTS.offBelow) bits.push(colourWord(colour).toLowerCase() + ' dark');
      else bits.push(colourWord(colour).toLowerCase() + ' near ' + Math.round(value) + ' AU');
    }
    return bits.join(', ');
  }

  /* The reading a run was taken in, so only runs in the right dish are judged. */
  function runMatches(run, row) {
    const chemicals = (run && run.chemicals) || {};
    for (const id of Object.keys(INDUCERS)) {
      const wanted = row.chemicals[id] || 0;
      const got = chemicals[id] || 0;
      /* The rack moves in steps of 0.05, so a dose counts when it is on the step asked for. */
      if (wanted === 0 ? got > 0 : Math.abs(got - wanted) > 0.011) return false;
    }
    const where = (run && run.environment) || {};
    for (const key of Object.keys(row.environment)) {
      if (Math.abs((where[key] === undefined ? parts.DEFAULT_ENVIRONMENT[key] : where[key]) - row.environment[key]) > 0.001) {
        return false;
      }
    }
    return true;
  }

  /* The runs of the construct now on the bench, this one included (as levels do). */
  function sameConstruct(ctx) {
    const key = ctx.construct.join(',');
    const out = (ctx.runs || []).filter(function (r) {
      return r.construct && r.construct.join(',') === key;
    });
    if (ctx.result && out.indexOf(ctx.result) === -1) out.push(ctx.result);
    return out;
  }

  /*
   * One objective per condition, in the shape every level uses, so the mission panel
   * shows a case like any other job. Each one is met by a run of this construct in
   * that condition whose colours all read the same as the notebook's.
   */
  function objectivesFor(caseDef) {
    const readings = readingsFor(caseDef);
    const colours = coloursIn(readings);
    return readings.map(function (row) {
      return Object.freeze({
        id: 'row-' + row.id,
        text: row.label + ': ' + wantedText(row, colours),
        check: function (ctx) {
          return sameConstruct(ctx).some(function (run) {
            return runMatches(run, row) && matchRow(row, lightsOf(run), colours).length === 0;
          });
        },
        progress: function (ctx) {
          const runs = sameConstruct(ctx).filter(function (run) { return runMatches(run, row); });
          if (!runs.length) return null;
          const mine = lightsOf(runs[runs.length - 1]);
          return colours.map(function (colour) {
            return Math.round(mine[colour] || 0) + ' AU';
          }).join(' / ');
        },
        setup: Object.freeze({
          chemicals: Object.freeze(Object.keys(INDUCERS).reduce(function (acc, id) {
            /* The dose itself, so a case that turns on the amount can be set up too. */
            if (row.chemicals[id]) acc[id] = row.chemicals[id] === INDUCERS[id].onValue ? 'on' : row.chemicals[id];
            return acc;
          }, Object.create(null))),
          where: Object.freeze(Object.assign({}, row.environment)),
        }),
      });
    });
  }

  /* The level the bench plays for a case: a custom level, scored by this module. */
  function levelFor(caseDef) {
    const readings = readingsFor(caseDef);
    const chemicals = new Set();
    for (const row of readings) for (const id of Object.keys(row.chemicals)) chemicals.add(id);
    return Object.freeze({
      id: 'case-' + caseDef.id,
      custom: true,
      reverseCase: caseDef.id,
      eyebrow: 'Case file',
      title: caseDef.title,
      goal: 'Build something that reads the same. Their parts are not the point.',
      intro: caseDef.note,
      unlocks: Object.freeze(caseDef.bench.slice()),
      chemicals: Object.freeze(Array.from(chemicals)),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      objectives: Object.freeze(objectivesFor(caseDef)),
      readings: readings,
      colours: Object.freeze(coloursIn(readings)),
    });
  }

  /* Which cases are open at this many passed levels. */
  function openCases(passed) {
    return CASES.filter(function (c) { return passed >= c.after; });
  }

  /* --------------------------------------------------------------- records */

  function sanitise(data) {
    const out = { v: 1, cases: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.cases || typeof data.cases !== 'object') return out;
    for (const id of Object.keys(data.cases)) {
      if (!caseById(id)) continue;
      const d = data.cases[id];
      if (!d || typeof d !== 'object') continue;
      const runs = Math.floor(d.runs);
      out.cases[id] = {
        runs: isFinite(runs) && runs > 0 ? runs : 0,
        solved: d.solved === true,
        blocks: typeof d.blocks === 'number' && isFinite(d.blocks) ? Math.floor(d.blocks) : null,
      };
    }
    return out;
  }

  /* A case's record after one more run. The first solve is the one that is kept. */
  function recordRun(entry, solved, blocks) {
    const was = entry || { runs: 0, solved: false, blocks: null };
    return {
      runs: was.runs + 1,
      solved: was.solved || solved,
      blocks: was.solved ? was.blocks : (solved ? blocks : null),
    };
  }

  function solvedCount(record) {
    return Object.keys(record.cases).filter(function (id) { return record.cases[id].solved; }).length;
  }

  return {
    CASES, TOLERANCE, FLOOR, COLOUR_OF,
    caseById, lightsOf, readingsFor, coloursIn, same, windowFor, matchRow, judge,
    objectivesFor, levelFor, openCases, colourWord, conditionWord, wantedText, runMatches,
    sanitise, recordRun, solvedCount,
    getPart: getPart,
  };
});
