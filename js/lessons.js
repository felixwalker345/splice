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
  ]);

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

  return {
    LESSONS: LESSONS,
    LESSON_TITLES: LESSON_TITLES,
    BADGES: BADGES,
    LEVELS: LEVELS,
    XP_PER_OBJECTIVE: XP_PER_OBJECTIVE,
    levelFor: levelFor,
    lessonById: lessonById,
    unlockedThrough: unlockedThrough,
  };
});
