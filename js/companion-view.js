/*
 * Splice: your companion cell in the walk-around world (the model is js/companion.js).
 *
 * It floats at your shoulder in a drop of broth, the workbench cell (js/cell-paint.js)
 * repainted in the colour your circuits made it. What it is shows in how it moves:
 * a cell that keeps time pulses, a freckled one carries dark specks, one with a motor
 * zips after you, one that calls out sends rings through the air, and a cold-sensing
 * cell shines in the cold room while it shivers. Near a folded note it drifts towards
 * it and sparkles. The drop, glow, specks and emotes are procedural (rule 3: abstract).
 *
 *   create({ scale, tile, storage, doc })
 *     -> { step, draw, sortY, ahead, poke, reset, record }, used by js/world-view.js.
 */
(function () {
  'use strict';
  const S = (globalThis.Splice = globalThis.Splice || {});
  const AMBER = '#feae34', BROTH = '#c0cbdc', INK = '#181425';
  const VARS = { green: '--reporter-green', red: '--reporter-red', yellow: '--reporter-yellow',
    cyan: '--reporter-cyan', blue: '--reporter-blue' };
  const FALLBACK = { green: '#63c74d', red: '#e43b44', yellow: '#fee761', cyan: '#2ce8f5', blue: '#0099db' };
  // tiny emote glyphs, one art pixel per character
  const GLYPHS = {
    heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
    spark: ['...#...', '...#...', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '...#...', '...#...'],
    zzz: ['####...', '..#....', '.#.....', '####...', '....###', '.....#.', '....###'],
    cold: ['.#.#.#.', '..###..', '#.###.#', '###.###', '#.###.#', '..###..', '.#.#.#.'],
    grr: ['#.....#', '.#...#.', '..###..', '.#####.', '.#.#.#.', '.#####.'],
  };
  const GLYPH_HEX = { heart: '#e43b44', spark: '#fee761', zzz: '#c0cbdc', cold: '#2ce8f5', grr: '#feae34' };

  function create(opts) {
    const C = S.companion;
    const AS = opts.scale || 1, TILE = opts.tile || 24;
    const doc = opts.doc || globalThis.document;
    const store = opts.storage || function () { return null; };
    let rec = load();
    const me = { x: 0, y: 0, vx: 0, vy: 0, placed: false };
    let felt = null, place = {}, pettedAt = -99, now = 0, lastRoom = null, cache = {};
    let bonus = false;

    function load() {
      try { const s = store(); const raw = s && s.getItem(C.KEY); return C.sanitise(raw ? JSON.parse(raw) : null); } catch (e) { return C.sanitise(null); }
    }
    function save() { try { const s = store(); if (s) s.setItem(C.KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ } }
    function say(n) { if (n && S.lab && S.lab.toast) S.lab.toast(n.title, n.text); }
    function chime() { if (S.audio && S.audio.cue && !S.audio.cue('unlock') && S.audio.play) S.audio.play('success'); }

    /* A run feeds it: listen for the run, and for the award just before it (a pass). */
    if (doc && doc.addEventListener) {
      doc.addEventListener('splice:award', function (e) { const d = e.detail || {}; if ((d.gained || 0) > 0 || (d.earned || []).length) bonus = true; });
      doc.addEventListener('splice:run', function (e) {
        const d = e.detail || {};
        if (!d.result || !S.creature) return;
        const creature = S.creature.describe(d.result, d.construct);
        const res = C.feed(load(), { creature: creature, construct: d.construct, series: d.result.series,
          passed: bonus, part: S.parts && S.parts.getPart });
        bonus = false;
        rec = res.rec;
        save();
        const n = C.news(rec, res);
        if (n) { say(n); chime(); }
      });
    }

    function colour() {
      const c = rec.colour === 'mixed' ? rec.colours[0] : rec.colour;
      if (rec.colour === 'amber') return AMBER;
      if (!VARS[c]) return BROTH;
      const v = doc && doc.documentElement && globalThis.getComputedStyle
        ? globalThis.getComputedStyle(doc.documentElement).getPropertyValue(VARS[c]).trim() : '';
      return v || FALLBACK[c];
    }

    /* The cell sprite, tinted and shrunk once per colour and size (smoothly, so it stays a cell). */
    function cellImage(hex, w, h) {
      const key = hex + w + 'x' + h;
      if (cache[key]) return cache[key];
      const P = S.cellPaint;
      if (!P) return null;
      const src = P.tinted(hex);
      if (!src) { P.load(function () {}); return null; }
      const cv = doc.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * AS)); cv.height = Math.max(1, Math.round(h * AS));
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(src, 0, 0, cv.width, cv.height);
      cache[key] = cv;
      return cv;
    }

    /* Where things are in this room, in room pixels: notes to find, people to greet. */
    function nearest(room, player) {
      let best = null, bestD = TILE * 5;
      for (const p of room.props || []) {
        // anything hidden it can smell out: folded notes, swab spots, or a prop marked seek
        const kind = p.use === 'note' || p.use === 'swab' || p.seek ? 'note' : p.npc ? (p.npc === 'vance' ? 'rival' : 'friend') : null;
        if (!kind) continue;
        const px = (p.x + 0.5) * TILE, py = (p.y + 1) * TILE;
        const d = Math.hypot(px - player.x, py - player.y);
        const reach = kind === 'note' ? TILE * 5 : TILE * 2.2;
        if (d < reach && (d < bestD || (kind === 'note' && (!best || best.kind !== 'note')))) { best = { kind: kind, x: px, y: py }; bestD = d; }
      }
      return best;
    }

    function festival() {
      const now = S.seasons && S.seasons.now ? S.seasons.now() : null;
      return now && now.festival ? now.festival : null;
    }

    function reset(x, y) { me.x = x; me.y = y; me.vx = me.vy = 0; me.placed = true; }

    function step(dt, t, player, room, world) {
      now = t;
      if (!C.hatched(rec)) return;
      if (room.id !== lastRoom) {
        lastRoom = room.id;
        reset(player.x - 19, player.y);
        const res = C.visit(rec, room.id);
        if (res.fresh) { rec = res.rec; save(); if (res.grew) { say(C.news(rec, res)); chime(); } }
      }
      if (!me.placed) reset(player.x - 19, player.y);
      const near = nearest(room, player);
      place = { room: room.id, outdoor: !!room.outdoor, night: world.night || 0, raining: !!world.raining, hour: world.hour,
        near: near ? near.kind : null, petted: t - pettedAt, festival: festival() };
      felt = C.sense(rec, place);
      // hover at your shoulder, the side away from where you face; lean towards a note
      const side = player.facing === 'left' ? 1 : -1;
      let tx = player.x + side * 19, ty = player.y + (player.facing === 'up' ? 6 : -1);
      if (near && near.kind === 'note') { tx += (near.x - tx) * 0.45; ty += (near.y - ty) * 0.45; }
      if (near && near.kind === 'rival') { tx = player.x + side * 15; ty = player.y + 5; }
      // never inside you: keep a body's width away, on whichever side it already is
      if (Math.abs(tx - player.x) < 15 && Math.abs(ty - player.y) < 10) tx = player.x + (tx === player.x ? side : Math.sign(tx - player.x)) * 15;
      const pull = rec.motor ? 9 : 5;
      const k = 1 - Math.exp(-pull * dt);
      me.vx = (tx - me.x) * k; me.vy = (ty - me.y) * k;
      me.x += me.vx; me.y += me.vy;
    }

    function sortY() { return me.y; }

    function px(x) { return Math.round(x * AS) / AS; }
    function glyph(g, x, y) {
      const rows = GLYPHS[g];
      if (!rows) return;
      const c = opts.ctx;
      c.fillStyle = GLYPH_HEX[g];
      for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
        if (rows[j][i] === '#') c.fillRect(px(x) + i / AS, px(y) + j / AS, 1 / AS, 1 / AS);
      }
    }

    function draw(ctx, t) {
      if (!C.hatched(rec) || !felt) return;
      opts.ctx = ctx;
      const st = C.stageOf(rec);
      const hex = colour();
      const shiver = felt.shiver && !opts.calm ? Math.sin(t * 60) * 0.5 : 0;
      const bob = Math.sin(t * 2.2) * 1.5;
      const lift = 15 + bob;
      const cx = me.x + shiver, cy = me.y - lift;
      const w = (st.id === 'colony' ? 7 : 10) * st.size, h = w * 0.52;
      const r = st.cells === 1 ? w * 0.6 + 1 : w * 0.95 + 2;
      let glow = felt.glow;
      if (rec.clock) glow *= 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 / 2.4));
      // shadow on the floor, smaller the higher it floats
      ctx.fillStyle = 'rgba(24,20,37,0.28)';
      ctx.beginPath(); ctx.ellipse(px(me.x), px(me.y), r * 0.7, 1.8, 0, 0, Math.PI * 2); ctx.fill();
      // its light, added to the room
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, r * 2.6);
      halo.addColorStop(0, rgba(hex, 0.55 * glow)); halo.addColorStop(1, rgba(hex, 0));
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, r * 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // calling cells send rings out through the air
      if (rec.calling) {
        const ph = (t % 3) / 3;
        ctx.strokeStyle = rgba(hex, 0.5 * (1 - ph)); ctx.lineWidth = 1 / AS;
        ctx.beginPath(); ctx.arc(cx, cy, r + ph * 18, 0, Math.PI * 2); ctx.stroke();
      }
      // the drop of broth
      const drop = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 1, cx, cy, r);
      drop.addColorStop(0, 'rgba(255,255,255,0.35)'); drop.addColorStop(0.6, rgba(hex, 0.16 + 0.14 * glow)); drop.addColorStop(1, rgba(hex, 0.32));
      ctx.fillStyle = drop;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(INK, 0.55); ctx.lineWidth = 1 / AS;
      ctx.stroke();
      // the cells inside: one, a rod, a pair after it divides, then a little colony
      const img = cellImage(hex, w, h);
      for (let i = 0; i < st.cells; i++) {
        const a = t * (rec.motor ? 1.6 : 0.7) + i * Math.PI * 2 / st.cells;
        const spread = st.cells === 1 ? 0.4 : st.cells === 2 ? w * 0.45 : w * 0.55;
        const x = cx + Math.cos(a) * spread - w / 2, y = cy + Math.sin(a) * spread * 0.6 - h / 2;
        ctx.globalAlpha = 0.65 + 0.35 * glow;
        if (img) ctx.drawImage(img, px(x), px(y), w, h);
        else { ctx.fillStyle = hex; ctx.fillRect(px(x), px(y), w, h); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = INK;
        for (let f = 0; f < Math.min(rec.freckles, 3); f++) ctx.fillRect(px(x + w * (0.3 + f * 0.2)), px(y + h * (f % 2 ? 0.35 : 0.6)), 1 / AS, 1 / AS);
      }
      // a glint on the drop
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillRect(px(cx - r * 0.5), px(cy - r * 0.55), 2 / AS, 1 / AS);
      // what it feels, over its head
      const emote = t - pettedAt < 2.5 ? 'heart' : felt.emote;
      if (emote && !(emote === 'zzz' && Math.sin(t * 1.5) < 0)) glyph(emote, cx - 3.5 / AS, cy - r - 7 - (t - pettedAt < 2.5 ? (t - pettedAt) * 3 : 0));
    }

    function rgba(hex, a) {
      const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')';
    }

    /* Face it and press E: it glows at you, and tells you how it is. */
    function ahead(lookPoint) {
      if (!C.hatched(rec) || !me.placed) return null;
      if (Math.hypot(lookPoint.x - me.x, lookPoint.y - me.y) > 12) return null;
      return { id: 'companion', use: 'companion', label: 'Say hello to ' + rec.name, x: me.x, y: me.y };
    }
    function poke() {
      pettedAt = now;
      if (S.audio && S.audio.play) S.audio.play('place');
      if (S.companionCard && S.companionCard.open(rec, felt, colour(), function (name) { rec = C.rename(rec, name); save(); return rec; })) return null;
      return C.card(rec, felt);
    }

    return { step: step, draw: draw, sortY: sortY, ahead: ahead, poke: poke, reset: reset,
      record: function () { return rec; }, where: function () { return { x: me.x, y: me.y }; }, hatched: function () { return C.hatched(rec); } };
  }

  S.companionView = { create: create };
})();
