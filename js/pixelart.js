/*
 * Splice: the pixel art layer.
 *
 * Everything here is drawn by code, one pixel at a time, into small canvases that the
 * page scales up with hard edges. There are no image files: the look is cool, dark
 * blue stone and cytoplasm lit by warm glowing light, built from the full Endesga 32
 * palette and ordered (Bayer) dithering, so every pixel on screen is one of those 32
 * colours.
 *
 * Two things use it:
 *   - the backdrop, a slow night scene behind the whole page;
 *   - the interface chrome: panel textures, stone frames and glows, generated once at
 *     load and handed to the stylesheet as custom properties.
 *
 * The top half of this file is pure (no window, no document) so the tests can load it
 * in Node. The drawing classes only touch a canvas when they are constructed.
 */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------- palette */

  /* Endesga 32, by Endesga, all thirty two. See CREDITS.md. */
  const ENDESGA32 = {
    rust: '#be4a2f', clay: '#d77643', sand: '#ead4aa', tan: '#e4a672',
    leather: '#b86f50', umber: '#733e39', plum: '#3e2731', wine: '#a22633',
    red: '#e43b44', orange: '#f77622', gold: '#feae34', lemon: '#fee761',
    green: '#63c74d', moss: '#3e8948', pine: '#265c42', abyss: '#193c3e',
    navy: '#124e89', sky: '#0099db', cyan: '#2ce8f5', white: '#ffffff',
    paper: '#c0cbdc', mist: '#8b9bb4', steel: '#5a6988', slate: '#3a4466',
    panel: '#262b44', ink: '#181425', magenta: '#ff0044', grape: '#68386c',
    orchid: '#b55088', coral: '#f6757a', blush: '#e8b796', fawn: '#c28569',
  };

  /*
   * Ramps, dark to light. A surface or a light picks a ramp and a value from 0 to 1,
   * and the dither decides which neighbouring step of the ramp each pixel gets.
   */
  const RAMPS = {
    stone: ['ink', 'panel', 'slate', 'steel', 'mist', 'paper'],
    deep:  ['ink', 'abyss', 'slate', 'steel', 'mist', 'paper'],
    warm:  ['plum', 'umber', 'rust', 'orange', 'gold', 'lemon'],
    red:   ['plum', 'wine', 'red', 'orange', 'gold', 'lemon'],
    green: ['abyss', 'pine', 'moss', 'green', 'lemon', 'white'],
    cyan:  ['abyss', 'navy', 'sky', 'cyan', 'white', 'white'],
    sand:  ['umber', 'leather', 'tan', 'sand', 'white', 'white'],
  };

  /* 4 by 4 Bayer matrix: the threshold each pixel compares against. */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function bayer(x, y) {
    return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  }

  /* Pack '#rrggbb' as the 32 bit word ImageData uses on a little endian machine. */
  function pack(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }

  const PACKED = {};
  for (const name of Object.keys(ENDESGA32)) PACKED[name] = pack(ENDESGA32[name]);

  const PACKED_RAMPS = {};
  for (const key of Object.keys(RAMPS)) {
    PACKED_RAMPS[key] = RAMPS[key].map(function (name) { return PACKED[name]; });
  }

  /* The palette name a ramp gives at value v, dithered at pixel (x, y). */
  function shadeIndex(rampLength, v, x, y) {
    const f = Math.max(0, Math.min(0.9999, v)) * (rampLength - 1);
    const i = Math.floor(f);
    return f - i > bayer(x, y) ? Math.min(i + 1, rampLength - 1) : i;
  }

  function shadeName(rampKey, v, x, y) {
    const ramp = RAMPS[rampKey];
    return ramp[shadeIndex(ramp.length, v, x, y)];
  }

  /* --------------------------------------------------------------- noise */

  function hash(x, y, seed) {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 982451653)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* Smooth value noise, 0 to 1, with features about `cell` pixels across. */
  function noise(x, y, cell, seed) {
    const gx = x / cell;
    const gy = y / cell;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(x0, y0, seed);
    const b = hash(x0 + 1, y0, seed);
    const c = hash(x0, y0 + 1, seed);
    const d = hash(x0 + 1, y0 + 1, seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  /*
   * Squeeze a 0 to 1 noise value into flat plateaus with a short ramp between them,
   * so a surface is mostly solid colour and dithers only at the edges of its patches,
   * the way hand-made pixel art does, rather than fizzing all over.
   */
  function plateau(n, lo, hi) {
    if (n <= lo) return 0;
    if (n >= hi) return 1;
    return (n - lo) / (hi - lo);
  }

  /* Distance from p to a vertical capsule, negative inside. */
  function capsuleDistance(px, py, cx, top, bottom, r) {
    const y = Math.max(top + r, Math.min(bottom - r, py));
    return Math.hypot(px - cx, py - y) - r;
  }

  /* Torchlight: a slow, slightly uneven flicker around 1. */
  function flicker(t, seed) {
    const s = seed || 0;
    return 0.9 + 0.06 * Math.sin(t * 0.0071 + s) + 0.04 * Math.sin(t * 0.0193 + s * 2.1);
  }

  /* --------------------------------------------------------- pixel buffer */

  function Pixels(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint32Array(w * h);
  }
  Pixels.prototype.set = function (x, y, c) {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = c;
  };
  Pixels.prototype.get = function (x, y) {
    return this.data[(y | 0) * this.w + (x | 0)];
  };

  /* ===================================================================
     The interface chrome. Each function returns a canvas-free description,
     a Pixels buffer, so the tests can check what it would draw.
     =================================================================== */

  /* A tile of panel face: dark stone with sparse speckle, so a panel reads as a surface. */
  function panelTexture(size, base, seed) {
    const p = new Pixels(size, size);
    const s = seed || 7;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = hash(x, y, s);
        let name = base;
        if (n > 0.995) name = 'slate';
        else if (n < 0.0015) name = 'ink';
        p.set(x, y, PACKED[name]);
      }
    }
    return p;
  }

  /*
   * A 9-slice stone frame: notched corners, a lit top-left edge and a shadowed
   * bottom-right one, uneven stones along each side, and a warm rivet in each corner.
   * `edge` is the slice width; the image is edge + run + edge square.
   */
  function frameImage(edge, run, opts) {
    const o = opts || {};
    const size = edge * 2 + run;
    const p = new Pixels(size, size);
    const seed = o.seed || 3;
    const light = o.light || 'mist';
    const mid = o.mid || 'steel';
    const dark = o.dark || 'panel';
    const face = o.face || 'panel';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        /* distance in from each side */
        const dl = x;
        const dt = y;
        const dr = size - 1 - x;
        const db = size - 1 - y;
        const d = Math.min(dl, dt, dr, db);
        /* notched corners: cut the outermost corner pixel, outline the step */
        const corner = Math.min(dl, dr) + Math.min(dt, db);
        if (corner < 1) continue; /* transparent */
        if (d === 0 || corner === 1) { p.set(x, y, PACKED.ink); continue; }
        if (d >= edge) { p.set(x, y, PACKED[face]); continue; }
        const lit = (dt === d || dl === d) && !(dr === d || db === d);
        const n = hash(x, y, seed);
        if (d === 1) {
          p.set(x, y, PACKED[lit ? (n > 0.8 ? 'paper' : light) : dark]);
        } else if (d === edge - 1) {
          p.set(x, y, PACKED.ink);
        } else {
          const stone = n > 0.86 ? (lit ? light : 'slate') : n < 0.12 ? 'ink' : (lit ? mid : 'slate');
          p.set(x, y, PACKED[stone]);
        }
      }
    }
    if (o.rivet) {
      const at = Math.max(2, Math.floor(edge / 2));
      const spots = [[at, at], [size - 1 - at, at], [at, size - 1 - at], [size - 1 - at, size - 1 - at]];
      for (const s of spots) {
        p.set(s[0], s[1], PACKED.gold);
        p.set(s[0] + 1, s[1], PACKED.umber);
        p.set(s[0], s[1] + 1, PACKED.umber);
      }
    }
    return p;
  }

  /*
   * A soft pool of light, dithered to transparent at the edge. Used behind each part
   * glyph so a part looks lit from within, in its own colour.
   */
  function glowImage(w, h, rampKey, strength) {
    const p = new Pixels(w, h);
    const ramp = PACKED_RAMPS[rampKey];
    const cx = (w - 1) / 2;
    const cy = (h - 1) / 2;
    const k = strength || 1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / (w / 2);
        const dy = (y - cy) / (h / 2);
        const r = Math.sqrt(dx * dx + dy * dy);
        const v = Math.max(0, 1 - r) * k;
        if (v * 1.6 <= bayer(x, y)) continue; /* leave transparent */
        p.set(x, y, ramp[shadeIndex(3, v * 0.9, x, y)]);
      }
    }
    return p;
  }

  /* ===================================================================
     The backdrop: a night behind the page. Dark blue sky, faint teal drifts of
     cloud, distant cells hanging in it with a few lit from inside like windows,
     and warm embers rising.
     =================================================================== */

  const BACK_SCALE = 4;

  function Backdrop(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.raf = null;
    this.last = 0;
    this.resize();
  }

  Backdrop.prototype.resize = function () {
    const w = Math.ceil(root.innerWidth / BACK_SCALE);
    const h = Math.ceil(root.innerHeight / BACK_SCALE);
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.image = this.ctx.createImageData(w, h);
    this.out = new Uint32Array(this.image.data.buffer);
    this.base = new Uint32Array(w * h);
    this.glow = new Float32Array(w * h);
    this.paintBase();
  };

  Backdrop.prototype.paintBase = function () {
    const w = this.w;
    const h = this.h;
    const night = PACKED_RAMPS.deep;
    const warm = PACKED_RAMPS.warm;
    const glow = this.glow;
    glow.fill(0);

    /* distant cells, a few of them lit */
    const cells = [];
    const count = Math.max(6, Math.round(w * h / 1800));
    for (let k = 0; k < count; k++) {
      const r = 3 + hash(k, 1, 404) * 7;
      cells.push({
        x: hash(k, 2, 404) * w, y: hash(k, 3, 404) * h,
        r: r, len: r * (1.2 + hash(k, 4, 404) * 2.2),
        tilt: hash(k, 5, 404) > 0.5, lit: hash(k, 6, 404) > 0.62,
      });
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        /* darker at the top, a little teal low down and in drifting cloud */
        let v = 0.04 + 0.12 * plateau(y / h + 0.5 * (noise(x, y, 26, 8) - 0.5), 0.35, 0.6)
          + 0.1 * plateau(noise(x, y, 18, 3), 0.62, 0.72);
        if (hash(x, y, 12) > 0.996) v = 0.5; /* a few far specks */
        let colour = night[shadeIndex(4, v, x, y)];
        for (const c of cells) {
          const dx = x - c.x;
          const dy = y - c.y;
          const ax = c.tilt ? dx * 0.8 + dy * 0.6 : dx;
          const ay = c.tilt ? -dx * 0.6 + dy * 0.8 : dy;
          const d = capsuleDistance(ax, ay, 0, -c.len / 2, c.len / 2, c.r);
          if (d < 0) {
            colour = c.lit
              ? warm[shadeIndex(4, 0.15 + 0.35 * (1 + d / c.r), x, y)]
              : night[shadeIndex(4, 0.12, x, y)];
          } else if (d < 1) {
            colour = c.lit ? PACKED.umber : PACKED.slate;
          } else if (c.lit && d < 6) {
            const k = 1 - d / 6;
            glow[i] = Math.max(glow[i], 0.35 * k * k);
          }
        }
        this.base[i] = colour;
      }
    }
  };

  Backdrop.prototype.render = function (t) {
    const w = this.w;
    const h = this.h;
    const out = this.out;
    const base = this.base;
    const glow = this.glow;
    const warm = PACKED_RAMPS.warm;
    const fl = flicker(t, 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const g = glow[i] * fl;
        out[i] = g > 0.02 && g * 1.8 > bayer(x, y) ? warm[shadeIndex(3, g, x, y)] : base[i];
      }
    }
    /* embers */
    const n = Math.round(w * h / 260);
    for (let k = 0; k < n; k++) {
      const period = 9000 + hash(k, 1, 55) * 9000;
      const life = ((t + hash(k, 2, 55) * period) % period) / period;
      const x = Math.round(hash(k, 3, 55) * w + Math.sin(life * 9 + k) * 3);
      const y = Math.round(h + 2 - life * (h + 6));
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const hot = Math.sin(t * 0.006 + k) > -0.3;
      out[y * w + x] = hot ? (life < 0.5 ? PACKED.gold : PACKED.orange) : PACKED.rust;
    }
    this.ctx.putImageData(this.image, 0, 0);
  };

  Backdrop.prototype.start = function (reduced) {
    const self = this;
    root.addEventListener('resize', function () { self.resize(); self.render(self.last); });
    if (reduced) { this.render(0); return; }
    const tick = function (now) {
      self.raf = root.requestAnimationFrame(tick);
      if (now - self.last < 66) return; /* the backdrop barely moves: 15 frames a second */
      self.last = now;
      if (root.document && root.document.hidden) return;
      self.render(now);
    };
    this.raf = root.requestAnimationFrame(tick);
  };

  /* ===================================================================
     Effects: bursts of pixels and a screen shake, for the moments that
     should feel like something happened. A part snapping in, a part
     coming out, a circuit that works.
     =================================================================== */

  const FX_SCALE = 3;

  function Fx(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parts = [];
    this.raf = null;
    this.prev = 0;
    this.resize();
    const self = this;
    root.addEventListener('resize', function () { self.resize(); });
  }

  Fx.prototype.resize = function () {
    this.w = Math.ceil(root.innerWidth / FX_SCALE);
    this.h = Math.ceil(root.innerHeight / FX_SCALE);
    this.canvas.width = this.w;
    this.canvas.height = this.h;
  };

  /*
   * Throw `count` pixels out from a point on screen (CSS pixels). The ramp picks the
   * colours: each pixel starts bright and cools down its ramp as it falls.
   */
  Fx.prototype.burst = function (cx, cy, opts) {
    if (reducedMotion()) return;
    const o = opts || {};
    const ramp = RAMPS[o.ramp || 'warm'];
    const count = o.count || 18;
    const speed = o.speed || 1.6;
    const up = o.up || 0;
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.9);
      this.parts.push({
        x: cx / FX_SCALE, y: cy / FX_SCALE,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - up * (0.5 + Math.random()),
        life: 0, max: (o.life || 700) * (0.6 + Math.random() * 0.7),
        ramp: ramp, big: Math.random() < (o.big || 0.25),
        gravity: o.gravity === undefined ? 0.05 : o.gravity,
      });
    }
    this.run();
  };

  /* A ring of pixels thrown outward along an element's edges. */
  Fx.prototype.ring = function (rect, opts) {
    const o = Object.assign({ count: 26, speed: 1.1, gravity: 0.02 }, opts || {});
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    this.burst(cx, cy, o);
  };

  Fx.prototype.run = function () {
    if (this.raf !== null) return;
    const self = this;
    this.prev = 0;
    const tick = function (now) {
      const dt = self.prev ? Math.min(50, now - self.prev) : 16;
      self.prev = now;
      self.step(dt);
      if (self.parts.length) self.raf = root.requestAnimationFrame(tick);
      else { self.raf = null; self.ctx.clearRect(0, 0, self.w, self.h); }
    };
    this.raf = root.requestAnimationFrame(tick);
  };

  Fx.prototype.step = function (dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    const f = dt / 16;
    const keep = [];
    for (const p of this.parts) {
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += p.gravity * f;
      p.vx *= Math.pow(0.985, f);
      p.x += p.vx * f;
      p.y += p.vy * f;
      const age = p.life / p.max;
      const ramp = p.ramp;
      const idx = Math.max(0, Math.min(ramp.length - 1, Math.round((1 - age) * (ramp.length - 1))));
      /* flicker out near the end, rather than fade: pixels are on or off */
      if (age > 0.75 && Math.random() < age - 0.6) { keep.push(p); continue; }
      ctx.fillStyle = ENDESGA32[ramp[idx]];
      const size = p.big && age < 0.6 ? 2 : 1;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), size, size);
      keep.push(p);
    }
    this.parts = keep;
  };

  /* Shake an element for a moment. strength 1 is a nudge, 2 a jolt, 3 a celebration. */
  function shake(element, strength) {
    if (!element || reducedMotion()) return;
    const cls = 'shake-' + Math.max(1, Math.min(3, strength || 1));
    element.classList.remove('shake-1', 'shake-2', 'shake-3');
    void element.offsetWidth; /* restart the animation */
    element.classList.add(cls);
    const done = function () {
      element.classList.remove(cls);
      element.removeEventListener('animationend', done);
    };
    element.addEventListener('animationend', done);
  }

  /* ===================================================================
     Chrome: turn the buffers above into data URLs and hand them to the
     stylesheet as custom properties. The stylesheet works without them,
     it just looks flatter.
     =================================================================== */

  function toDataUrl(p) {
    const c = root.document.createElement('canvas');
    c.width = p.w;
    c.height = p.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(p.w, p.h);
    new Uint32Array(img.data.buffer).set(p.data);
    ctx.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function installChrome() {
    const style = root.document.documentElement.style;
    const url = function (p) { return 'url("' + toDataUrl(p) + '")'; };
    style.setProperty('--tex-panel', url(panelTexture(32, 'panel', 7)));
    style.setProperty('--tex-sunk', url(panelTexture(32, 'ink', 13)));
    style.setProperty('--tex-raised', url(panelTexture(32, 'slate', 17)));
    style.setProperty('--frame-panel', url(frameImage(4, 16, { rivet: true, seed: 3 })));
    style.setProperty('--frame-tile', url(frameImage(3, 10, { seed: 9, light: 'steel', mid: 'slate', dark: 'ink', face: 'slate' })));
    style.setProperty('--frame-sunk', url(frameImage(3, 10, { seed: 5, light: 'panel', mid: 'ink', dark: 'slate', face: 'ink' })));
    style.setProperty('--glow-warm', url(glowImage(18, 16, 'warm', 1)));
    style.setProperty('--glow-cyan', url(glowImage(18, 16, 'cyan', 1)));
    style.setProperty('--glow-green', url(glowImage(18, 16, 'green', 1)));
    style.setProperty('--glow-red', url(glowImage(18, 16, 'red', 1)));
    root.document.documentElement.classList.add('has-pixel-chrome');
  }

  /* Calmer effects, from the settings: no bursts, no shake, as reduced motion. */
  let calm = false;
  function setCalm(on) {
    calm = !!on;
  }

  /*
   * Colour-safe glows, from the settings. The reporter ramps are swapped in place, so
   * everything that draws a glow by ramp name follows: green glows sky blue, red glows
   * orange, cyan glows near white, and yellow keeps its warm gold.
   */
  const NORMAL_RAMPS = { green: RAMPS.green.slice(), red: RAMPS.red.slice(), cyan: RAMPS.cyan.slice() };
  const SAFE_RAMPS = {
    green: ['ink', 'navy', 'navy', 'sky', 'cyan', 'white'],
    red:   ['plum', 'umber', 'rust', 'clay', 'orange', 'orange'],
    cyan:  ['panel', 'steel', 'mist', 'paper', 'white', 'white'],
  };
  let colourSafe = false;
  function setColourSafe(on) {
    if (!!on === colourSafe) return;
    colourSafe = !!on;
    const from = colourSafe ? SAFE_RAMPS : NORMAL_RAMPS;
    for (const key of Object.keys(from)) {
      RAMPS[key] = from[key].slice();
      PACKED_RAMPS[key] = from[key].map(function (name) { return PACKED[name]; });
    }
    if (root.document && root.document.documentElement.classList.contains('has-pixel-chrome')) installChrome();
  }

  function reducedMotion() {
    if (calm) return true;
    return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  /* Start the backdrop, the chrome and the effects layer. The cell view and the
     title card are started by app.js. */
  function init() {
    installChrome();
    const back = root.document.getElementById('backdrop');
    if (back) new Backdrop(back).start(reducedMotion());
    const fx = root.document.getElementById('fx');
    if (fx) api.fx = new Fx(fx);
  }

  const api = {
    ENDESGA32: ENDESGA32,
    RAMPS: RAMPS,
    bayer: bayer,
    pack: pack,
    shadeName: shadeName,
    hash: hash,
    plateau: plateau,
    noise: noise,
    capsuleDistance: capsuleDistance,
    flicker: flicker,
    Pixels: Pixels,
    panelTexture: panelTexture,
    frameImage: frameImage,
    glowImage: glowImage,
    Backdrop: Backdrop,
    Fx: Fx,
    shake: shake,
    setCalm: setCalm,
    setColourSafe: setColourSafe,
    isColourSafe: function () { return colourSafe; },
    fx: null,
    reducedMotion: reducedMotion,
    init: init,
  };

  root.Splice = root.Splice || {};
  root.Splice.pixel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
