/*
 * Splice: the readings strip on the bench.
 *
 * After every run, one short line under the report says what the circuit measured,
 * and "Why?" opens the whole characterisation: strength, response time, background,
 * on/off ratio, reliability across cells and resource use. The numbers come from
 * js/measures.js, which is pure; the extra runs behind two of them happen here.
 *
 * Touches no app.js state: it listens for 'splice:run', reads Splice.app for the level
 * and puts its own element after the run report.
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  if (!doc) return;

  const SPREAD = Object.freeze({ count: 8, noise: 0.15, seed: 7 });

  let strip = null;
  let runId = 0;

  function ns() {
    return globalThis.Splice || {};
  }

  /* The reporter the player is watching: the first one their construct makes. */
  function reporterIn(construct, result) {
    const parts = ns().parts;
    if (!parts || !result || !result.final) return null;
    for (const id of construct) {
      const part = parts.getPart(id);
      if (part && part.reporter && typeof result.final[part.protein] === 'number') {
        return part.protein;
      }
    }
    return null;
  }

  /* Is anything switching this run: something poured in, or a dish moved off its default. */
  function touched(chemicals, environment) {
    const parts = ns().parts;
    for (const key of Object.keys(chemicals || {})) {
      if (chemicals[key] > 0) return true;
    }
    const base = (parts && parts.DEFAULT_ENVIRONMENT) || {};
    for (const key of Object.keys(environment || {})) {
      if (base[key] !== undefined && environment[key] !== base[key]) return true;
    }
    return false;
  }

  /*
   * Under the counter over the cell, which is where the player is already reading
   * numbers off this run. The run report beside the Run button is a narrow column and
   * a line of readings turns into a ladder of single words in it.
   */
  function place() {
    if (strip && strip.isConnected) return strip;
    const head = doc.querySelector('#cell-panel .cell-head');
    if (!head || !head.parentNode) return null;
    strip = doc.createElement('div');
    strip.className = 'readings';
    strip.id = 'readings';
    strip.hidden = true;
    head.parentNode.insertBefore(strip, head.nextSibling);
    return strip;
  }

  function draw(card) {
    const host = place();
    if (!host) return;
    host.textContent = '';
    if (!card) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    const label = doc.createElement('span');
    label.className = 'readings-label';
    label.textContent = 'Readings';
    const line = doc.createElement('span');
    line.className = 'readings-line';
    line.textContent = card.line;
    host.append(label, line);
    const why = ns().why;
    if (why && card.rows.length) {
      const full = card.rows.map(function (row) {
        return row.label + ': ' + row.value + '. ' + row.detail;
      }).join('\n\n');
      host.appendChild(why.button(full));
    }
  }

  /*
   * The two measures that need another run: background, which is the same construct with
   * nothing added, and reliability, which is the same construct in a flask of cells.
   * Both are put off a tick so the cell starts filling without waiting for them.
   */
  function deepen(detail, name, shown, mine) {
    const engine = ns().engine;
    const measures = ns().measures;
    const app = ns().app;
    if (!engine || !measures) return;
    const lesson = (app && app.level && app.level()) || {};
    const options = {
      chemicals: Object.assign({}, detail.chemicals),
      environment: Object.assign({}, detail.environment),
    };
    if (typeof lesson.tEnd === 'number') options.tEnd = lesson.tEnd;

    globalThis.setTimeout(function () {
      if (mine !== runId) return;
      let off = null;
      /*
       * A level that washes the dish part way through scripts its own chemicals, so
       * "with nothing added" is not a question that run can answer. Leave it out there.
       */
      if (!Array.isArray(lesson.events) && touched(detail.chemicals, detail.environment)) {
        off = engine.simulate(detail.construct, { tEnd: options.tEnd });
      }
      let spread = detail.result.spread || null;
      if (!spread) {
        try {
          spread = engine.spread(detail.construct, options, SPREAD);
        } catch (e) {
          spread = null;
        }
      }
      if (mine !== runId) return;
      draw(measures.card({
        result: detail.result, name: name, off: off, spread: spread,
        onAbove: ns().parts.CONSTANTS.onAbove,
      }));
    }, 0);
    draw(shown);
  }

  doc.addEventListener('splice:run', function (event) {
    const detail = event.detail || {};
    const measures = ns().measures;
    runId += 1;
    const mine = runId;
    if (!measures || !detail.result) {
      draw(null);
      return;
    }
    const name = reporterIn(detail.construct || [], detail.result);
    if (!name) {
      draw(null);
      return;
    }
    /* Strength and response time are already in the run; the rest takes another run. */
    const first = measures.card({ result: detail.result, name: name, off: null, spread: null });
    deepen(detail, name, first, mine);
  });

  /* A new level, or leaving the bench, clears the last run's readings. */
  function clear() {
    runId += 1;
    draw(null);
  }
  if (ns().app && ns().app.on) ns().app.on('level', clear);
  else {
    doc.addEventListener('DOMContentLoaded', function () {
      if (ns().app && ns().app.on) ns().app.on('level', clear);
    });
  }
})();
