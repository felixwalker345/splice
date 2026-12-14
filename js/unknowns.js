/*
 * Splice: the unknown tubes. Strains handed over sealed, to be characterised.
 *
 * Every other job in the lab hands you a problem and asks you to build. These hand you
 * something already built, with the label scratched off, and ask you what it does. You
 * cannot open the tube and you cannot see the parts: the only way to find out is to
 * measure it, which means designing an experiment, running the plate, and reading a
 * number off the curve.
 *
 * It is the oldest job in the trade. A part is not a part until somebody has measured
 * it, and the answer only counts if the plate behind it had controls on it.
 *
 * Three kinds of question, each a real one:
 *
 *   dose       an inducible promoter. Which chemical switches it, at what dose does it
 *              reach half of its range, and how far does it move between off and on.
 *   strength   a constitutive promoter. How strong, as a percentage of a reference
 *              strain read on the same plate, which is how the Anderson promoters are
 *              reported to this day.
 *   reporter   a glowing protein. What colour, and how bright against the reference.
 *
 * What a right answer earns is the part itself: once you know its numbers you are
 * allowed to use it, and its page in the lab book is written from your own plate.
 *
 * Pure: no window, no document, no storage. The marking is handed the runs it needs.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), engine: require('./engine.js'), assay: require('./assay.js') }
    : { parts: globalThis.Splice.parts, engine: globalThis.Splice.engine, assay: globalThis.Splice.assay };
  const api = factory(deps.parts, deps.engine, deps.assay);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.unknowns = api;
  }
})(function (parts, engine, assay) {
  'use strict';

  const { INDUCERS, getPart } = parts;

  /*
   * Where the reporter sits in a construct, and the same construct with it taken out.
   * The second is the negative control a plate carries: the same cells, the same
   * circuit, one gene different — the gene whose light is being measured. These live
   * here rather than in js/assay.js because that file knows nothing of parts, and is
   * kept that way on purpose.
   */
  function reporterOf(ids) {
    for (let i = 0; i < (ids || []).length; i++) {
      const part = getPart(ids[i]);
      if (part && part.type === 'cds' && part.reporter && part.protein) {
        return { index: i, protein: part.protein, colour: part.colour };
      }
    }
    return null;
  }

  function negativeOf(ids) {
    const found = reporterOf(ids);
    if (!found) return null;
    const out = (ids || []).slice();
    out.splice(found.index, 1);
    return out;
  }

  /* The reference strain. Every strength is reported against this one, and it has to be
     read on the same plate as the tube it is being compared with. */
  const REFERENCE = Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']);

  /* Below this many AU with nothing added, a floor is lost in the cells' own glow and
     the reader's scatter, so no fold change read off a plate means much. */
  const MEASURABLE_FLOOR = 15;

  /*
   * The tubes. `hidden` is never shown to the player: it is what the plate reader runs
   * when the tube is in the wells. `after` is how many levels must be passed before
   * Ode hands it over, which is also what keeps a tube from asking about a chemical
   * nobody has yet.
   */
  const TUBES = Object.freeze([
    Object.freeze({
      id: 'tube-104',
      label: 'Tube 104',
      from: 'Professor Ode',
      ask: 'strength',
      after: 6,
      brief: 'A promoter from the old freezer, label gone. How strong is it?',
      hidden: Object.freeze(['J23104', 'B0034', 'GFP', 'B0015']),
      reward: Object.freeze({ part: 'J23104', coins: 20, xp: 30 }),
    }),
    Object.freeze({
      id: 'tube-100',
      label: 'Tube 100',
      from: 'Professor Ode',
      ask: 'strength',
      after: 8,
      brief: 'The same freezer, a second tube. Stronger or weaker than the last?',
      hidden: Object.freeze(['J23100', 'B0034', 'GFP', 'B0015']),
      reward: Object.freeze({ part: 'J23100', coins: 22, xp: 32 }),
    }),
    Object.freeze({
      id: 'tube-113',
      label: 'Tube 113',
      from: 'Mirren',
      ask: 'strength',
      after: 10,
      brief: 'Mirren thinks this one is dead. Measure it before you believe her.',
      hidden: Object.freeze(['J23113', 'B0034', 'GFP', 'B0015']),
      reward: Object.freeze({ part: 'J23113', coins: 24, xp: 34 }),
    }),
    Object.freeze({
      id: 'tube-31',
      label: 'Tube 31',
      from: 'Professor Ode',
      ask: 'dose',
      after: 12,
      brief: 'A switch of some sort. Find what opens it, and at what dose.',
      hidden: Object.freeze(['pLac', 'B0034', 'YFP', 'B0015']),
      reward: Object.freeze({ part: 'YFP', coins: 30, xp: 45 }),
    }),
    Object.freeze({
      id: 'tube-55',
      label: 'Tube 55',
      from: 'A visiting lab',
      ask: 'dose',
      after: 14,
      brief: 'Sent over with no paperwork. They want numbers by the end of the week.',
      /* Two units: the blocker made all the time, and the promoter it sits on. A pTet
         promoter with no TetR anywhere in the cell is not a switch at all, it is simply
         on, which is a mistake worth not making inside a tube nobody can open. */
      hidden: Object.freeze(['J23117', 'B0031', 'TetR', 'B0015', 'pTet', 'B0034', 'mCherry', 'B0015']),
      reward: Object.freeze({ part: 'mCherry', coins: 32, xp: 48 }),
    }),
    Object.freeze({
      id: 'tube-72',
      label: 'Tube 72',
      from: 'Mirren',
      ask: 'reporter',
      after: 16,
      brief: 'It glows. Mirren wants to know what colour, and how brightly.',
      hidden: Object.freeze(['J23106', 'B0034', 'CFP', 'B0015']),
      reward: Object.freeze({ part: 'CFP', coins: 28, xp: 40 }),
    }),
    Object.freeze({
      id: 'tube-00',
      label: 'Tube 00',
      from: 'Professor Ode',
      ask: 'dose',
      after: 18,
      brief: 'Ode says this one is a switch. Ode is not always right.',
      /* It answers to nothing: a constitutive strain, handed over as though it were a
         switch. The right report is that there is no dose, which a player who trusts
         the brief rather than the plate will not give. */
      hidden: Object.freeze(['J23110', 'B0034', 'GFP', 'B0015']),
      reward: Object.freeze({ part: 'J23105', coins: 40, xp: 60 }),
    }),
  ]);

  function tubeOf(id) {
    return TUBES.find(function (t) { return t.id === id; }) || null;
  }

  function openTubes(passed) {
    const n = typeof passed === 'number' ? passed : 0;
    return TUBES.filter(function (t) { return n >= t.after; });
  }

  /* ---------------------------------------------------------------- truth

     Worked out from the model itself, noiselessly and densely: the number the player's
     noisy plate is trying to find. Nothing here is ever shown before a report is in. */

  function runner(options) {
    return (options && options.simulate) || function (ids, o) { return engine.simulate(ids, o); };
  }

  /* Which chemicals a tube could be answering to, and how far each moves it. */
  function screen(tube, options) {
    const sim = runner(options);
    const opts = Object.assign({ tEnd: 240 }, (options && options.base) || {});
    const name = reporterOf(tube.hidden).protein;
    const off = sim(tube.hidden, opts).final[name] || 0;
    const rows = [];
    for (const id of Object.keys(INDUCERS)) {
      const inducer = INDUCERS[id];
      const on = sim(tube.hidden, Object.assign({}, opts, { chemicals: { [id]: inducer.onValue } })).final[name] || 0;
      rows.push({ id: id, name: inducer.plain, off: off, on: on, fold: off > 1 ? on / off : null });
    }
    rows.sort(function (a, b) { return (b.fold || 0) - (a.fold || 0); });
    return rows;
  }

  /*
   * A tube's true numbers. For a dose question: the chemical that moves it most, and a
   * dense fit of the curve to that chemical. For a strength question: its output beside
   * the reference strain. Both are the model asked directly, with no reader on top.
   */
  function truthOf(tube, options) {
    const sim = runner(options);
    const opts = Object.assign({ tEnd: 240 }, (options && options.base) || {});
    const found = reporterOf(tube.hidden);
    const name = found.protein;

    if (tube.ask === 'dose') {
      const rows = screen(tube, options);
      const best = rows[0];
      /* Nothing moves it by more than a quarter: it is not a switch, whatever the
         paperwork says. */
      if (!best || !best.fold || best.fold < 1.25) {
        return { kind: 'dose', inducer: null, ec50: null, fold: null, flat: true, screen: rows };
      }
      const inducer = INDUCERS[best.id];
      /*
       * A dense noiseless sweep of the model itself: what the player's noisy plate is
       * trying to find. Spaced in logs like the plate's own sweep, so the two are
       * fitted the same way and the comparison is fair.
       */
      const top = inducer.max || inducer.onValue * 2;
      const points = [{ dose: 0, mean: sim(tube.hidden, opts).final[name] || 0, n: 1, sd: 0, sem: 0 }];
      for (let i = 0; i <= 16; i++) {
        const dose = (top / 100) * Math.pow(100, i / 16);
        const run = sim(tube.hidden, Object.assign({}, opts, { chemicals: { [best.id]: dose } }));
        points.push({ dose: dose, mean: run.final[name] || 0, n: 1, sd: 0, sem: 0 });
      }
      const curve = assay.hill(points);
      return {
        kind: 'dose', inducer: best.id, inducerName: inducer.plain, unit: inducer.unit,
        ec50: curve && curve.ok ? curve.ec50 : null, fold: assay.foldOf(points),
        /* How much it makes with nothing added. A floor below the scatter on the plate
           cannot be measured, and a fold change is that floor on the bottom of a
           fraction: no floor, no honest fold. See mark. */
        floor: points[0].mean,
        flat: false, screen: rows, protein: name, colour: found.colour,
      };
    }

    /* Strength and brightness are both the same measurement: this tube beside the
       reference tube, as a percentage. */
    const mine = sim(tube.hidden, opts).final[name] || 0;
    const refName = reporterOf(REFERENCE).protein;
    const ref = sim(REFERENCE, opts).final[refName] || 0;
    return {
      kind: tube.ask, strength: ref > 0 ? (100 * mine) / ref : null,
      protein: name, colour: found.colour, level: mine, reference: ref,
    };
  }

  /* ------------------------------------------------------------- the marking

     A number with no plate behind it is a guess, so the plate is marked first. */

  /*
   * Whether the experiment the player ran is one that could answer the question asked.
   * `record` is the design of the plate they read for this tube, as the reader filed it.
   */
  function evidenceOk(tube, record) {
    const faults = [];
    if (!record) {
      faults.push({ code: 'no-plate', text: 'No plate read for this tube yet.' });
      return { ok: false, faults: faults };
    }
    if (!record.blanks) faults.push({ code: 'no-blank', text: 'That plate had no blank.' });
    if (!record.negatives) faults.push({ code: 'no-negative', text: 'That plate had no negative control.' });
    if ((record.replicates || 0) < 3) {
      faults.push({ code: 'thin', text: 'Three wells a point, at least, for a claim.' });
    }
    if (tube.ask === 'dose') {
      if ((record.doses || 0) < 4) {
        faults.push({ code: 'few-doses', text: 'A dose curve needs four doses or more.' });
      }
      if (record.variable !== 'dose') {
        faults.push({ code: 'wrong-dial', text: 'That plate did not vary a dose.' });
      }
    } else if (!record.withReference) {
      faults.push({ code: 'no-reference', text: 'The reference tube must be on the same plate.' });
    }
    return { ok: faults.length === 0, faults: faults };
  }

  /*
   * Mark a report against the truth. Each line is marked on its own, so a player who
   * found the right chemical and the wrong dose is told which half was right.
   *
   * `report`: { inducer, ec50, fold, strength, colour, flat }
   */
  function mark(tube, report, truth, record) {
    const rep = report || {};
    const evidence = evidenceOk(tube, record);
    const marks = [];

    if (truth.kind === 'dose') {
      if (truth.flat) {
        /* The honest answer is that it is not a switch at all. */
        marks.push({
          id: 'switch', text: 'It is not a switch', ok: !!rep.flat,
          note: rep.flat ? 'Nothing moved it, and you said so.' : 'Nothing on the plate moved it.',
        });
      } else {
        const right = rep.inducer === truth.inducer;
        marks.push({
          id: 'inducer', text: 'The chemical: ' + truth.inducerName, ok: right && !rep.flat,
          note: right ? '' : 'Screen every chemical you have, one dose each.',
        });
        const dose = assay.closeTo(Number(rep.ec50), truth.ec50, { factor: 2 });
        marks.push({
          id: 'ec50', text: 'Half-max dose: ' + round(truth.ec50, 3) + ' ' + (truth.unit || ''),
          ok: right && dose.closeness >= 0.5, closeness: dose.closeness,
          note: dose.factor ? 'You were out by ' + round(dose.factor, 1) + ' times.' : 'No dose reported.',
        });
        /* Only where the floor is high enough to be measured at all: a circuit that is
           properly dark when it is off has a fold change nobody can pin down, and
           asking for one would be asking the player to report noise. */
        if (truth.fold && truth.floor >= MEASURABLE_FLOOR) {
          const fold = assay.closeTo(Number(rep.fold), truth.fold, { factor: 2.5 });
          marks.push({
            id: 'fold', text: 'Fold change: ' + round(truth.fold, 0) + ' times',
            ok: fold.closeness >= 0.5, closeness: fold.closeness,
            note: fold.factor ? 'You were out by ' + round(fold.factor, 1) + ' times.' : 'No fold reported.',
          });
        }
      }
    } else {
      const strength = assay.closeTo(Number(rep.strength), truth.strength, { factor: 1.6 });
      marks.push({
        id: 'strength', text: 'Strength: ' + round(truth.strength, 0) + '% of the reference',
        ok: strength.closeness >= 0.5, closeness: strength.closeness,
        note: strength.factor ? 'You were out by ' + round(strength.factor, 1) + ' times.' : 'Nothing reported.',
      });
      if (tube.ask === 'reporter') {
        marks.push({
          id: 'colour', text: 'The colour: ' + truth.colour, ok: rep.colour === truth.colour,
          note: rep.colour === truth.colour ? '' : 'Look at the wells.',
        });
      }
    }

    const got = marks.filter(function (m) { return m.ok; }).length;
    const passed = evidence.ok && got === marks.length;
    return {
      tube: tube.id, marks: marks, got: got, of: marks.length,
      evidence: evidence, passed: passed,
      /* Why it was refused, when it was: a report with a thin plate behind it is not
         wrong, it is unsupported, and the two are told apart on purpose. */
      refused: !evidence.ok,
      reward: passed ? tube.reward : null,
    };
  }

  function round(value, places) {
    if (value === null || value === undefined || !isFinite(value)) return '-';
    const f = Math.pow(10, places || 0);
    return String(Math.round(value * f) / f);
  }

  /*
   * The lab book page a passed tube writes: the player's own numbers, with the plate
   * they came off named. Short, because it goes on a card.
   */
  function page(tube, truth, record) {
    const part = getPart(tube.reward && tube.reward.part);
    const lines = [];
    if (truth.kind === 'dose') {
      if (truth.flat) lines.push('No chemical moved it. Always on.');
      else {
        lines.push('Opens with ' + truth.inducerName + '.');
        lines.push('Half-max at ' + round(truth.ec50, 3) + ' ' + (truth.unit || '') + '.');
        if (truth.fold && truth.floor >= MEASURABLE_FLOOR) lines.push(round(truth.fold, 0) + '-fold, off to on.');
        else lines.push('Properly dark with nothing added.');
      }
    } else {
      lines.push(round(truth.strength, 0) + '% of J23119.');
      if (tube.ask === 'reporter') lines.push('Glows ' + truth.colour + '.');
    }
    if (record && record.wells) lines.push('From ' + record.wells + ' wells, ' + (record.replicates || 1) + ' a point.');
    return {
      id: 'tube-' + tube.id, title: (part ? part.plain || part.id : tube.label) + ', measured',
      tube: tube.id, part: tube.reward ? tube.reward.part : null, lines: lines,
    };
  }

  return {
    REFERENCE: REFERENCE,
    reporterOf: reporterOf,
    negativeOf: negativeOf,
    TUBES: TUBES,
    tubeOf: tubeOf,
    openTubes: openTubes,
    screen: screen,
    truthOf: truthOf,
    evidenceOk: evidenceOk,
    mark: mark,
    page: page,
  };
});
