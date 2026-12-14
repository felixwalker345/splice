/*
 * Tests for the walkable lab: js/world.js (pure) and the sprite sheets it draws with.
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import world from '../js/world.js';
import art from '../js/world-art.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import registered from './registered-actions.mjs';
import pixel from '../js/pixelart.js';
import look from '../js/look.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const room = world.MAIN_LAB;
const still = { up: false, down: false, left: false, right: false };

function walk(state, dir, seconds) {
  let s = state;
  for (let t = 0; t < seconds; t += 1 / 60) s = world.step(room, s, Object.assign({}, still, { [dir]: true }), 1 / 60);
  return s;
}

/* A small PNG reader: 8 bit RGBA or RGB, not interlaced, which is what the art tools write. */
function readPng(buf) {
  let pos = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), kind = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      assert.equal(data[8], 8, '8 bits a channel'); assert.equal(data[12], 0, 'not interlaced');
    }
    if (kind === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : assert.fail('colour type ' + type);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp, out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = (v + p) & 255;
    }
  }
  return { w, h, bpp, data: out };
}

test('the room is a rectangle with walls all round and a way out', () => {
  const w = room.tiles[0].length;
  for (const row of room.tiles) assert.equal(row.length, w);
  for (let y = 0; y < room.tiles.length; y++) {
    assert.ok(world.blocked(room, 0, y) && world.blocked(room, w - 1, y), 'side walls on row ' + y);
  }
  assert.ok(room.exits.length >= 1);
  assert.ok(!world.collides(room, room.start.x, room.start.y), 'you start on open floor');
});

test('walking moves you at a steady speed and walls stop you', () => {
  const s = walk(world.newPlayer(room), 'down', 0.25);
  assert.ok(Math.abs(s.y - (room.start.y + world.SPEED * 0.25)) < 2, 'moved about a quarter second of walking');
  assert.equal(s.facing, 'down');
  const far = walk(world.newPlayer(room), 'down', 5);
  assert.ok(far.y <= room.tiles.length * world.TILE, 'stays inside the room');
  const left = walk(world.newPlayer(room), 'left', 10);
  assert.ok(left.x - world.FEET.w / 2 >= world.TILE, 'the left wall stops you');
});

test('diagonals are no faster than straight lines', () => {
  const p = Object.assign(world.newPlayer(room), { x: 150, y: 150 });
  const s = world.step(room, p, { up: false, down: true, left: false, right: true }, 0.05);
  assert.ok(Math.abs(Math.hypot(s.x - 150, s.y - 150) - world.SPEED * 0.05) < 1e-6);
});

test('you cannot walk through the bench, and facing it offers the circuit editor', () => {
  const s = walk(world.newPlayer(room), 'up', 3);
  const bench = room.props.find((p) => p.id === 'bench');
  assert.ok(s.y >= (bench.solid[1] + bench.solid[3]) * world.TILE, 'stopped at the bench front');
  assert.equal(world.facingProp(room, s).id, 'bench');
  assert.equal(world.facingProp(room, walk(s, 'down', 0.5)), null, 'turning away offers nothing');
});

test('wall props are used from the floor below them, past dressing in the way', () => {
  const map = room.props.find((p) => p.id === 'map');
  const s = walk(Object.assign(world.newPlayer(room), { x: (map.x + 1.5) * world.TILE, y: 90 }), 'up', 3);
  assert.equal(world.usable(room, s).id, 'map');
});

test('standing still resets the walk cycle; walking cycles four frames', () => {
  const frames = new Set();
  let s = world.newPlayer(room);
  for (let i = 0; i < 60; i++) { s = world.step(room, s, Object.assign({}, still, { left: true }), 1 / 60); frames.add(s.frame); }
  assert.deepEqual([...frames].sort(), [0, 1, 2, 3]);
  s = world.step(room, s, still, 1 / 60);
  assert.equal(s.frame, 0); assert.equal(s.moving, false);
});

