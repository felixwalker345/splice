/*
 * Splice: the history wing. Seven experiments that were really done, laid out as a
 * small museum in the library, each one rebuilt on your own bench.
 *
 * An exhibit is a real paper. The card on the glass says what the people were after in
 * twelve words; the letter beside it says who they were and what the week felt like;
 * and the case holds the circuit itself, which you build out of the same kinds of part
 * they had, and run until the dish does what their figure did.
 *
 * Nothing here is invented. Every exhibit names its paper, its journal and its DOI, and
 * where this game's model cannot do what the real cells did, the label says so instead
 * of pretending. A museum that lies is just a gift shop.
 *
 * Plain data and pure functions, like js/trips.js and js/problems.js, whose goal shapes
 * this borrows. Three shapes are its own, because a paper's figure asks things a
 * mission panel never did:
 *
 *   ratio  one colour against another, as a number, the way a calibration curve reads
 *   swing  the light turns over and over, and is still turning late in the run
 *   mark   a reading at one minute of a scripted run, with the rack set for it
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
    ns.museum = api;
  }
})(function (parts, engine, problems) {
  'use strict';

  const { CONSTANTS } = parts;
  const ON = CONSTANTS.onAbove;
  const OFF = CONSTANTS.offBelow;

  const BASIC = Object.freeze(['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0015', 'GFP', 'RFP']);
  const COMMON = Object.freeze(BASIC.concat(['B0010']));

  /* ---------------------------------------------------------- the exhibits */

  /*
   * `after` is how many levels must be passed before the case is unlocked, which also
   * keeps an exhibit from asking for a part nobody has handed you yet. `bench` is what
   * the case lends you: the kinds of part the paper had, never a shortlist of the answer.
   */
  const EXHIBITS = Object.freeze([
    {
      id: 'operon',
      after: 3,
      year: 1961,
      title: 'The operon',
      card: 'One switch, two genes, read as a single message.',
      people: 'François Jacob and Jacques Monod',
      where: 'Institut Pasteur, Paris',
      brief: 'Both colours dark without the sugar, both lit with it, from one Start.',
      letter: [
        'Jacob and Monod never saw the switch they were describing. They had mutants, ' +
        'flasks and a colour test for one enzyme, and from those they argued that a gene ' +
        'is not simply read: something sits on the DNA and refuses.',
        'The paper that came out of it runs to thirty-eight pages and almost no pictures. ' +
        'It gave biology the words you have been using all game: operator, repressor, ' +
        'the operon itself, a run of genes under one switch.',
        'Build their picture. One Start, two genes behind it, both carried on the same ' +
        'message, both answering to the same sugar.',
      ],
      figure: 'The enzyme appeared within minutes of the sugar, and not before.',
      honest: null,
      paper: {
        authors: 'Jacob F, Monod J',
        title: 'Genetic regulatory mechanisms in the synthesis of proteins',
        journal: 'J Mol Biol', year: 1961, pages: '3:318–356',
        doi: '10.1016/s0022-2836(61)80072-7',
      },
      bench: BASIC.concat(['pLac', 'LacI']),
      chemicals: ['IPTG'],
      events: null,
      goals: [
        { kind: 'reading', id: 'both-on', text: 'With the sugar: green and red on', colour: 'green', want: 'on', chemicals: { IPTG: 1.0 } },
        { kind: 'reading', id: 'red-on', text: 'With the sugar: red on as well', colour: 'red', want: 'on', chemicals: { IPTG: 1.0 } },
        { kind: 'reading', id: 'green-off', text: 'Without it: green off', colour: 'green', want: 'off' },
        { kind: 'reading', id: 'red-off', text: 'Without it: red off', colour: 'red', want: 'off' },
        { kind: 'budget', id: 'one-message', text: 'Six blocks: one message, not two', blocks: 6 },
      ],
      answer: ['pLac', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'],
      relic: { id: 'notebook', name: "A page of Monod's enzyme curves" },
    },
    {
      id: 'pajamo',
      after: 5,
      year: 1958,
      title: 'The PaJaMo experiment',
      card: 'One strain obeys the sugar. The other never learned to.',
      people: 'Arthur Pardee, François Jacob and Jacques Monod',
      where: 'Institut Pasteur, Paris',
      brief: 'Red always on. Green only when the sugar is there. One dish, both.',
      letter: [
        'Pardee came to Paris for a year and the three of them mated bacteria for it: a ' +
        'strain that could make the enzyme into one that could not, and watched what the ' +
        'new cell did in the first hour of its life.',
        'The enzyme poured out at once, then stopped. Something made in the cell had ' +
        'caught up with it. That something is the repressor, and the experiment is known ' +
        'by the three names squashed together: PaJaMo.',
        'Put the two behaviours side by side in one dish, as the paper puts them side by ' +
        'side in one table: a strain that cannot be told what to do, and a strain that can.',
      ],
      figure: 'Enzyme at full rate from minute one, then levelling off.',
      honest: 'A cell here is born with its repressor already made, so the first hour cannot be replayed.',
      paper: {
        authors: 'Pardee AB, Jacob F, Monod J',
        title: "The role of the inducible and constitutive alleles in the synthesis of β-galactosidase in zygotes of Escherichia coli",
        journal: 'C R Hebd Seances Acad Sci', year: 1958, pages: '246:3125–3128',
        doi: null, pmid: '13547552',
        also: 'Pardee AB, Jacob F, Monod J. J Mol Biol. 1959;1:165–178.',
      },
      bench: COMMON.concat(['pLac', 'LacI']),
      chemicals: ['IPTG'],
      events: null,
      goals: [
        { kind: 'reading', id: 'always-red', text: 'No sugar: red on anyway', colour: 'red', want: 'on' },
        { kind: 'reading', id: 'quiet-green', text: 'No sugar: green off', colour: 'green', want: 'off' },
        { kind: 'reading', id: 'told-green', text: 'Sugar in: green on', colour: 'green', want: 'on', chemicals: { IPTG: 1.0 } },
        { kind: 'reading', id: 'still-red', text: 'Sugar in: red still on', colour: 'red', want: 'on', chemicals: { IPTG: 1.0 } },
      ],
      answer: ['J23106', 'B0034', 'RFP', 'B0015', 'pLac', 'B0034', 'GFP', 'B0015'],
      relic: { id: 'cross', name: 'A mating plate, two strains drawn across' },
    },
    {
      id: 'eaudcoli',
      after: 6,
      year: 2006,
      title: "Eau d'coli",
      card: 'Undergraduates made a culture smell of bananas on purpose.',
      people: 'The MIT iGEM team',
      where: 'Cambridge, Massachusetts',
      brief: 'Bananas when the sugar is in, nothing at all when it is not.',
      letter: [
        'By 2006 the parts registry was two years old and a summer competition had grown ' +
        'around it. A team of MIT undergraduates asked the question nobody senior was ' +
        'asking: what does engineered life smell like?',
        'They took a methyltransferase out of a petunia, put it behind a switch, and the ' +
        'flask smelled of wintergreen, then of bananas. The part went into the registry ' +
        'with a number, where anybody can still order it.',
        'It is the friendliest thing in this room. It is also the moment the field stopped ' +
        'being only professors.',
      ],
      figure: 'A flask that a person could identify with their eyes shut.',
      honest: null,
      paper: {
        authors: 'MIT iGEM 2006',
        title: "Eau d'coli: BBa_J45199, a banana and wintergreen scent generator",
        journal: 'Registry of Standard Biological Parts', year: 2006, pages: 'BBa_J45199',
        doi: null,
        note: 'The enzyme is BSMT1, from Petunia hybrida.',
      },
      bench: COMMON.concat(['pLac', 'pBAD', 'LacI', 'BSMT1']),
      chemicals: ['IPTG', 'arabinose'],
      events: null,
      goals: [
        { kind: 'scent', id: 'smells', text: 'Sugar in: the flask smells of bananas', name: 'bananas', above: 0.4, chemicals: { IPTG: 1.0 } },
        { kind: 'scent', id: 'nothing', text: 'No sugar: nothing to smell', name: 'bananas', below: 0.1 },
      ],
      answer: ['pLac', 'B0034', 'BSMT1', 'B0015'],
      relic: { id: 'vial', name: 'A stoppered vial, faintly of bananas' },
    },
    {
      id: 'anderson',
      after: 12,
      year: 2006,
      title: 'The Anderson promoters',
      card: 'A family of Starts, measured against each other, once.',
      people: 'J. Christopher Anderson',
      where: 'Berkeley, California',
      brief: 'Green in a band, red half of it: pick the Starts by their numbers.',
      letter: [
        'Before this family, choosing a promoter meant trying one. Anderson made a set ' +
        'that differed only in a few bases, measured them all against each other, and ' +
        'published the numbers with the parts.',
        'That is the whole contribution: not a clever circuit, a ruler. Every part in your ' +
        'drawer with a J231 number comes from it, and the strength printed on the block is ' +
        'the number that was measured.',
        'So this case asks for arithmetic, not invention. Two stretches, one about twice ' +
        'as bright as the other, and you are to know which Starts do that before you run it.',
      ],
      figure: 'A bar chart of relative strengths, from 1.00 down to almost nothing.',
      honest: null,
      paper: {
        authors: 'Anderson JC',
        title: 'Anderson promoter collection (BBa_J23100–BBa_J23119)',
        journal: 'Registry of Standard Biological Parts', year: 2006, pages: 'BBa_J23100',
        doi: null,
        note: 'Strengths are relative to BBa_J23100, measured in one run.',
      },
      bench: COMMON.concat(['J23111', 'J23110', 'J23116', 'J23114', 'B0033', 'sfGFP']),
      chemicals: [],
      events: null,
      goals: [
        { kind: 'reading', id: 'green-band', text: 'Green between 250 and 400 AU', colour: 'green', want: 'band', lo: 250, hi: 400 },
        { kind: 'reading', id: 'red-band', text: 'Red between 120 and 200 AU', colour: 'red', want: 'band', lo: 120, hi: 200 },
        { kind: 'ratio', id: 'twice', text: 'Green about twice the red', over: 'green', under: 'red', lo: 1.7, hi: 2.3 },
      ],
      answer: ['J23110', 'B0034', 'GFP', 'B0015', 'J23116', 'B0034', 'RFP', 'B0015'],
      relic: { id: 'ruler', name: 'The strength chart, pinned flat' },
    },
    {
      id: 'toggle',
      after: 13,
      year: 2000,
      title: 'The toggle switch',
      card: 'Two switches, each holding the other down. Push once.',
      people: 'Timothy Gardner, Charles Cantor and James Collins',
      where: 'Boston University',
      brief: 'Green up when the pulse comes, and still up once it has gone.',
      letter: [
        'Gardner built this as a graduate student with a theory in front of him: two ' +
        'repressors, each shutting off the promoter that makes the other, will have two ' +
        'stable states and nothing in between.',
        'He pushed it with a pulse of chemical, washed the pulse out, and the cells stayed ' +
        'where he had put them. A memory, in a cell, out of ordinary parts. It appeared ' +
        'in Nature in the same issue as the repressilator in the next case.',
        'Build the pair. The rack stays empty: a pulse of sugar arrives on its own at ' +
        'minute 60 and is gone by 120. Everything after that is the circuit, not you.',
      ],
      figure: 'Two populations, high and low, with nothing living in the middle.',
      honest: 'Real cells held their state for days. This model has no such memory: yours drifts back within the hour.',
      paper: {
        authors: 'Gardner TS, Cantor CR, Collins JJ',
        title: 'Construction of a genetic toggle switch in Escherichia coli',
        journal: 'Nature', year: 2000, pages: '403:339–342',
        doi: '10.1038/35002131',
      },
      bench: COMMON.concat(['pLac', 'pTet', 'LacI', 'TetR', 'LVA', 'AAV', 'ASV']),
      chemicals: ['IPTG'],
      events: [{ from: 60, to: 120, set: { IPTG: 1.0 } }],
      goals: [
        { kind: 'mark', id: 'starts-red', text: 'Minute 50, before the pulse: red on', colour: 'red', want: 'on', at: 50 },
        { kind: 'mark', id: 'starts-dark', text: 'Minute 50: green off', colour: 'green', want: 'off', at: 50 },
        { kind: 'mark', id: 'flipped', text: 'Minute 120, pulse in: green on', colour: 'green', want: 'on', at: 120 },
        { kind: 'mark', id: 'held', text: 'Minute 150, pulse over: green still on', colour: 'green', want: 'on', at: 150 },
      ],
      answer: ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0031', 'LacI', 'LVA', 'B0015', 'pLac', 'B0034', 'GFP', 'B0015', 'pTet', 'B0034', 'RFP', 'B0015'],
      relic: { id: 'pulse', name: 'A trace of the pulse, and the wash after it' },
    },
    {
      id: 'repressilator',
      after: 15,
      year: 2000,
      title: 'The repressilator',
      card: 'Three blockers in a ring. Nobody told it to keep time.',
      people: 'Michael Elowitz and Stanislas Leibler',
      where: 'Princeton University',
      brief: 'A ring of three that blinks at least three times and is still going.',
      letter: [
        'Elowitz wanted a clock made of parts that had never been part of a clock. Three ' +
        'repressors in a loop, each one shutting off the next, so the loop can never ' +
        'settle: whichever one is winning is already making its own replacement.',
        'Under the microscope the cells blinked green, out of step with each other, slower ' +
        'than they divided. The blinking was ragged, and that raggedness started a whole ' +
        'second field: noise in gene expression.',
        'Close the ring. The reporter hangs off one of the three switches, as theirs did.',
      ],
      figure: 'One cell, blinking green, with a period of about 150 minutes.',
      honest: 'The blinking here damps down, as theirs did in some cells. Keeping it going is the job.',
      paper: {
        authors: 'Elowitz MB, Leibler S',
        title: 'A synthetic oscillatory network of transcriptional regulators',
        journal: 'Nature', year: 2000, pages: '403:335–338',
        doi: '10.1038/35002125',
      },
      bench: COMMON.concat(['pLac', 'pTet', 'pLam', 'LacI', 'TetR', 'cI', 'LVA', 'AAV', 'ASV', 'B0033']),
      chemicals: [],
      events: null,
      goals: [
        { kind: 'swing', id: 'blinks', text: 'Green turns over at least three times', colour: 'green', least: 3 },
        { kind: 'swing', id: 'keeps-time', text: 'Still turning after minute 180', colour: 'green', least: 1, afterMinute: 180 },
      ],
      answer: ['pLac', 'B0034', 'TetR', 'AAV', 'B0015', 'pTet', 'B0034', 'cI', 'AAV', 'B0015', 'pLam', 'B0034', 'LacI', 'AAV', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
      relic: { id: 'trace', name: 'A strip of film: one cell, blinking' },
    },
    {
      id: 'edge',
      after: 18,
      year: 2009,
      title: 'Edge detection',
      card: 'A lawn of cells printed the outline of a shape.',
      people: 'Jeffrey Tabor, Howard Salis and colleagues',
      where: 'Austin and San Francisco',
      brief: 'Blue only where it is dark and the neighbours are calling.',
      letter: [
        'Shine a shape onto a plate of light-sensing bacteria and you get a photograph. ' +
        'This team wanted the outline instead, which no single cell can know: a cell in the ' +
        'dark cannot tell whether the light is next door.',
        'So they made the dark cells shout. The signal drifts into the lit region, and only ' +
        'a cell that is in the light and hears the shout makes pigment. The edge is drawn by ' +
        'the two conditions meeting, nowhere else.',
        'Build the logic: light makes the blocker, the blocker shuts off the gene for the ' +
        'listener, and the listener only works with the signal in hand.',
      ],
      figure: 'A plate with the outline of a shape, drawn in dark pigment.',
      honest: "The plate's geography is not modelled: your dish is one place, set to one corner of it.",
      paper: {
        authors: 'Tabor JJ, Salis HM, Simpson ZB, Chevalier AA, Levskaya A, Marcotte EM, Voigt CA, Ellington AD',
        title: 'A synthetic genetic edge detection program',
        journal: 'Cell', year: 2009, pages: '137:1272–1281',
        doi: '10.1016/j.cell.2009.04.048',
        note: 'Their cells printed in dark pigment; this case reads in blue.',
      },
      bench: COMMON.concat(['pDawn', 'pTet', 'pLux', 'TetR', 'LuxR', 'luxI', 'BFP', 'LVA', 'AAV', 'ASV', 'B0033']),
      chemicals: ['AHL'],
      events: null,
      goals: [
        { kind: 'reading', id: 'edge-on', text: 'Dark, signal in: blue on', colour: 'blue', want: 'on', environment: { light: 0 }, chemicals: { AHL: 1.0 } },
        { kind: 'reading', id: 'lit-off', text: 'Lit, signal in: blue off', colour: 'blue', want: 'off', environment: { light: 1 }, chemicals: { AHL: 1.0 } },
        { kind: 'reading', id: 'alone-off', text: 'Dark, no signal: blue off', colour: 'blue', want: 'off', environment: { light: 0 } },
      ],
      answer: ['pDawn', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0032', 'LuxR', 'B0015', 'pLux', 'B0034', 'BFP', 'B0015'],
      relic: { id: 'print', name: 'A plate with a heart printed in outline' },
    },
  ]);

  function exhibitById(id) {
    return EXHIBITS.filter(function (e) { return e.id === id; })[0] || null;
  }
  function openExhibits(passed) {
    return EXHIBITS.filter(function (e) { return passed >= e.after; });
  }
  function nextExhibit(passed) {
    return EXHIBITS.filter(function (e) { return passed < e.after; })[0] || null;
  }

  /* The citation, written the way a label writes it. */
  function citation(exhibit) {
    const p = exhibit.paper;
    return p.authors + '. ' + p.title + '. ' + p.journal + '. ' + p.year + ';' + p.pages + '.';
  }

  /* ------------------------------------------------------------- judging */

  const lightsOf = problems.lightsOf;
  const lightsAt = problems.lightsAt;
  const inConditions = problems.inConditions;

  function held(value, want, goal) {
    if (value === undefined || value === null) value = 0;
    if (want === 'on') return value >= ON;
    if (want === 'off') return value <= OFF;
    if (want === 'band') return value >= (goal.lo || 0) && value <= (goal.hi === undefined ? Infinity : goal.hi);
    return false;
  }

  function runsFor(ctx, goal) {
    const key = ctx.construct.join(',');
    return (ctx.runs || []).filter(function (r) {
      return (r.construct || []).join(',') === key && inConditions(r, goal);
    });
  }

  /*
   * How many times a colour turns over, and when it last turned: the same reading the
   * campaign's own clock level takes, kept here so an exhibit can be judged without it.
   * A turn counts only when the light climbs to a peak and falls to two thirds of it, so
   * a circuit easing into its steady state is not mistaken for a beat.
   */
  function turnsOf(run, colour) {
    const series = seriesFor(run, colour);
    const out = [];
    if (!series) return out;
    const line = series.line;
    const factor = 1.5;
    let rising = true;
    let mark = line[0];
    for (let i = 0; i < line.length; i++) {
      const v = line[i];
      if (rising) {
        if (v > mark) mark = v;
        /* mark > 0, or a line that starts at nothing counts a turn before it has begun */
        else if (mark > 0 && v * factor <= mark) { out.push(i * series.minutesPerStep); rising = false; mark = v; }
      } else {
        if (v < mark) mark = v;
        else if (v >= mark * factor) { rising = true; mark = v; }
      }
    }
    return out;
  }

  /* The time course of whichever protein glows this colour in this run. */
  function seriesFor(run, colour) {
    if (!run || !run.series) return null;
    for (const name of Object.keys(run.series)) {
      if (problems.REPORTERS[name] === colour) {
        const line = run.series[name];
        if (!line || line.length < 2) return null;
        return { line: line, minutesPerStep: CONSTANTS.tEnd / (line.length - 1) };
      }
    }
    return null;
  }

  function ratioOf(run, goal) {
    const lights = lightsOf(run) || {};
    const under = lights[goal.under] || 0;
    if (under <= 0) return null;
    return (lights[goal.over] || 0) / under;
  }

  /* One goal, as an objective of the shape the mission panel already draws. */
  function objectiveFor(goal) {
    if (goal.kind === 'ratio') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          return runsFor(ctx, goal).some(function (run) {
            const r = ratioOf(run, goal);
            return r !== null && r >= goal.lo && r <= goal.hi;
          });
        },
        progress: function (ctx) {
          const runs = runsFor(ctx, goal);
          if (!runs.length) return null;
          const r = ratioOf(runs[runs.length - 1], goal);
          return r === null ? 'nothing to divide' : r.toFixed(2) + '×';
        },
        setup: problems.setupFor(goal),
      };
    }

    if (goal.kind === 'swing') {
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          const turns = turnsOf(ctx.result, goal.colour);
          if (goal.afterMinute) return turns.some(function (m) { return m > goal.afterMinute; });
          return turns.length >= goal.least;
        },
        progress: function (ctx) {
          const turns = turnsOf(ctx.result, goal.colour);
          if (!ctx.result) return null;
          if (goal.afterMinute) {
            return turns.length ? 'last at minute ' + Math.round(turns[turns.length - 1]) : 'never turns';
          }
          return turns.length + ' so far';
        },
        setup: null,
      };
    }

    if (goal.kind === 'mark') {
      /* One minute of the scripted run: the rack is set for it, the wash is in the level. */
      return {
        id: goal.id,
        text: goal.text,
        check: function (ctx) {
          const lights = lightsAt(ctx.result, goal.at);
          return !!lights && held(lights[goal.colour], goal.want, goal);
        },
        progress: function (ctx) {
          const lights = lightsAt(ctx.result, goal.at);
          return lights ? Math.round(lights[goal.colour] || 0) + ' AU' : null;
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
            return held(lightsOf(run)[goal.colour], goal.want, goal);
          });
        },
        progress: function (ctx) {
          const runs = runsFor(ctx, goal);
          if (!runs.length) return null;
          return Math.round(lightsOf(runs[runs.length - 1])[goal.colour] || 0) + ' AU';
        },
        setup: problems.setupFor(goal),
      };
    }

    return problems.objectiveFor(goal);
  }

  /* The level the bench plays for an exhibit. */
  function levelFor(exhibit) {
    return Object.freeze({
      id: 'museum-' + exhibit.id,
      custom: true,
      exhibit: exhibit.id,
      eyebrow: 'The history wing',
      title: exhibit.title + ', ' + exhibit.year,
      goal: exhibit.brief,
      intro: exhibit.brief,
      unlocks: Object.freeze(exhibit.bench.slice()),
      chemicals: Object.freeze((exhibit.chemicals || []).slice()),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      events: exhibit.events ? Object.freeze(exhibit.events.map(Object.freeze)) : null,
      objectives: Object.freeze(exhibit.goals.map(objectiveFor).map(Object.freeze)),
    });
  }

  /* A verdict on a construct without playing it, for the tests and the case. */
  function judge(exhibit, ids) {
    const level = levelFor(exhibit);
    const runs = [];
    for (const goal of exhibit.goals) {
      const options = {
        chemicals: Object.assign({}, exhibit.start || {}, goal.chemicals || {}),
        environment: Object.assign({}, goal.environment || {}),
      };
      if (exhibit.events) options.events = exhibit.events.map(function (e) { return Object.assign({}, e); });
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

  /* ---------------------------------------------------------------- record */

  function sanitise(data) {
    const out = { v: 1, done: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.done || typeof data.done !== 'object') return out;
    for (const id of Object.keys(data.done)) {
      if (!exhibitById(id)) continue;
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

  /* What is in the glass: one relic for each experiment rebuilt, in order. */
  function relics(record) {
    return EXHIBITS.filter(function (e) { return !!record.done[e.id]; }).map(function (e) {
      return { id: e.relic.id, name: e.relic.name, from: e.title, year: e.year };
    });
  }

  return {
    EXHIBITS,
    exhibitById, openExhibits, nextExhibit, citation,
    levelFor, judge, objectiveFor, turnsOf, seriesFor,
    sanitise, doneCount, relics,
  };
});
