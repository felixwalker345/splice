/*
 * Splice: easing a new player in.
 *
 * The lab holds a dozen places to go, and on a first visit every one of them was open
 * at once. Here they open a few at a time as levels are passed, so a new player meets
 * the bench first, then the shelf and the badges, then the shop, and so on. A
 * returning player who has passed enough levels sees everything, as before.
 *
 * The props in the walk-around room press the same buttons, so one guard on each
 * button covers both: a press on something not open yet says when it opens instead.
 *
 * How: the page root gets a class has-1, has-2, ... for each level passed (to has-6),
 * and css/onboarding.css hides what is not open yet. Nothing here touches another
 * module's hidden attribute, so a module that hides its own button still can. When
 * something opens, a short note says so.
 *
 * The table and the counting are pure and exported for the tests; the page wiring
 * only runs in a browser.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.onboarding = api;
  }
})(function () {
  'use strict';

  const MAX = 6; /* chapter one is five levels and a finale */

  /* What opens, and after how many passed levels. Always open: the map, profile, settings. */
  const GATES = Object.freeze([
    { id: 'to-shelf', after: 1, name: 'the shelf' },
    { id: 'ach-open', after: 1, name: 'the badge wall' },
    { id: 'shop-open', after: 2, name: 'the shop' },
    { id: 'rooms-open', after: 2, name: 'the rooms' },
    { id: 'gel-open', after: 3, name: 'the gel tank' },
    { id: 'cultures-open', after: 3, name: 'the culture tanks' },
    { id: 'board-open', after: 4, name: 'the lab' },
    { id: 'chal-open', after: 6, name: 'the lab clock' },
    { id: 'battle-open', after: 6, name: 'the glow-off' },
    { id: 'map-daily', after: 6, name: 'the daily puzzle' },
  ]);

  /* How many levels have at least one star, capped at MAX. */
  function passedCount(stars) {
    let n = 0;
    for (const id of Object.keys(stars || {})) if (stars[id] > 0) n += 1;
    return Math.min(n, MAX);
  }

  /* The gates open at n passed levels. */
  function openAt(n) {
    return GATES.filter(function (g) { return n >= g.after; });
  }

  /* Whether the thing behind a gate (by its button id) is open at these stars. */
  function isOpen(id, stars) {
    const gate = GATES.find(function (g) { return g.id === id; });
    return !gate || passedCount(stars) >= gate.after;
  }

  /* The gates that opened going from `before` to `after` passed levels. */
  function newlyOpen(before, after) {
    return GATES.filter(function (g) { return before < g.after && after >= g.after; });
  }

  /* One sentence for what just opened. */
  function openedNote(gates) {
    if (!gates.length) return '';
    const parts = gates.map(function (g) { return g.name; });
    const list = parts.length === 1 ? parts[0]
      : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
    return 'Now open in the lab: ' + list + '.';
  }

  /* What a press on a closed thing says. */
  function notYet(gate) {
    const name = gate.name.charAt(0).toUpperCase() + gate.name.slice(1);
    const when = gate.after === MAX ? 'once chapter one is done'
      : 'after ' + gate.after + (gate.after === 1 ? ' level' : ' levels');
    return name + ' opens ' + when + '. For now, the bench is where it starts.';
  }

  /* ------------------------------------------------------------- the page */

  let shown = -1;
  let toastTimer = null;

  function toast(text) {
    const doc = globalThis.document;
    let box = doc.getElementById('onb-toast');
    if (!box) {
      box = doc.createElement('p');
      box.id = 'onb-toast';
      box.className = 'onb-toast';
      box.setAttribute('role', 'status');
      doc.body.appendChild(box);
    }
    box.textContent = text;
    box.hidden = false;
    if (toastTimer) globalThis.clearTimeout(toastTimer);
    toastTimer = globalThis.setTimeout(function () { box.hidden = true; }, 7000);
  }

  function sync() {
    const app = globalThis.Splice && globalThis.Splice.app;
    if (!app || !app.stars) return;
    const n = passedCount(app.stars());
    const root = globalThis.document.documentElement;
    root.classList.add('onb');
    for (let i = 1; i <= MAX; i++) root.classList.toggle('has-' + i, n >= i);
    /* Mark what opened, and say so, but not on the first look at a loaded save. */
    if (shown >= 0 && n > shown) {
      const fresh = newlyOpen(shown, n);
      for (const g of fresh) {
        const node = globalThis.document.getElementById(g.id);
        if (node) node.classList.add('onb-fresh');
      }
      /* Through the lab's toasts, which wait for the run and any box to finish. */
      const text = openedNote(fresh);
      const lab = globalThis.Splice.lab;
      if (text && lab && lab.toast) lab.toast(text);
      else if (text) toast(text);
    }
    shown = n;
  }

  function wire() {
    const app = globalThis.Splice && globalThis.Splice.app;
    if (!app) return;
    sync();
    /* Stars are written as a run is scored, so look again just after. */
    app.on('run', function () { globalThis.setTimeout(sync, 0); });
    app.on('level', function () { globalThis.setTimeout(sync, 0); });
    /* Another player's save: start counting afresh, without a note. */
    globalThis.document.addEventListener('splice:profile', function () { shown = -1; sync(); });
    /* A prop in the room asking for something not open yet (js/actions.js). */
    const actions = globalThis.Splice.actions;
    if (actions) {
      actions.guard(function (name) {
        const g = GATES.find(function (x) { return x.id === name; });
        if (!g || passedCount(app.stars()) >= g.after) return true;
        toast(notYet(g));
        return false;
      });
    }
    /* A press on a button that is not open yet, such as the map's daily puzzle. */
    for (const g of GATES) {
      const node = globalThis.document.getElementById(g.id);
      if (!node) continue;
      node.addEventListener('click', function (event) {
        if (passedCount(app.stars()) >= g.after) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        toast(notYet(g));
      }, true);
    }
    /* A fresh mark goes once the player has opened the thing. */
    globalThis.document.addEventListener('click', function (event) {
      const hit = event.target && event.target.closest && event.target.closest('.onb-fresh');
      if (hit) hit.classList.remove('onb-fresh');
    });
  }

  if (typeof window !== 'undefined' && globalThis.document) {
    if (globalThis.document.readyState === 'loading') {
      globalThis.document.addEventListener('DOMContentLoaded', wire);
    } else {
      wire();
    }
  }

  return { GATES: GATES, MAX: MAX, passedCount: passedCount, openAt: openAt, isOpen: isOpen, newlyOpen: newlyOpen, openedNote: openedNote, notYet: notYet, sync: sync };
});
