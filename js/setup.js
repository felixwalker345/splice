/*
 * Splice: a "Set up" button on each goal that is judged in particular conditions.
 *
 * Levels like "IPTG alone: green above 300 AU" only count a run made with IPTG in and
 * nothing else, so the player had to work out the rack and the dish for each goal and
 * run once per goal, with nothing saying so. The button sets the rack and the dish to
 * that goal's conditions; the player still presses Run. Reads the goal's `setup` from
 * js/lessons.js and drives the rack and dish through their own controls, so the bench
 * keeps one way of changing them.
 */
(function (root) {
  'use strict';
  const ns = root.Splice = root.Splice || {};

  function lessonNow() {
    const bench = ns.app && ns.app.bench ? ns.app.bench() : null;
    return bench && ns.lessons ? ns.lessons.lessonById(bench.lessonId) : null;
  }

  /* Named chemicals on or off, the rest off; named conditions into range, the rest usual. */
  function apply(setup) {
    const chems = Array.from(document.querySelectorAll('#chemicals .chem[data-chem]')).map(function (b) { return b.dataset.chem; });
    for (const id of chems) {
      const button = document.querySelector('#chemicals .chem[data-chem="' + id + '"]');
      const on = button && button.getAttribute('aria-pressed') === 'true';
      if (button && on !== (setup.chemicals[id] === 'on')) button.click();   // the rack redraws itself
    }
    const usual = (ns.parts && ns.parts.DEFAULT_ENVIRONMENT) || {};
    document.querySelectorAll('#conditions input[type="range"][id^="condition-"]').forEach(function (range) {
      const key = range.id.slice('condition-'.length), want = setup.where[key];
      let v = typeof usual[key] === 'number' ? usual[key] : Number(range.value);
      if (want && typeof want.above === 'number') v = Math.max(v, want.above);
      if (want && typeof want.below === 'number') v = Math.min(v, want.below);
      range.value = String(v);
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const run = document.getElementById('run');
    if (run) { run.classList.remove('is-nudged'); void run.offsetWidth; run.classList.add('is-nudged'); }
  }

  function decorate() {
    const lesson = lessonNow();
    if (!lesson) return;
    document.querySelectorAll('#objectives li[data-objective]').forEach(function (li) {
      const objective = lesson.objectives.find(function (o) { return o.id === li.dataset.objective; });
      if (!objective || !objective.setup || li.classList.contains('is-met') || li.querySelector('.obj-setup')) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'obj-setup';
      button.textContent = 'Set up';
      button.title = 'Set the rack and the dish for this goal, then press Run';
      button.addEventListener('click', function () { apply(objective.setup); });
      li.appendChild(button);
    });
  }

  function watch() {
    const host = document.getElementById('objectives');
    if (!host) return;
    new MutationObserver(decorate).observe(host, { childList: true });
    decorate();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
    else watch();
  }
  ns.setup = { apply: apply };
})(typeof globalThis !== 'undefined' ? globalThis : this);
