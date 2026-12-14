/*
 * Splice: reading the tape back, under the cell.
 *
 * When a build carries the Cas1-Cas2 writer, this block appears after a run: twelve
 * slots, filled in the order the cell filed them, laid out along the run's hours, and
 * one line saying what the tape says. The rules are in js/recorder.js; this only draws
 * them, and reaches app.js through the hook seam, as js/listen-ui.js does.
 */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  let els = null;

  function ns() { return globalThis.Splice || {}; }

  function node(tag, cls, text) {
    const out = document.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  function mount() {
    const replay = document.getElementById('replay');
    if (!replay || document.getElementById('tape')) return;
    const block = node('div', 'tape-block');
    block.id = 'tape';
    block.hidden = true;
    const head = node('p', 'tape-head', 'The tape');
    const row = node('div', 'tape-row');
    const line = node('p', 'tape-line');
    line.id = 'tape-line';
    line.setAttribute('aria-live', 'polite');
    block.append(head, row, line);
    /* After the sketchpad if that is there, otherwise straight after the replay. */
    const pad = document.getElementById('pad-block');
    const before = pad || replay;
    before.parentNode.insertBefore(block, before.nextSibling);
    els = { block: block, row: row, line: line };
  }

  function render(tape) {
    if (!els) return;
    if (!tape || !tape.slots) { els.block.hidden = true; return; }
    els.block.hidden = false;
    els.row.textContent = '';
    for (let i = 0; i < tape.slots; i++) {
      const at = tape.marks[i];
      const slot = node('span', 'tape-slot' + (at === undefined ? '' : ' is-filled'));
      if (at !== undefined) {
        const hour = Math.floor(at / ns().recorder.HOUR) + 1;
        slot.classList.add('hour-' + Math.min(6, hour));
        slot.title = 'Filed at minute ' + at;
        slot.textContent = String(hour);
      }
      els.row.appendChild(slot);
    }
    els.line.textContent = tape.line;
  }

  document.addEventListener('splice:run', function (event) {
    const recorder = ns().recorder;
    const detail = event.detail || {};
    if (!recorder || !detail.result) { render(null); return; }
    const construct = detail.construct || [];
    if (!recorder.writes(construct)) { render(null); return; }
    render(recorder.read(detail.result, construct));
  });

  function hookLevel() {
    const app = ns().app;
    if (app && app.on) app.on('level', function () { render(null); });
  }

  hookLevel();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
