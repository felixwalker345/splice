/*
 * Splice: the cell sprite in any colour.
 *
 * assets/bench/cell-body.png is drawn in neutral greys (SpriteCook 437e3127, greyed).
 * Splice.cellPaint.tinted(hex) returns a canvas of the same body repainted onto that
 * colour's own shades: dark rim, the colour itself in the middle tones, pale where it
 * catches the light. The scope cell and the creature both lay it over the grey body
 * with an opacity for how brightly it glows, so a blue cell is blue, not green with a
 * blue wash. Canvases are cached per colour. Rule 3: colour on an abstract cell.
 */
(function (root) {
  'use strict';
  const ns = (root.Splice = root.Splice || {});
  const SRC = 'assets/bench/cell-body.png';
  const art = { img: null, ready: false, waiting: [] };
  const cache = new Map();

  function rgb(hex) {
    const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  /* Any CSS colour to #rrggbb, via a 1x1 canvas, so var() results like "rgb(...)" work. */
  function toHex(colour) {
    const c = String(colour || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
    const doc = root.document;
    if (!doc) return '#808080';
    const g = doc.createElement('canvas').getContext('2d');
    g.fillStyle = '#808080';
    g.fillStyle = c;
    const v = g.fillStyle;
    return /^#[0-9a-f]{6}$/i.test(v) ? v : '#808080';
  }

  function load(done) {
    if (art.ready) { done(); return; }
    art.waiting.push(done);
    if (art.img || !root.Image) return;
    art.img = new root.Image();
    art.img.onload = function () {
      art.ready = true;
      for (const f of art.waiting.splice(0)) f();
    };
    art.img.src = SRC;
  }

  /* Map grey (0..1) onto dark -> colour -> pale. */
  function ramp(c, l) {
    const ink = [24, 20, 37];
    if (l < 0.55) {
      const k = l / 0.55;
      return c.map(function (v, i) { const d = v + (ink[i] - v) * 0.78; return d + (v - d) * k; });
    }
    const k = (l - 0.55) / 0.45;
    return c.map(function (v) { return v + (255 - v) * 0.72 * k; });
  }

  function tinted(colour) {
    if (!art.ready) return null;
    const hex = toHex(colour);
    let hit = cache.get(hex);
    if (hit) return hit;
    hit = root.document.createElement('canvas');
    hit.width = art.img.naturalWidth;
    hit.height = art.img.naturalHeight;
    const g = hit.getContext('2d');
    g.drawImage(art.img, 0, 0);
    const data = g.getImageData(0, 0, hit.width, hit.height);
    const d = data.data;
    const c = rgb(hex);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const out = ramp(c, d[i] / 255);
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2];
    }
    g.putImageData(data, 0, 0);
    cache.set(hex, hit);
    return hit;
  }

  const urls = new Map();
  function tintedUrl(colour) {
    const hex = toHex(colour);
    if (urls.has(hex)) return urls.get(hex);
    const canvas = tinted(hex);
    if (!canvas) return null;
    const url = canvas.toDataURL('image/png');
    urls.set(hex, url);
    return url;
  }

  ns.cellPaint = { load: load, tinted: tinted, tintedUrl: tintedUrl, toHex: toHex, ramp: ramp, image: function () { return art.img; } };
})(typeof window !== 'undefined' ? window : globalThis);
