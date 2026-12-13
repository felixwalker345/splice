/*
 * Sound effects start on (rule 11: every action answers). A first visit with nothing
 * stored, or with storage blocked, must not be silent; a stored choice still wins.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function withStorage(store, fn) {
  const before = globalThis.localStorage;
  globalThis.localStorage = store;
  try { return fn(); } finally { globalThis.localStorage = before; }
}

function fresh() {
  delete require.cache[require.resolve('../js/audio.js')];
  return require('../js/audio.js');
}

function memory(initial) {
  const data = Object.assign({}, initial);
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); } };
}

test('effects are on for a first visit', () => {
  const audio = fresh();
  withStorage(memory({}), () => { audio.init(); assert.equal(audio.isMuted(), false); });
});

test('effects stay on when storage is blocked', () => {
  const audio = fresh();
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  withStorage(blocked, () => { audio.init(); assert.equal(audio.isMuted(), false); });
});

test('a player who turned effects off keeps them off', () => {
  const audio = fresh();
  withStorage(memory({ 'splice.muted.v1': 'true' }), () => { audio.init(); assert.equal(audio.isMuted(), true); });
});

test('every click answers: a silent button gets the press, a noisy one is not doubled', async () => {
  const audio = fresh();
  let oscillators = 0;
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), Q: param(), start() {}, stop() {}, type: '' });
  class FakeContext {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; }
    createOscillator() { oscillators += 1; return node(); }
    createGain() { return node(); }
    createBiquadFilter() { return node(); }
    createDynamicsCompressor() { const n = node(); n.threshold = param(); n.ratio = param(); n.knee = param(); n.attack = param(); n.release = param(); return n; }
  }
  const before = globalThis.AudioContext;
  globalThis.AudioContext = FakeContext;
  try {
    let listener = null;
    const doc = { addEventListener(type, fn, capture) { if (type === 'click') { listener = fn; assert.equal(capture, true); } } };
    assert.equal(audio.answerClicks(doc), true);
    assert.equal(audio.answerClicks(doc), false, 'installs once');
    withStorage(memory({}), () => audio.init());
    const tick = () => new Promise((r) => setTimeout(r, 5));
    const button = { disabled: false, getAttribute: () => null, closest() { return this; } };

    listener({ target: button });            // a button with no sound of its own
    await tick();
    const press = oscillators;
    assert.ok(press > 0, 'the silent button made the press');

    listener({ target: button });            // a button whose handler plays its own sound
    audio.play('place');
    await tick();
    const place = oscillators - press;
    assert.equal(place, 2, 'only the place sound (two notes), no press on top');

    const n = oscillators;
    listener({ target: { disabled: true, getAttribute: () => null, closest() { return this; } } });
    listener({ target: { closest: () => null } });
    await tick();
    assert.equal(oscillators, n, 'disabled controls and plain clicks stay quiet');
  } finally {
    globalThis.AudioContext = before;
  }
});
