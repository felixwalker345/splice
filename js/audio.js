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
 * setScene('title' | 'map' | 'level' | 'study' | 'battle', { chapter }), cue('success' |
 * 'star' | 'unlock' | 'chapter' | 'levelup' | 'victory' | 'alarm'), nowPlaying(), and
 * setMusicVolume and setEffectsVolume. The README's music section says what each does.
 *
 * The music is written in the style of the old handheld monster-collecting RPGs: two
 * pulse leads, a wavetable bass, noise drums, bright town and route tunes, fast minor
 * battles, and short fanfares. The style only: every note is original to this game.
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
  /* Sound effects are on until the player turns them off (rule 11: every action answers). */
  let muted = false;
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
    /* js/juice.js: the payoff moments. Stars climb a major triad, coins chink, a run
       winds up before the polymerase sets off, and a promotion gets a fanfare. */
    star1: [[784, 0, 70, 0.14], [1175, 50, 140, 0.12]],
    star2: [[988, 0, 70, 0.14], [1480, 50, 150, 0.12]],
    star3: [[1175, 0, 70, 0.15], [1568, 50, 90, 0.13], [2349, 120, 260, 0.11]],
    miss: [[196, 0, 70, 0.10]],
    coin: [[1319, 0, 45, 0.10], [1976, 40, 110, 0.09]],
    charge: [[262, 0, 40, 0.08], [330, 35, 40, 0.09], [392, 70, 40, 0.10], [523, 105, 70, 0.11]],
    flare: [
      [392, 0, 110, 0.14], [523, 100, 110, 0.14], [659, 200, 110, 0.15],
      [784, 300, 90, 0.15], [659, 390, 80, 0.13], [784, 470, 120, 0.15], [1047, 590, 420, 0.16],
    ],
  };

  function read() {
    try {
      const stored = globalThis.localStorage.getItem(KEY);
      if (stored === 'false') return false;
      if (stored === 'true') return true;
    } catch (e) {
      /* Storage unavailable. Keep the first load default: effects on. */
    }
    return false;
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

  /*
   * Rule 11: every click answers. Screens that play their own sound keep it; any other
   * button, part or toggle gets the plain press, so nothing in the game is silent.
   * lastAsked is set by every play() and cue(), muted or not, so a screen's own sound
   * is never doubled.
   */
  let lastAsked = 0;
  const ANSWERS = 'button, [role="button"], [data-part], summary, select, ' +
    'input[type="checkbox"], input[type="radio"], .chem, .node';

  function answerClicks(doc) {
    if (!doc || typeof doc.addEventListener !== 'function' || doc.__spliceAnswers) return false;
    doc.__spliceAnswers = true;
    doc.addEventListener('click', function (event) {
      const target = event.target && event.target.closest ? event.target.closest(ANSWERS) : null;
      if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
      const asked = lastAsked;
      globalThis.setTimeout(function () {
        if (lastAsked === asked) play('press');
      }, 0);
    }, true); /* capture: note the count before the screen's own handler can play */
    return true;
  }

  function init() {
    if (globalThis.document) answerClicks(globalThis.document);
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
    lastAsked += 1;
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
      gain.gain.value = 0; /* silent until its start: see musicNote */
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


  /*
   * Footsteps in the walk-around rooms: a short knock of filtered noise, pitched by
   * what you are walking on. Quiet, and under the effects volume like every sound.
   */
  const SURFACES = { wood: [900, 0.06], tile: [2400, 0.045], stone: [1500, 0.05], grass: [520, 0.04], carpet: [320, 0.05] };
  function step(surface) {
    if (muted) return;
    const spec = SURFACES[surface] || SURFACES.wood;
    const audio = context();
    if (!audio || audio.state === 'suspended') return;
    const now = audio.currentTime;
    const src = audio.createBufferSource();
    src.buffer = noise(audio);
    const band = audio.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = spec[0] * (0.9 + Math.random() * 0.2);
    band.Q.value = 1.4;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(spec[1], now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.07);
    src.connect(band); band.connect(gain); gain.connect(effectsBus(audio));
    src.start(now); src.stop(now + 0.08);
  }

  /*
   * Decor answering a poke (js/world-fidget.js): small sounds made of filtered noise and
   * plain tones. Each kind is a list of hits: ['n', start ms, length ms, filter, Hz, Q, level, end Hz]
   * for noise, ['t', start ms, length ms, wave, Hz, end Hz, level] for a tone.
   */
  const FIDGETS = {
    rustle: [['n', 0, 70, 'highpass', 3200, 0.7, 0.07], ['n', 80, 60, 'highpass', 4200, 0.7, 0.05], ['n', 150, 90, 'highpass', 3600, 0.7, 0.06]],
    tick: [['n', 0, 25, 'bandpass', 3200, 9, 0.5], ['n', 500, 25, 'bandpass', 2300, 9, 0.5], ['n', 1000, 25, 'bandpass', 3200, 9, 0.5], ['n', 1500, 25, 'bandpass', 2300, 9, 0.5]],
    creak: [['n', 0, 80, 'lowpass', 260, 1, 0.16], ['t', 40, 260, 'sawtooth', 150, 105, 0.025]],
    thud: [['n', 0, 90, 'lowpass', 320, 1, 0.2], ['n', 110, 70, 'lowpass', 260, 1, 0.12]],
    knock: [['n', 0, 40, 'bandpass', 700, 3, 0.25], ['n', 160, 40, 'bandpass', 650, 3, 0.25]],
    clank: [['n', 0, 60, 'bandpass', 1800, 4, 0.2], ['t', 0, 120, 'square', 610, 600, 0.03], ['t', 30, 160, 'square', 870, 860, 0.02]],
    whirr: [['n', 0, 280, 'bandpass', 500, 5, 0.18, 1500]],
    jingle: [['t', 0, 90, 'sine', 2600, 2600, 0.05], ['t', 60, 90, 'sine', 3100, 3100, 0.05], ['t', 130, 120, 'sine', 2850, 2850, 0.05], ['t', 200, 140, 'sine', 3300, 3300, 0.04]],
    plop: [['t', 0, 110, 'sine', 900, 240, 0.12], ['n', 20, 120, 'highpass', 2500, 0.7, 0.03]],
    tap: [['n', 0, 30, 'bandpass', 1300, 5, 0.25], ['n', 120, 30, 'bandpass', 1200, 5, 0.18]],
    hum: [['t', 0, 600, 'sine', 110, 112, 0.08], ['t', 0, 600, 'sine', 220, 221, 0.03]],
    ting: [['t', 0, 450, 'sine', 1760, 1755, 0.07], ['t', 0, 300, 'sine', 2640, 2635, 0.025]],
    squeak: [['t', 0, 160, 'sine', 2100, 2500, 0.04], ['t', 180, 120, 'sine', 2300, 2000, 0.035]],
    steam: [['n', 0, 280, 'highpass', 5000, 0.7, 0.05, 7000]],
    page: [['n', 0, 220, 'bandpass', 1400, 0.9, 0.09, 4800], ['n', 200, 60, 'lowpass', 900, 1, 0.06]],
    shutter: [['n', 0, 18, 'bandpass', 3400, 6, 0.35], ['n', 70, 26, 'bandpass', 2300, 6, 0.28], ['t', 110, 140, 'sine', 1320, 1320, 0.02]],
  };
  function fidget(kind) {
    lastAsked += 1;
    if (muted) return;
    const spec = FIDGETS[kind];
    const audio = spec && context();
    if (!audio) return;
    if (audio.state === 'suspended' && audio.resume) audio.resume();
    const now = audio.currentTime;
    for (const h of spec) {
      const start = now + h[1] / 1000, len = h[2] / 1000, gain = audio.createGain();
      let src;
      if (h[0] === 'n') {
        src = audio.createBufferSource();
        src.buffer = noise(audio);
        const f = audio.createBiquadFilter();
        f.type = h[3]; f.Q.value = h[5];
        f.frequency.setValueAtTime(h[4], start);
        if (h[7]) f.frequency.linearRampToValueAtTime(h[7], start + len);
        src.connect(f); f.connect(gain);
        gain.gain.setValueAtTime(0, now);
        gain.gain.setValueAtTime(h[6], start);
      } else {
        src = audio.createOscillator();
        src.type = h[3];
        src.frequency.setValueAtTime(h[4], start);
        src.frequency.linearRampToValueAtTime(h[5], start + len);
        src.connect(gain);
        gain.gain.setValueAtTime(0, now);
        gain.gain.setValueAtTime(h[6], start + 0.003);
      }
      gain.gain.exponentialRampToValueAtTime(0.0005, start + len);
      gain.connect(effectsBus(audio));
      src.start(start); src.stop(start + len + 0.02);
    }
  }

  /* Rain: a soft bed of filtered noise while it is raining and you can hear it. */
  let rainNodes = null;
  function rain(on, level) {
    const audio = context();
    if (!audio) return;
    const want = on && !muted;
    if (want && !rainNodes) {
      const src = audio.createBufferSource();
      src.buffer = noise(audio); src.loop = true;
      const lo = audio.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 1600;
      const hi = audio.createBiquadFilter(); hi.type = 'highpass'; hi.frequency.value = 380;
      const gain = audio.createGain(); gain.gain.value = 0;
      src.connect(lo); lo.connect(hi); hi.connect(gain); gain.connect(effectsBus(audio));
      src.start();
      rainNodes = { src: src, gain: gain };
    }
    if (!rainNodes) return;
    const target = want ? 0.018 * (level || 1) : 0;
    rainNodes.gain.gain.setTargetAtTime(target, audio.currentTime, 0.4);
    if (!want) {
      const old = rainNodes; rainNodes = null;
      globalThis.setTimeout(function () { try { old.src.stop(); } catch (e) { /* already stopped */ } }, 2000);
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
  const MUSIC_LEVEL = 1.45; /* master: the voices are quiet, so this brings the bed back to where it sat, under the effects */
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
    lydian: [0, 2, 4, 6, 7, 9, 11],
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

  /*
   * The handheld sound. Old handheld consoles had two pulse channels, one small
   * wavetable channel, and a noise channel, and the monster-collecting RPGs written
   * for them leaned on exactly that: a bright pulse lead, a thinner pulse answering
   * it a third below or running fast arpeggios, a bouncing wavetable bass, and
   * noise for drums. The music here is written for the same four voices. It borrows
   * the sound and the habits of that era, never a tune from it.
   */
  const LEAD_WAVES = ['square', 'pulse25', 'pulse25', 'square'];
  const ARP_WAVES = ['pulse12', 'pulse25', 'pulse12'];
  const PAD_WAVES = ['pulse12', 'pulse25'];
  const HARM_WAVES = ['pulse12', 'pulse25'];

  /*
   * Melody rhythms, one bar each. A positive number is a note that many sixteenths
   * long, a negative one a rest. Bouncy, dotted, and syncopated, the way a town or a
   * route tune skips along, and each hook keeps one rhythm so it is easy to hum.
   */
  const RHYTHMS_CALM = [
    [4, 2, 2, 4, 4], [6, 2, 4, 4], [4, 4, 8], [3, 3, 2, 8], [8, 4, 4], [4, 2, 2, 8], [-2, 2, 4, 4, 4],
  ];
  const RHYTHMS_BUSY = [
    [3, 3, 2, 4, 4], [2, 2, 2, 2, 4, 4], [-2, 2, 2, 2, 4, 4], [3, 3, 2, 2, 2, 4], [2, 2, 4, 2, 2, 4],
    [4, 2, 2, 2, 2, 4], [1, 1, 2, 4, 2, 2, 4], [3, 3, 4, 2, 4], [2, 4, 2, 4, 4],
  ];

  /* Chord progressions for the bright map and route songs, as scale degrees. */
  const PROGRESSIONS_BRIGHT = [
    [0, 3, 4, 0], [0, 5, 3, 4], [3, 4, 2, 5], [0, 4, 5, 3], [0, 3, 0, 4], [0, 6, 3, 0],
    [0, 2, 3, 4], [5, 3, 4, 0], [0, 3, 5, 4], [3, 0, 4, 0], [0, 4, 3, 4], [0, 5, 1, 4],
  ];
  /* And for the battles: minor, with the five chord turned major to drive home. */
  const PROGRESSIONS_BATTLE = [
    [0, 5, 6, 0], [0, 3, 4, 0], [0, 6, 5, 4], [0, 0, 5, 6], [0, 3, 6, 4], [5, 6, 0, 0], [0, 5, 3, 4],
  ];

  /* Bass lines for the wavetable channel, the bounce under every handheld tune. */
  const BASS_BOUNCE = [
    [[0, 2, 'r'], [2, 2, 'o'], [4, 2, 'r'], [6, 2, 'o'], [8, 2, 'r'], [10, 2, 'o'], [12, 2, 'r'], [14, 2, 'o']],
    [[0, 2, 'r'], [2, 2, 'f'], [4, 2, 'o'], [6, 2, 'f'], [8, 2, 'r'], [10, 2, 'f'], [12, 2, 'o'], [14, 2, 'a']],
    [[0, 3, 'r'], [3, 1, 'r'], [4, 2, 'o'], [6, 2, 'f'], [8, 3, 'r'], [11, 1, 'r'], [12, 2, 'o'], [14, 2, 'a']],
    [[0, 2, 'r'], [2, 2, 'r'], [4, 2, 'f'], [6, 2, 'r'], [8, 2, 'o'], [10, 2, 'r'], [12, 2, 'f'], [14, 2, 't']],
    [[0, 4, 'r'], [4, 2, 'f'], [6, 2, 'o'], [8, 4, 'r'], [12, 2, 'f'], [14, 2, 'a']],
  ];
  /* A battle bass: running sixteenths, the engine under the fight. */
  const BASS_BATTLE = [
    [[0, 1, 'r'], [1, 1, 'r'], [2, 1, 'o'], [3, 1, 'r'], [4, 1, 'r'], [5, 1, 'r'], [6, 1, 'o'], [7, 1, 'r'],
      [8, 1, 'r'], [9, 1, 'r'], [10, 1, 'o'], [11, 1, 'r'], [12, 1, 'f'], [13, 1, 'f'], [14, 1, 'o'], [15, 1, 'a']],
    [[0, 1, 'r'], [1, 1, 'o'], [2, 1, 'r'], [3, 1, 'o'], [4, 1, 'r'], [5, 1, 'o'], [6, 1, 'r'], [7, 1, 'o'],
      [8, 1, 'f'], [9, 1, 'o'], [10, 1, 'f'], [11, 1, 'o'], [12, 1, 'r'], [13, 1, 'o'], [14, 1, 't'], [15, 1, 'a']],
    [[0, 2, 'r'], [2, 1, 'r'], [3, 1, 'r'], [4, 2, 'o'], [6, 1, 'r'], [7, 1, 'r'], [8, 2, 'f'], [10, 1, 'r'],
      [11, 1, 'r'], [12, 2, 'o'], [14, 2, 'a']],
  ];

  /* Noise-channel grooves for the faster songs. */
  Object.assign(GROOVES, {
    march: { kick: 'x.......x.......', snare: '....x.......x.xx', hat: 'x.x.x.x.x.x.x.x.' },
    route: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx' },
    battle: { kick: 'x..x..x.x..x..x.', snare: '....x..x....x.xx', hat: 'oxxxoxxxoxxxoxxx' },
    charge: { kick: 'x.x.x.x.x.x.x.x.', snare: '....x.......x.x.', hat: 'xxxxxxxxxxxxxxxx' },
  });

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
    /* A rhythm from the table: the bar's shape is set first, then the pitches walk it. */
    const rhythm = pick(rng, density > 0.6 ? RHYTHMS_BUSY : RHYTHMS_CALM);
    for (const step of rhythm) {
      const len = Math.min(Math.abs(step), STEPS_PER_BAR - t);
      if (len <= 0) break;
      if (step > 0) notes.push({ t: t, len: len, deg: deg });
      /* Small steps mostly, and now and then a leap up, as a hook likes to. */
      deg = bounce(deg + pick(rng, [-2, -1, -1, 1, 1, 2, 2, 4, -3]), lo, hi);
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
  function makeMaterial(rng, key, density, range, style) {
    const st = style || {};
    const prog = sanitise(key, pick(rng, st.progressions || PROGRESSIONS_BRIGHT));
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
      bass: pick(rng, st.bass || BASS_BOUNCE),
      arp: pick(rng, ARP_PATTERNS),
      padStyle: pick(rng, st.padStyles || ['off', 'off', 'stab', 'pulse']),
      colour: pick(rng, st.colours || ['plain', 'plain', 'plain', 'sus']),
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

  /* ------------------------------------------------------------- the theme */

  /*
   * The signature theme: eight bars of slow air, original to this project. Each note
   * is [step, length, degree] with 0 the home note, 7 the octave above, and -1 the
   * note below. Three ideas: the climb up the home chord that opens bars 1 and 5, the
   * fall from the top that answers it, and a first half that rests on the fifth
   * against a second that comes home. The chords under it are degrees of the same
   * key, bar by bar. The title plays it in D major.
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

  const TITLE_KEY = { root: 50, scale: MODES.ionian, mode: 'ionian' };

  /* Theme bars as lead notes in a key. */
  function themeBars(key, from, to, vel) {
    const out = [];
    for (let b = from; b < to; b++) {
      const lead = THEME[b].map(function (n) {
        return { voice: 'lead', midi: degreeMidi(key, n[2], 1), t: n[0], len: n[1], vel: vel };
      });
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
        /* 'off' is the off-beat chop of a town tune: a short chord on every 'and'. */
        const hits = style === 'stab' ? [[0, 2], [6, 2], [10, 3]] : style === 'pulse' ? [[0, 3], [4, 3], [8, 3], [12, 3]]
          : style === 'off' ? [[2, 1], [6, 1], [10, 1], [14, 1]] : [[0, 16]];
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
          /* The second pulse channel shadows the tune a third below, in the key, the
             twin-lead sound of a handheld chorus. Short notes stay single. */
          if (opts.harm && n.len >= 2) {
            let h = degreeMidi(key, d - 2, 1);
            while (h > midi) h -= 12;
            if (h >= 48) notes.push({ voice: 'harm', midi: h, t: n.t, len: n.len, vel: opts.harm * fade });
          }
        }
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
      });
    }
    return out;
  }

  /* ------------------------------------------------------------ profiles

   What the composer is asked to write depends on where the player is, the way a
   handheld monster RPG gives every place its own tune. A scene and, for a level or
   a battle, a chapter number pick a profile: the keys, tempos, grooves, sounds, and
   how much energy a song has.

     map     a bright, bouncing town tune that opens by quoting the title's theme
     level   a route tune: brisk, major, skipping along, and quicker each chapter
     battle  a chapter's boss, or any level with chaos on: minor, fast, a running
             bass, and an intro that climbs into the fight
     study   a quiet rest-stop tune for reading the lab book, with no drums at all
  */

  const SCENES = ['title', 'map', 'level', 'study', 'battle'];
  const MAX_CHAPTER = 8;
  const MIN_SECONDS = 126; /* a song runs at least this long before the next is written */

  /* The route-tune profile. composeSong(rng) with no profile gets this. */
  const DEFAULT_PROFILE = {
    scene: null, chapter: 0,
    modes: ['ionian', 'ionian', 'ionian', 'mixolydian'], roots: [48, 50, 52, 53, 55],
    bpms: [116, 120, 124, 128], swings: [0, 0, 0, 0.08],
    leadWaves: LEAD_WAVES, arpWaves: ARP_WAVES, padWaves: PAD_WAVES, harmWaves: HARM_WAVES,
    verseGrooves: ['route', 'half', 'skip'],
    chorusGroovesA: ['groove', 'four', 'route'],
    chorusGroovesB: ['busy', 'skip', 'route', 'march'],
    bridgeGrooves: ['half', 'march', 'light'],
    introGroove: 0.6, forms: FORMS, energy: 1, arp: 1, harm: 0.75, lift: 0.6, quote: false,
    style: { progressions: PROGRESSIONS_BRIGHT, bass: BASS_BOUNCE, padStyles: ['off', 'off', 'stab', 'pulse'] },
    battleIntro: false,
    /* Walk-around places (js/music-places.js): the place's motif, the quiet after a
       song, the room the music sits in, its level, and how often a phrase drops a layer. */
    motif: null, rest: null, space: null, level: 1, breathe: 0.15, place: null,
  };

  function chapterOf(n) {
    const c = Math.floor(Number(n));
    return isFinite(c) ? clamp(c, 1, MAX_CHAPTER) : 1;
  }

  /* The profile for a scene, and for a level or battle its chapter. Unknown scenes play as levels. */
  function profileFor(scene, chapter, mood) {
    const p = Object.assign({}, DEFAULT_PROFILE);
    const s = SCENES.indexOf(scene) >= 0 ? scene : 'level';
    p.scene = s;
    if (s === 'map') {
      p.modes = ['ionian', 'ionian', 'mixolydian'];
      p.bpms = [104, 108, 112];
      p.swings = [0, 0.1];
      p.verseGrooves = ['light', 'half'];
      p.chorusGroovesA = ['half', 'shuffle'];
      p.chorusGroovesB = ['groove', 'shuffle'];
      p.bridgeGrooves = ['light', 'half'];
      p.energy = 0.7;
      p.arp = 0.8;
      p.harm = 0.6;
      p.lift = 0.3;
      p.quote = true;
    } else if (s === 'study') {
      p.modes = ['ionian', 'mixolydian', 'dorian'];
      p.bpms = [72, 76, 80];
      p.swings = [0];
      p.leadWaves = ['triangle', 'pulse25', 'pulse12'];
      p.arpWaves = ['pulse12'];
      p.verseGrooves = [null];
      p.chorusGroovesA = [null];
      p.chorusGroovesB = [null];
      p.bridgeGrooves = [null];
      p.introGroove = 0;
      p.energy = 0;
      p.arp = 0.6;
      p.harm = 0.4;
      p.lift = 0;
      p.style = { progressions: PROGRESSIONS_BRIGHT, bass: [BASS_PATTERNS[1], BASS_PATTERNS[6], BASS_PATTERNS[7]], padStyles: ['pulse', 'stab'] };
    } else if (s === 'battle') {
      const c = chapterOf(chapter);
      p.chapter = c;
      p.modes = ['aeolian', 'aeolian', 'dorian'];
      p.roots = [45, 47, 48, 50, 52];
      p.bpms = [150, 156, 162].map(function (b) { return Math.min(176, b + 2 * (c - 1)); });
      p.swings = [0];
      p.leadWaves = ['square', 'pulse25'];
      p.verseGrooves = ['battle', 'busy'];
      p.chorusGroovesA = ['battle', 'charge'];
      p.chorusGroovesB = ['charge', 'battle'];
      p.bridgeGrooves = ['march', 'busy'];
      p.introGroove = 1;
      p.energy = 1;
      p.arp = 1;
      p.harm = 0.8;
      p.lift = 0.85;
      p.style = { progressions: PROGRESSIONS_BATTLE, bass: BASS_BATTLE, padStyles: ['stab', 'pulse'], colours: ['leading'] };
      p.battleIntro = true;
    } else if (s === 'level' || s === 'title') {
      const c = chapterOf(chapter);
      p.chapter = c;
      /* Each chapter a little quicker, from a stroll to a run. */
      p.bpms = [112, 116, 120].map(function (b) { return Math.min(144, b + 4 * (c - 1)); });
      p.swings = c < 3 ? [0, 0, 0.08] : DEFAULT_PROFILE.swings;
      if (c === 1) {
        p.leadWaves = ['pulse25', 'square'];
        p.verseGrooves = ['light', 'light', 'half'];
        p.chorusGroovesA = ['half', 'groove'];
        p.chorusGroovesB = ['groove', 'four'];
        p.bridgeGrooves = ['light', 'half'];
      } else if (c === 2) {
        p.verseGrooves = ['light', 'half', 'route'];
        p.chorusGroovesA = ['groove', 'four', 'route'];
        p.chorusGroovesB = ['skip', 'groove', 'route', 'busy'];
      } else {
        p.verseGrooves = ['route', 'skip', 'groove'];
        p.chorusGroovesA = ['groove', 'route', 'march', 'busy'];
        p.chorusGroovesB = ['busy', 'busy', 'skip', 'march'];
      }
      p.energy = Math.min(1, 0.6 + 0.1 * (c - 1));
      p.arp = Math.min(1, 0.7 + 0.1 * (c - 1));
      p.lift = Math.min(0.85, 0.4 + 0.1 * c);
    }
    if (s === 'map' && mood && mood.profile) placeProfile(p, mood);
    return p;
  }

  /* Lay a place's mood over the town-tune profile: its sounds, its clock, its motif. */
  function placeProfile(p, mood) {
    const m = mood.profile;
    Object.keys(m).forEach(function (k) {
      if (k === 'padStyles') p.style = Object.assign({}, p.style, { padStyles: m.padStyles });
      else p[k] = m[k];
    });
    p.quote = !!m.quote; /* a fair day strikes up the game's own theme */
    p.breathe = 0.35;
    p.rest = mood.rest || null;
    p.space = mood.space || null;
    p.place = mood.place || null;
  }

  /* A place's two-bar motif as lead notes in a key, up by `lift` scale steps. */
  function motifBars(motif, key, lift, vel) {
    return motif.map(function (bar) {
      return bar.map(function (n) {
        let midi = degreeMidi(key, n[2] + lift, 1);
        while (midi > 86) midi -= 12;
        return { voice: 'lead', midi: midi, t: n[0], len: n[1], vel: vel };
      });
    });
  }

  /*
   * Let the arrangement breathe: now and then a four-bar phrase drops one layer (the
   * arpeggio, the harmony, the pad, or the drums), so the texture keeps changing under
   * a tune that stays put. Intros, breaks and outros are left alone.
   */
  function breathe(rng, bars, amount) {
    if (!amount) return bars;
    for (let i = 0; i + 3 < bars.length; i += 4) {
      const sec = bars[i].section;
      if (sec === 'intro' || sec === 'break' || sec === 'outro' || rng() >= amount) continue;
      const drop = pick(rng, ['arp', 'arp', 'harm', 'pad', 'drums']);
      for (let j = i; j < i + 4; j++) {
        if (drop === 'drums') bars[j].drums = bars[j].drums.filter(function (d) { return d.kind === 'kick'; });
        else bars[j].notes = bars[j].notes.filter(function (n) { return n.voice !== drop; });
      }
    }
    return bars;
  }

  /*
   * The climb into a battle: two bars of minor arpeggios stepping up a semitone a
   * beat over a rolling snare, then two bars of the band hammering the home chord.
   * Written for this game, in the spirit of the moment a fight starts on a handheld.
   */
  function battleIntro(key) {
    const bars = [];
    const root = key.root + 12;
    for (let b = 0; b < 2; b++) {
      const notes = [];
      const drums = [];
      for (let beat = 0; beat < 4; beat++) {
        const r = root + 4 * b + beat;
        [0, 3, 7, 12].forEach(function (iv, i) {
          notes.push({ voice: 'arp', midi: r + iv, t: beat * 4 + i, len: 1, vel: 0.7 + 0.1 * b });
        });
        notes.push({ voice: 'bass', midi: r - 12, t: beat * 4, len: 2, vel: 0.8 });
      }
      for (let t = 0; t < STEPS_PER_BAR; t += b ? 1 : 2) {
        drums.push({ kind: 'snare', t: t, vel: 0.2 + 0.4 * ((b * 16 + t) / 32) });
      }
      bars.push({ section: 'intro', deg: 0, root: key.root, mode: key.mode, notes: notes, drums: drums });
    }
    const home = chordMidis(key, 0, 'plain');
    for (let b = 0; b < 2; b++) {
      const notes = [];
      const drums = [];
      for (const h of [[0, 2], [3, 2], [6, 2], [8, 4], [12, 2], [14, 2]]) {
        for (const m of home) notes.push({ voice: 'pad', midi: m + 12, t: h[0], len: h[1], vel: 0.8 });
        drums.push({ kind: 'kick', t: h[0], vel: 1 });
      }
      for (const n of BASS_BATTLE[0]) {
        const m = n[2] === 'o' ? key.root - 12 + 12 : n[2] === 'f' ? key.root - 12 + 7 : key.root - 12;
        notes.push({ voice: 'bass', midi: m, t: n[0], len: n[1], vel: 1 });
      }
      for (let t = 0; t < STEPS_PER_BAR; t += 2) drums.push({ kind: 'hat', t: t, vel: 0.8 });
      if (b === 1) for (const t of [12, 13, 14, 15]) drums.push({ kind: 'snare', t: t, vel: 1 });
      bars.push({ section: 'intro', deg: 0, root: key.root, mode: key.mode, notes: notes, drums: drums });
    }
    return bars;
  }

  /* Lengthen a form with another verse and chorus until it runs long enough at its tempo. */
  function longEnough(form, bpm) {
    const out = form.slice();
    const length = function () {
      return out.reduce(function (n, s) { return n + SECTION_BARS[s]; }, 0) * 240 / bpm;
    };
    for (let i = 0; i < 8 && length() < MIN_SECONDS; i++) out.splice(out.length - 1, 0, 'verse', 'chorus');
    return out;
  }

  /*
   * Write one whole song. Returns { bpm, swing, voices, key, form, bars, scene,
   * chapter }. rng is any function returning numbers in [0, 1). Without a
   * profile, it writes a route tune.
   */
  function composeSong(rng, profile) {
    const p = profile || DEFAULT_PROFILE;
    const mode = pick(rng, p.modes);
    const key = { root: pick(rng, p.roots), scale: MODES[mode], mode: mode };
    const bpm = pick(rng, p.bpms);
    const swing = pick(rng, p.swings);
    const voices = {
      lead: pick(rng, p.leadWaves),
      arp: pick(rng, p.arpWaves),
      pad: pick(rng, p.padWaves),
      harm: pick(rng, p.harmWaves),
    };
    const arpLevel = function (v) { return v * p.arp; };
    const st = p.style;

    const verse = makeMaterial(rng, key, 0.45, [2, 9], st);
    const chorus = makeMaterial(rng, key, 0.75, [4, 11], st);
    const bridgeKey = { root: key.root + pick(rng, [0, 5, -2, 3]), scale: key.scale, mode: mode };
    const bridge = makeMaterial(rng, bridgeKey, 0.55, [3, 10], st);

    /* Grooves per section, so the verse and the chorus feel different. */
    const verseGroove = pick(rng, p.verseGrooves);
    const chorusGrooves = [pick(rng, p.chorusGroovesA), pick(rng, p.chorusGroovesB)];

    const form = longEnough(pick(rng, p.forms), bpm);
    const choruses = form.filter(function (s) { return s === 'chorus'; }).length;
    const seen = Object.create(null);
    const bars = [];

    form.forEach(function (type, i) {
      const n = (seen[type] = (seen[type] || 0) + 1);
      const last = i === form.length - 1;
      const nextType = form[i + 1];
      const len = SECTION_BARS[type];
      let section;

      if (type === 'intro' && p.battleIntro) {
        section = battleIntro(key);
      } else if (type === 'intro') {
        const mat = rng() < 0.5 ? chorus : verse;
        section = renderSection(rng, type, mat, key, len, ({
          pad: 0.8, arp: arpLevel(0.7), arpFrom: pick(rng, [0, 1, 2]), bass: rng() < 0.6 ? 0.8 : 0,
          groove: rng() < p.introGroove ? 'light' : null, energy: p.energy,
        }));
        /* A map song opens by quoting the head of the signature theme. */
        if (p.quote) {
          const quote = themeBars(key, 0, len, 0.7);
          section.forEach(function (bar, b) {
            bar.notes = bar.notes.filter(function (x) { return x.voice !== 'arp'; }).concat(quote[b]);
          });
        } else if (p.motif) {
          /* A place's song opens with the place's own motif, then answers it a step up. */
          const quote = motifBars(p.motif, key, 0, 0.7).concat(motifBars(p.motif, key, pick(rng, [1, 2, -1]), 0.65));
          section.forEach(function (bar, b) {
            if (quote[b]) bar.notes = bar.notes.filter(function (x) { return x.voice !== 'lead' && x.voice !== 'harm'; }).concat(quote[b]);
          });
        }
      } else if (type === 'verse') {
        section = renderSection(rng, type, verse, key, len, ({
          pad: 0.7, arp: arpLevel(n > 1 ? 0.45 : 0), bass: 1, lead: 0.85,
          bassPattern: n > 1 ? pick(rng, st.bass) : verse.bass,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : verse.arp,
          groove: n > 1 && verseGroove === 'light' ? 'half' : verseGroove,
          variation: n > 1 ? 0.35 : 0, fill: nextType === 'chorus', energy: p.energy,
        }));
      } else if (type === 'chorus') {
        const final = n === choruses && choruses > 1;
        const lift = final && rng() < p.lift ? 2 : 0;
        const k = { root: key.root + lift, scale: key.scale, mode: mode };
        section = renderSection(rng, type, chorus, k, len, ({
          pad: 0.45, arp: arpLevel(0.7), bass: 1, lead: 1, harm: p.harm,
          arpPattern: n > 1 ? pick(rng, ARP_PATTERNS) : chorus.arp,
          arpUp: n > 1 && rng() < 0.4,
          groove: chorusGrooves[n > 1 ? 1 : 0], variation: n > 1 ? 0.2 + 0.05 * n : 0,
          fill: !last && nextType !== 'break' && nextType !== 'outro', energy: p.energy,
        }));
      } else if (type === 'bridge') {
        section = renderSection(rng, type, bridge, bridgeKey, len, ({
          pad: 0.8, arp: arpLevel(0.8), bass: 1, lead: 0.8, groove: pick(rng, p.bridgeGrooves),
          fill: true, energy: p.energy,
        }));
      } else if (type === 'break') {
        const mat = pick(rng, [verse, chorus]);
        const thin = pick(rng, ['pad-lead', 'bass-arp', 'arp-only']);
        section = renderSection(rng, type, mat, key, len, ({
          pad: thin === 'pad-lead' ? 1 : 0,
          lead: thin === 'pad-lead' ? 0.6 : 0,
          bass: thin === 'bass-arp' ? 0.9 : 0,
          arp: thin === 'pad-lead' ? 0 : arpLevel(0.8),
          arpPattern: pick(rng, ARP_PATTERNS),
          variation: 0.4,
        }));
      } else {
        section = renderSection(rng, type, chorus, key, len, ({
          pad: 1, arp: arpLevel(0.6), bass: 0.8, bassPattern: BASS_PATTERNS[0], fade: true, outroHold: true,
        }));
        /* A place's song goes home the way it came in: the motif once more, softer. */
        if (p.motif) {
          const home = motifBars(p.motif, key, 0, 0.5);
          section.forEach(function (bar, b) {
            if (home[b]) bar.notes = bar.notes.filter(function (x) { return x.voice !== 'lead' && x.voice !== 'harm'; }).concat(home[b]);
          });
        }
      }
      for (const bar of section) bars.push(bar);
    });

    breathe(rng, bars, p.breathe);

    return {
      bpm: bpm, swing: swing, voices: voices, key: key, form: form, bars: bars,
      scene: p.scene, chapter: p.chapter,
      place: p.place, rest: p.rest, space: p.space, level: p.level,
    };
  }

  /*
   * The title music, a heroic march: a snare roll and a rising arpeggio, then the
   * signature theme over a bouncing bass and off-beat chops, then the theme again
   * with the whole band and the second pulse a third under it, and a last chord
   * with a final drum hit. The harmony, the bass, the arpeggio, and the sounds are
   * chosen fresh each time round.
   */
  function composeTitle(rng) {
    const key = TITLE_KEY;
    const bars = [];
    const harmony = makeMaterial(rng, key, 0.5, [0, 7]);
    const arp = pick(rng, ARP_PATTERNS.filter(function (a) { return a.rate <= 2; }));
    const bassPat = pick(rng, BASS_BOUNCE);
    const matFor = function (b) {
      const prog = [THEME_CHORDS[b], 0, 0, 0];
      return Object.assign({}, harmony, { prog: prog, second: prog, bass: bassPat, arp: arp, padStyle: 'off', colour: 'plain' });
    };

    /* Two bars: a snare roll that grows, under an arpeggio climbing the home chord. */
    const home = chordMidis(key, 0, 'plain');
    for (let b = 0; b < 2; b++) {
      const notes = [];
      const drums = [];
      for (let i = 0; i < 8; i++) {
        const m = home[i % 3] + 12 * (1 + b + Math.floor(i / 3) - (b ? 1 : 0));
        notes.push({ voice: 'arp', midi: Math.min(86, m), t: i * 2, len: 2, vel: 0.6 + 0.2 * b });
      }
      notes.push({ voice: 'bass', midi: key.root - 12, t: 0, len: b ? 12 : 16, vel: 0.7 });
      for (let t = 0; t < STEPS_PER_BAR; t++) drums.push({ kind: 'snare', t: t, vel: 0.2 + 0.6 * ((b * 16 + t) / 32) });
      if (b) drums.push({ kind: 'kick', t: 12, vel: 1 }, { kind: 'kick', t: 14, vel: 1 });
      bars.push({ section: 'intro', deg: 0, root: key.root, mode: key.mode, notes: notes, drums: drums });
    }

    /* The theme with the bass and chops, then with the whole band. */
    for (const pass of [0, 1]) {
      const lead = themeBars(key, 0, 8, pass ? 1 : 0.9);
      lead.forEach(function (line, b) {
        const opts = pass
          ? { pad: 0.6, arp: 0.6, bass: 1, groove: 'march', energy: 0.8 }
          : { pad: 0.7, bass: 0.9, groove: b < 4 ? 'light' : 'half', energy: 0.6 };
        const bar = renderSection(rng, pass ? 'chorus' : 'verse', matFor(b), key, 1, opts)[0];
        bar.notes = bar.notes.concat(line);
        /* The second time round, the second pulse sings a third under the theme. */
        if (pass) {
          for (const n of THEME[b]) {
            if (n[1] < 2) continue;
            let h = degreeMidi(key, n[2] - 2, 1);
            bar.notes.push({ voice: 'harm', midi: h, t: n[0], len: n[1], vel: 0.7 });
          }
        }
        bars.push(bar);
      });
    }

    /* The home chord rings on over a last hit. */
    bars.push({ section: 'outro', deg: 0, root: key.root, mode: key.mode,
      drums: [{ kind: 'kick', t: 0, vel: 1 }, { kind: 'snare', t: 0, vel: 1 }],
      notes: [
        { voice: 'pad', midi: key.root + 12, t: 0, len: 16, vel: 0.5 },
        { voice: 'pad', midi: key.root + 16, t: 0, len: 16, vel: 0.5 },
        { voice: 'pad', midi: key.root + 19, t: 0, len: 16, vel: 0.5 },
        { voice: 'lead', midi: key.root + 24, t: 0, len: 16, vel: 0.8 },
        { voice: 'bass', midi: key.root - 12, t: 0, len: 16, vel: 0.6 },
      ] });

    return {
      bpm: pick(rng, [104, 108, 112]), swing: 0, key: key,
      voices: { lead: pick(rng, ['square', 'pulse25']), arp: 'pulse12', pad: 'pulse12', harm: pick(rng, HARM_WAVES) },
      form: ['intro', 'verse', 'chorus', 'outro'], bars: bars, scene: 'title', chapter: 0,
    };
  }

  /* Write the next song for a scene and chapter. */
  function compose(rng, scene, chapter, mood) {
    if (scene === 'title') return composeTitle(rng);
    return composeSong(rng, profileFor(scene, chapter, mood));
  }

  /* ---------------------------------------------------------------- cues

   Short musical answers to what happens in the game, played in the key of whatever
   song is on so they sit inside the music rather than on top of it. The bed dips
   while a cue sounds. Each note: { voice, midi, t, len, vel } in sixteenths.
  */

  const CUES = ['success', 'star', 'unlock', 'chapter', 'levelup', 'victory', 'alarm', 'discover', 'secret'];

  /*
   * Fanfares in the handheld manner: a few bright notes in a pattern, the second
   * pulse a third under the top line, chords chopped short, and the wavetable bass
   * on the roots. Every one is written for this game and is in the key it is given.
   * A line: [step, length, degree]. Chords: [degree, step, length].
   */
  const FANFARES = {
    /* A run earns experience: a little hop up to the octave. */
    success: { line: [[0, 2, 4], [2, 1, 4], [3, 1, 5], [4, 6, 7]], chords: [[0, 4, 6]] },
    /* Something opens: a call of three, a climb, and home on top. */
    unlock: {
      line: [[0, 2, 4], [2, 1, 4], [3, 1, 4], [4, 4, 7], [8, 2, 5], [10, 2, 6], [12, 4, 4], [16, 12, 7]],
      chords: [[0, 0, 4], [3, 4, 4], [4, 8, 8], [0, 16, 12]],
    },
    /* A promotion: three arpeggios stepping up, then a long top note. */
    levelup: {
      line: [[0, 1, 0], [1, 1, 2], [2, 1, 4], [3, 3, 7], [6, 1, 1], [7, 1, 3], [8, 1, 5], [9, 3, 8],
        [12, 1, 4], [13, 1, 6], [14, 1, 8], [15, 9, 7]],
      chords: [[0, 0, 6], [1, 6, 6], [4, 12, 3], [0, 15, 9]],
    },
    /* A boss stage beaten: the longest, a proper victory flourish. */
    victory: {
      line: [[0, 3, 4], [3, 1, 4], [4, 4, 7], [8, 3, 6], [11, 1, 5], [12, 4, 6], [16, 3, 4], [19, 1, 5],
        [20, 4, 6], [24, 8, 7]],
      chords: [[0, 0, 8], [3, 8, 4], [4, 12, 4], [0, 16, 4], [4, 20, 4], [0, 24, 8]],
    },
    /* Chaos strikes: a siren, two high notes back and forth. */
    alarm: { line: [[0, 2, 9], [2, 2, 8], [4, 2, 9], [6, 2, 8]], chords: [] },
  };

  function composeCue(name, key) {
    const k = key || TITLE_KEY;
    const high = function (midi) {
      while (midi > 88) midi -= 12;
      return midi;
    };
    const lead = function (deg, t, len, vel) {
      return { voice: 'lead', midi: high(degreeMidi(k, deg, 1)), t: t, len: len, vel: vel || 1 };
    };
    const pad = function (deg, t, len) {
      return chordMidis(k, deg, 'plain').map(function (m) {
        return { voice: 'pad', midi: m + 12, t: t, len: Math.min(len, 3), vel: 0.7 };
      });
    };
    const bass = function (deg, t, len) {
      let midi = degreeMidi(k, deg, -1);
      while (midi > 52) midi -= 12;
      while (midi < 36) midi += 12;
      return { voice: 'bass', midi: midi, t: t, len: len, vel: 0.8 };
    };
    let notes = [];
    if (FANFARES[name]) {
      const f = FANFARES[name];
      for (const n of f.line) {
        const top = lead(n[2], n[0], n[1], name === 'alarm' ? 1.4 : 1);
        notes.push(top);
        if (n[1] >= 2 && name !== 'alarm') {
          let h = degreeMidi(k, n[2] - 2, 1);
          while (h > top.midi) h -= 12;
          notes.push({ voice: 'harm', midi: h, t: n[0], len: n[1], vel: 0.8 });
        }
      }
      for (const c of f.chords) notes = notes.concat(pad(c[0], c[1], c[2]), [bass(c[0], c[1], c[2])]);
    } else if (name === 'star') {
      /* A quick sparkle up the home chord, high and light. */
      notes = [4, 7, 9, 11, 14].map(function (d, i) {
        return { voice: 'arp', midi: high(degreeMidi(k, d, 1)), t: i, len: i === 4 ? 6 : 1, vel: 1 };
      });
    } else if (name === 'discover') {
      /* Something new found: a bell climbing the home chord past the octave to the
         ninth, a little wonder, then settling on the octave over a held chord. */
      notes = [[0, 1, 0], [1, 1, 2], [2, 1, 4], [3, 2, 8], [5, 7, 7]].map(function (n) {
        return { voice: 'lead', wave: 'bell', midi: high(degreeMidi(k, n[2], 1)), t: n[0], len: n[1], vel: 1 };
      });
      notes = notes.concat(pad(0, 0, 8));
    } else if (name === 'secret') {
      /* A secret: two soft bells falling into the dark, then answering upward. */
      notes = [[0, 2, 7], [2, 2, 5], [4, 2, 2], [6, 2, 4], [8, 8, 9]].map(function (n) {
        return { voice: 'lead', wave: n[0] < 6 ? 'bell' : 'soft', midi: high(degreeMidi(k, n[2], 1)), t: n[0], len: n[1], vel: 0.95 };
      });
      notes.push(bass(5, 0, 6), bass(3, 6, 10));
    } else if (name === 'chapter') {
      /* The theme's last two bars, home, with the chords under them. */
      [6, 7].forEach(function (b, i) {
        for (const n of THEME[b]) notes.push(lead(n[2], n[0] + 16 * i, n[1], 1));
        notes = notes.concat(pad(THEME_CHORDS[b], 16 * i, 16));
        notes.push(bass(THEME_CHORDS[b], 16 * i, 16));
      });
    } else {
      return null;
    }
    const steps = notes.reduce(function (m, n) { return Math.max(m, n.t + n.len); }, 0);
    return { name: name, notes: notes, steps: steps };
  }

  /*
   * A character's motif as a cue: their bar in the key of whatever is playing, on
   * their own sound, with a soft home chord under it. Null when nobody is named.
   */
  function composeVoice(who, key) {
    if (!who) return null;
    const P = placesApi();
    if (!P) return null;
    const c = P.characterOf(who);
    const k = key || TITLE_KEY;
    const notes = c.bar.map(function (n) {
      let midi = degreeMidi(k, n[2], c.octave);
      while (midi > 86) midi -= 12;
      while (midi < 52) midi += 12;
      /* Struck sounds fade fast, so they speak up a little to be heard. */
      return { voice: 'lead', wave: c.wave, midi: midi, t: n[0], len: n[1], vel: c.wave === 'pluck' ? 1.25 : 1 };
    });
    const chord = chordMidis(k, 0, 'plain').map(function (m) { return { voice: 'pad', wave: 'soft', midi: m + 12, t: 0, len: 12, vel: 0.45 }; });
    const all = notes.concat(chord);
    return { name: 'voice:' + who, notes: all, steps: all.reduce(function (m, n) { return Math.max(m, n.t + n.len); }, 0) };
  }

  function placesApi() {
    const g = (globalThis.Splice || {}).musicPlaces;
    if (g) return g;
    try { return (typeof module === 'object' && module.exports) ? require('./music-places.js') : null; } catch (e) { return null; }
  }

  /* ------------------------------------------------------------- player

   The signal path, so the mix holds together:

     effects ─ effects volume ──────────────────────────────┐
     pitched voices ─ low-pass ─┐                            ├─ limiter ─ speakers
     drums ─────────────────────┴─ duck ─ music master ──────┘
                                              │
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
  let scene = 'level';
  let chapter = 1;
  let sceneChanged = false;
  let place = null; /* where the player stands in the walk-around world, for the map scene */
  let mood = null; /* that place's mood, from js/music-places.js */
  let resting = false;
  let cutShort = false; /* a song has ended and the quiet after it is playing */
  let lastSongs = []; /* the last few songs' key and tempo, so the next one differs */
  let reverbSend = null; /* the room the music sits in */
  let echoSend = null;
  let echoDelay = null;
  const pulseWaves = Object.create(null);

  const VOLUME_KEY = 'splice.volume.v1';
  const volume = { music: 0.8, effects: 1 };

  /* Level and envelope per voice: [level, attack, release] in gain and seconds. */
  /* Balanced by ear and by meter (tools/render-music.mjs): the tune on top, the bass
     a few decibels under it, the drums under that, the pad and arpeggio as a bed. */
  const VOICE = {
    bass: [0.025, 0.01, 0.06],
    pad: [0.03, 0.2, 0.3],
    arp: [0.04, 0.004, 0.04],
    lead: [0.054, 0.01, 0.08],
    harm: [0.03, 0.006, 0.05],
  };
  /* Per scene: the level of the whole song, and of its drums. Study music sits back
     for reading; battle grooves are busy enough to need their drums pulled down. */
  const SCENE_MIX = {
    title: { level: 1, drums: 1 },
    map: { level: 1, drums: 1 },
    level: { level: 1, drums: 0.85 },
    study: { level: 0.75, drums: 0 },
    battle: { level: 1, drums: 0.5 },
  };
  const DUCK = 0.45; /* how far the bed dips under a cue */
  const CUE_LEVEL = 1.6; /* a cue stands a few decibels proud of the bed it ducks */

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
    /* Open enough for the bright handheld edge, low enough to take the fizz off. */
    musicTonal.frequency.setValueAtTime(4200, t);
    musicTonal.connect(musicDuck);
    spaceBus(audio, t);
    cueBus = audio.createBiquadFilter();
    cueBus.type = 'lowpass';
    cueBus.frequency.setValueAtTime(3400, t);
    cueBus.connect(musicMaster);
    return musicMaster;
  }

  /*
   * The space around the music: a reverb built from decaying noise (no file needed)
   * and a soft echo a dotted eighth behind, each fed from the pitched voices by a
   * send that starts at zero. Each place sets its own amounts (setSpace).
   */
  function spaceBus(audio, t) {
    if (!audio.createConvolver || !audio.createDelay) return;
    const rate = audio.sampleRate;
    const n = Math.floor(rate * 2.4);
    const impulse = audio.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    const verb = audio.createConvolver();
    verb.buffer = impulse;
    reverbSend = audio.createGain();
    reverbSend.gain.value = 0;
    reverbSend.gain.setValueAtTime(0, t);
    musicTonal.connect(reverbSend);
    reverbSend.connect(verb);
    const verbTone = audio.createBiquadFilter();
    verbTone.type = 'lowpass';
    verbTone.frequency.setValueAtTime(2600, t);
    verb.connect(verbTone);
    verbTone.connect(musicDuck);
    echoSend = audio.createGain();
    echoSend.gain.value = 0;
    echoSend.gain.setValueAtTime(0, t);
    echoDelay = audio.createDelay(2);
    echoDelay.delayTime.setValueAtTime(0.375, t);
    const feedback = audio.createGain();
    feedback.gain.value = 0;
    feedback.gain.setValueAtTime(0.32, t);
    const echoTone = audio.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.setValueAtTime(2200, t);
    musicTonal.connect(echoSend);
    echoSend.connect(echoDelay);
    echoDelay.connect(echoTone);
    echoTone.connect(feedback);
    feedback.connect(echoDelay);
    echoTone.connect(musicDuck);
  }

  /* Glide the space and the tone to a song's place: a big chapel, a dry buttery. */
  const PLAIN_SPACE = { reverb: 0.12, echo: 0.05, tone: 4200 };
  function setSpace(audio, space, bpm) {
    if (!musicTonal) return;
    const sp = space || PLAIN_SPACE;
    const t = audio.currentTime;
    musicTonal.frequency.setTargetAtTime(sp.tone || 4200, t, 0.8);
    if (reverbSend) reverbSend.gain.setTargetAtTime(0.5 * (sp.reverb || 0), t, 0.8);
    if (echoSend) echoSend.gain.setTargetAtTime(0.35 * (sp.echo || 0), t, 0.8);
    if (echoDelay) echoDelay.delayTime.setTargetAtTime(Math.min(1.5, (60 / bpm) * 0.75), t, 0.3);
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

  /*
   * The wavetable channel's bass: a triangle held at sixteen levels over 32 steps,
   * the slightly gritty, woody bass of an old handheld. Built as harmonics of that
   * stepped shape, so the grit is in the sound itself. Cached.
   */
  let gritWave = null;
  function waveTable(audio) {
    if (gritWave) return gritWave;
    const steps = 32;
    const over = 32;
    const n = steps * over;
    const samples = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const s = Math.floor(i / over);
      const tri = s < 16 ? s : 31 - s; /* 0..15..0 */
      samples[i] = (tri / 7.5) - 1;
    }
    const harmonics = 64;
    const real = new Float32Array(harmonics);
    const imag = new Float32Array(harmonics);
    for (let k = 1; k < harmonics; k++) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * k * i) / n;
        re += samples[i] * Math.cos(a);
        im += samples[i] * Math.sin(a);
      }
      real[k] = (2 * re) / n;
      imag[k] = (2 * im) / n;
    }
    gritWave = audio.createPeriodicWave(real, imag);
    return gritWave;
  }

  /* A glassy bell: the fundamental with a bright octave-and-a-fifth and a faint
     second octave, which a quick decay turns into a struck sound. Cached. */
  let bellWave = null;
  function bellTable(audio) {
    if (bellWave) return bellWave;
    const real = new Float32Array(8);
    const imag = new Float32Array([0, 1, 0.18, 0.42, 0.12, 0, 0.08, 0]);
    bellWave = audio.createPeriodicWave(real, imag);
    return bellWave;
  }

  /* Sounds that are struck rather than held: they decay on their own. */
  const STRUCK = { bell: 0.55, pluck: 0.16 };

  function setWave(audio, osc, wave) {
    if (wave === 'wave') osc.setPeriodicWave(waveTable(audio));
    else if (wave === 'bell') osc.setPeriodicWave(bellTable(audio));
    else if (wave === 'soft') osc.type = 'triangle';
    /* A sick lead: a triangle pulled off pitch, so it beats against everything else.
       Used by the outbreak wobble (js/music-places.js). */
    else if (wave === 'detuned') osc.type = 'triangle';
    else if (wave === 'pluck') osc.setPeriodicWave(pulseWave(audio, 0.25));
    else if (wave === 'pulse25') osc.setPeriodicWave(pulseWave(audio, 0.25));
    else if (wave === 'pulse12') osc.setPeriodicWave(pulseWave(audio, 0.125));
    else osc.type = wave;
  }

  function midiHz(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function musicNote(audio, voice, wave, midi, start, length, vel, dest, detune) {
    const spec = VOICE[voice];
    const level = spec[0] * vel * (wave === 'triangle' || wave === 'wave' || wave === 'soft' || wave === 'detuned' ? 1.35 : wave === 'bell' ? 1.25 : wave === 'sawtooth' ? 0.7 : 1);
    /* A soft lead swells in a little; struck sounds hit at once. */
    const attack = Math.min(wave === 'soft' && voice !== 'arp' ? 0.04 : STRUCK[wave] ? 0.003 : spec[1], length * 0.4);
    const release = Math.min(spec[2], length * 0.5);
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    /* A gain starts at 1, and a source that starts between two samples gets its first
       sample through before the scheduled level takes over: a full-scale click on
       every note. Holding the gain at 0 until the envelope starts removes it. */
    gain.gain.value = 0;
    setWave(audio, osc, wave);
    osc.frequency.setValueAtTime(midiHz(midi), start);
    const off = (detune || 0) + (wave === 'detuned' ? 17 : 0);
    if (off && osc.detune) osc.detune.setValueAtTime(off, start);
    /* The sick lead sinks a little further off as it holds, which is the queasy part. */
    if (wave === 'detuned' && osc.detune && length > 0.3) {
      osc.detune.linearRampToValueAtTime(off + 12, start + length);
    }
    /* A touch of vibrato on long lead notes, so they sing rather than drone. */
    if (voice === 'lead' && length > 0.4) {
      const lfo = audio.createOscillator();
      const depth = audio.createGain();
      depth.gain.value = 0;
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
    if (STRUCK[wave]) {
      /* Struck: it rings away on its own, and is gone by the note's end. */
      gain.gain.setTargetAtTime(0, start + attack, STRUCK[wave] / 3);
      gain.gain.setValueAtTime(level * Math.exp(-3 * Math.max(0, length - release - attack) / STRUCK[wave]), start + Math.max(attack, length - release));
    } else {
      /* Leads and harmony sag a little as they hold, like a handheld's volume envelope. */
      const sag = voice === 'lead' || voice === 'harm' ? 0.75 : 1;
      gain.gain.linearRampToValueAtTime(level * sag, start + Math.max(attack, length - release));
    }
    gain.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(gain);
    gain.connect(dest || musicTonal);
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

  function musicDrum(audio, kind, start, vel, dest) {
    const gain = audio.createGain();
    gain.gain.value = 0; /* silent until the hit: see musicNote */
    gain.connect(dest || musicDuck);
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
    /* Raw noise, as a handheld's noise channel gives it: a hiss for the hat, a
       broad crack for the snare. */
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(hat ? 7000 : 1200, start);
    const length = hat ? 0.04 : 0.13;
    gain.gain.setValueAtTime((hat ? 0.022 : 0.042) * vel, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + length);
    src.connect(filter);
    filter.connect(gain);
    src.start(start);
    src.stop(start + length + 0.02);
  }

  /* Hand every note that starts on this sixteenth to the audio clock. */
  function musicScheduleStep(audio, when, stepLen) {
    const bar = song.bars[songBar];
    const mix = SCENE_MIX[song.scene] || SCENE_MIX.level;
    const level = mix.level * (song.level || 1);
    for (const n of bar.notes) {
      if (n.t !== songStep) continue;
      const wave = n.voice === 'bass' ? 'wave' : song.voices[n.voice] || 'pulse12';
      /* A player's looseness: each note a few milliseconds early or late and a touch
         louder or softer, so no two passes of a phrase sound machine-identical. */
      const loose = song.place ? 0.012 : 0.006;
      const at = Math.max(audio.currentTime, when + (Math.random() - 0.5) * loose);
      musicNote(audio, n.voice, wave, n.midi, at, n.len * stepLen * 0.95, n.vel * level * (0.9 + Math.random() * 0.2));
    }
    for (const d of bar.drums) {
      if (d.t === songStep) musicDrum(audio, d.kind, when, d.vel * level * mix.drums * (0.88 + Math.random() * 0.24));
    }
    cellLayerStep(audio, bar, when, stepLen, mix);
  }

  /*
   * The level music follows the player's cell: after a run, setCellLayer({ glow 0-1,
   * colour, beat, calm }) opens the music's tone as the cell brightens (a dark cell
   * sounds muffled), lays an arpeggio over the song in the glow's colour (green climbs,
   * red falls, blue holds, yellow and cyan flicker), and, when the circuit oscillates,
   * adds a hat on the off-beats: the cell's own clock. Null takes it all away.
   */
  let cellLayer = null;
  const CELL_FIGURES = {
    green: { every: 2, order: [0, 1, 2, 3, 2, 1, 0, 1] },
    red: { every: 2, order: [3, 2, 1, 0, 1, 2, 3, 2] },
    blue: { every: 8, order: [0, 2] },
    yellow: { every: 1, order: [0, 2, 1, 3] },
    cyan: { every: 1, order: [3, 1, 2, 0] },
  };

  function setCellLayer(layer) {
    cellLayer = layer && layer.glow >= 0 ? {
      glow: clamp(Number(layer.glow) || 0, 0, 1), colour: CELL_FIGURES[layer.colour] ? layer.colour : 'green',
      beat: !!layer.beat, calm: !!layer.calm,
    } : null;
    if (musicTonal && ctx) {
      const open = cellLayer ? 1800 + 2400 * cellLayer.glow : 4200;
      musicTonal.frequency.setTargetAtTime(open, ctx.currentTime, 0.6);
    }
    return cellLayer;
  }

  function cellLayerStep(audio, bar, when, stepLen, mix) {
    if (!cellLayer || song.scene !== 'level') return;
    const figure = CELL_FIGURES[cellLayer.colour];
    const every = cellLayer.calm ? Math.max(4, figure.every * 2) : figure.every;
    if (cellLayer.glow >= 0.15 && songStep % every === 0) {
      const key = { root: bar.root, scale: MODES[bar.mode] || song.key.scale };
      const chord = chordMidis(key, bar.deg || 0);
      chord.push(chord[0] + 12);
      const i = figure.order[Math.floor(songStep / every) % figure.order.length];
      let midi = chord[i] + 12;
      while (midi < 72) midi += 12;
      while (midi > 91) midi -= 12;
      const vel = (0.25 + 0.45 * cellLayer.glow) * mix.level;
      musicNote(audio, 'arp', 'pulse12', midi, when, every * stepLen * (figure.every >= 8 ? 0.9 : 0.6), vel);
    }
    if (cellLayer.beat && !cellLayer.calm && mix.drums > 0 && songStep % 4 === 2) {
      musicDrum(audio, 'hat', when, 0.6 * mix.level * mix.drums);
    }
  }

  /* Same key and tempo as one of the last two songs? Write another (a few tries). */
  function tooSimilar(s) {
    return lastSongs.some(function (o) { return o.root === s.key.root && o.mode === s.key.mode && o.bpm === s.bpm; });
  }

  function newSong() {
    const m = scene === 'map' ? mood : null;
    let next = compose(Math.random, scene, chapter, m);
    for (let i = 0; i < 3 && tooSimilar(next); i++) next = compose(Math.random, scene, chapter, m);
    song = next;
    lastSongs = lastSongs.concat([{ root: song.key.root, mode: song.key.mode, bpm: song.bpm }]).slice(-2);
    songBar = 0;
    songStep = 0;
    const audio = context();
    if (audio && song.bpm) setSpace(audio, song.space, song.bpm);
  }

  function musicTick() {
    const audio = context();
    if (!audio) {
      haltMusic();
      return;
    }
    while (musicNextTime < audio.currentTime + 0.3) {
      resting = false;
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
        cutShort = true; /* moving on, not finishing: no quiet before the next song */
        songStep = STEPS_PER_BAR;
        songBar = song.bars.length - 1;
      }
      if (songStep >= STEPS_PER_BAR) {
        songStep = 0;
        songBar += 1;
        /* A beat of breath between one song and the next; in the walk-around world, a
           longer quiet, so the birds and the rain have their turn. */
        if (songBar >= song.bars.length) {
          const r = cutShort ? null : song.rest;
          cutShort = false;
          musicNextTime += r ? r[0] + Math.random() * (r[1] - r[0]) : stepLen * 4;
          resting = !!r;
        }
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
    resting = false;
    cutShort = false;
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
    const changed = next !== scene || ((next === 'level' || next === 'battle') && nextChapter !== chapter);
    scene = next;
    chapter = nextChapter;
    if (changed && song) changeSoon();
    return { scene: scene, chapter: chapter };
  }

  /* The music should move on: on the next beat, or now if it is resting between songs. */
  function changeSoon() {
    if (resting && ctx) {
      resting = false;
      songBar = song.bars.length;
      musicNextTime = Math.min(musicNextTime, ctx.currentTime + 0.4);
      return;
    }
    sceneChanged = true;
  }

  /*
   * Tell the music where the player stands in the walk-around world, for the map
   * scene: { room, outdoor, hour, season, festival, raining }. The place's mood comes
   * from js/music-places.js. Call it as often as you like (every frame is fine): the
   * music moves only when the mood changes, at the next beat, and a change of hour
   * waits for the song to finish rather than cutting in.
   */
  function setPlace(info) {
    const P = placesApi();
    const next = info && P ? P.moodFor(info) : null;
    const was = mood;
    place = info ? Object.assign({}, info) : null;
    mood = next;
    const id = function (m) { return m ? m.id : null; };
    if (id(was) === id(next) || !song || scene !== 'map') return mood;
    /* A new room is a new song at once; only the clock or the weather moving waits. */
    if (!was || !next || was.place !== next.place) changeSoon();
    return mood;
  }

  function getPlace() {
    return mood ? { place: mood.place, band: mood.band, id: mood.id } : null;
  }

  function getScene() {
    return { scene: scene, chapter: chapter };
  }

  /* What is playing, for anything that wants to show or follow it. Null when silent. */
  function nowPlaying() {
    if (!song || musicTimer === null) return null;
    const bar = song.bars[Math.min(songBar, song.bars.length - 1)];
    return {
      scene: song.scene, chapter: song.chapter, bpm: song.bpm, place: song.place || null, resting: resting,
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
   * Play a short musical cue in the key of the music: 'success', 'star', 'unlock',
   * 'chapter', 'levelup', 'victory', 'alarm', 'discover' (something new found) or
   * 'secret'. The bed dips under it. Returns true when it played, and false when the
   * music is off or the cue is unknown, so a caller can fall back to a sound effect:
   *
   *   if (!Splice.audio.cue('star')) Splice.audio.play('success');
   */
  function cue(name) {
    lastAsked += 1;
    if (!musicEnabled || musicTimer === null || !song) return false;
    const audio = context();
    if (!audio || !musicMaster) return false;
    const spec = String(name).indexOf('voice:') === 0 ? composeVoice(String(name).slice(6), currentKey()) : composeCue(name, currentKey());
    if (!spec) return false;
    const stepLen = 60 / song.bpm / 4;
    /* Start on the next eighth note of the music, so the cue falls in time with it. */
    const start = Math.max(audio.currentTime + 0.02, musicNextTime + (songStep % 2 ? stepLen : 0));
    const end = start + spec.steps * stepLen;
    musicDuck.gain.cancelScheduledValues(start - 0.05);
    musicDuck.gain.setTargetAtTime(DUCK, start - 0.05, 0.03);
    musicDuck.gain.setTargetAtTime(1, end, 0.2);
    for (const n of spec.notes) {
      const wave = n.wave || (n.voice === 'bass' ? 'wave' : song.voices[n.voice] || 'pulse12');
      musicNote(audio, n.voice, wave, n.midi, start + n.t * stepLen, n.len * stepLen * 0.95, n.vel * CUE_LEVEL, cueBus);
    }
    return true;
  }

  /*
   * Play a circuit's tune, as written by js/sonify.js: { stepLen, steps, notes:
   * [{t, len, voice, midi, vel, detune}], drums: [{t, kind, vel}] }, times in steps.
   * opts.from (0 to 1) starts part-way through, to follow a replay. It plays even with
   * the music off (the player asked to listen), at the music volume, but never when
   * the sound is muted. The bed dips under it. Returns the seconds it lasts, or 0.
   */
  const SCORE_LEVEL = 1.25; /* a touch under the bed's level: these are the same voices, nearer */
  let scoreGain = null;
  let scoreEnds = 0;
  function playScore(spec, opts) {
    stopScore();
    if (!spec || !spec.notes || muted) return 0;
    const audio = context();
    if (!audio) return 0;
    if (audio.state === 'suspended' && audio.resume) audio.resume();
    musicBus(audio);
    const from = Math.max(0, Math.min(1, (opts && opts.from) || 0)) * spec.steps;
    const t0 = audio.currentTime + 0.05 - from * spec.stepLen;
    const level = SCORE_LEVEL * MUSIC_LEVEL * (volume.music || volume.effects);
    scoreGain = audio.createGain();
    scoreGain.gain.value = 0;
    scoreGain.gain.setValueAtTime(level, audio.currentTime + 0.04);
    const tone = audio.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(4200, audio.currentTime);
    tone.connect(scoreGain);
    scoreGain.connect(out(audio));
    const voices = { lead: 'square', harm: 'pulse25', pad: 'pulse12', arp: 'pulse12', bass: 'wave' };
    for (const n of spec.notes) {
      if (n.t + n.len <= from) continue;
      const start = Math.max(t0 + n.t * spec.stepLen, audio.currentTime + 0.05);
      const length = t0 + (n.t + n.len) * spec.stepLen - start;
      if (length > 0.02) musicNote(audio, n.voice, voices[n.voice] || 'pulse12', n.midi, start, length * 0.95, n.vel, tone, n.detune);
    }
    for (const d of spec.drums || []) {
      if (d.t < from) continue;
      musicDrum(audio, d.kind, t0 + d.t * spec.stepLen, d.vel, scoreGain);
    }
    const end = t0 + spec.steps * spec.stepLen + 0.3;
    scoreEnds = end;
    if (musicDuck) {
      musicDuck.gain.cancelScheduledValues(audio.currentTime);
      /* opts.hush: the bed steps right out, for a score that is the whole of the music (the graduation) */
      musicDuck.gain.setTargetAtTime(opts && opts.hush ? 0 : 0.25, audio.currentTime, opts && opts.hush ? 0.6 : 0.08);
      musicDuck.gain.setTargetAtTime(1, end, 0.4);
    }
    return end - audio.currentTime;
  }

  function stopScore() {
    if (!scoreGain || !ctx) return;
    const t = ctx.currentTime;
    const g = scoreGain;
    scoreGain = null;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.08);
    globalThis.setTimeout(function () { try { g.disconnect(); } catch (e) { /* already gone */ } }, 150);
    if (musicDuck && scoreEnds > t) {
      musicDuck.gain.cancelScheduledValues(t);
      musicDuck.gain.setTargetAtTime(1, t, 0.3);
    }
    scoreEnds = 0;
  }

  function scorePlaying() {
    return !!(scoreGain && ctx && ctx.currentTime < scoreEnds);
  }

  /* A character's own motif, when you talk to them: Splice.audio.voice('priya'). Same
     answer as cue(): false when the music is off. */
  function voice(who) {
    return cue('voice:' + who);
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
    step: step,
    fidget: fidget,
    fidgets: Object.keys(FIDGETS),
    rain: rain,
    isMuted: isMuted,
    answerClicks: answerClicks,
    setMuted: setMuted,
    toggle: toggle,
    startMusic: startMusic,
    stopMusic: stopMusic,
    toggleMusic: toggleMusic,
    isMusicOn: isMusicOn,
    setScene: setScene,
    getScene: getScene,
    setPlace: setPlace,
    getPlace: getPlace,
    nowPlaying: nowPlaying,
    cue: cue,
    voice: voice,
    playScore: playScore,
    setCellLayer: setCellLayer,
    getCellLayer: function () { return cellLayer && Object.assign({}, cellLayer); },
    stopScore: stopScore,
    scorePlaying: scorePlaying,
    setMusicVolume: setMusicVolume,
    setEffectsVolume: setEffectsVolume,
    getVolume: getVolume,
    names: Object.keys(SOUNDS),
    scenes: SCENES.slice(),
    cues: CUES.slice(),
    /* The composer, exposed for the tests. Pure: no audio, no DOM. */
    composer: {
      composeSong: composeSong, composeTitle: composeTitle, composeCue: composeCue, composeVoice: composeVoice,
      compose: compose, profileFor: profileFor, makeRng: makeRng,
      STEPS_PER_BAR: STEPS_PER_BAR, THEME: THEME, THEME_CHORDS: THEME_CHORDS, TITLE_KEY: TITLE_KEY, MODES: MODES,
    },
  };
});
