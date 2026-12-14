/*
 * Splice: the problem board, inside the lab clock's Challenges panel. The rules are in
 * js/problems.js; this lists what is posted, hands one to the bench as a custom level,
 * and keeps the record of which have been solved.
 *
 * It builds its own block inside #challenges rather than adding markup to the page, and
 * it reaches app.js only through the hook seam, as the daily puzzle and the case files do.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const problems = S.problems;
  const app = S.app;
  if (!doc || !problems || !app) return;

  const KEY = 'splice.problems.v1';
  let record = problems.sanitise(null);
  let block = null;

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(KEY);
      record = problems.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = problems.sanitise(null);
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

  /* ------------------------------------------------------------- the board */

  function row(problem) {
    const done = record.solved[problem.id];
    const item = node('li', 'problem-row' + (done ? ' is-solved' : ''));
    const head = node('p', 'problem-name', problem.title);
    if (done) head.append(node('span', 'problem-done', ' solved in ' + done.blocks + ' blocks'));
    item.appendChild(head);
    item.appendChild(node('p', 'hint-line', problem.brief));
    const take = node('button', 'btn', done ? 'Open again' : 'Take it');
    take.type = 'button';
    take.addEventListener('click', function () {
      const dialog = doc.getElementById('chal-dialog');
      if (dialog && dialog.open && typeof dialog.close === 'function') dialog.close();
      /* The walkable lab sits over the bench, so step out of the room first. */
      if (S.worldView && S.worldView.leave) S.worldView.leave();
      if (S.actions) S.actions.run('to-bench');
      app.enterCustom(problems.levelFor(problem));
    });
    item.appendChild(take);
    if (problem.tune) {
      const hear = node('button', 'btn btn-quiet', '♫ Hear it');
      hear.type = 'button';
      hear.addEventListener('click', function () { if (S.listen) S.listen.playTarget(problem); });
      item.appendChild(hear);
    }
    return item;
  }

  function mount() {
    const host = doc.getElementById('challenges');
    if (!host) return null;
    if (block && block.isConnected) return block;
    block = node('div', 'problem-block');
    block.appendChild(node('h4', null, 'Problems'));
    block.appendChild(node('p', 'hint-line', 'Stated jobs, outside the campaign. Any circuit that works is right.'));
    block.appendChild(node('ul', 'problem-list'));
    block.appendChild(node('p', 'hint-line', 'Older circuits to work out are in the library, in the case files.'));
    host.appendChild(block);
    return block;
  }

  function render() {
    if (!mount()) return;
    const list = block.querySelector('.problem-list');
    list.textContent = '';
    const open = problems.openProblems(passed());
    if (!open.length) {
      list.appendChild(node('li', 'hint-line', 'Nothing posted yet. Pass a few levels.'));
      return;
    }
    for (const problem of open) list.appendChild(row(problem));
  }

  /* --------------------------------------------------------------- the run */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.problem) return null;
    const problem = problems.problemById(level.problem);
    if (!problem) return null;

    const met = level.objectives.filter(function (o) { return o.check(payload.ctx); });
    const all = met.length === level.objectives.length;
    const first = all && !record.solved[problem.id];
    if (first) {
      record.solved[problem.id] = { blocks: payload.construct.length };
      save();
      app.note('problems-solved', problems.solvedCount(record));
    }

    /* The bench already says which part of the brief is still open, so say nothing. */
    if (!all) return null;
    const lines = [{
      kind: 'good', mark: '✓', lead: true,
      text: first ? 'Problem solved. That is a strain they can use.' : 'Still holds.',
    }];
    if (first) {
      const paid = pay();
      if (paid) lines.push(paid);
      if (S.audio && S.audio.cue) S.audio.cue('unlock');
    }
    return lines;
  }

  function pay() {
    const wallet = S.wallet;
    const coins = S.coins;
    if (!wallet || !coins || typeof wallet.earn !== 'function') return null;
    const paid = wallet.earn(coins.PAY.daily, 'problem');
    if (!paid) return null;
    return { kind: 'good', mark: '◈', text: 'The board pays. ' + paid + ' coins.' };
  }

  /* --------------------------------------------------------------- wiring */

  function init() {
    if (!doc.getElementById('challenges')) return;
    load();
    render();
    /* The panel is a dialog: draw it again each time it opens, in case more is posted. */
    const dialog = doc.getElementById('chal-dialog');
    if (dialog) {
      const watch = new globalThis.MutationObserver(function () {
        if (dialog.open) { load(); render(); }
      });
      watch.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    }
    app.on('run', onRun);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.problemsUI = { render: render, onRun: onRun, recordOf: function () { return record; } };
})();
