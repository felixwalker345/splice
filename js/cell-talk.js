/*
 * The cell talks back (step three of the calm bench: visible science).
 *
 * After a run, every part in the cutaway can be asked what it is doing: click
 * it and a one-line bubble answers from the run itself. Starters pulse, faster
 * when they read faster. If the run missed its goal, a marker points at the
 * first part in the chain that is not doing its job.
 *
 * The talking (lineFor, firstBreak) is pure so the tests can check it; the
 * page half only runs when there is a document.
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const words = ns.words || (typeof require === 'function' ? require('./words.js') : null);

  function round(n) { return Math.round(n); }

  /* Which reading stretch a block sits in, from the engine's own units. */
  function unitOf(index, result) {
    const units = (result && result.units) || [];
    let found = -1;
    units.forEach(function (unit, u) {
      if (unit.promoterIndex != null && unit.promoterIndex <= index) found = u;
    });
    return found;
  }

  function problemAt(index, validation, list) {
    const items = (validation && validation[list]) || [];
    return items.find(function (item) { return (item.indices || []).indexOf(index) >= 0; }) || null;
  }

  function shortOf(item) {
    return words ? words.shorten(item.message || item.text || '', item.code).line : item.message;
  }

  function speed(activity) {
    if (activity >= 0.6) return 'Reading fast.';
    if (activity >= 0.25) return 'Reading steadily.';
    if (activity >= 0.05) return 'Reading slowly.';
    return 'Shut: something sits on it.';
  }

  /* One short line on what block `index` is doing in this run. */
  function lineFor(index, run) {
    const part = run.getPart(run.construct[index]);
    if (!part) return '';
    const error = problemAt(index, run.validation, 'errors');
    if (error) return shortOf(error);
    const result = run.result;
    const u = unitOf(index, result);
    const activity = u >= 0 && result.unitActivity ? result.unitActivity[u] || 0 : 0;
    if (part.type === 'promoter') {
      return result.unitActivity ? speed(activity) : 'Ready, but the chain breaks further on.';
    }
    if (part.type === 'terminator') {
      return problemAt(index, run.validation, 'warnings') ? 'Leaky: some reading slips past.' : 'Stops the reading here.';
    }
    if (part.type === 'rbs') return u < 0 || activity < 0.05 ? 'Waiting: nothing reads this far.' : 'Ribosomes land here.';
    if (part.type === 'cds') {
      const gene = (result.genes || []).find(function (g) { return g.cdsIndex === index; });
      const made = gene && result.final ? result.final[gene.protein] || 0 : 0;
      if (made < 1) return 'Not made: nothing reads this far.';
      return 'Making ' + part.plain + ': ' + round(made) + ' AU.';
    }
    const warning = problemAt(index, run.validation, 'warnings');
    return warning ? shortOf(warning) : words ? words.headline(part.desc || '') : '';
  }

  /*
   * The first part that is not doing its job: the first error, else the first
   * starter that barely reads, else the first warning with a place.
   */
  function firstBreak(run) {
    const v = run.validation || {};
    for (const item of v.errors || []) {
      if (item.indices && item.indices.length) return { index: item.indices[0], line: shortOf(item) };
    }
    /* A silent starter is only the break when every starter is silent: on a sensor
       level one of them is meant to be shut. */
    const units = (run.result && run.result.units) || [];
    const activity = (run.result && run.result.unitActivity) || [];
    if (units.length && units.every(function (unit, u) { return !(activity[u] >= 0.05); })) {
      const first = units.find(function (unit) { return unit.promoterIndex != null; });
      if (first) return { index: first.promoterIndex, line: 'Start: barely reading. Does it need a signal?' };
    }
    for (const item of v.warnings || []) {
      if (item.indices && item.indices.length) return { index: item.indices[0], line: shortOf(item) };
    }
    return null;
  }

  const api = { lineFor: lineFor, firstBreak: firstBreak };
  ns.cellTalk = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---- the page half ---- */
  let run = null;
  let bubble = null;

  function cutaway() { return document.getElementById('cutaway'); }

  function closeBubble() { if (bubble) { bubble.remove(); bubble = null; } }

  /* The scene redraws often, so a glyph found a moment ago may be gone: look it up afresh. */
  /* A part can be asked on the strand (the bench) or on the plasmid ring in the cell;
     the strand is where the player is looking, so it answers first. */
  function partNode(index) {
    const block = document.querySelector('#strip .block[data-index="' + index + '"]');
    if (block && block.getBoundingClientRect().width > 0) return block;
    const svg = cutaway();
    return svg && svg.querySelector('g[data-index="' + index + '"]');
  }

  function sayAt(index, text, tries) {
    const g = partNode(index);
    const box = g && g.getBoundingClientRect();
    if (box && box.width > 0) { say(g, text); return; }
    if ((tries || 0) < 10) requestAnimationFrame(function () { sayAt(index, text, (tries || 0) + 1); });
  }

  function say(target, text) {
    closeBubble();
    bubble = document.createElement('div');
    bubble.className = 'term-pop cell-says';
    bubble.textContent = text;
    document.body.appendChild(bubble);
    const box = target.getBoundingClientRect();
    bubble.style.left = Math.max(8, box.left + box.width / 2 - bubble.offsetWidth / 2) + 'px';
    bubble.style.top = Math.max(8, box.top - bubble.offsetHeight - 10) + 'px';
  }

  function current() {
    const app = ns.app;
    const construct = app && app.bench ? app.bench().construct : null;
    if (!run || !construct || construct.join() !== run.construct.join()) return null;
    return run;
  }

  /* Pulse each starter at its speed and pin the marker; the scene redraws often. */
  function decorate() {
    const svg = cutaway();
    if (!svg) return;
    const live = current();
    svg.querySelectorAll('g[data-index]').forEach(function (g) {
      g.classList.add('cell-part');
      g.classList.remove('is-firing', 'is-broken');
      g.style.removeProperty('--pulse');
      if (!live) return;
      const index = Number(g.getAttribute('data-index'));
      const part = live.getPart(live.construct[index]);
      if (part && part.type === 'promoter') {
        const u = unitOf(index, live.result);
        const a = u >= 0 && live.result.unitActivity ? live.result.unitActivity[u] || 0 : 0;
        if (a >= 0.05) {
          g.classList.add('is-firing');
          g.style.setProperty('--pulse', (1.6 - a).toFixed(2) + 's');
        }
      }
      if (live.broken && live.broken.index === index) g.classList.add('is-broken');
    });
  }

  document.addEventListener('splice:run', function (event) {
    const d = event.detail || {};
    const getPart = ns.parts && ns.parts.getPart;
    if (!getPart) return;
    closeBubble(); /* last run's word is stale now */
    run = { construct: d.construct || [], result: d.result || {}, validation: d.validation || {}, getPart: getPart };
    run.broken = null;
    decorate();
    /*
     * After the run is scored (the goal list is redrawn in the same click) and the click
     * has finished bubbling, or the bubble would close at once. A passed level says
     * nothing here: the run report already has the line (rule 10, one voice at a time).
     */
    const here = run;
    setTimeout(function () {
      if (run !== here) return;
      const unmet = document.querySelector('#objectives li:not(.is-met)');
      run.broken = unmet ? firstBreak(run) : null;
      decorate();
      if (run.broken) sayAt(run.broken.index, run.broken.line);
    }, 0);
  });

  document.addEventListener('click', function (event) {
    const g = event.target.closest && event.target.closest('#cutaway g[data-index], #strip .block[data-index]');
    if (!g) { closeBubble(); return; }
    const live = current();
    const onStrand = g.classList.contains('block');
    /* On the strand a click also picks the piece up, so it only talks after a run. */
    if (onStrand && !live) { closeBubble(); return; }
    const index = Number(g.getAttribute('data-index'));
    const text = live ? lineFor(index, live) : 'Press Run, then ask me.';
    if (text) say(g, text);
  });

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && bubble) { closeBubble(); event.stopImmediatePropagation(); event.preventDefault(); }
  }, true);

  function watch() {
    const svg = cutaway();
    if (!svg) return;
    new MutationObserver(function () { decorate(); }).observe(svg, { childList: true });
    decorate();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
  else watch();
})();
