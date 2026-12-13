/*
 * Splice: the bench-off, on the card table in the common room. The rules are in
 * js/contest.js; this draws the ladder, hands an event to the bench as a custom level,
 * and keeps your best score. Nothing is sent anywhere: the board is this machine's.
 *
 * It reaches app.js only through the hook seam, as the case files and the problem
 * board do.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const contest = S.contest;
  const app = S.app;
  if (!doc || !contest || !app) return;

  const KEY = 'splice.contest.v1';
  let record = contest.sanitise(null);
  const el = Object.create(null);

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(KEY);
      record = contest.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = contest.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(record));
    } catch (e) { /* a blocked store is not worth a crash */ }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* -------------------------------------------------------------- the table */

  function table(event) {
    const rows = contest.ladder(event, record.best[event.id] || null);
    const out = node('table', 'bench-off-table');
    for (const row of rows) {
      const tr = node('tr', row.you ? 'is-you' : null);
      tr.appendChild(node('th', null, row.place + '.'));
      tr.appendChild(node('td', null, row.name));
      tr.appendChild(node('td', 'bench-off-score', contest.pretty(row.score) + ' ' + event.unit));
      out.appendChild(tr);
    }
    return out;
  }

  function card(event) {
    const mine = record.best[event.id];
    const item = node('li', 'bench-off-card' + (mine ? ' is-entered' : ''));
    item.appendChild(node('h4', null, event.title));
    item.appendChild(node('p', 'hint-line', event.rule));
    item.appendChild(table(event));
    const enter = node('button', 'btn', mine ? 'Have another go' : 'Enter');
    enter.type = 'button';
    enter.addEventListener('click', function () {
      close();
      /* The walkable lab sits over the bench, so step out of the room first. */
      if (S.worldView && S.worldView.leave) S.worldView.leave();
      if (S.actions) S.actions.run('to-bench');
      app.enterCustom(contest.levelFor(event));
    });
    item.appendChild(enter);
    return item;
  }

  function render() {
    const host = el.body;
    if (!host) return;
    host.textContent = '';
    const open = contest.openEvents(passed());
    if (!open.length) {
      host.appendChild(node('p', 'hint-line', 'The table is empty. Pass a few levels and they will put something up.'));
      return;
    }
    const list = node('ul', 'bench-off-list');
    for (const event of open) list.appendChild(card(event));
    host.appendChild(list);
    host.appendChild(node('p', 'hint-line', 'Scores stay on this machine. Nothing is sent anywhere.'));
  }

  /* --------------------------------------------------------------- the run */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.contest) return null;
    const event = contest.eventById(level.contest);
    if (!event) return null;

    const score = contest.scoreFrom(event, payload.ctx);
    if (!(score > 0)) return null;
    const posted = contest.post(record, event.id, score, payload.construct);
    const lines = [];
    if (posted.kept) {
      record = posted.record;
      save();
      app.note('bench-off-entered', Object.keys(record.best).length);
      const mark = contest.markToBeat(event);
      const place = contest.ladder(event, record.best[event.id]).find(function (r) { return r.you; });
      lines.push({
        kind: 'good', mark: '★', lead: true,
        text: 'Posted: ' + contest.pretty(score) + ' ' + event.unit + ', ' +
          (score > mark ? 'top of the table.' : place ? place.place + (place.place === 2 ? 'nd' : place.place === 3 ? 'rd' : 'th') + ' on the table.' : 'on the table.'),
      });
      if (score > mark && S.audio && S.audio.cue) S.audio.cue('victory');
    } else {
      lines.push({
        kind: 'plain', mark: '·',
        text: contest.pretty(score) + ' ' + event.unit + '. Your best stands at ' +
          contest.pretty(posted.was.score) + '.',
      });
    }
    return lines;
  }

  /* --------------------------------------------------------------- wiring */

  function open() {
    if (!el.dialog) return;
    load();
    render();
    if (el.dialog.open) return;
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }

  function close() {
    if (el.dialog && el.dialog.open && typeof el.dialog.close === 'function') el.dialog.close();
  }

  function init() {
    el.dialog = doc.getElementById('bench-off-dialog');
    el.body = doc.getElementById('bench-off-body');
    if (!el.dialog) return;
    load();
    if (S.actions) S.actions.register('contest-open', open);
    for (const btn of el.dialog.querySelectorAll('[data-close]')) btn.addEventListener('click', close);
    app.on('run', onRun);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.contestUI = { open: open, render: render, onRun: onRun, recordOf: function () { return record; } };
})();
