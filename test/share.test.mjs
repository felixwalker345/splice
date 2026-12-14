/*
 * Share codes (js/sharecode.js) and the player's registered parts (js/registry.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const share = require('../js/sharecode.js');
const registry = require('../js/registry.js');
const parts = require('../js/parts.js');

const known = (id) => !!parts.getPart(id);
const build = ['pLac', 'B0034', 'GFP', 'B0015'];

test('a build goes to a code and back unchanged', () => {
  const code = share.encode(build);
  assert.match(code, /^SPL-pLac\.B0034\.GFP\.B0015-[0-9A-Z]{2}$/);
  assert.deepEqual(share.decode(code, known), { ok: true, parts: build });
});

test('every part id the game has can travel in a code', () => {
  for (const part of parts.PARTS) {
    const got = share.decode(share.encode([part.id]), known);
    assert.ok(got.ok, part.id + ' did not survive a code');
  }
});

test('a code is found inside a link or a chat message', () => {
  const code = share.encode(build);
  const url = share.link(code, { protocol: 'https:', origin: 'https://example.org', pathname: '/splice/' });
  assert.equal(url, 'https://example.org/splice/#build=' + code);
  assert.ok(share.decode(url, known).ok);
  assert.ok(share.decode('try this one: ' + code + ' it glows', known).ok);
  assert.equal(share.fromHash('#build=' + code), code);
  assert.equal(share.fromHash('#other=1'), '');
  /* Off the web there is no address worth sharing, so the bare code goes. */
  assert.equal(share.link(code, { protocol: 'file:' }), code);
});

test('a mistyped, foreign or empty code is refused, never half-pasted', () => {
  const code = share.encode(build);
  const typo = code.replace('B0034', 'B0032');
  assert.equal(share.decode(typo, known).error, 'check');
  const foreign = share.encode(['pLac', 'zzzNew']);
  const got = share.decode(foreign, known);
  assert.equal(got.error, 'unknown');
  assert.deepEqual(got.unknown, ['zzzNew']);
  assert.equal(share.decode('hello', known).error, 'none');
  assert.equal(share.encode([]), '');
  assert.equal(share.encode(['bad id']), '');
  for (const r of [{ ok: false, error: 'check' }, { ok: false, error: 'long' }, { ok: false, error: 'unknown' }]) {
    assert.ok(share.refusal(r).split(/\s+/).length <= 12, 'refusal over the word budget');
  }
});

test('registering gives the player\'s initials and a running number', () => {
  assert.equal(registry.initials('Felix Walker'), 'FW');
  assert.equal(registry.initials(''), 'LAB');
  let out = registry.register([], { parent: 'pLac', kind: 'strong', factor: 1.8, plain: 400, tuned: 720, by: 'Felix Walker', at: '2026-12-14' });
  assert.equal(out.entry.code, 'FW-001');
  out = registry.register(out.list, { parent: 'B0034', kind: 'strong', factor: 1.8, by: 'Felix Walker' });
  assert.equal(out.entry.code, 'FW-002');
  /* The same find twice is the same part: refused. */
  const again = registry.register(out.list, { parent: 'pLac', kind: 'strong', by: 'Felix Walker' });
  assert.equal(again.entry, null);
  assert.equal(again.list.length, 2);
});

test('the registry survives a round trip and drops junk', () => {
  const { list } = registry.register([], { parent: 'pLac', kind: 'strong', factor: 1.8, plain: 400, tuned: 720, by: 'Ada', at: '2026-12-14' });
  assert.deepEqual(registry.read(registry.write(list)), list);
  assert.deepEqual(registry.read('not json'), []);
  assert.deepEqual(registry.read(JSON.stringify([{ code: 'nope' }, null, 3])), []);
});

test('a registered part\'s card reads its measurement', () => {
  const { entry } = registry.register([], { parent: 'pLac', kind: 'strong', factor: 1.8, plain: 400, tuned: 720, by: 'Ada', at: '2026-12-14' });
  const card = registry.card(entry, (id) => parts.getPart(id).lab);
  assert.equal(card.name, 'A-001');
  assert.equal(card.lab, 'pLac, 1.8×');
  assert.equal(card.owned, true);
  assert.equal(card.desc, 'By Ada. 720 AU, plain 400.');
});

test('the registry key travels with the player', () => {
  const profiles = require('../js/profiles.js');
  assert.ok(profiles.PLAYER_KEYS.includes(registry.STORAGE_KEY));
});
