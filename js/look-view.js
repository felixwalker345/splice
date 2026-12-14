/*
 * Splice: puts a look onto the player sheet. Recolours each layer of
 * assets/world/player.png (see js/look.js) and stacks them into one 120x192 sheet the
 * room draws from, the same shape the old single-layer sheet had.
 *
 *   Splice.lookView.sheet(look, done)   calls done(canvas) once the art has loaded
 *   Splice.lookView.pets(done)          the pet sheet image
 *   Splice.lookView.draw(ctx, look, dir, frame, x, y, scale)   one frame, for previews
 *
 * Works on file:// because the sheets are data URLs (tools/build-world-art.mjs).
 */
(function () {
  'use strict';
  const root = globalThis;
  const doc = root.document;
  const S = root.Splice || {};
  if (!doc || !S.look || !S.worldArt) return;
  const L = S.look, ART = S.worldArt;
  const AS = ART.scale || 1;
  const FW = 24, FH = 48, BW = 120, BH = 192;   // art pixels: frame, block
  const ROW = { down: 0, left: 1, right: 2, up: 3 };

  const images = {};
  function image(name, done) {
    let img = images[name];
    if (!img) {
      img = images[name] = new root.Image();
      img.src = ART.sheets[name];
    }
    if (img.complete && img.naturalWidth) done(img);
    else img.addEventListener('load', function () { done(img); }, { once: true });
  }

  function hex(r, g, b) { return '#' + [r, g, b].map(function (v) { return v.toString(16).padStart(2, '0'); }).join(''); }

  /*
   * The drawn bases (tools/art/player_bases.py): one front-facing figure per hair style in
   * marker colours. Each pixel's hue says which part it is (hair magenta, coat cyan, skin tan);
   * its brightness, ranked within that part, picks the shade from the look's ramp. The canvas
   * comes back marked `single`: one standing figure, with its walk frames on `.walk`.
   */
  function rgbHsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
  }
  function part(r, g, b) {
    const [h, s, v] = rgbHsv(r, g, b);
    if (s > 0.45 && h >= 290 && h <= 350) return ['hair', v];
    if (s > 0.45 && h >= 165 && h <= 205) return ['coat', v];
    if (h >= 10 && h <= 45 && s >= 0.2 && s <= 0.8 && v > 0.35) return ['skin', v];
    return [null, v];
  }
  /* Recolour one drawn image (a base or its walk sheet) from marker colours to the look. */
  /* A graduation gown (js/graduation-ui.js): the coat goes black, whatever colour it was. */
  const GOWN = [L.C.slate, L.C.panel, L.C.ink];
  function recolour(img, l) {
    const out = doc.createElement('canvas');
    out.width = img.naturalWidth; out.height = img.naturalHeight;
    const octx = out.getContext('2d');
    octx.drawImage(img, 0, 0);
    const data = octx.getImageData(0, 0, out.width, out.height), d = data.data;
    const ramps = {
      hair: L.HAIR_COLOURS.find(function (c) { return c.id === l.hairColour; }).ramp,
      coat: l.gown ? GOWN : L.COATS.find(function (c) { return c.id === l.coat; }).ramp,
      skin: (function (r) { return [r[0], r[1], r[3]]; })(L.SKINS.find(function (c) { return c.id === l.skin; }).ramp),
    };
    const seen = { hair: [], coat: [], skin: [] }, at = [];
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const [p, v] = part(d[i], d[i + 1], d[i + 2]);
      if (p) { seen[p].push(v); at.push([i, p, v]); }
    }
    // rank by brightness within each part: the brightest share takes the ramp's first shade
    for (const p of Object.keys(seen)) seen[p].sort(function (a, b) { return b - a; });
    for (const [i, p, v] of at) {
      const ramp = ramps[p], k = ramp.length, list = seen[p];
      const t = list.length > 1 ? list.indexOf(v) / list.length : 0;
      const n = parseInt(ramp[Math.min(k - 1, Math.floor(t * k))].slice(1), 16);
      d[i] = n >> 16; d[i + 1] = (n >> 8) & 255; d[i + 2] = n & 255;
    }
    octx.putImageData(data, 0, 0);
    return out;
  }
  /*
   * The walk frames (tools/art/player_walk.py): rows down, up, left, right of WALK_FRAMES cells,
   * WALK_CELL art px square, feet on each cell's bottom edge. They ride on the standing canvas
   * as `.walk`, recoloured the same way, once they have loaded.
   */
  const WALK_FRAMES = 8, WALK_CELL = 52;
  function based(l, done) {
    image('base-' + l.hair, function (img) {
      const out = recolour(img, l);
      out.single = true;
      if (ART.sheets['walk-' + l.hair]) {
        image('walk-' + l.hair, function (w) {
          out.walk = recolour(w, l);
          out.walkCell = WALK_CELL;
          out.walkFrames = WALK_FRAMES;
        });
      }
      done(out);
    });
  }

  const cache = new Map();
  function sheet(look, done, opts) {
    const l = L.normalise(look);
    if (opts && opts.gown) {
      if (!ART.sheets['base-' + l.hair]) { done(null); return; }   // only the drawn bases wear one
      l.gown = true;
    }
    const key = JSON.stringify(l);
    if (cache.has(key)) { done(cache.get(key)); return; }
    if (ART.sheets['base-' + l.hair]) { based(l, function (out) { cache.set(key, out); done(out); }); return; }
    image('player', function (img) {
      const maps = L.colourMaps(l);
      const out = doc.createElement('canvas');
      out.width = BW; out.height = BH;
      const octx = out.getContext('2d');
      const tmp = doc.createElement('canvas');
      tmp.width = BW; tmp.height = BH;
      const tctx = tmp.getContext('2d');
      for (const b of L.stack(l)) {
        const layer = L.LAYERS[b];
        const map = maps[layer] || maps[b >= 3 ? 'hair' : ''] || null;
        tctx.clearRect(0, 0, BW, BH);
        tctx.drawImage(img, 0, b * BH, BW, BH, 0, 0, BW, BH);
        if (map) {
          const data = tctx.getImageData(0, 0, BW, BH);
          const d = data.data;
          for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue;
            const to = map[hex(d[i], d[i + 1], d[i + 2])];
            if (to) { const n = parseInt(to.slice(1), 16); d[i] = n >> 16; d[i + 1] = (n >> 8) & 255; d[i + 2] = n & 255; }
          }
          tctx.putImageData(data, 0, 0);
        }
        octx.drawImage(tmp, 0, 0);
      }
      cache.set(key, out);
      done(out);
    });
  }

  function pets(done) { image('pets', done); }

  /* One frame of the scientist (and their pet beside them) at a whole-number scale. */
  function draw(ctx, look, dir, frame, x, y, scale, withPet) {
    sheet(look, function (sh) {
      ctx.imageSmoothingEnabled = false;
      const row = ROW[dir] || 0;
      if (sh.single) ctx.drawImage(sh, x + (FW - sh.width) * scale / 2, y + (FH - sh.height) * scale, sh.width * scale, sh.height * scale);
      else ctx.drawImage(sh, frame * FW, row * FH, FW, FH, x, y, FW * scale, FH * scale);
      const pr = L.petRow(look);
      if (withPet && pr >= 0) {
        pets(function (img) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, (frame % 2) * 24, (pr + row) * 24, 24, 24, x + FW * scale, y + (FH - 24) * scale, 24 * scale, 24 * scale);
        });
      }
    });
  }

  /*
   * A drawn pet (the world's SpriteCook cat and dog), standing with its feet at (x, footY), in
   * art px. Shrunk to fit maxH if given. Returns false when the pet has no drawing.
   */
  function drawnPet(ctx, pet, x, footY, maxH) {
    const a = ART.atlas['pet-' + pet];
    if (!a) return false;
    image('props', function (img) {
      const k = 1.5, w = a[2] * k, h = a[3] * k, f = maxH && h > maxH ? maxH / h : 1;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, a[0] * k, a[1] * k, w, h, Math.round(x - w * f / 2), Math.round(footY - h * f), Math.round(w * f), Math.round(h * f));
    });
    return true;
  }

  S.lookView = { sheet: sheet, pets: pets, draw: draw, drawnPet: drawnPet, AS: AS };
})();
