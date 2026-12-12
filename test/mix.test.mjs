/*
 * Tests for the music mix. Run with:  node --test
 *
 * The player is run against a stand-in audio context that only records what it is
 * asked to do, so the checks need no browser and no speakers. They hold the mix to
 * what tools/render-music.mjs measured when it was balanced: no note may start from
 * a gain of 1 (a click on every note), the tune sits above the bass, battle drums are
 * pulled down, and study music sits back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function param(value) {
  return {
    value: value,
    events: [],
    setValueAtTime(v, t) { this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.events.push(['ramp', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); },
    setTargetAtTime(v, t) { this.events.push(['target', v, t]); },
    cancelScheduledValues() {},
  };
}

function fakeContext() {
  const made = { gains: [], sources: [] };
  const node = () => ({ connect() {} });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    createGain() { const g = Object.assign(node(), { gain: param(1) }); made.gains.push(g); return g; },
    createOscillator() {
      const o = Object.assign(node(), { type: 'sine', frequency: param(440), start() {}, stop() {}, setPeriodicWave() {} });
      made.sources.push(o);
      return o;
    },
    createBufferSource() { const b = Object.assign(node(), { start() {}, stop() {} }); made.sources.push(b); return b; },
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; },
    createBiquadFilter() { return Object.assign(node(), { type: '', frequency: param(350) }); },
    createDynamicsCompressor() {
      return Object.assign(node(), { threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) });
    },
    createPeriodicWave() { return {}; },
  };
  return { ctx, made };
}

/* A fresh copy of the player, wired to a fake context, with its clock held still. */
function freshPlayer(scene, chapter) {
  const path = require.resolve('../js/audio.js');
  delete require.cache[path];
  const { ctx, made } = fakeContext();
  const saved = { AudioContext: globalThis.AudioContext, setTimeout: globalThis.setTimeout };
  globalThis.AudioContext = function () { return ctx; };
  let pending = null;
  globalThis.setTimeout = (fn) => { pending = fn; return 1; }; /* the clock is turned by hand */
  try {
    const audio = require(path);
    audio.setMuted(false);
    audio.setScene(scene, { chapter: chapter });
    audio.startMusic();
    audio.play('place');
    /* Ten seconds of music, a quarter second at a time. */
    for (let i = 0; i < 40 && pending; i++) {
      ctx.currentTime += 0.25;
      const fn = pending;
      pending = null;
      fn();
    }
    return { audio, made };
  } finally {
    globalThis.AudioContext = saved.AudioContext;
    globalThis.setTimeout = saved.setTimeout;
  }
}

test('every note, drum, and effect starts from a silent gain, so nothing clicks', () => {
  for (const scene of ['title', 'map', 'level', 'study', 'battle']) {
    const { made, audio } = freshPlayer(scene, 3);
    /* The envelopes: gains given a shape over time. The buses are set once. */
    const envelopes = made.gains.filter((g) => g.gain.events.length >= 2);
    assert.ok(envelopes.length > 10, scene + ' scheduled nothing');
    for (const g of envelopes) {
      assert.equal(g.gain.value, 0, scene + ': a note began from a gain of ' + g.gain.value);
    }
    audio.stopMusic();
  }
});

test('the tune is louder than the bass, and the bed sits under both', () => {
  const src = require('node:fs').readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  const level = (voice) => Number(new RegExp(voice + ': \\[([0-9.]+),').exec(src)[1]);
  /* The bass plays a wavetable at 1.6 times its level; the lead a pulse at 1. */
  assert.ok(level('lead') > level('bass') * 1.6, 'lead must sit above the bass');
  assert.ok(level('arp') < level('lead') && level('pad') < level('lead'));
});

test('battle drums are pulled down and study music sits back', () => {
  const src = require('node:fs').readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  const mix = (scene) => {
    const m = new RegExp(scene + ': \\{ level: ([0-9.]+), drums: ([0-9.]+) \\}').exec(src);
    return { level: Number(m[1]), drums: Number(m[2]) };
  };
  assert.ok(mix('battle').drums < mix('level').drums);
  assert.ok(mix('study').level < mix('level').level);
  assert.equal(mix('study').drums, 0);
});
