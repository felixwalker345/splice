/*
 * Splice: the outbreak. A bacteriophage gets into the lab, and everything you have
 * built out of E. coli is food.
 *
 * Pure functions and plain data, like the engine: no window, no document, no storage.
 * js/phage-ui.js does the drawing, the sampling and the remembering.
 *
 * Why a phage at all. Every real lab that grows E. coli lives with the fact that
 * something eats E. coli. A lytic phage lands on a receptor on the cell's outside,
 * pushes its DNA in, makes a hundred of itself and bursts the cell. The maths is old
 * and simple (Levin, Stewart & Chao 1977, Am Nat 111:3-24): cells grow, phage find
 * cells at a rate set by how many of each there are, and every cell found becomes a
 * burst of new phage. That is the whole engine of an outbreak, and it is what runs
 * below in `night`.
 *
 * What the player does about it is the interesting part, because bacteria have spent
 * three billion years answering the same question and every answer is buildable here:
 *
 *   1. Lose the doorknob. Phage lambda lands on LamB, the maltoporin E. coli uses to
 *      eat maltose (Randall-Hazelbauer & Schwartz 1973, J Bacteriol 116:1436). Knock
 *      the porin out and lambda has nowhere to land, but the cell is a worse eater for
 *      it. The cost is real and measured (Lenski & Levin 1985, Am Nat 125:585).
 *   2. Remember the phage. CRISPR keeps a scrapbook of DNA from phage the strain has
 *      met, and cuts anything matching it (Barrangou et al. 2007, Science 315:1709;
 *      Garneau et al. 2010, Nature 468:67). A spacer is one page of that scrapbook.
 *   3. Die for the colony. An infected cell can trip a toxin and kill itself before
 *      the burst is finished, so the phage dies with it and its neighbours live. Real
 *      systems: Rex in lambda, ToxIN, and the rest of the zoo (Lopatina, Tal & Sorek
 *      2020, Annu Rev Virol 7:371). Here the trigger is the phage-shock promoter,
 *      which the cell really does turn on when its membrane is being drilled
 *      (Brissette et al. 1990, PNAS 87:862).
 *   4. Cut what is not yours. Restriction and modification: a methylase marks the
 *      cell's own DNA, a nuclease shreds anything unmarked (Arber & Linn 1969, Annu
 *      Rev Biochem 38:467).
 *
 * And the phage answers back, which is the point. Every defence has a known escape,
 * and the outbreak plays them in order as it works out what you are relying on:
 *
 *   - a point mutation in the stretch a spacer reads, and that spacer is blind
 *     (Deveau et al. 2008, J Bacteriol 190:1390);
 *   - a host-range mutant that lands on a different porin instead (Meyer et al. 2012,
 *     Science 335:428, where lambda learns OmpF in a flask);
 *   - an anti-CRISPR protein that sits on Cas9 and stops it (Bondy-Denomy et al. 2013,
 *     Nature 493:429; Rauch et al. 2017, Cell 168:150);
 *   - its own methylase, so the restriction nuclease walks past it.
 *
 * Nothing here is scripted. Whether you hold depends on what your construct actually
 * makes when the engine solves it at the phage level in the water, and the phage's
 * next move depends on which defence did the work last night.
 *
 * Units: titre is phage per cell, on a log scale pressed into 0 to 1 so it can be a
 * sensed condition the promoters read. One night is one step.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const engine = isNode ? require('./engine.js') : globalThis.Splice.engine;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(engine, parts);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.phage = api;
  }
})(function (engine, parts) {
  'use strict';

  const STORAGE_KEY = 'splice.phage.v1';

  /* The phage. One lineage, which mutates; the lab names it after the first plate. */
  const NAME = 'phi-Glen-1';
  const PLAIN_NAME = 'The phage';

  /* The porins it can learn to land on, in the order it learns them. */
  const RECEPTORS = Object.freeze(['LamB', 'OmpF', 'FhuA']);

  /*
   * The stretches of its genome a spacer can read. Three real genes of a lambdoid
   * phage: the coat, the tail fibre, and its own DNA copier.
   */
  const SPACERS = Object.freeze([
    Object.freeze({ id: 'coat', plain: 'the coat', lab: 'gene E, major capsid' }),
    Object.freeze({ id: 'tail', plain: 'the tail fibre', lab: 'gene J, tail fibre' }),
    Object.freeze({ id: 'pol', plain: 'its copier', lab: 'gene O, DNA replication' }),
  ]);

  /*
   * Parts the outbreak hands over. The kit comes out of the cold room the morning it
   * starts; the three spacer guides are cut from the plate, so they arrive only once
   * you have taken one and read the genome.
   */
  const KIT_PARTS = Object.freeze(['Cas9', 'gLamB', 'gOmpF', 'gFhuA', 'pPsp', 'ecoKI', 'ecoKIM']);
  const SPACER_PARTS = Object.freeze(['gCoat', 'gTail', 'gPol']);

  const C = Object.freeze({
    /* Titre, as phage per cell, pressed into 0 to 1 by pressed()/unpressed(). */
    startTitre: 0.22,       /* how bad it is on the morning you find it */
    decay: 0.2,             /* share of phage that fall apart in a night anyway */
    clean: 0.45,            /* extra share lost a night when there is nothing left to infect */
    burst: 0.55,            /* how fast the titre climbs on an undefended lab */
    clearAt: 0.03,          /* below this the lab is clean */
    holdNights: 2,          /* clean-ish nights in a row that end it */
    escapes: 3,             /* escape mutations it can afford: each one costs it elsewhere */
    /* What an unprotected vessel loses in a night, at full titre. */
    tankLoss: 0.9,
    glassLoss: 0.8,
    /* How much of a defence has to be working before the phage bothers answering it. */
    noticed: 0.25,
    /* Reading a construct. */
    cas9K: 60,              /* AU of Cas9 at which cutting is half as good as it gets */
    guideK: 40,             /* AU-equivalent of guide RNA for the same */
    nucleaseK: 80,          /* AU of restriction nuclease for half of its cutting */
    methylK: 40,            /* AU of methylase below which the cell cuts itself */
    toxinShare: 0.6,        /* share of the toxin's lethal level that counts as armed */
    abortCap: 0.7,          /* dying for the colony saves most of it, never all of it */
    acrCut: 0.75,           /* how much of CRISPR an anti-CRISPR protein takes away */
    dmdCut: 0.6,            /* how much of the suicide a phage toxin-blocker takes away */
  });

  /*
   * The four defences, and how each one is read off a finished run. `stops` is the
   * phage move that defeats it; `cost` is what it does to you when it is working.
   */
  const DEFENCES = Object.freeze([
    Object.freeze({
      id: 'receptor', plain: 'No doorknob', lab: 'receptor loss (lamB)',
      how: 'The phage lands on a porin. Take the porin away and it has nowhere to land.',
      cost: 'The cell eats maltose through that porin, so it grows slower without it.',
      beatenBy: 'host-range', beatenText: 'A host-range mutant lands on a different porin.',
      source: 'Lenski & Levin 1985, Am Nat 125:585',
    }),
    Object.freeze({
      id: 'crispr', plain: 'A scrapbook', lab: 'CRISPR-Cas9 with a spacer',
      how: 'Scissors plus one page of the phage’s own DNA. They cut whatever matches.',
      cost: 'One page covers one stretch. Change the stretch and the page is blind.',
      beatenBy: 'escape', beatenText: 'One letter changes and the spacer reads nothing.',
      source: 'Barrangou et al. 2007, Science 315:1709',
    }),
    Object.freeze({
      id: 'abort', plain: 'Die for the colony', lab: 'abortive infection',
      how: 'An infected cell trips a toxin and goes before the burst does. The phage goes with it.',
      cost: 'A leaky trigger kills a healthy colony too.',
      beatenBy: 'dmd', beatenText: 'The phage makes something that holds the toxin off.',
      source: 'Lopatina, Tal & Sorek 2020, Annu Rev Virol 7:371',
    }),
    Object.freeze({
      id: 'rm', plain: 'Cut what is not yours', lab: 'restriction-modification',
      how: 'A methylase marks your DNA. A nuclease shreds DNA that carries no mark.',
      cost: 'Without enough methylase the nuclease starts on your own DNA.',
      beatenBy: 'methyl', beatenText: 'The phage brings a methylase of its own.',
      source: 'Arber & Linn 1969, Annu Rev Biochem 38:467',
    }),
  ]);

  const MOVES = Object.freeze({
    escape: { id: 'escape', plain: 'An escape mutant', source: 'Deveau et al. 2008, J Bacteriol 190:1390' },
    'host-range': { id: 'host-range', plain: 'A host-range mutant', source: 'Meyer et al. 2012, Science 335:428' },
    acr: { id: 'acr', plain: 'An anti-CRISPR protein', source: 'Bondy-Denomy et al. 2013, Nature 493:429' },
    methyl: { id: 'methyl', plain: 'A stolen methylase', source: 'Arber & Linn 1969, Annu Rev Biochem 38:467' },
    dmd: { id: 'dmd', plain: 'A toxin blocker', source: 'Otsuka & Yonesaki 2012, Mol Microbiol 83:669' },
  });

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function clamp01(v) {
    return clamp(typeof v === 'number' && isFinite(v) ? v : 0, 0, 1);
  }
  function whole(v, lo, hi) {
    const n = Math.floor(typeof v === 'number' && isFinite(v) ? v : lo);
    return clamp(n, lo, hi);
  }

  /* Phage per cell from the 0-to-1 reading, and back. 1 is a thousand per cell. */
  function unpressed(titre) {
    return clamp01(titre) <= 0 ? 0 : Math.pow(10, clamp01(titre) * 3) - 1;
  }
  function pressed(perCell) {
    const v = perCell > 0 ? perCell : 0;
    return clamp01(Math.log10(v + 1) / 3);
  }

  function defenceById(id) {
    return DEFENCES.find(function (d) { return d.id === id; }) || null;
  }
  function spacerById(id) {
    return SPACERS.find(function (s) { return s.id === id; }) || null;
  }

  /* ------------------------------------------------------------------ state */

  function empty() {
    return {
      v: 1,
      active: false,
      cleared: false,
      day: 0,            /* the in-game day it began */
      night: 0,          /* nights lived through since */
      titre: 0,
      held: 0,           /* clean nights in a row */
      sampled: false,    /* has the player taken a plate and read the genome */
      treated: [],       /* the strain the lab is running in its tanks, if you have treated them */
      receptor: 'LamB',
      escaped: [],       /* spacer ids the phage has mutated past */
      escapes: 0,        /* escape mutations spent: each one costs it, so there are few */
      acr: false,
      methyl: false,
      dmd: false,      /* it can hold a suicide toxin off, but never entirely */
      worst: 0,          /* the highest titre it reached, for the write-up */
      lysed: 0,          /* vessels lost over the whole outbreak */
      history: [],       /* one line a night, newest last */
      won: 0,            /* outbreaks held off, across the save */
    };
  }

  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    out.active = raw.active === true;
    out.cleared = raw.cleared === true;
    out.day = whole(raw.day, 0, 100000);
    out.night = whole(raw.night, 0, 1000);
    out.titre = clamp01(raw.titre);
    out.held = whole(raw.held, 0, 99);
    out.sampled = raw.sampled === true;
    out.treated = Array.isArray(raw.treated)
      ? raw.treated.filter(function (id) { return typeof id === 'string' && parts.getPart(id); }).slice(0, 60)
      : [];
    out.receptor = RECEPTORS.indexOf(raw.receptor) >= 0 ? raw.receptor : 'LamB';
    out.escaped = Array.isArray(raw.escaped)
      ? raw.escaped.filter(function (id) { return !!spacerById(id); }).slice(0, SPACERS.length)
      : [];
    out.escapes = whole(raw.escapes, 0, 9);
    out.acr = raw.acr === true;
    out.methyl = raw.methyl === true;
    out.dmd = raw.dmd === true;
    out.worst = clamp01(raw.worst);
    out.lysed = whole(raw.lysed, 0, 100000);
    out.won = whole(raw.won, 0, 10000);
    out.history = Array.isArray(raw.history)
      ? raw.history.filter(function (l) { return typeof l === 'string'; }).slice(-12)
      : [];
    return out;
  }

  /* The phage as the bench sees it: the conditions a construct is solved at. */
  function conditions(state) {
    return { phage: sanitise(state).titre };
  }

  /* ------------------------------------------------------- reading a defence */

  /*
   * Solve a construct at a phage level and say which defences it carries and how
   * well, against this phage as it stands tonight.
   *
   * `at` is the titre to solve at; a defence that only wakes when the phage arrives
   * is read at the titre in the water, and its leak is read again at nothing at all,
   * which is how a self-poisoning abortive-infection circuit is caught.
   */
  function readDefences(construct, state) {
    const s = sanitise(state);
    const ids = Array.isArray(construct) ? construct.filter(function (id) { return !!parts.getPart(id); }) : [];
    const found = [];
    if (!ids.length) return { defences: found, protection: 0, selfHarm: null };

    const under = settle(ids, s.titre);
    const calm = settle(ids, 0);
    const effects = engine.effectsOf(ids, under);
    const calmEffects = engine.effectsOf(ids, calm);
    const level = function (list, kind) {
      let best = 0;
      for (const e of list) if (e.kind === kind) best = Math.max(best, e.level);
      return best;
    };

    /*
     * 1. The porin is gone: the scissors, pointed at your own lamB, take it out. The
     *    same Cas9 does both jobs, which is the honest thing about it: editing your
     *    own genome and cutting a phage's are one tool.
     */
    const cas9 = under.Cas9 || 0;
    const porins = ids
      .map(function (id) { return parts.getPart(id); })
      .filter(function (p) { return p && p.type === 'guide' && p.host; })
      .map(function (p) { return p.host; });
    if (porins.length) {
      const wanted = s.receptor.toLowerCase();
      const gone = porins.some(function (h) { return h.toLowerCase() === wanted; });
      const edit = cas9 > 0 ? saturate(cas9, C.cas9K) : 0;
      const stops = gone ? clamp01(edit / 0.5) : 0;
      found.push({
        id: 'receptor', stopped: stops, level: cas9,
        note: !cas9 ? 'A page with no scissors edits nothing.'
          : !gone ? 'This phage lands on ' + s.receptor + ', and that door is still there.'
            : 'The phage lands on ' + s.receptor + ', and there is no ' + s.receptor + ' any more.',
      });
    }

    /* 2. Scissors plus a page of the phage's own DNA. */
    const guides = ids
      .map(function (id) { return parts.getPart(id); })
      .filter(function (p) { return p && p.type === 'guide' && p.spacer; });
    if (guides.length) {
      const live = guides.filter(function (p) { return s.escaped.indexOf(p.spacer) < 0; });
      let rna = 0;
      for (const p of live) rna = Math.max(rna, under['guide:phage:' + p.spacer] || 0);
      const cut = saturate(cas9, C.cas9K) * (live.length ? Math.max(saturate(rna, C.guideK), rna > 0 ? 0.2 : 0) : 0);
      const stopped = clamp01(cut) * (s.acr ? 1 - C.acrCut : 1);
      found.push({
        id: 'crispr', stopped: stopped, level: cas9,
        spacers: live.map(function (p) { return p.spacer; }),
        note: !live.length && guides.length ? 'The phage has changed every stretch your pages read.'
          : !cas9 ? 'A page with no scissors cuts nothing.'
            : s.acr ? 'Something on the phage is holding the scissors shut.'
              : 'The scissors find ' + (live[0] ? spacerById(live[0].spacer).plain : 'the phage') + ' and cut.',
      });
    }

    /* 3. The infected cell goes first. Armed by the phage-shock promoter. */
    const toxins = effects.filter(function (e) { return e.kind === 'toxin'; });
    let selfHarm = null;
    if (toxins.length) {
      const antidote = level(effects, 'antidote');
      const armed = toxins.reduce(function (best, t) {
        const lethal = t.effect.lethal || 250;
        return Math.max(best, (t.level - antidote) / lethal);
      }, 0);
      const resting = calmEffects
        .filter(function (e) { return e.kind === 'toxin'; })
        .reduce(function (best, t) {
          const lethal = t.effect.lethal || 250;
          return Math.max(best, (t.level - level(calmEffects, 'antidote')) / lethal);
        }, 0);
      const sharp = clamp01(1 - resting / C.toxinShare); /* a leaky trigger saves less */
      const stopped = clamp01(Math.min(1, (armed - C.toxinShare) / (1 - C.toxinShare)))
        * C.abortCap * sharp * (s.dmd ? 1 - C.dmdCut : 1);
      if (resting >= 1) {
        selfHarm = 'The toxin is over the line with no phage in the water. The colony dies either way.';
      }
      found.push({
        id: 'abort', stopped: resting >= 1 ? 0 : stopped, level: armed,
        note: resting >= 1 ? 'Leaky: it kills a healthy colony too.'
          : s.dmd && stopped > 0 ? 'The phage is holding the toxin off. Some cells still go.'
            : stopped > 0 ? 'An infected cell trips the toxin and takes the phage with it.'
            : 'The trigger never gets the toxin high enough to matter.',
      });
    }

    /* 4. Mark your own, shred the rest. Needs both halves. */
    const nuclease = level(effects, 'restriction');
    const methylase = level(effects, 'methylase');
    if (nuclease > 0 || methylase > 0) {
      const cutting = saturate(nuclease, C.nucleaseK);
      const marked = saturate(methylase, C.methylK);
      const stopped = s.methyl ? 0 : clamp01(cutting * marked);
      if (nuclease > 0 && methylase <= 0) {
        selfHarm = selfHarm || 'The nuclease has no methylase beside it, so it is cutting your own DNA.';
      }
      found.push({
        id: 'rm', stopped: stopped, level: nuclease,
        note: s.methyl ? 'The phage carries its own mark now, and the nuclease walks past it.'
          : methylase <= 0 ? 'Nothing marks your own DNA as yours.'
            : nuclease <= 0 ? 'Your DNA is marked, but nothing is cutting.'
              : 'Unmarked DNA is shredded on the way in.',
      });
    }

    return { defences: found, protection: protectionOf(found), selfHarm: selfHarm };
  }

  function saturate(level, k) {
    const v = level > 0 ? level : 0;
    return v / (v + k);
  }

  /* Each defence is another door. What gets through is what gets through all of them. */
  function protectionOf(defences) {
    let through = 1;
    for (const d of defences || []) through *= 1 - clamp01(d.stopped);
    return clamp01(1 - through);
  }

  /*
   * Solve a construct to its steady state at a given phage level.
   *
   * The engine keeps guide RNA inside its own equations, because what a guide does is
   * silence a promoter by name. A spacer guide names no promoter of ours: it names a
   * stretch of the phage. So the level is worked out here the way the engine works it
   * out (js/engine.js, the guide slot: made at guideGain per unit of reading, lost at
   * kdGuide) and handed back under the same 'guide:' key the engine uses.
   */
  function settle(ids, titre) {
    let proteins = {};
    let final = {};
    let step = null;
    for (let i = 0; i < 12; i++) {
      step = engine.analyticSteadyState(ids, {
        chemicals: {}, environment: { phage: clamp01(titre) }, proteins: proteins,
      });
      final = step.final;
      let moved = 0;
      for (const name of Object.keys(final)) {
        moved = Math.max(moved, Math.abs((final[name] || 0) - (proteins[name] || 0)));
      }
      proteins = final;
      if (moved < 0.5) break;
    }
    const tree = engine.parse(ids);
    const K = parts.CONSTANTS;
    tree.units.forEach(function (unit, u) {
      for (const guide of unit.guides || []) {
        for (const target of [].concat(guide.part.target || [])) {
          const key = 'guide:' + target;
          final[key] = (final[key] || 0) + (K.guideGain * (step.unitActivity[u] || 0)) / K.kdGuide;
        }
      }
    });
    return final;
  }

  /* ------------------------------------------------------------- the nights */

  function start(state, day) {
    const s = sanitise(state);
    if (s.active) return s;
    const next = Object.assign(sanitise(null), {
      won: s.won, active: true, day: whole(day, 0, 100000),
      titre: C.startTitre, worst: C.startTitre,
      history: ['A plate you left out has holes in the lawn. Something is eating your cells.'],
    });
    return next;
  }

  /*
   * One night of the outbreak.
   *
   *   vessels   [{ id, kind: 'tank'|'glass', construct, population 0-1 }]
   *             Each is solved on its own: a tank with the defence in it holds, a tank
   *             with your old glowing strain in it does not.
   *
   * Returns { record, report }. The report says what each vessel lost, what the phage
   * did about it, and whether the lab is clean. Nothing in here touches storage; the
   * caller writes the losses back into the tanks and the glass.
   */
  function night(state, options) {
    const s = sanitise(state);
    const opts = options || {};
    if (!s.active) return { record: s, report: null };

    const list = Array.isArray(opts.vessels) ? opts.vessels : [];
    const vessels = [];
    let covered = 0;   /* share of the lab's cells the phage cannot touch */
    let cells = 0;
    const credit = {};   /* which defence did the holding, for the phage to answer */
    const leaning = [];  /* the spacers the lab is leaning on tonight */

    for (const v of list) {
      const pop = clamp01(v && v.population === undefined ? 1 : v.population);
      const read = readDefences((v && v.construct) || [], s);
      const share = read.protection;
      for (const d of read.defences) {
        credit[d.id] = Math.max(credit[d.id] || 0, d.stopped);
        for (const sid of d.spacers || []) if (leaning.indexOf(sid) < 0) leaning.push(sid);
      }
      const hit = clamp01((1 - share) * s.titre);
      const loss = clamp01(hit * (v && v.kind === 'glass' ? C.glassLoss : C.tankLoss));
      cells += pop;
      covered += pop * share;
      vessels.push({
        id: v && v.id, kind: (v && v.kind) || 'tank',
        protection: share, loss: loss, lost: pop > 0 && loss >= pop * 0.95,
        defences: read.defences, selfHarm: read.selfHarm,
        note: read.selfHarm || noteFor(share),
      });
    }

    /*
     * The titre. Levin, Stewart & Chao's lytic model, one night a step: phage climb on
     * what they can still infect and fall apart at a fixed rate. An empty lab starves
     * them as surely as a defended one.
     */
    const food = cells > 0 ? clamp01(1 - covered / cells) : 0;
    const perCell = unpressed(s.titre);
    const lost = C.decay + (1 - food) * C.clean;
    const grown = perCell * (1 + C.burst * food) - perCell * lost;
    const titre = pressed(Math.max(0, grown));

    const next = Object.assign({}, s);
    next.night = s.night + 1;
    next.titre = titre;
    next.worst = Math.max(s.worst, titre);
    next.lysed = s.lysed + vessels.filter(function (v) { return v.lost; }).length;
    next.held = food <= 0.25 ? s.held + 1 : 0;

    /* The phage answers whatever held it, once it has seen enough of it. */
    const move = counter(next, credit, { leaning: leaning });
    if (move) applyMove(next, move);

    const clean = next.titre <= C.clearAt && next.held >= C.holdNights;
    if (clean) {
      next.active = false;
      next.cleared = true;
      next.titre = 0;
      next.won = s.won + 1;
    }

    const line = lineFor(next, vessels, move, clean);
    next.history = s.history.concat([line]).slice(-12);

    return {
      record: next,
      report: {
        night: next.night, titre: next.titre, was: s.titre, food: food,
        vessels: vessels, move: move, cleared: clean, held: next.held, line: line,
      },
    };
  }

  function noteFor(share) {
    if (share >= 0.95) return 'Untouched.';
    if (share >= 0.6) return 'Scarred, but standing.';
    if (share >= 0.25) return 'Thinned out badly.';
    return 'Cleared to the glass.';
  }

  /*
   * What the phage does next. It answers the defence that cost it most, and only one
   * answer a night; each answer is spent once. A defence with no known escape (dying
   * for the colony has none: the phage cannot stop a cell killing itself) is simply
   * lived with, which is why it is the one that ends an outbreak.
   */
  function counter(state, credit, options) {
    const opts = options || {};
    const ranked = Object.keys(credit)
      .filter(function (id) { return credit[id] >= C.noticed; })
      .sort(function (a, b) { return credit[b] - credit[a]; });
    for (const id of ranked) {
      const defence = defenceById(id);
      if (!defence || !defence.beatenBy) continue;
      const move = defence.beatenBy;
      if (move === 'escape' && state.escapes >= C.escapes) {
        if (!state.acr) return { id: 'acr', against: id };
        continue;
      }
      if (move === 'escape') {
        const open = [].concat(opts.leaning || [], SPACERS.map(function (s) { return s.id; }))
          .filter(function (sid, i, all) { return all.indexOf(sid) === i && state.escaped.indexOf(sid) < 0; });
        if (open.length) return { id: 'escape', spacer: open[0], against: id };
        if (!state.acr) return { id: 'acr', against: id };
        continue;
      }
      if (move === 'host-range') {
        const i = RECEPTORS.indexOf(state.receptor);
        if (i >= 0 && i + 1 < RECEPTORS.length) return { id: 'host-range', receptor: RECEPTORS[i + 1], against: id };
        continue;
      }
      if (move === 'methyl' && !state.methyl) return { id: 'methyl', against: id };
      if (move === 'dmd' && !state.dmd) return { id: 'dmd', against: id };
    }
    return null;
  }

  function applyMove(state, move) {
    if (move.id === 'escape') {
      state.escaped = state.escaped.concat([move.spacer]);
      state.escapes += 1;
    }
    if (move.id === 'host-range') state.receptor = move.receptor;
    if (move.id === 'acr') state.acr = true;
    if (move.id === 'methyl') state.methyl = true;
    if (move.id === 'dmd') state.dmd = true;
  }

  /* One short line for the log. Twelve words where it can manage it. */
  function lineFor(state, vessels, move, clean) { /* eslint-disable-line complexity */
    if (clean) return 'Clear plates, two mornings running. The lab is yours again.';
    const lost = vessels.filter(function (v) { return v.lost; }).length;
    if (move && move.id === 'escape') {
      return 'It changed a letter in ' + spacerById(move.spacer).plain + '. Your page is blind.';
    }
    if (move && move.id === 'host-range') return 'It has learned a new porin: ' + move.receptor + '.';
    if (move && move.id === 'acr') return 'It is making something that holds the scissors shut.';
    if (move && move.id === 'methyl') return 'It carries its own mark now. The nuclease walks past.';
    if (move && move.id === 'dmd') return 'It is holding your suicide toxin off. Fewer cells go.';
    if (lost) return lost === 1 ? 'One vessel went clear overnight.' : lost + ' vessels went clear overnight.';
    if (state.held > 0) return 'Fewer holes this morning. Something is working.';
    return 'More holes this morning.';
  }

  /* ------------------------------------------------------------- the reading */

  /*
   * What a plate of the phage tells you, once you have taken one. Before that the
   * bench knows nothing: no spacers, no porin, no idea what you are up against.
   */
  function sample(state) {
    const s = sanitise(state);
    if (!s.active || s.sampled) return s;
    const next = Object.assign({}, s, { sampled: true });
    next.history = s.history.concat(['You plated it, counted the holes and read its genome.']).slice(-12);
    return next;
  }

  /*
   * Treat the lab: take the strain on the bench and put it in every tank. This is the
   * one thing that moves a defence out of the flask and into the lab, and it is also
   * why a defence that poisons its own colony is worth catching before you use it.
   */
  function treat(state, construct) {
    const s = sanitise(state);
    const ids = Array.isArray(construct)
      ? construct.filter(function (id) { return typeof id === 'string' && parts.getPart(id); })
      : [];
    if (!ids.length) return s;
    const read = readDefences(ids, s);
    const next = Object.assign({}, s, { treated: ids.slice(0, 60) });
    next.history = s.history.concat([
      read.defences.length
        ? 'You ran the new strain into every tank. ' + Math.round(read.protection * 100) + ' per cent held.'
        : 'You ran a strain with no defence in it into every tank.',
    ]).slice(-12);
    return next;
  }

  /*
   * Take another plate and write a new page. A real CRISPR array keeps acquiring: a
   * strain that survives an escape mutant picks up a fresh spacer from the same phage
   * and the old page goes back to work (primed acquisition, Datsenko et al. 2012, Nat
   * Commun 3:945). Here that un-blinds the stretch the phage mutated first.
   */
  function reacquire(state) {
    const s = sanitise(state);
    if (!s.active || !s.sampled || !s.escaped.length) return s;
    const gone = s.escaped[0];
    const next = Object.assign({}, s, { escaped: s.escaped.slice(1) });
    next.history = s.history
      .concat(['You wrote a new page for ' + spacerById(gone).plain + '. It reads again.'])
      .slice(-12);
    return next;
  }

  /* The guides the plate gives you: one page per stretch, blind ones included. */
  function spacersFound(state) {
    const s = sanitise(state);
    return s.sampled ? SPACER_PARTS.slice() : [];
  }

  /* How bad it is, in words, for a label. */
  function severity(state) {
    const t = sanitise(state).titre;
    if (t <= 0) return { id: 'clean', plain: 'Clean' };
    if (t < 0.12) return { id: 'traces', plain: 'Traces' };
    if (t < 0.3) return { id: 'rising', plain: 'Rising' };
    if (t < 0.6) return { id: 'bad', plain: 'Bad' };
    return { id: 'everywhere', plain: 'Everywhere' };
  }

  /* What the phage is, as the bench knows it tonight. */
  function describe(state) {
    const s = sanitise(state);
    return {
      name: NAME, plainName: PLAIN_NAME,
      active: s.active, titre: s.titre, severity: severity(s),
      perCell: Math.round(unpressed(s.titre)),
      receptor: s.receptor,
      blind: s.escaped.map(function (id) { return spacerById(id).plain; }),
      acr: s.acr, methyl: s.methyl, dmd: s.dmd,
      sampled: s.sampled, night: s.night, held: s.held, treated: s.treated.slice(),
      moves: [].concat(
        s.receptor !== 'LamB' ? [MOVES['host-range']] : [],
        s.escaped.length ? [MOVES.escape] : [],
        s.acr ? [MOVES.acr] : [],
        s.methyl ? [MOVES.methyl] : [],
        s.dmd ? [MOVES.dmd] : []
      ),
    };
  }

  /* What holding it off is worth. Longer and worse earns more. */
  function prize(state) {
    const s = sanitise(state);
    const nights = Math.max(1, s.night);
    return {
      coins: 60 + Math.round(40 * s.worst) + 10 * Math.min(nights, 6),
      xp: 40 + 8 * Math.min(nights, 8),
      title: 'Held the line',
    };
  }

  return {
    STORAGE_KEY, NAME, PLAIN_NAME, RECEPTORS, SPACERS, KIT_PARTS, SPACER_PARTS, DEFENCES, MOVES, C,
    empty, sanitise, conditions, describe, severity, prize,
    readDefences, protectionOf, settle,
    start, night, sample, treat, reacquire, spacersFound,
    pressed, unpressed, defenceById, spacerById,
  };
});
