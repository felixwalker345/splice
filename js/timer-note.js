/*
 * Splice: the dish was not left alone.
 *
 * Some briefs hold the world to a schedule the player cannot touch: a lamp on a timer,
 * a cold room the dish is moved into part way through. The dials on the bench show
 * where the dish starts, not what the level does to it, so without a line after the run
 * the circuit looks as though it answered nothing.
 *
 * One line per scheduled condition, naming the condition, the value and the window.
 * It hangs off the hook seam on Splice.app and touches nothing else (rule 15).
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  if (!app || typeof app.on !== 'function') return;

  const ENVIRONMENT = ns.parts.ENVIRONMENT;

  /* The reading as the dial would say it: "bright", "a cold room", "the usual warmth". */
  function said(spec, value) {
    const word = (spec.words || []).find(function (w) { return value < w.at; });
    const number = value + (spec.unit ? ' ' + spec.unit : '');
    return word ? number + ', ' + word.text : number;
  }

  function nameOf(spec) {
    return app.naming && app.naming() === 'lab' ? spec.lab : spec.plain;
  }

  /* "from minute 0 to 10" / "from minute 120 to the end of the run". */
  function window(ev, tEnd) {
    const from = Math.round(ev.from || 0);
    const to = ev.to === undefined || ev.to >= tEnd ? null : Math.round(ev.to);
    return to === null
      ? 'from minute ' + from + ' to the end of the run'
      : 'from minute ' + from + ' to minute ' + to;
  }

  app.on('run', function (e) {
    const level = e && e.level;
    const result = e && e.result;
    if (!level || !result || !Array.isArray(level.events)) return null;
    const lines = [];
    for (const ev of level.events) {
      if (!ev || !ev.set) continue;
      for (const id of Object.keys(ev.set)) {
        const spec = ENVIRONMENT[id];
        if (!spec) continue;
        lines.push({
          kind: 'warning',
          mark: '~',
          code: 'timer',
          text:
            spec.name + ' was held at ' + ev.set[id] + ' ' + spec.unit + ' ' +
            window(ev, result.tEnd) + ', whatever the dial says. That is the level’s ' +
            'doing, not yours.',
        });
      }
    }
    return lines.length ? lines : null;
  });
})();
