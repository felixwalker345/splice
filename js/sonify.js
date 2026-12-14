/*
 * Splice: hear a circuit as music.
 *
 * A run is a set of protein levels over four simulated hours. This file turns one
 * into a short tune that lasts as long as the run's animation, so the player can
 * hear what the cell did while they watch it:
 *
 *   - each glowing protein is a voice: green sings the tune, red harmonises under
 *     it, blue holds long pad notes, yellow and cyan sparkle as arpeggios;
 *   - its level is its pitch and loudness: dim is low and soft, bright is high and
 *     loud, and nothing at all is a rest;
 *   - the hidden machinery (blockers, helpers, enzymes) is the bass;
 *   - a protein that rises and falls again and again (an oscillator) becomes the
 *     beat, one kick for every peak;
 *   - when a different colour takes the lead (a toggle flipping, a wash, a
 *     recombinase), the key changes;
 *   - a straining cell (over its load limit) plays in a minor key;
 *   - cells that disagree (a noisy flask) play out of tune with each other.
 *
 * Everything lands on a pentatonic scale, so any circuit, however clumsy, sounds
 * like music rather than noise: mistakes are heard, never punished.
 *
 * Pure: no window, no document, no audio. js/audio.js plays what this writes, and
 * js/listen-ui.js decides when. Depends only on js/parts.js.
 */
