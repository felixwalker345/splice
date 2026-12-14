/*
 * Splice: switching the cell's budget on for the levels that are about it.
 *
 * From chapter nine the cell stops being a bench with an unlimited supply on it. The
 * model knows how to do that already (engine `options.budget`, see js/physiology.js):
 * the ribosomes and the circuit share one pot, so a heavy circuit grows slowly and a
 * hungry cell makes everything slowly. What was missing is the one line that says
 * which runs it applies to, and this is that line.
 *
 * It hangs off the sim-options seam on Splice.app, so app.js is untouched (rule 15).
 * A level asks for it with `budget: true` in js/lessons.js and nothing else: the
 * flask's own food curve rides on the level's events, the way chapter six's lamp does.
 */
(function () {
  'use strict';

  const app = globalThis.Splice && globalThis.Splice.app;
  if (!app || typeof app.setSimOptions !== 'function') return;

  app.setSimOptions(function (ctx) {
    const level = ctx && ctx.level;
    if (!level || level.budget !== true) return null;
    return { budget: true };
  });
})();
