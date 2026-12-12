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

  const cache = new Map();
  function sheet(look, done) {
    const l = L.normalise(look);
    const key = JSON.stringify(l);
    if (cache.has(key)) { done(cache.get(key)); return; }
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
      ctx.drawImage(sh, frame * FW, row * FH, FW, FH, x, y, FW * scale, FH * scale);
      const pr = L.petRow(look);
      if (withPet && pr >= 0) {
        pets(function (img) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(img, (frame % 2) * 24, (pr + row) * 24, 24, 24, x + FW * scale, y + (FH - 24) * scale, 24 * scale, 24 * scale);
        });
      }
    });
  }

  S.lookView = { sheet: sheet, pets: pets, draw: draw, AS: AS };
})();
