/*
 * Splice: what your own strain gives you back.
 *
 * The design board (js/genome.js) is where you take genes out of the cell. This is the
 * other end of that: a cell that is no longer copying and reading hundreds of genes it
 * does not need has ribosomes and energy going spare, and they are yours. So the bench
 * runs in the smallest strain you have ever got to divide, and its limits move with it.
 *
 * engine.validate and engine.simulate take `headroom`, a multiplier on the burden
 * warning and on the ribosome ceiling, clamped by the engine to 1..1.5. One is the cell
 * you were given. At JCVI-syn3.0's 531 kb it is about 1.25.
 *
 * It lives in its own file because js/app.js only shrinks (rule 15), and it is a
 * separate thought from the board: the board is the puzzle, this is what winning it
 * does to the rest of the game.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.bench = api;
  }
})(function () {
  'use strict';

  /* How much room a genome of this size buys. Pure, so the test can hold it to syn3.0. */
  function headroomFor(kb, startKb) {
    const start = Number.isFinite(startKb) && startKb > 0 ? startKb : 1079;
    const size = Number.isFinite(kb) ? Math.max(0, kb) : start;
    const freed = Math.max(0, Math.min(1, (start - size) / start));
    return Math.round((1 + 0.5 * freed) * 1000) / 1000;
  }

  function readBest() {
    const S = globalThis.Splice || {};
    const genome = S.genome;
    if (!genome) return null;
    let raw = null;
    try {
      const store = globalThis.localStorage;
      raw = store ? JSON.parse(store.getItem(genome.KEY) || 'null') : null;
    } catch (e) { return null; }
    const record = genome.sanitise(raw);
    /* Only a strain that actually divided counts. A design on the board is not a cell. */
    return record.divided && record.best ? record.best : null;
  }

  /* The multiplier the bench is working to right now. */
  function value() {
    const best = readBest();
    const S = globalThis.Splice || {};
    const start = S.genome ? S.genome.START.kb : 1079;
    return best ? headroomFor(best.kb, start) : 1;
  }

  /* Options for engine.validate, with the naming the player has asked for. */
  function options(naming) {
    return { naming: naming, headroom: value() };
  }

  /* One line for the load meter's tooltip, when a trimmed strain is doing the work. */
  function strainNote() {
    const best = readBest();
    if (!best) return null;
    return 'Your strain: ' + best.kb + ' kb, so there is more room than usual.';
  }

  return {
    headroomFor: headroomFor,
    value: value,
    options: options,
    strainNote: strainNote,
  };
});
