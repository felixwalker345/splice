/*
 * Splice: one cell at a time, counted in molecules. Pure functions only.
 *
 * The main model in js/engine.js is a flask: it integrates smooth concentrations and
 * hands back the level a construct settles to. That is the right answer for a tube of
 * ten billion cells, and the wrong answer for one. A single cell does not hold a
 * concentration; it holds a whole number of molecules, made in fits and starts, and
 * every half hour it cuts that number roughly in half and gives the pieces to two
 * daughters who then go their separate ways.
 *
 * Three facts of life, and all of this file is them:
 *
 *   1. Expression is bursty. A promoter is not a tap at a steady setting - it flicks
 *      open and shut, and while it is open a handful of messages are made (Golding,
 *      Paulsson, Zawilski & Cox 2005, "Real-time kinetics of gene activity in
 *      individual bacteria", Cell 123:1025). Each message is then read many times
 *      before it is destroyed, so protein arrives in parcels, not drips. The parcel
 *      size is ktl * (RBS strength) / kdm: about twenty-two for a strong landing pad.
 *      That is why two sister cells with identical DNA glow differently, and why
 *      turning a gene up with the landing pad is noisier than turning it up with the
 *      starter (Ozbudak, Thattai, Kurtser, Grossman & van Oudenaarden 2002,
 *      "Regulation of noise in the expression of a single gene", Nat Genet 31:69).
 *
 *   2. Division is a coin toss. Nothing shares out a cell's contents carefully. Each
 *      molecule ends up in one daughter or the other, so the split is binomial, and
 *      the fewer there are of a thing the more lopsided it gets. With four plasmids a
 *      daughter can easily get one and her sister three.
 *
 *   3. Dilution is not a chemical reaction. In the flask model a protein with no
 *      spoiling tag still disappears at kdp, which is really the culture doubling.
 *      Here nothing disappears for that reason. Molecules are lost only to their own
 *      tag, and the halving happens at division, where it belongs. Averaged over a
 *      cycle the two agree, which the tests check.
 *
 * Nothing here draws or stores anything. js/noise-view.js is the trench on screen.
 */
