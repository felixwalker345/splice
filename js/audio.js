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
 * The background music is made the same way: a quiet generative chiptune bed, not a
 * track on disk, for the same reasons and with the same square waves. It is original
 * to this project, so it needs no licence and no download. It has its own toggle,
 * separate from the effects, and is off until asked for.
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

   A quiet generative bed, built from the same square waves as the effects. A slow
   four chord loop, vi-IV-I-V in A minor, with a low bass note and a soft held pad
   under a gentle arpeggio. A small lookahead scheduler hands notes to the clock a
   little ahead of time, so the loop never seams. The whole bed runs through one
   low-pass filter, which rounds off the square buzz for something that can sit under
   the work without nagging. Off by default, remembered when storage works, and wholly
   independent of the effects mute. Original to this project. See CREDITS.md.
  */

  const MUSIC_KEY = 'splice.music.v1';
  let musicEnabled = false;
  let musicGain = null;
  let musicTimer = null;
  let musicStep = 0;
  let musicNextTime = 0;

  const BPM = 96;
  const STEP = 60 / BPM / 2; /* an eighth note, in seconds */
  const STEPS_PER_CHORD = 8; /* one chord held for a bar of eighths */

  /* Each chord: one low bass note, the pad tones, and the arpeggio tones above. Hz. */
  const PROGRESSION = [
    { bass: 110.0, pad: [220.0, 261.63, 329.63], arp: [440.0, 523.25, 659.25, 880.0] },   /* Am */
    { bass: 87.31, pad: [174.61, 220.0, 261.63], arp: [349.23, 440.0, 523.25, 698.46] },  /* F  */
    { bass: 130.81, pad: [261.63, 329.63, 392.0], arp: [523.25, 659.25, 784.0, 1046.5] }, /* C  */
    { bass: 98.0, pad: [246.94, 293.66, 392.0], arp: [493.88, 587.33, 784.0, 987.77] },   /* G  */
  ];
  const TOTAL_STEPS = STEPS_PER_CHORD * PROGRESSION.length;
  /* Which arpeggio tone sounds on each eighth of the bar: a gentle rise and fall. */
  const ARP_PATTERN = [0, 2, 1, 3, 0, 2, 1, 2];
  const MUSIC_LEVEL = 0.9; /* master, well under the effects, and low-passed besides */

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

  /* The shared bus: every music note runs through one low-pass filter and gain. */
  function musicBus(audio) {
    if (musicGain) return musicGain;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2000, audio.currentTime);
    musicGain = audio.createGain();
    musicGain.gain.setValueAtTime(0, audio.currentTime);
    musicGain.connect(filter);
    filter.connect(audio.destination);
    return musicGain;
  }

  /* One music note, with a soft attack and release so nothing clicks. */
  function musicNote(audio, freq, start, length, level, attack, release) {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    gain.gain.setValueAtTime(level, start + Math.max(attack, length - release));
    gain.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(gain);
    gain.connect(musicBus(audio));
    osc.start(start);
    osc.stop(start + length + 0.02);
  }

  /* Lay down one eighth-note step: bass and pad on the downbeat, arpeggio throughout. */
  function musicScheduleStep(audio, stepIndex, when) {
    const chord = PROGRESSION[Math.floor(stepIndex / STEPS_PER_CHORD) % PROGRESSION.length];
    const inChord = stepIndex % STEPS_PER_CHORD;
    const bar = STEP * STEPS_PER_CHORD;

    if (inChord === 0) {
      musicNote(audio, chord.bass, when, bar * 0.98, 0.06, 0.02, 0.25);
      for (const freq of chord.pad) {
        musicNote(audio, freq, when, bar * 0.98, 0.035, 0.3, 0.35);
      }
    }
    const arp = chord.arp[ARP_PATTERN[inChord % ARP_PATTERN.length]];
    musicNote(audio, arp, when, STEP * 0.9, 0.03, 0.01, 0.08);
  }

  function musicTick() {
    const audio = context();
    if (!audio) {
      haltMusic();
      return;
    }
    while (musicNextTime < audio.currentTime + 0.3) {
      musicScheduleStep(audio, musicStep, musicNextTime);
      musicNextTime += STEP;
      musicStep = (musicStep + 1) % TOTAL_STEPS;
    }
    musicTimer = globalThis.setTimeout(musicTick, 80);
  }

  /* Stop the loop and fade the bus out, without touching the saved preference. */
  function haltMusic() {
    if (musicTimer !== null) {
      globalThis.clearTimeout(musicTimer);
      musicTimer = null;
    }
    musicStep = 0;
    if (musicGain && ctx) {
      const t = ctx.currentTime;
      musicGain.gain.cancelScheduledValues(t);
      musicGain.gain.setValueAtTime(musicGain.gain.value, t);
      musicGain.gain.linearRampToValueAtTime(0, t + 0.15);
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
  };
});
