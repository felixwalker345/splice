/*
 * Splice: drawing the creatures and the petri dish.
 *
 * The model of both lives in js/creature.js and is pure. This file only draws it, on
 * small canvases scaled up with image-rendering: pixelated, so every art pixel is a
 * crisp square. Colours are read from the palette custom properties on :root at draw
 * time, so the page's palette stays the single source of truth. Shading is done with
 * a 4 by 4 Bayer dither rather than gradients or blur.
 *
 * It listens for the 'splice:run' event that js/app.js fires after every run, and
 * otherwise stays out of the way. Two things are offered to the rest of the game:
 *
 *   Splice.creatureView.drawPortrait(canvas, creature, timeMs)
 *       draws one frame of a creature from Splice.creature.describe, for thumbnails
 *   Splice.creatureView.mountDish(container, { construct, chemicals })
 *       puts a working petri dish in any element, and returns { reset, destroy }
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const model = ns.creature;
  const INDUCERS = ns.parts.INDUCERS;

  /* Simulated minutes that pass on the dish for every real second. */
  const DISH_SPEED = 20;
  const PORTRAIT = { w: 360, h: 186 };
  /* Shown one canvas pixel to one CSS pixel (css/bench-kit.css), never stretched. */
  const DISH_PX = { w: 330, h: 260, r: 120 };

  /* ------------------------------------------------------------ palette */

  const FALLBACK = {
    ink: '#181425', panel: '#262b44', slate: '#3a4466', paper: '#c0cbdc',
    gold: '#feae34', cyan: '#2ce8f5', green: '#63c74d', coral: '#f6757a',
    lemon: '#fee761',
    /* the glow colours, which the colour-safe setting swaps */
    'reporter-green': '#63c74d', 'reporter-red': '#f6757a',
    'reporter-yellow': '#fee761', 'reporter-cyan': '#2ce8f5',
    'reporter-blue': '#0099db',
  };

  function readPalette() {
    const out = Object.assign({}, FALLBACK);
    if (!globalThis.getComputedStyle || !globalThis.document) return out;
    const style = globalThis.getComputedStyle(document.documentElement);
    for (const key of Object.keys(FALLBACK)) {
      const v = style.getPropertyValue('--' + key).trim();
      if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v.toLowerCase();
    }
    return out;
  }

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* Mix two palette colours, the canvas twin of color-mix in the stylesheet. */
  function mix(a, b, t) {
    const p = rgb(a);
    const q = rgb(b);
    const k = Math.max(0, Math.min(1, t));
    const c = p.map(function (v, i) { return Math.round(v + (q[i] - v) * k); });
    return '#' + c.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }

  function glowColour(pal, colour) {
    if (colour === 'green') return pal['reporter-green'];
    if (colour === 'red') return pal['reporter-red'];
    if (colour === 'yellow') return pal['reporter-yellow'];
    if (colour === 'cyan') return pal['reporter-cyan'];
    if (colour === 'blue') return pal['reporter-blue'];
    if (colour === 'amber') return pal.gold;
    return pal.slate;
  }

  function chemicalColour(pal, chemical) {
    if (chemical === 'IPTG') return pal.cyan;
    if (chemical === 'aTc') return pal.coral;
    return pal.gold;
  }

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function bayer(x, y) {
    if (ns.pixel && typeof ns.pixel.bayer === 'function') {
      const v = ns.pixel.bayer(x, y);
      if (typeof v === 'number') return v;
    }
    return (BAYER[((y & 3) << 2) | (x & 3)] + 0.5) / 16;
  }

  function reducedMotion() {
    return (
      globalThis.matchMedia &&
      globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvas(w, h, className, label) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = className;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    return canvas;
  }

  /* ---------------------------------------------------------- the creature */

  /* Signed distance, in pixels, from a point to a capsule centred on cx, cy. */
  function capsuleDistance(x, y, cx, cy, half, radius) {
    const dx = Math.max(0, Math.abs(x - cx) - (half - radius));
    const dy = y - cy;
    return Math.sqrt(dx * dx + dy * dy) - radius;
  }

  /* The creature swims in a drop of water under a cover slip: the slide itself is the
     canvas's painted backdrop (assets/bench/slide.png), so only the water is drawn. */
  function drawWater(ctx, w, h, pal, t, swim, seed) {
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = 0.5;
    /* Motes in the water drift past faster the better it swims. */
    const random = rng(seed ^ 0x9e3779b9);
    const speed = 0.004 + 0.03 * swim;
    ctx.fillStyle = mix(pal.ink, pal.paper, 0.18);
    for (let i = 0; i < 22; i++) {
      const x0 = random() * w;
      const y = Math.floor(random() * h);
      const depth = 0.4 + random() * 0.6;
      const x = Math.floor((((x0 - t * speed * depth) % w) + w) % w);
      ctx.fillRect(x, y, depth > 0.8 ? 2 : 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  /*
   * One creature: the same pixel E. coli as the cell under the scope
   * (assets/bench/cell-body.png and cell-flagella.png, SpriteCook 437e3127), tinted
   * with the colour it glows, with a soft halo, dark freckles for the blocker it makes,
   * and flagella that beat faster the better it swims. No face: it is a cell.
   */
  /* The sprite is 109 by 56 art pixels, drawn three canvas pixels to one (the UI pixel,
     js/pixel-scale.js), so these sizes are in canvas pixels. */
  const CELL_ART = { w: 327, h: 168, px: 3, body: { x: 21, y: 33, w: 228, h: 102 } };
  const cellArt = { body: null, tails: null, ready: false, waiting: [] };
  function loadCellArt() {
    if (cellArt.body || !globalThis.Image) return;
    let left = 2;
    const done = function () {
      if (--left > 0) return;
      cellArt.ready = true;
      const again = cellArt.waiting.splice(0);
      for (const call of again) drawPortrait.apply(null, call);
    };
    cellArt.body = new globalThis.Image();
    cellArt.tails = new globalThis.Image();
    cellArt.body.onload = done;
    cellArt.tails.onload = done;
    cellArt.body.src = 'assets/bench/cell-body.png';
    if (ns.cellPaint) { left++; ns.cellPaint.load(done); }
    cellArt.tails.src = 'assets/bench/cell-flagella.png';
  }

  /* The body recoloured once per look: multiplied by the glow colour (in bands for a
     mixed creature), a dark silhouette for a gap in the bestiary. */
  const tinted = new Map();
  function tintedBody(tints, amount, ghost, pal) {
    const key = tints.join() + '|' + amount.toFixed(2) + '|' + ghost;
    let hit = tinted.get(key);
    if (hit) return hit;
    const doc = globalThis.document;
    hit = doc.createElement('canvas');
    const aw = cellArt.body.naturalWidth, ah = cellArt.body.naturalHeight;
    hit.width = aw;
    hit.height = ah;
    const g = hit.getContext('2d');
    g.drawImage(cellArt.body, 0, 0);
    const img = g.getImageData(0, 0, aw, ah);
    const d = img.data;
    const cols = tints.map(rgb);
    const shade = rgb(mix(pal.ink, pal.slate, 0.55));
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      if (ghost) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 765;
        d[i] = shade[0] * (0.6 + 0.5 * l); d[i + 1] = shade[1] * (0.6 + 0.5 * l); d[i + 2] = shade[2] * (0.6 + 0.5 * l);
        continue;
      }
      if (amount <= 0) continue;
      const x = ((i >> 2) % aw) * CELL_ART.px;
      const c = cols[Math.floor((x - CELL_ART.body.x) / 24 + 64) % cols.length];
      for (let k = 0; k < 3; k++) {
        const m = d[i + k] * (0.25 + 0.95 * c[k] / 255);
        d[i + k] = d[i + k] + (m - d[i + k]) * amount;
      }
    }
    g.putImageData(img, 0, 0);
    tinted.set(key, hit);
    return hit;
  }

  function drawCreature(ctx, c, cx, cy, t, pal, still, extra) {
    const ghost = !!(extra && extra.ghost);
    const glow = ghost ? 0 : (c.glow || 0);
    const tints = c.colour === 'mixed' && c.colours && c.colours.length > 1
      ? c.colours.map(function (k) { return glowColour(pal, k); })
      : [glowColour(pal, c.colour)];
    const amount = c.colour === 'none' ? 0 : Math.min(1, 0.45 + 0.6 * glow);
    const swim = c.swim || 0;
    const bob = still ? 0 : Math.round(Math.sin(t / 420) * (1 + 3 * swim));
    const pulse = still ? 1 : 0.85 + 0.15 * Math.sin(t / 650);
    const beat = still ? 0 : Math.sin(t * (0.004 + 0.012 * swim));
    /* The sprite's middle of body sits on (cx, cy). */
    const mx = CELL_ART.body.x + CELL_ART.body.w / 2;
    const my = CELL_ART.body.y + CELL_ART.body.h / 2;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    /* On the three-pixel grid, never scaled: every art pixel stays one size. */
    ctx.translate(Math.round(cx / 3) * 3, Math.round((cy + bob) / 3) * 3);
    ctx.translate(-mx, -my);

    /* Flagella first, beating: a squash and a skew, like the scope's cell. */
    ctx.save();
    ctx.translate(mx, my);
    ctx.transform(1 + beat * 0.03, 0, beat * 0.05, 1 - beat * 0.04, 0, 0);
    ctx.translate(-mx, -my);
    ctx.globalAlpha = ghost ? 0.35 : 1;
    ctx.drawImage(cellArt.tails, 0, 0, CELL_ART.w, CELL_ART.h);
    ctx.restore();

    /* The body, with its glow thrown round it as a soft halo. */
    if (glow > 0.05) {
      ctx.shadowColor = tints[0];
      ctx.shadowBlur = 6 + 22 * glow * pulse;
    }
    if (ghost) ctx.drawImage(tintedBody(tints, 0, true, pal), 0, 0, CELL_ART.w, CELL_ART.h);
    else {
      /* The grey body, then the same body painted in its glow colour over it, in
         bands for a mixed creature: a blue cell is blue all through. */
      ctx.drawImage(cellArt.body, 0, 0, CELL_ART.w, CELL_ART.h);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      const paint = ns.cellPaint;
      if (paint && amount > 0) {
        ctx.globalAlpha = amount;
        if (tints.length === 1) ctx.drawImage(paint.tinted(tints[0]), 0, 0, CELL_ART.w, CELL_ART.h);
        else {
          const band = 24;
          const bb = CELL_ART.body;
          for (let x = bb.x, k = 0; x < bb.x + bb.w; x += band, k++) {
            const a = CELL_ART.px;
            ctx.drawImage(paint.tinted(tints[k % tints.length]), x / a, 0, band / a, CELL_ART.h / a, x, 0, band, CELL_ART.h);
          }
        }
        ctx.globalAlpha = 1;
      }
    }
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    const b = CELL_ART.body;
    if (ghost) {
      /* A gap in the bestiary is a dark cell with a question mark, and nothing else. */
      ctx.fillStyle = mix(pal.ink, pal.paper, 0.45);
      const qx = mx - 6;
      const qy = my - 15;
      for (const r of [[0, 0, 3], [-1, 1, 1], [2, 1, 1], [1, 2, 1], [1, 3, 1], [1, 5, 1]]) {
        ctx.fillRect(qx + r[0] * 3, qy + r[1] * 3, r[2] * 3, 3);
      }
      ctx.restore();
      return;
    }

    /* Freckles, placed by the construct's seed so they stay put, inside the wall. */
    const random = rng(Math.imul((c.seed || 1) ^ 0x5bd1e995, 0x27d4eb2d));
    for (let i = 0; i < 4; i++) random();
    ctx.fillStyle = mix(pal.ink, tints[0], c.colour === 'none' ? 0.1 : 0.25);
    const spots = [];
    for (let i = 0, tries = 0; i < (c.freckles || 0) && tries < 80; tries++) {
      const fx = Math.round(b.x + 34 + random() * (b.w - 68));
      const fy = Math.round(b.y + 28 + random() * (b.h - 56));
      if (spots.some(function (s) { return Math.abs(s[0] - fx) < 14 && Math.abs(s[1] - fy) < 10; })) continue;
      spots.push([fx, fy]);
      ctx.fillRect(fx, fy, 6, 3);
      ctx.fillRect(fx + (random() < 0.5 ? 0 : 3), fy + 3, 3, 3);
      i++;
    }

    /* A hat, if one is worn, sat on top near the front (the cell swims to the left).
       Hats are drawn in chunky art pixels, three of the cell's to one of theirs. */
    const hat = extra && extra.hat ? HATS[extra.hat] : null;
    if (hat) {
      ctx.scale(3, 3);
      hat.draw(ctx, { x: Math.round((b.x + b.w * 0.3) / 3), y: Math.round((b.y + 4) / 3) }, pal);
    }
    ctx.restore();
  }

  /* ---------------------------------------------------------------- hats

   Hats are a hook for the rest of the game, such as lab ranks. Each one draws itself
   in art pixels above an anchor: x is the middle of the head, y the top of the body.
   Register more with registerHat(id, { name, draw(ctx, anchor, palette) }), and put
   one on with setHat(id). setHat(null) takes it off. The choice is remembered.
  */
  const HATS = Object.create(null);
  const HAT_KEY = 'splice.hat.v1';

  function rows(ctx, a, colour, list) {
    ctx.fillStyle = colour;
    for (const r of list) ctx.fillRect(a.x + r[0], a.y + r[1], r[2], r[3] || 1);
  }

  function registerHat(id, spec) {
    HATS[id] = { id: id, name: spec.name || id, draw: spec.draw };
    return HATS[id];
  }

  registerHat('beanie', {
    name: 'Beanie',
    draw: function (ctx, a, pal) {
      rows(ctx, a, pal.coral, [[-4, -5, 8], [-5, -4, 10], [-5, -3, 10]]);
      rows(ctx, a, pal.gold, [[-5, -2, 10]]);
      rows(ctx, a, pal.paper, [[-1, -7, 2, 2]]);
    },
  });
  registerHat('top-hat', {
    name: 'Top hat',
    draw: function (ctx, a, pal) {
      const crown = mix(pal.ink, pal.slate, 0.6);
      rows(ctx, a, pal.paper, [[-5, -10, 10], [-8, -2, 16]]);
      rows(ctx, a, crown, [[-4, -9, 8, 7]]);
      rows(ctx, a, pal.coral, [[-4, -4, 8]]);
      rows(ctx, a, pal.slate, [[-3, -8, 1, 3]]);
      rows(ctx, a, pal.ink, [[-7, -1, 14]]);
    },
  });
  registerHat('mortarboard', {
    name: 'Mortarboard',
    draw: function (ctx, a, pal) {
      const cap = mix(pal.ink, pal.slate, 0.6);
      rows(ctx, a, cap, [[-4, -3, 8, 3]]);
      rows(ctx, a, pal.paper, [[-6, -7, 12]]);
      rows(ctx, a, pal.slate, [[-8, -6, 16], [-6, -4, 12]]);
      rows(ctx, a, cap, [[-9, -5, 18]]);
      rows(ctx, a, pal.gold, [[0, -6, 1], [1, -5, 7], [8, -5, 1, 5], [7, 0, 3]]);
    },
  });

  /* The rank hats from Professor up (js/ranks.js); Postdoc's goggles are drawn by the shop. */
  registerHat('laurel', {
    name: 'Laurel',
    draw: function (ctx, a, pal) {
      /* Gilded leaves, so it reads on a green cell as well as any other. */
      rows(ctx, a, pal.gold, [[-6, -3, 2], [4, -3, 2], [-5, -4, 2], [3, -4, 2], [-3, -5, 2], [1, -5, 2]]);
      rows(ctx, a, mix(pal.gold, pal.ink, 0.35), [[-6, -2, 1], [5, -2, 1], [-1, -5, 2]]);
      rows(ctx, a, pal.lemon, [[-5, -4, 1], [-3, -5, 1], [1, -5, 1]]);
    },
  });
  registerHat('hard-hat', {
    name: 'Hard hat',
    draw: function (ctx, a, pal) {
      rows(ctx, a, pal.gold, [[-4, -7, 8], [-5, -6, 10, 3]]);
      rows(ctx, a, pal.lemon, [[-3, -7, 3], [-1, -6, 2, 3]]);
      rows(ctx, a, mix(pal.gold, pal.ink, 0.3), [[-7, -3, 14]]);
    },
  });
  registerHat('tam', {
    name: 'Velvet tam',
    draw: function (ctx, a, pal) {
      const velvet = mix(pal.coral, pal.ink, 0.45);
      rows(ctx, a, velvet, [[-6, -6, 12], [-7, -5, 14, 2], [-5, -3, 10]]);
      rows(ctx, a, mix(velvet, pal.paper, 0.25), [[-5, -6, 4]]);
      rows(ctx, a, pal.gold, [[0, -7, 1], [1, -6, 1], [6, -5, 1, 3], [5, -2, 3]]);
    },
  });

  registerHat('chain', {
    name: 'Chain of office',
    draw: function (ctx, a, pal) {
      /* Links over the shoulders and a seal hanging at the front. */
      rows(ctx, a, pal.gold, [[-6, -1, 2], [4, -1, 2], [-5, 0, 2], [3, 0, 2], [-3, 1, 2], [1, 1, 2]]);
      rows(ctx, a, mix(pal.gold, pal.ink, 0.35), [[-1, 2, 2], [-1, 3, 2]]);
      rows(ctx, a, pal.lemon, [[-5, 0, 1], [0, 2, 1]]);
    },
  });

  function storage() {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  let currentHat = (function () {
    const store = storage();
    const saved = store ? store.getItem(HAT_KEY) : null;
    return saved && HATS[saved] ? saved : null;
  })();

  function setHat(id) {
    currentHat = id && HATS[id] ? id : null;
    const store = storage();
    if (store) {
      try {
        if (currentHat) store.setItem(HAT_KEY, currentHat);
        else store.removeItem(HAT_KEY);
      } catch (e) { /* private mode: the hat lasts until reload */ }
    }
    document.dispatchEvent(new CustomEvent('splice:hat', { detail: { hat: currentHat } }));
    return currentHat;
  }

  function hats() {
    return Object.keys(HATS).map(function (id) { return { id: id, name: HATS[id].name }; });
  }

  function drawPortrait(canvas, creature, timeMs, options) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const pal = (options && options.palette) || readPalette();
    const still = !!(options && options.still);
    const t = timeMs || 0;
    ctx.save();
    ctx.scale(3, 3);
    drawWater(ctx, w / 3, h / 3, pal, still ? 0 : t, creature ? creature.swim : 0, creature ? creature.seed : 7);
    ctx.restore();
    if (!creature) return;
    loadCellArt();
    if (!cellArt.ready) {
      cellArt.waiting = cellArt.waiting.filter(function (call) { return call[0] !== canvas; });
      cellArt.waiting.push([canvas, creature, timeMs, options]);
      return;
    }
    /* Swimmers drift forwards and back a little across the frame. */
    const sway = still ? 0 : Math.round(Math.sin(t / 1900) * 18 * creature.swim);
    const hat = options && options.hat !== undefined ? options.hat : currentHat;
    const ghost = !!(options && options.ghost);
    drawCreature(ctx, creature, Math.round(w / 2) - 14 + sway, Math.round(h / 2) + (hat && !ghost ? 8 : 0),
      t, pal, still, { hat: ghost ? null : hat, ghost: ghost });
  }

  /* ------------------------------------------------------------- the dish */

  /*
   * The colony is drawn as pixel art, like the cell under the scope: a domed lawn of
   * cells with a dark outline, lit from the top left, and on it each cell as a tiny
   * outlined rod. Lit cells tint their patch of lawn and throw a dithered halo onto
   * the agar. Everything is written into one ImageData, so 200 cells stay cheap.
   */
  const LAWN_R = 4.6; /*  px of lawn around each cell */
  const HALO_R = 11; /*    px a glowing cell lights the agar to */
  const CREAM = '#d8cf9c'; /* an unlit colony, the colour of a real E. coli colony */
  const OUTLINE = '#1e2a26';
  const ROD_SHAPES = [0, 1, 2, 3].map(function (k) {
    /* A rod about 6 by 3 art pixels, in four directions, edged with outline pixels. */
    const a = k * Math.PI / 4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const out = [];
    for (let y = -4; y <= 4; y++) {
      for (let x = -4; x <= 4; x++) {
        const u = x * ca + y * sa;
        const v = -x * sa + y * ca;
        const d = capsuleDistance(u, v, 0, 0, 2.7, 1.25);
        if (d > 0.95) continue;
        const kind = d > 0 ? 0 : (v < -0.3 && u < 0.9 ? 2 : (v > 0.6 ? 3 : 1));
        out.push([x, y, kind]);
      }
    }
    return out;
  });
  const dishSeen = new WeakMap();

  function drawDish(ctx, colony, pal, t, still) {
    const w = DISH_PX.w;
    const h = DISH_PX.h;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const scale = DISH_PX.r / model.DISH.radius;
    const R2 = DISH_PX.r * DISH_PX.r;

    /* The dish and its agar are the canvas's painted backdrop (assets/bench/dish.png);
       only the drops and the colony growing on it are drawn. */
    const img = ctx.createImageData(w, h);
    const px = img.data;
    const put = function (x, y, c, alpha) {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = alpha === undefined ? 255 : alpha;
    };
    const inDish = function (x, y) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      return dx * dx + dy * dy <= R2;
    };

    /* Chemical drops: a dithered stain in 2 px blocks that widens and fades. */
    for (const drop of colony.drops) {
      const age = colony.time - drop.time;
      const s2 = model.DISH.dropWidth * model.DISH.dropWidth + 2 * model.DISH.diffusion * age;
      const sigma = Math.sqrt(s2) * scale;
      const strength = (model.DISH.dropWidth * model.DISH.dropWidth) / s2;
      if (strength < 0.03) continue;
      const colour = rgb(chemicalColour(pal, drop.chemical));
      const dx0 = cx + drop.x * scale;
      const dy0 = cy + drop.y * scale;
      const reach = Math.ceil(sigma * 2);
      for (let y = Math.floor((dy0 - reach) / 2) * 2; y <= dy0 + reach; y += 2) {
        for (let x = Math.floor((dx0 - reach) / 2) * 2; x <= dx0 + reach; x += 2) {
          if (!inDish(x, y)) continue;
          const d2 = (x + 1 - dx0) * (x + 1 - dx0) + (y + 1 - dy0) * (y + 1 - dy0);
          const c = strength * Math.exp(-d2 / (2 * sigma * sigma)) * 0.6;
          if (bayer(x >> 1, y >> 1) < c) {
            put(x, y, colour, 170); put(x + 1, y, colour, 170);
            put(x, y + 1, colour, 170); put(x + 1, y + 1, colour, 170);
          }
        }
      }
    }

    const cells = colony.cells;
    if (cells.length) {
      /* Each cell's look: body, lawn, light, shadow and outline colours, and its glow. */
      const swim = model.swimOf(colony.load);
      const looks = new Map();
      const lookOf = function (cell) {
        const look = model.colourOf(cell.levels);
        const tintHex = look.colour === 'mixed'
          ? glowColour(pal, look.colours[cell.id % look.colours.length])
          : glowColour(pal, look.colour);
        const glow = look.colour === 'none' ? 0 : Math.round(look.glow * 8) / 8;
        const key = tintHex + glow;
        let hit = looks.get(key);
        if (!hit) {
          const body = glow > 0 ? mix(CREAM, tintHex, 0.35 + 0.65 * glow) : CREAM;
          const lawn = mix(body, OUTLINE, 0.28);
          hit = {
            glow: glow,
            tint: rgb(tintHex),
            body: rgb(body),
            light: rgb(mix(body, '#ffffff', 0.55)),
            dark: rgb(mix(body, OUTLINE, 0.45)),
            lawn: rgb(lawn),
            lawnLight: rgb(mix(lawn, '#ffffff', 0.3)),
            lawnShade: rgb(mix(lawn, OUTLINE, 0.35)),
            edge: rgb(mix(OUTLINE, tintHex, glow * 0.35)),
          };
          looks.set(key, hit);
        }
        return hit;
      };

      /* Stamp the lawn (owner per pixel) and the halo strength. */
      const owner = new Int16Array(w * h).fill(-1);
      const halo = new Float32Array(w * h);
      const haloOwner = new Int16Array(w * h).fill(-1);
      const spots = cells.map(function (cell, i) {
        const look = lookOf(cell);
        const flicker = still ? 1 : 0.88 + 0.12 * Math.sin(t / 260 + cell.phase);
        const jiggle = still ? 0 : Math.sin(t / 500 + cell.phase) * 0.8 * swim;
        const x = cx + cell.x * scale + jiggle;
        const y = cy + cell.y * scale;
        const reach = look.glow > 0.3 ? HALO_R : LAWN_R;
        for (let yy = Math.floor(y - reach); yy <= y + reach; yy++) {
          for (let xx = Math.floor(x - reach); xx <= x + reach; xx++) {
            if (xx < 0 || yy < 0 || xx >= w || yy >= h || !inDish(xx, yy)) continue;
            const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y);
            const j = yy * w + xx;
            if (d <= LAWN_R) owner[j] = i;
            else if (look.glow > 0.3 && d <= HALO_R) {
              const g = (look.glow - 0.3) * flicker * (1 - (d - LAWN_R) / (HALO_R - LAWN_R + 1));
              if (g > halo[j]) { halo[j] = g; haloOwner[j] = i; }
            }
          }
        }
        return { x: x, y: y, look: look, cell: cell };
      });

      /* The halo first, on the agar around the lawn. */
      for (let j = 0; j < w * h; j++) {
        if (owner[j] >= 0 || halo[j] <= 0) continue;
        const x = j % w;
        const y = (j / w) | 0;
        if (bayer(x >> 1, y >> 1) < halo[j] * 1.6) put(x, y, spots[haloOwner[j]].look.tint, 200);
      }
      /* The lawn: outline where it meets the agar, lit top left, shaded bottom right. */
      const filled = function (x, y) { return x >= 0 && y >= 0 && x < w && y < h && owner[y * w + x] >= 0; };
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = owner[y * w + x];
          if (o < 0) continue;
          const look = spots[o].look;
          let c = look.lawn;
          if (!filled(x - 1, y) || !filled(x + 1, y) || !filled(x, y - 1) || !filled(x, y + 1)) c = look.edge;
          else if (!filled(x - 2, y - 2) || !filled(x - 1, y - 2)) c = look.lawnLight;
          else if (!filled(x + 2, y + 2) || !filled(x + 1, y + 2)) c = look.lawnShade;
          put(x, y, c);
        }
      }
      /* The cells on top, each a tiny outlined rod; a new one flashes as it splits off. */
      for (const s of spots) {
        let born = dishSeen.get(s.cell);
        if (born === undefined) { born = t; dishSeen.set(s.cell, born); }
        const fresh = !still && t - born < 300;
        const shape = ROD_SHAPES[((Math.round(s.cell.angle / (Math.PI / 4)) % 4) + 4) % 4];
        const x0 = Math.round(s.x);
        const y0 = Math.round(s.y);
        for (const p of shape) {
          const c = p[2] === 0 ? (fresh ? s.look.body : s.look.edge)
            : p[2] === 2 || fresh ? s.look.light
              : p[2] === 3 ? s.look.dark : s.look.body;
          put(x0 + p[0], y0 + p[1], c);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /*
   * A working petri dish in any container. Click or tap the dish to drip the chosen
   * chemical there. Returns { reset(options), destroy() }.
   */
  function mountDish(container, options) {
    const root = document.createElement('div');
    root.className = 'dish';
    const canvas = makeCanvas(DISH_PX.w, DISH_PX.h, 'dish-canvas',
      'A petri dish growing a colony of your cells.');
    canvas.tabIndex = 0;
    const side = document.createElement('div');
    side.className = 'dish-side';
    const stats = document.createElement('p');
    stats.className = 'dish-stats';
    stats.setAttribute('aria-live', 'polite');
    const hint = document.createElement('p');
    hint.className = 'dish-hint';
    const chems = document.createElement('div');
    chems.className = 'dish-chems';
    chems.setAttribute('role', 'group');
    chems.setAttribute('aria-label', 'Chemical to drip');
    const fresh = document.createElement('button');
    fresh.type = 'button';
    fresh.className = 'btn btn-quiet';
    fresh.textContent = 'Fresh dish';
    side.append(stats, hint, chems, fresh);
    root.append(canvas, side);
    container.appendChild(root);

    let colony = null;
    let construct = [];
    let bath = {};
    let chosen = null;
    let raf = null;
    let last = 0;
    let lastStats = 0;
    let visible = true;
    const pal = { current: readPalette() };

    function updateStats() {
      if (!colony) {
        stats.textContent = 'Run a circuit to seed the dish.';
        return;
      }
      const lit = model.litCount(colony);
      stats.textContent =
        colony.cells.length + ' cell' + (colony.cells.length === 1 ? '' : 's') + ', ' +
        lit + ' lit, ' + Math.floor(colony.time) + ' minutes in.';
    }

    function renderChems() {
      chems.textContent = '';
      const list = model.chemicalsFor(construct);
      if (!list.includes(chosen)) chosen = list[0] || null;
      if (!colony) {
        hint.textContent = 'One cell goes in the middle and divides every half hour or so.';
      } else if (!list.length) {
        hint.textContent = 'This circuit has no switch, so chemicals do nothing to it. Watch it grow.';
      } else {
        hint.textContent = 'Click the dish to drip ' + INDUCERS[chosen].plain +
          ' on it, and watch the switch flip as it spreads.';
      }
      for (const id of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'seg' + (id === chosen ? ' is-on' : '');
        b.setAttribute('aria-pressed', String(id === chosen));
        b.textContent = INDUCERS[id].plain;
        b.addEventListener('click', function () {
          chosen = id;
          renderChems();
        });
        chems.appendChild(b);
      }
    }

    function draw(now) {
      if (!colony) {
        const ctx = canvas.getContext('2d');
        if (ctx) drawDish(ctx, { cells: [], drops: [], time: 0, load: 0 }, pal.current, 0, true);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (ctx) drawDish(ctx, colony, pal.current, now, reducedMotion());
    }

    function tick(now) {
      raf = null;
      if (!visible || !colony) return;
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;
      model.stepColony(colony, dt * DISH_SPEED);
      draw(now);
      if (now - lastStats > 250) {
        updateStats();
        lastStats = now;
        document.dispatchEvent(new CustomEvent('splice:dish', {
          detail: { cells: colony.cells.length, lit: model.litCount(colony), minutes: colony.time },
        }));
      }
      raf = globalThis.requestAnimationFrame(tick);
    }

    function start() {
      if (raf !== null || !colony) return;
      if (reducedMotion()) {
        draw(0);
        updateStats();
        return;
      }
      last = globalThis.performance.now();
      raf = globalThis.requestAnimationFrame(tick);
    }

    function stop() {
      if (raf !== null) globalThis.cancelAnimationFrame(raf);
      raf = null;
    }

    /* With reduced motion the dish jumps straight to the end of the run. */
    function settle(minutes) {
      for (let m = 0; m < minutes; m += 4) model.stepColony(colony, 4);
    }

    function reset(opts) {
      const o = opts || {};
      if (o.construct) construct = o.construct.slice();
      if (o.chemicals) bath = Object.assign({}, o.chemicals);
      pal.current = readPalette();
      stop();
      colony = construct.length ? model.createColony(construct, { chemicals: bath }) : null;
      if (colony && reducedMotion()) settle(240);
      renderChems();
      updateStats();
      draw(0);
      if (visible) start();
    }

    function dripAt(event) {
      if (!colony || !chosen) return;
      const box = canvas.getBoundingClientRect();
      const px = ((event.clientX - box.left) / box.width) * DISH_PX.w;
      const py = ((event.clientY - box.top) / box.height) * DISH_PX.h;
      const scale = DISH_PX.r / model.DISH.radius;
      const x = (px - DISH_PX.w / 2) / scale;
      const y = (py - DISH_PX.h / 2) / scale;
      if (Math.hypot(x, y) > model.DISH.radius) return;
      model.drip(colony, chosen, x, y);
      if (ns.audio && typeof ns.audio.play === 'function') ns.audio.play('press');
      if (reducedMotion()) {
        settle(60);
        draw(0);
        updateStats();
      }
    }

    canvas.addEventListener('click', dripAt);
    /* From the keyboard, Enter drips in the middle of the dish. */
    canvas.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (!colony || !chosen) return;
      model.drip(colony, chosen, 0, 0);
      if (reducedMotion()) {
        settle(60);
        draw(0);
        updateStats();
      }
    });
    fresh.addEventListener('click', function () { reset(); });

    reset(options);

    return {
      reset: reset,
      setVisible: function (on) {
        visible = !!on;
        if (visible) start();
        else stop();
      },
      destroy: function () {
        stop();
        root.remove();
      },
      get colony() { return colony; },
    };
  }

  /* ------------------------------------------------------- the panel */

  /* --------------------------------------------------------- the bestiary

   Every run is recorded in the bestiary, whether or not the panel is on screen, and
   a 'splice:creature' event goes out on document with { creature, type, isNew,
   found, total }, for achievements and anything else that wants to know.
  */
  const BOOK_KEY = 'splice.bestiary.v1';

  function loadBook() {
    const store = storage();
    if (!store) return {};
    try {
      const data = JSON.parse(store.getItem(BOOK_KEY) || '{}');
      return data && typeof data === 'object' ? data : {};
    } catch (e) {
      return {};
    }
  }

  function saveBook(book) {
    const store = storage();
    if (!store) return;
    try {
      store.setItem(BOOK_KEY, JSON.stringify(book));
    } catch (e) { /* full or private: the bestiary lasts until reload */ }
  }

  let memoryBook = null;

  document.addEventListener('splice:run', function (event) {
    const detail = event.detail || {};
    if (!detail.result) return;
    const creature = model.describe(detail.result, detail.construct);
    const step = model.record(memoryBook || loadBook(), creature, new Date().toISOString().slice(0, 10));
    memoryBook = step.book;
    saveBook(step.book);
    const count = model.progress(step.book);
    document.dispatchEvent(new CustomEvent('splice:creature', {
      detail: {
        creature: creature, type: step.type, isNew: step.isNew,
        found: count.found, total: count.total,
      },
    }));
  });

  /* A stand-in for a type nobody has grown yet, drawn as a silhouette. */
  function ghostOf(type) {
    const swim = type.swim === 'Darter' ? 1 : type.swim === 'Paddler' ? 0.5 : 0;
    return {
      colour: 'none', colours: [], glow: 0, freckles: 0, tails: 1,
      swim: swim, load: (1 - swim) * 2, seed: model.seedOf([type.id]),
    };
  }

  function segButton(text, on) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg' + (on ? ' is-on' : '');
    b.textContent = text;
    b.setAttribute('aria-pressed', String(!!on));
    return b;
  }

  /* ------------------------------------------------------- the panel */

  function mountPanel(panel) {
    panel.textContent = '';

    const head = document.createElement('div');
    head.className = 'creature-head';
    const h2 = document.createElement('h2');
    h2.id = 'creature-h';
    h2.textContent = 'Your creature';
    const tabs = document.createElement('div');
    tabs.className = 'naming creature-tabs';
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Creature view');
    const tabButtons = {
      card: segButton('Creature', true),
      dish: segButton('Petri dish', false),
      book: segButton('Collection', false),
    };
    tabs.append(tabButtons.card, tabButtons.dish, tabButtons.book);
    head.append(h2, tabs);

    const card = document.createElement('div');
    card.className = 'creature-card';
    const portrait = makeCanvas(PORTRAIT.w, PORTRAIT.h, 'creature-canvas', 'Your creature.');
    const info = document.createElement('div');
    info.className = 'creature-info';
    const badge = document.createElement('p');
    badge.className = 'creature-new';
    badge.hidden = true;
    const name = document.createElement('p');
    name.className = 'creature-name';
    const lines = document.createElement('ul');
    lines.className = 'creature-lines';
    info.append(badge, name, lines);
    card.append(portrait, info);

    const dishWrap = document.createElement('div');
    dishWrap.className = 'creature-dish';
    dishWrap.hidden = true;

    const bookWrap = document.createElement('div');
    bookWrap.className = 'bestiary';
    bookWrap.hidden = true;
    const bookCount = document.createElement('p');
    bookCount.className = 'bestiary-count';
    const grid = document.createElement('div');
    grid.className = 'bestiary-grid';
    grid.setAttribute('role', 'list');
    const bookNote = document.createElement('p');
    bookNote.className = 'bestiary-note';
    bookNote.setAttribute('aria-live', 'polite');
    /*
     * The parts you have collected live here too, under the creatures, so there is one
     * place for collecting rather than two. The data comes from js/challenge-ui.js.
     */
    const partsHead = document.createElement('p');
    partsHead.className = 'bestiary-count collection-head';
    const partsGrid = document.createElement('ul');
    partsGrid.className = 'album-grid';
    const partsNote = document.createElement('p');
    partsNote.className = 'bestiary-note';
    bookWrap.append(bookCount, grid, bookNote, partsHead, partsGrid, partsNote);

    panel.setAttribute('aria-labelledby', 'creature-h');
    panel.append(head, card, dishWrap, bookWrap);

    const dish = mountDish(dishWrap, {});
    dish.setVisible(false);

    let creature = null;
    let raf = null;
    let onScreen = true;
    let tab = 'card';
    let pal = readPalette();
    let bookDirty = true;
    /* The colour-safe setting changes the glow colours: pick them up straight away. */
    document.addEventListener('splice:settings', function () { pal = readPalette(); bookDirty = true; });
    /* A rare part landing somewhere else redraws the collection the next time it shows. */
    document.addEventListener('splice:collection', function () {
      bookDirty = true;
      if (tab === 'book') renderBook();
    });

    function showCreature(isNew) {
      lines.textContent = '';
      badge.hidden = !isNew;
      badge.textContent = isNew ? 'New in the bestiary' : '';
      if (!creature) {
        name.textContent = 'Nothing grown yet';
        const li = document.createElement('li');
        li.textContent = 'Run a circuit and the cell it makes swims in here.';
        lines.appendChild(li);
        portrait.setAttribute('aria-label', 'An empty tank, waiting for your first creature.');
        return;
      }
      name.textContent = creature.name;
      for (const text of creature.lines) {
        const li = document.createElement('li');
        li.textContent = text;
        lines.appendChild(li);
      }
      portrait.setAttribute('aria-label', 'Your creature, the ' + creature.name + '. ' + creature.lines.join(' '));
    }

    function renderBook() {
      bookDirty = false;
      const book = memoryBook || loadBook();
      const count = model.progress(book);
      bookCount.textContent = count.found + ' of ' + count.total +
        ' kinds found. Each colour comes plain or freckled, and as a darter, paddler or drifter.';
      grid.textContent = '';
      bookNote.textContent = 'Pick an entry to read about it.';
      for (const type of model.TYPES) {
        const entry = book[type.id];
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'bestiary-item' + (entry ? ' is-found' : '');
        item.setAttribute('role', 'listitem');
        const art = makeCanvas(PORTRAIT.w, PORTRAIT.h, 'bestiary-canvas', '');
        art.setAttribute('aria-hidden', 'true');
        art.removeAttribute('role');
        const label = document.createElement('span');
        label.className = 'bestiary-label';
        if (entry) {
          drawPortrait(art, entry.creature, 0, { palette: pal, still: true });
          label.textContent = entry.creature.name;
          item.setAttribute('aria-label', entry.creature.name + ', found.');
        } else {
          drawPortrait(art, ghostOf(type), 0, { palette: pal, still: true, ghost: true });
          label.textContent = '???';
          item.setAttribute('aria-label', 'Not found yet. ' + type.hint);
        }
        item.title = entry ? entry.creature.name : type.hint;
        item.addEventListener('click', function () {
          if (entry) {
            bookNote.textContent = entry.creature.name + '. ' + entry.creature.lines.join(' ') +
              ' Grown ' + entry.count + (entry.count === 1 ? ' time' : ' times') +
              (entry.first ? ', first on ' + entry.first : '') + '.';
          } else {
            bookNote.textContent = 'Not found yet. ' + type.hint;
          }
        });
        item.append(art, label);
        grid.appendChild(item);
      }
      renderParts();
    }

    /* The collectable parts, drawn as cards beside the creatures. */
    function renderParts() {
      const seam = globalThis.Splice && globalThis.Splice.collection;
      partsGrid.textContent = '';
      if (!seam || typeof seam.parts !== 'function') {
        partsHead.hidden = true;
        partsNote.hidden = true;
        return;
      }
      partsHead.hidden = false;
      partsNote.hidden = false;
      const list = seam.parts();
      const had = list.filter(function (p) { return p.owned; }).length;
      partsHead.textContent = 'Rare parts: ' + had + ' of ' + list.length + ' found.';
      for (const row of list) {
        const card = document.createElement('li');
        card.className = 'album-card album-' + row.type + (row.owned ? ' is-owned' : '');
        if (row.owned && row.colour) card.dataset.colour = row.colour;
        const rarity = document.createElement('span');
        rarity.className = 'album-rarity';
        rarity.textContent = row.rarity;
        const name = document.createElement('span');
        name.className = 'album-name';
        name.textContent = row.owned ? row.name : '? ? ?';
        const lab = document.createElement('span');
        lab.className = 'album-lab';
        lab.textContent = row.owned ? row.lab : 'not found yet';
        const desc = document.createElement('span');
        desc.className = 'album-desc';
        desc.textContent = row.owned ? row.desc : 'A ' + row.kind + ' still out there.';
        card.append(rarity, name, lab, desc);
        card.setAttribute('aria-label', row.owned
          ? row.name + ', ' + row.lab + ', ' + row.rarity + '. ' + row.desc
          : 'Not found yet, a ' + row.rarity + ' ' + row.kind + '.');
        partsGrid.appendChild(card);
      }
      partsNote.textContent = typeof seam.rules === 'function' ? seam.rules() : '';
    }

    function frame(now) {
      raf = null;
      if (!onScreen || tab !== 'card') return;
      drawPortrait(portrait, creature, now, { palette: pal });
      raf = globalThis.requestAnimationFrame(frame);
    }

    function animate() {
      if (raf !== null) globalThis.cancelAnimationFrame(raf);
      raf = null;
      if (reducedMotion()) {
        drawPortrait(portrait, creature, 0, { palette: pal, still: true });
        return;
      }
      if (onScreen && tab === 'card') raf = globalThis.requestAnimationFrame(frame);
    }

    function setTab(next) {
      tab = next;
      for (const key of Object.keys(tabButtons)) {
        tabButtons[key].classList.toggle('is-on', key === tab);
        tabButtons[key].setAttribute('aria-pressed', String(key === tab));
      }
      card.hidden = tab !== 'card';
      dishWrap.hidden = tab !== 'dish';
      bookWrap.hidden = tab !== 'book';
      if (tab === 'book' && bookDirty) renderBook();
      dish.setVisible(onScreen && tab === 'dish');
      animate();
    }

    for (const key of Object.keys(tabButtons)) {
      tabButtons[key].addEventListener('click', function () { setTab(key); });
    }

    /* Only animate while the panel is on screen. */
    if (globalThis.IntersectionObserver) {
      const watch = new globalThis.IntersectionObserver(function (entries) {
        onScreen = entries.some(function (e) { return e.isIntersecting; });
        dish.setVisible(onScreen && tab === 'dish');
        animate();
      });
      watch.observe(panel);
    }

    document.addEventListener('splice:creature', function (event) {
      const detail = event.detail || {};
      pal = readPalette();
      creature = detail.creature;
      bookDirty = true;
      showCreature(detail.isNew);
      if (tab === 'book') renderBook();
    });

    document.addEventListener('splice:run', function (event) {
      const detail = event.detail || {};
      if (!detail.result) return;
      dish.reset({ construct: detail.construct, chemicals: detail.chemicals || {} });
      dish.setVisible(onScreen && tab === 'dish');
      animate();
    });

    /* A new hat shows at once, in the tank and in the bestiary. */
    document.addEventListener('splice:hat', function () {
      bookDirty = true;
      if (tab === 'book') renderBook();
      animate();
    });

    showCreature(false);
    animate();
  }

  function init() {
    const panel = document.getElementById('creature-panel');
    if (panel) mountPanel(panel);
  }

  ns.creatureView = {
    drawPortrait: drawPortrait,
    mountDish: mountDish,
    PORTRAIT: PORTRAIT,
    registerHat: registerHat,
    setHat: setHat,
    hat: function () { return currentHat; },
    hats: hats,
    bestiary: function () { return loadBook(); },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
