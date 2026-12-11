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
      'You have a bench in the corner of a teaching lab, a drawer of parts, and one ' +
        'cell to try them in.',
      'What the cell does next is the only thing anybody is going to ask you about.',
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
  });

  /* Who asked, and why. One or two lines a level, and never a hint. */
  const LEVEL_STORY = Object.freeze({
    1: 'Everyone starts here: a cell that glows. The light stands in for whatever the ' +
      'lab actually wants made later, so if you can make light to order you can make ' +
      'the rest.',
    2: 'Glowing is easy. Glowing when told is the job, and a cell that cannot be told ' +
      'anything is no use to the bench next door.',
    3: 'The imaging room wants two colours in one cell, so they can tell two things ' +
      'apart down the microscope instead of running the plate twice.',
    4: 'The same request as before, from a bench that has no IPTG and plenty of sugar. ' +
      'They would like the switch to work the other way round.',
    5: 'Stores have sent the aTc switch with no blocker to go with it, so it arrives ' +
      'stuck on. If you want it controlled, you will have to make the blocker yourself.',
    6: 'The microscope room says your marker is blinding them and they cannot look at ' +
      'it all afternoon. They want it dim, but not so dim that it reads as off.',
    7: 'Imaging again, and fussier: one bright channel to find the cells with, one faint ' +
      'one to tell them apart, in the same cell at the same time.',
    8: 'A teaching bench keeps running out of one chemical or the other. They want a ' +
      'reporter that lights up for either, so a missing bottle stops nothing.',
    9: 'Two questions of one cell. Green should mean the first chemical arrived, red ' +
      'the second, and neither should answer for the other.',
    10: 'The last request is the fussiest. They want the glow sitting just over the ON ' +
      'line and staying there, which means the dial is the dose rather than the parts.',
    11: 'A visiting group wants a marker that keeps up with what the cell is doing, not ' +
      'one that is still catching up an hour later. Dim is fine. Late is not.',
    12: 'The safety office wants the opposite of everything you have built so far: a ' +
      'cell that is lit while all is well and goes dark the moment their chemical shows ' +
      'up in the medium.',
    13: 'A group down the corridor is sorting cells by colour and keeps getting ones ' +
      'that are both. They want a cell that commits: one colour or the other, never a ' +
      'mixture.',
    14: 'Somebody has been reading about clocks. They would like a cell that blinks on ' +
      'its own, with nothing added and nobody watching the timer.',
    15: 'A construct comes back from another bench with a complaint attached. The ' +
      'second colour is far brighter than the parts on the page say it should be, and ' +
      'nobody there can see why.',
    101: 'Everyone else has gone home and three jobs are still on the bench, with the ' +
      'incubator playing up. Nothing new to learn here, only everything at once.',
    102: 'The first job that comes with money attached, from a lab that has read the ' +
      'catalogue and knows exactly what it wants. The conditions are the usual ones.',
    103: 'Someone from the funding body is coming round, with a list of three of your ' +
      'constructs and an afternoon to spend on them. Nobody is turning the incubator off.',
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
        'A stretch can carry several genes, each with its own Start here block, and two ' +
        'copies of the same gene feed one pool, so they add together.',
      lab: 'gene',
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
      id: 'band',
      title: 'Targets that are a range',
      line:
        'From here on a target can have a top as well as a bottom: too bright fails the ' +
        'same way too dim does.',
      lab: 'band',
    }),
    Object.freeze({
      id: 'tuning',
      title: 'Two dials, not one',
      line:
        'How much protein you get is the promoter strength times the Start here block ' +
        'strength, so the same brightness can be reached from either direction.',
      lab: 'rbs',
    }),
    Object.freeze({
      id: 'levels',
      title: 'Two genes, two brightnesses',
      line:
        'Genes read from one promoter can still differ, because each has its own Start ' +
        'here block in front of it.',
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
        'of two states and stays there.',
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
  ]);

  /* The ideas each level introduces, in the order they should be read. */
  const LEVEL_BRIEFINGS = Object.freeze({
    1: Object.freeze(['unit', 'reporter', 'burden']),
    2: Object.freeze(['repressor', 'inducer']),
    3: Object.freeze(['two-genes']),
    4: Object.freeze(['activator']),
    5: Object.freeze(['feedback']),
    6: Object.freeze(['band', 'tuning']),
    7: Object.freeze(['levels']),
    8: Object.freeze(['two-inputs']),
    9: Object.freeze(['routing']),
    10: Object.freeze(['dose']),
    11: Object.freeze(['spoiling']),
    12: Object.freeze(['inverting']),
    13: Object.freeze(['latching']),
    14: Object.freeze(['ring']),
    15: Object.freeze(['leaking']),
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
