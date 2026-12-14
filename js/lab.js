/*
 * Splice: the lab.
 *
 * The materials (wall tiles, bench wood, cork, clipboard paper, drawer metal), the
 * lab book on the bench and the pictures of the rank rooms are drawn here a pixel at
 * a time from the Endesga 32 palette, like everything in js/pixelart.js. The old
 * one-screen lab's wall of props is gone: the walkable lab opens each screen through
 * js/actions.js, and the badge wall, clock and noticeboard dialogs register there.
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

  /* --------------------------------------------------------------- the rooms */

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
    'room-bench': drawRoomBench,
    'room-cold': drawRoomCold,
    'room-teach': drawRoomTeach,
    'room-culture': drawRoomCulture,
    'room-office': drawRoomOffice,
    book: drawBook,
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
    const before = !rankFor ? null : typeof report.rankBefore === 'number'
      ? { index: report.rankBefore, name: (ranks.RANKS[report.rankBefore] || {}).name } : rankFor(report.xpBefore || 0);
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

    function paintProps() {
      for (const canvas of doc.querySelectorAll('canvas[data-prop]')) {
        const draw = PROPS[canvas.dataset.prop];
        if (draw) toCanvas(canvas, draw());
      }
    }
    /* ---- fitting the room to the window ---- */

    function fit() {
      const z = fitScale(root.innerWidth, root.innerHeight);
      doc.documentElement.style.setProperty('--fit', String(Math.round(z * 1000) / 1000));
    }

    /* ---- the dialogs the room opens by name: badges, clock, noticeboard ---- */

    function wireDialog(action, dialogId) {
      const dialog = $(dialogId);
      const actions = root.Splice.actions;
      if (!dialog || !actions || typeof dialog.showModal !== 'function') return;
      actions.register(action, function () {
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
      /* A level-passed box speaks first; the rest wait behind it, in the order they came. */
      if (modal) { if (spec.kind === 'result') queue.unshift(spec); else queue.push(spec); return; }
      if (boxDue && spec.kind !== 'result') { queue.push(spec); return; }
      /* One box at a time: wait for a story scene to finish before opening. */
      const scene = doc.getElementById('arc-scene');
      if (scene && scene.open) {
        if (spec.kind === 'result') queue.unshift(spec); else queue.push(spec);
        scene.addEventListener('close', drain, { once: true });
        return;
      }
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
        /* What a button opens comes before the boxes already waiting, so a story's
           next page follows its last one instead of trading places with another story. */
        b.addEventListener('click', function () {
          const waiting = spec.kind === 'scene' ? queue.splice(0) : [];
          closeBox();
          if (a.run) a.run();
          queue.push.apply(queue, waiting);
          const room = doc.querySelector('dialog.prop-dialog[open]');
          if (room) room.addEventListener('close', drain, { once: true });
          else drain();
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
      /* js/juice.js dresses the big ones: stars stamped in, a promotion's fanfare. */
      doc.dispatchEvent(new root.CustomEvent('splice:box', { detail: { kind: spec.kind || 'info', kicker: spec.kicker || '', box: box, veil: wrap } }));
    }

    /* Open the next waiting box, unless one is up or a level-passed box is due first. */
    function drain() {
      if (!modal && !boxDue && queue.length) openBox(queue.shift());
    }

    function closeBox() {
      if (!modal) return;
      modal.wrap.remove();
      modal = null;
      if (queue.length && !boxDue) { drain(); return; }
      if (heldToasts.length) root.setTimeout(flushToasts, 400);
      if (lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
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
    /* Toasts wait while a box is open, so only one thing talks at once (rule 10). */
    const heldToasts = [];
    let boxDue = false;     // a level-passed box is waiting for the run to finish
    function flushToasts() {
      if (modal || boxDue || !heldToasts.length) return;
      const t = heldToasts.shift();
      toast(t[0], t[1]);
      if (heldToasts.length) root.setTimeout(flushToasts, 1200);
    }
    function toast(title, line) {
      if (!host) return;
      const app = root.Splice.app;
      const scene = doc.getElementById('arc-scene');
      if (modal || boxDue || (scene && scene.open) || (app && app.isRunning && app.isRunning())) {
        heldToasts.push([title, line]);
        if (!modal && !boxDue) root.setTimeout(flushToasts, 800);
        return;
      }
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
        next.hidden = at === cards.length - 1;    // the last card's way on is To the bench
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
    function shortLine(item) {
      const words = root.Splice.words;
      const said = words ? words.ideaLine(item) : { line: item.line, detail: null };
      const line = el('span', 'notice-idea-line', said.line);
      if (said.detail && root.Splice.why) line.appendChild(root.Splice.why.button(said.detail));
      return line;
    }

    function briefingBox(detail) {
      const body = [];
      /* The goal is on the strip the moment the box closes, so the box keeps to the ideas. */
      if (detail.items.length) {
        const list = el('ul', 'notice-ideas');
        for (const item of detail.items) {
          const li = el('li', 'notice-idea');
          li.appendChild(el('span', 'notice-idea-title', item.title));
          li.appendChild(shortLine(item));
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
      /* The drawer marks its new parts itself; one line says to look, not a page each. */
      const n = detail.parts.length;
      const parts = n === 1 ? 'one new part' : n + ' new parts';
      if (n && !detail.items.length) body.push(el('p', 'notice-new', 'The drawer has ' + parts + ', marked with a dot.'));
      pageThrough(body);
      openBox({
        kind: 'brief',
        kicker: 'Level ' + detail.level + (n && detail.items.length ? ', ' + parts : ''),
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
      /* One line (rule 10): XP, achievements, the next star. The rest behind "Why?". */
      const W = root.Splice.words;
      const full = [];
      if (n.gained) full.push('+' + n.gained + ' XP.');
      for (const b of n.badges) full.push('Achievement: ' + b.name + '. ' + b.desc);
      if (n.promoted) {
        const unlocks = (n.promoted.unlocks || []).map(function (u) { return u.name; });
        full.push('Promoted to ' + n.promoted.name + '!' +
          (unlocks.length ? ' You get ' + unlocks.join(' and ').toLowerCase() + '.' : ''));
      }
      for (const m of n.missed) full.push('Next star: ' + m + '.');
      const line = el('p', 'notice-line', W ? W.passLine(n) : full.join(' '));
      if (full.length > 1 && root.Splice.why) line.appendChild(root.Splice.why.button(full.join('\n')));
      body.push(line);
      const actions = [];
      const advance = $('advance');
      if (n.hasNext && advance) {
        actions.push({ label: 'Next level', primary: true, run: function () { advance.click(); } });
      } else {
        actions.push({ label: 'To the map', primary: true, run: function () { root.Splice.actions.run('to-map'); } });
      }
      actions.push({ label: n.stars < 3 ? 'Try for more stars' : 'Keep tinkering' });
      /* Let the run play out first: the lit cell is the reward, the box comes after. */
      boxDue = true;
      afterRun(function () {
        boxDue = false;
        openBox({ kind: 'result', kicker: 'Level passed', title: n.title, body: body, actions: actions });
      });
    });

    /*
     * Wait until the run has played to its end (not just paused), then let the cell's
     * cheer finish (css .is-cheering, 1.8s) before the box covers it. Leaving the bench
     * stops the wait, so a box is never lost and toasts are never held for ever.
     */
    const PAYOFF_MS = 1900;
    let afterToken = 0;
    function afterRun(fn) {
      const token = ++afterToken;          // a newer pass replaces an older one still waiting
      const app = root.Splice.app;
      (function check() {
        if (token !== afterToken) return;
        const seen = !app || !app.runSeen || app.runSeen();
        const away = app && app.onBench && !app.onBench();
        if (!seen && !away) { root.setTimeout(check, 250); return; }
        const ended = app && app.runEndedAt ? app.runEndedAt() : 0;
        const wait = away || !ended ? 0 : Math.max(0, ended + PAYOFF_MS - root.performance.now());
        root.setTimeout(function () { if (token === afterToken) fn(); }, wait);
      })();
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
      wireRoomGlow();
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
