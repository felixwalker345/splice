/*
 * The other strain in the flask.
 *
 * A co-culture level (lessons.js `partner`) grows a second strain beside yours and
 * scores what the two do together, but the bench showed one strip and one cell, so
 * the neighbour was a sentence in the run report and nothing else. This draws it:
 * their DNA, read-only, under yours, and after a run what they made and what crossed
 * the flask between you.
 *
 * It reads the game through what the bench already publishes (Splice.app.bench, the
 * 'splice:run' event, Splice.app.on('level')), so app.js is untouched.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});

  let panel = null;
  let last = null;   /* the newest run on a co-culture level */

  function lesson() {
    const app = S.app;
    const lessons = S.lessons;
    if (!app || !lessons || !app.bench) return null;
    const id = app.bench().lessonId;
    const found = lessons.lessonById(id);
    return found && Array.isArray(found.partner) && found.partner.length ? found : null;
  }

  function make(tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mount() {
    if (panel && panel.isConnected) return panel;
    const wrap = doc.querySelector('.strip-wrap');
    if (!wrap || !wrap.parentNode) return null;
    panel = make('div', 'neighbour');
    panel.id = 'neighbour';
    panel.hidden = true;
    wrap.parentNode.insertBefore(panel, wrap.nextSibling);
    return panel;
  }

  /* Their construct, as small read-only chips in the colours of their roles. */
  function chips(ids) {
    const row = make('div', 'neighbour-strip');
    const getPart = S.parts.getPart;
    /* Plain words or lab words, whichever the header is set to. */
    const labWords = (doc.getElementById('naming-lab') || {}).classList &&
      doc.getElementById('naming-lab').classList.contains('is-on');
    for (const id of ids) {
      const part = getPart(id);
      if (!part) continue;
      const name = labWords ? part.lab : part.plain;
      const chip = make('span', 'neighbour-block part-' + part.type, name);
      chip.title = part.desc;
      row.appendChild(chip);
    }
    return row;
  }

  /* What their cell ended up holding, biggest first, in a short line. */
  function theirReading(flask) {
    const cell = flask && flask.cells && flask.cells[1];
    if (!cell || !cell.final) return null;
    const named = Object.keys(cell.final)
      .map(function (name) { return { name: name, level: cell.final[name] }; })
      .filter(function (p) { return p.level >= 1; })
      .sort(function (a, b) { return b.level - a.level; })
      .slice(0, 3);
    if (!named.length) return null;
    return named.map(function (p) { return p.name + ' ' + Math.round(p.level) + ' AU'; }).join(', ');
  }

  /* The signals in the shared broth: the only thing that crosses between strains. */
  function crossing(flask) {
    const signals = flask && flask.signals;
    if (!signals) return null;
    const live = Object.keys(signals)
      .filter(function (id) { return signals[id] >= 0.01; })
      .map(function (id) { return id + ' ' + signals[id].toFixed(2); });
    return live.length ? live.join(', ') : null;
  }

  function render() {
    const host = mount();
    if (!host) return;
    const level = lesson();
    const bench = doc.getElementById('columns');
    host.hidden = !level || !bench || bench.hidden;
    if (host.hidden) return;
    host.textContent = '';

    const head = make('h3', 'neighbour-head',
      'In the flask with you: ' + (level.partnerName || 'the other strain'));
    host.appendChild(head);
    host.appendChild(chips(level.partner));

    const note = make('p', 'neighbour-note', 'Theirs, not yours to edit. Only signals cross.');
    host.appendChild(note);

    const flask = last && last.flask;
    if (!flask) return;
    const read = theirReading(flask);
    if (read) host.appendChild(make('p', 'neighbour-read', 'They made ' + read + '.'));
    const across = crossing(flask);
    if (across) host.appendChild(make('p', 'neighbour-read', 'In the broth: ' + across + '.'));
  }

  function start() {
    if (!S.app || !S.app.on) return;
    render();
    S.app.on('level', function () { last = null; render(); });
    doc.addEventListener('splice:run', function (e) {
      last = e.detail && e.detail.result ? e.detail.result : null;
      render();
    });
    const bench = doc.getElementById('columns');
    if (bench && globalThis.MutationObserver) {
      new globalThis.MutationObserver(render).observe(bench, { attributeFilter: ['hidden'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  S.flaskUI = { render: render };
})();
