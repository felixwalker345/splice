/*
 * Splice: the tutorial.
 *
 * A short walk through the first two levels, one idea at a time. A speech bubble
 * points at one thing on the bench, says what it is for, and waits until the player
 * has done it: put a part in, pressed Run, read the result. Nothing is done for the
 * player, and nothing is blocked: the whole bench still works around the bubble.
 *
 * It only runs on a level the player has not passed yet, so a returning player never
 * sees it, and each player profile gets it afresh. "Skip the tutorial" stops it for
 * good on this browser; Settings can bring it back (Splice.tutorial.restart()).
 *
 * STEPS is plain data, exported for the tests. Each step names the level it belongs
 * to, the element to point at, what to say, and when it is done: a test on the bench
 * (a part is in the construct, a run has happened) or the player pressing "Got it".
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.tutorial = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.tutorial.v1';

  /* Does the construct hold a part of this id? */
  const has = function (id) { return function (bench) { return bench.construct.indexOf(id) >= 0; }; };

  const STEPS = Object.freeze([
    /* ---------------------------------------------------------- level 1 */
    { level: 1, id: 'start-here', at: '#palette [data-part="B0034"]',
      title: 'Build left to right',
      text: 'The cell reads this row. Click Volume, strong.',
      more: 'The row is the DNA you give the cell, read left to right like a sentence. A starter is ' +
        'already in. A Volume block is where the cell\'s machinery grabs on to make something, and sets how much.',
      done: has('B0034') },
    { level: 1, id: 'recipe', at: '#palette [data-part="GFP"]',
      title: 'What to make',
      text: 'Click Green glow. The cell will build it.',
      more: 'Now the recipe: what the cell should build. Green glow makes a protein that shines green, ' +
        'so you can see your circuit working. Click it.',
      done: has('GFP') },
    { level: 1, id: 'stopper', at: '#palette [data-part="B0015"]',
      title: 'Where to stop',
      text: 'Click Stop here, strong to end the reading.',
      more: 'Last, a Stop here block ends the reading, so the cell does not carry on into whatever comes next. ' +
        'Click Stop here, strong.',
      done: has('B0015') },
    { level: 1, id: 'run', at: '#run',
      title: 'Try it',
      text: 'Press Run and watch the cell.',
      more: 'That is a whole working stretch: starter, Volume, recipe, Stop here. Press Run to grow the cell ' +
        'and watch what it does. The cell grows for a few hours of game time in a few seconds.',
      done: function (bench) { return !!bench.result; } },

    /* ---------------------------------------------------------- level 2 */
    { level: 2, id: 'pick-old', at: '#strip .block-promoter',
      title: 'Swap a part',
      text: 'Click the always-on start. You will swap it out.',
      more: 'Each level hands you a few new parts, marked New in the drawer. To swap one in, click the ' +
        'block on the strand first, then click a part that does the same job.',
      done: function (b) { return b.construct.indexOf('J23119') < 0 || b.construct[b.selected] === 'J23119'; } },
    { level: 2, id: 'new-parts', at: '#palette .is-new',
      title: 'New parts',
      text: 'Now pick the new start. It swaps in.',
      more: 'This starter only reads when you add a chemical called IPTG, so the cell stays dark until ' +
        'you do. Clicking it while the old starter is picked puts it in that place.',
      done: function (b) { return b.construct.indexOf('pLac') >= 0 && b.construct.indexOf('J23119') < 0; } },
    { level: 2, id: 'reagents', at: '#chemicals',
      title: 'Reagents',
      text: 'Run once dark. Then add IPTG and run again.',
      more: 'Chemicals go in from here. Run once with no IPTG and the cell should stay dark. Then click IPTG ' +
        'to add some, and run again to switch it on.',
      done: 'ok' },
  ]);

  /* The steps for one level, in order. */
  function stepsFor(level) {
    return STEPS.filter(function (s) { return s.level === level; });
  }

  /* The first step on this level that is not done yet, or null. */
  function nextStep(level, bench, acknowledged) {
    for (const s of stepsFor(level)) {
      if (s.done === 'ok') { if (!acknowledged.has(s.id)) return s; }
      else if (!s.done(bench)) return s;
    }
    return null;
  }

  /* ------------------------------------------------------------- the page */

  const acknowledged = new Set();
  let box = null;
  let marked = null;

  function skipped() {
    try { return globalThis.localStorage.getItem(KEY) === 'skip'; } catch (e) { return false; }
  }

  function setSkipped(on) {
    try {
      if (on) globalThis.localStorage.setItem(KEY, 'skip');
      else globalThis.localStorage.removeItem(KEY);
    } catch (e) { /* the choice will not survive a reload */ }
  }

  function build() {
    const doc = globalThis.document;
    box = doc.createElement('aside');
    box.className = 'tut';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-live', 'polite');
    box.setAttribute('aria-label', 'Tutorial');
    box.hidden = true;
    box.innerHTML =
      '<p class="tut-count"></p><h3 class="tut-title"></h3><p class="tut-text"></p>' +
      '<div class="tut-row"><button type="button" class="btn btn-small tut-ok">Got it</button>' +
      '<button type="button" class="btn btn-small btn-quiet tut-skip">Skip the tutorial</button></div>';
    doc.body.appendChild(box);
    box.querySelector('.tut-ok').addEventListener('click', function () {
      if (box.dataset.step) acknowledged.add(box.dataset.step);
      tick();
    });
    box.querySelector('.tut-skip').addEventListener('click', function () {
      setSkipped(true);
      hide();
    });
  }

  function hide() {
    if (box) box.hidden = true;
    if (marked) marked.classList.remove('tut-target');
    marked = null;
  }

  /* Somewhere near the target that keeps the bubble on screen. */
  function place(target) {
    const r = target.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const vw = globalThis.innerWidth;
    const vh = globalThis.innerHeight;
    let left = r.right + 14;
    let top = r.top;
    if (left + w > vw - 8) left = r.left - w - 14;          /* not to the right: try the left */
    if (left < 8) { left = Math.min(Math.max(8, r.left), vw - w - 8); top = r.bottom + 14; }
    if (top + h > vh - 8) top = Math.max(8, r.top - h - 14); /* not below: go above */
    /* Keep the strip and Run in sight: drop below them unless Run is the target. */
    const run = globalThis.document.getElementById('run');
    if (run && target !== run) {
      const k = run.getBoundingClientRect();
      if (left < k.right && left + w > k.left && top < k.bottom && top + h > k.top) top = k.bottom + 14;
    }
    box.style.left = Math.round(left) + 'px';
    box.style.top = Math.round(Math.max(8, Math.min(top, vh - h - 8))) + 'px';
  }

  /* Is the bench on screen with nothing over it? */
  function benchIsUp() {
    const doc = globalThis.document;
    if (doc.querySelector('dialog[open], .notice-veil')) return false;
    if (doc.documentElement.classList.contains('in-room')) return false;
    const title = doc.getElementById('title');
    if (title && !title.hidden) return false;
    const run = doc.getElementById('run');
    return !!(run && run.offsetParent);
  }

  function tick() {
    const app = globalThis.Splice && globalThis.Splice.app;
    if (!app || !box) return;
    const level = app.level();
    const stars = app.stars();
    if (skipped() || !level || (stars[level.id] || 0) > 0 || !benchIsUp() || app.isRunning()) {
      hide();
      return;
    }
    const step = nextStep(level.id, app.bench(), acknowledged);
    const target = step && globalThis.document.querySelector(step.at);
    if (!step || !target || !target.offsetParent) { hide(); return; }
    if (box.dataset.step !== step.id) {
      const all = stepsFor(level.id);
      box.dataset.step = step.id;
      box.querySelector('.tut-count').textContent = 'Tutorial ' + (all.indexOf(step) + 1) + ' of ' + all.length;
      box.querySelector('.tut-title').textContent = step.title;
      const said = box.querySelector('.tut-text');
      said.textContent = step.text;
      /* The longer explanation waits behind "Why?" (rule 10: 12 words on screen). */
      if (step.more && globalThis.Splice.why) said.appendChild(globalThis.Splice.why.button(step.more));
      box.querySelector('.tut-ok').hidden = step.done !== 'ok';
      if (step.at.indexOf('#palette') === 0) target.scrollIntoView({ block: 'nearest' });
    }
    if (marked !== target) {
      if (marked) marked.classList.remove('tut-target');
      target.classList.add('tut-target');
      marked = target;
    }
    box.hidden = false;
    place(target);
  }

  function restart() {
    setSkipped(false);
    acknowledged.clear();
    tick();
  }

  function wire() {
    if (!globalThis.Splice || !globalThis.Splice.app) return;
    build();
    /* The bench changes in many ways (clicks, keys, drags, undo); a light poll keeps up with all of them. */
    globalThis.setInterval(tick, 250);
    globalThis.addEventListener('resize', tick);
    const again = globalThis.document.getElementById('tut-restart');
    if (again) again.addEventListener('click', function () { restart(); again.textContent = 'Tutorial back on'; });
  }

  if (typeof window !== 'undefined' && globalThis.document) {
    if (globalThis.document.readyState === 'loading') {
      globalThis.document.addEventListener('DOMContentLoaded', wire);
    } else {
      wire();
    }
  }

  /* Whether the coach will teach this level, so the briefing can stand aside. */
  function coaching(level) { return !skipped() && stepsFor(level).length > 0; }

  return { STEPS: STEPS, stepsFor: stepsFor, nextStep: nextStep, restart: restart, coaching: coaching };
});
