/*
 * Splice: the tube. Run the same build with no cell around it.
 *
 * Break the cells open, keep the polymerases and the ribosomes, and the DNA is read in
 * a tube instead: cell-free expression, which is how a great deal of this work is
 * prototyped before anything goes into anything alive (Noireaux and Libchaber, PNAS
 * 2004; Garamella et al., ACS Synth. Biol. 2016).
 *
 * Two things change, and they pull against each other. Nothing divides, so nothing is
 * watered down and protein piles up rather than settling. Nothing feeds itself either,
 * so the reaction runs down: reading stops at about two hours, making a little after
 * it, and what the tube has not done by then it never does. The equations are in
 * js/engine.js (options.tube); this is the switch and what it says afterwards.
 *
 * It adds its own switch beside Run and reaches app.js only through the hook seam.
 */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  let inTube = false;
  let els = null;

  function ns() { return globalThis.Splice || {}; }

  function render() {
    /* The page says where it is running, so the scope can fade the cell away. */
    document.documentElement.classList.toggle('in-tube', inTube);
    if (!els) return;
    els.dish.setAttribute('aria-pressed', inTube ? 'false' : 'true');
    els.dish.classList.toggle('is-on', !inTube);
    els.tube.setAttribute('aria-pressed', inTube ? 'true' : 'false');
    els.tube.classList.toggle('is-on', inTube);
  }

  function button(id, text, title) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'btn btn-quiet where-btn';
    b.textContent = text;
    b.title = title;
    return b;
  }

  function mount() {
    const controls = document.querySelector('.controls');
    if (!controls || document.getElementById('where-tube')) return;
    const group = document.createElement('div');
    group.className = 'where-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'Where to run it');
    const dish = button('where-dish', 'In a cell', 'Run it in living cells, as usual');
    const tube = button('where-tube', 'In a tube', 'Run it cell-free: nothing divides, and the fuel runs out');
    group.append(dish, tube);
    controls.appendChild(group);
    els = { dish: dish, tube: tube };
    dish.addEventListener('click', function () { inTube = false; render(); });
    tube.addEventListener('click', function () { inTube = true; render(); });
    render();
  }

  /* What a run in the tube is worth saying afterwards, in the run's own messages. */
  function lines(result) {
    const out = [{
      kind: 'good',
      mark: '~',
      code: 'tube',
      text:
        'No cells here, so nothing divides and nothing is watered down: protein piles ' +
        'up instead of settling, and only a tag takes it away again. Nothing feeds ' +
        'itself either. Reading falls away at about two hours and making not long ' +
        'after, so whatever the tube has not done by then it never does.',
    }];
    const series = (result && result.series) || {};
    const spent = Object.keys(series).some(function (name) {
      const line = series[name];
      const peak = line.reduce(function (a, b) { return b > a ? b : a; }, 0);
      return peak > 20 && line[line.length - 1] < peak * 0.5;
    });
    if (spent) {
      out.push({
        kind: 'warning',
        mark: '!',
        code: 'tube-spent',
        text: 'Something that was here is gone by the end. A tagged protein is replaced ' +
          'as fast as it is lost in a cell, and not replaced at all in a spent tube.',
      });
    }
    return out;
  }

  function hook() {
    const app = ns().app;
    if (!app || !app.setSimOptions) return;
    app.setSimOptions(function () { return inTube ? { tube: true } : null; });
    app.on('run', function (event) {
      const result = event && event.result;
      return result && result.tube ? lines(result) : null;
    });
    app.on('level', function () { inTube = false; render(); });
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.tube = {
    inTube: function () { return inTube; },
    set: function (on) { inTube = !!on; render(); },
  };

  hook();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
