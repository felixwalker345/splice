/*
 * The free build's goal card: pick a job, then chase it.
 *
 * It adds itself to the clipboard on the bench and shows only in the free build,
 * where there are no objectives to take the space. Nothing here is scored: the
 * reward is the tick, the fanfare and the next goal.
 *
 * It reads the game through the hooks the bench already publishes (Splice.app.bench,
 * the 'splice:run' event, Splice.app.on('level')), so app.js is untouched.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const KEY = 'splice.goals.v1';

  let card = null;      /* the panel in the clipboard */
  let goal = null;      /* the goal in hand, or null while choosing */
  let offered = [];     /* the goals on offer while choosing */
  let runs = [];        /* runs of the construct now on the bench */
  let signature = '';   /* what that construct is, so a change clears the runs */
  let done = [];        /* goal ids already met, kept between visits */

  /* --------------------------------------------------------------- the store */

  function load() {
    try {
      const raw = JSON.parse(globalThis.localStorage.getItem(KEY) || '{}');
      done = Array.isArray(raw.done) ? raw.done.filter(function (id) { return typeof id === 'string'; }) : [];
      goal = raw.goal && typeof raw.goal === 'object' ? raw.goal : null;
    } catch (e) {
      done = [];
      goal = null;
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify({ done: done, goal: goal }));
    } catch (e) {
      /* A goal that cannot be saved still works for this sitting. */
    }
  }

  /* ---------------------------------------------------------------- the game */

  function inFreeBuild() {
    const app = S.app;
    const lessons = S.lessons;
    if (!app || !lessons || !app.bench) return false;
    const map = doc.getElementById('columns');
    if (!map || map.hidden) return false;
    return app.bench().lessonId === lessons.SANDBOX.id;
  }

  /* What is in the drawer: everything the free build grants. */
  function owned() {
    const parts = S.parts;
    return {
      parts: parts.PARTS.filter(function (p) {
        return p.shown && !parts.isHidden(p);
      }).map(function (p) { return p.id; }),
      chemicals: Object.keys(parts.INDUCERS),
    };
  }

  function sound(name) {
    if (S.audio && S.audio.play) S.audio.play(name);
  }

  /* ------------------------------------------------------------- the drawing */

  function make(tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mount() {
    if (card) return card;
    const clipboard = doc.querySelector('.clipboard');
    const anchor = doc.getElementById('brief-toggle');
    if (!clipboard || !anchor) return null;
    card = make('div', 'goal-card');
    card.id = 'goal-card';
    card.hidden = true;
    clipboard.insertBefore(card, anchor);
    return card;
  }

  function render() {
    const host = mount();
    if (!host) return;
    host.hidden = !inFreeBuild();
    if (host.hidden) return;
    host.textContent = '';

    const head = make('h3', 'goal-head', goal ? 'Your goal' : 'Set yourself a goal');
    if (done.length) head.appendChild(make('span', 'goal-tally', ' ' + done.length + ' met'));
    host.appendChild(head);

    if (goal) {
      const line = make('p', 'goal-line', goal.text);
      host.appendChild(line);
      host.appendChild(make('p', 'goal-why', goal.why));
      const state = S.goals.check(goal, runs);
      const read = make('p', 'goal-progress', state.progress || 'Run it to see.');
      if (state.met) read.classList.add('is-met');
      host.appendChild(read);
      const swap = make('button', 'btn btn-small goal-swap', 'Another goal');
      swap.type = 'button';
      swap.addEventListener('click', function () { sound('press'); choose(); });
      host.appendChild(swap);
      return;
    }

    if (!offered.length) offered = S.goals.offer(owned(), 3, done);
    if (!offered.length) {
      host.appendChild(make('p', 'goal-why', 'Every goal met. Build for the joy of it.'));
      return;
    }
    const list = make('ul', 'goal-offers');
    for (const option of offered) {
      const li = doc.createElement('li');
      const pick = make('button', 'btn btn-small goal-pick', option.text);
      pick.type = 'button';
      pick.title = option.why;
      pick.addEventListener('click', function () {
        goal = option;
        offered = [];
        sound('place');
        save();
        render();
      });
      li.appendChild(pick);
      list.appendChild(li);
    }
    host.appendChild(list);
  }

  function choose() {
    goal = null;
    offered = [];
    save();
    render();
  }

  /* ----------------------------------------------------------------- the runs */

  function sign(construct) {
    return (construct || []).join(',');
  }

  function noteRun(detail) {
    if (!inFreeBuild() || !detail || !detail.result) return;
    const now = sign(detail.construct);
    if (now !== signature) {
      signature = now;
      runs = [];
    }
    runs.push(S.goals.record(detail.result, detail.construct));
    if (runs.length > 12) runs.shift();
    if (!goal) { render(); return; }

    const was = done.indexOf(goal.id) !== -1;
    const state = S.goals.check(goal, runs);
    render();
    if (!state.met || was) return;

    /* Met. Say so once, loudly, and let the next one be chosen when they want it. */
    done.push(goal.id);
    save();
    sound('success');
    doc.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
    if (S.lab && S.lab.toast) S.lab.toast('Goal met', goal.text + '.');
    const host = doc.getElementById('goal-card');
    if (host) host.classList.add('is-met');
    globalThis.setTimeout(function () {
      if (host) host.classList.remove('is-met');
    }, 1200);
  }

  /* ----------------------------------------------------------------- starting */

  function start() {
    if (!S.goals || !S.app || !S.app.on) return;
    load();
    render();
    S.app.on('level', function () {
      runs = [];
      signature = '';
      render();
    });
    doc.addEventListener('splice:run', function (e) { noteRun(e.detail); });
    /*
     * Walking back to the bench from the room changes no level, so the card watches
     * the bench itself being shown and hidden rather than asking app.js to tell it.
     */
    const bench = doc.getElementById('columns');
    if (bench && globalThis.MutationObserver) {
      new globalThis.MutationObserver(render).observe(bench, { attributeFilter: ['hidden'] });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  S.goalsUI = { render: render, choose: choose };
})();
