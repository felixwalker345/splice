/*
 * Splice: the gel. Pure functions only.
 *
 * Somebody hands you a plasmid and no label. You cut it, run the pieces down a gel,
 * and work out from where the bands land which construct you were given. That is the
 * whole puzzle, and it is the one piece of real lab work in the game that needs no
 * simulation at all: it is arithmetic on lengths of DNA.
 *
 * The cut is a double digest at the scar in front of every promoter, so each piece is
 * one transcription unit, from its promoter to just before the next one. The plasmid
 * the construct sits in contributes a band of its own, the same on every lane, which
 * is how a real backbone band behaves.
 *
 * Lengths are in base pairs and are the real ones for these parts, rounded. They live
 * here rather than in parts.js because nothing else in the game needs them: the model
 * never asks how long a part is.
 *
 * This file depends on nothing but js/parts.js and never touches window or document.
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
    ns.gel = api;
  }
})(function (parts) {
  'use strict';

  const { PARTS, getPart } = parts;

  /* The plasmid the construct is carried in. Its band is on every lane. */
  const BACKBONE = 2686;

  /* How long each part is, in base pairs. */
  const LENGTHS = Object.freeze({
    /* Promoters. The constitutive family is tiny; the regulated ones carry more. */
    J23119: 35, J23106: 35, J23117: 35, J23104: 35, J23105: 35,
    J23111: 35, J23110: 35, J23116: 35, J23114: 35, J23113: 35, J23100: 35,
    pLac: 200, pLacO1: 95, pTet: 54, pBAD: 1210, pLam: 55, pPhlF: 50, pLux: 55, pRhl: 56,
    /* The sensing promoters, which carry the regulatory region they read with. */
    pHeat: 130, pCold: 165, pDawn: 240, pStarve: 303,
    /* Entry sites, all of them a dozen bases or so. */
    B0034: 12, B0032: 12, B0031: 12, B0030: 15, B0033: 12,
    /* Genes. These are the lengths that do the work on a gel. */
    GFP: 720, RFP: 675, sfGFP: 717, BFP: 705, mCherry: 711, YFP: 717, CFP: 717,
    LacI: 1083, TetR: 621, cI: 714, PhlF: 582, LuxR: 753, RhlR: 726,
    motA: 888, cheZ: 645, cheY: 390, amilCP: 681, luxI: 603, rhlI: 603, Cas1Cas2: 1191, ccdB: 306, ccdA: 216, eforRed: 678,
    /* dCas9 is an enormous gene, and a guide is barely a smear. */
    dCas9: 4104, gAnderson: 102, gLac: 102, gTet: 102,
    /* The outbreak kit: sharp scissors, the phage-shock starter, and the two halves
       of a restriction system (hsdR and hsdM, both long genes). Guides are smears. */
    Cas9: 4104, pPsp: 150, ecoKI: 3561, ecoKIM: 1590,
    gLamB: 102, gOmpF: 102, gFhuA: 102, gCoat: 102, gTail: 102, gPol: 102,
    /* A small RNA is a scrap too, and a locked landing pad is a pad with a fold in it. */
    srMicC: 170, srMicF: 170, taR12: 76, B0034L: 72,
    /* Split proteins: most of a barrel and its last strand, and a polymerase in two
       (T7 is a long gene, and the cut leaves a short N half and a long C half). */
    GFPn: 657, GFPc: 63, T7n: 537, T7c: 2112, pT7: 23,
    /* An integrase is a middling gene; a landing site is a scrap of punctuation. */
    /* A dial is a spacer written into the starter: a scrap of DNA, nothing more. */
    dialHalf: 32, dialQuarter: 40, dialTenth: 55,
    Bxb1: 1368, attB: 48, attP: 50, phiC31: 1842, attB31: 51, attP31: 55,
    BSMT1: 1092,
    /* Degradation tags: a few codons on the end of a gene. */
    LVA: 36, AAV: 36, ASV: 36, DAS: 36,
    /* Stoppers. */
    B0015: 129, B0010: 80, B0011: 46, B0012: 41,
    /*
     * The wild parts, at the lengths they really are in the things they came out of.
     * The lux operon is five genes in a row, so on a gel it is a monster.
     */
    luxCDABE: 5880, ROSE: 110, ArsR: 354, pArs: 290, pRecA: 155, proU: 320,
    crtEBI: 3540, pVeg: 110,
    /*
     * The enzymes, at their real coding lengths. The violacein genes are long, which
     * is part of why a five-step chain costs the cell what it does; vioE is the runt
     * of the operon, and the three carotenoid genes come off one Pantoea cluster.
     */
    vioA: 1335, vioB: 2997, vioE: 573, vioD: 1113, vioC: 1290,
    tnaA: 1416, FMO: 1347,
    crtE: 921, crtB: 930, crtI: 1479, crtY: 1155,
    /* The clinical parts (js/clinic.js). Lengths are the real coding sequences. */
    pFdhF: 300, TtrR: 690, pTtr: 250, LasR: 720, pLas: 300,
    IL10: 537, pyoS5: 1497, dspB: 1125, lacZ: 3075,
    /* Whole backbones, Registry lengths: these are rings, not inserts, so they dwarf a part. */
    pSB1C3: 2070, pSB3K3: 2752, pSB4K5: 3389,
  });

  /* Where a band of a given length lands, and what the ladder shows. */
  const LADDER = Object.freeze([3000, 2000, 1500, 1000, 700, 500, 300, 200, 100]);
  const GEL_TOP = 4000; /* the longest piece the gel resolves: it barely moves */
  const GEL_BOTTOM = 80; /* past this the band runs off the end */

  /*
   * Two bands can only be told apart if they are this far apart in proportion. Six per
   * cent is about what a careful eye manages on an agarose gel, and it is what keeps
   * the puzzle fair: no puzzle is built that asks for finer reading than this.
   */
  const RESOLUTION = 0.06;

  function lengthOf(id) {
    return LENGTHS[id] === undefined ? 0 : LENGTHS[id];
  }

  /* --------------------------------------------------------------- the digest */

  /*
   * Cut a construct into the pieces the gel will show, longest first. The cut falls in
   * front of every promoter, so a piece is one promoter and everything after it, and
   * anything sitting before the first promoter travels with the backbone.
   */
  function digest(construct) {
    const ids = (construct || []).filter(function (id) { return !!getPart(id); });
    const pieces = [];
    let current = null;
    let loose = 0;

    for (const id of ids) {
      const part = getPart(id);
      if (part.type === 'promoter') {
        if (current) pieces.push(current);
        current = 0;
      }
      if (current === null) loose += lengthOf(id);
      else current += lengthOf(id);
    }
    if (current !== null) pieces.push(current);

    const bands = pieces.slice();
    bands.push(BACKBONE + loose);
    bands.sort(function (a, b) { return b - a; });
    return bands;
  }

  /*
   * Where a band sits in its lane, from 0 at the well to 1 at the far end. Short
   * pieces travel furthest, and distance goes with the logarithm of the length, which
   * is what makes a gel readable at all.
   */
  function migration(bp) {
    const top = Math.log(GEL_TOP);
    const bottom = Math.log(GEL_BOTTOM);
    const here = Math.log(Math.max(1, bp));
    const d = (top - here) / (top - bottom);
    return Math.max(0, Math.min(1, d));
  }

  /* Can these two bands be told apart by eye? */
  function separable(a, b) {
    const low = Math.min(a, b);
    if (!low) return a !== b;
    return Math.abs(a - b) / low >= RESOLUTION;
  }

  /*
   * Can these two band patterns be told apart? Different numbers of bands always can
   * be; otherwise at least one pair of bands, taken in order, must be clear of each
   * other. Bands too close together to resolve are merged first, as they would be on
   * the gel itself.
   */
  function readable(a, b) {
    const x = merge(a);
    const y = merge(b);
    if (x.length !== y.length) return true;
    for (let i = 0; i < x.length; i++) {
      if (separable(x[i], y[i])) return true;
    }
    return false;
  }

  /* Bands too close to resolve run as one, as they do on a real gel. */
  function merge(bands) {
    const sorted = bands.slice().sort(function (a, b) { return b - a; });
    const out = [];
    for (const band of sorted) {
      const last = out[out.length - 1];
      if (last !== undefined && !separable(last, band)) continue;
      out.push(band);
    }
    return out;
  }

  /* ------------------------------------------------------------------ random */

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

  function pick(random, list) {
    return list[Math.floor(random() * list.length) % list.length];
  }

  /* ----------------------------------------------------------- the puzzles */

  /*
   * The parts a puzzle may use: what the gel knows a length for, leaving out the
   * collectables, which not every player owns. Hand in `allowed` to narrow it further.
   */
  function pool(type, allowed) {
    return PARTS.filter(function (p) {
      return p.type === type && p.shown && !parts.isHidden(p) && LENGTHS[p.id] !== undefined &&
        (!allowed || allowed.indexOf(p.id) >= 0);
    }).map(function (p) { return p.id; });
  }

  function buildUnit(random, allowed, withTag) {
    const unit = [
      pick(random, pool('promoter', allowed)),
      pick(random, pool('rbs', allowed)),
      pick(random, pool('cds', allowed)),
    ];
    if (withTag) unit.push(pick(random, pool('tag', allowed)));
    unit.push(pick(random, pool('terminator', allowed)));
    return unit;
  }

  /*
   * One mutation of a construct: swap a promoter, a gene or a stopper for a different
   * one, or put a tag on a gene or take one off. The result is always a construct that
   * would build, so every candidate on the bench is a plausible answer.
   */
  function mutate(random, construct, allowed) {
    const out = construct.slice();
    const spots = [];
    out.forEach(function (id, i) {
      const part = getPart(id);
      if (!part) return;
      if (part.type === 'promoter' || part.type === 'cds' || part.type === 'terminator') {
        spots.push({ i: i, type: part.type });
      }
    });
    if (!spots.length) return out;
    const spot = pick(random, spots);
    const options = pool(spot.type, allowed).filter(function (id) { return id !== out[spot.i]; });
    if (!options.length) return out;
    out[spot.i] = pick(random, options);
    return out;
  }

  /*
   * Build a puzzle: one construct you were handed, and a bench of candidates to tell
   * it apart from. Every pair of candidates is checked to be readable on the gel
   * before the puzzle is handed over, so a puzzle is never a coin toss.
   *
   *   seed      any number: the same seed always gives the same puzzle
   *   options   { choices, units, tags, allowed }
   *
   * Returns { seed, answer, choices, bands, ladder, answerAt }.
   */
  function puzzle(seed, options) {
    const o = options || {};
    const random = rng(seed === undefined ? 1 : seed >>> 0);
    const wanted = Math.max(2, Math.min(4, o.choices || 3));
    const units = Math.max(1, Math.min(3, o.units || 1));
    const allowed = o.allowed || null;

    let answer = [];
    for (let i = 0; i < units; i++) {
      answer = answer.concat(buildUnit(random, allowed, o.tags && random() < 0.5));
    }

    const choices = [answer];
    let tries = 0;
    while (choices.length < wanted && tries < 400) {
      tries++;
      const candidate = mutate(random, answer, allowed);
      const bands = digest(candidate);
      const clear = choices.every(function (other) { return readable(digest(other), bands); });
      const fresh = choices.every(function (other) { return other.join(',') !== candidate.join(','); });
      if (clear && fresh) choices.push(candidate);
    }
    /* A pool too tight to tell apart is better played one choice short than unfair. */

    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const swap = choices[i];
      choices[i] = choices[j];
      choices[j] = swap;
    }

    return {
      seed: seed === undefined ? 1 : seed >>> 0,
      answer: answer,
      answerAt: choices.findIndex(function (c) { return c.join(',') === answer.join(','); }),
      choices: choices,
      bands: merge(digest(answer)),
      ladder: LADDER.slice(),
    };
  }

  /*
   * The run of puzzles at the gel bench, getting harder as they are solved: first one
   * stretch and three constructs to choose between, then two stretches, then four
   * choices, then tags in the mix. Puzzle number n is always the same puzzle.
   */
  const DIFFICULTIES = Object.freeze([
    Object.freeze({ at: 0, units: 1, choices: 3, tags: false, name: 'One stretch' }),
    Object.freeze({ at: 3, units: 2, choices: 3, tags: false, name: 'Two stretches' }),
    Object.freeze({ at: 7, units: 2, choices: 4, tags: false, name: 'Two stretches, four plasmids' }),
    Object.freeze({ at: 12, units: 3, choices: 4, tags: true, name: 'Three stretches, tags and all' }),
  ]);

  function difficultyAt(solved) {
    let out = DIFFICULTIES[0];
    for (const step of DIFFICULTIES) {
      if ((solved || 0) >= step.at) out = step;
    }
    return out;
  }

  /* Puzzle number n, for a player who has solved `solved` of them. */
  function puzzleFor(n, solved, allowed) {
    const step = difficultyAt(solved === undefined ? n : solved);
    const made = puzzle((n >>> 0) * 2654435761 % 4294967291, {
      units: step.units,
      choices: step.choices,
      tags: step.tags,
      allowed: allowed,
    });
    made.number = n >>> 0;
    made.difficulty = step;
    return made;
  }

  /* Was that the right lane? */
  function check(puz, index) {
    return !!puz && index === puz.answerAt;
  }

  /*
   * How a construct reads on the bench: its blocks in plain or lab words, and the
   * bands it would give, so a player can compare the two sides themselves.
   */
  function describe(construct, naming) {
    const names = (construct || []).map(function (id) {
      const part = getPart(id);
      if (!part) return id;
      return naming === 'lab' ? part.lab : part.plain;
    });
    return { construct: (construct || []).slice(), names: names, bands: merge(digest(construct)) };
  }

  /* A band's nearest ladder rung, for the label beside the lane. */
  function nearestRung(bp) {
    return LADDER.reduce(function (best, rung) {
      return Math.abs(rung - bp) < Math.abs(best - bp) ? rung : best;
    }, LADDER[0]);
  }

  return {
    BACKBONE: BACKBONE,
    LENGTHS: LENGTHS,
    LADDER: LADDER,
    GEL_TOP: GEL_TOP,
    GEL_BOTTOM: GEL_BOTTOM,
    RESOLUTION: RESOLUTION,
    lengthOf: lengthOf,
    digest: digest,
    merge: merge,
    migration: migration,
    separable: separable,
    readable: readable,
    rng: rng,
    puzzle: puzzle,
    DIFFICULTIES: DIFFICULTIES,
    difficultyAt: difficultyAt,
    puzzleFor: puzzleFor,
    check: check,
    describe: describe,
    nearestRung: nearestRung,
  };
});
