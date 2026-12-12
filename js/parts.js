/*
 * Splice: the parts library. Plain data, no logic, no DOM.
 *
 * Loaded two ways, with no build step:
 *   browser  as a classic script, registering on the shared Splice namespace
 *   Node     through require(), for the tests
 *
 * To add a part, add one object to PARTS. See README.md, "Adding a part".
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.parts = api;
  }
})(function () {
  'use strict';

  /* Kinetic constants. Arbitrary units (AU) throughout. */
  const CONSTANTS = Object.freeze({
    kdm: 0.23, //      per minute, mRNA degradation
    kdp: 0.0231, //    per minute, protein loss by dilution at a 30 minute doubling time
    ktl: 5.0, //       protein per mRNA per minute at an RBS strength of 1.0
    dt: 0.2, //        minutes, the fixed RK4 step
    tEnd: 240, //      minutes simulated
    onAbove: 300, //   AU, a protein reads as ON above this
    offBelow: 100, //  AU, a protein reads as OFF below this
    burdenLimit: 2.0, // sum over genes of pmax times RBS strength
    inducerHill: 2, // the exponent on I/Ki in the free repressor calculation
    leakyAbove: 0.05, // readthrough past which a stopper is worth warning about
    /*
     * What a gene can do besides glow. A signal is a small molecule a gene's protein
     * makes and the cell leaks out, so a promoter that listens for it can be switched
     * on by the cell next door; it is lost at the same rate a protein is diluted by.
     */
    kdSignal: 0.0231, // per minute, signal lost as the colony grows
    swimFull: 500, //   AU of motor protein at which the cell swims flat out
    pigmentFull: 500, // AU of pigment at which the colony is fully stained
    lethal: 250, //     AU of toxin, over any antidote, at which the cell dies
  });

  /*
   * The chassis. Its genome supplies some regulators at a fixed level.
   * TetR is deliberately absent, so pTet sits fully on until the user makes TetR.
   */
  const HOST = Object.freeze({
    name: 'E. coli, standard lab strain',
    plainName: 'The cell you build in',
    regulators: Object.freeze({ LacI: 1.0, TetR: 0.0, cI: 0.0 }),
    hasAraC: true,
    /* The lab notes are the precise ones; the plain notes say the same in plainer words. */
    notes: Object.freeze([
      'Makes the LacI blocker at 1.0 AU, so an IPTG switch starts shut.',
      'Makes AraC, so a sugar switch works with no extra parts.',
      'Makes no TetR at all, so an aTc switch starts wide open.',
      'Makes no cI either, so a lambda switch starts wide open too.',
    ]),
    plainNotes: Object.freeze([
      'It already makes the blocker for the IPTG switch, so that switch starts off.',
      'It is ready for the sugar switch, so that one needs no extra blocker.',
      'It makes no blocker for the aTc switch, so that one starts on.',
      'It makes no blocker for the lambda switch either, so that one starts on as well.',
    ]),
  });

  /*
   * Chemicals. A derepressor pulls a named blocker off its promoter and carries Ki.
   * Arabinose acts as a signal that switches a promoter on, so its Ks lives on pBAD.
   */
  const INDUCERS = Object.freeze({
    IPTG: Object.freeze({
      id: 'IPTG', plain: 'IPTG', lab: 'IPTG', unit: 'mM', kind: 'derepressor',
      blocker: 'LacI', Ki: 0.10, onValue: 1.0, max: 2.0, step: 0.05,
      desc: 'Pulls the LacI blocker off an IPTG switch.', unlockedIn: 2, shown: true,
    }),
    aTc: Object.freeze({
      id: 'aTc', plain: 'aTc', lab: 'aTc', unit: 'ug/mL', kind: 'derepressor',
      blocker: 'TetR', Ki: 0.05, onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'Pulls the TetR blocker off an aTc switch.', unlockedIn: 5, shown: true,
    }),
    arabinose: Object.freeze({
      id: 'arabinose', plain: 'Sugar', lab: 'arabinose', unit: '% w/v', kind: 'activator',
      onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'Switches a sugar promoter on, working through AraC.', unlockedIn: 4, shown: true,
    }),
  });

  /*
   * Each part carries a plain name and a lab name, and the interface decides which one
   * renders large. Types: promoter, rbs, cds, terminator.
   *
   *   promoter    pmax, plus a regulation block
   *   rbs         strength, relative to B0034
   *   cds         protein species the simulation tracks, and a colour token
   *   tag         halfLife in minutes for the protein of the gene it follows
   *   terminator  readthrough, the fraction of polymerases that carry on past it
   *               and transcribe whatever stretch comes next
   *
   * unlockedIn names the lesson that grants the part. shown false keeps a part in the
   * model but out of the interface for this pass. collectable true marks a part that
   * comes from the parts album rather than from a lesson.
   */
  const PARTS = Object.freeze([
    {
      id: 'J23119', type: 'promoter', plain: 'Always-on, strong', lab: 'J23119',
      desc: 'Reads the DNA after it all the time, at full speed.',
      pmax: 1.00, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    {
      id: 'J23106', type: 'promoter', plain: 'Always-on, medium', lab: 'J23106',
      desc: 'Reads the DNA after it all the time, at about half speed.',
      pmax: 0.40, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    {
      id: 'J23117', type: 'promoter', plain: 'Always-on, weak', lab: 'J23117',
      desc: 'Reads the DNA after it all the time, but only now and then.',
      pmax: 0.06, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    {
      id: 'pLac', type: 'promoter', plain: 'Switch, needs IPTG', lab: 'pLac',
      desc: 'Held shut by the LacI blocker until IPTG pulls the blocker away.',
      pmax: 1.00, regulation: { kind: 'repressed', blocker: 'LacI', K: 0.15, n: 2 },
      unlockedIn: 2, shown: true,
    },
    {
      id: 'pTet', type: 'promoter', plain: 'Switch, needs aTc', lab: 'pTet',
      desc: 'Held shut by the TetR blocker until aTc pulls the blocker away.',
      pmax: 1.20, regulation: { kind: 'repressed', blocker: 'TetR', K: 0.10, n: 2 },
      unlockedIn: 5, shown: true,
    },
    {
      id: 'pBAD', type: 'promoter', plain: 'Switch, needs sugar', lab: 'pBAD',
      desc: 'Stays shut until you add sugar, which switches it on.',
      pmax: 0.90, regulation: { kind: 'activated', inducer: 'arabinose', Ks: 0.20, n: 2 },
      unlockedIn: 4, shown: true,
    },

    {
      id: 'B0034', type: 'rbs', plain: 'Start here, strong', lab: 'B0034',
      desc: 'A landing pad that pulls in ribosomes very well.',
      strength: 1.00, unlockedIn: 1, shown: true,
    },
    {
      id: 'B0032', type: 'rbs', plain: 'Start here, medium', lab: 'B0032',
      desc: 'A landing pad that pulls in some ribosomes.',
      strength: 0.30, unlockedIn: 2, shown: true,
    },
    {
      id: 'B0031', type: 'rbs', plain: 'Start here, weak', lab: 'B0031',
      desc: 'A landing pad that ribosomes find only rarely.',
      strength: 0.07, unlockedIn: 1, shown: true,
    },

    {
      id: 'GFP', type: 'cds', plain: 'Green glow', lab: 'GFP',
      desc: 'The recipe for a protein that glows green.',
      protein: 'GFP', colour: 'green', reporter: true,
      unlockedIn: 1, shown: true,
    },
    {
      id: 'RFP', type: 'cds', plain: 'Red glow', lab: 'RFP',
      desc: 'The recipe for a protein that glows red.',
      protein: 'RFP', colour: 'red', reporter: true,
      unlockedIn: 3, shown: true,
    },
    {
      id: 'LacI', type: 'cds', plain: 'Blocker: IPTG switch', lab: 'LacI',
      desc: 'The recipe for a blocker that shuts IPTG switches.',
      protein: 'LacI', colour: 'blocker', reporter: false, blocks: 'LacI',
      unlockedIn: 2, shown: true,
    },
    {
      id: 'TetR', type: 'cds', plain: 'Blocker: aTc switch', lab: 'TetR',
      desc: 'The recipe for a blocker that shuts aTc switches.',
      protein: 'TetR', colour: 'blocker', reporter: false, blocks: 'TetR',
      unlockedIn: 5, shown: true,
    },

    /*
     * Genes that do something other than glow. A reporter is a reading off the
     * circuit; these are the circuit doing a job. Each carries an `effect`, which is
     * what the engine reads to work out what the cell does by the end of a run.
     *
     *   motility  a motor protein, so the cell swims rather than drifts
     *   pigment   a colour the colony is stained with, visible without a lamp
     *   signal    a small molecule the cell leaks out, which pLux listens for
     *   toxin     a protein that kills the cell above the lethal level
     *   antidote  a protein that holds a named toxin off
     */
    {
      id: 'motA', type: 'cds', plain: 'Swim harder', lab: 'motA',
      desc: 'The recipe for the motor that drives the cell\u2019s tail.',
      protein: 'MotA', colour: 'motor', reporter: false,
      effect: { kind: 'motility', full: 500 },
      unlockedIn: 16, shown: true,
    },
    {
      id: 'amilCP', type: 'cds', plain: 'Blue stain', lab: 'amilCP',
      desc: 'The recipe for a blue pigment. It needs no lamp: the colony simply goes blue.',
      protein: 'AmilCP', colour: 'pigment', reporter: false,
      effect: { kind: 'pigment', colour: 'blue', full: 500 },
      unlockedIn: 16, shown: true,
    },
    {
      id: 'luxI', type: 'cds', plain: 'Call out', lab: 'luxI',
      desc: 'The recipe for a protein that makes a signal the cell leaks out to its neighbours.',
      protein: 'LuxI', colour: 'signal', reporter: false,
      effect: { kind: 'signal', signal: 'AHL', rate: 0.02 },
      unlockedIn: 17, shown: true,
    },
    {
      id: 'ccdB', type: 'cds', plain: 'Self-destruct', lab: 'ccdB',
      desc: 'The recipe for a poison the cell makes for itself. Enough of it kills the cell.',
      protein: 'CcdB', colour: 'toxin', reporter: false,
      effect: { kind: 'toxin', lethal: 250 },
      unlockedIn: 18, shown: true,
    },
    {
      id: 'ccdA', type: 'cds', plain: 'Antidote', lab: 'ccdA',
      desc: 'The recipe for the antidote to the self-destruct poison. It holds the poison off.',
      protein: 'CcdA', colour: 'antidote', reporter: false,
      effect: { kind: 'antidote', against: 'CcdB' },
      unlockedIn: 18, shown: true,
    },
    {
      id: 'pLux', type: 'promoter', plain: 'Switch, needs the call', lab: 'pLux',
      desc: 'Shut until the signal builds up around the cell, then it opens.',
      pmax: 1.00, regulation: { kind: 'activated', inducer: 'AHL', Ks: 300, n: 2 },
      unlockedIn: 17, shown: true,
    },

    {
      id: 'B0015', type: 'terminator', plain: 'Stop here, strong', lab: 'B0015',
      desc: 'Stops the reading. Almost nothing gets past it.',
      readthrough: 0.02, unlockedIn: 1, shown: true,
    },
    {
      id: 'B0010', type: 'terminator', plain: 'Stop here, weak', lab: 'B0010',
      desc: 'Stops most of the reading, but about one reading in seven gets past.',
      readthrough: 0.15, unlockedIn: 5, shown: true,
    },

    /*
     * Degradation tags. A tag goes straight after a gene and sets how fast that
     * protein is destroyed, as a half life in minutes. Without one a protein is only
     * thinned out as the cell grows, which is a half life of 30 minutes, so even the
     * weak tag is a large change. The ordering is the real one: LVA is destroyed
     * fastest, then AAV, then ASV. The numbers are game-scaled; see README.
     */
    {
      id: 'LVA', type: 'tag', plain: 'Spoils fast', lab: 'ssrA-LVA',
      desc: 'Marks the protein for destruction. Half of it is gone in two minutes.',
      halfLife: 2, unlockedIn: 11, shown: true,
    },
    {
      id: 'AAV', type: 'tag', plain: 'Spoils medium', lab: 'ssrA-AAV',
      desc: 'Marks the protein for destruction. Half of it is gone in six minutes.',
      halfLife: 6, unlockedIn: 11, shown: true,
    },
    {
      id: 'ASV', type: 'tag', plain: 'Spoils slowly', lab: 'ssrA-ASV',
      desc: 'Marks the protein for destruction. Half of it is gone in fifteen minutes.',
      halfLife: 15, unlockedIn: 11, shown: true,
    },

    /*
     * The third blocker and its switch. Two blockers can hold each other down; three
     * in a ring chase each other round, which is what makes a blinker possible.
     */
    {
      id: 'cI', type: 'cds', plain: 'Blocker: lambda switch', lab: 'cI',
      desc: 'The recipe for a blocker that shuts lambda switches.',
      protein: 'cI', colour: 'blocker', reporter: false, blocks: 'cI',
      unlockedIn: 13, shown: true,
    },
    {
      id: 'pLam', type: 'promoter', plain: 'Switch, shut by lambda blocker', lab: 'pLam',
      desc: 'Wide open until the lambda blocker shuts it. No chemical opens it again.',
      pmax: 1.10, regulation: { kind: 'repressed', blocker: 'cI', K: 0.10, n: 2 },
      unlockedIn: 13, shown: true,
    },

    /*
     * Collectable parts. No lesson grants these: each one drops into the parts album
     * from a three-star clear or from surviving every chaos event, and from then on it
     * sits in the palette like any other part. collectable true marks them, unlockedIn
     * null says no lesson owns them, and rarity is flavour for the album.
     */
    {
      id: 'YFP', type: 'cds', plain: 'Yellow glow', lab: 'YFP',
      desc: 'The recipe for a protein that glows yellow.',
      protein: 'YFP', colour: 'yellow', reporter: true,
      unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'CFP', type: 'cds', plain: 'Cyan glow', lab: 'CFP',
      desc: 'The recipe for a protein that glows cyan.',
      protein: 'CFP', colour: 'cyan', reporter: true,
      unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'J23104', type: 'promoter', plain: 'Always-on, fairly strong', lab: 'J23104',
      desc: 'Reads the DNA after it all the time, at about three quarters speed.',
      pmax: 0.72, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'J23105', type: 'promoter', plain: 'Always-on, gentle', lab: 'J23105',
      desc: 'Reads the DNA after it all the time, at about a quarter speed.',
      pmax: 0.24, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'B0030', type: 'rbs', plain: 'Start here, fairly strong', lab: 'B0030',
      desc: 'A landing pad that pulls in ribosomes fairly well.',
      strength: 0.60, unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'B0012', type: 'terminator', plain: 'Stop here, compact', lab: 'B0012',
      desc: 'A short stopper that halts nearly all of the reading.',
      readthrough: 0.05, unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
  ]);

  /* Type order, used for the palette and for the Fix order button. */
  const TYPE_ORDER = Object.freeze(['promoter', 'rbs', 'cds', 'tag', 'terminator']);

  const TYPE_LABELS = Object.freeze({
    promoter: { plain: 'Starters', lab: 'Promoters' },
    rbs: { plain: 'Start here', lab: 'Ribosome entry sites' },
    cds: { plain: 'Recipes', lab: 'Coding sequences' },
    tag: { plain: 'Spoil quickly', lab: 'Degradation tags' },
    terminator: { plain: 'Stoppers', lab: 'Terminators' },
  });

  const byId = Object.freeze(
    PARTS.reduce(function (acc, p) {
      acc[p.id] = p;
      return acc;
    }, Object.create(null))
  );

  function getPart(id) {
    return byId[id] || null;
  }

  return { CONSTANTS, HOST, INDUCERS, PARTS, TYPE_ORDER, TYPE_LABELS, getPart };
});
