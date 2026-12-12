/*
 * Splice: the walkable rooms. Plain data and pure functions, no DOM, no dependencies.
 *
 * A room is a grid of 16 pixel tiles written as strings, one character a tile, plus a
 * list of props. The player is a point at their feet with a small box around it; the
 * box, not the sprite, is what bumps into walls and benches, so the head can overlap
 * a bench top the way it does in any cosy top-down game.
 *
 * Everything here works in room pixels (16 to a tile). js/world-view.js scales that up
 * and draws it, and owns the keyboard; this file only answers "where am I now?" and
 * "what am I facing?", so both can be tested without a browser.
 *
 * A prop's `use` names what pressing E does. Most name the id of a button the
 * one-screen lab already has (the map, the shelf, the shop...), so walking up to the
 * corkboard does exactly what clicking it did. 'bench' opens the circuit editor.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.world = api;
  }
})(function () {
  'use strict';

  const TILE = 16;
  const SPEED = 64;            // room pixels a second, four tiles
  const FEET = { w: 10, h: 6 }; // the box that collides, centred on x, ending at y
  const REACH = 10;            // how far in front of the feet E looks
  const FRAME_TIME = 0.14;     // seconds per walk frame
  const DIRS = ['down', 'left', 'right', 'up'];

  /*
   * Tile characters. Anything not listed is floor.
   *   #  wall (solid)
   *   w  window in the wall (solid)
   *   .  floor
   *   d  door: floor you can stand on, marks a way out
   */
  const SOLID_TILES = new Set(['#', 'w']);

  /*
   * The main lab. 20 by 13 tiles = 320 by 208 room pixels, drawn at 3x = 960 by 624.
   * The top three rows are the back wall, with two windows; the door is bottom middle.
   */
  const MAIN_LAB = {
    id: 'main',
    name: 'The lab',
    tiles: [
      '####################',
      '##ww######ww####ww##',
      '##ww######ww####ww##',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#..................#',
      '#########dd#########',
    ],
    start: { x: 160, y: 168, facing: 'up' },
    /*
     * Props, in tiles. `solid` rects block walking (often only the lower part of a
     * prop, so you can stand "behind" its top edge); `use` is what E does; `label`
     * is the hint shown when you face it.
     */
    props: [
      { id: 'bench',     x: 7,  y: 5,  w: 6, h: 2, solid: [7, 5, 6, 2], use: 'bench',      label: 'Build a circuit' },
      { id: 'scope',     x: 3,  y: 3,  w: 2, h: 2, solid: [3, 3, 2, 2], use: 'scope',      label: 'Look down the microscope' },
      { id: 'incubator', x: 15, y: 3,  w: 2, h: 2, solid: [15, 3, 2, 2], use: 'incubator', label: 'Check your creature' },
      { id: 'shelf',     x: 12, y: 1,  w: 3, h: 3, solid: [12, 3, 3, 1], use: 'to-shelf',  label: 'The shelf' },
      { id: 'map',       x: 5,  y: 1,  w: 3, h: 2, solid: null,          use: 'to-map',    label: 'The map', wall: true },
      { id: 'clock',     x: 9,  y: 1,  w: 1, h: 1, solid: null,          use: 'chal-open', label: 'Challenges', wall: true },
      { id: 'frames',    x: 1,  y: 1,  w: 1, h: 2, solid: null,          use: 'ach-open',  label: 'Awards', wall: true },
      { id: 'till',      x: 1,  y: 8,  w: 2, h: 2, solid: [1, 8, 2, 2],  use: 'shop-open', label: 'The shop' },
      { id: 'tank',      x: 17, y: 8,  w: 2, h: 2, solid: [17, 8, 2, 2], use: 'gel-open',  label: 'Gel tank' },
      { id: 'radio',     x: 1,  y: 4,  w: 1, h: 1, solid: [1, 4, 1, 1],  use: 'settings-open', label: 'Settings' },
      { id: 'plant',     x: 18, y: 3,  w: 1, h: 1, solid: [18, 3, 1, 1], use: null,        label: null },
    ],
    exits: [
      { x: 9, y: 12, w: 2, h: 1, to: null, label: 'The corridor (soon)' },
    ],
  };

  const ROOMS = { main: MAIN_LAB };

  function tileAt(room, tx, ty) {
    const row = room.tiles[ty];
    if (!row || tx < 0 || tx >= row.length) return '#';
    return row[tx];
  }

  /* Is this tile blocked, by the walls or by a prop's solid part? */
  function blocked(room, tx, ty) {
    if (SOLID_TILES.has(tileAt(room, tx, ty))) return true;
    for (const p of room.props) {
      const s = p.solid;
      if (s && tx >= s[0] && tx < s[0] + s[2] && ty >= s[1] && ty < s[1] + s[3]) return true;
    }
    return false;
  }

  function feetBox(x, y) {
    return { x0: x - FEET.w / 2, y0: y - FEET.h, x1: x + FEET.w / 2, y1: y };
  }

  /* Does the feet box at (x, y) overlap anything solid? */
  function collides(room, x, y) {
    const b = feetBox(x, y);
    const tx0 = Math.floor(b.x0 / TILE), tx1 = Math.floor((b.x1 - 0.001) / TILE);
    const ty0 = Math.floor(b.y0 / TILE), ty1 = Math.floor((b.y1 - 0.001) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) if (blocked(room, tx, ty)) return true;
    }
    return false;
  }

  function newPlayer(room) {
    const s = room.start;
    return { x: s.x, y: s.y, facing: s.facing || 'down', moving: false, frame: 0, clock: 0 };
  }

  /*
   * Advance the player by dt seconds. `input` is {up, down, left, right} booleans.
   * Each axis moves on its own, so walking into a wall at an angle slides along it.
   * Diagonals are normalised so they are not faster. Returns a new state.
   */
  function step(room, state, input, dt) {
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const next = Object.assign({}, state);
    next.moving = dx !== 0 || dy !== 0;
    if (!next.moving) {
      next.frame = 0;
      next.clock = 0;
      return next;
    }
    // Facing follows the most recent clear direction; vertical wins a tie so
    // walking diagonally up a room shows your back.
    if (dy !== 0) next.facing = dy < 0 ? 'up' : 'down';
    if (dx !== 0 && dy === 0) next.facing = dx < 0 ? 'left' : 'right';
    const len = Math.hypot(dx, dy);
    const dist = SPEED * Math.min(dt, 0.1);
    const mx = (dx / len) * dist, my = (dy / len) * dist;
    if (!collides(room, next.x + mx, next.y)) next.x += mx;
    if (!collides(room, next.x, next.y + my)) next.y += my;
    next.clock = state.clock + dt;
    next.frame = Math.floor(next.clock / FRAME_TIME) % 4;
    return next;
  }

  /* The point E checks: just in front of the feet, the way the player faces. */
  function lookPoint(state) {
    const off = { up: [0, -FEET.h - REACH], down: [0, REACH], left: [-REACH - FEET.w / 2, -3], right: [REACH + FEET.w / 2, -3] };
    const o = off[state.facing] || off.down;
    return { x: state.x + o[0], y: state.y + o[1] };
  }

  /*
   * The prop the player is facing, or null. Floor props are found by the look point
   * landing on them; wall props (the map, the clock) count when you stand under them
   * facing up, since you can't walk into a wall to touch them.
   */
  function facingProp(room, state) {
    const p = lookPoint(state);
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    let best = null;
    for (const prop of room.props) {
      if (!prop.use) continue;
      const inX = tx >= prop.x && tx < prop.x + prop.w;
      if (prop.wall) {
        if (state.facing === 'up' && inX && ty <= prop.y + prop.h + 1) best = best || prop;
        continue;
      }
      if (inX && ty >= prop.y && ty < prop.y + prop.h) return prop;
    }
    return best;
  }

  /* The exit the player is standing on, or null. */
  function exitAt(room, state) {
    const tx = Math.floor(state.x / TILE), ty = Math.floor((state.y - 1) / TILE);
    for (const e of room.exits || []) {
      if (tx >= e.x && tx < e.x + e.w && ty >= e.y && ty < e.y + e.h) return e;
    }
    return null;
  }

  /* Draw order: things whose feet are lower on screen are drawn later (in front). */
  function sortY(prop) {
    return (prop.solid ? prop.solid[1] + prop.solid[3] : prop.y + prop.h) * TILE;
  }

  return {
    TILE, SPEED, FEET, DIRS, ROOMS, MAIN_LAB,
    tileAt, blocked, collides, newPlayer, step, lookPoint, facingProp, exitAt, sortY,
  };
});