test('every prop that does something points at a real control of the lab', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const p of room.props) {
    if (!p.use || ['bench', 'scope', 'incubator', 'lamp', 'grant-info'].includes(p.use)) continue;
    assert.ok(registered.has(p.use) || html.includes('id="' + p.use + '"'), p.id + ' uses #' + p.use);
    assert.ok(p.label, p.id + ' has a hint');
  }
  for (const p of room.props) assert.ok(art.atlas[p.art || p.id], p.id + ' has a sprite');
  for (const e of room.exits) if (e.use) assert.ok(html.includes('id="' + e.use + '"'), 'exit uses #' + e.use);
});

test('the packed sprites match the PNGs in assets/world', () => {
  const inline = require('../js/world-art-inline.js');
  assert.deepEqual(Object.keys(inline), Object.keys(art.sheets), 'run node tools/build-world-art.mjs');
  for (const name of Object.keys(art.sheets)) {
    assert.equal(art.sheets[name], 'assets/world/' + name + '.png', name + ' points at its PNG');
    const file = readFileSync(join(root, 'assets', 'world', name + '.png')).toString('base64');
    assert.equal(inline[name], 'data:image/png;base64,' + file, name + ': run node tools/build-world-art.mjs');
  }
  assert.deepEqual(art.atlas, JSON.parse(readFileSync(join(root, 'assets', 'world', 'props.json'), 'utf8')));
});

// The world art is moving from Endesga 32 to a 128-colour palette (tools/art/v4.py: Endesga 64
// plus an in-between shade on each ramp); until every sheet is redrawn, either is allowed.
const V4 = readFileSync(join(root, 'tools', 'art', 'v4.py'), 'utf8');
const hexes = (name) => V4.match(new RegExp(name + ' = \\[([^\\]]*)\\]'))[1].match(/'([0-9a-f]{6})'/g).map((h) => '#' + h.slice(1, 7));
const PALETTE128 = hexes('E64').concat(hexes('MIDS'));

test('every sprite pixel is an Endesga 32 or 128-palette colour, or fully clear', () => {
  assert.equal(new Set(PALETTE128).size, 128);
  const ok = new Set(Object.values(pixel.ENDESGA32).map((h) => h.toLowerCase()).concat(PALETTE128));
  // Approved SpriteCook sprites keep their own colours (the new look); their sources sit in
  // assets/world/spritecook/, and tools/art/spritecook.py packs them into props.png. The campus
  // ground is laid from the SpriteCook grass/path tileset (tools/art/ground_tiles.py), so it is left out.
  const scale = art.scale;
  const own = readdirSync(join(root, 'assets', 'world', 'spritecook')).map((f) => art.atlas[f.replace(/\.png$/, '')]).filter(Boolean);
  const ownPixel = (x, y) => own.some((a) => x >= a[0] * scale && x < (a[0] + a[2]) * scale && y >= a[1] * scale && y < (a[1] + a[3]) * scale);
  for (const name of ['tiles', 'props', 'player', 'pets']) {
    const png = readPng(readFileSync(join(root, 'assets', 'world', name + '.png')));
    for (let i = 0; i < png.data.length; i += png.bpp) {
      if (png.bpp === 4 && png.data[i + 3] === 0) continue;
      if (name === 'props' && ownPixel((i / png.bpp) % png.w, Math.floor(i / png.bpp / png.w))) continue;
      if (png.bpp === 4) assert.equal(png.data[i + 3], 255, name + ': no half-clear pixels');
      const hex = '#' + [0, 1, 2].map((k) => png.data[i + k].toString(16).padStart(2, '0')).join('');
      assert.ok(ok.has(hex), name + ' uses ' + hex);
    }
  }
});

