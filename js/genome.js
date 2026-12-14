/*
 * Splice: the minimal genome. Plain data and pure functions, no DOM, no dependencies.
 *
 * Everything else in the game adds genes to a cell. This takes them away.
 *
 * The cell you work in carries about nine hundred genes it inherited, and nobody chose
 * any of them. The question this screen asks is the one J. Craig Venter's institute
 * asked of Mycoplasma: which of them does a cell actually need? They answered it by
 * building the genome from chemicals and leaving bits out, and what they got was
 * JCVI-syn3.0: 531 kilobases, 473 genes, the smallest genome of any organism that can
 * grow on its own, and 149 of those genes with no known function at all.
 *
 *   Gibson DG et al. (2010) Science 329:52-56      the first synthetic cell, syn1.0
 *   Hutchison CA 3rd et al. (2016) Science 351:aad6253   syn3.0, the minimal cell
 *   Pelletier JF et al. (2021) Cell 184:2430-2440  seven genes put back so it divides
 *   Posfai G et al. (2006) Science 312:1044-1046   a trimmed E. coli that grew better
 *   Glass JI et al. (2006) PNAS 103:425-430        essential genes of M. genitalium
 *
 * The three lessons that work took, all of them playable:
 *
 *   1. You cannot read essentiality off a sequence. Their first design, drawn up from
 *      what the literature said, did not live. They had to go and measure it, with
 *      transposons, one gene at a time. So here a cluster's class is hidden until you
 *      screen it, and screening costs you part of a day.
 *   2. There is a middle class. A quasi-essential gene is not needed to live, only to
 *      live at a decent speed. Cut enough of them and the cell is alive and useless.
 *   3. Nobody knows what everything does. Five clusters here are unknown function, as
 *      about a third of syn3.0's genes are. One of them turns out to be essential, and
 *      one of them is why the cell divides into neat halves instead of filaments and
 *      blobs. Sequence told the real team nothing about either.
 *
 * The pay-off is space. Genes you have removed are kilobases the cell is no longer
 * copying, so a trimmed strain carries more of your own circuit before the load tells.
 * `allowanceOf` is how much, against engine CONSTANTS.burdenLimit.
 *
 * Nothing here knows about the screen, the world or storage; js/genome-ui.js does all
 * of that. Randomness arrives as an argument, so a test can hand over a loaded die.
 *
 * Store: splice.genome.v1 = {
 *   v: 1,
 *   cut: [clusterId],            what is out of the design right now
 *   known: [clusterId],          what a transposon screen has told you
 *   builds: number,              transplants attempted
 *   best: { kb, genes, doubling } | null,   smallest design that lived and divided
 *   divided: boolean,            the first clean division has been seen
 *   seen: [outcomeId],           which outcome scenes have played
 * }
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.genome = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.genome.v1';
  const ACTION = 'screen';      // what a transposon screen costs, in js/days.js COSTS

  /* The cell you start from: JCVI-syn1.0, the 2010 synthetic Mycoplasma mycoides. */
  const START = Object.freeze({ kb: 1079, genes: 901, doubling: 60 });

  /* What the real minimal cell came out at, for the player to measure against. */
  const SYN3 = Object.freeze({ kb: 531, genes: 473, doubling: 180 });

  /*
   * The genome, in clusters. A cluster is a job, not a gene: the real work classified
   * genes one at a time, and nine hundred rows is a spreadsheet, not a game.
   *
   *   class     'essential'  the cell dies without it
   *             'quasi'      it lives, but slowly: growth is what you are spending
   *             'spare'      no cost to growth; some cost to what it can survive
   *   keeps     conditions this cluster lets the cell survive (robustness)
   *   divides   true if the cell needs it to pinch cleanly in two
   *   helps     cutting it speeds growth up rather than down (junk the cell was copying)
   *   unknown   nobody knows what these genes do; class hidden until screened
   *   real      the gene names or the finding behind it
   */
  const CLUSTERS = Object.freeze([
    Object.freeze({
      id: 'ribosome', name: 'The ribosome', group: 'Reading genes',
      genes: 85, kb: 95, class: 'essential',
      real: 'rpsA-rpmJ and the rRNA operons',
      note: 'The machine that reads every other gene. Half of what is left in syn3.0 is this.',
      cutNote: 'Nothing is translated. The cell cannot make a single protein, including its own.',
    }),
    Object.freeze({
      id: 'trna', name: 'Transfer RNAs', group: 'Reading genes',
      genes: 46, kb: 14, class: 'essential',
      real: '29 tRNAs plus the aminoacyl-tRNA synthetases',
      note: 'One adaptor per amino acid, and the enzyme that charges it. No shortcuts here.',
      cutNote: 'The code has no adaptors left. Translation stops at the first codon.',
    }),
    Object.freeze({
      id: 'rnap', name: 'RNA polymerase', group: 'Reading genes',
      genes: 8, kb: 18, class: 'essential',
      real: 'rpoA, rpoB, rpoC, rpoE and sigma factor',
      note: 'Your promoters are instructions to this enzyme. Remove it and they say nothing.',
      cutNote: 'No transcription at all. Every promoter in your circuit is now decoration.',
    }),
    Object.freeze({
      id: 'replication', name: 'Copying DNA', group: 'Keeping the genome',
      genes: 34, kb: 46, class: 'essential',
      real: 'dnaA, polC, dnaE, gyrA, gyrB, ssb, ligA',
      note: 'The genome has to be copied before the cell splits, or one daughter gets nothing.',
      cutNote: 'The chromosome is never copied. One division empties the second cell.',
    }),
    Object.freeze({
      id: 'glycolysis', name: 'Glycolysis', group: 'Making energy',
      genes: 26, kb: 30, class: 'essential',
      real: 'the ten-step pathway, pgi to pyk',
      note: 'Sugar to ATP in ten steps. It is the whole power station in a cell this small.',
      cutNote: 'No ATP is made. Everything that needs energy, which is everything, stops.',
    }),
    Object.freeze({
      id: 'membrane', name: 'Building membrane', group: 'Holding together',
      genes: 40, kb: 50, class: 'essential',
      real: 'the fatty acid and phospholipid genes, plus lipoprotein processing',
      note: 'A growing cell has to make more bag as it makes more inside. No bag, no cell.',
      cutNote: 'The membrane cannot grow with the cell. It swells and bursts.',
    }),
    Object.freeze({
      id: 'export', name: 'Getting proteins out', group: 'Holding together',
      genes: 16, kb: 20, class: 'essential',
      real: 'secA, secY, secE, ftsH, signal peptidase',
      note: 'Anything that works in or outside the membrane is pushed through this door.',
      cutNote: 'Proteins meant for the membrane pile up inside and jam the cell.',
    }),
    Object.freeze({
      id: 'uptake', name: 'Taking sugar in', group: 'Making energy',
      genes: 11, kb: 14, class: 'essential',
      real: 'the glucose PTS, ptsG and ptsH',
      note: 'Glucose does not wander in. This pump drags it over the membrane and tags it.',
      cutNote: 'The cell is sitting in sugar it cannot reach, and starves in a full flask.',
    }),
    Object.freeze({
      id: 'unknown-a', name: 'Unknown function I', group: 'Nobody knows',
      genes: 42, kb: 52, class: 'essential', unknown: true,
      real: '149 of syn3.0’s 473 genes have no known function; some are essential',
      note: 'Conserved everywhere, deleted nowhere. Which tells you it matters and not why.',
      cutNote: 'The cell dies, and no one can say from what. This is the honest part.',
    }),
    Object.freeze({
      id: 'division', name: 'Pinching in two', group: 'Dividing',
      genes: 9, kb: 11, class: 'quasi', divides: true,
      real: 'ftsZ and the genes Pelletier et al. 2021 put back',
      note: 'A ring of protein closes round the middle like a purse string, and two cells leave.',
      cutNote: 'It grows and copies itself but never cuts: long filaments and sacs of cells.',
    }),
    Object.freeze({
      id: 'unknown-b', name: 'Unknown function II', group: 'Nobody knows',
      genes: 7, kb: 10, class: 'quasi', divides: true, unknown: true,
      real: 'two of the seven division genes in Pelletier 2021 were unannotated',
      note: 'Nothing in the sequence says what these do. Nothing at all.',
      cutNote: 'The cell is alive, and the shape has gone wrong. Nobody saw that coming.',
    }),
    Object.freeze({
      id: 'chaperones', name: 'Folding proteins', group: 'Housekeeping',
      genes: 14, kb: 18, class: 'quasi', keeps: Object.freeze(['heat']),
      real: 'dnaK, dnaJ, groEL, groES, clpB',
      note: 'New proteins come off the ribosome limp. These fold them and unstick the mess.',
      cutNote: 'Growth halves and a warm day is fatal. Your proteins fold on their own, badly.',
    }),
    Object.freeze({
      id: 'nucleotides', name: 'Making nucleotides', group: 'Housekeeping',
      genes: 34, kb: 42, class: 'quasi',
      real: 'the salvage pathways; syn3.0 keeps these and scavenges the rest',
      note: 'The letters DNA is written in. Buy them from the medium or make them yourself.',
      cutNote: 'It can only grow where the medium hands it ready-made bases. Slowly.',
    }),
    Object.freeze({
      id: 'cofactors', name: 'Cofactor salvage', group: 'Housekeeping',
      genes: 26, kb: 32, class: 'quasi',
      real: 'folate, thiamine, lipoate and NAD salvage',
      note: 'Enzymes need gadgets. These fetch them out of the broth and bolt them on.',
      cutNote: 'Enzymes go to work without their tools. Everything runs at half speed.',
    }),
    Object.freeze({
      id: 'trna-mod', name: 'Dressing the tRNAs', group: 'Reading genes',
      genes: 18, kb: 22, class: 'quasi',
      real: 'tRNA methyltransferases and pseudouridine synthases',
      note: 'Chemical trim on the adaptors. Cut it and the ribosome misreads just often enough.',
      cutNote: 'Translation goes sloppy. The cell survives its own typos, but not quickly.',
    }),
    Object.freeze({
      id: 'unknown-c', name: 'Unknown function III', group: 'Nobody knows',
      genes: 57, kb: 57, class: 'quasi', unknown: true,
      real: 'syn3.0’s quasi-essential unknowns, needed for decent growth',
      note: 'Unannotated. Deleting them does something, and the something is slowness.',
      cutNote: 'Still alive, noticeably slower, and still nobody can say what was lost.',
    }),
    Object.freeze({
      id: 'repair', name: 'Repairing DNA', group: 'Keeping the genome',
      genes: 28, kb: 34, class: 'spare', keeps: Object.freeze(['uv']),
      real: 'uvrA, uvrB, recA, mutS; syn3.0 kept very little repair',
      note: 'Proofreads damage. A cell in a warm flask with the lid on hardly needs it.',
      cutNote: 'Fine in the incubator. Put it under a lamp and the genome comes apart.',
    }),
    Object.freeze({
      id: 'defence', name: 'Fighting off phage', group: 'Defence',
      genes: 20, kb: 26, class: 'spare', keeps: Object.freeze(['phage']),
      real: 'restriction-modification systems, removed from syn1.0 onwards',
      note: 'Cuts up foreign DNA. Including, awkwardly, the plasmid you are trying to put in.',
      cutNote: 'Transformation gets easier and a phage in the water wipes the flask out.',
    }),
    Object.freeze({
      id: 'transport', name: 'Spare transporters', group: 'Making energy',
      genes: 58, kb: 66, class: 'spare', keeps: Object.freeze(['poor']),
      real: 'ABC transporters for amino acids, peptides and ions',
      note: 'Doors for things that are not glucose. Rich broth makes most of them pointless.',
      cutNote: 'Thrives in rich medium, starves in a thin one. It can no longer forage.',
    }),
    Object.freeze({
      id: 'sugars', name: 'Other sugars', group: 'Making energy',
      genes: 48, kb: 58, class: 'spare', keeps: Object.freeze(['poor']),
      real: 'fructose, mannose and glycerol catabolism',
      note: 'Pathways for sugars your flask does not contain. Kept out of habit, not need.',
      cutNote: 'Glucose or nothing from now on. Which is all the flask ever had anyway.',
    }),
    Object.freeze({
      id: 'surface', name: 'Surface coat', group: 'Holding together',
      genes: 40, kb: 48, class: 'spare', keeps: Object.freeze(['dry']),
      real: 'lipoglycan and surface lipoprotein genes',
      note: 'The sugary fuzz on the outside. It matters to an immune system, not to a flask.',
      cutNote: 'Naked and perfectly happy, until it has to survive drying out.',
    }),
    Object.freeze({
      id: 'unknown-d', name: 'Unknown function IV', group: 'Nobody knows',
      genes: 52, kb: 58, class: 'spare', unknown: true,
      real: 'unannotated genes that came out of syn3.0 with no effect seen',
      note: 'No annotation, no phenotype, no explanation. Thirty-six kilobases of shrug.',
      cutNote: 'Gone, and nothing changed. The commonest result, and the least satisfying.',
    }),
    Object.freeze({
      id: 'mobile', name: 'Jumping genes', group: 'Junk',
      genes: 60, kb: 78, class: 'spare', helps: true,
      real: 'IS elements; removing them gave E. coli MDS42 a better growth rate',
      note: 'Copies of themselves, pasted through the genome. Passengers at best.',
      cutNote: 'Steadier. The genome stops rearranging itself behind your back.',
    }),
    Object.freeze({
      id: 'prophage', name: 'An old infection', group: 'Junk',
      genes: 68, kb: 98, class: 'spare', helps: true,
      real: 'cryptic prophage, the remains of a virus that never left',
      note: 'A virus moved in, broke, and stayed. Sixty kilobases of somebody else’s genome.',
      cutNote: 'Sixty-eight genes of somebody else gone. The easiest cut in the design.',
    }),
    Object.freeze({
      id: 'unknown-e', name: 'Unknown function V', group: 'Nobody knows',
      genes: 54, kb: 82, class: 'spare', unknown: true, helps: true,
      real: 'the unknowns that turned out to be dispensable after all',
      note: 'Unannotated, conserved in nothing, and present for reasons lost to history.',
      cutNote: 'Out it goes, and nothing breaks. Fifty-four genes, no complaints.',
    }),
  ]);

  const BY_ID = Object.freeze(CLUSTERS.reduce(function (out, c) { out[c.id] = c; return out; }, Object.create(null)));

  /* The conditions a strain is tested in, past the warm flask it was designed for. */
  const CONDITIONS = Object.freeze([
    Object.freeze({ id: 'heat', name: 'A warm afternoon' }),
    Object.freeze({ id: 'uv', name: 'Under the lamp' }),
    Object.freeze({ id: 'phage', name: 'Phage in the water' }),
    Object.freeze({ id: 'poor', name: 'Thin medium' }),
    Object.freeze({ id: 'dry', name: 'Dried on glass' }),
  ]);

  /* ------------------------------------------------------------ the record */

  function list(value) {
    return Array.isArray(value) ? value.filter(function (id) { return typeof id === 'string' && BY_ID[id]; }) : [];
  }

  function sanitise(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const cut = [];
    for (const id of list(r.cut)) if (cut.indexOf(id) < 0) cut.push(id);
    const known = [];
    for (const id of list(r.known)) if (known.indexOf(id) < 0) known.push(id);
    const seen = Array.isArray(r.seen) ? r.seen.filter(function (s) { return typeof s === 'string'; }) : [];
    let best = null;
    if (r.best && typeof r.best === 'object' && Number.isFinite(r.best.kb)) {
      best = {
        kb: Math.max(0, Math.round(r.best.kb)),
        genes: Math.max(0, Math.round(Number(r.best.genes) || 0)),
        doubling: Math.max(1, Math.round(Number(r.best.doubling) || 0)),
      };
    }
    return {
      v: 1,
      cut: cut,
      known: known,
      builds: Math.max(0, Math.round(Number(r.builds) || 0)),
      best: best,
      divided: r.divided === true,
      seen: seen.slice(0, 40),
    };
  }

  function clusterById(id) { return BY_ID[id] || null; }

  /* What the player has been told about a cluster. An unknown one says so until screened. */
  function classOf(record, id) {
    const c = BY_ID[id];
    if (!c) return null;
    if (!c.unknown) return c.class;
    return sanitise(record).known.indexOf(id) >= 0 ? c.class : 'unscreened';
  }

  function isCut(record, id) { return sanitise(record).cut.indexOf(id) >= 0; }

  /* ------------------------------------------------------------- the tools */

  /*
   * A transposon screen: shoot transposons into the cluster and see which insertions
   * live. This is how the real classes were measured, and it is why design one failed
   * without it. Only the unknown clusters need it; the rest are in the literature.
   */
  function screen(record, id) {
    const r = sanitise(record);
    const c = BY_ID[id];
    if (!c) return { ok: false, reason: 'no-cluster', record: r };
    if (!c.unknown) return { ok: false, reason: 'already-known', record: r };
    if (r.known.indexOf(id) >= 0) return { ok: false, reason: 'already-screened', record: r };
    r.known = r.known.concat([id]);
    return { ok: true, record: r, cluster: c, result: c.class };
  }

  function cut(record, id) {
    const r = sanitise(record);
    if (!BY_ID[id]) return { ok: false, reason: 'no-cluster', record: r };
    if (r.cut.indexOf(id) >= 0) return { ok: false, reason: 'already-cut', record: r };
    r.cut = r.cut.concat([id]);
    return { ok: true, record: r };
  }

  function restore(record, id) {
    const r = sanitise(record);
    if (r.cut.indexOf(id) < 0) return { ok: false, reason: 'not-cut', record: r };
    r.cut = r.cut.filter(function (x) { return x !== id; });
    return { ok: true, record: r };
  }

  function restoreAll(record) {
    const r = sanitise(record);
    r.cut = [];
    return { ok: true, record: r };
  }

  /* --------------------------------------------------------- the design */

  function sizeOf(record) {
    const r = sanitise(record);
    let kb = START.kb;
    let genes = START.genes;
    for (const id of r.cut) { kb -= BY_ID[id].kb; genes -= BY_ID[id].genes; }
    return { kb: Math.max(0, kb), genes: Math.max(0, genes) };
  }

  /*
   * How much of your own circuit the strain will carry, against engine burdenLimit.
   * Space the cell is no longer copying is space it can spend on you: a quarter more
   * allowance at syn3.0's size, which is roughly what the freed capacity buys.
   */
  function allowanceOf(record, limit) {
    const base = Number.isFinite(limit) ? limit : 2.0;
    const freed = (START.kb - sizeOf(record).kb) / START.kb;
    return Math.round(base * (1 + 0.5 * freed) * 100) / 100;
  }

  /*
   * Build the design and put it in a cell. Pure: the same record always gives the same
   * outcome, because a transplant is not a dice roll, it is a consequence.
   */
  function build(record) {
    const r = sanitise(record);
    const size = sizeOf(r);
    const cutList = r.cut.map(function (id) { return BY_ID[id]; });

    const killed = cutList.filter(function (c) { return c.class === 'essential'; });
    const slowed = cutList.filter(function (c) { return c.class === 'quasi'; });
    const helped = cutList.filter(function (c) { return c.helps; });

    /*
     * Growth, in two honest terms. Every quasi-essential cut costs real speed, which is
     * what quasi-essential means. And a smaller genome is itself slower: syn3.0 doubles
     * in about three hours against syn1.0's one, having given up the spare pathways that
     * let a cell take a short cut. Cut only the junk and the clock hardly moves.
     */
    const freed = (START.kb - size.kb) / START.kb;
    let doubling = START.doubling * (1 + 1.4 * freed);
    for (let i = 0; i < slowed.length; i += 1) doubling *= 1.28;
    doubling = Math.round(doubling);

    /*
     * Stability. Jumping genes and the dead prophage rearrange the genome behind your
     * back, and a rearranged genome loses your circuit. Posfai's trimmed E. coli held
     * its plasmids better for exactly this reason, and that is the junk cuts' reward.
     */
    const stability = Math.min(100, 72 + 9 * helped.length);

    const shapeLost = cutList.some(function (c) { return c.divides; });
    const alive = killed.length === 0 && doubling <= 600;

    /* What it still survives. Everything keeps the warm flask it was designed for. */
    const keeps = CONDITIONS.filter(function (cond) {
      return !cutList.some(function (c) { return (c.keeps || []).indexOf(cond.id) >= 0; });
    }).map(function (cond) { return cond.id; });

    let shape = 'normal';
    if (!alive) shape = 'dead';
    else if (shapeLost) shape = 'blobs';

    let outcome = 'divides';
    if (killed.length) outcome = 'dead-essential';
    else if (!alive) outcome = 'dead-slow';
    else if (shapeLost) outcome = 'no-division';

    return {
      alive: alive,
      shape: shape,
      outcome: outcome,
      kb: size.kb,
      genes: size.genes,
      doubling: doubling,
      cut: r.cut.slice(),
      killedBy: killed.map(function (c) { return c.id; }),
      keeps: keeps,
      stability: stability,
      lost: CONDITIONS.filter(function (c) { return keeps.indexOf(c.id) < 0; }).map(function (c) { return c.id; }),
      allowance: allowanceOf(r, 2.0),
      /* Dividing cleanly at syn3.0's size or below is the thing the whole wing is for. */
      minimal: alive && !shapeLost && size.kb <= SYN3.kb,
    };
  }

  /* One line a player reads, inside the 12-word budget. */
  function headline(result) {
    if (!result) return '';
    if (result.outcome === 'dead-essential') return 'Nothing grew. One of those genes was holding the cell up.';
    if (result.outcome === 'dead-slow') return 'Alive in theory. Too slow to finish a single division.';
    if (result.outcome === 'no-division') return 'It grows. It never splits: filaments and blobs, like syn3.0.';
    if (result.minimal) return 'It divides. Smaller than any genome in nature.';
    return 'It divides, cleanly, every ' + result.doubling + ' minutes.';
  }

  /* File the result. Keeps the smallest design that lived and divided properly. */
  function record_(record, result) {
    const r = sanitise(record);
    r.builds += 1;
    if (result && result.alive && result.shape === 'normal') {
      const entry = { kb: result.kb, genes: result.genes, doubling: result.doubling };
      if (!r.best || entry.kb < r.best.kb) r.best = entry;
      r.divided = true;
    }
    return r;
  }

  /* Has this scene played before? Used so the first division only lands once. */
  function sawScene(record, id) { return sanitise(record).seen.indexOf(id) >= 0; }
  function seeScene(record, id) {
    const r = sanitise(record);
    if (r.seen.indexOf(id) < 0) r.seen = r.seen.concat([id]);
    return r;
  }

  /* What the screen says about the design as it stands, before a build. */
  function describe(record) {
    const r = sanitise(record);
    const size = sizeOf(r);
    const result = build(r);
    return {
      kb: size.kb,
      genes: size.genes,
      cut: r.cut.length,
      unscreened: CLUSTERS.filter(function (c) { return c.unknown && r.known.indexOf(c.id) < 0; }).length,
      against: SYN3,
      best: r.best,
      /* Risk the player can see without being told the answer: unscreened and already cut. */
      blind: r.cut.filter(function (id) { return BY_ID[id].unknown && r.known.indexOf(id) < 0; }).length,
      predicted: result,
    };
  }

  function groups() {
    const out = [];
    for (const c of CLUSTERS) if (out.indexOf(c.group) < 0) out.push(c.group);
    return out;
  }

  return {
    KEY: KEY,
    ACTION: ACTION,
    START: START,
    SYN3: SYN3,
    CLUSTERS: CLUSTERS,
    CONDITIONS: CONDITIONS,
    groups: groups,
    sanitise: sanitise,
    clusterById: clusterById,
    classOf: classOf,
    isCut: isCut,
    screen: screen,
    cut: cut,
    restore: restore,
    restoreAll: restoreAll,
    sizeOf: sizeOf,
    allowanceOf: allowanceOf,
    build: build,
    headline: headline,
    file: record_,
    sawScene: sawScene,
    seeScene: seeScene,
    describe: describe,
  };
});