(function (factory) {
  'use strict';
  const parts =
    typeof module === 'object' && module.exports
      ? require('./parts.js')
      : globalThis.Splice.parts;
  const api = factory(parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.sonify = api;
  }
})(function (parts) {
  'use strict';

  const STEPS = 32; /* eighth notes in one run's tune */
  const QUIET = 6; /* AU: below this a protein is a rest */
  const LOUD = 1500; /* AU: at this a protein is at the top of its range */
  const DEGREES = 11; /* scale steps a voice can climb, a little over two octaves */
  const SCALES = {
    major: [0, 2, 4, 7, 9],
    minor: [0, 3, 5, 7, 10],
  };
  const ROOTS = { major: 60, minor: 57 }; /* C major or its relative, A minor */
  const MODULATION = 5; /* a key change moves up a fourth */

  /* Which voice each glow colour gets, and where in the range it sits. */
  const VOICES = {
    green: { voice: 'lead', shift: 0, hold: 4 },
    red: { voice: 'harm', shift: -3, hold: 4 },
    blue: { voice: 'pad', shift: -5, hold: 8 },
    yellow: { voice: 'arp', shift: 2, hold: 1 },
    cyan: { voice: 'arp', shift: 4, hold: 1 },
  };
  const VOICE_WORD = { lead: 'sings', harm: 'harmonises', pad: 'hums', arp: 'sparkles' };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function cdsFor(protein) {
    return parts.PARTS.find(function (p) { return p.type === 'cds' && p.protein === protein; }) || null;
  }

  /* 0 at QUIET, 1 at LOUD, on a log scale: a tenfold rise is the same climb anywhere. */
  function loudness(level) {
    if (!(level > QUIET)) return 0;
    return clamp(Math.log(level / QUIET) / Math.log(LOUD / QUIET), 0, 1);
  }

  /* The level of a series over one eighth-note's stretch of the run: its average. */
  function sampled(series, steps) {
    const out = [];
    const n = series ? series.length : 0;
    for (let i = 0; i < steps; i++) {
      if (!n) { out.push(0); continue; }
      const a = Math.floor((i / steps) * n);
      const b = Math.max(a + 1, Math.floor(((i + 1) / steps) * n));
      let sum = 0;
      for (let j = a; j < b && j < n; j++) sum += series[j] || 0;
      out.push(sum / Math.max(1, Math.min(b, n) - a));
    }
    return out;
  }

  /* A scale degree (can be negative, or past one octave) to a MIDI note. */
  function midiOf(root, scale, degree) {
    const len = scale.length;
    const octave = Math.floor(degree / len);
    const within = ((degree % len) + len) % len;
    return root + 12 * octave + scale[within];
  }

  /*
   * The moments a protein swings up through the middle of its range, after the
   * opening rise. Two or more make it an oscillator, and each is a beat.
   */
  function swings(series, steps) {
    if (!series || series.length < 8) return [];
    let lo = Infinity;
    let hi = -Infinity;
    const from = Math.floor(series.length * 0.15);
    for (let i = from; i < series.length; i++) {
      lo = Math.min(lo, series[i]);
      hi = Math.max(hi, series[i]);
    }
    if (!(hi - lo > 0) || hi - lo < 0.3 * hi) return [];
    const mid = (hi + lo) / 2;
    const ups = [];
    for (let i = from + 1; i < series.length; i++) {
      if (series[i - 1] < mid && series[i] >= mid) ups.push(Math.min(steps - 1, Math.floor((i / series.length) * steps)));
    }
    return ups.length >= 2 ? ups : [];
  }

  /* How much a noisy flask's cells disagree: the mean spread of their glow, 0 to 1. */
  function disagreement(spread, reporters) {
    if (!spread || !spread.cells || spread.cells.length < 2 || !reporters.length) return 0;
    let total = 0;
    let counted = 0;
    for (const name of reporters) {
      const xs = spread.cells.map(function (c) { return (c.final && c.final[name]) || 0; });
      const mean = xs.reduce(function (a, b) { return a + b; }, 0) / xs.length;
      if (!(mean > QUIET)) continue;
      const sd = Math.sqrt(xs.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / xs.length);
      total += sd / mean;
      counted += 1;
    }
    return counted ? clamp(total / counted, 0, 1) : 0;
  }

  /*
   * The tune of one run.
   *
   *   result   an engine run (time, series, species, squeeze, spread)
   *   options  { seconds: how long the tune lasts (default 9), calm: no drums and
   *              softer notes, steps: eighth notes (default 32) }
   *
   * Returns { stepLen, steps, seconds, mode, keys: [{t, root}], notes: [{t, len,
   * voice, midi, vel, detune, who}], drums: [{t, kind, vel}], voices: [{protein,
   * colour, voice}], beat, modulations, detune, strained } - times in steps.
   */
  function score(result, options) {
    const o = options || {};
    const steps = o.steps || STEPS;
    const seconds = o.seconds > 0 ? o.seconds : 9;
    const calm = !!o.calm;
    const series = (result && result.series) || {};
    const species = (result && result.species) || Object.keys(series);
    const strained = !!(result && result.squeeze < 0.9);
    const mode = strained ? 'minor' : 'major';
    const scale = SCALES[mode];
    const baseRoot = ROOTS[mode];

    /* Who plays: every glowing protein, plus the machinery for the bass. */
    const voices = [];
    const machinery = [];
    const taken = Object.create(null);
    for (const name of species) {
      const cds = cdsFor(name);
      const spec = cds && cds.reporter ? VOICES[cds.colour] : null;
      if (spec) {
        const again = taken[spec.voice] || 0;
        taken[spec.voice] = again + 1;
        voices.push({ protein: name, colour: cds.colour, voice: spec.voice, shift: spec.shift - 5 * again, hold: spec.hold });
      } else {
        machinery.push(name);
      }
    }

    const lines = voices.map(function (v) { return sampled(series[v.protein], steps); });

    /* The key: changes whenever a different colour takes over the lead and keeps it. */
    const keys = [{ t: 0, root: baseRoot }];
    let leader = null;
    let held = 0;
    for (let t = 0; t < steps; t++) {
      let best = null;
      let bestLevel = 30;
      lines.forEach(function (line, i) {
        if (line[t] > bestLevel) { bestLevel = line[t]; best = voices[i].colour; }
      });
      if (best && leader && best !== leader && held >= 4 && keys.length < 3) {
        const last = keys[keys.length - 1].root;
        keys.push({ t: t, root: last === baseRoot ? baseRoot + MODULATION : baseRoot });
      }
      if (best === leader) held += 1;
      else if (best) { leader = best; held = 1; }
    }
    function rootAt(t) {
      let r = baseRoot;
      for (const k of keys) if (k.t <= t) r = k.root;
      return r;
    }

    /* Noise: cells that disagree play a little out of tune, alternately sharp and flat. */
    const spreadOf = disagreement(result && result.spread, voices.map(function (v) { return v.protein; }));
    const cents = Math.round(clamp(spreadOf * 120, 0, 45));

    const notes = [];
    const soft = calm ? 0.7 : 1;
    voices.forEach(function (v, i) {
      const line = lines[i];
      let t = 0;
      while (t < steps) {
        const loud = loudness(line[t]);
        if (!loud) { t += 1; continue; }
        const degree = Math.round(loud * (DEGREES - 1));
        if (v.voice === 'arp') {
          /* A broken chord: the note, then the one two steps above, and back. */
          const d = degree + v.shift + (t % 2 ? 2 : 0);
          notes.push({ t: t, len: 1, voice: v.voice, degree: degree, midi: midiOf(rootAt(t), scale, d), vel: (0.45 + 0.45 * loud) * soft, detune: cents * (t % 2 ? 1 : -1), who: v.protein });
          t += 1;
          continue;
        }
        /* Hold the note while the level stays on the same step, up to the voice's limit. */
        let len = 1;
        while (t + len < steps && len < v.hold && Math.round(loudness(line[t + len]) * (DEGREES - 1)) === degree &&
          loudness(line[t + len]) > 0 && rootAt(t + len) === rootAt(t)) len += 1;
        notes.push({ t: t, len: len, voice: v.voice, degree: degree, midi: midiOf(rootAt(t), scale, degree + v.shift), vel: (0.5 + 0.5 * loud) * soft, detune: cents * (t % 4 < 2 ? 1 : -1), who: v.protein });
        t += len;
      }
    });

    /* The bass: the machinery's hum, root and fifth on the beat when it is busy. */
    /* Blockers and helpers work in small numbers, so the bass reads them against their own peak. */
    const hum = machinery.map(function (name) { return sampled(series[name], steps); });
    const total = sampled(null, steps).map(function (_, t) {
      return hum.reduce(function (a, line) { return a + line[t]; }, 0);
    });
    const peak = Math.max.apply(null, total.concat([0]));
    const busy = total.map(function (v) { return peak > 0 ? v / peak : 0; });
    for (let t = 0; t < steps; t += machinery.length ? 2 : 8) {
      const amount = machinery.length ? busy[t] : 0.3;
      if (machinery.length && amount <= 0) continue;
      const fifth = machinery.length && amount > 0.5 && (t / 2) % 2 === 1;
      notes.push({ t: t, len: machinery.length ? 2 : 8, voice: 'bass', midi: rootAt(t) - 24 + (fifth ? 7 : 0), vel: (0.4 + 0.6 * amount) * soft, detune: 0, who: machinery[0] || null });
    }

    /* The beat: an oscillator's peaks are the kick, with a snare between and hats on top. */
    let beat = [];
    for (const name of species) {
      const ups = swings(series[name], steps);
      if (ups.length > beat.length) beat = ups;
    }
    const drums = [];
    if (beat.length && !calm) {
      /* One cycle is the average gap between peaks: kick on the peak, snare half a cycle on. */
      const cycle = (beat[beat.length - 1] - beat[0]) / (beat.length - 1);
      let first = beat[0];
      while (first - cycle >= steps * 0.15) first -= cycle;
      for (let c = first; c < steps; c += cycle) {
        drums.push({ t: Math.round(c), kind: 'kick', vel: 1 });
        const half = Math.round(c + cycle / 2);
        if (cycle >= 4 && half < steps) drums.push({ t: half, kind: 'snare', vel: 0.8 });
      }
      for (let t = Math.round(first); t < steps; t += 1) drums.push({ t: t, kind: 'hat', vel: t % 2 ? 0.4 : 0.7 });
    }

    notes.sort(function (a, b) { return a.t - b.t; });
    drums.sort(function (a, b) { return a.t - b.t; });
    return {
      steps: steps, seconds: seconds, stepLen: seconds / steps, mode: mode, strained: strained,
      keys: keys, notes: notes, drums: drums, beat: beat, modulations: keys.length - 1, detune: cents,
      voices: voices.map(function (v) { return { protein: v.protein, colour: v.colour, voice: v.voice }; }),
    };
  }

  /*
   * One short line saying what the tune is made of, twelve words at most. Empty
   * when nothing played.
   */
  function describe(s) {
    if (!s || (!s.voices.length && !s.notes.length)) return '';
    const bits = [];
    /* Name the voice that carries the most sound: the loudest, longest notes. */
    const weight = function (v) {
      return s.notes.reduce(function (a, n) { return a + (n.who === v.protein ? n.vel * n.len : 0); }, 0);
    };
    const sung = s.voices.filter(function (v) { return weight(v) > 0; }).sort(function (a, b) { return weight(b) - weight(a); });
    if (sung.length) {
      const v = sung[0];
      bits.push(cap(v.colour) + ' ' + VOICE_WORD[v.voice] + '.');
    } else {
      bits.push('Only the bass: nothing glows.');
    }
    if (s.beat.length) bits.push('A beat: it ticks.');
    if (s.modulations) bits.push('Key change: it flipped.');
    if (s.strained) bits.push('Minor key: strained.');
    if (s.detune >= 10) bits.push('Out of tune: cells disagree.');
    let line = '';
    for (const b of bits) {
      const next = line ? line + ' ' + b : b;
      if (next.split(/\s+/).length > 12) break;
      line = next;
    }
    return line;
  }

  /*
   * What a tune is, for comparing two: which colours sing, whether it keeps a beat,
   * whether it changes key, and each colour's line as its average pitch over eight
   * stretches (-1 where it rests). Pitch is in scale steps, so key does not matter.
   */
  const SEGMENTS = 8;
  function signature(s) {
    const contour = Object.create(null);
    for (const v of s.voices) {
      const line = [];
      for (let g = 0; g < SEGMENTS; g++) {
        const from = (g * s.steps) / SEGMENTS;
        const to = ((g + 1) * s.steps) / SEGMENTS;
        let sum = 0;
        let weight = 0;
        for (const n of s.notes) {
          if (n.who !== v.protein) continue;
          const overlap = Math.min(to, n.t + n.len) - Math.max(from, n.t);
          if (overlap <= 0) continue;
          sum += n.degree * overlap;
          weight += overlap;
        }
        line.push(weight >= (to - from) / 3 ? sum / weight : -1);
      }
      if (line.some(function (x) { return x >= 0; })) contour[v.colour] = line;
    }
    return { colours: Object.keys(contour).sort(), beat: s.beat.length > 0, keyChange: s.modulations > 0, contour: contour };
  }

  /*
   * How close one tune is to another, 0 to 1, and whether it is close enough to count
   * as the same tune: the same colours singing, the same beat and key change, and each
   * line within two scale steps of the other in nearly every stretch.
   */
  function compare(mine, target) {
    const a = signature(mine);
    const b = signature(target);
    let hits = 0;
    let total = 0;
    for (const colour of b.colours) {
      const want = b.contour[colour];
      const got = a.contour[colour] || [];
      for (let g = 0; g < SEGMENTS; g++) {
        total += 1;
        const x = got[g] === undefined ? -1 : got[g];
        if ((x < 0 && want[g] < 0) || (x >= 0 && want[g] >= 0 && Math.abs(x - want[g]) <= 2)) hits += 1;
      }
    }
    const lines = total ? hits / total : 0;
    const sameVoices = a.colours.join() === b.colours.join();
    const sameBeat = a.beat === b.beat;
    const sameKey = a.keyChange === b.keyChange;
    const closeness = (lines * 3 + (sameVoices ? 1 : 0) + (sameBeat ? 1 : 0) + (sameKey ? 1 : 0)) / 6;
    return { closeness: closeness, same: sameVoices && sameBeat && sameKey && lines >= 0.85 };
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  return {
    score: score, describe: describe, signature: signature, compare: compare, loudness: loudness, midiOf: midiOf, swings: swings,
    STEPS: STEPS, QUIET: QUIET, LOUD: LOUD, SCALES: SCALES, VOICES: VOICES,
  };
});
