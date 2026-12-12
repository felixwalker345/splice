/*
 * Splice: draws the walkable lab and drives it from the keyboard.
 *
 * The room is a 320 by 208 canvas scaled up by a whole number, so every sprite pixel
 * stays square. It sits over the one-screen lab (#app), which stays underneath doing
 * all the real work: pressing E at a prop clicks that lab's own button, so the map,
 * the shop, the awards and the rest open exactly as they always have. Things that
 * are a whole screen rather than a pop-up (the bench, the map, the shelf) lift the
 * room away and show a "Back to the room" button until you return.
 *
 * Settings > Walk-around lab turns all of this off (html.one-screen-lab).
 */
(function () {
  'use strict';
  const root = globalThis;
  const doc = root.document;
  if (!doc) return;
  const S = root.Splice || {};
  const W = S.world, ART = S.worldArt;
  if (!W || !ART) return;

  const TILE = W.TILE;
  const room = W.MAIN_LAB;
  const RW = room.tiles[0].length * TILE, RH = room.tiles.length * TILE;
  const WALL_ROWS = 3;
  const ROWS = { down: 0, left: 1, right: 2, up: 3 };
  // Uses that are a whole screen of the old lab, so the room steps aside for them.
  const SCREENS = new Set(['bench', 'scope', 'incubator', 'to-map', 'to-shelf']);
  // Single-key lab shortcuts that would change the hidden screen under the room.
  const SWALLOW = new Set(['r', 'R', 'u', 'U', 'c', 'C', 'p', 'P', 'm', 'M', '[', ']',
    '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const MOVE = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  };
  const USE_KEYS = new Set(['e', 'E', ' ', 'Enter']);

  /* Glows, in prop-sprite pixels: [prop id, dx, dy, radius, palette colour]. */
  const GLOWS = [
    ['bench', 49, 8, 46, 'cyan'], ['incubator', 15, 20, 32, 'green'], ['shelf', 24, 22, 36, 'lemon'],
    ['tank', 15, 14, 30, 'sky'], ['scope', 12, 16, 18, 'cyan'], ['till', 12, 6, 16, 'gold'],
  ];
  const HEX = { cyan: '#2ce8f5', green: '#63c74d', lemon: '#fee761', sky: '#0099db', gold: '#feae34', paper: '#c0cbdc', navy: '#124e89', ink: '#181425' };

  let el = {};
  let ctx, light, lctx;
  let sheets = {};
  let player = W.newPlayer(room);
  const held = new Set();
  let lastT = 0, blinkUntil = 0, nextBlink = 2;
  let away = false;            // the room has stepped aside for a screen of the old lab
  let target = null;

  function on() { return !doc.documentElement.classList.contains('one-screen-lab'); }
  function calm() { return doc.documentElement.classList.contains('calm'); }
  function night() { const h = new Date().getHours(); return h < 7 || h >= 19; }

  function load(name) {
    const img = new root.Image();
    img.src = ART.sheets[name];
    return img;
  }

  /* ---- drawing ---- */

  function tile(i, x, y) { ctx.drawImage(sheets.tiles, i * 16, 0, 16, 16, x, y, 16, 16); }

  function drawRoom() {
    const rows = room.tiles, h = rows.length, w = rows[0].length;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x], px = x * TILE, py = y * TILE;
        if (y === 0) tile(2, px, py);
        else if (y < WALL_ROWS) tile(y === WALL_ROWS - 1 ? 4 : 3, px, py);
        else if (ch === 'd') tile(8, px, py);
        else if (ch === '#' && y === h - 1) tile(7, px, py);
        else if (ch === '#' && x === 0) tile(5, px, py);
        else if (ch === '#' && x === w - 1) tile(6, px, py);
        else tile(((x * 7 + y * 13) % 5 === 0) ? 1 : 0, px, py);
      }
    }
    // windows go on after the wall, so the brick row below can't cover their lower half
    for (let y = 1; y < WALL_ROWS; y++) {
      for (let x = 0; x < w; x++) {
        if (rows[y][x] === 'w' && rows[y - 1][x] !== 'w' && rows[y][x - 1] !== 'w') {
          ctx.drawImage(sheets.tiles, night() ? 32 : 0, 16, 32, 32, x * TILE, y * TILE, 32, 32);
        }
      }
    }
    // the back wall casts a soft shadow along the floor
    ctx.fillStyle = 'rgba(24,20,37,0.45)';
    ctx.fillRect(TILE, WALL_ROWS * TILE, RW - 2 * TILE, 3);
    ctx.fillStyle = 'rgba(24,20,37,0.2)';
    ctx.fillRect(TILE, WALL_ROWS * TILE + 3, RW - 2 * TILE, 3);
  }

  function spritePos(prop) {
    const a = ART.atlas[prop.id];
    if (!a) return null;
    const x = prop.x * TILE + Math.round((prop.w * TILE - a[2]) / 2);
    const y = prop.wall ? prop.y * TILE + Math.max(0, Math.round((prop.h * TILE - a[3]) / 2))
      : (prop.y + prop.h) * TILE - a[3];
    return { a: a, x: x, y: y };
  }

  function drawProp(prop) {
    const s = spritePos(prop);
    if (s) ctx.drawImage(sheets.props, s.a[0], s.a[1], s.a[2], s.a[3], s.x, s.y, s.a[2], s.a[3]);
  }

  function drawPlayer(t) {
    let col = player.moving ? player.frame : 0;
    if (!player.moving && t < blinkUntil) col = 4;
    const sx = col * 16, sy = ROWS[player.facing] * 32;
    const x = Math.round(player.x) - 8, y = Math.round(player.y) - 31;
    ctx.fillStyle = 'rgba(24,20,37,0.35)';
    ctx.fillRect(x + 3, y + 30, 10, 2);
    ctx.fillRect(x + 4, y + 32, 8, 1);
    ctx.drawImage(sheets.player, sx, sy, 16, 32, x, y, 16, 32);
  }

  function drawLight(t) {
    const dark = night() ? 0.55 : 0.38;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, RW, RH);
    lctx.fillStyle = 'rgba(24,20,37,' + dark + ')';
    lctx.fillRect(0, 0, RW, RH);
    const lights = [];
    for (const g of GLOWS) {
      const prop = room.props.find(function (p) { return p.id === g[0]; });
      const s = prop && spritePos(prop);
      if (s) lights.push({ x: s.x + g[1], y: s.y + g[2], r: g[3], c: HEX[g[4]] });
    }
    // windows: daylight falls on the floor, moonlight is faint and blue
    for (let x = 0; x < room.tiles[1].length; x++) {
      if (room.tiles[1][x] === 'w' && room.tiles[1][x - 1] !== 'w') {
        lights.push({ x: x * TILE + 16, y: WALL_ROWS * TILE + 10, r: 40, c: night() ? HEX.navy : HEX.paper, soft: true });
      }
    }
    const flick = calm() ? 1 : 0.94 + 0.06 * Math.sin(t * 7.3);
    lctx.globalCompositeOperation = 'destination-out';
    for (const L of lights) {
      const g = lctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      g.addColorStop(0, 'rgba(0,0,0,' + (L.soft ? 0.6 : 0.95) + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    ctx.drawImage(light, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (const L of lights) {
      const g = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, L.r);
      const a = (L.soft ? 0.12 : 0.22) * flick;
      g.addColorStop(0, hexA(L.c, a));
      g.addColorStop(1, hexA(L.c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  function drawOutline(prop) {
    // a thin lemon frame around what you'd use, so it's clear before you press E
    const s = spritePos(prop);
    if (!s) return;
    ctx.strokeStyle = HEX.lemon;
    ctx.lineWidth = 1;
    ctx.strokeRect(s.x - 1.5, s.y - 1.5, s.a[2] + 3, s.a[3] + 3);
  }

  function render(t) {
    ctx.imageSmoothingEnabled = false;
    drawRoom();
    const floor = [];
    for (const p of room.props) {
      if (p.wall) drawProp(p);
      else floor.push({ y: W.sortY(p), draw: drawProp.bind(null, p) });
    }
    floor.push({ y: player.y, draw: function () { drawPlayer(t); } });
    floor.sort(function (a, b) { return a.y - b.y; });
    for (const f of floor) f.draw();
    drawLight(t);
    if (target) drawOutline(target);
  }

  /* ---- the loop ---- */

  function covered() {
    // Something (a dialog, the settings, the title) sits over the middle of the room.
    const hit = doc.elementFromPoint(root.innerWidth / 2, root.innerHeight / 2);
    return !hit || !el.root.contains(hit);
  }

  function frame(ms) {
    const t = ms / 1000;
    const dt = Math.min(0.1, lastT ? t - lastT : 0);
    lastT = t;
    if (on() && !away && sheets.ready) {
      if (covered()) held.clear();
      player = W.step(room, player, {
        up: held.has('up'), down: held.has('down'), left: held.has('left'), right: held.has('right'),
      }, dt);
      if (!player.moving && t > nextBlink) { blinkUntil = t + 0.15; nextBlink = t + 2.5 + Math.random() * 3; }
      const prop = W.facingProp(room, player);
      const exit = W.exitAt(room, player);
      if (prop !== target) target = prop;
      hint(prop ? prop.label : exit ? exit.label : '', !!prop);
      render(t);
    }
    root.requestAnimationFrame(frame);
  }

  let lastHint = null;
  function hint(text, usable) {
    const key = text + usable;
    if (key === lastHint) return;
    lastHint = key;
    el.hint.hidden = !text;
    el.hintKey.hidden = !usable;
    el.hintText.textContent = text;
  }

  /* ---- using things ---- */

  function use(prop) {
    if (!prop || !prop.use) return;
    const audio = S.audio;
    if (SCREENS.has(prop.use)) {
      leave();
      const shelfBack = doc.getElementById('shelf-back');
      const btn = prop.use.startsWith('to-') ? doc.getElementById(prop.use)
        : (shelfBack && shelfBack.offsetParent ? shelfBack : null);
      if (btn && !btn.hidden) btn.click();
      if (audio && audio.play) audio.play('press');
      return;
    }
    const btn = doc.getElementById(prop.use);
    if (btn) btn.click();
  }

  function leave() {
    away = true;
    held.clear();
    sync();
  }

  function back() {
    away = false;
    sync();
    el.canvas.focus();
  }

  function sync() {
    const show = on();
    el.root.hidden = !show || away;
    el.back.hidden = !show || !away;
    doc.documentElement.classList.toggle('in-room', show && !away);
    fit();
  }

  function fit() {
    if (el.root.hidden) return;
    const s = Math.max(1, Math.floor(Math.min(root.innerWidth / RW, (root.innerHeight - 56) / RH)));
    el.canvas.style.width = RW * s + 'px';
    el.canvas.style.height = RH * s + 'px';
  }

  function onKey(e) {
    if (!on()) return;
    if (away) {
      if (e.key === 'Escape' && !doc.querySelector('dialog[open]') && !(S.settings && S.settings.isOpen && S.settings.isOpen())) {
        const hit = doc.elementFromPoint(root.innerWidth / 2, root.innerHeight / 2);
        if (hit && el.app && el.app.contains(hit)) { e.preventDefault(); back(); }
      }
      return;
    }
    if (covered()) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const dir = MOVE[e.key];
    if (dir) {
      held.add(dir);
      e.preventDefault(); e.stopPropagation();
      return;
    }
    if (USE_KEYS.has(e.key)) {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) use(target);
      return;
    }
    if (SWALLOW.has(e.key)) { e.preventDefault(); e.stopPropagation(); }
  }

  function onKeyUp(e) {
    const dir = MOVE[e.key];
    if (dir) held.delete(dir);
  }

  function mount() {
    el.root = doc.getElementById('world');
    el.app = doc.getElementById('app');
    if (!el.root) return;
    el.canvas = doc.getElementById('world-canvas');
    el.hint = doc.getElementById('world-hint');
    el.hintKey = doc.getElementById('world-hint-key');
    el.hintText = doc.getElementById('world-hint-text');
    el.back = doc.getElementById('world-back');
    el.canvas.width = RW; el.canvas.height = RH;
    ctx = el.canvas.getContext('2d');
    light = doc.createElement('canvas');
    light.width = RW; light.height = RH;
    lctx = light.getContext('2d');

    let waiting = 3;
    for (const name of ['tiles', 'props', 'player']) {
      sheets[name] = load(name);
      sheets[name].onload = function () { if (--waiting === 0) sheets.ready = true; };
    }
    el.back.addEventListener('click', back);
    el.canvas.addEventListener('click', function () { el.canvas.focus(); });
    root.addEventListener('keydown', onKey, true);
    root.addEventListener('keyup', onKeyUp, true);
    root.addEventListener('blur', function () { held.clear(); });
    root.addEventListener('resize', fit);
    doc.addEventListener('splice:settings', sync);
    sync();
    root.requestAnimationFrame(frame);
  }

  S.worldView = { use: use, back: back, leave: leave, player: function () { return player; } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
