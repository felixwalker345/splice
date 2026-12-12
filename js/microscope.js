/*
 * Splice: the microscope. Pure functions only.
 *
 * The microscope is the minigame that comes after a run: you stain the cell, zoom in,
 * and tag the protein you have been asked to find. The model here turns a run into a
 * field of view full of specks, decides which speck is which protein, and scores the
 * tags. Nothing in this file touches window or document; js/microscope-ui.js draws it.
 *
 * Every speck is placed from a seeded generator, so the same run always gives the same
 * field: a slide can be shown again, and the tests can play one through.
 *
 * The fiction is honest about how the real thing works. Each protein is shown in the
 * colour of the stain that sticks to it, which is why a blocker, invisible in a real
 * cell, has a colour here at all. Reporters keep their own glow, because they need no
 * stain. Abundance sets how many specks a protein gets, so a protein the circuit makes
 * a lot of is genuinely harder to tag than one it barely makes.
 */
(function (factory) {
  'use strict';
  const parts =
    typeof module === 'object' && module.exports
      ? require('./parts.js')
      : globalThis.Splice.parts;
  const api = factory(parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.microscope = api;
  }
})(function (parts) {
  'use strict';

  const { PARTS, getPart } = parts;

  /* A speck is visible once its protein is above this, in AU. */
  const VISIBLE_ABOVE = 25;
  /* One speck per this many AU, so a bright circuit crowds the field. */
  const AU_PER_SPECK = 60;
  const MAX_SPECKS_PER_SPECIES = 14;
  const MIN_SPECKS_PER_SPECIES = 4;
  /* Clutter: ribosomes and loose mRNA, which must be left alone. The field is busy on
     purpose, because a slide with nothing to sift through is no hunt at all. */
  const CLUTTER = 40;
  /* The field is a square of this many cells; specks sit on the grid, never touching. */
  const GRID = 12;
  const ROUNDS = 3;

  /*
   * How each protein looks down the lens. A reporter glows its own colour and keeps a
   * round shape. A blocker takes the colour of the stain used on it, and stains are
   * handed out in this fixed order, so the key never shuffles between slides.
   */
  const STAINS = Object.freeze(['violet', 'magenta', 'silver']);
  const SHAPES = Object.freeze({ reporter: 'round', blocker: 'rod', other: 'round' });

  /* ------------------------------------------------------------------ random */

  /*
   * A small seeded generator, so a slide is the same every time it is opened.
   * mulberry32: short, well behaved enough for scattering specks.
   */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* A stable seed for a construct and its chemicals, so the slide follows the run. */
  function seedFor(construct, chemicals) {
    const text = (construct || []).join(',') + '|' +
      Object.keys(chemicals || {})
        .sort()
        .map(function (k) { return k + ':' + chemicals[k]; })
        .join(',');
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* --------------------------------------------------------------- the field */

  /* Every protein a gene in the parts library can make, in palette order. */
  function proteinOrder() {
    const out = [];
    for (const part of PARTS) {
      if (part.type === 'cds' && out.indexOf(part.protein) < 0) out.push(part.protein);
    }
    return out;
  }

  function lookFor(protein, stainIndex) {
    const gene = PARTS.find(function (p) { return p.type === 'cds' && p.protein === protein; });
    if (gene && gene.reporter) {
      return { kind: 'reporter', colour: gene.colour, shape: SHAPES.reporter, stain: null };
    }
    const stain = STAINS[stainIndex % STAINS.length];
    return { kind: 'blocker', colour: stain, shape: SHAPES.blocker, stain: stain };
  }

  function nameFor(protein, naming) {
    const gene = PARTS.find(function (p) { return p.type === 'cds' && p.protein === protein; });
    if (!gene) return protein;
    return naming === 'lab' ? gene.lab : gene.plain;
  }

  function speckCount(amount) {
    const n = Math.round(amount / AU_PER_SPECK);
    return Math.max(MIN_SPECKS_PER_SPECIES, Math.min(MAX_SPECKS_PER_SPECIES, n));
  }

  /*
   * Which proteins the slide shows, brightest first, each with its look, its amount
   * and how many specks it gets. A protein below VISIBLE_ABOVE is simply not there to
   * be found: the stain needs something to stick to.
   */
  function speciesOn(final) {
    const amounts = final || Object.create(null);
    const present = proteinOrder().filter(function (protein) {
      return (amounts[protein] || 0) >= VISIBLE_ABOVE;
    });
    present.sort(function (a, b) { return (amounts[b] || 0) - (amounts[a] || 0); });
    let stains = 0;
    return present.map(function (protein) {
      const look = lookFor(protein, stains);
      if (look.kind === 'blocker') stains++;
      return {
        protein: protein,
        amount: amounts[protein] || 0,
        count: speckCount(amounts[protein] || 0),
        colour: look.colour,
        shape: look.shape,
        kind: look.kind,
        stain: look.stain,
      };
    });
  }

  /*
   * Build a field of view from a run.
   *
   *   run    the object engine.simulate returned, or anything with a final map
   *   opts   { seed, construct, chemicals, rounds }
   *
   * Returns { seed, species, spots, rounds, grid }. Every spot carries its grid cell
   * (gx, gy) and a position in the unit square, so the interface can scale it to any
   * canvas and still hit-test a tap.
   */
  function field(run, opts) {
    const o = opts || {};
    const final = (run && run.final) || o.final || Object.create(null);
    const seed = o.seed === undefined ? seedFor(o.construct, o.chemicals) : o.seed >>> 0;
    const random = rng(seed);
    const species = speciesOn(final);

    /* Every cell of the grid, shuffled, so no two specks land on each other. */
    const cells = [];
    for (let gy = 0; gy < GRID; gy++) {
      for (let gx = 0; gx < GRID; gx++) cells.push({ gx: gx, gy: gy });
    }
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const swap = cells[i];
      cells[i] = cells[j];
      cells[j] = swap;
    }

    const wanted = [];
    for (const s of species) {
      for (let i = 0; i < s.count; i++) wanted.push(s.protein);
    }
    for (let i = 0; i < CLUTTER; i++) wanted.push(null);

    const spots = [];
    for (let i = 0; i < wanted.length && i < cells.length; i++) {
      const cell = cells[i];
      const protein = wanted[i];
      const s = protein && species.find(function (x) { return x.protein === protein; });
      /* A little jitter inside the cell, so the grid never shows through. */
      const jx = 0.2 + random() * 0.6;
      const jy = 0.2 + random() * 0.6;
      spots.push({
        id: 's' + i,
        protein: protein,
        clutter: !protein,
        gx: cell.gx,
        gy: cell.gy,
        x: (cell.gx + jx) / GRID,
        y: (cell.gy + jy) / GRID,
        /* Clutter is small and grey; a protein's speck grows a little with its amount. */
        size: protein ? 0.7 + Math.min(0.5, (s.amount || 0) / 1200) : 0.55,
        colour: protein ? s.colour : 'clutter',
        shape: protein ? s.shape : (random() < 0.5 ? 'rod' : 'round'),
        spin: random(),
      });
    }

    /*
     * The rounds: which protein to go looking for, and in which order. The faintest
     * protein comes last, because the fewer specks there are the harder it is to be
     * sure you have them all.
     */
    const asked = species.slice(0, o.rounds || ROUNDS).map(function (s) { return s.protein; });
    const rounds = asked.slice().reverse();

    return { seed: seed, grid: GRID, species: species, spots: spots, rounds: rounds };
  }

  /* Can this run be put under the microscope at all? */
  function readable(run) {
    return speciesOn(run && run.final).length > 0;
  }

  /* The specks of one protein, which is what a round asks for. */
  function target(fieldOfView, protein) {
    return (fieldOfView.spots || []).filter(function (spot) { return spot.protein === protein; });
  }

  /* What a tap on a spot is, in a round hunting for `protein`. */
  function tap(spot, protein) {
    if (!spot) return 'nothing';
    if (spot.clutter) return 'clutter';
    return spot.protein === protein ? 'correct' : 'wrong';
  }

  /*
   * Score a finished slide.
   *
   *   tally   { found, total, wrong } summed over the rounds: how many of the asked
   *           for specks were tagged, how many there were, and how many taps landed on
   *           something else.
   *
   * Accuracy is the share found, with each wrong tap costing one find, so stabbing at
   * every speck on the slide scores nothing. Three specks' worth of slack is given on
   * a clean sweep, because a crowded slide deserves a second look.
   */
  function score(tally) {
    const total = Math.max(0, tally.total || 0);
    const found = Math.max(0, Math.min(total, tally.found || 0));
    const wrong = Math.max(0, tally.wrong || 0);
    if (!total) return { found: 0, total: 0, wrong: wrong, accuracy: 0, stars: 0 };
    const net = Math.max(0, found - wrong);
    const accuracy = net / total;
    const stars = accuracy >= 0.999 && wrong === 0 ? 3 : accuracy >= 0.8 ? 2 : accuracy >= 0.5 ? 1 : 0;
    return { found: found, total: total, wrong: wrong, accuracy: accuracy, stars: stars };
  }

  /*
   * A hint for a round: what the protein looks like on this slide, in words, so the
   * key and the hint can never disagree.
   */
  function describe(fieldOfView, protein, naming) {
    const s = (fieldOfView.species || []).find(function (x) { return x.protein === protein; });
    if (!s) return null;
    const name = nameFor(protein, naming);
    const look = s.kind === 'reporter'
      ? 'glows ' + s.colour + ' with no stain at all'
      : 'takes the ' + s.stain + ' stain';
    return {
      protein: protein,
      name: name,
      colour: s.colour,
      shape: s.shape,
      count: s.count,
      amount: s.amount,
      text: name + ' ' + look + ', and sits in ' + (s.shape === 'rod' ? 'short rods' : 'round specks') + '.',
    };
  }

  return {
    VISIBLE_ABOVE: VISIBLE_ABOVE,
    AU_PER_SPECK: AU_PER_SPECK,
    CLUTTER: CLUTTER,
    GRID: GRID,
    ROUNDS: ROUNDS,
    STAINS: STAINS,
    rng: rng,
    seedFor: seedFor,
    speciesOn: speciesOn,
    field: field,
    readable: readable,
    target: target,
    tap: tap,
    score: score,
    describe: describe,
    nameFor: nameFor,
    getPart: getPart,
  };
});
