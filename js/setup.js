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
    /* A custom level, such as a case file, carries its own objectives. */
    const level = ns.app && ns.app.level ? ns.app.level() : null;
    if (level && level.custom) return level;
    const bench = ns.app && ns.app.bench ? ns.app.bench() : null;
    return bench && ns.lessons ? ns.lessons.lessonById(bench.lessonId) : null;
  }

  /* Named chemicals on or off, the rest off; named conditions into range, the rest usual. */
  function apply(setup) {
    const chems = Array.from(document.querySelectorAll('#chemicals .chem[data-chem]')).map(function (b) { return b.dataset.chem; });
    for (const id of chems) {
      const want = setup.chemicals[id];
      /* A dose given as a number goes in on the slider; on and off are a click. */
      if (typeof want === 'number') {
        const slider = document.getElementById('slider-' + id);
        if (slider) {
          const fold = slider.closest('details');
          if (fold) fold.open = true;   // the dose slider lives in Fine control: show it
          slider.value = String(want);
          slider.dispatchEvent(new Event('input', { bubbles: true }));
          continue;
        }
      }
      const button = document.querySelector('#chemicals .chem[data-chem="' + id + '"]');
      const on = button && button.getAttribute('aria-pressed') === 'true';
      if (button && on !== (want === 'on')) button.click();   // the rack redraws itself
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

  /*
   * One button, not one per goal. A level with three conditioned goals used to show
   * three "Set up" buttons at once, which crowds the brief and offers three answers
   * to a question with an order to it. The button goes on the first goal still to be
   * met, so the brief asks for one thing at a time.
   */
  function decorate() {
    const lesson = lessonNow();
    if (!lesson) return;
    const rows = Array.from(document.querySelectorAll('#objectives li[data-objective]'));
    const next = rows.find(function (li) {
      const objective = lesson.objectives.find(function (o) { return o.id === li.dataset.objective; });
      return objective && objective.setup && !li.classList.contains('is-met');
    });
    for (const li of rows) {
      const already = li.querySelector('.obj-setup');
      if (li !== next) { if (already) already.remove(); continue; }
      if (already) continue;
      const objective = lesson.objectives.find(function (o) { return o.id === li.dataset.objective; });
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'obj-setup';
      button.textContent = 'Set up';
      button.title = 'Set the rack and the dish for this goal, then press Run';
      button.addEventListener('click', function () { apply(objective.setup); });
      li.appendChild(button);
    }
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
