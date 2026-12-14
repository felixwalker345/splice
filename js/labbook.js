/*
 * Splice: the lab book. Plain data and small pure helpers. Nothing here touches the DOM.
 *
 * The lab book is the reference the player can open at any time. It has a page for every
 * idea the game uses and a page for every part and chemical. A page unlocks once the
 * player reaches the lesson that first uses it, so the book grows as they play.
 *
 * Concept pages are written by hand below. Part and chemical pages are built from
 * js/parts.js, so their numbers can never disagree with the model, and a new part gets a
 * page without anyone having to remember to write one.
 *
 * Each page has:
 *   id         a stable id that other code links to, for example Splice.openLabBook('rbs')
 *   section    which group of pages it sits in
 *   plain      the plain title
 *   lab        the lab title
 *   unlockedIn the lesson that unlocks it
 *   summary    one sentence
 *   body       paragraphs, what it is and how it works
 *   inSplice   paragraphs, how the game models it, with the real numbers
 *   related    ids of other pages
 */
(function (factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./parts.js'));
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.labbook = factory(ns.parts);
  }
})(function (parts) {
  'use strict';

  const { CONSTANTS, HOST, INDUCERS, ENVIRONMENT, PARTS } = parts;
  const PARTS_HIDDEN = parts.isHidden;

  /* Page groups, in the order the contents list shows them. */
  const SECTIONS = Object.freeze([
    Object.freeze({ id: 'basics', title: 'The basics' }),
    Object.freeze({ id: 'types', title: 'The four kinds of block' }),
    Object.freeze({ id: 'control', title: 'Switching things on and off' }),
    Object.freeze({ id: 'cell', title: 'The cell' }),
    Object.freeze({ id: 'promoter', title: 'Starters' }),
    Object.freeze({ id: 'rbs', title: 'Volume blocks' }),
    Object.freeze({ id: 'cds', title: 'Recipes' }),
    Object.freeze({ id: 'guide', title: 'Guides' }),
    Object.freeze({ id: 'srna', title: 'Silencers' }),
    Object.freeze({ id: 'tune', title: 'Dials' }),
    Object.freeze({ id: 'site', title: 'Landing sites' }),
    Object.freeze({ id: 'tag', title: 'Spoil quickly blocks' }),
    Object.freeze({ id: 'terminator', title: 'Stoppers' }),
    Object.freeze({ id: 'backbone', title: 'Rings' }),
    Object.freeze({ id: 'chemicals', title: 'Chemicals' }),
  ]);

  /* The steady protein level of one gene, as the README works it out. */
  function steadyProtein(pmax, rbs) {
    return (CONSTANTS.ktl * rbs * pmax) / (CONSTANTS.kdm * CONSTANTS.kdp);
  }

  const FULL = Math.round(steadyProtein(1, 1));

  const CONCEPTS = [];

  function page(p) {
    CONCEPTS.push(p);
  }

  /* ------------------------------------------------------------ the basics */

  page({
    id: 'dna', section: 'basics', plain: 'DNA', lab: 'DNA', unlockedIn: 1,
    summary: 'The long strip of instructions inside every cell.',
    body: [
      'DNA stores instructions as a code written in four letters: A, C, G and T. A cell ' +
      'reads short stretches of it and uses them to build the things it needs.',
      'Biologists can write their own stretch of DNA and put it into a cell. The cell ' +
      'reads the new DNA just as it reads its own. That is what you are doing here.',
    ],
    inSplice: [
      'You never type letters. Each block stands for a real, well known piece of DNA, and ' +
      'you snap the blocks together in order.',
    ],
    related: ['construct', 'expression'],
  });

  page({
    id: 'construct', section: 'basics', plain: 'Your construct', lab: 'Construct', unlockedIn: 1,
    summary: 'The row of blocks you build, read from left to right.',
    body: [
      'A construct is a piece of DNA designed for a job, made of parts placed one after ' +
      'another. The order matters, because the cell reads DNA in one direction only.',
      'A block in the wrong place is not merely wasted. A gene with nothing to start its ' +
      'reading is never made, and a gene sitting after a stopper is never reached.',
    ],
    inSplice: [
      'The construct is read left to right. Click a gap to choose where the next block ' +
      'goes, use the arrow keys to move a block, and press Fix order to have the blocks ' +
      'sorted into a working order when that is possible.',
    ],
    related: ['dna', 'units', 'promoter'],
  });

  page({
    id: 'expression', section: 'basics', plain: 'From DNA to protein', lab: 'Gene expression',
    unlockedIn: 1,
    summary: 'How a cell turns a gene into a working protein, in two steps.',
    body: [
      'Step one, transcription. A machine called RNA polymerase lands on a starter and ' +
      'crawls along the DNA, making a working copy called messenger RNA, or mRNA.',
      'Step two, translation. Ribosomes land on the mRNA at a Volume block and read ' +
      'it, joining building blocks into a protein. The protein is what does the job: it ' +
      'glows, or it blocks, or it switches something on.',
      'Copies do not last. mRNA is broken down within minutes, and protein is shared out ' +
      'between daughter cells every time the cell divides, so a cell keeps a protein only ' +
      'while it keeps making it.',
    ],
    inSplice: [
      'Press Run and watch your strand: the polymerase rides along it, and each gene it ' +
      'passes sends protein up into the cell, which fills and glows.',
      'In the model mRNA breaks down at ' + CONSTANTS.kdm + ' per minute and protein is ' +
      'lost at ' + CONSTANTS.kdp + ' per minute, which is a cell dividing every 30 ' +
      'minutes. A run lasts ' + CONSTANTS.tEnd + ' minutes, long enough to settle close ' +
      'to a steady level.',
    ],
    related: ['promoter', 'rbs', 'gene', 'au'],
  });

  page({
    id: 'units', section: 'basics', plain: 'A stretch', lab: 'Transcription unit', unlockedIn: 1,
    summary: 'Everything from a starter to the next stopper is copied as one piece.',
    body: [
      'The polymerase starts at a starter and keeps going until a stopper halts it. ' +
      'Everything in between is copied into one mRNA. Biologists call that run of DNA a ' +
      'transcription unit. Here it is a stretch.',
      'One stretch can carry several genes, each with its own Volume block in front ' +
      'of it. They are all copied together, so one starter drives the lot.',
      'A block before the very first starter belongs to no stretch at all, and nothing is ' +
      'made from it.',
    ],
    inSplice: [
      'Run the circuit and each stretch gets its own polymerase on the strand. A block ' +
      'that belongs to no stretch is greyed out on the plasmid ring, because it does nothing.',
      'Two stretches let you do two unrelated jobs in one cell: glow with one, and make a ' +
      'blocker with the other.',
    ],
    related: ['construct', 'promoter', 'terminator', 'readthrough'],
  });

  page({
    id: 'au', section: 'basics', plain: 'Arbitrary units and on or off', lab: 'AU and thresholds',
    unlockedIn: 1,
    summary: 'Amounts are in AU, and a protein reads as on above ' + CONSTANTS.onAbove +
      ' AU and off below ' + CONSTANTS.offBelow + ' AU.',
    body: [
      'Measuring the exact number of protein molecules in a cell is hard, so results are ' +
      'often reported on a scale of their own, against a reference. That is what an ' +
      'arbitrary unit, AU, is: a number that is meaningful compared with other numbers on ' +
      'the same scale.',
      'A real cell has no sharp line between on and off either. A level counts as on or ' +
      'off only once it is clearly above or below what the instrument can tell apart.',
    ],
    inSplice: [
      'Every amount in Splice is in AU. A protein reads as on above ' + CONSTANTS.onAbove +
      ' AU and off below ' + CONSTANTS.offBelow + ' AU. In between it is neither, which is ' +
      'a real answer and not a bug: a switch that lands there is leaky.',
      'For scale, the strongest always-on starter with the strongest Volume block ' +
      'settles near ' + FULL + ' AU.',
      'The parameters are internally consistent but not yet traced to published ' +
      'measurements. The README says so plainly.',
    ],
    related: ['expression', 'strength', 'band'],
  });

  /* -------------------------------------------------- the four kinds of block */

  page({
    id: 'promoter', section: 'types', plain: 'Starters', lab: 'Promoters', unlockedIn: 1,
    summary: 'Where the polymerase lands and starts reading. Nothing happens without one.',
    body: [
      'A promoter is a short piece of DNA that RNA polymerase recognises and sits down on. ' +
      'It decides two things: where reading begins, and how often it begins.',
      'Some promoters are always on, at a fixed pace. Others are controlled, so a blocker ' +
      'or a signal decides whether reading happens at all. That is where circuits come ' +
      'from: a promoter you can control is a promoter you can switch.',
    ],
    inSplice: [
      'Every starter carries Pmax, how fast it reads when nothing holds it back, and a ' +
      'regulation rule. Activity is Pmax times regulation, and regulation is 1 for an ' +
      'always-on starter.',
      'With no starter in the construct you get an error, because the polymerase has ' +
      'nowhere to begin.',
    ],
    related: ['units', 'repressor', 'activator', 'strength'],
  });

  page({
    id: 'rbs', section: 'types', plain: 'Volume blocks', lab: 'Ribosome entry sites',
    unlockedIn: 1,
    summary: 'A landing pad on the mRNA. A gene with no Volume block is never built.',
    body: [
      'A ribosome entry site, usually shortened to RBS, is a short piece of the mRNA that ' +
      'ribosomes recognise and grip. It is the handle by which translation begins.',
      'How well it grips varies a great deal. A strong one is read by many ribosomes at ' +
      'once, a weak one only now and then, from the very same mRNA. That is the cheapest ' +
      'dial in the whole toolkit: change the landing pad, keep everything else, and get ' +
      'ten times less protein.',
    ],
    inSplice: [
      'Each gene needs its own Volume block directly in front of it. Two genes cannot ' +
      'share one, and a Volume block with no gene after it does nothing.',
      'Strength is relative to B0034, which is 1.0. Protein made per mRNA per minute is ' +
      CONSTANTS.ktl + ' times that strength.',
    ],
    related: ['gene', 'expression', 'strength', 'burden'],
  });

  page({
    id: 'gene', section: 'types', plain: 'Recipes', lab: 'Coding sequences', unlockedIn: 1,
    summary: 'The stretch of DNA that says which protein to build.',
    body: [
      'A coding sequence, or CDS, is the part of the DNA that spells out a protein. The ' +
      'ribosome reads it three letters at a time, and each triplet names one building ' +
      'block, until it reaches a stop.',
      'The protein is the point of all of it. Some proteins glow, which makes them easy to ' +
      'measure. Some sit on promoters and hold them shut. Some do chemistry.',
    ],
    inSplice: [
      'A gene adds a protein the simulation tracks. Two copies of the same gene feed the ' +
      'same pool, so their output adds up rather than being counted twice, and the ' +
      'interface warns you about the duplicate.',
    ],
    related: ['rbs', 'reporter', 'repressor', 'expression'],
  });

  /* ------------------------------------------- what a gene can do besides glow */

  page({
    id: 'output', section: 'cell', plain: 'What a circuit can do', lab: 'Outputs', unlockedIn: 16,
    summary: 'Light is the easiest output to read, and the least interesting one to build.',
    body: [
      'A reporter is a measuring instrument: it tells you the circuit worked. It is not ' +
      'usually the point. Real circuits are built to make the cell do something \u2014 swim ' +
      'towards a smell, stain a colony so it can be counted, make a drug, kill itself when ' +
      'it escapes, or tell the cells around it what it has found.',
      'The reasoning is the same whichever output you choose. A promoter decides when, a ' +
      'landing pad decides how much, and the gene decides what. Only the last of those ' +
      'changes when you swap a glow for a motor.',
    ],
    inSplice: [
      'A gene with a job carries an effect: motility, pigment, signal, toxin or antidote. ' +
      'After a run, the messages under the construct say what the cell ended up doing, and ' +
      'your creature shows it: a motor drives it along, a pigment stains it, a call goes ' +
      'out to its neighbours, and a poison can see it off.',
    ],
    related: ['reporter', 'motility', 'quorum', 'killswitch'],
  });

  page({
    id: 'motility', section: 'cell', plain: 'Making a cell swim', lab: 'Motility', unlockedIn: 16,
    summary: 'A motor protein spins the tail, and the cell drives itself instead of drifting.',
    body: [
      'A bacterium swims with a flagellum: a stiff corkscrew turned by a motor in the cell ' +
      'wall. The motor is built from proteins, so how fast the cell swims is something a ' +
      'circuit can decide.',
      'Switch the motor genes on in response to something, and you have a cell that moves ' +
      'when it finds what you are looking for.',
    ],
    inSplice: [
      'Swim harder makes the motor protein. A full set, around ' + Math.round(CONSTANTS.swimFull) +
      ' AU, drives the cell flat out, and it makes up for a heavy load: a circuit that would ' +
      'otherwise drift darts about once it builds its own motor.',
    ],
    related: ['output', 'burden', 'steering'],
  });

  page({
    id: 'steering', section: 'cell', plain: 'Steering a cell', lab: 'Chemotaxis', unlockedIn: 16,
    summary: 'A cell cannot aim. It only chooses how often to stop and re-aim, and that is enough.',
    body: [
      'A swimming bacterium has two gears and no steering wheel. Its tail turns one way and ' +
      'the cell runs in a straight line; the tail flicks the other way and the cell stops dead, ' +
      'spins on the spot, and sets off facing somewhere new. That is a tumble.',
      'Everything a bacterium does about the world it does by setting how often it tumbles. ' +
      'Swimming up a gradient of food is not aiming at the food: it is running a long way ' +
      'while things are getting better and tumbling as soon as they are not. Over a few ' +
      'minutes a dish full of cells piles up where the food is, and no cell ever knew where ' +
      'it was going.',
      'Escherichia coli does this with a relay of proteins. CheY, with a phosphate on it, ' +
      'binds the motor and reverses it: a tumble. CheZ takes that phosphate off again, so ' +
      'the run goes on. Sensing something good tips the balance towards CheZ.',
    ],
    inSplice: [
      'Stop and re-aim is CheY and Swim straight is CheZ. Neither moves the cell on its own: ' +
      'Swim harder gives it speed, and these two decide how straight that speed goes.',
      'Put a sensing starter in front of Swim straight and the dish does the rest. Nothing in ' +
      'the glass is told to go anywhere; the cells simply run further where the circuit is on.',
    ],
    related: ['motility', 'sensing', 'output'],
  });

  page({
    id: 'recording', section: 'cell', plain: 'A cell that writes it down',
    lab: 'Molecular recording', unlockedIn: 13,
    summary: 'A cell can keep its own record of what happened while nobody watched.',
    body: [
      'A CRISPR array is a cell\u2019s diary. When a virus attacks, a pair of proteins ' +
      'called Cas1 and Cas2 clip a scrap of the attacker\u2019s DNA and file it at the ' +
      'front of the array, so the newest entry is first and the order of the entries is ' +
      'the order of the attacks. The cell keeps that diary for its descendants.',
      'Point that pair at a signal of your own and the cell writes your story down ' +
      'instead. How much Cas1\u2013Cas2 is about sets how fast entries are filed, so a ' +
      'loud signal leaves many marks and a brief one leaves few. Sequencing the array ' +
      'afterwards gives back roughly when things happened, without anyone having watched.',
      'The limit is the tape. An array holds so many entries and no more, and a writer ' +
      'left always on fills it in the first hour, after which nothing that happens can ' +
      'be recorded at all.',
    ],
    inSplice: [
      'The writer is a gene like any other, so what drives it decides what gets ' +
      'written: a cold sensor records the cold. A tag on the writer makes the record ' +
      'sharper, because the writer is gone again soon after the signal is. The tape ' +
      'under the cell shows the twelve marks in the order they were filed, and which ' +
      'hour each one landed in.',
      'Shipman et al., Science 2016, wrote a picture into a population of cells this ' +
      'way. Sheth et al., Science 2017, read a signal\u2019s timing back out of one.',
    ],
    related: ['sensing', 'burden'],
  });

  page({
    id: 'noise', section: 'cell', plain: 'No two cells are the same',
    lab: 'Cell-to-cell variation', unlockedIn: 10,
    summary: 'One construct lands on a spread of levels, so a design needs a margin.',
    body: [
      'Put one plasmid into one flask and you have billions of cells reading it, and ' +
      'they do not agree. They carry different numbers of copies of it. Their ' +
      'polymerases and ribosomes are shared out unevenly as they grow and divide. The ' +
      'same construct therefore lands on a spread of levels, usually a wide one, and ' +
      'the famous measurements of this are what started people calling gene expression ' +
      'noisy in the first place.',
      'That is why a circuit is judged on a population rather than on a cell. A design ' +
      'that sits exactly on a threshold has half the flask on the wrong side of it. A ' +
      'design with a margin, or one built to tolerate the spread, is the one that works ' +
      'outside the demonstration.',
    ],
    inSplice: [
      'A level scored on a flask runs your construct in several cells at once, each with ' +
      'its own small wobble on what every block does. The cell drawn on the page is the ' +
      'steady one, with no wobble at all; the line under the run says where the rest of ' +
      'them landed. The wobble is fixed for a level, so the same answer always scores ' +
      'the same way.',
    ],
    related: ['burden', 'dose', 'strength'],
  });

  page({
    id: 'stability', section: 'cell', plain: 'Circuits wear out',
    lab: 'Evolutionary stability', unlockedIn: 48,
    summary: 'A cell that breaks your circuit grows faster than one that keeps it.',
    body: [
      'A construct is not a machine you install once. It is DNA in something that is ' +
      'copying itself, badly, a few times an hour, and every copy is a chance for the ' +
      'construct to change. On its own that would hardly matter: the rate at which one ' +
      'base is mistyped in E. coli is about two in ten billion per generation (Lee, ' +
      'Popodi, Tang and Foster, PNAS 2012). What matters is what happens next.',
      'Making protein costs ribosomes, energy and polymerases, and a cell that stops ' +
      'making it gets all of that back; the cost of a heavy construct has been measured ' +
      'directly at a tenth to a fifth of the growth rate (Ceroni, Algar, Stan and ' +
      'Ellis, Nature Methods 2015). So a broken cell is not one cell lost, it is a ' +
      'competitor with a head start, and in a flask of billions it only has to be ' +
      'slightly faster to end up being all of them. That is why a circuit dies: not ' +
      'because mutation is fast, but because selection is patient.',
      'Three of the four ways it happens are things you can design against. Two ' +
      'identical stretches of DNA in one construct recombine and delete everything ' +
      'between them, thousands of times faster than a single base changes (Bzymek and ' +
      'Lovett, PNAS 2001); the fix is to build the same circuit out of different parts ' +
      '(Sleight, Bartley, Lieviant and Sauro, Nucleic Acids Research 2010). A ' +
      'transposon can jump out of the cell\u2019s own genome into your strongest ' +
      'promoter; a strain with its IS elements removed cannot do that at all ' +
      '(Umenhoffer et al., Microbial Cell Factories 2010). And a plasmid nobody is ' +
      'selecting for is simply left behind at a division. The fourth, a single base in ' +
      'the wrong place, is the one you cannot design away, and it is also the slowest.',
      'Predicting all of this from a sequence is a solved-enough problem to have a tool: ' +
      'the EFM Calculator scores a design for repeat-mediated deletion, slipped-strand ' +
      'repeats and IS hotspots before anything is built (Jack, Leonard, Mishler, Renda, ' +
      'Woods, Sun and Barrick, ACS Synthetic Biology 2015).',
    ],
    inSplice: [
      'The shaker in the lab carries a strain forward a passage a night, which is a ' +
      'hundredfold dilution into fresh broth: six and a half doublings. The board shows ' +
      'what fraction of the flask is still doing the job, and what it lost and when. ' +
      'Take an aged strain to the bench and the bench runs the flask\u2019s own damage, ' +
      'so a circuit that worked on day one simply does not work any more.',
      'The line under a run says how long what you have built will last. Two of the ' +
      'same part is the first thing it complains about, and the easiest to fix.',
    ],
    related: ['burden', 'noise', 'backbone'],
  });

  page({
    id: 'library', section: 'cell', plain: 'Build them all and pick one',
    lab: 'Combinatorial libraries', unlockedIn: 6,
    summary: 'Nobody calculates the right landing pad. They build the lot and screen it.',
    body: [
      'A circuit has knobs on it: how hard the starter reads, how well the landing pad ' +
      'pulls ribosomes in, how long the protein lasts. The honest answer to "which ' +
      'setting?" is that nobody knows in advance, because the numbers measured for a ' +
      'part on its own move once the part is in your circuit, in your cell, in your ' +
      'conditions.',
      'So a lab builds a library: the same circuit over and over with a different one ' +
      'of those knobs in it, often dozens at once, grown as separate colonies on one ' +
      'plate. Then it screens them, which only means measuring the thing it actually ' +
      'wants: the brightest, the cleanest switch, the one that costs the cell least. ' +
      'The winner is kept and the rest are thrown away. It is not a shortcut around ' +
      'understanding the circuit; it is how the understanding is got.',
      'The genes themselves are not varied, because swapping a gene asks a different ' +
      'question. A library tunes an answer rather than looking for one.',
    ],
    inSplice: [
      'Plate on the bench opens a library plate. Mark two or three choices for a ' +
      'starter, a landing pad, a stopper or a tag, and it builds every combination and ' +
      'runs them all, up to eight dishes. Pick what wins: brightest, biggest switch, ' +
      'quickest, or the leanest of the ones still bright enough. Click a dish and that ' +
      'build is on the bench, with Undo still holding the old one.',
    ],
    related: ['strength', 'rbs', 'noise'],
  });

  page({
    id: 'split', section: 'control', plain: 'A protein cut in two',
    lab: 'Split proteins', unlockedIn: 38,
    summary: 'Neither half is anything. Together they fold back into the whole.',
    body: [
      'Some proteins survive being cut in half. Each piece on its own is useless, but ' +
      'put both in the same cell and they find each other and fold back into the ' +
      'working protein. Green fluorescent protein is the famous one: cut between the ' +
      'tenth and eleventh strands of its barrel, the big piece is dark and the small ' +
      'one is dark, and the two together are as green as the whole protein ever was.',
      'That is an AND gate, and it is made of protein rather than of promoters. Put ' +
      'each half behind a different switch and the cell can only answer when both ' +
      'switches have been thrown, because only then has it made both halves. Building ' +
      'the same thing out of starters takes a cascade: one switch making a blocker ' +
      'that holds a second switch shut, which is slower, leakier, and no cheaper.',
      'The same trick is how a cell is given a wire of its own. T7 RNA polymerase, ' +
      'from a phage, reads one kind of promoter that nothing in E. coli can read at ' +
      'all. Cut that polymerase in two and the wire is switched: the cell has a ' +
      'private channel that opens only when both halves are made.',
    ],
    inSplice: [
      'Whichever half there is less of sets how much whole protein there is, times ' +
      'how often a meeting works (' + CONSTANTS.splitYield + '). The halves are ' +
      'listed by the run in their own right, and the whole protein beside them. A ' +
      'starter only your own polymerase can read sits dark until the polymerase is ' +
      'assembled, and then reads harder than anything the cell owns.',
    ],
    related: ['gene', 'reporter', 'promoter', 'srna'],
  });

  page({
    id: 'maturing', section: 'cell', plain: 'A glow is made dark',
    lab: 'Fluorophore maturation', unlockedIn: 39,
    summary: 'Protein first, light afterwards. Each glow lights up at its own speed.',
    body: [
      'A ribosome finishing a glow protein has not made any light. The chain has to ' +
      'fold, and then three of its own amino acids have to react with each other and ' +
      'with oxygen to form the little ring that absorbs and gives back light. Until ' +
      'that has happened the protein is in the cell, taking up room, doing nothing ' +
      'you can see.',
      'How long it takes is a property of the protein, and the differences are large. ' +
      'The plain green of the first lessons is half lit about four minutes after it ' +
      'is made. The bright green takes fourteen. The deep red takes twenty-three, and ' +
      'the first red of all took the best part of an hour. These are measured numbers: ' +
      'Balleza, Kim and Cluzel timed sixty of them in living E. coli in 2018 and ' +
      'published the lot.',
      'Two things follow. A reading taken early is a reading of whatever has had time ' +
      'to light up, so a quick job wants a quick protein whatever the catalogue says ' +
      'about brightness. And in cells that halve every half hour, a protein slower to ' +
      'light up than the cells are to divide is being thinned out faster than it ' +
      'matures: less than half of it is ever glowing. The brightest protein on paper ' +
      'can be the dimmest in a growing flask.',
    ],
    related: ['reporter', 'gene', 'growth'],
  });

  page({
    id: 'srna', section: 'control', plain: 'Switching without a protein',
    lab: 'Small RNA regulation', unlockedIn: 37,
    summary: 'RNA that covers the landing pad of a message: fast, and almost free.',
    body: [
      'Everything a repressor does, it does the slow way. The cell has to transcribe ' +
      'the gene for it, translate the message into protein, and let enough of that ' +
      'protein pile up to cover the promoter. That is most of an hour, and it is ' +
      'paid for in ribosomes, which are the thing the cell has least of.',
      'A small RNA does not wait for any of that. It is finished the moment it is ' +
      'transcribed. It pairs with the landing pad of the message it was written ' +
      'against, and the ribosomes cannot get on, so the gene goes quiet in minutes. ' +
      'The whole of its cost is transcription. Bacteria have run their own circuits ' +
      'this way for as long as there have been bacteria; the famous ones, MicC and ' +
      'MicF, are how E. coli changes what it lets through its outer membrane.',
      'The catch is what it aims at. A repressor is written against one promoter. A ' +
      'small RNA is written against a landing pad, and every gene using that pad goes ' +
      'quiet together. Giving the gene you want silenced a pad of its own is the fix.',
      'The same trick runs backwards. Fold a landing pad over onto itself and the ' +
      'ribosomes cannot find it at all, so the gene makes nothing; then a second RNA, ' +
      'the key, pairs with the fold and opens it out. That is a gene that is off ' +
      'until another stretch of DNA says otherwise, and it is all done in RNA.',
    ],
    inSplice: [
      'A silencer needs no Volume block in front of it, because it is never ' +
      'translated. It half covers its pad at ' + CONSTANTS.srnaK + ' AU and is sharp ' +
      'about it. A locked Volume block makes nothing at all until its key RNA is ' +
      'made. A gene held shut this way is still being transcribed, so it still costs ' +
      'the cell that; what it stops costing is ribosomes, which is most of the bill.',
    ],
    related: ['rbs', 'repressor', 'burden', 'crispr'],
  });

  page({
    id: 'crispr', section: 'control', plain: 'Scissors that cannot cut',
    lab: 'CRISPR interference', unlockedIn: 24,
    summary: 'A guide points blunted scissors at any starter you name, and parks them there.',
    body: [
      'Cas9 is a protein that cuts DNA wherever a short piece of RNA tells it to. Blunt ' +
      'the cutting part and you are left with something more useful for a circuit: a ' +
      'protein that still goes exactly where it is sent and then sits there. Sitting on ' +
      'a promoter is enough to stop the polymerase getting past, which is a way of ' +
      'switching a gene off without a blocker built for it.',
      'That is the difference from everything else in the drawer. A blocker only shuts ' +
      'the promoter it evolved for. A guide can be written for any stretch of DNA at ' +
      'all, including one somebody else put in the cell, so it is the general tool ' +
      'rather than another special one.',
      'It takes both halves. A guide with nothing to carry does nothing, and the ' +
      'scissors with nowhere to go do nothing either.',
    ],
    inSplice: [
      'Guide blocks sit in a stretch like a gene, but with no landing pad, because they ' +
      'are never translated. However much of the pair can be made holds the starter ' +
      'down: ' + CONSTANTS.crisprK + ' AU of it is half blocked, and four times that is ' +
      'off. A guide naming the always-on family silences all of them at once, its own ' +
      'supply of dCas9 included if that is what is driving it.',
    ],
    related: ['repressor', 'promoter', 'gene'],
  });

  page({
    id: 'phage', section: 'cell', plain: 'Something that eats cells',
    lab: 'Bacteriophage, and the defences against them', unlockedIn: 1,
    summary: 'A virus of bacteria. Every defence in the drawer is one a real cell uses.',
    body: [
      'A phage lands on a protein sticking out of the cell, pushes its DNA in, makes a ' +
      'hundred of itself and bursts the cell open. There are more of them than anything ' +
      'else alive, and every lab that grows bacteria lives with them.',
      'Bacteria have been answering this for billions of years, and the answers are the ' +
      'tools in your drawer. Lose the protein it lands on and it has nowhere to land, ' +
      'though the cell was eating through that protein and now cannot. Keep a page of ' +
      'the phage\u2019s own DNA and cut anything that matches it: that is CRISPR, which ' +
      'is a filing system for old enemies before it is anything else. Trip a poison the ' +
      'moment something drills into you, so you die before the burst finishes and your ' +
      'neighbours live. Or mark your own DNA and shred everything unmarked.',
      'And the phage answers back. One letter changes and your page reads nothing. A ' +
      'few cells in a flask learn to land on a different protein. Some carry a small ' +
      'protein that holds the scissors shut. This never ends; it only pauses.',
    ],
    inSplice: [
      'An outbreak is solved the same way everything else here is. Your defence is ' +
      'read off the real construct, at the phage level in the water, by the engine. A ' +
      'suicide toxin on a leaky starter kills the colony in the model, because it would ' +
      'in a flask.',
      'The phage answers whatever held it last night, and each answer costs it: there ' +
      'are only three escape mutations in it. Keep up and you will see it off.',
      'Receptor loss: Lenski & Levin 1985. CRISPR: Barrangou et al. 2007. Escape ' +
      'mutants: Deveau et al. 2008. Host-range mutants: Meyer et al. 2012. ' +
      'Anti-CRISPR: Bondy-Denomy et al. 2013. Abortive infection: Lopatina, Tal & ' +
      'Sorek 2020. Restriction and modification: Arber & Linn 1969.',
    ],
    related: ['crispr', 'chassis', 'burden'],
  });

  page({
    id: 'recombinase', section: 'control', plain: 'Cutting it out for good',
    lab: 'Recombinases', unlockedIn: 25,
    summary: 'An enzyme that joins two marked places in the DNA and throws away the middle.',
    body: [
      'A recombinase is an enzyme with a taste for one short stretch of DNA, its site. ' +
      'Give it two of them and it holds both at once, joins them to each other, and the ' +
      'piece that used to sit between them is cut out and lost.',
      'That makes a different sort of memory from a latch. A latch remembers in protein, ' +
      'and protein is washed out, starved out, or diluted away as the cell grows: it has ' +
      'to keep arguing for itself. A recombinase writes the decision into the DNA, so ' +
      'there is nothing left to argue with. Every cell that comes after inherits it.',
      'The cost is that it is the one thing in the drawer you cannot take back. A cutter ' +
      'made by accident, by a promoter that leaks or by one you forgot answers to ' +
      'something, has already finished the job by the time you notice.',
    ],
    inSplice: [
      'Two sites of one family mark the stretch between them. The cutting gathers pace ' +
      'with the fourth power of how much enzyme there is, half speed at ' +
      CONSTANTS.flipK + ' AU, so a resting switch leaking a little will not fire it over ' +
      'an afternoon, and a splash of the right chemical will. Nothing in the maths ever ' +
      'puts the stretch back.',
    ],
    related: ['dna', 'construct', 'crispr'],
  });

  page({
    id: 'counting', section: 'control', plain: 'Counting what has happened',
    lab: 'Event counters', unlockedIn: 26,
    summary: 'One cut wires up the thing that answers the next splash, so a cell can tell one from two.',
    body: [
      'A cell that answers a chemical answers it every time. To tell the first splash ' +
      'from the second, the first one has to leave the cell changed, and the change has ' +
      'to be what makes the answer to the second one possible.',
      'A recombinase gives you that. Put its two sites either side of a stopper and ' +
      'nothing else: when it runs, the stopper is gone and the starter above it reads ' +
      'straight on into whatever stretch comes next. Park the second cutter there and ' +
      'it is simply not made until the first splash has been and gone.',
      'The hard part is timing rather than wiring. If the first cutter is quick, it ' +
      'clears the stopper early and the rest of the same splash drives the second ' +
      'cutter too, and the cell counts one. Slow it down until it finishes near the end ' +
      'of its own splash and the counting works.',
    ],
    inSplice: [
      'A stopper inside a cut stretch holds nothing back: its readthrough rises from ' +
      'whatever it was to 1 as the cutting finishes. A cut that takes the starter and ' +
      'the stopper together is different, because then there is nothing left to read.',
    ],
    related: ['recombinase', 'readthrough', 'terminator'],
  });

  page({
    id: 'dials', section: 'control', plain: 'Two dials, two jobs',
    lab: 'Copy number and promoter strength', unlockedIn: 28,
    summary: 'One knob sets how loud the whole circuit is, the other sets the balance inside it.',
    body: [
      'Copy number is how many of the construct the cell is carrying. Every starter on ' +
      'it reads that many times over, so turning it up makes everything louder together ' +
      'and changes nothing about the balance between one stretch and another. It is the ' +
      'volume knob.',
      'A dial in a starter is the other kind. A spacer written into that one starter ' +
      'sets off the polymerase less often and leaves the rest of the construct alone, ' +
      'so it changes the balance and barely the volume.',
      'Which is why a brief that names two numbers takes both. Get the balance with the ' +
      'spacers, then slide the copy number until the pair of them land.',
      'Copies are not free. Everything is being made that many times over, so the load ' +
      'rises with the dial, and once it is past what the cell can make the ribosomes ' +
      'are shared out: three times the copies can be half again the light rather than ' +
      'three times it. A high-copy plasmid is a real cost, not a free way of being ' +
      'brighter.',
    ],
    inSplice: [
      'The copy dial multiplies every starter\u2019s output and so the load with it. A ' +
      'spacer multiplies one starter\u2019s output, and the load is counted with it ' +
      'applied, so turning a starter down genuinely leaves more of the cell for the rest.',
    ],
    related: ['strength', 'promoter', 'burden'],
  });

  page({
    id: 'measuring', section: 'basics', plain: 'Reading the result',
    lab: 'Characterisation', unlockedIn: 2,
    summary: 'A run reports six things about a circuit, not one: a number on its own says very little.',
    body: [
      'Characterising a part means measuring what it does, and one number is never the ' +
      'whole of it. A paper on a promoter reports how strong it is, how quickly it ' +
      'answers, how much it makes when it is meant to be off, how alike the cells in ' +
      'the flask are, and what it costs the cell to carry.',
      'Output strength is how much protein there is once it has settled. Response time ' +
      'is how long it took to get most of the way there: a circuit that is right but ' +
      'slow fails a brief that is in a hurry. Background expression, also called leak, ' +
      'is the background it makes with nothing switching it on, and the on/off ratio is ' +
      'the first divided by it. A switch with a high output and a high leak is a worse ' +
      'switch than a quieter one that is properly dark.',
      'No two cells carrying the same DNA do the same thing, so reliability asks how ' +
      'many of them landed where you wanted. And every gene costs the cell: resource ' +
      'use, the load, is how much of its making the circuit is taking.',
    ],
    inSplice: [
      'Every run reports all of them under the report, with the readings behind "Why?". ' +
      'Response time is the minute the reporter first reached nine tenths of where it ' +
      'settled. Background is the same construct run again with nothing added and the ' +
      'dish left alone, so a circuit with nothing to switch reports no ratio.',
      'Reliability runs the same DNA in eight cells with a small wobble on every part, ' +
      'and the load is checked against the limit of ' + CONSTANTS.loadLimit + ', past ' +
      'which the ribosomes run out and everything slows down together.',
    ],
    related: ['au', 'noise', 'burden', 'strength'],
  });

  page({
    id: 'doseresponse', section: 'basics', plain: 'The dose-response curve',
    lab: 'Dose-response and EC50', unlockedIn: 5,
    summary: 'Vary one thing across a plate, hold the rest still, and the switch draws its own curve.',
    body: [
      'A switch is not on or off. Add a little inducer and a little comes out; add ten ' +
      'times as much and, past a point, nothing more comes out at all. Plot what comes ' +
      'out against the dose and you get an S on a log scale: flat at the bottom, a ' +
      'steep climb, flat again at the top.',
      'Three numbers describe that curve. The floor is what leaks out with nothing ' +
      'added. The ceiling is as much as the circuit will ever make. And the EC50, the ' +
      'half-maximal effective concentration, is the dose that gets you half way between ' +
      'them: the number that says how sensitive the switch is. A fourth, the Hill ' +
      'coefficient n, says how sharp the turn is — n near 1 is a slope, n of 3 or 4 ' +
      'is close to a step. Blockers that work in pairs or fours give the steeper curves.',
      'What makes a plate a measurement rather than a result is what you hold still. ' +
      'One variable moves; the warmth, the crowding, the other chemicals and the ' +
      'construct itself do not. A well with nothing added is the blank, which is the ' +
      'floor everything else is read against, and every dose is run more than once, ' +
      'because two wells of the same cells never read the same.',
    ],
    inSplice: [
      'Assay on the bench opens a plate. Pick the one thing to vary — the dose of an ' +
      'inducer, the warmth of the incubator, the copies of the circuit — how many ' +
      'wells, and how many repeats of each. The plate runs well by well and the reading ' +
      'is a curve with the spread drawn on every point and a fit laid over it.',
      'A dose sweep is fitted as a Hill curve and reports its EC50, its steepness, its ' +
      'floor and its ceiling. A warmth sweep has no threshold, so it reports where the ' +
      'cell did best instead; copies are read as a line, which bends once the load ' +
      'starts to bite. If the half-way dose falls past your highest well, the plate ' +
      'says so rather than pretending: that curve has not turned yet.',
    ],
    related: ['measuring', 'controls', 'noise', 'inducer', 'strength'],
  });

  page({
    id: 'controls', section: 'basics', plain: 'Why a plate has blanks on it',
    lab: 'Controls and replicates', unlockedIn: 6,
    summary: 'A number means nothing on its own. What it is measured against is the experiment.',
    body: [
      'Every reading is the thing you wanted plus everything else the instrument saw. A ' +
      'plate reader shows a number for an empty well, and a flask of ordinary cells ' +
      'glows faintly with no reporter in it at all. Neither has anything to do with your ' +
      'circuit, and both land in your number.',
      'So a plate carries controls. A blank is medium with no cells: take it off and you ' +
      'have removed the instrument. A negative control is the same cells carrying the ' +
      'same circuit with the reporter gene taken out: take that off as well and what is ' +
      'left is your circuit and nothing else. It differs from the sample in one gene, ' +
      'which is what makes it a control rather than a comparison.',
      'Repeats are the other half. One well per dose gives a number with no error on it, ' +
      'and a number with no error on it cannot be told from a wobble. Three wells give a ' +
      'mean and a spread, and the error bar on a figure is what lets a reader decide ' +
      'whether two points are different at all.',
      'And a strength given as a percentage only means something beside a reference ' +
      'strain read on the same plate, on the same day, by the same machine. The Anderson ' +
      'promoters are reported that way for exactly this reason.',
    ],
    inSplice: [
      'The plate reader refuses to read a plate with no blank, no negative control, ' +
      'fewer than two wells a dose or fewer than four doses, and says which is missing. ' +
      'The blank and the negative are taken off the samples for you once they are on the ' +
      'plate; without them they cannot be, which is why a tube reported off a thin plate ' +
      'is refused even when the number happens to be right.',
      'Every well is a real run of the model with its own small wobble, and the reader ' +
      'adds a dark count and a gain error on top, so two wells of the same dose never ' +
      'read the same. The error bars are measured, not drawn.',
    ],
    related: ['measuring', 'doseresponse', 'noise', 'au'],
  });

  page({
    id: 'backbone', section: 'cell', plain: 'The ring it all rides in',
    lab: 'Plasmid backbones', unlockedIn: 28,
    summary: 'A plasmid is a ring of DNA, and which ring you use sets how many copies the cell carries.',
    body: [
      'A construct is not loose in the cell. It is cloned into a plasmid: a small ring ' +
      'of DNA that the cell copies and passes on. The ring carries an origin of ' +
      'replication, and that origin decides how many copies of the ring, and so of ' +
      'everything written on it, each cell holds.',
      'The iGEM Registry ships its parts in standard backbones for exactly this reason. ' +
      'pSB1C3 is high copy (a pUC19-derived pMB1 origin, in the region of 100 to 300 ' +
      'copies), pSB3K3 is medium (p15A, 20 to 30) and pSB4K5 is low (pSC101, about ' +
      'five). The same construct is louder in the first and quieter in the last.',
    ],
    inSplice: [
      'The three rings multiply every starter on the construct at once: many 2.00 ' +
      'times, usual 1.00, few 0.40. Those are not the real copy counts, and on purpose. ' +
      'A hundred times the DNA is nowhere near a hundred times the protein, because the ' +
      'cell runs out of ribosomes long before that; the load rises with the copies, so ' +
      'a high-copy ring is heavier to carry as well as brighter. Some of that weight is ' +
      'the ring itself: copying all of that DNA every division, and keeping up the ' +
      'marker that stops the cell throwing it away, costs the cell with nothing on the ' +
      'ring switched on at all.',
      'With no ring in the construct the cell carries the usual number, which is what ' +
      'every level before this one assumed. Two rings is an error: a construct rides ' +
      'in one plasmid.',
    ],
    related: ['dials', 'burden', 'strength', 'dna'],
  });

  page({
    id: 'coculture', section: 'cell', plain: 'Two strains, one flask',
    lab: 'Co-culture', unlockedIn: 29,
    summary: 'Split a job between two cells that can only talk to each other in small molecules.',
    body: [
      'There is a limit to what one cell will carry. Past it the load bites, and a ' +
      'circuit that needs a dozen genes is a sick cell doing none of them well. The way ' +
      'round it is to stop asking one cell to do all of it.',
      'Two strains in one flask each keep their own DNA, their own reading and their ' +
      'own protein. Nothing crosses between them but small molecules: what you pour ' +
      'into the dish reaches both, and a signal one of them leaks out is read by both. ' +
      'So the only way one strain reaches the other is to call.',
      'That is enough to split a job up. One strain senses, the other reports. One ' +
      'counts, the other acts. Each carries half the load, and each can be built and ' +
      'tested on its own.',
    ],
    inSplice: [
      'A co-culture level runs your construct beside a strain the brief supplies, in ' +
      'one flask. Signals are the flask\u2019s rather than any cell\u2019s: every cell adds ' +
      'to the pool in proportion to how much of the flask it is, and every cell reads ' +
      'all of what is there. Everything else stays private to each cell.',
    ],
    related: ['quorum', 'burden', 'chassis'],
  });

  page({
    id: 'channels', section: 'control', plain: 'Somebody else\u2019s post',
    lab: 'Orthogonality', unlockedIn: 30,
    summary: 'Switches that answer different things, so two circuits can share one flask.',
    body: [
      'Two switches are orthogonal when neither one answers what the other was built ' +
      'for. It sounds obvious and it is the thing that goes wrong most: a blocker that ' +
      'also sits on a neighbouring starter, a chemical that happens to feed the cell, ' +
      'two circuits that were fine apart and useless together.',
      'There are four channels in the drawer that genuinely keep to themselves: IPTG ' +
      'with its own blocker, aTc with its, sugar on its opener, and DAPG on PhlF. ' +
      'Nothing one of them does reaches another, so four things can be asked of one ' +
      'flask without them arguing.',
      'The way to prove it is not to reason about it. Run the circuit with every other ' +
      'bottle on the rack in the dish at once and see whether it moves.',
    ],
    inSplice: [
      'PhlF is a tight blocker. On the strong starter and landing pad it shuts its ' +
      'switch so hard that DAPG cannot pull it off again: the switch needs just enough ' +
      'blocker to hold it shut and no more, which is the weak starter and the weak ' +
      'landing pad.',
    ],
    related: ['repressor', 'inducer', 'coculture'],
  });

  page({
    id: 'roundtrip', section: 'control', plain: 'There and back',
    lab: 'Two-way signalling', unlockedIn: 33,
    summary: 'Two signals, one each way, so two strains can hold a conversation.',
    body: [
      'One signal carries one direction. A cell that calls out and a cell that hears the ' +
      'call have had half a conversation: for the answer to come back, the second cell ' +
      'has to speak on something the first one can hear, and the first one must not be ' +
      'able to hear itself.',
      'That is what a second channel is for. The crowd signal goes out, the far strain ' +
      'answers on a different molecule, and the near strain carries the receiver for ' +
      'that one rather than for its own call. Each half of the round trip is an ' +
      'ordinary quorum switch; what makes it a round trip is that they do not overlap.',
      'A cell that lights up alone never made a round trip. The empty flask is the test ' +
      'that matters, because it is the one where nothing should happen.',
    ],
    inSplice: [
      'The second channel is C4-HSL, heard by RhlR through pRhl and made by rhlI, and ' +
      'it works exactly as the crowd signal does on the same numbers. LuxR cannot hear ' +
      'it and RhlR cannot hear the crowd signal, so the two conversations stay apart.',
    ],
    related: ['quorum', 'channels', 'coculture'],
  });

  page({
    id: 'sensing', section: 'control', plain: 'Reading the world', lab: 'Environmental sensing',
    unlockedIn: 3,
    summary: 'Promoters that answer where the cell is, with nothing poured in at all.',
    body: [
      'A cell is not only a bag of chemistry waiting for you to add something. It notices ' +
      'heat, cold, light, acid, how much air it has and what metals are about, and it ' +
      'changes which genes it reads in answer. Those answers are promoters, and a promoter ' +
      'that answers the world can be borrowed like any other.',
      'Real ones are everywhere. A cold-shock promoter switches on when the flask goes ' +
      'cold. A heat-sensitive blocker falls apart when it warms up, which opens the ' +
      'promoter it was holding. A light-sensing pair of proteins turns a blue lamp into ' +
      'reading. Sensors like these are how an engineered cell can be useful somewhere ' +
      'nobody is standing over it with a pipette.',
      'A sensor is not a sharp line. There is a reading it is half open at, and a width ' +
      'over which it turns: a degree or two, or a little more light. Below that band it ' +
      'still leaks a little, because no promoter is ever entirely shut.',
    ],
    inSplice: [
      'The conditions panel on the bench has a dial for every sense a part on the bench ' +
      'can read, and no dials at all when nothing reads one. A dial is where the dish is, ' +
      'not something you added, so moving it costs you nothing and no chemical shows.',
      'An untouched dish is at ' + ENVIRONMENT.temperature.default + ' ' +
      ENVIRONMENT.temperature.unit + ', in the dark.',
    ],
    related: ['promoter', 'inducer', 'activator'],
  });

  page({
    id: 'scent', section: 'cell', plain: 'A smell as the answer', lab: 'Volatile products',
    unlockedIn: 4,
    summary: 'An enzyme that leaves the flask smelling of something, read with the lid off.',
    body: [
      'Not every readout is a reading. Give a cell one enzyme and it will turn something it ' +
      'already has into a small molecule that evaporates, and the flask smells of it. The ' +
      'classic is a plant enzyme that makes methyl salicylate and its relatives: colonies ' +
      'that smell of wintergreen, or of bananas.',
      'A smell is a poor instrument and a wonderful demonstration. You cannot read a number ' +
      'off it, but anybody in the room can tell the circuit fired, with no lamp, no ' +
      'microscope and no training.',
    ],
    inSplice: [
      'Smell of bananas makes the enzyme. Around ' + Math.round(CONSTANTS.scentFull) +
      ' AU of it is a flask that smells plainly of bananas; a tenth of that is a flask you ' +
      'would have to argue about.',
    ],
    related: ['output', 'gene', 'reporter'],
  });

  page({
    id: 'debugging', section: 'basics', plain: 'Reading a circuit that fails',
    lab: 'Debugging a construct', unlockedIn: 5,
    summary: 'Work out what a broken circuit is actually doing before you change any of it.',
    body: [
      'Most of the work in a laboratory is not building something new. It is finding out ' +
      'why the thing you built does not behave, which is a different skill: you have to ' +
      'read the circuit as written and ask what it must do, rather than what it was meant ' +
      'to do.',
      'The useful habit is to run the broken thing first, at both ends of whatever it is ' +
      'supposed to answer to. A circuit that is stuck off and a circuit that is stuck on ' +
      'have different faults, and knowing which one you have rules out half the parts ' +
      'before you touch anything.',
      'Then change one thing. A fault found by changing four blocks at once is not found ' +
      'at all, because you will never know which of the four it was.',
    ],
    inSplice: [
      'A level that hands you a construct has one, deliberately, and the hints tell you ' +
      'nothing you could not have read off the blocks yourself. The band at the bottom of ' +
      'the bench and the cell panel are your instruments: run it before you mend it.',
    ],
    related: ['repressor', 'inducer', 'burden'],
  });

  page({
    id: 'quorum', section: 'control', plain: 'Cells talking to each other', lab: 'Quorum sensing',
    unlockedIn: 18,
    summary: 'A cell leaks a small molecule out, and listens for how much of it is about.',
    body: [
      'Bacteria count each other. One gene makes a small molecule that drifts out through ' +
      'the wall; a promoter elsewhere opens when enough of that molecule is around. Alone, ' +
      'a cell hears almost nothing. In a crowd, every cell adds to the signal until it ' +
      'crosses the line and the whole colony switches on together.',
      'That is how some bacteria wait until there are enough of them to be worth glowing, ' +
      'or worth attacking.',
    ],
    inSplice: [
      'Call out makes the signal, and Switch, needs the call opens on it. The signal is not ' +
      'a protein: it keeps its own books, builds up while the gene that makes it is on, and ' +
      'thins out as the colony grows. Put the caller behind a switch and the whole cascade ' +
      'waits for your chemical.',
    ],
    related: ['activator', 'output', 'inducer'],
  });

  page({
    id: 'killswitch', section: 'control', plain: 'A cell that can be stopped', lab: 'Kill switches',
    unlockedIn: 20,
    summary: 'A poison the cell makes for itself, and the antidote that holds it off.',
    body: [
      'Anything built to be let out of the lab needs a way to be stopped. The usual trick ' +
      'is a toxin gene the cell carries all along, held in check by an antidote gene. While ' +
      'the conditions you chose hold, the antidote is made and the cell lives. Take them ' +
      'away, the antidote runs out, and the toxin finishes the job.',
      'It is the one circuit where you want the output to be final.',
    ],
    inSplice: [
      'Self-destruct is the poison and Antidote holds it off, AU for AU. Past ' +
      CONSTANTS.lethal + ' AU of poison the cell does not survive, and the messages say at ' +
      'which minute it crossed. The run itself carries on: the model reports the death ' +
      'rather than simulating what follows it.',
    ],
    related: ['output', 'repressor', 'inverter'],
  });

  page({
    id: 'terminator', section: 'types', plain: 'Stoppers', lab: 'Terminators', unlockedIn: 1,
    summary: 'Where the polymerase lets go, so one stretch does not run into the next.',
    body: [
      'A terminator is a shape in the RNA that makes the polymerase fall off the DNA. ' +
      'Without one, the polymerase carries on into whatever follows and copies that too.',
      'That is why a stopper is not optional tidiness. It is what keeps two stretches ' +
      'independent, so a change to one does not quietly change the other.',
    ],
    inSplice: [
      'A stopper ends the stretch. Leave it out and you get a warning rather than an ' +
      'error, because the circuit still runs: it is just no longer tidy.',
      'No stopper is perfect. Each carries a readthrough figure, the fraction of ' +
      'polymerases that get past it.',
    ],
    related: ['readthrough', 'units', 'promoter'],
  });

  /* ------------------------------------------- switching things on and off */

  page({
    id: 'readthrough', section: 'control', plain: 'Leaky stoppers', lab: 'Readthrough',
    unlockedIn: 1,
    summary: 'The fraction of polymerases that slip past a stopper and keep reading.',
    body: [
      'Stoppers work by chance, not by rule. A strong one stops almost everything, a weak ' +
      'one lets a noticeable fraction through. Those polymerases carry on into the next ' +
      'stretch and express it a little, whether you wanted that or not.',
      'Readthrough is one of the reasons a circuit that works on paper misbehaves in a ' +
      'cell: a gene you thought was off is quietly being read from upstream.',
    ],
    inSplice: [
      'Each stopper carries a readthrough fraction. B0015, the strong one, lets ' +
      Math.round(0.02 * 100) + ' per cent through; the weak B0010 lets about 15 per cent ' +
      'through. The figures live in js/parts.js, so the numbers here and in the model are ' +
      'the same numbers.',
      'The practical upshot: if something downstream glows faintly when it should be dark, ' +
      'look at the stopper in front of it.',
    ],
    related: ['terminator', 'units', 'band'],
  });

  page({
    id: 'repressor', section: 'control', plain: 'Blockers', lab: 'Repressors', unlockedIn: 2,
    summary: 'A protein that sits on a promoter and holds it shut.',
    body: [
      'A repressor is a protein that recognises a particular promoter and binds to it, ' +
      'getting in the way of the polymerase. While it sits there, the promoter is shut.',
      'This is how a cell says no. It is also how you build a switch, because a repressor ' +
      'can be pulled off again by the right chemical.',
      'Because a repressor is itself a protein, it has to be made by a gene. So a blocker ' +
      'can be supplied by the cell you work in, or built by your own circuit.',
    ],
    inSplice: [
      'A repressed starter carries the blocker it responds to, a threshold K, and a ' +
      'steepness n. Regulation is 1 / (1 + (R / K) ^ n), where R is how much blocker is ' +
      'about, host supply and your own circuit added together.',
      'That coupling is live: a circuit that makes its own blocker shuts its own starter ' +
      'while it runs, which is exactly what lesson five is about.',
    ],
    related: ['inducer', 'inverter', 'chassis', 'promoter'],
  });

  page({
    id: 'inducer', section: 'control', plain: 'Chemicals that open a switch', lab: 'Inducers',
    unlockedIn: 2,
    summary: 'A small molecule that pulls a blocker off its promoter.',
    body: [
      'An inducer is a small chemical that binds the blocker protein and changes its ' +
      'shape, so it can no longer hold the promoter. Add the chemical and the promoter ' +
      'opens; wash it out and the blocker goes back on.',
      'Because the chemical comes from outside the cell, it is a handle you hold: the cell ' +
      'does one thing until you decide otherwise.',
    ],
    inSplice: [
      'Each chemical carries Ki, the amount that takes away a useful share of the blocker. ' +
      'Free blocker is R / (1 + (I / Ki) ^ ' + CONSTANTS.inducerHill + '), where I is how ' +
      'much chemical you added.',
      'Set a chemical before you press Run. The run remembers what was in it, which is how ' +
      'a lesson can tell that one unchanged construct was dark one way and lit the other.',
    ],
    related: ['repressor', 'dose', 'activator'],
  });

  page({
    id: 'activator', section: 'control', plain: 'Switches that need a signal', lab: 'Activators',
    unlockedIn: 4,
    summary: 'The other way round: the promoter stays shut until a signal arrives.',
    body: [
      'Some promoters are not blocked but simply inactive. They need a helper protein, an ' +
      'activator, which only works once it has bound its signal, often a sugar. No signal, ' +
      'no reading.',
      'A blocked promoter and an activated one both give you a switch, but they fail in ' +
      'opposite directions. A blocked one leaks when the blocker runs short. An activated ' +
      'one is dark by default, which is safer when something should start off.',
    ],
    inSplice: [
      'Regulation of an activated starter is (S / Ks) ^ n / (1 + (S / Ks) ^ n), where S is ' +
      'the signal you added. The cell already makes the helper protein AraC, so the sugar ' +
      'switch needs no extra part from you.',
    ],
    related: ['repressor', 'inducer', 'dose'],
  });

  page({
    id: 'dose', section: 'control', plain: 'How much you add', lab: 'Dose response', unlockedIn: 2,
    summary: 'A switch is not just on or off. How much chemical you add sets how far it opens.',
    body: [
      'Add a little inducer and a promoter opens a little. Add plenty and it opens nearly ' +
      'all the way. Plot output against dose and you get an S-shaped curve: flat at the ' +
      'bottom, steep through the middle, flat again once the promoter is as open as it can ' +
      'be.',
      'Two numbers describe that curve. The threshold says where the steep part sits, and ' +
      'the steepness says how sharp the change is. A steep switch behaves like a toggle; a ' +
      'shallow one behaves like a dial.',
    ],
    inSplice: [
      'The chemical buttons add a sensible full dose. Open Fine control to set any amount ' +
      'with the sliders, run the same construct at several doses, and watch the final ' +
      'level climb.',
      'The steepness n is 2 everywhere in Splice, which is steep enough to feel like a ' +
      'switch and shallow enough that a middling dose lands between on and off.',
    ],
    related: ['inducer', 'activator', 'band'],
  });

  page({
    id: 'band', section: 'control', plain: 'Hitting a band', lab: 'Target bands', unlockedIn: 1,
    summary: 'Sometimes the job is not as much as possible but a particular amount.',
    body: [
      'More is not always better. Too much of a protein poisons a cell, wastes its ' +
      'resources, or swamps the next step of a circuit. Real design briefs usually ask for ' +
      'an amount within a range, not a maximum.',
      'Hitting a range means tuning rather than piling on: a weaker starter, a weaker ' +
      'landing pad, a smaller dose, or a leakier stopper feeding a little through.',
    ],
    inSplice: [
      'An objective that names a range wants the final level between its two figures. ' +
      'Change one block at a time and run again. Starters and Volume blocks come in ' +
      'strong, medium and weak, which between them cover a wide span.',
    ],
    related: ['strength', 'dose', 'au'],
  });

  page({
    id: 'inverter', section: 'control', plain: 'Making a NOT gate', lab: 'Inverters', unlockedIn: 5,
    summary: 'Drive a blocker with one signal and you have flipped the answer.',
    body: [
      'Put a blocker gene under one promoter, and put the thing you care about under the ' +
      'promoter that blocker shuts. Now a signal that makes plenty of blocker turns the ' +
      'output off, and no signal leaves it on. Input high, output low: that is a NOT gate.',
      'Inverters matter because once you can invert, you can combine. Nearly every larger ' +
      'genetic circuit is built from a handful of inverters wired together.',
    ],
    inSplice: [
      'Build it as two stretches: one that makes the blocker, one that the blocker shuts. ' +
      'How much blocker you make is the whole game. Too much and the chemical cannot pull ' +
      'enough off, so drive the blocker gene with weak parts and keep the strong ones for ' +
      'the output.',
    ],
    related: ['repressor', 'inducer', 'units', 'burden'],
  });

  page({
    id: 'degradation', section: 'control', plain: 'Spoiling on purpose',
    lab: 'Degradation tags', unlockedIn: 11,
    summary: 'A tag on the end of a protein marks it for destruction, so it clears fast.',
    body: [
      'A protein that nothing destroys still goes away, slowly, because the cell keeps ' +
      'growing and each new cell carries half as much. That takes about half an hour ' +
      'here, which is a long time to wait for a circuit to change its mind.',
      'A degradation tag is a short tail added to the protein that the cell reads as ' +
      'rubbish, so it is taken apart in minutes rather than hours. The real ones are the ' +
      'ssrA family, and they come in strengths.',
      'Speed is the point, not level. A tagged protein sits lower because it is cleared ' +
      'faster, and that lower level is reached sooner and dropped sooner, which is what ' +
      'lets one part of a circuit answer another in time to matter.',
    ],
    inSplice: [
      'A tag goes straight after the gene it marks. The gene then loses its protein at ' +
      'ln 2 divided by the tag half life instead of at kdp, and every other gene keeps ' +
      'its own rate: a tagged copy and a plain copy of one gene are held apart.',
      'Without a tag a blocker never falls far enough to let a starter open again, which ' +
      'is why the NOT gate, the latch and the blinker all need one.',
    ],
    related: ['inverter', 'repressor', 'gene', 'latch', 'oscillator'],
  });

  page({
    id: 'latch', section: 'control', plain: 'Picking a side', lab: 'Toggle switches',
    unlockedIn: 13,
    summary: 'Two blockers that shut each other, so the cell settles into one of two states.',
    body: [
      'Put two blockers in the way of each other: the first shuts the starter that makes ' +
      'the second, and the second shuts the starter that makes the first. Whichever gets ' +
      'ahead stays ahead, so the cell picks a side.',
      'That is a memory, in the sense that matters to a cell: the state is held by the ' +
      'circuit rather than by whatever is in the medium, and a chemical is only needed to ' +
      'flip it.',
    ],
    inSplice: [
      'Both blockers need tags, or neither side ever lets go. Hang a colour off each ' +
      'side and the cell tells you which one won.',
    ],
    related: ['repressor', 'degradation', 'inducer', 'inverter'],
  });

  page({
    id: 'oscillator', section: 'control', plain: 'Making it blink', lab: 'Oscillators',
    unlockedIn: 14,
    summary: 'Three blockers in a ring never settle, so the light keeps time.',
    body: [
      'Two blockers hold each other down and stop. Three in a ring cannot: the first ' +
      'shuts the second, the second shuts the third, and the third shuts the first, so ' +
      'each one rises as the one before it clears. The pattern chases itself round.',
      'The published version is the repressilator, built in 2000 from three repressors ' +
      'and a reporter. It blinks because the proteins are destroyed fast enough to fall ' +
      'away before the next one is needed.',
    ],
    inSplice: [
      'The ring needs all three blockers tagged. Untagged ones are too slow to come ' +
      'round inside one run, and the fastest tag damps the ring instead of driving it, so ' +
      'the middle tag is the one that keeps time.',
      'It is a heavy circuit: three stretches plus a reporter is well over the burden ' +
      'line, and a real cell carrying it would grow slowly.',
    ],
    related: ['repressor', 'degradation', 'latch', 'burden'],
  });

  /* ---------------------------------------------------------------- the cell */

  page({
    id: 'chassis', section: 'cell', plain: 'The cell you build in', lab: 'The chassis',
    unlockedIn: 1,
    summary: 'Your circuit runs inside a living cell that already has plans of its own.',
    body: [
      'The host cell, or chassis, is not an empty box. It grows, divides, and already ' +
      'makes thousands of proteins, some of which your circuit will meet. Which host you ' +
      'pick changes what your construct does, without a single block changing.',
      'In particular, a blocker the host already makes will shut your promoter from the ' +
      'moment you put it in, and a blocker the host does not make leaves that promoter ' +
      'wide open.',
    ],
    inSplice: [
      HOST.name + '. ' + HOST.notes.join(' '),
      'That is why the aTc switch glows on its own until you make TetR yourself, and why ' +
      'the IPTG switch starts shut. Both are stated in the cell panel rather than hidden.',
    ],
    related: ['repressor', 'burden', 'inverter'],
  });

  page({
    id: 'minimal', section: 'cell', plain: 'The smallest cell', lab: 'Minimal genomes',
    unlockedIn: 1,
    summary: 'How few genes can a living cell get away with? Someone went and measured it.',
    body: [
      'Every cell you work in carries hundreds of genes nobody chose. Some it cannot live ' +
      'without, some it only needs in order to grow at a decent speed, and some are the ' +
      'remains of old infections and jumping genes it has simply never thrown out.',
      'J. Craig Venter\u2019s institute built a Mycoplasma genome from chemicals in 2010 and then ' +
      'spent six years taking genes out of it. The answer, JCVI-syn3.0, is 531 kilobases and ' +
      '473 genes: the smallest genome of anything that grows on its own. It doubles in about ' +
      'three hours where the cell it came from took one, and 149 of its genes have no known ' +
      'function at all.',
      'Their first design, drawn up from what the literature said was essential, did not live. ' +
      'Essentiality had to be measured gene by gene with transposons, which is also how they ' +
      'found the middle class: quasi-essential genes, which a cell can lose and survive, but ' +
      'not thrive. And when syn3.0 turned out to grow into filaments and sacs instead of ' +
      'dividing neatly, seven genes had to go back in. Two of those seven were genes nobody ' +
      'had a name for.',
    ],
    inSplice: [
      'The design board in the corner office is that work, in clusters rather than single ' +
      'genes. Cut what the cell can spare, screen the unknowns before you gamble on them, and ' +
      'transplant the design to see whether anything grows.',
      'Gibson et al. 2010 Science 329:52; Hutchison et al. 2016 Science 351:aad6253; ' +
      'Pelletier et al. 2021 Cell 184:2430; P\u00f3sfai et al. 2006 Science 312:1044.',
    ],
    related: ['chassis', 'burden'],
  });

  page({
    id: 'burden', section: 'cell', plain: 'Load on the cell', lab: 'Metabolic burden',
    unlockedIn: 1,
    summary: 'Making protein costs the cell. Ask for too much and it grows badly.',
    body: [
      'A cell has a fixed supply of ribosomes, building blocks and energy. Anything your ' +
      'circuit uses is taken from the cell. Push hard enough and it grows slowly, loses ' +
      'the construct, or mutates it to stop the drain.',
      'This is the limit experienced designers respect first. A circuit that works in a ' +
      'sick cell is not a working circuit.',
    ],
    inSplice: [
      'Load is the sum over genes of the starter strength times the landing pad strength. ' +
      'Above ' + CONSTANTS.burdenLimit + ' you get a warning that a real cell would grow ' +
      'slowly.',
      'Above ' + CONSTANTS.loadLimit + ' it stops being a warning. The ribosomes are ' +
      'shared out from there on, and everything is made more slowly in proportion: at a ' +
      'load of ' + (CONSTANTS.loadLimit * 2) + ' every gene runs at half speed, its own ' +
      'reporter included. The total the cell can make is capped, so more of one thing is ' +
      'less of everything else. The run line says so whenever it is happening.',
      'The load is counted as it stands rather than as the drawer adds it up: a gene ' +
      'that is being held shut costs nothing while it is shut. The ring is the ' +
      'exception: a high-copy one is work to carry whether anything on it speaks or not.',
      'If you are over, ask whether every gene truly needs the strong parts. A blocker ' +
      'rarely does.',
      'Both limits move with the cell you are working in. Trim its genome on the design ' +
      'board and it is no longer reading hundreds of genes it does not need, so the ' +
      'ribosomes and the energy that were going there are yours: a quarter more room at ' +
      'the size of JCVI-syn3.0.',
    ],
    related: ['rbs', 'strength', 'chassis'],
  });

  page({
    id: 'allocation', section: 'cell', plain: 'What the cell can afford',
    lab: 'Proteome allocation and the growth laws', unlockedIn: 45,
    summary: 'The ribosomes and your circuit are made of the same protein, and there is only so much.',
    body: [
      'A cell is not a bench with a supply cupboard. It is one fixed amount of protein, ' +
      'remade every generation. Roughly half of it is housekeeping it cannot do without. ' +
      'What is left is shared between the ribosomes \u2014 the protein that makes protein \u2014 ' +
      'and anything else, your circuit included.',
      'Two measurements tie that sharing-out to how fast the cells grow. Starve a culture ' +
      'and the ribosome share falls in step with the growth rate; drug its ribosomes and it ' +
      'rises. Put the two together and the cell sits where they cross, which is the most it ' +
      'can grow on the food it has.',
      'The consequence is the one that matters at the bench: force useless protein into a ' +
      'cell and the growth rate falls in a straight line, hitting zero at about half the ' +
      'cell. Nothing about your circuit changes that. It is arithmetic about one pot.',
    ],
    inSplice: [
      'The strip under the meter is that pot: the housekeeping share, the ribosomes, and ' +
      'your circuit. The load the drawer measures is turned into a share of the cell at ' +
      CONSTANTS.loadShare + ' per unit, so the old hard limit of ' + CONSTANTS.loadLimit +
      ' is about half the room there is.',
      'From chapter nine on, that share is what slows the cell, in place of the old line ' +
      'at ' + CONSTANTS.loadLimit + '. Growth sets how fast an untagged protein is diluted ' +
      'away, so a heavy circuit makes MORE protein per cell and fewer cells to hold it. ' +
      'The flask is where that trade is settled.',
      'Measured by Scott, Gunderson, Mateescu, Zhang & Hwa (Science 330:1099, 2010) and ' +
      'put in this two-law form by Scott, Klumpp, Mateescu & Hwa (Molecular Systems ' +
      'Biology 10:747, 2014). What a circuit costs a real cell was measured by Ceroni, ' +
      'Algar, Stan & Ellis (Nature Methods 12:415, 2015).',
      'The numbers are measured ones: \u03b3 = ' + CONSTANTS.gammaFull + ' per hour for a ' +
      'ribosome flat out, \u03bd between ' + CONSTANTS.nuPoor + ' and ' + CONSTANTS.nuRich +
      ' per hour for food from salts to broth, an idle ribosome share of ' + CONSTANTS.phiR0 +
      ', and ' + CONSTANTS.phiMax + ' of the cell to share out.',
    ],
    related: ['burden', 'growth', 'food'],
  });

  page({
    id: 'food', section: 'cell', plain: 'What there is to eat',
    lab: 'Nutrient quality and growth rate', unlockedIn: 45,
    summary: 'Poor food means fewer ribosomes, so everything is made more slowly.',
    body: [
      'A cell in rich broth doubles in about half an hour. The same cell on minimal salts ' +
      'with one poor sugar takes an hour or more, and it is not being lazy: it keeps fewer ' +
      'ribosomes, because there is no point owning machinery it cannot supply.',
      'So the medium is part of your design. A gene that was plenty bright in broth is ' +
      'read more slowly on salts \u2014 and at the same time the cells divide more slowly, ' +
      'which throws less of the protein away, so some of it comes back. Which way it goes ' +
      'depends on the gene, and a real bench measures it rather than guessing.',
    ],
    inSplice: [
      'The food dial is how much there is to eat, 1 being broth out of the bottle and ' +
      'about 0.08 being salts with one poor sugar. It follows Monod\u2019s curve, so plenty ' +
      'is plenty and it falls away sharply at the bottom.',
      'A run in broth is exactly the run it always was: every constant in the game was ' +
      'measured in one, so broth with an empty cell is where both factors are 1.',
      'The curve is Monod\u2019s (Annual Review of Microbiology 3:371, 1949). Which way a ' +
      'given gene moves when the cells slow down was worked out by Klumpp, Zhang & Hwa ' +
      '(Cell 139:1366, 2009).',
    ],
    related: ['allocation', 'growth', 'stationary'],
  });

  page({
    id: 'stationary', section: 'cell', plain: 'When the flask stops',
    lab: 'Batch culture and the stringent response', unlockedIn: 47,
    summary: 'Lag, growth, slowing, stopped: a flask does all four on its own.',
    body: [
      'Pour an overnight culture into fresh broth and nothing happens for a while. The ' +
      'cells came out of a flask with nothing left to eat, so their ribosomes were taken ' +
      'down, and they cannot grow until they have built them again. That wait is the lag ' +
      'phase, and a heavier circuit makes it longer.',
      'Then the culture grows, doubling steadily, until the food runs low. It slows, and ' +
      'it stops. A stopped cell is not a dead one: it throws nothing away, so anything it ' +
      'made piles up, and it reads a whole set of genes it ignores while it is growing.',
      'The alarm molecule behind all of it is ppGpp, made the moment a ribosome stalls on ' +
      'an empty codon. It holds ribosome synthesis down while there is nothing to eat, ' +
      'which is why the lag is a wait and not a standing start.',
    ],
    inSplice: [
      'The flask is grown from the same two laws as the strip, so the four phases are not ' +
      'drawn in: the lag comes out of the ribosomes being rebuilt, and stationary phase ' +
      'out of the food being eaten.',
      'Switch, needs hunger is the promoter of osmY, which a real cell reads only once it ' +
      'has stopped growing. On the flask level it is the only honest way to answer.',
      'Phases after Monod (Annual Review of Microbiology 3:371, 1949); the alarm molecule ' +
      'after Potrykus & Cashel (Annual Review of Microbiology 62:35, 2008); osmY after Yim ' +
      '& Villarejo (Journal of Bacteriology 174:3637, 1992), Registry BBa_J45992.',
    ],
    related: ['allocation', 'food', 'growth'],
  });

  page({
    id: 'growth', section: 'cell', plain: 'Where the protein goes',
    lab: 'Growth-rate dilution', unlockedIn: 3,
    summary: 'An untagged protein is never destroyed. It is shared out between daughter cells.',
    body: [
      'A cell does not tidy up. Most proteins are stable for far longer than the cell ' +
      'itself lasts, so the level of one settles not because it is being destroyed but ' +
      'because the cell keeps dividing and each daughter inherits half of it. That is ' +
      'dilution by growth, and for an untagged protein it is the whole of the loss.',
      'So the rate a protein is lost at is a fact about the culture, not about the ' +
      'protein. Anything that changes how fast the cells divide changes every level in ' +
      'the cell. Cold is the usual one. Bacterial growth rate follows a square-root law ' +
      'in temperature (Ratkowsky and colleagues, Journal of Bacteriology 149:1, 1982): a ' +
      'long slow climb up from about 5°C, a peak near 40, and a short sharp fall to a ' +
      'stop around 47.',
      'A spoiling tag changes the sums. A protease chews a tagged protein up whether the ' +
      'cell is dividing or not, and far faster than dividing would, so a tagged protein ' +
      'barely notices the temperature while an untagged one on the same construct piles ' +
      'up two or three times higher in the cold room.',
    ],
    inSplice: [
      'Every run reports the growth rate as a share of the rate at 37°C: about 0.39 at ' +
      '25°C, 0.61 at 30, 1.00 at 37, 1.20 at 41. The untagged half of a protein\u2019s ' +
      'loss is multiplied by it.',
      'Two things follow, and both are worth using. In the cold a circuit lands higher ' +
      'than the brief\u2019s numbers, and it takes two or three times as long to get ' +
      'there, so a four-hour run in the cold room stops well short of settled.',
      'The run line says what the temperature did whenever the dish is not at 37°C.',
    ],
    related: ['degradation', 'chassis', 'sensing', 'burden'],
  });

  page({
    id: 'reporter', section: 'cell', plain: 'Glowing proteins', lab: 'Reporters', unlockedIn: 1,
    summary: 'A protein you can see, standing in for the one you care about.',
    body: [
      'Most proteins give away nothing about how much of them there is. A reporter does: ' +
      'green fluorescent protein glows green under blue light, and the brightness tracks ' +
      'how much is there.',
      'So reporters are measuring instruments. Put one where the protein you care about ' +
      'would go, and the glow tells you whether your promoter, your landing pad, or your ' +
      'switch is doing what you hoped.',
    ],
    inSplice: [
      'Green glow and Red glow are reporters, so the cell panel colours itself with them ' +
      'and the objectives are written in AU of reporter. Blockers are not reporters: you ' +
      'see their effect rather than the protein itself.',
    ],
    related: ['gene', 'au', 'expression'],
  });

  page({
    id: 'bioprospecting', section: 'cell', plain: 'Finding parts outdoors',
    lab: 'Bioprospecting', unlockedIn: 1,
    summary: 'Nobody designed the first of anything. Somebody went and found it.',
    body: [
      'Every part in the drawer was taken out of something living. The green glow came out of a ' +
      'jellyfish, the first switch out of the gut bacterium that eats milk sugar, the scissors out ' +
      'of a defence that bacteria use against viruses. None of it was invented. It was found, ' +
      'measured, and written down so the next person could use it.',
      'Which means the way to get a part nobody has is to go where nobody has looked. Swab a ' +
      'place, put what you lifted on a plate with something it might eat, and wait. Most plates ' +
      'come up with the same few hardy things, or with nothing at all. Now and then one comes up ' +
      'with an organism that solved a problem you have.',
      'The hard part is not the swab, it is the question: what would have to be true of a place ' +
      'for something there to carry the trick you want? Cold water for a cold-loving promoter. ' +
      'Poisoned ground for a sensor that feels the poison. A heap that warms itself for a ' +
      'thermometer. You are not looking for an organism, you are looking for a pressure.',
    ],
    inSplice: [
      'The swab spots round the campus each hold their own mixture, and the plates grow overnight ' +
      'while you sleep. What you find goes in the field notes in the corridor, and anything a ' +
      'strain carries goes straight into your drawer. Some people on the campus know a spot ' +
      'better than you do, and will say so if you ask.',
    ],
    related: ['chassis', 'reporter', 'promoter'],
  });

  page({
    id: 'strength', section: 'cell', plain: 'Strong, medium and weak', lab: 'Tuning by part choice',
    unlockedIn: 1,
    summary: 'Two dials set how much protein you get: the starter and the landing pad.',
    body: [
      'Output is roughly the starter strength multiplied by the landing pad strength. The ' +
      'starter sets how many copies of mRNA exist; the landing pad sets how much protein ' +
      'comes off each copy.',
      'Because they multiply, a weak starter with a strong pad can land in the same place ' +
      'as a strong starter with a weak pad, but they are not the same circuit: the first ' +
      'makes fewer mRNA copies, so it is cheaper for the cell and quieter.',
    ],
    inSplice: [
      'Starters run from ' + 0.06 + ' to ' + 1.2 + ' times full speed and landing pads ' +
      'from 0.07 to 1.00, so the two together span more than two hundredfold. The ' +
      'strongest pair settles near ' + FULL + ' AU.',
      'Change one block, run, and compare. That habit of changing one thing at a time is ' +
      'the whole method.',
    ],
    related: ['promoter', 'rbs', 'burden', 'band'],
  });

  /* ------------------------------------------------------------- the factory */

  page({
    id: 'pathway', section: 'cell', plain: 'A chain of enzymes', lab: 'Metabolic pathways',
    unlockedIn: 40,
    summary: 'Genes that make nothing you can read, and together make something worth having.',
    body: [
      'An enzyme does not glow, block or signal. It takes one molecule and hands back ' +
      'another, and the only sign it worked is that the cell now holds something it did ' +
      'not hold before. Put several in a row, each taking what the one before it made, ' +
      'and you have a pathway: a production line, inside a cell, built out of DNA.',
      'This is most of industrial biology. Insulin, artemisinin for malaria, the ' +
      'indigo in denim, the vitamin in a fortified loaf: in each case somebody took a ' +
      'chain of enzymes out of the organism that invented it and put it into one that ' +
      'grows fast in a tank.',
      'Nothing in the cell knows the chain is a chain. Each enzyme simply works on ' +
      'whatever it recognises, so the pathway is an accident of what you expressed, ' +
      'and leaving a step out does not raise an error: it leaves a molecule with ' +
      'nowhere to go.',
    ],
    inSplice: [
      'An enzyme part names what it takes and what it makes. The pathway panel under a ' +
      'run draws whatever chain your enzymes joined up, and the arrow between two ' +
      'molecules is as thick as the flow through that step.',
      'A reaction runs at its kcat times how much of the enzyme the cell holds, times ' +
      'how full its hands are: S / (Km + S), after Michaelis and Menten, 1913. So the ' +
      'enzyme sets the ceiling and the pool in front of it decides how close you get.',
    ],
    related: ['output', 'gene', 'purity', 'pileup'],
  });

  page({
    id: 'purity', section: 'cell', plain: 'Yield and purity', lab: 'Yield, titre and purity',
    unlockedIn: 40,
    summary: 'How much the batch made, and how much of it is the thing you wanted.',
    body: [
      'A factory is judged on two numbers that pull against each other. Yield is how ' +
      'much came out. Purity is what share of it is the product and not some near ' +
      'relative, and a buyer cares about the second as much as the first, because ' +
      'separating two similar molecules costs more than making them did.',
      'Purity is usually decided at a branch point: one molecule that two enzymes both ' +
      'recognise. Whichever works faster on it at the concentration it is sitting at ' +
      'takes the larger share, so the split is set by how loudly each gene is read, not ' +
      'by which one you meant.',
    ],
    inSplice: [
      'The batch reports every product it ended with. Purity is the biggest one\u2019s ' +
      'share of the lot, and a dye order asks for a share as well as an amount.',
      'Turning the last step down raises purity and lowers yield. Both are scored, which ' +
      'is the whole of chapter eight.',
    ],
    related: ['pathway', 'strength', 'pileup'],
  });

  page({
    id: 'pileup', section: 'cell', plain: 'When something piles up', lab: 'Intermediate toxicity',
    unlockedIn: 42,
    summary: 'A step that cannot keep up leaves the cell holding something that harms it.',
    body: [
      'Build the front of a pathway too strongly and the molecule in the middle has ' +
      'nowhere to go. Many intermediates are reactive, which is why they are ' +
      'intermediates: a cell holding too much of one grows slowly, and a slow culture ' +
      'makes less of everything, so a louder gene can mean a smaller batch.',
      'Real pathway engineering is mostly this problem. The fix is never one gene at ' +
      'full volume: it is matching each step to the one after it, so nothing waits.',
    ],
    inSplice: [
      'A molecule with a line marked on it poisons the cell above that line, and the ' +
      'whole factory slows in proportion to how far over it sits. The pathway panel ' +
      'marks the pool in red.',
      'Two ways out of a pile-up: quieten the step feeding it, or strengthen the step ' +
      'draining it. They do not cost the cell the same.',
    ],
    related: ['pathway', 'burden', 'purity'],
  });

  page({
    id: 'feedstock', section: 'cell', plain: 'Feeding the chain', lab: 'Precursor supply',
    unlockedIn: 43,
    summary: 'A pathway can only be as big as what it is built out of.',
    body: [
      'Every chain starts from something the cell already makes for its own purposes, ' +
      'and it was not making much of it for you. Industrially this is the first wall ' +
      'anyone hits: the enzymes are fine, the precursor is not there. The answers are ' +
      'to feed it in, or to re-engineer the cell\u2019s own supply of it.',
      'Two pathways off one precursor compete, and the faster one wins most of it. ' +
      'Making both at once means either feeding more or deliberately slowing the ' +
      'greedier chain.',
    ],
    inSplice: [
      'Tryptophan is a dial on the dish rather than a switch: it raises the supply the ' +
      'dye chains run on, and nothing else about the circuit.',
      'The violacein chain and the indigo chain both start from it, which is why an ' +
      'order for both is an order for more food.',
    ],
    related: ['pathway', 'purity', 'chassis'],
  });

  /* -------------------------------------------- pages built from the parts data

   One page per part and per chemical, so the figures on the page are the figures the
   model uses. A part added to js/parts.js gets a page with no further work.
  */

  function promoterHow(part) {
    const r = part.regulation;
    if (r.kind === 'constitutive') {
      return 'Always on. Nothing regulates it, so it reads at ' + part.pmax +
        ' times full speed whatever else is happening.';
    }
    if (r.kind === 'repressed') {
      return 'Held shut by the ' + r.blocker + ' blocker. Regulation is 1 / (1 + (R / ' +
        r.K + ') ^ ' + r.n + '), where R is how much ' + r.blocker + ' is about. Full ' +
        'speed is ' + part.pmax + '.';
    }
    if (r.kind === 'sensed') {
      const spec = ENVIRONMENT[r.sense] || { plain: r.sense, unit: '', default: 0 };
      const unit = spec.unit ? ' ' + spec.unit : '';
      const way = r.direction === 'down' ? 'falls below' : 'climbs past';
      return 'Reads the world rather than the dish: it opens as ' + spec.plain.toLowerCase() +
        ' ' + way + ' ' + r.at + unit + '. Regulation is ' + (r.leak || 0) + ' + ' +
        (1 - (r.leak || 0)).toFixed(2) + ' / (1 + e ^ (' +
        (r.direction === 'down' ? '(V - ' + r.at + ')' : '-(V - ' + r.at + ')') +
        ' / ' + r.width + ')), where V is the reading. Full speed is ' + part.pmax +
        '. An untouched dish sits at ' + spec.default + unit + '.';
    }
    if (r.kind === 'coactivated') {
      const chem = INDUCERS[r.inducer] ? INDUCERS[r.inducer].lab : r.inducer;
      return 'Takes two things at once: the ' + r.activator + ' helper, which the cell ' +
        'does not make for you, and ' + chem + '. The signal makes the helper active, ' +
        'A* = A times (S / ' + r.Ks + ') ^ ' + r.n + ' / (1 + (S / ' + r.Ks + ') ^ ' +
        r.n + '), and the active helper opens the promoter, (A* / ' + r.Ka + ') ^ ' +
        r.n + ' / (1 + (A* / ' + r.Ka + ') ^ ' + r.n + '). Full speed is ' + part.pmax + '.';
    }
    return 'Switched on by ' + (INDUCERS[r.inducer] ? INDUCERS[r.inducer].lab : r.inducer) +
      '. Regulation is (S / ' + r.Ks + ') ^ ' + r.n + ' / (1 + (S / ' + r.Ks + ') ^ ' +
      r.n + '). Full speed is ' + part.pmax + '.';
  }

  function partPage(part) {
    const body = [part.desc];
    const inSplice = [];
    const related = [];

    if (part.type === 'promoter') {
      body.push(promoterHow(part));
      inSplice.push('On its own with the strong B0034 landing pad and nothing holding it ' +
        'back, this starter settles near ' + Math.round(steadyProtein(part.pmax, 1)) +
        ' AU of protein.');
      related.push('promoter');
      if (part.regulation.kind === 'repressed') related.push('repressor', 'inducer');
      if (part.regulation.kind === 'activated') related.push('activator');
      if (part.regulation.kind === 'sensed') related.push('sensing');
      if (part.regulation.kind === 'coactivated') related.push('activator', 'inducer', 'gene');
      related.push('strength');
    } else if (part.type === 'rbs') {
      body.push('Strength ' + part.strength.toFixed(2) + ', measured against B0034 at ' +
        '1.00. Protein made per mRNA per minute is ' + CONSTANTS.ktl + ' times that.');
      inSplice.push('Behind the strong always-on starter J23119 this landing pad settles ' +
        'near ' + Math.round(steadyProtein(1, part.strength)) + ' AU.');
      related.push('rbs', 'strength', 'burden');
    } else if (part.type === 'cds') {
      if (part.reporter) {
        body.push('A reporter, so you can see how much of it there is. The cell panel ' +
          'colours itself with it and objectives are written in AU of it.');
        if (typeof part.brightness === 'number' && part.brightness !== 1) {
          body.push('Brightness ' + part.brightness.toFixed(2) + ', against the original ' +
            'green at 1.00, so the same amount of reading gives ' +
            (part.brightness > 1 ? 'more' : 'less') + ' light: ' +
            Math.round(part.brightness * 100) + ' AU where the original gives 100.');
        }
      } else if (part.flips) {
        body.push('Not a reporter and not a blocker: an enzyme that works on the DNA ' +
          'itself. It takes hold of its own two landing sites, joins them to each ' +
          'other, and the stretch that lay between them is cut out and lost.');
        body.push('It ignores every site but its own family\u2019s, and once it has run ' +
          'there is nothing to undo: no wash, and no amount of waiting, brings the ' +
          'stretch back.');
      } else if (part.activates) {
        body.push('Not a reporter, and not a blocker either. It is an opener: with its ' +
          'signal on it, it switches on every starter that answers to ' + part.activates +
          '. Without the signal it does nothing, and without it the signal does nothing.');
      } else {
        body.push('Not a reporter. You see what it does rather than the protein itself: ' +
          'it shuts every starter that answers to ' + part.blocks + '.');
      }
      inSplice.push('Tracked in the simulation as ' + part.protein + '. Two copies of ' +
        'this gene feed the same pool, so their output adds up.');
      related.push('gene',
        part.reporter ? 'reporter'
          : part.flips ? 'recombinase'
            : part.activates ? 'activator' : 'repressor',
        'rbs');
    } else if (part.type === 'guide') {
      const names = [].concat(part.target || []);
      body.push('A short piece of RNA. It is never translated, so it needs no landing ' +
        'pad in front of it: being made is the whole of what it does.');
      body.push(names.length === 1
        ? 'It names ' + names[0] + ', and parks dCas9 there.'
        : 'It names ' + names.length + ' starters at once, because they share the stretch ' +
          'it reads: ' + names.join(', ') + '.');
      inSplice.push('Guided dCas9 half blocks a starter at ' + CONSTANTS.crisprK +
        ' AU of the pair, and a starter with nothing aimed at it is left exactly as it was. ' +
        'Both halves are needed: a guide with no dCas9 silences nothing.');
      related.push('crispr', 'promoter', 'repressor');
    } else if (part.type === 'cds' && part.half) {
      body.push('Half of ' + part.half.of + ', and nothing on its own: it does not ' +
        'fold into anything that works until the other half is made in the same cell.');
      inSplice.push('Whichever half there is less of sets how much whole protein ' +
        'there is, times ' + CONSTANTS.splitYield + ' for how often a meeting works. ' +
        'Behind two different switches, the two halves are an AND gate with no clever ' +
        'starter in it.');
      related.push('split', 'gene', 'rbs');
    } else if (part.type === 'srna') {
      const names = [].concat(part.target || []);
      body.push('A short piece of RNA. It is never translated, so it needs no landing ' +
        'pad in front of it: being made is the whole of what it does.');
      body.push(part.opens
        ? 'It opens ' + names.join(', ') + ', which is folded shut and makes nothing ' +
          'until this is about.'
        : 'It pairs with ' + names.join(', ') + ', so no ribosome can land there. ' +
          'Every gene using that pad goes quiet together.');
      inSplice.push('Half of the pad is covered at ' + CONSTANTS.srnaK + ' AU of it, ' +
        'and it is sharp either side of that. Nothing is translated to do it, so the ' +
        'gene it holds shut stops costing the cell its ribosomes.');
      related.push('srna', 'rbs', 'repressor');
    } else if (part.type === 'tune') {
      body.push('A spacer written into the starter in front of it, so that the ' +
        'polymerase sets off less often: that one starter runs at ' +
        Math.round(part.factor * 100) + '% of what it would.');
      body.push('It is not read and not translated, it costs the cell nothing of its ' +
        'own, and it leaves every other starter exactly as it was.');
      inSplice.push('Goes straight after its starter, before the landing pad. One dial ' +
        'to a starter, and the load is counted with the dial applied.');
      related.push('dials', 'promoter', 'strength');
    } else if (part.type === 'site') {
      body.push('Not a recipe and not read: a short stretch of DNA that a recombinase ' +
        'recognises and takes hold of. On its own it does nothing at all.');
      body.push('Two of these, of the same family and facing the same way, mark a stretch. ' +
        'When the recombinase that matches them is about, it joins the two sites and ' +
        'everything between them leaves the cell for good.');
      inSplice.push('Sites pair in the order you place them, first with second. A promoter ' +
        'or a gene inside a stretch that has gone is gone with it, and no later run ' +
        'brings it back.');
      related.push('recombinase', 'construct', 'dna');
    } else if (part.type === 'tag') {
      body.push('Half of the protein is gone in ' + part.halfLife + ' minutes once this ' +
        'tag is on it, against half an hour for an untagged one, which only thins out as ' +
        'the cell grows.');
      inSplice.push('Behind the strong always-on starter J23119 and the strong B0034 ' +
        'landing pad, a gene carrying this tag settles near ' +
        Math.round((CONSTANTS.ktl * 1) / (CONSTANTS.kdm * (Math.LN2 / part.halfLife))) +
        ' AU instead of ' + FULL + ' AU.');
      related.push('degradation', 'gene', 'inverter');
    } else if (part.type === 'backbone') {
      body.push('Not read by the cell: it is the ring the whole construct sits in. Its ' +
        part.origin + ' origin holds ' + part.realCopies + ' copies in a cell, against ' +
        'the usual twenty or so.');
      inSplice.push('Every starter on the construct reads ' + part.copies.toFixed(2) +
        ' times over, and the load rises with it. The real copy count is compressed: ' +
        'protein does not rise in step with DNA.');
      inSplice.push('Registry part ' + part.registry + '.');
      related.push('backbone', 'dna', 'burden');
    } else if (part.type === 'terminator') {
      body.push('Readthrough ' + part.readthrough + ', so about ' +
        Math.round(part.readthrough * 100) + ' per cent of polymerases carry on past it ' +
        'into whatever follows.');
      inSplice.push(part.readthrough <= 0.05
        ? 'Tight enough to treat as a clean break between two stretches.'
        : 'Leaky on purpose. Use it when you want a little expression to carry through, ' +
          'and avoid it when the next stretch must be properly dark.');
      related.push('terminator', 'readthrough', 'units');
    }

    /*
     * Where the part comes from (rule 20). A Registry part name, with the figure the
     * Registry publishes for it where there is one, and otherwise a plain admission
     * that this one is not traced yet: an invented citation would be worse than none.
     */
    if (part.registry) {
      let line = 'Registry part ' + part.registry + '.';
      if (part.measured) {
        line += ' The Registry measures it at ' + part.measured + ', by fluorescence ' +
          'in E. coli TG1 grown in LB to saturation (Anderson, Berkeley iGEM 2006).';
      }
      if (part.type === 'promoter' && part.measured) {
        line += ' Splice puts J23119 at 1.00 instead, so the numbers are the same ' +
          'family on a different scale.';
      }
      inSplice.push(line);
    } else if (!part.secret && !part.collectable) {
      inSplice.push('Not traced to a Registry part or a paper yet. The behaviour here ' +
        'is the model\u2019s, not a measurement.');
    }

    return {
      id: part.id,
      section: part.type,
      plain: part.plain,
      lab: part.lab,
      unlockedIn: part.unlockedIn,
      kind: 'part',
      partType: part.type,
      summary: part.desc,
      body: body,
      inSplice: inSplice,
      related: related,
    };
  }

  function chemicalPage(chem) {
    const body = [chem.desc];
    const related = ['dose'];
    if (chem.kind === 'derepressor') {
      body.push('It works by binding the ' + chem.blocker + ' blocker and changing its ' +
        'shape, so the blocker lets go of the DNA. Ki is ' + chem.Ki + ' ' + chem.unit +
        ': free blocker is R / (1 + (I / ' + chem.Ki + ') ^ ' + CONSTANTS.inducerHill +
        ').');
      related.push('inducer', 'repressor');
    } else if (chem.needs) {
      body.push('It acts as a signal that switches its promoter on, but only through the ' +
        chem.needs + ' helper, which the cell does not make. Build a stretch that makes ' +
        chem.needs + ' as well, or the switch never opens. How far it opens is set on the ' +
        'promoter itself rather than here.');
      related.push('activator', 'gene');
    } else {
      body.push('It acts as a signal that switches its promoter on, working through the ' +
        'helper protein the cell already makes. How far it opens the promoter is set on ' +
        'the promoter itself rather than here.');
      related.push('activator');
    }
    return {
      id: chem.id,
      section: 'chemicals',
      plain: chem.plain,
      lab: chem.lab,
      unlockedIn: chem.unlockedIn,
      kind: 'chemical',
      summary: chem.desc,
      body: body,
      inSplice: [
        'Measured in ' + chem.unit + '. The button adds ' + chem.onValue + ' ' +
        chem.unit + '; Fine control goes from 0 to ' + chem.max + ' in steps of ' +
        chem.step + '.',
      ],
      related: related,
    };
  }

  /* ------------------------------------------------------------------- the book */

  const PAGES = Object.freeze(
    CONCEPTS.map(function (p) {
      return Object.freeze(Object.assign({ kind: 'concept' }, p));
    })
      .concat(PARTS.filter(function (p) {
        /*
         * Collectable parts have no lesson to unlock a page by; the parts album is
         * their page. A secret part has no page either: finding it is the page.
         */
        return p.shown !== false && !PARTS_HIDDEN(p);
      }).map(function (p) {
        return Object.freeze(partPage(p));
      }))
      .concat(Object.keys(INDUCERS).filter(function (id) {
        /*
         * A wild chemical comes with a strain, not a lesson: the field notes are its
         * page. A clinical one is something a body makes, met on the ward.
         */
        return !INDUCERS[id].wild && !INDUCERS[id].clinical;
      }).map(function (id) {
        return Object.freeze(chemicalPage(INDUCERS[id]));
      }))
  );

  const byId = Object.freeze(PAGES.reduce(function (acc, p) {
    acc[p.id] = p;
    return acc;
  }, Object.create(null)));

  /*
   * Other names for a page, so a caller can link by the word it happens to use.
   * Splice.openLabBook('cds') and ('gene') reach the same page.
   */
  const ALIASES = Object.freeze({
    cds: 'gene',
    gene_expression: 'expression',
    promoters: 'promoter',
    rbs_site: 'rbs',
    ribosome: 'rbs',
    stretch: 'units',
    'transcription-unit': 'units',
    terminators: 'terminator',
    repressors: 'repressor',
    blocker: 'repressor',
    inducers: 'inducer',
    activators: 'activator',
    reporters: 'reporter',
    host: 'chassis',
    load: 'burden',
    thresholds: 'au',
    not: 'inverter',
    tag: 'degradation',
    tags: 'degradation',
    ssrA: 'degradation',
    toggle: 'latch',
    repressilator: 'oscillator',
    blinker: 'oscillator',
  });

  function getPage(id) {
    if (!id) return null;
    return byId[id] || byId[ALIASES[id]] || null;
  }

  /*
   * The glossary: the words in the game's text that are worth a tap, each pointing at
   * the page that explains it. A tap shows that page's one-line summary, so the meaning
   * is the lab book's own and is never written twice. Part and chemical names (pLac,
   * GFP, IPTG) are added from the book itself, matched exactly; the words below match
   * as written or with a capital first letter.
   */
  const TERMS = Object.freeze({
    dna: ['DNA'],
    construct: ['construct', 'constructs'],
    expression: ['gene expression', 'transcription', 'translation', 'mRNA', 'polymerase',
      'polymerases', 'RNA polymerase'],
    units: ['stretch', 'stretches', 'transcription unit', 'transcription units'],
    au: ['AU'],
    promoter: ['promoter', 'promoters', 'starter', 'starters'],
    rbs: ['RBS', 'ribosome', 'ribosomes', 'ribosome entry site', 'Volume block',
      'Volume blocks'],
    gene: ['gene', 'genes', 'coding sequence', 'CDS'],
    noise: ['cell-to-cell variation'],
    crispr: ['CRISPR', 'CRISPR interference', 'guide RNA'],
    recombinase: ['recombinase', 'recombinases'],
    dials: ['copy number'],
    coculture: ['co-culture'],
    quorum: ['quorum sensing', 'quorum'],
    killswitch: ['kill switch', 'kill switches'],
    terminator: ['terminator', 'terminators', 'stopper', 'stoppers'],
    readthrough: ['readthrough'],
    repressor: ['repressor', 'repressors', 'blocker', 'blockers'],
    inducer: ['inducer', 'inducers'],
    activator: ['activator', 'activators'],
    dose: ['dose response'],
    inverter: ['inverter', 'NOT gate'],
    degradation: ['degradation tag', 'degradation tags'],
    latch: ['toggle switch', 'latch'],
    oscillator: ['oscillator', 'repressilator'],
    chassis: ['chassis'],
    burden: ['burden', 'metabolic burden'],
    reporter: ['reporter', 'reporters'],
  });

  function escapeRe(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* Every matchable word, mapped to its page id, built once. */
  const TERM_IDS = (function () {
    const out = new Map();
    for (const id of Object.keys(TERMS)) {
      if (!byId[id]) continue;
      for (const word of TERMS[id]) {
        out.set(word, id);
        out.set(word.charAt(0).toUpperCase() + word.slice(1), id);
      }
    }
    for (const page of PAGES) {
      /* A part's lab name is a proper name: matched exactly, never a plain word. */
      if (page.kind !== 'concept' && page.lab && page.lab.length >= 3 && /[A-Z0-9]/.test(page.lab) &&
          !/\s/.test(page.lab) && !out.has(page.lab)) {
        out.set(page.lab, page.id);
      }
    }
    return out;
  })();

  /* Longest first, so "transcription unit" wins over "transcription". */
  const TERM_RE = new RegExp(
    '(?<![\\w-])(' +
      Array.from(TERM_IDS.keys()).sort(function (a, b) { return b.length - a.length; })
        .map(escapeRe).join('|') +
      ')(?![\\w-])',
    'g'
  );

  /*
   * Split a piece of text into plain runs and glossary words. `seen` (a Set of page
   * ids) is shared across the pieces of one block of text, so a word is marked the
   * first time it appears and not every time after.
   */
  function markTerms(text, seen) {
    const out = [];
    const marked = seen || new Set();
    let last = 0;
    TERM_RE.lastIndex = 0;
    let m;
    while ((m = TERM_RE.exec(text)) !== null) {
      const id = TERM_IDS.get(m[1]);
      if (!id || marked.has(id)) continue;
      marked.add(id);
      if (m.index > last) out.push({ text: text.slice(last, m.index) });
      out.push({ text: m[1], id: id });
      last = m.index + m[1].length;
    }
    if (last < text.length) out.push({ text: text.slice(last) });
    return out;
  }

  /* The one-line meaning of a page, in the naming in use. */
  function define(id, naming) {
    const page = getPage(id);
    if (!page) return null;
    return {
      id: page.id,
      title: naming === 'lab' ? page.lab : page.plain,
      summary: page.summary,
    };
  }

  /* Pages in contents order: by section, and within a section by unlock order. */
  function pagesInOrder() {
    const out = [];
    for (const section of SECTIONS) {
      const group = PAGES.filter(function (p) { return p.section === section.id; });
      for (const p of group) out.push(p);
    }
    /* A page in no listed section would otherwise vanish, so sweep up the rest. */
    for (const p of PAGES) if (out.indexOf(p) === -1) out.push(p);
    return out;
  }

  /* The contents, section by section, with each page marked unlocked or not. */
  function contents(lessonId) {
    const reached = typeof lessonId === 'number' ? lessonId : 1;
    return SECTIONS.map(function (section) {
      const pages = pagesInOrder()
        .filter(function (p) { return p.section === section.id; })
        .map(function (p) {
          return { page: p, unlocked: p.unlockedIn <= reached };
        });
      return {
        id: section.id,
        title: section.title,
        pages: pages,
        unlockedCount: pages.filter(function (e) { return e.unlocked; }).length,
      };
    }).filter(function (section) { return section.pages.length > 0; });
  }

  function isUnlocked(id, lessonId) {
    const page = getPage(id);
    if (!page) return false;
    return page.unlockedIn <= (typeof lessonId === 'number' ? lessonId : 1);
  }

  /* Pages unlocked by reaching exactly this lesson, for the "new pages" note. */
  function newAt(lessonId) {
    return PAGES.filter(function (p) { return p.unlockedIn === lessonId; });
  }

  function counts(lessonId) {
    const reached = typeof lessonId === 'number' ? lessonId : 1;
    return {
      total: PAGES.length,
      unlocked: PAGES.filter(function (p) { return p.unlockedIn <= reached; }).length,
    };
  }

  function title(page, naming) {
    if (!page) return '';
    return naming === 'lab' ? page.lab : page.plain;
  }

  function otherTitle(page, naming) {
    if (!page) return '';
    const other = naming === 'lab' ? page.plain : page.lab;
    return other === title(page, naming) ? '' : other;
  }

  return {
    SECTIONS: SECTIONS,
    PAGES: PAGES,
    ALIASES: ALIASES,
    getPage: getPage,
    pagesInOrder: pagesInOrder,
    contents: contents,
    isUnlocked: isUnlocked,
    newAt: newAt,
    counts: counts,
    title: title,
    otherTitle: otherTitle,
    TERMS: TERMS,
    markTerms: markTerms,
    define: define,
  };
});
