/*
 * Splice: the storyline on the screen.
 *
 * js/arc.js holds the beats; this watches the game for the moments they belong to and
 * shows each one once, in a small scene box, then keeps a note of it. Nothing waits on
 * the player reading it: a beat that is dismissed is told, and the story so far is in
 * the same box whenever they want it back.
 *
 * What it listens to:
 *   app.on('level')     arriving at a level: the opening, and each chapter
 *   app.on('run')       a boss passed, and the two beats that follow the last one
 *   'splice:grants'     a term reviewed by the department
 *   'splice:rivalry'    the glow-off settled, either way
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const arc = ns && ns.arc;
  const lessons = ns && ns.lessons;
  if (!app || !arc) return;

  const STORAGE_KEY = 'splice.arc.v1';
  const LAST_BOSS = 104;

  let record = arc.sanitise(null);
  /* Where the ending stands: nothing, the last boss passed, or the open day told. */
  let ending = 'none';

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      record = arc.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = arc.sanitise(null);
    }
    if (arc.isTold(record, 'the-open-day')) ending = 'open-day';
    else if (arc.isTold(record, 'the-week-before')) ending = 'last-boss';
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* The story is told either way; it just may be told again on another machine. */
    }
  }

  /* --------------------------------------------------------------- the box */

  function dialog() {
    return document.getElementById('arc-scene');
  }

  function show(beat) {
    const box = dialog();
    if (!box) return;
    const title = document.getElementById('arc-title');
    const who = document.getElementById('arc-who');
    const lines = document.getElementById('arc-lines');
    if (title) title.textContent = beat.title;
    if (who) who.textContent = beat.who;
    if (lines) {
      lines.textContent = '';
      for (const text of beat.lines) {
        const p = document.createElement('p');
        p.className = 'arc-line';
        p.textContent = text;
        lines.appendChild(p);
      }
    }
    renderSoFar();
    if (typeof box.showModal === 'function') {
      if (!box.open) box.showModal();
    } else {
      box.setAttribute('open', '');
    }
  }

  function renderSoFar() {
    const host = document.getElementById('arc-so-far');
    if (!host) return;
    host.textContent = '';
    const list = arc.told(record);
    const head = document.createElement('p');
    head.className = 'hint-line';
    head.textContent = list.length
      ? 'The story so far: ' + list.map(function (b) { return b.title; }).join(' · ')
      : arc.PREMISE;
    host.appendChild(head);
  }

  /* Tell a beat, if it is due. */
  function beat(kind, key) {
    const due = arc.due(record, kind, key);
    if (!due) return false;
    record = arc.tell(record, due.id);
    save();
    show(due);
    return true;
  }

  /* ------------------------------------------------------------ the moments */

  function chapterOf(levelId) {
    if (!lessons || !lessons.CHAPTERS) return null;
    for (const chapter of lessons.CHAPTERS) {
      if ((chapter.levels || []).indexOf(levelId) !== -1) return chapter.id;
      if (chapter.boss === levelId) return chapter.id;
    }
    return null;
  }

  function onLevel(payload) {
    const level = payload && payload.level;
    if (!level || level.custom || !level.id) return;
    /* The ending runs on its own once the last boss is behind you. */
    if (ending === 'open-day' && beat('epilogue')) return;
    if (!arc.isTold(record, 'first-day')) {
      /* Hands on first: the first day waits until a level has been cleared. */
      const stars = app.stars ? app.stars() : {};
      if (!Object.keys(stars).some(function (id) { return stars[id] > 0; })) return;
      beat('start');
      return;
    }
    const chapter = chapterOf(level.id);
    if (chapter) beat('chapter', chapter);
  }

  function onRun(payload) {
    const level = payload && payload.level;
    const passed = !!(payload && payload.outcome && payload.outcome.passed);
    if (!passed || !level || level.custom) return [];
    if (level.boss || level.id === LAST_BOSS) {
      if (level.id === LAST_BOSS) ending = 'last-boss';
      beat('boss', level.id);
      return [];
    }
    /* The open day comes after the last boss, on the next thing you clear. */
    if (ending === 'last-boss' && arc.isTold(record, 'the-week-before')) {
      if (beat('finale')) ending = 'open-day';
    }
    return [];
  }

  function init() {
    load();
    app.on('level', onLevel);
    app.on('run', onRun);

    document.addEventListener('splice:grants', function (ev) {
      if (!ev.detail || !ev.detail.review) return;
      record = arc.noteTerm(record);
      save();
      beat('term', arc.sanitise(record).terms);
    });
    document.addEventListener('splice:rivalry', function (ev) {
      if (!ev.detail || !ev.detail.finale) return;
      beat('glow-off');
    });
    document.addEventListener('splice:profile', function () { load(); });

    const close = document.getElementById('arc-close');
    if (close) {
      close.addEventListener('click', function () {
        const box = dialog();
        if (!box) return;
        if (typeof box.close === 'function') box.close();
        else box.removeAttribute('open');
      });
    }
    const open = document.getElementById('arc-open');
    if (open) {
      open.addEventListener('click', function () {
        const list = arc.told(record);
        show(list.length ? list[list.length - 1] : arc.BEATS[0]);
      });
    }

    ns.storyline = {
      premise: arc.PREMISE,
      told: function () { return arc.told(record); },
      progress: function () { return arc.progress(record); },
      show: function (id) {
        const found = arc.beatById(id);
        if (found) show(found);
        return !!found;
      },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
