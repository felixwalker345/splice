/*
 * The world, alive (Felix, 2026-12-13: "give the river a bit of an animation", "more eye
 * candy", "start on atmospheric animations"). Everything here is abstract motion drawn over
 * the SpriteCook art, never art itself (docs/rules.md): water shimmer, smoke, light, specks.
 * The one drawn thing, the swallow, is a SpriteCook sprite (assets/world/sky/swallow.png).
 *
 *   water   under the props: the river flows east, ripples catch the light, wakes trail the bridge piers
 *   air     over the props, under the light: chimney smoke, pollen on sunny days
 *   glow    over the light: fireflies at dusk, lanterns and fires flickering, sunbeams through
 *           windows, swallows crossing the campus with their shadows
 *   sky()   the backdrop beyond the playfield: day fades to night, clouds, swallows (css/world-backdrop.css)
 *
 * Pure helpers (riverRuns, chimneysIn, sunSlant, flicker) are exported for the tests.
 */
(function (root) {
  'use strict';
  const S = (root.Splice = root.Splice || {});

  /* Chimney tops, in room px on each building sprite (found from the art: the topmost pixels). */
  const CHIMNEYS = { lodge: [101.7, 1], buttery: [140.3, 1], boathouse: [98.3, 1] };
  /* Open fires indoors: the flame's centre on the sprite, as a fraction of its size. */
  const FIRES = { 'common-fireplace': [0.5, 0.68] };
  /* Candle flames, room px on the sprite (found from the art: its brightest warm pixels). */
  const CANDLES = { 'chapel-altar': [[8, 27], [11, 27.5], [33, 27], [36, 27]],
    'chapel-candles': [[1, 3.5], [4, 2.5], [7, 1], [9.5, 2.5], [13, 3.5]] };
  /* Glass screens that glow and roll: [x, y, w, h] in room px on the sprite. */
  const SCREENS = { 'lab-tv': [6, 7, 17, 11] };

  const WATER = { deep: '#163238', light: '#3d7a80', bright: '#6fb3b0', glint: '#c8ecdf', moon: '#dfe8ff' };
  const SMOKE = ['#d8d2c4', '#bdb6ab', '#9c968f'];

  /* The river's rows as runs of water: [{ y, x0, x1 }] in tiles, one per stretch between bridges. */
  function riverRuns(tiles) {
    const runs = [];
    for (let y = 0; y < tiles.length; y++) {
      let x0 = -1;
      for (let x = 0; x <= tiles[y].length; x++) {
        const wet = tiles[y][x] === 'r';
        if (wet && x0 < 0) x0 = x;
        if (!wet && x0 >= 0) { runs.push({ y: y, x0: x0, x1: x }); x0 = -1; }
      }
    }
    return runs;
  }
  /* Where smoke rises: [{ x, y }] in room px, from sprites [{ key, x, y }]. */
  function chimneysIn(sprites) {
    const out = [];
    for (const s of sprites) {
      const c = CHIMNEYS[s.key];
      if (c) out.push({ x: s.x + c[0], y: s.y + c[1] });
    }
    return out;
  }
  /* The sun's lean through a window: morning light falls one way, evening the other. -1..1 */
  function sunSlant(hour) { return Math.max(-1, Math.min(1, (hour - 12.5) / 5.5)); }
  /* A flame's brightness, 0.7..1, never the same twice in a row. */
  function flicker(t, seed) {
    return 0.85 + 0.09 * Math.sin(t * 9.1 + seed) + 0.06 * Math.sin(t * 23.7 + seed * 2.3);
  }

  function create(opts) {
    const doc = opts.doc, AS = opts.scale || 1, TILE = opts.tile || 16;
    const px = 1 / AS;
    const snap = function (v) { return Math.round(v * AS) / AS; };
    const swallow = doc.createElement('img');
    swallow.src = 'assets/world/sky/swallow.png';
    let puffs = [], pollen = [], flies = [], flock = null, nextFlock = 6, lastRoom = '';
    let runsFor = null, runs = [];

    function reset(room) {
      puffs = []; pollen = []; flies = []; flock = null; lastRoom = room.id;
      runsFor = room.tiles; runs = room.outdoor ? riverRuns(room.tiles) : [];
    }

    /* ---- water ---- */
    function water(ctx, sc) {
      const t = sc.t, n = sc.night;
      for (const r of runs) {
        const x0 = r.x0 * TILE, x1 = r.x1 * TILE, y0 = r.y * TILE;
        // long slow swells: darker troughs sliding east
        for (let k = 0; k < 3; k++) {
          const yy = y0 + 3 + k * 5 + Math.sin(t * 0.7 + r.y + k) * 0.8;
          const span = x1 - x0, len = 26 + k * 6;
          for (let s = 0; s < span / 60; s++) {
            const sx = x0 + ((s * 61 + k * 23 + t * (7 + k * 2)) % span);
            ctx.globalAlpha = 0.35;
            ctx.fillStyle = WATER.deep;
            ctx.fillRect(snap(sx), snap(yy), Math.min(len, x1 - sx), px);
          }
        }
        // ripples catching the light, drifting with the current and winking out
        const count = Math.round((x1 - x0) / 9);
        for (let i = 0; i < count; i++) {
          const h = ((i + 1) * 2654435761 + r.y * 97) >>> 0;
          const life = 2.2 + (h % 7) * 0.3, ph = (t / life + (h % 1000) / 1000) % 1;
          const span = x1 - x0;
          const x = x0 + (((h >>> 4) % span) + t * (9 + (h % 5)) ) % span;
          const y = y0 + 1 + ((h >>> 12) % (TILE - 3));
          const a = Math.sin(ph * Math.PI);
          if (a < 0.15) continue;
          const len = (2 + (h % 4)) * px * (0.6 + a);
          ctx.globalAlpha = a * (n > 0.5 ? 0.55 : 0.8);
          ctx.fillStyle = n > 0.5 ? WATER.light : a > 0.8 && h % 3 === 0 ? WATER.glint : WATER.bright;
          ctx.fillRect(snap(x), snap(y), snap(len) || px, px);
        }
        // wakes downstream of each bridge pier: short lines fanning out and fading
        for (const edge of [x0]) {
          if (r.x0 === 0) break;
          for (let j = 0; j < 4; j++) {
            const ph = (t * 0.8 + j * 0.25) % 1;
            ctx.globalAlpha = (1 - ph) * 0.6;
            ctx.fillStyle = WATER.glint;
            const wx = edge + 2 + ph * 18, spread = ph * 4;
            ctx.fillRect(snap(wx), snap(y0 + TILE / 2 - spread), 2 * px, px);
            ctx.fillRect(snap(wx), snap(y0 + TILE / 2 + spread), 2 * px, px);
          }
        }
      }
      // at night, the moon's broken reflection trembles on the water
      if (n > 0.3 && runs.length) {
        const top = runs[0].y * TILE, mx = (runs[0].x0 + 8) * TILE + 40;
        for (let i = 0; i < 9; i++) {
          const w = (6 - Math.abs(i - 4)) * 1.5 + Math.sin(t * 3 + i) * 1.2;
          ctx.globalAlpha = (n - 0.3) * 0.9 * (0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.7));
          ctx.fillStyle = WATER.moon;
          ctx.fillRect(snap(mx - w / 2 + Math.sin(t * 1.9 + i) * 1.5), snap(top + 4 + i * 6), snap(w), px);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ---- smoke and pollen ---- */
    function air(ctx, sc) {
      const t = sc.t, dt = sc.dt;
      const wind = sc.raining ? 9 : 4 + 2 * Math.sin(t * 0.07);
      if (sc.room.outdoor) {
        for (const c of chimneysIn(sc.sprites)) {
          if (Math.random() < dt * 2.2) puffs.push({ x: c.x + (Math.random() - 0.5) * 2, y: c.y, age: 0, life: 4 + Math.random() * 2, s: Math.random() });
        }
      }
      puffs = puffs.filter(function (p) { return p.age < p.life; });
      for (const p of puffs) {
        p.age += dt;
        const k = p.age / p.life;
        p.y -= dt * (7 - k * 4) * (sc.raining ? 0.6 : 1);
        p.x += dt * wind * k + Math.sin(t * 1.3 + p.s * 6) * dt * 1.5;
        const r = 1 + k * 4;
        ctx.globalAlpha = (1 - k) * 0.55 * (k < 0.08 ? k / 0.08 : 1);
        ctx.fillStyle = SMOKE[Math.min(2, Math.floor(k * 3))];
        const cx = snap(p.x), cy = snap(p.y), rr = snap(r);
        ctx.fillRect(cx - rr, cy - rr * 0.6, rr * 2, rr * 1.2);
        ctx.fillRect(cx - rr * 0.6, cy - rr, rr * 1.2, rr * 2);
      }
      // pollen and thistledown drifting over the campus on dry days
      if (sc.room.outdoor && !sc.raining && sc.night < 0.4) {
        while (pollen.length < 22) pollen.push({ x: sc.view.x + Math.random() * sc.view.w, y: sc.view.y + Math.random() * sc.view.h, p: Math.random() * 9, v: 3 + Math.random() * 4 });
        ctx.fillStyle = '#fff6d8';
        for (const g of pollen) {
          g.x += dt * (g.v + wind); g.y += Math.sin(t * 0.9 + g.p) * dt * 3 - dt * 0.6;
          if (g.x > sc.view.x + sc.view.w + 4) { g.x = sc.view.x - 4; g.y = sc.view.y + Math.random() * sc.view.h; }
          ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + g.p);
          ctx.fillRect(snap(g.x), snap(g.y), px, px);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ---- light that moves ---- */
    function blob(ctx, x, y, r, rgb, a) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function glow(ctx, sc) {
      const t = sc.t, dt = sc.dt, n = sc.night;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // sunbeams falling through the windows, leaning with the hour
      if (!sc.room.outdoor && n < 0.6) {
        const lean = sunSlant(sc.hour) * 18, a = (0.6 - n) / 0.6 * (sc.raining ? 0.25 : 1);
        for (const s of sc.sprites) {
          if (!/window/.test(s.key)) continue;
          const top = s.y + s.h * 0.25, bot = s.y + s.h + 34;
          const g = ctx.createLinearGradient(0, top, 0, bot);
          g.addColorStop(0, 'rgba(255,236,190,' + (0.13 * a).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(255,236,190,0)');
          ctx.fillStyle = g;
          const sway = Math.sin(t * 0.4 + s.x) * 0.02;
          ctx.globalAlpha = 0.85 + sway * 5;
          ctx.beginPath();
          ctx.moveTo(s.x + 3, top); ctx.lineTo(s.x + s.w - 3, top);
          ctx.lineTo(s.x + s.w - 3 + lean, bot); ctx.lineTo(s.x + 3 + lean, bot);
          ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      // fires: a breathing warm glow, and sparks lifting off
      for (const s of sc.sprites) {
        const f = FIRES[s.key];
        if (!f) continue;
        const fx = s.x + s.w * f[0], fy = s.y + s.h * f[1];
        blob(ctx, fx, fy, 30, '255,150,60', 0.22 * flicker(t, s.x));
        blob(ctx, fx, fy, 10, '255,210,120', 0.35 * flicker(t * 1.3, s.y));
        for (let i = 0; i < 5; i++) {
          const ph = (t * 0.7 + i * 0.21) % 1;
          ctx.globalAlpha = 1 - ph;
          ctx.fillStyle = ph < 0.4 ? '#ffe08a' : '#f77622';
          ctx.fillRect(snap(fx - 6 + ((i * 7) % 12) + Math.sin(t * 4 + i) * 2), snap(fy - ph * 22), px, px);
        }
        ctx.globalAlpha = 1;
      }
      // candles: each its own breathing halo, and the flame's tip leaning in a draught
      for (const s of sc.sprites) {
        for (const c of CANDLES[s.key] || []) {
          const k = flicker(t, c[0] * 1.7 + s.x), x = s.x + c[0], y = s.y + c[1];
          blob(ctx, x, y, 9, '255,190,90', (0.22 + 0.3 * n) * k);
          ctx.globalAlpha = k; ctx.fillStyle = '#fff2b0';
          ctx.fillRect(snap(x + Math.round(Math.sin(t * 7 + c[0]) * 0.7) * px), snap(y - 2 * px), px, px);
          ctx.globalAlpha = 1;
        }
      }
      // screens: a soft flicker, a rolling bar and a sprinkle of static
      for (const s of sc.sprites) {
        const r = SCREENS[s.key];
        if (!r) continue;
        const x = s.x + r[0], y = s.y + r[1], w = r[2], h = r[3];
        ctx.globalAlpha = 0.06 + 0.05 * flicker(t * 1.6, s.x) + n * 0.1;
        ctx.fillStyle = '#a8e0ff'; ctx.fillRect(x, y, w, h);
        const bar = y + ((t * 6) % (h + 3)) - 2;
        ctx.globalAlpha = 0.14; ctx.fillRect(x, Math.max(y, bar), w, Math.max(0, Math.min(2 * px * 2, y + h - bar)));
        ctx.fillStyle = '#ffffff';
        const seed = Math.floor(t * 14);
        for (let i = 0; i < 14; i++) {
          const hsh = ((seed * 31 + i) * 2654435761) >>> 0;
          ctx.globalAlpha = 0.18 + (hsh % 5) * 0.06;
          ctx.fillRect(snap(x + (hsh % 1000) / 1000 * w), snap(y + ((hsh >>> 10) % 1000) / 1000 * h), px, px);
        }
        if (n > 0.3) blob(ctx, x + w / 2, y + h + 6, 26, '140,190,255', (n - 0.3) * 0.25);
        ctx.globalAlpha = 1;
      }
      // lanterns flicker once it gets dark
      if (n > 0.3) {
        for (const s of sc.sprites) {
          if (s.key !== 'lamppost') continue;
          blob(ctx, s.x + s.w / 2, s.y + 8, 16, '255,200,110', (n - 0.3) * 0.55 * flicker(t, s.x * 0.37));
        }
      }
      // fireflies over the grass at dusk and after
      if (sc.room.outdoor && n > 0.35 && !sc.raining) {
        while (flies.length < 26) flies.push({ x: sc.view.x + Math.random() * sc.view.w, y: sc.view.y + Math.random() * sc.view.h, p: Math.random() * 20, a: Math.random() * 6 });
        for (const f of flies) {
          f.a += (Math.random() - 0.5) * dt * 3;
          f.x += Math.cos(f.a) * dt * 6; f.y += Math.sin(f.a) * dt * 4;
          if (f.x < sc.view.x - 10 || f.x > sc.view.x + sc.view.w + 10 || f.y < sc.view.y - 10 || f.y > sc.view.y + sc.view.h + 10) {
            f.x = sc.view.x + Math.random() * sc.view.w; f.y = sc.view.y + Math.random() * sc.view.h;
          }
          const on = Math.max(0, Math.sin(t * 1.1 + f.p)) * (n - 0.35) / 0.65;
          if (on < 0.05) continue;
          blob(ctx, f.x, f.y, 5, '200,255,120', 0.45 * on);
          ctx.globalAlpha = on; ctx.fillStyle = '#f4ffb0';
          ctx.fillRect(snap(f.x), snap(f.y), px, px);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      if (sc.room.outdoor) birds(ctx, sc);
    }

    /* ---- swallows over the campus, their shadows racing across the ground below ---- */
    function birds(ctx, sc) {
      if (!swallow.complete || !swallow.width || sc.raining || sc.night > 0.6) return;
      nextFlock -= sc.dt;
      if (!flock && nextFlock <= 0) {
        const n = 2 + Math.floor(Math.random() * 3), y = sc.view.y + 20 + Math.random() * (sc.view.h - 60);
        flock = [];
        for (let i = 0; i < n; i++) flock.push({ x: sc.view.x - 20 - i * 14 - Math.random() * 8, y: y + (i % 2 ? 9 : -7) * Math.ceil(i / 2), v: 70 + Math.random() * 10, p: Math.random() });
        nextFlock = 18 + Math.random() * 25;
      }
      if (!flock) return;
      const fw = swallow.width / 4, fh = swallow.height, w = fw * 0.42 * px * AS * 0.66, h = fh * 0.42 * px * AS * 0.66;
      let gone = true;
      for (const b of flock) {
        b.x += b.v * sc.dt; b.y += Math.sin(sc.t * 2 + b.p * 6) * sc.dt * 6;
        if (b.x < sc.view.x + sc.view.w + 30) gone = false;
        // the shadow, far below and a little behind
        ctx.globalAlpha = 0.16; ctx.fillStyle = '#181425';
        ctx.fillRect(snap(b.x - 10), snap(b.y + 46), snap(w * 0.7), 2 * px);
        ctx.fillRect(snap(b.x - 10 + w * 0.2), snap(b.y + 45), snap(w * 0.3), 4 * px);
        ctx.globalAlpha = 1;
        const frame = Math.floor(sc.t * 11 + b.p * 4) % 4;
        ctx.drawImage(swallow, frame * fw, 0, fw, fh, snap(b.x), snap(b.y), w, h);
      }
      if (gone) flock = null;
    }

    /* ---- beyond the playfield ---- */
    let skyEl = null, worldEl = null, skyBirdAt = 9, lastNight = -1, lastPx = 0;
    function sky(sc) {
      if (!worldEl) {
        worldEl = doc.getElementById('world');
        if (!worldEl) return;
        skyEl = doc.createElement('div');
        skyEl.className = 'world-sky';
        skyEl.setAttribute('aria-hidden', 'true');
        skyEl.innerHTML = '<div class="clouds far"></div><div class="clouds near"></div>';
        worldEl.insertBefore(skyEl, worldEl.firstChild);
      }
      const n = Math.round(sc.night * 50) / 50;
      if (n !== lastNight) { worldEl.style.setProperty('--night', String(n)); lastNight = n; }
      const vw = root.innerWidth || 1280, vh = root.innerHeight || 800;
      /* The painting at the smallest whole scale that covers the window (js/pixel-scale.js);
         clouds and swallows share its pixel. */
      const ps = S.pixelScale;
      const scale = ps ? ps.cover(480, 270, vw, vh) : Math.ceil(Math.max(vw / 480, vh / 270));
      if (scale !== lastPx) { worldEl.style.setProperty('--sky', String(scale)); lastPx = scale; }
      skyBirdAt -= sc.dt;
      if (skyBirdAt <= 0 && !sc.calm && n < 0.6 && !sc.raining) {
        skyBirdAt = 14 + Math.random() * 22;
        const many = 1 + Math.floor(Math.random() * 3), top = 4 + Math.random() * 26;
        for (let i = 0; i < many; i++) {
          const b = doc.createElement('div');
          b.className = 'bird';
          b.style.top = (top + i * 3) + '%';
          b.style.setProperty('--dur', (11 + Math.random() * 5).toFixed(1) + 's');
          b.style.setProperty('--dip', Math.round(10 + Math.random() * 40) + 'px');
          b.style.animationDelay = '0s, ' + (i * 0.5).toFixed(1) + 's';
          b.addEventListener('animationend', function (e) { if (e.animationName === 'bird-cross') b.remove(); });
          skyEl.appendChild(b);
        }
      }
    }

    function draw(phase, ctx, sc) {
      if (sc.room.id !== lastRoom || sc.room.tiles !== runsFor) reset(sc.room);
      if (sc.calm) return;                     // calm: the art stands still
      if (phase === 'water') water(ctx, sc);
      else if (phase === 'air') air(ctx, sc);
      else if (phase === 'glow') glow(ctx, sc);
    }
    return { draw: draw, sky: sky };
  }

  S.worldAmbience = { create: create, riverRuns: riverRuns, chimneysIn: chimneysIn, sunSlant: sunSlant, flicker: flicker,
    CHIMNEYS: CHIMNEYS, FIRES: FIRES, CANDLES: CANDLES, SCREENS: SCREENS };
  if (typeof module === 'object' && module.exports) module.exports = S.worldAmbience;
})(typeof window !== 'undefined' ? window : globalThis);
