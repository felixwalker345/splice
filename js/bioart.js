/*
 * Splice: bio-art. Painting a petri dish with living strains and letting it develop.
 *
 * Real labs do this. You pour a plate, paint it with engineered bacteria instead of
 * ink, leave it in the incubator overnight, and in the morning the picture has grown
 * itself and glows. The picture is not drawn by the painter alone: the circuit inside
 * each strain decides where the light ends up, so the same brush strokes come out as
 * a solid shape, a glowing outline, a ring, or a field of stripes.
 *
 * The patterns here are the ones the literature actually made:
 *
 *   plain     a constitutive reporter: it lights where it grows.
 *   edge      the bacterial edge detector (Tabor et al., Cell 2009): dark cells send a
 *             signal, lit cells answer, and only the border between them glows.
 *   bullseye  the band-detect ring (Basu et al., Nature 2005): senders are painted into
 *             a lawn of receivers, which light only at a middling signal, so a ring
 *             appears a set distance away from the paint.
 *   stripes   a synthetic Turing pattern (Karig et al., PNAS 2018): short-range activator,
 *             long-range inhibitor, which settles into spots and stripes on its own.
 *   rings     the ring clock (Liu et al., Science 2011): growth plus an oscillator lays
 *             down a new band every so often, so the colony comes out in rings.
 *
 * Plain data and pure functions: no DOM, no storage, no clock, no randomness beyond a
 * seeded hash. js/bioart-ui.js owns the easel, the gallery wall and the storage.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.bioart = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.bioart.v1';

  /* The dish is a square of cells. Big enough to draw with, small enough to simulate. */
  const SIZE = 28;
  /* How many pictures hang on the gallery wall before the oldest comes down. */
  const MAX_HUNG = 8;
  /* How many strains one dish can carry. */
  const MAX_INKS = 4;
  /* What a night in the incubator costs in energy, and what a finished dish pays. */
  const PAINT_COST = 2;

  /* The glow colours a strain can carry, and the reporter each one is: a colour is on
     the easel only once a lesson has granted the gene that makes it. */
  const COLOUR_PARTS = Object.freeze({
    green: 'GFP', red: 'RFP', yellow: 'YFP', cyan: 'CFP', blue: 'BFP',
  });
  const COLOURS = Object.freeze(Object.keys(COLOUR_PARTS));

  /*
   * The circuits. `needs` names the parts from js/parts.js the circuit is built from, so
   * a pattern only goes on the shelf once the lessons have granted its parts. `line` is
   * what the easel says about it, inside the twelve-word budget.
   */
  const PROGRAMMES = Object.freeze([
    Object.freeze({
      id: 'plain',
      name: 'Plain',
      line: 'Lights wherever it grows.',
      needs: Object.freeze([]),
      source: 'A constitutive reporter.',
    }),
    Object.freeze({
      id: 'edge',
      name: 'Edge',
      line: 'Only the border of the paint glows.',
      needs: Object.freeze(['LuxR', 'pLux']),
      source: 'Bacterial edge detector, Tabor et al., Cell 2009.',
    }),
    Object.freeze({
      id: 'bullseye',
      name: 'Bullseye',
      line: 'A ring glows away from the paint.',
      needs: Object.freeze(['LuxR', 'pLux', 'TetR']),
      source: 'Band-detect ring, Basu et al., Nature 2005.',
    }),
    Object.freeze({
      id: 'stripes',
      name: 'Stripes',
      line: 'Settles into its own spots and stripes.',
      needs: Object.freeze(['LuxR', 'pLux', 'PhlF', 'pPhlF']),
      source: 'Synthetic Turing pattern, Karig et al., PNAS 2018.',
    }),
    Object.freeze({
      id: 'rings',
      name: 'Rings',
      line: 'A clock lays a band down each night.',
      needs: Object.freeze(['LuxR', 'pLux', 'cI', 'pLam']),
      source: 'Ring clock, Liu et al., Science 2011.',
    }),
  ]);

  function programmeById(id) {
    return PROGRAMMES.find(function (p) { return p.id === id; }) || null;
  }

  /* Which glow colours the parts granted so far can make. Green comes with lesson one. */
  function availableColours(parts) {
    const have = Array.isArray(parts) ? parts : [];
    return COLOURS.filter(function (c) { return have.indexOf(COLOUR_PARTS[c]) !== -1; });
  }

  /* Which patterns the parts granted so far can build. Plain is always one of them. */
  function available(parts) {
    const have = Array.isArray(parts) ? parts : [];
    return PROGRAMMES.filter(function (p) {
      return p.needs.every(function (id) { return have.indexOf(id) !== -1; });
    });
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function whole(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v)) return lo;
    return clamp(v, lo, hi);
  }

  /* ------------------------------------------------------------------ the dish */

  function blank(size) {
    const n = whole(size === undefined ? SIZE : size, 8, 64);
    return { w: n, h: n, cells: new Array(n * n).fill(0), inks: [], nights: 0 };
  }

  function copy(dish) {
    return {
      w: dish.w,
      h: dish.h,
      cells: dish.cells.slice(),
      inks: dish.inks.map(function (i) { return { colour: i.colour, programme: i.programme }; }),
      nights: dish.nights || 0,
    };
  }

  function inkOf(dish, index) {
    return dish.inks[index - 1] || null;
  }

  /* Add a strain to the dish's palette and return its index (1-based), or 0 when full. */
  function addInk(dish, colour, programme) {
    if (dish.inks.length >= MAX_INKS) return 0;
    const c = COLOURS.indexOf(colour) === -1 ? COLOURS[0] : colour;
    const p = programmeById(programme) ? programme : 'plain';
    const same = dish.inks.findIndex(function (i) { return i.colour === c && i.programme === p; });
    if (same !== -1) return same + 1;
    dish.inks.push({ colour: c, programme: p });
    return dish.inks.length;
  }

  /*
   * Paint. `ink` is an index into the dish's palette, or 0 to wipe. The brush is a round
   * one of the given radius in cells. Mutates and returns the dish, as a brush should.
   */
  function paint(dish, x, y, ink, radius) {
    const r = Math.max(0, Math.floor(radius || 0));
    const value = whole(ink, 0, dish.inks.length);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r + r) continue;
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= dish.w || py >= dish.h) continue;
        if (!inDish(dish, px, py)) continue;
        dish.cells[py * dish.w + px] = value;
      }
    }
    return dish;
  }

  /* A dish is round, so the corners of the grid are glass, not agar. */
  function inDish(dish, x, y) {
    const r = dish.w / 2;
    const dx = x + 0.5 - r, dy = y + 0.5 - r;
    return dx * dx + dy * dy <= (r - 0.5) * (r - 0.5);
  }

  function painted(dish) {
    return dish.cells.reduce(function (n, c) { return c ? n + 1 : n; }, 0);
  }

  /* Run-length encoding, so a picture is a short string in a save file. */
  function encode(dish) {
    const out = [];
    let run = 0, last = dish.cells[0] || 0;
    for (let i = 0; i < dish.cells.length; i++) {
      const v = dish.cells[i] || 0;
      if (v === last) { run++; continue; }
      out.push(run + ':' + last);
      last = v; run = 1;
    }
    out.push(run + ':' + last);
    return dish.w + 'x' + dish.h + '/' + out.join(',');
  }

  function decode(text, inks, nights) {
    const str = typeof text === 'string' ? text : '';
    const cut = str.indexOf('/');
    const head = cut === -1 ? '' : str.slice(0, cut);
    const size = /^(\d+)x(\d+)$/.exec(head);
    const dish = blank(size ? Number(size[1]) : SIZE);
    dish.inks = sanitiseInks(inks);
    dish.nights = whole(nights || 0, 0, 9);
    if (!size) return dish;
    let at = 0;
    for (const piece of str.slice(cut + 1).split(',')) {
      const m = /^(\d+):(\d+)$/.exec(piece);
      if (!m) continue;
      const run = Number(m[1]), value = Math.min(Number(m[2]), dish.inks.length);
      for (let i = 0; i < run && at < dish.cells.length; i++, at++) dish.cells[at] = value;
    }
    return dish;
  }

  function sanitiseInks(inks) {
    const list = Array.isArray(inks) ? inks : [];
    return list.slice(0, MAX_INKS).map(function (i) {
      const row = i && typeof i === 'object' ? i : {};
      return {
        colour: COLOURS.indexOf(row.colour) === -1 ? COLOURS[0] : row.colour,
        programme: programmeById(row.programme) ? row.programme : 'plain',
      };
    });
  }

  /* ---------------------------------------------------------------- the growing */

  /* A blur over the grid: the one step every one of these patterns is built from. */
  function blur(field, w, h, keep) {
    const out = new Array(w * h).fill(0);
    const k = keep === undefined ? 0.4 : keep;
    const side = (1 - k) / 8;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = field[y * w + x] * k;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const px = clamp(x + dx, 0, w - 1), py = clamp(y + dy, 0, h - 1);
            sum += field[py * w + px] * side;
          }
        }
        out[y * w + x] = sum;
      }
    }
    return out;
  }

  /*
   * Colonies grow outwards from the paint: about a cell a night, saturating, so a thin
   * stroke thickens and two strokes a cell apart join up by the second morning.
   */
  function spread(mask, w, h, nights) {
    let field = mask.slice();
    for (let n = 0; n < nights; n++) {
      const soft = blur(field, w, h, 0.34);
      for (let i = 0; i < field.length; i++) {
        field[i] = clamp(Math.max(field[i], soft[i] * 2.1), 0, 1);
      }
    }
    return field;
  }

  /* A signal leaking out of the paint: strong at the source, gone a few cells away. */
  function diffuse(mask, w, h, steps) {
    let field = mask.slice();
    for (let n = 0; n < steps; n++) {
      field = blur(field, w, h, 0.25);
      for (let i = 0; i < field.length; i++) {
        field[i] = clamp(Math.max(field[i], mask[i]) * 0.985, 0, 1);
      }
    }
    return field;
  }

  /* How steeply a field changes at each cell: the edge detector's whole trick. */
  function gradient(field, w, h) {
    const out = new Array(w * h).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let lo = 1, hi = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const px = clamp(x + dx, 0, w - 1), py = clamp(y + dy, 0, h - 1);
            const v = field[py * w + px];
            if (v < lo) lo = v;
            if (v > hi) hi = v;
          }
        }
        out[y * w + x] = hi - lo;
      }
    }
    return out;
  }

  /*
   * How far each cell is from the paint, in cells: positive outside it, negative inside.
   * Two passes of a chamfer sweep, which is enough accuracy for a dish this size, and
   * it is what makes a ring land a set distance away and bands sit a set width apart.
   */
  function distanceField(mask, w, h) {
    const big = w + h;
    const out = new Array(w * h);
    const inner = new Array(w * h);
    for (let i = 0; i < out.length; i++) {
      out[i] = mask[i] > 0.5 ? 0 : big;
      inner[i] = mask[i] > 0.5 ? big : 0;
    }
    const sweep = function (field) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (x > 0) field[i] = Math.min(field[i], field[i - 1] + 1);
          if (y > 0) field[i] = Math.min(field[i], field[i - w] + 1);
          if (x > 0 && y > 0) field[i] = Math.min(field[i], field[i - w - 1] + 1.4);
          if (x < w - 1 && y > 0) field[i] = Math.min(field[i], field[i - w + 1] + 1.4);
        }
      }
      for (let y = h - 1; y >= 0; y--) {
        for (let x = w - 1; x >= 0; x--) {
          const i = y * w + x;
          if (x < w - 1) field[i] = Math.min(field[i], field[i + 1] + 1);
          if (y < h - 1) field[i] = Math.min(field[i], field[i + w] + 1);
          if (x < w - 1 && y < h - 1) field[i] = Math.min(field[i], field[i + w + 1] + 1.4);
          if (x > 0 && y < h - 1) field[i] = Math.min(field[i], field[i + w - 1] + 1.4);
        }
      }
      return field;
    };
    sweep(out);
    sweep(inner);
    for (let i = 0; i < out.length; i++) if (mask[i] > 0.5) out[i] = -inner[i];
    return out;
  }

  /* A band-pass: dark in the quiet, dark in the thick of it, bright in between. */
  function band(v, lo, hi) {
    if (v <= lo || v >= hi) return 0;
    const mid = (lo + hi) / 2, half = (hi - lo) / 2;
    return clamp(1 - Math.abs(v - mid) / half, 0, 1);
  }

  /* A seeded wobble, so stripes look grown rather than ruled, and never move. */
  function wobble(x, y, seed) {
    const n = Math.sin((x * 127.1 + y * 311.7 + seed * 74.7)) * 43758.5453;
    return n - Math.floor(n);
  }

  /*
   * Short-range activator, long-range inhibitor. Left alone on a lawn it breaks up into
   * spots and stripes whose spacing comes from the two diffusion rates, not from us.
   */
  function turing(seedField, w, h, steps, seed) {
    const n = w * h;
    let a = new Array(n), inhibit = new Array(n);
    for (let i = 0; i < n; i++) {
      const x = i % w, y = (i / w) | 0;
      a[i] = (0.25 + 0.7 * wobble(x, y, seed)) * (0.2 + 0.8 * clamp(seedField[i], 0, 1));
      inhibit[i] = 0.3;
    }
    for (let step = 0; step < steps; step++) {
      /* The activator barely moves; the inhibitor runs three times as far. That ratio
         is the whole pattern: it sets how far apart the spots end up. */
      const aD = blur(a, w, h, 0.88);
      let iD = blur(inhibit, w, h, 0.15);
      iD = blur(iD, w, h, 0.15);
      iD = blur(iD, w, h, 0.15);
      const nextA = new Array(n), nextI = new Array(n);
      for (let i = 0; i < n; i++) {
        const v = aD[i];
        const made = 0.12 * v * v / ((iD[i] + 0.04) * (1 + 1.2 * v * v));
        nextA[i] = clamp(v + made - 0.08 * v + 0.003 * clamp(seedField[i], 0, 1), 0, 1.5);
        nextI[i] = clamp(iD[i] + 0.12 * v * v - 0.07 * iD[i], 0, 3);
      }
      a = nextA; inhibit = nextI;
    }
    /* Normalise, so the threshold the caller uses means the same whatever grew. */
    let top = 0;
    for (let i = 0; i < n; i++) if (a[i] > top) top = a[i];
    if (top > 0) for (let i = 0; i < n; i++) a[i] = a[i] / top;
    return a;
  }

  /*
   * Grow the dish. Each strain is simulated on its own, because each one carries its own
   * circuit, and then the brightest strain in a cell is the one you see there.
   *
   * Returns a field: `grown` is how much life is in each cell (0 to 1), `light` how much
   * it glows, and `ink` which strain the light belongs to (0 for none).
   */
  function grow(dish, nights) {
    const w = dish.w, h = dish.h;
    const n = clamp(Math.floor(nights === undefined ? dish.nights || 1 : nights), 0, 9);
    const grown = new Array(w * h).fill(0);
    const light = new Array(w * h).fill(0);
    const ink = new Array(w * h).fill(0);

    dish.inks.forEach(function (strain, index) {
      const id = index + 1;
      const mask = new Array(w * h).fill(0);
      let any = false;
      for (let i = 0; i < dish.cells.length; i++) {
        if (dish.cells[i] === id) { mask[i] = 1; any = true; }
      }
      if (!any) return;

      const body = spread(mask, w, h, n);
      const signal = diffuse(mask, w, h, 3 + n * 2);
      const programme = strain.programme;
      let glow = new Array(w * h).fill(0);

      if (programme === 'plain') {
        glow = body;
      } else if (programme === 'edge') {
        const edge = gradient(body, w, h);
        for (let i = 0; i < glow.length; i++) {
          glow[i] = clamp(edge[i] * 2.2, 0, 1) * clamp(body[i] * 1.4, 0, 1);
        }
      } else if (programme === 'bullseye') {
        /* Senders are painted into a lawn of receivers, which answer at a middling dose,
           so the ring lands a set distance out from whatever was painted. */
        const dist = distanceField(mask, w, h);
        for (let i = 0; i < glow.length; i++) {
          glow[i] = band(dist[i], 1.5, 6.5 + n) * (1 - clamp(body[i], 0, 1) * 0.9);
        }
      } else if (programme === 'stripes') {
        const pattern = turing(body, w, h, 70 + n * 25, index + 1);
        for (let i = 0; i < glow.length; i++) {
          glow[i] = clamp((pattern[i] - 0.45) * 4, 0, 1) * clamp(body[i] * 2, 0, 1);
        }
      } else if (programme === 'rings') {
        /* The clock ticks as the colony spreads, so every tick leaves a band behind it,
           a fixed number of cells wide, and another night moves the bands along. */
        const dist = distanceField(mask, w, h);
        for (let i = 0; i < glow.length; i++) {
          const wave = Math.sin((dist[i] - n * 1.3) * (Math.PI * 2) / 3.6);
          glow[i] = clamp((wave - 0.1) * 1.8, 0, 1) * clamp(body[i] * 1.6, 0, 1);
        }
      }

      for (let i = 0; i < glow.length; i++) {
        const x = i % w, y = (i / w) | 0;
        if (!inDish(dish, x, y)) continue;
        if (body[i] > grown[i]) grown[i] = body[i];
        if (glow[i] > light[i]) { light[i] = glow[i]; ink[i] = id; }
      }
    });

    return { w: w, h: h, grown: grown, light: light, ink: ink, nights: n };
  }

  /* ---------------------------------------------------------------- the verdict */

  /*
   * What came out. `lit` is the share of the dish that glows, `spread` the share that
   * grew, `colours` the glow colours in the picture, and `detail` how busy it is: a
   * picture whose light sits in thin lines scores higher than one solid block, because
   * that is the part the circuit did rather than the brush.
   */
  function describe(dish, field) {
    const f = field || grow(dish, dish.nights);
    const inside = [];
    for (let i = 0; i < f.light.length; i++) {
      const x = i % f.w, y = (i / f.w) | 0;
      if (inDish(dish, x, y)) inside.push(i);
    }
    const total = inside.length || 1;
    let lit = 0, grown = 0, sum = 0;
    const colours = [];
    for (const i of inside) {
      if (f.light[i] > 0.25) {
        lit++;
        const strain = inkOf(dish, f.ink[i]);
        if (strain && colours.indexOf(strain.colour) === -1) colours.push(strain.colour);
      }
      if (f.grown[i] > 0.2) grown++;
      sum += f.light[i];
    }
    const edges = gradient(f.light, f.w, f.h);
    let detail = 0;
    for (const i of inside) if (edges[i] > 0.3) detail++;
    return {
      lit: lit / total,
      spread: grown / total,
      brightness: sum / total,
      colours: colours,
      detail: detail / total,
      patterns: dish.inks.map(function (i) { return i.programme; }),
    };
  }

  /* What a finished dish is worth at the gallery. Detail and colour pay; a blank does not. */
  function score(dish, field) {
    const d = describe(dish, field);
    if (d.lit < 0.01) return 0;
    const base = 20 + Math.round(d.lit * 60);
    const fine = Math.round(d.detail * 90);
    const many = (d.colours.length - 1) * 15;
    const bold = d.patterns.some(function (p) { return p !== 'plain'; }) ? 25 : 0;
    return Math.max(10, base + fine + many + bold);
  }

  /* A name for the picture, from what is actually in it. Short, and never a question. */
  function title(dish, field) {
    const d = describe(dish, field);
    const pattern = dish.inks.length ? dish.inks[0].programme : 'plain';
    const colour = d.colours[0] || (dish.inks[0] && dish.inks[0].colour) || 'green';
    const NAMES = {
      plain: 'Study in ', edge: 'Outline in ', bullseye: 'Ring in ', stripes: 'Stripes in ', rings: 'Rings in ',
    };
    const name = (NAMES[pattern] || 'Study in ') + colour;
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  /* ------------------------------------------------------------ commissions */

  /*
   * Somebody always wants a picture. One request stands at a time, worked out from the
   * day and who you know, so it is the same request all day whoever asks about it, and
   * a new one in the morning. The request only ever asks for something you could make.
   */
  function hash(n) {
    const x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  function commissionFor(day, people, parts) {
    const who = Array.isArray(people) ? people.filter(Boolean) : [];
    if (!who.length) return null;
    const colours = availableColours(parts);
    const patterns = available(parts);
    if (!colours.length || !patterns.length) return null;
    const d = Math.max(1, Math.floor(day || 1));
    const person = who[Math.floor(hash(d) * who.length) % who.length];
    const colour = colours[Math.floor(hash(d + 11) * colours.length) % colours.length];
    const pattern = patterns[Math.floor(hash(d + 23) * patterns.length) % patterns.length];
    return {
      id: 'ask-' + d,
      day: d,
      who: person.id || person,
      name: person.name || person.id || person,
      colour: colour,
      programme: pattern.id,
      /* A plain picture is a small favour; a pattern nobody else can grow is worth more. */
      coins: 40 + (pattern.id === 'plain' ? 0 : 50) + (pattern.needs.length * 10),
    };
  }

  /* Whether a hung picture is what was asked for: that colour, grown by that circuit. */
  function answers(row, ask) {
    if (!row || !ask) return false;
    return sanitiseInks(row.inks).some(function (i) {
      return i.colour === ask.colour && i.programme === ask.programme;
    });
  }

  /* ---------------------------------------------------------------- the gallery */

  function sanitiseDish(data) {
    const d = data && typeof data === 'object' ? data : {};
    const inks = sanitiseInks(d.inks);
    return {
      id: typeof d.id === 'string' && d.id ? d.id.slice(0, 40) : 'dish',
      name: typeof d.name === 'string' && d.name ? d.name.slice(0, 40) : 'Untitled',
      art: typeof d.art === 'string' ? d.art.slice(0, 4000) : '',
      inks: inks,
      nights: whole(d.nights || 0, 0, 9),
      day: whole(d.day || 1, 1, 99999),
      coins: whole(d.coins || 0, 0, 9999),
      gifted: typeof d.gifted === 'string' && d.gifted ? d.gifted.slice(0, 24) : null,
    };
  }

  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const hung = (Array.isArray(d.hung) ? d.hung : []).slice(-MAX_HUNG).map(sanitiseDish);
    const pending = d.pending && typeof d.pending === 'object' ? sanitiseDish(d.pending) : null;
    const paid = {};
    if (d.paid && typeof d.paid === 'object') {
      for (const key of Object.keys(d.paid).slice(-40)) if (/^ask-\d+$/.test(key)) paid[key] = true;
    }
    return {
      pending: pending,
      hung: hung,
      made: whole(d.made || hung.length, 0, 9999),
      paid: paid,
    };
  }

  /* Put a painted dish in the incubator. One at a time: there is one incubator. */
  function incubate(record, dish, day) {
    const now = sanitise(record);
    if (now.pending) return { record: now, ok: false, reason: 'busy' };
    if (!painted(dish)) return { record: now, ok: false, reason: 'blank' };
    now.pending = sanitiseDish({
      id: 'dish-' + (now.made + 1),
      name: 'Developing',
      art: encode(dish),
      inks: dish.inks,
      nights: 0,
      day: day || 1,
    });
    return { record: now, ok: true };
  }

  /*
   * Morning. The dish in the incubator grows a night older; after two it is developed,
   * named, scored and hung on the wall, and the incubator is free again.
   */
  function night(record) {
    const now = sanitise(record);
    if (!now.pending) return { record: now, done: null, growing: null };
    const pending = now.pending;
    pending.nights = Math.min(9, pending.nights + 1);
    if (pending.nights < 2) return { record: now, done: null, growing: pending };
    const dish = decode(pending.art, pending.inks, pending.nights);
    const field = grow(dish, pending.nights);
    pending.name = title(dish, field);
    pending.coins = score(dish, field);
    now.pending = null;
    now.made += 1;
    now.hung = now.hung.concat([pending]).slice(-MAX_HUNG);
    return { record: now, done: pending, growing: null };
  }

  /*
   * Hand a hung picture to someone. It stays on the wall, with their name beside it.
   * If it is the picture they asked for, that request is settled and pays, once.
   */
  function giftTo(record, id, who, ask) {
    const now = sanitise(record);
    const dish = now.hung.find(function (d) { return d.id === id; });
    if (!dish) return { record: now, ok: false, reason: 'gone' };
    if (dish.gifted) return { record: now, ok: false, reason: 'given' };
    dish.gifted = String(who || '').slice(0, 24) || null;
    let paid = 0;
    if (ask && ask.who === dish.gifted && !now.paid[ask.id] && answers(dish, ask)) {
      now.paid[ask.id] = true;
      paid = ask.coins;
    }
    return { record: now, ok: !!dish.gifted, dish: dish, paid: paid };
  }

  function dishFrom(record, id) {
    const now = sanitise(record);
    const row = now.hung.find(function (d) { return d.id === id; });
    return row ? decode(row.art, row.inks, row.nights) : null;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    SIZE: SIZE,
    MAX_HUNG: MAX_HUNG,
    MAX_INKS: MAX_INKS,
    PAINT_COST: PAINT_COST,
    COLOURS: COLOURS,
    COLOUR_PARTS: COLOUR_PARTS,
    availableColours: availableColours,
    PROGRAMMES: PROGRAMMES,
    programmeById: programmeById,
    available: available,
    blank: blank,
    copy: copy,
    addInk: addInk,
    inkOf: inkOf,
    paint: paint,
    inDish: inDish,
    painted: painted,
    encode: encode,
    decode: decode,
    grow: grow,
    describe: describe,
    score: score,
    title: title,
    sanitise: sanitise,
    sanitiseDish: sanitiseDish,
    incubate: incubate,
    night: night,
    giftTo: giftTo,
    commissionFor: commissionFor,
    answers: answers,
    dishFrom: dishFrom,
  };
});
