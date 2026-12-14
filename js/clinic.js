/*
 * Splice: the ward. Living medicine, which is the hardest bench in the game.
 *
 * Dr Brodie met you in pathology on a field trip (js/trips.js). She asks you back,
 * and this time there is somebody waiting at the end of it: a strain that has to work
 * inside a person, or not be built at all.
 *
 * Every case here is a model of a published circuit, simplified until it fits on a
 * bench. The parts carry their papers in parts.js. This is a game about engineering:
 * nothing in it is advice about anybody's treatment, and the cases say so.
 *
 * What makes a ward case different from a field job is that the safety conditions ARE
 * the puzzle. Anybody can switch a gene on. The work is switching it on only where it
 * is wanted, at a dose that helps, in a strain that cannot get out.
 *
 * Plain data and pure functions, like js/trips.js, whose goal shapes this borrows.
 * Two shapes are its own:
 *
 *   dose    how much of a named drug the cell made, on, off, or inside a band
 *   stain   how strongly the sample took a pigment, with no lamp at all
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? {
      parts: require('./parts.js'), engine: require('./engine.js'),
      problems: require('./problems.js'), trips: require('./trips.js'),
    }
    : {
      parts: globalThis.Splice.parts, engine: globalThis.Splice.engine,
      problems: globalThis.Splice.problems, trips: globalThis.Splice.trips,
    };
  const api = factory(deps.parts, deps.engine, deps.problems, deps.trips);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.clinic = api;
  }
})(function (parts, engine, problems, trips) {
  'use strict';

  const COMMON = Object.freeze(['J23119', 'J23106', 'J23117', 'J23110', 'B0034', 'B0032',
    'B0031', 'B0015', 'B0011', 'B0010', 'GFP', 'RFP']);
  const TAGS = Object.freeze(['LVA', 'AAV', 'ASV']);

  /* The line that stands over the whole ward, so nobody mistakes this for medicine. */
  const DISCLAIMER = 'A game about engineering. Not advice about anyone’s treatment.';

  /* ------------------------------------------------------------ the cases */

  /*
   * `after` is how many levels must be passed before the ward will have you, which
   * also keeps a case from asking for a part nobody has handed you yet. `bench` is
   * what the hospital can lend: a working set, never a shortlist of the answer.
   * `note` is what the circuit really is, and who published it.
   */
  const CASES = Object.freeze([
    {
      id: 'urine',
      after: 20,
      ward: 'Pathology',
      title: 'The scan that found nothing',
      person: { id: 'niamh', name: 'Dr Niamh Brodie', role: 'Pathology, county hospital' },
      patient: {
        name: 'Ailsa Rennie', age: 61,
        line: 'Two years clear. She would rather know early than know for certain.',
      },
      greeting: 'A scan sees a lump once it is a lump. I want to see it sooner than that.',
      brief: 'A drink that reddens the sample where cells are crowded, and nowhere else.',
      care: 'She drinks it. It has to be gentle.',
      bench: COMMON.concat(['pLux', 'LuxR', 'luxI', 'lacZ']).concat(TAGS),
      chemicals: [],
      goals: [
        { kind: 'stain', id: 'thick-red', text: 'Crowded sample: red', colour: 'red', above: 0.45, crowd: 1 },
        { kind: 'stain', id: 'clean-pale', text: 'Clean sample: no colour', colour: 'red', below: 0.08, crowd: 0.05 },
        { kind: 'load', id: 'gentle', text: 'A load under 3.5', max: 3.5 },
      ],
      answer: ['J23106', 'B0034', 'luxI', 'B0015', 'J23106', 'B0034', 'LuxR', 'B0015',
        'pLux', 'B0034', 'lacZ', 'B0015'],
      note: 'A real probiotic did this by growing only in liver tumours, then cutting a dye that reddened the urine (Danino et al., Science Translational Medicine 2015). Here you build the telling-apart into the circuit instead.',
      letter: 'She says the colour was the first thing in two years that answered her.',
    },

    {
      id: 'gut',
      after: 22,
      ward: 'Gastroenterology',
      title: 'The gut that will not settle',
      person: { id: 'ruth', name: 'Dr Ruth Adeyemi', role: 'Gastroenterology' },
      patient: {
        name: 'Jonah Price', age: 19,
        line: 'A student, flaring twice a term. The drug that works soaks his whole body.',
      },
      greeting: 'The medicine reaches everywhere and is needed in one place. Can it go only there?',
      brief: 'Calm the gut only where it is inflamed. Nothing at all in a healthy one.',
      care: 'A leak here means a drug nobody needed.',
      bench: COMMON.concat(['pTtr', 'TtrR', 'IL10']).concat(TAGS),
      chemicals: ['tetrathionate'],
      goals: [
        { kind: 'dose', id: 'flare-dose', text: 'Inflamed: the medicine, past 150', drug: 'IL-10', above: 150, chemicals: { tetrathionate: 0.5 } },
        { kind: 'dose', id: 'healthy-none', text: 'Healthy gut: under 20', drug: 'IL-10', below: 20 },
        { kind: 'load', id: 'gentle-gut', text: 'A load under 3.5', max: 3.5 },
      ],
      answer: ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0034', 'IL10', 'B0015'],
      note: 'The sensor is a real one: engineered bacteria read tetrathionate, which an inflamed gut leaves behind, and kept reading it in mice for months (Daeffler et al., Molecular Systems Biology 2017; Riglar et al., Nature Biotechnology 2017). The medicine is IL-10, delivered by bacteria in Steidler et al., Science 2000.',
      letter: 'Jonah writes that he sat an exam in week five. He has never done that before.',
    },

    {
      id: 'pseudomonas',
      after: 24,
      ward: 'The burns unit',
      title: 'The ward nobody can clear',
      person: { id: 'owen', name: 'Dr Owen Hale', role: 'Microbiology' },
      patient: {
        name: 'Marek Doyle', age: 34,
        line: 'Six weeks in. The infection has outlasted three antibiotics and his patience.',
      },
      greeting: 'It talks to itself to decide when to gather. I would like something listening.',
      brief: 'Hear the pathogen, strip its slime, kill it. Silence when it is not there.',
      care: 'Silent on a clean ward, or the gut pays for it.',
      bench: COMMON.concat(['pLas', 'LasR', 'pyoS5', 'dspB']).concat(TAGS),
      chemicals: ['C12'],
      goals: [
        { kind: 'dose', id: 'kill', text: 'Infection: the killer, past 150', drug: 'pyocin S5', above: 150, chemicals: { C12: 0.5 } },
        { kind: 'dose', id: 'strip', text: 'Infection: the slime enzyme, past 100', drug: 'DspB', above: 100, chemicals: { C12: 0.5 } },
        { kind: 'dose', id: 'quiet', text: 'Clean ward: killer under 20', drug: 'pyocin S5', below: 20 },
      ],
      answer: ['J23106', 'B0034', 'LasR', 'B0015', 'pLas', 'B0034', 'pyoS5', 'B0015',
        'pLas', 'B0034', 'dspB', 'B0015'],
      note: 'This is close to a strain that really cleared Pseudomonas from the guts of mice and worms: a probiotic that hears the pathogen’s own signal, then makes pyocin S5 and an anti-biofilm enzyme (Hwang et al., Nature Communications 2017).',
      letter: 'Marek went home on a Tuesday. Hale says the swabs have been clean a fortnight.',
    },

    {
      id: 'dose',
      after: 26,
      ward: 'Paediatrics',
      title: 'Too much of a good thing',
      person: { id: 'ruth', name: 'Dr Ruth Adeyemi', role: 'Gastroenterology' },
      patient: {
        name: 'Esme Hartley', age: 7,
        line: 'Jonah’s strain worked, and worked too hard. She is a third of his size.',
      },
      greeting: 'Your strain was right and the amount was wrong. Same circuit, quieter.',
      brief: 'The same medicine, a child’s dose: between 40 and 120, never more.',
      care: 'A dose is a number. Turn it down without breaking the switch.',
      bench: COMMON.concat(['pTtr', 'TtrR', 'IL10', 'B0030', 'B0033',
        'dialHalf', 'dialQuarter', 'dialTenth']).concat(TAGS),
      chemicals: ['tetrathionate'],
      goals: [
        { kind: 'dose', id: 'child-band', text: 'Inflamed: between 40 and 120', drug: 'IL-10', above: 40, below: 120, chemicals: { tetrathionate: 0.5 } },
        { kind: 'dose', id: 'child-off', text: 'Healthy gut: under 15', drug: 'IL-10', below: 15 },
        { kind: 'budget', id: 'eight', text: 'Eight blocks, no errors', blocks: 8 },
      ],
      answer: ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0031', 'IL10', 'B0015'],
      note: 'Tuning the amount, rather than the on and off, is most of clinical synthetic biology. The dials here are the usual ones: the strength of the landing pad, a spacer that weakens it, a tag that spoils the protein faster. Anderson et al. tuned their tumour strain the same way, with a library of landing pads (Journal of Molecular Biology 2006).',
      letter: 'Esme drew you a picture of the bacteria. They are wearing hats.',
    },

    {
      id: 'containment',
      after: 28,
      ward: 'The safety committee',
      title: 'Nothing leaves the patient',
      person: { id: 'frances', name: 'Dr Frances Udo', role: 'Chair, safety committee' },
      patient: {
        name: 'Jonah Price', age: 19,
        line: 'His strain works. The committee will not let it near him twice without this.',
      },
      greeting: 'It works in him. Show me it cannot live in a sink, and we will licence it.',
      brief: 'Alive where the oxygen is gone. Dead in open air. Still makes the medicine.',
      care: 'The strain that gets out is the one nobody designed to.',
      bench: COMMON.concat(['pFdhF', 'pTtr', 'TtrR', 'IL10', 'ccdB', 'ccdA']).concat(TAGS),
      chemicals: ['tetrathionate'],
      goals: [
        { kind: 'life', id: 'gut-alive', text: 'In the gut: alive', want: 'alive', environment: { oxygen: 0 }, chemicals: { tetrathionate: 0.5 } },
        { kind: 'dose', id: 'still-works', text: 'In the gut: the medicine, past 120', drug: 'IL-10', above: 120, environment: { oxygen: 0 }, chemicals: { tetrathionate: 0.5 } },
        { kind: 'life', id: 'air-dead', text: 'In open air: dead', want: 'dead', environment: { oxygen: 21 }, chemicals: { tetrathionate: 0.5 } },
      ],
      answer: ['J23106', 'B0034', 'ccdB', 'B0015', 'pFdhF', 'B0034', 'ccdA', 'B0015',
        'J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0034', 'IL10', 'B0015'],
      note: 'Real containment works the same way round: a strain is made to depend on something only the patient can give it. One licensed medicine bacterium had its thymidine gene swapped out, so it died outside the gut (Steidler et al., Nature Biotechnology 2003). Here the thing it depends on is the missing oxygen.',
      letter: 'The licence came through. Udo signed it, then asked who taught you kill switches.',
    },
  ]);

  function caseById(id) {
    return CASES.find(function (c) { return c.id === id; }) || null;
  }

  /* Which cases the ward will let you take, for a player who has passed `passed` levels. */
  function openCases(passed) {
    return CASES.filter(function (c) { return passed >= c.after; });
  }

  function nextCase(passed) {
    return CASES.find(function (c) { return passed < c.after; }) || null;
  }

  /* ---------------------------------------------------------- the judging */

  /* A run counts for a goal when the dish was set the way the goal names it. */
  function inConditions(run, goal) {
    return trips.inConditions(run, goal);
  }

  function runsFor(ctx, goal) {
    const key = ctx.construct.join(',');
    return (ctx.runs || []).filter(function (r) {
      return (r.construct || []).join(',') === key && inConditions(r, goal);
    });
  }

  function aliveIn(run) {
    if (!run) return false;
    const what = engine.outcomes(run, run.construct);
    return !(what && what.poison && what.poison.dead);
  }

  /* How much of a named drug the cell was holding at the end of the run. */
  function doseOf(run, drug) {
    if (!run) return 0;
    const what = engine.outcomes(run, run.construct || []);
    const made = (what && what.effects ? what.effects : []).filter(function (e) {
      return e.kind === 'dose' && e.effect && e.effect.drug === drug;
    });
    if (!made.length) return 0;
    return made.reduce(function (sum, e) { return sum + (e.level || 0); }, 0);
  }

  /* How strongly a sample took a pigment, 0 to 1, with no lamp involved. */
  function stainOf(run, colour) {
    if (!run) return 0;
    const what = engine.outcomes(run, run.construct || []);
    const stain = what && what.stain;
    if (!stain || stain.colour !== colour) return 0;
    return stain.strength || 0;
  }

  /* Whether a number is inside whatever bounds the goal names. */
  function within(value, goal) {
    if (typeof goal.above === 'number' && !(value > goal.above)) return false;
    if (typeof goal.below === 'number' && !(value < goal.below)) return false;
    return true;
  }

  function reading(goal, read, round) {
    return {
      id: goal.id,
      text: goal.text,
      check: function (ctx) {
        return runsFor(ctx, goal).some(function (run) {
          return aliveIn(run) && within(read(run), goal);
        });
      },
      progress: function (ctx) {
        const runs = runsFor(ctx, goal);
        if (!runs.length) return null;
        const last = runs[runs.length - 1];
        if (!aliveIn(last)) return 'dead';
        return round(read(last));
      },
      setup: problems.setupFor(goal),
    };
  }

  /*
   * One goal, as an objective of the shape the mission panel already draws. Dose and
   * stain are this file's own; life comes from the field trips; everything else is a
   * problem-board goal and is judged the same way it is there.
   */
  function objectiveFor(goal) {
    if (goal.kind === 'dose') {
      return reading(goal, function (run) { return doseOf(run, goal.drug); },
        function (v) { return Math.round(v) + ' AU'; });
    }
    if (goal.kind === 'stain') {
      return reading(goal, function (run) { return stainOf(run, goal.colour); },
        function (v) { return Math.round(v * 100) + '%'; });
    }
    return trips.objectiveFor(goal);
  }

  /* The level the bench plays for a case. */
  function levelFor(kase) {
    return Object.freeze({
      id: 'clinic-' + kase.id,
      custom: true,
      clinicCase: kase.id,
      eyebrow: 'The ward',
      title: kase.title,
      goal: kase.brief,
      intro: kase.brief,
      unlocks: Object.freeze(kase.bench.slice()),
      chemicals: Object.freeze((kase.chemicals || []).slice()),
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      events: null,
      objectives: Object.freeze(kase.goals.map(objectiveFor).map(Object.freeze)),
    });
  }

  /* A verdict on a construct without playing, for the tests and for the board. */
  function judge(kase, ids) {
    const level = levelFor(kase);
    const runs = [];
    for (const goal of kase.goals) {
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
        onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow,
        parts: ids.length, burden: validation.burden,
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
      if (!caseById(id)) continue;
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

  /* The letters, in case order: one for each person you got right. */
  function letters(record) {
    return CASES.filter(function (c) { return !!record.done[c.id]; }).map(function (c) {
      return { id: c.id, from: c.patient.name, text: c.letter, ward: c.ward };
    });
  }

  return {
    CASES, DISCLAIMER,
    caseById, openCases, nextCase, levelFor, judge, objectiveFor,
    doseOf, stainOf, sanitise, doneCount, letters,
  };
});
