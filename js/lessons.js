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
    4: 'Build a feedback loop',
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
      objectives: Object.freeze([
        Object.freeze({
          id: 'dark',
          text: 'Dark with no IPTG, green glow below 100 AU',
          check: function (ctx) {
            return isDark(ctx.result, ctx);
          },
          progress: function (ctx) {
            if (!ctx.result || gfpOf(ctx.result) === undefined) return null;
            if (iptgOf(ctx.result) > 0) return null;
            return Math.round(gfpOf(ctx.result)) + ' AU';
          },
        }),
        Object.freeze({
          id: 'lit',
          text: 'Glows with IPTG, above 300 AU',
          check: function (ctx) {
            return isLit(ctx.result, ctx);
          },
          progress: function (ctx) {
            if (!ctx.result || gfpOf(ctx.result) === undefined) return null;
            if (iptgOf(ctx.result) <= 0) return null;
            return Math.round(gfpOf(ctx.result)) + ' AU';
          },
        }),
        Object.freeze({
          id: 'switch',
          text: 'Both from the same construct',
          check: function (ctx) {
            return switched(ctx);
          },
          progress: function (ctx) {
            if (!ctx.result) return null;
            return switched(ctx) ? 'it switches' : null;
          },
        }),
      ]),
      /* One line after each run that says what to try next. */
      nudge: function (ctx) {
        const r = ctx.result;
        if (!r) return null;
        if (switched(ctx)) return null;
        if (gfpOf(r) === undefined) return 'Nothing here makes Green glow yet.';
        const iptg = iptgOf(r);
        const gfp = gfpOf(r);
        if (iptg <= 0 && gfp >= ctx.offBelow) {
          return 'It glows with no IPTG at all, so nothing is switching it. Start with the IPTG switch instead.';
        }
        if (isDark(r, ctx)) {
          return 'Dark with no IPTG, as it should be. Now press IPTG and run this same construct again.';
        }
        if (isLit(r, ctx)) {
          return 'It glows with IPTG. Now take the IPTG away and run this same construct: a switch has to turn off too.';
        }
        if (iptg > 0) {
          return 'IPTG is in, but the glow is still under ' + ctx.onAbove + ' AU. Something is holding it back.';
        }
        return null;
      },
    }),
  ]);

  /* -------------------------------------------- lesson two, the switch checks */

  function gfpOf(run) {
    return run && run.final ? run.final.GFP : undefined;
  }

  function iptgOf(run) {
    return (run && run.chemicals && run.chemicals.IPTG) || 0;
  }

  /* Green glow is made, but stays under the OFF line with no IPTG. */
  function isDark(run, ctx) {
    const gfp = gfpOf(run);
    return gfp !== undefined && iptgOf(run) <= 0 && gfp < ctx.offBelow;
  }

  /* Green glow is above the ON line with IPTG in. */
  function isLit(run, ctx) {
    const gfp = gfpOf(run);
    return gfp !== undefined && iptgOf(run) > 0 && gfp > ctx.onAbove;
  }

  /*
   * The construct just run has, at some point in this lesson, been run both ways: dark
   * without IPTG and lit with it. ctx.runs holds the lesson's runs, each with the
   * construct it used, so swapping parts between the two runs does not count.
   */
  function switched(ctx) {
    if (!ctx.result || !ctx.construct) return false;
    const key = ctx.construct.join(',');
    const same = (ctx.runs || []).filter(function (run) {
      return run.construct && run.construct.join(',') === key;
    });
    same.push(ctx.result);
    const dark = same.some(function (run) { return isDark(run, ctx); });
    const lit = same.some(function (run) { return isLit(run, ctx); });
    return dark && lit;
  }

  /* ----------------------------------------------------------- gamification */

  const XP_PER_OBJECTIVE = 50;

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
    XP_PER_OBJECTIVE: XP_PER_OBJECTIVE,
    levelFor: levelFor,
    lessonById: lessonById,
    unlockedThrough: unlockedThrough,
    chemicalsThrough: chemicalsThrough,
    chemicalLesson: chemicalLesson,
  };
});