test('the sheets are drawn at the declared detail scale', () => {
  // five 16x32 frames by four directions, at art.scale pixels per room pixel, one
  // block per layer of the look (js/look.js)
  const png = readPng(readFileSync(join(root, 'assets', 'world', 'player.png')));
  assert.equal(png.w, 80 * art.scale); assert.equal(png.h, 128 * art.scale * look.LAYERS.length);
  // three 16px frames by four directions, per pet
  const pets = readPng(readFileSync(join(root, 'assets', 'world', 'pets.png')));
  assert.equal(pets.w, 48 * art.scale); assert.equal(pets.h, 64 * art.scale * look.PETS.filter((p) => p.id !== 'none').length);
  const props = readPng(readFileSync(join(root, 'assets', 'world', 'props.png')));
  for (const [name, a] of Object.entries(art.atlas)) {
    assert.ok((a[0] + a[2]) * art.scale <= props.w && (a[1] + a[3]) * art.scale <= props.h, name + ' fits the sheet');
  }
});

/* ---------------------------------------------------- the campus and its rooms */

import rooms from '../js/rooms.js';

test('every room is a whole rectangle, and every prop has a sprite', () => {
  for (const [id, r] of Object.entries(world.ROOMS)) {
    assert.equal(r.id, id);
    const w = r.tiles[0].length;
    r.tiles.forEach((row, i) => assert.equal(row.length, w, id + ' row ' + i));
    for (const p of r.props) assert.ok(p.grey || art.atlas[p.art || p.id], id + ': ' + p.id + ' has a sprite or a greybox');
  }
  assert.ok(art.atlas.doorshut);
});

test('every way out leads to a room that has a way to put you down', () => {
  for (const r of Object.values(world.ROOMS)) {
    for (const e of r.exits) {
      if (!e.to) continue;
      const there = world.ROOMS[e.to];
      assert.ok(there, r.id + ' leads to ' + e.to);
      assert.ok(there.entries && there.entries[r.id], e.to + ' has an entry from ' + r.id);
      const p = world.entry(there, r.id);
      assert.equal(world.collides(there, p.x, p.y), false, 'arriving in ' + e.to + ' from ' + r.id + ' is clear');
      assert.equal(world.exitAt(there, p), null, 'arriving in ' + e.to + ' from ' + r.id + ' is not on a way out');
    }
  }
});

test('the corridor has a door for each rank room, and shut ones are solid', () => {
  const locks = world.DOORS.map((d) => d.lock).filter(Boolean);
  assert.deepEqual(locks, rooms.ROOMS.map((r) => r.id));
  const hall = world.ROOMS.hall;
  const d = world.DOORS.find((x) => x.lock === 'cold-room');
  const below = { x: d.x * 16 + 16, y: 82, facing: 'up', moving: false, frame: 0, clock: 0 };
  const shut = new Set(['cold-room']);
  let s = below;
  for (let i = 0; i < 60; i++) s = world.step(hall, s, { up: true }, 1 / 30, shut);
  assert.equal(world.exitAt(hall, s), null, 'a shut door stops you');
  s = below;
  for (let i = 0; i < 60; i++) s = world.step(hall, s, { up: true }, 1 / 30, new Set());
  assert.equal(world.exitAt(hall, s).to, 'cold-room', 'an open one lets you through');
});

test('what each prop does is something the room view knows', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const own = new Set(['bench', 'scope', 'incubator', 'door', 'soon', 'room-info', 'lamp', 'grant-info', 'grants-open', 'talk', 'note', 'shed', 'event-open', 'events-info', 'read', 'ranks', 'daily', 'trips', 'museum', 'punt', 'gossip', 'story', 'letter', 'casebook', 'dish']);
  for (const r of Object.values(world.ROOMS)) {
    for (const p of r.props) {
      if (!p.use) continue;
      assert.ok(p.label, r.id + ': ' + p.id + ' has a hint');
      if (!own.has(p.use)) assert.ok(registered.has(p.use) || html.includes('id="' + p.use + '"'), r.id + ': ' + p.id + ' uses #' + p.use);
      if (p.use === 'door') assert.ok(world.ROOMS[p.to], p.id + ' opens onto a room');
    }
  }
});

