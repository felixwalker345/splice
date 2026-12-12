/*
 * Splice: the noticeboard panel.
 *
 * js/quests.js holds the quests and their steps; this keeps the record under its own
 * key, draws the board, and watches the game for the things a step is waiting on:
 *
 *   'splice:contract'  a job delivered, fired by js/lab-ui.js
 *   'splice:spoke'     somebody talked to, fired by js/friends-ui.js
 *   'splice:run'       a run taken, fired by js/app.js
 *
 * A finished quest pays a keepsake and nothing else, so the campaign's curve is left
 * where it is. The seam `Splice.noticeboard` is there for the walkable lab, which can
 * ask what a person is waiting on before it writes their speech box.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const quests = ns && ns.quests;
  const friends = ns && ns.friends;
  if (!app || !quests) return;

  const STORAGE_KEY = 'splice.quests.v1';
  let record = quests.sanitise(null);
  /* The last thing somebody said, so it survives the panel being redrawn. */
  let said = null;

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      record = quests.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = quests.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Play carries on; it just does not stick. */
    }
  }

  function names() {
    const out = Object.create(null);
    if (!friends) return out;
    for (const c of friends.characters()) out[c.id] = c.name;
    return out;
  }

  /*
   * How far the player has got, so the board does not shrink when they go back to an
   * early level. The campaign's own save is the authority, as it is for the contracts.
   */
  function reach() {
    const level = app.level();
    const here = level && typeof level.id === 'number' && !level.custom ? level.id : 1;
    let best = here;
    try {
      const raw = globalThis.localStorage.getItem('splice.progress.v1');
      const data = raw ? JSON.parse(raw) : null;
      const stars = (data && data.stars) || {};
      for (const id of Object.keys(stars)) {
        const n = Number(id);
        if (stars[id] > 0 && n + 1 > best) best = n + 1;
      }
    } catch (e) {
      return here;
    }
    return best;
  }

  /* ------------------------------------------------------------------- dom */

  function render() {
    const host = document.getElementById('quest-list');
    if (!host) return;
    host.textContent = '';
    const board = quests.board(reach(), record);
    if (!board.length) {
      const empty = document.createElement('li');
      empty.className = 'hint-line';
      empty.textContent = 'Nothing pinned to the noticeboard yet.';
      host.appendChild(empty);
      return;
    }
    const who = names();
    for (const quest of board) host.appendChild(questNode(quest, who));
  }

  function questNode(quest, who) {
    const node = document.createElement('li');
    const done = quests.isDone(record, quest);
    node.className = 'quest' + (done ? ' is-done' : '');

    const head = document.createElement('p');
    head.className = 'quest-head';
    const at = quests.progress(record, quest);
    head.textContent = quest.title + ' — ' + (done ? 'finished' : at.at + ' of ' + at.of);
    node.appendChild(head);

    const from = document.createElement('p');
    from.className = 'quest-from hint-line';
    from.textContent = (who[quest.who] || quest.who) + (done ? '' : ' · ' + quest.hook);
    node.appendChild(from);

    if (done) {
      const end = document.createElement('p');
      end.className = 'quest-end';
      end.textContent = quest.end + ' ' + quest.keepsake.line;
      node.appendChild(end);
      return node;
    }

    const steps = document.createElement('ol');
    steps.className = 'quest-steps';
    quest.steps.forEach(function (step, i) {
      const li = document.createElement('li');
      const behind = i < at.at;
      li.className = 'quest-step' + (behind ? ' is-done' : (i === at.at ? ' is-now' : ''));
      li.textContent = (behind ? '✓ ' + step.done : step.brief);
      steps.appendChild(li);
    });
    node.appendChild(steps);

    const step = quests.stepOf(record, quest);
    const waiting = document.createElement('p');
    waiting.className = 'quest-waiting';
    waiting.textContent = 'Next: ' + quests.waitingOn(step, who);
    node.appendChild(waiting);

    /*
     * Going to see somebody is a step you can take from here as well as in the walkable
     * lab, so the noticeboard is playable on its own.
     */
    const seam = globalThis.Splice && globalThis.Splice.friendship;
    if (step && step.kind === 'see' && seam && typeof seam.speak === 'function') {
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-quiet';
      go.textContent = 'Go and see ' + (who[step.who] || step.who);
      go.addEventListener('click', function () { visit(step.who); });
      node.appendChild(go);
    }
    if (said && said.who === quest.who) {
      const line = document.createElement('p');
      line.className = 'quest-said';
      line.textContent = '“' + said.line + '”';
      node.appendChild(line);
    }
    return node;
  }

  /* --------------------------------------------------------------- the news */

  function heard(event) {
    const out = quests.advance(record, event);
    record = out.record;
    if (out.moved.length || event.kind === 'run') save();
    for (const finished of out.finished) {
      document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
      if (typeof app.note === 'function') app.note('quests-done', quests.doneCount(record));
      tell(finished.end + ' ' + finished.keepsake.line);
    }
    if (out.moved.length && !out.finished.length) {
      tell(out.moved[0].step.done);
    }
    if (out.moved.length) render();
  }

  /*
   * Go and see somebody: they say their piece, which is what a 'see' step is waiting
   * on, and anything they were holding for you is handed over.
   */
  function visit(who) {
    const seam = globalThis.Splice && globalThis.Splice.friendship;
    if (!seam || typeof seam.speak !== 'function') return;
    const out = seam.speak(who);
    said = { who: who, line: out.line };
    if (out.kind === 'story' && typeof seam.hear === 'function') seam.hear(who);
    if (out.kind === 'gift' && out.gift && typeof seam.claim === 'function') {
      seam.claim(who, out.gift);
    }
    render();
  }

  /*
   * Say what just happened. The panel has already been redrawn, so this is for anything
   * else that wants the moment: the walkable lab's speech box, or a future log.
   */
  function tell(text) {
    document.dispatchEvent(new CustomEvent('splice:quest', { detail: { text: text } }));
  }

  function init() {
    load();
    document.addEventListener('splice:contract', function (ev) {
      heard({ kind: 'contract', contract: ev.detail && ev.detail.contract });
    });
    document.addEventListener('splice:spoke', function (ev) {
      heard({ kind: 'see', who: ev.detail && ev.detail.who });
    });
    document.addEventListener('splice:run', function (ev) {
      const construct = (ev.detail && ev.detail.construct) || [];
      heard({ kind: 'run', construct: construct });
    });
    document.addEventListener('splice:profile', function () { load(); render(); });
    /* The board grows with the campaign, so it is redrawn on arriving at a level. */
    if (typeof app.on === 'function') app.on('level', render);

    ns.noticeboard = {
      board: function () { return quests.board(reach(), record); },
      stepOf: function (id) {
        const quest = quests.questById(id);
        return quest ? quests.stepOf(record, quest) : null;
      },
      waitingOn: function (id) {
        const quest = quests.questById(id);
        return quest ? quests.waitingOn(quests.stepOf(record, quest), names()) : '';
      },
      keepsakes: function () { return quests.keepsakes(record); },
    };
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
