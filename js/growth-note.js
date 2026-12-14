/*
 * Splice: what the temperature did to the cells.
 *
 * Protein with no spoiling tag on it is not destroyed; it is thinned out, because the
 * cells divide and each daughter gets half. So how warm the dish is changes every
 * number on the bench, and a player who does not know that reads a cold-room run as
 * a broken circuit. One line after the run, only when the dish is not at 37.
 *
 * It hangs off the hook seam on Splice.app and touches nothing else, so app.js keeps
 * shrinking (rule 15).
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  if (!app || typeof app.on !== 'function') return;

  app.on('run', function (e) {
    const result = e && e.result;
    if (!result || typeof result.growth !== 'number') return null;
    /* A tube has no cells to divide, and js/tube-ui.js says what that means there. */
    if (result.tube) return null;
    if (Math.abs(result.growth - 1) < 0.05) return null;
    const degrees = Math.round((result.environment || {}).temperature);
    const speed = Math.round(result.growth * 100);
    const slower = result.growth < 1;
    return [{
      kind: 'warning',
      mark: '~',
      code: 'growth',
      text:
        'At ' + degrees + '°C the cells divide at ' + speed + '% of their usual speed. ' +
        'Protein with no tag on it is only lost by being shared out between daughter ' +
        'cells, so here it ' +
        (slower
          ? 'piles up higher than it would at 37, and takes longer to get there.'
          : 'is shared out faster, so it settles lower, and settles sooner.'),
    }];
  });
})();
