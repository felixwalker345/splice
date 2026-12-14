/*
 * The level music follows the player's cell (Splice.audio.setCellLayer). Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function param(value) {
  return {
    value, events: [],
    setValueAtTime(v, t) { this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.events.push(['ramp', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); },
    setTargetAtTime(v, t) { this.events.push(['target', v, t]); },
    cancelScheduledValues() {},
  };
}

/* Ten seconds of level music with an optional cell layer; counts what was scheduled. */
function play(layer) {
  const made = { oscs: 0, gains: [], filters: [] };
  const node = () => ({ connect() {}, disconnect() {} });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    createGain() { const g = Object.assign(node(), { gain: param(1) }); made.gains.push(g); return g; },
    createOscillator() { made.oscs += 1; return Object.assign(node(), { type: 'sine', frequency: param(440), detune: param(0), start() {}, stop() {}, setPeriodicWave() {} }); },
    createBufferSource() { return Object.assign(node(), { start() {}, stop() {} }); },
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n), length: n }; },
    createBiquadFilter() { const f = Object.assign(node(), { type: '', frequency: param(350), Q: param(1), gain: param(0) }); made.filters.push(f); return f; },
    createDynamicsCompressor() { return Object.assign(node(), { threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }); },
    createConvolver() { return Object.assign(node(), { buffer: null }); },
    createDelay() { return Object.assign(node(), { delayTime: param(0) }); },
    createStereoPanner() { return Object.assign(node(), { pan: param(0) }); },
    createPeriodicWave() { return {}; },
  };
  const path = require.resolve('../js/audio.js');
  delete require.cache[path];
  const saved = { AudioContext: globalThis.AudioContext, setTimeout: globalThis.setTimeout, random: Math.random };
  globalThis.AudioContext = function () { return ctx; };
  let pending = null;
  globalThis.setTimeout = (fn) => { pending = fn; return 1; };
  let s = 7;
  Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  try {
    const audio = require(path);
    audio.setMuted(false);
    audio.setScene('level', { chapter: 2 });
    audio.startMusic();
    const set = audio.setCellLayer(layer);
    for (let i = 0; i < 40 && pending; i++) {
      ctx.currentTime += 0.25;
      const fn = pending;
      pending = null;
      fn();
    }
    audio.stopMusic();
    return { made, set, audio };
  } finally {
    globalThis.AudioContext = saved.AudioContext;
    globalThis.setTimeout = saved.setTimeout;
    Math.random = saved.random;
    delete require.cache[path];
  }
}

test('a bright cell adds its own arpeggio over the level music', () => {
  const plain = play(null);
  const bright = play({ glow: 0.9, colour: 'green' });
  assert.ok(bright.made.oscs > plain.made.oscs + 20, plain.made.oscs + ' vs ' + bright.made.oscs);
});

test('a dark cell adds no notes, and muffles the music instead', () => {
  const plain = play(null);
  const dark = play({ glow: 0, colour: 'green' });
  assert.equal(dark.made.oscs, plain.made.oscs);
  const targets = dark.made.filters.flatMap((f) => f.frequency.events.filter((e) => e[0] === 'target').map((e) => e[1]));
  assert.ok(targets.some((hz) => hz < 2500), 'tone should close for a dark cell: ' + targets);
});

test('the layer is tidied, every new note starts silent, and null clears it', () => {
  const { set, made, audio } = play({ glow: 7, colour: 'mauve', beat: 1 });
  assert.deepEqual(set, { glow: 1, colour: 'green', beat: true, calm: false });
  for (const g of made.gains.filter((x) => x.gain.events.length >= 2 && x.gain.events[0][1] === 0)) {
    assert.equal(g.gain.value, 0);
  }
  assert.equal(audio.setCellLayer(null), null);
  assert.equal(audio.getCellLayer(), null);
});

test('calm mode plays the layer more sparsely', () => {
  const busy = play({ glow: 0.9, colour: 'yellow' });
  const calm = play({ glow: 0.9, colour: 'yellow', calm: true });
  assert.ok(calm.made.oscs < busy.made.oscs);
});
