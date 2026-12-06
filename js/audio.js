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

  return {
    init: init,
    play: play,
    isMuted: isMuted,
    setMuted: setMuted,
    toggle: toggle,
    names: Object.keys(SOUNDS),
  };
});
