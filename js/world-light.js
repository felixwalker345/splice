/*
 * Splice: light in the walkable rooms. Day fades through a gold hour and a rose dusk into
 * a soft blue night, and back through dawn. Light comes from where the art has it: the
 * bright warm pixels of window glass and lamp flames are found in each sprite, lit pools
 * fall around them, and those pixels stay bright when the rest goes dark. Indoors the
 * lamps, tanks and screens glow.
 *
 * Felix picked "A, softer" (2026-12-13): blue moonlight, stepped and dithered pools,
 * nights not too dark and lights not too contrasty.
 *
 * The time-of-day maths is pure and tested (test/world-light.test.mjs); create() needs a
 * document and draws onto the room's canvas.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.Splice = globalThis.Splice || {}).worldLight = api;
})(function () {
  'use strict';

  /* How much night it is, 0 full day to 1 deep night: dusk 17:00-20:30, dawn 05:00-07:30. */
  function nightAmount(h) {
    h = ((h % 24) + 24) % 24;
    if (h >= 7.5 && h < 17) return 0;
    if (h >= 17 && h < 20.5) return (h - 17) / 3.5;
    if (h >= 20.5 || h < 5) return 1;
    return 1 - (h - 5) / 2.5;
  }

  /* The colour the sky lays over the campus: white at noon, gold, rose, then soft blue. */
  const SKY = [[0, [255, 255, 255]], [0.25, [255, 214, 160]], [0.55, [214, 140, 150]], [0.8, [120, 128, 196]], [1, [104, 118, 190]]];
  function skyTint(n) {
    n = Math.max(0, Math.min(1, n));
    for (let i = 1; i < SKY.length; i++) {
      if (n > SKY[i][0]) continue;
      const a = SKY[i - 1], b = SKY[i], k = (n - a[0]) / (b[0] - a[0]);
      return a[1].map(function (v, j) { return Math.round(v + (b[1][j] - v) * k); });
    }
    return SKY[SKY.length - 1][1].slice();
  }

  /* How dark it gets: outdoors at most 0.62 (Felix: "too dark at night"), indoors the lamps are on. */
  function darkness(n, indoor, raining, dim) {
    let d = indoor ? 0.22 + n * 0.28 + (dim ? 0.2 : 0) : n * 0.62;
    if (raining) d += indoor ? 0.05 : 0.15;
    return Math.min(0.8, d);
  }

  /* Indoors at night the dark is a dim lamplit brown-violet, by day a faint warm shade. */
  function roomTint(n) {
    return [Math.round(200 - 110 * n), Math.round(170 - 100 * n), Math.round(170 - 50 * n)];
  }

  /* How much of the dark a light lifts, in steps (pixel art never shades smoothly). */
  function keep(v) { return v > 0.66 ? 0.4 : v > 0.42 ? 0.58 : v > 0.18 ? 0.78 : 1; }
  function glowAlpha(v) { return (v > 0.55 ? 0.34 : v > 0.3 ? 0.18 : v > 0.12 ? 0.07 : 0) * 0.45; }

  /* Is this a self-lit pixel: bright, warm and strongly coloured, like lit glass or a flame? */
  function hot(r, g, b, a) { return a > 200 && r > 205 && g > 135 && (r - b) / r > 0.45; }
  /* Is this window glass: pale and grey-blue, so it can take the night sky? */
  function glass(r, g, b, a) { return a > 200 && r > 150 && g > 160 && b > 170 && Math.max(r, g, b) - Math.min(r, g, b) < 60; }

  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const WARM = [254, 196, 90];
  // glows that are not in the art's own colours: tanks, screens, the fountain
  const COOL = { tank: [0, 153, 219], culturetank: [99, 199, 77], culturetank2: [44, 232, 245], culturetank3: [181, 80, 136],
    tv: [99, 199, 77], freezer: [44, 232, 245], scope: [44, 232, 245], fountain: [44, 232, 245], incubator: [99, 199, 77],
    bench: [44, 232, 245], shelf: [254, 231, 97] };

  /* Lamps the art paints unlit: their glass in room pixels on the sprite, [x, y, w, h]. */
  const LANTERNS = { arch: [[49.5, 99, 1.5, 2], [78, 99, 1.5, 2]] };

  /*
   * opts: { doc, scale } where scale is art pixels per room pixel.
   * draw(ctx, scene) with scene = { room, w, h, hour, raining, dim, image, atlas, items }
   * and items = [{ key, id, x, y, w, h, wall, outdoor, off }] in room pixels, one per sprite.
   */
  function create(opts) {
    const doc = opts.doc, AS = opts.scale || 1;
    const masks = {};
    let shade = null, glow = null, bakedKey = '';

    // the pixels of a sprite that pass test, as their own canvas, plus where they cluster
    function maskOf(kind, key, test, image, atlas) {
      const id = kind + ':' + key;
      if (masks[id] !== undefined) return masks[id];
      const a = atlas[key];
      if (!a || !image || !image.complete || !image.naturalWidth) return null;    // try again once loaded
      const w = Math.round(a[2] * AS), h = Math.round(a[3] * AS);
      const c = doc.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(image, a[0] * AS, a[1] * AS, w, h, 0, 0, w, h);
      let d;
      try { d = g.getImageData(0, 0, w, h); } catch (e) { return (masks[id] = false); }
      const cells = {};
      let count = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (!test(d.data[i], d.data[i + 1], d.data[i + 2], d.data[i + 3])) { d.data[i + 3] = 0; continue; }
          count++;
          const k = ((x / 14) | 0) + ',' + ((y / 14) | 0);
          const cell = cells[k] || (cells[k] = { n: 0, x: 0, y: 0 });
          cell.n++; cell.x += x; cell.y += y;
        }
      }
      if (count < 4) return (masks[id] = false);
      g.clearRect(0, 0, w, h);
      g.putImageData(d, 0, 0);
      const spots = Object.keys(cells).map(function (k) {
        const cell = cells[k];
        return { n: cell.n, x: cell.x / cell.n / AS, y: cell.y / cell.n / AS };
      }).filter(function (p) { return p.n >= 3; });
      return (masks[id] = { canvas: c, spots: spots });
    }

    // what glows here: found warm pixels outdoors, lamps and coloured glows indoors
    function glowsAt(scene, n) {
      const out = [], indoor = !scene.room.outdoor;
      for (const it of scene.items) {
        if (it.off) continue;
        const lamp = /lamp/.test(it.key);
        if (!indoor || lamp) {
          const m = maskOf('hot', it.key, hot, scene.image, scene.atlas);
          if (m) for (const p of m.spots) out.push({ x: it.x + p.x, y: it.y + p.y + (it.wall ? 0 : 6), r: 16 + Math.sqrt(p.n) * 2.2, c: WARM });
        }
        const cool = COOL[it.key] || COOL[it.id];
        if (cool) out.push({ x: it.x + it.w / 2, y: it.y + it.h * 0.45, r: 30, c: cool, cool: true });
        for (const g of LANTERNS[it.key] || []) out.push({ x: it.x + g[0] + g[2] / 2, y: it.y + g[1] + 8, r: 34, c: WARM });
        if (it.key === 'lamppost') out.push({ x: it.x + it.w / 2, y: it.y + 4, r: 56, c: WARM });
        else if (indoor && lamp) out.push({ x: it.x + it.w / 2, y: it.y + 8, r: 80, c: WARM });
        if (indoor && /window/.test(it.key)) {
          out.push({ x: it.x + it.w / 2, y: it.y + it.h + 14, r: 52, c: n > 0.5 ? [110, 140, 230] : [255, 236, 190], cool: true });
        }
      }
      for (const L of scene.room.lamps || []) out.push({ x: L[0], y: L[1], r: 64, c: WARM, cool: true });
      return out;
    }

    // the dark and the coloured light, worked out once per room and per step of the evening
    function bake(scene, n, L) {
      const indoor = !scene.room.outdoor;
      const where = L.reduce(function (sum, l) { return sum + l.x * 7 + l.y * 13 + l.r; }, 0);   // moved or switched lamps
      const key = scene.room.id + ':' + Math.round(n * 20) + ':' + Math.round(where) + ':' + scene.raining + ':' + scene.w;
      if (key === bakedKey) return;
      bakedKey = key;
      const LW = Math.round(scene.w * AS), LH = Math.round(scene.h * AS);
      if (!shade) { shade = doc.createElement('canvas'); glow = doc.createElement('canvas'); }
      shade.width = glow.width = LW; shade.height = glow.height = LH;
      const tint = indoor ? roomTint(n) : skyTint(n);
      const dark = darkness(n, indoor, scene.raining, scene.dim);
      const on = indoor ? 1 : Math.max(0.15, Math.min(1, (n - 0.15) / 0.5));   // street lamps come on through dusk
      // strongest light and nearest colour per art pixel, only inside each light's reach
      const lit = new Float32Array(LW * LH), ca = new Float32Array(LW * LH), col = new Int16Array(LW * LH).fill(-1);
      L.forEach(function (l, li) {
        const x0 = Math.max(0, Math.floor((l.x - l.r) * AS)), x1 = Math.min(LW, Math.ceil((l.x + l.r) * AS));
        const y0 = Math.max(0, Math.floor((l.y - l.r) * AS)), y1 = Math.min(LH, Math.ceil((l.y + l.r) * AS));
        for (let ay = y0; ay < y1; ay++) {
          for (let ax = x0; ax < x1; ax++) {
            // pools are flattened a little, as light lying on the ground
            const dist = Math.hypot(ax / AS - l.x, (ay / AS - l.y) * 1.35) / l.r;
            if (dist >= 1) continue;
            const v = 1 - dist, i = ay * LW + ax;
            lit[i] = Math.max(lit[i], v * (l.cool ? 0.6 : 1) * on);
            const w = v * (l.cool ? 0.7 : 1);
            if (w > ca[i]) { ca[i] = w; col[i] = li; }
          }
        }
      });
      const sctx = shade.getContext('2d'), gctx = glow.getContext('2d');
      const sd = sctx.createImageData(LW, LH), gd = gctx.createImageData(LW, LH);
      const glowDim = Math.min(1, dark * 1.4);
      for (let ay = 0; ay < LH; ay++) {
        for (let ax = 0; ax < LW; ax++) {
          const i = ay * LW + ax, p = i * 4;
          const t = (BAYER4[(ay & 3) * 4 + (ax & 3)] + 0.5) / 16 * 0.1 - 0.05;
          sd.data[p] = tint[0]; sd.data[p + 1] = tint[1]; sd.data[p + 2] = tint[2];
          sd.data[p + 3] = Math.round(dark * keep(lit[i] + t) * 255);
          if (col[i] < 0) continue;
          const c = L[col[i]].c;
          gd.data[p] = c[0]; gd.data[p + 1] = c[1]; gd.data[p + 2] = c[2];
          gd.data[p + 3] = Math.round(glowAlpha(ca[i] * on + t) * glowDim * 255);
        }
      }
      sctx.putImageData(sd, 0, 0);
      gctx.putImageData(gd, 0, 0);
    }

    function draw(ctx, scene) {
      const n = nightAmount(scene.hour), indoor = !scene.room.outdoor;
      const L = glowsAt(scene, n);
      bake(scene, n, L);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(shade, 0, 0, scene.w, scene.h);
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(glow, 0, 0, scene.w, scene.h);
      ctx.globalCompositeOperation = 'source-over';
      // lit glass and flames stay bright over the dark; indoor windows take the night sky
      const shine = Math.max(0, Math.min(1, (n - 0.1) / 0.4));
      for (const it of scene.items) {
        if (shine > 0 && !it.off && (!indoor || /lamp/.test(it.key))) {
          const m = maskOf('hot', it.key, hot, scene.image, scene.atlas);
          if (m) { ctx.globalAlpha = shine * 0.6; ctx.drawImage(m.canvas, it.x, it.y, it.w, it.h); }
        }
        if (shine > 0 && !it.off && LANTERNS[it.key]) {
          ctx.globalAlpha = shine;
          ctx.fillStyle = '#fec45a';
          for (const g of LANTERNS[it.key]) ctx.fillRect(it.x + g[0], it.y + g[1], g[2], g[3]);
        }
        if (indoor && n > 0 && /window/.test(it.key)) {
          const m = maskOf('glass', it.key, glass, scene.image, scene.atlas);
          if (m) {
            if (!m.night) {                       // the glass shape, filled with night blue
              m.night = doc.createElement('canvas');
              m.night.width = m.canvas.width; m.night.height = m.canvas.height;
              const g = m.night.getContext('2d');
              g.drawImage(m.canvas, 0, 0);
              g.globalCompositeOperation = 'source-in';
              g.fillStyle = '#3a4a8c';
              g.fillRect(0, 0, m.night.width, m.night.height);
            }
            ctx.globalAlpha = n * 0.75;
            ctx.globalCompositeOperation = 'multiply';
            ctx.drawImage(m.night, it.x, it.y, it.w, it.h);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
      }
      ctx.restore();
      return shine;
    }

    return { draw: draw };
  }

  return { LANTERNS: LANTERNS, nightAmount: nightAmount, skyTint: skyTint, darkness: darkness, roomTint: roomTint, keep: keep, hot: hot, glass: glass, create: create };
});