(function (factory) {
  'use strict';
  const engine =
    typeof module === 'object' && module.exports ? require('./engine.js') : globalThis.Splice.engine;
  const parts =
    typeof module === 'object' && module.exports ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(engine, parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.noise = api;
  }
})(function (engine, parts) {
  'use strict';

  const K = parts.CONSTANTS;

  const TUNE = Object.freeze({
    /*
     * How fast a switchable starter flicks between shut and open, per minute. The mean
     * is unchanged by this - a starter open a third of the time at full rate makes what
     * the flask model says it makes - but the slower it flicks, the longer a cell sits
     * at the wrong level, and the wider the family spreads out. Measured bursts in live
     * E. coli last minutes, not seconds, so this is slow on purpose.
     */
    flick: 0.5,
    /* Minutes from a newborn cell to its own division, at 37 degrees. */
    cycle: Math.LN2 / K.kdp,
    /*
     * A newborn's volume, in the units the flask model's concentrations are in. It is
     * ln 2 rather than 1 on purpose: a cell doubles from here, so its volume averaged
     * over a cycle comes to exactly 1, and the flask's "AU" - which is a concentration
     * per average cell - lines up with molecules over volume here. Pick 1 instead and
     * every reading in the trench sits 30 per cent below the bench's answer for no
     * reason a player could ever work out.
     */
    bornAt: Math.LN2,
    /* The biggest step the leap may take: past this the Poisson draws stop being fair. */
    maxStep: 0.5,
    /*
     * Rings of DNA a cell carries for one copy-number's worth of gene dose. The flask
     * model counts dose as a multiplier, which says nothing about how lopsided a split
     * can be; counting rings does. A dozen is the low end of a real plasmid and makes
     * the coin toss plainly visible without ever losing the construct altogether.
     */
    rings: 50,
    /* How much of a cell's shortfall in rings it carries past the next division. */
    copyMemory: 0.12,
  });

  /* ------------------------------------------------------------ randomness

   One seed, one history. A level that plays differently every time cannot be taught
   from, so every draw in this file comes out of a generator the caller owns.
  */

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* A whole number of events in a window, mean m. Knuth below 30, normal above it. */
  function poisson(next, m) {
    if (!(m > 0)) return 0;
    if (m < 30) {
      const limit = Math.exp(-m);
      let k = 0;
      let p = 1;
      do {
        k += 1;
        p *= next();
      } while (p > limit);
      return k - 1;
    }
    const u = Math.max(next(), 1e-9);
    const v = next();
    const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return Math.max(0, Math.round(m + Math.sqrt(m) * g));
  }

  /* How many of n land on this side of the coin. Exact below 25, normal above. */
  function binomial(next, n, p) {
    if (n <= 0) return 0;
    if (n < 25) {
      let hits = 0;
      for (let i = 0; i < n; i++) if (next() < p) hits += 1;
      return hits;
    }
    const u = Math.max(next(), 1e-9);
    const v = next();
    const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    const draw = Math.round(n * p + Math.sqrt(n * p * (1 - p)) * g);
    return Math.max(0, Math.min(n, draw));
  }

  /* ------------------------------------------------------------- the plan

   What the engine already knows about a construct, in the shape this file needs: the
   units that can flick, the genes they drive, and how many rings the cell carries.
  */

  function plan(ids) {
    const tree = engine.parse(ids);
    const units = tree.units.map(function (unit) {
      return {
        index: unit.index,
        promoter: unit.promoter,
        tune: unit.tune,
        /* A starter with nothing to switch it never shuts, so it never flicks. */
        switchable: unit.promoter.regulation.kind !== 'constitutive',
      };
    });
    const genes = [];
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        genes.push({
          unit: unit.index,
          sources: gene.sources,
          protein: gene.protein,
          strength: gene.strength,
          brightness: gene.brightness,
          /* The tag's own doing. Dilution is division's job here, so it is not in this. */
          degrade: Math.max(0, gene.loss - K.kdp),
          /* Parcel size: proteins made off one message before it is destroyed. */
          parcel: (K.ktl * gene.strength) / K.kdm,
          effect: gene.cds.effect || null,
          /* What colour this one shows as, if it shows at all: green, red, blue. */
          colour: gene.cds.reporter ? gene.cds.colour || 'green' : null,
        });
      }
    }
    const species = [];
    for (const gene of genes) if (species.indexOf(gene.protein) === -1) species.push(gene.protein);
    const copies = (tree.backbones || [])[0];
    return {
      ids: ids.slice(),
      units: units,
      genes: genes,
      species: species,
      copies: copies && typeof copies.part.copies === 'number' ? copies.part.copies : 1,
      ok: tree.units.length > 0 && genes.length > 0,
    };
  }

  /* --------------------------------------------------------------- a cell

   A cell is whole numbers: rings of DNA, messages per gene, molecules per gene, and
   how big it has grown. Everything a player sees is read off these.
  */

  let serial = 0;

  function newCell(aPlan, options) {
    const opts = options || {};
    serial += 1;
    const cell = {
      id: opts.id || 'c' + serial,
      parent: opts.parent || null,
      born: opts.born || 0,
      generation: opts.generation || 0,
      /* Where in its cycle it starts, so a fresh trench is not in lockstep. */
      size: opts.size || TUNE.bornAt,
      dna: opts.dna === undefined ? Math.round(aPlan.copies * TUNE.rings) : opts.dna,
      open: aPlan.units.map(function (u) { return u.switchable ? 0 : 1; }),
      mrna: aPlan.genes.map(function () { return 0; }),
      count: aPlan.genes.map(function () { return 0; }),
      alive: true,
      divisions: 0,
    };
    if (opts.count) {
      aPlan.genes.forEach(function (gene, i) {
        if (typeof opts.count[i] === 'number') cell.count[i] = opts.count[i];
      });
    }
    return cell;
  }

  /* The concentration of every protein in this cell, in the flask model's own units. */
  function levels(aPlan, cell) {
    const out = Object.create(null);
    for (const name of aPlan.species) out[name] = 0;
    aPlan.genes.forEach(function (gene, i) {
      out[gene.protein] += cell.count[i] / cell.size;
    });
    return out;
  }

  /* What the cell is making light with, as a fraction of a bright cell. */
  function glow(aPlan, cell) {
    let most = 0;
    aPlan.genes.forEach(function (gene, i) {
      if (!gene.brightness || gene.brightness <= 0) return;
      if (gene.effect && gene.effect.kind && gene.effect.kind !== 'glow') return;
      most = Math.max(most, (cell.count[i] / cell.size) * gene.brightness);
    });
    return most / 900;
  }

  /*
   * The light coming out of one cell, split by colour, each as a fraction of a bright
   * cell. This is what the trench is drawn from: a cell holding both shows both.
   */
  function shades(aPlan, cell) {
    const out = Object.create(null);
    aPlan.genes.forEach(function (gene, i) {
      if (!gene.colour) return;
      const share = ((cell.count[i] / cell.size) * gene.brightness) / 900;
      out[gene.colour] = Math.max(out[gene.colour] || 0, share);
    });
    return out;
  }

  /* ---------------------------------------------------------------- a step

   Tau-leaping: over a short window every reaction fires a whole number of times, drawn
   from a Poisson with the mean the rates give. Small enough and it is exact; too large
   and a pool goes negative, so the window is capped and the draws are clamped.
  */

  function stepCell(aPlan, cell, world, dt, next) {
    if (!cell.alive) return null;
    const chemicals = world.chemicals || {};
    const here = engine.blockerLevels(levels(aPlan, cell));

    /* How open each starter is right now, and whether it flicks this window. */
    const openness = aPlan.units.map(function (unit, u) {
      const full = unit.promoter.pmax * unit.tune;
      const held = full > 0 ? engine.activity(unit.promoter, chemicals, here) / unit.promoter.pmax : 0;
      const share = Math.max(0, Math.min(1, held));
      if (!unit.switchable) {
        cell.open[u] = 1;
        return full * share;
      }
      /*
       * Shut and open at rates that hold the average at `share` and flick at TUNE.flick.
       * One draw a window: a fair coin against the chance of flicking in that window.
       */
      const toOpen = TUNE.flick * share;
      const toShut = TUNE.flick * (1 - share);
      const rate = cell.open[u] ? toShut : toOpen;
      if (next() < 1 - Math.exp(-rate * dt)) cell.open[u] = cell.open[u] ? 0 : 1;
      return cell.open[u] ? full : 0;
    });

    /* Messages: made while the starter is open, destroyed at kdm, dosed by ring count. */
    aPlan.genes.forEach(function (gene, i) {
      let rate = 0;
      for (const source of gene.sources) rate += source.fraction * openness[source.unit];
      /* Gene dose: how many rings this cell happens to be holding, against the usual. */
      const dose = cell.dna / TUNE.rings;
      const made = poisson(next, rate * dose * dt);
      const gone = Math.min(cell.mrna[i], poisson(next, K.kdm * cell.mrna[i] * dt));
      cell.mrna[i] += made - gone;

      /* Protein: read off every message it has, and lost only to its own tag. */
      const born = poisson(next, K.ktl * gene.strength * gene.brightness * cell.mrna[i] * dt);
      const died = gene.degrade
        ? Math.min(cell.count[i], poisson(next, gene.degrade * cell.count[i] * dt))
        : 0;
      cell.count[i] += born - died;
      if (cell.count[i] < 0) cell.count[i] = 0;
    });

    /*
     * Growing. Warm dish, fast cycle; cold room, slow one. See engine.growth. A cell can
     * also be carrying something that costs it: holding a defence is not free, and the
     * cell that holds one divides more slowly than the cell that gambled on not needing
     * it. That trade is the whole of bet-hedging, so it is in the growth rate, where a
     * player can watch it happen.
     */
    let rate = engine.growth(chemicals.temperature) * (world.slow || 1);
    if (world.cost) {
      const held = levels(aPlan, cell)[world.cost.protein] || 0;
      const share = Math.min(1, held / (world.cost.full || 300));
      rate *= 1 - (world.cost.slow || 0) * share;
    }
    cell.size *= Math.exp((Math.LN2 / TUNE.cycle) * rate * dt);
    if (cell.size < 2 * TUNE.bornAt) return null;
    return divide(aPlan, cell, world, next);
  }

  /*
   * One cell becomes two. The rings copy themselves first, then every molecule picks a
   * side. The cell handed back is the mother's own half - she keeps her name and her
   * history - and the daughter is the new one.
   */
  function divide(aPlan, cell, world, next) {
    const now = (world.t === undefined ? 0 : world.t);
    serial += 1;
    const sister = {
      id: 'c' + serial,
      parent: cell.id,
      born: now,
      generation: cell.generation + 1,
      size: TUNE.bornAt,
      dna: 0,
      open: cell.open.slice(),
      mrna: [],
      count: [],
      alive: true,
      divisions: 0,
    };

    /*
     * The rings copy themselves to a set point rather than simply doubling. A plasmid
     * counts itself: a cell that came out of the last split short makes up most of the
     * difference before the next one, which is why copy number scatters but does not
     * wander off (Paulsson & Ehrenberg 2001, "Noise in a minimal regulatory network",
     * Q Rev Biophys 34:1). Without this the count is a random walk and a line of cells
     * eventually loses the construct.
     */
    const set = Math.max(1, Math.round((aPlan.copies || 1) * TUNE.rings));
    const total = Math.max(2, Math.round(2 * set + (cell.dna - set) * TUNE.copyMemory));
    const rings = binomial(next, total, 0.5);
    sister.dna = total - rings;
    cell.dna = rings;

    for (let i = 0; i < cell.count.length; i++) {
      const keptM = binomial(next, cell.mrna[i], 0.5);
      sister.mrna[i] = cell.mrna[i] - keptM;
      cell.mrna[i] = keptM;
      const keptP = binomial(next, cell.count[i], 0.5);
      sister.count[i] = cell.count[i] - keptP;
      cell.count[i] = keptP;
    }

    cell.size = TUNE.bornAt;
    cell.generation += 1;
    cell.divisions += 1;
    cell.born = now;
    return { mother: cell, daughter: sister, at: now };
  }

  /* ------------------------------------------------------------ the trench

   A mother machine: narrow channels, closed at one end, each holding one cell that
   cannot be washed away. She divides; her daughters are pushed down the channel and
   out. One cell therefore has an unbroken record hundreds of generations long, which
   is how single-cell biology is actually done (Wang, Robert, Pelletier, Dang, Taddei,
   Wright & Jun 2010, "Robust growth of Escherichia coli", Curr Biol 20:1099).

   This runs several channels at once, keeps every birth as a line in a family tree,
   and hands back both. Nothing is drawn here.
  */

  function start(ids, options) {
    const opts = options || {};
    const aPlan = plan(ids);
    const channels = Math.max(1, Math.round(opts.channels || 6));
    const next = rng(opts.seed === undefined ? 1 : opts.seed);
    const lanes = [];
    for (let c = 0; c < channels; c++) {
      const mother = newCell(aPlan, {
        /* Staggered starts, or every channel divides on the same beat. */
        size: TUNE.bornAt * (1 + 0.9 * next()),
        count: opts.start ? startCounts(aPlan, opts.start) : null,
      });
      mother.lane = c;
      mother.mother = true;
      lanes.push({ index: c, mother: mother, line: [mother], washed: [] });
    }
    return {
      plan: aPlan,
      lanes: lanes,
      births: [],
      samples: [],
      next: next,
      t: 0,
      minutes: Math.max(1, opts.minutes || 180),
      keep: Math.max(1, Math.round(opts.keep || 4)),
      step: Math.min(TUNE.maxStep, opts.step || 0.25),
      sample: opts.sample || 0,
      world: {
        chemicals: engineChemicals(opts),
        t: 0,
        slow: opts.slow || 1,
        /* { protein, full, slow }: what a cell pays for holding something. */
        cost: opts.cost || null,
      },
      /*
       * A dose that comes in partway through, and what it takes to live through it:
       * { at, needs, protein, says }. Everything under `needs` of that protein stops.
       */
      challenge: opts.challenge || null,
      dosed: false,
      cells: allCells,
      living: livingCells,
    };
  }

  function allCells() {
    const out = [];
    for (const lane of this.lanes) for (const cell of lane.line) out.push(cell);
    return out;
  }

  function livingCells() {
    return this.cells().filter(function (cell) { return cell.alive; });
  }

  /*
   * Carry the whole trench forward by `minutes` of dish time, in windows small enough
   * for the leap to be fair. The same call serves the screen, a frame at a time, and
   * the tests, in one go: a run watched and a run checked must agree, so nothing here
   * depends on how big a bite the caller takes.
   */
  function advance(run, minutes) {
    let left = Math.min(minutes, Math.max(0, run.minutes - run.t));
    while (left > 1e-9) {
      const dt = Math.min(run.step, left);
      run.t += dt;
      run.world.t = run.t;
      for (const lane of run.lanes) {
        for (const cell of lane.line.slice()) {
          const split = stepCell(run.plan, cell, run.world, dt, run.next);
          if (!split) continue;
          split.daughter.lane = lane.index;
          run.births.push({
            at: split.at,
            lane: lane.index,
            mother: split.mother.id,
            daughter: split.daughter.id,
            generation: split.daughter.generation,
            motherGlow: glow(run.plan, split.mother),
            daughterGlow: glow(run.plan, split.daughter),
            /* Which colour each of them was showing, for the family tree. */
            motherShades: shades(run.plan, split.mother),
            daughterShades: shades(run.plan, split.daughter),
          });
          /*
           * Physically, a daughter appears right behind the cell that made her and
           * shoves everyone beyond her towards the open end. Putting her anywhere else
           * means the mother's own daughter is washed away the instant she is born.
           */
          lane.line.splice(lane.line.indexOf(cell) + 1, 0, split.daughter);
        }
        /* The channel only holds so many. The far ones wash out of the picture. */
        /* The far end is open: whoever is pushed past it is gone. */
        while (lane.line.length > run.keep + 1) {
          const gone = lane.line.pop();
          gone.washedAt = run.t;
          lane.washed.push(gone);
        }
      }
      if (run.challenge && !run.dosed && run.t >= run.challenge.at) dose(run);
      if (run.sample && run.t >= (run.samples.length + 1) * run.sample) {
        run.samples.push({
          t: run.t,
          cells: run.lanes.map(function (l) { return glow(run.plan, l.mother); }),
        });
      }
      left -= dt;
    }
    return run;
  }

  /*
   * The dose lands. Every cell holding less than it takes to survive stops there: it
   * keeps its place in the channel and its line in the tree, and makes nothing more.
   * This is the whole point of hedging a bet - the few cells that happened to be in the
   * other state are the ones that carry on (Balaban, Merrin, Chait, Kowalik & Leibler
   * 2004, "Bacterial persistence as a phenotypic switch", Science 305:1622).
   */
  function dose(run) {
    run.dosed = true;
    const what = run.challenge;
    let ready = 0;
    let of = 0;
    for (const lane of run.lanes) {
      for (const cell of lane.line) {
        if (!cell.alive) continue;
        of += 1;
        const held = levels(run.plan, cell)[what.protein] || 0;
        if (held < what.needs) {
          cell.alive = false;
          cell.diedAt = run.t;
        } else {
          cell.survived = true;
          ready += 1;
        }
      }
    }
    /* Who was ready has to be counted here: by the end, most of them have washed out. */
    run.doseReport = { at: run.t, ready: ready, of: of, share: of ? ready / of : 0 };
  }

  /* The whole run in one call, for a test or a check. */
  function trench(ids, options) {
    const run = start(ids, options);
    return advance(run, run.minutes);
  }

  function engineChemicals(opts) {
    const base = Object.assign(Object.create(null), parts.DEFAULT_ENVIRONMENT || {});
    return Object.assign(base, opts.chemicals || {});
  }

  function startCounts(aPlan, start) {
    const counts = [];
    aPlan.genes.forEach(function (gene, i) {
      counts[i] = Math.round((start[gene.protein] || 0) * TUNE.bornAt);
    });
    return counts;
  }

  /* ------------------------------------------------------------- measuring

   What a population looks like, in the numbers a brief can ask for. The spread is the
   coefficient of variation: the scatter as a fraction of the average, which is how
   expression noise is always reported.
  */

  function spreadOf(values) {
    const n = values.length;
    if (!n) return { mean: 0, cv: 0, n: 0 };
    let sum = 0;
    for (const v of values) sum += v;
    const mean = sum / n;
    let sq = 0;
    for (const v of values) sq += (v - mean) * (v - mean);
    const sd = Math.sqrt(sq / Math.max(1, n - 1));
    return { mean: mean, cv: mean > 0 ? sd / mean : 0, sd: sd, n: n };
  }

  /* Every cell in view, measured on one protein's concentration. */
  function readOut(run, protein) {
    const aPlan = run.plan;
    const cells = run.cells();
    const values = cells.map(function (cell) {
      const lv = levels(aPlan, cell);
      return protein ? lv[protein] || 0 : glow(aPlan, cell) * 900;
    });
    const spread = spreadOf(values);
    return {
      values: values,
      mean: spread.mean,
      cv: spread.cv,
      n: spread.n,
      on: values.filter(function (v) { return v >= K.onAbove; }).length,
      off: values.filter(function (v) { return v <= K.offBelow; }).length,
    };
  }

  /*
   * How often a daughter ends up in the same state as her mother. A circuit with memory
   * in it passes its state down; a noisy one with no memory does not. This is the number
   * the family tree is a picture of.
   */
  function inheritance(run, protein) {
    const aPlan = run.plan;
    const byId = Object.create(null);
    for (const lane of run.lanes) {
      for (const cell of lane.line.concat(lane.washed)) byId[cell.id] = cell;
    }
    let same = 0;
    let counted = 0;
    for (const birth of run.births) {
      const m = birth.motherGlow;
      const d = birth.daughterGlow;
      const mOn = m * 900 >= K.onAbove;
      const dOn = d * 900 >= K.onAbove;
      const mOff = m * 900 <= K.offBelow;
      const dOff = d * 900 <= K.offBelow;
      if (!(mOn || mOff) || !(dOn || dOff)) continue;
      counted += 1;
      if ((mOn && dOn) || (mOff && dOff)) same += 1;
    }
    return { same: same, of: counted, share: counted ? same / counted : 0 };
  }

  return {
    TUNE: TUNE,
    rng: rng,
    poisson: poisson,
    binomial: binomial,
    plan: plan,
    newCell: newCell,
    levels: levels,
    glow: glow,
    shades: shades,
    stepCell: stepCell,
    start: start,
    advance: advance,
    trench: trench,
    spreadOf: spreadOf,
    readOut: readOut,
    inheritance: inheritance,
  };
});
