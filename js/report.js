/*
 * Splice: what a run that did not pass came up short on.
 *
 * After a run that misses, the run report names each goal still not met and the
 * reading this run gave for it, in the numbers the objectives panel already shows:
 * "Not yet: green glow above 300 AU. This run: 182 AU." It reports what happened
 * and nothing more. It does not guess at why, or say what to change.
 *
 * Pure, so the tests can check it: it is handed the level's objectives, the run's
 * context, and which goals were met on earlier runs.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.report = api;
  }
})(function () {
  'use strict';

  function lower(text) {
    return text ? text.charAt(0).toLowerCase() + text.slice(1) : text;
  }

  /*
   * One line for each objective not met now and never met before. `shown(o)` can
   * leave out a goal the player cannot see yet, such as a boss stage still to come.
   */
  function missedLines(objectives, ctx, metBefore, shown) {
    const out = [];
    for (const o of objectives || []) {
      if (shown && !shown(o)) continue;
      if (metBefore && metBefore(o)) continue;
      let met = false;
      try { met = !!o.check(ctx); } catch (e) { met = false; }
      if (met) continue;
      let reading = null;
      try { reading = o.progress ? o.progress(ctx) : null; } catch (e) { reading = null; }
      const text = String(o.text || '').replace(/\.\s*$/, '');
      out.push({
        kind: 'warning',
        mark: '○',
        text: 'Not yet: ' + lower(text) + '.' + (reading !== null && reading !== '' ? ' This run: ' + reading + '.' : ''),
      });
    }
    return out;
  }

  return { missedLines: missedLines };
});
