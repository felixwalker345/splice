/*
 * Splice: the storyline and the first-time explanations. Plain data and pure
 * functions, no DOM, no dependencies.
 *
 * Two things live here, and they are kept apart on purpose.
 *
 * STORY is the thread running through the game: an opening, a line for each chapter,
 * and a line or two for each level saying who asked for this and why. It is colour,
 * never instruction. Nothing a player needs in order to play is said only here.
 *
 * BRIEFINGS are the explanations. Each one names an idea the game is about to lean on
 * for the first time, in one sentence, in plain words. A level lists the ideas it
 * introduces, and the interface shows them once, when the level is opened. Every entry
 * carries a `lab` id so the lab book can hold the long version and this file need not
 * repeat it: the interface offers Read more whenever Splice.openLabBook is there.
 *
 * Loaded two ways, with no build step: a classic script in the browser, require() in
 * the tests.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.story = api;
  }
})(function () {
  'use strict';

  const OPENING = Object.freeze({
    title: 'Your bench',
    lines: Object.freeze([
      'A bench, some parts, one cell. Make it glow.',
    ]),
  });

  /* The line that sets up each chapter, shown on the map above its levels. */
  const CHAPTER_STORY = Object.freeze({
    1: 'Nobody expects much in your first week. Learn what each part does, and get the ' +
      'cell to do something you asked it for rather than something it felt like.',
    2: 'Word gets round that your bench works. Other benches start sending requests, ' +
      'and they are fussier than your tutor ever was.',
    3: 'The requests stop asking for a reading and start asking for a decision. The ' +
      'cell has to answer back now: say no, pick a side, and keep time.',
    4: 'Light was only ever how you checked your work. Now somebody wants the cell to ' +
      'do the work: move, show itself, talk to its neighbours, and be safe to take ' +
      'out of the building.',
    6: 'The drawer has a second shelf, and the tools on it do not care what a part was ' +
      'built for. Point them at anything and they work.',
    7: 'Nothing on this bench works alone any more. The flask at the end of it has ' +
      'somebody else\u2019s strain in it, and the first job is to not answer their post ' +
      'by accident.',
    9: 'The cell has been a free bench until now. It is not: it is a fixed amount of ' +
      'protein, and everything you have ever asked for came out of it. From here the ' +
      'flask on the bench grows, slows and stops, and it does so because of you.',
    8: 'A buyer on the far side of the river wants purple by the jar and does not ' +
      'care what glows. The cell stops being an instrument and starts being a works: ' +
      'enzymes in a row, and a yield to answer for.',
    5: 'The bottom drawer of the old cabinet has been stuck shut since before you ' +
      'arrived. Inside are three things with no paperwork, and three problems in ' +
      'somebody else\u2019s handwriting, each one asking for exactly one of them.',
  });

  /* Who asked, and why. One or two lines a level, and never a hint. */
  const LEVEL_STORY = Object.freeze({
    1: 'Everyone starts here: a cell that glows. The light stands in for whatever the ' +
      'lab actually wants made later, so if you can make light to order you can make ' +
      'the rest.',
    2: 'Glowing is easy. Glowing when told is the job, and a cell that cannot be told ' +
      'anything is no use to the bench next door.',
    3: 'The incubator on the top floor has been swinging between hot and cold all week ' +
      'and nobody can get up there to watch it. They would like a cell that says which ' +
      'it has been, in a colour, without anyone adding a thing.',
    4: 'An open day is coming and the outreach office is tired of explaining what a ' +
      'reading is to children. They want something a visitor can check by lifting a lid.',
    5: 'The bench along from yours has given up on a construct and left it for you. The ' +
      'note on the flask says, in capitals, that it does not work.',
    6: 'The microscope room says your marker is blinding them and they cannot look at ' +
      'it all afternoon. They want it dim, but not so dim that it reads as off.',
    7: 'A field group wants a marker for two jobs at once: a cold store that must not ' +
      'warm up, and a bench lamp left on overnight. One cell, and no instructions on ' +
      'how to do it. The stores clerk has told them what a plasmid costs.',
    8: 'A teaching bench keeps running out of one chemical or the other. They want a ' +
      'reporter that lights up for either, so a missing bottle stops nothing.',
    9: 'Two questions of one cell. Green should mean the first chemical arrived, red ' +
      'the second, and neither should answer for the other.',
    10: 'The last request comes back from a trial that failed. Their flask read on at ' +
      'the bench and off in the plate reader, and the complaint is that half the cells ' +
      'never came on at all. They would like a dose that works for the whole flask.',
    11: 'A visiting group wants a marker that keeps up with what the cell is doing, not ' +
      'one that is still catching up an hour later. Dim is fine. Late is not.',
    12: 'The safety office wants the opposite of everything you have built so far: a ' +
      'cell that is lit while all is well and goes dark the moment their chemical shows ' +
      'up in the medium.',
    13: 'A group down the corridor dips cells in a chemical for an hour and reads them ' +
      'the next morning, long after the chemical has gone. They want a cell that ' +
      'remembers being dipped.',
    14: 'Somebody has been reading about clocks. They would like a cell that blinks on ' +
      'its own, with nothing added and nobody watching the timer, and that is still ' +
      'blinking at the end of the afternoon rather than halfway through it.',
    15: 'A construct comes back from another bench with a complaint attached. The ' +
      'second colour is far brighter than the parts on the page say it should be, and ' +
      'nobody there can see why.',
    35: 'The incubator on the end bay has been drifting all term, and nobody notices ' +
      'until a week of work is ruined. The technician would like the cells themselves ' +
      'to say when the room is right, and say nothing at all when it is not.',
    39: 'Somebody from the teaching lab is coming round at half past with a handheld ' +
      'reader, on the way to somewhere else, and whatever is glowing then is what goes ' +
      'in the notes. There is no leaving it overnight and no reading it twice.',
    48: 'The pilot fermenter ran your two-colour strain for a month and sent back a ' +
      'flask of grey cells and a short note asking what went wrong.',
    38: 'The teaching lab wants a demonstration that cannot be faked: a cell that ' +
      'answers two signals and only two signals together, where a student can see ' +
      'for themselves that neither one alone will do it.',
    37: 'A bench that works on cells kept at the edge of what they can carry has a ' +
      'switch that works and cannot afford it: the blocker alone eats half of what the ' +
      'cell can make. They have heard it can be done with RNA, and would like to see it.',
    36: 'Somebody two floors up studies cells that have to tell a passing shadow from ' +
      'nightfall, and has spent a term proving that theirs cannot. The lamp here is on ' +
      'a timer nobody can argue with. They would like a cell that waits before it ' +
      'believes anything.',
    16: 'A group upstairs is tired of watching cells sit still. They would like one ' +
      'that goes somewhere, and they are not interested in how brightly it glows on ' +
      'the way.',
    17: 'The plate room counts colonies by eye, across a bench, with the lights on. A ' +
      'glow is no use to them at all. They want a colony you can simply see.',
    18: 'A question from a bench that studies crowds: can a cell tell when it is not ' +
      'alone? Start with the easy half, and have one call out and hear itself.',
    19: 'The same group, less easily pleased. One cell on its own should do nothing at ' +
      'all; a flask of them should act together. That is the whole of what they want.',
    20: 'The safety office has read about the work going outside, and has one ' +
      'condition. Whatever leaves this building does not survive leaving it.',
    21: 'The first card in the drawer is a boast, in pencil, about a plate so bright ' +
      'the bench next door complained. Underneath, in another hand: prove it, and do ' +
      'not make the cell carry twice the work to get there.',
    22: 'The second card is a complaint about two strains that look identical on a ' +
      'plate, and somebody\u2019s answer to it: make one of them tell you which it is ' +
      'across the room, and again under the lamp, and never the same way twice.',
    23: 'The third card is one line long and nobody signed it. Work the cell as hard ' +
      'as it will go, and have almost nothing to show for it. Whoever wrote it ' +
      'thought that was funny.',
    101: 'Everyone else has gone home and three jobs are still on the bench, with the ' +
      'incubator playing up. Nothing new to learn here, only everything at once.',
    102: 'The first job that comes with money attached, from a lab that has read the ' +
      'catalogue and knows exactly what it wants. The conditions are the usual ones.',
    103: 'Someone from the funding body is coming round, with a list of three of your ' +
      'constructs and an afternoon to spend on them. Nobody is turning the incubator off.',
    24: 'The standard marker goes in every strain the building makes, and the brief ' +
      'says nobody is allowed to touch it. The microscope room would still like a way ' +
      'of shutting it up for an afternoon.',
    25: 'The collection wants a strain it can retire. Something that glows on the ' +
      'shelf, and that one afternoon puts out for good, with no way of talking it back ' +
      'into glowing afterwards.',
    26: 'The same question from the collection, asked twice as hard: the strain is ' +
      'going to be handled, and a single splash of anything should not retire it. It ' +
      'should take two.',
    27: 'The open day wants one cell doing four things at once, and nobody running it ' +
      'is interested in your explanation of why three would do.',
    28: 'The standards lab has sent down two numbers and no explanation of why those ' +
      'two. A reference strain is a reference strain.',
    29: 'The flask on the end of the bench has two strains in it and only one of them ' +
      'is yours. The other one is nobody\u2019s to open, and it is the one being watched.',
    30: 'Every bottle on the rack is spoken for somewhere in this building, except ' +
      'one, and the technician says it is yours if you can prove it is not listening ' +
      'to the others.',
    31: 'The microscope room would like to light the listener strain from the rack, ' +
      'and the listener has never heard of a rack.',
    32: 'A strain that lights up on its own was never waiting for anybody. The test ' +
      'is what it does in an empty flask, not a full one.',
    33: 'The relay strain in the back fridge answers on a channel nobody else in the '
      + 'building uses, and it has been answering nobody for two years.',
    34: 'Five things on one order form, and the person who wrote it has never had to '
      + 'build any of it. There is a second strain in the flask, which helps.',
    40: 'The dye house wants a jar of purple and has sent a sample of what it buys ' +
      'now, which came off a plant and cost more than the bench it is standing on.',
    41: 'The same buyer, a week later, with a swatch card: the one they actually sell ' +
      'is a shade over, and nobody in the building can tell the two apart by eye.',
    42: 'Somebody built the chain at full volume on every step and left it running ' +
      'overnight. The culture smells wrong and the jar is nearly empty.',
    43: 'The denim mill upriver has heard there is a lab that makes dye, and would ' +
      'like blue as well, out of the same flask, by Friday.',
    44: 'The grocer\u2019s co-operative wants a colour for a drink, and cannot decide ' +
      'between tomato and carrot, so has ordered both in one dish.',
    107: 'Four jars, a purity figure on the invoice, and a note about how much DNA ' +
      'they are willing to pay to have copied.',
    108: 'The open day list is being drawn up, and the lab wants one flask on it that ' +
      'survives being weighed as well as looked at.',
    45: 'A visiting examiner wants three colours in one cell, and will be weighing ' +
      'the culture as well as looking at it.',
    46: 'The stores are out of broth until Thursday. The work does not stop, so the ' +
      'work happens on salts.',
    47: 'The overnight flask is wanted for something else: whatever is going in has ' +
      'to wait until the night shift has eaten everything and gone quiet.',
    106: 'The reference strain has been in that flask for years, glowing red at '
      + 'anything that knew how to ask, and most years nothing does.',
    105: 'The collection is taking the strain off your hands, and there is a form. ' +
      'Three boxes on it, and the last one is about how it ends.',
    104: 'A field trial, which means a clipboard. Three things have to be shown before ' +
      'anything of yours is allowed past the door, and the third one is the one they ' +
      'actually care about.',
  });

  /* What is said when the sandbox is opened for the first time. */
  const SANDBOX_STORY =
    'Nothing is being marked any more. The bench is yours, the drawer is open, and ' +
    'there is no one waiting on a result.';

  /*
   * The explanations. One sentence each, in plain words, naming the idea rather than
   * the answer: a briefing tells a player what a thing is, never what to build.
   */
  const BRIEFINGS = Object.freeze([
    Object.freeze({
      id: 'unit',
      title: 'How a stretch is read',
      line:
        'The cell reads along the DNA in order: a promoter starts the reading, a Start ' +
        'here block lets a ribosome land, a gene says what to build, and a Stop here ' +
        'block ends it.',
      lab: 'units',
    }),
    Object.freeze({
      id: 'reporter',
      title: 'Why a glow',
      line:
        'A reporter is a gene whose product you can see, so the glow is a reading off ' +
        'the circuit rather than the point of it.',
      lab: 'reporter',
    }),
    Object.freeze({
      id: 'burden',
      title: 'Load on the cell',
      line:
        'Everything the circuit makes costs the cell something, and the meter under the ' +
        'construct is that cost: a real cell carrying too much grows slowly.',
      lab: 'burden',
    }),
    Object.freeze({
      id: 'allocation',
      title: 'What the cell can afford',
      line:
        'A cell is one fixed amount of protein, shared between the ribosomes that make ' +
        'protein and whatever you have asked it to make. Take more of it and there are ' +
        'fewer ribosomes, so the cell grows more slowly \u2014 in a straight line, and all ' +
        'the way down to not growing at all.',
      lab: 'allocation',
    }),
    Object.freeze({
      id: 'food',
      title: 'Food sets the ribosomes',
      line:
        'How much there is to eat decides how many ribosomes a cell bothers to keep. On ' +
        'poor food there are fewer, so everything is made more slowly, your gene with ' +
        'it \u2014 and the cells divide more slowly too, which hands some of it back.',
      lab: 'food',
    }),
    Object.freeze({
      id: 'stationary',
      title: 'When the flask stops',
      line:
        'A flask is poured, sits a while building ribosomes, grows, eats everything it ' +
        'was given and stops. A cell that has stopped growing throws nothing away and ' +
        'reads a different set of genes, which is something a circuit can listen for.',
      lab: 'stationary',
    }),
    Object.freeze({
      id: 'repressor',
      title: 'Blockers',
      line:
        'A blocker is a protein that sits on a promoter and holds it shut, so a promoter ' +
        'is not simply on or off: it depends on what else is in the cell.',
      lab: 'repressor',
    }),
    Object.freeze({
      id: 'inducer',
      title: 'Chemicals that open a switch',
      line:
        'Some chemicals pull a blocker off its promoter, which is why adding one can ' +
        'turn a dark cell bright without changing a single part.',
      lab: 'inducer',
    }),
    Object.freeze({
      id: 'two-genes',
      title: 'More than one gene',
      line:
        'A stretch can carry several genes, each with its own Volume block, and two ' +
        'copies of the same gene feed one pool, so they add together.',
      lab: 'gene',
    }),
    Object.freeze({
      id: 'sensing',
      title: 'Switches with nothing to pour in',
      line:
        'Some starters read the world the cell is in, so moving a dial on the bench is ' +
        'the whole of the input: the cell answers where it is rather than what you added.',
      lab: 'sensing',
    }),
    Object.freeze({
      id: 'scent',
      title: 'An answer you can smell',
      line:
        'A gene can leave the flask smelling of something, which is a readout anybody can ' +
        'check with the lid off and no lamp at all.',
      lab: 'scent',
    }),
    Object.freeze({
      id: 'debugging',
      title: 'Mending somebody else\u2019s circuit',
      line:
        'Run a broken construct before you change it, at both ends of what it answers to, ' +
        'and then change one thing: that is how the fault is found rather than guessed.',
      lab: 'debugging',
    }),
    Object.freeze({
      id: 'activator',
      title: 'Switches that work the other way',
      line:
        'An activated promoter sits shut until its chemical arrives and switches it on, ' +
        'which is the opposite of a blocker being pulled off.',
      lab: 'activator',
    }),
    Object.freeze({
      id: 'feedback',
      title: 'A circuit that controls itself',
      line:
        'A blocker your own circuit makes counts exactly like one the cell makes, so a ' +
        'construct can shut its own promoter, and how hard you drive it decides how far.',
      lab: 'repressor',
    }),
    Object.freeze({
      id: 'crispr',
      title: 'A tool for any starter',
      line:
        'A guide is written for whatever stretch of DNA you name, and the blunt scissors ' +
        'sit wherever it sends them, so a starter nobody built a blocker for can still ' +
        'be shut.',
      lab: 'crispr',
    }),
    Object.freeze({
      id: 'recombinase',
      title: 'A decision you cannot take back',
      line:
        'Two marked places in the DNA and the right enzyme, and the stretch between ' +
        'them is cut out and gone: a memory nothing washes out, and nothing undoes.',
      lab: 'recombinase',
    }),
    Object.freeze({
      id: 'counting',
      title: 'Counting what has happened',
      line:
        'Cut a stopper out and the reading carries on into the next stretch, so the ' +
        'first thing to happen wires up the thing that answers the second.',
      lab: 'counting',
    }),
    Object.freeze({
      id: 'sharing',
      title: 'There is only so much cell',
      line:
        'Everything in here is made by the same ribosomes, so past a point they are ' +
        'shared out: asking for more of one thing is taking it from another.',
      lab: 'burden',
    }),
    Object.freeze({
      id: 'dials',
      title: 'Loudness and balance',
      line:
        'How many copies the cell carries sets how loud everything is together; a ' +
        'spacer in one starter sets the balance and leaves the rest alone.',
      lab: 'dials',
    }),
    Object.freeze({
      id: 'coculture',
      title: 'Two strains, one flask',
      line:
        'Nothing crosses between two cells but the small molecules, so a job too big ' +
        'for one cell can be split between two that talk to each other.',
      lab: 'coculture',
    }),
    Object.freeze({
      id: 'channels',
      title: 'Somebody else\u2019s post',
      line:
        'Two circuits in one flask need switches that answer different things, or ' +
        'each one keeps picking up what the other was sent.',
      lab: 'channels',
    }),
    Object.freeze({
      id: 'relay',
      title: 'Passing it on',
      line:
        'A cell that hears one thing and says another is a translator: it is how a ' +
        'bottle on the rack reaches a strain that never heard of bottles.',
      lab: 'coculture',
    }),
    Object.freeze({
      id: 'company',
      title: 'Alone and in company',
      line:
        'A circuit meant to work with neighbours is tested twice: once in the flask, ' +
        'and once on its own, where it had better do nothing.',
      lab: 'quorum',
    }),
    Object.freeze({
      id: 'roundtrip',
      title: 'There and back',
      line:
        'A round trip needs both halves in one cell: something that calls out on one ' +
        'channel, and something that hears the answer come back on another.',
      lab: 'roundtrip',
    }),
    Object.freeze({
      id: 'division',
      title: 'Share out the work',
      line:
        'When an order asks for more than one cell\u2019s ribosomes will carry, the way ' +
        'through is two strains each doing part of it rather than one doing all of it badly.',
      lab: 'coculture',
    }),
    Object.freeze({
      id: 'stability',
      title: 'Circuits wear out',
      line:
        'A cell that breaks your circuit grows faster than one that keeps it, so a ' +
        'month in a flask deletes what a day on the bench proved.',
      lab: 'stability',
    }),
    Object.freeze({
      id: 'noise',
      title: 'No two cells are the same',
      line:
        'A flask is not one cell repeated: the same construct lands on a spread of ' +
        'levels, so a design has to work with a margin rather than exactly on the line.',
      lab: 'noise',
    }),
    Object.freeze({
      id: 'budget',
      title: 'What you are allowed to spend',
      line:
        'Some briefs set a budget as well as a target: the same job done in fewer ' +
        'blocks is the better circuit, and past the budget it does not count at all.',
      lab: 'burden',
    }),
    Object.freeze({
      id: 'band',
      title: 'Targets that are a range',
      line:
        'From here on a target can have a top as well as a bottom: too bright fails the ' +
        'same way too dim does.',
      lab: 'band',
    }),
    Object.freeze({
      id: 'window',
      title: 'Saying no to both ends',
      line:
        'A cell that answers one world says yes. A cell that answers a window between ' +
        'two worlds has to say no twice: both sensors shut the same lamp, and what is ' +
        'left is the gap they both leave open.',
      lab: 'band',
    }),
    Object.freeze({
      id: 'persistence',
      title: 'Telling a flicker from a morning',
      line:
        'A switch that needs two things at once is slow by design, and that is what ' +
        'makes it able to time something: a short signal makes a little of each half, ' +
        'and a little of each multiplied together is nothing at all.',
      lab: 'quorum',
    }),
    Object.freeze({
      id: 'maturing',
      title: 'A glow is made dark',
      line:
        'Finishing the protein is not finishing the job: the little ring that gives off ' +
        'the light has to form first, and that takes minutes. Four for the plain green, ' +
        'twenty-three for the deep red. Read a dish early and you read only what has lit.',
      lab: 'maturing',
    }),
    Object.freeze({
      id: 'srna',
      title: 'Switching without a protein',
      line:
        'A blocker has to be transcribed, translated and piled up before it shuts ' +
        'anything. A small RNA is finished the moment it is made, and it covers the ' +
        'landing pad of the message instead: minutes, and almost nothing off the cell.',
      lab: 'srna',
    }),
    Object.freeze({
      id: 'split',
      title: 'A protein cut in two',
      line:
        'Half a protein is nothing at all. Give each half its own starter and the two ' +
        'only ever meet in a cell that has been given both: an AND gate with no ' +
        'clever starter anywhere in it.',
      lab: 'split',
    }),
    Object.freeze({
      id: 'tuning',
      title: 'Two dials, not one',
      line:
        'How much protein you get is the promoter strength times the Volume block ' +
        'strength, so the same brightness can be reached from either direction.',
      lab: 'rbs',
    }),
    Object.freeze({
      id: 'two-inputs',
      title: 'Two ways in',
      line:
        'Two stretches can feed the same protein pool, so either one on its own is ' +
        'enough to light the cell.',
      lab: 'units',
    }),
    Object.freeze({
      id: 'routing',
      title: 'One chemical, one answer',
      line:
        'Give each chemical its own promoter and its own colour and the cell can tell ' +
        'you which one arrived, rather than only that something did.',
      lab: 'units',
    }),
    Object.freeze({
      id: 'spoiling',
      title: 'Proteins that spoil',
      line:
        'A tag put after a gene marks its protein for destruction, so that protein sits ' +
        'lower and, more to the point, clears in minutes rather than half an hour.',
      lab: 'degradation',
    }),
    Object.freeze({
      id: 'inverting',
      title: 'Saying no',
      line:
        'Drive a blocker with one signal and the answer flips: the signal that makes ' +
        'plenty of blocker turns the output off, which is a NOT gate.',
      lab: 'inverter',
    }),
    Object.freeze({
      id: 'latching',
      title: 'Picking a side',
      line:
        'Two blockers that shut each other cannot both win, so the cell settles into one ' +
        'of two states and holds it, even once whatever knocked it over has gone.',
      lab: 'latch',
    }),
    Object.freeze({
      id: 'ring',
      title: 'Three that never settle',
      line:
        'Three blockers in a ring each shut the next, so none of them can hold, and the ' +
        'circuit keeps time instead of settling.',
      lab: 'oscillator',
    }),
    Object.freeze({
      id: 'leaking',
      title: 'Stoppers leak',
      line:
        'A stopper works by chance rather than by rule, so some of the reading carries ' +
        'on into the next stretch and expresses it whether you wanted that or not.',
      lab: 'readthrough',
    }),
    Object.freeze({
      id: 'dose',
      title: 'How much, not whether',
      line:
        'A switch is not only open or shut: how much chemical you add decides how far ' +
        'it opens, which is what the fine control is for.',
      lab: 'dose',
    }),
    Object.freeze({
      id: 'output',
      title: 'What a circuit is for',
      line:
        'A glow is a reading off the circuit; a gene can instead do a job, and this ' +
        'one builds the motor that drives the cell along.',
      lab: 'motility',
    }),
    Object.freeze({
      id: 'pigment',
      title: 'Colour without light',
      line:
        'A pigment is a colour the colony simply has, visible with the lamp off, which ' +
        'is how a plate is read across a room.',
      lab: 'output',
    }),
    Object.freeze({
      id: 'calling',
      title: 'A cell that calls out',
      line:
        'A cell can make the same signal you have been pouring in, and leak it out, so ' +
        'it hears its own call and anything near it hears it too.',
      lab: 'quorum',
    }),
    Object.freeze({
      id: 'crowding',
      title: 'Counting the crowd',
      line:
        'Every cell around this one leaks the signal as well, so how much is about ' +
        'depends on how crowded the dish is, and the slider is that crowd.',
      lab: 'quorum',
    }),
    Object.freeze({
      id: 'containment',
      title: 'A cell that can be stopped',
      line:
        'A poison the cell makes for itself, held back while the conditions you chose ' +
        'hold, is how work is made safe to take out of the lab.',
      lab: 'killswitch',
    }),
    Object.freeze({
      id: 'headroom',
      title: 'What the cell can bear',
      line:
        'The load is what the reading costs the cell, so the same brightness on one ' +
        'stretch rather than two is the cheaper answer as well as the tidier one.',
      lab: 'burden',
    }),
    Object.freeze({
      id: 'labelling',
      title: 'Two readings from one colony',
      line:
        'A colony can carry a pigment and a glow at once, so it says one thing to the ' +
        'eye and another under the lamp, and only one pigment ever shows.',
      lab: 'output',
    }),
    Object.freeze({
      id: 'turnover',
      title: 'Made and lost at once',
      line:
        'What sits in the cell is the balance of how fast it is made against how fast ' +
        'it goes, so a gene read flat out can still leave almost nothing behind.',
      lab: 'degradation',
    }),
    Object.freeze({
      id: 'pathway',
      title: 'A chain of enzymes',
      line:
        'An enzyme makes nothing you can read: it turns one molecule into the next. ' +
        'Several in a row turn something the cell already has into something worth ' +
        'selling, and nothing in the cell knows the chain is a chain.',
      lab: 'pathway',
    }),
    Object.freeze({
      id: 'purity',
      title: 'Yield against purity',
      line:
        'A batch is judged twice: how much came out, and what share of it is the thing ' +
        'that was ordered. The share is decided at a fork, by which enzyme is read more ' +
        'loudly, not by which one you meant.',
      lab: 'purity',
    }),
    Object.freeze({
      id: 'pileup',
      title: 'When something piles up',
      line:
        'Build the front of a chain too loudly and the molecule in the middle has ' +
        'nowhere to go. Some intermediates poison the cell that holds them, so a louder ' +
        'gene can mean a smaller batch.',
      lab: 'pileup',
    }),
    Object.freeze({
      id: 'feedstock',
      title: 'Feeding the chain',
      line:
        'A chain can only be as big as the thing it is built out of, and the cell was ' +
        'not making much of that for you. Two chains off one feedstock compete, and the ' +
        'greedier one wins.',
      lab: 'feedstock',
    }),
    Object.freeze({
      id: 'stopping',
      title: 'Stopping a chain halfway',
      line:
        'Every molecule along a chain is something in its own right. Read the last ' +
        'enzyme quietly and the batch comes out as a mixture of the last two, in a ' +
        'proportion you set.',
      lab: 'purity',
    }),
  ]);

  /* The ideas each level introduces, in the order they should be read. */
  const LEVEL_BRIEFINGS = Object.freeze({
    1: Object.freeze(['unit', 'reporter', 'burden']),
    2: Object.freeze(['repressor', 'inducer']),
    3: Object.freeze(['sensing', 'two-genes']),
    4: Object.freeze(['activator', 'scent']),
    5: Object.freeze(['feedback', 'debugging']),
    6: Object.freeze(['band', 'tuning']),
    7: Object.freeze(['budget']),
    8: Object.freeze(['two-inputs']),
    9: Object.freeze(['routing']),
    10: Object.freeze(['dose', 'noise']),
    11: Object.freeze(['spoiling']),
    12: Object.freeze(['inverting']),
    13: Object.freeze(['latching']),
    14: Object.freeze(['ring']),
    15: Object.freeze(['leaking']),
    35: Object.freeze(['window']),
    16: Object.freeze(['output']),
    17: Object.freeze(['pigment']),
    18: Object.freeze(['calling']),
    19: Object.freeze(['crowding']),
    20: Object.freeze(['containment']),
    24: Object.freeze(['crispr']),
    25: Object.freeze(['recombinase']),
    26: Object.freeze(['counting']),
    36: Object.freeze(['persistence']),
    37: Object.freeze(['srna']),
    38: Object.freeze(['split']),
    39: Object.freeze(['maturing']),
    48: Object.freeze(['stability']),
    27: Object.freeze(['sharing']),
    28: Object.freeze(['dials']),
    29: Object.freeze(['coculture']),
    30: Object.freeze(['channels']),
    31: Object.freeze(['relay']),
    32: Object.freeze(['company']),
    33: Object.freeze(['roundtrip']),
    34: Object.freeze(['division']),
    40: Object.freeze(['pathway']),
    41: Object.freeze(['purity']),
    42: Object.freeze(['pileup']),
    43: Object.freeze(['feedstock']),
    44: Object.freeze(['stopping']),
    45: Object.freeze(['allocation']),
    46: Object.freeze(['food']),
    47: Object.freeze(['stationary']),
    21: Object.freeze(['headroom']),
    22: Object.freeze(['labelling']),
    23: Object.freeze(['turnover']),
  });

  function briefingById(id) {
    return BRIEFINGS.find(function (b) { return b.id === id; }) || null;
  }

  /* The briefings a level introduces, as whole entries. Unknown ids are dropped. */
  function briefingsFor(levelId) {
    return (LEVEL_BRIEFINGS[levelId] || [])
      .map(briefingById)
      .filter(function (b) { return !!b; });
  }

  /*
   * Every briefing met by the time a level is reached, oldest first. This is what a
   * reference page wants: the ideas a player has actually been shown, and no more.
   */
  function briefingsThrough(levelId) {
    const out = [];
    for (const id of Object.keys(LEVEL_BRIEFINGS)) {
      if (Number(id) > levelId) continue;
      for (const b of briefingsFor(Number(id))) {
        if (out.indexOf(b) === -1) out.push(b);
      }
    }
    return out;
  }

  function storyFor(levelId) {
    return LEVEL_STORY[levelId] || null;
  }

  function chapterStory(chapterId) {
    return CHAPTER_STORY[chapterId] || null;
  }

  return {
    OPENING: OPENING,
    CHAPTER_STORY: CHAPTER_STORY,
    LEVEL_STORY: LEVEL_STORY,
    SANDBOX_STORY: SANDBOX_STORY,
    BRIEFINGS: BRIEFINGS,
    LEVEL_BRIEFINGS: LEVEL_BRIEFINGS,
    briefingById: briefingById,
    briefingsFor: briefingsFor,
    briefingsThrough: briefingsThrough,
    storyFor: storyFor,
    chapterStory: chapterStory,
  };
});
