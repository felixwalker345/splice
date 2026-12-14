/*
 * Splice: the Listen button under the cell.
 *
 * Switch it on and every run plays as a tune while it animates (js/sonify.js writes
 * the tune, js/audio.js plays it). Pressing Play on the replay plays the tune again
 * from the moment shown, so the picture and the music stay together. The choice is
 * remembered.
 *
 * Whether Listen is on or not, the level music follows the cell after every run
 * (Splice.audio.setCellLayer): brighter cell, brighter music, in the glow's colour. It listens for 'splice:run' and reads Splice.app, so app.js is untouched.
 */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const KEY = 'splice.listen.v1';
  let on = false;
  let last = null; /* the last run's result */
  let button = null;
  let note = null;
  let noteTimer = null;

  function ns() { return globalThis.Splice || {}; }

  function read() {
    try { return globalThis.localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
  }
  function write() {
    try { globalThis.localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* private mode */ }
  }

  function seconds() {
    const app = ns().app;
    const ms = app && app.animationMs ? app.animationMs() : 9000;
    return ms > 0 ? ms / 1000 : 9;
  }

  function calm() { return document.documentElement.classList.contains('calm'); }

  function scrubAt() {
    const scrub = document.getElementById('replay-scrub');
    if (!scrub) return 0;
    const v = Number(scrub.value) / Number(scrub.max || 1000);
    return v >= 1 ? 0 : v;
  }

  function play(from) {
    const audio = ns().audio;
    const sonify = ns().sonify;
    if (!audio || !sonify || !last) return;
    if (audio.isMuted && audio.isMuted()) audio.setMuted(false); /* they asked to hear it */
    const s = sonify.score(last, { seconds: seconds(), calm: calm() });
    const lasts = audio.playScore(s, { from: from || 0 });
    showNote(sonify.describe(s), lasts);
  }

  function stop() {
    const audio = ns().audio;
    if (audio && audio.stopScore) audio.stopScore();
    showNote('', 0);
  }

  function showNote(text, lasts) {
    if (!note) return;
    globalThis.clearTimeout(noteTimer);
    note.textContent = text;
    note.hidden = !text;
    if (button) button.classList.toggle('is-playing', !!text);
    if (text && lasts > 0) noteTimer = globalThis.setTimeout(function () { showNote('', 0); }, lasts * 1000);
  }

  function render() {
    if (!button) return;
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('is-on', on);
  }

  function mount() {
    const bar = document.querySelector('#replay .replay-bar');
    if (!bar || document.getElementById('listen')) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'listen';
    button.className = 'btn btn-quiet replay-btn listen-btn';
    button.title = 'Hear the run as music';
    button.innerHTML = '<span class="listen-note-icon" aria-hidden="true">&#9835;</span> Listen';
    bar.appendChild(button);
    note = document.createElement('p');
    note.className = 'listen-line';
    note.id = 'listen-line';
    note.hidden = true;
    note.setAttribute('aria-live', 'polite');
    bar.parentNode.insertBefore(note, bar.nextSibling);
    on = read();
    render();

    button.addEventListener('click', function () {
      on = !on;
      write();
      render();
      if (!on) { stop(); return; }
      if (!last) return;
      /* Replay the run from the start with its tune, so they arrive together. */
      const scrub = document.getElementById('replay-scrub');
      const playBtn = document.getElementById('replay-play');
      const app = ns().app;
      if (scrub && playBtn && app && !app.isRunning()) {
        scrub.value = '0';
        scrub.dispatchEvent(new Event('input'));
        playBtn.click(); /* its own listener below starts the tune */
      } else {
        play(0);
      }
    });

    const playBtn = document.getElementById('replay-play');
    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (!on) return;
        const from = scrubAt();
        /* app.js's handler runs first; after it, the replay is either running or paused. */
        globalThis.setTimeout(function () {
          const app = ns().app;
          if (app && app.isRunning && app.isRunning()) play(from);
          else stop();
        }, 0);
      });
    }
    const scrub = document.getElementById('replay-scrub');
    if (scrub) scrub.addEventListener('input', function (e) { if (e.isTrusted) stop(); });
  }

  /* What the level music should take from a run: how bright, which colour, a clock or not. */
  function layerFor(result) {
    const sonify = ns().sonify;
    const parts = ns().parts;
    if (!sonify || !parts || !result || !result.final) return null;
    let best = null;
    let level = 0;
    for (const name of Object.keys(result.final)) {
      const cds = parts.PARTS.find(function (p) { return p.type === 'cds' && p.protein === name; });
      if (cds && cds.reporter && result.final[name] > level) { level = result.final[name]; best = cds.colour; }
    }
    const beat = (result.species || []).some(function (name) {
      return sonify.swings((result.series || {})[name], sonify.STEPS).length > 0;
    });
    return { glow: sonify.loudness(level), colour: best || 'green', beat: beat, calm: calm() };
  }

  function follow(result) {
    const audio = ns().audio;
    if (audio && audio.setCellLayer) audio.setCellLayer(result ? layerFor(result) : null);
  }

  /* ------------------------------------------------ tune requests (problem board) */

  let tuneProblem = null; /* the tune request on the bench, if any */

  /* Play the tune a tune request asks for. */
  function playTarget(problem) {
    const audio = ns().audio;
    const problems = ns().problems;
    const sonify = ns().sonify;
    const target = problems && problems.tuneOf ? problems.tuneOf(problem) : null;
    if (!audio || !sonify || !target) return 0;
    if (audio.isMuted && audio.isMuted()) audio.setMuted(false);
    const s = sonify.score(target.run, { seconds: seconds(), calm: calm() });
    const lasts = audio.playScore(s);
    showNote('The tune to match.', lasts);
    return lasts;
  }

  function targetButton(level) {
    const old = document.getElementById('listen-target');
    if (old) old.remove();
    const problems = ns().problems;
    tuneProblem = level && level.problem && problems ? problems.problemById(level.problem) : null;
    if (!tuneProblem || !tuneProblem.tune) { tuneProblem = null; return; }
    const goal = document.getElementById('lesson-goal');
    if (!goal) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'listen-target';
    b.className = 'btn btn-small listen-target';
    b.innerHTML = '<span aria-hidden="true">&#9835;</span> Hear the tune';
    const problem = tuneProblem;
    b.addEventListener('click', function () { playTarget(problem); });
    goal.parentNode.insertBefore(b, goal.nextSibling);
  }

  document.addEventListener('splice:run', function (event) {
    last = event.detail && event.detail.result;
    follow(last);
    if (!last) { stop(); return; }
    /* A tune request is judged by ear, so its runs always play. */
    if (on || tuneProblem) play(0);
  });

  /* A new level starts with the plain level music again. */
  function hookLevel() {
    const app = ns().app;
    if (app && app.on) {
      app.on('level', function (payload) {
        last = null;
        follow(null);
        stop();
        targetButton(payload && payload.level);
      });
    }
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.listen = { playTarget: playTarget, isOn: function () { return on; } };

  hookLevel();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
