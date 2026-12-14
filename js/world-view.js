/*
 * Splice: draws the walkable lab and drives it from the keyboard.
 *
 * The room is a 320 by 208 canvas scaled up by a whole number, so every sprite pixel
 * stays square. It sits over the screens in #app, which stay underneath doing all the
 * real work: pressing E at a prop runs that prop's named action (js/actions.js), so
 * the map, the shop, the awards and the rest open exactly as they always have. Things that
 * are a whole screen rather than a pop-up (the bench, the map, the shelf) lift the
 * room away and show a "Back to the room" button until you return.
 *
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
  let room = W.MAIN_LAB;
  let RW = 0, RH = 0, WALL_ROWS = 0;
  function measure() {
    RW = room.tiles[0].length * TILE; RH = room.tiles.length * TILE;
    WALL_ROWS = room.outdoor ? 0 : (room.wallRows || 3);
  }
  measure();
  // Each room's look is a row of tiles in the sheet (tools/art/v3r.py, THEME_ROWS).
  const THEMES = ['hall', 'mint', 'cold', 'school', 'culture', 'office', 'outdoor'];
  function themeY() { const i = THEMES.indexOf(room.look); return i < 0 ? 0 : 64 + 16 * i; }
  const OUT = { grass: [0, 1, 2], path: 3, hedge: 4, flowers: 5, water: 6 };
  const ROWS = { down: 0, left: 1, right: 2, up: 3 };
  // Uses that are a whole screen of the old lab, so the room steps aside for them.
  const SCREENS = new Set(['bench', 'to-map', 'to-shelf']);
  // Single-key lab shortcuts that would change the hidden screen under the room.
  const SWALLOW = new Set(['r', 'R', 'u', 'U', 'c', 'C', 'p', 'P', 'm', 'M', '[', ']',
    '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const MOVE = {
    ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down',
    ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  };
  const USE_KEYS = new Set(['e', 'E', ' ', 'Enter']);

  const HEX = { cyan: '#2ce8f5', green: '#63c74d', lemon: '#fee761', sky: '#0099db', gold: '#feae34',
    paper: '#c0cbdc', orchid: '#b55088', navy: '#124e89', ink: '#181425', sand: '#ead4aa', orange: '#f77622', white: '#ffffff', red: '#e43b44', umber: '#733e39', abyss: '#193c3e' };
  // tile sheet cells, see tools/art/tiles.py
  const T = { floor: [0, 1, 2], top: 3, cornice: 4, plaster: 5, wainscot: 6, sideL: 7, sideR: 8, front: 9, mat: 10 };

  let el = {};
  let ctx;
  let sheets = {};
  let player = W.newPlayer(room);
  let look = S.look ? S.look.normalise(null) : null;
  let walkIn = 0;              // seconds left of walking in through the door
  const held = new Set();
  let lastT = 0, blinkUntil = 0, nextBlink = 2;
  let away = false;            // the room has stepped aside for a screen of the old lab
  /*
   * A staged scene (js/graduation-ui.js) can borrow the world for a while: it walks the
   * player, sets the hour, stands extra people about, draws its own glow and holds the
   * camera. { move(player, dt, t), hour, floor(t, api), glow(ctx, t), camera(t) }, each optional.
   */
  let stage = null;
  let target = null;
  let view = { w: 320, h: 208 };
  let cam = { x: 0, y: 0 };
  const motes = [];

  function on() { return true; }
  function calm() { return doc.documentElement.classList.contains('calm'); }
  /*
   * The world keeps its own clock, faster than real time (W.DAY_SECONDS of play is one
   * day), saved so evening is still evening next time you play.
   */
  const CLOCK_KEY = 'splice.clock.v1';
  let clockSec = 0, clockSaved = 0;
  function loadClock() {
    try {
      const raw = storage() && storage().getItem(CLOCK_KEY);
      const v = raw ? JSON.parse(raw) : null;
      clockSec = v && typeof v.s === 'number' && isFinite(v.s) && v.s >= 0 ? v.s : 0;
    } catch (e) { clockSec = 0; }
  }
  function tickClock(dt, t) {
    clockSec += dt;
    if (t - clockSaved < 5) return;
    clockSaved = t;
    try { if (storage()) storage().setItem(CLOCK_KEY, JSON.stringify({ v: 1, s: Math.round(clockSec) })); } catch (e) { /* private mode */ }
  }
  function hour() { return stage && stage.hour != null ? stage.hour : W.hourAt(clockSec); }
  /* The season (js/seasons.js) stretches the light: early winter dusks, long summer evenings. */
  function litHour() { return S.seasons && season ? S.seasons.lightHour(hour(), season.id) : hour(); }
  function night() { return !!S.worldLight && S.worldLight.nightAmount(hour()) >= 0.5; }

  function load(name) {
    const img = new root.Image();
    img.src = ART.sheets[name];
    return img;
  }

  /* ---- drawing ---- */

  // The sheets are drawn at AS (2) art pixels to each room pixel: room maths stays in
  // 16px tiles, and every drawImage below maps AS sheet pixels onto one room pixel.
  const AS = ART.scale || 1;
  function snap(v) { return Math.round(v * AS) / AS; }     // onto the art-pixel grid
  function blit(img, sx, sy, sw, sh, x, y) {
    ctx.drawImage(img, sx * AS, sy * AS, sw * AS, sh * AS, snap(x), snap(y), sw, sh);
  }
  function tile(i, x, y) { blit(sheets.tiles, i * 16, themeY(), 16, 16, x, y); }

  function hash(x, y) { return ((x * 73856093) ^ (y * 19349663)) >>> 0; }

  function drawOutdoors() {
    const painted = sheets['ground-' + room.id];
    if (painted && painted.complete && painted.width) { blit(painted, 0, 0, RW, RH, 0, 0); if (!calm()) drawLawnLife(); return; }
    const rows = room.tiles;
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x], px = x * TILE, py = y * TILE, hs = hash(x, y);
        const i = ch === '=' ? OUT.path : ch === 'T' ? OUT.hedge : ch === ',' ? OUT.flowers : ch === '~' ? OUT.water
          : OUT.grass[hs % 10 < 6 ? 0 : hs % 10 < 8 ? 1 : 2];
        tile(i, px, py);
      }
    }
  }

  function drawRoom() {
    if (room.outdoor) { drawOutdoors(); return; }
    const rows = room.tiles, h = rows.length, w = rows[0].length;
    // a room with its own painted floor and wall (tools/art/room_ground.py): only the frame on top
    const painted = sheets['ground-' + room.id];
    const laid = painted && painted.complete && painted.width;
    if (laid) blit(painted, 0, 0, RW, RH, 0, 0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x], px = x * TILE, py = y * TILE;
        const edge = x === 0 ? T.sideL : x === w - 1 ? T.sideR : -1;
        if (laid) {
          if (ch === 'd') {         // the doormat: one drawn mat across the pair, else the tile
            const m = ART.atlas.doormat;
            if (!m) tile(T.mat, px, py);
            else if (rows[y][x - 1] !== 'd') blit(sheets.props, m[0], m[1], m[2], m[3], px + TILE - m[2] / 2, py);
          }
          continue;                 // the frame is laid too: oak round the sides and front
        }
        if (ch === 'D') tile(T.wainscot, px, py);
        else if (y === 0) tile(T.top, px, py);
        else if (y < WALL_ROWS) {
          if (edge >= 0) tile(edge, px, py);   // the side walls run up to the top: a corner, not a wall past the end
          else tile(y === WALL_ROWS - 1 ? T.wainscot : y === 1 ? T.cornice : T.plaster, px, py);
        }
        else if (ch === 'd') tile(T.mat, px, py);
        else if (ch === '#' && y === h - 1) tile(T.front, px, py);
        else if (edge >= 0) tile(edge, px, py);
        else { const hsh = ((x * 73856093) ^ (y * 19349663)) >>> 0; tile(T.floor[hsh % 10 < 6 ? 0 : hsh % 10 < 8 ? 1 : 2], px, py); }
      }
    }
    // windows go on after the wall: 48x48 with curtains, the glass over the 'w' tiles
    for (let y = 1; y < WALL_ROWS && !laid; y++) {
      for (let x = 0; x < w; x++) {
        if (rows[y][x] === 'w' && rows[y - 1][x] !== 'w' && rows[y][x - 1] !== 'w') {
          blit(sheets.tiles, night() ? 48 : 0, 16, 48, 48, x * TILE - 8, y * TILE - 4);
        }
      }
    }
    // the back wall casts a soft shadow along the floor
    if (!WALL_ROWS) return;
    ctx.fillStyle = 'rgba(24,20,37,0.45)';
    ctx.fillRect(TILE, WALL_ROWS * TILE, RW - 2 * TILE, 2);
    ctx.fillStyle = 'rgba(24,20,37,0.22)';
    ctx.fillRect(TILE, WALL_ROWS * TILE + 2, RW - 2 * TILE, 4);
  }

  function spritePos(prop) {
    const a = ART.atlas[prop.art || prop.id];
    if (!a) return null;
    const x = prop.x * TILE + Math.round((prop.w * TILE - a[2]) / 2);
    const y = prop.wall ? prop.y * TILE + Math.max(0, Math.round((prop.h * TILE - a[3]) / 2))
      : prop.decal ? prop.y * TILE + Math.round((prop.h * TILE - a[3]) / 2)
      : (prop.y + prop.h) * TILE - a[3];
    return { a: a, x: x, y: y };
  }

  /* Shut doors show their padlock. */
  function artOf(prop) {
    if (prop.use === 'door' && prop.lock && shut.has(prop.lock)) return 'doorshut';
    return prop.art || prop.id;
  }

  function drawProp(prop) {
    if (prop.plot) { drawPlot(prop); return; }
    if (prop.grey) { drawGrey(prop); return; }
    const s = spritePos(prop);
    if (!s) return;
    const a = ART.atlas[artOf(prop)];
    if (a !== s.a) s.a = a;
    const flip = FLIPS.has(artOf(prop)) && hash(prop.x + 3, prop.y + 5) % 2 === 1;
    const fx = fidgets && fidgets.begin(ctx, prop, s, now);
    if (flip) { ctx.save(); ctx.translate(snap(s.x) * 2 + s.a[2], 0); ctx.scale(-1, 1); }
    if (artOf(prop) === 'tree' && !calm()) drawSway(prop, s);
    else blit(sheets.props, s.a[0], s.a[1], s.a[2], s.a[3], s.x, s.y);
    if (artOf(prop) === 'tree') drawTreeVariety(prop, s);
    if (flip) ctx.restore();
    if (fx) fidgets.end(ctx);
    if (prop.id === 'fountain' && !calm()) drawSpray(s);
    if (prop.rankLights) drawRankLights(prop, s);
  }

  /* The punt, slid along the water by the ride's offset. */
  function drawPunt(p) {
    if (!puntDX) { drawProp(p); return; }
    ctx.save(); ctx.translate(Math.round(puntDX * TILE), 0); drawProp(p); ctx.restore();
  }

  /* The ivory tower: a window lights for each rank you climb, from the bottom up. `rankLights`
   * are the glass of each window on the sprite, [x, y, w, h] in its source pixels, lowest first. */
  function drawRankLights(prop, s) {
    const R = S.ranks, lit = R ? R.rankFor(xp()).index : 0;
    const k = s.a[2] / prop.rankLights.src;
    prop.rankLights.glass.forEach(function (g, i) {
      if (i >= lit) return;
      ctx.fillStyle = hexA('#feae34', 0.85);
      ctx.fillRect(s.x + g[0] * k, s.y + g[1] * k, g[2] * k, g[3] * k);
      ctx.fillStyle = hexA('#fee761', 0.25);
      ctx.fillRect(s.x + (g[0] - 2) * k, s.y + (g[1] - 2) * k, (g[2] + 4) * k, (g[3] + 4) * k);
    });
  }

  /* An unfunded grant's plot (greybox until its art is drawn): four posts, a rope between
   * them, and a little sign on a stake at the front. */
  function drawPlot(p) {
    const x = p.x * TILE + 3, y = p.y * TILE + 3, w = p.w * TILE - 6, h = p.h * TILE - 6;
    ctx.fillStyle = 'rgba(24,20,37,0.18)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#ead4aa'; ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); ctx.setLineDash([]);
    ctx.fillStyle = '#733e39';
    for (const c of [[x, y], [x + w - 3, y], [x, y + h - 3], [x + w - 3, y + h - 3]]) ctx.fillRect(c[0] - 1, c[1] - 4, 3, 7);
    const sx = x + w / 2, sy = y + h - 2;
    ctx.fillRect(sx - 1, sy - 8, 2, 8);
    ctx.fillStyle = '#e4a672'; ctx.fillRect(sx - 7, sy - 15, 14, 8);
    ctx.fillStyle = '#733e39'; ctx.fillRect(sx - 5, sy - 12, 10, 1); ctx.fillRect(sx - 5, sy - 10, 7, 1);
  }

  /* A building with no art yet: a flat box, roof line, and lit windows if it has them. */
  function drawGrey(p) {
    const x = p.x * TILE, y = p.y * TILE, w = p.w * TILE, h = p.h * TILE;
    ctx.fillStyle = p.grey; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(24,20,37,0.35)'; ctx.fillRect(x, y, w, TILE / 2); ctx.fillRect(x, y + h - 2, w, 2);
    if (!p.windows) return;
    const R = S.ranks, n = R && R.RANKS ? R.RANKS.length : 6, lit = R ? R.rankFor(xp()).index + 1 : 1;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < lit ? '#feae34' : '#262b44';
      ctx.fillRect(x + 8 + i * (w - 16) / n, y + TILE + 4, 8, 10);
    }
  }

  /* ---- small animations: the wind in the trees and grass, light on the water, the fountain ---- */

  let now = 0;
  // Repeated outdoor pieces differ a little: some are mirrored, and each tree carries its own
  // fruit or blossom (or none), so no two look stamped from one mould.
  const FLIPS = new Set(['tree', 'parkbench', 'lamppost']);
  const TREE_TRIM = [null, ['#ea323c', '#c42430'], ['#ffffff', '#fdd2ed'], ['#ffc825', '#ed7614'], null];
  function drawTreeVariety(prop, s) {
    const h = hash(prop.x * 7 + 1, prop.y * 13 + 2), trim = TREE_TRIM[h % TREE_TRIM.length];
    if (!trim) return;
    for (let i = 0; i < 7; i++) {
      const k = hash(h + i, i * 5);
      const x = s.x + 6 + (k % 22), y = s.y + 4 + ((k >>> 8) % 20);
      ctx.fillStyle = trim[0]; ctx.fillRect(snap(x), snap(y), 1 / AS, 1 / AS);
      ctx.fillStyle = trim[1]; ctx.fillRect(snap(x), snap(y + 1 / AS), 1 / AS, 1 / AS);
    }
  }
  const GREENS = ['#1e6f50', '#33984b', '#5ac54f', '#99e65f'];
  // The crown sways in art-pixel steps, most at the top, none at the trunk; each tree on its own beat.
  function drawSway(prop, s) {
    const a = s.a, crown = Math.round(a[3] * 0.66), rows = a[3] * AS;
    const gust = Math.sin(now * 0.45 + prop.x * 0.3) * 0.5 + 0.5;
    for (let r = 0; r < rows; r += 2) {
      const y = r / AS, lift = Math.max(0, 1 - y / crown);
      const off = Math.round(Math.sin(now * 1.7 + prop.x * 0.9 + y * 0.05) * 1.6 * lift * (0.4 + gust)) / AS;
      ctx.drawImage(sheets.props, a[0] * AS, a[1] * AS + r, a[2] * AS, 2, snap(s.x + off), snap(s.y) + r / AS, a[2], 2 / AS);
    }
    // now and then a leaf lets go and drifts down past the trunk
    const ph = (now * 0.13 + prop.x * 0.37 + prop.y * 0.11) % 1;
    if (ph < 0.35) {
      const k = ph / 0.35, lx = s.x + a[2] * (0.3 + 0.5 * ((prop.x * 7) % 5) / 5) + Math.sin(k * 9) * 3, ly = s.y + a[3] * (0.35 + k * 0.6);
      ctx.fillStyle = k > 0.8 ? '#5f7041' : '#8d9a4d';
      ctx.fillRect(snap(lx), snap(ly), 1, 1 / AS);
    }
  }
  // Grass tufts on lawn tiles nod in the wind.
  function drawLawnLife() {
    const rows = room.tiles;
    for (let i = 0; i < 90; i++) {
      const h = hash(i * 31 + 7, i * 17 + 3), tx = h % rows[0].length, ty = (h >>> 8) % rows.length;
      if (rows[ty][tx] !== '.') continue;
      const x = tx * TILE + (h >>> 16) % 14 + 1, y = ty * TILE + (h >>> 20) % 12 + 3;
      const lean = Math.round(Math.sin(now * 2.1 + x * 0.21 + Math.sin(now * 0.5) * 2)) / AS;
      ctx.fillStyle = GREENS[0]; ctx.fillRect(snap(x), snap(y), 1 / AS, 2 / AS);
      ctx.fillStyle = GREENS[1]; ctx.fillRect(snap(x + 1 / AS + lean), snap(y - 1 / AS), 1 / AS, 2 / AS);
      ctx.fillStyle = GREENS[2 + (i % 2)]; ctx.fillRect(snap(x - 1 / AS + lean), snap(y - 2 / AS), 1 / AS, 1 / AS);
    }
  }
  // Drops falling from the fountain's bowl, and the jet's crown flickering.
  function drawSpray(s) {
    const a = s.a, cx = s.x + a[2] / 2;
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1, k = (now * 1.4 + i * 0.13) % 1;
      const x = cx + side * (8 + k * 2.5 + (i % 3) * 0.7), y = s.y + 12 + k * 12;
      ctx.fillStyle = k > 0.85 ? '#ffffff' : '#94fdff';
      ctx.fillRect(snap(x), snap(y), 1 / AS, (k > 0.85 ? 1 : 2) / AS);
    }
    const j = Math.round(Math.sin(now * 9) * 1) / AS;
    ctx.fillStyle = '#ffffff'; ctx.fillRect(snap(cx + j), snap(s.y), 1 / AS, 1 / AS);
  }

  /*
   * Walking under an arch: you pass behind it, but never vanish. Where it hides you, you show
   * as a faint figure, and solid through the opening (`opening`: room px from the sprite's top
   * down to where the archway starts).
   */
  function throughArch(p, t) {
    const sp = spritePos(p);
    if (!sp) return;
    const top = sp.y + p.opening, bottom = sp.y + sp.a[3];
    const x0 = p.gap[0] * TILE - 4, x1 = (p.gap[0] + p.gap[1]) * TILE + 4;
    // anywhere the arch hides you on the axis: a faint figure, then the real one in the opening
    const under = function (o) { return o && o.x > x0 && o.x < x1 && o.y < W.sortY(p) && o.y > sp.y + 24; };
    if (!under(player) && !under(pet)) return;
    ctx.save();
    ctx.globalAlpha = 0.45;
    if (under(pet)) drawPet();
    if (under(player)) drawPlayer(t);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.rect(x0, top, x1 - x0, bottom - top);
    ctx.clip();
    if (under(pet)) drawPet();
    if (under(player)) drawPlayer(t);
    ctx.restore();
  }

  function drawPlayer(t) {
    let col = player.moving ? player.frame : 0;
    if (!player.moving && t < blinkUntil) col = 4;
    const sx = col * 16, sy = ROWS[player.facing] * 32;
    const x = Math.round(player.x) - 8, y = Math.round(player.y) - 31;
    oval(Math.round(player.x), Math.round(player.y), 7, 2);
    const me = sheets.me;
    // the drawn walk (js/look-view.js .walk): eight frames a way; standing still facing away or
    // sideways shows that way's first frame, facing you the standing figure
    if (me && me.walk && (player.moving || player.facing !== 'down')) {
      const c = me.walkCell / AS, row = { down: 0, up: 1, left: 2, right: 3 }[player.facing] || 0;
      const f = player.moving ? Math.floor((player.clock || 0) * 10) % me.walkFrames : 0;
      blit(me.walk, f * c, row * c, c, c, Math.round(player.x - c / 2), Math.round(player.y) + 1 - c);
      return;
    }
    if (me && me.single) blit(me, 0, 0, me.width / AS, me.height / AS, Math.round(player.x - me.width / AS / 2), Math.round(player.y) + 1 - me.height / AS);
    else blit(me || sheets.player, sx, sy, 16, 32, x, y);
  }

  /*
   * The pet walks where you walked: it follows a trail of your footsteps a little way
   * behind, faces the way it is going, and sits down when you stop.
   */
  const trail = [];
  let pet = null;
  const PET_GAP = 20;
  function petReset() {
    pet = { x: player.x - 14, y: player.y + 2, facing: player.facing, dist: 0, still: 1 };
    trail.length = 0;
  }
  function petStep(dt) {
    if (!pet) petReset();
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(last.x - player.x, last.y - player.y) >= 1) trail.push({ x: player.x, y: player.y });
    if (trail.length > 200) trail.splice(0, trail.length - 200);
    // walk back along the trail until PET_GAP pixels from you
    let need = PET_GAP, tx = player.x, ty = player.y;
    for (let i = trail.length - 1; i > 0 && need > 0; i--) {
      const a = trail[i], b = trail[i - 1];
      const len = Math.hypot(a.x - b.x, a.y - b.y);
      if (len >= need) { tx = a.x + (b.x - a.x) * need / len; ty = a.y + (b.y - a.y) * need / len; need = 0; }
      else { need -= len; tx = b.x; ty = b.y; }
    }
    const dx = tx - pet.x, dy = ty - pet.y, d = Math.hypot(dx, dy);
    if (d > 0.3 && need === 0) {
      const mv = Math.min(d, W.SPEED * 1.15 * dt);
      pet.x += dx / d * mv; pet.y += dy / d * mv;
      pet.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
      pet.dist += mv; pet.still = 0;
    } else pet.still += dt;
  }
  /* Your companion cell, in its drop of broth at your shoulder: js/companion-view.js. */
  let buddy = null;
  function companion() {
    if (!buddy && S.companionView && S.companion) buddy = S.companionView.create({ scale: AS, tile: TILE, doc: doc, storage: storage });
    return buddy;
  }
  function companionAhead() { return buddy ? buddy.ahead(W.lookPoint(player)) : null; }
  function greet() { const said = buddy.poke(); if (said && S.lab && S.lab.toast) S.lab.toast(said.title, said.text); }

  /* Face your pet and press E: it turns to you, hops, and a heart floats up. */
  let petLove = -1;
  function petRow() { const L = S.look; return L && sheets.pets ? L.petRow(look) : -1; }
  function petAhead() {
    if (!pet || petRow() < 0) return null;
    const p = W.lookPoint(player);
    if (Math.hypot(p.x - pet.x, p.y - (pet.y - 4)) > 11) return null;
    const kind = look && look.pet ? look.pet : 'pet';
    return { id: 'pet', use: 'pet', label: 'Pet your ' + kind, x: pet.x, y: pet.y, pet: true };
  }
  function cuddle() {
    if (!pet) return;
    petLove = now;
    pet.still = 1;
    const dx = player.x - pet.x, dy = player.y - pet.y;
    pet.facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    if (S.audio && S.audio.play) S.audio.play('place');
  }
  const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
  function drawPet() {
    const row = petRow();
    if (row < 0 || !pet) return;
    const f = pet.still > 0.5 ? 2 : Math.floor(pet.dist / 6) % 2;
    const since = petLove < 0 ? 9 : now - petLove;
    const hop = since < 0.3 ? Math.round(Math.sin(since / 0.3 * Math.PI) * 3) : 0;
    oval(Math.round(pet.x), Math.round(pet.y), 5, 1.5);
    const drawn = ART.atlas['pet-' + (S.look && look ? S.look.normalise(look).pet : '')];
    if (drawn) blit(sheets.props, drawn[0], drawn[1], drawn[2], drawn[3], Math.round(pet.x - drawn[2] / 2), Math.round(pet.y) + 1 - drawn[3] - hop);
    else blit(sheets.pets, f * 16, (row + ROWS[pet.facing]) * 16, 16, 16, Math.round(pet.x) - 8, Math.round(pet.y) - 15 - hop);
    if (since < 1.4) {
      const hx = snap(pet.x) - 7 / AS, hy = snap(pet.y - 24 - since * 8);
      ctx.globalAlpha = since > 1 ? (1.4 - since) / 0.4 : 1;
      for (let j = 0; j < HEART.length; j++) {
        for (let i = 0; i < HEART[j].length; i++) {
          if (HEART[j][i] !== '#') continue;
          ctx.fillStyle = (i === 1 && j === 1) ? HEX.white : HEX.red;
          ctx.fillRect(hx + i * 2 / AS, hy + j * 2 / AS, 2 / AS, 2 / AS);
        }
      }
      ctx.globalAlpha = 1;
    }
  }

  /*
   * Contact shadow: a flat oval at something's feet, one flat tone with a dithered rim,
   * drawn in art pixels.
   */
  function oval(cx, cy, rx, ry) {
    ctx.fillStyle = 'rgba(24,20,37,0.32)';
    const ax = rx * AS, ay = ry * AS;
    for (let j = -ay; j <= ay; j++) {
      for (let i = -ax; i <= ax; i++) {
        const d = (i * i) / (ax * ax) + (j * j) / (ay * ay);
        if (d > 1) continue;
        if (d > 0.6 && ((i + j) & 1)) continue;                 // dithered rim
        ctx.fillRect(snap(cx) + i / AS, snap(cy) + j / AS, 1 / AS, 1 / AS);
      }
    }
  }

  /* Light: js/world-light.js lays the time of day over the room, and lamps and lit glass shine through. */
  let lighting = null;
  function drawLight() {
    if (!S.worldLight) return;
    if (!lighting) lighting = S.worldLight.create({ doc: doc, scale: AS });
    const items = [];
    for (const p of room.props) {
      if (p.npc || p.grey || p.id === 'punt') continue;
      const s = spritePos(p);
      if (!s) continue;
      items.push({ key: artOf(p), id: p.id, x: s.x, y: s.y, w: s.a[2], h: s.a[3], wall: !!p.wall,
        off: p.use === 'lamp' && lampsOff.has(room.id + ':' + p.id), prop: p, s: s });
    }
    const shine = lighting.draw(ctx, { room: room, w: RW, h: RH, hour: litHour(), raining: raining,
      dim: room.id === 'culture-room', image: sheets.props, atlas: ART.atlas, items: items });
    // the tower's rank windows shine through the dark too
    if (shine > 0) for (const it of items) if (it.prop.rankLights) drawRankLights(it.prop, it.s);
  }

  /* Dust drifting in the window light: single pixels, slow, only where the light is. */
  function drawMotes(t, dt) {
    if (calm() || room.outdoor) return;
    if (motes.length < 26) {
      motes.push({ x: Math.random() * RW, y: WALL_ROWS * TILE + Math.random() * 120, v: 2 + Math.random() * 3, p: Math.random() * 6 });
    }
    ctx.fillStyle = night() ? HEX.paper : HEX.white;
    for (const m of motes) {
      m.y -= m.v * dt; m.x += Math.sin(t + m.p) * 0.08;
      if (m.y < WALL_ROWS * TILE - 8) { m.y = WALL_ROWS * TILE + 120; m.x = Math.random() * RW; }
      const lit = (t * 0.7 + m.p) % 3 < 1.6;
      if (lit) { ctx.globalAlpha = 0.5; ctx.fillRect(Math.round(m.x * AS) / AS, Math.round(m.y * AS) / AS, 1 / AS, 1 / AS); }
    }
    ctx.globalAlpha = 1;
  }

  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /* A little bobbing key above what you'd use: lemon on ink, the game's own E. */
  const BADGE = [
    '.kkkkkkk.',
    'kllllllGk',
    'kllkkklGk',
    'kllkllGGk',
    'kllkkllGk',
    'kllkllGGk',
    'kllkkklGk',
    'kGGGGGGGk',
    '.kkkkkkk.',
    '....k....',
  ];
  const BADGE_HEX = { k: HEX.ink, l: HEX.lemon, G: HEX.gold };
  function drawBadge(t, thing) {
    let x, y;
    if (thing.x !== undefined && ART.atlas[thing.art || thing.id]) {
      const s = spritePos(thing);
      x = s.x + Math.floor(s.a[2] / 2) - 2; y = s.y - 7;
    } else {
      x = Math.round(player.x) - 2; y = Math.round(player.y) - 40;
    }
    if (y < 2) y = 2;
    y += calm() ? 0 : Math.round(Math.sin(t * 4) * 1.5);
    for (let j = 0; j < BADGE.length; j++) {
      for (let i = 0; i < BADGE[j].length; i++) {
        const k = BADGE[j][i];
        if (k === '.') continue;
        ctx.fillStyle = BADGE_HEX[k];
        ctx.fillRect(snap(x) + i / AS, snap(y) + j / AS, 1 / AS, 1 / AS);
      }
    }
  }

  /* Decor that answers a poke: js/world-fidget.js. */
  let fidgets = null;
  function fidgetAhead() {
    if (!S.worldFidget) return null;
    if (!fidgets) fidgets = S.worldFidget.create({ world: W, scale: AS });
    return fidgets.ahead(room, player);
  }
  function poke(thing) {
    const s = spritePos(thing.prop);
    const said = fidgets.poke(thing, now, calm() ? null : s, hour());
    if (said && S.lab && S.lab.toast) S.lab.toast(said.title, said.text);
  }

  /* Smoke, water, fireflies, sunbeams and swallows: js/world-ambience.js; the sky beyond the room too. */
  let ambience = null;
  function ambienceScene(t, dt) {
    if (!S.worldAmbience) return null;
    if (!ambience) ambience = S.worldAmbience.create({ doc: doc, scale: AS, tile: TILE });
    const sprites = [];
    for (const p of room.props) {
      if (p.npc || p.grey) continue;
      const s = spritePos(p);
      if (s) sprites.push({ key: artOf(p), x: s.x, y: s.y, w: s.a[2], h: s.a[3] });
    }
    const sc = { room: room, t: t, dt: dt, hour: litHour(), raining: raining, calm: calm(), sprites: sprites,
      night: S.worldLight ? S.worldLight.nightAmount(litHour()) : 0, view: { x: cam.x, y: cam.y, w: view.w, h: view.h },
      season: season && season.id, weather: sky, festival: season && season.festival,
      lanterns: S.seasons && S.seasons.lanternColours ? S.seasons.lanternColours() : null };
    ambience.sky(sc);
    return sc;
  }

  function render(t, dt) {
    now = t;
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = HEX.ink;
    ctx.fillRect(0, 0, view.w * AS, view.h * AS);
    ctx.setTransform(AS, 0, 0, AS, -cam.x * AS, -cam.y * AS);
    drawRoom();
    const sc = ambienceScene(t, dt);
    if (sc && seasonFx) seasonFx.draw('ground', ctx, sc);
    if (sc) ambience.draw('water', ctx, sc);
    const floor = [];
    // furniture lifted while decorating is drawn only as the ghost under the pointer
    const lifted = deco && deco.pick && deco.pick.indexOf('prop:') === 0 ? deco.pick.slice(5) : null;
    const props = lifted ? room.props.filter(function (p) { return p.id !== lifted && p.on !== lifted; }) : room.props;
    for (const p of props) if (p.decal) drawProp(p);
    for (const p of props) {
      if (p.wall || p.decal || p.over || p.npc || (p.id === 'punt' && puntDX)) continue;   // a moving punt leaves no shadow behind
      const sp = spritePos(p);
      if (sp) oval(sp.x + sp.a[2] / 2, sp.y + sp.a[3] - 1, sp.a[2] / 2 - 1, 2.5);
    }
    for (const p of props) {
      if (p.decal || p.over) continue;
      if (p.wall) drawProp(p);
      else if (p.npc) { if (!(stage && stage.cast)) floor.push({ y: W.sortY(p) - 2, draw: drawPerson.bind(null, p, t) }); }
      else if (p.tank !== undefined) floor.push({ y: W.sortY(p), draw: function () { drawProp(p); drawTank(p, t); } });
      else if (p.id === 'punt') floor.push({ y: W.sortY(p) - (ride ? 40 : 0), draw: drawPunt.bind(null, p) });
      else floor.push({ y: W.sortY(p), draw: drawProp.bind(null, p) });
    }
    floor.push({ y: player.y, draw: function () { drawPlayer(t); } });
    if (pet) floor.push({ y: pet.y, draw: drawPet });
    if (buddy && buddy.hatched()) floor.push({ y: buddy.sortY(), draw: function () { buddy.draw(ctx, t); } });
    if (stage && stage.floor) for (const f of stage.floor(t, stageApi) || []) floor.push(f);
    floor.sort(function (a, b) { return a.y - b.y; });
    for (const f of floor) f.draw();
    for (const p of room.props) if (p.gap && p.opening) throughArch(p, t);
    for (const p of props) if (p.over) drawProp(p);
    if (sc) ambience.draw('air', ctx, sc);
    if (sc && seasonFx) seasonFx.draw('air', ctx, sc);
    if (fidgets && !calm()) fidgets.draw(ctx, t, dt);
    drawLight();
    if (sc) ambience.draw('glow', ctx, sc);
    if (sc && seasonFx) seasonFx.draw('glow', ctx, sc);
    if (stage && stage.glow) stage.glow(ctx, t, stageApi);
    drawRain(t, dt);
    drawMotes(t, dt);
    if (target) drawBadge(t, target);
    else if (jobWaiting()) drawBadge(t, room.props.find(function (p) { return p.use === 'bench'; }));
    if (deco) drawGhost(t);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawFade(t);
  }

  /* ---- weather, steps and lamps ---- */

  let raining = false, rainAt = 0, rainHeard = null;
  // the season (js/seasons.js) and its weather: 'rain', 'snow', 'mist' or 'clear'
  let season = null, sky = 'clear', seasonDay = -1;
  const seasonFx = S.worldSeasons ? S.worldSeasons.create({ scale: AS }) : null;
  const lampsOff = new Set();
  function dateKey() { return 'day-' + W.dayAt(clockSec); }
  function checkWeather(t) {
    if (stage) { raining = false; sky = 'clear'; return; }   // nobody graduates in the rain
    const st = S.farm && S.farm.state ? S.farm.state() : null;
    const day = st && st.day ? st.day : 1;
    if (day !== seasonDay) { seasonDay = day; rainAt = 0; }
    if (t < rainAt) return;
    rainAt = t + 20;
    season = S.seasons && S.seasons.of ? S.seasons.of(day) : null;
    sky = season ? S.seasons.weather(dateKey(), Math.floor(hour()), season.id) : W.weather(dateKey(), Math.floor(hour()));
    raining = sky === 'rain';
  }
  /* Tell the music where we are (js/music-places.js picks the mood), once a second. */
  let placeAt = 0;
  function hearPlace(t) {
    if (t < placeAt || !S.audio || !S.audio.setPlace) return;
    placeAt = t + 1;
    if (!on() || away) { S.audio.setPlace(null); return; }
    const season = S.seasons && S.seasons.now ? S.seasons.now() : null;
    const bad = S.phageView && S.phageView.active && S.phageView.active();
    S.audio.setPlace({ room: room.id, outdoor: !!room.outdoor, hour: hour(), raining: raining,
      season: season ? season.id : null, festival: season ? season.festival : null,
      outbreak: !!bad });
  }
  function hearRain() {
    const want = raining && on() && !away ? (room.outdoor ? 1 : 0.45) : 0;
    if (want === rainHeard || !S.audio || !S.audio.rain) return;
    rainHeard = want;
    S.audio.rain(want > 0, want);
  }

  // Rain: streaks falling across the campus; indoors, drops running down the glass.
  const drops = [];
  function drawRain(t, dt) {
    if (!raining) return;
    ctx.fillStyle = HEX.paper;
    if (room.outdoor) {
      const want = calm() ? 40 : 160;
      while (drops.length < want) drops.push({ x: Math.random() * RW, y: Math.random() * RH, v: 170 + Math.random() * 60 });
      ctx.globalAlpha = 0.45;
      for (const d of drops) {
        if (!calm()) { d.y += d.v * dt; d.x -= d.v * dt * 0.15; }
        if (d.y > RH || d.x < 0) { d.y = -6; d.x = Math.random() * (RW + 40); }
        for (let k = 0; k < 4; k++) ctx.fillRect(snap(d.x + k * 0.6), snap(d.y - k * 2) , 1 / AS, 2 / AS);
      }
      // rings where it lands, on the path and the grass
      ctx.globalAlpha = 0.35;
      for (let i = 0; i < 10; i++) {
        const ph = (t * 1.3 + i * 0.37) % 1, x = (i * 97 + Math.floor(t * 1.3 + i * 0.37) * 53) % RW, y = (i * 61 + Math.floor(t * 1.3 + i * 0.37) * 89) % RH;
        const r = 1 + ph * 3;
        ctx.fillRect(snap(x - r), snap(y), 1 / AS, 1 / AS); ctx.fillRect(snap(x + r), snap(y), 1 / AS, 1 / AS);
      }
      ctx.globalAlpha = 1;
      return;
    }
    // indoors: over each window's glass
    ctx.globalAlpha = 0.55;
    const rows = room.tiles;
    for (let x = 0; x < rows[1].length; x++) {
      if (rows[1][x] !== 'w' || rows[1][x - 1] === 'w') continue;
      const gx = x * TILE - 8 + 14 / AS, gy = TILE - 4 + 9 / AS, gw = 44 / AS, gh = 52 / AS;
      for (let i = 0; i < 7; i++) {
        const dx = (i * 37 + x * 11) % Math.floor(gw);
        const fall = calm() ? 0.5 : (t * (0.35 + (i % 3) * 0.12) + i * 0.29) % 1;
        const dy = fall * (gh - 4);
        ctx.fillRect(snap(gx + dx), snap(gy + dy), 1 / AS, 3 / AS);
      }
    }
    ctx.globalAlpha = 1;
  }

  let lastStepFrame = 0;
  function footsteps() {
    if (!player.moving) { lastStepFrame = 0; return; }
    if (player.frame === lastStepFrame) return;
    lastStepFrame = player.frame;
    if ((player.frame === 1 || player.frame === 3) && S.audio && S.audio.step) S.audio.step(W.surfaceAt(room, player.x, player.y));
  }

  /* ---- rooms and doors ---- */

  // Rooms whose doors are shut, by the room id ranks.js gives them.
  let shut = new Set();
  let shutAt = 0;
  function xp() { const app = S.app; return app && typeof app.xp === 'function' ? app.xp() : 0; }
  function refreshShut() {
    const R = S.rooms;
    if (!R) return;
    shut = new Set(R.roomsFor(xp()).filter(function (r) { return !r.open; }).map(function (r) { return r.room.id; }));
    if (!owns('greenhouse')) shut.add('greenhouse');     // a grant opens it (js/grants.js)
  }
  function lockOf(id) {
    if (id === 'greenhouse') return 'Locked. A grant would open it.';
    const R = S.rooms, r = R && R.roomById(id);
    return r ? 'Locked. ' + r.name + ' opens at ' + r.rankName + ', ' + r.at + ' XP.' : 'Locked.';
  }
  function labelOf(thing) {
    if (thing.lock && shut.has(thing.lock)) return lockOf(thing.lock);
    return thing.label;
  }

  // A short fade to black and back between rooms.
  let fade = null;
  const FADE = 0.36;
  function go(to) {
    if (fade || !W.ROOMS[to]) return;
    if (calm()) { enter(to, room.id); return; }
    fade = { to: to, from: room.id, t0: -1, swapped: false };   // held keys carry on through
  }
  function drawFade(t) {
    if (!fade) return;
    if (fade.t0 < 0) fade.t0 = t;
    const k = (t - fade.t0) / FADE;
    if (k >= 0.5 && !fade.swapped) { fade.swapped = true; enter(fade.to, fade.from); }
    const a = k < 0.5 ? k * 2 : Math.max(0, 2 - k * 2);
    ctx.fillStyle = 'rgba(24,20,37,' + (Math.round(a * 4) / 4) + ')';   // stepped, not smooth
    ctx.fillRect(0, 0, el.canvas.width, el.canvas.height);
    if (k >= 1) fade = null;
  }
  function enter(to, from, quiet) {
    room = dress(to);
    deco = null; decoStrip();
    drops.length = 0;
    measure();
    motes.length = 0;
    player = from ? W.entry(room, from) : W.newPlayer(room);
    petReset();
    fit();
    if (!quiet && S.audio && S.audio.play) S.audio.play('press');
  }

  /* Centre on the player, but never show past the room's edges. */
  function follow(t) {
    let cx = Math.round(player.x - view.w / 2), cy = Math.round(player.y - 16 - view.h / 2);
    // behind the title the camera drifts slowly across the room instead
    const title = doc.getElementById('title');
    if (title && !title.hidden && !calm()) {
      cx = Math.round((RW - view.w) / 2 + Math.sin(t * 0.12) * (RW - view.w) / 2);
      cy = Math.round((RH - view.h) / 2 + Math.sin(t * 0.09) * (RH - view.h) / 3);
    }
    cam.x = snap(view.w >= RW ? Math.round((RW - view.w) / 2) : Math.max(0, Math.min(RW - view.w, cx)));
    cam.y = snap(view.h >= RH ? Math.round((RH - view.h) / 2) : Math.max(0, Math.min(RH - view.h, cy)));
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
    companion();
    if (on() && !away && sheets.ready) {
      if (covered()) held.clear();
      tickClock(dt, t);
      if (walkIn > 0) walkIn = Math.max(0, walkIn - dt);   // lands on 0 exactly, so footsteps start again
      // behind the title, you stand on the rug facing out, your pet beside you
      const title = doc.getElementById('title');
      if (title && !title.hidden && room.id !== 'main') enter('main', null, true);
      if (title && !title.hidden && !walkIn) {
        player = Object.assign(player, { x: 192, y: 180, facing: 'down', moving: false });
        if (pet) { pet.x = 212; pet.y = 182; pet.facing = 'down'; pet.still = 1; trail.length = 0; }
        if (buddy) buddy.reset(176, 178);
      }
      if (t > shutAt) {
        shutAt = t + 1; refreshShut();
        const next = dress(room.id);            // grants built, people arrived
        room = next;
      }
      checkWeather(t);
      hearRain();
      hearPlace(t);
      if (stage && !fade) {
        if (stage.move) player = stage.move(player, dt, t) || player;
        petStep(dt);
        if (buddy) buddy.step(dt, t, player, room, { night: S.worldLight ? S.worldLight.nightAmount(hour()) : 0, raining: false, hour: hour() });
        footsteps();
      }
      else if (ride) rideStep(dt);
      else if (!fade) {
        player = W.step(room, player, walkIn > 0 ? { up: true } : {
          up: held.has('up'), down: held.has('down'), left: held.has('left'), right: held.has('right'),
        }, dt, shut);
        petStep(dt);
        if (buddy) buddy.step(dt, t, player, room, { night: S.worldLight ? S.worldLight.nightAmount(hour()) : 0, raining: raining, hour: hour() });
        if (!walkIn) { footsteps(); offTheGrass(); }
        const out = W.exitAt(room, player);
        if (out && out.to && !(out.lock && shut.has(out.lock))) go(out.to);
      }
      if (!player.moving && t > nextBlink) { blinkUntil = t + 0.15; nextBlink = t + 2.5 + Math.random() * 3; }
      const thing = fade || deco || ride || stage ? null : (W.usable(room, player) || petAhead() || companionAhead() || fidgetAhead());
      const exit = W.exitAt(room, player);
      target = thing;
      if (stage) hint('', false);
      else if (deco) hint(decoHint(), true, 'F');
      else if (thing || exit) hint(thing ? labelOf(thing) : exit.label, !!thing);
      else if (canDecorate() && pocket().length) hint('Decorate the room', true, 'F');
      else hint(nextJobLine(), false);
      follow(t);
      if (stage && stage.camera) {
        const c = stage.camera(t);
        if (c) {
          cam.x = snap(view.w >= RW ? Math.round((RW - view.w) / 2) : Math.max(0, Math.min(RW - view.w, Math.round(c.x - view.w / 2))));
          cam.y = snap(view.h >= RH ? Math.round((RH - view.h) / 2) : Math.max(0, Math.min(RH - view.h, Math.round(c.y - view.h / 2))));
        }
      }
      render(t, dt);
    }
    root.requestAnimationFrame(frame);
  }

  /* The quad lawn is the porter's pride: step on it and you hear about it. */
  let onLawn = false;
  function offTheGrass() {
    const L = room.lawn, tx = Math.floor(player.x / TILE), ty = Math.floor((player.y - 1) / TILE);
    const on = !!L && tx >= L[0] && tx < L[0] + L[2] && ty >= L[1] && ty < L[1] + L[3] && W.tileAt(room, tx, ty) !== '=';
    if (on && !onLawn && S.lab && S.lab.toast) S.lab.toast('Off the grass, please!', 'The porter is watching. Use the paths.');
    onLawn = on;
  }

  /* What next, for a player back after a break: the job the bench will open, named in
   * the hint line, and the bench marked with the same bobbing badge as anything usable. */
  let job = null, jobAt = -1;
  function nextJob() {
    if (now - jobAt < 0.5 && jobAt >= 0) return job;   // asked every frame, so twice a second
    const app = S.app, L = S.lessons, id = app && app.nextJob ? app.nextJob() : null;
    jobAt = now;
    job = id && L ? { id: id, title: L.LESSON_TITLES[id] } : null;
    return job;
  }
  function jobWaiting() {
    const title = doc.getElementById('title');
    return !(title && !title.hidden) && !!nextJob() && room.props.some(function (p) { return p.use === 'bench'; });
  }
  function nextJobLine() {
    const next = nextJob();
    return next && next.title ? 'Next: ' + next.title + ', at the bench' : '';
  }

  let lastHint = null;
  function hint(text, usable, letter) {
    const key = text + usable + letter;
    if (key === lastHint) return;
    lastHint = key;
    el.hint.classList.toggle('is-empty', !text);   // stays in the layout, so nothing moves
    el.hintKey.hidden = !usable;
    el.hintKey.textContent = letter || 'E';
    el.hintText.textContent = text;
  }

  /* ---- grants (js/grants.js): what the campus has been given ---- */

  function owns(grant) { const g = S.grantsUI; return !!(g && g.owns && g.owns(grant)); }
  /* Props a grant pays for appear once it has; the library and greenhouse open. */
  function built(props) {
    const out = [];
    const on = S.eventsUI && S.eventsUI.current ? S.eventsUI.current() : null;
    for (const p of props) {
      if (p.event) { if (on) out.push(Object.assign({}, p, { label: on.event.name + ': the stand' })); continue; }
      if (!p.grant) { out.push(p); continue; }
      const has = owns(p.grant);
      if (has && p.always) out.push(Object.assign({}, p, { use: 'grant-info', label: p.label.split(':')[0] }));
      else if (has) out.push(p);
      else out.push(plotFor(p));
    }
    return out;
  }
  /* Something a grant would build, before it is funded: a roped-off plot where it will
   * stand (or, for a building always there, the building), and E there offers the grant. */
  function plotFor(p) {
    const G = S.grants, g = G && G.campusById ? G.campusById(p.grant) : null;
    const label = g ? g.name + ': ' + G.pretty(g.cost) : p.label;
    if (p.always) return Object.assign({}, p, { use: 'grant-fund', label: label });
    return Object.assign({}, p, { art: null, grey: null, plot: true, use: 'grant-fund', label: label });
  }

  /* ---- campus places with a job (js/world.js CAMPUS) ---- */

  /* The professors' lodgings: where you stand on the ladder, and what the next rung is. */
  function ranksNote() {
    const R = S.ranks, lab = S.lab;
    if (!R || !lab || !lab.toast) return;
    const r = R.rankFor(xp());
    const L = S.lessons;
    lab.toast(r.name, R.nextLine(r, function (id) { return L && L.LESSON_TITLES[id]; }));
  }

  /* The bus stop: today's puzzle, once the daily puzzle has opened. */
  function dailyFromTown() {
    const O = S.onboarding, app = S.app, lab = S.lab;
    if (O && app && app.stars && !O.isOpen('map-daily', app.stars())) {
      const gate = O.GATES.find(function (g) { return g.id === 'map-daily'; });
      if (lab && lab.toast) lab.toast('No bus yet', gate ? O.notYet(gate) : 'Pass more levels first.');
      return;
    }
    const play = doc.getElementById('map-daily-play');
    if (!play) return;
    leave();
    play.click();
  }

  /* The boathouse: a punt drifts you across the river to the Backs. */
  /*
   * You step into the moored punt and it glides down the river and back, on the water the
   * whole way (Felix: it used to jump you over the river). The punt's offset is in tiles.
   */
  let ride = null, puntDX = 0;
  function punt() {
    const boat = room.props.find(function (p) { return p.id === 'punt'; });
    if (ride || !boat) return;
    held.clear();
    ride = { t: 0, dur: 7, reach: -7, back: { x: player.x, y: player.y, facing: player.facing },
      cx: (boat.x + boat.w / 2) * TILE, cy: (boat.y + boat.h) * TILE - 6 };
    if (S.audio && S.audio.play) S.audio.play('press');
  }
  function rideStep(dt) {
    ride.t += dt;
    const k = Math.min(1, ride.t / ride.dur);
    puntDX = ride.reach * (1 - Math.cos(k * Math.PI * 2)) / 2;     // out and home again, easing at both ends
    const goingOut = k < 0.5;
    player = Object.assign(player, { x: ride.cx + puntDX * TILE, y: ride.cy, facing: goingOut ? 'left' : 'right', moving: false });
    if (k >= 1) {
      puntDX = 0;
      player = Object.assign(player, ride.back, { moving: false });
      ride = null;
    }
  }

  /* The buttery: a rumour a day about a secret you have not found. */
  function gossip() {
    const X = S.secrets, E = S.explore, lab = S.lab;
    if (!X || !lab || !lab.toast) return;
    const read = function (k) { try { return JSON.parse(root.localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
    const notes = E ? E.sanitise(read(E.KEY)) : null;
    const heard = E ? E.NOTES.filter(function (n) { return n.secret && notes.found[n.id]; }).map(function (n) { return n.secret; }) : [];
    const g = X.gossip(X.sanitise(read(X.STORAGE_KEY)), heard, Math.floor(Date.now() / 864e5));
    lab.toast(g ? 'Overheard at the buttery' : 'The buttery', g ? '"' + g.rumour + '"' : 'Nothing new today. You have found every secret going.');
  }

  function grantInfo(prop) {
    const g = S.grants && S.grants.CAMPUS ? S.grants.CAMPUS.find(function (c) { return c.id === prop.grant; }) : null;
    if (g && S.lab && S.lab.toast) S.lab.toast(g.name, g.blurb);
  }

  /* ---- exploring (js/explore.js): notes on the ground, and the shed ---- */

  function exploreRec() {
    const X = S.explore;
    if (!X) return null;
    try { const raw = storage() && storage().getItem(X.KEY); return X.sanitise(raw ? JSON.parse(raw) : null); } catch (e) { return X.sanitise(null); }
  }
  function exploreSave(rec) {
    try { if (storage()) storage().setItem(S.explore.KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ }
  }
  /*
   * The swab spots (js/prospect.js): a place on the campus worth culturing something
   * off. Greybox boxes until they are drawn (docs/art-list.md), and a spot that wants
   * the dark is simply not there in daylight, so nobody presses E at it for nothing.
   */
  function swabs(id) {
    if (!S.prospect) return [];
    const dark = !!S.worldLight && S.worldLight.nightAmount(hour()) >= 0.5;
    return S.prospect.spotsIn(id).filter(function (spot) {
      return !spot.night || dark;
    }).map(function (spot) {
      return { id: 'swab-' + spot.id, grey: '#733e39', spot: spot.id,
        x: spot.x, y: spot.y, w: 1, h: 1, solid: null, use: 'swab', label: spot.verb };
    });
  }

  function notes(id) {
    if (!S.explore) return [];
    return S.explore.lyingIn(exploreRec(), id).map(function (n) {
      return { id: 'note-' + n.id, art: 'note', note: n.id, x: n.x, y: n.y, w: 1, h: 1, solid: null, use: 'note', label: 'A folded note' };
    });
  }
  /* The Glenbrae mystery's finds (js/mystery.js): paper, brass and cut stone. */
  function finds(id) {
    if (!S.mysteryUi) return [];
    return S.mysteryUi.lyingIn(id, night()).map(function (f) {
      return { id: 'find-' + f.id, art: 'note', find: f.id, x: f.x, y: f.y, w: 1, h: 1,
        solid: null, use: 'letter', label: f.kind === 'inscription' || f.kind === 'brass' ? 'Something cut into it' : 'Something left here' };
    });
  }
  function para(text, cls) {
    const p = doc.createElement('p');
    p.className = 'notice-line' + (cls ? ' ' + cls : '');
    p.textContent = text;
    return p;
  }
  /* Read a note: what it says, the rumour it passes on, and a few coins the first time. */
  function readNote(prop) {
    const X = S.explore, lab = S.lab;
    if (!X || !lab || !lab.show) return;
    const n = X.noteById(prop.note);
    const got = X.pickUp(exploreRec(), prop.note);
    exploreSave(got.record);
    if (got.coins && S.wallet && S.wallet.earn) S.wallet.earn(got.coins, 'note');
    const body = [para(n.text)];
    const sec = n.secret && S.secrets && S.secrets.secretById ? S.secrets.secretById(n.secret) : null;
    if (sec) {
      body.push(para('"' + sec.rumour + '"', 'world-rumour'));
      const known = S.secretsUi && S.secretsUi.has && S.secretsUi.has(n.secret);
      if (known) body.push(para('You know this one already: ' + sec.name + '.', 'world-gift'));
    }
    body.push(para('Note ' + got.total + ' of ' + X.NOTES.length + (got.coins ? '. ' + got.coins + ' coins for the find.' : '.'), 'world-gift'));
    held.clear();
    if (S.audio && S.audio.play) S.audio.play('success');
    lab.show({ kicker: 'A note', title: n.title, body: body, kind: 'info' });
    room = dress(room.id);
  }
  /*
   * The dish on Professor Ode's windowsill. Dark until the whole of the mystery is in;
   * then it is waiting on a rebuild, and after that it is simply lit.
   */
  function theDish() {
    const lab = S.lab, mu = S.mysteryUi;
    if (!lab || !lab.toast || !mu) return;
    const state = mu.dish();
    if (state === 'lit') { lab.toast('The dish', 'Lit, and holding. Rebuild six.'); return; }
    if (state === 'waiting') { lab.toast('The dish', 'Make the crowd call, listen, and light.'); return; }
    if (state === 'shed') { lab.toast('The dish', 'She sent you to the shed. Knock.'); return; }
    lab.toast('The dish', 'Dark since 2003. Nobody waters a dead dish.');
  }
  function shed() {
    const X = S.explore, lab = S.lab;
    const mu = S.mysteryUi;
    if (mu && mu.knockDue()) { held.clear(); mu.knock(); return; }
    if (!X || !lab) return;
    const rec = exploreRec();
    if (!X.shedOpen(rec)) {
      const read = X.NOTES.filter(function (n) { return n.room && X.has(rec, n.id); }).length;
      if (lab.toast) lab.toast('Padlocked', 'Pinned to the door: "Read ' + X.SHED_NEEDS + ' of my notes and the key is yours." You have read ' + read + '.');
      return;
    }
    const got = X.openShed(rec);
    exploreSave(got.record);
    if (got.coins && S.wallet && S.wallet.earn) S.wallet.earn(got.coins, 'shed');
    const n = X.noteById('shed-note');
    const body = [para('The key was on the nail, as promised. Inside: a rake, a deckchair, and a biscuit tin.'), para(n.text)];
    if (got.coins) body.push(para('The tin holds ' + got.coins + ' coins.', 'world-gift'));
    held.clear();
    if (S.audio && S.audio.play) S.audio.play(got.isNew ? 'success' : 'press');
    lab.show({ kicker: 'The shed', title: n.title, body: body, kind: 'info' });
  }

  /* ---- people (js/friends.js) ---- */

  // How each person is drawn: the player's own layers (js/look.js), or a pet for the cat.
  const PEOPLE = {
    priya: { skin: 'brown', hair: 'long', hairColour: 'black', coat: 'white' },
    ode: { skin: 'pale', hair: 'short', hairColour: 'grey', coat: 'slate', extras: ['glasses', 'beard'] },
    pellet: { pet: 'cat' },
    vance: { skin: 'light', hair: 'short', hairColour: 'dark', coat: 'white', extras: ['glasses'] },
    morag: { skin: 'light', hair: 'buzz', hairColour: 'ginger', coat: 'coral', extras: ['freckles'] },
    agnes: { skin: 'pale', hair: 'tails', hairColour: 'grey', coat: 'sky', extras: ['glasses'] },
    iain: { skin: 'warm', hair: 'buzz', hairColour: 'chestnut', coat: 'lemon', extras: ['freckles'] },
    lorna: { skin: 'pale', hair: 'long', hairColour: 'grey', coat: 'green', extras: ['glasses'] },
    coll: { skin: 'light', hair: 'short', hairColour: 'chestnut', coat: 'tan', extras: ['beard'] },
    bex: { skin: 'warm', hair: 'short', hairColour: 'blonde', coat: 'slate' },
    sandy: { skin: 'light', hair: 'short', hairColour: 'grey', coat: 'tan', extras: ['beard'] },
    eilidh: { skin: 'light', hair: 'long', hairColour: 'blonde', coat: 'sky', extras: ['freckles'] },
    rab: { skin: 'deep', hair: 'curly', hairColour: 'black', coat: 'white', extras: ['glasses'] },
  };
  const npcSheets = {};
  const npcFacing = {};
  function settled(after) {
    if (after !== 'glow-off') return !after;
    try {
      const raw = storage() && storage().getItem('splice.lab.v1');
      const rec = raw ? JSON.parse(raw) : null;
      return !!(S.rivalry && rec && S.rivalry.standing(rec.rivalry).finale);
    } catch (e) { return false; }
  }
  /* The cast standing in room `id`, as props you talk to. */
  function people(id) {
    const F = S.friendship;
    if (!F || !F.characters) return [];
    const spots = W.SPOTS[id] || [];
    const out = [];
    const arcs = S.arcsUi;
    let used = 0;
    for (const c of F.characters()) {
      // somewhere else today, for a moment of their own (js/arcs.js), or away entirely
      const meet = arcs ? arcs.whereIs(c.id, hour()) : undefined;
      const here = meet === undefined ? c.room : meet && meet.room;
      if (here !== id || !PEOPLE[c.id] || !settled(c.after)) continue;
      const spot = meet ? [meet.x, meet.y, meet.face] : spots[used++];
      if (!spot) continue;
      const pet = PEOPLE[c.id].pet;
      if (!pet && !npcSheets[c.id] && S.lookView && !ART.atlas['npc-' + c.id]) {
        npcSheets[c.id] = 'loading';
        S.lookView.sheet(Object.assign({ pet: 'none' }, PEOPLE[c.id]), function (canvas) { npcSheets[c.id] = canvas; });
      }
      if (!npcFacing[c.id]) npcFacing[c.id] = spot[2];
      out.push({ id: 'npc-' + c.id, npc: c.id, pet: pet || null, x: spot[0], y: spot[1], w: 1, h: 1,
        solid: null, use: 'talk', label: 'Talk to ' + c.name });
    }
    return out;
  }
  function drawPerson(prop, t) {
    // the cast stroll about their own patch (js/world-wander.js); pets stay put
    const walking = !prop.pet && S.worldWander ? S.worldWander.move(room, prop, player, t, prop.npc.length) : null;
    if (walking) npcFacing[prop.npc] = walking;
    const x = Math.round(prop.px != null ? prop.px : prop.x * TILE + 8);
    const y = Math.round(prop.py != null ? prop.py : prop.y * TILE + 14) - (walking && Math.floor(t * 6) % 2 ? 1 : 0);
    const face = npcFacing[prop.npc] || 'down';
    // the drawn cast (SpriteCook): one front-facing idle each, no turning yet
    const drawn = ART.atlas['npc-' + prop.npc];
    if (drawn && sheets.props) {
      oval(x, y, prop.pet ? 6 : 8, 2);
      blit(sheets.props, drawn[0], drawn[1], drawn[2], drawn[3], x - drawn[2] / 2, y - drawn[3] + 1);
      return;
    }
    if (prop.pet) {
      const row = S.look ? S.look.petRow({ pet: prop.pet }) : -1;
      if (row < 0 || !sheets.pets) return;
      oval(x, y, 5, 1.5);
      blit(sheets.pets, 2 * 16, (row + ROWS[face]) * 16, 16, 16, x - 8, y - 15);
      return;
    }
    const sh = npcSheets[prop.npc];
    if (!sh || sh === 'loading') return;
    oval(x, y, 7, 2);
    // a slow breath: every few seconds, a blink
    const blink = (t + prop.x * 0.7) % 4.2 < 0.15;
    blit(sh, (blink ? 4 : 0) * 16, ROWS[face] * 32, 16, 32, x - 8, y - 31);
  }
  /* Turn to face you, then say something (js/friends-ui.js). */
  function talk(prop) {
    const F = S.friendship, lab = S.lab;
    if (!F || !F.speak || !lab || !lab.show) return;
    if (S.worldWander) S.worldWander.hold(prop);
    const dx = player.x - (prop.x * TILE + 8), dy = player.y - (prop.y * TILE + 14);
    npcFacing[prop.npc] = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    // a festival keeper on their day runs the festival instead (js/festivals-ui.js)
    if (S.festivalsUI && S.festivalsUI.talk(prop.npc)) { held.clear(); return; }
    const arcs = S.arcsUi;
    if (arcs) arcs.chatted(prop.npc);
    /* A moment of their own, ready here and now, comes before any hello. */
    const moment = arcs ? arcs.heart(prop.npc, room.id, hour()) : null;
    if (moment) { held.clear(); moment(); return; }
    const said = F.speak(prop.npc);
    if (!said) return;
    const c = F.characterById ? F.characterById(prop.npc) : null;
    const line = doc.createElement('p');
    line.className = 'notice-line world-said';
    line.textContent = said.line;
    const body = [line];
    const ownLine = arcs && said.kind === 'greeting' ? arcs.aside(prop.npc, room.id, hour()) : null;
    if (ownLine) body.push(para(ownLine, 'world-rumour'));
    let actions = [{ label: 'Bye for now', primary: true }];
    const mu = S.mysteryUi;
    if (mu && mu.willSpeak(prop.npc)) {
      actions = [{ label: 'Ask about the old light', run: function () { askAbout(prop.npc); } }].concat(actions);
    } else if (mu && prop.npc === 'ode' && mu.ready()) {
      actions = [{ label: 'Tell her what it was', run: function () { mu.putToOde(); } }].concat(actions);
    }
    /* Somebody who knows a spot you have not had the good out of yet (js/prospect.js). */
    const pu = S.prospectUI;
    if (pu && pu.tipFor && pu.tipFor(prop.npc)) {
      actions = [{ label: 'Ask where to look', run: function () { pu.tell(prop.npc); } }].concat(actions);
    }
    if (said.kind === 'story' && F.hear) F.hear(prop.npc);
    if (said.kind === 'gift' && said.gift) {
      const g = doc.createElement('p');
      g.className = 'notice-line world-gift';
      g.textContent = 'They hand you ' + (said.gift.name || 'something') + '.';
      body.push(g);
      actions = [{ label: 'Take it', primary: true, run: function () { F.claim(prop.npc, said.gift); } }];
    }
    // and a word about the season, once each (js/festivals-ui.js)
    const aside = S.festivalsUI && said.kind === 'greeting' ? S.festivalsUI.aside(prop.npc) : null;
    if (aside) body.push(aside);
    held.clear();
    lab.show({ kicker: c && c.role ? c.role : null, title: said.name || (c && c.name) || '', body: body, actions: actions, kind: 'info' });
  }

  /* ---- culture tanks (js/cultures.js): what is growing in each ---- */

  let tankRead = -1, tankData = null, tankOpen = [0, 1, 2];
  function tanks(t) {
    if (t - tankRead < 1 && tankData) return;
    tankRead = t;
    const C = S.cultures;
    if (!C) { tankData = null; return; }
    try {
      const raw = storage() && storage().getItem(C.STORAGE_KEY);
      tankData = C.sanitise(raw ? JSON.parse(raw) : null).tanks || [];
    } catch (e) { tankData = []; }
    const perks = S.rooms && S.rooms.perksFor ? S.rooms.perksFor(xp()) : null;
    tankOpen = C.openSlots(perks, owns('greenhouse'));
  }
  /* The water and the culture inside are drawn by js/world-tanks.js. */
  function drawTank(prop, t) {
    const s = spritePos(prop);
    if (!s || !S.cultures || !S.worldTanks) return;
    tanks(t);
    const glass = { x: s.x + 4, y: s.y + 8, w: 11, h: 17 };   // the glass of the SpriteCook tank, in room pixels
    S.worldTanks.draw(ctx, glass, t, tankData ? tankData[prop.tank] : null, tankOpen.indexOf(prop.tank) < 0, prop.tank || 0, 1 / AS);
  }

  /* ---- decorating (js/decor.js) ---- */

  let deco = null;             // {pick, why} while you are decorating; pick is an item id or null
  function decorRec() { return S.decor ? S.decor.load(storage()) : null; }
  /* A room with your decorations in it. */
  function dress(id) {
    const base = W.ROOMS[id];
    if (!S.decor) return Object.assign({}, base, { props: built(base.props).concat(notes(id), finds(id), swabs(id), people(id)) });
    const own = S.decor.layout ? S.decor.layout(decorRec(), id, built(base.props), base) : built(base.props);
    return Object.assign({}, base, { props: own.concat(notes(id), finds(id), swabs(id), people(id), S.decor.propsFor(decorRec(), id, base)) });
  }
  function canDecorate() {
    return !!S.decor && S.decor.ROOMS.indexOf(room.id) >= 0 && !shut.has(room.id);
  }
  function owned() {
    const out = {};
    const w = S.wallet;
    if (S.decor && w && w.owns) for (const id of S.decor.ORDER) if (w.owns(id)) out[id] = true;
    return out;
  }
  function pocket() { return S.decor ? S.decor.pocket(decorRec(), owned()) : []; }
  function nameOf(id) {
    const c = S.coins && S.coins.item ? S.coins.item(id) : null;
    return (c && c.name) || id.replace(/-/g, ' ');
  }
  /* Where the piece in hand would go: the tile in front of you, or the wall above it. */
  function cursor(id) {
    if (deco && deco.mouse) {
      const m = deco.mouse, base = inHand(id);
      // a lifted piece keeps the spot you took hold of under the pointer
      if (base) return { x: m.x - deco.grab.x, y: base.wall ? base.y : m.y - deco.grab.y };
      const it = id ? S.decor.ITEMS[id] : null;
      return { x: m.x, y: it && it.kind === 'wall' ? 1 : m.y };
    }
    const p = W.lookPoint(player);
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    const it = id ? S.decor.ITEMS[id] : null;
    if (!it) return { x: tx, y: ty };
    if (it.kind === 'wall') return { x: tx - (it.w > 1 && p.x % TILE < TILE / 2 ? 1 : 0), y: 1 };
    if (it.kind === 'decal') return { x: tx - 1, y: player.facing === 'up' ? ty - 1 : ty };
    return { x: tx, y: ty };
  }
  /* A piece of the room's own furniture in hand is picked as 'prop:<id>'. */
  function inHand(id) {
    if (!id || id.indexOf('prop:') !== 0) return null;
    const pid = id.slice(5);
    return room.props.find(function (p) { return p.id === pid; }) || null;
  }
  function furnitureAt(tx, ty) {
    const hits = room.props.filter(function (p) {
      return S.decor.movable(room, p) && tx >= p.x && tx < p.x + p.w && ty >= p.y && ty < p.y + p.h;
    });
    // anything standing on the rug comes before the rug itself
    return hits.find(function (p) { return !p.decal; }) || hits[0] || null;
  }
  function decoHint() {
    if (deco.why) return deco.why + (deco.pick ? '. Esc puts it back.' : '');
    if (inHand(deco.pick)) return 'Click to put it down. Esc puts it back.';
    if (deco.pick) return nameOf(deco.pick) + ': click or E puts it down, Q swaps, F is done';

    const c = cursor(null);
    const here = S.decor.at(decorRec(), room, c.x, c.y);
    if (here) return nameOf(here) + ': E picks it up, F is done';
    return 'Click any furniture to lift it. F is done.';
  }
  function decoStrip() {
    if (!el.decor) return;
    if (el.decor.hidden !== !deco) { el.decor.hidden = !deco; fit(); }
    if (!deco) return;
    el.decor.textContent = '';
    const O = S.onboarding, app = S.app;
    if (!O || !app || !app.stars || O.isOpen('shop-open', app.stars())) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'world-decor-item world-decor-shop';
      b.textContent = 'Shop';
      b.addEventListener('click', function () { S.actions.run('shop-open'); });
      el.decor.appendChild(b);
    }
    const list = pocket();
    if (!list.length) {
      const p = doc.createElement('span');
      p.textContent = 'Nothing in your pocket. The shop sells decorations.';
      el.decor.appendChild(p);
    }
    for (const id of list) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.className = 'world-decor-item' + (id === deco.pick ? ' is-picked' : '');
      b.textContent = nameOf(id);
      b.addEventListener('click', function () { deco.pick = id; deco.why = ''; decoStrip(); el.canvas.focus(); });
      el.decor.appendChild(b);
    }
  }
  function redress() {
    room = dress(room.id);
    decoStrip();
  }
  function decoKey(e) {
    const k = e.key;
    if (!deco) {
      if ((k === 'f' || k === 'F') && !e.repeat) {
        if (!canDecorate()) { if (S.lab && S.lab.toast) S.lab.toast('Not here', 'You can decorate the lab, your college room and your own rooms'); return true; }
        deco = { pick: null, why: '' };   // empty-handed: click furniture, or pick from the tray
        held.clear();
        decoStrip();
        return true;
      }
      return false;
    }
    if (k === 'Escape' && deco.pick) { deco.pick = null; deco.why = ''; decoStrip(); return true; }
    if (k === 'f' || k === 'F' || k === 'Escape') { deco = null; decoStrip(); lastHint = null; return true; }
    deco.why = '';
    const audio = S.audio;
    if (k === 'q' || k === 'Q' || k === 'Tab') {
      const list = pocket();
      deco.pick = list.length ? list[(list.indexOf(deco.pick) + 1) % list.length] : null;
      decoStrip();
      return true;
    }
    const up = k === 'x' || k === 'X' || k === 'Backspace';
    if (USE_KEYS.has(k) || up) {
      if (e.repeat) return true;
      const rec = decorRec();
      if (inHand(deco.pick) && !up) return dropFurniture();
      if (deco.pick && !up) {
        const c = cursor(deco.pick);
        const r = S.decor.place(room, rec, deco.pick, c.x, c.y);
        if (!r.ok) { deco.why = r.why; if (audio && audio.play) audio.play('error'); return true; }
        S.decor.save(storage(), r.record);
        redress();
        if (W.collides(room, player.x, player.y, shut)) {
          // it would land on your own feet: take it back
          S.decor.save(storage(), rec);
          redress();
          deco.why = 'You are standing there';
          if (audio && audio.play) audio.play('error');
          return true;
        }
        deco.pick = null;
        if (audio && audio.play) audio.play('success');
        decoStrip();
        return true;
      }
      const c = cursor(null);
      const here = S.decor.at(rec, room, c.x, c.y);
      if (here) {
        S.decor.save(storage(), S.decor.remove(rec, here));
        deco.pick = here;
        if (audio && audio.play) audio.play('press');
        redress();
      }
      return true;
    }
    return false;
  }
  function dropFurniture() {
    const base = inHand(deco.pick), c = cursor(deco.pick), rec = decorRec(), audio = S.audio;
    const r = S.decor.move(room, rec, base.id, c.x, c.y);
    if (!r.ok) { deco.why = r.why; if (audio && audio.play) audio.play('error'); return true; }
    S.decor.save(storage(), r.record);
    redress();
    if (W.collides(room, player.x, player.y, shut)) {
      S.decor.save(storage(), rec);
      redress();
      deco.why = 'You are standing there';
      if (audio && audio.play) audio.play('error');
      return true;
    }
    deco.pick = null;
    if (audio && audio.play) audio.play('success');
    return true;
  }
  /* Stardew-style: in decorating, the mouse points and a click lifts or drops. */
  function mouseTile(e) {
    const r = el.canvas.getBoundingClientRect();
    return {
      x: Math.floor((cam.x + (e.clientX - r.left) / r.width * view.w) / TILE),
      y: Math.floor((cam.y + (e.clientY - r.top) / r.height * view.h) / TILE),
    };
  }
  function decoMouse(e) {
    if (!deco) return;
    deco.mouse = mouseTile(e);
    if (e.type !== 'click') return;
    deco.why = '';
    const m = deco.mouse, rec = decorRec();
    const f = furnitureAt(m.x, m.y);
    const under = S.decor.at(rec, room, m.x, m.y) || (f ? 'prop:' + f.id : null);
    const act = S.decor.clickDoes(deco.pick, !!deco.pick && fitsHere(deco.pick), under);
    if (act === 'drop' || act === 'refuse') { decoKey({ key: 'e', repeat: false }); return; }
    if (act !== 'lift') return;
    if (under.indexOf('prop:') === 0) {
      deco.pick = under;
      deco.grab = { x: m.x - f.x, y: m.y - f.y };
    } else {
      S.decor.save(storage(), S.decor.remove(rec, under));
      deco.pick = under;
      redress();
    }
    if (S.audio && S.audio.play) S.audio.play('press');
  }
  /* Would the piece in hand go down where the pointer is? */
  function fitsHere(id) {
    const c = cursor(id), base = inHand(id), rec = decorRec();
    return base ? S.decor.checkMove(room, rec, base.id, c.x, c.y).ok : S.decor.check(room, rec, id, c.x, c.y).ok;
  }
  /* The piece in hand, faint, where it would go: green if it fits, red if not. */
  function drawGhost(t) {
    const base = inHand(deco.pick);
    if (base) {
      const c = cursor(deco.pick);
      const ok = S.decor.checkMove(room, decorRec(), base.id, c.x, c.y).ok;
      const f = S.decor.footprint(Object.assign({}, base, { x: c.x, y: c.y,
        solid: base.solid && [base.solid[0] + c.x - base.x, base.solid[1] + c.y - base.y, base.solid[2], base.solid[3]] }));
      box(f.x, f.y, f.w, f.h, ok ? HEX.green : '#e43b44');
      ctx.globalAlpha = 0.55 + 0.15 * Math.sin(t * 6);
      drawProp(Object.assign({}, base, { x: c.x, y: c.y }));
      ctx.globalAlpha = 1;
      return;
    }
    if (deco.mouse && !deco.pick) {
      const f = furnitureAt(deco.mouse.x, deco.mouse.y);
      if (f) { box(f.x, f.y, f.w, f.h, HEX.lemon); return; }
    }
    if (!deco.pick) {
      const c = cursor(null);
      const here = S.decor.at(decorRec(), room, c.x, c.y);
      const p = here && room.props.find(function (q) { return q.decor === here; });
      if (p) box(p.x, p.y, p.w, p.wall ? (room.wallRows || p.y + p.h) - p.y : p.h, HEX.lemon);
      return;
    }
    const c = cursor(deco.pick);
    const p = S.decor.propOf(deco.pick, c);
    const ok = S.decor.check(room, decorRec(), deco.pick, c.x, c.y).ok;
    box(p.x, p.y, p.w, p.h, ok ? HEX.green : '#e43b44');
    ctx.globalAlpha = 0.55 + 0.15 * Math.sin(t * 6);
    drawProp(p);
    ctx.globalAlpha = 1;
  }
  function box(tx, ty, w, h, colour) {
    ctx.fillStyle = hexA(colour, 0.22);
    ctx.fillRect(tx * TILE, ty * TILE, w * TILE, h * TILE);
    ctx.fillStyle = colour;
    const x0 = tx * TILE, y0 = ty * TILE, x1 = x0 + w * TILE, y1 = y0 + h * TILE;
    ctx.fillRect(x0, y0, x1 - x0, 1); ctx.fillRect(x0, y1 - 1, x1 - x0, 1);
    ctx.fillRect(x0, y0, 1, y1 - y0); ctx.fillRect(x1 - 1, y0, 1, y1 - y0);
  }

  /* ---- using things ---- */

  function use(prop) {
    if (!prop || !prop.use) return;
    const audio = S.audio;
    const lab = S.lab;
    if (prop.use === 'door') {
      if (prop.lock && shut.has(prop.lock)) {
        const r = S.rooms && S.rooms.roomById(prop.lock);
        if (lab && lab.toast) lab.toast(r ? r.name : 'Locked', r ? 'Padlocked until ' + r.rankName + ', ' + r.at + ' XP.' : 'Padlocked.');
      }
      else go(prop.to);
      return;
    }
    if (prop.use === 'lamp') {
      const k = room.id + ':' + prop.id;
      if (lampsOff.has(k)) lampsOff.delete(k); else lampsOff.add(k);
      if (audio && audio.play) audio.play('press');
      return;
    }
    if (prop.use === 'pet') { cuddle(); return; }
    if (prop.use === 'companion') { greet(); return; }
    if (prop.use === 'fidget') { poke(prop); return; }
    if (prop.use === 'talk') { talk(prop); return; }
    if (prop.use === 'note') { readNote(prop); return; }
    if (prop.use === 'letter') {
      held.clear();
      S.mysteryUi.read(prop.find, function () { room = dress(room.id); });
      room = dress(room.id);
      return;
    }
    if (prop.use === 'casebook') { held.clear(); if (S.mysteryUi) S.mysteryUi.casebook(); return; }
    if (prop.use === 'dish') { theDish(); return; }
    if (prop.use === 'swab') {
      if (S.prospectUI && S.prospectUI.swab) S.prospectUI.swab(prop.spot);
      room = dress(room.id);
      return;
    }
    if (prop.use === 'event-open') { if (S.eventsUI) S.eventsUI.open(); return; }
    if (prop.use === 'events-info') { if (S.eventsUI) S.eventsUI.calendar(); return; }
    if (prop.use === 'shed') { shed(); return; }
    if (prop.use === 'grant-info') { grantInfo(prop); return; }
    if (prop.use === 'grant-fund') { if (S.grantsUI && S.grantsUI.offer) S.grantsUI.offer(prop.grant); return; }
    if (prop.use === 'ranks') { ranksNote(); return; }
    if (prop.use === 'daily') { dailyFromTown(); return; }
    if (prop.use === 'trips') {
      if (S.tripsUI) S.tripsUI.open({ daily: dailyFromTown });
      else dailyFromTown();
      return;
    }
    if (prop.use === 'museum') { if (S.museumUI) S.museumUI.open(); return; }
    if (prop.use === 'punt') { punt(prop); return; }
    if (prop.use === 'gossip') { gossip(); return; }
    if (prop.use === 'story') {
      const st = S.storyline, told = st ? st.told() : [];
      if (told.length) st.show(told[told.length - 1].id);
      else if (S.lab && S.lab.toast) S.lab.toast('The chapel', 'Quiet. Your story has not started yet.');
      return;
    }
    if (prop.use === 'grants-open') { if (S.grantsUI && S.grantsUI.open) S.grantsUI.open(); return; }
    if (prop.use === 'read' && prop.id === 'glowstones' && S.mysteryUi) {
      const tonight = S.mysteryUi.stones(night());
      if (tonight) { if (lab && lab.toast) lab.toast('The Glow Stones', tonight); return; }
    }
    if (prop.use === 'read' && prop.id === 'statue') { statueView(prop); return; }
    if (prop.use === 'read') { if (lab && lab.toast) lab.toast(prop.label, prop.text); return; }
    if (prop.use === 'soon') { if (lab && lab.toast) lab.toast('Not open yet', prop.label); return; }
    if (prop.use === 'room-info') {
      if (S.roomsUI && S.roomsUI.open) S.roomsUI.open(room.id);
      return;
    }
    // The microscope opens the slide of the last run; the incubator opens the culture tanks.
    if (prop.use === 'scope') { S.actions.run('scope-open'); return; }
    if (prop.use === 'incubator') {
      if (S.farm && S.farm.open) S.farm.open();
      else if (S.labUI && lab && lab.toast) lab.toast('The incubator', S.labUI.driftLine());
      return;
    }
    if (SCREENS.has(prop.use)) {
      leave();
      if (prop.use === 'bench') S.actions.run('to-bench');
      else S.actions.run(prop.use);
      if (audio && audio.play) audio.play('press');
      return;
    }
    if (prop.use === 'bed-sleep') { sleepNow(); return; }
    // A culture tank opens just that tank.
    if (prop.use === 'cultures-open' && S.farm && typeof prop.tank === 'number') { S.farm.open(prop.tank); return; }
    // A screen registered by name (js/actions.js), else a real button by that id.
    if (S.actions.run(prop.use)) return;
    const btn = doc.getElementById(prop.use);
    if (btn) btn.click();
  }

  /*
   * The founder's statue, up close: the sprite filling the screen with its inscription under
   * it. A click or any key puts the world back.
   */
  /* What one of the cast remembers about the old light, kept in the casebook. */
  function askAbout(npc) {
    const mu = S.mysteryUi, F = S.friendship, lab = S.lab;
    const said = mu ? mu.ask(npc) : null;
    if (!said || !lab || !lab.show) return;
    const c = F && F.characterById ? F.characterById(npc) : null;
    const body = [para('"' + said + '"', 'world-said')];
    const p = mu.progress();
    body.push(para('Asked ' + p.heard + ' of ' + p.fragments + '. The casebook has it.', 'world-gift'));
    lab.show({ kicker: c && c.role ? c.role : null, title: (c && c.name) || '', body: body, kind: 'info' });
  }

  function statueView(prop) {
    const a = ART.atlas[prop.art || prop.id];
    if (!a || !sheets.props || doc.querySelector('.world-statue')) return;
    held.clear();
    const veil = doc.createElement('div');
    veil.className = 'world-statue';
    veil.setAttribute('role', 'dialog');
    veil.setAttribute('aria-label', prop.label);
    const c = doc.createElement('canvas');
    c.width = Math.round(a[2] * AS); c.height = Math.round(a[3] * AS);
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(sheets.props, a[0] * AS, a[1] * AS, c.width, c.height, 0, 0, c.width, c.height);
    const cap = doc.createElement('div');
    cap.className = 'world-statue-plinth';
    const h = doc.createElement('h2'); h.textContent = prop.label;
    const p = doc.createElement('p'); p.textContent = prop.text;
    cap.append(h, p);
    const nudge = S.mysteryUi && S.mysteryUi.statueLine ? S.mysteryUi.statueLine() : null;
    if (nudge) {
      const n = doc.createElement('p');
      n.className = 'world-statue-scratch';
      n.textContent = nudge;
      cap.appendChild(n);
    }
    veil.append(c, cap);
    doc.body.appendChild(veil);
    if (S.audio && S.audio.play) S.audio.play('open');
    function shut(e) {
      if (e && e.type === 'keydown') { e.preventDefault(); e.stopPropagation(); }
      veil.remove();
      doc.removeEventListener('keydown', shut, true);
      el.canvas.focus({ preventScroll: true });
    }
    veil.addEventListener('click', shut);
    root.setTimeout(function () { doc.addEventListener('keydown', shut, true); }, 0);   // not the E that opened it
  }

  /*
   * Sleeping, so you see it happen: the screen goes dark, a moon and a Zzz, the night
   * passes (the day and the cultures move on under the dark), then morning comes up.
   */
  let sleeping = false;
  function sleepNow() {
    if (sleeping) return;
    sleeping = true;
    held.clear();
    const veil = doc.createElement('div');
    veil.className = 'world-sleep';
    veil.setAttribute('aria-live', 'polite');
    veil.innerHTML = '<span class="world-sleep-moon"></span><span class="world-sleep-z">Z z z</span>';
    doc.body.appendChild(veil);
    if (S.audio && S.audio.play) S.audio.play('press');
    root.setTimeout(function () {
      S.actions.run('bed-sleep');            // the new day's toast waits under the dark
      veil.classList.add('is-morning');
      veil.querySelector('.world-sleep-z').textContent = 'Morning';
    }, 1400);
    root.setTimeout(function () { veil.classList.add('is-gone'); }, 2400);
    root.setTimeout(function () { veil.remove(); sleeping = false; }, 3000);
  }

  function leave() {
    away = true;
    held.clear();
    sync();
  }

  function back() {
    away = false;
    sync();
    el.canvas.focus({ preventScroll: true });
  }

  function sync() {
    const show = on();
    el.root.hidden = !show || away;
    el.back.hidden = !show || !away;
    doc.documentElement.classList.toggle('in-room', show && !away);
    hearRain();
    placeAt = 0; hearPlace(0);
    fit();
  }

  /*
   * Pick a whole-number scale that keeps the lab big (3x on a laptop), then show as
   * much of the room as fits; the camera scrolls for the rest.
   */
  function fit() {
    if (el.root.hidden) return;
    const aw = root.innerWidth - 24, ah = root.innerHeight - 64;
    // Aim for a room pixel about 3 CSS pixels wide, like the old 16px art, so the room
    // stays the same size while each art pixel is finer. Art pixels are counted in
    // device pixels so they stay whole: 3 on a retina laptop, 2 on a plain screen.
    const dpr = root.devicePixelRatio || 1;
    const fitCss = Math.min(aw / (18 * TILE), ah / (11 * TILE));          // CSS px per room px
    const n = Math.max(1, Math.round(Math.min(3, fitCss) * dpr / AS));    // device px per art px
    /* Decorating steps back to show the whole room, a little softer if it must shrink. */
    const css = deco ? Math.min(n * AS / dpr, aw / RW, ah / RH) : n * AS / dpr;   // CSS px per room px
    const even = function (v) { return v - (v % 2); };      // so view * 1.5 is whole
    view = { w: even(Math.min(RW, Math.floor(aw / css))), h: even(Math.min(RH, Math.floor(ah / css))) };
    el.canvas.width = view.w * AS; el.canvas.height = view.h * AS;
    el.canvas.style.width = view.w * css + 'px';
    el.canvas.style.height = view.h * css + 'px';
  }

  function onKey(e) {
    if (!on()) return;
    if (away) {
      if (e.key === 'Escape' && !e.defaultPrevented && !doc.querySelector('dialog[open], .clipboard.brief-open, .bench-more[open], .why-pop:not([hidden])') && !(S.settings && S.settings.isOpen && S.settings.isOpen())) {
        const hit = doc.elementFromPoint(root.innerWidth / 2, root.innerHeight / 2);
        if (hit && el.app && el.app.contains(hit)) { e.preventDefault(); back(); }
      }
      return;
    }
    if (covered()) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (decoKey(e)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.key === 'Escape') {
      // Nothing is open (covered() would have caught it), so Esc brings up the settings.
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat && !doc.querySelector('dialog[open]') && S.settings && S.settings.open) { held.clear(); S.settings.open(); }
      return;
    }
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
    ctx = el.canvas.getContext('2d');

    let waiting = 4;
    for (const name of ['tiles', 'props', 'player', 'pets']) {
      sheets[name] = load(name);
      sheets[name].onload = function () { if (--waiting === 0) sheets.ready = true; };
    }
    // painted grounds (tools/art/v4.py): used once they have loaded, tiles until then
    for (const name of Object.keys(ART.sheets)) if (name.indexOf('ground-') === 0) sheets[name] = load(name);
    el.decor = doc.getElementById('world-decor');
    loadClock();
    room = dress(room.id);
    doc.addEventListener('splice:coins', function () { if (deco) decoStrip(); });
    wear(S.look && S.look.load(storage()));
    doc.addEventListener('splice:look', function (e) { wear(e.detail && e.detail.look); });
    el.back.addEventListener('click', back);
    el.canvas.addEventListener('click', function (e) { el.canvas.focus(); decoMouse(e); });
    el.canvas.addEventListener('mousemove', decoMouse);
    root.addEventListener('keydown', onKey, true);
    root.addEventListener('keyup', onKeyUp, true);
    root.addEventListener('blur', function () { held.clear(); });
    root.addEventListener('resize', fit);
    doc.addEventListener('splice:settings', sync);
    sync();
    root.requestAnimationFrame(frame);
  }

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }

  /* Put on a look (js/look.js): the sheet the player is drawn from, and the pet. */
  /* What a staged scene may draw with: the drawn cast, by id, standing at (x, y) feet. */
  const stageApi = {
    person: function (id, x, y) {
      const a = ART.atlas['npc-' + id];
      if (!a || !sheets.props) return false;
      oval(x, y, id === 'pellet' ? 6 : 8, 2);
      blit(sheets.props, a[0], a[1], a[2], a[3], Math.round(x - a[2] / 2), Math.round(y - a[3] + 1));
      return true;
    },
    player: function () { return player; },
    companion: function () { return buddy && buddy.hatched() ? buddy.where() : null; },
    view: function () { return { x: cam.x, y: cam.y, w: view.w, h: view.h }; },
    scale: AS,
    get ctx() { return ctx; },
  };
  /* Hand the world to a staged scene, or take it back (null). */
  function setStage(next) {
    stage = next || null;
    held.clear();
    if (!stage) wear(look);
  }
  /* Put the player somewhere, at once: a room, a spot in room px, a way to face. */
  function place(id, x, y, facing) {
    if (!W.ROOMS[id]) return;
    if (room.id !== id) enter(id, null, true);
    player = Object.assign({}, player, { x: x, y: y, facing: facing || 'up', moving: false, frame: 0, clock: 0 });
    walkIn = 0;
    petReset();
    if (buddy && buddy.reset) buddy.reset(x - 16, y - 2);
  }
  /* A costume over the player's own look, for a scene: a sheet from js/look-view.js. */
  function costume(sheet) { if (sheet) sheets.me = sheet; }

  function wear(next) {
    if (!S.look) return;
    look = S.look.normalise(next);
    if (S.lookView) S.lookView.sheet(look, function (canvas) { sheets.me = canvas; });
  }

  /* A new arrival: start in the doorway and walk a few steps into the lab. */
  function arrive() {
    if (room.id !== 'main') enter('main', null, true);
    player = Object.assign(W.newPlayer(room), { y: room.tiles.length * TILE - 2, facing: 'up' });
    walkIn = calm() ? 0 : 0.6;
    if (!walkIn) player = W.newPlayer(room);
    petReset();
    pet.x = player.x; pet.y = player.y + 4;
  }

  S.worldView = { use: use, back: back, leave: leave, arrive: arrive, wear: wear, go: go,
    room: function () { return room.id; }, props: function () { return room.props.slice(); }, enter: function (id) { enter(id, null, true); },
    player: function () { return player; }, stage: setStage, place: place, costume: costume,
    staged: function () { return !!stage; }, look: function () { return look; }, cam: function () { return { x: cam.x, y: cam.y, w: view.w, h: view.h }; }, pet: function () { return pet; }, companion: function () { return buddy; }, hour: function () { return hour(); } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
