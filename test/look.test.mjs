/* Tests for js/look.js: the choices for your scientist and the colour swaps. */
import test from 'node:test';
import assert from 'node:assert/strict';
import look from '../js/look.js';
import pixel from '../js/pixelart.js';
import profiles from '../js/profiles.js';

const palette = new Set(Object.values(pixel.ENDESGA32).map((h) => h.toLowerCase()));

test('every colour a look can use is one of the game\'s 32', () => {
  for (const hex of Object.values(look.C)) assert.ok(palette.has(hex), hex);
  for (const list of [look.SKINS, look.HAIR_COLOURS, look.COATS]) {
    for (const item of list) for (const hex of item.ramp) assert.ok(palette.has(hex.toLowerCase()), item.id + ' ' + hex);
  }
});

test('ids are unique within each choice and the default is a real choice', () => {
  const lists = { skin: look.SKINS, hair: look.HAIRS, hairColour: look.HAIR_COLOURS, coat: look.COATS, pet: look.PETS };
  for (const [key, list] of Object.entries(lists)) {
    assert.equal(new Set(list.map((i) => i.id)).size, list.length, key);
    assert.ok(list.some((i) => i.id === look.DEFAULT[key]), key + ' default');
  }
});

test('normalise fills gaps and throws out nonsense', () => {
  assert.deepEqual(look.normalise(null), look.DEFAULT);
  const l = look.normalise({ skin: 'deep', hair: 'mohawk', coat: 42, pet: 'dog' });
  assert.equal(l.skin, 'deep'); assert.equal(l.hair, look.DEFAULT.hair);
  assert.equal(l.coat, look.DEFAULT.coat); assert.equal(l.pet, 'dog');
});

test('the layers are the three fixed ones then one per hair style', () => {
  assert.deepEqual(look.LAYERS.slice(0, 3), ['under', 'coat', 'skin']);
  assert.equal(look.LAYERS.length, 3 + look.HAIRS.length + look.EXTRAS.length);
  for (const h of look.HAIRS) assert.deepEqual(look.stack({ hair: h.id }), [0, 1, 2, look.LAYERS.indexOf(h.id)]);
});

test('colour swaps go from the sheet colours to the chosen ones', () => {
  const maps = look.colourMaps({ skin: 'deep', hairColour: 'black', coat: 'green' });
  assert.equal(maps.coat[look.C.white], look.C.green);
  assert.equal(maps.skin[look.C.blush], look.C.umber);
  assert.equal(maps.hair[look.C.leather], look.C.panel);
  for (const m of Object.values(maps)) for (const [a, b] of Object.entries(m)) { assert.ok(palette.has(a)); assert.ok(palette.has(b)); }
});

test('pets have a row in the pet sheet, and no pet has none', () => {
  assert.equal(look.petRow({ pet: 'cat' }), 0);
  assert.equal(look.petRow({ pet: 'axolotl' }), 8);
  assert.equal(look.petRow({ pet: 'none' }), -1);
});

test('a random look is always a valid one', () => {
  let n = 0;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 50; i++) { const l = look.random(rnd); assert.deepEqual(look.normalise(l), l); }
});

test('the look is saved, read back, and belongs to each player', () => {
  const mem = new Map();
  const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  assert.equal(look.load(store), null);
  assert.ok(look.save(store, { coat: 'sky' }));
  assert.equal(look.load(store).coat, 'sky');
  mem.set(look.KEY, '{broken');
  assert.equal(look.load(store), null);
  assert.ok(profiles.PLAYER_KEYS.includes(look.KEY));
});
