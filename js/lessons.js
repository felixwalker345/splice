/*
 * Splice: lesson definitions and the gamification config. Plain data and small pure
 * check functions. Nothing here touches the DOM.
 *
 * An objective is checked against simulation output, never against an expected answer,
 * so any circuit that genuinely works will pass.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.lessons = api;
  }
})(function () {
  'use strict';

  /*
   * Lesson titles are listed for every lesson, including the ones not built yet,
   * because a locked part needs to say which lesson will unlock it.
   */
  const LESSON_TITLES = Object.freeze({
    1: 'Make it glow',
    2: 'Switch it on',
    3: 'Two colours',
    4: 'Switch on with sugar',
    5: 'Make your own blocker',
  });

  const LESSONS = Object.freeze([
    Object.freeze({
      id: 1,
      title: LESSON_TITLES[1],
      goal: 'Build a cell that glows green.',
      intro:
        'A promoter starts the reading. A Start here block lets ribosomes land. A gene ' +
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
        'Order matters. Try a promoter, then a Start here block, then Green glow, then a Stop here block.',
        'A weak Start here block makes very little protein. B0034 is the strong one.',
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
        'If it is too dim with IPTG, use the strong Start here block, B0034. The medium one lands just short.',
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
      goal: 'Build one cell that glows green and red at the same time.',
      intro:
        'A cell can run more than one thing at once. Add a second gene for Red glow, ' +
        'either after the first with its own Start here block, or in a whole second ' +
        'stretch with its own promoter. Get both colours above 300 AU.',
      unlocks: Object.freeze(['RFP']),
      /* Two genes in one unit: promoter, entry, gene, entry, gene, stop. The medium
         promoter lands both colours at 375 AU, which is how the burden star is met. */
      par: Object.freeze({ parts: 6, burden: 0.8 }),
      chemicals: Object.freeze([]),
      /* Last lesson's green glow, so the job is to add red to it. */
      seed: Object.freeze(['J23119', 'B0034', 'GFP', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'Two ways work. Add a Start here block then Red glow before the Stop here, or add a whole new promoter, Start here, Red glow, Stop here after it.',
        'Each gene needs its own Start here block in front of it. Two genes cannot share one.',
        'Use the strong starters and strong Start here blocks, so both colours clear 300 AU.',
      ]),
      objectives: Object.freeze([
        reporterObjective('green', 'GFP', 'Green glow above 300 AU'),
        reporterObjective('red', 'RFP', 'Red glow above 300 AU'),
        Object.freeze({
          id: 'clean',
          text: 'No errors',
          check: function (ctx) { return ctx.validation.errors.length === 0; },
          progress: function (ctx) {
            const n = ctx.validation.errors.length;
            return n === 0 ? 'none' : n === 1 ? '1 to fix' : n + ' to fix';
          },
        }),
      ]),
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        const g = r.final.GFP, red = r.final.RFP;
        if (g === undefined && red === undefined) return 'Nothing glows yet. Start from a green glow and add red.';
        if (g !== undefined && red === undefined) return 'Green is covered. Now add Red glow, with its own Start here block.';
        if (red !== undefined && g === undefined) return 'Red is covered. Now bring the green back too.';
        if (g <= ctx.onAbove || red <= ctx.onAbove) return 'Both are present but one is dim. Give each a strong Start here block.';
        return null;
      },
    }),

    Object.freeze({
      id: 4,
      title: LESSON_TITLES[4],
      goal: 'Build a green glow you can switch on by adding sugar.',
      intro:
        'The IPTG switch was held shut by a blocker you pulled off. The sugar switch ' +
        'works the other way round: it stays shut until sugar arrives and switches it ' +
        'on. Make the cell dark with no sugar, then glow once you add it.',
      unlocks: Object.freeze(['pBAD']),
      par: Object.freeze({ parts: 4, burden: 0.9 }),
      chemicals: Object.freeze(['arabinose']),
      seed: Object.freeze(['pBAD', 'B0034', 'GFP', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'The sugar switch is pBAD, Switch, needs sugar. Run it once with sugar off, then press Sugar and run again.',
        'If it is too dim with sugar, use the strong Start here block, B0034. The medium one lands just short.',
        'An always-on starter ignores the sugar. Only the sugar switch responds to it.',
      ]),
      objectives: switchObjectives('GFP', 'arabinose', 'green glow', 'sugar'),
      nudge: switchNudge('GFP', 'arabinose', 'sugar', {
        none: 'Nothing here makes Green glow yet.',
        alwaysOn: 'It glows with no sugar at all, so the sugar is not what turns it on. Start with the sugar switch instead.',
      }),
    }),

    Object.freeze({
      id: 5,
      title: LESSON_TITLES[5],
      goal: 'Shut the aTc switch with a blocker you make yourself, then open it with aTc.',
      intro:
        'This cell makes no blocker for the aTc switch, so that switch starts wide ' +
        'open and glows on its own. To control it, make the blocker yourself from a ' +
        'second stretch of DNA. Keep it dark with no aTc, then glow once you add aTc.',
      unlocks: Object.freeze(['pTet', 'TetR', 'B0010']),
      /* The switch plus a second stretch making the blocker weakly: eight blocks,
         and a weakly driven blocker is also the lightest one. */
      par: Object.freeze({ parts: 8, burden: 1.21 }),
      chemicals: Object.freeze(['aTc']),
      /* The aTc switch, glowing on its own, so its default-on behaviour is visible. */
      seed: Object.freeze(['pTet', 'B0034', 'GFP', 'B0015']),
      hintAfter: 3,
      hints: Object.freeze([
        'Add a second stretch that makes the TetR blocker: a promoter, a Start here block, Blocker: aTc switch, a Stop here block.',
        'Run with aTc off first. If it still glows, nothing is blocking it yet.',
        'Make only a little blocker. A strong starter and strong Start here block pile on so much TetR that aTc cannot pull it off. Use the weak ones for the blocker.',
        'Leave the aTc switch itself on a strong Start here block, so it glows brightly once aTc frees it.',
      ]),
      objectives: switchObjectives('GFP', 'aTc', 'green glow', 'aTc'),
      nudge: switchNudge('GFP', 'aTc', 'aTc', {
        none: 'Nothing here makes Green glow yet. Keep the aTc switch driving it.',
        alwaysOn: 'It glows with no aTc, so nothing is blocking it. Add a stretch that makes the TetR blocker.',
        stuck: 'aTc is in, but the glow is still low. You may be making too much blocker: drive TetR with the weak starter and weak Start here block.',
      }),
    }),
  ]);

  /* ----------------------------------------- switch lessons, shared checks

   Lessons two, four, and five all build a switch: a reporter that reads off without a
   chemical and on with it. They share these checks, so each lesson only names its
   reporter and its chemical. A run carries the construct and chemicals it used, so a
   switch counts only when one unchanged construct was run both ways.
  */

  function reporterLevel(run, name) {
    return run && run.final ? run.final[name] : undefined;
  }

  function chemLevel(run, id) {
    return (run && run.chemicals && run.chemicals[id]) || 0;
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

  const LEVELS = Object.freeze([
    Object.freeze({ name: 'Starter', at: 0 }),
    Object.freeze({ name: 'Builder', at: 100 }),
    Object.freeze({ name: 'Designer', at: 250 }),
    Object.freeze({ name: 'Engineer', at: 500 }),
  ]);

  /* The level a given amount of XP has reached, and how far it is to the next one. */
  function levelFor(xp) {
    let index = 0;
    for (let i = 0; i < LEVELS.length; i++) {
      if (xp >= LEVELS[i].at) index = i;
    }
    const current = LEVELS[index];
    const next = LEVELS[index + 1] || null;
    const span = next ? next.at - current.at : 0;
    const into = xp - current.at;
    return {
      index: index,
      name: current.name,
      at: current.at,
      next: next,
      fraction: next ? Math.max(0, Math.min(1, into / span)) : 1,
      toNext: next ? next.at - xp : 0,
    };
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
      if (lesson.id > lessonId) continue;
      for (const id of lesson.unlocks || []) {
        if (out.indexOf(id) === -1) out.push(id);
      }
    }
    return out;
  }

  /* Every chemical granted by the lessons up to and including the given one. */
  function chemicalsThrough(lessonId) {
    const out = [];
    for (const lesson of LESSONS) {
      if (lesson.id > lessonId) continue;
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
    BADGES: BADGES,
    LEVELS: LEVELS,
    XP_PER_STAR: XP_PER_STAR,
    STARS_PER_LESSON: STARS_PER_LESSON,
    starsFor: starsFor,
    starCount: starCount,
    levelFor: levelFor,
    lessonById: lessonById,
    unlockedThrough: unlockedThrough,
    chemicalsThrough: chemicalsThrough,
    chemicalLesson: chemicalLesson,
  };
});
