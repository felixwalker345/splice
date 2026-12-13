/*
 * The calmer workbench (css/lab.css, "the calm bench"): one thing to look at at a time.
 *
 * - The brief is a strip across the top. "Full brief" lets the whole clipboard drop
 *   down over the bench (story, ideas, stars, hint, Priya), and closes again.
 * - The cell, creature, dish and collection share one panel, picked by tabs. A new creature
 *   puts a pip on its tab rather than pulling the view away from the cell.
 * - Keep, the notebook, the lab book and Clear live under More, which shuts when
 *   anything else is clicked.
 *
 * Only classes and attributes change here: every id app.js and the add-ons use is
 * where it was, so nothing else needs to know the layout moved.
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  if (!doc) return;
  const $ = function (id) { return doc.getElementById(id); };

  const scope = doc.querySelector('.col-scope');
  const clip = doc.querySelector('.clipboard');
  const briefBtn = $('brief-toggle');
  const more = $('bench-more');
  const tabs = { cell: $('view-cell'), creature: $('view-creature'), dish: $('view-dish'), book: $('view-book') };
  const pip = $('creature-pip');
  if (!scope || !clip || !briefBtn || !tabs.cell || !tabs.creature) return;

  /* ------------------------------------------------------------- the views */

  /* Creature, Dish and Collection are the creature panel's own three views, so
     their tabs press its (hidden) buttons rather than keeping a second copy. */
  const INNER = { creature: 1, dish: 2, book: 3 };

  function show(which) {
    if (!tabs[which]) which = 'cell';
    scope.classList.toggle('show-creature', which !== 'cell');
    for (const key of Object.keys(tabs)) tabs[key].setAttribute('aria-selected', String(key === which));
    if (INNER[which]) {
      const inner = doc.querySelector('#creature-panel .creature-tabs .seg:nth-child(' + INNER[which] + ')');
      if (inner && inner.getAttribute('aria-pressed') !== 'true') inner.click();
    }
    if (which === 'creature' && pip) pip.hidden = true;
  }
  for (const key of Object.keys(tabs)) tabs[key].addEventListener('click', function () { show(key); });
  doc.addEventListener('splice:creature', function (event) {
    const d = event.detail || {};
    if (d.isNew && pip && tabs.creature.getAttribute('aria-selected') !== 'true') pip.hidden = false;
  });

  /* ------------------------------------------------------------- the brief */

  const columns = doc.querySelector('.columns.lab');

  function setBrief(open) {
    /* The strip's row keeps its height while the clipboard floats over the bench. */
    if (columns) {
      if (open) columns.style.setProperty('--brief-h', clip.offsetHeight + 'px');
      else columns.style.removeProperty('--brief-h');
    }
    clip.classList.toggle('brief-open', open);
    briefBtn.setAttribute('aria-expanded', String(open));
    briefBtn.textContent = open ? 'Close brief' : 'Full brief';
    if (open) clip.scrollTop = 0;
  }
  briefBtn.addEventListener('click', function (event) {
    event.stopPropagation();
    setBrief(!clip.classList.contains('brief-open'));
  });

  /* A click away from the brief or the More menu folds them back up. */
  doc.addEventListener('click', function (event) {
    if (clip.classList.contains('brief-open') && !clip.contains(event.target)) setBrief(false);
    if (more && more.open && !more.contains(event.target)) more.open = false;
  });
  globalThis.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    const briefOpen = clip.classList.contains('brief-open');
    const moreOpen = more && more.open;
    if (!briefOpen && !moreOpen) return;
    /* Fold the brief or menu, and only that: Escape must not also leave the bench. */
    event.stopImmediatePropagation();
    event.preventDefault();
    if (briefOpen) { setBrief(false); briefBtn.focus(); }
    if (moreOpen) more.open = false;
  }, true);

  /* A new level starts on the cell, with the brief folded. */
  const app = globalThis.Splice && globalThis.Splice.app;
  if (app && app.on) app.on('level', function () { setBrief(false); show('cell'); if (pip) pip.hidden = true; });

  /* ------------------------------------------------------------- the graph */

  /* The cell gets the room; the graph of the run waits behind a button. */
  const bar = doc.querySelector('#replay .replay-bar');
  const replay = $('replay');
  if (bar && replay) {
    const graph = doc.createElement('button');
    graph.type = 'button';
    graph.className = 'btn btn-quiet replay-btn replay-graph';
    graph.textContent = 'Graph';
    graph.setAttribute('aria-pressed', 'false');
    graph.addEventListener('click', function () {
      const on = !replay.classList.contains('show-graph');
      replay.classList.toggle('show-graph', on);
      graph.setAttribute('aria-pressed', String(on));
    });
    bar.appendChild(graph);
  }

  /* ------------------------------------------------------------ the loupe */

  /* The loupe opens when a block on the strip is picked, not on every placement. */
  const loupe = $('inspector');
  if (loupe) {
    doc.addEventListener('pointerdown', function (event) {
      const t = event.target;
      if (t.closest('#strip .block')) loupe.classList.add('is-picked');
      else if (!t.closest('#inspector')) loupe.classList.remove('is-picked');
    }, true);
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.benchLayout = { show: show, brief: setBrief };
})();
