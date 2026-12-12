/*
 * Splice: how your scientist looks. Plain data and pure functions, no DOM.
 *
 * The player sheet (assets/world/player.png, drawn by tools/art/v3p.py) is a stack of
 * layers, each drawn in a few fixed Endesga 32 colours. A look is a choice for each
 * layer; colourMaps() says which sheet colour becomes which, and js/look-view.js does
 * the swapping and stacks the layers. Every colour here is from the game's 32, so a
 * recoloured scientist still belongs in the room.
 *
 * The look is saved per player under splice.look.v1 (a player key in js/profiles.js).
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.Splice = globalThis.Splice || {}).look = api;
})(function () {
  'use strict';

  const KEY = 'splice.look.v1';

  // Endesga 32, by the names tools/art/palette.py uses.
  const C = {
    rust: '#be4a2f', clay: '#d77643', sand: '#ead4aa', tan: '#e4a672', leather: '#b86f50',
    umber: '#733e39', plum: '#3e2731', wine: '#a22633', red: '#e43b44', orange: '#f77622',
    gold: '#feae34', lemon: '#fee761', green: '#63c74d', moss: '#3e8948', pine: '#265c42',
    abyss: '#193c3e', navy: '#124e89', sky: '#0099db', cyan: '#2ce8f5', white: '#ffffff',
    paper: '#c0cbdc', mist: '#8b9bb4', steel: '#5a6988', slate: '#3a4466', panel: '#262b44',
    ink: '#181425', magenta: '#ff0044', grape: '#68386c', orchid: '#b55088', coral: '#f6757a',
    blush: '#e8b796', fawn: '#c28569',
  };

  /* The sheet's blocks, top to bottom. Hair styles follow the three fixed layers. */
  const HAIRS = Object.freeze([
    { id: 'short', name: 'Short' },
    { id: 'long', name: 'Long' },
    { id: 'curly', name: 'Curly' },
    { id: 'buzz', name: 'Cropped' },
    { id: 'tails', name: 'Bunches' },
  ]);
  // Optional extras for the cast, stacked after the hair (glasses keep their own colours,
  // a beard takes the hair's, freckles the skin's).
  const EXTRAS = Object.freeze(['glasses', 'beard', 'freckles']);
  const LAYERS = Object.freeze(['under', 'coat', 'skin'].concat(HAIRS.map(function (h) { return h.id; }), EXTRAS));

  // [base, shade, cheeks, mouth]
  const SKINS = Object.freeze([
    { id: 'pale', name: 'Pale', ramp: [C.sand, C.tan, C.coral, C.leather] },
    { id: 'light', name: 'Light', ramp: [C.blush, C.fawn, C.coral, C.umber] },
    { id: 'warm', name: 'Warm', ramp: [C.tan, C.leather, C.clay, C.umber] },
    { id: 'brown', name: 'Brown', ramp: [C.leather, C.umber, C.rust, C.plum] },
    { id: 'deep', name: 'Deep', ramp: [C.umber, C.plum, C.wine, C.ink] },
  ]);

  // light to dark: [highlight, light, mid, dark]
  const HAIR_COLOURS = Object.freeze([
    { id: 'chestnut', name: 'Chestnut', ramp: [C.sand, C.tan, C.leather, C.umber] },
    { id: 'dark', name: 'Dark brown', ramp: [C.leather, C.umber, C.plum, C.ink] },
    { id: 'black', name: 'Black', ramp: [C.steel, C.slate, C.panel, C.ink] },
    { id: 'blonde', name: 'Blonde', ramp: [C.white, C.sand, C.tan, C.fawn] },
    { id: 'ginger', name: 'Ginger', ramp: [C.gold, C.orange, C.rust, C.umber] },
    { id: 'grey', name: 'Grey', ramp: [C.white, C.paper, C.mist, C.steel] },
    { id: 'pink', name: 'Pink', ramp: [C.coral, C.orchid, C.grape, C.plum] },
    { id: 'teal', name: 'Teal', ramp: [C.cyan, C.sky, C.navy, C.panel] },
  ]);

  // [fill, shade, buttons]
  const COATS = Object.freeze([
    { id: 'white', name: 'Lab white', ramp: [C.white, C.paper, C.mist] },
    { id: 'sky', name: 'Sky', ramp: [C.cyan, C.sky, C.navy] },
    { id: 'green', name: 'Green', ramp: [C.green, C.moss, C.pine] },
    { id: 'lemon', name: 'Lemon', ramp: [C.lemon, C.gold, C.orange] },
    { id: 'coral', name: 'Coral', ramp: [C.coral, C.red, C.wine] },
    { id: 'orchid', name: 'Orchid', ramp: [C.orchid, C.grape, C.plum] },
    { id: 'tan', name: 'Tweed', ramp: [C.tan, C.leather, C.umber] },
    { id: 'slate', name: 'Slate', ramp: [C.steel, C.slate, C.panel] },
  ]);

  /* Pets: the pet sheet holds one block per pet, in this order, 'none' aside. */
  const PETS = Object.freeze([
    { id: 'cat', name: 'Cat' },
    { id: 'dog', name: 'Dog' },
    { id: 'axolotl', name: 'Axolotl' },
    { id: 'none', name: 'No pet' },
  ]);

  const DEFAULT = Object.freeze({ skin: 'light', hair: 'short', hairColour: 'chestnut', coat: 'white', pet: 'cat' });

  function byId(list, id) {
    for (const item of list) if (item.id === id) return item;
    return null;
  }

  /* Any object in, a whole valid look out: unknown or missing choices fall back. */
  function normalise(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const pick = function (list, key) { return byId(list, r[key]) ? r[key] : DEFAULT[key]; };
    const out = {
      skin: pick(SKINS, 'skin'), hair: pick(HAIRS, 'hair'), hairColour: pick(HAIR_COLOURS, 'hairColour'),
      coat: pick(COATS, 'coat'), pet: pick(PETS, 'pet'),
    };
    const extras = Array.isArray(r.extras) ? EXTRAS.filter(function (e) { return r.extras.indexOf(e) >= 0; }) : [];
    if (extras.length) out.extras = extras;   // only the cast wears these for now
    return out;
  }

  /* A look from a 0..1 random source, for the Surprise me button. */
  function random(rnd) {
    const r = rnd || Math.random;
    const one = function (list) { return list[Math.floor(r() * list.length) % list.length].id; };
    return { skin: one(SKINS), hair: one(HAIRS), hairColour: one(HAIR_COLOURS), coat: one(COATS), pet: one(PETS) };
  }

  /*
   * For each layer, the sheet colours to swap and what they become: { layer: {from: to} }.
   * Hex in lower case. Layers not named keep their own colours.
   */
  function colourMaps(look) {
    const l = normalise(look);
    const skin = byId(SKINS, l.skin).ramp, hair = byId(HAIR_COLOURS, l.hairColour).ramp, coat = byId(COATS, l.coat).ramp;
    const lower = function (o) { const out = {}; for (const k of Object.keys(o)) out[k.toLowerCase()] = o[k].toLowerCase(); return out; };
    return {
      coat: lower({ [C.white]: coat[0], [C.paper]: coat[1], [C.mist]: coat[2] }),
      skin: lower({ [C.blush]: skin[0], [C.fawn]: skin[1], [C.coral]: skin[2], [C.umber]: skin[3] }),
      hair: lower({ [C.sand]: hair[0], [C.tan]: hair[1], [C.leather]: hair[2], [C.umber]: hair[3] }),
      beard: lower({ [C.sand]: hair[0], [C.tan]: hair[1], [C.leather]: hair[2], [C.umber]: hair[3] }),
      freckles: lower({ [C.blush]: skin[0], [C.fawn]: skin[1], [C.coral]: skin[2], [C.umber]: skin[3] }),
      glasses: {},
    };
  }

  /* The blocks to stack for a look, bottom first: indexes into LAYERS. */
  function stack(look) {
    const l = normalise(look);
    return [0, 1, 2, LAYERS.indexOf(l.hair)].concat((l.extras || []).map(function (e) { return LAYERS.indexOf(e); }));
  }

  /* Where a pet's block starts in the pet sheet, in 16px rows of frames, or -1. */
  function petRow(look) {
    const id = normalise(look).pet;
    if (id === 'none') return -1;
    return PETS.findIndex(function (p) { return p.id === id; }) * 4;
  }

  function load(store) {
    try {
      const raw = store && store.getItem(KEY);
      return raw ? normalise(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  function save(store, look) {
    try {
      if (store) store.setItem(KEY, JSON.stringify(normalise(look)));
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    KEY, C, HAIRS, EXTRAS, LAYERS, SKINS, HAIR_COLOURS, COATS, PETS, DEFAULT,
    normalise, random, colourMaps, stack, petRow, load, save,
  };
});
