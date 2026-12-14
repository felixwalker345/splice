/*
 * Splice: the shape of a run, and how close it is to the shape you wanted.
 *
 * Everything else on the bench judges a run by where it ended up: how bright, how
 * cheap, how plainly it smells. A cell does more than that. It rises, it holds, it
 * falls, it flashes once and goes dark, and when it does those things matters as much
 * as how brightly. Real work calls that the dynamics of a circuit, and real circuits
 * are designed for it: a pulse generator is not a brighter lamp, it is a lamp with a
 * repressor built behind it (Basu et al., PNAS 2004, "Spatiotemporal control of gene
 * expression with pulse-generating networks"; the motif is Alon's incoherent
 * feed-forward loop).
 *
 * So: draw the curve you want, build something whose light follows it. This file turns
 * a run into a curve, holds the shapes worth asking for, and scores one against the
 * other. The score is on SHAPE, not on brightness: both curves are scaled to their own
 * peak first, so a dim cell that does the right thing beats a bright one that sits
 * still. A floor on the peak keeps a dark dish from matching everything by being flat.
 *
 * Plain data and pure functions. No window, no document, no clock, no random: a test
 * asserts it, as js/engine.js does.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(parts);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.trace = api;
  }
})(function (parts) {
  'use strict';

  /* How many points a curve is kept as. Enough to tell a pulse from a ramp, few
     enough that a finger can draw one. */
  const POINTS = 25;

  /* A curve has to reach this fraction of the way to a match to count as the shape. */
  const MATCH = 0.85;

  /* --------------------------------------------------------- a run as a curve */

  /* The proteins of one colour, with how brightly each one shines. */
  function reportersOf(colour) {
    return parts.PARTS.filter(function (p) {
      return p.type === 'cds' && p.reporter && p.colour === colour && p.protein;
    });
  }

  /*
   * What one colour did, minute by minute: every reporter of that colour added up,
   * each weighted by how bright it is, the same sum the meter reads at the end.
   */
  function lightSeries(run, colour) {
    if (!run || !run.series) return [];
    let out = null;
    for (const p of reportersOf(colour)) {
      const line = run.series[p.protein];
      if (!line) continue;
      const b = p.brightness === undefined ? 1 : p.brightness;
      if (!out) out = line.map(function (v) { return v * b; });
      else for (let i = 0; i < out.length; i++) out[i] += line[i] * b;
    }
    return out || [];
  }

  /* Read a line of samples at a fraction of the way through, between its points. */
  function at(values, fraction) {
    if (!values.length) return 0;
    const x = Math.min(1, Math.max(0, fraction)) * (values.length - 1);
    const i = Math.floor(x);
    const j = Math.min(values.length - 1, i + 1);
    return values[i] + (values[j] - values[i]) * (x - i);
  }

  /* Any line of numbers, resampled to POINTS evenly spaced points. */
  function resample(values, n) {
    const count = n || POINTS;
    const out = [];
    for (let i = 0; i < count; i++) out.push(at(values, count === 1 ? 0 : i / (count - 1)));
    return out;
  }

  /* Scale a curve to its own peak, so what is left is only its shape. */
  function normalise(values) {
    const peak = values.reduce(function (a, b) { return b > a ? b : a; }, 0);
    if (!(peak > 0)) return { peak: 0, points: values.map(function () { return 0; }) };
    return { peak: peak, points: values.map(function (v) { return v / peak; }) };
  }

  /* The shape of one colour in a run: its peak in AU, and the curve of it. */
  function curveOf(run, colour, n) {
    return normalise(resample(lightSeries(run, colour || 'green'), n));
  }

  /* ----------------------------------------------------------- what to aim at */

  /*
   * The shapes worth asking for, each one a thing a real circuit is built to do. Kept
   * as plain points so the sketchpad can hand a hand-drawn curve to the same scorer.
   */
  function shape(fn, n) {
    const count = n || POINTS;
    const out = [];
    for (let i = 0; i < count; i++) out.push(Math.max(0, Math.min(1, fn(i / (count - 1)))));
    return Object.freeze(normalise(out).points);
  }

  const SHAPES = Object.freeze({
    /* Up fast, then dark again while nothing outside has changed: a pulse. */
    pulse: shape(function (x) {
      return x <= 0.09 ? x / 0.09 : Math.exp(-(x - 0.09) * 8);
    }),
    /* Nothing for a long while, then it takes off and stays up: autoinduction. */
    'slow-burn': shape(function (x) {
      return 1 / (1 + Math.exp(-(x - 0.66) * 11));
    }),
    /* Up, held, and then gone within minutes of the wash: a short-lived protein. */
    'quick-fade': shape(function (x) {
      if (x < 0.06) return x / 0.06;
      if (x < 0.5) return 1;
      return Math.exp(-(x - 0.5) * 22);
    }),
  });

  function shapeNamed(name) {
    return SHAPES[name] || null;
  }

  /* ------------------------------------------------------------ the scoring */

  /*
   * How alike two shapes are, as a fraction. Point by point, because when a thing
   * happens is the whole question: a pulse an hour late is not a pulse.
   */
  function closeness(actual, target) {
    const n = Math.min(actual.length, target.length);
    if (!n) return 0;
    /* A line that never moves has no shape, so it is like nothing: a dark dish must
       not score well against every curve by sitting still. */
    if (flat(actual) || flat(target)) return 0;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const a = at(actual, i / (n - 1));
      const b = at(target, i / (n - 1));
      sum += Math.abs(a - b);
    }
    return Math.max(0, 1 - sum / n);
  }

  /* Whether a curve moves at all. */
  function flat(points) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of points) { if (v < lo) lo = v; if (v > hi) hi = v; }
    return !(hi - lo > 0.05);
  }

  /*
   * Score a run against a wanted shape.
   *   minPeak  how bright it has to get before the shape counts at all
   */
  function compare(run, target, options) {
    const opts = options || {};
    const want = typeof target === 'string' ? shapeNamed(target) : target;
    const colour = opts.colour || 'green';
    const curve = curveOf(run, colour, (want && want.length) || POINTS);
    const minPeak = opts.minPeak === undefined ? 100 : opts.minPeak;
    const bright = curve.peak >= minPeak;
    const score = want ? closeness(curve.points, want) : 0;
    return {
      colour: colour,
      peak: curve.peak,
      points: curve.points,
      target: want || [],
      closeness: score,
      bright: bright,
      same: bright && score >= MATCH,
      note: want ? note(curve, want, bright, minPeak) : '',
    };
  }

  /* ------------------------------------------------------- what went wrong */

  function meanOf(points, from, to) {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < points.length; i++) {
      const x = i / (points.length - 1);
      if (x >= from && x <= to) { sum += points[i]; n++; }
    }
    return n ? sum / n : 0;
  }

  function peakAt(points) {
    let best = 0;
    for (let i = 1; i < points.length; i++) if (points[i] > points[best]) best = i;
    return points.length > 1 ? best / (points.length - 1) : 0;
  }

  /*
   * One short line saying how the run misses, in the player's words. Twelve words at
   * most, as every line on this bench is (docs/rules.md).
   */
  function note(curve, target, bright, minPeak) {
    if (!bright) return 'Too dim to read. Make it brighter, then shape it.';
    const points = curve.points;
    const score = closeness(points, target);
    if (score >= MATCH) return 'That is the shape.';
    const endWant = meanOf(target, 0.85, 1);
    const endGot = meanOf(points, 0.85, 1);
    if (endWant < 0.3 && endGot > 0.6) return 'It never comes down.';
    if (endWant > 0.6 && endGot < 0.3) return 'It does not stay up.';
    const startWant = meanOf(target, 0, 0.25);
    const startGot = meanOf(points, 0, 0.25);
    if (startWant < 0.3 && startGot > 0.6) return 'It starts too early. Hold it back.';
    if (startWant > 0.6 && startGot < 0.3) return 'It starts too late.';
    const want = peakAt(target);
    const got = peakAt(points);
    if (got > want + 0.15) return 'The high point comes too late.';
    if (got < want - 0.15) return 'The high point comes too early.';
    const midWant = meanOf(target, 0.3, 0.7);
    const midGot = meanOf(points, 0.3, 0.7);
    if (midGot > midWant + 0.2) return 'Too high through the middle.';
    if (midGot < midWant - 0.2) return 'Too low through the middle.';
    return 'Close. The curve is not quite the same.';
  }

  /* ------------------------------------------------- a curve you drew yourself */

  /* A flat line, which is what an empty sketchpad means. */
  function blank(n) {
    const count = n || POINTS;
    const out = [];
    for (let i = 0; i < count; i++) out.push(0);
    return out;
  }

  /*
   * A drawn curve, tidied: the right number of points, each 0 to 1, rounded to two
   * decimals so it stores small and reads plainly.
   */
  function sanitise(points, n) {
    const count = n || POINTS;
    const out = blank(count);
    if (!Array.isArray(points) || !points.length) return out;
    const clean = points.map(function (v) {
      const x = Number(v);
      return isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
    });
    for (let i = 0; i < count; i++) {
      out[i] = Math.round(at(clean, count === 1 ? 0 : i / (count - 1)) * 100) / 100;
    }
    return out;
  }

  /* Whether a drawn curve says anything at all. */
  function drawn(points) {
    return Array.isArray(points) && points.some(function (v) { return v > 0.02; });
  }

  return {
    POINTS, MATCH, SHAPES,
    lightSeries, resample, normalise, curveOf, shapeNamed, closeness, compare, note,
    sanitise, blank, drawn, at, peakAt, flat,
  };
});
