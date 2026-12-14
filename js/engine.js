/*
 * Splice: the model. Pure functions only.
 *
 * This file depends on nothing but js/parts.js, and never touches window or document.
 * That separation is deliberate: it is what makes the tests meaningful and the model
 * reviewable on its own. The three lines below pick the parts library up from require
 * in Node and from the shared namespace in the browser, and that is the whole of the
 * environment handling.
 *
 * Arbitrary units (AU) throughout. See README.md for the equations and parameters.
 */
(function (factory) {
  'use strict';
  const parts =
    typeof module === 'object' && module.exports
      ? require('./parts.js')
      : globalThis.Splice.parts;
  /* The pathway solver, which is pure in the same way and depends on parts alone. */
  const metabolism =
    typeof module === 'object' && module.exports
      ? require('./metabolism.js')
      : globalThis.Splice.metabolism;
  /* What the cell can afford, which is pure in the same way again. */
  const physiology =
    typeof module === 'object' && module.exports
      ? require('./physiology.js')
      : globalThis.Splice.physiology;
  const api = factory(parts, metabolism, physiology);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.engine = api;
  }
})(function (parts, metabolism, physiology) {
  'use strict';

  const { CONSTANTS, HOST, INDUCERS, ENVIRONMENT, DEFAULT_ENVIRONMENT, TYPE_ORDER, getPart } = parts;

  /* ----------------------------------------------------------------- parsing */

  /*
   * Walk a list of part ids and group them into transcription units.
   *
   * A promoter starts a unit. The unit collects (start here, gene) pairs until a
   * stopper or the next promoter. Blocks before the first promoter belong to no unit.
   *
   * A stopper is not a wall. Each unit carries a readthrough, the fraction of the
   * reading that gets past its stopper and on into the next unit, and each gene
   * carries the list of units that drive it: its own at the full rate, and every unit
   * upstream discounted by the stoppers in between. A unit with no stopper stops
   * nothing, so its readthrough is 1.
   *
   * Returns { units, orphans, blocks }, where every reported position is an index
   * into the input list so the interface can point at the offending block.
   */
  function parse(ids) {
    const blocks = ids.map(function (id, index) {
      return { id: id, index: index, part: getPart(id) };
    });

    const units = [];
    const orphans = [];
    const sites = [];
    const backbones = [];
    let unit = null;
    let pendingRbs = null;

    function closeUnit(terminator) {
      if (!unit) return;
      if (pendingRbs) {
        unit.danglingRbs.push(pendingRbs);
        pendingRbs = null;
      }
      unit.terminator = terminator;
      unit.end = terminator ? terminator.index : null;
      unit.readthrough = terminator ? terminator.part.readthrough : 1;
      units.push(unit);
      unit = null;
    }

    for (const block of blocks) {
      const part = block.part;
      if (!part) continue;

      if (part.type === 'promoter') {
        closeUnit(null);
        unit = {
          index: units.length,
          promoter: part,
          promoterIndex: block.index,
          genes: [],
          guides: [],
          rnas: [],
          danglingRbs: [],
          genesWithoutRbs: [],
          strayTags: [],
          strayTunes: [],
          tune: 1,
          tuneIndex: null,
          terminator: null,
          end: null,
        };
        continue;
      }

      /*
       * The backbone is the ring the whole construct rides in, not a stretch the cell
       * reads. It sets how many copies of everything the cell carries, so it belongs
       * to no unit either.
       */
      if (part.type === 'backbone') {
        backbones.push(block);
        continue;
      }

      /*
       * A landing site is a piece of punctuation in the DNA rather than something the
       * cell reads, so it belongs to no unit: it marks a place a recombinase can cut.
       */
      if (part.type === 'site') {
        sites.push(block);
        continue;
      }

      if (!unit) {
        orphans.push(block);
        continue;
      }

      if (part.type === 'rbs') {
        if (pendingRbs) unit.danglingRbs.push(pendingRbs);
        pendingRbs = block;
      } else if (part.type === 'cds') {
        if (pendingRbs) {
          unit.genes.push({
            unit: unit.index,
            cds: part,
            cdsIndex: block.index,
            rbs: pendingRbs.part,
            rbsIndex: pendingRbs.index,
            strength: pendingRbs.part.strength,
            /*
             * A wild landing pad may be folded shut until the dish is in the right
             * state: an RNA thermometer only unfolds when it is warm enough. The gate
             * is read fresh every step, so an event that warms the dish opens it.
             */
            gate: pendingRbs.part.sense || null,
            /*
             * A locked landing pad is folded shut on itself and makes nothing at all
             * until the key RNA named here is about. See rnaGate.
             */
            needsKey: pendingRbs.part.needsKey || null,
            protein: part.protein,
            /* Light per unit of mRNA. Only reporters differ; everything else is 1. */
            brightness: typeof part.brightness === 'number' ? part.brightness : 1,
            /* A tag may follow and change these two. */
            tag: null,
            loss: CONSTANTS.kdp,
          });
          pendingRbs = null;
        } else {
          unit.genesWithoutRbs.push(block);
        }
      } else if (part.type === 'guide') {
        /*
         * A guide is RNA, not protein: it is never translated, so it needs no landing
         * pad in front of it. Anything waiting to land is still waiting afterwards.
         */
        unit.guides.push({
          unit: unit.index,
          part: part,
          index: block.index,
          target: part.target,
        });
      } else if (part.type === 'srna') {
        /*
         * A small RNA is RNA, like a guide: never translated, so it needs no landing
         * pad in front of it, and anything waiting to land is still waiting after it.
         * What it works on is a landing pad rather than a starter, which is the whole
         * difference between this and CRISPR: it acts on the message, not the DNA.
         */
        unit.rnas.push({
          unit: unit.index,
          part: part,
          index: block.index,
          targets: [].concat(part.target || []),
          opens: !!part.opens,
        });
      } else if (part.type === 'tune') {
        /* A dial belongs to the starter right in front of it, and only one does. */
        if (block.index === unit.promoterIndex + 1 && unit.tune === 1) {
          unit.tune = part.factor;
          unit.tuneIndex = block.index;
        } else {
          unit.strayTunes.push(block);
        }
      } else if (part.type === 'tag') {
        /* A tag belongs to the gene right in front of it, and only the first one does. */
        const last = unit.genes[unit.genes.length - 1];
        if (last && !last.tag && last.cdsIndex === block.index - 1) {
          last.tag = part;
          last.loss = Math.LN2 / part.halfLife;
        } else {
          unit.strayTags.push(block);
        }
      } else if (part.type === 'terminator') {
        closeUnit(block);
      }
    }
    closeUnit(null);

    /*
     * Work out what drives each gene. Walking back from the gene's own unit, the
     * fraction surviving from an upstream unit is the product of the readthroughs of
     * every stopper between the two.
     */
    for (let k = 0; k < units.length; k++) {
      const sources = [{ unit: k, fraction: 1 }];
      let fraction = 1;
      for (let j = k - 1; j >= 0; j--) {
        fraction *= units[j].readthrough;
        if (fraction === 0) break;
        sources.unshift({ unit: j, fraction: fraction });
      }
      for (const gene of units[k].genes) gene.sources = sources;
    }

    /*
     * Pair the sites up. A recombinase works on two sites of its own family facing the
     * same way: it joins them and throws away everything in between, for good. Sites
     * pair in the order they are placed, first with second, third with fourth, so a
     * lone site at the end is left unpaired and does nothing.
     */
    const regions = [];
    const waiting = Object.create(null);
    for (const block of sites) {
      const family = block.part.family;
      if (waiting[family]) {
        regions.push({
          family: family,
          from: waiting[family].index,
          to: block.index,
          sites: [waiting[family].index, block.index],
        });
        waiting[family] = null;
      } else {
        waiting[family] = block;
      }
    }
    const loneSites = [];
    for (const family of Object.keys(waiting)) {
      if (waiting[family]) loneSites.push(waiting[family]);
    }

    return {
      units: units,
      orphans: orphans,
      blocks: blocks,
      sites: sites,
      backbones: backbones,
      regions: regions,
      loneSites: loneSites,
    };
  }

  /*
   * How many copies of the construct the cell carries: the ring it rides in decides it,
   * and with no ring named the cell carries the usual number, as every level did before
   * backbones existed. Two rings is an error, so the first one wins here.
   */
  function copiesOf(tree) {
    const first = (tree.backbones || [])[0];
    return first && typeof first.part.copies === 'number' ? first.part.copies : 1;
  }

  /* The rate a gene is transcribed at, summed over every unit that drives it. */
  function transcription(gene, unitActivity) {
    let rate = 0;
    for (const source of gene.sources) {
      rate += source.fraction * unitActivity[source.unit];
    }
    return rate;
  }

  /* --------------------------------------------------- promoter regulation */

  function inducerForBlocker(blocker) {
    for (const key of Object.keys(INDUCERS)) {
      if (INDUCERS[key].blocker === blocker) return INDUCERS[key];
    }
    return null;
  }

  /*
   * How much of a promoter's maximum output is available, from 0 to 1.
   *
   * constitutive  regulation = 1
   * repressed     R_eff      = R / (1 + (I / Ki) ^ 2)
   *               regulation = 1 / (1 + (R_eff / K) ^ n)
   * activated     regulation = (S / Ks) ^ n / (1 + (S / Ks) ^ n)
   * coactivated   A* = A * (S / Ks) ^ n / (1 + (S / Ks) ^ n)
   *               regulation = (A* / Ka) ^ n / (1 + (A* / Ka) ^ n)
   *               so it takes the helper protein and the signal together
   *
   * sensed        regulation = leak + (1 - leak) / (1 + e ^ (-(V - at) / width))
   *               with the sign flipped for a falling sense, where V is the condition
   *               the dish is in. A logistic in the reading's own units, because
   *               degrees are differences rather than multiples.
   *
   * Then every one of those, the always-on promoters apart, is held off the floor:
   *
   *   regulation = leak + (1 - leak) * (the rule above)
   *
   * because a switch that is off is never all the way off. A blocker sits on its
   * operator and falls off again, and while it is off the polymerase can start; an
   * activated promoter fires now and then with no activator there at all. The
   * measured number for a part is its on/off ratio, and a hundredfold ratio means a
   * hundredth of maximum with nothing switching it on. That floor is what stops a
   * cascade of inverters having infinite gain, and it is the reason a circuit needs
   * spoiling tags to get a dark state back from the leak above it.
   *
   * Conditions and chemicals arrive in the same map: a sensing promoter looks its
   * condition up by name, and falls back to the value an untouched dish sits at, so a
   * run that says nothing about the world still means something.
   *
   * blockers holds the current level of each blocker protein, which is the host
   * background plus anything the circuit itself is making.
   */
  /*
   * How far open something that reads a condition is, from its leak to all the way.
   * A logistic in the reading's own units, because degrees are differences rather
   * than multiples, with the sign flipped for a falling sense. Shared by a sensing
   * promoter and by an RNA thermometer in front of a gene.
   */
  function sensedFraction(spec, chemicals) {
    const chem = chemicals || {};
    const known = ENVIRONMENT[spec.sense];
    const fallback = known ? known.default : 0;
    const V = typeof chem[spec.sense] === 'number' ? chem[spec.sense] : fallback;
    const leak = typeof spec.leak === 'number' ? spec.leak : 0;
    const width = spec.width || 1;
    const x = (spec.direction === 'down' ? spec.at - V : V - spec.at) / width;
    /* Written so a large magnitude cannot overflow the exponential. */
    const open = x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
    return leak + (1 - leak) * open;
  }

  /*
   * How open a gene's landing pad is, given the small RNAs about.
   *
   *   a silencer paired to the pad:   1 / (1 + (s / K) ^ 2)
   *   a locked pad, with its key:     k ^ 2 / (k ^ 2 + K ^ 2)
   *
   * Squared both times, because the RNAs pair with the message stoichiometrically:
   * below the amount it takes to cover every copy almost nothing happens, and above
   * it almost nothing is left uncovered. That sharpness is what makes a small RNA
   * worth having over a weaker blocker.
   */
  function rnaGate(gene, shut, keys) {
    const pad = gene.rbs ? gene.rbs.id : null;
    if (!pad) return 1;
    let open = 1;
    const silencing = shut[pad] || 0;
    if (silencing > 0) {
      const x = silencing / CONSTANTS.srnaK;
      open /= 1 + x * x;
    }
    if (gene.needsKey) {
      const key = keys[pad] || 0;
      open *= (key * key) / (key * key + CONSTANTS.srnaK * CONSTANTS.srnaK);
    }
    return open;
  }

  function regulation(promoter, chemicals, blockers) {
    const reg = promoter.regulation;
    const chem = chemicals || {};
    const levels = blockers || {};

    if (reg.kind === 'constitutive') return 1;

    /* leak + (1 - leak) * open: the floor under every switched promoter. */
    const floor = typeof reg.leak === 'number' ? reg.leak : 0;
    const held = function (open) { return floor + (1 - floor) * open; };

    if (reg.kind === 'repressed') {
      const R = levels[reg.blocker] || 0;
      const inducer = inducerForBlocker(reg.blocker);
      const I = inducer ? chem[inducer.id] || 0 : 0;
      const Ki = inducer ? inducer.Ki : 1;
      const Reff = R / (1 + Math.pow(I / Ki, CONSTANTS.inducerHill));
      return held(1 / (1 + Math.pow(Reff / reg.K, reg.n)));
    }

    if (reg.kind === 'activated') {
      const S = chem[reg.inducer] || 0;
      const x = Math.pow(S / reg.Ks, reg.n);
      return held(x / (1 + x));
    }

    if (reg.kind === 'sensed') return sensedFraction(reg, chem);

    /*
     * Two things at once: the helper protein the circuit makes, and the signal you add.
     * The signal is what makes the helper able to open the promoter, so neither one on
     * its own does anything.
     */
    /*
     * Driven by a protein of the circuit's own, with nothing to add to the dish. A
     * polymerase of its own is how a cell is given a wire nobody else is using: the
     * host's own machinery cannot read this starter at all, and the only thing that
     * can is the protein the circuit builds.
     */
    if (reg.kind === 'driven') {
      const P = levels[reg.by] || 0;
      const x = Math.pow(P / reg.K, reg.n);
      return held(x / (1 + x));
    }

    if (reg.kind === 'coactivated') {
      const A = levels[reg.activator] || 0;
      const S = chem[reg.inducer] || 0;
      const s = Math.pow(S / reg.Ks, reg.n);
      const active = A * (s / (1 + s));
      const x = Math.pow(active / reg.Ka, reg.n);
      return held(x / (1 + x));
    }

    return 1;
  }

  /*
   * CRISPR interference. A guide is a short piece of RNA that carries dCas9 to one
   * named promoter and parks it there, and a parked dCas9 is a roadblock: the
   * polymerase cannot get past. It takes both, because a guide with nothing to carry
   * does nothing and dCas9 with nowhere to go does nothing either, so what matters is
   * however much of the two can pair up.
   *
   *   C = min(dCas9, guide)
   *   silencing = 1 / (1 + (C / Kc) ^ 2)
   *
   * The levels arrive in the same map the blockers do, under 'dCas9' and under
   * 'guide:' plus the promoter the guide names, so a promoter nothing is aimed at is
   * left exactly as it was.
   */
  function silencing(promoter, blockers) {
    const levels = blockers || {};
    const cas = levels.dCas9 || 0;
    if (!cas) return 1;
    const guide = levels['guide:' + promoter.id] || 0;
    if (!guide) return 1;
    const complex = Math.min(cas, guide);
    return 1 / (1 + Math.pow(complex / CONSTANTS.crisprK, 2));
  }

  /* Promoter output, A = Pmax * regulation * silencing. */
  function activity(promoter, chemicals, blockers) {
    return promoter.pmax * regulation(promoter, chemicals, blockers) * silencing(promoter, blockers);
  }

  /*
   * ------------------------------------------------------------------ growth
   *
   * Nothing in the cell is thrown away. A protein with no spoiling tag on it goes
   * only one way: the cell divides, and each daughter gets half. That is what kdp is,
   * and it is therefore not a constant of the protein at all but a fact about how
   * fast the culture is growing. Put the dish in the cold room and the cells divide
   * perhaps two and a half times more slowly, so the same circuit piles its protein
   * up two and a half times higher, and takes two and a half times as long to get
   * there. Warm it past 43 and they stop growing altogether.
   *
   * growth(T) is that rate as a multiple of the rate at 37 degrees, following the
   * square-root (Ratkowsky) law for bacterial cultures. See parts.CONSTANTS.
   */
  function growth(temperature) {
    const T = typeof temperature === 'number' ? temperature : DEFAULT_ENVIRONMENT.temperature;
    const low = CONSTANTS.growthTmin;
    const high = CONSTANTS.growthTmax;
    const root = function (t) {
      if (t <= low) return 0;
      const climb = t - low;
      const fall = 1 - Math.exp(CONSTANTS.growthFall * (t - high));
      return climb * (fall > 0 ? fall : 0);
    };
    const here = root(T);
    const ref = root(DEFAULT_ENVIRONMENT.temperature);
    if (!(ref > 0)) return 1;
    const rate = Math.pow(here / ref, 2);
    /*
     * A floor, not a zero: cells that have stopped dividing still hold what they
     * have, and a model that divided by nothing here would hand back infinities.
     */
    return rate < 0.02 ? 0.02 : rate;
  }

  /* The host background, plus any blocker the circuit is currently making. */
  /*
   * Two halves of a split protein, folded back together. Neither half is anything on
   * its own, so what there is of the whole protein is set by whichever half is
   * scarcer, times how often a meeting actually works:
   *
   *   whole = yield * min(half A, half B)
   *
   * The halves are left where they are rather than being used up. That is a
   * simplification, and an honest one at the levels a circuit runs at: what matters
   * to everything downstream is that nothing is made until both halves are.
   */
  function assemble(proteins, splits) {
    if (!splits || !splits.length) return proteins;
    for (const split of splits) {
      if (split.halves.length < 2) continue;
      let least = Infinity;
      for (const name of split.halves) least = Math.min(least, proteins[name] || 0);
      if (!isFinite(least) || least <= 0) continue;
      proteins[split.protein] = (proteins[split.protein] || 0) + split.yield * least;
    }
    return proteins;
  }

  function blockerLevels(proteins) {
    const levels = Object.assign(Object.create(null), HOST.regulators);
    if (proteins) {
      for (const name of Object.keys(proteins)) {
        if (Object.prototype.hasOwnProperty.call(levels, name)) {
          levels[name] = (HOST.regulators[name] || 0) + proteins[name];
        }
      }
    }
    return levels;
  }

  /* -------------------------------------------------------------- validation */

  function nameOf(part, naming) {
    return naming === 'lab' ? part.lab : part.plain;
  }

  function burdenOf(units) {
    let total = 0;
    for (const unit of units) {
      for (const gene of unit.genes) {
        total += unit.promoter.pmax * unit.tune * gene.strength;
      }
      /*
       * A small RNA is transcribed and never translated, so it costs the cell
       * polymerases and no ribosomes at all. A tenth of a gene's share is about
       * right for how short it is, and it is what makes silencing with RNA cheap.
       */
      for (let r = 0; r < (unit.rnas || []).length; r++) {
        total += 0.1 * unit.promoter.pmax * unit.tune;
      }
    }
    return total;
  }

  /*
   * Check a construct. Errors block the run, warnings do not.
   * Every message says what to do rather than what is wrong.
   */
  /*
   * Room the cell has for your circuit, as a multiplier on its limits. One is the cell
   * you are given. A strain whose genome has been trimmed (js/genome.js) is no longer
   * copying and reading genes it does not need, and those ribosomes and that energy are
   * yours: 1.25 at the size of JCVI-syn3.0. Clamped, so nothing can hand over a cheat.
   */
  function headroomOf(options) {
    const h = Number(options && options.headroom);
    return Number.isFinite(h) ? Math.max(1, Math.min(1.5, h)) : 1;
  }

  function validate(ids, options) {
    const naming = (options && options.naming) === 'lab' ? 'lab' : 'plain';
    const tree = parse(ids);
    const errors = [];
    const warnings = [];

    const hasPromoter = tree.units.length > 0;

    if (ids.length && !hasPromoter) {
      errors.push({
        code: 'no-promoter',
        message: 'Nothing will be transcribed. Add a promoter at the start.',
        indices: [],
      });
    }

    for (const unit of tree.units) {
      for (const block of unit.genesWithoutRbs) {
        errors.push({
          code: 'cds-without-rbs',
          message:
            'Nothing will be made from ' +
            nameOf(block.part, naming) +
            '. Put a Volume block in front of it.',
          indices: [block.index],
        });
      }
      for (const block of unit.strayTags) {
        errors.push({
          code: 'tag-without-cds',
          message:
            'This ' +
            nameOf(block.part, naming) +
            ' block has nothing to tag. Put it right after a gene.',
          indices: [block.index],
        });
      }
      for (const block of unit.strayTunes) {
        errors.push({
          code: 'dial-without-promoter',
          message:
            'This ' +
            nameOf(block.part, naming) +
            ' block has no starter to turn down. Put it right after one, and only one dial each.',
          indices: [block.index],
        });
      }
      for (const block of unit.danglingRbs) {
        errors.push({
          code: 'rbs-without-cds',
          message: 'This Volume block has nothing to start. Put a gene after it.',
          indices: [block.index],
        });
      }
    }

    if (tree.orphans.length && hasPromoter) {
      errors.push({
        code: 'before-promoter',
        message: 'These blocks are doing nothing. Move them after a promoter.',
        indices: tree.orphans.map(function (b) {
          return b.index;
        }),
      });
    }

    for (const unit of tree.units) {
      if (!unit.terminator && unit.genes.length) {
        const last = unit.genes[unit.genes.length - 1];
        warnings.push({
          code: 'no-terminator',
          message:
            'Transcription runs on past ' +
            nameOf(last.cds, naming) +
            ' into whatever comes next. Add a Stop here block.',
          indices: [last.cdsIndex],
        });
      }
    }

    /*
     * A leaky stopper only matters when there is something after it for the reading
     * to run into, so the warning waits until a later unit has a gene.
     */
    for (let k = 0; k < tree.units.length; k++) {
      const unit = tree.units[k];
      if (!unit.terminator || unit.readthrough <= CONSTANTS.leakyAbove) continue;
      const feedsOn = tree.units.slice(k + 1).some(function (later) {
        return later.genes.length > 0;
      });
      if (!feedsOn) continue;
      warnings.push({
        code: 'readthrough',
        message:
          'Some of the reading gets past ' +
          nameOf(unit.terminator.part, naming) +
          ' and into what follows. Use a strong Stop here block to hold it back.',
        indices: [unit.terminator.index],
      });
    }

    /*
     * A promoter that needs a helper protein is dead until something makes that
     * helper, and the host makes none of it. Worth saying out loud, because the
     * promoter looks fine and the chemical alone does nothing.
     */
    const made = Object.create(null);
    for (const unit of tree.units) {
      for (const gene of unit.genes) made[gene.protein] = true;
    }
    for (const unit of tree.units) {
      const reg = unit.promoter.regulation;
      if (reg.kind !== 'coactivated') continue;
      if (made[reg.activator] || (HOST.regulators[reg.activator] || 0) > 0) continue;
      warnings.push({
        code: 'no-activator',
        message:
          'Nothing here makes ' + reg.activator + ', so ' +
          nameOf(unit.promoter, naming) + ' stays shut whatever you add. Build a stretch that makes it.',
        indices: [unit.promoterIndex],
      });
    }

    /*
     * CRISPR takes two halves. A guide with no dCas9 to carry does nothing at all,
     * and dCas9 with no guide has nowhere to sit, so each half on its own is worth
     * saying out loud: the construct looks finished and does nothing.
     */
    const guideBlocks = [];
    for (const unit of tree.units) for (const guide of unit.guides) guideBlocks.push(guide);
    /* Either set of scissors will carry a guide: the blunt ones park, the sharp ones cut. */
    const scissors = made.dCas9 || made.Cas9;
    if (guideBlocks.length && !scissors) {
      warnings.push({
        code: 'no-scissors',
        message:
          'Nothing here makes scissors, so the guide has nothing to carry and does nothing. ' +
          'Add a stretch that makes dCas9, or Cas9 if you mean to cut.',
        indices: guideBlocks.map(function (g) { return g.index; }),
      });
    }
    if (!guideBlocks.length && scissors) {
      warnings.push({
        code: 'no-guide',
        message:
          'Scissors are being made with no guide to send them anywhere, so they sit there doing ' +
          'nothing. Add a guide naming what you want cut.',
        indices: [],
      });
    }

    /*
     * Split proteins. One half of a protein, with nothing making the other, is a gene
     * that costs the cell everything and makes nothing at all: the halves do nothing
     * apart. It is worth saying, because the bench looks finished.
     */
    const halfBlocks = [];
    const halvesMade = Object.create(null);
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        if (!gene.cds.half) continue;
        halfBlocks.push(gene);
        (halvesMade[gene.cds.half.of] = halvesMade[gene.cds.half.of] || []).push(gene);
      }
    }
    for (const whole of Object.keys(halvesMade)) {
      const made = halvesMade[whole];
      const proteins = [];
      for (const gene of made) {
        if (proteins.indexOf(gene.protein) === -1) proteins.push(gene.protein);
      }
      if (proteins.length >= 2) continue;
      warnings.push({
        code: 'half-a-protein',
        message:
          'Half a protein does nothing on its own. Add a stretch that makes the other ' +
          'half, or this one is all cost and no answer.',
        indices: made.map(function (gene) { return gene.cdsIndex; }),
      });
    }

    /*
     * Small RNAs. A silencer written against a landing pad nothing uses covers
     * nothing, and a locked landing pad with no key never makes anything at all. Both
     * look finished on the bench and do nothing in the cell, so both are worth saying.
     */
    const rnaBlocks = [];
    for (const unit of tree.units) for (const rna of unit.rnas || []) rnaBlocks.push(rna);
    const padsUsed = Object.create(null);
    const padBlocks = Object.create(null);
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        padsUsed[gene.rbs.id] = (padsUsed[gene.rbs.id] || 0) + 1;
        (padBlocks[gene.rbs.id] = padBlocks[gene.rbs.id] || []).push(gene.rbsIndex);
      }
    }
    for (const rna of rnaBlocks) {
      if (rna.opens) continue;
      const covers = rna.targets.some(function (pad) { return padsUsed[pad]; });
      if (!covers) {
        warnings.push({
          code: 'silences-nothing',
          message:
            'Nothing here uses the Volume block this silencer is written against, so it ' +
            'covers nothing. Point it at the one the gene is using, or change the gene\u2019s.',
          indices: [rna.index],
        });
      }
    }
    const keyed = Object.create(null);
    for (const rna of rnaBlocks) {
      if (!rna.opens) continue;
      for (const pad of rna.targets) keyed[pad] = true;
    }
    for (const pad of Object.keys(padsUsed)) {
      const part = getPart(pad);
      if (part && part.needsKey && !keyed[pad]) {
        warnings.push({
          code: 'locked-no-key',
          message:
            'That Volume block is folded shut and makes nothing until its key RNA is ' +
            'made. Add a stretch that makes the key.',
          indices: padBlocks[pad].slice(),
        });
      }
    }

    /*
     * Recombinase and sites. A site on its own has nothing to pair with, a pair with
     * no enzyme is never cut, and an enzyme with no pair has nowhere to work.
     */
    /* One ring to a construct: two of them is not a plasmid, it is two plasmids. */
    if ((tree.backbones || []).length > 1) {
      errors.push({
        code: 'two-backbones',
        message:
          'A construct rides in one ring. Keep the backbone you want and take the other out.',
        indices: tree.backbones.slice(1).map(function (b) { return b.index; }),
      });
    }

    if ((tree.loneSites || []).length) {
      warnings.push({
        code: 'lone-site',
        message:
          'A landing site needs a second one of the same family to pair with, or there is ' +
          'no stretch to cut. Add its partner on the other side of what you want removed.',
        indices: tree.loneSites.map(function (b) { return b.index; }),
      });
    }
    const flippers = [];
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        if (gene.cds.flips) flippers.push(gene);
      }
    }
    for (const region of tree.regions || []) {
      const has = flippers.some(function (gene) { return gene.cds.flips === region.family; });
      if (!has) {
        warnings.push({
          code: 'no-flipper',
          message:
            'These two sites are a pair, but nothing here makes the recombinase that works ' +
            'on them, so the stretch between them stays exactly where it is.',
          indices: region.sites,
        });
      }
    }
    for (const gene of flippers) {
      const pair = (tree.regions || []).some(function (region) {
        return region.family === gene.cds.flips;
      });
      if (!pair) {
        warnings.push({
          code: 'no-sites',
          message:
            'This recombinase is being made with no pair of its own sites to work on, so it ' +
            'has nothing to cut. Put a matching site either side of the stretch to remove.',
          indices: [gene.cdsIndex],
        });
      }
    }

    const seen = Object.create(null);
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        seen[gene.cds.id] = (seen[gene.cds.id] || 0) + 1;
      }
    }
    for (const id of Object.keys(seen)) {
      if (seen[id] > 1) {
        warnings.push({
          code: 'duplicate-cds',
          message:
            nameOf(getPart(id), naming) + ' appears twice. The two copies add together.',
          indices: [],
        });
      }
    }

    const burden = burdenOf(tree.units);
    const burdenLimit = Math.round(CONSTANTS.burdenLimit * headroomOf(options) * 100) / 100;
    if (burden > burdenLimit) {
      warnings.push({
        code: 'burden',
        message: 'This is a heavy load on the cell. A real one would grow slowly.',
        indices: [],
      });
    }

    return {
      ok: errors.length === 0,
      errors: errors,
      warnings: warnings,
      burden: burden,
      /* What the burden was judged against, so the bench meter draws the same line. */
      limit: burdenLimit,
      tree: tree,
    };
  }

  /* ------------------------------------------------------------- fixing order */

  /*
   * Propose a reordering that removes errors caused by order alone: blocks stranded
   * before the first promoter, and blocks out of sequence inside a unit. Returns a new
   * list of ids, or null when reordering would not help.
   */
  function suggestFix(ids) {
    if (!ids.length) return null;
    const firstPromoter = ids.findIndex(function (id) {
      const p = getPart(id);
      return p && p.type === 'promoter';
    });
    if (firstPromoter === -1) return null;

    const rank = function (id) {
      const p = getPart(id);
      return p ? TYPE_ORDER.indexOf(p.type) : TYPE_ORDER.length;
    };

    /* Move anything stranded before the first promoter to just after it. */
    const stranded = ids.slice(0, firstPromoter);
    const rest = ids.slice(firstPromoter);
    const joined = [rest[0]].concat(stranded, rest.slice(1));

    /* Split into units at each promoter, then stable sort each unit by part type. */
    const out = [];
    let current = [];
    for (const id of joined) {
      const p = getPart(id);
      if (p && p.type === 'promoter') {
        if (current.length) out.push(current);
        current = [id];
      } else {
        current.push(id);
      }
    }
    if (current.length) out.push(current);

    const fixed = [];
    for (const unitIds of out) {
      const head = unitIds[0];
      const tail = unitIds.slice(1).map(function (id, i) {
        return { id: id, i: i, r: rank(id) };
      });
      tail.sort(function (a, b) {
        return a.r - b.r || a.i - b.i;
      });
      fixed.push(head);
      for (const t of tail) fixed.push(t.id);
    }

    const same = fixed.length === ids.length && fixed.every(function (id, i) {
      return id === ids[i];
    });
    if (same) return null;

    const before = validate(ids).errors.length;
    const after = validate(fixed).errors.length;
    return after < before ? fixed : null;
  }

  /* -------------------------------------------------------------- simulation */

  /*
   * Build the state layout for a parsed construct.
   * One mRNA per gene, one protein per distinct species.
   */
  function layout(tree) {
    const genes = [];
    for (const unit of tree.units) {
      for (const gene of unit.genes) genes.push(gene);
    }
    const species = [];
    for (const gene of genes) {
      if (species.indexOf(gene.protein) === -1) species.push(gene.protein);
    }
    /*
     * Protein is held in pools rather than one lump per species, because two copies of
     * a gene can be destroyed at different speeds and a tagged copy must not drag an
     * untagged one down with it. A pool is one protein at one loss rate, and the level
     * reported for a species is the sum of its pools.
     */
    const pools = [];
    genes.forEach(function (gene, i) {
      let pool = pools.find(function (p) {
        return p.protein === gene.protein && p.loss === gene.loss;
      });
      if (!pool) {
        /*
         * loss is the whole rate at 37 degrees. degrade is the part of it that is the
         * tag's doing: proteases work on whether the cell is dividing or not, while
         * the rest of the loss IS the dividing, and slows down with it. See growth.
         */
        pool = {
          protein: gene.protein,
          loss: gene.loss,
          degrade: Math.max(0, gene.loss - CONSTANTS.kdp),
          genes: [],
        };
        pools.push(pool);
      }
      pool.genes.push(i);
    });
    /*
     * Maturation. Making the protein is not the end of it. A fluorescent protein has
     * to fold, and then its chromophore has to form, which is a slow chemical step
     * needing oxygen; until it has happened the protein is there and does nothing.
     * Measured half-times in Escherichia coli run from four minutes for GFPmut3 to
     * well over half an hour for some reds (Balleza, Kim & Cluzel, Nature Methods
     * 15:47, 2018). See the `mature` field in parts.js.
     *
     * Each maturing pool gets a slot of its own at the very end of the state, holding
     * how much of that pool is still dark. The pool's own slot still holds all of the
     * protein, dark and lit together, so everything that reads a protein level -
     * blockers, effects, burden, the end-of-run reading - is untouched by this, and
     * what maturation adds is a second line: how much of it is actually glowing yet.
     */
    const matures = [];
    pools.forEach(function (pool, s) {
      const minutes = genes[pool.genes[0]].cds.mature;
      if (typeof minutes !== 'number' || !(minutes > 0)) return;
      matures.push({ pool: s, protein: pool.protein, minutes: minutes, k: Math.LN2 / minutes });
    });

    /*
     * Signals. A gene whose protein makes one adds a source; each distinct signal
     * gets a slot of its own in the state, after the protein pools. A signal is not a
     * protein: it is a small molecule the cell leaks out, so a promoter listening for
     * it reads it from the chemicals rather than from the blocker levels.
     */
    const signals = [];
    for (const gene of genes) {
      const effect = gene.cds.effect;
      if (!effect || effect.kind !== 'signal') continue;
      let signal = signals.find(function (sig) { return sig.name === effect.signal; });
      if (!signal) {
        signal = { name: effect.signal, sources: [] };
        signals.push(signal);
      }
      const already = signal.sources.find(function (src) {
        return src.protein === gene.protein && src.rate === effect.rate;
      });
      if (!already) signal.sources.push({ protein: gene.protein, rate: effect.rate });
    }

    /*
     * Guides. Each distinct guide gets a slot in the state after the signals. A guide
     * is made by transcription alone and lost at the mRNA rate, because that is what
     * it is: a short piece of RNA. What it does is handled in the promoter activity,
     * not here, because a guide silences whatever its target names rather than one
     * fixed promoter of its own.
     */
    const guides = [];
    for (const unit of tree.units) {
      for (const guide of unit.guides) {
        let entry = guides.find(function (g) { return g.id === guide.part.id; });
        if (!entry) {
          /* A guide may name several promoters, where they share the stretch it reads. */
          entry = {
            id: guide.part.id,
            targets: [].concat(guide.target || []),
            sources: [],
          };
          guides.push(entry);
        }
        entry.sources.push({ unit: guide.unit });
      }
    }

    /*
     * Split proteins. Some proteins can be cut in two and handed to two different
     * genes: neither half does anything at all, and the two halves find each other in the
     * cell and fold back into the working protein. That is an AND gate made of
     * protein, with no clever starter anywhere in it.
     *
     * Each pair found here is listed once, with the two halves and what they make.
     */
    const splits = [];
    for (const gene of genes) {
      const half = gene.cds.half;
      if (!half) continue;
      let entry = splits.find(function (sp) { return sp.protein === half.of; });
      if (!entry) {
        entry = { protein: half.of, halves: [], yield: half.yield || CONSTANTS.splitYield };
        splits.push(entry);
      }
      if (entry.halves.indexOf(gene.protein) === -1) entry.halves.push(gene.protein);
    }
    /* The whole protein is a species of its own, so a run reports how much there is. */
    for (const split of splits) {
      if (species.indexOf(split.protein) === -1) species.push(split.protein);
    }

    /*
     * Small RNAs. Each distinct one gets a slot in the state, at the very end, after
     * the flip regions. Like a guide it is made by transcription alone and lost at
     * RNA speed; unlike a guide it acts on a landing pad, so what it does is handled
     * where the ribosomes land rather than where the polymerase starts.
     *
     * A silencer pairs with the message and the ribosomes cannot get on. A key does
     * the opposite: a locked pad is folded over itself and stays shut until its key
     * arrives and opens it out. Both are the same machinery with the sign flipped.
     */
    const rnas = [];
    for (const unit of tree.units) {
      for (const rna of unit.rnas || []) {
        let entry = rnas.find(function (r) { return r.id === rna.part.id; });
        if (!entry) {
          entry = {
            id: rna.part.id,
            targets: rna.targets.slice(),
            opens: rna.opens,
            sources: [],
          };
          rnas.push(entry);
        }
        entry.sources.push({ unit: rna.unit });
      }
    }

    /*
     * Flip regions. Each pair of sites gets a slot in the state after the guides,
     * holding how much of that stretch has been cut out, from 0 to 1. It only ever
     * rises: a recombinase that has run cannot be talked out of it, which is the whole
     * point of writing a decision into the DNA rather than into a protein.
     */
    const regions = (tree.regions || []).map(function (region) {
      const makers = [];
      for (const gene of genes) {
        if (gene.cds.flips === region.family && makers.indexOf(gene.protein) === -1) {
          makers.push(gene.protein);
        }
      }
      return {
        family: region.family,
        from: region.from,
        to: region.to,
        sites: region.sites,
        makers: makers,
      };
    });
    /* Which regions cover each promoter and each gene, worked out once. */
    const inside = function (index) {
      const list = [];
      regions.forEach(function (region, r) {
        if (index > region.from && index < region.to) list.push(r);
      });
      return list;
    };
    const unitRegions = tree.units.map(function (unit) { return inside(unit.promoterIndex); });
    /*
     * And which regions cut a stopper out while leaving the starter above it. There is
     * then nothing left to stop the reading, so what used to end there carries on into
     * the next stretch: one cut can switch something else on. A cut that takes the
     * whole stretch, starter and stopper together, leaves nothing to carry and so does
     * not count here.
     */
    const stopRegions = tree.units.map(function (unit) {
      if (!unit.terminator) return [];
      const covers = inside(unit.promoterIndex);
      return inside(unit.terminator.index).filter(function (r) {
        return covers.indexOf(r) === -1;
      });
    });
    const geneRegions = genes.map(function (gene) { return inside(gene.cdsIndex); });

    return {
      genes: genes,
      species: species,
      pools: pools,
      matures: matures,
      signals: signals,
      guides: guides,
      rnas: rnas,
      splits: splits,
      regions: regions,
      unitRegions: unitRegions,
      stopRegions: stopRegions,
      geneRegions: geneRegions,
    };
  }

  /*
   * How many numbers the cell is described by, in the one order every part of the
   * model agrees on: a message per gene, then a protein pool each, the signals, the
   * guides, the flip regions, the small RNAs, and last the dark share of each
   * maturing pool. New slots go on the end, so nothing already written has to move.
   */
  function stateSize(plan) {
    return plan.genes.length + plan.pools.length + plan.signals.length +
      plan.guides.length + plan.regions.length + plan.rnas.length + plan.matures.length;
  }

  /* Where the dark share of the maturing pools starts in that order. */
  function matureBase(plan) {
    return stateSize(plan) - plan.matures.length;
  }

  /*
   * Events: timed changes to the cell part way through a run, used by chaos mode.
   *
   * Each event is { from, to, scale, add }, in simulated minutes. scale multiplies the
   * named rate constants (kdm, kdp, ktl) and every promoter's output (pmax) while the
   * event is live; add raises the named chemicals by the given amounts. Events that
   * overlap combine: scales multiply and additions sum. Outside every event nothing
   * changes, so a run with no events is exactly the run it always was.
   */
  const NO_CHANGE = Object.freeze({
    kdm: 1, kdp: 1, ktl: 1, pmax: 1, tx: 1, tl: 1, dilute: 1, add: null, set: null,
  });

  function conditionsAt(events, t) {
    if (!events || !events.length) return NO_CHANGE;
    let out = null;
    for (const ev of events) {
      if (!(t >= ev.from && t < ev.to)) continue;
      if (!out) {
        out = { kdm: 1, kdp: 1, ktl: 1, pmax: 1, tx: 1, tl: 1, dilute: 1, add: null, set: null };
      }
      const scale = ev.scale || {};
      for (const key of ['kdm', 'kdp', 'ktl', 'pmax', 'tx', 'tl', 'dilute']) {
        if (typeof scale[key] === 'number') out[key] *= scale[key];
      }
      if (ev.add) {
        out.add = out.add || Object.create(null);
        for (const id of Object.keys(ev.add)) out.add[id] = (out.add[id] || 0) + ev.add[id];
      }
      /*
       * A wash: whatever was in the dish, from this moment the chemical is held at
       * the value given, and nought is the usual one. It is the only way to ask
       * whether a circuit remembers, because anything that is still being poured in
       * is not a memory.
       */
      if (ev.set) {
        out.set = out.set || Object.create(null);
        for (const id of Object.keys(ev.set)) out.set[id] = ev.set[id];
      }
    }
    return out || NO_CHANGE;
  }

  /* ------------------------------------------------------------------ the tube

   A circuit does not have to be run in anything alive. Break the cells open, keep the
   polymerases and the ribosomes, and the same DNA is read in a tube: cell-free
   expression, which is how a great deal of this work is prototyped (Noireaux and
   Libchaber, PNAS 2004; Garamella et al., ACS Synth. Biol. 2016).

   Two things change, and they pull against each other. Nothing is dividing, so nothing
   is watered down: protein piles up instead of settling, and only a tag takes it away
   again (the shredder is in the lysate too). But nothing is feeding itself either, so
   the reaction runs down: reading stops first, making a little after it, and whatever
   the tube had not done by then it never does.

   It is written as ordinary events, finely sliced, so nothing else in the equations
   had to learn about tubes.
  */
  const TUBE = Object.freeze({ txHalf: 120, txWidth: 18, tlHalf: 170, tlWidth: 22, slice: 5 });

  function fading(t, half, width) {
    return 1 / (1 + Math.exp((t - half) / width));
  }

  function tubeEvents(tEnd) {
    const out = [];
    const end = tEnd > 0 ? tEnd : CONSTANTS.tEnd;
    for (let from = 0; from < end; from += TUBE.slice) {
      const mid = from + TUBE.slice / 2;
      out.push(Object.freeze({
        from: from,
        to: from + TUBE.slice,
        tube: true,
        scale: Object.freeze({
          dilute: 0,
          tx: fading(mid, TUBE.txHalf, TUBE.txWidth),
          tl: fading(mid, TUBE.tlHalf, TUBE.tlWidth),
        }),
      }));
    }
    return out;
  }

  /* How much of the tube's fuel is left at one minute, for anything that draws it. */
  function fuelAt(t) {
    return {
      reading: fading(t, TUBE.txHalf, TUBE.txWidth),
      making: fading(t, TUBE.tlHalf, TUBE.tlWidth),
    };
  }

  /* The chemicals in the cell at one moment: the ones added before the run, plus any an
     event pours in. */
  function chemicalsWith(chemicals, add, set) {
    if (!add && !set) return chemicals;
    const out = Object.assign({}, chemicals);
    if (add) for (const id of Object.keys(add)) out[id] = (out[id] || 0) + add[id];
    /* A wash is the last word: it overrides both the dish and anything poured in. */
    if (set) for (const id of Object.keys(set)) out[id] = set[id];
    return out;
  }

  /*
   * Chemicals and conditions in one map. Anything the caller leaves out sits at the
   * value an untouched dish sits at, so a run that says nothing about the world is
   * still a run in a warm, dark, neutral, airy dish.
   */
  /*
   * Which of the dials a run was standing at, whether they were set as conditions or
   * poured in with the chemicals: a condition rides in the same map as a chemical, so
   * a run that was handed `{ food: 0.1 }` among its chemicals really was on salts and
   * the report has to say so, or an objective about the dish cannot be checked.
   */
  function conditionsIn(chemicals) {
    if (!chemicals) return null;
    const out = Object.create(null);
    for (const key of Object.keys(chemicals)) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_ENVIRONMENT, key) &&
          typeof chemicals[key] === 'number') {
        out[key] = chemicals[key];
      }
    }
    return out;
  }

  function withEnvironment(chemicals, environment) {
    const out = Object.assign(Object.create(null), DEFAULT_ENVIRONMENT, chemicals || {});
    if (environment) {
      for (const key of Object.keys(environment)) {
        if (typeof environment[key] === 'number') out[key] = environment[key];
      }
    }
    return out;
  }

  /*
   * The right hand side of the system.
   *
   *   dm/dt = A - kdm * m            one per gene, A summed over the units that
   *                                  drive it, each discounted by the stoppers between
   *   dp/dt = ktl * rbs * m - kdp * p   summed over every gene making that protein
   *
   * cond carries the event scaling live at this moment; NO_CHANGE leaves the
   * equations as written.
   */
  function derivatives(state, plan, chemicals, cond, crowd, copies, shared, probe) {
    /* The ribosome ceiling this cell is working to; a trimmed genome raises it. */
    const loadLimit = CONSTANTS.loadLimit * (plan.headroom || 1);
    const copyNumber = typeof copies === 'number' && copies > 0 ? copies : 1;
    const c = cond || NO_CHANGE;
    const kdm = CONSTANTS.kdm * c.kdm;
    const kdp = CONSTANTS.kdp * c.kdp;
    const ktl = CONSTANTS.ktl * c.ktl;
    const chem = chemicalsWith(chemicals, c.add, c.set);
    /* How fast the cells are dividing where this dish is standing. See growth. */
    let rate = growth(typeof chem.temperature === 'number' ? chem.temperature : undefined);
    /* Nothing is dividing in a tube, so nothing is watered down by growth. */
    if (c.dilute !== undefined) rate *= c.dilute;
    /* How much of the fuel for reading and for making is left: one in a cell, which
       feeds itself, and falling away in a tube, which does not. See tubeEvents. */
    const tx = c.tx === undefined ? 1 : c.tx;
    const tl = c.tl === undefined ? 1 : c.tl;
    const { genes, species, pools } = plan;
    const signals = plan.signals || [];
    const guides = plan.guides || [];
    const n = genes.length;
    const proteins = Object.create(null);
    for (const name of species) proteins[name] = 0;
    for (let s = 0; s < pools.length; s++) {
      proteins[pools[s].protein] += state[n + s];
    }
    assemble(proteins, plan.splits);
    const levels = blockerLevels(proteins);
    /*
     * dCas9 and the guides go into the same map, so a promoter can be silenced by
     * name without anything else in the equations knowing that CRISPR exists.
     */
    if (guides.length) {
      levels.dCas9 = proteins.dCas9 || 0;
      for (let g = 0; g < guides.length; g++) {
        const held = state[n + pools.length + signals.length + g];
        for (const target of guides[g].targets) {
          const key = 'guide:' + target;
          levels[key] = (levels[key] || 0) + held;
        }
      }
    }

    /*
     * A promoter that listens for a signal reads it exactly as it reads a chemical
     * poured into the dish, so the cell can switch itself on with its own call.
     */
    /*
     * In a co-culture the signals are not this cell's own: they are the dish's, made
     * by every cell in it and read by every cell in it. Then shared.values holds what
     * is about and shared.made collects what this cell is adding, and this cell's own
     * signal slots are left where they are.
     */
    const withSignals = signals.length || shared ? Object.assign({}, chem) : chem;
    if (shared) {
      for (const name of Object.keys(shared.values)) {
        withSignals[name] = (chem[name] || 0) + shared.values[name];
      }
    } else {
      for (let g = 0; g < signals.length; g++) {
        const name = signals[g].name;
        /* What the circuit makes adds to whatever was poured into the dish. */
        withSignals[name] = (chem[name] || 0) + state[n + pools.length + g];
      }
    }

    /*
     * How much of each flip region is still there. A stretch that has been cut out
     * carries nothing: a promoter inside it drives nothing, and a gene inside it is
     * not there to be read.
     */
    const regions = plan.regions || [];
    const base = n + pools.length + signals.length + guides.length;
    const left = regions.map(function (region, r) {
      const f = state[base + r];
      return 1 - (f < 0 ? 0 : f > 1 ? 1 : f);
    });
    const shareOf = function (list) {
      let factor = 1;
      for (const r of list) factor *= left[r];
      return factor;
    };

    const unitActivity = plan.units.map(function (unit, u) {
      return copyNumber * unit.tune * c.pmax * plan.unitScale[u] * shareOf(plan.unitRegions[u]) *
        activity(unit.promoter, withSignals, levels);
    });
    /* A caller tracing the run (see simulate, options.trace) reads what the starters saw. */
    if (probe) {
      probe.unitActivity = unitActivity;
      probe.levels = levels;
      probe.chemicals = withSignals;
    }

    /*
     * What actually reaches each stretch: its own starter, plus whatever carried past
     * the stoppers above it. A stopper that has been cut out holds nothing back, so
     * its readthrough rises to 1 as the cutting finishes.
     */
    const driven = [];
    for (let u = 0; u < unitActivity.length; u++) {
      let carried = 0;
      if (u > 0) {
        let past = plan.units[u - 1].readthrough;
        for (const r of plan.stopRegions[u - 1]) past += (1 - past) * (1 - left[r]);
        carried = driven[u - 1] * past;
      }
      driven.push(unitActivity[u] + carried);
    }

    /*
     * The polymerases are shared out too, and before the ribosomes are. A cell holds
     * a few thousand RNA polymerases and nearly all of them are busy with its own
     * genes; what a circuit gets is the spare, and the starters on the strand compete
     * for it. So the reading rate asked for is added up, and past the ceiling every
     * stretch is read more slowly in proportion:
     *
     *   demand   = sum over genes of the reading rate driving it
     *   txSqueeze = demand <= txLimit ? 1 : txLimit / demand
     *
     * This is why six loud starters do not give six times one starter's output, and
     * why adding a gene can dim the gene next to it without any shortage of
     * ribosomes at all. Bremer & Dennis (EcoSal Plus, 2008) put the free polymerase
     * at a small fraction of the cell's few thousand; the ceiling here is set where a
     * circuit noticeably heavier than any lesson asks for starts to feel it.
     */
    let demand = 0;
    for (let i = 0; i < n; i++) demand += shareOf(plan.geneRegions[i]) * driven[genes[i].unit];
    const txSqueeze = demand > CONSTANTS.txLimit ? CONSTANTS.txLimit / demand : 1;
    if (probe) {
      probe.txDemand = demand;
      probe.txSqueeze = txSqueeze;
    }

    const d = new Array(state.length).fill(0);
    for (let i = 0; i < n; i++) {
      const gene = genes[i];
      d[i] = tx * txSqueeze * shareOf(plan.geneRegions[i]) * driven[gene.unit] - kdm * state[i];
    }
    /*
     * The ribosomes are shared out. Up to the cell's limit there are enough to go
     * round and nothing is slowed; past it the same ribosomes have to cover more
     * work, so everything is made more slowly, in proportion to how far over the
     * limit the demand has gone:
     *
     *   load   = kdm * sum over genes of rbs strength * mRNA   (burden, as it stands
     *            now rather than as the drawer adds it up: a quiet gene costs nothing)
     *   squeeze = load <= loadLimit ? 1 : loadLimit / load
     *
     * The warning on the bench comes earlier, at burdenLimit: a heavy cell is worth
     * saying something about before it is actually in trouble. Past loadLimit it is in
     * trouble, and pays for it everywhere at once, its own reporter included.
     */
    /*
     * A gene behind an RNA thermometer is only read while the fold is open, so the
     * gate multiplies both what it costs the ribosomes and what comes out.
     */
    /*
     * And the small RNAs, which work on the landing pad itself: a silencer paired to
     * it holds the ribosomes off, and a locked pad stays shut until its key is made.
     * Both act on the message rather than on the DNA, so the gene is still being
     * transcribed: it costs the cell its share of the polymerases either way, and
     * nothing of its own to translate.
     */
    const rnas = plan.rnas || [];
    const rnaBase = n + pools.length + signals.length + guides.length + regions.length;
    const shut = Object.create(null);
    const keys = Object.create(null);
    for (let r = 0; r < rnas.length; r++) {
      const held = state[rnaBase + r];
      const map = rnas[r].opens ? keys : shut;
      for (const target of rnas[r].targets) map[target] = (map[target] || 0) + held;
    }

    const gates = new Array(n);
    for (let i = 0; i < n; i++) {
      gates[i] = genes[i].gate ? sensedFraction(genes[i].gate, chem) : 1;
      if (rnas.length || genes[i].needsKey) gates[i] *= rnaGate(genes[i], shut, keys);
    }
    let load = 0;
    for (let i = 0; i < n; i++) load += plan.geneStrength[i] * gates[i] * state[i];
    load *= CONSTANTS.kdm;
    /* And the ring itself, which costs to copy whether anything on it speaks or not. */
    load += CONSTANTS.ringCost * Math.max(0, copyNumber - 1);
    /*
     * What the cell can afford. See js/physiology.js: the ribosomes and your circuit
     * share one fixed pot of protein, so how much food there is sets how many
     * ribosomes there are to read your message with, and how much of the cell your
     * circuit has taken sets how fast the cells still divide - which is the only way
     * an untagged protein ever leaves one.
     *
     * Both factors are exactly 1 in rich broth with an empty cell, the cell every
     * constant in parts.js was measured in, so this changes no run made in one. The
     * circuit's own share counts only when the level asked for it (options.budget);
     * otherwise the old ribosome ceiling stands, with its hard line at loadLimit.
     */
    const food = typeof chem.food === 'number' ? chem.food : undefined;
    const share = plan.budget ? physiology.shareOf(load) : 0;
    const ribosomes = physiology.translation(share, food);
    rate *= physiology.dilution(share, food);
    const squeeze = plan.budget
      ? ribosomes
      : ribosomes * (load > loadLimit ? loadLimit / load : 1);

    const poolMade = new Array(pools.length).fill(0);
    for (let s = 0; s < pools.length; s++) {
      const pool = pools[s];
      let made = 0;
      for (const i of pool.genes) {
        made += tl * squeeze * ktl * plan.geneStrength[i] * gates[i] * genes[i].brightness * state[i];
      }
      poolMade[s] = made;
      /*
       * What it loses: the tag's own doing, which carries on whatever the cells are
       * up to, plus dilution by growth, which is slower in the cold and stops in the
       * heat. kdp scaling from an event applies to both.
       */
      d[n + s] = made - (pool.degrade * c.kdp + kdp * rate) * state[n + s];
    }

    /*
     * The dark share of a maturing pool: every molecule arrives dark, matures at
     * ln2 / t50, and is lost meanwhile exactly as the pool is lost. Written this way
     * - a slice of the pool rather than a pool of its own - the sum of the two is the
     * protein the rest of the model already had, to the last decimal place.
     *
     *   d(dark)/dt = made - (degrade + dilution) * dark - kmat * dark
     *   lit        = pool - dark
     *
     * The consequence worth knowing is not the lag but the loss: a protein that takes
     * 37 minutes to light up in cells that halve every 30 is diluted away faster than
     * it matures, so less than half of it is ever glowing. That is why a fast red is
     * worth having, and why the brightest protein on paper can be the dimmest in a
     * growing flask.
     */
    const matures = plan.matures || [];
    if (matures.length) {
      const darkBase = matureBase(plan);
      for (let m = 0; m < matures.length; m++) {
        const entry = matures[m];
        const pool = pools[entry.pool];
        const dark = state[darkBase + m];
        d[darkBase + m] = poolMade[entry.pool] -
          (pool.degrade * c.kdp + kdp * rate + entry.k) * dark;
      }
    }
    /*
     * A signal is leaked by every cell in the dish, not only by the one being
     * modelled, so how much of it is about depends on how crowded the dish is. crowd
     * is a multiple of ordinary density: 1 is a flask doing its usual business, 0.05
     * is a cell nearly on its own, 2 is packed. That is what makes a quorum circuit
     * count the crowd rather than its own output.
     */
    /*
     * A guide is transcribed like any other stretch, and then it stays: folded RNA
     * bound to dCas9 outlasts a messenger by a long way, which is why a little of the
     * promoter driving it goes a long way. kdp scaling from an event reaches it too.
     */
    for (let g = 0; g < guides.length; g++) {
      let made = 0;
      for (const source of guides[g].sources) made += unitActivity[source.unit];
      const slot = n + pools.length + signals.length + g;
      d[slot] = CONSTANTS.guideGain * made -
        CONSTANTS.kdGuide * (kdp / CONSTANTS.kdp) * state[slot];
    }

    /*
     * A small RNA is made by transcription alone, like a guide, and lost quickly: it
     * is a short piece of RNA with nothing protecting it, which is exactly why it
     * switches in minutes where a protein takes an hour.
     */
    for (let r = 0; r < rnas.length; r++) {
      let made = 0;
      for (const source of rnas[r].sources) made += unitActivity[source.unit];
      d[rnaBase + r] = CONSTANTS.srnaGain * made -
        CONSTANTS.kdSrna * (kdm / CONSTANTS.kdm) * state[rnaBase + r];
    }

    /*
     * Cutting. A recombinase finds its two sites and joins them, and the stretch
     * between is gone. The rate rises with how much of the enzyme there is and falls
     * away as there is less left to cut; nothing in the equations brings f back down,
     * so once the cell has done it the cell has done it.
     *
     *   df/dt = kFlip * (R ^ 4 / (R ^ 4 + Kf ^ 4)) * (1 - f)
   *
   * Fourth power, and deliberately steep: four copies of the enzyme have to meet on
   * the two sites at once before anything is cut, so the trickle a resting switch
   * leaves behind is not enough to fire it by accident over an afternoon.
     */
    for (let r = 0; r < regions.length; r++) {
      let enzyme = 0;
      for (const maker of regions[r].makers) enzyme += proteins[maker] || 0;
      if (!enzyme) continue;
      const hill = Math.pow(enzyme, 4) /
        (Math.pow(enzyme, 4) + Math.pow(CONSTANTS.flipK, 4));
      d[base + r] = CONSTANTS.kFlip * hill * left[r];
    }

    const density = typeof crowd === 'number' && crowd >= 0 ? crowd : 1;
    for (let g = 0; g < signals.length; g++) {
      let made = 0;
      for (const source of signals[g].sources) made += source.rate * (proteins[source.protein] || 0);
      if (shared) {
        /* The dish keeps the signal; this cell only says how much it is adding. */
        shared.made[signals[g].name] = (shared.made[signals[g].name] || 0) + density * made;
        d[n + pools.length + g] = 0;
      } else {
        d[n + pools.length + g] =
          density * made - CONSTANTS.kdSignal * (kdp / CONSTANTS.kdp) * rate * state[n + pools.length + g];
      }
    }
    return d;
  }

  /* One RK4 step from time t. Events are read at the start, middle, and end. */
  function step(state, plan, chemicals, dt, t, events, crowd, copies) {
    const c0 = conditionsAt(events, t || 0);
    const cm = conditionsAt(events, (t || 0) + dt / 2);
    const c1 = conditionsAt(events, (t || 0) + dt);
    const k1 = derivatives(state, plan, chemicals, c0, crowd, copies);
    const s2 = state.map(function (v, i) { return v + (dt / 2) * k1[i]; });
    const k2 = derivatives(s2, plan, chemicals, cm, crowd, copies);
    const s3 = state.map(function (v, i) { return v + (dt / 2) * k2[i]; });
    const k3 = derivatives(s3, plan, chemicals, cm, crowd, copies);
    const s4 = state.map(function (v, i) { return v + dt * k3[i]; });
    const k4 = derivatives(s4, plan, chemicals, c1, crowd, copies);
    return state.map(function (v, i) {
      return v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    });
  }

  /* Per-unit and per-gene factors from mutations; all 1 when there are none. */
  function applyMutations(plan, mutations) {
    const m = mutations || {};
    const f = function (index) {
      const v = m[index];
      return typeof v === 'number' && isFinite(v) && v >= 0 ? v : 1;
    };
    /* A part the player registered (js/registry.js) carries its mutation as `gain`. */
    const g = function (part) {
      return part && typeof part.gain === 'number' && isFinite(part.gain) && part.gain >= 0 ? part.gain : 1;
    };
    plan.unitScale = plan.units.map(function (unit) { return f(unit.promoterIndex) * g(unit.promoter); });
    plan.geneStrength = plan.genes.map(function (gene) {
      return gene.strength * f(gene.rbsIndex) * f(gene.cdsIndex) * g(gene.rbs) * g(gene.cds);
    });
  }

  /*
   * Run the construct. Returns the full time course plus the final value per protein.
   * Options: { dt, tEnd, chemicals, events, mutations }. Starts from an empty cell.
   * events is a list of timed changes, see conditionsAt; leave it out for a calm run.
   * mutations maps a block's position in ids to a factor on what that block does: a
   * promoter's output, a Volume block's strength, or a gene's protein made. Leave
   * it out and every block works exactly as written.
   */

  /*
   * Two strains in one flask.
   *
   * Each cell keeps its own DNA, its own mRNA and its own protein: nothing crosses
   * but the small molecules. Chemicals poured into the dish reach both, and signals
   * are the dish's rather than anybody's, made by every cell in it and read by every
   * cell in it. That is the whole of what co-culture is, and it is enough for one
   * strain to do a job the other cannot do on its own.
   *
   * share is how much of the flask each strain is, between 0 and 1; they are scaled to
   * add up to 1. A strain that is a tenth of the flask leaks a tenth as much signal
   * into it, and still reads all of what is there.
   *
   * Returns { cells: [runA, runB], signals, signalSeries, time }. Each cell's run
   * carries the same fields a single run does, its own signals included.
   */
  function coculture(idsA, idsB, options) {
    const opts = options || {};
    const chemicals = opts.chemicals || {};
    const conditions = withEnvironment(chemicals, opts.environment);
    const environment = withEnvironment(conditionsIn(opts.chemicals), opts.environment);
    const dt = opts.dt || CONSTANTS.dt;
    const tEnd = opts.tEnd === undefined ? CONSTANTS.tEnd : opts.tEnd;
    const events = Array.isArray(opts.events) ? opts.events : [];
    const crowd = typeof opts.crowd === 'number' && opts.crowd >= 0 ? opts.crowd : 1;
    let copies = typeof opts.copies === 'number' && opts.copies > 0 ? opts.copies : 1;
    /* Both strains share one copy number here, taken from your own strain's ring. */
    copies *= copiesOf(parse(idsA));
    const wanted = Array.isArray(opts.share) && opts.share.length === 2
      ? opts.share.slice() : [0.5, 0.5];
    const sum = wanted[0] + wanted[1];
    const share = sum > 0 ? [wanted[0] / sum, wanted[1] / sum] : [0.5, 0.5];

    const cells = [idsA, idsB].map(function (ids, c) {
      const tree = parse(ids);
      const plan = layout(tree);
      plan.headroom = headroomOf(opts);
      plan.budget = opts.budget === true;
      plan.units = tree.units;
      applyMutations(plan, c === 0 ? opts.mutations : opts.partnerMutations);
      const n = plan.genes.length;
      return {
        ids: ids.slice(),
        tree: tree,
        plan: plan,
        n: n,
        state: new Array(stateSize(plan)).fill(0),
        series: Object.create(null),
      };
    });

    /* Every signal either strain can make, in one pool the dish holds. */
    const names = [];
    for (const cell of cells) {
      for (const signal of cell.plan.signals) {
        if (names.indexOf(signal.name) === -1) names.push(signal.name);
      }
    }
    let pool = names.map(function () { return 0; });

    for (const cell of cells) {
      for (const name of cell.plan.species) cell.series[name] = [0];
    }
    const signalSeries = Object.create(null);
    for (const name of names) signalSeries[name] = [0];
    const time = [0];

    /* One RK4 stage: both cells and the dish, from the same state. */
    function slopes(statesIn, poolIn, t) {
      const c = conditionsAt(events, t);
      const values = Object.create(null);
      names.forEach(function (name, i) { values[name] = poolIn[i]; });
      const kdp = CONSTANTS.kdp * c.kdp;
      const made = names.map(function () { return 0; });
      const out = cells.map(function (cell, i) {
        const shared = { values: values, made: Object.create(null) };
        const d = derivatives(statesIn[i], cell.plan, conditions, c, crowd, copies, shared);
        for (const name of Object.keys(shared.made)) {
          const at = names.indexOf(name);
          if (at !== -1) made[at] += share[i] * shared.made[name];
        }
        return d;
      });
      const dPool = made.map(function (value, i) {
        return value - CONSTANTS.kdSignal * (kdp / CONSTANTS.kdp) * poolIn[i];
      });
      return { states: out, pool: dPool };
    }

    const addAll = function (base, slope, factor) {
      return base.map(function (v, i) { return v + factor * slope[i]; });
    };

    const steps = Math.round(tEnd / dt);
    for (let k = 0; k < steps; k++) {
      const t = k * dt;
      const states = cells.map(function (cell) { return cell.state; });
      const k1 = slopes(states, pool, t);
      const s2 = states.map(function (st, i) { return addAll(st, k1.states[i], dt / 2); });
      const k2 = slopes(s2, addAll(pool, k1.pool, dt / 2), t + dt / 2);
      const s3 = states.map(function (st, i) { return addAll(st, k2.states[i], dt / 2); });
      const k3 = slopes(s3, addAll(pool, k2.pool, dt / 2), t + dt / 2);
      const s4 = states.map(function (st, i) { return addAll(st, k3.states[i], dt); });
      const k4 = slopes(s4, addAll(pool, k3.pool, dt), t + dt);
      cells.forEach(function (cell, i) {
        cell.state = cell.state.map(function (v, j) {
          return v + (dt / 6) *
            (k1.states[i][j] + 2 * k2.states[i][j] + 2 * k3.states[i][j] + k4.states[i][j]);
        });
      });
      pool = pool.map(function (v, i) {
        return v + (dt / 6) * (k1.pool[i] + 2 * k2.pool[i] + 2 * k3.pool[i] + k4.pool[i]);
      });
      time.push(t + dt);
      for (const cell of cells) {
        for (const name of cell.plan.species) cell.series[name].push(0);
        for (let p = 0; p < cell.plan.pools.length; p++) {
          const line = cell.series[cell.plan.pools[p].protein];
          line[line.length - 1] += cell.state[cell.n + p];
        }
      }
      names.forEach(function (name, i) { signalSeries[name].push(pool[i]); });
    }

    const signals = Object.create(null);
    names.forEach(function (name, i) { signals[name] = pool[i]; });

    const runs = cells.map(function (cell) {
      const final = Object.create(null);
      const levelState = Object.create(null);
      for (const name of cell.plan.species) {
        const v = cell.series[name][cell.series[name].length - 1];
        final[name] = v;
        levelState[name] =
          v > CONSTANTS.onAbove ? 'on' : v < CONSTANTS.offBelow ? 'off' : 'between';
      }
      return {
        time: time,
        series: cell.series,
        final: final,
        state: levelState,
        species: cell.plan.species,
        genes: cell.plan.genes,
        units: cell.tree.units,
        construct: cell.ids,
        signals: signals,
        signalSeries: signalSeries,
        chemicals: chemicals,
        environment: environment,
        crowd: crowd,
        copies: copies,
        dt: dt,
      };
    });

    return {
      cells: runs,
      signals: signals,
      signalSeries: signalSeries,
      time: time,
      share: share,
      dt: dt,
    };
  }

  function simulate(ids, options) {
    const opts = options || {};
    const chemicals = opts.chemicals || {};
    /* Conditions and chemicals in one map, so a sensing promoter reads the world the
       same way an inducible one reads the dish. See regulation. The run reports the
       two apart, because one is what you poured in and the other is where the dish was. */
    const environment = withEnvironment(conditionsIn(opts.chemicals), opts.environment);
    const conditions = withEnvironment(chemicals, opts.environment);
    const dt = opts.dt || CONSTANTS.dt;
    const tEnd = opts.tEnd === undefined ? CONSTANTS.tEnd : opts.tEnd;
    const events = Array.isArray(opts.events) ? opts.events : [];
    /* In a tube the fuel runs down, which rides along as finely sliced events of its
       own. They are not the player's events, so they are not reported as such. */
    const tube = !!opts.tube;
    const simEvents = tube ? events.concat(tubeEvents(tEnd)) : events;
    /* How crowded the dish is, as a multiple of ordinary density. See derivatives. */
    const crowd = typeof opts.crowd === 'number' && opts.crowd >= 0 ? opts.crowd : 1;
    /*
     * How many copies of the construct the cell is carrying, as a multiple of the
     * ordinary plasmid. Every starter on it reads that many times over, so it is a
     * dial on the whole circuit at once, and the load rises with it.
     */
    let copies = typeof opts.copies === 'number' && opts.copies > 0 ? opts.copies : 1;

    const tree = parse(ids);
    /* The ring the construct rides in multiplies that: no ring means the usual number. */
    copies *= copiesOf(tree);
    const plan = layout(tree);
    plan.headroom = headroomOf(opts);
    plan.budget = opts.budget === true;
    plan.units = tree.units;
    applyMutations(plan, opts.mutations);

    const n = plan.genes.length;
    let state = new Array(stateSize(plan)).fill(0);

    const steps = Math.round(tEnd / dt);
    const time = [0];
    const series = Object.create(null);
    const signalSeries = Object.create(null);
    const mrna = plan.genes.map(function () { return [0]; });
    for (const name of plan.species) series[name] = [0];
    for (const signal of plan.signals) signalSeries[signal.name] = [0];
    /*
     * And, for the proteins that have to mature, how much of each is actually
     * glowing: the pool less its dark share. Reported beside the protein rather than
     * instead of it, so a reading of the protein stays the reading it always was.
     */
    const darkBase = matureBase(plan);
    const litNames = [];
    for (const entry of plan.matures) {
      if (litNames.indexOf(entry.protein) === -1) litNames.push(entry.protein);
    }
    const lit = Object.create(null);
    for (const name of litNames) lit[name] = [0];
    const litNow = function () {
      for (const name of litNames) {
        let dark = 0;
        for (let m = 0; m < plan.matures.length; m++) {
          if (plan.matures[m].protein === name) dark += state[darkBase + m];
        }
        const line = series[name];
        const total = line[line.length - 1];
        lit[name].push(total - dark > 0 ? total - dark : 0);
      }
    };
    /*
     * options.trace asks for how hard each starter was reading at every step, which
     * the bench's step-through replay draws. It costs one more look per step, so only
     * a caller that will show it asks. It reads the state, never changes it.
     */
    const unitSeries = opts.trace ? plan.units.map(function () { return []; }) : null;
    const traceAt = function (st, t) {
      const probe = {};
      derivatives(st, plan, conditions, conditionsAt(simEvents, t), crowd, copies, null, probe);
      for (let u = 0; u < unitSeries.length; u++) unitSeries[u].push(probe.unitActivity[u]);
    };
    if (unitSeries) traceAt(state, 0);
    /* How far each flip region has been cut, step by step, so a replay can show it go. */
    const flipAt = n + plan.pools.length + plan.signals.length + plan.guides.length;
    const flipSeries = (plan.regions || []).map(function () { return [0]; });

    for (let k = 0; k < steps; k++) {
      state = step(state, plan, conditions, dt, k * dt, simEvents, crowd, copies);
      time.push((k + 1) * dt);
      /* The conditions of the step just taken, as the end-of-run reading uses. */
      if (unitSeries) traceAt(state, (k + 0.5) * dt);
      for (let i = 0; i < n; i++) mrna[i].push(state[i]);
      /* Pools of the same protein are added back together for the time course. */
      for (const name of plan.species) series[name].push(0);
      for (let s = 0; s < plan.pools.length; s++) {
        const line = series[plan.pools[s].protein];
        line[line.length - 1] += state[n + s];
      }
      /* And a split protein's two halves are folded together, the same way the
         equations themselves read them. See assemble. */
      if (plan.splits.length) {
        const now = Object.create(null);
        for (const name of plan.species) now[name] = series[name][series[name].length - 1];
        assemble(now, plan.splits);
        for (const split of plan.splits) {
          const line = series[split.protein];
          line[line.length - 1] = now[split.protein];
        }
      }
      if (litNames.length) litNow();
      for (let g = 0; g < plan.signals.length; g++) {
        signalSeries[plan.signals[g].name].push(state[n + plan.pools.length + g]);
      }
      for (let r = 0; r < flipSeries.length; r++) {
        const f = state[flipAt + r];
        flipSeries[r].push(f < 0 ? 0 : f > 1 ? 1 : f);
      }
    }

    const final = Object.create(null);
    const levelState = Object.create(null);
    for (const name of plan.species) {
      const v = series[name][series[name].length - 1];
      final[name] = v;
      levelState[name] =
        v > CONSTANTS.onAbove ? 'on' : v < CONSTANTS.offBelow ? 'off' : 'between';
    }

    /* How much of each guide there is at the end, by the guide's own id. */
    const guides = Object.create(null);
    for (let g = 0; g < plan.guides.length; g++) {
      guides[plan.guides[g].id] = state[n + plan.pools.length + plan.signals.length + g];
    }

    const finalProteins = Object.create(null);
    for (const name of plan.species) finalProteins[name] = final[name];
    const levels = blockerLevels(finalProteins);
    if (plan.guides.length) {
      levels.dCas9 = final.dCas9 || 0;
      for (let g = 0; g < plan.guides.length; g++) {
        const held = guides[plan.guides[g].id];
        for (const target of plan.guides[g].targets) {
          const key = 'guide:' + target;
          levels[key] = (levels[key] || 0) + held;
        }
      }
    }
    /*
     * How much of each flip region has been cut out by the end, by family, from 0 to
     * 1. A level can ask for 1: a decision written into the DNA and not taken back.
     */
    const flipBase = n + plan.pools.length + plan.signals.length + plan.guides.length;
    const rnaBase = flipBase + plan.regions.length;
    const flips = Object.create(null);
    const regionLeft = plan.regions.map(function (region, r) {
      const f = state[flipBase + r];
      const cut = f < 0 ? 0 : f > 1 ? 1 : f;
      flips[region.family] = Math.max(flips[region.family] || 0, cut);
      return 1 - cut;
    });

    /* Promoter output in the last moment of the run, so an event still live counts. */
    const last = conditionsAt(simEvents, tEnd - dt / 2);
    const lastChem = chemicalsWith(conditions, last.add, last.set);
    const unitActivity = tree.units.map(function (unit, u) {
      let share = 1;
      for (const r of plan.unitRegions[u]) share *= regionLeft[r];
      return copies * unit.tune * last.pmax * plan.unitScale[u] * share *
        activity(unit.promoter, lastChem, levels);
    });

    const finalMrna = plan.genes.map(function (gene, i) {
      return mrna[i][mrna[i].length - 1];
    });

    /*
     * How hard the ribosomes were being shared out at the end: 1 when there were
     * enough to go round, and below that when the cell had run out and was making
     * everything more slowly. See derivatives.
     */
    /* The same gates the run itself used: a message held shut costs no ribosomes. */
    const endShut = Object.create(null);
    const endKeys = Object.create(null);
    for (let r = 0; r < plan.rnas.length; r++) {
      const map = plan.rnas[r].opens ? endKeys : endShut;
      for (const target of plan.rnas[r].targets) {
        map[target] = (map[target] || 0) + state[rnaBase + r];
      }
    }
    let endLoad = 0;
    for (let i = 0; i < plan.genes.length; i++) {
      let gate = plan.genes[i].gate ? sensedFraction(plan.genes[i].gate, lastChem) : 1;
      gate *= rnaGate(plan.genes[i], endShut, endKeys);
      endLoad += plan.geneStrength[i] * gate * finalMrna[i];
    }
    endLoad *= CONSTANTS.kdm;
    endLoad += CONSTANTS.ringCost * Math.max(0, copies - 1);
    const endLimit = CONSTANTS.loadLimit * (plan.headroom || 1);
    const squeeze = endLoad > endLimit ? endLimit / endLoad : 1;

    /* How much of each small RNA there is at the end, by its own id. */
    const rnas = Object.create(null);
    for (let r = 0; r < plan.rnas.length; r++) {
      rnas[plan.rnas[r].id] = state[rnaBase + r];
    }

    const signals = Object.create(null);
    for (const signal of plan.signals) {
      const line = signalSeries[signal.name];
      signals[signal.name] = line[line.length - 1];
    }

    /* The glowing share at the end of the run, by protein. See layout. */
    const litFinal = Object.create(null);
    for (const name of litNames) {
      const line = lit[name];
      litFinal[name] = line[line.length - 1];
    }


    return {
      time: time,
      series: series,
      signalSeries: signalSeries,
      signals: signals,
      /* What is glowing rather than what is there, where the two differ. */
      lit: lit,
      litFinal: litFinal,
      matures: plan.matures,
      guides: guides,
      rnas: rnas,
      flips: flips,
      flipSeries: flipSeries,
      load: endLoad,
      squeeze: squeeze,
      /*
       * What that load costs the cell, as a share of its protein, and what it leaves
       * to grow on. Report only: nothing in the run above has been changed by it. A
       * level that wants the budget to bite says so with a flask (js/budget.js), which
       * works through the events the engine already understands.
       */
      budget: physiology.allocate({
        load: endLoad,
        food: typeof lastChem.food === 'number' ? lastChem.food : undefined,
        heat: tube ? 1 : growth(conditions.temperature),
      }),
      /* How fast the cells were dividing, as a multiple of their speed at 37. In a
         tube there are no cells, so nothing is dividing at all. */
      growth: tube ? 0 : growth(conditions.temperature),
      mrna: mrna,
      finalMrna: finalMrna,
      final: final,
      state: levelState,
      species: plan.species,
      genes: plan.genes,
      units: tree.units,
      unitActivity: unitActivity,
      unitSeries: unitSeries,
      chemicals: chemicals,
      environment: environment,
      crowd: crowd,
      copies: copies,
      events: events,
      tube: tube,
      dt: dt,
      tEnd: tEnd,
    };
  }

  /* ------------------------------------------------------- one cell is not all

   No two cells are the same. They hold different numbers of plasmids, their
   polymerases and ribosomes are shared out unevenly, and the same construct in the
   same flask therefore lands on a spread of levels rather than on one. A design that
   only works at the middle of that spread does not work.

   This runs the same construct in several cells, each with its own small, fixed
   wobble on what every block does, and hands back where each of them landed. The
   wobble goes through the mutations seam, so nothing in the equations had to change.
  */

  /* A small, repeatable random number generator, so a level plays the same way twice. */
  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* A normal draw from two uniform ones, which is all the spread needs. */
  function gauss(next) {
    const u = Math.max(next(), 1e-9);
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /*
   * Run one construct in several cells. spread is { count, noise, seed }: how many
   * cells, how wide the wobble is (0.25 is a quarter either way, roughly), and the
   * seed that makes it repeatable. Every promoter, landing pad and gene gets its own
   * factor, log-normal so it cannot go negative and so halving is as likely as
   * doubling. Returns the level each cell reached, and nothing heavier: a dozen full
   * time courses are not worth keeping.
   */
  function spread(ids, options, config) {
    const cfg = config || {};
    const count = Math.max(1, Math.round(cfg.count || 12));
    const noise = typeof cfg.noise === 'number' ? cfg.noise : 0.25;
    const next = rng(cfg.seed === undefined ? 1 : cfg.seed);
    const blocks = ids.map(function (id) { return getPart(id); });
    const cells = [];

    for (let c = 0; c < count; c++) {
      const mutations = Object.create(null);
      for (let i = 0; i < blocks.length; i++) {
        const part = blocks[i];
        if (!part) continue;
        if (part.type !== 'promoter' && part.type !== 'rbs' && part.type !== 'cds') continue;
        /* The first cell is the one on the page: the textbook cell, with no wobble. */
        mutations[i] = c === 0 ? 1 : Math.exp(noise * gauss(next));
      }
      const run = simulate(ids, Object.assign({}, options, { mutations: mutations }));
      const final = Object.create(null);
      for (const name of Object.keys(run.final)) final[name] = run.final[name];
      cells.push({ final: final, state: run.state, mutations: mutations });
    }

    return { cells: cells, count: count, noise: noise, seed: cfg.seed === undefined ? 1 : cfg.seed };
  }

  /*
   * How many of the cells landed where they were wanted, which is the question a
   * level about reliability asks. `wants` is a test run on one cell's final levels.
   */
  function howMany(spreadResult, wants) {
    if (!spreadResult || !spreadResult.cells) return { in: 0, of: 0 };
    let hits = 0;
    for (const cell of spreadResult.cells) if (wants(cell.final)) hits += 1;
    return { in: hits, of: spreadResult.cells.length };
  }

  /*
   * The steady state the equations settle to, worked out directly rather than by
   * integrating. Promoter output is evaluated against the blocker levels given, so a
   * circuit with no feedback can be checked against the integrator exactly.
   */
  /* Signals are left out here on purpose: a cell calling to itself has feedback in it,
     and this function is only meaningful for a circuit that has none. */
  function analyticSteadyState(ids, options) {
    const opts = options || {};
    const chemicals = withEnvironment(opts.chemicals, opts.environment);
    const tree = parse(ids);
    const plan = layout(tree);
    plan.headroom = headroomOf(opts);
    plan.budget = opts.budget === true;
    const levels = blockerLevels(opts.proteins || {});

    const unitActivity = tree.units.map(function (unit) {
      return activity(unit.promoter, chemicals, levels);
    });

    const mrna = plan.genes.map(function (gene) {
      return transcription(gene, unitActivity) / CONSTANTS.kdm;
    });

    const final = Object.create(null);
    for (const name of plan.species) final[name] = 0;
    /*
     * Each gene's protein is lost at its own rate: its tag's doing, which stands, plus
     * dilution by growth, which depends on how warm the dish is. See growth.
     */
    const rate = growth(chemicals.temperature);
    plan.genes.forEach(function (gene, i) {
      const loss = Math.max(0, gene.loss - CONSTANTS.kdp) + CONSTANTS.kdp * rate;
      final[gene.protein] += (CONSTANTS.ktl * gene.strength * gene.brightness * mrna[i]) / loss;
    });

    return { final: final, mrna: mrna, unitActivity: unitActivity, species: plan.species };
  }

  /* ---------------------------------------------------------- what it does

   A run ends with a level for every protein. Light is only one of the things those
   levels can mean: a motor protein makes the cell swim, a pigment stains the colony,
   a poison kills it, and a signal leaks out for the cell next door to hear. This
   reads a finished run and says, in one object, what the cell ends up doing.
  */

  /* Every effect in play, with the level of the protein carrying it. */
  function effectsOf(ids, final) {
    const tree = parse(ids);
    const levels = final || {};
    const out = [];
    for (const unit of tree.units) {
      for (const gene of unit.genes) {
        const effect = gene.cds.effect;
        if (!effect) continue;
        const already = out.find(function (e) { return e.part === gene.cds.id; });
        if (already) continue;
        out.push({
          part: gene.cds.id,
          protein: gene.protein,
          kind: effect.kind,
          effect: effect,
          level: Math.max(0, levels[gene.protein] || 0),
        });
      }
    }
    return out;
  }

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  /*
   * What the cell does, from a finished run.
   *
   *   swim     0 to 1, from the motor protein. A cell with no motor gene drifts.
   *   stain    the pigment colour the colony takes, and how strongly
   *   scent    the smell the flask takes on, and how plainly
   *   signals  the level of each signal at the end of the run
   *   poison   the toxin left after the antidote has held what it can off, and
   *            whether that is enough to kill. The cell dies the moment it crosses,
   *            which is read off the time course rather than guessed at.
   *
   * The run carries on either way: a dead colony is reported, not simulated. The
   * level everything is judged on is the one the cell reached, so a kill switch that
   * fires at minute forty counts as fired even though the glow kept being made after.
   */
  function outcomes(result, ids) {
    const construct = ids || (result && result.construct) || [];
    const final = (result && result.final) || {};
    const effects = effectsOf(construct, final);
    const byKind = function (kind) {
      return effects.filter(function (e) { return e.kind === kind; });
    };

    const motors = byKind('motility');
    const motor = motors.reduce(function (sum, e) { return sum + e.level; }, 0);
    const full = motors.length ? motors[0].effect.full || CONSTANTS.swimFull : CONSTANTS.swimFull;
    const swim = motors.length ? clamp01(motor / full) : 0;

    const pigments = byKind('pigment');
    const stain = pigments.length
      ? {
          colour: pigments[0].effect.colour,
          level: pigments[0].level,
          strength: clamp01(pigments[0].level / (pigments[0].effect.full || CONSTANTS.pigmentFull)),
        }
      : null;

    /*
     * Light the cell makes for itself. A reporter needs a lamp shone at it and gives
     * the light back a different colour; this is the other thing entirely, a cell that
     * burns something to shine in a dark room. One number: how plainly it shows.
     */
    const lamps = byKind('lumen');
    const lumen = lamps.length
      ? {
          protein: lamps[0].protein,
          level: lamps[0].level,
          strength: clamp01(lamps[0].level / (lamps[0].effect.full || CONSTANTS.pigmentFull)),
        }
      : null;

    /* A smell is read with the lid off: one number, how plainly the flask smells. */
    const scents = byKind('scent');
    const scent = scents.length
      ? {
          name: scents[0].effect.scent,
          level: scents[0].level,
          strength: clamp01(scents[0].level / (scents[0].effect.full || CONSTANTS.scentFull)),
        }
      : null;

    const signals = Object.create(null);
    const found = (result && result.signals) || {};
    for (const name of Object.keys(found)) signals[name] = found[name];

    /*
     * The factory. Enzymes are the one effect whose answer is not a level: what they
     * did has to be worked out from the chain they make between them, so the pathway
     * is solved here against the cell this run ended as. A cell with no enzyme in it
     * reports null and nothing else changes.
     */
    const workers = byKind('enzyme');
    const factory = workers.length
      ? metabolism.batch({
          enzymes: workers,
          chemicals: (result && result.chemicals) || {},
          minutes: (result && result.tEnd) || CONSTANTS.tEnd,
        })
      : null;

    const toxins = byKind('toxin');
    const antidotes = byKind('antidote');
    let poison = null;
    if (toxins.length) {
      const lethal = toxins[0].effect.lethal || CONSTANTS.lethal;
      const held = antidotes
        .filter(function (a) { return a.effect.against === toxins[0].protein; })
        .reduce(function (sum, a) { return sum + a.level; }, 0);
      const net = Math.max(0, toxins[0].level - held);
      poison = {
        protein: toxins[0].protein,
        level: toxins[0].level,
        antidote: held,
        net: net,
        lethal: lethal,
        dead: net >= lethal,
        at: deathTime(result, toxins[0].protein, antidotes, lethal),
      };
    }

    return {
      effects: effects,
      swim: swim,
      motor: motor,
      stain: stain,
      lumen: lumen,
      scent: scent,
      signals: signals,
      poison: poison,
      factory: factory,
      alive: !(poison && poison.dead),
    };
  }

  /* The first moment the toxin, less whatever antidote is about, crosses the line. */
  function deathTime(result, toxin, antidotes, lethal) {
    if (!result || !result.series || !result.series[toxin]) return null;
    const line = result.series[toxin];
    const held = antidotes.map(function (a) { return (result.series || {})[a.protein] || null; });
    for (let i = 0; i < line.length; i++) {
      let anti = 0;
      for (const series of held) anti += series ? series[i] || 0 : 0;
      if (line[i] - anti >= lethal) return result.time[i];
    }
    return null;
  }

  /* ------------------------------------------------------- editing helpers */

  /* A new list with id put in at index, clamped to the ends. Never changes ids. */
  function insertAt(ids, index, id) {
    const at = Math.max(0, Math.min(ids.length, index === null || index === undefined ? ids.length : index));
    const next = ids.slice();
    next.splice(at, 0, id);
    return next;
  }

  /* A new list without the block at index. Out of range changes nothing. */
  function removeAt(ids, index) {
    const next = ids.slice();
    if (index >= 0 && index < ids.length) next.splice(index, 1);
    return next;
  }

  return {
    CONSTANTS: CONSTANTS,
    insertAt: insertAt,
    removeAt: removeAt,
    HOST: HOST,
    INDUCERS: INDUCERS,
    parse: parse,
    transcription: transcription,
    regulation: regulation,
    activity: activity,
    blockerLevels: blockerLevels,
    growth: growth,
    validate: validate,
    suggestFix: suggestFix,
    simulate: simulate,
    coculture: coculture,
    analyticSteadyState: analyticSteadyState,
    burdenOf: burdenOf,
    effectsOf: effectsOf,
    outcomes: outcomes,
    conditionsAt: conditionsAt,
    spread: spread,
    howMany: howMany,
  };
});
