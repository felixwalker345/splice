/*
 * Splice: the cast wander about their own patch of a room.
 *
 * Felix (2026-12-13): "let npcs move around in their designated areas". Each person has a
 * home spot (js/world.js SPOTS). Now and then they stroll to another free tile within two
 * tiles of it, pause there a while, and stroll on. They keep out of doorways, off the tiles
 * in front of anything you use, and off the tile you stand on, so they never block the way
 * to the bench or a door. Talk to someone and they stop to face you for a few seconds.
 *
 * Pure of the DOM: `move` takes the room, the person's prop and the player, and updates the
 * prop. The prop's x/y stay whole tiles (what E and the shadows use); its px/py are where
 * the feet are drawn, in room pixels, between tiles while walking.
 */
(function (factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.worldWander = factory(ns.world);
  }
})(function (W) {
  'use strict';

  const RANGE = 2;          // tiles from home a person may stroll
  const SPEED = 18;         // room px a second: an amble, well under the player's pace
  const PAUSE = [2.5, 6];   // seconds stood still between strolls
  const CHAT = 4;           // seconds a person stays put after you talk to them

  /* A small, repeatable random number per person, so tests and replays agree. */
  function rng(state) {
    state.seed = (state.seed * 1103515245 + 12345) % 2147483648;
    return state.seed / 2147483648;
  }

  /* Tiles a person must not stand on: doorways and the tile in front of anything you use. */
  function keepClear(room, tx, ty) {
    for (const e of room.exits || []) {
      if (tx >= e.x - 1 && tx < e.x + e.w + 1 && ty >= e.y - 2 && ty < e.y + e.h + 1) return true;
    }
    for (const p of room.props) {
      if (!p.use || p.npc || p.decal) continue;
      const front = p.solid ? p.solid[1] + p.solid[3] : p.y + p.h;
      const x0 = p.solid ? p.solid[0] : p.x, w = p.solid ? p.solid[2] : p.w;
      if (tx >= x0 && tx < x0 + w && ty === front) return true;
    }
    return false;
  }

  function free(room, tx, ty, player, others) {
    if (W.blocked(room, tx, ty, null, others)) return false;
    if (keepClear(room, tx, ty)) return false;
    if (player && Math.floor(player.x / W.TILE) === tx && Math.floor((player.y - 1) / W.TILE) === ty) return false;
    return true;
  }

  /* The walk goes across first, then up or down: every tile on that L must be free. */
  function pathFree(room, x0, y0, x1, y1, player, others) {
    for (let x = x0; x !== x1; x += Math.sign(x1 - x0)) {
      if (!free(room, x + Math.sign(x1 - x0), y0, player, others)) return false;
    }
    for (let y = y0; y !== y1; y += Math.sign(y1 - y0)) {
      if (!free(room, x1, y + Math.sign(y1 - y0), player, others)) return false;
    }
    return true;
  }

  /* Pick somewhere new near home, or null if nowhere is free. */
  function pick(room, prop, player, others) {
    const s = prop.wander;
    for (let tries = 0; tries < 8; tries++) {
      const tx = s.home[0] + Math.round((rng(s) * 2 - 1) * RANGE);
      const ty = s.home[1] + Math.round((rng(s) * 2 - 1) * RANGE);
      if ((tx !== prop.x || ty !== prop.y) && pathFree(room, prop.x, prop.y, tx, ty, player, others)) return [tx, ty];
    }
    return null;
  }

  /* Start wandering: remember home. Safe to call every frame. */
  function setup(prop, index) {
    if (prop.wander) return prop.wander;
    prop.wander = { home: [prop.x, prop.y], to: null, wait: 1 + index * 0.7, last: null,
      seed: 7 + index * 977 + prop.x * 31 + prop.y * 17, facing: null };
    prop.px = prop.x * W.TILE + 8;
    prop.py = prop.y * W.TILE + 14;
    return prop.wander;
  }

  /* Someone has just been spoken to: stand still a moment. */
  function hold(prop) {
    if (!prop.wander) return;
    prop.wander.wait = CHAT;
    prop.wander.to = null;
    prop.px = prop.x * W.TILE + 8;
    prop.py = prop.y * W.TILE + 14;
  }

  /*
   * Advance one person to time `t` (seconds). Returns the way they face while walking, or
   * null when standing (the caller keeps whatever facing it had).
   */
  function move(room, prop, player, t, index) {
    const s = setup(prop, index || 0);
    const dt = s.last === null ? 0 : Math.min(0.1, Math.max(0, t - s.last));
    s.last = t;
    if (!s.to) {
      s.wait -= dt;
      if (s.wait > 0) return null;
      const others = new Set(room.props.filter(function (p) { return p.npc; }));
      s.to = pick(room, prop, player, others);
      s.wait = PAUSE[0] + rng(s) * (PAUSE[1] - PAUSE[0]);
      if (!s.to) return null;
    }
    const gx = s.to[0] * W.TILE + 8, gy = s.to[1] * W.TILE + 14;
    const dx = gx - prop.px, dy = gy - prop.py;
    const d = Math.hypot(dx, dy), step = SPEED * dt;
    // the one tile they stand on: never the player's
    if (player && Math.hypot(player.x - gx, player.y - gy) < 10) { s.to = null; return null; }
    if (d <= step) {
      prop.px = gx; prop.py = gy;
      s.to = null;
    } else {
      // walk the long way first, like the player does, so they move along the floorboards
      if (Math.abs(dx) > 0.5) prop.px += Math.sign(dx) * Math.min(step, Math.abs(dx));
      else prop.py += Math.sign(dy) * Math.min(step, Math.abs(dy));
    }
    const nx = Math.round((prop.px - 8) / W.TILE), ny = Math.round((prop.py - 14) / W.TILE);
    prop.x = nx; prop.y = ny;
    if (prop.solid) prop.solid = [nx, ny, 1, 1];
    if (!s.to) return null;
    return Math.abs(dx) > 0.5 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
  }

  return { RANGE: RANGE, SPEED: SPEED, setup: setup, move: move, hold: hold, keepClear: keepClear, free: free };
});
