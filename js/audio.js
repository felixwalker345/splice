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
 * Other screens steer it through a few hooks, all safe to call at any time:
 * setScene('title' | 'map' | 'level' | 'study', { chapter }), cue('success' | 'star' |
 * 'unlock' | 'chapter'), nowPlaying(), and setMusicVolume and setEffectsVolume. The
 * README's music section says what each one does.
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
    volumeRead();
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
      gain.connect(effectsBus(audio));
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

  /* Keep a degree in range by turning back off the edge, so a line at the top of its
     range comes down again rather than sticking on one note. */
  function bounce(v, lo, hi) {
    if (v > hi) v = 2 * hi - v;
    if (v < lo) v = 2 * lo - v;
    return clamp(v, lo, hi);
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
      deg = bounce(deg + pick(rng, [-2, -1, -1, 0, 1, 1, 2, 3, -3]), lo, hi);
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
  function snapToChord(deg, chordDeg, lo, hi) {
    let best = deg;
    let bestDist = Infinity;
    const bounded = lo !== undefined;
    for (const k of [0, 2, 4]) {
      for (let o = -2; o <= 3; o++) {
        const cand = chordDeg + k + 7 * o;
        if (bounded && (cand < lo || cand > hi)) continue;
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

  /* ---------------------------------------------------- pipe idiom

   Some songs are written for a chanter over drones, after the Great Highland bagpipe:
   the melody keeps to the chanter's nine notes, low G to high A, sounding against a
   tenor and a bass drone on A. These helpers hold a pipe line to the idiom. The
   pitches here are the plain concert ones, low A at 440 Hz, not the sharper pitch of
   a real set of pipes.
  */

  const CHANTER = { lowG: 67, lowA: 69, B: 71, C: 73, D: 74, E: 76, F: 78, highG: 79, highA: 81 };
  const CHANTER_NOTES = Object.keys(CHANTER).map(function (k) { return CHANTER[k]; });
  const DRONES = [45, 57]; /* bass drone two octaves under low A, tenors one octave under */
  const PIPE_KEY = { root: 57, scale: MODES.mixolydian, mode: 'mixolydian' };
  /* D major uses the same nine notes, the other tonal centre pipers lean on most. */
  const PIPE_D_KEY = { root: 62, scale: MODES.ionian, mode: 'ionian' };

  /* The single gracenote a piper would put on a note: high G, or high A on high G. */
  function graceFor(midi) {
    if (midi < CHANTER.highG) return CHANTER.highG;
    if (midi < CHANTER.highA) return CHANTER.highA;
    return null;
  }

  /* The next chanter note towards the middle of the compass. */
  function stepOff(midi) {
    const i = CHANTER_NOTES.indexOf(midi);
    if (i < 0) return midi;
    return CHANTER_NOTES[midi > CHANTER.D ? i - 1 : i + 1];
  }

  /*
   * Make one bar of pipe melody sound like a chanter. A chanter cannot stop and start
   * inside a phrase, so every note runs on to the next. Notes on the beat, and any
   * note that repeats the one before, take a gracenote, which is how a piper marks a
   * beat and splits a repeated note. carry holds the last note across bars.
   */
  function pipeLine(lead, carry) {
    lead.sort(function (a, b) { return a.t - b.t; });
    if (!lead.length) return lead;
    if (lead[0].t > 0) {
      lead[0].len += lead[0].t;
      lead[0].t = 0;
    }
    for (let i = 0; i < lead.length; i++) {
      const n = lead[i];
      n.len = (i + 1 < lead.length ? lead[i + 1].t : STEPS_PER_BAR) - n.t;
      const prev = i > 0 ? lead[i - 1].midi : carry.last;
      const before = i > 1 ? lead[i - 2].midi : i === 1 ? carry.last : carry.before;
      /* Two of a note is a figure; a third is a line that has stuck, so step it off. */
      if (n.midi === prev && prev === before) n.midi = stepOff(n.midi);
      /* There is no gracenote above high A, so a repeated high A drops to high G. */
      if (n.midi === prev && n.midi === CHANTER.highA) n.midi = CHANTER.highG;
      if (n.t % 4 === 0 || n.midi === prev) {
        const g = graceFor(n.midi);
        if (g !== null) n.grace = g;
      }
    }
    carry.before = lead.length > 1 ? lead[lead.length - 2].midi : carry.last;
    carry.last = lead[lead.length - 1].midi;
    return lead;
  }

  /*
   * The signature theme: eight bars of slow air, original to this project. Each note
   * is [step, length, degree] with 0 low A, 7 high A, and -1 low G. Three ideas: the
   * climb from low A through C to E that opens bars 1 and 5, the fall from the top
   * that answers it, and a first half that rests on E against a second that comes
   * home to A. The chords under it are degrees of the same key, bar by bar.
   */
  const THEME = [
    [[0, 6, 0], [6, 2, 2], [8, 6, 4], [14, 2, 5]],
    [[0, 4, 7], [4, 4, 5], [8, 8, 4]],
    [[0, 6, 3], [6, 2, 2], [8, 4, 1], [12, 4, 2]],
    [[0, 4, 2], [4, 4, 1], [8, 8, 4]],
    [[0, 6, 0], [6, 2, 2], [8, 6, 4], [14, 2, 7]],
    [[0, 6, 6], [6, 2, 5], [8, 4, 4], [12, 4, 5]],
    [[0, 4, 4], [4, 4, 2], [8, 6, 1], [14, 2, -1]],
    [[0, 16, 0]],
  ];
  const THEME_CHORDS = [0, 3, 6, 4, 0, 6, 4, 0];

  /* Theme bars as lead notes in a key, pipe graced when asked. */
  function themeBars(key, from, to, vel, pipe, carry) {
    const out = [];
    for (let b = from; b < to; b++) {
      const lead = THEME[b].map(function (n) {
        return { voice: 'lead', midi: degreeMidi(key, n[2], 1), t: n[0], len: n[1], vel: vel };
      });
      if (pipe) pipeLine(lead, carry);
      out.push(lead);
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
        const lead = [];
        for (const n of melody[b]) {
          const d = n.t % 4 === 0
            ? (opts.pipe ? snapToChord(n.deg, deg, mat.range[0], mat.range[1]) : snapToChord(n.deg, deg))
            : n.deg;
          let midi = degreeMidi(key, d, 1);
          while (midi > 86) midi -= 12;
          lead.push({ voice: 'lead', midi: midi, t: n.t, len: n.len, vel: opts.lead * fade });
        }
        if (opts.pipe) pipeLine(lead, opts.carry || {});
        for (const n of lead) notes.push(n);
      }

      /* Drums: the groove, with a fill into the next section. */
      if (opts.groove) {
        const g = lastBar && opts.fill ? FILL : GROOVES[opts.groove];
        const e = fade * (opts.energy || 1);
        for (let t = 0; t < STEPS_PER_BAR; t++) {
          if (pattern(g.kick, t)) drums.push({ kind: 'kick', t: t, vel: e });
          if (pattern(g.snare, t)) drums.push({ kind: 'snare', t: t, vel: e * (t % 4 === 0 ? 1 : 0.6) });
          if (pattern(g.hat, t)) drums.push({ kind: 'hat', t: t, vel: e * (g.hat[t] === 'o' ? 1 : t % 2 ? 0.55 : 0.8) });
        }
      }

      out.push({
        section: type, deg: deg, root: key.root, mode: key.mode, notes: notes, drums: drums,
        drone: opts.drone ? opts.drone * fade : 0,
      });
    }
    return out;
  }

  /* ------------------------------------------------------------ profiles

   What the composer is asked to write depends on where the player is. A scene and,
   for a level, a chapter number pick a profile: the keys, tempos, grooves, sounds,
   and how much energy a song has. Early chapters are slower and sparser, and each
   chapter after adds pace, busier drums, brighter sounds, and a likelier lift into
   the last chorus, so the music grows with the player. The map and the title lean
   towards pipe songs; study, for reading, has no drums at all.
  */

  const SCENES = ['title', 'map', 'level', 'study'];
  const MAX_CHAPTER = 8;

  /* The profile the composer used before scenes existed. composeSong(rng) gets this. */
  const DEFAULT_PROFILE = {
    scene: null, chapter: 0,
    modes: MODE_NAMES, roots: [50, 52, 53, 55, 57], bpms: [86, 90, 94, 98, 102, 108],
    swings: [0, 0, 0, 0.1, 0.16],
    leadWaves: LEAD_WAVES, arpWaves: ARP_WAVES, padWaves: PAD_WAVES,
    verseGrooves: ['light', 'half', 'skip', 'light'],
    chorusGroovesA: ['groove', 'four', 'shuffle'],
    chorusGroovesB: ['busy', 'skip', 'groove', 'four'],
    bridgeGrooves: ['half', 'shuffle', 'light'],
    introGroove: 0.4, forms: FORMS, energy: 1, arp: 1, lift: 0.75, pipe: 0,
  };

  function chapterOf(n) {
    const c = Math.floor(Number(n));
    return isFinite(c) ? clamp(c, 1, MAX_CHAPTER) : 1;
  }

  /* The profile for a scene, and for a level its chapter. Unknown scenes play as levels. */
  function profileFor(scene, chapter) {
    const p = Object.assign({}, DEFAULT_PROFILE);
    const s = SCENES.indexOf(scene) >= 0 ? scene : 'level';
    p.scene = s;
    if (s === 'map') {
      p.modes = ['mixolydian', 'dorian', 'ionian'];
      p.bpms = [80, 84, 88];
      p.swings = [0, 0.08];
      p.verseGrooves = ['light', 'light', 'half'];
      p.chorusGroovesA = ['half', 'shuffle'];
      p.chorusGroovesB = ['groove', 'shuffle'];
      p.bridgeGrooves = ['light', 'half'];
      p.energy = 0.7;
      p.arp = 0.8;
      p.lift = 0.3;
      p.pipe = 0.7;
    } else if (s === 'study') {
      p.modes = ['dorian', 'ionian', 'mixolydian', 'aeolian'];
      p.bpms = [72, 76, 80];
      p.swings = [0];
      p.leadWaves = ['triangle', 'triangle', 'pulse25'];
      p.arpWaves = ['triangle', 'pulse25'];
      p.verseGrooves = [null];
      p.chorusGroovesA = [null];
      p.chorusGroovesB = [null];
      p.bridgeGrooves = [null];
      p.introGroove = 0;
      p.energy = 0;
      p.arp = 0.6;
      p.lift = 0;
      p.pipe = 0.3;
    } else if (s === 'level' || s === 'title') {
      const c = chapterOf(chapter);
      p.chapter = c;
      p.bpms = [84, 88, 92].map(function (b) { return Math.min(120, b + 4 * (c - 1)); });
      p.swings = c < 3 ? [0, 0, 0.1] : DEFAULT_PROFILE.swings;
      if (c === 1) {
        p.leadWaves = ['triangle', 'pulse25', 'pulse25'];
        p.verseGrooves = ['light', 'light', 'half'];
        p.chorusGroovesA = ['half', 'groove'];
        p.chorusGroovesB = ['groove', 'four'];
        p.bridgeGrooves = ['light', 'half'];
      } else if (c === 2) {
        p.leadWaves = ['triangle', 'pulse25', 'square'];
        p.verseGrooves = ['light', 'half', 'skip'];
        p.chorusGroovesA = ['groove', 'four', 'shuffle'];
        p.chorusGroovesB = ['skip', 'groove', 'four', 'busy'];
      } else {
        p.verseGrooves = ['half', 'skip', 'groove'];
        p.chorusGroovesA = ['groove', 'four', 'shuffle', 'busy'];
        p.chorusGroovesB = ['busy', 'busy', 'skip', 'four'];
      }
      p.energy = Math.min(1, 0.6 + 0.1 * (c - 1));
      p.arp = Math.min(1, 0.7 + 0.1 * (c - 1));
      p.lift = Math.min(0.85, 0.4 + 0.1 * c);
      p.pipe = 0.3;
    }
    return p;
  }

  /*
   * Write one whole song. Returns { bpm, swing, voices, key, form, bars, pipe, drone,
   * scene, chapter }. rng is any function returning numbers in [0, 1). Without a
   * profile, it writes as it always has.
   */
  function composeSong(rng, profile) {
    const p = profile || DEFAULT_PROFILE;
    /* A pipe song: a chanter over drones in A, its bridge moving to D. */
    const pipe = p.pipe > 0 && rng() < p.pipe;
    const mode = pipe ? 'mixolydian' : pick(rng, p.modes);
    const key = pipe ? PIPE_KEY : { root: pick(rng, p.roots), scale: MODES[mode], mode: mode };
    const bpm = pick(rng, p.bpms);
    const swing = pick(rng, p.swings);
    const voices = {
      lead: pipe ? 'chanter' : pick(rng, p.leadWaves),
      arp: pick(rng, p.arpWaves),
      pad: pick(rng, p.padWaves),
    };
    const carry = {};
    const piped = function (o) {
      if (!pipe) return o;
      o.pipe = true;
      o.carry = carry;
      o.drone = 1;
      return o;
    };
    const arpLevel = function (v) { return v * p.arp; };

    /* Ranges in scale degrees. A chanter has one octave and a note: low G to high A. */
    const verse = makeMaterial(rng, key, 0.4, pipe ? [0, 6] : [2, 9]);
    const chorus = makeMaterial(rng, key, 0.7, pipe ? [2, 7] : [4, 11]);
    const bridgeKey = pipe ? PIPE_D_KEY
      : { root: key.root + pick(rng, [0, 5, -2, 3]), scale: key.scale, mode: mode };
    const bridge = makeMaterial(rng, bridgeKey, 0.55, pipe ? [-3, 4] : [3, 10]);

    /* Grooves per section, so the verse and the chorus feel different. */
    const verseGroove = pick(rng, p.verseGrooves);
    const chorusGrooves = [pick(rng, p.chorusGroovesA), pick(rng, p.chorusGroovesB)];

    const form = pick(rng, p.forms);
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
        section = renderSection(rng, type, mat, key, len, piped({
          pad: 1, arp: arpLevel(0.7), arpFrom: pick(rng, [0, 1, 2]), bass: rng() < 0.5 ? 0.8 : 0,
          bassPattern: BASS_PATTERNS[0], groove: rng() < p.introGroove ? 'light' : null,
        }));
        /* A pipe song opens by quoting the head of the signature theme. */
        if (pipe) {
          const quote = themeBars(key, 0, len, 0.7, true, carry);
          section.forEach(function (bar, b) {
            bar.notes = bar.notes.filter(function (x) { return x.voice !== 'arp'; }).concat(quote[b]);
          });
        }
      } else if (type === 'verse') {
        section = renderSection(rng, type, verse, key, len, piped({
          pad: 0.8, arp: arpLevel(n > 1 ? 0.6 : 0.45), bass: 1, lead: 0.8,
          bassPattern: n > 1 ? pick(rng, BASS_PATTERNS) : verse.bass,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : verse.arp,
          groove: n > 1 && verseGroove === 'light' ? 'half' : verseGroove,
          variation: n > 1 ? 0.35 : 0, fill: nextType === 'chorus', energy: p.energy,
        }));
      } else if (type === 'chorus') {
        const final = n === choruses && choruses > 1;
        /* No lift in a pipe song: a chanter cannot move up a tone. */
        const lift = !pipe && final && rng() < p.lift ? 2 : 0;
        const k = { root: key.root + lift, scale: key.scale, mode: mode };
        section = renderSection(rng, type, chorus, k, len, piped({
          pad: 0.6, arp: arpLevel(1), bass: 1, lead: 1,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : chorus.arp,
          arpUp: n > 1 && rng() < 0.4,
          groove: chorusGrooves[n > 1 ? 1 : 0], variation: n > 1 ? 0.2 : 0,
          fill: !last && nextType !== 'break' && nextType !== 'outro', energy: p.energy,
        }));
      } else if (type === 'bridge') {
        section = renderSection(rng, type, bridge, bridgeKey, len, piped({
          pad: 1, arp: arpLevel(0.7), bass: 1, lead: 0.8, groove: pick(rng, p.bridgeGrooves),
          fill: true, energy: p.energy,
        }));
      } else if (type === 'break') {
        const mat = pick(rng, [verse, chorus]);
        const thin = pick(rng, ['pad-lead', 'bass-arp', 'arp-only']);
        section = renderSection(rng, type, mat, key, len, piped({
          pad: thin === 'pad-lead' ? 1 : 0,
          lead: thin === 'pad-lead' ? 0.6 : 0,
          bass: thin === 'bass-arp' ? 0.9 : 0,
          arp: thin === 'pad-lead' ? 0 : arpLevel(0.8),
          arpPattern: pick(rng, ARP_PATTERNS),
          variation: 0.4,
        }));
      } else {
        section = renderSection(rng, type, chorus, key, len, piped({
          pad: 1, arp: arpLevel(0.6), bass: 0.8, bassPattern: BASS_PATTERNS[0], fade: true, outroHold: true,
        }));
      }
      for (const bar of section) bars.push(bar);
    });

    return {
      bpm: bpm, swing: swing, voices: voices, key: key, form: form, bars: bars,
      pipe: pipe, drone: pipe ? DRONES.slice() : null,
      scene: p.scene, chapter: p.chapter,
    };
  }

  /*
   * The title music: the drones strike in, the chanter plays the signature theme
   * alone, as a solo piper would, then plays it again with the band under it, and
   * the drones carry on a moment after the chanter stops. The harmony, the bass, and
   * the arpeggio are chosen fresh each time round.
   */
  function composeTitle(rng) {
    const key = PIPE_KEY;
    const carry = {};
    const bars = [];
    const harmony = makeMaterial(rng, key, 0.5, [0, 7]);
    const arp = pick(rng, ARP_PATTERNS.filter(function (a) { return a.rate >= 2; }));
    const bassPat = pick(rng, [BASS_PATTERNS[0], BASS_PATTERNS[1], BASS_PATTERNS[6], BASS_PATTERNS[7]]);
    const groove = pick(rng, ['light', 'half', null]);

    /* Two bars of drones alone, as a band strikes in. */
    for (let b = 0; b < 2; b++) {
      bars.push({ section: 'intro', deg: 0, root: key.root, notes: [], drums: [], drone: 1 });
    }

    const solo = themeBars(key, 0, 8, 0.9, true, carry);
    solo.forEach(function (lead, b) {
      bars.push({ section: 'verse', deg: THEME_CHORDS[b], root: key.root, notes: lead, drums: [], drone: 1 });
    });

    const tutti = themeBars(key, 0, 8, 1, true, carry);
    tutti.forEach(function (lead, b) {
      const mat = Object.assign({}, harmony, {
        prog: THEME_CHORDS.slice(b, b + 1).concat([0, 0, 0]),
        second: THEME_CHORDS.slice(b, b + 1).concat([0, 0, 0]),
        bass: bassPat, arp: arp,
      });
      const bar = renderSection(rng, 'chorus', mat, key, 1, {
        pad: 0.8, arp: b < 4 ? 0.5 : 0.8, bass: 0.9, groove: b < 4 ? null : groove,
        fill: false, energy: 0.6, drone: 1,
      })[0];
      bar.deg = THEME_CHORDS[b];
      bar.notes = bar.notes.concat(lead);
      bars.push(bar);
    });

    /* The chanter stops on low A and the drones hold a bar longer. */
    bars.push({ section: 'outro', deg: 0, root: key.root, drums: [], drone: 0.8, notes: [
      { voice: 'pad', midi: key.root + 12, t: 0, len: 16, vel: 0.5 },
      { voice: 'bass', midi: key.root - 12, t: 0, len: 16, vel: 0.6 },
    ] });
    bars.push({ section: 'outro', deg: 0, root: key.root, notes: [], drums: [], drone: 0.5 });

    return {
      bpm: pick(rng, [72, 76]), swing: 0, key: key, pipe: true, drone: DRONES.slice(),
      voices: { lead: 'chanter', arp: pick(rng, ['triangle', 'pulse25']), pad: pick(rng, ['triangle', 'pulse25']) },
      form: ['intro', 'verse', 'chorus', 'outro'], bars: bars, scene: 'title', chapter: 0,
    };
  }

  /* Write the next song for a scene and chapter. */
  function compose(rng, scene, chapter) {
    if (scene === 'title') return composeTitle(rng);
    return composeSong(rng, profileFor(scene, chapter));
  }

  /* ---------------------------------------------------------------- cues

   Short musical answers to what happens in the game, played in the key of whatever
   song is on so they sit inside the music rather than on top of it. The bed dips
   while a cue sounds. Each note: { voice, midi, t, len, vel, grace? } in sixteenths.
  */

  const CUES = ['success', 'star', 'unlock', 'chapter'];

  function composeCue(name, key, pipe) {
    const k = key || PIPE_KEY;
    const lead = function (deg, t, len, vel) {
      let midi = degreeMidi(k, deg, 1);
      while (midi > 88) midi -= 12;
      return { voice: 'lead', midi: midi, t: t, len: len, vel: vel || 1 };
    };
    const pad = function (deg, t, len) {
      return chordMidis(k, deg, 'plain').map(function (m) {
        return { voice: 'pad', midi: m + 12, t: t, len: len, vel: 0.7 };
      });
    };
    let notes;
    if (name === 'success') {
      /* A rising answer that lands on the home note above. */
      notes = [lead(0, 0, 2), lead(2, 2, 2), lead(4, 4, 2), lead(7, 6, 6)].concat(pad(0, 6, 6));
    } else if (name === 'star') {
      /* A quick sparkle up the home chord, high and light. */
      notes = [4, 7, 9, 11].map(function (d, i) {
        let midi = degreeMidi(k, d, 1);
        while (midi > 88) midi -= 12;
        return { voice: 'arp', midi: midi, t: i, len: i === 3 ? 6 : 1, vel: 1 };
      });
    } else if (name === 'unlock') {
      /* The head of the signature theme: something new has opened up. */
      notes = THEME[0].map(function (n) { return lead(n[2], n[0], n[1], 0.9); }).concat(pad(0, 0, 16));
    } else if (name === 'chapter') {
      /* The theme's last two bars, home to A, with the chords under them. */
      notes = [];
      [6, 7].forEach(function (b, i) {
        for (const n of THEME[b]) notes.push(lead(n[2], n[0] + 16 * i, n[1], 1));
        notes = notes.concat(pad(THEME_CHORDS[b], 16 * i, 16));
        notes.push({ voice: 'bass', midi: degreeMidi(k, THEME_CHORDS[b], -1), t: 16 * i, len: 16, vel: 0.8 });
      });
    } else {
      return null;
    }
    if (pipe) {
      const line = notes.filter(function (n) { return n.voice === 'lead'; });
      /* Graces only; the cue's own rests and lengths stay as written. */
      let prev;
      for (const n of line) {
        if (n.t % 4 === 0 || n.midi === prev) {
          const g = graceFor(n.midi);
          if (g !== null) n.grace = g;
        }
        prev = n.midi;
      }
    }
    const steps = notes.reduce(function (m, n) { return Math.max(m, n.t + n.len); }, 0);
    return { name: name, notes: notes, steps: steps };
  }

  /* ------------------------------------------------------------- player

   The signal path, so the mix holds together:

     effects ─ effects volume ──────────────────────────────┐
     pitched voices ─ low-pass ─┐                            ├─ limiter ─ speakers
     drums ─────────────────────┼─ duck ─ music master ──────┘
     drones ─ low-pass ─────────┘             │
     cues ─ low-pass ─────────────────────────┘

   The music master fades the bed in and out and carries the music volume. The duck
   dips the bed while a cue plays, so the cue is heard without being loud. The
   limiter stops the two together from clipping.
  */

  let musicEnabled = false;
  let output = null; /* the limiter everything passes through last */
  let fxGain = null; /* effects volume */
  let musicMaster = null; /* fades the whole bed in and out, and the music volume */
  let musicDuck = null; /* dips the bed under a cue */
  let musicTonal = null; /* low-pass for everything with a pitch */
  let cueBus = null; /* cues, above the duck */
  let musicTimer = null;
  let musicNextTime = 0;
  let song = null;
  let songBar = 0;
  let songStep = 0;
  let noiseBuffer = null;
  let drones = null; /* { midis, gain, oscs } while drones sound */
  let scene = 'level';
  let chapter = 1;
  let sceneChanged = false;
  const pulseWaves = Object.create(null);

  const VOLUME_KEY = 'splice.volume.v1';
  const volume = { music: 0.8, effects: 1 };

  /* Level and envelope per voice: [level, attack, release] in gain and seconds. */
  const VOICE = {
    bass: [0.075, 0.01, 0.06],
    pad: [0.022, 0.2, 0.3],
    arp: [0.022, 0.004, 0.04],
    lead: [0.034, 0.01, 0.08],
  };
  /* A chanter speaks at once and runs each note into the next. */
  const CHANTER_ENV = [0.04, 0.004, 0.015];
  const GRACE_LENGTH = 0.032; /* seconds: a gracenote is felt more than heard */
  const DRONE_LEVEL = 0.013; /* per drone reed */
  const DUCK = 0.45; /* how far the bed dips under a cue */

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

  function volumeRead() {
    try {
      const raw = JSON.parse(globalThis.localStorage.getItem(VOLUME_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        if (typeof raw.music === 'number') volume.music = clamp(raw.music, 0, 1);
        if (typeof raw.effects === 'number') volume.effects = clamp(raw.effects, 0, 1);
      }
    } catch (e) {
      /* Unreadable or unavailable: keep the defaults. */
    }
  }

  function volumeWrite() {
    try {
      globalThis.localStorage.setItem(VOLUME_KEY, JSON.stringify(volume));
    } catch (e) {
      /* Nothing to do: the setting simply will not survive a reload. */
    }
  }

  /* The last stage before the speakers: a gentle limiter shared by music and effects. */
  function out(audio) {
    if (output) return output;
    if (audio.createDynamicsCompressor) {
      output = audio.createDynamicsCompressor();
      /* A limiter, not a squeeze: it only touches the loudest peaks. A low threshold
         would also bring in the compressor's own make-up gain and lift everything. */
      output.threshold.setValueAtTime(-4, audio.currentTime);
      output.knee.setValueAtTime(0, audio.currentTime);
      output.ratio.setValueAtTime(20, audio.currentTime);
      output.attack.setValueAtTime(0.003, audio.currentTime);
      output.release.setValueAtTime(0.25, audio.currentTime);
    } else {
      output = audio.createGain();
    }
    output.connect(audio.destination);
    return output;
  }

  function effectsBus(audio) {
    if (fxGain) return fxGain;
    fxGain = audio.createGain();
    fxGain.gain.setValueAtTime(volume.effects, audio.currentTime);
    fxGain.connect(out(audio));
    return fxGain;
  }

  function musicBus(audio) {
    if (musicMaster) return musicMaster;
    const t = audio.currentTime;
    musicMaster = audio.createGain();
    musicMaster.gain.value = 0;
    musicMaster.connect(out(audio));
    musicDuck = audio.createGain();
    musicDuck.gain.setValueAtTime(1, t);
    musicDuck.connect(musicMaster);
    musicTonal = audio.createBiquadFilter();
    musicTonal.type = 'lowpass';
    musicTonal.frequency.setValueAtTime(2600, t);
    musicTonal.connect(musicDuck);
    cueBus = audio.createBiquadFilter();
    cueBus.type = 'lowpass';
    cueBus.frequency.setValueAtTime(3400, t);
    cueBus.connect(musicMaster);
    return musicMaster;
  }

  function musicTarget() {
    return MUSIC_LEVEL * volume.music;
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

  /* A bright, nasal reed with strong upper partials, standing in for a chanter. */
  const CHANTER_PARTIALS = [0, 1, 0.8, 0.62, 0.7, 0.42, 0.46, 0.26, 0.3, 0.16, 0.18, 0.1, 0.1];
  function chanterWave(audio) {
    if (pulseWaves.chanter) return pulseWaves.chanter;
    const real = new Float32Array(CHANTER_PARTIALS.length);
    const imag = new Float32Array(CHANTER_PARTIALS);
    pulseWaves.chanter = audio.createPeriodicWave(real, imag);
    return pulseWaves.chanter;
  }

  function setWave(audio, osc, wave) {
    if (wave === 'pulse25') osc.setPeriodicWave(pulseWave(audio, 0.25));
    else if (wave === 'pulse12') osc.setPeriodicWave(pulseWave(audio, 0.125));
    else if (wave === 'chanter') osc.setPeriodicWave(chanterWave(audio));
    else osc.type = wave;
  }

  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function musicNote(audio, voice, wave, midi, start, length, vel, dest) {
    const chanter = wave === 'chanter';
    const spec = chanter ? CHANTER_ENV : VOICE[voice];
    const level = spec[0] * vel * (wave === 'triangle' ? 1.6 : wave === 'sawtooth' ? 0.7 : 1);
    const attack = Math.min(spec[1], length * 0.4);
    const release = Math.min(spec[2], length * 0.5);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    setWave(audio, osc, wave);
    osc.frequency.setValueAtTime(midiHz(midi), start);
    /* A touch of vibrato on long lead notes, so they sing rather than drone. A chanter
       holds its pitch steady, so it gets none. */
    if (voice === 'lead' && !chanter && length > 0.4) {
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
    gain.connect(dest || musicTonal);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  /* A note with its gracenote, if it has one: the grace takes its time from the note. */
  function musicVoiced(audio, n, wave, start, length, dest) {
    if (n.grace && length > GRACE_LENGTH * 2) {
      musicNote(audio, n.voice, wave, n.grace, start, GRACE_LENGTH, n.vel * 0.9, dest);
      musicNote(audio, n.voice, wave, n.midi, start + GRACE_LENGTH, length - GRACE_LENGTH, n.vel, dest);
    } else {
      musicNote(audio, n.voice, wave, n.midi, start, length, n.vel, dest);
    }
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
    gain.connect(musicDuck);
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

  /* ---------------------------------------------------------------- drones

   Held reeds under a pipe song: one bass drone and two tenors, the tenors a hair
   apart so they beat slowly, as real drones do when not quite locked. They run on
   across bars and across songs that share them, and only the level moves.
  */

  function droneStart(audio, midis, when) {
    if (drones && drones.midis.join() === midis.join()) return;
    droneStop(when);
    const gain = audio.createGain();
    gain.gain.value = 0; /* silent from the start: a gain node begins at full level */
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, when);
    gain.connect(filter);
    filter.connect(musicDuck);
    const oscs = [];
    const reeds = [[midis[0], 0], [midis[1], -2], [midis[1], 2]]; /* bass, tenor, tenor */
    for (const r of reeds) {
      const osc = audio.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiHz(r[0]), when);
      osc.detune.setValueAtTime(r[1], when);
      osc.connect(gain);
      osc.start(when);
      oscs.push(osc);
    }
    drones = { midis: midis.slice(), gain: gain, oscs: oscs };
  }

  function droneLevel(when, level) {
    if (!drones) return;
    const g = drones.gain.gain;
    /* Hold whatever level the drones have reached, then glide to the new one. */
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(when);
    else g.cancelScheduledValues(when);
    g.setTargetAtTime(level * DRONE_LEVEL, when, 0.25);
  }

  function droneStop(when) {
    if (!drones) return;
    const d = drones;
    drones = null;
    const t = Math.max(when, ctx ? ctx.currentTime : when);
    if (d.gain.gain.cancelAndHoldAtTime) d.gain.gain.cancelAndHoldAtTime(t);
    else d.gain.gain.cancelScheduledValues(t);
    d.gain.gain.setTargetAtTime(0, t, 0.15);
    for (const o of d.oscs) o.stop(t + 1);
  }

  /* Hand every note that starts on this sixteenth to the audio clock. */
  function musicScheduleStep(audio, when, stepLen) {
    const bar = song.bars[songBar];
    if (songStep === 0) {
      if (song.drone) {
        droneStart(audio, song.drone, when);
        droneLevel(when, bar.drone || 0);
      } else if (drones) {
        droneStop(when);
      }
    }
    for (const n of bar.notes) {
      if (n.t !== songStep) continue;
      const wave = n.voice === 'bass' ? 'triangle' : song.voices[n.voice];
      musicVoiced(audio, n, wave, when, n.len * stepLen * (wave === 'chanter' ? 1 : 0.95));
    }
    for (const d of bar.drums) {
      if (d.t === songStep) musicDrum(audio, d.kind, when, d.vel);
    }
  }

  function newSong() {
    song = compose(Math.random, scene, chapter);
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
      /* A new scene takes over on the next beat, after a beat of breath. */
      if (sceneChanged && songStep % 4 === 0) {
        sceneChanged = false;
        songStep = STEPS_PER_BAR;
        songBar = song.bars.length - 1;
        droneLevel(musicNextTime, 0);
      }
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
    sceneChanged = false;
    if (musicMaster && ctx) {
      const t = ctx.currentTime;
      musicMaster.gain.cancelScheduledValues(t);
      musicMaster.gain.setValueAtTime(musicMaster.gain.value, t);
      musicMaster.gain.linearRampToValueAtTime(0, t + 0.15);
      droneStop(t + 0.15);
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
    bus.gain.linearRampToValueAtTime(musicTarget(), t + 0.4);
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

  /* ------------------------------------------------------------ the hooks */

  /*
   * Tell the music where the player is: 'title', 'map', 'level', or 'study' (quiet
   * music for reading, such as the lab book). For a level, opts.chapter is the
   * chapter number, from 1. The change waits for the next beat, so the music never
   * cuts off mid-note. Safe to call before the music starts, and as often as
   * you like: calling it with the scene already playing changes nothing.
   */
  function setScene(name, opts) {
    const next = SCENES.indexOf(name) >= 0 ? name : 'level';
    const nextChapter = opts && opts.chapter !== undefined ? chapterOf(opts.chapter) : chapter;
    const changed = next !== scene || (next === 'level' && nextChapter !== chapter);
    scene = next;
    chapter = nextChapter;
    if (changed && song) sceneChanged = true;
    return { scene: scene, chapter: chapter };
  }

  function getScene() {
    return { scene: scene, chapter: chapter };
  }

  /* What is playing, for anything that wants to show or follow it. Null when silent. */
  function nowPlaying() {
    if (!song || musicTimer === null) return null;
    const bar = song.bars[Math.min(songBar, song.bars.length - 1)];
    return {
      scene: song.scene, chapter: song.chapter, pipe: !!song.pipe, bpm: song.bpm,
      key: currentKey(), section: bar ? bar.section : null, bar: songBar, bars: song.bars.length,
    };
  }

  /* The key the music is in right now, for a cue to match. */
  function currentKey() {
    if (!song) return null;
    const bar = song.bars[Math.min(songBar, song.bars.length - 1)];
    const mode = (bar && bar.mode) || song.key.mode;
    return { root: bar ? bar.root : song.key.root, scale: MODES[mode], mode: mode };
  }

  /*
   * Play a short musical cue in the key of the music: 'success', 'star', 'unlock', or
   * 'chapter'. The bed dips under it. Returns true when it played, and false when the
   * music is off or the cue is unknown, so a caller can fall back to a sound effect:
   *
   *   if (!Splice.audio.cue('star')) Splice.audio.play('success');
   */
  function cue(name) {
    if (!musicEnabled || musicTimer === null || !song) return false;
    const audio = context();
    if (!audio || !musicMaster) return false;
    const spec = composeCue(name, currentKey(), song.pipe);
    if (!spec) return false;
    const stepLen = 60 / song.bpm / 4;
    /* Start on the next eighth note of the music, so the cue falls in time with it. */
    const start = Math.max(audio.currentTime + 0.02, musicNextTime + (songStep % 2 ? stepLen : 0));
    const end = start + spec.steps * stepLen;
    musicDuck.gain.cancelScheduledValues(start - 0.05);
    musicDuck.gain.setTargetAtTime(DUCK, start - 0.05, 0.03);
    musicDuck.gain.setTargetAtTime(1, end, 0.2);
    for (const n of spec.notes) {
      const wave = n.voice === 'bass' ? 'triangle' : song.voices[n.voice] || 'pulse25';
      musicVoiced(audio, n, wave, start + n.t * stepLen, n.len * stepLen * 0.95, cueBus);
    }
    return true;
  }

  /* Music and effects volume, each 0 to 1, remembered when storage works. */
  function setMusicVolume(v) {
    volume.music = clamp(Number(v) || 0, 0, 1);
    volumeWrite();
    if (musicMaster && ctx && musicTimer !== null) {
      musicMaster.gain.cancelScheduledValues(ctx.currentTime);
      musicMaster.gain.setTargetAtTime(musicTarget(), ctx.currentTime, 0.05);
    }
    return volume.music;
  }

  function setEffectsVolume(v) {
    volume.effects = clamp(Number(v) || 0, 0, 1);
    volumeWrite();
    if (fxGain && ctx) fxGain.gain.setTargetAtTime(volume.effects, ctx.currentTime, 0.05);
    return volume.effects;
  }

  function getVolume() {
    return { music: volume.music, effects: volume.effects };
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
    setScene: setScene,
    getScene: getScene,
    nowPlaying: nowPlaying,
    cue: cue,
    setMusicVolume: setMusicVolume,
    setEffectsVolume: setEffectsVolume,
    getVolume: getVolume,
    names: Object.keys(SOUNDS),
    scenes: SCENES.slice(),
    cues: CUES.slice(),
    /* The composer, exposed for the tests. Pure: no audio, no DOM. */
    composer: {
      composeSong: composeSong, composeTitle: composeTitle, composeCue: composeCue,
      compose: compose, profileFor: profileFor, makeRng: makeRng,
      STEPS_PER_BAR: STEPS_PER_BAR, CHANTER: CHANTER, DRONES: DRONES, THEME: THEME,
      PIPE_KEY: PIPE_KEY, MODES: MODES,
    },
  };
});