test('the weather is decided by the hour, the same for everyone, and it does rain', () => {
  assert.equal(world.weather('2026-12-12', 9), world.weather('2026-12-12', 9));
  let wet = 0;
  for (let d = 1; d <= 28; d++) for (let h = 0; h < 24; h++) if (world.weather('2026-2-' + d, h) === 'rain') wet++;
  assert.ok(wet > 28 * 24 * 0.08 && wet < 28 * 24 * 0.3, 'some hours rain, most do not: ' + wet);
});

test('footsteps know wood from tile, and path from grass', () => {
  assert.equal(world.surfaceAt(world.ROOMS.main, 100, 100), 'wood');
  assert.equal(world.surfaceAt(world.ROOMS.hall, 100, 100), 'tile');
  assert.equal(world.surfaceAt(world.ROOMS['corner-office'], 100, 100), 'carpet');
  assert.equal(world.surfaceAt(world.ROOMS.campus, 31 * 16 + 4, 15 * 16 + 8), 'stone');
  assert.equal(world.surfaceAt(world.ROOMS.campus, 6 * 16, 16 * 16), 'grass');
});

test('something landing on your feet never traps you: you can walk off it', () => {
  const p = world.newPlayer(room);
  const tx = Math.floor(p.x / world.TILE), ty = Math.floor((p.y - 1) / world.TILE);
  const boxed = Object.assign({}, room, { props: room.props.concat([{ id: 'crate', solid: [tx - 1, ty - 1, 3, 3] }]) });
  assert.ok(world.collides(boxed, p.x, p.y), 'the player starts inside the crate');
  let s = p;
  for (let i = 0; i < 120; i++) s = world.step(boxed, s, { up: false, down: true, left: false, right: false }, 1 / 60);
  assert.ok(s.y > p.y + 20, 'walked out of it');
  assert.ok(!world.collides(boxed, s.x, s.y), 'and is clear of it');
});

test('the world clock runs a whole day in twenty minutes, starting mid-morning', () => {
  assert.equal(world.DAY_SECONDS, 1200);
  assert.equal(world.hourAt(0), world.START_HOUR);
  assert.equal(world.hourAt(600), (world.START_HOUR + 12) % 24);
  assert.equal(world.hourAt(1200), world.START_HOUR);
  assert.equal(world.dayAt(0), 0);
  assert.equal(world.dayAt(1200), 1);
  assert.equal(world.hourAt(-5), world.START_HOUR, 'bad input is clamped');
});

test('walking off something on your feet never lets you slip through a wall', () => {
  const p = world.newPlayer(room);
  const tx = Math.floor(p.x / world.TILE), ty = Math.floor((p.y - 1) / world.TILE);
  // a piece covering the player and running right up to the back wall
  const boxed = Object.assign({}, room, { props: room.props.concat([{ id: 'crate', solid: [tx - 1, 0, 3, ty + 2] }]) });
  let s = p;
  for (let i = 0; i < 600; i++) s = world.step(boxed, s, { up: true, down: false, left: false, right: false }, 1 / 60);
  assert.ok(s.y > world.TILE, 'still inside the room, not through the top wall');
});

test('every place on the campus can be walked to from the lab door', async () => {
  const explore = (await import('../js/explore.js')).default;
  const c = world.ROOMS.campus, H = c.tiles.length, W = c.tiles[0].length;
  const free = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !world.collides(c, x * 16 + 8, y * 16 + 12);
  const seen = new Set(), todo = [[54, 13]];
  while (todo.length) {
    const [x, y] = todo.pop(), k = x + ',' + y;
    if (seen.has(k) || !free(x, y)) continue;
    seen.add(k);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const near = (x, y, w, h) => {
    for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) if (seen.has(xx + ',' + yy)) return true;
    return false;
  };
  for (const p of c.props) if (p.use) assert.ok(near(p.solid[0], p.solid[1], p.solid[2], p.solid[3]), p.id + ' can be reached');
  for (const n of explore.NOTES) if (n.room === 'campus') assert.ok(seen.has(n.x + ',' + n.y), n.id + ' can be picked up');
  for (const [x, y] of world.SPOTS.campus) assert.ok(near(x, y, 1, 1), 'someone at ' + x + ',' + y + ' can be talked to');
});
