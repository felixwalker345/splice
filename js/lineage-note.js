/*
 * Splice: one line about how long this construct will last.
 *
 * The bench answers "does it work". This answers "will it still work in a month", and
 * it only speaks up when the answer is no. A construct with two of the same part in it,
 * or one expensive enough that a cell which breaks it outgrows a cell which keeps it,
 * gets one line saying so and what to do; everything quieter is left alone, because a
 * warning that appears every run is not a warning.
 *
 * Held back until the player has a lab's worth of stars, so lesson one is never told
 * its glow will be gone by Friday. The sums are in js/lineage.js; this file is the
 * hook, and it hangs off the seam on Splice.app so app.js keeps shrinking (rule 15).
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const lineage = ns && ns.lineage;
  if (!app || !lineage || typeof app.on !== 'function') return;

  /* About a chapter and a half in: by now a construct is something you keep. */
  const FROM_STARS = 18;

  function starsHeld() {
    if (typeof app.stars !== 'function') return 0;
    const stars = app.stars() || {};
    let total = 0;
    for (const key of Object.keys(stars)) total += Number(stars[key]) || 0;
    return total;
  }

  /* Whether the player's own strain still has any jumping genes in it to jump. */
  function isFree() {
    const genome = ns.genome;
    if (!genome || typeof genome.isCut !== 'function') return false;
    let raw = null;
    try {
      const store = globalThis.localStorage;
      raw = store ? JSON.parse(store.getItem(genome.KEY) || 'null') : null;
    } catch (e) { return false; }
    const record = genome.sanitise(raw);
    if (!record.divided) return false;
    const best = record.best;
    const cut = best && Array.isArray(best.cut) ? best.cut : record.cut;
    return Array.isArray(cut) && cut.indexOf('mobile') >= 0;
  }

  app.on('run', function (e) {
    const result = e && e.result;
    if (!result || result.tube) return null;
    if (starsHeld() < FROM_STARS) return null;
    const bench = typeof app.bench === 'function' ? app.bench() : null;
    const ids = bench && Array.isArray(bench.construct) ? bench.construct : null;
    if (!ids || ids.length < 2) return null;

    /*
     * An overnight culture is grown with the antibiotic in it, as it would be: so the
     * ring staying put is taken for granted here, and only the circuit itself is at
     * risk. Drop the drug at the passage bench and that stops being true.
     */
    const survey = lineage.survey(ids, { antibiotic: true, isFree: isFree() });
    if (survey.halfLife === null) return null;
    const days = Math.round(survey.halfLife / lineage.GENS_PER_DAY);
    if (days >= 20) return null;

    const repeat = survey.repeats[0];
    const text = repeat
      ? 'Two copies of ' + repeat.name + ' in one construct. They recombine, and everything ' +
        'between them is deleted: half this flask would have stopped doing the job by day ' +
        days + '. Build the second one out of a different part.'
      : 'It costs the cell enough that a cell which breaks it grows faster than one which ' +
        'keeps it, so by day ' + days + ' half the flask has broken it. A quieter volume ' +
        'block, or fewer copies of the ring.';

    return [{
      kind: 'warning',
      mark: '~',
      code: 'lineage',
      text: survey.grade + '. ' + text,
    }];
  });
})();
