/*
 * Splice: sound, and the mute toggle.
 *
 * Muted by default on the first load, and the choice is remembered when storage works.
 *
 * The sounds are square waves built in the browser rather than files on disk. The
 * Kenney CC0 sound packs named in the brief could not be downloaded in the environment
 * this was built in, and shipping an asset whose licence cannot be read is worse than
 * shipping none, so these stand in. Square waves suit the look anyway. See CREDITS.md.
 *
 * The background music is made the same way, not a track on disk, for the same
 * reasons. A small composer in this file writes whole songs, each with its own key,
 * tempo, sounds, and sections, so the music never settles into one loop. It is
 * original to this project, so it needs no licence and no download. It has its own
 * toggle, separate from the effects, and is off until asked for.
 *
 * Nothing here runs until the first click, because a browser will not start audio
 * before a gesture.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.audio = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.muted.v1';
  let muted = true;
  let ctx = null;

  /* Every sound: a list of [frequency in Hz, start in ms, length in ms, volume]. */
  const SOUNDS = {
    place: [[523, 0, 55, 0.18], [784, 40, 60, 0.14]],
    press: [[330, 0, 45, 0.12]],
    remove: [[392, 0, 50, 0.12], [262, 35, 70, 0.10]],
    error: [[220, 0, 90, 0.16], [165, 85, 150, 0.14]],
    success: [
      [523, 0, 90, 0.16],
      [659, 85, 90, 0.16],
      [784, 170, 90, 0.16],
      [1047, 255, 220, 0.18],
    ],
  };

  function read() {
    try {
      const stored = globalThis.localStorage.getItem(KEY);
      if (stored === 'false') return false;
      if (stored === 'true') return true;
    } catch (e) {
      /* Storage unavailable. Stay muted, which is the first load default anyway. */
    }
    return true;
  }

  function write(value) {
    try {
      globalThis.localStorage.setItem(KEY, value ? 'true' : 'false');
    } catch (e) {
      /* Nothing to do: the setting simply will not survive a reload. */
    }
  }

  function context() {
    if (ctx) return ctx;
    const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function init() {
    muted = read();
    musicEnabled = musicRead();
  }

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = !!value;
    write(muted);
    return muted;
  }

  function toggle() {
    return setMuted(!muted);
  }

  /* Play one named sound. Silent, and harmless, when muted or unsupported. */
  function play(name) {
    if (muted) return;
    const spec = SOUNDS[name];
    if (!spec) return;
    const audio = context();
    if (!audio) return;
    if (audio.state === 'suspended' && audio.resume) audio.resume();

    const now = audio.currentTime;
    for (const note of spec) {
      const freq = note[0];
      const start = now + note[1] / 1000;
      const length = note[2] / 1000;
      const level = note[3];

      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, start);

      /* Hard edges in sound as well as on screen: a flat level, then a quick fall. */
      gain.gain.setValueAtTime(0, start);
      gain.gain.setValueAtTime(level, start + 0.002);
      gain.gain.setValueAtTime(level, start + length * 0.7);
      gain.gain.linearRampToValueAtTime(0, start + length);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + length + 0.01);
    }
  }


  /* ------------------------------------------------------ background music

   Not a loop. A small composer writes a whole song at a time, then the player hands
   its notes to the clock a little ahead of time, and when the song ends the composer
   writes a different one.

   Each song picks its own key, mode, tempo, swing, and instrument sounds, then a form
   such as intro, verse, chorus, verse, chorus, bridge, chorus, outro. The verse, the
   chorus, and the bridge each get their own chord progression, melody, bass line,
   arpeggio, and drum groove. A section that comes back is varied: the second verse
   has a reworked melody and a different bass line, a later chorus picks up a busier
   groove, and the last chorus usually lifts a whole step. So a part repeats enough to
   be recognisable, and the whole thing never comes round the same way twice.

   The composer is pure: it takes a random source and returns plain data, which is how
   the tests can check it without a browser. Everything is built from the same kinds
   of simple waves as the effects, through one gentle low-pass, well under the effects
   in level. Off by default, remembered when storage works, and wholly independent of
   the effects mute. Original to this project. See CREDITS.md.
  */

  const MUSIC_KEY = 'splice.music.v1';
  const MUSIC_LEVEL = 0.9; /* master, well under the effects, and low-passed besides */
  const STEPS_PER_BAR = 16; /* sixteenth notes */

  /* ---------------------------------------------------------- composer */

  /* A small seeded random source, so a song can be reproduced in a test. */
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function pick(rng, list) {
    return list[Math.floor(rng() * list.length)];
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  const MODES = {
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    ionian: [0, 2, 4, 5, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
  };
  const MODE_NAMES = ['aeolian', 'aeolian', 'dorian', 'ionian', 'mixolydian'];

  /* Chord progressions as scale degrees, 0 being the home chord. */
  const PROGRESSIONS = [
    [0, 5, 2, 6], [0, 3, 6, 2], [5, 6, 0, 0], [0, 4, 5, 3], [3, 0, 6, 5],
    [5, 2, 6, 0], [0, 6, 5, 6], [0, 2, 3, 5], [0, 5, 3, 4], [3, 4, 0, 5],
    [0, 3, 0, 4], [5, 3, 0, 4], [0, 6, 3, 3], [2, 5, 0, 4], [0, 0, 5, 5],
    [3, 3, 0, 6], [0, 4, 3, 0], [5, 4, 3, 4],
  ];

  /* Bass lines. Each note: [step, length, which], r root, f fifth, o octave, t third,
     a a step under the next chord's root, leading into it. */
  const BASS_PATTERNS = [
    [[0, 16, 'r']],
    [[0, 8, 'r'], [8, 8, 'f']],
    [[0, 2, 'r'], [2, 2, 'r'], [4, 2, 'r'], [6, 2, 'r'], [8, 2, 'r'], [10, 2, 'r'], [12, 2, 'r'], [14, 2, 'r']],
    [[0, 3, 'r'], [4, 3, 'f'], [8, 3, 'r'], [12, 3, 'f']],
    [[0, 2, 'r'], [2, 2, 'o'], [4, 2, 'r'], [6, 2, 'o'], [8, 2, 'r'], [10, 2, 'o'], [12, 2, 'r'], [14, 2, 'o']],
    [[0, 3, 'r'], [3, 3, 'r'], [6, 2, 'f'], [8, 4, 'r'], [12, 2, 'o'], [14, 2, 'f']],
    [[0, 4, 'r'], [4, 4, 't'], [8, 4, 'f'], [12, 4, 'a']],
    [[0, 6, 'r'], [6, 2, 'r'], [8, 6, 'f'], [14, 2, 'a']],
    [[0, 3, 'r'], [3, 1, 'o'], [4, 4, 'f'], [10, 2, 'r'], [12, 4, 'a']],
  ];

  /* Arpeggios: an index into the chord tones per step of the given rate, -1 a rest. */
  const ARP_PATTERNS = [
    { rate: 2, seq: [0, 2, 1, 3, 0, 2, 1, 2] },
    { rate: 2, seq: [0, 1, 2, 3, 2, 1, 0, 1] },
    { rate: 1, seq: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1] },
    { rate: 1, seq: [0, 2, 4, 2, 0, 2, 4, 2, 1, 3, 5, 3, 1, 3, 5, 3] },
    { rate: 2, seq: [3, -1, 2, -1, 1, -1, 2, 0] },
    { rate: 1, seq: [0, -1, 2, 3, -1, 2, 4, -1, 3, 2, -1, 1, 2, -1, 0, -1] },
    { rate: 4, seq: [0, 2, 1, 3] },
    { rate: 2, seq: [4, 3, 2, 1, 2, 3, 4, 5] },
    { rate: 1, seq: [0, 3, 1, 4, 2, 5, 1, 4, 0, 3, 1, 4, 2, 5, 3, 1] },
  ];

  /* Drum grooves over sixteen steps. x a hit, o an accented hit. */
  const GROOVES = {
    light: { hat: '..x...x...x...x.' },
    half: { kick: 'x.........x.....', snare: '........x.......', hat: 'x...x...x...x...' },
    groove: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    four: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
    busy: { kick: 'x..x..x...x..x..', snare: '....x..x....x...', hat: 'oxxxoxxxoxxxoxxx' },
    skip: { kick: 'x.....x...x.....', snare: '....x.......x..x', hat: 'x.xx.xx.x.xx.xx.' },
    shuffle: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x..xx..xx..xx..x' },
  };
  const FILL = { kick: 'x.......x.......', snare: '....x...x.x.xxxx', hat: 'x.x.x.x.........' };

  const FORMS = [
    ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus', 'outro'],
    ['intro', 'chorus', 'verse', 'break', 'verse', 'chorus', 'bridge', 'chorus', 'outro'],
    ['intro', 'verse', 'verse', 'chorus', 'break', 'bridge', 'chorus', 'chorus', 'outro'],
    ['intro', 'verse', 'chorus', 'bridge', 'verse', 'chorus', 'break', 'chorus', 'outro'],
    ['intro', 'break', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'break', 'chorus', 'outro'],
  ];
  const SECTION_BARS = { intro: 4, verse: 8, chorus: 8, bridge: 8, break: 4, outro: 4 };

  const LEAD_WAVES = ['pulse25', 'pulse25', 'square', 'triangle', 'pulse12', 'sawtooth'];
  const ARP_WAVES = ['square', 'pulse25', 'triangle', 'pulse12'];
  const PAD_WAVES = ['triangle', 'pulse25', 'square'];

  /* The pitch, as a MIDI note number, of a scale degree. Degrees run past 7 upwards. */
  function degreeMidi(key, degree, octave) {
    const d = ((degree % 7) + 7) % 7;
    const o = Math.floor(degree / 7);
    return key.root + key.scale[d] + 12 * (o + (octave || 0));
  }

  function isDiminished(key, degree) {
    const r = degreeMidi(key, degree, 0);
    return degreeMidi(key, degree + 2, 0) - r === 3 && degreeMidi(key, degree + 4, 0) - r === 6;
  }

  /* Swap any diminished chord for a nearby one that sits better in a pop song. */
  function sanitise(key, prog) {
    return prog.map(function (d) {
      return isDiminished(key, d) ? (d + 5) % 7 : d;
    });
  }

  /* The pitches of the chord built on a degree: root, third, fifth, and maybe a 7th. */
  function chordMidis(key, degree, colour) {
    const notes = [degreeMidi(key, degree, 0), degreeMidi(key, degree + 2, 0), degreeMidi(key, degree + 4, 0)];
    if (colour === 'seventh') notes.push(degreeMidi(key, degree + 6, 0));
    if (colour === 'sus') notes[1] = degreeMidi(key, degree + 3, 0);
    /* In a minor key, the chord on five turns major before home, as in most songs. */
    if (colour === 'leading' && key.scale[6] === 10 && ((degree % 7) + 7) % 7 === 4) {
      notes[1] += 1;
    }
    return notes;
  }

  /* One bar of melody: notes with a step, a length, and a scale degree off the tonic. */
  function makeMotif(rng, density, lo, hi) {
    const notes = [];
    let t = 0;
    let deg = lo + Math.floor(rng() * (hi - lo + 1));
    const lengths = density > 0.6 ? [1, 2, 2, 2, 3, 4] : [2, 2, 3, 4, 4, 6];
    while (t < STEPS_PER_BAR) {
      const strong = t % 4 === 0;
      const rest = rng() < (strong ? 0.08 : 0.28) * (1.6 - density);
      const len = Math.min(pick(rng, lengths), STEPS_PER_BAR - t);
      if (!rest) notes.push({ t: t, len: len, deg: deg });
      deg = clamp(deg + pick(rng, [-2, -1, -1, 0, 1, 1, 2, 3, -3]), lo, hi);
      t += len;
    }
    if (!notes.length) notes.push({ t: 0, len: 8, deg: lo + 2 });
    return notes;
  }

  /* A copy of a motif with a few notes nudged, split, or dropped. */
  function mutate(rng, motif, amount, lo, hi) {
    const out = [];
    for (const n of motif) {
      if (rng() < amount * 0.25 && motif.length > 2) continue;
      let deg = n.deg;
      if (rng() < amount) deg = clamp(deg + pick(rng, [-2, -1, 1, 2]), lo, hi);
      if (n.len >= 4 && rng() < amount * 0.5) {
        const half = Math.floor(n.len / 2);
        out.push({ t: n.t, len: half, deg: deg });
        out.push({ t: n.t + half, len: n.len - half, deg: clamp(deg + pick(rng, [-1, 1, 2]), lo, hi) });
      } else {
        out.push({ t: n.t, len: n.len, deg: deg });
      }
    }
    return out.length ? out : motif.slice();
  }

  /* The motif's opening, then a long note to land on: the end of a phrase. */
  function cadence(rng, motif, target) {
    const out = motif.filter(function (n) { return n.t < 8; }).map(function (n) {
      return { t: n.t, len: Math.min(n.len, 8 - n.t), deg: n.deg };
    });
    out.push({ t: 8, len: 8, deg: target });
    return out;
  }

  function shift(motif, by, lo, hi) {
    return motif.map(function (n) {
      return { t: n.t, len: n.len, deg: clamp(n.deg + by, lo, hi) };
    });
  }

  /* Pull a degree onto the nearest note of the chord, keeping its octave. */
  function snapToChord(deg, chordDeg) {
    let best = deg;
    let bestDist = Infinity;
    for (const k of [0, 2, 4]) {
      for (let o = -2; o <= 3; o++) {
        const cand = chordDeg + k + 7 * o;
        const dist = Math.abs(cand - deg);
        if (dist < bestDist) {
          best = cand;
          bestDist = dist;
        }
      }
    }
    return best;
  }

  /* Everything one kind of section needs: chords, two melody ideas, and its grooves. */
  function makeMaterial(rng, key, density, range) {
    const prog = sanitise(key, pick(rng, PROGRESSIONS));
    let second = prog.slice();
    if (rng() < 0.6) {
      second[3] = pick(rng, [4, 0, 6, 3]);
      if (rng() < 0.4) second[2] = pick(rng, [3, 5, 1]);
      second = sanitise(key, second);
    }
    const a = makeMotif(rng, density, range[0], range[1]);
    const b = rng() < 0.5 ? makeMotif(rng, density, range[0], range[1]) : shift(a, pick(rng, [-2, 2, 3]), range[0], range[1]);
    return {
      prog: prog,
      second: second,
      motifA: a,
      motifB: b,
      shape: pick(rng, [['A', 'A2', 'B', 'C'], ['A', 'B', 'A2', 'C'], ['A', 'A2', 'A', 'C'], ['A', 'B', 'B2', 'C']]),
      range: range,
      density: density,
      bass: pick(rng, BASS_PATTERNS),
      arp: pick(rng, ARP_PATTERNS),
      padStyle: pick(rng, ['hold', 'hold', 'stab', 'pulse']),
      colour: pick(rng, ['plain', 'seventh', 'plain', 'sus']),
    };
  }

  /* A melody for the bars of a section, phrase by phrase, varied each time round. */
  function melodyFor(rng, mat, bars, amount) {
    const lo = mat.range[0];
    const hi = mat.range[1];
    const out = [];
    for (let b = 0; b < bars; b++) {
      const role = mat.shape[b % 4];
      const lastPhrase = b + 4 >= bars;
      let m;
      if (role === 'A') m = mat.motifA;
      else if (role === 'B') m = mat.motifB;
      else if (role === 'A2') m = mutate(rng, mat.motifA, 0.4, lo, hi);
      else if (role === 'B2') m = mutate(rng, mat.motifB, 0.4, lo, hi);
      else m = cadence(rng, mat.motifA, lastPhrase ? lo + 7 * Math.round((hi - lo) / 14) : lo + 4);
      if (b >= 4 || amount > 0) m = mutate(rng, m, 0.15 + amount, lo, hi);
      out.push(m);
    }
    return out;
  }

  function pattern(str, t) {
    return !!str && str[t] !== '.' && str[t] !== undefined;
  }

  /*
   * Lay a section out as bars of note events. Each bar: { section, notes, drums }.
   * A note: { voice, midi, t, len, vel }. A drum hit: { kind, t, vel }.
   */
  function renderSection(rng, type, mat, key, bars, opts) {
    const out = [];
    const melody = opts.lead ? melodyFor(rng, mat, bars, opts.variation || 0) : null;
    let padPrev = null;
    for (let b = 0; b < bars; b++) {
      const prog = b % 8 < 4 ? mat.prog : mat.second;
      const deg = prog[b % 4];
      const nextDeg = (b % 8 < 3 || (b % 8 >= 4 && b % 8 < 7)) ? prog[(b + 1) % 4] : mat.prog[0];
      const lastBar = b === bars - 1;
      const colour = lastBar && (deg % 7) === 4 ? 'leading' : mat.colour;
      const chord = chordMidis(key, deg, colour);
      const fade = opts.fade ? 1 - (b / bars) * 0.6 : 1;
      const notes = [];
      const drums = [];

      /* Pad: each chord tone moved into the octave nearest the middle. */
      if (opts.pad) {
        const centre = key.root + 14;
        const voiced = chord.map(function (m) {
          let v = m;
          while (v < centre - 6) v += 12;
          while (v > centre + 6) v -= 12;
          return v;
        });
        padPrev = voiced;
        const style = opts.outroHold && lastBar ? 'hold' : mat.padStyle;
        const hits = style === 'stab' ? [[0, 3], [6, 3], [10, 4]] : style === 'pulse' ? [[0, 6], [8, 6]] : [[0, 16]];
        for (const h of hits) {
          for (const m of voiced) {
            notes.push({ voice: 'pad', midi: m, t: h[0], len: h[1], vel: 0.6 * fade * opts.pad });
          }
        }
      }

      /* Bass: the pattern, an octave or two down, folded into a comfortable range. */
      if (opts.bass && !(opts.outroHold && lastBar)) {
        let root = degreeMidi(key, deg, -1);
        while (root > 52) root -= 12;
        while (root < 36) root += 12;
        let next = degreeMidi(key, nextDeg, -1);
        while (next > root + 6) next -= 12;
        while (next < root - 6) next += 12;
        const third = root + (chord[1] - chord[0]);
        const fifth = root + (chord[2] - chord[0]);
        const bassPat = opts.bassPattern || mat.bass;
        for (const n of bassPat) {
          const which = n[2];
          const midi = which === 'f' ? fifth : which === 'o' ? root + 12 : which === 't' ? third
            : which === 'a' ? (next > root ? next - 1 : next + 2) : root;
          notes.push({ voice: 'bass', midi: midi, t: n[0], len: n[1], vel: fade });
        }
      } else if (opts.outroHold && lastBar && opts.bass) {
        let root = degreeMidi(key, 0, -1);
        while (root > 52) root -= 12;
        notes.push({ voice: 'bass', midi: root, t: 0, len: 16, vel: 0.8 });
      }

      /* Arpeggio over the chord tones and the octave above them. */
      const arpOn = opts.arp && !(opts.arpFrom && b < opts.arpFrom) && !(opts.outroHold && lastBar);
      if (arpOn) {
        const arp = opts.arpPattern || mat.arp;
        const tones = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2] + 12];
        const up = opts.arpUp ? 12 : 0;
        for (let i = 0; i * arp.rate < STEPS_PER_BAR; i++) {
          const idx = arp.seq[i % arp.seq.length];
          if (idx < 0) continue;
          let midi = tones[idx % tones.length] + up;
          while (midi > 86) midi -= 12;
          notes.push({
            voice: 'arp', midi: midi, t: i * arp.rate,
            len: Math.max(1, arp.rate - (arp.rate > 1 ? 1 : 0)) || 1, vel: opts.arp * fade,
          });
        }
      }

      /* Lead: the melody, strong beats pulled onto the chord. */
      if (melody) {
        for (const n of melody[b]) {
          const d = n.t % 4 === 0 ? snapToChord(n.deg, deg) : n.deg;
          let midi = degreeMidi(key, d, 1);
          while (midi > 86) midi -= 12;
          notes.push({ voice: 'lead', midi: midi, t: n.t, len: n.len, vel: opts.lead * fade });
        }
      }

      /* Drums: the groove, with a fill into the next section. */
      if (opts.groove) {
        const g = lastBar && opts.fill ? FILL : GROOVES[opts.groove];
        for (let t = 0; t < STEPS_PER_BAR; t++) {
          if (pattern(g.kick, t)) drums.push({ kind: 'kick', t: t, vel: fade });
          if (pattern(g.snare, t)) drums.push({ kind: 'snare', t: t, vel: fade * (t % 4 === 0 ? 1 : 0.6) });
          if (pattern(g.hat, t)) drums.push({ kind: 'hat', t: t, vel: fade * (g.hat[t] === 'o' ? 1 : t % 2 ? 0.55 : 0.8) });
        }
      }

      out.push({ section: type, deg: deg, notes: notes, drums: drums });
    }
    return out;
  }

  /*
   * Write one whole song. Returns { bpm, swing, voices, key, form, bars }.
   * rng is any function returning numbers in [0, 1).
   */
  function composeSong(rng) {
    const mode = pick(rng, MODE_NAMES);
    const key = { root: pick(rng, [50, 52, 53, 55, 57]), scale: MODES[mode], mode: mode };
    const bpm = pick(rng, [86, 90, 94, 98, 102, 108]);
    const swing = pick(rng, [0, 0, 0, 0.1, 0.16]);
    const voices = {
      lead: pick(rng, LEAD_WAVES),
      arp: pick(rng, ARP_WAVES),
      pad: pick(rng, PAD_WAVES),
    };

    const verse = makeMaterial(rng, key, 0.4, [2, 9]);
    const chorus = makeMaterial(rng, key, 0.7, [4, 11]);
    const bridgeKey = { root: key.root + pick(rng, [0, 5, -2, 3]), scale: key.scale, mode: mode };
    const bridge = makeMaterial(rng, bridgeKey, 0.55, [3, 10]);

    /* Grooves per section, so the verse and the chorus feel different. */
    const verseGroove = pick(rng, ['light', 'half', 'skip', 'light']);
    const chorusGrooves = [pick(rng, ['groove', 'four', 'shuffle']), pick(rng, ['busy', 'skip', 'groove', 'four'])];

    const form = pick(rng, FORMS);
    const choruses = form.filter(function (s) { return s === 'chorus'; }).length;
    const seen = Object.create(null);
    const bars = [];

    form.forEach(function (type, i) {
      const n = (seen[type] = (seen[type] || 0) + 1);
      const last = i === form.length - 1;
      const nextType = form[i + 1];
      const len = SECTION_BARS[type];
      let section;

      if (type === 'intro') {
        const mat = rng() < 0.5 ? chorus : verse;
        section = renderSection(rng, type, mat, key, len, {
          pad: 1, arp: 0.7, arpFrom: pick(rng, [0, 1, 2]), bass: rng() < 0.5 ? 0.8 : 0,
          bassPattern: BASS_PATTERNS[0], groove: rng() < 0.4 ? 'light' : null,
        });
      } else if (type === 'verse') {
        section = renderSection(rng, type, verse, key, len, {
          pad: 0.8, arp: n > 1 ? 0.6 : 0.45, bass: 1, lead: 0.8,
          bassPattern: n > 1 ? pick(rng, BASS_PATTERNS) : verse.bass,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : verse.arp,
          groove: n > 1 && verseGroove === 'light' ? 'half' : verseGroove,
          variation: n > 1 ? 0.35 : 0, fill: nextType === 'chorus',
        });
      } else if (type === 'chorus') {
        const final = n === choruses && choruses > 1;
        const lift = final && rng() < 0.75 ? 2 : 0;
        const k = { root: key.root + lift, scale: key.scale, mode: mode };
        section = renderSection(rng, type, chorus, k, len, {
          pad: 0.6, arp: 1, bass: 1, lead: 1,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : chorus.arp,
          arpUp: n > 1 && rng() < 0.4,
          groove: chorusGrooves[n > 1 ? 1 : 0], variation: n > 1 ? 0.2 : 0,
          fill: !last && nextType !== 'break' && nextType !== 'outro',
        });
      } else if (type === 'bridge') {
        section = renderSection(rng, type, bridge, bridgeKey, len, {
          pad: 1, arp: 0.7, bass: 1, lead: 0.8, groove: pick(rng, ['half', 'shuffle', 'light']),
          fill: true,
        });
      } else if (type === 'break') {
        const mat = pick(rng, [verse, chorus]);
        const thin = pick(rng, ['pad-lead', 'bass-arp', 'arp-only']);
        section = renderSection(rng, type, mat, key, len, {
          pad: thin === 'pad-lead' ? 1 : 0,
          lead: thin === 'pad-lead' ? 0.6 : 0,
          bass: thin === 'bass-arp' ? 0.9 : 0,
          arp: thin === 'pad-lead' ? 0 : 0.8,
          arpPattern: pick(rng, ARP_PATTERNS),
          variation: 0.4,
        });
      } else {
        section = renderSection(rng, type, chorus, key, len, {
          pad: 1, arp: 0.6, bass: 0.8, bassPattern: BASS_PATTERNS[0], fade: true, outroHold: true,
        });
      }
      for (const bar of section) bars.push(bar);
    });

    return { bpm: bpm, swing: swing, voices: voices, key: key, form: form, bars: bars };
  }

  /* ------------------------------------------------------------- player */

  let musicEnabled = false;
  let musicMaster = null; /* fades the whole bed in and out */
  let musicTonal = null; /* low-pass for everything with a pitch */
  let musicTimer = null;
  let musicNextTime = 0;
  let song = null;
  let songBar = 0;
  let songStep = 0;
  let noiseBuffer = null;
  const pulseWaves = Object.create(null);

  /* Level and envelope per voice: [level, attack, release] in gain and seconds. */
  const VOICE = {
    bass: [0.075, 0.01, 0.06],
    pad: [0.022, 0.2, 0.3],
    arp: [0.022, 0.004, 0.04],
    lead: [0.034, 0.01, 0.08],
  };

  function musicRead() {
    try {
      return globalThis.localStorage.getItem(MUSIC_KEY) === 'on';
    } catch (e) {
      return false;
    }
  }

  function musicWrite(on) {
    try {
      globalThis.localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off');
    } catch (e) {
      /* Nothing to do: the setting simply will not survive a reload. */
    }
  }

  function musicBus(audio) {
    if (musicMaster) return musicMaster;
    musicMaster = audio.createGain();
    musicMaster.gain.setValueAtTime(0, audio.currentTime);
    musicMaster.connect(audio.destination);
    musicTonal = audio.createBiquadFilter();
    musicTonal.type = 'lowpass';
    musicTonal.frequency.setValueAtTime(2600, audio.currentTime);
    musicTonal.connect(musicMaster);
    return musicMaster;
  }

  /* A pulse wave of the given duty, the thin reedy chiptune sound. Cached. */
  function pulseWave(audio, duty) {
    if (pulseWaves[duty]) return pulseWaves[duty];
    const n = 32;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) real[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
    pulseWaves[duty] = audio.createPeriodicWave(real, imag);
    return pulseWaves[duty];
  }

  function setWave(audio, osc, wave) {
    if (wave === 'pulse25') osc.setPeriodicWave(pulseWave(audio, 0.25));
    else if (wave === 'pulse12') osc.setPeriodicWave(pulseWave(audio, 0.125));
    else osc.type = wave;
  }

  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function musicNote(audio, voice, wave, midi, start, length, vel) {
    const spec = VOICE[voice];
    const level = spec[0] * vel * (wave === 'triangle' ? 1.6 : wave === 'sawtooth' ? 0.7 : 1);
    const attack = Math.min(spec[1], length * 0.4);
    const release = Math.min(spec[2], length * 0.5);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    setWave(audio, osc, wave);
    osc.frequency.setValueAtTime(midiHz(midi), start);
    /* A touch of vibrato on long lead notes, so they sing rather than drone. */
    if (voice === 'lead' && length > 0.4) {
      const lfo = audio.createOscillator();
      const depth = audio.createGain();
      lfo.frequency.setValueAtTime(5.5, start);
      depth.gain.setValueAtTime(0, start);
      depth.gain.linearRampToValueAtTime(midiHz(midi) * 0.006, start + length);
      lfo.connect(depth);
      depth.connect(osc.frequency);
      lfo.start(start);
      lfo.stop(start + length + 0.02);
    }
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    gain.gain.setValueAtTime(level, start + Math.max(attack, length - release));
    gain.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(gain);
    gain.connect(musicTonal);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  function noise(audio) {
    if (noiseBuffer) return noiseBuffer;
    const length = Math.floor(audio.sampleRate * 0.3);
    noiseBuffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function musicDrum(audio, kind, start, vel) {
    const gain = audio.createGain();
    gain.connect(musicMaster);
    if (kind === 'kick') {
      const osc = audio.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(130, start);
      osc.frequency.exponentialRampToValueAtTime(42, start + 0.12);
      gain.gain.setValueAtTime(0.16 * vel, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + 0.22);
      return;
    }
    const src = audio.createBufferSource();
    src.buffer = noise(audio);
    const filter = audio.createBiquadFilter();
    const hat = kind === 'hat';
    filter.type = hat ? 'highpass' : 'bandpass';
    filter.frequency.setValueAtTime(hat ? 7000 : 1800, start);
    const length = hat ? 0.04 : 0.13;
    gain.gain.setValueAtTime((hat ? 0.028 : 0.06) * vel, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    src.connect(filter);
    filter.connect(gain);
    src.start(start);
    src.stop(start + length + 0.02);
  }

  /* Hand every note that starts on this sixteenth to the audio clock. */
  function musicScheduleStep(audio, when, stepLen) {
    const bar = song.bars[songBar];
    for (const n of bar.notes) {
      if (n.t !== songStep) continue;
      const wave = n.voice === 'bass' ? 'triangle' : song.voices[n.voice];
      musicNote(audio, n.voice, wave, n.midi, when, n.len * stepLen * 0.95, n.vel);
    }
    for (const d of bar.drums) {
      if (d.t === songStep) musicDrum(audio, d.kind, when, d.vel);
    }
  }

  function newSong() {
    song = composeSong(Math.random);
    songBar = 0;
    songStep = 0;
  }

  function musicTick() {
    const audio = context();
    if (!audio) {
      haltMusic();
      return;
    }
    while (musicNextTime < audio.currentTime + 0.3) {
      if (!song || songBar >= song.bars.length) newSong();
      const stepLen = 60 / song.bpm / 4;
      /* Swing pushes every off-beat sixteenth a little late. */
      const late = songStep % 2 ? song.swing * stepLen : 0;
      musicScheduleStep(audio, musicNextTime + late, stepLen);
      musicNextTime += stepLen;
      songStep += 1;
      if (songStep >= STEPS_PER_BAR) {
        songStep = 0;
        songBar += 1;
        /* A beat of breath between one song and the next. */
        if (songBar >= song.bars.length) musicNextTime += stepLen * 4;
      }
    }
    musicTimer = globalThis.setTimeout(musicTick, 80);
  }

  /* Stop the player and fade the bus out, without touching the saved preference. */
  function haltMusic() {
    if (musicTimer !== null) {
      globalThis.clearTimeout(musicTimer);
      musicTimer = null;
    }
    song = null; /* a fresh song next time, rather than picking up mid-phrase */
    if (musicMaster && ctx) {
      const t = ctx.currentTime;
      musicMaster.gain.cancelScheduledValues(t);
      musicMaster.gain.setValueAtTime(musicMaster.gain.value, t);
      musicMaster.gain.linearRampToValueAtTime(0, t + 0.15);
    }
  }

  function startMusic() {
    musicEnabled = true;
    musicWrite(true);
    const audio = context();
    if (!audio) return musicEnabled; /* preference saved; it will start on a later gesture */
    if (audio.state === 'suspended' && audio.resume) audio.resume();
    const bus = musicBus(audio);
    const t = audio.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(MUSIC_LEVEL, t + 0.4);
    if (musicTimer === null) {
      musicNextTime = t + 0.1;
      musicTick();
    }
    return musicEnabled;
  }

  function stopMusic() {
    musicEnabled = false;
    musicWrite(false);
    haltMusic();
    return musicEnabled;
  }

  function toggleMusic() {
    return musicEnabled ? stopMusic() : startMusic();
  }

  function isMusicOn() {
    return musicEnabled;
  }

  return {
    init: init,
    play: play,
    isMuted: isMuted,
    setMuted: setMuted,
    toggle: toggle,
    startMusic: startMusic,
    stopMusic: stopMusic,
    toggleMusic: toggleMusic,
    isMusicOn: isMusicOn,
    names: Object.keys(SOUNDS),
    /* The composer, exposed for the tests. Pure: no audio, no DOM. */
    composer: { composeSong: composeSong, makeRng: makeRng, STEPS_PER_BAR: STEPS_PER_BAR },
  };
});
