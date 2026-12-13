/*
 * Splice: the case files, on the page. The rules live in js/reverse.js; this draws the
 * library's card catalogue, hands a case to the bench as a custom level, and keeps the
 * record of which cases have been cracked.
 *
 * Nothing here reaches into app state: it uses the hook seam (Splice.app.on('run'),
 * enterCustom, stars) exactly as the daily puzzle does, so app.js is untouched.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const reverse = S.reverse;
  const app = S.app;
  if (!doc || !reverse || !app) return;

  const KEY = 'splice.reverse.v1';
  let record = reverse.sanitise(null);
  const el = Object.create(null);

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(KEY);
      record = reverse.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = reverse.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(record));
    } catch (e) { /* a full or blocked store is not worth a crash */ }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  /* How many campaign levels this player has passed: what opens the next case. */
  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* ------------------------------------------------------------- the table */

  /* The notebook: one row per dish, with what their plate read in it. */
  function notebook(caseDef) {
    const readings = reverse.readingsFor(caseDef);
    const colours = reverse.coloursIn(readings);
    const table = node('table', 'case-table');
    const head = node('tr');
    head.appendChild(node('th', null, 'The dish'));
    for (const colour of colours) head.appendChild(node('th', null, reverse.colourWord(colour)));
    table.appendChild(head);
    for (const row of readings) {
      const tr = node('tr');
      tr.appendChild(node('th', null, row.label));
      for (const colour of colours) {
        const value = row.lights[colour] || 0;
        const cell = node('td', 'case-reading reporter-' + colour);
        cell.textContent = Math.round(value) + ' AU';
        cell.title = 'give or take ' + reverse.windowFor(value) + ' AU';
        tr.appendChild(cell);
      }
      table.appendChild(tr);
    }
    return table;
  }

  function statusLine(caseDef) {
    const entry = record.cases[caseDef.id];
    if (!entry || !entry.runs) return 'Not opened yet.';
    if (entry.solved) return 'Cracked, with ' + entry.blocks + (entry.blocks === 1 ? ' block.' : ' blocks.');
    return entry.runs + (entry.runs === 1 ? ' run' : ' runs') + ' so far.';
  }

  function cardFor(caseDef) {
    const card = node('li', 'case-card' + (record.cases[caseDef.id] && record.cases[caseDef.id].solved ? ' is-solved' : ''));
    card.appendChild(node('h4', null, caseDef.title));
    card.appendChild(node('p', 'hint-line', caseDef.note));
    card.appendChild(notebook(caseDef));
    card.appendChild(node('p', 'hint-line', statusLine(caseDef)));
    const play = node('button', 'btn', record.cases[caseDef.id] && record.cases[caseDef.id].solved ? 'Open again' : 'Take the case');
    play.type = 'button';
    play.addEventListener('click', function () {
      close();
      /* The walkable lab sits over the bench, so step out of the room first. */
      if (S.worldView && S.worldView.leave) S.worldView.leave();
      if (S.actions) S.actions.run('to-bench');
      app.enterCustom(reverse.levelFor(caseDef));
    });
    card.appendChild(play);
    return card;
  }

  function render() {
    const host = el.body;
    if (!host) return;
    host.textContent = '';
    const open = reverse.openCases(passed());
    if (!open.length) {
      host.appendChild(node('p', 'hint-line', 'Nothing filed yet. Pass a couple of levels and the drawer fills up.'));
      return;
    }
    const list = node('ul', 'case-list');
    for (const caseDef of open) list.appendChild(cardFor(caseDef));
    host.appendChild(list);
    const left = reverse.CASES.length - open.length;
    if (left > 0) {
      host.appendChild(node('p', 'hint-line', left === 1 ? 'One more is filed further back.' : left + ' more are filed further back.'));
    }
    const solved = reverse.solvedCount(record);
    el.count.textContent = solved + ' of ' + reverse.CASES.length + ' cracked';
  }

  /* --------------------------------------------------------------- the run */

  /*
   * After each run on a case, say how the plate compares. The objectives in the
   * mission panel tick themselves; these lines are the verdict in words, and the
   * first full match pays and is written down.
   */
  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.reverseCase) return null;
    const caseDef = reverse.caseById(level.reverseCase);
    if (!caseDef) return null;

    const ctx = payload.ctx;
    const met = level.objectives.filter(function (o) { return o.check(ctx); });
    const all = met.length === level.objectives.length;
    const was = record.cases[caseDef.id];
    const first = all && !(was && was.solved);
    record.cases[caseDef.id] = reverse.recordRun(was, all, payload.construct.length);
    save();

    const lines = [];
    if (all) {
      lines.push({
        kind: 'good', mark: '✓', lead: true,
        text: first ? 'Case cracked. Their plate and yours read the same.' : 'Still a match.',
      });
      if (first) {
        const paid = pay();
        if (paid) lines.push(paid);
        if (S.audio && S.audio.cue) S.audio.cue('unlock');
      }
    } else {
      lines.push({
        kind: 'warning', mark: '→',
        text: met.length + ' of ' + level.objectives.length + ' dishes read the same so far.',
      });
    }
    if (first) app.note('cases-cracked', reverse.solvedCount(record));
    return lines;
  }

  /* The purse, if this build has one. Cracking a case pays like the daily puzzle. */
  function pay() {
    const wallet = S.wallet;
    const coins = S.coins;
    if (!wallet || !coins || typeof wallet.earn !== 'function') return null;
    const paid = wallet.earn(coins.PAY.daily, 'case');
    if (!paid) return null;
    return { kind: 'good', mark: '◈', text: 'A case file closed. ' + paid + ' coins.' };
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
    el.dialog = doc.getElementById('case-dialog');
    el.body = doc.getElementById('case-body');
    el.count = doc.getElementById('case-count');
    if (!el.dialog) return;
    load();
    if (S.actions) S.actions.register('cases-open', open);
    for (const btn of el.dialog.querySelectorAll('[data-close]')) {
      btn.addEventListener('click', close);
    }
    app.on('run', onRun);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.reverseUI = { open: open, render: render, onRun: onRun, recordOf: function () { return record; } };
})();
