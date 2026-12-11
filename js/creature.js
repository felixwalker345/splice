/*
 * Splice: creatures and colonies. Pure functions only, like the engine.
 *
 * A run of the model ends with a level for every protein. This file turns those levels
 * into a little creature you can show off, and grows a colony of them on a petri dish.
 * It never touches window or document: js/creature-view.js does all the drawing.
 *
 * What each trait means, so the creature always says something true about the circuit:
 *
 *   glow      how bright it is, from the reporter proteins (green glow, red glow)
 *   colour    green, red, or amber when it makes both, because red and green light
 *             together look yellow. none when it is dark
 *   freckles  dark spots, one for every FRECKLE_AU of blocker the circuit makes itself
 *   load      the burden from the engine, the sum of promoter strength times entry site
 *             strength over every gene
 *   swim      how freely it swims. A light load leaves the cell energy to spare, a heavy
 *             one slows it to a drift. The same load also slows its growth on the dish
 *   tails     one per transcription unit, up to three
 *
 * Loaded the same two ways as the engine: a classic script on the Splice namespace in
 * the browser, and require() in Node for the tests.
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const parts = inNode ? require('./parts.js') : globalThis.Splice.parts;
  const engine = inNode ? require('./engine.js') : globalThis.Splice.engine;
  const api = factory(parts, engine);
  if (inNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.creature = api;
  }
})(function (parts, engine) {
  'use strict';

  const { CONSTANTS, INDUCERS, getPart } = parts;

  /* AU of reporter at which the glow is full. A strong always-on GFP circuit settles at 937. */
  const GLOW_FULL = 900;
  /* AU of self-made blocker per freckle, and the most freckles a creature can wear. */
  const FRECKLE_AU = 150;
  const MAX_FRECKLES = 6;
  /* Below this share of the total, the minor reporter does not tint the colour. */
  const MIX_SHARE = 0.25;

  /* The doubling time on the dish, which is the one the engine's dilution rate assumes. */
  const DOUBLING = Math.LN2 / CONSTANTS.kdp; /* 30.0 minutes */

  /* --------------------------------------------------------------- helpers */

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  /* FNV-1a over the construct, so the same circuit always grows the same creature. */
  function seedOf(ids) {
    const text = (ids || []).join('|');
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }

  /* A small seeded generator, the same one the cell panel uses. */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* A standard normal from two uniforms, for the expression noise between cells. */
  function gauss(random) {
    const u = Math.max(1e-9, random());
    const v = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function reporterParts() {
    return parts.PARTS.filter(function (p) { return p.type === 'cds' && p.reporter; });
  }

  function blockerProteins() {
    return parts.PARTS
      .filter(function (p) { return p.type === 'cds' && p.blocks; })
      .map(function (p) { return p.protein; });
  }

  /* ------------------------------------------------------------- appearance */

  /*
   * The glow and colour for a set of protein levels. Used for the creature, and for
   * every cell on the dish, so it has to be cheap.
   */
  function colourOf(levels) {
    const l = levels || {};
    let green = 0;
    let red = 0;
    for (const p of reporterParts()) {
      const v = Math.max(0, l[p.protein] || 0);
      if (p.colour === 'red') red += v;
      else green += v;
    }
    const total = green + red;
    const glow = clamp01(total / GLOW_FULL);
    let colour = 'none';
    if (total >= CONSTANTS.offBelow) {
      if (red < MIX_SHARE * total) colour = 'green';
      else if (green < MIX_SHARE * total) colour = 'red';
      else colour = 'amber';
    }
    return { colour: colour, glow: glow, green: green, red: red, total: total };
  }

  /* Freckles from the blockers the circuit makes itself. The host's own LacI does not count. */
  function frecklesOf(levels) {
    const l = levels || {};
    let made = 0;
    for (const name of blockerProteins()) made += Math.max(0, l[name] || 0);
    return Math.min(MAX_FRECKLES, Math.floor(made / FRECKLE_AU));
  }

  function loadOf(ids) {
    const tree = engine.parse(ids || []);
    return engine.burdenOf(tree.units);
  }

  function swimOf(load) {
    return clamp01(1 - load / CONSTANTS.burdenLimit);
  }

  const COLOUR_WORDS = Object.freeze({
    green: ['Moss', 'Fern', 'Lime', 'Clover'],
    red: ['Ember', 'Rose', 'Coral', 'Cherry'],
    amber: ['Amber', 'Honey', 'Marigold', 'Saffron'],
    none: ['Shadow', 'Dusk', 'Pebble', 'Murk'],
  });

  const COLOUR_PLAIN = Object.freeze({
    green: 'green', red: 'red', amber: 'amber, because it makes green and red together', none: '',
  });

  function swimWord(swim) {
    if (swim > 0.66) return 'Darter';
    if (swim > 0.33) return 'Paddler';
    return 'Drifter';
  }

  function nameFor(look, freckles, swim, seed) {
    const words = COLOUR_WORDS[look.colour];
    const pick = words[seed % words.length];
    return (freckles > 0 ? 'Freckled ' : '') + pick + ' ' + swimWord(swim);
  }

  const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];

  /*
   * Turn a run into a creature. The first argument is a whole run from
   * engine.simulate, or just its final protein levels; ids is the construct. Returns a plain object with no functions in it, so the
   * gallery can save it as JSON and draw it again later.
   */
  function describe(run, ids) {
    const final = run && run.final && typeof run.final === 'object' ? run.final : run;
    const levels = Object.assign({}, final || {});
    const construct = (ids || []).slice();
    const look = colourOf(levels);
    const freckles = frecklesOf(levels);
    const load = loadOf(construct);
    const swim = swimOf(load);
    const units = engine.parse(construct).units.length;
    const seed = seedOf(construct);

    const lines = [];
    if (look.colour === 'none') {
      lines.push('Stays dark. Its reporters add up to ' + Math.round(look.total) +
        ' AU, under the ' + CONSTANTS.offBelow + ' AU it takes to show.');
    } else {
      lines.push('Glows ' + COLOUR_PLAIN[look.colour] + ', at ' + Math.round(look.total) + ' AU.');
    }
    if (freckles > 0) {
      lines.push('Wears ' + NUMBER_WORDS[freckles] + ' dark freckle' + (freckles === 1 ? '' : 's') +
        ', one for every ' + FRECKLE_AU + ' AU of blocker it makes itself.');
    }
    if (swim > 0.66) lines.push('Swims briskly, because its load is light.');
    else if (swim > 0.33) lines.push('Paddles along. Its load is middling.');
    else lines.push('Drifts more than it swims, because its load is heavy.');

    return {
      version: 1,
      name: nameFor(look, freckles, swim, seed),
      construct: construct,
      levels: levels,
      colour: look.colour,
      glow: look.glow,
      green: look.green,
      red: look.red,
      freckles: freckles,
      load: load,
      swim: swim,
      tails: Math.max(1, Math.min(3, units)),
      seed: seed,
      lines: lines,
    };
  }

  /* The chemicals a construct can feel, from its switch promoters, in INDUCERS order. */
  function chemicalsFor(ids) {
    const wanted = new Set();
    for (const id of ids || []) {
      const part = getPart(id);
      if (!part || part.type !== 'promoter') continue;
      const reg = part.regulation;
      if (reg.kind === 'activated') wanted.add(reg.inducer);
      if (reg.kind === 'repressed') {
        for (const key of Object.keys(INDUCERS)) {
          if (INDUCERS[key].blocker === reg.blocker) wanted.add(key);
        }
      }
    }
    return Object.keys(INDUCERS).filter(function (key) { return wanted.has(key); });
  }

  /* ---------------------------------------------------------------- the dish */

  /*
   * The dish is a disc of radius DISH.radius, in dish units. A cell is about two units
   * long. Chemicals dripped on it spread out by diffusion: each drop is a Gaussian
   * whose width grows with time and whose peak falls so the total amount is kept.
   *
   *   sigma^2 = s0^2 + 2 D t
   *   c       = peak * (s0^2 / sigma^2) * exp(-d^2 / (2 sigma^2))
   */
  const DISH = Object.freeze({
    radius: 36,
    spacing: 2.6, /*   units between cell centres when packed */
    maxCells: 200,
    dropWidth: 5, /*   s0, units */
    diffusion: 0.6, /*   D, units squared per minute */
    buckets: 12, /*    chemical levels the targets are worked out at */
  });

  function concentrationAt(drops, bath, x, y, time) {
    const out = Object.assign({}, bath || {});
    for (const drop of drops || []) {
      const age = time - drop.time;
      if (age < 0) continue;
      const s0 = DISH.dropWidth * DISH.dropWidth;
      const s2 = s0 + 2 * DISH.diffusion * age;
      const dx = x - drop.x;
      const dy = y - drop.y;
      const c = drop.peak * (s0 / s2) * Math.exp(-(dx * dx + dy * dy) / (2 * s2));
      out[drop.chemical] = (out[drop.chemical] || 0) + c;
    }
    for (const key of Object.keys(out)) {
      const max = INDUCERS[key] ? INDUCERS[key].max : Infinity;
      if (out[key] > max) out[key] = max;
    }
    return out;
  }

  /* Round a chemical level onto the bucket grid, so targets can be cached. */
  function bucket(chemical, value) {
    const max = INDUCERS[chemical] ? INDUCERS[chemical].max : 1;
    const step = max / DISH.buckets;
    return Math.round(value / step) * step;
  }

  /*
   * The level each protein heads for under a given set of chemicals: the end of a
   * 240 minute run of the real engine. Cached by bucketed chemicals, because every
   * cell on the dish asks.
   */
  function targetCache(ids) {
    const cache = new Map();
    const construct = (ids || []).slice();
    return function target(chemicals) {
      const keys = Object.keys(chemicals).sort();
      const rounded = {};
      let key = '';
      for (const k of keys) {
        const v = bucket(k, chemicals[k] || 0);
        rounded[k] = v;
        key += k + '=' + v.toFixed(4) + ';';
      }
      let hit = cache.get(key);
      if (!hit) {
        /* A 1 minute step is plenty for a target, and five times quicker than the run's. */
        hit = engine.simulate(construct, { chemicals: rounded, dt: 1 }).final;
        cache.set(key, hit);
      }
      return hit;
    };
  }

  /*
   * A colony starts as one cell in the middle of the dish. stepColony moves it on by
   * dt minutes: cells divide, daughters are pushed into free space, and every cell's
   * proteins head towards the level its own patch of chemicals calls for, at the
   * dilution rate kdp, which is how fast a dividing cell can change its contents.
   *
   * Each cell carries its own expression noise. A daughter inherits her mother's and
   * nudges it a little, so the colony grows patches of brighter and dimmer cousins.
   */
  function createColony(ids, options) {
    const opts = options || {};
    const seed = opts.seed === undefined ? seedOf(ids) : opts.seed;
    const random = rng(seed);
    const load = loadOf(ids);
    return {
      construct: (ids || []).slice(),
      bath: Object.assign({}, opts.chemicals || {}),
      drops: [],
      time: 0,
      load: load,
      /* Burden slows growth as well as swimming: up to twice the doubling time. */
      doubling: DOUBLING * (1 + Math.min(1, load / CONSTANTS.burdenLimit)),
      random: random,
      target: opts.target || targetCache(ids),
      nextId: 1,
      cells: [makeCell(0, 0, 0, 1, {}, 0, random, DOUBLING * (1 + Math.min(1, load / CONSTANTS.burdenLimit)))],
    };
  }

  function makeCell(id, x, y, noise, levels, time, random, doubling) {
    return {
      id: id,
      x: x,
      y: y,
      angle: random() * Math.PI * 2,
      noise: noise,
      levels: Object.assign({}, levels),
      /* Stagger the first division so the colony does not pulse in lockstep. */
      divideAt: time + doubling * (0.8 + 0.4 * random()),
      phase: random() * Math.PI * 2,
    };
  }

  function drip(colony, chemical, x, y) {
    const inducer = INDUCERS[chemical];
    if (!inducer) return colony;
    colony.drops.push({ chemical: chemical, x: x, y: y, time: colony.time, peak: inducer.max });
    return colony;
  }

  function divide(colony, cell) {
    const random = colony.random;
    const a = random() * Math.PI * 2;
    const r = DISH.spacing;
    const noise = cell.noise * Math.exp(0.12 * gauss(random));
    const daughter = makeCell(
      colony.nextId++,
      cell.x + Math.cos(a) * r,
      cell.y + Math.sin(a) * r,
      noise, cell.levels, colony.time, random, colony.doubling
    );
    daughter.angle = a;
    cell.divideAt = colony.time + colony.doubling * (0.8 + 0.4 * random());
    colony.cells.push(daughter);
  }

  /* Push overlapping cells apart, and keep everyone on the dish. */
  function relax(colony) {
    const cells = colony.cells;
    const min = DISH.spacing;
    const limit = DISH.radius - DISH.spacing;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < cells.length; i++) {
        for (let j = i + 1; j < cells.length; j++) {
          const a = cells[i];
          const b = cells[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d2 = dx * dx + dy * dy;
          if (d2 >= min * min) continue;
          if (d2 < 1e-6) {
            dx = 0.01 * (i - j);
            dy = 0.01;
            d2 = dx * dx + dy * dy;
          }
          const d = Math.sqrt(d2);
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
      for (const c of cells) {
        const r = Math.hypot(c.x, c.y);
        if (r > limit) {
          c.x *= limit / r;
          c.y *= limit / r;
        }
      }
    }
  }

  function stepColony(colony, dt) {
    const end = colony.time + dt;
    /* Divide in time order, so a long step still gives the right family tree. */
    for (;;) {
      if (colony.cells.length >= DISH.maxCells) break;
      let next = null;
      for (const c of colony.cells) if (!next || c.divideAt < next.divideAt) next = c;
      if (!next || next.divideAt > end) break;
      colony.time = next.divideAt;
      divide(colony, next);
    }
    colony.time = end;
    relax(colony);

    const keep = 1 - Math.exp(-CONSTANTS.kdp * dt);
    for (const cell of colony.cells) {
      const here = concentrationAt(colony.drops, colony.bath, cell.x, cell.y, colony.time);
      const target = colony.target(here);
      for (const name of Object.keys(target)) {
        const was = cell.levels[name] || 0;
        cell.levels[name] = was + (target[name] * cell.noise - was) * keep;
      }
    }
    return colony;
  }

  /* How many cells on the dish read as lit, by the same rule as the counter. */
  function litCount(colony) {
    let lit = 0;
    for (const c of colony.cells) if (colourOf(c.levels).total > CONSTANTS.onAbove) lit++;
    return lit;
  }

  return {
    GLOW_FULL: GLOW_FULL,
    FRECKLE_AU: FRECKLE_AU,
    MAX_FRECKLES: MAX_FRECKLES,
    DOUBLING: DOUBLING,
    DISH: DISH,
    seedOf: seedOf,
    colourOf: colourOf,
    frecklesOf: frecklesOf,
    loadOf: loadOf,
    swimOf: swimOf,
    describe: describe,
    chemicalsFor: chemicalsFor,
    concentrationAt: concentrationAt,
    targetCache: targetCache,
    createColony: createColony,
    stepColony: stepColony,
    drip: drip,
    litCount: litCount,
  };
});
