/*
 * Tests for js/sonify.js: a run heard as music. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const sonify = require('../js/sonify.js');

const DIM = ['J23119', 'B0034', 'GFP', 'LVA', 'B0015'];
const BOTH = ['J23119', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'RFP', 'B0015'];
const BLINKER = [
  'pLac', 'B0034', 'TetR', 'AAV', 'B0015',
  'pTet', 'B0034', 'cI', 'AAV', 'B0015',
  'pLam', 'B0034', 'LacI', 'AAV', 'B0015',
  'pTet', 'B0034', 'GFP', 'B0015',
];

/* A hand-made run, for shapes the simulator is slow to reach. */
function fake(series, extra) {
  return Object.assign({ series: series, species: Object.keys(series), squeeze: 1 }, extra || {});
}
const flat = (v, n = 96) => Array.from({ length: n }, () => v);

test('pure: no window, no document, no audio', () => {
  const src = readFileSync(new URL('../js/sonify.js', import.meta.url), 'utf8');
  assert.ok(!/\b(window|document|AudioContext)\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')));
});

test('green sings the tune, and every note lands on the scale', () => {
  const s = sonify.score(engine.simulate(DIM, {}));
  const lead = s.notes.filter((n) => n.voice === 'lead');
  assert.ok(lead.length > 3);
  for (const n of s.notes) {
    const pc = (((n.midi - 60) % 12) + 12) % 12;
    assert.ok(sonify.SCALES.major.includes(pc), 'off the scale: ' + n.midi);
    assert.ok(n.t >= 0 && n.t + n.len <= s.steps);
    assert.ok(n.vel > 0 && n.vel <= 1);
  }
  assert.equal(s.describe, undefined);
  assert.match(sonify.describe(s), /^Green sings/);
});

test('brighter is higher: pitch follows the level', () => {
  const dim = sonify.score(fake({ GFP: flat(40) }));
  const bright = sonify.score(fake({ GFP: flat(1200) }));
  const top = (s) => Math.max(...s.notes.filter((n) => n.voice === 'lead').map((n) => n.midi));
  assert.ok(top(bright) > top(dim) + 5);
});

test('nothing at all is a rest', () => {
  const s = sonify.score(fake({ GFP: flat(0) }));
  assert.equal(s.notes.filter((n) => n.voice === 'lead').length, 0);
});

test('two colours are two voices: red harmonises under green', () => {
  const s = sonify.score(engine.simulate(BOTH, {}));
  const voices = new Set(s.notes.map((n) => n.voice));
  assert.ok(voices.has('lead') && voices.has('harm'));
  assert.deepEqual(s.voices.map((v) => v.colour).sort(), ['green', 'red']);
});

test('an oscillator keeps a beat; a steady glow has none', () => {
  const blink = sonify.score(engine.simulate(BLINKER, {}));
  assert.ok(blink.beat.length >= 2, 'the repressilator should tick');
  assert.ok(blink.drums.some((d) => d.kind === 'kick'));
  assert.match(sonify.describe(blink), /beat/);
  const steady = sonify.score(engine.simulate(DIM, {}));
  assert.equal(steady.drums.length, 0);
});

test('calm mode drops the drums and softens the notes', () => {
  const run = engine.simulate(BLINKER, {});
  const loud = sonify.score(run);
  const calm = sonify.score(run, { calm: true });
  assert.equal(calm.drums.length, 0);
  const max = (s) => Math.max(...s.notes.map((n) => n.vel));
  assert.ok(max(calm) < max(loud));
});

test('when a different colour takes the lead, the key changes', () => {
  const n = 96;
  const green = Array.from({ length: n }, (_, i) => (i < n / 2 ? 800 : 20));
  const red = Array.from({ length: n }, (_, i) => (i < n / 2 ? 20 : 800));
  const s = sonify.score(fake({ GFP: green, RFP: red }));
  assert.equal(s.modulations, 1);
  assert.equal(s.keys[1].root, s.keys[0].root + 5);
  assert.match(sonify.describe(s), /Key change/);
});

test('a straining cell plays in a minor key', () => {
  const s = sonify.score(fake({ GFP: flat(500) }, { squeeze: 0.6 }));
  assert.equal(s.mode, 'minor');
  for (const n of s.notes) {
    const pc = (((n.midi - 57) % 12) + 12) % 12;
    assert.ok(sonify.SCALES.minor.includes(pc));
  }
});

test('cells that disagree play out of tune; cells that agree do not', () => {
  const cells = (xs) => ({ cells: xs.map((v) => ({ final: { GFP: v } })) });
  const noisy = sonify.score(fake({ GFP: flat(500) }, { spread: cells([100, 900, 300, 700, 200, 800]) }));
  const tidy = sonify.score(fake({ GFP: flat(500) }, { spread: cells([500, 510, 495, 505]) }));
  assert.ok(noisy.detune >= 20);
  assert.ok(tidy.detune < 5);
  assert.ok(noisy.notes.some((n) => n.detune !== 0));
});

test('the tune lasts as long as asked, in eighth notes', () => {
  const s = sonify.score(engine.simulate(DIM, {}), { seconds: 4.5 });
  assert.equal(s.steps, 32);
  assert.ok(Math.abs(s.stepLen * s.steps - 4.5) < 1e-9);
});

test('the line it shows fits the word budget', () => {
  const n = 96;
  const s = sonify.score(fake({
    GFP: Array.from({ length: n }, (_, i) => (i < n / 2 ? 800 : 20)),
    RFP: Array.from({ length: n }, (_, i) => (i < n / 2 ? 20 : 800)),
  }, { squeeze: 0.5, spread: { cells: [{ final: { GFP: 10, RFP: 900 } }, { final: { GFP: 900, RFP: 10 } }] } }));
  assert.ok(sonify.describe(s).split(/\s+/).length <= 12, sonify.describe(s));
});

test('the player can play a score through the music voices', () => {
  const src = readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  assert.match(src, /playScore: playScore/);
  assert.match(src, /stopScore: stopScore/);
});

test('a played score starts every note from silence, and stays quiet when muted', () => {
  const param = (v) => ({
    value: v, events: [],
    setValueAtTime(x, t) { this.events.push(['set', x, t]); },
    linearRampToValueAtTime(x, t) { this.events.push(['ramp', x, t]); },
    exponentialRampToValueAtTime(x, t) { this.events.push(['exp', x, t]); },
    setTargetAtTime(x, t) { this.events.push(['target', x, t]); },
    cancelScheduledValues() {},
  });
  const gains = [];
  const node = () => ({ connect() {}, disconnect() {} });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    createGain() { const g = Object.assign(node(), { gain: param(1) }); gains.push(g); return g; },
    createOscillator() { return Object.assign(node(), { type: 'sine', frequency: param(440), detune: param(0), start() {}, stop() {}, setPeriodicWave() {} }); },
    createBufferSource() { return Object.assign(node(), { start() {}, stop() {} }); },
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; },
    createBiquadFilter() { return Object.assign(node(), { type: '', frequency: param(350) }); },
    createDynamicsCompressor() { return Object.assign(node(), { threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0) }); },
    createPeriodicWave() { return {}; },
  };
  const path = require.resolve('../js/audio.js');
  delete require.cache[path];
  const saved = globalThis.AudioContext;
  globalThis.AudioContext = function () { return ctx; };
  try {
    const audio = require(path);
    const s = sonify.score(engine.simulate(BLINKER, {}));
    audio.setMuted(true);
    assert.equal(audio.playScore(s), 0);
    audio.setMuted(false);
    audio.playScore(s); /* the first play builds the buses, which hold at 1 */
    gains.length = 0;
    const lasts = audio.playScore(s);
    assert.ok(lasts > 8 && lasts < 10, 'lasts ' + lasts);
    const envelopes = gains.filter((g) => g.gain.events.length >= 2);
    assert.ok(envelopes.length > 20);
    for (const g of envelopes) assert.equal(g.gain.value, 0);
    const half = gains.length;
    audio.playScore(s, { from: 0.5 });
    assert.ok(gains.length - half < half, 'starting half way plays less');
    audio.stopScore();
  } finally {
    globalThis.AudioContext = saved;
    delete require.cache[path];
  }
});

test('tune requests: each answer plays its own tune, and a plain glow does not', () => {
  const problems = require('../js/problems.js');
  const tunes = problems.PROBLEMS.filter((p) => p.tune);
  assert.ok(tunes.length >= 3);
  for (const p of tunes) {
    assert.ok(problems.judge(p, p.answer).solved, p.id + ' answer should match');
    assert.ok(!problems.judge(p, ['J23119', 'B0034', 'GFP', 'B0015']).solved, p.id + ' should not take a plain glow');
    assert.ok(p.goals.every((g) => g.kind === 'tune'));
  }
});

test('a tune matches itself, and closeness falls as it strays', () => {
  const s = sonify.score(engine.simulate(BOTH, {}));
  assert.deepEqual(sonify.compare(s, s), { closeness: 1, same: true });
  const alone = sonify.score(engine.simulate(DIM, {}));
  const c = sonify.compare(alone, s);
  assert.equal(c.same, false);
  assert.ok(c.closeness < 0.8);
});
