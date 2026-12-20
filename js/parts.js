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
    burdenLimit: 2.0, // sum over genes of pmax times RBS strength: a warning past here
    loadLimit: 3.0, //  and past here the ribosomes run out and everything slows down
    txLimit: 8.0, //    total reading rate the spare polymerases can keep up with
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
    scentFull: 500, //  AU of scent enzyme at which the flask smells of it plainly
    crisprK: 25, //     AU of guided dCas9 at which a promoter is half blocked
    guideGain: 20, //   guide RNA made per unit of promoter output per minute
    kdGuide: 0.05, //   per minute, guide RNA lost. Steadier than mRNA, short of a protein
    srnaGain: 20, //    small RNA made per unit of promoter output per minute
    kdSrna: 0.25, //    per minute, small RNA lost. Faster than a message: nothing protects it
    srnaK: 20, //       AU of small RNA at which a landing pad is half covered
    splitYield: 0.8, // how much whole protein two halves of a split one make, meeting
    kFlip: 0.05, //     per minute, how fast a recombinase cuts its stretch out at full tilt
    flipK: 60, //       AU of recombinase at which it cuts at half speed
    /*
     * How fast the cells are growing, which is what dilutes a protein away. kdp above
     * is the rate at 37 degrees. Growth follows the square-root law Ratkowsky and
     * colleagues fitted to bacterial cultures (J. Bacteriol. 149:1, 1982):
     *
     *   sqrt(mu) proportional to (T - Tmin) * (1 - e ^ (c * (T - Tmax)))
     *
     * which is a long slow climb from the lowest temperature the cells grow at, and a
     * short sharp fall to the highest. Scaled so 37 degrees is 1.
     */
    growthTmin: 5, //   degrees, below which the cells have stopped
    growthTmax: 47, //  degrees, above which they have stopped again
    growthFall: 0.6, // per degree, how sharply the top end falls away
    /*
     * What the ring itself costs. A high-copy plasmid is not free: the cell copies
     * all of that DNA every time it divides and keeps making the marker that stops
     * it being thrown away, and a culture carrying one grows measurably slower with
     * nothing expressed off it at all. Counted in the same units as the load, per
     * extra multiple of the usual copy number.
     */
    ringCost: 0.35,
    /*
     * The factory. An enzyme does not glow and does not block: it turns one molecule
     * into another, and a chain of them turns something the cell already has into
     * something it has never made. These are the numbers the chain runs on.
     *
     * A reaction goes at kcat times the share of the enzyme a cell holds, times how
     * full the enzyme's hands are (Michaelis and Menten, 1913): S / (Km + S). So the
     * enzyme sets the ceiling and the pool in front of it sets how close to the
     * ceiling the reaction runs.
     */
    /*
     * What the cell can afford. See js/physiology.js, which is where these are used
     * and where the two growth laws they belong to are written out.
     *
     * phiQ, phiMax and phiR0 cut the cell's protein up: housekeeping it cannot touch,
     * the most that can ever go to ribosomes plus your circuit, and the ribosomes
     * that sit idle at any growth rate. gammaFull is how fast a ribosome works flat
     * out and nuPoor/nuRich are how much a cell can get out of minimal salts and out
     * of rich broth. All six are Scott and Hwa's measured values (Science 330:1099,
     * 2010; Mol Syst Biol 10:747, 2014), in per-hour units.
     */
    phiQ: 0.45, //      the housekeeping share, untouchable
    phiMax: 0.55, //    ribosomes plus your circuit, at most
    phiR0: 0.07, //     ribosomes that sit idle however fast the cells grow
    gammaFull: 5.9, //  per hour, a ribosome's own pace
    nuPoor: 2.5, //     per hour, what minimal salts will support (the dial near 0.08)
    nuRich: 5.8, //     per hour, what rich broth will support
    /*
     * How the load the drawer already measures turns into a share of the cell.
     * Pinned so a circuit at the old hard limit (loadLimit) has taken about half the
     * room there was, and so a single bright reporter costs a cell a tenth of itself,
     * which is about what a strong GFP costs in practice (Ceroni, Algar, Stan &
     * Ellis, "Quantifying cellular capacity identifies gene expression designs with
     * reduced burden", Nat Methods 12:415, 2015).
     */
    lambdaStopped: 0.05, // per hour, under which the cells count as not dividing at all
    loadShare: 0.08, // share of the cell per unit of load
    shareTight: 0.45, // of the room: past here the cells are visibly slower
    shareSpent: 0.75, // of the room: past here there is nothing left to grow on
    /*
     * The flask. An inoculum out of an overnight culture starts poor in ribosomes
     * (phiRRested) and takes ribosomeLag minutes to build them back, which is what a
     * lag phase is. foodK is Monod's half-saturation as a share of the pour, and
     * flaskYield how much of a flask one pour of food will fill.
     */
    inoculum: 0.01, //    how full the flask starts, as a share of a full one
    phiRRested: 0.09, //  ribosome share in a stationary-phase cell
    ribosomeLag: 45, //   minutes, how long the ribosomes take to come back
    foodK: 0.12, //       Monod half-saturation, as a share of the food poured in
    flaskYield: 1.0, //   flasks of cells one pour of food will make
    flaskStep: 1.0, //    minutes, the step the flask is grown at
    phaseLog: 0.5, //     of best growth: over this the culture counts as growing
    phaseDone: 0.08, //   of best growth: under this it has stopped
    phaseWords: Object.freeze({
      lag: 'waiting',
      log: 'growing',
      slowing: 'running out',
      stationary: 'stopped',
    }),
    enzymeAt: 500, //   AU of enzyme at which a reaction runs at its full kcat
    batchStep: 0.5, //  minutes, the step the pathway is integrated at
    yieldFull: 300, //  AU of product made over a run that counts as a full batch
  });

  /* ------------------------------------------------------- the factory floor

   Every molecule a pathway passes through, in the order the chain meets it.

     supply      AU a minute the cell's own metabolism hands over, for free
     fedBy       a chemical on the dish dials that tops that supply up
     perUnit     AU a minute more, for each unit of that chemical poured in
     drain       AU a minute, per AU held, the cell's own uses take back again
     toxicAbove  AU at which the molecule starts poisoning the cell it is in
     product     the chain ends here: this is a thing worth having (or a waste)
     colour      what a dish of it looks like, for the pathway panel
     worth       coins a full batch of it fetches, which is why purity matters

   Nothing here names an enzyme. The chain is not written down anywhere: it is
   whatever the enzymes in the cell happen to join up, which is what makes a
   missing step show as a pile-up rather than as a refusal.
  */
  const METABOLITES = Object.freeze({
    trp: Object.freeze({
      id: 'trp', plain: 'Tryptophan', lab: 'L-tryptophan',
      supply: 0.9, fedBy: 'tryptophan', perUnit: 3.0, drain: 0.015,
      desc: 'An amino acid the cell makes anyway, and the thing both dye chains start from.',
    }),
    ipa: Object.freeze({
      id: 'ipa', plain: 'Imine', lab: 'IPA imine', toxicAbove: 150,
      desc: 'The first thing VioA makes, and a reactive one. Left to pile up it does the cell harm.',
    }),
    dimer: Object.freeze({
      id: 'dimer', plain: 'Joined pair', lab: 'IPA imine dimer',
      desc: 'Two imines coupled together. Unstable, and going nowhere without VioE.',
    }),
    pdv: Object.freeze({
      id: 'pdv', plain: 'Green core', lab: 'protodeoxyviolacein',
      desc: 'The fork in the road. VioD sends it towards violacein, VioC towards the deoxy dye, and left alone it turns green by itself.',
    }),
    pv: Object.freeze({
      id: 'pv', plain: 'Purple core', lab: 'protoviolacein',
      desc: 'One step short of violacein, and only VioC finishes it.',
    }),
    violacein: Object.freeze({
      id: 'violacein', plain: 'Violacein', lab: 'violacein', product: true,
      colour: 'purple', worth: 14,
      desc: 'The deep purple one, five enzymes deep. The dye the order asks for.',
    }),
    deoxyviolacein: Object.freeze({
      id: 'deoxyviolacein', plain: 'Deoxyviolacein', lab: 'deoxyviolacein', product: true,
      colour: 'violet', worth: 9,
      desc: 'Violacein without the hydroxyl: a blue-violet dye in its own right, and what you get when VioD is left out.',
    }),
    prodeoxy: Object.freeze({
      id: 'prodeoxy', plain: 'Green waste', lab: 'prodeoxyviolacein', product: true,
      colour: 'green', worth: 1,
      desc: 'What the green core turns into on its own if no enzyme gets to it first. Nobody buys it.',
    }),
    indole: Object.freeze({
      id: 'indole', plain: 'Indole', lab: 'indole', toxicAbove: 260,
      desc: 'Tryptophan with the tail taken off. The cell signals with a little of it and suffers under a lot.',
    }),
    indoxyl: Object.freeze({
      id: 'indoxyl', plain: 'Indoxyl', lab: 'indoxyl',
      desc: 'One oxygen from indigo, and it takes that step by itself in air.',
    }),
    indigo: Object.freeze({
      id: 'indigo', plain: 'Indigo', lab: 'indigo', product: true,
      colour: 'blue', worth: 10,
      desc: 'The blue of every pair of jeans, out of two enzymes and the air in the flask.',
    }),
    fpp: Object.freeze({
      id: 'fpp', plain: 'Farnesyl', lab: 'farnesyl diphosphate', supply: 1.4, drain: 0.03,
      desc: 'A building block the cell already makes for its own membrane. The colour chain borrows it.',
    }),
    ggpp: Object.freeze({
      id: 'ggpp', plain: 'Geranylgeranyl', lab: 'geranylgeranyl diphosphate',
      desc: 'One unit longer than farnesyl, and the first step nobody but CrtE takes.',
    }),
    phytoene: Object.freeze({
      id: 'phytoene', plain: 'Phytoene', lab: 'phytoene',
      desc: 'Colourless, and four desaturations away from being red.',
    }),
    lycopene: Object.freeze({
      id: 'lycopene', plain: 'Lycopene', lab: 'lycopene', product: true,
      colour: 'red', worth: 8,
      desc: 'The red of a tomato. A product to sell, and the thing CrtY works on.',
    }),
    carotene: Object.freeze({
      id: 'carotene', plain: 'Beta-carotene', lab: 'beta-carotene', product: true,
      colour: 'orange', worth: 13,
      desc: 'The orange of a carrot: lycopene with both ends closed into rings.',
    }),
  });

  /*
   * Steps that need no enzyme at all. Two of the three chains have one, and both are
   * real: the green core oxidises on its own if nothing takes it on, and indoxyl pairs
   * up into indigo in air. A spontaneous step is why a chain with a hole in it still
   * makes something, and why the something is usually the wrong colour.
   */
  const SPONTANEOUS = Object.freeze([
    Object.freeze({
      from: 'pdv', to: 'prodeoxy', rate: 0.0006,
      note: 'The green core turns to green waste by itself.',
    }),
    Object.freeze({
      from: 'indoxyl', to: 'indigo', rate: 0.30,
      note: 'Indoxyl pairs up into indigo in air.',
    }),
  ]);

  /*
   * The world outside the cell.
   *
   * A chemical is something you pour in. These are conditions the dish is simply in,
   * and a sensing promoter reads them whether you touch anything or not. Each one
   * carries the range the bench can set and the value the dish sits at when nobody
   * has moved anything, which is what the simulation assumes when a run says nothing
   * about the world: a warm incubator, in the dark.
   */
  const ENVIRONMENT = Object.freeze({
    temperature: Object.freeze({
      id: 'temperature', plain: 'Temperature', lab: 'incubator temperature',
      unit: '°C', min: 25, max: 45, step: 0.5, default: 37,
      desc: 'How warm the incubator is. 37 is the usual setting.',
      words: Object.freeze([
        { at: 28, text: 'a cold room' },
        { at: 33, text: 'cool' },
        { at: 38.5, text: 'the usual warmth' },
        { at: 99, text: 'hot, a heat shock' },
      ]),
    }),
    light: Object.freeze({
      id: 'light', plain: 'Blue light', lab: 'blue light on the dish',
      unit: '', min: 0, max: 1, step: 0.05, default: 0,
      desc: 'How much blue light falls on the dish. 0 is a closed drawer, 1 is the lamp full on.',
      words: Object.freeze([
        { at: 0.05, text: 'dark' },
        { at: 0.35, text: 'dim' },
        { at: 0.75, text: 'bright' },
        { at: 99, text: 'the lamp full on' },
      ]),
    }),
    /*
     * How much oxygen is in the air round the cells, as a percentage: 21 is the room,
     * 0 is a jar with the air pumped out. The inside of a body is nothing like the
     * room — a tumour and the far end of the gut both run near zero — so this is the
     * condition a medicine reads to tell the patient from the bench.
     */
    oxygen: Object.freeze({
      id: 'oxygen', plain: 'Oxygen', lab: 'dissolved oxygen',
      unit: '%', min: 0, max: 21, step: 0.5, default: 21,
      desc: 'How much oxygen the cells have. 21 is open air; a tumour or a gut is close to none.',
      words: Object.freeze([
        { at: 1, text: 'none at all' },
        { at: 5, text: 'almost none' },
        { at: 15, text: 'thin' },
        { at: 99, text: 'open air' },
      ]),
    }),
    /*
     * What there is to eat. 1 is rich broth straight out of the bottle, 0 is minimal
     * salts with one poor sugar in them, and a flask on its way to stationary phase
     * slides from one to the other over a few hours as the cells eat it. A cell reads
     * this for itself through the alarm molecule ppGpp, which is why a promoter can
     * be shut while the food lasts and open once it has gone. See js/physiology.js.
     */
    food: Object.freeze({
      id: 'food', plain: 'Food', lab: 'carbon source, as a share of rich broth',
      unit: '', min: 0, max: 1, step: 0.05, default: 1,
      desc: 'What there is to eat. 1 is rich broth, 0 is minimal salts. A flask eats its way down.',
      words: Object.freeze([
        { at: 0.05, text: 'starving' },
        { at: 0.3, text: 'thin' },
        { at: 0.7, text: 'a decent medium' },
        { at: 99, text: 'rich broth' },
      ]),
    }),
    /*
     * Phage in the water. A real cell knows when one is drilling into it: the
     * phage-shock response turns on at the membrane damage itself (Brissette et al.
     * 1990, PNAS 87:862), which is why a promoter can read this at all. The dial is
     * how many phage there are per cell, pressed onto 0 to 1 by js/phage.js, so 0.33
     * is about one each and 1 is a thousand each.
     */
    phage: Object.freeze({
      id: 'phage', plain: 'Phage in the water', lab: 'phage titre, per cell',
      unit: '', min: 0, max: 1, step: 0.05, default: 0,
      desc: 'How much phage is in the water with the cells. 0 is a clean flask.',
      words: Object.freeze([
        { at: 0.03, text: 'clean' },
        { at: 0.2, text: 'traces' },
        { at: 0.5, text: 'a bad plate' },
        { at: 99, text: 'thousands to a cell' },
      ]),
    }),
  });

  /* The world as the dish sits when nobody has touched a dial. */
  const DEFAULT_ENVIRONMENT = Object.freeze(
    Object.keys(ENVIRONMENT).reduce(function (acc, key) {
      acc[key] = ENVIRONMENT[key].default;
      return acc;
    }, Object.create(null))
  );

  /*
   * The chassis. Its genome supplies some regulators at a fixed level.
   * TetR is deliberately absent, so pTet sits fully on until the user makes TetR.
   */
  const HOST = Object.freeze({
    name: 'E. coli, standard lab strain',
    plainName: 'The cell you build in',
    /*
     * TtrR and LasR are the clinical sensors' own halves (js/clinic.js): the cell
     * makes none of either, so a ward switch starts shut until the circuit builds it.
     * They are listed here because a protein the host never names is a protein no
     * promoter can read.
     */
    regulators: Object.freeze({ LacI: 1.0, TetR: 0.0, cI: 0.0, PhlF: 0.0, LuxR: 0.0, RhlR: 0.0,
      ArsR: 0.0, LexA: 1.0, TtrR: 0.0, LasR: 0.0,
      /* And the phage polymerase, which this cell has never heard of: a starter only
         it can read is a wire of your own, and it starts with nothing on it. */
      T7pol: 0.0 }),
    hasAraC: true,
    /* The lab notes are the precise ones; the plain notes say the same in plainer words. */
    notes: Object.freeze([
      'Makes the LacI blocker at 1.0 AU, so an IPTG switch starts shut.',
      'Makes AraC, so a sugar switch works with no extra parts.',
      'Makes no TetR at all, so an aTc switch starts wide open.',
      'Makes no cI either, so a lambda switch starts wide open too.',
      'Makes no PhlF, so a DAPG switch starts wide open as well.',
      'Makes no LuxR, so a quorum switch stays shut until the circuit makes some.',
      'Makes no ArsR either, so a wild arsenic switch starts wide open until you add the sensor.',
      'Makes LexA at 1.0 AU, standing watch over its own repair genes, so a repair promoter starts shut.',
    ]),
    plainNotes: Object.freeze([
      'It already makes the blocker for the IPTG switch, so that switch starts off.',
      'It is ready for the sugar switch, so that one needs no extra blocker.',
      'It makes no blocker for the aTc switch, so that one starts on.',
      'It makes no blocker for the lambda switch either, so that one starts on as well.',
      'It makes no blocker for the DAPG switch, so that one starts on too.',
      'It makes none of the helper the quorum switch needs, so you have to build that yourself.',
      'It makes no blocker for the wild arsenic switch, so that one starts on until you add one.',
      'It already makes the blocker that sits on its own repair genes, so that switch starts off.',
    ]),
  });

  /*
   * Chemicals. A derepressor pulls a named blocker off its promoter and carries Ki.
   * Arabinose acts as a signal that switches a promoter on, so its Ks lives on pBAD.
   */
  const INDUCERS = Object.freeze({
    IPTG: Object.freeze({
      id: 'IPTG', plain: 'Milk sugar', lab: 'IPTG', unit: 'mM', kind: 'derepressor',
      blocker: 'LacI', Ki: 0.10, onValue: 1.0, max: 2.0, step: 0.05,
      desc: 'Pulls the blocker off a milk-sugar switch. Really IPTG, a lactose look-alike.', unlockedIn: 2, shown: true,
    }),
    aTc: Object.freeze({
      id: 'aTc', plain: 'Antibiotic', lab: 'aTc', unit: 'ug/mL', kind: 'derepressor',
      blocker: 'TetR', Ki: 0.05, onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'Pulls the blocker off an antibiotic switch. Really aTc, a tetracycline.', unlockedIn: 5, shown: true,
    }),
    arabinose: Object.freeze({
      id: 'arabinose', plain: 'Plant sugar', lab: 'arabinose', unit: '% w/v', kind: 'activator',
      onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'Switches a plant-sugar promoter on. Really arabinose.', unlockedIn: 4, shown: true,
    }),
    DAPG: Object.freeze({
      id: 'DAPG', plain: 'DAPG', lab: 'DAPG', unit: 'uM', kind: 'derepressor',
      blocker: 'PhlF', Ki: 0.08, onValue: 1.0, max: 2.0, step: 0.05,
      desc: 'Pulls the PhlF blocker off a DAPG switch.', unlockedIn: 15, shown: true,
    }),
    /*
     * The quorum signal. Unlike sugar it has no helper waiting in the cell: it works
     * through LuxR, which the circuit has to make itself, so a quorum switch takes two
     * things at once. needs names that helper, for the lab book and the warnings.
     */
    AHL: Object.freeze({
      id: 'AHL', plain: 'Crowd signal', lab: '3OC6-HSL', unit: 'nM', kind: 'activator',
      needs: 'LuxR', onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'The signal cells use to tell how crowded they are. Opens a quorum switch, but only where LuxR is about.',
      unlockedIn: 15, shown: true,
    }),

    /*
     * A second quorum signal, on a channel of its own. It is the same idea as the
     * crowd signal and a different molecule: RhlR hears it and LuxR does not, so two
     * strains can hold two conversations in one flask without talking over each other.
     */
    C4: Object.freeze({
      id: 'C4', plain: 'Second signal', lab: 'C4-HSL', unit: 'nM', kind: 'activator',
      needs: 'RhlR', onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'A second crowd signal on its own channel. Opens a reply switch, but only where RhlR is about.',
      unlockedIn: 33, shown: true,
    }),

    /*
     * Two things a cell finds inside a person rather than in a flask. Neither is
     * poured in by choice on the ward: the body makes the first where it is inflamed,
     * and the infection makes the second. On the bench they are sliders like any
     * other, because that is how you test a medicine before it goes near anybody.
     */
    tetrathionate: Object.freeze({
      id: 'tetrathionate', plain: 'Gut marker', lab: 'tetrathionate', unit: 'mM',
      kind: 'activator', needs: 'TtrR', onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'What an inflamed gut leaves behind. Opens the gut switch, where TtrR is about.',
      unlockedIn: null, shown: true, clinical: true,
    }),
    C12: Object.freeze({
      id: 'C12', plain: 'Pathogen signal', lab: '3OC12-HSL', unit: 'nM',
      kind: 'activator', needs: 'LasR', onValue: 0.5, max: 1.0, step: 0.05,
      desc: 'The chatter Pseudomonas uses to gather. Opens the pathogen switch, where LasR is about.',
      unlockedIn: null, shown: true, clinical: true,
    }),

    /*
     * Three chemicals nobody in the stores will sell you, because no lesson teaches
     * them. They come with the wild strains you culture off the campus (js/prospect.js),
     * and each one is the thing that strain's own sensor was listening for in the
     * ground it was swabbed out of. `wild` marks them, the way `collectable` marks an
     * album part: the bench shows them, locked, until the strain is on your shelf.
     */
    /*
     * Not a switch at all: food. Every dye chain in the drawer starts from tryptophan,
     * and the cell makes only a trickle of its own. Pouring it in raises the supply the
     * whole pathway runs on, which is the one dial that lifts a yield without touching
     * a single part. It costs the cell nothing: the kind marks it as a feedstock so the
     * bench knows not to look for a blocker.
     */
    tryptophan: Object.freeze({
      id: 'tryptophan', plain: 'Tryptophan', lab: 'L-tryptophan', unit: 'mM', kind: 'feed',
      feeds: 'trp', onValue: 1.0, max: 2.0, step: 0.05,
      desc: 'Food for the dye chains, not a switch. More of it in the dish, more to turn into dye.',
      unlockedIn: 40, shown: true,
    }),

    arsenite: Object.freeze({
      id: 'arsenite', plain: 'Arsenic trace', lab: 'sodium arsenite', unit: 'uM', kind: 'derepressor',
      blocker: 'ArsR', Ki: 0.60, onValue: 5, max: 20, step: 0.5,
      desc: 'Pulls the ArsR blocker off an arsenic switch. The thing the sensor was built to find.',
      unlockedIn: null, shown: true, wild: true,
    }),
    salt: Object.freeze({
      id: 'salt', plain: 'Salt', lab: 'NaCl', unit: '% w/v', kind: 'activator',
      onValue: 1.5, max: 4.0, step: 0.1,
      desc: 'Salt in the water round the cell. A salt switch reads how hard it is having to hold on.',
      unlockedIn: null, shown: true, wild: true,
    }),
    mitomycin: Object.freeze({
      id: 'mitomycin', plain: 'DNA damage', lab: 'mitomycin C', unit: 'ug/mL', kind: 'derepressor',
      blocker: 'LexA', Ki: 0.08, onValue: 0.5, max: 2.0, step: 0.05,
      desc: 'Breaks DNA, which pulls the LexA blocker off every repair promoter at once.',
      unlockedIn: null, shown: true, wild: true,
    }),
  });

  /*
   * Each part carries a plain name and a lab name, and the interface decides which one
   * renders large. Types: promoter, rbs, cds, terminator.
   *
   *   promoter    pmax, plus a regulation block
   *   rbs         strength, relative to B0034. A wild one may carry `sense`, which
   *               gates it on a condition the dish is in: an RNA thermometer is a
   *               landing pad that only unfolds when the dish is warm enough
   *   cds         protein species the simulation tracks, and a colour token. A reporter
   *               may carry brightness, the light it gives per unit of mRNA against the
   *               original GFP at 1.00; leaving it out means 1.00
   *   tag         halfLife in minutes for the protein of the gene it follows
   *   guide       a short piece of RNA naming the promoters it parks dCas9 on. It is
   *               never translated, so it needs no landing pad in front of it
   *   tune        factor, what it does to the starter right in front of it. A dial is
   *               a spacer written into the starter, so it is neither read nor
   *               translated: it only makes that one starter quieter
   *   site        family, the recombinase that works on it. Two sites of one family
   *               mark a stretch that recombinase cuts out for good; a site is
   *               punctuation in the DNA, so it is neither read nor translated
   *   terminator  readthrough, the fraction of polymerases that carry on past it
   *               and transcribe whatever stretch comes next
   *
   * unlockedIn names the lesson that grants the part. shown false keeps a part in the
   * model but out of the interface for this pass. collectable true marks a part that
   * comes from the parts album rather than from a lesson, and wild true one that comes
   * out of the ground, cultured off the campus (js/prospect.js).
   */
  const PARTS = Object.freeze([
    {
      id: 'J23119', type: 'promoter', plain: 'Always-on, strong', lab: 'J23119',
      registry: 'BBa_J23119', measured: null,
      desc: 'Reads the DNA after it all the time, at full speed.',
      pmax: 1.00, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    {
      id: 'J23106', type: 'promoter', plain: 'Always on, slow', lab: 'J23106',
      registry: 'BBa_J23106', measured: '0.47 of J23100',
      desc: 'Reads the DNA after it all the time, at about half speed.',
      pmax: 0.40, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    {
      id: 'J23117', type: 'promoter', plain: 'Always-on, weak', lab: 'J23117',
      registry: 'BBa_J23117', measured: '0.06 of J23100',
      desc: 'Reads the DNA after it all the time, but only now and then.',
      pmax: 0.06, regulation: { kind: 'constitutive' },
      unlockedIn: 1, shown: true,
    },
    /*
     * The switches. A promoter that waits to be switched ON carries a `leak`: the
     * fraction of its maximum that fires with nothing there to switch it, which is
     * one divided by the fold induction a characterisation reports. No switch is
     * ever all the way off.
     *
     *   pBAD   BBa_I0500/K206000, tight in one cell, looser across a culture  0.008
     *   pLux   BBa_R0062, which fires with LuxR about and no signal at all    0.010
     *   pRhl   the same, measured on the second channel with RhlR             0.010
     *
     * A promoter a BLOCKER holds shut carries no floor of its own, and does not need
     * one: the host's own LacI only half does the job, so an untouched pLac already
     * runs at a fortieth of maximum, which is the measured background of a lac
     * switch. Putting a floor under circuit-driven repression as well is a bigger
     * change than it looks, because these thresholds (K, a tenth of an AU) sit far
     * below the hundreds of AU a gene makes: see docs/later.md, "Repressor
     * thresholds".
     */
    {
      id: 'pLac', type: 'promoter', plain: 'Milk-sugar switch', lab: 'pLac',
      desc: 'Held shut by its blocker until milk sugar pulls the blocker away. The real thing uses IPTG, a look-alike the cell cannot eat.',
      pmax: 1.00, regulation: { kind: 'repressed', blocker: 'LacI', K: 0.15, n: 2 },
      unlockedIn: 2, shown: true,
    },
    /*
     * The same switch with one operator instead of three. The lac promoter carries a
     * main operator and two auxiliary ones, and the blocker holds two of them at once
     * by looping the DNA between them: that cooperation is where the switch gets both
     * its depth and its sharpness. Oehler, Eismann, Kraemer & Mueller-Hill (EMBO J
     * 9:973, 1990) took the auxiliaries away one at a time and watched repression
     * fall from about 1300-fold to about 20. So this part is the honest single-site
     * promoter: a Hill coefficient of one rather than two, needing far more blocker
     * for the same shut-off, and a switch that comes on gradually instead of snapping.
     * There are jobs where gradual is what you want, and jobs where it is useless.
     */
    {
      id: 'pLacO1', type: 'promoter', plain: 'Switch, needs IPTG, soft', lab: 'pLacO1',
      source: 'Oehler, Eismann, Kraemer & Mueller-Hill, EMBO J 9:973, 1990: the three operators of the lac operon cooperate, and removing the auxiliary sites drops repression from roughly 1300-fold to roughly 20-fold',
      desc: 'One blocker site instead of three. It answers IPTG gently, over a wide range, rather than flipping.',
      pmax: 1.00, regulation: { kind: 'repressed', blocker: 'LacI', K: 1.20, n: 1 },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'pTet', type: 'promoter', plain: 'Antibiotic switch', lab: 'pTet',
      desc: 'Held shut by its blocker until the antibiotic aTc pulls the blocker away.',
      pmax: 1.20, regulation: { kind: 'repressed', blocker: 'TetR', K: 0.10, n: 2 },
      unlockedIn: 5, shown: true,
    },
    {
      id: 'pBAD', type: 'promoter', plain: 'Plant-sugar switch', lab: 'pBAD',
      desc: 'Shut until you add the plant sugar arabinose, which switches it on.',
      pmax: 0.90, regulation: { kind: 'activated', inducer: 'arabinose', Ks: 0.20, n: 2, leak: 0.008 },
      unlockedIn: 4, shown: true,
    },

    /*
     * More of the Anderson always-on family, which fills in the gaps between the three
     * taught in lesson one. The pmax values follow the family's measured strengths,
     * scaled so J23119 is 1.00, the same scale the first three use.
     */
    {
      id: 'J23111', type: 'promoter', plain: 'Always-on, middling strong', lab: 'J23111',
      registry: 'BBa_J23111', measured: '0.58 of J23100',
      desc: 'Reads the DNA after it all the time, a little over half speed.',
      pmax: 0.58, regulation: { kind: 'constitutive' },
      unlockedIn: 12, shown: true,
    },
    {
      id: 'J23110', type: 'promoter', plain: 'Always-on, middling', lab: 'J23110',
      registry: 'BBa_J23110', measured: '0.33 of J23100',
      desc: 'Reads the DNA after it all the time, at about a third of full speed.',
      pmax: 0.33, regulation: { kind: 'constitutive' },
      unlockedIn: 11, shown: true,
    },
    {
      id: 'J23116', type: 'promoter', plain: 'Always-on, quiet', lab: 'J23116',
      registry: 'BBa_J23116', measured: '0.16 of J23100',
      desc: 'Reads the DNA after it all the time, at about a sixth of full speed.',
      pmax: 0.16, regulation: { kind: 'constitutive' },
      unlockedIn: 11, shown: true,
    },
    {
      id: 'J23114', type: 'promoter', plain: 'Always-on, very quiet', lab: 'J23114',
      registry: 'BBa_J23114', measured: '0.10 of J23100',
      desc: 'Reads the DNA after it all the time, but at only a tenth of full speed.',
      pmax: 0.10, regulation: { kind: 'constitutive' },
      unlockedIn: 12, shown: true,
    },

    /* The DAPG switch. A fourth blocker, so a fourth independent channel of control. */
    {
      id: 'pPhlF', type: 'promoter', plain: 'Switch, needs DAPG', lab: 'pPhlF',
      desc: 'Held shut by the PhlF blocker until DAPG pulls the blocker away.',
      pmax: 1.00, regulation: { kind: 'repressed', blocker: 'PhlF', K: 0.12, n: 2 },
      unlockedIn: 15, shown: true,
    },

    /*
     * The quorum switch. It needs two things at once: the LuxR helper, which the cell
     * does not make, and the crowd signal, which you add or make for yourself with
     * luxI. Ka is how much active helper it takes to open the promoter, Ks how much
     * signal it takes to make the helper active.
     *
     * Ka is in AU of helper, which is the scale a gene makes protein on: hundreds,
     * not fractions. A smaller Ka would mean any trace of LuxR opened the switch
     * whatever the signal did, and a gate that is always on is not a gate.
     */
    {
      id: 'pLux', type: 'promoter', plain: 'Switch, needs a crowd', lab: 'pLux',
      desc: 'Stays shut until both LuxR and the crowd signal are in the cell together.',
      pmax: 0.95,
      regulation: { kind: 'coactivated', activator: 'LuxR', inducer: 'AHL', Ka: 30, Ks: 0.20, n: 2, leak: 0.010 },
      unlockedIn: 15, shown: true,
    },

    /*
     * The reply switch: the same coactivated rule on the second channel, so a cell can
     * listen for an answer without hearing its own call.
     */
    {
      id: 'pRhl', type: 'promoter', plain: 'Switch, needs a reply', lab: 'pRhl',
      desc: 'Stays shut until both RhlR and the second signal are in the cell together.',
      pmax: 0.95,
      regulation: { kind: 'coactivated', activator: 'RhlR', inducer: 'C4', Ka: 30, Ks: 0.20, n: 2, leak: 0.010 },
      unlockedIn: 33, shown: true,
    },

    /*
     * Promoters that read the world instead of the dish. There is nothing to pour in:
     * the cell answers where it is. Each carries a `sensed` rule naming the condition
     * it reads, the value it is half open at, how sharply it turns over, and which way
     * round it goes: `up` opens as the reading climbs, `down` opens as it falls. leak
     * is what gets through at the wrong end of the range, because no promoter is ever
     * quite shut. The curve is a logistic in the reading's own units, not a Hill in a
     * ratio, because 37 and 42 degrees are five degrees apart rather than a multiple.
     */
    {
      id: 'pHeat', type: 'promoter', plain: 'Switch, needs heat', lab: 'pR-cI857',
      desc: 'Shut at the usual warmth. Opens when the incubator goes hot.',
      pmax: 1.00,
      regulation: { kind: 'sensed', sense: 'temperature', direction: 'up', at: 39.5, width: 0.7, leak: 0.02 },
      unlockedIn: 3, shown: true,
    },
    {
      id: 'pCold', type: 'promoter', plain: 'Switch, needs cold', lab: 'pCspA',
      desc: 'Shut at the usual warmth. Opens when the dish goes cold.',
      pmax: 0.90,
      regulation: { kind: 'sensed', sense: 'temperature', direction: 'down', at: 30, width: 1.2, leak: 0.02 },
      unlockedIn: 3, shown: true,
    },
    {
      id: 'pDawn', type: 'promoter', plain: 'Switch, needs light', lab: 'pDawn',
      desc: 'Shut in the dark. Opens when blue light falls on the dish.',
      pmax: 0.90,
      regulation: { kind: 'sensed', sense: 'light', direction: 'up', at: 0.35, width: 0.07, leak: 0.02 },
      unlockedIn: 3, shown: true,
    },
    /*
     * The promoter that waits for the food to run out. A cell going into stationary
     * phase swaps the sigma factor on its polymerases for RpoS and starts reading a
     * whole set of genes it ignores while it is growing; osmY is the plainest of them.
     */
    {
      id: 'pStarve', type: 'promoter', plain: 'Switch, needs hunger', lab: 'J45992',
      registry: 'BBa_J45992',
      desc: 'Shut while there is food. Opens once the flask has eaten it and stopped.',
      pmax: 0.85,
      regulation: { kind: 'sensed', sense: 'food', direction: 'down', at: 0.18, width: 0.05, leak: 0.02 },
      source:
        'The full-length stationary phase promoter of Escherichia coli osmY, read by ' +
        'RpoS once the cells stop growing (Yim & Villarejo, Journal of Bacteriology ' +
        '174:3637, 1992; Weichart, Lange, Henneberg & Hengge-Aronis, Molecular ' +
        'Microbiology 10:407, 1993). Registry BBa_J45992.',
      unlockedIn: 47, shown: true,
    },

    {
      id: 'B0034', type: 'rbs', plain: 'Full volume', lab: 'B0034',
      registry: 'BBa_B0034',
      desc: 'A landing pad that pulls in ribosomes very well.',
      strength: 1.00, unlockedIn: 1, shown: true,
    },
    {
      id: 'B0032', type: 'rbs', plain: 'Half volume', lab: 'B0032',
      registry: 'BBa_B0032',
      desc: 'A landing pad that pulls in some ribosomes.',
      strength: 0.30, unlockedIn: 2, shown: true,
    },
    {
      id: 'B0031', type: 'rbs', plain: 'Low volume', lab: 'B0031',
      registry: 'BBa_B0031',
      desc: 'A landing pad that ribosomes find only rarely.',
      strength: 0.07, unlockedIn: 1, shown: true,
    },
    {
      id: 'B0033', type: 'rbs', plain: 'Volume, barely', lab: 'B0033',
      registry: 'BBa_B0033',
      desc: 'A landing pad ribosomes almost never find. Use it when you want a trace.',
      strength: 0.02, unlockedIn: 11, shown: true,
    },

    {
      id: 'GFP', type: 'cds', plain: 'Green glow', lab: 'GFP',
      desc: 'The recipe for a protein that glows green.',
      protein: 'GFP', colour: 'green', reporter: true,
      mature: 4.1, matureSource: 'GFPmut3 (the green of BBa_E0040). Balleza, Kim & Cluzel, Nature Methods 15:47, 2018, half-maturation at 37 degrees',
      unlockedIn: 1, shown: true,
    },
    {
      id: 'RFP', type: 'cds', plain: 'Red glow', lab: 'RFP',
      desc: 'The recipe for a protein that glows red.',
      protein: 'RFP', colour: 'red', reporter: true,
      mature: 40, matureSource: 'mRFP1 was reported to mature in under an hour (Campbell et al., PNAS 99:7877, 2002); 40 minutes is that figure read across from the mCherry-L measurement in Balleza, Kim & Cluzel, Nature Methods 15:47, 2018, half-maturation at 37 degrees',
      unlockedIn: 3, shown: true,
    },
    /*
     * Brighter and dimmer reporters. Same job, different amount of light for the same
     * amount of reading, so a colour can be dialled in without touching the promoter.
     * sfGFP folds faster and brighter than the original green; BFP is a dim blue.
     */
    {
      id: 'sfGFP', type: 'cds', plain: 'Green glow, bright', lab: 'sfGFP',
      desc: 'The recipe for a green protein that folds well, so it glows half again as brightly.',
      protein: 'sfGFP', colour: 'green', reporter: true, brightness: 1.50,
      mature: 13.6, matureSource: 'sfGFP. Balleza, Kim & Cluzel, Nature Methods 15:47, 2018, half-maturation at 37 degrees. It folds well but lights up slowly: brightness and maturation are separate things',
      unlockedIn: 12, shown: true,
    },
    {
      id: 'BFP', type: 'cds', plain: 'Blue glow', lab: 'mTagBFP2',
      desc: 'The recipe for a protein that glows blue, though not very strongly.',
      protein: 'BFP', colour: 'blue', reporter: true, brightness: 0.80,
      mature: 13, matureSource: 'mTagBFP was reported to form its chromophore with a half-time near 13 minutes (Subach et al., Chemistry & Biology 15:1116, 2008); mTagBFP2 itself was not in the 2018 survey',
      unlockedIn: 12, shown: true,
    },
    {
      id: 'LacI', type: 'cds', plain: 'Milk-sugar blocker', lab: 'LacI',
      desc: 'The recipe for the blocker that shuts milk-sugar switches.',
      protein: 'LacI', colour: 'blocker', reporter: false, blocks: 'LacI',
      unlockedIn: 2, shown: true,
    },
    {
      id: 'TetR', type: 'cds', plain: 'Antibiotic blocker', lab: 'TetR',
      desc: 'The recipe for the blocker that shuts antibiotic switches.',
      protein: 'TetR', colour: 'blocker', reporter: false, blocks: 'TetR',
      unlockedIn: 5, shown: true,
    },
    {
      id: 'PhlF', type: 'cds', plain: 'Blocker: DAPG switch', lab: 'PhlF',
      desc: 'The recipe for a blocker that shuts DAPG switches.',
      protein: 'PhlF', colour: 'blocker', reporter: false, blocks: 'PhlF',
      unlockedIn: 15, shown: true,
    },
    /*
     * An opener rather than a blocker: with the crowd signal on it, LuxR switches a
     * quorum promoter on. activates names the promoters that answer to it, the mirror
     * of blocks.
     */
    {
      id: 'LuxR', type: 'cds', plain: 'Opener: quorum switch', lab: 'LuxR',
      desc: 'The recipe for a helper that opens quorum switches, once the crowd signal is in.',
      protein: 'LuxR', colour: 'blocker', reporter: false, activates: 'LuxR',
      unlockedIn: 15, shown: true,
    },
    {
      id: 'RhlR', type: 'cds', plain: 'Opener: reply switch', lab: 'RhlR',
      desc: 'The recipe for a helper that opens reply switches, once the second signal is in.',
      protein: 'RhlR', colour: 'blocker', reporter: false, activates: 'RhlR',
      unlockedIn: 33, shown: true,
    },

    /*
     * Genes that do something other than glow. A reporter is a reading off the
     * circuit; these are the circuit doing a job. Each carries an `effect`, which is
     * what the engine reads to work out what the cell does by the end of a run.
     *
     *   motility  a motor protein, so the cell swims rather than drifts
     *   pigment   a colour the colony is stained with, visible without a lamp
     *   scent     a smell the flask takes on, read with the nose and no lamp at all
     *   signal    a small molecule the cell leaks out, which a quorum switch hears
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
    /*
     * The two halves of steering. A swimming cell cannot aim: its tail turns one way
     * and it runs, or the other way and it tumbles on the spot into a new heading. All
     * a circuit can do is set how often that happens, which is enough to climb a
     * gradient: run a long way where things are good, tumble where they are not.
     */
    {
      id: 'cheZ', type: 'cds', plain: 'Swim straight', lab: 'cheZ',
      desc: 'The recipe for the enzyme that keeps the tail turning one way, so the cell runs on in a straight line instead of stopping to re-aim.',
      protein: 'CheZ', colour: 'motor', reporter: false,
      effect: { kind: 'tumble', direction: 'less', full: 120 },
      source: 'The phosphatase of the Escherichia coli chemotaxis pathway: it strips the phosphate off CheY, so the motor keeps turning counterclockwise and the run goes on (Hess, Oosawa, Kaplan & Simon, Cell 1988).',
      unlockedIn: 16, shown: true,
    },
    {
      id: 'cheY', type: 'cds', plain: 'Stop and re-aim', lab: 'cheY',
      desc: 'The recipe for the protein that flips the tail the other way. The cell stops dead, spins, and sets off again facing somewhere new.',
      protein: 'CheY', colour: 'motor', reporter: false,
      effect: { kind: 'tumble', direction: 'more', full: 120 },
      source: 'The chemotaxis response regulator of Escherichia coli: once phosphorylated it binds the flagellar motor switch and reverses it, which is a tumble (Parkinson, Journal of Bacteriology 1978; Welch et al., PNAS 1993).',
      unlockedIn: 16, shown: true,
    },
    {
      id: 'amilCP', type: 'cds', plain: 'Blue stain', lab: 'amilCP',
      desc: 'The recipe for a blue pigment. It needs no lamp: the colony simply goes blue.',
      protein: 'AmilCP', colour: 'pigment', reporter: false,
      effect: { kind: 'pigment', colour: 'blue', full: 500 },
      unlockedIn: 17, shown: true,
    },
    {
      id: 'BSMT1', type: 'cds', plain: 'Smell of bananas', lab: 'BSMT1',
      desc: 'The recipe for an enzyme that turns what the cell already has into a banana smell. No lamp, no microscope: you lift the lid.',
      protein: 'BSMT1', colour: 'scent', reporter: false,
      effect: { kind: 'scent', scent: 'bananas', full: 500 },
      unlockedIn: 4, shown: true,
    },
    /*
     * CRISPR interference. dCas9 is the blunted scissors: it still finds what a guide
     * points it at, but it cannot cut, so it sits there and blocks the reading. A
     * guide is a short piece of RNA naming the promoter to park it on, which makes
     * this the one tool in the drawer that can shut a promoter nobody built a blocker
     * for.
     */
    {
      id: 'dCas9', type: 'cds', plain: 'Blunt scissors', lab: 'dCas9',
      desc: 'The recipe for scissors that cannot cut. Wherever a guide sends them, they sit and block the reading.',
      protein: 'dCas9', colour: 'blocker', reporter: false,
      unlockedIn: 24, shown: true,
    },
    {
      id: 'gAnderson', type: 'guide', plain: 'Guide: always-on family', lab: 'sgRNA-J23',
      desc: 'Sends the blunt scissors to every always-on starter. They all share the stretch it reads.',
      target: Object.freeze(['J23119', 'J23106', 'J23117', 'J23111', 'J23110', 'J23116',
        'J23114', 'J23113', 'J23104', 'J23105']),
      unlockedIn: 24, shown: true,
    },
    {
      id: 'gLac', type: 'guide', plain: 'Guide: IPTG switch', lab: 'sgRNA-pLac',
      desc: 'Sends the blunt scissors to the IPTG switch, whatever IPTG is doing to it.',
      target: 'pLac',
      unlockedIn: 24, shown: true,
    },
    {
      id: 'gTet', type: 'guide', plain: 'Guide: aTc switch', lab: 'sgRNA-pTet',
      desc: 'Sends the blunt scissors to the aTc switch, whatever aTc is doing to it.',
      target: 'pTet',
      unlockedIn: 24, shown: true,
    },

    /*
     * The outbreak kit. Nobody sells these and no lesson grants them: they come out of
     * the cold room the morning a phage gets into the lab (js/phage.js), and the three
     * spacer guides are cut from the plate you take of the phage itself. `phage` marks
     * them, the way `wild` marks a part off a swab, so the bench shows them locked
     * until there is an outbreak to use them in.
     *
     * Every one of them is a real thing a real cell does about a real phage.
     */
    {
      id: 'Cas9', type: 'cds', plain: 'Scissors that cut', lab: 'SpCas9',
      desc: 'The recipe for scissors that really cut. Whatever a guide names, they cut it out.',
      protein: 'Cas9', colour: 'blocker', reporter: false,
      effect: { kind: 'nuclease' },
      source: 'Jinek et al. 2012, Science 337:816; Garneau et al. 2010, Nature 468:67',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gLamB', type: 'guide', plain: 'Guide: your own porin', lab: 'sgRNA-lamB',
      desc: 'Points the scissors at your own maltose porin. No porin, nowhere for the phage to land.',
      target: 'host:lamB', host: 'lamB',
      source: 'Randall-Hazelbauer & Schwartz 1973, J Bacteriol 116:1436',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gOmpF', type: 'guide', plain: 'Guide: your second porin', lab: 'sgRNA-ompF',
      desc: 'For when the phage learns a new door. Points the scissors at the next porin along.',
      target: 'host:ompF', host: 'ompF',
      source: 'Meyer et al. 2012, Science 335:428',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gFhuA', type: 'guide', plain: 'Guide: your iron porin', lab: 'sgRNA-fhuA',
      desc: 'The last door it can try. Taking this one costs the cell its iron.',
      target: 'host:fhuA', host: 'fhuA',
      source: 'Braun 2009, FEMS Microbiol Rev 33:1',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gCoat', type: 'guide', plain: 'Guide: the phage coat', lab: 'sgRNA-gene E',
      desc: 'A page of the phage’s own DNA: the coat it builds. The scissors cut whatever matches.',
      target: 'phage:coat', spacer: 'coat',
      source: 'Barrangou et al. 2007, Science 315:1709',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gTail', type: 'guide', plain: 'Guide: the phage tail', lab: 'sgRNA-gene J',
      desc: 'The page for its tail fibre, the part that finds your cells in the first place.',
      target: 'phage:tail', spacer: 'tail',
      source: 'Barrangou et al. 2007, Science 315:1709',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'gPol', type: 'guide', plain: 'Guide: the phage copier', lab: 'sgRNA-gene O',
      desc: 'The page for the machine it copies itself with. Cut that and the burst never comes.',
      target: 'phage:pol', spacer: 'pol',
      source: 'Barrangou et al. 2007, Science 315:1709',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'pPsp', type: 'promoter', plain: 'Switch, needs phage', lab: 'pPspA',
      desc: 'Shut in a clean flask. Opens when something is drilling through the cell wall.',
      pmax: 0.85,
      regulation: { kind: 'sensed', sense: 'phage', direction: 'up', at: 0.18, width: 0.06, leak: 0.03 },
      source: 'Brissette et al. 1990, PNAS 87:862',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'ecoKI', type: 'cds', plain: 'Shredder', lab: 'EcoKI restriction nuclease',
      desc: 'The recipe for a nuclease that shreds DNA carrying no mark of yours. Including yours, unmarked.',
      protein: 'EcoKI', colour: 'toxin', reporter: false,
      effect: { kind: 'restriction' },
      source: 'Arber & Linn 1969, Annu Rev Biochem 38:467',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },
    {
      id: 'ecoKIM', type: 'cds', plain: 'Marker', lab: 'M.EcoKI methylase',
      desc: 'The recipe for the stamp that marks your own DNA as yours, so the shredder leaves it alone.',
      protein: 'M.EcoKI', colour: 'antidote', reporter: false,
      effect: { kind: 'methylase' },
      source: 'Arber & Linn 1969, Annu Rev Biochem 38:467',
      unlockedIn: null, shown: true, phage: true, rarity: 'outbreak',
    },

    /*
     * Split proteins. A protein cut in two, with the halves handed to two different
     * genes. Neither half does anything: they find each other in the cell and fold
     * back into the working protein, so nothing happens until both genes have run.
     *
     * That is an AND gate made of protein, and it needs no clever starter at all: put
     * each half behind a different switch and the cell answers only when both are
     * thrown. It costs two genes rather than one, which is the honest trade.
     */
    {
      id: 'GFPn', type: 'cds', plain: 'Green glow, first half', lab: 'GFP(1-10)',
      desc: 'Most of the green barrel, and dark on its own. It waits for the other half.',
      protein: 'GFP-N', colour: 'blocker', reporter: false,
      half: Object.freeze({ of: 'GFP' }),
      source: 'Split GFP, cut between the tenth and eleventh strands of the barrel ' +
        '(Cabantous, Terwilliger & Waldo, Nature Biotechnology 2005).',
      unlockedIn: 38, shown: true,
    },
    {
      id: 'GFPc', type: 'cds', plain: 'Green glow, second half', lab: 'GFP(11)',
      desc: 'The last strand of the green barrel. Dark alone; with the first half, green.',
      protein: 'GFP-C', colour: 'blocker', reporter: false,
      half: Object.freeze({ of: 'GFP' }),
      source: 'Split GFP, the eleventh strand that completes the barrel ' +
        '(Cabantous, Terwilliger & Waldo, Nature Biotechnology 2005).',
      unlockedIn: 38, shown: true,
    },
    {
      id: 'T7n', type: 'cds', plain: 'Own polymerase, first half', lab: 'T7 RNAP N',
      desc: 'Half of a polymerase of your own. It reads nothing until the other half turns up.',
      protein: 'T7-N', colour: 'blocker', reporter: false,
      half: Object.freeze({ of: 'T7pol' }),
      source: 'Split T7 RNA polymerase, cut at residue 179 ' +
        '(Shis & Bennett, PNAS 2013; Segall-Shapiro et al., Mol Syst Biol 2014).',
      unlockedIn: 38, shown: true,
    },
    {
      id: 'T7c', type: 'cds', plain: 'Own polymerase, second half', lab: 'T7 RNAP C',
      desc: 'The rest of a polymerase of your own, and the half that does the reading.',
      protein: 'T7-C', colour: 'blocker', reporter: false,
      half: Object.freeze({ of: 'T7pol' }),
      source: 'Split T7 RNA polymerase, the C-terminal fragment ' +
        '(Shis & Bennett, PNAS 2013).',
      unlockedIn: 38, shown: true,
    },
    {
      id: 'pT7', type: 'promoter', plain: 'Switch, your own polymerase', lab: 'I712074',
      desc: 'Your own cell cannot read this one at all. Only the T7 polymerase can, and it reads it hard.',
      pmax: 2.40, regulation: Object.freeze({ kind: 'driven', by: 'T7pol', K: 60, n: 2 }),
      registry: 'BBa_I712074',
      source: 'The phage T7 class III promoter, which only T7 RNA polymerase reads ' +
        '(Dunn & Studier, J Mol Biol 1983).',
      unlockedIn: 38, shown: true,
    },

    /*
     * Small RNAs: control that works on the message rather than on the DNA.
     *
     * A cell switching a gene off with a protein has to transcribe the gene for that
     * protein, translate it, and wait for enough of it to pile up: an hour, and a lot
     * of ribosomes. A small RNA skips the middle of that. It is transcribed and it is
     * finished, and it pairs with the landing pad of whatever message it was written
     * against, so the ribosomes cannot get on. Minutes rather than hours, and almost
     * nothing off the cell's making.
     *
     * The price is that it works on a landing pad, not on a gene: every gene using
     * that pad goes quiet together. Giving a gene a pad of its own is the fix, and
     * noticing that is the lesson.
     *
     * The key is the same machinery with the sign flipped: a locked pad is folded
     * shut on itself and makes nothing until its key arrives and opens it out.
     */
    {
      id: 'srMicC', type: 'srna', plain: 'Silencer: strong pad', lab: 'anti-B0034 sRNA',
      desc: 'Covers every strong Volume block in the cell, so those genes go quiet.',
      target: Object.freeze(['B0034']),
      source: 'A synthetic sRNA on the MicC scaffold, which Hfq carries to the message ' +
        '(Na et al., Nature Biotechnology 2013).',
      unlockedIn: 37, shown: true,
    },
    {
      id: 'srMicF', type: 'srna', plain: 'Silencer: medium pad', lab: 'anti-B0032 sRNA',
      desc: 'Covers every medium Volume block in the cell, so those genes go quiet.',
      target: Object.freeze(['B0032']),
      source: 'A synthetic sRNA on the MicC scaffold, aimed at another landing pad ' +
        '(Na et al., Nature Biotechnology 2013; MicF: Mizuno et al., PNAS 1984).',
      unlockedIn: 37, shown: true,
    },
    {
      id: 'B0034L', type: 'rbs', plain: 'Volume, locked', lab: 'crR12',
      desc: 'A strong landing pad folded shut on itself. Nothing is made until the key RNA is.',
      strength: 1.00, needsKey: true,
      source: 'The cis-repressed ribosome entry site of the engineered riboregulators ' +
        '(Isaacs et al., Nature Biotechnology 2004; Registry BBa_J01010).',
      unlockedIn: 37, shown: true,
    },
    {
      id: 'taR12', type: 'srna', plain: 'Key RNA', lab: 'taR12',
      desc: 'Opens every locked Volume block in the cell. Without it they make nothing at all.',
      target: Object.freeze(['B0034L']), opens: true,
      source: 'The trans-activating RNA of the same riboregulator pair ' +
        '(Isaacs et al., Nature Biotechnology 2004; Registry BBa_J01008).',
      unlockedIn: 37, shown: true,
    },

    /*
     * The ring the construct rides in. A backbone is not read by the cell: it decides
     * how many copies of the whole construct the cell carries, so everything on it
     * gets louder or quieter together, and the load rises with it.
     *
     * Copy numbers from the iGEM Registry's own pages for these three backbones
     * (pSB1C3 pUC19-derived pMB1, high; pSB3K3 p15A, medium; pSB4K5 pSC101, low).
     * The factors here are not those counts: protein does not rise in step with copy
     * number, and the lab book says so on the backbone page.
     */
    {
      id: 'pSB3K3', type: 'backbone', plain: 'Ring, usual', lab: 'pSB3K3',
      desc: 'The everyday ring. About twenty copies in the cell, which is what every level so far has assumed.',
      copies: 1.0, registry: 'BBa_pSB3K3', origin: 'p15A', realCopies: '20 to 30',
      unlockedIn: 28, shown: true,
    },
    {
      id: 'pSB1C3', type: 'backbone', plain: 'Ring, many', lab: 'pSB1C3',
      desc: 'A high-copy ring: far more of the construct in each cell, so everything on it is louder, and heavier.',
      copies: 2.0, registry: 'BBa_pSB1C3', origin: 'pMB1 (pUC19)', realCopies: '100 to 300',
      unlockedIn: 28, shown: true,
    },
    {
      id: 'pSB4K5', type: 'backbone', plain: 'Ring, few', lab: 'pSB4K5',
      desc: 'A low-copy ring: only a handful in the cell, so everything on it is quieter, and cheap to carry.',
      copies: 0.4, registry: 'BBa_pSB4K5', origin: 'pSC101', realCopies: 'about 5',
      unlockedIn: 28, shown: true,
    },

    {
      id: 'dialHalf', type: 'tune', plain: 'Dial, half', lab: 'Spacer \u221250%',
      desc: 'Goes straight after a starter and makes that one starter half as busy. Nothing else in the cell notices.',
      factor: 0.5,
      unlockedIn: 28, shown: true,
    },
    {
      id: 'dialQuarter', type: 'tune', plain: 'Dial, quarter', lab: 'Spacer \u221275%',
      desc: 'Goes straight after a starter and leaves it a quarter as busy.',
      factor: 0.25,
      unlockedIn: 28, shown: true,
    },
    {
      id: 'dialTenth', type: 'tune', plain: 'Dial, tenth', lab: 'Spacer \u221290%',
      desc: 'Goes straight after a starter and leaves it a tenth as busy: the finest cut there is.',
      factor: 0.1,
      unlockedIn: 28, shown: true,
    },

    {
      id: 'Bxb1', type: 'cds', plain: 'Scissors and glue', lab: 'Bxb1 integrase',
      desc: 'The recipe for a cutter that finds its own two landing sites, joins them, and throws away everything in between. There is no undoing it.',
      protein: 'Bxb1', colour: 'blocker', reporter: false, flips: 'bxb1',
      unlockedIn: 25, shown: true,
    },
    {
      id: 'attB', type: 'site', plain: 'Landing site, left', lab: 'attB (Bxb1)',
      desc: 'Marks where the cutter may take hold. Put one here and one further along, and the stretch between them is what goes.',
      family: 'bxb1',
      unlockedIn: 25, shown: true,
    },
    {
      id: 'attP', type: 'site', plain: 'Landing site, right', lab: 'attP (Bxb1)',
      desc: 'The partner to the left-hand site. The cutter needs both, facing the same way, before anything happens.',
      family: 'bxb1',
      unlockedIn: 25, shown: true,
    },
    {
      id: 'phiC31', type: 'cds', plain: 'Scissors and glue, second set', lab: 'phiC31 integrase',
      desc: 'A second cutter that ignores the first one’s sites and works only on its own.',
      protein: 'phiC31', colour: 'blocker', reporter: false, flips: 'phic31',
      unlockedIn: 26, shown: true,
    },
    {
      id: 'attB31', type: 'site', plain: 'Second landing site, left', lab: 'attB (phiC31)',
      desc: 'The left-hand site of the second family. The first family\u2019s cutter walks straight past it.',
      family: 'phic31',
      unlockedIn: 26, shown: true,
    },
    {
      id: 'attP31', type: 'site', plain: 'Second landing site, right', lab: 'attP (phiC31)',
      desc: 'The right-hand site of the second family, and the partner to the left-hand one.',
      family: 'phic31',
      unlockedIn: 26, shown: true,
    },

    {
      id: 'Cas1Cas2', type: 'cds', plain: 'Writes it down', lab: 'Cas1\u2013Cas2',
      desc: 'The recipe for the pair that files a scrap of DNA in the cell\u2019s own tape, one mark at a time, in order.',
      protein: 'Cas1Cas2', colour: 'blocker', reporter: false,
      /*
       * A real molecular recorder. Cas1\u2013Cas2 is the pair a cell uses to file a
       * piece of an attacker in its CRISPR array; made to order instead, it files
       * marks while it is about, so how full the tape is says how loud the signal was
       * and the order of the marks says when. The tape holds twelve: past that the
       * cell has written over the beginning of the story and the end is all you have.
       */
      effect: { kind: 'record', slots: 12, rate: 0.22, K: 260 },
      source: 'Shipman et al. 2016, Science 353:aaf1175; Sheth et al. 2017, Science 358:1457',
      unlockedIn: null, shown: true, recorder: true,
    },
    {
      id: 'luxI', type: 'cds', plain: 'Call out', lab: 'luxI',
      desc: 'The recipe for a protein that makes the crowd signal, which the cell leaks out to its neighbours.',
      protein: 'LuxI', colour: 'signal', reporter: false,
      /*
       * The signal is the same 3OC6-HSL the crowd slider pours in, so the two add up
       * and a quorum switch cannot tell them apart. The rate is set so a strong
       * always-on luxI holds it at about 0.8, which is past the Ks of pLux, while a
       * weak starter leaves it well under: see README.
       */
      effect: { kind: 'signal', signal: 'AHL', rate: 0.00002 },
      unlockedIn: 18, shown: true,
    },
    {
      id: 'rhlI', type: 'cds', plain: 'Call back', lab: 'rhlI',
      desc: 'The recipe for a protein that makes the second signal, which the cell leaks out to its neighbours.',
      protein: 'RhlI', colour: 'signal', reporter: false,
      /* Same rate as luxI, so the two channels behave alike and only differ in who hears them. */
      effect: { kind: 'signal', signal: 'C4', rate: 0.00002 },
      unlockedIn: 33, shown: true,
    },
    {
      id: 'ccdB', type: 'cds', plain: 'Self-destruct', lab: 'ccdB',
      desc: 'The recipe for a poison the cell makes for itself. Enough of it kills the cell.',
      protein: 'CcdB', colour: 'toxin', reporter: false,
      effect: { kind: 'toxin', lethal: 250 },
      unlockedIn: 20, shown: true,
    },
    {
      id: 'ccdA', type: 'cds', plain: 'Antidote', lab: 'ccdA',
      desc: 'The recipe for the antidote to the self-destruct poison. It holds the poison off.',
      protein: 'CcdA', colour: 'antidote', reporter: false,
      effect: { kind: 'antidote', against: 'CcdB' },
      unlockedIn: 20, shown: true,
    },
    {
      id: 'B0015', type: 'terminator', plain: 'Stop', lab: 'B0015',
      registry: 'BBa_B0015',
      desc: 'Stops the reading. Almost nothing gets past it.',
      readthrough: 0.02, unlockedIn: 1, shown: true,
    },
    {
      id: 'B0010', type: 'terminator', plain: 'Stop here, weak', lab: 'B0010',
      registry: 'BBa_B0010',
      desc: 'Stops most of the reading, but about one reading in seven gets past.',
      readthrough: 0.15, unlockedIn: 5, shown: true,
    },
    {
      id: 'B0011', type: 'terminator', plain: 'Stop here, medium', lab: 'B0011',
      registry: 'BBa_B0011',
      desc: 'Stops most of the reading. About one reading in twelve gets past.',
      readthrough: 0.08, unlockedIn: 15, shown: true,
    },

    /*
     * Degradation tags. A tag goes straight after a gene and sets how fast that
     * protein is destroyed, as a half life in minutes. Without one a protein is only
     * thinned out as the cell grows, which is a half life of 30 minutes, so even the
     * weak tag is a large change. The ordering is the real one: LVA is destroyed
     * fastest, then AAV, then ASV. The numbers are game-scaled; see README.
     */
    {
      id: 'LVA', type: 'tag', plain: 'Fade tag', lab: 'ssrA-LVA',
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
      id: 'cI', type: 'cds', plain: 'Virus blocker', lab: 'cI',
      desc: 'The recipe for the blocker that shuts virus switches. It comes from a virus that infects this cell.',
      protein: 'cI', colour: 'blocker', reporter: false, blocks: 'cI',
      unlockedIn: 13, shown: true,
    },
    {
      id: 'pLam', type: 'promoter', plain: 'Virus switch', lab: 'pLam',
      desc: 'Wide open until the virus blocker shuts it. No chemical opens it again.',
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
      mature: 9.6, matureSource: 'mVenus. Balleza, Kim & Cluzel, Nature Methods 15:47, 2018, half-maturation at 37 degrees. The yellows vary widely between variants, from 4 to 19 minutes',
      unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'CFP', type: 'cds', plain: 'Cyan glow', lab: 'CFP',
      desc: 'The recipe for a protein that glows cyan.',
      protein: 'CFP', colour: 'cyan', reporter: true,
      mature: 15, matureSource: 'The cyans were not in the 2018 survey; 15 minutes is taken from mCerulean\u2019s reported folding and chromophore formation, and should be read as an estimate',
      unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'J23104', type: 'promoter', plain: 'Always-on, fairly strong', lab: 'J23104',
      registry: 'BBa_J23104', measured: '0.72 of J23100',
      desc: 'Reads the DNA after it all the time, at about three quarters speed.',
      pmax: 0.72, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'J23105', type: 'promoter', plain: 'Always-on, gentle', lab: 'J23105',
      registry: 'BBa_J23105', measured: '0.24 of J23100',
      desc: 'Reads the DNA after it all the time, at about a quarter speed.',
      pmax: 0.24, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'B0030', type: 'rbs', plain: 'Volume, fairly strong', lab: 'B0030',
      registry: 'BBa_B0030',
      desc: 'A landing pad that pulls in ribosomes fairly well.',
      strength: 0.60, unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },
    {
      id: 'B0012', type: 'terminator', plain: 'Stop here, compact', lab: 'B0012',
      registry: 'BBa_B0012',
      desc: 'A short stopper that halts nearly all of the reading.',
      readthrough: 0.05, unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'mCherry', type: 'cds', plain: 'Red glow, bright', lab: 'mCherry',
      desc: 'The recipe for a deep red protein that glows far more brightly than the first one.',
      protein: 'mCherry', colour: 'red', reporter: true, brightness: 1.40,
      mature: 22.8, matureSource: 'mCherry2-L. Balleza, Kim & Cluzel, Nature Methods 15:47, 2018, half-maturation at 37 degrees. The original mCherry-L was slower still, at 37 minutes',
      unlockedIn: null, shown: true, collectable: true, rarity: 'rare',
    },
    {
      id: 'J23113', type: 'promoter', plain: 'Always-on, almost silent', lab: 'J23113',
      registry: 'BBa_J23113', measured: '0.01 of J23100',
      desc: 'Reads the DNA after it at a hundredth of full speed. A curiosity, and sometimes exactly enough.',
      pmax: 0.01, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, collectable: true, rarity: 'uncommon',
    },

    /*
     * The secret parts. Nobody sells these and no lesson grants them: each one is
     * handed over by js/secrets.js when a player builds the thing that finds it. Like
     * the album's collectables they are hidden until owned, so `secret` and
     * `collectable` are read together by parts.isHidden.
     */
    {
      id: 'J23100', type: 'promoter', plain: 'Always on, fast', lab: 'J23100',
      registry: 'BBa_J23100', measured: '1.00 of J23100',
      desc: 'The one the whole family is measured against. Faster than anything on the bench, and the cell feels it.',
      pmax: 1.15, regulation: { kind: 'constitutive' },
      unlockedIn: null, shown: true, secret: true, rarity: 'secret',
    },
    {
      id: 'eforRed', type: 'cds', plain: 'Red stain', lab: 'eforRed',
      desc: 'The recipe for a red pigment, out of a coral. Like the blue one it needs no lamp: the colony simply goes red.',
      protein: 'EforRed', colour: 'pigment', reporter: false,
      effect: { kind: 'pigment', colour: 'red', full: 500 },
      unlockedIn: null, shown: true, secret: true, rarity: 'secret',
    },
    {
      id: 'DAS', type: 'tag', plain: 'Spoils at once', lab: 'ssrA-DAS',
      desc: 'Marks the protein for destruction, and hardly any of it survives the minute it is made.',
      halfLife: 1, unlockedIn: null, shown: true, secret: true, rarity: 'secret',
    },

    /*
     * The wild parts. None of these was designed: each one was already doing its job
     * in something living on the campus, and it reaches the drawer because you swabbed
     * the place it lives and cultured what grew (js/prospect.js). `wild` hides them
     * until the strain that carries one is on your shelf, the way `collectable` hides
     * an album part, and `found` names that strain. `source` is where the part really
     * comes from: the organism, and the paper or Registry part that describes it.
     */
    {
      id: 'luxCDABE', type: 'cds', plain: 'Light, no lamp', lab: 'luxCDABE',
      desc: 'Five genes together: the light-making enzyme, and the recipe for the stuff it burns. It needs no lamp and no filter. Dimmer than a reporter, and the cell feels the work.',
      protein: 'LuxAB', colour: 'lumen', reporter: false,
      effect: { kind: 'lumen', full: 400 },
      source: 'The lux operon of Aliivibrio fischeri, the squid light-organ bacterium (Engebrecht & Silverman 1984; Registry BBa_K325909).',
      found: 'fischeri', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'ROSE', type: 'rbs', plain: 'Volume, only when warm', lab: 'ROSE element',
      desc: 'A landing pad folded shut on itself. Warmth melts the fold open, so the gene behind it is only read when the dish is warm. No protein involved: the RNA is the thermometer.',
      strength: 0.85,
      sense: { sense: 'temperature', direction: 'up', at: 37, width: 1.4, leak: 0.04 },
      source: 'A ROSE RNA thermometer from Bradyrhizobium japonicum (Nocker et al., Nucleic Acids Research 2001).',
      found: 'bradyrhizobium', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'ArsR', type: 'cds', plain: 'Blocker: arsenic switch', lab: 'ArsR',
      desc: 'The recipe for the blocker that sits on an arsenic switch and lets go the moment it touches arsenic.',
      protein: 'ArsR', colour: 'blocker', reporter: false, blocks: 'ArsR',
      source: 'The arsenic resistance operon repressor of Escherichia coli plasmid R773 (Wu & Rosen 1993).',
      found: 'pseudomonas', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'pArs', type: 'promoter', plain: 'Switch, feels arsenic', lab: 'pArs',
      desc: 'Shut while ArsR sits on it. Arsenic in the water pulls the blocker off, so the cell lights up exactly where the ground is poisoned.',
      pmax: 0.75, regulation: { kind: 'repressed', blocker: 'ArsR', K: 0.18, n: 2 },
      source: 'The arsR promoter, as used in the Edinburgh 2006 iGEM arsenic biosensor (Registry BBa_J33201; Aleksic et al., IET Synthetic Biology 2007).',
      found: 'pseudomonas', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'pRecA', type: 'promoter', plain: 'Switch, feels damage', lab: 'pRecA',
      desc: 'Held shut by the LexA your cell already makes. Break the DNA and LexA lets go of every repair promoter at once, this one included.',
      pmax: 0.95, regulation: { kind: 'repressed', blocker: 'LexA', K: 0.20, n: 2 },
      source: 'The recA promoter of the SOS response (Little & Mount, Cell 1982); the strain is a Deinococcus-like isolate.',
      found: 'deinococcus', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'proU', type: 'promoter', plain: 'Switch, feels salt', lab: 'proU',
      desc: 'Quiet in fresh water. As the salt rises the cell works harder to hold its water, and this one opens with it.',
      pmax: 0.80, regulation: { kind: 'activated', inducer: 'salt', Ks: 1.60, n: 2 },
      source: 'The osmotically induced proU promoter of Escherichia coli (Gowrishankar, Journal of Bacteriology 1989).',
      found: 'halomonas', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'crtEBI', type: 'cds', plain: 'Orange stain', lab: 'crtEBI',
      desc: 'Three enzymes that build an orange carotenoid out of what the cell already has. Like the other stains it needs no lamp: the colony simply goes orange.',
      protein: 'CrtEBI', colour: 'pigment', reporter: false,
      effect: { kind: 'pigment', colour: 'orange', full: 500 },
      source: 'The lycopene genes crtE, crtB and crtI of Pantoea ananatis, a plant-surface bacterium (Misawa et al. 1990; Registry BBa_K274210).',
      found: 'pantoea', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },
    {
      id: 'pVeg', type: 'promoter', plain: 'Always-on, wild', lab: 'pVeg',
      desc: 'A starter out of a soil bacterium, not the measured family. It runs flat out and never stops, and it is the only always-on starter nobody tuned.',
      pmax: 0.47, regulation: { kind: 'constitutive' },
      source: 'The veg promoter of Bacillus subtilis, read by its housekeeping sigma factor (Moran et al. 1982; Registry BBa_K143012).',
      found: 'subtilis', unlockedIn: null, shown: true, wild: true, rarity: 'wild',
    },

    /*
     * The enzymes. None of these glows, blocks or signals: each one takes one molecule
     * and hands back another, and a row of them is a production line. What the line
     * makes is not written down anywhere in the game: it is whatever the enzymes in the
     * cell happen to join up (see js/metabolism.js), which is why a missing step shows
     * up as a pile-up and a wrong-coloured dye rather than as a refusal.
     *
     * `effect.kind` is 'enzyme'; from and to name molecules in parts.METABOLITES, kcat
     * is how fast a full 500 AU of it works, and km is the pool at which it works at
     * half that.
     */
    {
      id: 'vioA', type: 'cds', plain: 'Dye step 1', lab: 'vioA',
      desc: 'Takes the first piece off tryptophan. What it makes is reactive, so the step after it had better keep up.',
      protein: 'VioA', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'trp', to: 'ipa', kcat: 3.6, km: 40 },
      source: 'vioA of Chromobacterium violaceum, the violacein pathway (Balibar & Walsh, Biochemistry 2006; Registry BBa_K274002).',
      unlockedIn: 40, shown: true,
    },
    {
      id: 'vioB', type: 'cds', plain: 'Dye step 2', lab: 'vioB',
      desc: 'Couples two of the reactive pieces into one. The slowest enzyme in the chain, and the one that decides how much dye you get.',
      protein: 'VioB', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'ipa', to: 'dimer', kcat: 3.2, km: 55, takes: 2 },
      source: 'vioB of Chromobacterium violaceum (Balibar & Walsh, Biochemistry 2006; Registry BBa_K274003).',
      unlockedIn: 40, shown: true,
    },
    {
      id: 'vioE', type: 'cds', plain: 'Dye step 3', lab: 'vioE',
      desc: 'Folds the coupled pair into the core every violacein dye is built on. Fast, and cheap to make.',
      protein: 'VioE', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'dimer', to: 'pdv', kcat: 3.0, km: 35 },
      source: 'vioE of Chromobacterium violaceum (Balibar & Walsh, Biochemistry 2006; Registry BBa_K274004).',
      unlockedIn: 40, shown: true,
    },
    {
      id: 'vioD', type: 'cds', plain: 'Dye step 4', lab: 'vioD',
      desc: 'Hangs one oxygen on the core. Leave it out and the chain still finishes, in a different colour.',
      protein: 'VioD', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'pdv', to: 'pv', kcat: 2.8, km: 22 },
      source: 'vioD of Chromobacterium violaceum (Balibar & Walsh, Biochemistry 2006; Registry BBa_K274005).',
      unlockedIn: 40, shown: true,
    },
    {
      id: 'vioC', type: 'cds', plain: 'Dye step 5', lab: 'vioC',
      desc: 'The last step. It finishes the purple core into violacein, and it will finish the green core into the deoxy dye instead if that is what it is handed.',
      protein: 'VioC', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'pv', to: 'violacein', kcat: 2.0, km: 28,
        also: { from: 'pdv', to: 'deoxyviolacein', kcat: 1.3, km: 200 } },
      source: 'vioC of Chromobacterium violaceum, which acts on both cores (Balibar & Walsh, Biochemistry 2006; Registry BBa_K274006).',
      unlockedIn: 40, shown: true,
    },
    {
      id: 'tnaA', type: 'cds', plain: 'Indole maker', lab: 'tnaA',
      desc: 'Strips tryptophan down to indole. Your cell already has a little of this; this is a lot of it.',
      protein: 'TnaA', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'trp', to: 'indole', kcat: 2.6, km: 45 },
      source: 'The tryptophanase of Escherichia coli (Snell 1975; Registry BBa_K1493000).',
      unlockedIn: 43, shown: true,
    },
    {
      id: 'FMO', type: 'cds', plain: 'Indigo maker', lab: 'FMO',
      desc: 'Puts one oxygen on indole, and the air in the flask does the rest. Two molecules of what it makes pair up into indigo by themselves.',
      protein: 'FMO', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'indole', to: 'indoxyl', kcat: 2.2, km: 70 },
      source: 'The flavin-containing monooxygenase of Methylophaga, as used for indigo by iGEM Cambridge 2009 (Choi et al. 2003; Registry BBa_K274100).',
      unlockedIn: 43, shown: true,
    },
    {
      id: 'crtE', type: 'cds', plain: 'Colour step 1', lab: 'crtE',
      desc: 'Adds one unit to a building block the cell makes for its own membrane. Nothing else in the cell takes this step.',
      protein: 'CrtE', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'fpp', to: 'ggpp', kcat: 2.2, km: 50 },
      source: 'crtE of Pantoea ananatis (Misawa et al., J. Bacteriology 1990; Registry BBa_K274210).',
      unlockedIn: 44, shown: true,
    },
    {
      id: 'crtB', type: 'cds', plain: 'Colour step 2', lab: 'crtB',
      desc: 'Joins two of them head to head. What comes out is colourless, and it is the backbone of every carotenoid.',
      protein: 'CrtB', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'ggpp', to: 'phytoene', kcat: 1.9, km: 45 },
      source: 'crtB of Pantoea ananatis (Misawa et al., J. Bacteriology 1990).',
      unlockedIn: 44, shown: true,
    },
    {
      id: 'crtI', type: 'cds', plain: 'Colour step 3', lab: 'crtI',
      desc: 'Takes four hydrogens off in a row, and the colourless backbone comes out tomato red.',
      protein: 'CrtI', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'phytoene', to: 'lycopene', kcat: 1.6, km: 40 },
      source: 'crtI of Pantoea ananatis (Misawa et al., J. Bacteriology 1990).',
      unlockedIn: 44, shown: true,
    },
    {
      id: 'crtY', type: 'cds', plain: 'Colour step 4', lab: 'crtY',
      desc: 'Closes both ends of the red one into rings, which turns it orange. Half of it and you have a dish of both.',
      protein: 'CrtY', colour: 'enzyme', reporter: false,
      effect: { kind: 'enzyme', from: 'lycopene', to: 'carotene', kcat: 1.7, km: 38 },
      source: 'crtY of Pantoea ananatis (Misawa et al., J. Bacteriology 1990; Registry BBa_K274200).',
      unlockedIn: 44, shown: true,
    },

    /*
     * The clinical parts. These are the ones used in living medicine: strains people
     * have really built to work inside a patient. No lesson grants them and the stores
     * do not stock them, because none of them is a toy — they reach the bench only on
     * the ward (js/clinic.js), where a case is open and somebody is waiting. `clinical`
     * keeps them out of the drawer everywhere else, the way `wild` does.
     *
     * Every one of them names the work it comes out of. The game is about engineering,
     * not about treating anybody: these are models of published circuits, simplified
     * until they fit on a bench.
     */
    {
      id: 'pFdhF', type: 'promoter', plain: 'Switch, feels no oxygen', lab: 'pFdhF',
      desc: 'Shut in open air. Opens as the oxygen runs out, which is how a cell tells a tumour or a gut from a dish.',
      pmax: 0.90,
      regulation: { kind: 'sensed', sense: 'oxygen', direction: 'down', at: 5, width: 1.1, leak: 0.03 },
      source: 'The hypoxia-responsive fdhF promoter, used to restrict engineered E. coli to low oxygen (Anderson, Clarke, Arkin & Voigt, Journal of Molecular Biology 2006; doi:10.1016/j.jmb.2005.10.076).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'TtrR', type: 'cds', plain: 'Opener: gut switch', lab: 'TtrR',
      desc: 'The recipe for the half of a two-part sensor that does the switching. Its partner feels the inflammation marker and hands it over.',
      protein: 'TtrR', colour: 'blocker', reporter: false, activates: 'TtrR',
      source: 'The ttrSR two-component tetrathionate sensor of Shewanella, ported into gut E. coli (Daeffler et al., Molecular Systems Biology 2017; doi:10.15252/msb.20167416).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'pTtr', type: 'promoter', plain: 'Switch, feels inflammation', lab: 'pTtr',
      desc: 'Stays shut until TtrR and the inflammation marker are in the cell together. A healthy gut has neither.',
      pmax: 0.90,
      regulation: { kind: 'coactivated', activator: 'TtrR', inducer: 'tetrathionate', Ka: 30, Ks: 0.20, n: 2, leak: 0.010 },
      source: 'The ttrB promoter of the same sensor, which stayed on in mouse colitis for months (Riglar et al., Nature Biotechnology 2017; doi:10.1038/nbt.3879).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'LasR', type: 'cds', plain: 'Opener: pathogen switch', lab: 'LasR',
      desc: 'The recipe for a listener tuned to one pathogen’s chatter. With that signal in it, it opens the pathogen switch.',
      protein: 'LasR', colour: 'blocker', reporter: false, activates: 'LasR',
      source: 'LasR from Pseudomonas aeruginosa, put into probiotic E. coli Nissle so it can hear the pathogen coming (Hwang et al., Nature Communications 2017; doi:10.1038/ncomms15028).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'pLas', type: 'promoter', plain: 'Switch, hears a pathogen', lab: 'pLasI',
      desc: 'Stays shut until LasR and the pathogen signal are in the cell together. With no infection about, nothing happens.',
      pmax: 0.95,
      regulation: { kind: 'coactivated', activator: 'LasR', inducer: 'C12', Ka: 30, Ks: 0.20, n: 2, leak: 0.010 },
      source: 'The lasI promoter, the sensing half of the same anti-Pseudomonas strain (Hwang et al., Nature Communications 2017; doi:10.1038/ncomms15028).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'IL10', type: 'cds', plain: 'Calms inflammation', lab: 'hIL-10',
      desc: 'The recipe for a signal that tells the gut lining to settle. Too little does nothing; a great deal is its own problem.',
      protein: 'IL10', colour: 'drug', reporter: false,
      effect: { kind: 'dose', drug: 'IL-10', full: 400 },
      source: 'Interleukin-10 secreted by Lactococcus lactis, which treated colitis in mice (Steidler et al., Science 2000; doi:10.1126/science.289.5483.1352).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'pyoS5', type: 'cds', plain: 'Kills the pathogen', lab: 'pyocin S5',
      desc: 'The recipe for a protein that punches holes in one species and leaves the rest of the gut alone.',
      protein: 'PyoS5', colour: 'drug', reporter: false,
      effect: { kind: 'dose', drug: 'pyocin S5', full: 400 },
      source: 'Pyocin S5, the killing half of the engineered anti-Pseudomonas probiotic (Hwang et al., Nature Communications 2017; doi:10.1038/ncomms15028).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'dspB', type: 'cds', plain: 'Breaks up a biofilm', lab: 'DspB',
      desc: 'The recipe for an enzyme that dissolves the slime a colony hides under, so the killing can reach it.',
      protein: 'DspB', colour: 'drug', reporter: false,
      effect: { kind: 'dose', drug: 'DspB', full: 400 },
      source: 'Dispersin B, added to the same strain to strip the pathogen’s biofilm (Hwang et al., Nature Communications 2017; doi:10.1038/ncomms15028).',
      unlockedIn: null, shown: true, clinical: true,
    },
    {
      id: 'lacZ', type: 'cds', plain: 'Turns the sample red', lab: 'lacZ',
      desc: 'The recipe for an enzyme that cuts a harmless dye in half, and the half it leaves behind is red. No lamp: you hold the sample up.',
      protein: 'LacZ', colour: 'pigment', reporter: false,
      effect: { kind: 'pigment', colour: 'red', full: 450 },
      source: 'LacZ in E. coli Nissle 1917, which turned the urine of tumour-bearing mice red after a drink (Danino et al., Science Translational Medicine 2015; doi:10.1126/scitranslmed.aaa3519).',
      unlockedIn: null, shown: true, clinical: true,
    },
  ]);

  /*
   * A part the bench does not show until the player has it: an album collectable, one
   * of the secret parts, or a wild one still out in the ground. Everything that lists the ordinary stock asks this.
   */
  function isHidden(part) {
    return !!(part && (part.collectable || part.secret || part.wild || part.clinical ||
      part.phage || part.recorder));
  }

  /* Type order, used for the palette and for the Fix order button. */
  const TYPE_ORDER = Object.freeze(
    ['promoter', 'tune', 'rbs', 'cds', 'guide', 'srna', 'site', 'tag', 'terminator', 'backbone']
  );

  const TYPE_LABELS = Object.freeze({
    promoter: { plain: 'Starters', lab: 'Promoters' },
    rbs: { plain: 'Volume', lab: 'Ribosome entry sites' },
    cds: { plain: 'Recipes', lab: 'Coding sequences' },
    guide: { plain: 'Guides', lab: 'Guide RNAs' },
    srna: { plain: 'Silencers', lab: 'Small RNAs' },
    tune: { plain: 'Dials', lab: 'Promoter attenuators' },
    site: { plain: 'Landing sites', lab: 'Recombinase sites' },
    tag: { plain: 'Spoil quickly', lab: 'Degradation tags' },
    terminator: { plain: 'Stoppers', lab: 'Terminators' },
    backbone: { plain: 'Rings', lab: 'Plasmid backbones' },
  });

  const byId = Object.freeze(
    PARTS.reduce(function (acc, p) {
      acc[p.id] = p;
      return acc;
    }, Object.create(null))
  );

  /*
   * Parts the player made: registered finds (js/registry.js), added at run time. Kept
   * apart from PARTS, so the stock lists (lab book, achievements, levels) never change;
   * only getPart and the palette see them. An id the stock already uses is refused.
   */
  const own = Object.create(null);

  function addOwn(part) {
    if (!part || typeof part.id !== 'string' || byId[part.id] || own[part.id]) return false;
    own[part.id] = Object.freeze(Object.assign({}, part, { own: true }));
    return true;
  }

  function ownParts() {
    return Object.keys(own).map(function (id) { return own[id]; });
  }

  function getPart(id) {
    return byId[id] || own[id] || null;
  }

  return {
    CONSTANTS, HOST, INDUCERS, ENVIRONMENT, DEFAULT_ENVIRONMENT,
    PARTS, TYPE_ORDER, TYPE_LABELS, getPart, isHidden, addOwn, ownParts,
    METABOLITES, SPONTANEOUS,
  };
});
