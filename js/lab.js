/*
 * Splice: the lab.
 *
 * The game is one room on one screen. The wall carries the props (corkboard, shelf,
 * certificates, clock, radio), the bench carries the lab book and the construct, and
 * the materials (wall tiles, bench wood, cork, clipboard paper, drawer metal) are
 * drawn here a pixel at a time from the Endesga 32 palette, like everything in
 * js/pixelart.js. No image files.
 *
 * It also owns the pop-up boxes: the ideas a level introduces, a level passed, a
 * promotion, an achievement. app.js announces those as events on the document
 * ('splice:briefings', 'splice:result', 'splice:award'); this file only listens.
 *
 * The top half is pure (no window, no document) so the tests can load it in Node.
 */
(function (root) {
  'use strict';

  const pixel = (root.Splice && root.Splice.pixel) ||
    (typeof require === 'function' ? require('./pixelart.js') : null);

  const C = {};
  for (const name of Object.keys(pixel.ENDESGA32)) C[name] = pixel.pack(pixel.ENDESGA32[name]);

  /* ------------------------------------------------------------ drawing kit */

  function Sprite(w, h) {
    const p = new pixel.Pixels(w, h);
    return {
      p: p,
      px: function (x, y, c) { if (c) p.set(x, y, C[c]); },
      rect: function (x, y, rw, rh, c) {
        for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) p.set(x + i, y + j, C[c]);
      },
      line: function (x0, y0, x1, y1, c, dash) {
        let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx + dy, n = 0;
        for (;;) {
          if (!dash || (n++ % 3) < 2) p.set(x0, y0, C[c]);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) { err += dy; x0 += sx; }
          if (e2 <= dx) { err += dx; y0 += sy; }
        }
      },
      /* A dithered halo of light on the empty pixels around a box. */
      halo: function (x, y, rw, rh, c, reach) {
        const r = reach || 2;
        for (let j = y - r; j < y + rh + r; j++) {
          for (let i = x - r; i < x + rw + r; i++) {
            if (i < 0 || j < 0 || i >= w || j >= h) continue;
            if (p.get(i, j)) continue;
            const ox = i < x ? x - i : i >= x + rw ? i - (x + rw - 1) : 0;
            const oy = j < y ? y - j : j >= y + rh ? j - (y + rh - 1) : 0;
            const d = Math.max(ox, oy) / (r + 1);
            if (1 - d > pixel.bayer(i, j) + 0.25) p.set(i, j, C[c]);
          }
        }
      },
    };
  }

  /* ---------------------------------------------------------------- materials */

  /* Subway tiles on the lab wall, dark teal, with ink grout. */
  function wallTexture() {
    const s = Sprite(32, 16);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 32; x++) {
        const offset = Math.floor(y / 8) % 2 ? 8 : 0;
        const tx = (x + offset) % 16;
        const ty = y % 8;
        let c = 'abyss';
        if (tx === 0 || ty === 0) c = 'ink';
        else if (ty === 1 && tx < 12) c = pixel.hash(x, y, 4) > 0.35 ? 'pine' : 'abyss';
        else if (tx === 15 || ty === 7) c = 'panel';
        else if (pixel.hash(x, y, 9) > 0.97) c = 'pine';
        s.px(x, y, c);
      }
    }
    return s.p;
  }

  /* The bench top: warm planks with grain, a lit edge and a seam. */
  function woodTexture() {
    const s = Sprite(64, 16);
    for (let y = 0; y < 16; y++) {
      const phase = Math.floor(pixel.hash(0, y >> 1, 21) * 40);
      for (let x = 0; x < 64; x++) {
        let c = 'leather';
        const n = pixel.hash(x, y, 5);
        if (y % 8 === 7) c = 'umber';
        else if (y % 8 === 0) c = 'fawn';
        else if ((x + phase) % 29 < 3 && y % 8 > 2 && y % 8 < 6) c = 'umber';
        else if (n > 0.9) c = 'fawn';
        else if (n < 0.06) c = 'clay';
        s.px(x, y, c);
      }
    }
    return s.p;
  }

  function corkTexture() {
    const s = Sprite(32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = pixel.hash(x, y, 12);
        s.px(x, y, n > 0.93 ? 'leather' : n > 0.72 ? 'fawn' : n < 0.012 ? 'umber' : n < 0.06 ? 'clay' : 'tan');
      }
    }
    return s.p;
  }

  /* Clipboard paper: warm sand, ruled faintly every eight pixels. */
  function paperTexture() {
    const s = Sprite(32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const n = pixel.hash(x, y, 31);
        s.px(x, y, y % 8 === 7 ? 'blush' : n > 0.985 ? 'blush' : 'sand');
      }
    }
    return s.p;
  }

  /* Brushed metal for the parts drawer. */
  function metalTexture() {
    const s = Sprite(32, 32);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const streak = pixel.hash(Math.floor(x / 7), y, 44);
        const n = pixel.hash(x, y, 45);
        s.px(x, y, streak > 0.86 ? 'steel' : n < 0.03 ? 'panel' : 'slate');
      }
    }
    return s.p;
  }

  /* ------------------------------------------------------------------ props */

  /* The corkboard, with three level cards pinned up and a string between them. */
  function drawMap() {
    const s = Sprite(32, 20);
    s.rect(0, 0, 32, 20, 'ink');
    s.rect(1, 1, 30, 18, 'umber');
    s.rect(1, 1, 30, 1, 'leather');
    for (let y = 2; y < 18; y++) {
      for (let x = 2; x < 30; x++) {
        const n = pixel.hash(x, y, 12);
        s.px(x, y, n > 0.9 ? 'leather' : n > 0.68 ? 'fawn' : 'tan');
      }
    }
    const notes = [[4, 4, 8, 6], [13, 10, 8, 6], [22, 4, 6, 7]];
    s.line(8, 4, 17, 10, 'rust', true);
    s.line(17, 10, 25, 4, 'rust', true);
    for (const n of notes) {
      s.rect(n[0] + 1, n[1] + n[3], n[2], 1, 'umber');
      s.rect(n[0] + n[2], n[1] + 1, 1, n[3], 'umber');
      s.rect(n[0], n[1], n[2], n[3], 'sand');
      for (let ly = n[1] + 2; ly < n[1] + n[3] - 1; ly += 2) s.rect(n[0] + 1, ly, n[2] - 2, 1, 'fawn');
      const pin = n[0] + (n[2] >> 1);
      s.px(pin, n[1], 'red');
      s.px(pin, n[1] - 1, 'coral');
      s.px(pin + 1, n[1] + 1, 'wine');
    }
    s.px(24, 8, 'gold'); s.px(25, 8, 'lemon'); s.px(24, 9, 'orange'); s.px(25, 9, 'gold');
    return s.p;
  }

  /* A wall shelf of jars, each glowing its own colour. */
  function drawShelf() {
    const s = Sprite(32, 20);
    /* brackets and plank */
    s.rect(5, 17, 2, 3, 'ink'); s.rect(25, 17, 2, 3, 'ink');
    s.rect(1, 14, 30, 1, 'tan');
    s.rect(1, 15, 30, 2, 'leather');
    s.rect(1, 17, 30, 1, 'umber');
    s.px(0, 14, 'ink'); s.px(31, 14, 'ink');
    /* a jar of green */
    s.rect(3, 5, 7, 2, 'steel'); s.rect(3, 5, 7, 1, 'mist');
    s.rect(3, 7, 1, 7, 'mist'); s.rect(9, 7, 1, 7, 'steel'); s.rect(4, 13, 5, 1, 'paper');
    s.rect(4, 7, 5, 3, 'abyss');
    s.rect(4, 10, 5, 3, 'green'); s.rect(4, 10, 5, 1, 'lemon'); s.px(5, 12, 'moss'); s.px(7, 11, 'white');
    /* a flask of cyan */
    s.rect(14, 3, 3, 1, 'mist'); s.rect(15, 4, 1, 4, 'navy'); s.px(14, 4, 'mist'); s.px(16, 4, 'steel');
    s.rect(14, 5, 1, 3, 'mist'); s.rect(16, 5, 1, 3, 'steel');
    for (let y = 8; y < 14; y++) {
      const half = 1 + ((y - 8) >> 1) + 1;
      s.rect(15 - half, y, half * 2 + 1, 1, y < 10 ? 'navy' : y === 10 ? 'white' : 'cyan');
      s.px(15 - half, y, 'mist'); s.px(15 + half, y, 'steel');
    }
    s.px(15, 12, 'white'); s.px(13, 11, 'sky');
    /* a jar of orange */
    s.rect(21, 7, 6, 2, 'steel'); s.rect(21, 7, 6, 1, 'mist');
    s.rect(21, 9, 1, 5, 'mist'); s.rect(26, 9, 1, 5, 'steel');
    s.rect(22, 9, 4, 1, 'abyss');
    s.rect(22, 10, 4, 4, 'orange'); s.rect(22, 10, 4, 1, 'gold'); s.px(23, 12, 'lemon'); s.px(24, 13, 'rust');
    /* their light on the wall */
    s.halo(4, 10, 5, 3, 'moss', 2);
    s.halo(12, 9, 7, 4, 'navy', 2);
    s.halo(22, 10, 4, 3, 'rust', 2);
    return s.p;
  }

  /* Two frames: a certificate with a seal, and a photograph of a glowing cell. */
  function drawFrames() {
    const s = Sprite(32, 20);
    function frame(x, y, w, h) {
      s.rect(x, y, w, h, 'ink');
      s.rect(x + 1, y + 1, w - 2, h - 2, 'orange');
      s.rect(x + 1, y + 1, w - 2, 1, 'lemon');
      s.rect(x + 1, y + 1, 1, h - 2, 'gold');
      s.rect(x + 2, y + 2, w - 4, h - 4, 'ink');
    }
    frame(1, 1, 14, 17);
    s.rect(3, 3, 10, 13, 'sand');
    s.rect(5, 5, 6, 1, 'umber');
    for (let y = 7; y < 13; y += 2) s.rect(4, y, 8, 1, 'fawn');
    s.rect(9, 12, 3, 3, 'red'); s.px(9, 12, 'coral'); s.px(11, 14, 'wine'); s.px(10, 15, 'wine');
    frame(17, 4, 14, 13);
    s.rect(19, 6, 10, 9, 'abyss');
    s.rect(22, 9, 4, 3, 'green'); s.rect(23, 8, 2, 5, 'green');
    s.px(23, 9, 'lemon'); s.px(24, 10, 'white');
    s.px(21, 10, 'moss'); s.px(26, 10, 'moss'); s.px(24, 7, 'pine'); s.px(23, 13, 'pine');
    return s.p;
  }

  /*
   * The lab clock. `o.running` gives it a lit face and a sweeping red hand (a
   * speedrun is on); `o.chaos` hangs a hazard sign under it (chaos is switched on).
   */
  function drawClock(o) {
    const opts = o || {};
    const s = Sprite(32, 20);
    const cx = 15.5, cy = 9.5;
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 32; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 9.6) continue;
        if (d > 8.6) s.px(x, y, 'ink');
        else if (d > 7.4) s.px(x, y, y < cy ? 'mist' : 'steel');
        else if (d > 6.6) s.px(x, y, 'ink');
        else s.px(x, y, opts.running ? (d < 3 ? 'white' : 'lemon') : (d > 5.5 && y > cy ? 'paper' : 'white'));
      }
    }
    s.px(15, 3, 'ink'); s.px(16, 3, 'ink'); s.px(15, 16, 'ink'); s.px(16, 16, 'ink');
    s.px(9, 9, 'ink'); s.px(9, 10, 'ink'); s.px(22, 9, 'ink'); s.px(22, 10, 'ink');
    s.line(15, 10, 15, 5, 'ink');
    s.line(16, 10, 19, 12, 'ink');
    const a = opts.angle || 0.9;
    s.line(15, 9, Math.round(15.5 + Math.sin(a) * 5.5), Math.round(9.5 - Math.cos(a) * 5.5), 'red');
    s.px(15, 9, 'red'); s.px(16, 10, 'wine');
    if (opts.chaos) {
      for (let y = 0; y < 8; y++) s.rect(28 - (y >> 1), 12 + y, (y >> 1) * 2 + 1, 1, y === 7 ? 'ink' : 'gold');
      s.px(28, 14, 'ink'); s.px(28, 15, 'ink'); s.px(28, 17, 'ink');
      s.halo(25, 12, 7, 8, 'rust', 1);
    }
    return s.p;
  }

  /* A valve radio, its dial lit. Sound, colours and keys live behind it. */
  function drawRadio(o) {
    const s = Sprite(32, 20);
    /* The aerial's tip blinks while the set is idling (o.blink). */
    s.line(23, 6, 29, 0, 'mist'); s.px(29, 0, o && o.blink ? 'gold' : 'lemon');
    if (o && o.blink) s.px(28, 0, 'orange');
    s.rect(2, 6, 28, 14, 'ink');
    s.rect(3, 7, 26, 12, 'clay');
    s.rect(3, 7, 26, 1, 'tan');
    s.rect(3, 17, 26, 1, 'rust'); s.rect(3, 18, 26, 1, 'umber');
    s.rect(5, 9, 10, 7, 'umber');
    for (let y = 10; y < 15; y += 2) for (let x = 6; x < 14; x += 2) s.px(x, y, 'plum');
    s.rect(17, 9, 10, 4, 'ink');
    s.rect(18, 10, 8, 2, 'navy'); s.px(19, 10, 'sky'); s.px(23, 11, 'sky');
    s.rect(21, 9, 1, 4, 'cyan');
    s.halo(17, 9, 10, 4, 'sky', 1);
    s.rect(18, 14, 3, 3, 'ink'); s.px(19, 15, 'mist');
    s.rect(23, 14, 3, 3, 'ink'); s.px(24, 15, 'mist');
    s.px(27, 8, 'green');
    return s.p;
  }

  /* The lab book, lying on the bench: a marbled notebook with a pencil across it. */
  function drawBook() {
    const s = Sprite(40, 28);
    s.rect(5, 6, 32, 21, 'plum'); /* its shadow on the wood */
    s.rect(3, 3, 32, 22, 'ink');
    s.rect(4, 4, 30, 20, 'ink');
    for (let y = 4; y < 24; y++) {
      for (let x = 8; x < 34; x++) {
        const n = pixel.noise(x * 1.6, y * 1.6, 3, 8);
        s.px(x, y, n > 0.62 ? 'paper' : n > 0.5 ? 'steel' : n > 0.44 ? 'panel' : 'ink');
      }
    }
    s.rect(4, 4, 4, 20, 'panel'); s.rect(7, 4, 1, 20, 'ink');
    s.rect(35, 4, 1, 21, 'sand'); s.rect(4, 25, 31, 1, 'sand'); s.px(35, 25, 'fawn');
    s.rect(14, 9, 14, 8, 'ink');
    s.rect(15, 10, 12, 6, 'white');
    s.rect(16, 11, 10, 1, 'navy'); s.rect(16, 13, 7, 1, 'mist'); s.rect(16, 14, 9, 1, 'mist');
    /* the pencil */
    for (let i = 0; i < 16; i++) {
      const x = 22 + i, y = 25 - Math.round(i * 0.7);
      const c = i < 2 ? 'ink' : i < 4 ? 'tan' : i < 13 ? 'gold' : i < 14 ? 'mist' : 'coral';
      s.px(x, y, c);
      s.px(x, y + 1, i < 2 ? 'ink' : i < 4 ? 'fawn' : i < 13 ? 'orange' : i < 14 ? 'steel' : 'red');
    }
    return s.p;
  }

  /* A lab coat on a hook by the door: who is playing, and the save file. */
  function drawCoat() {
    const s = Sprite(32, 20);
    s.rect(6, 0, 20, 2, 'umber'); s.rect(6, 0, 20, 1, 'leather'); s.px(6, 0, 'ink'); s.px(25, 1, 'ink');
    s.rect(15, 2, 2, 2, 'steel'); s.px(15, 2, 'mist');
    for (let y = 4; y < 20; y++) {
      const half = Math.min(9, 3 + ((y - 4) >> 0));
      const left = 16 - half, right = 15 + half;
      s.rect(left, y, right - left + 1, 1, 'white');
      s.px(left, y, 'ink'); s.px(right, y, 'ink');
      s.px(left + 1, y, 'paper'); s.px(right - 1, y, 'mist');
    }
    for (let y = 5; y < 12; y++) { s.px(16 - (11 - y) / 2 | 0, y, 'mist'); s.px(15 + (11 - y) / 2 | 0, y, 'mist'); }
    s.rect(15, 5, 2, 15, 'paper'); s.rect(15, 12, 1, 8, 'mist');
    s.px(15, 13, 'steel'); s.px(15, 16, 'steel');
    s.rect(19, 13, 4, 3, 'paper'); s.rect(19, 13, 4, 1, 'mist');
    s.px(20, 11, 'cyan'); s.px(20, 12, 'navy'); s.px(21, 12, 'red'); s.px(21, 11, 'coral');
    s.rect(10, 9, 3, 2, 'gold'); s.px(10, 9, 'lemon');
    return s.p;
  }

  /* An old brass till, its drawer just open on the coins. */
  function drawTill() {
    const s = Sprite(32, 20);
    s.rect(9, 1, 14, 6, 'ink'); s.rect(10, 2, 12, 4, 'abyss');
    s.rect(11, 3, 2, 2, 'green'); s.rect(14, 3, 2, 2, 'green'); s.rect(17, 3, 2, 2, 'lemon'); s.px(20, 3, 'green');
    s.halo(10, 2, 12, 4, 'pine', 1);
    s.rect(5, 7, 22, 9, 'ink');
    s.rect(6, 8, 20, 7, 'gold'); s.rect(6, 8, 20, 1, 'lemon'); s.rect(6, 14, 20, 1, 'orange');
    for (let x = 8; x < 24; x += 3) { s.px(x, 10, 'umber'); s.px(x, 12, 'umber'); s.px(x + 1, 10, 'rust'); }
    s.rect(3, 16, 26, 4, 'ink'); s.rect(4, 16, 24, 3, 'umber'); s.rect(4, 16, 24, 1, 'leather');
    s.rect(11, 17, 3, 1, 'lemon'); s.rect(16, 17, 2, 1, 'gold'); s.px(20, 17, 'lemon');
    return s.p;
  }

  /* The noticeboard: a visitor's card, a job slip and a photo. */
  function drawBoard() {
    const s = Sprite(32, 20);
    s.rect(1, 1, 30, 18, 'ink'); s.rect(2, 2, 28, 16, 'navy'); s.rect(2, 2, 28, 1, 'sky');
    for (let y = 3; y < 18; y++) for (let x = 3; x < 29; x++) if (pixel.hash(x, y, 77) > 0.9) s.px(x, y, 'slate');
    s.rect(4, 4, 8, 9, 'white'); s.rect(5, 5, 6, 4, 'coral'); s.rect(7, 6, 2, 2, 'blush'); s.rect(5, 10, 6, 1, 'mist');
    s.rect(14, 5, 7, 10, 'sand'); for (let y = 7; y < 14; y += 2) s.rect(15, y, 5, 1, 'fawn'); s.px(17, 5, 'red');
    s.rect(23, 7, 6, 6, 'paper'); s.rect(24, 8, 4, 4, 'abyss'); s.px(25, 9, 'green'); s.px(26, 10, 'lemon');
    s.px(8, 4, 'gold'); s.px(26, 7, 'red');
    return s.p;
  }

  /*
   * The glow-off dish: two creatures in one plate, one green and one red, leaning in.
   * It is the only prop with two things in it, which is the point of the thing.
   */
  /*
   * The bottom drawer of the old filing cabinet, stuck shut for years and open now.
   * It only hangs on the wall once the first secret has been found.
   */
  function drawDrawer() {
    const s = Sprite(32, 20);
    s.rect(3, 2, 26, 17, 'ink');
    s.rect(4, 3, 24, 15, 'umber');
    s.rect(4, 3, 24, 1, 'tan');
    /* Two shut drawers above, and the open one at the bottom. */
    s.rect(6, 5, 20, 4, 'plum');
    s.rect(6, 5, 20, 1, 'umber');
    s.rect(13, 7, 6, 1, 'tan');
    s.rect(6, 10, 20, 3, 'plum');
    s.rect(6, 10, 20, 1, 'umber');
    s.rect(13, 11, 6, 1, 'tan');
    /* The open one, pulled out, with something gold in it. */
    s.rect(5, 14, 22, 5, 'slate');
    s.rect(5, 14, 22, 1, 'steel');
    s.rect(6, 15, 20, 3, 'abyss');
    s.rect(9, 16, 5, 2, 'gold');
    s.rect(16, 16, 4, 2, 'lemon');
    s.px(22, 17, 'cyan');
    return s.p;
  }

  function drawDish() {
    const s = Sprite(32, 20);
    /* The plate, seen at an angle: a ring of glass with a shallow shadow under it. */
    s.rect(4, 16, 24, 2, 'ink');
    s.rect(3, 6, 26, 11, 'panel');
    s.rect(3, 6, 26, 1, 'steel');
    s.rect(3, 16, 26, 1, 'slate');
    s.rect(4, 7, 24, 9, 'abyss');
    s.px(3, 6, 'ink'); s.px(28, 6, 'ink'); s.px(3, 16, 'ink'); s.px(28, 16, 'ink');
    /* The broth, and the rim light along the near edge. */
    s.rect(5, 8, 22, 7, 'navy');
    s.rect(5, 14, 22, 1, 'slate');

    /* Two creatures, nose to nose. */
    s.rect(8, 10, 6, 3, 'green');
    s.rect(8, 10, 6, 1, 'lemon');
    s.px(13, 11, 'white');
    s.px(7, 10, 'moss'); s.px(6, 11, 'moss'); s.px(7, 12, 'moss');
    s.rect(18, 10, 6, 3, 'red');
    s.rect(18, 10, 6, 1, 'coral');
    s.px(18, 11, 'white');
    s.px(24, 10, 'wine'); s.px(25, 11, 'wine'); s.px(24, 12, 'wine');
    /* The spark between them, and the light each throws on the broth. */
    s.px(15, 10, 'lemon'); s.px(16, 11, 'white'); s.px(15, 12, 'coral');
    s.halo(8, 10, 6, 3, 'moss', 2);
    s.halo(18, 10, 6, 3, 'wine', 2);
    return s.p;
  }

  /*
   * The gel tank: a blue-lit box of buffer with four lanes of bands glowing in it.
   * The puzzle bench lives behind it.
   */
  function drawTank() {
    const s = Sprite(32, 20);
    /* the lid, tilted back, and the tank itself */
    s.rect(3, 2, 26, 2, 'ink'); s.rect(4, 2, 24, 1, 'steel');
    s.rect(2, 4, 28, 15, 'ink');
    s.rect(3, 5, 26, 13, 'navy');
    s.rect(3, 5, 26, 1, 'sky');
    /* the buffer, a touch lighter near the surface */
    s.rect(4, 7, 24, 10, 'abyss');
    for (let x = 4; x < 28; x++) if (pixel.hash(x, 7, 17) > 0.6) s.px(x, 7, 'pine');
    /* four lanes of bands, the ladder on the left */
    const lanes = [6, 12, 18, 24];
    const rows = [[9, 11, 14], [9, 13], [9, 12, 15], [9, 14]];
    lanes.forEach(function (x, i) {
      s.rect(x, 8, 4, 1, 'slate'); /* the well */
      for (const y of rows[i]) {
        s.rect(x, y, 4, 1, i === 0 ? 'lemon' : 'green');
        s.rect(x, y + 1, 4, 1, i === 0 ? 'gold' : 'moss');
        s.halo(x, y, 4, 1, i === 0 ? 'orange' : 'pine', 1);
      }
    });
    /* the electrodes: red one end, black the other */
    s.rect(1, 6, 2, 2, 'red'); s.px(1, 6, 'coral');
    s.rect(29, 6, 2, 2, 'ink'); s.px(30, 6, 'steel');
    return s.p;
  }


  /* --------------------------------------------------------------- the rooms */

  /*
   * The door onto the corridor: the prop that opens the rooms of the lab. Ajar, with
   * the corridor light on the floor, because there is more of the building to come.
   */
  function drawDoor() {
    const s = Sprite(32, 20);
    s.rect(4, 0, 24, 20, 'ink');
    s.rect(5, 1, 22, 19, 'umber');
    s.rect(5, 1, 22, 1, 'leather');
    s.rect(7, 3, 8, 7, 'panel'); /* the glass pane */
    s.rect(8, 4, 6, 5, 'abyss');
    s.rect(8, 4, 6, 1, 'steel');
    s.px(10, 6, 'cyan'); s.px(12, 7, 'sky');
    s.rect(7, 12, 8, 4, 'leather'); s.rect(7, 12, 8, 1, 'tan'); /* the lower panel */
    s.rect(17, 9, 2, 2, 'gold'); s.px(17, 9, 'lemon'); /* the handle */
    /* the door standing open, and the light coming through the gap */
    s.rect(20, 1, 1, 19, 'plum');
    s.rect(21, 2, 6, 17, 'lemon');
    s.rect(21, 2, 6, 1, 'white');
    for (let y = 3; y < 19; y++) for (let x = 21; x < 27; x++) if (pixel.bayer(x, y) > 0.55) s.px(x, y, 'gold');
    s.rect(27, 1, 1, 19, 'ink');
    /* a plate with a number on it, which is how corridors name things */
    s.rect(9, 17, 6, 2, 'mist'); s.rect(10, 18, 4, 1, 'steel');
    return s.p;
  }

  /* A room vignette: the back wall, the floor, and the light in the room. */
  function Room() {
    const s = Sprite(48, 30);
    s.rect(0, 0, 48, 30, 'ink');
    s.rect(1, 1, 46, 21, 'abyss');
    s.rect(1, 22, 46, 7, 'panel'); /* the floor */
    s.rect(1, 22, 46, 1, 'slate');
    for (let y = 23; y < 29; y++) for (let x = 1; x < 47; x++) if (pixel.hash(x, y, 41) > 0.93) s.px(x, y, 'slate');
    return s;
  }

  /* Your own bench: a window on your side of the room, and a shelf of your own. */
  function drawRoomBench() {
    const s = Room();
    /* the window, and the daylight on the floor under it */
    s.rect(4, 3, 16, 12, 'steel');
    s.rect(5, 4, 14, 10, 'sky');
    s.rect(5, 4, 14, 4, 'cyan');
    s.rect(11, 4, 1, 10, 'steel'); s.rect(5, 9, 14, 1, 'steel');
    s.halo(5, 4, 14, 10, 'navy', 3);
    /* the shelf above the bench, with jars on it */
    s.rect(26, 6, 18, 2, 'umber'); s.rect(26, 6, 18, 1, 'leather');
    for (let i = 0; i < 5; i++) {
      const x = 27 + i * 3;
      s.rect(x, 2, 2, 4, 'slate'); s.rect(x, 3, 2, 3, i % 2 ? 'moss' : 'navy'); s.px(x, 3, 'mist');
    }
    /* the bench itself, with a dish glowing on it */
    s.rect(24, 15, 22, 2, 'leather'); s.rect(24, 15, 22, 1, 'tan');
    s.rect(26, 17, 2, 5, 'umber'); s.rect(42, 17, 2, 5, 'umber');
    s.rect(31, 12, 7, 3, 'panel'); s.rect(32, 13, 5, 2, 'green'); s.halo(32, 13, 5, 2, 'pine', 2);
    /* the nameplate on the edge, which is the whole point of the room */
    s.rect(28, 17, 8, 2, 'gold'); s.rect(29, 18, 6, 1, 'orange');
    return s.p;
  }

  /* The cold room: a steel door at four degrees, frosted, racks behind the glass. */
  function drawRoomCold() {
    const s = Room();
    s.rect(8, 2, 30, 20, 'slate');
    s.rect(9, 3, 28, 19, 'steel');
    s.rect(9, 3, 28, 1, 'mist');
    /* the window, and the racks of boxes through it */
    s.rect(13, 6, 20, 10, 'ink');
    s.rect(14, 7, 18, 8, 'navy');
    for (let r = 0; r < 3; r++) {
      s.rect(14, 7 + r * 3, 18, 1, 'steel');
      for (let i = 0; i < 4; i++) {
        const x = 15 + i * 4;
        s.rect(x, 8 + r * 3, 3, 2, r % 2 ? 'sky' : 'cyan');
        s.px(x, 8 + r * 3, 'white');
      }
    }
    /* frost creeping in from the corners of the glass */
    for (let y = 7; y < 15; y++) {
      for (let x = 14; x < 32; x++) {
        const edge = Math.min(x - 14, 31 - x, y - 7, 14 - y);
        if (edge < 3 && pixel.hash(x, y, 13) > 0.45 + edge * 0.2) s.px(x, y, 'white');
      }
    }
    s.rect(34, 10, 2, 5, 'gold'); s.px(34, 10, 'lemon'); /* the handle */
    /* the coat on the hook outside, because nobody goes in without one */
    s.rect(3, 4, 4, 1, 'umber'); s.rect(3, 5, 4, 9, 'white'); s.rect(3, 5, 1, 9, 'paper');
    s.rect(9, 22, 28, 1, 'mist'); /* the cold spilling under the door */
    return s.p;
  }

  /* The teaching room: a whiteboard, a long bench, and stools that are not yours. */
  function drawRoomTeach() {
    const s = Room();
    /* the whiteboard, with somebody else's circuit on it */
    s.rect(3, 2, 26, 13, 'paper');
    s.rect(4, 3, 24, 11, 'white');
    s.rect(6, 6, 5, 1, 'gold'); s.rect(12, 6, 4, 1, 'cyan'); s.rect(17, 6, 6, 1, 'green');
    s.rect(6, 7, 17, 1, 'steel');
    s.rect(7, 10, 9, 1, 'red'); s.rect(17, 10, 5, 1, 'navy');
    s.px(25, 12, 'mist');
    /* the lectern in the corner, holding every briefing you were ever given */
    s.rect(33, 8, 11, 2, 'leather'); s.rect(34, 7, 9, 1, 'sand');
    s.rect(37, 10, 3, 12, 'umber'); s.rect(35, 21, 7, 1, 'leather');
    s.rect(35, 5, 7, 2, 'white'); s.rect(35, 5, 7, 1, 'paper');
    /* the long bench and the stools along it */
    s.rect(2, 17, 28, 2, 'leather'); s.rect(2, 17, 28, 1, 'tan');
    for (let i = 0; i < 3; i++) {
      const x = 5 + i * 9;
      s.rect(x, 20, 5, 1, 'slate'); s.rect(x + 2, 21, 1, 2, 'steel');
      s.px(x, 21, 'steel'); s.px(x + 4, 21, 'steel');
    }
    return s.p;
  }

  /* The culture room: tanks down the wall, lit from behind, turning slowly. */
  function drawRoomCulture() {
    const s = Room();
    const tanks = [3, 14, 25, 36];
    const colours = ['green', 'cyan', 'gold', 'orchid'];
    const deeps = ['pine', 'navy', 'rust', 'grape'];
    tanks.forEach(function (x, i) {
      s.rect(x, 2, 9, 19, 'ink');
      s.rect(x + 1, 3, 7, 17, 'abyss');
      s.rect(x + 1, 3, 7, 1, 'steel');
      /* the broth, lighter at the top where the light is */
      for (let y = 5; y < 19; y++) {
        for (let k = 0; k < 7; k++) {
          const n = pixel.noise((x + k) * 1.7, y * 1.7, 3 + i, 9);
          s.px(x + 1 + k, y, n > 0.68 ? colours[i] : n > 0.52 ? deeps[i] : 'abyss');
        }
      }
      /* a few cells drifting in it, and the light the tank throws on the room */
      s.px(x + 3, 8 + i, 'white'); s.px(x + 5, 13 - i, 'white'); s.px(x + 2, 16, 'white');
      s.halo(x + 1, 3, 7, 17, deeps[i], 2);
      s.rect(x, 21, 9, 1, 'slate');
    });
    s.rect(1, 22, 46, 1, 'steel');
    return s.p;
  }

  /* The corner office: two windows, a desk, and your name on the door. */
  function drawRoomOffice() {
    const s = Room();
    /* windows on two walls, evening outside */
    s.rect(2, 3, 13, 11, 'steel'); s.rect(3, 4, 11, 9, 'navy');
    s.rect(3, 4, 11, 3, 'grape'); s.rect(3, 10, 11, 3, 'abyss');
    s.px(5, 8, 'lemon'); s.px(11, 6, 'lemon'); s.px(8, 11, 'gold');
    s.rect(8, 4, 1, 9, 'steel'); s.rect(3, 8, 11, 1, 'steel');
    /* the door, with the name on it in cut vinyl */
    s.rect(30, 2, 16, 20, 'umber'); s.rect(31, 3, 14, 19, 'leather');
    s.rect(33, 6, 10, 5, 'white'); s.rect(34, 7, 8, 1, 'ink'); s.rect(34, 9, 6, 1, 'ink');
    s.rect(32, 13, 2, 2, 'gold');
    /* the desk, a lamp on it, and the climb framed on the wall behind */
    s.rect(16, 15, 14, 2, 'leather'); s.rect(16, 15, 14, 1, 'tan');
    s.rect(17, 17, 2, 5, 'umber'); s.rect(27, 17, 2, 5, 'umber');
    s.rect(18, 12, 1, 3, 'steel'); s.rect(17, 11, 4, 1, 'gold'); s.halo(17, 11, 4, 1, 'orange', 2);
    s.rect(22, 11, 6, 4, 'sand'); s.rect(23, 12, 4, 2, 'white');
    for (let i = 0; i < 4; i++) s.px(23 + i, 13, 'gold');
    return s.p;
  }

  const PROPS = {
    door: drawDoor,
    'room-bench': drawRoomBench,
    'room-cold': drawRoomCold,
    'room-teach': drawRoomTeach,
    'room-culture': drawRoomCulture,
    'room-office': drawRoomOffice,
    till: drawTill,
    dish: drawDish,
    drawer: drawDrawer,
    tank: drawTank,
    board: drawBoard,
    coat: drawCoat,
    map: drawMap, shelf: drawShelf, frames: drawFrames, clock: drawClock,
    radio: drawRadio, book: drawBook,
  };

  /* The scale the room is drawn at: 1 when the window is big enough, less when not. */
  const DESIGN = { w: 1280, h: 800 };
  function fitScale(w, h) {
    return Math.max(0.5, Math.min(1, w / DESIGN.w, h / DESIGN.h));
  }

  /*
   * The light a run throws into the room: which colour, and how strongly (0.35-1).
   * Takes creature.colourOf's answer. Colours stay on the --reporter-* variables, so
   * colour-safe glows reach the room too. Null when the cell is dark. Pure.
   */
  function roomGlowFor(look) {
    if (!look || look.colour === 'none' || !(look.glow > 0)) return null;
    const v = function (c) { return 'var(--reporter-' + c + ')'; };
    let colour;
    if (look.colour === 'amber' || look.colour === 'mixed') {
      const cs = (look.colours || []).slice(0, 2);
      if (!cs.length) return null;
      colour = 'color-mix(in oklab, ' + v(cs[0]) + ', ' + v(cs[1] || cs[0]) + ')';
    } else {
      colour = v(look.colour);
    }
    const strength = Math.round((0.35 + 0.65 * Math.min(1, look.glow)) * 100) / 100;
    return { colour: colour, strength: strength };
  }

  /*
   * What a run's report should pop up, if anything. Pure, so the tests can check it.
   * Returns { kind: 'result'|'toast'|null, ... }.
   */
  function noticeFor(report, ranks) {
    if (!report) return null;
    const rankFor = ranks && ranks.rankFor;
    const before = rankFor ? rankFor(report.xpBefore || 0) : null;
    const after = rankFor ? rankFor(report.xpAfter || 0) : null;
    let promoted = null;
    if (before && after && after.name !== before.name) {
      const step = (ranks.RANKS || [])[after.index];
      promoted = { name: after.name, blurb: after.blurb, unlocks: (step && step.unlocks) || [] };
    }
    if (report.passed && report.starsGained > 0 && !report.sandbox && !report.custom) {
      return {
        kind: 'result',
        title: report.title,
        stars: report.stars,
        gained: report.gained,
        badges: report.badges || [],
        missed: report.missed || [],
        promoted: promoted,
        hasNext: !!report.hasNext,
      };
    }
    const toasts = [];
    for (const b of report.badges || []) toasts.push({ title: 'Achievement: ' + b.name, line: b.desc });
    if (promoted) {
      toasts.push({ title: 'Promoted to ' + promoted.name, line: promoted.blurb || '', rank: true });
    }
    return toasts.length
      ? { kind: 'toast', toasts: toasts, promotedToast: !!promoted }
      : null;
  }

  const api = {
    DESIGN: DESIGN,
    PROPS: PROPS,
    wallTexture: wallTexture,
    woodTexture: woodTexture,
    corkTexture: corkTexture,
    paperTexture: paperTexture,
    metalTexture: metalTexture,
    fitScale: fitScale,
    noticeFor: noticeFor,
    roomGlowFor: roomGlowFor,
  };

  /* ===================================================================
     The page. Nothing below runs in Node.
     =================================================================== */

  function browser() {
    const doc = root.document;
    const $ = function (id) { return doc.getElementById(id); };

    function toCanvas(canvas, p) {
      canvas.width = p.w;
      canvas.height = p.h;
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(p.w, p.h);
      new Uint32Array(img.data.buffer).set(p.data);
      ctx.putImageData(img, 0, 0);
    }
    function dataUrl(p) {
      const c = doc.createElement('canvas');
      toCanvas(c, p);
      return 'url("' + c.toDataURL('image/png') + '")';
    }

    function installMaterials() {
      const style = doc.documentElement.style;
      style.setProperty('--tex-wall', dataUrl(wallTexture()));
      style.setProperty('--tex-wood', dataUrl(woodTexture()));
      style.setProperty('--tex-cork', dataUrl(corkTexture()));
      style.setProperty('--tex-paper', dataUrl(paperTexture()));
      style.setProperty('--tex-metal', dataUrl(metalTexture()));
    }

    const clockState = { running: false, chaos: false, angle: 0.9 };
    function paintProps() {
      for (const canvas of doc.querySelectorAll('canvas[data-prop]')) {
        const kind = canvas.dataset.prop;
        const draw = PROPS[kind];
        if (draw) toCanvas(canvas, kind === 'clock' ? draw(clockState) : draw());
      }
    }
    /*
     * The room idles: the wall clock keeps real time a second at a time, and the
     * radio's aerial blinks. Calm effects, or a hidden tab, hold everything still.
     */
    let idleBeat = 0;
    function idle() {
      if (doc.hidden || doc.documentElement.classList.contains('calm')) return;
      idleBeat++;
      if (!clockState.running) {
        clockState.angle = ((Date.now() / 1000) % 60) / 60 * Math.PI * 2;
        paintClock();
      }
      const radio = doc.querySelector('canvas[data-prop="radio"]');
      if (radio) toCanvas(radio, drawRadio({ blink: idleBeat % 4 === 0 }));
    }

    function paintClock() {
      const canvas = doc.querySelector('canvas[data-prop="clock"]');
      if (canvas) toCanvas(canvas, drawClock(clockState));
    }

    /* ---- fitting the room to the window ---- */

    function fit() {
      const z = fitScale(root.innerWidth, root.innerHeight);
      doc.documentElement.style.setProperty('--fit', String(Math.round(z * 1000) / 1000));
    }

    /* ---- the prop dialogs: certificates and clock ---- */

    function wireDialog(buttonId, dialogId) {
      const button = $(buttonId);
      const dialog = $(dialogId);
      if (!button || !dialog || typeof dialog.showModal !== 'function') return;
      button.addEventListener('click', function () {
        if (dialog.open) dialog.close();
        else dialog.showModal();
        const audio = root.Splice.audio;
        if (audio && audio.play) audio.play('press');
      });
      for (const close of dialog.querySelectorAll('[data-close]')) {
        close.addEventListener('click', function () { dialog.close(); });
      }
      /* A click on the dimmed room behind closes it. */
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
      });
    }

    /* Keep the props' little readouts in step with the panels they open. */
    function mirror() {
      const count = $('ach-count');
      const out = $('ach-prop-count');
      if (count && out) {
        const copy = function () { out.textContent = count.textContent; };
        copy();
        new root.MutationObserver(copy).observe(count, { childList: true, characterData: true, subtree: true });
      }
      const time = $('speedrun-time');
      const label = $('chal-prop-label');
      let ticking = null;
      if (time && label) {
        const copy = function () {
          const live = time.classList.contains('is-live');
          label.textContent = live ? time.textContent : 'Challenges';
          label.classList.toggle('is-live', live);
          if (live !== clockState.running) {
            clockState.running = live;
            if (live && !ticking) {
              ticking = root.setInterval(function () { clockState.angle += Math.PI / 15; paintClock(); }, 500);
            } else if (!live && ticking) {
              root.clearInterval(ticking);
              ticking = null;
            }
            paintClock();
          }
        };
        copy();
        new root.MutationObserver(copy).observe(time, {
          childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'],
        });
      }
      const chaos = $('chaos-toggle');
      if (chaos) {
        const copy = function () {
          const on = chaos.getAttribute('aria-pressed') === 'true';
          if (on !== clockState.chaos) { clockState.chaos = on; paintClock(); }
          const prop = $('chal-open');
          if (prop) prop.classList.toggle('is-alarmed', on);
        };
        copy();
        new root.MutationObserver(copy).observe(chaos, { attributes: true, attributeFilter: ['aria-pressed'] });
      }
    }

    /* ================================================== the pop-up boxes */

    const host = $('notices');
    let modal = null;           /* the box open now, if any */
    const queue = [];           /* boxes waiting their turn */
    let lastFocus = null;

    function busy() {
      if (modal) return true;
      return !!doc.querySelector('dialog.prop-dialog[open]');
    }

    function el(tag, cls, text) {
      const e = doc.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }

    function starRow(count, of) {
      const row = el('div', 'notice-stars');
      row.setAttribute('role', 'img');
      row.setAttribute('aria-label', count + ' of ' + of + ' stars');
      for (let i = 0; i < of; i++) {
        const star = el('span', i < count ? 'notice-star is-earned' : 'notice-star');
        star.style.animationDelay = (0.25 + i * 0.28) + 's';
        row.appendChild(star);
      }
      return row;
    }

    /*
     * Open a box. `spec`: { kind, kicker, title, body: [nodes], actions: [{label,
     * primary, run}] }. One box at a time; the rest wait their turn.
     */
    function openBox(spec) {
      if (!host) return;
      if (modal) { queue.push(spec); return; }
      lastFocus = doc.activeElement;
      const wrap = el('div', 'notice-veil');
      const box = el('div', 'notice panel notice-' + (spec.kind || 'info'));
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      const titleId = 'notice-title-' + Date.now();
      box.setAttribute('aria-labelledby', titleId);
      if (spec.kicker) box.appendChild(el('p', 'notice-kicker', spec.kicker));
      const h = el('h2', 'notice-title', spec.title);
      h.id = titleId;
      box.appendChild(h);
      for (const node of spec.body || []) box.appendChild(node);
      const actions = el('div', 'notice-actions');
      let primary = null;
      for (const a of spec.actions || [{ label: 'Got it', primary: true }]) {
        const b = el('button', a.primary ? 'btn btn-run' : 'btn', a.label);
        b.type = 'button';
        b.addEventListener('click', function () {
          closeBox();
          if (a.run) a.run();
        });
        actions.appendChild(b);
        if (a.primary && !primary) primary = b;
      }
      box.appendChild(actions);
      wrap.appendChild(box);
      wrap.addEventListener('click', function (event) { if (event.target === wrap) closeBox(); });
      host.appendChild(wrap);
      modal = { wrap: wrap, box: box };
      (primary || actions.firstChild).focus();
    }

    function closeBox() {
      if (!modal) return;
      modal.wrap.remove();
      modal = null;
      if (queue.length) { openBox(queue.shift()); return; }
      if (lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus();
    }

    doc.addEventListener('keydown', function (event) {
      if (!modal) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeBox(); return; }
      if (event.key === 'Tab') {
        const list = modal.box.querySelectorAll('button');
        if (!list.length) return;
        const first = list[0], last = list[list.length - 1];
        if (event.shiftKey && doc.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && doc.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }, true);

    /* A small card in the corner that goes by itself. For news that needs no answer. */
    function toast(title, line) {
      if (!host) return;
      let tray = host.querySelector('.toasts');
      if (!tray) { tray = el('div', 'toasts'); host.appendChild(tray); }
      const card = el('div', 'toast panel');
      card.appendChild(el('p', 'toast-title', title));
      if (line) card.appendChild(el('p', 'toast-line', root.Splice.words ? root.Splice.words.headline(line) : line));
      tray.appendChild(card);
      root.setTimeout(function () { card.classList.add('is-going'); }, 5200);
      root.setTimeout(function () { card.remove(); }, 5600);
    }

    /* ---- what a level brings: the ideas, and any new part ---- */

    const SEEN_KEY = 'splice.lab.seen.v1';
    function seenLevels() {
      try {
        const raw = JSON.parse(root.localStorage.getItem(SEEN_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
      } catch (e) { return []; }
    }
    function markSeen(level) {
      const list = seenLevels();
      if (list.indexOf(level) === -1) list.push(level);
      try { root.localStorage.setItem(SEEN_KEY, JSON.stringify(list)); } catch (e) { /* private mode */ }
    }

    let briefing = null; /* the level now on the bench, and what it brings */

    /*
     * One idea at a time. A briefing with three ideas and two new parts was five
     * cards of reading at once; now it shows one, with Back and Next beneath it and a
     * count, and the section heading above each card follows the card shown.
     */
    function pageThrough(body) {
      const cards = [];
      for (const node of body) {
        if (node.tagName !== 'UL') continue;
        let heading = body[body.indexOf(node) - 1];
        if (!heading || heading.tagName !== 'H3') heading = null;
        for (const li of node.children) cards.push({ li: li, heading: heading });
      }
      if (cards.length < 2) return;
      let at = 0;
      const pager = el('div', 'notice-pager');
      const back = el('button', 'btn btn-small', '\u25c0 Back');
      const count = el('span', 'notice-count', '');
      const next = el('button', 'btn btn-small', 'Next \u25b6');
      back.type = 'button';
      next.type = 'button';
      count.setAttribute('aria-live', 'polite');
      const show = function () {
        cards.forEach(function (c, i) { c.li.hidden = i !== at; });
        for (const c of cards) if (c.heading) c.heading.hidden = true;
        if (cards[at].heading) cards[at].heading.hidden = false;
        count.textContent = (at + 1) + ' of ' + cards.length;
        back.disabled = at === 0;
        next.disabled = at === cards.length - 1;
      };
      back.addEventListener('click', function () { if (at > 0) { at -= 1; show(); } });
      next.addEventListener('click', function () {
        if (at < cards.length - 1) { at += 1; show(); }
        if (at === cards.length - 1) {
          const go = pager.closest('.notice') && pager.closest('.notice').querySelector('.notice-actions .btn-run');
          if (go) go.focus();
        }
      });
      pager.append(back, count, next);
      body.push(pager);
      show();
    }

    /* One short line (js/words.js), with the rest behind "Why?". */
    function shortLine(text) {
      const words = root.Splice.words;
      const said = words ? words.shorten(text) : { line: text, detail: null };
      const line = el('span', 'notice-idea-line', said.line);
      if (said.detail && root.Splice.why) line.appendChild(root.Splice.why.button(said.detail));
      return line;
    }

    function briefingBox(detail) {
      const body = [];
      if (detail.goal) body.push(el('p', 'notice-goal', detail.goal));
      if (detail.items.length) {
        const list = el('ul', 'notice-ideas');
        for (const item of detail.items) {
          const li = el('li', 'notice-idea');
          li.appendChild(el('span', 'notice-idea-title', item.title));
          li.appendChild(shortLine(item.line));
          if (item.lab && typeof root.Splice.openLabBook === 'function') {
            const more = el('button', 'btn btn-quiet btn-small', 'Read more in the lab book');
            more.type = 'button';
            more.addEventListener('click', function () {
              closeBox();
              root.Splice.openLabBook(item.lab);
            });
            li.appendChild(more);
          }
          list.appendChild(li);
        }
        body.push(list);
      }
      if (detail.parts.length) {
        body.push(el('h3', 'notice-sub', 'New in the drawer'));
        const list = el('ul', 'notice-parts');
        for (const part of detail.parts) {
          const li = el('li', 'notice-part notice-part-' + part.type);
          li.appendChild(el('span', 'notice-idea-title', part.name));
          li.appendChild(shortLine(part.desc));
          list.appendChild(li);
        }
        body.push(list);
      }
      pageThrough(body);
      openBox({
        kind: 'brief',
        kicker: 'Level ' + detail.level + (detail.items.length ? ', new ideas' : ', new parts'),
        title: detail.title,
        body: body,
        actions: [{ label: 'To the bench', primary: true }],
      });
    }

    function onBench() {
      const columns = $('columns');
      const title = $('title');
      return columns && !columns.hidden && !(title && !title.hidden);
    }

    /* Show the level's box once, the first time the bench is in view for it. */
    function maybeBrief() {
      if (!briefing || briefing.shown) return;
      if (!briefing.items.length && !briefing.parts.length) return;
      if (!onBench()) return;
      briefing.shown = true;
      if (seenLevels().indexOf(briefing.level) !== -1) return;
      markSeen(briefing.level);
      /* The coach teaches its own levels; the box stays one click away under New here. */
      const coach = root.Splice.tutorial;
      if (coach && coach.coaching && coach.coaching(briefing.level)) return;
      briefingBox(briefing);
    }

    /* The New here strip on the clipboard reopens the box at any time. */
    function againButton() {
      const box = $('briefings');
      if (!box) return;
      let again = box.querySelector('.briefings-again');
      if (!again) {
        again = el('button', 'btn btn-quiet briefings-again');
        again.type = 'button';
        again.addEventListener('click', function () { if (briefing) briefingBox(briefing); });
        box.appendChild(again);
      }
      const n = briefing ? briefing.items.length : 0;
      again.textContent = n === 1 ? 'New here: 1 idea' : 'New here: ' + n + ' ideas';
    }

    doc.addEventListener('splice:briefings', function (event) {
      const d = event.detail || {};
      briefing = {
        level: d.level, title: d.title || '', goal: d.goal || '',
        items: d.items || [], parts: d.parts || [], shown: false,
      };
      againButton();
      root.setTimeout(maybeBrief, 60);
    });

    /* ---- the cell's light in the room ---- */

    /*
     * A lit run spills its colour over the bench: the scope's frame catches it and a
     * wash of light falls across the room. It comes up as the cell fills, and goes
     * when the construct is changed, since the light no longer belongs to it.
     */
    let glowTimer = null;
    let litStrip = null;
    function setRoomGlow(g, strip) {
      const html = doc.documentElement;
      root.clearTimeout(glowTimer);
      html.classList.remove('room-lit');
      litStrip = null;
      if (!g) return;
      html.style.setProperty('--room-glow', g.colour);
      html.style.setProperty('--room-glow-k', String(g.strength));
      glowTimer = root.setTimeout(function () {
        html.classList.add('room-lit');
        litStrip = strip ? strip.textContent : null;
      }, 450);
    }
    function wireRoomGlow() {
      const strip = $('strip');
      doc.addEventListener('splice:run', function (event) {
        const C = root.Splice.creature;
        const d = event.detail || {};
        const look = C && d.result ? C.colourOf(d.result.final) : null;
        setRoomGlow(roomGlowFor(look), strip);
      });
      if (strip) {
        new root.MutationObserver(function () {
          if (litStrip !== null && strip.textContent !== litStrip) setRoomGlow(null);
        }).observe(strip, { childList: true, subtree: true, characterData: true });
      }
      const map = $('map');
      if (map) {
        new root.MutationObserver(function () { if (!map.hidden) setRoomGlow(null); })
          .observe(map, { attributes: true, attributeFilter: ['hidden'] });
      }
    }

    /* ---- a run's result ---- */

    doc.addEventListener('splice:result', function (event) {
      const ranks = root.Splice.ranks;
      const n = noticeFor(event.detail, ranks);
      if (!n) return;
      if (n.kind === 'toast') {
        /* The rooms play a promotion as a scene of its own, so do not also toast it. */
        const scened = !!(root.Splice.roomsUI && n.promotedToast);
        for (const t of n.toasts) {
          if (scened && t.rank) continue;
          toast(t.title, t.line);
        }
        return;
      }
      const body = [starRow(n.stars, 3)];
      const lines = el('ul', 'notice-lines');
      if (n.gained) lines.appendChild(el('li', 'notice-xp', '+' + n.gained + ' XP'));
      /* One badge gets its reason; several fold into one line so the box stays short. */
      if (n.badges.length === 1) {
        lines.appendChild(el('li', 'notice-badge', 'Achievement: ' + n.badges[0].name + '. ' + n.badges[0].desc));
      } else if (n.badges.length > 1) {
        lines.appendChild(el('li', 'notice-badge', n.badges.length + ' achievements: ' +
          n.badges.map(function (b) { return b.name; }).join(', ') + '.'));
      }
      if (n.promoted) {
        const unlocks = (n.promoted.unlocks || []).map(function (u) { return u.name; });
        lines.appendChild(el('li', 'notice-rank', 'Promoted to ' + n.promoted.name + '!' +
          (unlocks.length ? ' You get ' + unlocks.join(' and ').toLowerCase() + '.' : '')));
      }
      for (const m of n.missed) lines.appendChild(el('li', 'notice-missed', 'Next star: ' + m + '.'));
      body.push(lines);
      const actions = [];
      const advance = $('advance');
      if (n.hasNext && advance) {
        actions.push({ label: 'Next level', primary: true, run: function () { advance.click(); } });
      } else {
        const toMap = $('to-map');
        actions.push({ label: 'To the map', primary: true, run: function () { if (toMap) toMap.click(); } });
      }
      actions.push({ label: n.stars < 3 ? 'Try for more stars' : 'Keep tinkering' });
      /* Let the run play out first: the lit cell is the reward, the box comes after. */
      afterRun(function () {
        openBox({ kind: 'result', kicker: 'Level passed', title: n.title, body: body, actions: actions });
      });
    });

    function afterRun(fn, waited) {
      const app = root.Splice.app;
      const t = waited || 0;
      if (t < 20000 && app && app.isRunning && app.isRunning()) {
        root.setTimeout(function () { afterRun(fn, t + 250); }, 250);
      } else root.setTimeout(fn, t ? 700 : 0);
    }

    /* ---- an achievement earned between runs ---- */

    doc.addEventListener('splice:award', function (event) {
      const d = event.detail || {};
      for (const b of d.earned || []) toast('Achievement: ' + b.name, b.desc);
    });

    /* ---- start ---- */

    function init() {
      installMaterials();
      paintProps();
      fit();
      root.addEventListener('resize', fit);
      wireDialog('ach-open', 'ach-dialog');
      wireDialog('chal-open', 'chal-dialog');
      wireDialog('board-open', 'board-dialog');
      mirror();
      wireRoomGlow();
      root.setInterval(idle, 1000);
      /* The bench coming into view (from the map, or past the title) is when a
         level's box can show. */
      const watch = new root.MutationObserver(function () { root.setTimeout(maybeBrief, 60); });
      for (const id of ['columns', 'title']) {
        const node = $(id);
        if (node) watch.observe(node, { attributes: true, attributeFilter: ['hidden'] });
      }
      /* Settings can swap the glow colours, so repaint the props with them. */
      doc.addEventListener('splice:settings', paintProps);
    }

    /* Painting a sprite onto a canvas, for the add-ons that draw their own props. */
    api.paint = toCanvas;
    api.busy = busy;
    api.show = openBox;
    api.close = closeBox;
    api.toast = toast;
    api.fit = fit;

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
    else init();
  }

  root.Splice = root.Splice || {};
  root.Splice.lab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root.document && root.MutationObserver) browser();
})(typeof globalThis !== 'undefined' ? globalThis : this);
