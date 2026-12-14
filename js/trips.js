/*
 * Splice: field trips. The bus at the front gate takes you off campus for a day.
 *
 * A trip is a real place with a real problem in it: a hot spring that wants a
 * thermometer, a hospital that wants a marker, a marsh that will not take a strain
 * that cannot die. Each place has somebody who lives with the problem, and nothing is
 * seeded: you take the bench they can lend you and work it out there.
 *
 * Plain data and pure functions, like js/problems.js, which this borrows its goal
 * shapes from. Two shapes are its own, because a field problem asks things the board
 * never does:
 *
 *   crowd   a condition, not a goal: how thick the sample is, 1 a flask, 0.05 a trickle
 *   life    the colony is alive, or dead, in the conditions named
 *
 * Solve a place and it gives you a postcard and something to put on the shelf.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), engine: require('./engine.js'), problems: require('./problems.js') }
    : { parts: globalThis.Splice.parts, engine: globalThis.Splice.engine, problems: globalThis.Splice.problems };
  const api = factory(deps.parts, deps.engine, deps.problems);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.trips = api;
  }
})(function (parts, engine, problems) {
  'use strict';

  const { CONSTANTS, INDUCERS } = parts;
  const ON = CONSTANTS.onAbove;
  const OFF = CONSTANTS.offBelow;

  const COMMON = Object.freeze(['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0015', 'B0010', 'GFP', 'RFP']);
  const SENSE = Object.freeze(COMMON.concat(['pHeat', 'pCold', 'pDawn']));

  /* ----------------------------------------------------------- the places */

  /*
   * `after` is how many levels must be passed before the bus will take you, which also
   * keeps a place from asking for a part nobody has handed you yet. `bench` is what the
   * people there can lend you: a working set, never a shortlist of the answer.
   */
  const TRIPS = Object.freeze([
    {
      id: 'spring',
      after: 6,
      place: 'Cairn Geyser',
      title: 'The hot spring',
      travel: 'An hour north on the bus, then a mile of boardwalk over steam.',
      person: { id: 'mara', name: 'Mara Tulloch', role: 'Ranger, Cairn Geyser' },
      greeting: 'Tourists put their hands in. The pool boils without warning. I need a warning.',
      brief: 'A strain for the warning float: red when the water boils, dark when it is only warm.',
      bench: SENSE,
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'hot-red', text: 'Boiling: red on', colour: 'red', want: 'on', environment: { temperature: 43 } },
        { kind: 'reading', id: 'warm-dark', text: 'Only warm: red off', colour: 'red', want: 'off', environment: { temperature: 37 } },
      ],
      answer: ['pHeat', 'B0034', 'RFP', 'B0015'],
      postcard: 'Steam off the pool at six in the morning, and a red float bobbing in it.',
      souvenir: { id: 'sinter', name: 'A pebble of grey sinter' },
    },
    {
      id: 'hospital',
      after: 11,
      place: 'The county hospital',
      title: 'The marker for the slide',
      travel: 'Two stops into town, past the station, in by the back door of pathology.',
      person: { id: 'niamh', name: 'Dr Niamh Brodie', role: 'Pathology, county hospital' },
      greeting: 'Our dye fades in the wash. By the time I read the slide the edge is gone.',
      brief: 'A marker that lights red only in the marked sample, and is still there after the wash.',
      bench: COMMON.concat(['pLac', 'LacI', 'LVA', 'AAV', 'ASV']),
      chemicals: ['IPTG'],
      goals: [
        { kind: 'reading', id: 'marked', text: 'Marked sample: red on', colour: 'red', want: 'on', chemicals: { IPTG: 1.0 } },
        { kind: 'reading', id: 'plain', text: 'Plain sample: red off', colour: 'red', want: 'off' },
        { kind: 'hold', id: 'after-wash', text: 'Red past 150 AU at the end', colour: 'red', want: 'band', lo: 150, at: 230, chemicals: { IPTG: 1.0 } },
      ],
      answer: ['pLac', 'B0034', 'RFP', 'B0015'],
      postcard: 'A slide under her lamp, one red edge where the sample was marked.',
      souvenir: { id: 'slide', name: 'A slide, labelled in pencil' },
    },
    {
      id: 'deep',
      after: 11,
      place: 'The Rockall station',
      title: 'A light for the trench',
      travel: 'The bus to the pier, the boat at dawn, and a winch down to the hut.',
      person: { id: 'ewan', name: 'Ewan Mackay', role: 'Engineer, Rockall station' },
      greeting: 'Lamps draw power we have not got. Something that lights itself in the dark would do.',
      brief: 'Green in the dark, dark under the lamp, and light enough on the cell to live down there.',
      bench: SENSE.concat(['pTet', 'TetR', 'LVA', 'ASV']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'dark-green', text: 'In the dark: green on', colour: 'green', want: 'on', environment: { light: 0 } },
        { kind: 'reading', id: 'lamp-dark', text: 'Under the lamp: green off', colour: 'green', want: 'off', environment: { light: 1 } },
        { kind: 'load', id: 'light-load', text: 'A load under 2.5', max: 2.5 },
      ],
      answer: ['pDawn', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
      postcard: 'Black water out of the porthole, and a green flask the only thing lit.',
      souvenir: { id: 'shell', name: 'A shell from 900 metres down' },
    },
    {
      id: 'brewery',
      after: 11,
      place: 'The Ferry Road brewery',
      title: 'The tank that smells wrong',
      travel: 'Twenty minutes on the bus, and you can smell the place from the stop.',
      person: { id: 'hamish', name: 'Hamish Petrie', role: 'Brewer, Ferry Road' },
      greeting: 'When a tank runs warm the batch goes off, and nobody smells it until Friday.',
      brief: 'Four blocks: bananas when the tank runs warm, nothing at all once it has cooled.',
      bench: SENSE.concat(['BSMT1']),
      chemicals: [],
      goals: [
        { kind: 'scent', id: 'warm-smell', text: 'Running warm: bananas', name: 'bananas', above: 0.4, environment: { temperature: 43 } },
        { kind: 'scent', id: 'cool-quiet', text: 'Cooled: nothing', name: 'bananas', below: 0.1, environment: { temperature: 28 } },
        { kind: 'budget', id: 'four-blocks', text: 'Four blocks, no errors', blocks: 4 },
      ],
      answer: ['pHeat', 'B0034', 'BSMT1', 'B0015'],
      postcard: 'Copper tanks, a wet floor, and a man sniffing a flask with great suspicion.',
      souvenir: { id: 'bottlecap', name: 'A bottle cap off the line' },
    },
    {
      id: 'waterworks',
      after: 18,
      place: 'The city water works',
      title: 'Counting what is in the water',
      travel: 'The early bus to the reservoir, through a gate marked no entry.',
      person: { id: 'rhona', name: 'Rhona Shaw', role: 'Inspector, city water' },
      greeting: 'Plating takes two days. By then the water people drank is long gone.',
      brief: 'Green when the sample is thick with cells, dark when the water runs clean.',
      bench: COMMON.concat(['pLux', 'LuxR', 'luxI', 'LVA', 'ASV', 'B0011']),
      chemicals: [],
      goals: [
        { kind: 'reading', id: 'thick', text: 'A thick sample: green on', colour: 'green', want: 'on', crowd: 1 },
        { kind: 'reading', id: 'clean', text: 'Clean water: green off', colour: 'green', want: 'off', crowd: 0.05 },
      ],
      answer: ['J23106', 'B0034', 'luxI', 'B0015', 'J23106', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'],
      postcard: 'A filter bed the size of a field, and a green flask held up against it.',
      souvenir: { id: 'tap', name: 'A brass tap washer' },
    },
    {
      id: 'marsh',
      after: 20,
      place: 'Kilbarra salt marsh',
      title: 'Nothing leaves the marsh',
      travel: 'The coast bus, then wellingtons. The tide comes in behind you.',
      person: { id: 'tam', name: 'Dr Tam Buchan', role: 'Ecologist, Kilbarra' },
      greeting: 'You can put a strain on my marsh. It does not leave my marsh.',
      brief: 'Green while we feed it sugar. Dead the moment it is off the feed.',
      bench: COMMON.concat(['pBAD', 'ccdB', 'ccdA', 'LVA', 'AAV', 'ASV', 'B0011']),
      chemicals: ['arabinose'],
      goals: [
        { kind: 'life', id: 'fed-alive', text: 'Fed: alive', want: 'alive', chemicals: { arabinose: 0.5 } },
        { kind: 'reading', id: 'fed-green', text: 'Fed: green on', colour: 'green', want: 'on', chemicals: { arabinose: 0.5 } },
        { kind: 'life', id: 'loose-dead', text: 'Off the feed: dead', want: 'dead' },
      ],
      answer: ['J23106', 'B0034', 'ccdB', 'B0015', 'pBAD', 'B0034', 'ccdA', 'B0015', 'J23106', 'B0034', 'GFP', 'B0015'],
      postcard: 'Flat grey water to the horizon, and a man in wellingtons pointing at a stake.',
      souvenir: { id: 'driftwood', name: 'A piece of marsh driftwood' },
    },
  ]);

  function tripById(id) {
    return TRIPS.find(function (t) { return t.id === id; }) || null;
  }

  /* Which places the bus will take you to, for a player who has passed `passed` levels. */
  function openTrips(passed) {
    return TRIPS.filter(function (t) { return passed >= t.after; });
  }

  function nextTrip(passed) {
    return TRIPS.find(function (t) { return passed < t.after; }) || null;
  }

  /* ---------------------------------------------------------- the judging */

  function lightsOf(run) { return problems.lightsOf(run); }

  /* A run counts for a goal when the dish was set the way the goal names it. */
  function inConditions(run, goal) {
    if (!problems.inConditions(run, goal)) return false;
    if (typeof goal.crowd === 'number') {
      const got = typeof run.crowd === 'number' ? run.crowd : 1;
      if (Math.abs(got - goal.crowd) > Math.max(0.05, goal.crowd * 0.35)) return false;
    }
    return true;
  }

  function held(level, want, goal) {
    const value = level || 0;
    if (want === 'on') return value > ON;
    if (want === 'off') return value < OFF;
    if (want === 'band') return value >= (goal.lo || 0) && value <= (goal.hi === undefined ? Infinity : goal.hi);
    return false;
  }

  function runsFor(ctx, goal) {
    const key = ctx.construct.join(',');
    return (ctx.runs || []).filter(function (r) {
      return (r.construct || []).join(',') === key && inConditions(r, goal);
    });
  }

  /* Whether the colony lived: the toxin ledger is read off the finished run. */
  function aliveIn(run) {
    if (!run) return false;
    const what = engine.outcomes(run, run.construct);
    return !(what && what.poison && what.poison.dead);
  }

  /*
   * One goal, as an objective of the shape the mission panel already draws. Crowd and
   * life are this file's own; everything else is a problem-board goal, judged the same
   * way, except that a crowd condition narrows which runs count.
   */
  function objectiveFor(goal) {
    if (goal.kind === 'life') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          const runs = runsFor(ctx, goal);
          if (!runs.length) return false;
          const last = runs[runs.length - 1];
          return goal.want === 'dead' ? !aliveIn(last) : aliveIn(last);
        },
        progress: function (ctx) {
          const runs = runsFor(ctx, goal);
          if (!runs.length) return null;
          return aliveIn(runs[runs.length - 1]) ? 'alive' : 'dead';
        },
        setup: problems.setupFor(goal),
      };
    }

    if (goal.kind === 'reading' || goal.kind === undefined) {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          return runsFor(ctx, goal).some(function (run) {
            return aliveIn(run) && held(lightsOf(run)[goal.colour], goal.want, goal);
          });
        },
        progress: function (ctx) {
          const runs = runsFor(ctx, goal);
          if (!runs.length) return null;
          const last = runs[runs.length - 1];
          if (!aliveIn(last)) return 'dead';
          return Math.round(lightsOf(last)[goal.colour] || 0) + ' AU';
        },
        setup: problems.setupFor(goal),
      };
    }

    return problems.objectiveFor(goal);
  }

  /* The level the bench plays for a trip. */
  function levelFor(trip) {
    return Object.freeze({
      id: 'trip-' + trip.id,
      custom: true,
      trip: trip.id,
      eyebrow: 'Field trip',
      title: trip.title,
      goal: trip.brief,
      intro: trip.brief,
      unlocks: Object.freeze(trip.bench.slice()),
      chemicals: Object.freeze((trip.chemicals || []).slice()),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      events: null,
      objectives: Object.freeze(trip.goals.map(objectiveFor).map(Object.freeze)),
    });
  }

  /* A verdict on a construct without playing, for the tests and for the board. */
  function judge(trip, ids) {
    const level = levelFor(trip);
    const runs = [];
    for (const goal of trip.goals) {
      const options = {
        chemicals: Object.assign({}, goal.chemicals || {}),
        environment: Object.assign({}, goal.environment || {}),
      };
      if (typeof goal.crowd === 'number') options.crowd = goal.crowd;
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

  /* --------------------------------------------------------------- record */

  function sanitise(data) {
    const out = { v: 1, done: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.done || typeof data.done !== 'object') return out;
    for (const id of Object.keys(data.done)) {
      const trip = tripById(id);
      if (!trip) continue;
      const d = data.done[id];
      if (!d || typeof d !== 'object') continue;
      const blocks = Math.floor(d.blocks);
      out.done[id] = { blocks: isFinite(blocks) && blocks > 0 ? blocks : null };
    }
    return out;
  }

  function doneCount(record) {
    return Object.keys(record.done).length;
  }

  /* What is on the shelf: a souvenir for each place solved, in trip order. */
  function souvenirs(record) {
    return TRIPS.filter(function (t) { return !!record.done[t.id]; }).map(function (t) {
      return { id: t.souvenir.id, name: t.souvenir.name, from: t.place };
    });
  }

  return {
    TRIPS, INDUCERS,
    tripById, openTrips, nextTrip, levelFor, judge, objectiveFor,
    inConditions, lightsOf, sanitise, doneCount, souvenirs,
  };
});
