/*
 * Splice: free decorating. Plain data and pure functions, no DOM; depends only on
 * js/world.js.
 *
 * Decorations you buy in the shop (js/coins.js) can be put down anywhere sensible in
 * the lab and in the rank rooms you have opened: posters and the trophy shelf hang on
 * the back wall, plants, lamps and the stool stand on the floor, the rug lies under
 * everything. Each piece goes in one place at a time; picking it up puts it back in
 * your pocket.
 *
 * Where a piece may go is checked here, so the room can never be blocked: a floor
 * piece must sit on plain free floor, off the doors, and once it is down every door
 * and every thing you can use must still be reachable from where you come in.
 *
 * The room's own furniture (the bench, the tanks, the shelf) can be moved too, in the
 * rooms that are yours, under the same rule: nothing may end up out of reach.
 *
 * Store: splice.decor.v1 = { v: 1, placed: { itemId: { room, x, y } },
 *   moved: { roomId: { propId: { x, y } } } }, in tiles.
 */
(function (factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./world.js'));
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.decor = factory(ns.world);
  }
})(function (world) {
  'use strict';

  const KEY = 'splice.decor.v1';

  /* The rooms you may decorate: the lab, your college room, and every rank room once it is yours. */
  const ROOMS = ['main', 'own-bench', 'cold-room', 'teaching-room', 'culture-room', 'corner-office', 'college-room'];

  /*
   * Every shop decoration, as it stands in a room. Sizes are in tiles. `art` is the
   * sprite in js/world-art.js; `lamp` pieces can be switched on and off with E.
   */
  const ITEMS = {
    'poster-palette':  { kind: 'wall',  w: 1, h: 2, art: 'deco-poster-palette' },
    'poster-cell':     { kind: 'wall',  w: 1, h: 2, art: 'deco-poster-cell' },
    'poster-creature': { kind: 'wall',  w: 1, h: 2, art: 'deco-poster-creature' },
    'photo-ode':       { kind: 'wall',  w: 1, h: 2, art: 'deco-photo-ode' },
    'trophy-wall':     { kind: 'wall',  w: 2, h: 2, art: 'deco-trophy-wall' },
    'lamp-neon':       { kind: 'wall',  w: 2, h: 1, art: 'deco-lamp-neon', lamp: true },
    'plant-spider':    { kind: 'floor', w: 1, h: 1, art: 'deco-plant-spider' },
    'plant-cactus':    { kind: 'floor', w: 1, h: 1, art: 'deco-plant-cactus' },
    'mug':             { kind: 'floor', w: 1, h: 1, art: 'deco-mug' },
    'meteorite':       { kind: 'floor', w: 1, h: 1, art: 'deco-meteorite' },
    'lamp-desk':       { kind: 'floor', w: 1, h: 1, art: 'deco-lamp-desk', lamp: true },
    'lamp-lava':       { kind: 'floor', w: 1, h: 1, art: 'deco-lamp-lava', lamp: true },
    'stool':           { kind: 'floor', w: 1, h: 1, art: 'stool', walkable: true },
    'rug':             { kind: 'decal', w: 3, h: 2, art: 'deco-rug' },
    'orrery':          { kind: 'floor', w: 1, h: 1, art: 'deco-orrery' },
    'portrait-oils':   { kind: 'wall',  w: 1, h: 2, art: 'deco-portrait-oils' },
    'gown-stand':      { kind: 'floor', w: 1, h: 1, art: 'deco-gown-stand' },
    /* Chapter eight's two. Both borrow art until their own is drawn (docs/art-list.md). */
    'dye-press':       { kind: 'floor', w: 1, h: 1, art: 'waterbath' },
    'pigment-shelf':   { kind: 'wall',  w: 2, h: 1, art: 'buttery-shelf' },
    /* Chapter nine's two, borrowing art in the same way. */
    'shaker':          { kind: 'floor', w: 1, h: 1, art: 'waterbath' },
    'growth-chart':    { kind: 'wall',  w: 1, h: 1, art: 'deco-portrait-oils' },
  };
  const ORDER = Object.keys(ITEMS);

  function empty() { return { v: 1, placed: {}, moved: {} }; }

  /* Read whatever was stored, dropping anything that no longer makes sense. */
  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    const placed = raw.placed && typeof raw.placed === 'object' ? raw.placed : {};
    for (const id of ORDER) {
      const p = placed[id];
      if (!p || ROOMS.indexOf(p.room) < 0) continue;
      const x = Math.floor(Number(p.x)), y = Math.floor(Number(p.y));
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      out.placed[id] = { room: p.room, x: x, y: y };
    }
    const moved = raw.moved && typeof raw.moved === 'object' ? raw.moved : {};
    for (const roomId of ROOMS) {
      const m = moved[roomId];
      if (!m || typeof m !== 'object') continue;
      for (const pid of Object.keys(m)) {
        const x = Math.floor(Number(m[pid] && m[pid].x)), y = Math.floor(Number(m[pid] && m[pid].y));
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        (out.moved[roomId] = out.moved[roomId] || {})[pid] = { x: x, y: y };
      }
    }
    return out;
  }

  function where(record, id) {
    return (record && record.placed && record.placed[id]) || null;
  }

  /* A placed piece as a room prop, the same shape as the props in js/world.js. */
  function propOf(id, at) {
    const it = ITEMS[id];
    const p = { id: 'decor-' + id, art: it.art, decor: id, x: at.x, y: at.y, w: it.w, h: it.h,
      use: it.lamp ? 'lamp' : null, label: it.lamp ? 'The lamp' : null, solid: null };
    if (it.kind === 'wall') p.wall = true;
    else if (it.kind === 'decal') p.decal = true;
    else if (!it.walkable) p.solid = [at.x, at.y, it.w, it.h];
    return p;
  }

  /* The pieces placed in one room, as props, in a steady order. */
  function propsFor(record, roomId, room) {
    const out = [];
    for (const id of ORDER) {
      const at = where(record, id);
      if (at && at.room === roomId && inside(room, propOf(id, at))) out.push(propOf(id, at));
    }
    return out;
  }

  /* The placed piece covering tile (tx, ty) of a room, or null. Wall pieces count the whole wall below them. */
  function at(record, room, tx, ty) {
    let decal = null;
    for (const p of propsFor(record, room.id)) {
      if (tx < p.x || tx >= p.x + p.w) continue;
      const y1 = p.wall ? (room.wallRows || p.y + p.h) : p.y + p.h;
      if (ty < p.y || ty >= y1) continue;
      if (p.decal) decal = decal || p.decor; else return p.decor;
    }
    return decal;
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  }

  function onExit(room, x, y, w, h) {
    for (const e of room.exits || []) if (overlaps({ x: x, y: y, w: w, h: h }, e)) return true;
    return false;
  }

  /* Would this box sit where you appear, coming in by any door (your feet box, in tiles)? */
  function onArrival(room, box) {
    const T = world.TILE, F = world.FEET;
    const spots = [room.start].concat(Object.keys(room.entries || {}).map(function (k) { return room.entries[k]; }));
    for (const s of spots) {
      const x0 = Math.floor((s.x - F.w / 2) / T), x1 = Math.floor((s.x + F.w / 2 - 0.001) / T);
      const y0 = Math.floor((s.y - F.h) / T), y1 = Math.floor((s.y - 0.001) / T);
      if (overlaps(box, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 })) return true;
    }
    return false;
  }

  /*
   * Can every door and everything you use still be reached, from where you come in,
   * with these props in the room? A flood fill over the tiles.
   */
  function reachable(room, props) {
    const r = Object.assign({}, room, { props: props });
    const H = room.tiles.length, Wd = room.tiles[0].length;
    const seen = new Uint8Array(Wd * H);
    // fill out from the way in, so the doors and everything else must join up to it
    const e0 = (room.exits || [])[0];
    const sx = e0 ? e0.x : Math.floor(room.start.x / world.TILE);
    const sy = e0 ? e0.y : Math.floor((room.start.y - 1) / world.TILE);
    const queue = [[sx, sy]];
    seen[sy * Wd + sx] = 1;
    while (queue.length) {
      const c = queue.pop();
      for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = c[0] + d[0], y = c[1] + d[1];
        if (x < 0 || y < 0 || x >= Wd || y >= H || seen[y * Wd + x]) continue;
        if (world.blocked(r, x, y)) continue;
        seen[y * Wd + x] = 1;
        queue.push([x, y]);
      }
    }
    const ok = function (x, y) { return x >= 0 && y >= 0 && x < Wd && y < H && seen[y * Wd + x] === 1; };
    for (const e of room.exits || []) {
      let any = false;
      for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) any = any || ok(x, y);
      if (!any) return false;
    }
    for (const p of props) {
      if (!p.use || p.decal) continue;
      let any = false;
      if (p.wall) {
        const foot = room.wallRows || p.y + p.h;
        for (let x = p.x; x < p.x + p.w; x++) any = any || ok(x, foot) || ok(x, foot + 1);
      } else {
        const b = p.solid ? { x: p.solid[0], y: p.solid[1], w: p.solid[2], h: p.solid[3] } : p;
        for (let x = b.x - 1; x <= b.x + b.w; x++) {
          for (let y = b.y - 1; y <= b.y + b.h; y++) {
            const inside = x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
            if (!inside && (x === b.x - 1 || x === b.x + b.w) !== (y === b.y - 1 || y === b.y + b.h)) any = any || ok(x, y);
          }
        }
      }
      if (!any) return false;
    }
    return true;
  }

  /*
   * May piece `id` go at tile (x, y) of `room`? Returns {ok, why}; `why` is a short
   * reason fit to show the player. The piece's own current place is ignored, so this
   * also answers "may I move it there?".
   */
  function check(room, record, id, x, y) {
    const it = ITEMS[id];
    if (!it) return { ok: false, why: 'That is not a decoration' };
    if (!room || ROOMS.indexOf(room.id) < 0) return { ok: false, why: 'You can only decorate the lab and your own rooms' };
    const mine = { x: x, y: y, w: it.w, h: it.h };
    const others = propsFor(record, room.id).filter(function (p) { return p.decor !== id; });
    const all = room.props.concat(others);
    const wallRows = room.wallRows || 0;
    for (let ty = y; ty < y + it.h; ty++) {
      for (let tx = x; tx < x + it.w; tx++) {
        const c = world.tileAt(room, tx, ty);
        if (it.kind === 'wall') {
          if (ty < 1 || ty >= wallRows - 1 || c !== '#' || tx < 1 || tx >= room.tiles[0].length - 1) {
            return { ok: false, why: 'Hang it on a bare stretch of wall' };
          }
        } else if (ty < wallRows || c !== '.') {
          return { ok: false, why: 'It needs clear floor' };
        }
      }
    }
    if (it.kind !== 'wall' && onExit(room, x, y, it.w, it.h)) return { ok: false, why: 'That would block the door' };
    if (it.kind === 'floor' && !it.walkable && onArrival(room, mine)) return { ok: false, why: 'That is where you walk in' };
    for (const p of all) {
      // tall things stood against the back wall (the shelf, the sink) cover it too
      if (it.kind === 'wall' && !p.wall && !p.decal && p.y < y + it.h && p.x < x + it.w && x < p.x + p.w) {
        return { ok: false, why: 'Something is already there' };
      }
      if (it.kind === 'wall' ? !p.wall : p.wall) continue;
      if (it.kind === 'decal' ? !p.decal : p.decal) continue;
      if (overlaps(mine, p)) return { ok: false, why: 'Something is already there' };
      if (it.kind === 'floor' && p.solid && overlaps(mine, { x: p.solid[0], y: p.solid[1], w: p.solid[2], h: p.solid[3] })) {
        return { ok: false, why: 'Something is already there' };
      }
    }
    if (it.kind === 'floor' && !it.walkable) {
      const props = all.concat([propOf(id, { x: x, y: y })]);
      if (!reachable(room, props)) return { ok: false, why: 'That would block the way' };
    }
    return { ok: true, why: '' };
  }

  /* Put piece `id` at (x, y) of `room`. Returns {ok, why, record}; a NEW record when it went down. */
  function place(room, record, id, x, y) {
    const rec = sanitise(record);
    const c = check(room, rec, id, x, y);
    if (!c.ok) return { ok: false, why: c.why, record: rec };
    rec.placed[id] = { room: room.id, x: x, y: y };
    return { ok: true, why: '', record: rec };
  }

  /* Pick piece `id` back up. Returns a NEW record. */
  function remove(record, id) {
    const rec = sanitise(record);
    delete rec.placed[id];
    return rec;
  }

  /* The pieces you own and have not put down anywhere, in shop order. */
  function pocket(record, owned) {
    return ORDER.filter(function (id) { return owned && owned[id] && !where(record, id); });
  }

  function load(storage) {
    try { return sanitise(JSON.parse((storage && storage.getItem(KEY)) || 'null')); } catch (e) { return empty(); }
  }
  function save(storage, record) {
    try { if (storage) storage.setItem(KEY, JSON.stringify(sanitise(record))); } catch (e) { /* private mode */ }
  }

  /* ---- the room's own furniture ---- */

  /* Can this prop of the room be picked up and moved? Furniture, rugs and wall pieces, in your rooms. */
  function movable(room, prop) {
    return !!room && ROOMS.indexOf(room.id) >= 0 && !!prop && !prop.decor &&
      !prop.npc && !prop.note && prop.use !== 'door' && !prop.over;
  }

  /* The tiles a prop takes up: its solid base if it has one, else its whole box. */
  function footprint(prop) {
    return prop.solid ? { x: prop.solid[0], y: prop.solid[1], w: prop.solid[2], h: prop.solid[3] }
      : { x: prop.x, y: prop.y, w: prop.w, h: prop.h };
  }

  /* A prop shifted to (x, y), its solid footprint carried with it. */
  function shifted(prop, x, y) {
    const dx = x - prop.x, dy = y - prop.y;
    const out = Object.assign({}, prop, { x: x, y: y });
    if (prop.solid) out.solid = [prop.solid[0] + dx, prop.solid[1] + dy, prop.solid[2], prop.solid[3]];
    return out;
  }

  /* Is the prop inside the room? A room can be resized after a save was made. */
  function inside(room, prop) {
    return !room || (prop.x >= 0 && prop.y >= 0 && prop.x + prop.w <= room.tiles[0].length && prop.y + prop.h <= room.tiles.length);
  }

  /* The room's props with your moves applied; a move that no longer fits the room is dropped. */
  function layout(record, roomId, props, room) {
    const m = (record && record.moved && record.moved[roomId]) || {};
    const out = props.map(function (p) {
      const q = m[p.id] ? shifted(p, m[p.id].x, m[p.id].y) : p;
      return inside(room, q) ? q : p;
    });
    /* a thing standing on another (the microscope on the bench) goes where that went */
    return out.map(function (p, i) {
      if (!p.on) return p;
      const k = props.findIndex(function (b) { return b.id === p.on; });
      if (k < 0) return p;
      return shifted(p, p.x + out[k].x - props[k].x, p.y + out[k].y - props[k].y);
    });
  }

  /* May the room's prop `propId` stand at (x, y)? `room.props` is the room as it is now. */
  function checkMove(room, record, propId, x, y) {
    const prop = room && room.props.find(function (p) { return p.id === propId; });
    if (!movable(room, prop)) return { ok: false, why: 'That stays where it is' };
    const next = shifted(prop, x, y);
    const foot = footprint(next);
    const wallRows = room.wallRows || 0;
    const others = room.props.filter(function (p) { return p.id !== propId; });
    if (prop.wall) {
      if (y !== prop.y) return { ok: false, why: 'It hangs on the wall' };
      for (let tx = x; tx < x + prop.w; tx++) {
        for (let ty = y; ty < Math.min(y + prop.h, wallRows - 1); ty++) {
          if (tx < 1 || tx >= room.tiles[0].length - 1 || world.tileAt(room, tx, ty) !== '#') {
            return { ok: false, why: 'Hang it on a bare stretch of wall' };
          }
        }
      }
      for (const p of others) {
        if (p.wall && overlaps(next, p)) return { ok: false, why: 'Something is already there' };
        // tall things stood against the back wall cover it too
        if (!p.wall && !p.decal && p.y < y + prop.h && p.x < x + prop.w && x < p.x + p.w) {
          return { ok: false, why: 'Something is already there' };
        }
      }
    } else {
      for (let ty = foot.y; ty < foot.y + foot.h; ty++) {
        for (let tx = foot.x; tx < foot.x + foot.w; tx++) {
          if (ty < wallRows || world.tileAt(room, tx, ty) !== '.') return { ok: false, why: 'It needs clear floor' };
        }
      }
      if (onExit(room, foot.x, foot.y, foot.w, foot.h)) return { ok: false, why: 'That would block the door' };
      if (prop.solid && onArrival(room, foot)) return { ok: false, why: 'That is where you walk in' };
      for (const p of others) {
        if (p.wall) continue;
        // a rug lies under anything; only another rug is in its way
        if (prop.decal ? !p.decal : p.decal) continue;
        // a loose piece (a stool) must not tuck itself inside another piece's picture either
        const theirs = !prop.decal && !prop.solid ? p : footprint(p);
        if (overlaps(foot, theirs)) return { ok: false, why: 'Something is already there' };
      }
    }
    if (!reachable(room, others.concat([next]))) return { ok: false, why: 'That would block the way' };
    return { ok: true, why: '' };
  }

  /* Move the room's prop. Returns {ok, why, record}; a NEW record when it moved. */
  function move(room, record, propId, x, y) {
    const rec = sanitise(record);
    const c = checkMove(room, rec, propId, x, y);
    if (!c.ok) return { ok: false, why: c.why, record: rec };
    const base = world.ROOMS[room.id].props.find(function (p) { return p.id === propId; });
    const m = (rec.moved[room.id] = rec.moved[room.id] || {});
    if (base && base.x === x && base.y === y) delete m[propId];
    else m[propId] = { x: x, y: y };
    return { ok: true, why: '', record: rec };
  }

  /*
   * What a click does in room design. `holding` is the piece in hand (or null), `fits`
   * says whether it would go down at the pointer, `under` is the piece under the pointer.
   * A piece that will not go down never sticks to your hand: click another to take that.
   */
  function clickDoes(holding, fits, under) {
    if (holding && fits) return 'drop';
    if (under && under !== holding) return 'lift';
    return holding ? 'refuse' : 'nothing';
  }

  return { KEY, ROOMS, ITEMS, ORDER, sanitise, where, propOf, propsFor, at, reachable, check, place, remove, pocket, load, save,
    movable, footprint, layout, checkMove, move, clickDoes };
});
