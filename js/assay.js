/*
 * Splice: the plate reader. Designing an experiment, running it, and reading it.
 *
 * Building a circuit is only half of the work. The other half is finding out what the
 * thing you built actually does, and that is an experiment: you vary one thing on
 * purpose, hold everything else still, repeat each point enough times to tell a real
 * difference from a wobble, and you put controls on the plate so that the numbers mean
 * something. A reading with no blank on the plate is not a reading.
 *
 * What a plate here holds:
 *
 *   sample wells     the construct, one column of wells per dose of the thing varied
 *   blank wells      medium with no cells: what the reader sees with nothing in it
 *   negative wells   the same cells with the reporter gene taken out: autofluorescence
 *
 * Every well is read with the instrument's own scatter on top, so two repeats of the
 * same dose never give the same number, and the error bars are earned rather than
 * drawn. Subtracting the blank is the player's job, not the reader's.
 *
 * What comes out: a dose-response curve, a four-parameter fit of it (the half-max dose
 * and the fold change, the two numbers a paper on a part reports), a time course, and
 * the spread across single cells as a histogram.
 *
 * Pure: no window, no document, and no clock. It is handed an engine and asks it for
 * runs; js/assay-ui.js does the drawing.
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
    ns.assay = api;
  }
})(function (parts, engine) {
  'use strict';

  const { INDUCERS, getPart } = parts;

  /* A microtitre plate: eight rows of twelve. The real thing, and the limit a plan
     has to fit inside. */
  const ROWS = 8;
  const COLS = 12;
  const WELLS = ROWS * COLS;
  const ROW_NAMES = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);

  /*
   * What a plate reader is like as an instrument. The scatter is the honest part: a
   * reader has a dark count it cannot tell from signal, and a proportional error that
   * grows with the signal, so a bright well is noisy in absolute terms and a dark one
   * is noisy in relative terms. Both are why repeats exist.
   */
  const READER = Object.freeze({
    dark: 18,          /* AU the reader shows with nothing in the well at all */
    darkScatter: 3,    /* how much that wanders, well to well */
    gainScatter: 0.04, /* proportional error on a real signal */
    autoCell: 26,      /* autofluorescence of a flask of cells with no reporter */
  });

  /* Enough points to call a line a curve, and enough wells to call a point a number. */
  const LEAST_DOSES = 4;
  const LEAST_REPLICATES = 2;

  /* ------------------------------------------------------------------ chance

     Seeded, so a plate read twice gives the same plate: an experiment that cannot be
     repeated is not an experiment. */

  function rng(seed) {
    let s = (seed === undefined ? 1 : seed) >>> 0;
    if (s === 0) s = 0x9e3779b9;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }

  /* Two uniforms into one normal (Box-Muller), which is the shape measurement error
     actually has. */
  function gauss(next) {
    const u = Math.max(next(), 1e-9);
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /* ------------------------------------------------------------- the design */

  /*
   * What is being varied down the plate. Three kinds, because three are what the bench
   * can actually turn: how much of a chemical is in the well, what the world outside is
   * doing, and how many copies of the ring the cell is carrying.
   */
  function dialOf(vary) {
    if (!vary || !vary.id) return null;
    if (vary.kind === 'chemical') {
      const inducer = INDUCERS[vary.id];
      return inducer ? { kind: 'chemical', id: vary.id, name: inducer.plain, unit: inducer.unit } : null;
    }
    if (vary.kind === 'environment') {
      const units = { temperature: '°C', light: '', oxygen: '', crowd: 'x' };
      const names = { temperature: 'Temperature', light: 'Light', oxygen: 'Oxygen', crowd: 'Crowding' };
      if (!(vary.id in units)) return null;
      return { kind: 'environment', id: vary.id, name: names[vary.id], unit: units[vary.id] };
    }
    if (vary.kind === 'copies') return { kind: 'copies', id: 'copies', name: 'Copies', unit: 'x' };
    return null;
  }

  /* Where the reporter sits in the construct, and which protein it is. */
  function reporterOf(ids) {
    for (let i = 0; i < (ids || []).length; i++) {
      const part = getPart(ids[i]);
      if (part && part.type === 'cds' && part.reporter && part.protein) {
        return { index: i, protein: part.protein, colour: part.colour };
      }
    }
    return null;
  }

  /*
   * The negative control: the same cells, carrying the same circuit, with the reporter
   * gene taken out. Not an empty well and not a different strain — the only difference
   * from the sample is the one gene whose light is being measured, which is what makes
   * it a control rather than a comparison.
   */
  function negativeOf(ids) {
    const found = reporterOf(ids);
    if (!found) return null;
    const out = ids.slice();
    out.splice(found.index, 1);
    return out;
  }

  /*
   * Lay a plan out on the plate. One dose per column, replicates down the column, and
   * the controls in the last column, which is where they go on a real plate because the
   * edge of a plate dries out first and you do not put your samples there.
   */
  function plan(spec) {
    const construct = (spec && spec.construct) || [];
    const dial = dialOf(spec && spec.vary);
    const doses = ((spec && spec.vary && spec.vary.values) || []).slice().sort(function (a, b) { return a - b; });
    const replicates = Math.max(1, Math.round((spec && spec.replicates) || 1));
    const blanks = Math.max(0, Math.round(spec && spec.blanks !== undefined ? spec.blanks : 0));
    const negatives = Math.max(0, Math.round(spec && spec.negatives !== undefined ? spec.negatives : 0));
    const found = reporterOf(construct);

    const wells = [];
    let col = 0;
    for (const dose of doses) {
      for (let r = 0; r < replicates; r++) {
        wells.push({
          id: ROW_NAMES[r % ROWS] + (col + 1), row: r, col: col,
          kind: 'sample', dose: dose, replicate: r,
        });
      }
      col += 1;
    }
    const controlCol = col;
    for (let i = 0; i < blanks; i++) {
      wells.push({ id: ROW_NAMES[i % ROWS] + (controlCol + 1), row: i, col: controlCol, kind: 'blank', dose: null, replicate: i });
    }
    for (let i = 0; i < negatives; i++) {
      const row = blanks + i;
      wells.push({ id: ROW_NAMES[row % ROWS] + (controlCol + 1), row: row, col: controlCol, kind: 'negative', dose: null, replicate: i });
    }

    const errors = [];
    if (!construct.length) errors.push({ code: 'no-construct', text: 'Nothing to put in the wells.' });
    if (!dial) errors.push({ code: 'no-dial', text: 'Pick what to vary down the plate.' });
    if (!found) errors.push({ code: 'no-reporter', text: 'Nothing in this circuit gives a reading.' });
    if (doses.length < LEAST_DOSES) {
      errors.push({ code: 'too-few-doses', text: 'A curve needs four doses or more.' });
    }
    if (new Set(doses).size !== doses.length) {
      errors.push({ code: 'repeated-dose', text: 'Two columns are the same dose.' });
    }
    if (replicates < LEAST_REPLICATES) {
      errors.push({ code: 'no-replicates', text: 'One well per dose cannot show error.' });
    }
    if (!blanks) errors.push({ code: 'no-blank', text: 'No blank well: the reading has no zero.' });
    if (!negatives) errors.push({ code: 'no-negative', text: 'No negative control on the plate.' });
    if (replicates > ROWS || blanks + negatives > ROWS) {
      errors.push({ code: 'column-full', text: 'A column holds eight wells.' });
    }
    if (wells.length > WELLS) errors.push({ code: 'plate-full', text: 'That does not fit on one plate.' });

    return {
      construct: construct.slice(),
      negative: negativeOf(construct),
      reporter: found ? found.protein : null,
      colour: found ? found.colour : null,
      dial: dial,
      doses: doses,
      replicates: replicates,
      blanks: blanks,
      negatives: negatives,
      wells: wells,
      rows: ROWS,
      cols: COLS,
      errors: errors,
      ok: errors.length === 0,
    };
  }

  /* ------------------------------------------------------------- the reading */

  /* The run options for one well, built from what the plate is varying. */
  function optionsFor(design, dose, base) {
    const opts = Object.assign({}, base || {});
    if (!design.dial) return opts;
    if (design.dial.kind === 'chemical') {
      opts.chemicals = Object.assign({}, opts.chemicals || {});
      opts.chemicals[design.dial.id] = dose;
    } else if (design.dial.kind === 'environment') {
      opts.environment = Object.assign({}, opts.environment || {});
      opts.environment[design.dial.id] = dose;
    } else if (design.dial.kind === 'copies') {
      opts.copies = dose;
    }
    return opts;
  }

  /*
   * Cell-to-cell variation, as a factor on every promoter, landing pad and gene in the
   * construct. A well holds millions of cells, so what the reader sees is the average
   * and the well-to-well variation is small; it is still there, and it is the reason a
   * replicate is not a copy.
   */
  function wobble(ids, next, noise) {
    const out = Object.create(null);
    for (let i = 0; i < ids.length; i++) {
      const part = getPart(ids[i]);
      if (!part) continue;
      if (part.type !== 'promoter' && part.type !== 'rbs' && part.type !== 'cds') continue;
      out[i] = Math.exp(noise * gauss(next));
    }
    return out;
  }

  /*
   * Read the plate. `runner` is handed (ids, options) and gives back an engine run; the
   * default asks the engine itself. Every well is a real run of the model, so a 36-well
   * plate is 36 runs: that is why the reader takes a moment and why the player is asked
   * to think about how many wells they need.
   *
   * Each well's number is the reporter level plus what the instrument adds, which is the
   * only place chance enters. Nothing is subtracted here.
   */
  function read(design, options) {
    const opts = options || {};
    const runner = opts.runner || function (ids, o) { return engine.simulate(ids, o); };
    const next = rng(opts.seed === undefined ? 11 : opts.seed);
    const noise = typeof opts.noise === 'number' ? opts.noise : 0.07;
    const base = Object.assign({ tEnd: 240 }, opts.base || {});
    const name = design.reporter;
    const readings = [];
    let runs = 0;

    for (const well of design.wells) {
      let signal = 0;
      let series = null;
      let time = null;
      if (well.kind === 'blank') {
        signal = 0;
      } else {
        const ids = well.kind === 'negative' ? design.negative : design.construct;
        if (ids && ids.length) {
          const dose = well.kind === 'negative' ? (design.doses.length ? design.doses[design.doses.length - 1] : 0) : well.dose;
          const o = optionsFor(design, dose, base);
          o.mutations = wobble(ids, next, noise);
          const run = runner(ids, o);
          runs += 1;
          signal = (run.final && run.final[name]) || 0;
          if (opts.keepSeries && run.series && run.series[name]) {
            series = run.series[name].slice();
            time = run.time.slice();
          }
        }
        signal += READER.autoCell;
      }
      /* What the instrument itself adds: a dark count that wanders, and a gain error
         that grows with the signal. */
      const dark = READER.dark + READER.darkScatter * gauss(next);
      const value = Math.max(0, (signal + dark) * (1 + READER.gainScatter * gauss(next)));
      readings.push(Object.assign({}, well, { value: value, series: series, time: time }));
    }

    return { design: design, wells: readings, runs: runs, reporter: name, seed: opts.seed === undefined ? 11 : opts.seed };
  }

  /* ------------------------------------------------------------ the numbers */

  function mean(values) {
    if (!values.length) return 0;
    let total = 0;
    for (const v of values) total += v;
    return total / values.length;
  }

  /* Sample standard deviation: n-1, because these are repeats of a measurement and
     not the whole population. With one well it is undefined, and says so. */
  function sd(values) {
    if (values.length < 2) return null;
    const m = mean(values);
    let total = 0;
    for (const v of values) total += (v - m) * (v - m);
    return Math.sqrt(total / (values.length - 1));
  }

  /*
   * A plate turned into points: the blank taken off every well, the controls kept
   * apart, and each dose reduced to a mean, a spread and an error on the mean.
   */
  function summarise(reading) {
    const blanks = reading.wells.filter(function (w) { return w.kind === 'blank'; }).map(function (w) { return w.value; });
    const negatives = reading.wells.filter(function (w) { return w.kind === 'negative'; }).map(function (w) { return w.value; });
    const blank = blanks.length ? mean(blanks) : 0;
    /*
     * What is taken off every sample well. The blank is the instrument: medium with
     * nothing in it. The negative control is the cells themselves, which glow a little
     * whatever you put in them, and taking that off as well is the difference between
     * measuring a circuit and measuring a flask. A plate with no negative on it cannot
     * have it taken off, which is exactly why the reading from such a plate is wrong in
     * a way no amount of repeats will fix.
     */
    const auto = negatives.length ? Math.max(0, mean(negatives) - blank) : 0;
    const base = blank + auto;
    const byDose = new Map();
    for (const well of reading.wells) {
      if (well.kind !== 'sample') continue;
      if (!byDose.has(well.dose)) byDose.set(well.dose, []);
      byDose.get(well.dose).push(well.value - base);
    }
    const points = [];
    for (const dose of Array.from(byDose.keys()).sort(function (a, b) { return a - b; })) {
      const values = byDose.get(dose);
      const s = sd(values);
      points.push({
        dose: dose, n: values.length, mean: mean(values), sd: s,
        sem: s === null ? null : s / Math.sqrt(values.length), values: values.slice(),
      });
    }
    return {
      points: points,
      blank: blank,
      blankN: blanks.length,
      /* The cells' own light, already taken off the points above, reported so that the
         figure can draw the line it was taken off at. */
      negative: negatives.length ? auto : null,
      base: base,
      negativeN: negatives.length,
      reporter: reading.reporter,
    };
  }

  /* ----------------------------------------------------------------- the fit */

  /*
   * The four-parameter logistic, which is the curve a dose-response is fitted to
   * everywhere this is done for real:
   *
   *   y = bottom + (top - bottom) / (1 + (K / x)^h)
   *
   * K is the dose giving half of the way from bottom to top; h is how steeply it turns
   * (the Hill coefficient, 1 for one molecule binding, higher when several must bind
   * together). Fitted by walking a grid of K and h and solving bottom and top exactly
   * at each, which is quick, cannot wander off, and is good to a few percent — enough
   * to read a number off a plate, which is all it is for.
   */
  function hill(x, K, h) {
    if (x <= 0) return 0;
    return 1 / (1 + Math.pow(K / x, h));
  }

  function fit(points) {
    const usable = (points || []).filter(function (p) { return p.dose > 0 && isFinite(p.mean); });
    const zero = (points || []).find(function (p) { return p.dose === 0; });
    if (usable.length < 3) return null;

    const doses = usable.map(function (p) { return p.dose; });
    const lo = Math.min.apply(null, doses);
    const hi = Math.max.apply(null, doses);
    /* The points to fit, with the zero dose in as a dose a decade below the lowest, so
       that "nothing added" pins the bottom without asking for log(0). */
    const fitting = usable.slice();
    if (zero) fitting.push({ dose: lo / 10, mean: zero.mean, n: zero.n });

    let best = null;
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const K = Math.exp(Math.log(lo / 4) + (i / steps) * Math.log((hi * 4) / (lo / 4)));
      for (const h of [0.6, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4]) {
        /* With K and h fixed the curve is linear in bottom and top, so the two that fit
           best are the straight least-squares answer rather than another search. */
        let sf = 0, sff = 0, sy = 0, sfy = 0, nn = 0;
        for (const p of fitting) {
          const f = hill(p.dose, K, h);
          sf += f; sff += f * f; sy += p.mean; sfy += f * p.mean; nn += 1;
        }
        const det = nn * sff - sf * sf;
        if (Math.abs(det) < 1e-12) continue;
        const span = (nn * sfy - sf * sy) / det;
        const bottom = (sy - span * sf) / nn;
        let error = 0;
        for (const p of fitting) {
          const y = bottom + span * hill(p.dose, K, h);
          error += (y - p.mean) * (y - p.mean);
        }
        if (!best || error < best.error) {
          best = { K: K, h: h, bottom: bottom, top: bottom + span, error: error };
        }
      }
    }
    if (!best) return null;

    /* How much of the scatter in the points the curve accounts for. A flat part gives a
       poor one, which is the honest reading: there is no curve to fit. */
    const m = mean(fitting.map(function (p) { return p.mean; }));
    let total = 0;
    for (const p of fitting) total += (p.mean - m) * (p.mean - m);
    const r2 = total > 0 ? Math.max(0, 1 - best.error / total) : 0;
    const bottom = best.bottom;
    const top = best.top;
    /*
     * Fold change from the points themselves — the brightest dose over nothing added —
     * rather than from the fitted asymptotes. A fit's bottom is a small number inferred
     * from the flat end of a curve, and dividing by a small inferred number turns a few
     * AU of background into a tenfold disagreement. The brightest well over the dark
     * well is what a paper reports, and it is a measurement rather than a guess.
     */
    const brightest = Math.max.apply(null, usable.map(function (p) { return p.mean; }));
    const dark = zero ? zero.mean : bottom;
    const fold = dark > 1 ? brightest / dark : null;

    return {
      ec50: best.K, hill: best.h, bottom: bottom, top: top, fold: fold, r2: r2,
      at: function (x) { return bottom + (top - bottom) * hill(x, best.K, best.h); },
      /* Whether the plate actually turned: a fit through points that never moved is a
         number with nothing behind it. */
      turned: top - bottom > Math.max(40, 0.25 * Math.abs(bottom)) && r2 > 0.6,
    };
  }

  /* --------------------------------------------------------- single cells */

  /*
   * The plate gives averages. A flask whose average is right can still be half dark
   * cells and half very bright ones, and the only way to see that is one cell at a
   * time, which is what a cytometer does: tens of thousands of cells, each measured on
   * its own, drawn as how many cells sat at each brightness.
   */
  function histogram(values, options) {
    const opts = options || {};
    const list = (values || []).filter(function (v) { return isFinite(v); }).slice().sort(function (a, b) { return a - b; });
    if (!list.length) return null;
    const bins = Math.max(4, Math.round(opts.bins || 16));
    /* On a log scale, because brightness spans decades and that is how a cytometer
       plots it. Everything dark falls in the first bin rather than off the end. */
    const floor = Math.max(1, opts.floor || 1);
    const lo = Math.log10(Math.max(floor, list[0]));
    const hi = Math.log10(Math.max(floor * 10, list[list.length - 1]));
    const span = Math.max(hi - lo, 0.3);
    const out = [];
    for (let i = 0; i < bins; i++) {
      out.push({ from: Math.pow(10, lo + (span * i) / bins), to: Math.pow(10, lo + (span * (i + 1)) / bins), count: 0 });
    }
    for (const v of list) {
      const at = Math.min(bins - 1, Math.max(0, Math.floor(((Math.log10(Math.max(floor, v)) - lo) / span) * bins)));
      out[at].count += 1;
    }
    const m = mean(list);
    const s = sd(list);
    const median = list[Math.floor(list.length / 2)];
    /*
     * Two humps, or one. Found by looking for a dip between two peaks in the counts:
     * crude, and enough to tell a flask that is of one mind from one that is not.
     */
    let peaks = 0;
    let dip = false;
    let rising = true;
    let last = out[0].count;
    let peakAt = 0;
    for (let i = 1; i < out.length; i++) {
      const c = out[i].count;
      if (rising && c < last) { peaks += 1; peakAt = i - 1; rising = false; }
      if (!rising && c > last && out[peakAt].count > 0 && last < out[peakAt].count * 0.4) { dip = true; rising = true; }
      last = c;
    }
    return {
      bins: out, n: list.length, mean: m, sd: s, median: median,
      cv: s !== null && m > 0 ? s / m : null,
      lowest: list[0], highest: list[list.length - 1],
      twoHumped: dip && peaks >= 1,
    };
  }

  /*
   * A time course: the same well read again and again. The engine already runs in
   * minutes, so this reads one run at the times asked for, with the reader's scatter on
   * each reading, which is why a time course is a line of points and not a smooth line.
   */
  function timeCourse(run, name, options) {
    const opts = options || {};
    const every = Math.max(1, Math.round(opts.every || 20));
    const next = rng(opts.seed === undefined ? 5 : opts.seed);
    const line = run && run.series && run.series[name];
    if (!line || !run.time) return null;
    const points = [];
    for (let i = 0; i < run.time.length; i++) {
      const t = run.time[i];
      if (i !== 0 && Math.abs(t % every) > 1e-9) continue;
      const dark = READER.dark + READER.darkScatter * gauss(next);
      points.push({
        t: t,
        value: Math.max(0, (line[i] + READER.autoCell + dark) * (1 + READER.gainScatter * gauss(next))),
      });
    }
    return { points: points, reporter: name, every: every };
  }

  /* ------------------------------------------------------------- the report */

  /*
   * How close a reported number is to the truth, on a scale where a factor of two out
   * is poor and a tenth out is right. Doses are judged on a log scale because that is
   * how they are spaced and how they are thought about: being out by 0.1 mM means
   * nothing without knowing whether the answer was 0.2 or 20.
   */
  function closeTo(reported, truth, options) {
    const opts = options || {};
    if (!(truth > 0) || !(reported > 0)) return { closeness: 0, factor: null };
    const factor = reported > truth ? reported / truth : truth / reported;
    const tolerated = opts.factor || 2;
    const closeness = Math.max(0, 1 - Math.log(factor) / Math.log(tolerated * tolerated));
    return { closeness: Math.min(1, closeness), factor: factor };
  }

  return {
    ROWS: ROWS, COLS: COLS, WELLS: WELLS, ROW_NAMES: ROW_NAMES,
    READER: READER,
    LEAST_DOSES: LEAST_DOSES, LEAST_REPLICATES: LEAST_REPLICATES,
    dialOf: dialOf,
    reporterOf: reporterOf,
    negativeOf: negativeOf,
    plan: plan,
    optionsFor: optionsFor,
    read: read,
    mean: mean,
    sd: sd,
    summarise: summarise,
    fit: fit,
    histogram: histogram,
    timeCourse: timeCourse,
    closeTo: closeTo,
  };
});
