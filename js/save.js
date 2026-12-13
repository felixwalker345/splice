/*
 * Splice: the progress save. Plain data and pure functions, no DOM, no dependencies.
 *
 * Moved out of js/app.js. app.js owns the game's state; this file only knows how to
 * turn that state into the stored payload and back. Everything it needs from the rest
 * of the game (which lessons exist, what a part is, what is unlocked) comes in through
 * `ctx`, so the tests can load it in Node and feed it old or broken saves.
 *
 * Payload history: 2 had no stars, 3 added stars, 4 added the achievement counters.
 * Every older payload still loads; anything unreadable leaves the defaults alone.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.save = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.progress.v1';
  const VERSION = 4;
  const RUNS_KEPT = 12;

  /* A stored string to a payload object, or null when there is nothing usable. */
  function parse(raw) {
    if (!raw) return null;
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return null;
    }
    return data && typeof data === 'object' ? data : null;
  }

  function copyTrue(from, into) {
    if (!from || typeof from !== 'object') return;
    for (const key of Object.keys(from)) {
      if (from[key]) into[key] = true;
    }
  }

  /*
   * Write a payload into `state`. ctx:
   *   lessons       Splice.lessons (lessonById, LESSONS, STARS_PER_LESSON)
   *   achievements  Splice.achievements (cloneStats, newStats)
   *   getPart       parts.getPart
   *   applyLesson   (id) points the game at a lesson, so unlocked() is right after it
   *   unlocked      () the Set of part ids the current lesson allows
   *   lessonPassed  (id) whether every objective of a lesson is met
   *   inSandbox     () whether the restored lesson is the sandbox
   */
  function restore(data, state, ctx) {
    const lessons = ctx.lessons;
    /*
     * Restore the lesson first, so unlocked() is right before the saved construct is
     * filtered against it below. A save from before lessons were tracked, or one
     * naming an unbuilt lesson, falls back to the first lesson.
     */
    if (typeof data.lessonId === 'number' && lessons.lessonById(data.lessonId)) {
      ctx.applyLesson(data.lessonId);
    }

    if (typeof data.xp === 'number' && isFinite(data.xp) && data.xp >= 0) {
      state.xp = Math.floor(data.xp);
    }
    if (data.naming === 'lab' || data.naming === 'plain') state.naming = data.naming;
    copyTrue(data.objectives, state.objectivesMet);
    copyTrue(data.badges, state.badges);
    /*
     * The achievement counters arrived with payload 4. An older save simply starts
     * them at nothing, which costs a player only the counting achievements, and a
     * payload too mangled to read is treated the same way rather than being fatal.
     */
    if (data.stats && typeof data.stats === 'object') {
      try {
        state.stats = ctx.achievements.cloneStats(data.stats);
      } catch (e) {
        state.stats = ctx.achievements.newStats();
      }
    }
    if (typeof data.failedRuns === 'number' && data.failedRuns >= 0) {
      state.failedRuns = Math.floor(data.failedRuns);
    }
    /*
     * Stars arrived with payload 3. A payload 2 save has no grades, so every lesson it
     * records as passed is credited with its first star: the pass it genuinely earned,
     * and nothing it cannot be shown to have earned.
     */
    if (data.stars && typeof data.stars === 'object') {
      for (const key of Object.keys(data.stars)) {
        const n = Math.floor(data.stars[key]);
        if (isFinite(n) && n > 0) {
          state.stars[key] = Math.min(lessons.STARS_PER_LESSON, n);
        }
      }
    } else {
      for (const lesson of lessons.LESSONS) {
        if (ctx.lessonPassed(lesson.id)) state.stars[lesson.id] = 1;
      }
    }
    if (Array.isArray(data.runs)) {
      state.runs = data.runs.filter(function (run) {
        return run && Array.isArray(run.construct) && run.final && typeof run.final === 'object' &&
          run.chemicals && typeof run.chemicals === 'object';
      }).slice(-RUNS_KEPT);
    }
    copyTrue(data.seenPages, state.seenPages);
    if (Array.isArray(data.construct)) {
      const unlocked = ctx.unlocked();
      state.construct = data.construct.filter(function (id) {
        return typeof id === 'string' && ctx.getPart(id) && unlocked.has(id);
      });
    }
    /* The sandbox construct is held apart, and is only filtered against the parts
       that exist, because the sandbox grants every one of them. */
    if (Array.isArray(data.sandbox)) {
      state.sandboxConstruct = data.sandbox.filter(function (id) {
        return typeof id === 'string' && !!ctx.getPart(id);
      });
    }
    if (data.screen === 'build' || data.screen === 'map') state.screen = data.screen;
    if (ctx.inSandbox()) {
      /* A save made in the sandbox reopens there, with the right construct in hand. */
      state.campaignConstruct = state.construct.slice();
      state.construct = state.sandboxConstruct.slice();
    }
  }

  /* The payload for `state`. `where` says whether the bench holds the sandbox or a custom level. */
  function snapshot(state, where) {
    const away = where.sandbox || where.custom;
    return {
      v: VERSION,
      lessonId: state.lessonId,
      xp: state.xp,
      naming: state.naming,
      objectives: state.objectivesMet,
      stars: state.stars,
      badges: state.badges,
      stats: state.stats,
      failedRuns: state.failedRuns,
      runs: state.runs,
      construct: away ? (state.campaignConstruct || []) : state.construct,
      sandbox: where.sandbox ? state.construct : state.sandboxConstruct,
      screen: state.screen,
      seenPages: state.seenPages,
    };
  }

  /* Read the save from storage into `state`. A missing or broken store changes nothing. */
  function load(storage, state, ctx) {
    let raw = null;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch (e) {
      return false; /* storage unavailable: carry on with the defaults */
    }
    const data = parse(raw);
    if (!data) return false;
    restore(data, state, ctx);
    return true;
  }

  function store(storage, state, where) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(snapshot(state, where)));
    } catch (e) {
      /* Nothing to do. Progress simply will not survive a reload. */
    }
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    RUNS_KEPT: RUNS_KEPT,
    parse: parse,
    restore: restore,
    snapshot: snapshot,
    load: load,
    store: store,
  };
});
