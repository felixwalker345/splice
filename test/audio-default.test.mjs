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
