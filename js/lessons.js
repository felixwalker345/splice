/*
 * Splice: lesson definitions and the gamification config. Plain data and small pure
 * check functions. Nothing here touches the DOM.
 *
 * An objective is checked against simulation output, never against an expected answer,
 * so any circuit that genuinely works will pass.
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  /*
   * The only dependency, and only for the levels that ask what a circuit does rather
   * than how brightly it glows: engine.outcomes turns a run into swim, stain, call and
   * poison, so an objective never has to work any of that out for itself.
   */
  const engine = inNode ? require('./engine.js') : globalThis.Splice.engine;
  const parts = inNode ? require('./parts.js') : globalThis.Splice.parts;
  /* And, for chapter eight, the pathway solver: a batch is read the way a glow is. */
  const metabolism = inNode ? require('./metabolism.js') : globalThis.Splice.metabolism;
  /* And, for chapter nine, what the cell can afford: a flask is read the same way. */
  const physiology = inNode ? require('./physiology.js') : globalThis.Splice.physiology;
  /* And, for level 45, how a construct comes apart over a month of passaging. */
  const lineage = inNode ? require('./lineage.js') : globalThis.Splice.lineage;
  const api = factory(engine, parts, metabolism, physiology, lineage);
  if (inNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.lessons = api;
  }
})(function (engine, parts, metabolism, physiology, lineage) {
  'use strict';

  /* Every protein that glows, read from the library so a new reporter joins the
     list by being added there and nowhere else. */
  const REPORTERS = parts.PARTS
    .filter(function (p) { return p.type === 'cds' && p.reporter; })
    .map(function (p) { return p.protein; });

  /*
   * A brief that asks for a NUMBER is quoting that number at the usual warmth, the way
   * a datasheet does, so the reading only counts with the incubator where it belongs.
   *
   * It has to say so now that growth sets how fast protein is diluted away. A dish in
   * the cold room divides at two fifths of the usual speed, so the same construct piles
   * up two and a half times higher: the cold room would hand you any bright target you
   * like, and the levels about sharing the cell out would stop being about anything.
   * Where the world IS the puzzle the objective names its own conditions instead (see
   * conditionObjective), and one level in the bottom drawer leaves this open on purpose.
   */
  const USUAL_WARMTH = Object.freeze({ temperature: Object.freeze({ above: 36, below: 38 }) });

  /*
   * Chapter nine quotes its numbers in a particular dish too, and here the dish is
   * half the point: a cell in broth at 37 for the brief that is about sharing the
   * cell out, and a cell on minimal salts for the brief that is about going without.
   * See js/physiology.js: the food dial is how much there is to eat, 1 being rich
   * broth and about 0.08 being salts with one poor sugar in them.
   */
  const FED_AND_WARM = Object.freeze({
    temperature: Object.freeze({ above: 36, below: 38 }),
    food: Object.freeze({ above: 0.9 }),
  });
  const ON_SALTS = Object.freeze({
    temperature: Object.freeze({ above: 36, below: 38 }),
    food: Object.freeze({ below: 0.12 }),
  });
  const SALTS_SETUP = Object.freeze({
    temperature: Object.freeze({ above: 36, below: 38 }),
    food: Object.freeze({ below: 0.1 }),
  });

  /*
   * The flask level's own food, eaten over eight hours. Worked out once, here, from
   * the same model the panel draws (js/physiology.js), and handed to the engine as
   * the timed changes it already understands, so the level, the screen and the tests
   * are all reading one flask. The circuit's own share is left out of this curve on
   * purpose: the food is the level's, the same on every run, however you build.
   */
  const FLASK_EVENTS = Object.freeze(
    physiology.events({ load: 0, food: 1, minutes: 480, slice: 10 }).events.map(function (ev) {
      return Object.freeze({
        from: ev.from,
        to: ev.to,
        scale: Object.freeze(ev.scale),
        set: Object.freeze(ev.set),
      });
    })
  );

  /*
   * Lesson titles are listed for every lesson, including the ones not built yet,
   * because a locked part needs to say which lesson will unlock it.
   */
  const LESSON_TITLES = Object.freeze({
    1: 'Make it glow',
    2: 'Switch it on',
    3: 'Read the room',
    4: 'Smell of bananas',
    5: 'Fix the broken one',
    6: 'Dim the lights',
    7: 'Two ways to wake it',
    8: 'Either will do',
    9: 'Traffic lights',
    10: 'Hold it steady',
    11: 'Make it spoil',
    12: 'Say no',
    13: 'One at a time',
    14: 'Make it blink',
    15: 'Stop means stop',
    35: 'Only in the middle',
    36: 'Wait and see',
    37: 'Quiet it without a protein',
    38: 'Half a glow each',
    39: 'A reading at half past',
    16: 'Get it moving',
    17: 'Blue without a lamp',
    18: 'Call and answer',
    19: 'Wait for a crowd',
    20: 'Nothing leaves the lab',
    21: 'Flat out',
    22: 'Red by day',
    23: 'All work, nothing to show',
    24: 'Silence it',
    25: 'No way back',
    26: 'Count to two',
    27: 'Not enough to go round',
    28: 'Dial it in',
    29: 'Call across the flask',
    101: 'The night shift',
    102: 'The commission',
    103: 'The inspection',
    104: 'The field trial',
    105: 'The hand-over',
    106: 'Nobody works alone',
    30: 'A channel of your own',
    31: 'Pass it on',
    32: 'It takes two',
    33: 'Back and forth',
    34: 'Two jobs, two cells',
    48: 'Built to last',
    40: 'Make it purple',
    41: 'The wrong purple',
    42: 'The pile-up',
    43: 'Blue from the same jar',
    44: 'Red into orange',
    45: 'Three at once',
    46: 'Thin soup',
    47: 'After the food runs out',
    108: 'The weighed culture',
    107: 'The dye house',
  });

  /*
   * Two chapters. The first teaches and is entered one level at a time. The second
   * assumes the teaching: it opens on stars rather than on order, so it is earned
   * rather than simply arrived at, and its levels are all open together.
   */
  const CHAPTERS = Object.freeze([
    Object.freeze({
      id: 1,
      title: 'Learning to splice',
      blurb: 'Five lessons, each one building on the last.',
      levels: Object.freeze([1, 2, 3, 4, 5]),
      /* The finale, opened by passing every level above it. Not one of them. */
      boss: 101,
      starsNeeded: 0,
    }),
    Object.freeze({
      id: 2,
      title: 'Harder problems',
      blurb: 'No teaching here. The hints are still free.',
      levels: Object.freeze([6, 7, 8, 9, 10]),
      boss: 102,
      starsNeeded: 8,
    }),
    Object.freeze({
      id: 3,
      title: 'Logic',
      blurb: 'Circuits that answer back: a no, a choice, and a rhythm.',
      levels: Object.freeze([11, 12, 13, 14, 15, 35]),
      boss: 103,
      starsNeeded: 20,
    }),
    Object.freeze({
      id: 4,
      title: 'Out in the world',
      blurb: 'Light was only ever the readout. Now the cell does the work.',
      levels: Object.freeze([16, 17, 18, 19, 20]),
      boss: 104,
      starsNeeded: 30,
    }),
    /*
     * The bottom drawer. Marked secret, so the map leaves it off until an add-on says
     * it is open: js/secrets-ui.js does that once all three secret parts are found.
     * It asks for nothing else, because finding the parts was the price.
     */
    Object.freeze({
      id: 5,
      title: 'The bottom drawer',
      blurb: 'Three parts nobody signed for, and three problems nobody set.',
      levels: Object.freeze([21, 22, 23]),
      secret: true,
      starsNeeded: 0,
    }),
    /*
     * Tools rather than parts. Each level here is one thing the drawer could not do
     * at all before it, so the chapter is taught one level at a time, like the first.
     */
    Object.freeze({
      id: 6,
      title: 'Finer tools',
      blurb: 'Instruments that work on anything, not only on what they were built for.',
      levels: Object.freeze([24, 25, 26, 36, 37, 38, 39, 27, 28, 29, 48]),
      starsNeeded: 36,
      boss: 105,
    }),
    Object.freeze({
      id: 7,
      title: 'A flask full of neighbours',
      blurb: 'Channels nobody else is using, and jobs too big for one cell to carry alone.',
      levels: Object.freeze([30, 31, 32, 33, 34]),
      boss: 106,
      starsNeeded: 48,
      /* Its briefs lean on chapter six's tools, so it waits for six's finale too. */
      after: 105,
    }),
    /*
     * The factory. Every chapter so far ended in a reading: a glow, a stain, a call.
     * These five end in a substance, made by a chain of enzymes out of something the
     * cell already had, and they are judged on how much of it and how pure.
     */
    Object.freeze({
      id: 8,
      title: 'The factory',
      blurb: 'Chains of enzymes that turn food into dye. Yield, purity and a chain with a hole in it.',
      levels: Object.freeze([40, 41, 42, 43, 44]),
      boss: 107,
      starsNeeded: 56,
      after: 106,
    }),
    /*
     * What it costs. The cell has been a free bench until now: whatever the brief
     * asked for, the drawer could be made to say it. These three ask what the saying
     * costs, because a cell is a fixed amount of protein and your circuit is made out
     * of the same stuff as the ribosomes that make it. See js/physiology.js.
     */
    Object.freeze({
      id: 9,
      title: 'What it costs',
      blurb: 'The cell is a budget. Spend it, and watch the flask.',
      levels: Object.freeze([45, 46, 47]),
      boss: 108,
      starsNeeded: 64,
      after: 107,
    }),
  ]);

  const LESSONS = Object.freeze([
    Object.freeze({
      id: 1,
      title: LESSON_TITLES[1],
      goal: 'Build a cell that glows green.',
      intro:
        'A promoter starts the reading. A Volume block lets ribosomes land. A gene ' +
        'says what to build. A Stop here block ends the reading.',
      /* Parts this lesson grants. Everything else stays padlocked. */
      unlocks: Object.freeze([
        'J23119', 'J23106', 'J23117', 'B0034', 'B0031', 'GFP', 'B0015',
      ]),
      /* Chemicals this lesson grants. The rest show with a padlock. */
      chemicals: Object.freeze([]),
      /* The construct the canvas opens with, so the screen is never empty. */
      seed: Object.freeze(['J23119']),
      /*
       * Par for the second and third stars. parts is the block count of the tidiest
       * answer: promoter, entry site, gene, stop. burden rules out the strong promoter,
       * so the third star asks for the medium one, which still clears 300 AU at 375.
       */
      par: Object.freeze({ parts: 4, burden: 0.4 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Order matters. Try a promoter, then a Volume block, then Green glow, then a Stop here block.',
        'A weak Volume block makes very little protein. B0034 is the strong one.',
        'A weak promoter makes very little of everything. J23119 is the strong one.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'glow',
          text: 'Green glow above 300 AU',
          check: function (ctx) {
            return !!ctx.result && (ctx.result.final.GFP || 0) > ctx.onAbove;
          },
          progress: function (ctx) {
            if (!ctx.result || ctx.result.final.GFP === undefined) return null;
            return Math.round(ctx.result.final.GFP) + ' AU';
          },
        }),
        Object.freeze({
          id: 'clean',
          text: 'No errors',
          check: function (ctx) {
            return ctx.validation.errors.length === 0;
          },
          progress: function (ctx) {
            const n = ctx.validation.errors.length;
            return n === 0 ? 'none' : n === 1 ? '1 to fix' : n + ' to fix';
          },
        }),
      ]),
    }),

    Object.freeze({
      id: 2,
      title: LESSON_TITLES[2],
      goal: 'Build a green glow you can switch on with IPTG.',
      intro:
        'This cell already makes a blocker called LacI. It sits on the IPTG switch and ' +
        'holds it shut. IPTG pulls the blocker off. Make the cell stay dark with no ' +
        'IPTG, then glow when you add it, without changing the construct.',
      unlocks: Object.freeze(['pLac', 'B0032', 'LacI']),
      /*
       * The switch only reaches 300 AU on the strong entry site, so burden cannot go
       * below 1.0 here. Par is therefore the clean four-block answer with nothing
       * extra bolted on: an own-LacI attempt costs both of the later stars.
       */
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      chemicals: Object.freeze(['IPTG']),
      /* Last lesson's answer, so the job is to make it switchable. */
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'An always-on starter cannot be switched off. Swap it for Switch, needs IPTG (pLac).',
        'Run once with IPTG off, then press IPTG and run the very same construct again.',
        'If it is too dim with IPTG, use the strong Volume block, B0034. The medium one lands just short.',
        'Adding your own LacI blocker piles on more blocker than IPTG can pull off. Leave it out.',
      ]),
      objectives: switchObjectives('GFP', 'IPTG', 'green glow', 'IPTG'),
      nudge: switchNudge('GFP', 'IPTG', 'IPTG', {
        none: 'Nothing here makes Green glow yet.',
        alwaysOn: 'It glows with no IPTG at all, so nothing is switching it. Start with the IPTG switch instead.',
      }),
    }),

    Object.freeze({
      id: 3,
      title: LESSON_TITLES[3],
      goal: 'Build one cell that answers the room: red when the incubator is hot, green when it is cold.',
      intro:
        'Not every switch is something you pour in. Some promoters read the world the ' +
        'cell is sitting in, and answer it with no help from you. Use the bench dials ' +
        'to move the incubator, and give the cell one colour for hot and another for ' +
        'cold. That takes two stretches of DNA, each with its own promoter.',
      unlocks: Object.freeze(['RFP', 'pHeat', 'pCold', 'pDawn']),
      /*
       * Two stretches, four blocks each. Both sensing promoters need the strong Start
       * here block to clear the ON line, which puts the lightest working answer at
       * 1.9: that is the burden star here, and it is the whole of the spare room.
       */
      par: Object.freeze({ parts: 8, burden: 1.9 }),
      chemicals: Object.freeze([]),
      /* A lamp that ignores the room, so the job is to make it notice. */
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'The heat switch and the cold switch are promoters like any other. Each one needs its own Volume block, gene and Stop here block.',
        'Set the temperature dial to 42 and run, then to 25 and run the same construct again. One run cannot show both answers.',
        'At the usual 37 both switches are shut, which is why nothing much happens there. That is correct, not a fault.',
        'Keep the strong Volume block in front of both colours. A sensing promoter is not strong enough to carry a weak one.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'hot-red',
          text: 'Hot, 41 and over: red above 300 AU',
          name: 'RFP',
          where: { temperature: { above: 41 } },
          want: 'on',
        }),
        conditionObjective({
          id: 'hot-dark',
          text: 'Hot: green stays below 100 AU',
          name: 'GFP',
          where: { temperature: { above: 41 } },
          want: 'off',
        }),
        conditionObjective({
          id: 'cold-green',
          text: 'Cold, 27 and under: green above 300 AU',
          name: 'GFP',
          where: { temperature: { below: 27 } },
          want: 'on',
        }),
        conditionObjective({
          id: 'cold-dark',
          text: 'Cold: red stays below 100 AU',
          name: 'RFP',
          where: { temperature: { below: 27 } },
          want: 'off',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const t = envLevel(r, 'temperature');
        const g = reporterLevel(r, 'GFP'), red = reporterLevel(r, 'RFP');
        if (g === undefined && red === undefined) return 'Nothing glows yet. Each colour needs a promoter, a Volume block, a gene and a Stop here block.';
        if (t > 27 && t < 41) return 'This run was at ' + t + ' degrees, where both switches are shut. Take the dial up past 41, and later down below 27.';
        if (red === undefined) return 'Red is not being made at all. Add a stretch for it, driven by the heat switch.';
        if (g === undefined) return 'Green is not being made at all. Add a stretch for it, driven by the cold switch.';
        if (t >= 41 && red <= ctx.onAbove) return 'Hot, but red is dim. Drive it from the heat switch with the strong Volume block.';
        if (t <= 27 && g <= ctx.onAbove) return 'Cold, but green is dim. Drive it from the cold switch with the strong Volume block.';
        return 'That end of the dial is covered. Keep this construct and run it at the other end.';
      },
    }),

    Object.freeze({
      id: 4,
      title: LESSON_TITLES[4],
      goal: 'Make the flask smell of bananas when you feed it sugar, and of nothing when you do not.',
      intro:
        'A glow is a reading. This is the cell doing a job: an enzyme that leaves the ' +
        'flask smelling of bananas, which you check by lifting the lid rather than by ' +
        'shining a lamp. The sugar switch stays shut until sugar arrives, so the smell ' +
        'should arrive with the sugar and not before.',
      unlocks: Object.freeze(['pBAD', 'BSMT1']),
      par: Object.freeze({ parts: 4, burden: 0.9 }),
      chemicals: Object.freeze(['arabinose']),
      /* It smells of bananas day and night, so the job is to make it wait for sugar. */
      seed: Object.freeze(['J23119', 'B0034', 'BSMT1', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'An always-on starter cannot be switched off. Swap it for Switch, needs sugar (pBAD).',
        'Run once with the sugar off, then press Sugar and run the very same construct again.',
        'A smell is read off the enzyme like a glow is read off a reporter: keep the strong Volume block in front of it.',
      ]),
      objectives: Object.freeze([
        acrossRuns({
          id: 'quiet',
          text: 'No sugar: barely a smell',
          setup: { chemicals: { arabinose: 'off' } },
          when: function (run) { return chemLevel(run, 'arabinose') <= 0; },
          met: function (run, what, ctx) {
            return !what.scent || what.scent.level < ctx.offBelow;
          },
          says: function (run, what) {
            return what.scent ? Math.round(what.scent.level) + ' AU of the enzyme' : 'nothing made';
          },
        }),
        acrossRuns({
          id: 'bananas',
          text: 'Sugar in: the flask smells of bananas',
          setup: { chemicals: { arabinose: 'on' } },
          when: function (run) { return chemLevel(run, 'arabinose') > 0; },
          met: function (run, what) { return !!what.scent && what.scent.strength >= 0.6; },
          says: function (run, what) {
            return what.scent
              ? Math.round(what.scent.strength * 100) + '% of a full smell'
              : 'nothing made';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const what = outcomeOf(r, ctx);
        const sugar = chemLevel(r, 'arabinose') > 0;
        if (!what || !what.scent) return 'Nothing here makes the banana enzyme yet.';
        if (!sugar && what.scent.level >= ctx.offBelow) {
          return 'It smells with no sugar at all, so the sugar is not what starts it. Drive the enzyme from the sugar switch.';
        }
        if (sugar && what.scent.strength < 0.6) {
          return 'Sugar is in but the smell is faint. Give the enzyme the strong Volume block.';
        }
        if (!sugar) return 'Quiet with no sugar, as it should be. Now press Sugar and run this same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 5,
      title: LESSON_TITLES[5],
      goal: 'Mend a lamp that was meant to wait for aTc, and glows for nobody.',
      intro:
        'This construct came off the next bench along. It was meant to stay dark until ' +
        'aTc went in, and it does stay dark: it stays dark with aTc too. Read it before ' +
        'you change it. The aTc switch is held shut by the TetR blocker, this circuit ' +
        'makes its own TetR from the second stretch, and aTc can only pull off so much ' +
        'blocker at a time.',
      unlocks: Object.freeze(['pTet', 'TetR', 'B0010']),
      /* The mended circuit: the lamp as it stands, and the blocker made weakly. */
      par: Object.freeze({ parts: 8, burden: 1.21 }),
      chemicals: Object.freeze(['aTc']),
      /* The broken construct, exactly as it was handed over. */
      seed: Object.freeze(['pTet', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'TetR', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'Run it as it came, with aTc off and then on, so you can see the fault for yourself before you touch it.',
        'The second stretch makes the blocker. A strong starter and a strong Volume block in front of TetR make far more of it than aTc can pull off.',
        'Leave the lamp alone. Weaken the blocker stretch instead: the weak starter and the weak Volume block.',
        'Make too little blocker and the lamp glows with no aTc at all. There is a middle, and the weak pair sits in it.',
      ]),
      objectives: switchObjectives('GFP', 'aTc', 'green glow', 'aTc'),
      nudge: switchNudge('GFP', 'aTc', 'aTc', {
        none: 'Nothing here makes Green glow now. Keep the aTc switch driving it.',
        alwaysOn: 'It glows with no aTc, so the blocker stretch is making too little. Nudge it back up.',
        stuck: 'aTc is in and the lamp is still dark: that is the fault as handed over. Make less blocker, with the weak starter and weak Volume block.',
      }),
    }),

    /* ---------------------------------------- chapter two: harder problems

     No intro paragraph and no new parts: everything these need was granted by the
     five lessons. Each one is a target rather than a lesson, and each was checked
     against the simulator before it was written, so none asks for something the
     parts cannot reach. Hints stay free.
    */

    Object.freeze({
      id: 6,
      chapter: 2,
      title: LESSON_TITLES[6],
      goal: 'Land the green glow between 250 and 350 AU.',
      intro:
        'Brighter is not always the target. A circuit that overshoots is as wrong as ' +
        'one that never lights.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 4, burden: 0.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The strong starter with the strong Volume block lands near 940 AU, far over the top.',
        'There are two dials here: how fast the starter reads, and how well the Volume block holds ribosomes.',
        'The strong starter with the weak Volume block is too dim, and the medium starter with the strong one is a little over. The middle Volume block is the one left.',
      ]),
      objectives: Object.freeze([
        bandObjective('band', 'GFP', 250, 350, 'Green glow between 250 and 350 AU'),
        cleanObjective(),
      ]),
      nudge: bandNudge('GFP', 250, 350, 'Nothing here makes Green glow yet.'),
    }),

    Object.freeze({
      id: 7,
      chapter: 2,
      title: LESSON_TITLES[7],
      goal: 'A marker that stays dark on the bench and lights up in two different places: in the cold, and under the lamp.',
      intro:
        'An open brief this time. Nobody has said which parts to use or how to wire ' +
        'them: the cell has to be dark in an ordinary dish, and lit in each of two ' +
        'worlds that have nothing to do with each other. And it has to be done on a ' +
        'budget, because a circuit twice the size does twice the damage to its host.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pCold', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 1.8 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Two senses, one colour. Two stretches, each with its own sensing starter, both making the same glow.',
        'Run it three times without changing a block: once as it sits, once cold, once with the lamp up.',
        'An ordinary dish is 37 degrees and dark. Both switches are shut there, which is what keeps it dark on the bench.',
        'Two stretches of four blocks is the whole budget. There is no room for a third.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'bench',
          text: 'On the bench, 37 and dark: under 100 AU',
          name: 'GFP',
          where: { temperature: { above: 36, below: 38 }, light: { below: 0.05 } },
          want: 'off',
        }),
        conditionObjective({
          id: 'in-cold',
          text: 'In the cold, 27 and under: above 300 AU',
          name: 'GFP',
          where: { temperature: { below: 27 } },
          want: 'on',
        }),
        conditionObjective({
          id: 'under-lamp',
          text: 'Under the lamp, 0.7 and over: above 300 AU',
          name: 'GFP',
          where: { light: { above: 0.7 } },
          want: 'on',
        }),
        budgetObjective(8),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (ctx.construct && ctx.construct.length > 8) {
          return 'Over budget at ' + ctx.construct.length + ' blocks. Two stretches of four is the whole of it.';
        }
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        const t = envLevel(r, 'temperature'), light = envLevel(r, 'light');
        const ordinary = t > 36 && t < 38 && light < 0.05;
        if (ordinary && v >= ctx.offBelow) return 'It is lit in an ordinary dish, which is the one place it must not be. Something is reading on its own.';
        if (ordinary) return 'Dark on the bench, as it should be. Now take the temperature below 27, and later bring the lamp up.';
        if (t <= 27 && v <= ctx.onAbove) return 'Cold, but dim. The cold switch needs the strong Volume block in front of the glow.';
        if (light >= 0.7 && v <= ctx.onAbove) return 'The lamp is up, but dim. Add a second stretch driven by the light switch.';
        return 'That world is covered. Keep this construct and try the other one.';
      },
    }),

    Object.freeze({
      id: 8,
      chapter: 2,
      title: LESSON_TITLES[8],
      goal: 'Dark on its own, lit by IPTG, and lit by sugar just as well.',
      intro:
        'Two ways in, one light. The cell should stay dark until either chemical ' +
        'arrives, and either one on its own should be enough.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pLac', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 1.9 }),
      hintAfter: 3,
      hints: Object.freeze([
        'One stretch can only answer to one chemical. Build a second stretch for the other one.',
        'Both stretches can make the same Green glow. The two add up in one pool, which is what you want here.',
        'Run it three times on the same construct: nothing, then IPTG alone, then sugar alone.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'dark',
          text: 'Dark with neither, below 100 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'off' },
          want: 'off',
        }),
        conditionObjective({
          id: 'iptg',
          text: 'Lit by IPTG alone, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'on',
        }),
        conditionObjective({
          id: 'sugar',
          text: 'Lit by sugar alone, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'on',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (reporterLevel(r, 'GFP') === undefined) return 'Nothing here makes Green glow yet.';
        const iptg = chemLevel(r, 'IPTG') > 0;
        const sugar = chemLevel(r, 'arabinose') > 0;
        if (iptg && sugar) return 'Both chemicals are in at once. Try one at a time: each has to work on its own.';
        if (!iptg && !sugar && reporterLevel(r, 'GFP') >= ctx.offBelow) {
          return 'It glows with neither chemical in. One of the stretches is reading on its own.';
        }
        return 'Same construct, other runs: nothing, IPTG alone, sugar alone.';
      },
    }),

    Object.freeze({
      id: 9,
      chapter: 2,
      title: LESSON_TITLES[9],
      goal: 'Green for IPTG, red for sugar, from one cell.',
      intro:
        'Two chemicals, two answers. IPTG should bring green and nothing else. Sugar ' +
        'should bring red and nothing else.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pLac', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 1.9 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Two stretches, each with its own switch: the IPTG switch in front of the green, the sugar switch in front of the red.',
        'Run with IPTG alone first, then with sugar alone, on the same construct.',
        'Each colour needs its own Volume block, and the strong one keeps both well over 300 AU.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'green',
          text: 'IPTG alone: green above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'on',
        }),
        conditionObjective({
          id: 'no-red',
          text: 'IPTG alone: red stays below 100 AU',
          name: 'RFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'off',
        }),
        conditionObjective({
          id: 'red',
          text: 'Sugar alone: red above 300 AU',
          name: 'RFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'on',
        }),
        conditionObjective({
          id: 'no-green',
          text: 'Sugar alone: green stays below 100 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'off',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const iptg = chemLevel(r, 'IPTG') > 0;
        const sugar = chemLevel(r, 'arabinose') > 0;
        if (iptg && sugar) return 'Both chemicals are in at once, so neither colour is being told apart. Try one at a time.';
        if (reporterLevel(r, 'RFP') === undefined) return 'Nothing here makes Red glow yet. Add a second stretch for it.';
        if (!iptg && !sugar) return 'Nothing is in. Press IPTG and run, then sugar alone and run again.';
        return 'Keep this construct and run it with the other chemical alone.';
      },
    }),

    Object.freeze({
      id: 10,
      chapter: 2,
      title: LESSON_TITLES[10],
      goal: 'Dose the sugar so the marker reads on in nearly every cell, and runs away in none of them.',
      intro:
        'Up to now the bench has shown you one cell. A flask holds billions, and no two ' +
        'of them are the same: they carry different numbers of plasmids and share out ' +
        'their machinery unevenly, so one construct lands on a spread of levels rather ' +
        'than on one. This level is scored on twelve of those cells. Dose it too low ' +
        'and the quiet ones never come on; dose it too high and the loud ones run away. ' +
        'The answer is a margin, not a number.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pBAD', 'B0034', 'GFP', 'B0015']),
      /* Twelve cells, a fixed wobble, and a fixed seed, so the level plays fair. */
      spread: Object.freeze({ count: 12, noise: 0.15, seed: 7 }),
      par: Object.freeze({ parts: 4, burden: 0.9 }),
      hintAfter: 2,
      hints: Object.freeze([
        'Open Fine control under the chemicals. The slider sets how much goes in.',
        'The cell drawn on the page is the steady one. The line underneath says what the other eleven did.',
        'The dose that just clears 300 AU in the steady cell leaves the quiet half of the flask under it. Go higher than that.',
        'Around 0.15 to 0.20 of sugar holds nearly every cell over the line without letting the loud ones past 700 AU.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'dosed',
          text: 'A chemical is in, above zero',
          /* A small dose on the slider, so the player sees there is a slider to turn. */
          setup: Object.freeze({ chemicals: { arabinose: 0.05 }, where: {} }),
          check: function (ctx) {
            if (!ctx.result) return false;
            const chems = ctx.result.chemicals || {};
            return Object.keys(chems).some(function (id) { return chems[id] > 0; });
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const chems = ctx.result.chemicals || {};
            const on = Object.keys(chems).filter(function (id) { return chems[id] > 0; });
            return on.length ? on.map(function (id) { return id + ' ' + chems[id]; }).join(', ') : 'none in';
          },
        }),
        spreadObjective({
          id: 'most-on',
          text: 'Over 300 AU in at least 10 of the 12 cells',
          atLeast: 10,
          wants: function (final) { return (final.GFP || 0) > 300; },
        }),
        spreadObjective({
          id: 'none-away',
          text: 'Under 700 AU in at least 10 of the 12 cells',
          atLeast: 10,
          wants: function (final) { return (final.GFP || 0) < 700; },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        const spread = r.spread;
        if (!spread) return null;
        const on = engine.howMany(spread, function (f) { return (f.GFP || 0) > 300; });
        const calm = engine.howMany(spread, function (f) { return (f.GFP || 0) < 700; });
        if (on.in < 10 && calm.in < 10) return 'The cells are all over the place. Leave the dose and look at the construct: a weaker Volume block narrows the spread.';
        if (on.in < 10) return 'Only ' + on.in + ' of the ' + on.of + ' cells came on. The quiet ones need more than the steady cell does: put more in.';
        if (calm.in < 10) return 'The loud cells are running away: ' + (calm.of - calm.in) + ' of them went past 700 AU. Come back down.';
        return null;
      },
    }),

    /* ------------------------------------------------- chapter three: logic

     These five use the newest parts in the model. A degradation tag sets how fast a
     protein is destroyed, which is what lets a blocker fall away again, and that is
     what makes a no, a choice and a rhythm possible. Every target below was checked
     against the simulator before it was written; see test/chapter-three.test.mjs.
    */

    Object.freeze({
      id: 11,
      chapter: 3,
      title: LESSON_TITLES[11],
      goal: 'Keep the strong parts, but land the green glow between 40 and 100 AU, and get there inside ten minutes.',
      intro:
        'A protein you never destroy only thins out as the cell grows, which takes ' +
        'half an hour to go halfway. A tag put straight after a gene marks that ' +
        'protein for destruction, so it sits lower and settles sooner.',
      unlocks: Object.freeze(['LVA', 'AAV', 'ASV', 'J23110', 'J23116', 'B0033']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 5, burden: 1.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'A tag goes straight after the gene it marks, before the Stop here block.',
        'Weaker parts can land in the band too, but they are just as slow as before. Only a tag makes it quick.',
        'Spoils slowly lands near 470 AU and Spoils medium near 188. The fast one is the one left.',
      ]),
      objectives: Object.freeze([
        bandObjective('band', 'GFP', 40, 100, 'Green glow between 40 and 100 AU'),
        Object.freeze({
          id: 'quick',
          text: 'Halfway there inside 10 minutes',
          check: function (ctx) { return halfwayAt(ctx.result, 'GFP') !== null && halfwayAt(ctx.result, 'GFP') <= 10; },
          progress: function (ctx) {
            const t = halfwayAt(ctx.result, 'GFP');
            return t === null ? null : Math.round(t) + ' min';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        if (v > 100) return 'That is ' + Math.round(v) + ' AU, over the band. A tag after the gene is what holds it down.';
        if (v < 40) return 'That is ' + Math.round(v) + ' AU, under the band. This tag is spoiling it too fast.';
        const t = halfwayAt(r, 'GFP');
        if (t !== null && t > 10) return 'The level is right, but it takes ' + Math.round(t) + ' minutes to get halfway. A tagged protein settles sooner.';
        return null;
      },
    }),

    Object.freeze({
      id: 12,
      chapter: 3,
      title: LESSON_TITLES[12],
      goal: 'Build a cell that glows on its own and goes dark when you add IPTG.',
      intro:
        'Every switch so far turned on with its chemical. This one has to turn off ' +
        'with it. Put a blocker in the way: the chemical makes the blocker, and the ' +
        'blocker shuts the light.',
      unlocks: Object.freeze(['J23111', 'J23114', 'sfGFP', 'BFP']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pTet', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 9, burden: 1.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The aTc switch is wide open on its own. Shutting it needs the TetR blocker, made by a stretch that answers to IPTG.',
        'Drive the blocker from the IPTG switch, so IPTG makes it and no IPTG makes almost none.',
        'Almost none is still too much: an untagged blocker never clears. Tag it, and hold it back with the weak Volume block.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'lit',
          name: 'GFP',
          chemicals: { IPTG: 'off' },
          want: 'on',
          text: 'Glows with no IPTG, above 300 AU',
        }),
        conditionObjective({
          id: 'dark',
          name: 'GFP',
          chemicals: { IPTG: 'on' },
          want: 'off',
          text: 'Dark with IPTG, below 100 AU',
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        const iptg = (r.chemicals || {}).IPTG > 0;
        if (!iptg && v < ctx.onAbove) return 'With no IPTG this should be its brightest. Something is blocking it already: make less blocker, or spoil it faster.';
        if (iptg && v > ctx.offBelow) return 'IPTG is in but the light is still on. The blocker is not being made fast enough to shut the switch.';
        if (!iptg) return 'Lit with no IPTG, as it should be. Now press IPTG and run this same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 13,
      chapter: 3,
      title: LESSON_TITLES[13],
      goal: 'A cell that flips to red when you add aTc, and is still red two hours after you wash the aTc away.',
      intro:
        'Two blockers can hold each other down. Whichever one is ahead shuts the other ' +
        'off, so the cell picks a side and stays there, and a chemical is only needed to ' +
        'knock it over. The cell makes neither of these blockers for itself, which is ' +
        'what leaves the choice to your circuit. The aTc is washed out of the dish after ' +
        'two hours, every run: if the cell goes back to how it was, it was never ' +
        'remembering, only listening.',
      unlocks: Object.freeze(['cI', 'pLam']),
      chemicals: Object.freeze([]),
      /* The wash, on every run. Nothing is poured back in after it. */
      events: Object.freeze([Object.freeze({ from: 120, to: 100000, set: Object.freeze({ aTc: 0 }) })]),
      seed: Object.freeze(['pTet', 'B0032', 'cI', 'AAV', 'B0015']),
      par: Object.freeze({ parts: 14, burden: 3.8 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Two stretches that shut each other: the aTc switch makes the lambda blocker, and the lambda switch makes the aTc blocker.',
        'Hang a colour off each stretch, so you can see which side has won.',
        'Tag both blockers, or whichever side wins first can never be knocked over at all.',
        'The side that must win with nothing added is the one to drive hardest. The other one only has to hold once aTc has knocked it over.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'green',
          name: 'GFP',
          chemicals: { aTc: 'off' },
          want: 'on',
          text: 'Green above 300 AU with no aTc',
        }),
        conditionObjective({
          id: 'green-only',
          name: 'RFP',
          chemicals: { aTc: 'off' },
          want: 'off',
          text: 'Red below 100 AU at the same time',
        }),
        Object.freeze({
          id: 'flips',
          text: 'With aTc in: red above 300 AU before the wash',
          check: function (ctx) {
            if (!ctx.result || chemLevel(ctx.result, 'aTc') <= 0) return false;
            return levelAt(ctx.result, 'RFP', 110) > ctx.onAbove;
          },
          progress: function (ctx) {
            if (!ctx.result || chemLevel(ctx.result, 'aTc') <= 0) return null;
            return Math.round(levelAt(ctx.result, 'RFP', 110)) + ' AU at minute 110';
          },
        }),
        Object.freeze({
          id: 'remembers',
          text: 'Two hours after the wash: green still under 100 AU, red still over 100',
          check: function (ctx) {
            if (!ctx.result || chemLevel(ctx.result, 'aTc') <= 0) return false;
            const g = reporterLevel(ctx.result, 'GFP');
            const red = reporterLevel(ctx.result, 'RFP');
            return g !== undefined && red !== undefined && g < ctx.offBelow && red > ctx.offBelow;
          },
          progress: function (ctx) {
            if (!ctx.result || chemLevel(ctx.result, 'aTc') <= 0) return null;
            return 'green ' + Math.round(reporterLevel(ctx.result, 'GFP') || 0) +
              ', red ' + Math.round(reporterLevel(ctx.result, 'RFP') || 0) + ' AU at the end';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const g = reporterLevel(r, 'GFP');
        const red = reporterLevel(r, 'RFP');
        if (g === undefined || red === undefined) return 'This needs both colours in the cell at once, each on its own stretch.';
        const aTc = chemLevel(r, 'aTc') > 0;
        if (g > ctx.offBelow && red > ctx.offBelow) return 'Both colours are on together. Neither side is shutting the other: each stretch has to make the blocker for the other one.';
        if (!aTc && g < ctx.onAbove) return 'With nothing added the green side should win. Drive the green stretch harder than the red one, so it gets there first.';
        if (aTc && levelAt(r, 'RFP', 110) <= ctx.onAbove) return 'aTc is in, so the red side should win while it is there. The aTc switch has to be what drives the red.';
        if (aTc && g >= ctx.offBelow) return 'It flipped to red and then went green again once the aTc was washed out. The red side has to shut the green one while it has the chance: give the red stretch a blocker of its own, and tag it.';
        return aTc ? null : 'The green side has it. Now press aTc and run this same construct again.';
      },
    }),

    Object.freeze({
      id: 14,
      chapter: 3,
      title: LESSON_TITLES[14],
      goal: 'Make the green glow rise and fall three times, and still be keeping time at the end of the run.',
      intro:
        'Two blockers settle into a standoff. Three in a ring never settle: each one ' +
        'shuts the next, so they chase each other round and the light blinks. It is a ' +
        'heavy circuit, and it only keeps time if the blockers spoil quickly. A ring ' +
        'that rings once and then settles is not a clock: this one has to be still ' +
        'turning when the four hours are up.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pLac', 'B0034', 'TetR', 'AAV', 'B0015']),
      par: Object.freeze({ parts: 19, burden: 4.5 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Three stretches in a ring: the IPTG switch makes the aTc blocker, the aTc switch makes the lambda blocker, and the lambda switch makes the IPTG blocker.',
        'Hang the green glow off one of the three switches, so you can watch the rhythm on the chart.',
        'Untagged blockers are too slow to keep time inside one run, and the fastest tag damps the ring. The middle tag on strong Volume blocks is the one that blinks.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'blink',
          text: 'Green rises and falls three times',
          check: function (ctx) { return swingsOf(ctx.result, 'GFP') >= 3; },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const n = swingsOf(ctx.result, 'GFP');
            return n === 1 ? '1 so far' : n + ' so far';
          },
        }),
        Object.freeze({
          id: 'keeps-time',
          text: 'Still turning after minute 180',
          check: function (ctx) {
            const last = lastTurnOf(ctx.result, 'GFP');
            return last !== null && last > 180;
          },
          progress: function (ctx) {
            const last = lastTurnOf(ctx.result, 'GFP');
            if (last === null) return 'never turns';
            return 'last turned at minute ' + Math.round(last);
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (reporterLevel(r, 'GFP') === undefined) return 'Nothing here makes Green glow yet. Hang it off one of the switches in the ring.';
        const n = swingsOf(r, 'GFP');
        if (n === 0) return 'The light is steady. A ring of three blockers is what makes it blink, not one or two.';
        if (n < 3) return 'It blinks ' + n + ' time' + (n === 1 ? '' : 's') + ' and then settles. Faster blockers keep time for longer.';
        const last = lastTurnOf(r, 'GFP');
        if (last !== null && last <= 180) return 'It blinks and then damps out: the last turn was at minute ' + Math.round(last) + '. A ring that is driven evenly all the way round keeps going instead of winding down.';
        return null;
      },
    }),

    Object.freeze({
      id: 15,
      chapter: 3,
      title: LESSON_TITLES[15],
      goal: 'Green above 600 AU and red between 40 and 120 AU. The construct on the bench is wrong: work out why.',
      intro:
        'This one is a repair job. Both stretches look right, the parts are the ones ' +
        'you know, and the red still comes out far too bright. Nothing is reading the ' +
        'red stretch harder than it should: something is reading it as well.',
      unlocks: Object.freeze(['B0011', 'PhlF', 'pPhlF', 'LuxR', 'pLux']),
      chemicals: Object.freeze(['DAPG', 'AHL']),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0010', 'J23117', 'B0034', 'RFP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 1.1 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The red stretch is driven by the weak starter, which on its own lands near 20 AU. It is reading at ten times that.',
        'A Stop here block does not stop everything. Hover the weak one and read what it says gets past.',
        'Swap the weak stopper at the end of the green stretch for a strong one.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'bright',
          text: 'Green glow above 600 AU',
          check: function (ctx) { return (reporterLevel(ctx.result, 'GFP') || 0) > 600; },
          progress: function (ctx) {
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? null : Math.round(v) + ' AU';
          },
        }),
        bandObjective('faint', 'RFP', 40, 120, 'Red glow between 40 and 120 AU'),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const red = reporterLevel(r, 'RFP');
        if (red === undefined) return 'Nothing here makes Red glow yet.';
        if (red > 120) return 'The red is at ' + Math.round(red) + ' AU. The reading from the green stretch is getting past its stopper and into the red one.';
        if (red < 40) return 'The red is at ' + Math.round(red) + ' AU, too faint now. The weak starter and the strong Volume block are the pair that lands in the band.';
        if ((reporterLevel(r, 'GFP') || 0) <= 600) return 'The red is right, but the green has dropped under 600 AU. Leave the green stretch on the strong parts.';
        return null;
      },
    }),
    Object.freeze({
      id: 35,
      chapter: 3,
      title: LESSON_TITLES[35],
      goal:
        'A marker that glows while the incubator holds at 37, and goes out whenever it ' +
        'drifts: in the cold room, and in the heat.',
      intro:
        'Two sensing starters, one lamp, and the answer is neither of them. You have ' +
        'built a cell that says yes to a world before; this one has to say no to two ' +
        'worlds at once and yes to the gap between them. Nothing goes into the dish: ' +
        'run it three times, moving the dial and nothing else.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      /* The obvious first try: one sensor, one colour. It is lit in the wrong places. */
      seed: Object.freeze(['pHeat', 'B0034', 'GFP', 'B0015']),
      /*
       * Fourteen blocks for the tidiest answer: the lamp, and a faint blocker stretch
       * off each sensor. The burden is low because both blocker stretches are quiet.
       */
      par: Object.freeze({ parts: 14, burden: 1.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Nothing is poured in here. Set the dish cold, run; set it hot, run; leave it at 37, run.',
        'Hang the glow off a switch a blocker shuts, and let both sensing starters make that blocker.',
        'Both sensing starters leak a little at the wrong end of their range. On a strong Volume block, that leak alone is enough to shut the lamp everywhere.',
        'The faintest Volume block and a spoiling tag keep the leak under the threshold, and the full signal still clears it.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'holds',
          text: 'Holding at 37: green above 300 AU',
          name: 'GFP',
          where: { temperature: { above: 36, below: 38 } },
          want: 'on',
        }),
        conditionObjective({
          id: 'too-cold',
          text: 'Cold room, 27 and under: green below 100 AU',
          name: 'GFP',
          where: { temperature: { below: 27 } },
          want: 'off',
        }),
        conditionObjective({
          id: 'too-hot',
          text: 'Too hot, 41 and over: green below 100 AU',
          name: 'GFP',
          where: { temperature: { above: 41 } },
          want: 'off',
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        const t = envLevel(r, 'temperature');
        if (t > 36 && t < 38) {
          if (v <= ctx.onAbove) {
            return 'Dark where it should be lit. Something is shutting the lamp at 37: the blockers are being made too hard, or the leak alone is enough.';
          }
          return 'Lit at 37, which is the easy half. Now take the dial down to 27, and then up past 41.';
        }
        if (t <= 27 && v >= ctx.offBelow) {
          return 'The cold room does not shut it. Nothing here answers the cold yet, or what it makes is too faint to hold the lamp down.';
        }
        if (t >= 41 && v >= ctx.offBelow) {
          return 'The heat does not shut it. The hot switch needs to make the same blocker the cold one does.';
        }
        return 'That end is covered. Keep this construct and try the other one.';
      },
    }),

    /* ------------------------------------------------- chapter four, outputs

     Five levels in which light stops being the point. The cell swims, stains itself,
     calls to its neighbours, waits for a crowd, and finally agrees to die outside the
     lab. Every reference answer is played by test/chapter-four.test.mjs against the
     real simulator, so none of these can ask for something that cannot be built.
    */

    Object.freeze({
      id: 16,
      chapter: 4,
      title: LESSON_TITLES[16],
      goal: 'Build a cell that drives itself along: a full set of motors.',
      intro:
        'Every circuit so far ended in light, which is a reading rather than a job. ' +
        'This gene builds the motor that turns the cell\u2019s tail. Make enough of it ' +
        'and the cell stops drifting and starts swimming.',
      unlocks: Object.freeze(['motA', 'cheZ', 'cheY']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119']),
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'A motor gene is built like any other: a starter, a Volume block, the gene, a stopper.',
        'A full set is 500 AU of motor. The strong pair gets there with room to spare.',
        'There is nothing to see in the glow here. Look at the line under the run, and at your creature.',
      ]),
      objectives: Object.freeze([
        outcomeObjective({
          id: 'swim',
          text: 'A full set of motors, so the cell swims flat out',
          met: function (what) { return what.swim >= 0.95; },
          says: function (what) { return Math.round(what.motor) + ' AU of motor'; },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!what.effects.length) return 'Nothing here builds a motor yet. Swim harder is the gene.';
        if (what.swim < 0.95) {
          return 'That is ' + Math.round(what.motor) + ' AU of motor, and a full set is 500. Stronger parts in front of it.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 17,
      chapter: 4,
      title: LESSON_TITLES[17],
      goal: 'Stain the colony blue, with nothing glowing at all.',
      intro:
        'A pigment is a colour you can see with the lamp off, which is how a colony is ' +
        'picked out on a plate across the room. This one asks for the stain and nothing ' +
        'else: no reporter, no glow, just a blue colony.',
      unlocks: Object.freeze(['amilCP']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The glow gene that came with the bench has to come out. The stain is a gene of its own.',
        'A full stain is 500 AU of pigment, so keep the strong Volume block in front of it.',
        'Anything that glows at all fails the second half: take the reporter out rather than dimming it.',
      ]),
      objectives: Object.freeze([
        outcomeObjective({
          id: 'stain',
          text: 'Stained blue, at full strength',
          met: function (what) { return !!what.stain && what.stain.strength >= 0.95; },
          says: function (what) {
            return what.stain ? Math.round(what.stain.level) + ' AU of pigment' : 'no pigment';
          },
        }),
        Object.freeze({
          id: 'nolight',
          text: 'Nothing glowing: every reporter under 100 AU',
          check: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return false;
            return REPORTERS.every(function (name) {
              return (final[name] || 0) < ctx.offBelow;
            });
          },
          progress: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return null;
            let most = 0;
            for (const name of REPORTERS) most = Math.max(most, final[name] || 0);
            return Math.round(most) + ' AU of light';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!what.stain) return 'Nothing here makes the pigment yet. Blue stain is the gene.';
        if (what.stain.strength < 0.95) {
          return 'The stain is at ' + Math.round(what.stain.level) + ' AU, and a full one is 500.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 18,
      chapter: 4,
      title: LESSON_TITLES[18],
      goal: 'Make the cell switch itself on, with nothing added to the dish.',
      intro:
        'A quorum switch needs two things: the helper, LuxR, and the crowd signal. ' +
        'Until now you poured the signal in. This gene makes it, so the cell can call ' +
        'out and answer its own call.',
      unlocks: Object.freeze(['luxI']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['pLux', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 12, burden: 3.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Three stretches: one that calls out, one that makes the helper, and the switch itself driving the glow.',
        'The switch opens only when the helper and the signal are both there. Neither alone is enough.',
        'Leave the crowd signal slider off. The whole point is that the cell makes its own.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'lit',
          text: 'Green above 300 AU with nothing added',
          check: function (ctx) {
            return chemLevel(ctx.result, 'AHL') <= 0 &&
              (reporterLevel(ctx.result, 'GFP') || 0) > ctx.onAbove;
          },
          progress: function (ctx) {
            const v = reporterLevel(ctx.result, 'GFP');
            if (v === undefined) return null;
            return chemLevel(ctx.result, 'AHL') > 0 ? 'signal added' : Math.round(v) + ' AU';
          },
        }),
        outcomeObjective({
          id: 'own-call',
          text: 'The call is the cell\u2019s own, at 0.30 or more',
          met: function (what) { return (what.signals.AHL || 0) >= 0.3; },
          says: function (what) { return (what.signals.AHL || 0).toFixed(2) + ' of signal made'; },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (chemLevel(ctx.result, 'AHL') > 0) {
          return 'The signal slider is on. Turn it off: the cell has to make its own call.';
        }
        if (!(what.signals.AHL > 0)) return 'Nothing here calls out yet. Call out is the gene that makes the signal.';
        if ((reporterLevel(ctx.result, 'GFP') || 0) <= ctx.onAbove) {
          return 'It is calling at ' + (what.signals.AHL || 0).toFixed(2) +
            ', but the light is not on. The switch needs the helper, LuxR, as well.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 19,
      chapter: 4,
      title: LESSON_TITLES[19],
      goal: 'Dark when the cell is nearly on its own, lit in a full flask. One construct, two runs.',
      intro:
        'This is what a quorum switch is for: counting. Every cell leaks the signal, so ' +
        'how much is about depends on how many of them there are. Build one that waits ' +
        'until there is a crowd, and use the crowding slider to try it both ways.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 12, burden: 2.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Build it once, run it with the dish nearly empty, then slide the crowding up and run the same construct again.',
        'A strong helper opens the switch on almost nothing. A weaker one makes the cell wait for a bigger crowd.',
        'The weak Volume block in front of LuxR is the setting that holds until the flask is full.',
      ]),
      objectives: Object.freeze([
        acrossRuns({
          id: 'alone',
          text: 'Nearly alone, at 0.10 crowding or less: green under 100 AU',
          when: function (run) { return crowdOf(run) <= 0.1; },
          met: function (run, what, ctx) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined || v < ctx.offBelow;
          },
          says: function (run) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
        }),
        acrossRuns({
          id: 'crowded',
          text: 'In a full flask, at 0.90 crowding or more: green above 300 AU',
          when: function (run) { return crowdOf(run) >= 0.9; },
          met: function (run, what, ctx) {
            return (reporterLevel(run, 'GFP') || 0) > ctx.onAbove;
          },
          says: function (run) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!(what.signals.AHL > 0)) return 'Nothing here calls out, so crowding changes nothing.';
        const crowd = crowdOf(ctx.result);
        const v = reporterLevel(ctx.result, 'GFP') || 0;
        if (crowd <= 0.1 && v >= ctx.offBelow) {
          return 'Nearly alone it still reaches ' + Math.round(v) +
            ' AU. The helper is strong enough to open the switch on almost no signal: use a weaker one.';
        }
        if (crowd >= 0.9 && v <= ctx.onAbove) {
          return 'In a full flask it only reaches ' + Math.round(v) +
            ' AU. Either the call or the helper is too quiet.';
        }
        return 'Run the same construct twice: once with the dish nearly empty, once with it full.';
      },
    }),

    Object.freeze({
      id: 20,
      chapter: 4,
      title: LESSON_TITLES[20],
      goal: 'A cell that glows while it is fed IPTG and dies without it. One construct, two runs.',
      intro:
        'Nothing built here leaves the lab alive by accident. The cell carries a poison ' +
        'it makes for itself, and the only thing holding it back is the IPTG you feed ' +
        'it. Out of the incubator, the feeding stops and so does the cell.',
      unlocks: Object.freeze(['ccdB', 'ccdA']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 13, burden: 3.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'IPTG has to stop the poison, not make it, which is the no gate from chapter three turned on a toxin.',
        'IPTG opens the IPTG switch, which makes the aTc blocker, which shuts the aTc switch in front of the poison.',
        'A strong Volume block in front of the blocker leaks enough to shut the poison off even with no IPTG. Use the weak one, with a Spoils fast tag.',
      ]),
      objectives: Object.freeze([
        acrossRuns({
          id: 'fed',
          text: 'Fed IPTG: alive, and green above 300 AU',
          when: function (run) { return chemLevel(run, 'IPTG') > 0; },
          met: function (run, what, ctx) {
            return !!what && what.alive && (reporterLevel(run, 'GFP') || 0) > ctx.onAbove;
          },
          says: function (run, what) {
            if (!what) return null;
            return what.alive
              ? Math.round(reporterLevel(run, 'GFP') || 0) + ' AU, alive'
              : 'dead, which is the wrong way round';
          },
        }),
        acrossRuns({
          id: 'loose',
          text: 'No IPTG: the cell kills itself',
          when: function (run) { return chemLevel(run, 'IPTG') <= 0; },
          met: function (run, what) { return !!what && !!what.poison && what.poison.dead; },
          says: function (run, what) {
            if (!what || !what.poison) return 'no poison yet';
            return Math.round(what.poison.net) + ' of ' + what.poison.lethal + ' AU';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!what.poison) return 'Nothing here makes the poison yet. Self-destruct is the gene.';
        const fed = chemLevel(ctx.result, 'IPTG') > 0;
        if (fed && !what.alive) return 'It dies while it is being fed, which is the wrong way round: IPTG has to hold the poison off.';
        if (!fed && !what.poison.dead) {
          return 'With no IPTG the poison only reaches ' + Math.round(what.poison.net) +
            ' AU, under the ' + what.poison.lethal + ' it takes. Something is still holding it back.';
        }
        return 'Run the same construct both ways: once fed, once not.';
      },
    }),

    /* ------------------------------------------------------------ the bosses

     One per chapter, three stages each, and chaos on when you walk in. Every answer
     below was run through the simulator first, calm and under all three surprises,
     so no stage asks for something a surprise can take away.
    */
    /* ------------------------------------------------- chapter six: finer tools

     One idea a level, as in chapter one, but for tools rather than for parts: each
     of these does something no blocker in the drawer can do at all.
    */

    Object.freeze({
      id: 24,
      chapter: 6,
      title: LESSON_TITLES[24],
      goal: 'Silence a stretch you are not allowed to change, on demand, with IPTG.',
      intro:
        'The glowing stretch on the bench is the standard marker, and the brief says ' +
        'it stays exactly as it is: not a block moved. It still has to be possible to ' +
        'shut it up when the microscope room asks. Every blocker you have shuts one ' +
        'promoter it was built for, and nothing was ever built for this one. A guide ' +
        'is written for whatever stretch of DNA you name, and the blunt scissors go ' +
        'wherever it sends them.',
      unlocks: Object.freeze(['dCas9', 'gAnderson', 'gLac', 'gTet']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 11, burden: 2.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Leave the marker alone and build around it. A guide goes in a stretch of its own.',
        'A guide needs no Volume block in front of it: it is RNA, and is never translated.',
        'The scissors are a gene like any other, and they need a Volume block.',
        'Put the guide behind the IPTG switch, so the silencing is what IPTG turns on.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'untouched',
          text: 'The marker is still there, exactly as it was',
          check: function (ctx) {
            return holdsRun(ctx.construct, ['J23119', 'B0034', 'GFP', 'B0015']);
          },
          progress: function (ctx) {
            return holdsRun(ctx.construct, ['J23119', 'B0034', 'GFP', 'B0015'])
              ? 'untouched' : 'changed';
          },
        }),
        conditionObjective({
          id: 'lit',
          name: 'GFP',
          chemicals: { IPTG: 'off' },
          want: 'on',
          text: 'With no IPTG: green above 300 AU',
        }),
        conditionObjective({
          id: 'silenced',
          name: 'GFP',
          chemicals: { IPTG: 'on' },
          want: 'off',
          text: 'With IPTG in: green below 100 AU',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (!holdsRun(ctx.construct, ['J23119', 'B0034', 'GFP', 'B0015'])) {
          return 'The marker has been changed. Put it back as it was and work around it: that is the whole of the problem.';
        }
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow now.';
        const codes = ctx.validation.warnings.map(function (w) { return w.code; });
        if (codes.indexOf('no-scissors') !== -1) return 'There is a guide here with nothing to carry. Add a stretch that makes dCas9.';
        if (codes.indexOf('no-guide') !== -1) return 'The scissors are being made with nowhere to go. Add the guide for the always-on family.';
        const iptg = chemLevel(r, 'IPTG') > 0;
        if (!iptg && v <= ctx.onAbove) return 'It is silenced with no IPTG in, so the guide is being made whatever you do. Drive the guide from the IPTG switch instead.';
        if (iptg && v >= ctx.offBelow) return 'IPTG is in and the marker is still lit. Make more of the guide, or more of the scissors: it takes plenty of both.';
        if (!iptg) return 'Lit with nothing added, as it should be. Now press IPTG and run this same construct again.';
        return null;
      },
    }),

    /*
     A recombinase is the other kind of memory. The latch in chapter thirteen remembers
     in protein, which is why a wash can be argued with at all; this remembers in the
     DNA, by throwing a stretch of it away. Nothing brings it back, so the lesson is as
     much about when NOT to use one.
    */

    Object.freeze({
      id: 25,
      chapter: 6,
      title: LESSON_TITLES[25],
      goal: 'Make a marker that one splash of sugar puts out for good.',
      intro:
        'The culture collection wants a strain that can be retired. It glows on the ' +
        'shelf, and when a splash of arabinose says so it stops glowing and never ' +
        'starts again, however long it is grown on afterwards. A blocker will not do ' +
        'it: blockers wash out. Two landing sites and the cutter between them take the ' +
        'glowing stretch out of the DNA altogether. The splash comes at the first hour ' +
        'and is gone by the second.',
      unlocks: Object.freeze(['Bxb1', 'attB', 'attP']),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      /* The brief’s own splash: an hour of arabinose, then the dish is back to plain. */
      events: Object.freeze([
        Object.freeze({ from: 60, to: 120, add: Object.freeze({ arabinose: 1 }) }),
      ]),
      par: Object.freeze({ parts: 10, burden: 2.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The two sites go either side of what you want gone: the whole glowing stretch, starter and all.',
        'A landing site is punctuation, not a recipe. It needs no Volume block and makes nothing.',
        'The cutter must be quiet until the splash arrives, so put it behind the sugar switch.',
        'Build the cutter off the always-on starter and it cuts before you ever see the glow.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'lit-first',
          text: 'Glowing before the splash: green above 300 AU at the first hour',
          check: function (ctx) {
            return levelAt(ctx.result, 'GFP', 50) > ctx.onAbove;
          },
          progress: function (ctx) {
            return Math.round(levelAt(ctx.result, 'GFP', 50)) + ' AU';
          },
        }),
        Object.freeze({
          id: 'cut',
          text: 'The glowing stretch is cut out of the DNA, not just switched off',
          check: function (ctx) {
            return flipShare(ctx.result, 'bxb1') >= 0.9;
          },
          progress: function (ctx) {
            return Math.round(flipShare(ctx.result, 'bxb1') * 100) + '% cut';
          },
        }),
        Object.freeze({
          id: 'dark-after',
          text: 'Dark long after the splash has gone: green below 100 AU at the end',
          check: function (ctx) {
            return reporterLevel(ctx.result, 'GFP') < ctx.offBelow;
          },
          progress: function (ctx) {
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'nothing' : Math.round(v) + ' AU';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const codes = ctx.validation.warnings.map(function (w) { return w.code; });
        if (codes.indexOf('lone-site') !== -1) return 'One landing site on its own has nothing to pair with. Add its partner on the far side of the glowing stretch.';
        if (codes.indexOf('no-flipper') !== -1) return 'The sites are a pair, but nothing makes the cutter. Add a stretch that makes it.';
        if (codes.indexOf('no-sites') !== -1) return 'The cutter is being made with nothing to cut. Put a site either side of what should go.';
        const early = levelAt(r, 'GFP', 50);
        const cut = flipShare(r, 'bxb1');
        if (early <= ctx.onAbove && cut >= 0.9) return 'It was cut before you ever saw it glow, so the cutter is being made with nothing added. Drive it from the sugar switch.';
        if (early <= ctx.onAbove) return 'Nothing is glowing in the first hour. Start with a marker bright on its own, then put the sites around it.';
        if (cut < 0.9) return 'The splash came and went and the stretch is still there. More cutter during that hour: a stronger Volume block, or a stronger switch.';
        return null;
      },
    }),

    /*
     A counter. The trick is that cutting a stopper out leaves the starter above it
     reading on into the next stretch, so the first splash does not do the job itself:
     it wires up the thing that the second splash then drives. Getting the first cutter
     slow enough that it finishes near the end of its own splash is the whole puzzle.
    */

    Object.freeze({
      id: 26,
      chapter: 6,
      title: LESSON_TITLES[26],
      goal: 'Make a lamp that ignores the first splash of sugar and goes out on the second.',
      intro:
        'Two splashes of arabinose are coming, four hours apart. The lamp has to be ' +
        'burning after the first one and out after the second, and once it is out it ' +
        'stays out. One cutter cannot tell one splash from two. Two can, if the first ' +
        'one\u2019s job is to take a stopper out of the way, so that the second cutter is ' +
        'only ever made once the first splash has been and gone.',
      unlocks: Object.freeze(['phiC31', 'attB31', 'attP31']),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      /* The brief\u2019s own two splashes, an hour each, four hours apart. */
      events: Object.freeze([
        Object.freeze({ from: 60, to: 120, add: Object.freeze({ arabinose: 1 }) }),
        Object.freeze({ from: 300, to: 360, add: Object.freeze({ arabinose: 1 }) }),
      ]),
      tEnd: 600,
      par: Object.freeze({ parts: 16, burden: 2.4 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Put the first cutter\u2019s sites around its own stopper, not around a whole stretch.',
        'With that stopper gone, the sugar switch reads on into whatever stretch comes next. Put the second cutter there.',
        'The second family ignores the first family\u2019s sites, so give the lamp sites of its own.',
        'If the lamp dies on the first splash, the first cutter is too quick: a weaker Volume block in front of it buys the time.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'after-one',
          text: 'Still burning after the first splash: green above 200 AU at four hours',
          check: function (ctx) {
            return levelAt(ctx.result, 'GFP', 280) > 200;
          },
          progress: function (ctx) {
            return Math.round(levelAt(ctx.result, 'GFP', 280)) + ' AU';
          },
        }),
        Object.freeze({
          id: 'after-two',
          text: 'Out after the second splash: green below 100 AU at the end',
          check: function (ctx) {
            return reporterLevel(ctx.result, 'GFP') < ctx.offBelow;
          },
          progress: function (ctx) {
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'nothing' : Math.round(v) + ' AU';
          },
        }),
        Object.freeze({
          id: 'in-the-dna',
          text: 'The lamp is cut out of the DNA, so it cannot come back',
          check: function (ctx) {
            return flipShare(ctx.result, 'phic31') >= 0.8;
          },
          progress: function (ctx) {
            return Math.round(flipShare(ctx.result, 'phic31') * 100) + '% cut';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const codes = ctx.validation.warnings.map(function (w) { return w.code; });
        if (codes.indexOf('lone-site') !== -1) return 'A landing site here has no partner of its own family.';
        if (codes.indexOf('no-flipper') !== -1) return 'A pair of sites here has no cutter to work on it.';
        if (codes.indexOf('no-sites') !== -1) return 'A cutter here has no pair of its own sites to work on.';
        const one = levelAt(r, 'GFP', 280);
        const end = reporterLevel(r, 'GFP');
        if (one <= 200 && end < ctx.offBelow) {
          return 'It went out on the first splash. The second cutter is being made too soon: slow the first one down, or make less of the second.';
        }
        if (one > 200 && end >= ctx.offBelow) {
          return 'It survived the first splash, which is the hard half. Now the second splash has to finish it: more of the second cutter once the stopper is gone.';
        }
        if (one <= 200) return 'The lamp is not burning at four hours. Start from a lamp bright on its own, then put the sites around it.';
        return null;
      },
    }),

    /*
     The load level. Everything in the cell is translated by the same ribosomes, and
     past the limit they are shared out: the total is capped, so the only way to give
     one stretch more is to ask less of the others. Four colours at once is the
     cleanest way to put a player against that ceiling.
    */

    Object.freeze({
      id: 36,
      chapter: 6,
      title: LESSON_TITLES[36],
      goal:
        'A cell that ignores ten minutes of light and answers two hours of it, with the ' +
        'flicker barely showing at all.',
      intro:
        'The lamp over this bench is on a timer, and it is not yours to touch: ten ' +
        'minutes on, a long dark stretch, then up for the rest of the run. Anything ' +
        'that simply reads the light answers both, because a flicker is the same light ' +
        'as a morning, only shorter. Something has to tell the difference, and the ' +
        'only difference there is, is how long it lasted.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      /* The obvious try. It answers the flicker as readily as the morning. */
      seed: Object.freeze(['pDawn', 'B0034', 'GFP', 'B0015']),
      /*
       * The lamp's timer. It is the level's own, on every run, and the dial on the dish
       * stays where it is: an objective only counts with the dish's own lamp left off.
       */
      events: Object.freeze([
        Object.freeze({ from: 0, to: 10, set: Object.freeze({ light: 0.8 }) }),
        Object.freeze({ from: 120, to: 100000, set: Object.freeze({ light: 0.8 }) }),
      ]),
      /* Ten blocks for the tidiest answer: both halves of the gate off one starter. */
      par: Object.freeze({ parts: 10, burden: 2.8 }),
      hintAfter: 3,
      hints: Object.freeze([
        'There is nothing to pour in and nothing to set. Leave the dial dark and run it: the lamp does the rest.',
        'A switch that needs two things at once is slow on purpose. Neither half of it is enough.',
        'Make both halves of that switch from the same sensing starter: the helper, and the signal the helper needs.',
        'Ten minutes makes a little of each, and a little of each multiplied together is nothing. Two hours makes plenty of both.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'awake',
          text: 'Awake by the end: green above 600 AU',
          check: function (ctx) {
            if (!ctx.result || !inWorld(ctx.result, { light: { below: 0.05 } })) return false;
            return reporterLevel(ctx.result, 'GFP') > 600;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
          setup: Object.freeze({ chemicals: {}, where: Object.freeze({ light: { below: 0.05 } }) }),
        }),
        Object.freeze({
          id: 'ignores',
          text: 'The flicker barely shows: under a tenth of that',
          check: function (ctx) {
            if (!ctx.result || !inWorld(ctx.result, { light: { below: 0.05 } })) return false;
            const end = reporterLevel(ctx.result, 'GFP');
            if (!(end > 600)) return false;
            return highestBefore(ctx.result, 'GFP', 60) < end / 10;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const peak = highestBefore(ctx.result, 'GFP', 60);
            return Math.round(peak) + ' AU at its highest';
          },
          setup: Object.freeze({ chemicals: {}, where: Object.freeze({ light: { below: 0.05 } }) }),
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (!inWorld(r, { light: { below: 0.05 } })) {
          return 'The dish\u2019s own lamp is up, so the cell never sees the dark stretch. Take the light dial back to nothing.';
        }
        const end = reporterLevel(r, 'GFP');
        if (end === undefined) return 'Nothing here makes Green glow yet.';
        const peak = highestBefore(r, 'GFP', 60);
        if (peak >= end / 10 && peak > ctx.offBelow) {
          return 'The flicker shows as plainly as the morning does: ' + Math.round(peak) +
            ' AU against ' + Math.round(end) + '. Whatever reads the light is answering it straight away.';
        }
        if (end <= 600) {
          return 'It holds its nerve through the flicker, but it is only at ' + Math.round(end) +
            ' AU by the end. Both halves of the gate are being made too faintly.';
        }
        return null;
      },
    }),

    /*
     * The instrument has a lag of its own. Every reading the player has taken so far
     * has been taken at four hours, where everything has settled and the difference
     * between the protein that is there and the protein that is glowing hardly shows.
     * Ask for a reading at half past and it shows enormously: the chromophore has to
     * form before the protein gives off any light at all, and that takes four minutes
     * for the oldest green and the best part of an hour for some reds.
     *
     * So this level cannot be answered by building harder. The brightest reporter in
     * the drawer is one of the slowest, and two stretches of it make plenty of protein
     * and not much light. The answer is to pick the instrument to suit the clock, which
     * is a thing a working lab does every week and a thing no circuit can make up for.
     */
    Object.freeze({
      id: 39,
      chapter: 6,
      title: LESSON_TITLES[39],
      goal:
        'A reading at half past: over 550 AU of light, and nearly all of the protein ' +
        'already glowing.',
      intro:
        'Someone is coming round at half past with a handheld reader, and whatever is ' +
        'glowing then is the answer; there is no waiting for it to settle. A protein ' +
        'is made dark and lights up afterwards, each one at its own speed, so what you ' +
        'pick to glow with matters more here than anything you do to the starter.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      /* The handsome try: the brightest green in the drawer, twice over. It makes half
         again as much protein as the plain one and is still dark at half past. */
      seed: Object.freeze(['J23119', 'B0034', 'sfGFP', 'B0015', 'J23119', 'B0034', 'sfGFP', 'B0015']),
      /* Eight blocks: two stretches of the fast green. A high-copy ring does it in four. */
      par: Object.freeze({ parts: 8, burden: 2.6 }),
      hintAfter: 2,
      hints: Object.freeze([
        'Run it and read the two numbers apart: how much protein there is, and how much of it is giving off light.',
        'Nothing is wrong with the circuit. It is making plenty. The light is behind the protein.',
        'Each glow in the drawer lights up at its own speed. The lab book has the times.',
        'The plain green is the quickest of them, and the brightest green is nearly four times slower.',
        'Then it is only a matter of making enough of it: a second stretch, or a ring with more copies on it.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'reading',
          text: 'Light at half past: over 550 AU glowing',
          check: function (ctx) {
            const best = brightestAt(ctx.result, 30);
            return !!best && best.lit > 550;
          },
          progress: function (ctx) {
            const best = brightestAt(ctx.result, 30);
            if (!best) return null;
            return Math.round(best.lit) + ' AU glowing';
          },
        }),
        Object.freeze({
          id: 'settled',
          text: 'And lit, not merely made: 65% of it glowing',
          check: function (ctx) {
            const best = brightestAt(ctx.result, 30);
            if (!best) return false;
            const there = levelAt(ctx.result, best.name, 30);
            return there > 1 && best.lit / there >= 0.65;
          },
          progress: function (ctx) {
            const best = brightestAt(ctx.result, 30);
            if (!best) return null;
            const there = levelAt(ctx.result, best.name, 30);
            if (!(there > 1)) return 'nothing made';
            return Math.round((best.lit / there) * 100) + '% of it lit';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const best = brightestAt(ctx.result, 30);
        if (!best) return 'Nothing here glows at all yet. One starter, one Volume block, one glow, one stopper.';
        const there = levelAt(ctx.result, best.name, 30);
        const share = there > 1 ? best.lit / there : 0;
        if (share < 0.65) {
          return 'At half past the cell holds ' + Math.round(there) + ' AU of ' + best.part.plain.toLowerCase() +
            ' and only ' + Math.round(best.lit) + ' of it is giving off light. It takes about ' +
            best.part.mature + ' minutes to half light up, and the reader will not wait.';
        }
        if (best.lit <= 550) {
          return 'That one lights up quickly enough, and there is not enough of it: ' +
            Math.round(best.lit) + ' AU of light at half past. Make more of it.';
        }
        return null;
      },
    }),

    /*
     * Control that works on the message. Every switch the player has built so far has
     * needed a protein, and a protein costs an hour and a great many ribosomes. A
     * small RNA is finished the moment it is transcribed, and it covers the landing
     * pad of whatever message it was written against. The brief asks for an inverter
     * that costs the cell almost nothing while it is holding the light off, which is
     * the one thing the protein route cannot do.
     */
    Object.freeze({
      id: 37,
      chapter: 6,
      title: LESSON_TITLES[37],
      goal:
        'Green in the dark, out under the lamp, and costing the cell almost nothing ' +
        'while it is out.',
      intro:
        'Everything you have switched off so far has been switched off by a protein, ' +
        'and a protein is expensive: a whole stretch transcribed, translated and piled ' +
        'up before anything happens. There is another way. A small RNA is finished the ' +
        'moment it is made, and it pairs with the landing pad of the message it was ' +
        'written against, so the ribosomes never get on. Nothing is translated to do ' +
        'it. The brief is an inverter whose off costs the cell next to nothing.',
      unlocks: Object.freeze(['srMicC', 'srMicF', 'B0034L', 'taR12']),
      chemicals: Object.freeze([]),
      /* An always-on green. Switching it off is the whole of the work. */
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      /* Seven blocks for the tidiest answer: the lamp stretch is three of them. */
      par: Object.freeze({ parts: 7, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The silencer is in the drawer. It needs a starter and a stopper, and no Volume block at all.',
        'It is RNA. Like a guide, it is never translated, so nothing lands in front of it.',
        'Pick the silencer written against the Volume block the glow is using.',
        'A light switch that makes the silencer: pDawn, the silencer, a stopper. Three blocks.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'dark-lit',
          text: 'In the dark, at 37: green above 600 AU',
          name: 'GFP',
          /* Pinned to the usual warmth: the cold room would hand you the number. */
          where: { light: { below: 0.05 }, temperature: { above: 36, below: 38 } },
          want: 'on',
          above: 600,
        }),
        conditionObjective({
          id: 'lamp-out',
          text: 'Under the lamp, 0.7 and over: under 100 AU',
          name: 'GFP',
          where: { light: { above: 0.7 } },
          want: 'off',
        }),
        Object.freeze({
          id: 'costs-nothing',
          text: 'And under the lamp it costs the cell under 0.3',
          check: function (ctx) {
            const r = ctx.result;
            if (!r || !inWorld(r, { light: { above: 0.7 } })) return false;
            return typeof r.load === 'number' && r.load < 0.3 &&
              reporterLevel(r, 'GFP') < ctx.offBelow;
          },
          progress: function (ctx) {
            const r = ctx.result;
            if (!r || typeof r.load !== 'number') return null;
            return r.load.toFixed(2) + ' with the lamp ' +
              (inWorld(r, { light: { above: 0.7 } }) ? 'up' : 'down');
          },
          setup: Object.freeze({ chemicals: {}, where: Object.freeze({ light: { above: 0.8 } }) }),
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet.';
        const lamp = envLevel(r, 'light');
        if (lamp < 0.05 && v <= 600) {
          return 'In the dark it is only at ' + Math.round(v) +
            ' AU. Something is holding the glow down even with the lamp off.';
        }
        if (lamp < 0.05) return 'Bright in the dark, as it should be. Now bring the lamp up to 0.8 and run it again.';
        if (lamp >= 0.7 && v >= ctx.offBelow) {
          return 'The lamp is up and it is still at ' + Math.round(v) +
            ' AU. Either nothing is making the silencer, or the silencer is written ' +
            'against a Volume block the glow is not using.';
        }
        if (lamp >= 0.7 && r.load >= 0.3) {
          return 'It goes out, but it is still costing the cell ' + r.load.toFixed(2) +
            '. Something is being translated to do the switching. A small RNA never is.';
        }
        return null;
      },
    }),

    /*
     * An AND gate with no clever starter in it at all. A protein cut in two is
     * nothing in halves: each half goes behind a different switch, and the cell is
     * dark until both are thrown, because only then do the halves meet and fold back
     * into a working protein. Doing this with promoters takes a cascade, and a
     * cascade is slower, leakier and dearer than two genes.
     */
    Object.freeze({
      id: 38,
      chapter: 6,
      title: LESSON_TITLES[38],
      goal: 'Green only when IPTG and sugar are both in the dish, and dark for either one alone.',
      intro:
        'Two signals, one answer, and the answer is only yes when both are there. You ' +
        'could build that out of starters, with one switch driving a blocker that ' +
        'holds a second switch shut, and it would be slow and leaky and cost two ' +
        'stretches anyway. There is a tidier way: cut the glow itself in two. Neither ' +
        'half of it is anything. Put each half behind one of the switches, and the ' +
        'two halves only ever meet in a cell that has been given both.',
      unlocks: Object.freeze(['GFPn', 'GFPc', 'T7n', 'T7c', 'pT7']),
      chemicals: Object.freeze([]),
      /* The obvious try: one switch, the whole glow. It answers one signal. */
      seed: Object.freeze(['pLac', 'B0034', 'GFP', 'B0015']),
      /* Eight blocks: two stretches, one half of the glow in each. */
      par: Object.freeze({ parts: 8, burden: 2.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Both halves are in the Make drawer. Each one needs its own starter, Volume block and stopper.',
        'Put one half behind the IPTG switch and the other behind the sugar switch.',
        'Run it four times without changing a block: nothing in, IPTG alone, sugar alone, then both.',
        'Whichever half is scarcer sets how much whole glow there is, so give both halves a strong Volume block.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'both',
          text: 'IPTG and sugar together: green above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'on' },
          where: { temperature: { above: 36, below: 38 } },
          want: 'on',
        }),
        conditionObjective({
          id: 'iptg-only',
          text: 'IPTG alone: under 100 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'off',
        }),
        conditionObjective({
          id: 'sugar-only',
          text: 'Sugar alone: under 100 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'off',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const iptg = chemLevel(r, 'IPTG') > 0;
        const sugar = chemLevel(r, 'arabinose') > 0;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes Green glow yet, in halves or whole.';
        if (iptg && sugar && v <= ctx.onAbove) {
          return 'Both are in and it is only at ' + Math.round(v) +
            ' AU. Whichever half is scarcer sets the whole: check both Volume blocks.';
        }
        if (iptg !== sugar && v >= ctx.offBelow) {
          return 'One signal alone lights it at ' + Math.round(v) +
            ' AU. Something whole is being made; the glow has to be in halves for this.';
        }
        if (!iptg && !sugar) return 'Nothing is in the dish. Try IPTG on its own first, then sugar, then both.';
        return null;
      },
    }),

    Object.freeze({
      id: 27,
      chapter: 6,
      title: LESSON_TITLES[27],
      goal: 'Four jobs at once, out of one cell, with all four done well.',
      intro:
        'The open day wants one cell doing four things at the same time: green, red ' +
        'and blue on the slide, and a flask that smells of bananas. Four stretches at ' +
        'full strength is more than this cell has ribosomes for, so they are shared ' +
        'out and everything comes out slower. There is no trick that makes more of ' +
        'them, and the numbers are quoted at 37 degrees, so the cold room is no way ' +
        'round it either. The only thing you can do is make sure nothing else is ' +
        'taking a share.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 16, burden: 4.1 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Four stretches, one per job, and the strongest starter and landing pad on each.',
        'Watch the line under the run: it says how much of the cell is being shared out.',
        'Anything else being made, a blocker or a cutter or a spare copy, takes its share too.',
        'Blue is dimmer than the others for the same amount of reading, so its bar is lower.',
      ]),
      objectives: Object.freeze([
        bandObjective('green', 'GFP', 650, 100000, 'Green above 650 AU'),
        bandObjective('red', 'RFP', 650, 100000, 'Red above 650 AU'),
        bandObjective('blue', 'BFP', 500, 100000, 'Blue above 500 AU'),
        acrossRuns({
          id: 'bananas',
          text: 'And the flask smells of bananas',
          when: function () { return true; },
          met: function (run, what) { return !!what.scent && what.scent.strength >= 1; },
          says: function (run, what) {
            return what.scent
              ? Math.round(what.scent.strength * 100) + '% of a full smell'
              : 'nothing made';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const jobs = ['GFP', 'RFP', 'BFP', 'BSMT1'];
        const bars = { GFP: 650, RFP: 650, BFP: 500, BSMT1: 500 };
        if (jobs.every(function (name) { return reporterLevel(r, name) >= bars[name]; })) return null;
        const missing = jobs.filter(function (name) {
          return !(reporterLevel(r, name) > 0);
        });
        if (missing.length) return 'Nothing here does ' + missing.length +
          ' of the four jobs yet. One stretch each.';
        if (r.squeeze < 0.995 && r.load > 4.3) {
          return 'The ribosomes are stretched further than four jobs needs. Something ' +
            'else in here is taking a share: take it out and the four get it back.';
        }
        if (r.squeeze < 0.995) {
          return 'The ribosomes are shared out, which is simply what four jobs costs. ' +
            'Make sure each of the four is on the strongest starter and landing pad you have.';
        }
        return null;
      },
    }),

    /*
     The dials. Copy number is one knob on the whole circuit at once, so it sets how
     loud everything is and nothing about the balance; a spacer in a starter sets the
     balance and nothing about the rest. Asking for two numbers at once is the only
     way to make a player feel which knob does which.
    */

    Object.freeze({
      id: 28,
      chapter: 6,
      title: LESSON_TITLES[28],
      goal: 'Two colours, each landing on a number the brief has already decided.',
      intro:
        'The standards lab wants a reference strain: red at 600 AU and green at half ' +
        'that, 300 AU, both out of the same cell. You have two dials now. The copy ' +
        'number sets how many of the construct the cell carries, which makes ' +
        'everything louder or quieter together. A spacer dropped into a starter turns ' +
        'that one starter down and leaves the rest alone. One sets the level, the ' +
        'other sets the balance. The three rings in the drawer do the same job as the ' +
        'copy dial, in the three steps a real plasmid comes in.',
      unlocks: Object.freeze(['dialHalf', 'dialQuarter', 'dialTenth', 'pSB3K3', 'pSB1C3', 'pSB4K5']),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      /* The copy-number dial appears on the bench for this level and after it. */
      copies: true,
      par: Object.freeze({ parts: 9, burden: 1.6 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Get the balance right first: green has to be half of red, whatever they add up to.',
        'A dial goes straight after the starter it turns down, before the Volume block.',
        'Then slide the copy number until the pair of them land in their bands.',
        'The copy dial moves both colours by the same amount, so it can never fix the balance.',
        'A ring at the end of the construct does the same thing, in three fixed steps.',
      ]),
      objectives: Object.freeze([
        bandObjective('red', 'RFP', 560, 640, 'Red between 560 and 640 AU'),
        bandObjective('green', 'GFP', 280, 330, 'Green between 280 and 330 AU'),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const red = reporterLevel(r, 'RFP');
        const green = reporterLevel(r, 'GFP');
        if (!(red > 0) || !(green > 0)) return 'Both colours have to be coming out of the one cell.';
        const ratio = red / green;
        if (ratio > 2.4) return 'Green is too far under red. Turn red down, or take the dial off green.';
        if (ratio < 1.7) return 'Green is too close to red. A dial in green\u2019s starter brings it down without touching red.';
        if (red > 640 || green > 330) return 'The balance is right and the pair of them are too loud. Fewer copies.';
        if (red < 560 || green < 280) return 'The balance is right and the pair of them are too quiet. More copies.';
        return null;
      },
    }),

    /*
     Co-culture. Two strains share the flask: each keeps its own DNA and its own
     protein, and only the small molecules cross. Your cell is judged on what it makes
     the OTHER one do, which is a different feeling from every level before it.
    */

    Object.freeze({
      id: 29,
      chapter: 6,
      title: LESSON_TITLES[29],
      goal: 'Make the reporter strain glow in the cold, without touching the reporter strain.',
      intro:
        'There is a second strain in the flask and you are not allowed to open it. It ' +
        'carries the listener: it makes the receiver protein all the time, and its ' +
        'green comes on when it hears the crowd signal. Your strain shares the flask ' +
        'with it. Nothing crosses between the two but small molecules, so the only way ' +
        'to reach it is to call. The brief is that the flask lights up in the cold ' +
        'room and stays dark on the bench.',
      /* The strain in the other half of the flask. You cannot change it. */
      partner: Object.freeze(['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015']),
      partnerName: 'the listener',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      seed: Object.freeze([]),
      hintAfter: 3,
      hints: Object.freeze([
        'The listener answers the crowd signal and nothing else. Your job is to make some.',
        'The recipe that makes the crowd signal is luxI. It needs a starter and a landing pad like any gene.',
        'The starter has to be one that reads the cold: the dish is the only thing telling you which room you are in.',
        'Your own cell has nothing to show for it. Watch the line about the other strain.',
      ]),
      objectives: Object.freeze([
        flaskObjective({
          id: 'dark-warm',
          name: 'GFP',
          where: { temperature: { above: 35 } },
          want: 'off',
          text: 'On the bench at 37\u00b0C: the other strain below 100 AU',
        }),
        flaskObjective({
          id: 'lit-cold',
          name: 'GFP',
          where: { temperature: { below: 28 } },
          want: 'on',
          text: 'In the cold room: the other strain above 300 AU',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const theirs = partnerLevel(r, 'GFP');
        const signal = r.flask && r.flask.signals ? r.flask.signals.AHL || 0 : 0;
        const cold = envLevel(r, 'temperature') < 28;
        if (!signal) {
          return 'Nothing in the flask is making the crowd signal, so the listener has ' +
            'nothing to hear. luxI is the recipe that makes it.';
        }
        if (!cold && theirs >= ctx.offBelow) {
          return 'The call is going out on the bench as well. Put the caller behind a ' +
            'starter that only reads in the cold.';
        }
        if (cold && theirs <= ctx.onAbove) {
          return 'The cold room is not calling loudly enough yet. A stronger landing ' +
            'pad in front of the caller, or more copies of it.';
        }
        if (!cold) return 'Dark on the bench, which is half of it. Now run the same construct in the cold room.';
        return null;
      },
    }),

    Object.freeze({
      id: 105,
      chapter: 6,
      boss: true,
      grantsThrough: 29,
      /*
       * Chaos on, as every finale has it. Each stage holds under all three events,
       * which is why the cutter in the last one sits behind the weak landing pad: a
       * sugar rush must not be able to retire the strain by accident.
       */
      chaos: true,
      eyebrow: 'Chapter six finale',
      title: LESSON_TITLES[105],
      goal: 'Hand the strain over: quiet on request, every colour on one slide, and a way to retire it.',
      intro:
        'The collection is taking the strain off your hands, and the form has three ' +
        'boxes on it. It has to go quiet when the microscope room asks. It has to show ' +
        'every colour the imaging course wants, out of the one cell. And there has to ' +
        'be a way of retiring it that nobody can argue back out of.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 12, burden: 3.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct, and an objective met is kept while you build the next.',
        'The first stage is level twenty-four: a guide behind the IPTG switch, and the scissors made all the time.',
        'The middle stage is level twenty-seven with one colour fewer, so there is room to spare.',
        'The last stage is level twenty-five with IPTG in place of sugar, and the cutter on the weak Volume block so a sugar rush cannot fire it.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Quiet on request',
          brief:
            'A marker on an always-on starter, and a way of shutting it up with IPTG ' +
            'that does not touch the marker itself.',
          objectives: Object.freeze(['lit', 'hushed', 'by-guide']),
        }),
        Object.freeze({
          title: 'Every colour on one slide',
          brief: 'Green, red and blue, all three out of the one cell, all three bright.',
          objectives: Object.freeze(['three-colours']),
        }),
        Object.freeze({
          title: 'A way to retire it',
          brief:
            'Bright on the shelf, and when IPTG goes in the glowing stretch leaves the ' +
            'DNA for good rather than simply switching off.',
          objectives: Object.freeze(['on-the-shelf', 'retired', 'for-good']),
        }),
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'lit',
          name: 'GFP',
          chemicals: { IPTG: 'off' },
          want: 'on',
          text: 'With no IPTG: green above 300 AU',
        }),
        conditionObjective({
          id: 'hushed',
          name: 'GFP',
          chemicals: { IPTG: 'on' },
          want: 'off',
          text: 'With IPTG in: green below 100 AU',
        }),
        Object.freeze({
          id: 'by-guide',
          text: 'Shut by a guide and the blunt scissors, not by a blocker',
          check: function (ctx) {
            const held = ctx.construct || [];
            return held.indexOf('dCas9') !== -1 &&
              held.some(function (id) { return GUIDE_IDS.indexOf(id) !== -1; });
          },
          progress: function (ctx) {
            const held = ctx.construct || [];
            if (held.indexOf('dCas9') === -1) return 'no scissors';
            return held.some(function (id) { return GUIDE_IDS.indexOf(id) !== -1; })
              ? 'guided' : 'no guide';
          },
        }),
        Object.freeze({
          id: 'three-colours',
          text: 'Green, red and blue all above 400 AU at once',
          check: function (ctx) {
            return ['GFP', 'RFP', 'BFP'].every(function (name) {
              return reporterLevel(ctx.result, name) > 400;
            });
          },
          progress: function (ctx) {
            return ['GFP', 'RFP', 'BFP'].map(function (name) {
              const v = reporterLevel(ctx.result, name);
              return v === undefined ? '—' : Math.round(v);
            }).join(' / ') + ' AU';
          },
        }),
        conditionObjective({
          id: 'on-the-shelf',
          name: 'GFP',
          chemicals: { IPTG: 'off' },
          want: 'on',
          text: 'On the shelf, with nothing added: green above 300 AU',
        }),
        conditionObjective({
          id: 'retired',
          name: 'GFP',
          chemicals: { IPTG: 'on' },
          want: 'off',
          text: 'With IPTG in: green below 100 AU',
        }),
        Object.freeze({
          id: 'for-good',
          text: 'And the stretch is cut out of the DNA, so it cannot come back',
          check: function (ctx) {
            /* The live run only: a kept run remembers its levels, not its DNA. */
            return chemLevel(ctx.result, 'IPTG') > 0 && flipOf(ctx.result) >= 0.9;
          },
          progress: function (ctx) {
            return Math.round(flipOf(ctx.result) * 100) + '% cut';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const held = ctx.construct || [];
        const sites = held.indexOf('attB') !== -1 && held.indexOf('attP') !== -1;
        const colours = ['GFP', 'RFP', 'BFP'].filter(function (name) {
          return reporterLevel(r, name) > 400;
        });
        if (colours.length >= 2 && colours.length < 3) {
          return 'Two colours of the three are up. Anything else being made is taking ' +
            'a share of the cell away from the rest.';
        }
        if (sites && chemLevel(r, 'IPTG') > 0 && flipOf(r) < 0.9) {
          return 'The cutter has not finished. More of it while the IPTG is in, or ' +
            'leave the sites around the whole glowing stretch.';
        }
        if (!sites && held.indexOf('dCas9') === -1) {
          return 'Clear the stages in order. The first one wants the scissors and a ' +
            'guide: no blocker was ever built for an always-on starter.';
        }
        return null;
      },
    }),

    /* ------------------------------------------- chapter seven: neighbours

     One cell has a ceiling, and chapter six put the player against it. The way past
     it is to stop asking one cell to do everything. That takes two things: a channel
     nothing else in the drawer is using, and the habit of judging a flask rather than
     a cell.
    */

    Object.freeze({
      id: 30,
      chapter: 7,
      title: LESSON_TITLES[30],
      goal: 'A switch that answers DAPG and nothing else on the rack.',
      intro:
        'Everything you build from here on shares a flask with somebody else\u2019s work, ' +
        'and the first rule of that is not to answer their post. IPTG, aTc and sugar ' +
        'are all in use somewhere in this building. DAPG is not. Build a lamp that ' +
        'comes on for DAPG and sits there when every other bottle on the rack goes in ' +
        'at once.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 8, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The DAPG switch is held shut by its own blocker, PhlF, which the host does not make.',
        'That blocker is a tight one. On the strong starter and landing pad it shuts the switch so hard that DAPG cannot open it again.',
        'Weak starter, weak landing pad: you want just enough blocker to hold it, and no more.',
        'Then run it three ways: nothing in, DAPG in, and the rest of the rack in.',
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'quiet',
          name: 'GFP',
          chemicals: { DAPG: 'off', IPTG: 'off', aTc: 'off', arabinose: 'off' },
          want: 'off',
          text: 'Nothing in the dish: green below 100 AU',
        }),
        conditionObjective({
          id: 'answers',
          name: 'GFP',
          chemicals: { DAPG: 'on' },
          want: 'on',
          above: 600,
          text: 'DAPG in: green above 600 AU',
        }),
        conditionObjective({
          id: 'ignores',
          name: 'GFP',
          chemicals: { DAPG: 'off', IPTG: 'on', aTc: 'on', arabinose: 'on' },
          want: 'off',
          text: 'IPTG, aTc and sugar all in at once: green still below 100 AU',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const v = reporterLevel(r, 'GFP');
        if (v === undefined) return 'Nothing here makes green yet.';
        const dapg = chemLevel(r, 'DAPG') > 0;
        if (dapg && v <= 600) {
          return 'DAPG is in and the lamp is still down. There is too much blocker for ' +
            'it to pull off: a weaker starter or a weaker landing pad in front of PhlF.';
        }
        if (!dapg && v >= ctx.offBelow) {
          return 'It is lit with no DAPG in. Something has to hold the switch shut: ' +
            'PhlF is the blocker it answers to, and the host makes none of it.';
        }
        if (!dapg) return 'Dark as it should be. Now press DAPG and run the same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 31,
      chapter: 7,
      title: LESSON_TITLES[31],
      goal: 'Turn a bottle on the rack into a message the strain next door can hear.',
      intro:
        'The listener strain is back in the flask with you, still not yours to open: ' +
        'it glows when it hears the crowd signal and ignores everything else. The ' +
        'microscope room would like to light it from the rack. They have DAPG. It ' +
        'hears nothing but the call, so something has to stand in the middle and pass ' +
        'the message on.',
      partner: Object.freeze(['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015']),
      partnerName: 'the listener',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 8, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Your cell hears DAPG; the listener hears the call. You are the translator.',
        'The DAPG switch from the last level, with luxI behind it instead of the lamp.',
        'Your own cell has nothing to show for it. Watch the line about the other strain.',
        'If the listener glows with nothing added, the switch is leaking: less blocker, or a weaker landing pad on the caller.',
      ]),
      objectives: Object.freeze([
        flaskObjective({
          id: 'silent',
          name: 'GFP',
          chemicals: { DAPG: 'off' },
          want: 'off',
          text: 'No DAPG: the listener stays below 100 AU',
        }),
        flaskObjective({
          id: 'passed-on',
          name: 'GFP',
          chemicals: { DAPG: 'on' },
          want: 'on',
          text: 'DAPG in: the listener above 300 AU',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const theirs = partnerLevel(r, 'GFP');
        const signal = r.flask && r.flask.signals ? r.flask.signals.AHL || 0 : 0;
        const dapg = chemLevel(r, 'DAPG') > 0;
        if (!signal) return 'Nothing in the flask is making the crowd signal. luxI is the recipe for it.';
        if (!dapg && theirs >= ctx.offBelow) {
          return 'The message is going out with nothing in the dish. Put the caller behind the DAPG switch.';
        }
        if (dapg && theirs <= ctx.onAbove) {
          return 'DAPG is in and the listener has not heard enough. More caller: a stronger landing pad in front of luxI.';
        }
        if (!dapg) return 'Quiet, as it should be. Now press DAPG and run the same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 32,
      chapter: 7,
      title: LESSON_TITLES[32],
      goal: 'A cell that only lights up when it has company, and knows the difference.',
      intro:
        'The strain sharing the flask this time is a caller: feed it sugar and it ' +
        'calls, and that is all it does. The brief is a cell that answers it. The test ' +
        'is the one that matters for anything meant to work in company: it has to go ' +
        'dark when it is on its own in the same dish, with the same sugar in it. On ' +
        'its own there is nobody calling, and that has to be the end of it.',
      partner: Object.freeze(['pBAD', 'B0034', 'luxI', 'B0015']),
      partnerName: 'the caller',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 8, burden: 1.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The quorum switch needs the receiver protein and the call together: one without the other does nothing.',
        'Make the receiver all the time, and put the lamp behind the quorum switch.',
        'Do not make the call yourself. If your cell can call itself, it will light up alone and the brief fails.',
        'The page shows your cell on its own; the line underneath is the same cell in the flask.',
      ]),
      objectives: Object.freeze([
        inCompanyObjective({
          id: 'in-company',
          name: 'GFP',
          chemicals: { arabinose: 'on' },
          want: 'on',
          text: 'Sugar in, sharing the flask: your cell above 300 AU',
        }),
        inCompanyObjective({
          id: 'on-its-own',
          name: 'GFP',
          chemicals: { arabinose: 'on' },
          want: 'off',
          alone: true,
          text: 'The same cell on its own, same sugar: below 100 AU',
        }),
        inCompanyObjective({
          id: 'nothing-said',
          name: 'GFP',
          chemicals: { arabinose: 'off' },
          want: 'off',
          text: 'No sugar, so nobody calling: below 100 AU in the flask too',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const alone = reporterLevel(r, 'GFP');
        const company = flaskLevel(r, 'GFP');
        const sugar = chemLevel(r, 'arabinose') > 0;
        if (company === undefined) return 'Nothing here makes green yet.';
        if (alone > ctx.offBelow) {
          return 'It lights up on its own, so it is not waiting for anybody. Take out ' +
            'whatever is making the call inside your own cell.';
        }
        if (sugar && company <= ctx.onAbove) {
          return 'The caller is calling and your cell has not answered. It needs the ' +
            'receiver protein as well as the switch: one without the other does nothing.';
        }
        if (!sugar) return 'Nobody is calling yet. Press Sugar and run the same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 33,
      chapter: 7,
      title: LESSON_TITLES[33],
      goal: 'A cell that calls across the flask, waits for the answer, and lights up on it.',
      intro:
        'One channel carries one conversation. The strain in the flask with you is a ' +
        'relay: it hears the crowd signal and answers on a second one, which only its ' +
        'own kind of receiver can hear. So the brief is a round trip. Call when there ' +
        'is sugar in the dish, listen on the second channel, and glow when the answer ' +
        'comes back. On its own there is nobody to answer, and nothing should happen.',
      partner: Object.freeze(['J23119', 'B0034', 'LuxR', 'B0015', 'pLux', 'B0034', 'rhlI', 'B0015']),
      partnerName: 'the relay',
      unlocks: Object.freeze(['pRhl', 'RhlR', 'rhlI']),
      chemicals: Object.freeze(['C4']),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 12, burden: 2.1 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Two halves: something that makes the call, and something that hears the answer.',
        'The call goes out on the crowd signal, because that is the channel the relay listens to.',
        'The answer comes back on the second signal, so your cell needs that receiver and that switch.',
        'Make the receiver all the time. It is the switch behind it that waits.',
      ]),
      objectives: Object.freeze([
        inCompanyObjective({
          id: 'round-trip',
          name: 'GFP',
          chemicals: { arabinose: 'on' },
          want: 'on',
          text: 'Sugar in, sharing the flask: your cell above 300 AU',
        }),
        inCompanyObjective({
          id: 'nobody-home',
          name: 'GFP',
          chemicals: { arabinose: 'on' },
          want: 'off',
          alone: true,
          text: 'The same cell on its own, same sugar: below 100 AU',
        }),
        inCompanyObjective({
          id: 'never-asked',
          name: 'GFP',
          chemicals: { arabinose: 'off' },
          want: 'off',
          text: 'No sugar, so no call and no answer: below 100 AU in the flask too',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const company = flaskLevel(r, 'GFP');
        const alone = reporterLevel(r, 'GFP');
        const sugar = chemLevel(r, 'arabinose') > 0;
        if (company === undefined) return 'Nothing here makes green yet.';
        if (alone > ctx.offBelow) {
          return 'It glows on its own, so it is not waiting for an answer. Something ' +
            'in there is opening the switch without the relay.';
        }
        if (sugar && company <= ctx.onAbove) {
          const made = (r.flask && r.flask.signals) || r.signals || {};
          if (!(made.AHL > 0.05)) {
            return 'Nothing has gone out yet. The relay only answers a call on the ' +
              'crowd signal, so your cell has to make that call first.';
          }
          return 'The call went out and the answer came back, and your cell did not ' +
            'hear it. The second channel needs its own receiver as well as its own switch.';
        }
        if (!sugar) return 'Nobody has called yet. Press Sugar and run the same construct again.';
        return null;
      },
    }),

    Object.freeze({
      id: 34,
      chapter: 7,
      title: LESSON_TITLES[34],
      goal: 'Four colours and a smell out of one flask, when one cell cannot carry all five.',
      intro:
        'The order is four colours, all bright, and the dish smelling of bananas. You ' +
        'have seen what five strong genes in one cell comes to: the ribosomes run out ' +
        'and everything comes out dim. The flask has a second strain in it, and that ' +
        'strain already makes green and red as brightly as anything you could build. ' +
        'Work out what is left for you, and do only that.',
      partner: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015']),
      partnerName: 'the colour strain',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 12, burden: 2.4 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Green and red are already covered. Anything you spend on them is wasted twice over.',
        'That leaves blue, yellow and the smell: three strong stretches, which one cell manages.',
        'Try five in one cell if you like. Watch what happens to all five at once.',
      ]),
      objectives: Object.freeze([
        inCompanyObjective({
          id: 'blue',
          name: 'BFP',
          want: 'on',
          above: 650,
          text: 'Blue above 650 AU in your cell',
        }),
        inCompanyObjective({
          id: 'yellow',
          name: 'YFP',
          want: 'on',
          above: 650,
          text: 'Yellow above 650 AU in your cell',
        }),
        acrossRuns({
          id: 'bananas',
          text: 'And the flask smells of bananas',
          when: function () { return true; },
          met: function (run, what) { return !!what.scent && what.scent.strength >= 1; },
          says: function (run, what) {
            return what.scent
              ? Math.round(what.scent.strength * 100) + '% of a full smell'
              : 'nothing made';
          },
        }),
        flaskObjective({
          id: 'their-half',
          name: 'GFP',
          want: 'on',
          above: 650,
          text: 'And the other strain still brings the green',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (r.squeeze !== undefined && r.squeeze < 0.95) {
          return 'Your cell is squeezed: every gene in it is coming out dimmer than it ' +
            'should. Take out whatever the other strain is already making.';
        }
        const mine = ['BFP', 'YFP', 'BSMT1'].filter(function (name) {
          return flaskLevel(r, name) === undefined && reporterLevel(r, name) === undefined;
        });
        if (mine.length) return 'Still missing your half of the order: ' + mine.length + ' of the three.';
        return null;
      },
    }),

    Object.freeze({
      id: 106,
      chapter: 7,
      boss: true,
      grantsThrough: 34,
      chaos: true,
      /*
       * Six hours rather than four. A round trip across two cells is three steps of
       * protein, and a heat shock knocks all three down at once: at four hours the
       * last stage is still climbing back when the run ends. The longer dish is the
       * honest fix, and it changes nothing about what has to be built.
       */
      tEnd: 360,
      eyebrow: 'Chapter seven finale',
      title: LESSON_TITLES[106],
      goal: 'A strain that keeps to its own channel, makes itself heard, and hears the answer come back.',
      intro:
        'The flask on the end of the bench has the reference strain in it: it hears ' +
        'the crowd signal, glows red when it does, and answers on the second channel. ' +
        'Three things have to be shown with it. That your circuit answers its own ' +
        'bottle and nothing else on the rack. That it can make the reference strain ' +
        'light up. And that it can hear what comes back, with nothing happening at ' +
        'all when the flask is empty.',
      partner: Object.freeze([
        'J23119', 'B0034', 'LuxR', 'B0015',
        'pLux', 'B0034', 'RFP', 'B0015',
        'pLux', 'B0034', 'rhlI', 'B0015',
      ]),
      partnerName: 'the reference strain',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 16, burden: 3.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct, and an objective met is kept while you build the next.',
        'The first stage is level thirty: the tight blocker on the weak starter and the weak landing pad.',
        'The middle stage is the same switch with the call behind it instead of the lamp.',
        'The last stage is both halves in one cell: the call on your own bottle, and the second channel’s receiver and switch behind the lamp.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Your own channel',
          brief:
            'A marker that answers one bottle on the rack and stays dark for every ' +
            'other bottle in the drawer.',
          objectives: Object.freeze(['quiet', 'answers', 'ignores']),
        }),
        Object.freeze({
          title: 'Make yourself heard',
          brief:
            'The same switch, with the call behind it instead of the lamp, until the ' +
            'reference strain in the flask glows red.',
          objectives: Object.freeze(['they-answer', 'they-stay-quiet']),
        }),
        Object.freeze({
          title: 'And hear the answer',
          brief:
            'Both halves in one cell: call on your own bottle, and glow on what the ' +
            'reference strain sends back. Nothing at all on your own.',
          objectives: Object.freeze(['round-trip', 'empty-flask', 'nothing-asked']),
        }),
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'quiet',
          name: 'GFP',
          chemicals: { DAPG: 'off' },
          want: 'off',
          text: 'Nothing in the dish: green below 100 AU',
        }),
        conditionObjective({
          id: 'answers',
          name: 'GFP',
          chemicals: { DAPG: 'on' },
          want: 'on',
          above: 600,
          text: 'Its own bottle in: green above 600 AU',
        }),
        conditionObjective({
          id: 'ignores',
          name: 'GFP',
          chemicals: { IPTG: 'on', aTc: 'on', arabinose: 'on', DAPG: 'off' },
          want: 'off',
          text: 'The rest of the rack in at once: green below 100 AU',
        }),
        flaskObjective({
          id: 'they-answer',
          name: 'RFP',
          chemicals: { DAPG: 'on' },
          want: 'on',
          text: 'Your bottle in: the reference strain above 300 AU of red',
        }),
        flaskObjective({
          id: 'they-stay-quiet',
          name: 'RFP',
          chemicals: { DAPG: 'off' },
          want: 'off',
          text: 'Nothing in: the reference strain below 100 AU',
        }),
        inCompanyObjective({
          id: 'round-trip',
          name: 'GFP',
          chemicals: { DAPG: 'on' },
          want: 'on',
          text: 'Your bottle in, sharing the flask: your cell above 300 AU',
        }),
        inCompanyObjective({
          id: 'empty-flask',
          name: 'GFP',
          chemicals: { DAPG: 'on' },
          want: 'off',
          alone: true,
          text: 'The same cell on its own, same bottle: below 100 AU',
        }),
        inCompanyObjective({
          id: 'nothing-asked',
          name: 'GFP',
          chemicals: { DAPG: 'off' },
          want: 'off',
          text: 'Nothing in the dish: below 100 AU in the flask too',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const stage = stageOf(LESSONS.find(function (l) { return l.id === 106; }), ctx);
        if (!stage) return null;
        if (stage.objectives.indexOf('they-answer') !== -1) {
          if (partnerLevel(r, 'RFP') === undefined) {
            return 'The reference strain glows red when it hears the crowd signal. ' +
              'Nothing has been said to it yet.';
          }
        }
        if (stage.objectives.indexOf('round-trip') !== -1 && reporterLevel(r, 'GFP') > ctx.offBelow) {
          return 'It glows on its own, so it never waited for an answer.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 101,
      chapter: 1,
      boss: true,
      /* A boss grants what its chapter taught, and nothing from the chapter after. */
      grantsThrough: 5,
      /* Chaos comes on when you enter. You may turn it off; nothing stops you. */
      chaos: true,
      eyebrow: 'Chapter one finale',
      title: LESSON_TITLES[101],
      goal: 'Three jobs in one night, with the lab misbehaving.',
      intro:
        'Everything chapter one taught, in one sitting: a bright lamp, two colours at ' +
        'once, and a switch that holds. Chaos is on, so build with something to spare.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 8, burden: 1.3 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct. Clear one, then build the next: what you have done stays done.',
        'A surprise knocks a third off the end of a run. Aim comfortably past the bar, not at it.',
        'The last stage is the aTc switch from level five: make the blocker, then let pTet answer to it.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Light the lab',
          brief: 'The lamp over the bench has gone. Make one bright enough to work by.',
          objectives: Object.freeze(['bright']),
        }),
        Object.freeze({
          title: 'Two lamps',
          brief: 'Both colours, lit at the same time, in the one cell.',
          objectives: Object.freeze(['both']),
        }),
        Object.freeze({
          title: 'The night switch',
          brief: 'A lamp that stays dark until you ask for it, and answers aTc.',
          objectives: Object.freeze(['dark', 'lit']),
        }),
      ]),
      objectives: Object.freeze([
        brightObjective('bright', 'GFP', 600, 'Green glow above 600 AU'),
        bothBrightObjective('both', 300, 'Green and red both above 300 AU, in one run'),
        conditionObjective({
          id: 'dark',
          text: 'Dark without aTc, below 100 AU',
          name: 'GFP',
          chemicals: { aTc: 'off' },
          want: 'off',
        }),
        conditionObjective({
          id: 'lit',
          text: 'Lit by aTc, above 300 AU',
          name: 'GFP',
          chemicals: { aTc: 'on' },
          want: 'on',
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const g = reporterLevel(r, 'GFP');
        if (g === undefined) return 'Nothing here makes Green glow yet.';
        return null;   // the stage list above already says which one is open
      },
    }),

    Object.freeze({
      id: 102,
      chapter: 2,
      boss: true,
      grantsThrough: 10,
      chaos: true,
      eyebrow: 'Chapter two finale',
      title: LESSON_TITLES[102],
      goal: 'A commission in three parts, the last one cheap as well as bright.',
      intro:
        'A paying job. One light that answers to either chemical, a pair that answer ' +
        'to one each, and then the whole thing done again on a single stretch, because ' +
        'they have seen what the first two cost the cell. Chaos is on.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      /* Measured on the construct you end on, which is the lean one the last stage asks for. */
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct, and an objective met is kept while you rebuild.',
        'Two stretches, two promoters, one pool of protein: that is how either chemical reaches the same light.',
        'The last stage undoes the first two: one stretch, nothing spare, and still bright.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Either way',
          brief: 'One light, two ways in. Either chemical on its own should be enough.',
          objectives: Object.freeze(['off-both', 'by-iptg', 'by-sugar']),
        }),
        Object.freeze({
          title: 'Signal colours',
          brief: 'Green for IPTG, red for sugar, and neither answering the other.',
          objectives: Object.freeze(['green-iptg', 'red-sugar']),
        }),
        Object.freeze({
          title: 'The invoice',
          brief: 'They have seen the bill for the cell. Bright as before, on one stretch, nothing spare.',
          objectives: Object.freeze(['lean-bright']),
        }),
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'off-both',
          /* Room above the usual off line: a sugar rush really does raise a sugar switch. */
          text: 'Dark with neither chemical, below 200 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'off' },
          want: 'off',
          below: 200,
        }),
        conditionObjective({
          id: 'by-iptg',
          text: 'Lit by IPTG alone, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'on',
        }),
        conditionObjective({
          id: 'by-sugar',
          text: 'Lit by sugar alone, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'on',
        }),
        conditionObjective({
          id: 'green-iptg',
          text: 'Green with IPTG, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on', arabinose: 'off' },
          want: 'on',
        }),
        conditionObjective({
          id: 'red-sugar',
          text: 'Red with sugar, above 300 AU',
          name: 'RFP',
          chemicals: { IPTG: 'off', arabinose: 'on' },
          want: 'on',
        }),
        brightObjective('lean-bright', 'GFP', 600, 'Green glow above 600 AU'),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        return null;   // the stage list above already says which one is open
      },
    }),

    Object.freeze({
      id: 103,
      chapter: 3,
      boss: true,
      grantsThrough: 15,
      chaos: true,
      eyebrow: 'Chapter three finale',
      title: LESSON_TITLES[103],
      goal: 'An inspection: a gate that says no, a cell that picks a side, and a stop that holds.',
      intro:
        'Someone from the funding body is coming round the lab, and three of your ' +
        'constructs are on the list. Chaos is on, as ever, and nobody has offered to ' +
        'turn the incubator off while they are here.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      /* Measured on the construct you end on: the repaired pair from the last stage. */
      par: Object.freeze({ parts: 8, burden: 1.1 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct, and an objective met is kept while you rebuild.',
        'A tag is what makes a blocker let go in time. Without one, nothing downstream of it ever comes back on.',
        'The last stage is the repair job from level fifteen: a weak stopper lets the reading through to the stretch after it.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Say no',
          brief: 'Lit while all is well, dark the moment IPTG arrives. The inspector will press the button.',
          objectives: Object.freeze(['no-lit', 'no-dark']),
        }),
        Object.freeze({
          title: 'One at a time',
          brief: 'Two colours, one cell, and never both: green on its own, red once IPTG is in.',
          objectives: Object.freeze(['tog-green', 'tog-red']),
        }),
        Object.freeze({
          title: 'Stop means stop',
          brief: 'Bright green, and a red stretch that stays where it was put.',
          objectives: Object.freeze(['held']),
        }),
      ]),
      objectives: Object.freeze([
        conditionObjective({
          id: 'no-lit',
          text: 'Lit with no IPTG, above 300 AU',
          name: 'GFP',
          chemicals: { IPTG: 'off' },
          want: 'on',
        }),
        conditionObjective({
          id: 'no-dark',
          text: 'Dark with IPTG, below 100 AU',
          name: 'GFP',
          chemicals: { IPTG: 'on' },
          want: 'off',
        }),
        Object.freeze({
          id: 'tog-green',
          text: 'Green above 300 AU and red below 100 AU, with no IPTG',
          check: function (ctx) {
            return sameConstructRuns(ctx).some(function (run) {
              if (chemLevel(run, 'IPTG') > 0) return false;
              const g = reporterLevel(run, 'GFP');
              const r = reporterLevel(run, 'RFP');
              return g !== undefined && r !== undefined && g > ctx.onAbove && r < ctx.offBelow;
            });
          },
          progress: function (ctx) {
            if (!ctx.result || chemLevel(ctx.result, 'IPTG') > 0) return null;
            return Math.round(reporterLevel(ctx.result, 'GFP') || 0) + ' and ' +
              Math.round(reporterLevel(ctx.result, 'RFP') || 0) + ' AU';
          },
        }),
        Object.freeze({
          id: 'tog-red',
          text: 'Red above 300 AU and green below 100 AU, with IPTG',
          check: function (ctx) {
            return sameConstructRuns(ctx).some(function (run) {
              if (!(chemLevel(run, 'IPTG') > 0)) return false;
              const g = reporterLevel(run, 'GFP');
              const r = reporterLevel(run, 'RFP');
              return g !== undefined && r !== undefined && r > ctx.onAbove && g < ctx.offBelow;
            });
          },
          progress: function (ctx) {
            if (!ctx.result || !(chemLevel(ctx.result, 'IPTG') > 0)) return null;
            return Math.round(reporterLevel(ctx.result, 'RFP') || 0) + ' and ' +
              Math.round(reporterLevel(ctx.result, 'GFP') || 0) + ' AU';
          },
        }),
        brightAndQuietObjective(
          'held', 'GFP', 'RFP', 600, 100,
          'Green above 600 AU and red below 100 AU, in one run'
        ),
      ]),
      nudge: function (ctx) {
        if (!ctx.result) return null;
        return null;   // the stage list above already says which one is open
      },
    }),

    Object.freeze({
      id: 104,
      chapter: 4,
      boss: true,
      grantsThrough: 20,
      /*
       * Chaos on, as every finale has it. The kill switch stage holds under all three
       * events: an event can slow the cell down, but it cannot make a cell with no
       * poison in it die, which is what that stage is really asking.
       */
      chaos: true,
      eyebrow: 'Chapter four finale',
      title: LESSON_TITLES[104],
      goal: 'A field trial: something that works, something that waits for company, and a licence to take it outside.',
      intro:
        'The work is leaving the building. Before it does, three things have to be ' +
        'shown to somebody with a clipboard: that the cell does a job, that it only ' +
        'does it in company, and that it cannot survive out there.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 13, burden: 2.4 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Each stage wants its own construct, and an objective met is kept while you build the next.',
        'The middle stage is level nineteen again: build it once, run it with the dish nearly empty, then full.',
        'The last stage is level twenty: IPTG has to hold the poison off, so the blocker in front of it needs the weak Volume block and a fast tag.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Something that works',
          brief: 'One cell that drives itself along and can be picked out by eye, with no lamp on it.',
          objectives: Object.freeze(['trial-swim', 'trial-stain']),
        }),
        Object.freeze({
          title: 'Only in company',
          brief: 'A cell that does nothing on its own and lights up in a full flask.',
          objectives: Object.freeze(['trial-alone', 'trial-crowd']),
        }),
        Object.freeze({
          title: 'The licence',
          brief: 'Alive and lit while the lab feeds it IPTG. Dead without.',
          objectives: Object.freeze(['trial-fed', 'trial-loose']),
        }),
      ]),
      objectives: Object.freeze([
        outcomeObjective({
          id: 'trial-swim',
          text: 'A full set of motors',
          met: function (what) { return what.swim >= 0.95; },
          says: function (what) { return Math.round(what.motor) + ' AU of motor'; },
        }),
        outcomeObjective({
          id: 'trial-stain',
          text: 'Stained, at full strength',
          met: function (what) { return !!what.stain && what.stain.strength >= 0.95; },
          says: function (what) {
            return what.stain ? Math.round(what.stain.level) + ' AU of pigment' : 'no pigment';
          },
        }),
        acrossRuns({
          id: 'trial-alone',
          text: 'Nearly alone, at 0.10 crowding or less: green under 100 AU',
          when: function (run) { return crowdOf(run) <= 0.1; },
          met: function (run, what, ctx) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined || v < ctx.offBelow;
          },
          says: function (run) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
        }),
        acrossRuns({
          id: 'trial-crowd',
          text: 'In a full flask, at 0.90 crowding or more: green above 300 AU',
          when: function (run) { return crowdOf(run) >= 0.9; },
          met: function (run, what, ctx) { return (reporterLevel(run, 'GFP') || 0) > ctx.onAbove; },
          says: function (run) {
            const v = reporterLevel(run, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
        }),
        acrossRuns({
          id: 'trial-fed',
          text: 'Fed IPTG: alive, and green above 300 AU',
          when: function (run) { return chemLevel(run, 'IPTG') > 0; },
          met: function (run, what, ctx) {
            return !!what && what.alive && (reporterLevel(run, 'GFP') || 0) > ctx.onAbove;
          },
          says: function (run, what) {
            if (!what) return null;
            return what.alive ? Math.round(reporterLevel(run, 'GFP') || 0) + ' AU, alive' : 'dead, the wrong way round';
          },
        }),
        acrossRuns({
          id: 'trial-loose',
          text: 'No IPTG: the cell kills itself',
          when: function (run) { return chemLevel(run, 'IPTG') <= 0; },
          met: function (run, what) { return !!what && !!what.poison && what.poison.dead; },
          says: function (run, what) {
            if (!what || !what.poison) return 'no poison yet';
            return Math.round(what.poison.net) + ' of ' + what.poison.lethal + ' AU';
          },
        }),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!what.effects.length) {
          return 'Nothing here does a job yet. The motor, the stain, the call and the poison are all on the bench.';
        }
        return null;   // the stage list above already says which one is open
      },
    }),

    /* ------------------------------------------------- the bottom drawer

     Three levels nobody set, for three parts nobody sells. Each one is built so the
     ordinary bench cannot reach it: the strongest promoter on the shelf stops short
     of level twenty-one, there is no other red pigment for twenty-two, and no other
     tag loses protein fast enough for twenty-three. Finding the parts is the lesson;
     these are what they are for.
    */

    Object.freeze({
      id: 21,
      chapter: 5,
      title: LESSON_TITLES[21],
      goal: 'A green glow above 1500 AU, on a load no heavier than 1.2.',
      intro:
        'Two stretches would get you the light and work the cell twice as hard. This ' +
        'asks for it on one. There is a promoter in the drawer that the whole family ' +
        'is measured against, and a brighter green than the one you learned on.',
      unlocks: Object.freeze(['J23100']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'sfGFP', 'B0015']),
      par: Object.freeze({ parts: 4, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The bench\u2019s strongest promoter tops out around 1400 AU on the bright green. The drawer\u2019s goes further.',
        'Bright green is sfGFP, from chapter three. Plain green will not reach it however hard you read.',
        'One stretch only. A second one doubles the load and the load is half the problem.',
        'Or leave the parts alone and change the cells. Nothing destroys what they make: it is thinned out by dividing, and a cold room divides slowly.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'bright',
          text: 'Any green above 1500 AU',
          check: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return false;
            return (final.GFP || 0) + (final.sfGFP || 0) > 1500;
          },
          progress: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return null;
            return Math.round((final.GFP || 0) + (final.sfGFP || 0)) + ' AU';
          },
        }),
        loadUnder(1.2),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const load = loadOf(ctx);
        if (load > 1.2) return 'The light is one thing; the load is the other. You are at ' + load.toFixed(2) + ' and 1.2 is the ceiling.';
        return null;
      },
    }),

    Object.freeze({
      id: 22,
      chapter: 5,
      title: LESSON_TITLES[22],
      goal: 'A colony stained red to the eye, glowing green under the lamp.',
      intro:
        'A plate that reads one way across the room and another way under the lamp is ' +
        'how you label a strain nobody can mix up. The blue pigment you know will not ' +
        'do it. There is a red one in the drawer, out of a coral.',
      unlocks: Object.freeze(['eforRed']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'amilCP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 2.1 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Two jobs, two stretches: one for the stain, one for the glow.',
        'A full stain is 500 AU of pigment, so keep a strong Volume block in front of it.',
        'Only one pigment shows at a time. Blue and red together is still one colour, and it will not be the one you want.',
      ]),
      objectives: Object.freeze([
        outcomeObjective({
          id: 'red',
          text: 'Stained red, at full strength',
          met: function (what) {
            return !!what.stain && what.stain.colour === 'red' && what.stain.strength >= 0.95;
          },
          says: function (what) {
            if (!what.stain) return 'no pigment';
            return what.stain.colour + ', ' + Math.round(what.stain.level) + ' AU of pigment';
          },
        }),
        Object.freeze({
          id: 'green',
          text: 'Green glow above 600 AU',
          check: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return false;
            return (final.GFP || 0) + (final.sfGFP || 0) > 600;
          },
          progress: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return null;
            return Math.round((final.GFP || 0) + (final.sfGFP || 0)) + ' AU';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const what = outcomeOf(ctx.result, ctx);
        if (!what) return null;
        if (!what.stain) return 'Nothing here makes a pigment yet. The red stain is a gene of its own.';
        if (what.stain.colour !== 'red') {
          return 'The colony is ' + what.stain.colour + '. Only one pigment shows at a time, so take the other one out.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 23,
      chapter: 5,
      title: LESSON_TITLES[23],
      goal: 'A cell reading flat out, with under 50 AU of green to show for it.',
      intro:
        'Everything so far has been about keeping what the cell makes. This is the ' +
        'other way round: read the gene as hard as the cell can bear and let the ' +
        'protein go almost as fast as it arrives. There is a tag in the drawer that ' +
        'does it; the three you know are all too gentle.',
      unlocks: Object.freeze(['DAS']),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'LVA', 'B0015']),
      par: Object.freeze({ parts: 5, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The load follows the reading, not what survives it, so a weak Volume block will not do: it only reads less.',
        'Spoils fast still leaves about 70 AU on the strongest promoter here. Something quicker is in the drawer.',
        'The bench\u2019s strongest promoter reads at 1.0. The load has to be 1.1 or more.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'reading',
          text: 'A load of 1.1 or more',
          check: function (ctx) { return loadOf(ctx) >= 1.1; },
          progress: function (ctx) { return loadOf(ctx).toFixed(2); },
        }),
        Object.freeze({
          id: 'gone',
          text: 'Green between 5 and 50 AU',
          check: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return false;
            const green = (final.GFP || 0) + (final.sfGFP || 0);
            return green >= 5 && green < 50;
          },
          progress: function (ctx) {
            const final = ctx.result && ctx.result.final;
            if (!final) return null;
            return Math.round((final.GFP || 0) + (final.sfGFP || 0)) + ' AU';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const final = ctx.result && ctx.result.final;
        if (!final) return null;
        const green = (final.GFP || 0) + (final.sfGFP || 0);
        if (green >= 50) return 'There is still ' + Math.round(green) + ' AU of it sitting about. It has to go faster than it is made.';
        if (loadOf(ctx) < 1.1) return 'The cell is not working hard enough yet: the load is ' + loadOf(ctx).toFixed(2) + ' and 1.1 is the floor.';
        return null;
      },
    }),
    /*
     * The shaker's level. Everything up to here has asked whether a circuit works. This
     * asks whether it will still be working in a month, which is a different question
     * with a different answer, and the only level whose score is read off the lineage
     * model (js/lineage.js) rather than off the run.
     */
    Object.freeze({
      id: 48,
      chapter: 6,
      title: LESSON_TITLES[48],
      goal: 'Two colours still there after a month, with no drug.',
      intro:
        'The pilot fermenter ran your two-colour strain for a month and it came back ' +
        'grey. Nothing was contaminated and nothing was wrong with the recipe. What ' +
        'happened is that a cell which broke the circuit grew faster than a cell which ' +
        'kept it, and a month is a great many divisions. The build on the bench is the ' +
        'one that went in. Make it last.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      /*
       * What went in: loud, and made of one promoter, one landing pad and one stop,
       * each used twice. Two identical stretches of DNA recombine, and everything
       * between them goes with them.
       */
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015']),
      par: Object.freeze({ parts: 8, burden: 1.0 }),
      hintAfter: 2,
      hints: Object.freeze([
        'Run it as it stands and read the second line. It says what it loses and when.',
        'Two copies of the same part are two copies of the same DNA. They recombine.',
        'Build the second stretch out of a different starter, a different volume block and a different stop.',
        'It is still too expensive to carry. Quieter is cheaper, and cheaper lasts longer.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'colours',
          text: 'Both colours today: 150 AU each',
          check: function (ctx) {
            const final = (ctx.result && ctx.result.final) || {};
            return (final.GFP || 0) >= 150 && (final.RFP || 0) >= 150;
          },
          progress: function (ctx) {
            const final = (ctx.result && ctx.result.final) || {};
            return Math.round(final.GFP || 0) + ' AU green, ' + Math.round(final.RFP || 0) + ' AU red';
          },
        }),
        Object.freeze({
          id: 'lasts',
          text: 'And half the flask still doing it on day thirty',
          check: function (ctx) {
            if (!lineage || !ctx.construct) return false;
            return lineage.holdsFor(ctx.construct, { antibiotic: false }, 30) >= 0.5;
          },
          progress: function (ctx) {
            if (!lineage || !ctx.construct) return null;
            const left = lineage.holdsFor(ctx.construct, { antibiotic: false }, 30);
            return Math.round(left * 100) + '% left on day thirty';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        if (!lineage || !ctx.construct) return null;
        const repeats = lineage.repeatsIn(ctx.construct);
        if (repeats.length) {
          return 'Two copies of ' + repeats[0].name + '. They recombine, and the ' +
            repeats[0].spacer + ' blocks between them are deleted with them.';
        }
        const left = lineage.holdsFor(ctx.construct, { antibiotic: false }, 30);
        if (left < 0.5) {
          return 'Nothing is repeated now, so what is left is the cost: a cell that drops ' +
            'this circuit grows faster than one that carries it.';
        }
        return null;
      },
    }),
    /* ---------------------------------------------------------- chapter eight

     The factory. An enzyme is the first gene whose answer is not a level: what it did
     has to be read off what the cell is full of. These five teach a chain, a fork in
     it, a hole in it, two chains sharing one feedstock, and a chain you stop halfway.
    */

    Object.freeze({
      id: 40,
      chapter: 8,
      title: LESSON_TITLES[40],
      goal: 'Build the five-step dye chain and fill a jar with violacein.',
      intro:
        'None of these genes glows. Each one takes a molecule and hands back the next ' +
        'one along, and five of them in a row turn tryptophan into violacein, the ' +
        'purple a soil bacterium dyes its own colony with. Build all five, feed the ' +
        'dish, and look at the pathway under the run rather than at the meter.',
      unlocks: Object.freeze(['vioA', 'vioB', 'vioE', 'vioD', 'vioC']),
      chemicals: Object.freeze(['tryptophan']),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 20, burden: 5.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Five enzymes is five stretches: starter, Volume, enzyme, stopper, five times over.',
        'Nothing glows here. The glow gene that came with the bench is only in the way.',
        'The cell makes a trickle of tryptophan on its own. The dial pours in the rest.',
      ]),
      objectives: Object.freeze([
        productObjective({
          id: 'violacein',
          product: 'violacein',
          above: 120,
          text: 'A jar of violacein: over 120 AU made',
        }),
        purityObjective({
          id: 'purity',
          product: 'violacein',
          share: 0.7,
          text: 'And it is mostly violacein, not an off-colour: 70% of the lot',
        }),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return 'Nothing here is an enzyme yet. The five dye steps are in the drawer.';
        if (f.blocked.length) {
          return f.blocked[0].plain + ' is piling up with nothing to take it on. A step is missing.';
        }
        const made = Math.round(metabolism.madeOf(f, 'violacein'));
        if (made < 120) return 'Only ' + made + ' AU of violacein. Try the tryptophan dial.';
        return null;
      },
    }),

    Object.freeze({
      id: 41,
      chapter: 8,
      title: LESSON_TITLES[41],
      goal: 'A batch of deoxyviolacein, the blue-violet one, nine parts in ten.',
      intro:
        'The dyers want the other one: deoxyviolacein, which is violacein without a ' +
        'single oxygen on it. It comes off the same chain, because the last enzyme will ' +
        'finish either core it is handed. Nothing new goes into the drawer for this: ' +
        'the answer is something taken out.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 16, burden: 4.0 }),
      hintAfter: 2,
      hints: Object.freeze([
        'One of the five hangs an oxygen on the core. That is the one the order does not want.',
        'Left to itself the core turns to green waste, slowly. The last step beats it to the core if there is enough of it.',
      ]),
      objectives: Object.freeze([
        productObjective({
          id: 'deoxy',
          product: 'deoxyviolacein',
          above: 90,
          text: 'Over 90 AU of deoxyviolacein made',
        }),
        purityObjective({
          id: 'clean',
          product: 'deoxyviolacein',
          share: 0.85,
          text: 'And the batch is 85% that one dye',
        }),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return 'Nothing here is an enzyme yet.';
        if (metabolism.madeOf(f, 'violacein') > 20) {
          return 'There is violacein in this batch, and the order is for the other one.';
        }
        const made = Math.round(metabolism.madeOf(f, 'deoxyviolacein'));
        if (made < 90) return 'Only ' + made + ' AU of the deoxy dye so far.';
        return null;
      },
    }),

    Object.freeze({
      id: 42,
      chapter: 8,
      title: LESSON_TITLES[42],
      goal: 'Mend a poisoned chain: nothing over its line, and dye in the jar.',
      intro:
        'This chain was built front to back at full strength, and it is poisoning its ' +
        'own cell: the first enzyme hands the second more than it can take, the imine ' +
        'piles up, and a sick cell makes hardly any dye. Every part is here and the ' +
        'order is right. What is wrong is how loudly each one is read.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([
        'J23119', 'B0034', 'vioA', 'B0015',
        'J23110', 'B0031', 'vioB', 'B0015',
        'J23119', 'B0034', 'vioE', 'B0015',
        'J23119', 'B0034', 'vioD', 'B0015',
        'J23119', 'B0034', 'vioC', 'B0015',
      ]),
      par: Object.freeze({ parts: 20, burden: 5.0 }),
      hintAfter: 2,
      hints: Object.freeze([
        'The pathway panel marks what went over its line. Look at what feeds it and what drains it.',
        'Two ways round: quieten the step in front of the pile-up, or make the step after it keep up.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'nothing-over',
          text: 'Nothing in the cell goes over the line it poisons at',
          check: function (ctx) {
            const f = factoryOf(ctx);
            return !!f && f.toxic.length === 0;
          },
          progress: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return null;
            if (!f.toxic.length) return 'nothing over its line';
            return Math.round(f.toxic[0].peak) + ' AU of ' + f.toxic[0].plain +
              ', past ' + f.toxic[0].limit;
          },
        }),
        productObjective({
          id: 'dye',
          product: 'violacein',
          above: 100,
          text: 'And the mended chain fills the jar: over 100 AU of violacein',
        }),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return null;
        if (f.toxic.length) {
          return f.toxic[0].plain + ' reached ' + Math.round(f.toxic[0].peak) +
            ' AU, and the cell suffers past ' + f.toxic[0].limit + '.';
        }
        if (metabolism.madeOf(f, 'violacein') < 100) {
          return 'Nothing is poisoned now, but the chain has gone quiet as well.';
        }
        return null;
      },
    }),

    Object.freeze({
      id: 43,
      chapter: 8,
      title: LESSON_TITLES[43],
      goal: 'Purple and indigo out of one cell, both jars filled.',
      intro:
        'Indigo, the blue of every pair of jeans, is two enzymes away from tryptophan. ' +
        'So is violacein. The order is for both at once, out of one cell, and there is ' +
        'only so much tryptophan to go round: whichever chain pulls harder gets it, and ' +
        'the other gets the leavings.',
      unlocks: Object.freeze(['tnaA', 'FMO']),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 28, burden: 7.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The indigo chain is short and fast. Read it quietly and it still fills a jar.',
        'The dial pours more tryptophan in, which is the only way to feed both chains well.',
        'Indigo takes the last step on its own, in air. You only build the two enzymes.',
      ]),
      objectives: Object.freeze([
        productObjective({
          id: 'indigo',
          product: 'indigo',
          above: 90,
          text: 'Over 90 AU of indigo',
        }),
        productObjective({
          id: 'violacein',
          product: 'violacein',
          above: 90,
          text: 'And over 90 AU of violacein, from the same tryptophan',
        }),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return null;
        const blue = Math.round(metabolism.madeOf(f, 'indigo'));
        const purple = Math.round(metabolism.madeOf(f, 'violacein'));
        if (blue > 90 && purple < 90) return 'The indigo chain is taking nearly all the tryptophan.';
        if (purple > 90 && blue < 90) return 'The dye chain is taking nearly all the tryptophan.';
        if (blue < 90 && purple < 90) return 'Both jars are short: ' + blue + ' AU blue, ' + purple + ' AU purple.';
        return null;
      },
    }),

    Object.freeze({
      id: 44,
      chapter: 8,
      title: LESSON_TITLES[44],
      goal: 'Stop a chain halfway: half the dish red, half of it orange.',
      intro:
        'A different chain, off a building block the cell makes for its own membrane: ' +
        'four enzymes, and the third one turns it tomato red. The fourth closes both ' +
        'ends into rings and turns it carrot orange. The order wants both, in one dish, ' +
        'near enough half and half, which means stopping the chain in the middle of ' +
        'itself.',
      unlocks: Object.freeze(['crtE', 'crtB', 'crtI', 'crtY']),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 16, burden: 4.0 }),
      hintAfter: 2,
      hints: Object.freeze([
        'Build all four. The last one decides how much of the red is left red.',
        'A quiet landing pad in front of the last enzyme leaves half the red behind.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'both',
          text: 'Red and orange, neither under a third of the dish',
          check: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return false;
            return metabolism.shareOf(f, 'lycopene') >= 0.33 &&
              metabolism.shareOf(f, 'carotene') >= 0.33;
          },
          progress: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return null;
            return Math.round(metabolism.shareOf(f, 'lycopene') * 100) + '% red, ' +
              Math.round(metabolism.shareOf(f, 'carotene') * 100) + '% orange';
          },
        }),
        Object.freeze({
          id: 'enough',
          text: 'And enough of it to sell: 150 AU between them',
          check: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return false;
            return metabolism.madeOf(f, 'lycopene') + metabolism.madeOf(f, 'carotene') >= 150;
          },
          progress: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return null;
            return Math.round(metabolism.madeOf(f, 'lycopene') + metabolism.madeOf(f, 'carotene')) + ' AU in the dish';
          },
        }),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return null;
        if (f.blocked.length) return f.blocked[0].plain + ' is piling up: the step after it is missing.';
        const red = metabolism.shareOf(f, 'lycopene');
        const orange = metabolism.shareOf(f, 'carotene');
        if (orange < 0.33) return 'Hardly any orange: the last enzyme is too quiet to close the rings.';
        if (red < 0.33) return 'Nearly all of it went orange. The last enzyme is read too loudly.';
        return null;
      },
    }),

    /*
     * The finale. Nothing new to learn: the squeeze is that every lever pulls against
     * another. Yield wants loud enzymes, purity wants the last step quiet, the cell
     * wants nothing piling up, and the budget wants fewer blocks than feels comfortable.
     */
    Object.freeze({
      id: 107,
      chapter: 8,
      boss: true,
      grantsThrough: 44,
      chaos: true,
      eyebrow: 'Chapter eight finale',
      title: LESSON_TITLES[107],
      goal: 'A dye house batch: pure violacein, nothing poisoned, inside the budget.',
      intro:
        'The dye house will take the whole batch, on three conditions. That it is ' +
        'violacein and not some off-colour mixture. That the cell is not poisoning ' +
        'itself to make it, because a sick culture will not scale. And that the whole ' +
        'thing fits in twenty-four blocks, because they are paying for the DNA.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 24, burden: 5.0 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The first stage is level forty again: all five steps, and feed the dish.',
        'Purity is decided at the fork: the fourth step loud, the fifth one quieter.',
        'For the budget, one stopper at the end covers every stretch in front of it.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'A jar of the purple',
          brief: 'The chain running, and violacein in the jar at the end of it.',
          objectives: Object.freeze(['batch']),
        }),
        Object.freeze({
          title: 'Fit to sell',
          brief:
            'The same batch, but clean: mostly the one dye, and nothing piling up in ' +
            'the cell to the point where it does the culture harm.',
          objectives: Object.freeze(['pure', 'healthy']),
        }),
        Object.freeze({
          title: 'And on their budget',
          brief:
            'All of it again inside twenty-four blocks, because the dye house is ' +
            'paying for every base of the DNA.',
          objectives: Object.freeze(['budget']),
        }),
      ]),
      objectives: Object.freeze([
        productObjective({
          id: 'batch',
          product: 'violacein',
          above: 60,
          text: 'Over 60 AU of violacein',
        }),
        purityObjective({
          id: 'pure',
          product: 'violacein',
          share: 0.85,
          text: 'And 85% of the batch is that dye',
        }),
        Object.freeze({
          id: 'healthy',
          text: 'With nothing in the cell over the line it poisons at',
          check: function (ctx) {
            const f = factoryOf(ctx);
            return !!f && f.toxic.length === 0;
          },
          progress: function (ctx) {
            const f = factoryOf(ctx);
            if (!f) return null;
            return f.toxic.length ? Math.round(f.toxic[0].peak) + ' AU of ' + f.toxic[0].plain : 'all clear';
          },
        }),
        budgetObjective(24),
      ]),
      nudge: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return null;
        if (f.toxic.length) return f.toxic[0].plain + ' is over its line at ' + Math.round(f.toxic[0].peak) + ' AU.';
        if (f.purity < 0.85) return 'The batch is ' + Math.round(f.purity * 100) + '% violacein, and they want 85.';
        if (metabolism.madeOf(f, 'violacein') < 110) {
          return 'Pure enough, but only ' + Math.round(metabolism.madeOf(f, 'violacein')) + ' AU of it.';
        }
        return null;
      },
    }),

    /*
     * ------------------------------------------------------- chapter nine
     *
     * The budget. Everything in the drawer has been free so far: the load meter said
     * a number and a hard line stopped the worst of it, and that was all. From here
     * the cell is what it really is - one fixed pot of protein, shared between the
     * ribosomes that make everything and whatever you have asked it to make - so a
     * heavy circuit is paid for in growth, poor food is paid for in ribosomes, and a
     * flask that has eaten everything stops. See js/physiology.js for the two laws.
     */
    Object.freeze({
      id: 45,
      chapter: 9,
      budget: true,
      title: LESSON_TITLES[45],
      goal: 'Three colours at once, with the cells still dividing briskly.',
      intro:
        'Three colours, all three plainly on. That is the easy half. The hard half is ' +
        'on the new strip under the meter: your circuit and the cell’s own ribosomes ' +
        'are made out of the same protein, so every gene you turn up is a ribosome the ' +
        'cell does not have. Turn all three up and it stops growing.',
      unlocks: Object.freeze(['pStarve']),
      chemicals: Object.freeze([]),
      /* The obvious try: three strong starters. It glows, and it half kills the cell. */
      seed: Object.freeze([
        'J23119', 'B0034', 'GFP', 'B0015',
        'J23119', 'B0034', 'RFP', 'B0015',
        'J23119', 'B0034', 'BFP', 'B0015',
      ]),
      par: Object.freeze({ parts: 12, burden: 1.5 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Leave the dish warm and the food dial full: the brief is quoting a cell in broth at 37.',
        'Three strong starters take half the cell. Read the strip: half the room is gone.',
        'You do not need the strongest starter. Try the medium one on all three.',
        'Blue is the faintest of the three, so it is blue that decides how far down you can go.',
      ]),
      objectives: Object.freeze([
        costBrightObjective('green', 'GFP', 'Green', 300),
        costBrightObjective('red', 'RFP', 'Red', 300),
        costBrightObjective('blue', 'BFP', 'Blue', 300),
        dividingObjective({ minutes: 45 }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (!inWorld(r, FED_AND_WARM)) {
          return 'The brief is quoting a cell in rich broth at 37. Put the food dial back up and the incubator at 37.';
        }
        const budget = budgetOf(r);
        const faint = ['GFP', 'RFP', 'BFP'].filter(function (name) {
          const v = reporterLevel(r, name);
          return v === undefined || v <= 300;
        });
        if (budget && budget.doubling > 45 && !faint.length) {
          return 'All three are on, but the cells are taking ' + Math.round(budget.doubling) +
            ' minutes to double: your circuit has ' + Math.round(budget.taken * 100) +
            ' per cent of the cell.';
        }
        if (faint.length && budget && budget.doubling <= 45) {
          return 'The cells are happy enough. It is the glow that is short now: ' +
            faint.join(' and ') + ' under 300 AU.';
        }
        return null;
      },
    }),

    /*
     * Poor food. Nothing about the circuit changes here; what changes is the dish it
     * is standing in. Fewer ribosomes means less of everything, your gene included,
     * and a culture that cannot afford to carry what it carried in broth.
     */
    Object.freeze({
      id: 46,
      chapter: 9,
      budget: true,
      tEnd: 480,
      title: LESSON_TITLES[46],
      goal: 'Green above 1000 AU on minimal salts, and the flask still filling.',
      intro:
        'The stores are out of broth. Minimal salts, one poor sugar, and a shift of ' +
        'eight hours to show something for it. A hungry cell takes its own ribosomes ' +
        'apart, so there are fewer of them to read your gene with, and far less room ' +
        'to carry a heavy circuit. Turn the food dial down to the salts and see.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015']),
      par: Object.freeze({ parts: 4, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'Take the food dial down to 0.1: the brief is about minimal salts, not broth.',
        'Slow cells throw less away, so a hungry cell holds MORE of what it makes. One strong gene is plenty.',
        'Watch the flask, not the meter. Two strong copies glow twice as bright and leave the flask two thirds empty.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'bright',
          text: 'Green above 1000 AU, on the salts',
          check: function (ctx) {
            if (!ctx.result || !inWorld(ctx.result, ON_SALTS)) return false;
            return reporterLevel(ctx.result, 'GFP') > 1000;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
          setup: Object.freeze({ chemicals: {}, where: SALTS_SETUP }),
        }),
        fullFlaskObjective({ id: 'flask', share: 0.75, text: 'The flask three quarters full by the end of the shift' }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (!inWorld(r, ON_SALTS)) {
          return 'That is still broth. The brief is for minimal salts: take the food dial down to about 0.1.';
        }
        const flask = cultureOf(r);
        const v = reporterLevel(r, 'GFP');
        if (flask && flask.density < 0.75) {
          return 'Bright enough, but the flask is only ' + Math.round(flask.density * 100) +
            ' per cent full: on this food the cells cannot carry that circuit and grow as well.';
        }
        if (v !== undefined && v <= 1000) {
          return 'The culture is healthy and the glow is short: ' + Math.round(v) + ' AU.';
        }
        return null;
      },
    }),

    /*
     * Stationary phase. The flask is the level: it eats its way through the food over
     * eight hours and stops, and the brief wants nothing at all until it has. The only
     * honest way to read that is the promoter a real cell reads it with.
     */
    Object.freeze({
      id: 47,
      chapter: 9,
      budget: true,
      tEnd: 480,
      flask: true,
      title: LESSON_TITLES[47],
      goal: 'Dark while the flask grows. Green once it has eaten everything.',
      intro:
        'This flask is poured at the start of the run and left: it grows, it eats what ' +
        'it was given, and some hours in it stops. The brief wants nothing while there ' +
        'is food and plenty once there is none - which is a question about the flask, ' +
        'not about the dish, and there is exactly one starter in the drawer that asks it.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze(['J23106', 'B0034', 'GFP', 'B0015']),
      /*
       * The flask's own food, eaten over the run. It is the level's own, on every run,
       * the way chapter six's lamp is: the food dial is left where it is and the brief
       * is scored on what the flask did.
       */
      events: FLASK_EVENTS,
      par: Object.freeze({ parts: 4, burden: 1.0 }),
      hintAfter: 2,
      hints: Object.freeze([
        'Nothing to pour and nothing to set. Run it and watch the food line on the flask.',
        'A cell going into stationary phase reads a different set of genes. One of your starters is from that set.',
        'Switch, needs hunger. It is shut while there is food and opens once there is none.',
      ]),
      objectives: Object.freeze([
        Object.freeze({
          id: 'quiet',
          text: 'Nothing while it is growing: under 100 AU at two hours',
          check: function (ctx) {
            return !!ctx.result && levelAt(ctx.result, 'GFP', 120) < 100;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const v = levelAt(ctx.result, 'GFP', 120);
            return v === undefined ? 'not made' : Math.round(v) + ' AU at 2 h';
          },
        }),
        Object.freeze({
          id: 'after',
          text: 'Green above 400 AU once the food has gone',
          check: function (ctx) {
            return !!ctx.result && reporterLevel(ctx.result, 'GFP') > 400;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU at the end';
          },
        }),
        cleanObjective(),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const early = levelAt(r, 'GFP', 120);
        const end = reporterLevel(r, 'GFP');
        if (end === undefined) return 'Nothing here makes Green glow yet.';
        if (early >= 100) {
          return 'It is already at ' + Math.round(early) + ' AU two hours in, with the flask still growing. ' +
            'Whatever starts it is not asking about the food.';
        }
        if (end <= 400) {
          return 'It stays dark, which is half of it, but it only reaches ' + Math.round(end) +
            ' AU once the food has gone. Give it a stronger landing pad.';
        }
        return null;
      },
    }),

    /*
     * Chapter nine's finale. Nothing new: the three things the chapter has said, asked
     * for at once, which is the only way to show they pull against each other. Glow is
     * free; glow in a cell that still grows is not; and glow in a cell that still grows
     * on poor food is the job.
     */
    Object.freeze({
      id: 108,
      chapter: 9,
      boss: true,
      budget: true,
      tEnd: 480,
      grantsThrough: 47,
      chaos: true,
      eyebrow: 'Chapter nine finale',
      title: LESSON_TITLES[108],
      goal: 'Two colours, brisk cells, and a flask that fills on soup.',
      intro:
        'The last of the chapter, and all of it at once. Two colours plainly on. The ' +
        'cells still dividing as though they were carrying nothing. And the whole thing ' +
        'done on salts, with the flask filling anyway, because that is the difference ' +
        'between a circuit that works and a circuit anybody can use.',
      unlocks: Object.freeze([]),
      chemicals: Object.freeze([]),
      seed: Object.freeze([]),
      par: Object.freeze({ parts: 8, burden: 1.2 }),
      hintAfter: 3,
      hints: Object.freeze([
        'The first stage is the warm broth one: two colours over 300 AU, nothing clever.',
        'For the second, read the strip. A fifth of the cell is plenty for two colours.',
        'For the last, take the food dial down to the salts and watch the flask, not the meter.',
      ]),
      stages: Object.freeze([
        Object.freeze({
          title: 'Both colours on',
          brief: 'Green and red, both plainly on, in broth at 37.',
          objectives: Object.freeze(['green', 'red']),
        }),
        Object.freeze({
          title: 'And the cell unbothered',
          brief: 'The same two, with the cells still doubling inside 40 minutes.',
          objectives: Object.freeze(['dividing']),
        }),
        Object.freeze({
          title: 'On soup',
          brief: 'Green above 600 AU on minimal salts, and the flask still four fifths full.',
          objectives: Object.freeze(['salts', 'flask']),
        }),
      ]),
      objectives: Object.freeze([
        costBrightObjective('green', 'GFP', 'Green', 300),
        costBrightObjective('red', 'RFP', 'Red', 300),
        dividingObjective({ minutes: 40 }),
        Object.freeze({
          id: 'salts',
          text: 'Green above 600 AU on the salts',
          check: function (ctx) {
            if (!ctx.result || !inWorld(ctx.result, ON_SALTS)) return false;
            return reporterLevel(ctx.result, 'GFP') > 600;
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            const v = reporterLevel(ctx.result, 'GFP');
            return v === undefined ? 'not made' : Math.round(v) + ' AU';
          },
          setup: Object.freeze({ chemicals: {}, where: SALTS_SETUP }),
        }),
        fullFlaskObjective({ id: 'flask', share: 0.8, text: 'The flask four fifths full by the end of the shift' }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const budget = budgetOf(r);
        if (budget && budget.doubling > 40) {
          return 'The colours are there, but the cells are at ' + Math.round(budget.doubling) +
            ' minutes to the doubling. Turn something down.';
        }
        const flask = cultureOf(r);
        if (inWorld(r, ON_SALTS) && flask && flask.density < 0.8) {
          return 'On the salts the flask only reaches ' + Math.round(flask.density * 100) +
            ' per cent full. There is less room on this food than there was in broth.';
        }
        return null;
      },
    }),
  ]);

  /* ------------------------------------------- the load, as an objective

   The load is read off the construct rather than the run, so it is the same before
   and after a simulation and a level can ask for it either way round.
  */

  function loadOf(ctx) {
    const ids = (ctx && ctx.construct) || [];
    if (!ids.length) return 0;
    try {
      return engine.burdenOf(engine.parse(ids).units);
    } catch (e) {
      return 0;
    }
  }

  function loadUnder(limit) {
    return Object.freeze({
      id: 'load',
      text: 'A load no heavier than ' + limit,
      check: function (ctx) { return loadOf(ctx) <= limit; },
      progress: function (ctx) { return loadOf(ctx).toFixed(2); },
    });
  }

  /* --------------------------------------- what it costs, as an objective

   Chapter nine is scored on the cell as well as on the circuit. Every run already
   reports what the circuit has taken and what that leaves to grow on (engine's
   `budget`, see js/physiology.js), so these read it the way the others read a glow.
  */

  /* What the cell could afford at the end of this run. */
  function budgetOf(run) {
    if (run && run.budget) return run.budget;
    if (!run) return null;
    return physiology.allocate({ load: run.load || 0, food: (run.environment || {}).food });
  }

  /*
   * A reporter above a bar, in the dish the brief is quoting: rich broth at 37. The
   * food dial matters as much as the incubator here, because a hungry cell holds on
   * to more of what it makes, so a brief about a number has to say what it was fed.
   */
  function costBrightObjective(id, name, plain, above) {
    return Object.freeze({
      id: id,
      text: plain + ' above ' + above + ' AU',
      check: function (ctx) {
        if (!ctx.result || !inWorld(ctx.result, FED_AND_WARM)) return false;
        const v = reporterLevel(ctx.result, name);
        return v !== undefined && v > above;
      },
      progress: function (ctx) {
        if (!ctx.result) return null;
        const v = reporterLevel(ctx.result, name);
        return v === undefined ? 'not made' : Math.round(v) + ' AU';
      },
      setup: Object.freeze({ chemicals: {}, where: FED_AND_WARM }),
    });
  }

  /* How full the flask got by the end of the shift, which burden and food both set. */
  function fullFlaskObjective(opts) {
    const share = opts.share;
    return Object.freeze({
      id: opts.id || 'flask',
      text: opts.text,
      check: function (ctx) {
        const flask = cultureOf(ctx.result);
        return !!flask && flask.density >= share;
      },
      progress: function (ctx) {
        const flask = cultureOf(ctx.result);
        return flask ? Math.round(flask.density * 100) + '% full' : null;
      },
    });
  }

  /* Still dividing inside so many minutes: the brief's way of setting a budget. */
  function dividingObjective(opts) {
    const minutes = opts.minutes;
    return Object.freeze({
      id: opts.id || 'dividing',
      text: opts.text || ('The cells still doubling inside ' + minutes + ' minutes'),
      check: function (ctx) {
        const budget = budgetOf(ctx.result);
        return !!budget && budget.doubling <= minutes;
      },
      progress: function (ctx) {
        const budget = budgetOf(ctx.result);
        if (!budget) return null;
        if (!isFinite(budget.doubling)) return 'not dividing at all';
        return Math.round(budget.doubling) + ' min';
      },
    });
  }

  /* The flask this run was made in, grown out from what the circuit was costing. */
  function cultureOf(run) {
    if (!run) return null;
    const world = run.environment || {};
    return physiology.batch({
      load: run.load || 0,
      food: typeof world.food === 'number' ? world.food : 1,
      heat: engine.growth(world.temperature),
      minutes: run.tEnd || parts.CONSTANTS.tEnd,
    });
  }

  /* ------------------------------------------------- bosses, shared checks

   A boss is one level in three stages. Its objectives are a flat list, as every other
   level's are, and the stages only say which of them belong together and in what
   order: a stage is reached once every objective of the stage before it is met. That
   keeps the scoring, the saving and the stars exactly as they are everywhere else,
   and lets each stage want a different construct, because an objective met is kept.

   Chaos is on by default here, so no stage asks for a value a surprise can take away
   through no fault of the player: nothing is graded as a band, and the dark side of a
   gate is given room, because a sugar rush genuinely does raise a sugar switch.
  */

  /* One reporter, above a bar of this level's own choosing. */
  function brightObjective(id, name, above, text) {
    return Object.freeze({
      id: id,
      text: text,
      check: function (ctx) {
        const v = reporterLevel(ctx.result, name);
        return v !== undefined && v > above;
      },
      progress: function (ctx) {
        const v = reporterLevel(ctx.result, name);
        return v === undefined ? null : Math.round(v) + ' AU';
      },
    });
  }

  /* Two reporters, both above the bar, in the one run. */
  function bothBrightObjective(id, above, text) {
    return Object.freeze({
      id: id,
      text: text,
      check: function (ctx) {
        const g = reporterLevel(ctx.result, 'GFP');
        const r = reporterLevel(ctx.result, 'RFP');
        return g !== undefined && r !== undefined && g > above && r > above;
      },
      progress: function (ctx) {
        const g = reporterLevel(ctx.result, 'GFP');
        const r = reporterLevel(ctx.result, 'RFP');
        if (g === undefined && r === undefined) return null;
        return 'green ' + Math.round(g || 0) + ', red ' + Math.round(r || 0) + ' AU';
      },
    });
  }

  /* One colour bright while the other stays down, in the one run. */
  function brightAndQuietObjective(id, bright, quiet, above, below, text) {
    return Object.freeze({
      id: id,
      text: text,
      check: function (ctx) {
        const b = reporterLevel(ctx.result, bright);
        const q = reporterLevel(ctx.result, quiet);
        return b !== undefined && q !== undefined && b > above && q < below;
      },
      progress: function (ctx) {
        const b = reporterLevel(ctx.result, bright);
        const q = reporterLevel(ctx.result, quiet);
        if (b === undefined && q === undefined) return null;
        return Math.round(b || 0) + ' and ' + Math.round(q || 0) + ' AU';
      },
    });
  }

  /* The stage a boss is on: the first whose objectives are not all met yet. */
  function stageOf(lesson, met) {
    const stages = (lesson && lesson.stages) || [];
    for (let i = 0; i < stages.length; i += 1) {
      const done = stages[i].objectives.every(function (id) { return !!met[id]; });
      if (!done) return i;
    }
    return stages.length ? stages.length - 1 : 0;
  }

  /* The boss that ends a chapter, or null for a chapter without one. */
  function bossOf(chapterId) {
    const chapter = CHAPTERS.find(function (c) { return c.id === chapterId; });
    return chapter && chapter.boss ? lessonById(chapter.boss) : null;
  }

  function isBoss(lesson) {
    return !!(lesson && lesson.boss);
  }

  /* ----------------------------------------- switch lessons, shared checks

   Lessons two, four, and five all build a switch: a reporter that reads off without a
   chemical and on with it. They share these checks, so each lesson only names its
   reporter and its chemical. A run carries the construct and chemicals it used, so a
   switch counts only when one unchanged construct was run both ways.
  */

  function reporterLevel(run, name) {
    return run && run.final ? run.final[name] : undefined;
  }

  /*
   * What a reporter was at a given minute of a run, read off the time course rather
   * than the end of it. A level that asks about a moment, rather than about where
   * things settled, needs this: the end of a run is only one of the answers.
   */
  /*
   * The highest a protein reached in the first so many minutes of a run. A brief that
   * asks a circuit to IGNORE something is asking about the whole of that stretch, not
   * about where it happened to be when the clock stopped.
   */
  function highestBefore(run, name, minute) {
    if (!run || !run.series || !run.series[name]) return 0;
    const line = run.series[name];
    const dt = run.dt || 1;
    const last = Math.max(0, Math.min(line.length - 1, Math.round(minute / dt)));
    let top = 0;
    for (let i = 0; i <= last; i++) if (line[i] > top) top = line[i];
    return top;
  }

  /*
   * What was actually GLOWING at a given minute, rather than what was there. A
   * fluorescent protein is made dark and lights up over the minutes that follow, so a
   * reading taken early is a reading of the mature share alone. See the maturation
   * block in js/engine.js. Falls back to the protein itself for anything the model
   * has no maturation time for, so an objective can ask this of any reporter.
   */
  function litAt(run, name, minute) {
    if (!run) return 0;
    const lines = run.lit || null;
    const line = lines && lines[name] ? lines[name] : null;
    if (!line) return levelAt(run, name, minute);
    const dt = run.dt || 1;
    const i = Math.max(0, Math.min(line.length - 1, Math.round(minute / dt)));
    return line[i];
  }

  /*
   * The reporter a run is actually answering with: the one with most light in it at
   * the given minute. A brief that cares about the reading rather than about which
   * protein gives it leaves the choice open, and this is how it is read back.
   */
  function brightestAt(run, minute) {
    if (!run || !run.series) return null;
    let best = null;
    for (const name of Object.keys(run.series)) {
      const part = parts.PARTS.find(function (p) { return p.protein === name && p.reporter; });
      if (!part) continue;
      const value = litAt(run, name, minute);
      if (!best || value > best.lit) best = { name: name, lit: value, part: part };
    }
    return best;
  }

  function levelAt(run, name, minute) {
    if (!run || !run.series || !run.series[name]) return 0;
    const line = run.series[name];
    const dt = run.dt || 1;
    const i = Math.max(0, Math.min(line.length - 1, Math.round(minute / dt)));
    return line[i];
  }

  /*
   * How much of a flip region has been cut out by the end of a run, from 0 to 1. A
   * recombinase level asks for 1: the stretch is gone, and no later run brings it back.
   */
  function flipShare(run, family) {
    if (!run || !run.flips) return 0;
    return run.flips[family] || 0;
  }

  /* The guides in the drawer, for a check that something is doing the silencing. */
  const GUIDE_IDS = Object.freeze(['gAnderson', 'gLac', 'gTet']);

  /* How much of any flip region a run cut out: the most of any family. */
  function flipOf(run) {
    if (!run || !run.flips) return 0;
    let most = 0;
    for (const family of Object.keys(run.flips)) most = Math.max(most, run.flips[family]);
    return most;
  }

  /* Whether a construct still holds these blocks, in this order, side by side. */
  function holdsRun(construct, ids) {
    if (!construct || construct.length < ids.length) return false;
    for (let i = 0; i + ids.length <= construct.length; i++) {
      let all = true;
      for (let j = 0; j < ids.length; j++) {
        if (construct[i + j] !== ids[j]) { all = false; break; }
      }
      if (all) return true;
    }
    return false;
  }

  function chemLevel(run, id) {
    return (run && run.chemicals && run.chemicals[id]) || 0;
  }

  /*
   * The condition the dish was in for a run. A run that says nothing about the world
   * was a run in an untouched dish, which is what the simulation assumes too.
   */
  function envLevel(run, key) {
    const world = (run && run.environment) || {};
    return typeof world[key] === 'number' ? world[key] : parts.DEFAULT_ENVIRONMENT[key];
  }

  /*
   * Whether a run was made in the world an objective asks about. Each entry is
   * { above } or { below } or both, in the condition's own units: { temperature:
   * { above: 41 } } is a run in a hot incubator, whatever was poured in.
   */
  function inWorld(run, where) {
    if (!where) return true;
    for (const key of Object.keys(where)) {
      const want = where[key];
      const v = envLevel(run, key);
      if (typeof want.above === 'number' && !(v >= want.above)) return false;
      if (typeof want.below === 'number' && !(v <= want.below)) return false;
    }
    return true;
  }

  function darkFor(run, ctx, name, chemId) {
    const v = reporterLevel(run, name);
    return v !== undefined && chemLevel(run, chemId) <= 0 && v < ctx.offBelow;
  }

  function litFor(run, ctx, name, chemId) {
    const v = reporterLevel(run, name);
    return v !== undefined && chemLevel(run, chemId) > 0 && v > ctx.onAbove;
  }

  function switchedFor(ctx, name, chemId) {
    if (!ctx.result || !ctx.construct) return false;
    const key = ctx.construct.join(',');
    const same = (ctx.runs || []).filter(function (run) {
      return run.construct && run.construct.join(',') === key;
    });
    same.push(ctx.result);
    const dark = same.some(function (run) { return darkFor(run, ctx, name, chemId); });
    const lit = same.some(function (run) { return litFor(run, ctx, name, chemId); });
    return dark && lit;
  }

  /* The three objectives of a switch lesson: dark, lit, and both from one construct. */
  function switchObjectives(name, chemId, reporterPlain, chemPlain) {
    return Object.freeze([
      Object.freeze({
        id: 'dark',
        text: 'Dark with no ' + chemPlain + ', ' + reporterPlain + ' below 100 AU',
        check: function (ctx) { return darkFor(ctx.result, ctx, name, chemId); },
        setup: Object.freeze({ chemicals: { [chemId]: 'off' }, where: {} }),
        progress: function (ctx) {
          if (reporterLevel(ctx.result, name) === undefined) return null;
          if (chemLevel(ctx.result, chemId) > 0) return null;
          return Math.round(reporterLevel(ctx.result, name)) + ' AU';
        },
      }),
      Object.freeze({
        id: 'lit',
        text: 'Glows with ' + chemPlain + ', above 300 AU',
        check: function (ctx) { return litFor(ctx.result, ctx, name, chemId); },
        setup: Object.freeze({ chemicals: { [chemId]: 'on' }, where: {} }),
        progress: function (ctx) {
          if (reporterLevel(ctx.result, name) === undefined) return null;
          if (chemLevel(ctx.result, chemId) <= 0) return null;
          return Math.round(reporterLevel(ctx.result, name)) + ' AU';
        },
      }),
      Object.freeze({
        id: 'switch',
        text: 'Both from the same construct',
        check: function (ctx) { return switchedFor(ctx, name, chemId); },
        progress: function (ctx) {
          if (!ctx.result) return null;
          return switchedFor(ctx, name, chemId) ? 'it switches' : null;
        },
      }),
    ]);
  }

  /*
   * The line shown after a run that has not finished the switch yet. opts names the
   * two lesson-specific lines: none, when the reporter is not made at all, and
   * alwaysOn, when it glows with no chemical. opts.stuck overrides the default line
   * for a chemical that is in but has not lifted the reporter over the line.
   */
  function switchNudge(name, chemId, chemPlain, opts) {
    return function (ctx) {
      const r = ctx.result;
      if (!r) return null;
      if (switchedFor(ctx, name, chemId)) return null;
      if (reporterLevel(r, name) === undefined) return opts.none;
      const c = chemLevel(r, chemId);
      const v = reporterLevel(r, name);
      if (c <= 0 && v >= ctx.offBelow) return opts.alwaysOn;
      if (darkFor(r, ctx, name, chemId)) {
        return 'Dark with no ' + chemPlain + ', as it should be. Now press ' + chemPlain +
          ' and run this same construct again.';
      }
      if (litFor(r, ctx, name, chemId)) {
        return 'It glows with ' + chemPlain + '. Now take the ' + chemPlain +
          ' away and run this same construct: a switch has to turn off too.';
      }
      if (c > 0) {
        return opts.stuck ||
          (chemPlain + ' is in, but the glow is still under ' + ctx.onAbove +
            ' AU. Something is holding it back.');
      }
      return null;
    };
  }

  /*
   * The sandbox. A level in shape, so the interface needs no second kind of thing, but
   * with nothing to meet: no objectives, no stars, no hints, and no par. It carries id
   * zero, which no chapter lists, so it never counts towards a star total and never
   * unlocks anything. The parts and chemicals it grants are decided by the interface,
   * which gives it everything.
   */
  const SANDBOX = Object.freeze({
    id: 0,
    title: 'Sandbox',
    goal: 'Every part is yours. Nothing is marked.',
    intro:
      'Every part and every chemical is on the bench, the fine control is open, and ' +
      'nothing is being marked. The cell behaves exactly as it does in a lesson.',
    unlocks: Object.freeze([]),
    chemicals: Object.freeze([]),
    seed: Object.freeze([]),
    par: null,
    hintAfter: Infinity,
    hints: Object.freeze([]),
    objectives: Object.freeze([]),
  });

  /* ------------------------------------------- chapter two, shared checks */

  /* The no-errors objective, which nearly every level wants. */
  /*
   * A build budget: the construct itself may be no longer than this. A target says
   * what the cell must do; a budget says what you are allowed to spend doing it, and
   * the two together are what make one answer better than another.
   */
  function budgetObjective(blocks) {
    return Object.freeze({
      id: 'budget',
      text: 'Built from ' + blocks + ' blocks or fewer',
      check: function (ctx) {
        return !!ctx.construct && ctx.construct.length <= blocks;
      },
      progress: function (ctx) {
        if (!ctx.construct) return null;
        return ctx.construct.length + ' of ' + blocks;
      },
    });
  }

  /*
   * An objective judged across the cells of a run rather than on the one cell drawn
   * on the page. `wants` is asked of each cell's final levels, and the objective is
   * met when enough of them answer: that is what makes a design robust rather than
   * lucky.
   */
  function spreadObjective(opts) {
    function count(ctx) {
      const spread = ctx.result && ctx.result.spread;
      if (!spread) return null;
      return engine.howMany(spread, opts.wants);
    }
    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        const got = count(ctx);
        return !!got && got.in >= opts.atLeast;
      },
      progress: function (ctx) {
        const got = count(ctx);
        return got ? got.in + ' of ' + got.of + ' cells' : null;
      },
    });
  }

  function cleanObjective() {
    return Object.freeze({
      id: 'clean',
      text: 'No errors',
      check: function (ctx) { return ctx.validation.errors.length === 0; },
      progress: function (ctx) {
        const n = ctx.validation.errors.length;
        return n === 0 ? 'none' : n === 1 ? '1 to fix' : n + ' to fix';
      },
    });
  }

  /*
   * How long the reporter took to reach half of where it ended up, in minutes, or null
   * when it never does. A protein that is only thinned out as the cell grows takes
   * about half an hour; a tagged one takes a few minutes, which is what level eleven
   * is asking for.
   */
  function halfwayAt(run, name) {
    if (!run || !run.series || !run.series[name] || !run.time) return null;
    const line = run.series[name];
    const end = line[line.length - 1];
    if (!(end > 0)) return null;
    for (let i = 0; i < line.length; i++) {
      if (line[i] >= end / 2) return run.time[i];
    }
    return null;
  }

  /*
   * How many times the reporter rose and then fell away again, which is what a blinker
   * does and a settled circuit does not. A swing counts only when the level climbs to a
   * peak and then drops to two thirds of it or less, so the small wobble of a circuit
   * easing into its steady state is not mistaken for a beat.
   */
  function swingsOf(run, name) {
    if (!run || !run.series || !run.series[name]) return 0;
    const line = run.series[name];
    const factor = 1.5;
    let count = 0;
    let rising = true;
    let mark = line[0];
    for (const v of line) {
      if (rising) {
        if (v > mark) mark = v;
        else if (v * factor <= mark) { count++; rising = false; mark = v; }
      } else {
        if (v < mark) mark = v;
        else if (v >= mark * factor) { rising = true; mark = v; }
      }
    }
    return count;
  }

  /*
   * The minute the reporter last turned round, rising to falling or back. A ring that
   * rang once and settled turned round early and then never again; one that is still
   * keeping time turns round near the end of the run as well.
   */
  function lastTurnOf(run, name) {
    if (!run || !run.series || !run.series[name]) return null;
    const line = run.series[name];
    const time = run.time || [];
    const factor = 1.2;
    let rising = true;
    let mark = line[0];
    let last = null;
    for (let i = 0; i < line.length; i++) {
      const v = line[i];
      if (rising) {
        if (v > mark) mark = v;
        else if (v * factor <= mark) { rising = false; mark = v; last = time[i]; }
      } else {
        if (v < mark) mark = v;
        else if (v >= mark * factor) { rising = true; mark = v; last = time[i]; }
      }
    }
    return last;
  }

  /* A reporter asked to land inside a band rather than simply over a line. */
  /* --------------------------------------------- what the circuit does

   Chapter four asks what the cell does, not how brightly it glows, so these read
   engine.outcomes rather than a protein level. A stored run carries its construct,
   its chemicals, how crowded the dish was and the levels it ended on, which is all
   outcomes needs for everything but the minute a poisoned cell died.
  */

  /*
   * A stored run carries its own construct; the run on screen is described by the
   * context around it, so the construct comes from there instead.
   */
  function outcomeOf(run, ctx) {
    if (!run || !run.final) return null;
    const ids = run.construct || (ctx && ctx.construct) || [];
    /* The dish goes in too: a pathway is solved against what was poured in, so a
       feedstock on the dials changes what the enzymes had to work with. */
    return engine.outcomes({ final: run.final, series: run.series, time: run.time,
      signals: run.signals || {},
      chemicals: run.chemicals || (ctx && ctx.result && ctx.result.chemicals) || {},
      tEnd: run.tEnd }, ids);
  }

  function crowdOf(run) {
    return run && typeof run.crowd === 'number' ? run.crowd : 1;
  }

  /* ------------------------------------------------------ the factory levels

   Chapter eight is judged on what the cell made, not on what it lit up. The batch
   comes back on the outcome as `factory` (see js/metabolism.js), and these three
   helpers are every shape of objective the chapter needs: enough of one product,
   a pure enough batch, and the molecule that never went over its line.
  */

  /* The batch this run made, or null for a circuit with no enzyme in it. */
  function factoryOf(ctx) {
    const what = outcomeOf(ctx && ctx.result, ctx);
    return (what && what.factory) || null;
  }

  /* Enough of one product made over the batch. */
  function productObjective(opts) {
    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        const f = factoryOf(ctx);
        return !!f && metabolism.madeOf(f, opts.product) >= opts.above;
      },
      progress: function (ctx) {
        const f = factoryOf(ctx);
        if (!f) return null;
        return Math.round(metabolism.madeOf(f, opts.product)) + ' AU made';
      },
    });
  }

  /* That product's share of everything sellable the batch came out with. */
  function purityObjective(opts) {
    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        const f = factoryOf(ctx);
        return !!f && f.total > 0 && metabolism.shareOf(f, opts.product) >= opts.share;
      },
      progress: function (ctx) {
        const f = factoryOf(ctx);
        if (!f || !f.total) return null;
        return Math.round(metabolism.shareOf(f, opts.product) * 100) + '% of the batch';
      },
    });
  }

  /* An objective measured on this run's outcome, with its own words for progress. */
  /*
   * Swim, stain and signal are amounts too: 500 AU of motor is a full set and 500 AU of
   * pigment is a full stain, so these are quoted at the usual warmth like any other
   * number (see USUAL_WARMTH). Every brief that uses one is about the cell rather than
   * about the world; a brief about the world names its own conditions.
   */
  function outcomeObjective(opts) {
    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        if (!inWorld(ctx.result, USUAL_WARMTH)) return false;
        const what = outcomeOf(ctx.result, ctx);
        return !!what && opts.met(what, ctx);
      },
      progress: function (ctx) {
        if (ctx.result && !inWorld(ctx.result, USUAL_WARMTH)) {
          return Math.round(envLevel(ctx.result, 'temperature')) + '°C, not 37';
        }
        const what = outcomeOf(ctx.result, ctx);
        return what ? opts.says(what, ctx) : null;
      },
      setup: Object.freeze({ chemicals: {}, where: USUAL_WARMTH }),
    });
  }

  /*
   * An objective judged across every run of the construct on screen, so a level can
   * ask for two answers from one circuit: alive and dead, sparse and crowded.
   */
  function acrossRuns(opts) {
    return Object.freeze({
      id: opts.id,
      text: opts.text,
      setup: opts.setup ? Object.freeze({ chemicals: opts.setup.chemicals || {}, where: opts.setup.where || {} }) : null,
      check: function (ctx) {
        return sameConstructRuns(ctx).some(function (run) {
          return opts.when(run, ctx) && opts.met(run, outcomeOf(run, ctx), ctx);
        });
      },
      progress: function (ctx) {
        if (!ctx.result || !opts.when(ctx.result, ctx)) return null;
        return opts.says(ctx.result, outcomeOf(ctx.result, ctx), ctx);
      },
    });
  }

  function bandObjective(id, name, lo, hi, text) {
    return Object.freeze({
      id: id,
      text: text,
      check: function (ctx) {
        if (!inWorld(ctx.result, USUAL_WARMTH)) return false;
        const v = reporterLevel(ctx.result, name);
        return v !== undefined && v >= lo && v <= hi;
      },
      progress: function (ctx) {
        if (!ctx.result) return null;
        if (!inWorld(ctx.result, USUAL_WARMTH)) {
          return Math.round(envLevel(ctx.result, 'temperature')) + '°C, not 37';
        }
        const v = reporterLevel(ctx.result, name);
        if (v === undefined) return null;
        return Math.round(v) + ' AU';
      },
      /* So the Set up button can put the incubator back where the brief wants it. */
      setup: Object.freeze({ chemicals: {}, where: USUAL_WARMTH }),
    });
  }

  /* The line after a run that landed outside the band, saying which way to go. */
  function bandNudge(name, lo, hi, noneLine) {
    return function (ctx) {
      const v = reporterLevel(ctx.result, name);
      if (ctx.result === null) return null;
      if (!inWorld(ctx.result, USUAL_WARMTH)) {
        return 'The band is quoted at 37°C and the dish is at ' +
          Math.round(envLevel(ctx.result, 'temperature')) + '. Put the incubator back ' +
          'before you judge the parts: slow cells hold on to what they make.';
      }
      if (v === undefined) return noneLine;
      if (v > hi) return 'That is ' + Math.round(v) + ' AU, over the top of the band. Drive it more gently.';
      if (v < lo) return 'That is ' + Math.round(v) + ' AU, under the band. Drive it harder.';
      return null;
    };
  }

  /*
   * A level that needs more than one condition cannot be judged from one run, exactly
   * as a switch cannot. These objectives look across every run of the construct on
   * screen and ask whether one of them was run under the named conditions and gave the
   * reading wanted. Each is kept once awarded, so the conditions can be tried in any
   * order.
   *
   * opts.chemicals maps a chemical to 'on' or 'off'; a chemical not named is ignored.
   * opts.want is 'on' (above the ON line) or 'off' (below the OFF line). A reporter the
   * construct never makes counts as off, because a colour that is not built is dark.
   */
  function conditionObjective(opts) {
    const wantsOn = opts.want === 'on';

    function matches(run) {
      if (!inWorld(run, opts.where)) return false;
      for (const id of Object.keys(opts.chemicals || {})) {
        const inThere = chemLevel(run, id) > 0;
        if (opts.chemicals[id] === 'on' && !inThere) return false;
        if (opts.chemicals[id] === 'off' && inThere) return false;
      }
      return true;
    }

    function satisfies(run, ctx) {
      const v = reporterLevel(run, opts.name);
      if (wantsOn) return v !== undefined && v > (opts.above === undefined ? ctx.onAbove : opts.above);
      return v === undefined || v < (opts.below === undefined ? ctx.offBelow : opts.below);
    }

    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        return sameConstructRuns(ctx).some(function (run) {
          return matches(run) && satisfies(run, ctx);
        });
      },
      /* The reading from the latest run of this construct in this objective's conditions. */
      progress: function (ctx) {
        const runs = sameConstructRuns(ctx).filter(matches);
        if (!runs.length) return null;
        const v = reporterLevel(runs[runs.length - 1], opts.name);
        return v === undefined ? 'not made' : Math.round(v) + ' AU';
      },
      /* What the rack and the dish must be set to for a run to count here (js/setup.js). */
      setup: opts.chemicals || opts.where ? Object.freeze({ chemicals: opts.chemicals || {}, where: opts.where || {} }) : null,
    });
  }

  /*
   * The same thing, but about the other strain in the flask. A co-culture level judges
   * what your cell makes the partner do rather than what your own cell shows, so the
   * reading comes from the flask's second cell: run.partner on a kept run, and the
   * live result's own flask on this one.
   */
  function partnerLevel(run, name) {
    if (!run) return undefined;
    if (run.partner) return run.partner[name];
    if (run.flask && run.flask.cells && run.flask.cells[1]) return run.flask.cells[1].final[name];
    return undefined;
  }

  /* What your own cell did in the flask, as against on its own on the page. */
  function flaskLevel(run, name) {
    if (!run) return undefined;
    if (run.flaskSelf) return run.flaskSelf[name];
    if (run.flask && run.flask.cells && run.flask.cells[0]) return run.flask.cells[0].final[name];
    return undefined;
  }

  function flaskObjective(opts) {
    const wantsOn = opts.want === 'on';

    function matches(run) {
      if (!inWorld(run, opts.where)) return false;
      for (const id of Object.keys(opts.chemicals || {})) {
        const inThere = chemLevel(run, id) > 0;
        if (opts.chemicals[id] === 'on' && !inThere) return false;
        if (opts.chemicals[id] === 'off' && inThere) return false;
      }
      return true;
    }

    function satisfies(run, ctx) {
      const v = partnerLevel(run, opts.name);
      if (wantsOn) return v !== undefined && v > (opts.above === undefined ? ctx.onAbove : opts.above);
      return v === undefined || v < (opts.below === undefined ? ctx.offBelow : opts.below);
    }

    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        return sameConstructRuns(ctx).some(function (run) {
          return matches(run) && satisfies(run, ctx);
        });
      },
      progress: function (ctx) {
        if (!ctx.result || !matches(ctx.result)) return null;
        const v = partnerLevel(ctx.result, opts.name);
        return v === undefined ? 'not made' : Math.round(v) + ' AU';
      },
    });
  }

  /*
   * The same shape again, about your own cell but in the flask rather than on its
   * own. The two together are how a level asks whether a cell needs its neighbour:
   * lit in company, dark by itself, same construct and same dish.
   */
  function inCompanyObjective(opts) {
    const wantsOn = opts.want === 'on';
    const reading = opts.alone ? reporterLevel : flaskLevel;

    function matches(run) {
      if (!inWorld(run, opts.where)) return false;
      for (const id of Object.keys(opts.chemicals || {})) {
        const inThere = chemLevel(run, id) > 0;
        if (opts.chemicals[id] === 'on' && !inThere) return false;
        if (opts.chemicals[id] === 'off' && inThere) return false;
      }
      return true;
    }

    return Object.freeze({
      id: opts.id,
      text: opts.text,
      check: function (ctx) {
        return sameConstructRuns(ctx).some(function (run) {
          if (!matches(run)) return false;
          const v = reading(run, opts.name);
          if (wantsOn) return v !== undefined && v > (opts.above === undefined ? ctx.onAbove : opts.above);
          return v === undefined || v < (opts.below === undefined ? ctx.offBelow : opts.below);
        });
      },
      progress: function (ctx) {
        if (!ctx.result || !matches(ctx.result)) return null;
        const v = reading(ctx.result, opts.name);
        return v === undefined ? 'not made' : Math.round(v) + ' AU';
      },
    });
  }

  /* Every run of the construct on screen, this one included, newest last. */
  function sameConstructRuns(ctx) {
    if (!ctx.result || !ctx.construct) return [];
    const key = ctx.construct.join(',');
    const same = (ctx.runs || []).filter(function (run) {
      return run.construct && run.construct.join(',') === key;
    });
    same.push(ctx.result);
    return same;
  }

  /* A plain threshold objective: a named reporter over the ON line. */
  function reporterObjective(id, name, text) {
    return Object.freeze({
      id: id,
      text: text,
      check: function (ctx) {
        return !!ctx.result && (reporterLevel(ctx.result, name) || 0) > ctx.onAbove;
      },
      progress: function (ctx) {
        if (reporterLevel(ctx.result, name) === undefined) return null;
        return Math.round(reporterLevel(ctx.result, name)) + ' AU';
      },
    });
  }

  /* ----------------------------------------------------------------- stars

   Every lesson is graded out of three stars, and all three say what they want before
   the first run. The first is the pass. The other two are properties of the construct
   rather than of one run, which matters because a switch lesson is dark on one run and
   lit on the next: grading the construct survives that split, grading a run would not.

   The second star asks for no more blocks than par. The third asks for a light load on
   the cell, unless the lesson names a bonus objective, in which case that is the third
   star instead. Stars are only ever counted on a passing attempt.
  */

  /* How a construct is graded. ctx carries parts, burden, and lessonPassed. */
  function starsFor(lesson, ctx) {
    const par = (lesson && lesson.par) || { parts: 0, burden: 0 };
    const out = [
      {
        id: 'goal',
        text: 'Every objective met',
        met: !!ctx.lessonPassed,
      },
      {
        id: 'tidy',
        text: par.parts + ' blocks or fewer',
        met: !!ctx.lessonPassed && typeof ctx.parts === 'number' && ctx.parts <= par.parts,
      },
    ];
    if (lesson && lesson.bonus) {
      out.push({
        id: 'bonus',
        text: lesson.bonus.text,
        met: !!ctx.lessonPassed && !!lesson.bonus.check(ctx),
      });
    } else {
      out.push({
        id: 'light',
        text: 'Cell load ' + par.burden + ' or less',
        /* A hair of slack, because burden is a sum of floats. */
        met: !!ctx.lessonPassed && typeof ctx.burden === 'number' &&
          ctx.burden <= par.burden + 1e-9,
      });
    }
    return out;
  }

  /* How many of the three a given attempt earns. Zero unless the lesson is passed. */
  function starCount(lesson, ctx) {
    if (!ctx.lessonPassed) return 0;
    return starsFor(lesson, ctx).filter(function (s) { return s.met; }).length;
  }

  /* ----------------------------------------------------------- gamification */

  const XP_PER_STAR = 50;
  const STARS_PER_LESSON = 3;

  const BADGES = Object.freeze([
    Object.freeze({
      id: 'first-light',
      name: 'First Light',
      xp: 25,
      desc: 'Green glow passed 300 AU for the first time.',
      check: function (ctx) {
        return !!ctx.result && (ctx.result.final.GFP || 0) > ctx.onAbove;
      },
    }),
    Object.freeze({
      id: 'full-spectrum',
      name: 'Full Spectrum',
      xp: 25,
      desc: 'Green and red both glowed at once.',
      check: function (ctx) {
        return !!ctx.result &&
          (ctx.result.final.GFP || 0) > ctx.onAbove &&
          (ctx.result.final.RFP || 0) > ctx.onAbove;
      },
    }),
    Object.freeze({
      id: 'clean-build',
      name: 'Clean Build',
      xp: 25,
      desc: 'Passed a lesson with no errors and no warnings.',
      check: function (ctx) {
        return (
          ctx.lessonPassed &&
          ctx.validation.errors.length === 0 &&
          ctx.validation.warnings.length === 0
        );
      },
    }),
  ]);

  /* The chapter a level belongs to, or null for an id no chapter lists. */
  function chapterOf(lessonId) {
    return CHAPTERS.find(function (c) {
      return c.levels.indexOf(lessonId) !== -1;
    }) || null;
  }

  /* Stars held across every level, from a map of level id to star count. */
  function totalStars(stars) {
    let total = 0;
    for (const lesson of LESSONS) {
      const n = (stars && stars[lesson.id]) || 0;
      total += Math.max(0, Math.min(STARS_PER_LESSON, Math.floor(n)));
    }
    return total;
  }

  /* A chapter opens on stars held, so a later chapter is earned rather than arrived at. */
  function chapterOpen(chapter, stars) {
    if (chapter.after && !(stars && stars[chapter.after] > 0)) return false;
    return totalStars(stars) >= chapter.starsNeeded;
  }

  /*
   * The level a returning player should play next: the first one, in the order the map
   * reads (each chapter's levels, then its finale), that is open and not yet passed.
   * The caller says what is open and passed, so this stays free of any save. Null when
   * every open level is passed.
   */
  function nextJob(open, passed) {
    for (const chapter of CHAPTERS) {
      const ids = chapter.boss ? chapter.levels.concat([chapter.boss]) : chapter.levels;
      for (const id of ids) if (open(id) && !passed(id)) return id;
    }
    return null;
  }

  function lessonById(id) {
    return LESSONS.find(function (l) {
      return l.id === id;
    }) || null;
  }

  /*
   * Every part id granted by the lessons up to and including the given one. Unlocks
   * accumulate: reaching lesson three keeps everything lessons one and two granted.
   * Only built lessons carry an unlocks list, so unbuilt later lessons add nothing.
   * The order follows lesson order, then the order within each lesson's unlocks, with
   * duplicates dropped, so a part granted twice appears once.
   */
  function unlockedThrough(lessonId) {
    const out = [];
    for (const lesson of LESSONS) {
      if (!grantsInto(lesson, lessonId)) continue;
      for (const id of lesson.unlocks || []) {
        if (out.indexOf(id) === -1) out.push(id);
      }
    }
    return out;
  }

  /*
   * Whether a lesson's grants reach the bench at `lessonId`. Ids mostly follow play
   * order, but the hidden chapter (21-23) sits below chapter six, and its parts are
   * secrets to be found, so they only count from inside that chapter.
   */
  function grantsInto(lesson, lessonId) {
    if (lesson.id > lessonId) return false;
    const home = chapterOf(lesson.id);
    if (!home || !home.secret) return true;
    return home.levels.indexOf(lessonId) !== -1;
  }

  /* Every chemical granted by the lessons up to and including the given one. */
  function chemicalsThrough(lessonId) {
    const out = [];
    for (const lesson of LESSONS) {
      if (!grantsInto(lesson, lessonId)) continue;
      for (const id of lesson.chemicals || []) {
        if (out.indexOf(id) === -1) out.push(id);
      }
    }
    return out;
  }

  /* The lesson that grants a chemical, or null when no built lesson does yet. */
  function chemicalLesson(id) {
    for (const lesson of LESSONS) {
      if ((lesson.chemicals || []).indexOf(id) !== -1) return lesson.id;
    }
    return null;
  }

  return {
    LESSONS: LESSONS,
    LESSON_TITLES: LESSON_TITLES,
    CHAPTERS: CHAPTERS,
    SANDBOX: SANDBOX,
    chapterOf: chapterOf,
    chapterOpen: chapterOpen,
    totalStars: totalStars,
    BADGES: BADGES,
    XP_PER_STAR: XP_PER_STAR,
    STARS_PER_LESSON: STARS_PER_LESSON,
    starsFor: starsFor,
    stageOf: stageOf,
    bossOf: bossOf,
    isBoss: isBoss,
    starCount: starCount,
    lessonById: lessonById,
    nextJob: nextJob,
    unlockedThrough: unlockedThrough,
    chemicalsThrough: chemicalsThrough,
    chemicalLesson: chemicalLesson,
    partnerLevel: partnerLevel,
    flaskLevel: flaskLevel,
    budgetOf: budgetOf,
    cultureOf: cultureOf,
  };
});
