/*
 * Splice: the assay bench — one question, one variable, a plate of wells.
 *
 * A circuit that lights up is a result. A circuit you have *characterised* is a
 * measurement: you pick one thing to vary, hold everything else still, run the same
 * construct in a row of wells, repeat each well, and read a curve off the plate.
 *
 * This file is pure. It never runs the model and never touches the page. It lays out
 * the plate (which wells, which dose, which replicate), gathers the readings handed
 * back to it, and fits the curve a dose-response deserves: a Hill curve, which gives
 * the half-way dose (EC50) and how sharp the switch is (the Hill coefficient n).
 *
 * Fitting is a grid search, not calculus: for each candidate EC50 and n the floor and
 * ceiling fall out of a two-term least squares in closed form, so there is nothing to
 * converge and nothing to diverge. A few thousand candidates is a blink, and the same
 * plate always fits the same way, which a game needs more than it needs elegance.
 */
(function (factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (typeof globalThis === 'object') {
    globalThis.Splice = globalThis.Splice || {};
    globalThis.Splice.assay = api;
  }
})(function () {
  'use strict';

  /* A plate is eight wells across. Replicates eat into that, so three doses by three
     repeats fills it exactly, and the UI never offers a sweep that will not fit. */
  const WELLS = 24;
  const MAX_DOSES = 8;
  const MAX_REPLICATES = 4;

  /*
   * What a sweep can vary. Each says how it reaches the model (`as`) and how its
   * values are spaced: a dose covers orders of magnitude, so it is spaced in logs
   * from a tenth of the top value, with a zero well in front of it as the no-dose
   * control. Temperature and copy number are spaced evenly, because both only span a
   * handful of steps and neither has a meaningful zero.
   */
  const VARIABLES = Object.freeze({
    dose: Object.freeze({
      id: 'dose', as: 'chemical', spacing: 'log', zero: true,
      label: 'Inducer dose', fit: 'hill',
    }),
    temperature: Object.freeze({
      id: 'temperature', as: 'environment', spacing: 'linear', zero: false,
      label: 'Temperature', unit: '°C', from: 28, to: 44, fit: 'peak',
    }),
    copies: Object.freeze({
      id: 'copies', as: 'option', spacing: 'linear', zero: false,
      label: 'Copy number', unit: 'x', from: 1, to: 8, fit: 'line',
    }),
  });

  function variable(id) {
    return VARIABLES[id] || null;
  }

  function round(value, places) {
    const f = Math.pow(10, places === undefined ? 2 : places);
    return Math.round(value * f) / f;
  }

  /*
   * The doses a sweep runs at. A log sweep walks from a hundredth of the top dose to
   * the top dose, with a zero well in front: the zero is not decoration, it is the
   * floor every other well is read against.
   */
  function doses(spec) {
    const kind = variable(spec && spec.variable);
    if (!kind) return [];
    const points = Math.max(2, Math.min(MAX_DOSES, Math.round(spec.points || 5)));
    const top = typeof spec.to === 'number' ? spec.to : kind.to;
    const from = typeof spec.from === 'number' ? spec.from : kind.from;
    if (kind.spacing === 'log') {
      const high = top > 0 ? top : 1;
      const low = typeof from === 'number' && from > 0 ? from : high / 100;
      const out = kind.zero ? [0] : [];
      const steps = points - out.length;
      for (let i = 0; i < steps; i++) {
        const f = steps === 1 ? 1 : i / (steps - 1);
        out.push(round(low * Math.pow(high / low, f), 4));
      }
      return out;
    }
    const out = [];
    for (let i = 0; i < points; i++) {
      const f = points === 1 ? 0 : i / (points - 1);
      out.push(round(from + (top - from) * f, 3));
    }
    return out;
  }

  /*
   * The plate itself: one well per dose per replicate, in reading order, each carrying
   * the dose it holds and which repeat it is. Replicates are not a formality here —
   * the model wobbles every block of a cell separately (engine.spread), so repeats of
   * one dose land apart, and the spread is what says whether two doses really differ.
   */
  function plan(spec) {
    const kind = variable(spec && spec.variable);
    if (!kind) return { wells: [], doses: [], replicates: 0, variable: null };
    const values = doses(spec);
    const replicates = Math.max(1, Math.min(MAX_REPLICATES, Math.round(spec.replicates || 3)));
    const wells = [];
    for (let r = 0; r < replicates; r++) {
      for (let d = 0; d < values.length; d++) {
        if (wells.length >= WELLS) break;
        wells.push({
          index: wells.length, dose: values[d], at: d, replicate: r,
          control: values[d] === 0 ? 'blank' : null,
        });
      }
    }
    return {
      wells: wells, doses: values, replicates: replicates, variable: kind.id,
      as: kind.as, chemical: spec.chemical || null, fit: kind.fit,
    };
  }

  /*
   * Does the plate carry the controls the question needs? A dose-response with no
   * zero-dose well has no floor to measure from, and one repeat per dose has no
   * spread, so nothing it shows can be told apart from the wobble. Both are reported
   * rather than refused: a player is allowed to run a bad plate and see why it is one.
   */
  function controls(sheet) {
    const values = (sheet && sheet.doses) || [];
    const notes = [];
    const hasBlank = values.indexOf(0) !== -1;
    if (sheet && sheet.fit === 'hill' && !hasBlank) notes.push('no-blank');
    if (sheet && sheet.replicates < 2) notes.push('no-replicates');
    if (values.length < 4 && sheet && sheet.fit === 'hill') notes.push('few-doses');
    return { ok: notes.length === 0, notes: notes, blank: hasBlank };
  }

  /*
   * Fold the wells' readings down to one point per dose: the mean, the spread about
   * it, and the standard error, which is the bar a plot should draw. Readings come in
   * as numbers in well order, so a plate that failed to run halfway through still
   * reports the doses it got through.
   */
  function summarise(sheet, readings) {
    const byDose = new Map();
    const wells = (sheet && sheet.wells) || [];
    for (let i = 0; i < wells.length; i++) {
      const value = readings[i];
      if (typeof value !== 'number' || !isFinite(value)) continue;
      const key = wells[i].dose;
      if (!byDose.has(key)) byDose.set(key, []);
      byDose.get(key).push(value);
    }
    const points = [];
    for (const dose of (sheet && sheet.doses) || []) {
      const list = byDose.get(dose);
      if (!list || !list.length) continue;
      const n = list.length;
      const mean = list.reduce(function (a, b) { return a + b; }, 0) / n;
      let ss = 0;
      for (const v of list) ss += (v - mean) * (v - mean);
      const sd = n > 1 ? Math.sqrt(ss / (n - 1)) : 0;
      points.push({
        dose: dose, mean: round(mean, 1), sd: round(sd, 1),
        sem: round(n > 1 ? sd / Math.sqrt(n) : 0, 1), n: n, values: list.slice(),
      });
    }
    return points;
  }

  /* The floor and ceiling that best fit these doses, given a curve shape. Two unknowns
     against the readings: ordinary least squares, solved rather than searched. */
  function levels(points, shape) {
    let sx = 0, sxx = 0, sy = 0, sxy = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const x = shape[i];
      const y = points[i].mean;
      sx += x; sxx += x * x; sy += y; sxy += x * y;
    }
    const det = n * sxx - sx * sx;
    if (Math.abs(det) < 1e-12) return { bottom: sy / n, rise: 0 };
    const rise = (n * sxy - sx * sy) / det;
    const bottom = (sy - rise * sx) / n;
    return { bottom: bottom, rise: rise };
  }

  function residual(points, shape, bottom, rise) {
    let ss = 0;
    for (let i = 0; i < points.length; i++) {
      const want = bottom + rise * shape[i];
      ss += (points[i].mean - want) * (points[i].mean - want);
    }
    return ss;
  }

  function spreadOf(points) {
    const mean = points.reduce(function (a, p) { return a + p.mean; }, 0) / points.length;
    let ss = 0;
    for (const p of points) ss += (p.mean - mean) * (p.mean - mean);
    return ss;
  }

  /*
   * The Hill fit. y = bottom + (top - bottom) * x^n / (EC50^n + x^n): the curve a
   * switch actually follows, where EC50 is the dose that gets you half way up and n
   * says how sharply it turns. EC50 is searched across the doses run (and a decade
   * either side, so a curve that has not turned yet still reports where it would),
   * and n across the range real circuits live in. Below 0.5 a switch is a slope and
   * above 5 it is a cliff; neither is worth fitting past.
   */
  function hill(points) {
    const usable = (points || []).filter(function (p) { return p.dose > 0; });
    if (usable.length < 3) return { ok: false, why: 'too-few' };
    const low = Math.min.apply(null, usable.map(function (p) { return p.dose; }));
    const high = Math.max.apply(null, usable.map(function (p) { return p.dose; }));
    const all = points.slice();
    const total = spreadOf(all);
    let best = null;
    const STEPS = 48;
    for (let i = 0; i <= STEPS; i++) {
      const ec50 = (low / 10) * Math.pow((high * 10) / (low / 10), i / STEPS);
      for (let j = 0; j <= 18; j++) {
        const n = 0.5 + (j / 18) * 4.5;
        const shape = all.map(function (p) {
          if (p.dose <= 0) return 0;
          const r = Math.pow(p.dose, n);
          return r / (Math.pow(ec50, n) + r);
        });
        const fit = levels(all, shape);
        if (fit.rise < 0) continue;      /* a dose-response goes up, or it is not one */
        const ss = residual(all, shape, fit.bottom, fit.rise);
        if (!best || ss < best.ss) {
          best = { ss: ss, ec50: ec50, n: n, bottom: fit.bottom, top: fit.bottom + fit.rise };
        }
      }
    }
    if (!best) return { ok: false, why: 'falls' };
    const r2 = total > 0 ? 1 - best.ss / total : 0;
    /*
     * A fit whose EC50 sits outside the doses run is an extrapolation, not a
     * measurement. It is still reported, flagged, because "your plate stops before the
     * switch turns" is the most useful thing a bad plate can tell you.
     */
    const inside = best.ec50 >= low && best.ec50 <= high;
    return {
      ok: r2 >= 0.8 && best.top > best.bottom,
      ec50: round(best.ec50, 4), n: round(best.n, 2),
      bottom: round(best.bottom, 1), top: round(best.top, 1),
      fold: best.bottom > 1 ? round(best.top / best.bottom, 1) : null,
      r2: round(r2, 3), inside: inside, kind: 'hill',
    };
  }

  /*
   * A sweep that is not a switch. Temperature has an optimum rather than a threshold,
   * so what it wants is the peak and how much the cell gives up either side of it;
   * copy number is read as a straight line, so what it wants is the slope and whether
   * the line bends (the tell that the load has started to bite).
   */
  function peak(points) {
    if (!points || points.length < 3) return { ok: false, why: 'too-few', kind: 'peak' };
    let bestAt = points[0];
    for (const p of points) if (p.mean > bestAt.mean) bestAt = p;
    const lowest = points.reduce(function (a, p) { return p.mean < a.mean ? p : a; }, points[0]);
    return {
      ok: true, kind: 'peak', at: bestAt.dose, level: bestAt.mean,
      worst: lowest.dose, worstLevel: lowest.mean,
      edge: bestAt.dose === points[0].dose || bestAt.dose === points[points.length - 1].dose,
      drop: bestAt.mean > 0 ? round(1 - lowest.mean / bestAt.mean, 3) : 0,
    };
  }

  function line(points) {
    if (!points || points.length < 3) return { ok: false, why: 'too-few', kind: 'line' };
    const shape = points.map(function (p) { return p.dose; });
    const fit = levels(points, shape);
    const total = spreadOf(points);
    const r2 = total > 0 ? 1 - residual(points, shape, fit.bottom, fit.rise) / total : 0;
    /* Does it bend? Compare the step the first half takes with the step the second
       half takes: a circuit paying for itself flattens as the copies pile up. */
    const half = Math.floor(points.length / 2);
    const firstRise = (points[half].mean - points[0].mean) / Math.max(1e-9, points[half].dose - points[0].dose);
    const last = points[points.length - 1];
    const lateRise = (last.mean - points[half].mean) / Math.max(1e-9, last.dose - points[half].dose);
    return {
      ok: r2 >= 0.8, kind: 'line', slope: round(fit.rise, 2), intercept: round(fit.bottom, 1),
      r2: round(r2, 3), bends: lateRise < firstRise * 0.7, firstRise: round(firstRise, 2),
      lateRise: round(lateRise, 2),
    };
  }


  /* A small repeatable generator, so a plate run twice reads twice the same. */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(next) {
    const u = Math.max(next(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  }

  /*
   * The wobble between repeats of one dose. Two wells holding the same cells do not
   * read the same: every promoter, landing pad and gene in a given cell sits a little
   * stronger or weaker than the textbook one. `kinds` is the type of each block in
   * order, and the result is one mutation map per repeat, ready for engine.simulate.
   * The first repeat is the textbook cell, with no wobble, so a plate always has one
   * well that matches what the bench itself shows.
   */
  function wobble(kinds, config) {
    const cfg = config || {};
    const count = Math.max(1, Math.round(cfg.count || 3));
    const noise = typeof cfg.noise === 'number' ? cfg.noise : 0.2;
    const next = rng(cfg.seed === undefined ? 1 : cfg.seed);
    const out = [];
    for (let r = 0; r < count; r++) {
      const map = Object.create(null);
      for (let i = 0; i < (kinds || []).length; i++) {
        const kind = kinds[i];
        if (kind !== 'promoter' && kind !== 'rbs' && kind !== 'cds') continue;
        map[i] = r === 0 ? 1 : Math.exp(noise * gauss(next));
      }
      out.push(map);
    }
    return out;
  }

  /* Fit whatever this plate was sweeping. */
  function fit(sheet, points) {
    const kind = (sheet && sheet.fit) || 'hill';
    if (kind === 'peak') return peak(points);
    if (kind === 'line') return line(points);
    return hill(points);
  }

  /*
   * One line for the plate, which is what the bench shows before anything else. Twelve
   * words is the house limit (docs/rules.md rule 10), so these say the number and stop.
   */
  function describe(result, unit) {
    const u = unit ? ' ' + unit : '';
    if (!result) return 'Nothing to read yet.';
    if (result.kind === 'hill') {
      if (!result.ok && result.why === 'too-few') return 'Too few doses to fit a curve.';
      if (!result.inside) return 'Half-way dose is past your highest well.';
      if (!result.ok) return 'The wells do not sit on a curve.';
      return 'Half on at ' + result.ec50 + u + ', steepness ' + result.n + '.';
    }
    if (result.kind === 'peak') {
      if (!result.ok) return 'Too few wells to find a best setting.';
      if (result.edge) return 'Still climbing at ' + result.at + u + '; no peak inside.';
      return 'Brightest at ' + result.at + u + '.';
    }
    if (result.kind === 'line') {
      if (result.bends) return 'It rises, then flattens: the load is biting.';
      if (!result.ok) return 'The wells do not sit on a line.';
      return 'Each step adds about ' + result.slope + ' AU.';
    }
    return 'Nothing to read yet.';
  }

  /*
   * Can two doses be told apart? Welch's t on the two wells' repeats, reported as the
   * plain thing a bench cares about: whether the gap is bigger than the wobble. With
   * one repeat each there is no wobble to compare against, and it says so.
   */
  function differ(a, b) {
    if (!a || !b) return { told: false, why: 'missing' };
    if (a.n < 2 || b.n < 2) return { told: false, why: 'no-replicates' };
    const se = Math.sqrt((a.sd * a.sd) / a.n + (b.sd * b.sd) / b.n);
    if (se <= 0) return { told: a.mean !== b.mean, t: null, why: null };
    const t = Math.abs(a.mean - b.mean) / se;
    return { told: t >= 2, t: round(t, 2), why: null };
  }

  return {
    WELLS: WELLS, MAX_DOSES: MAX_DOSES, MAX_REPLICATES: MAX_REPLICATES,
    VARIABLES: VARIABLES, variable: variable,
    doses: doses, plan: plan, controls: controls, summarise: summarise,
    hill: hill, peak: peak, line: line, fit: fit, describe: describe, differ: differ,
    wobble: wobble,
  };
});
