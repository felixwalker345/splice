/*
 * Splice: sharing builds on the bench.
 *
 * Copy (the button or Ctrl+C) already puts a stretch on the game's own clipboard. This
 * puts the same stretch on the computer's clipboard as a share code from
 * js/sharecode.js, as a link when the game is on the web. Pasting a code (Ctrl+V) on any
 * bench lays the build down, and opening the game from a link holding one offers it
 * when the bench comes up. No server: the code is the build.
 *
 * Touches no app.js state: it listens for 'splice:copied' and the paste event, and
 * hands builds over through Splice.app.setClipboard.
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  if (!doc) return;

  let toldOnce = false;
  let waiting = '';

  function ns() {
    return globalThis.Splice || {};
  }

  function known(id) {
    const parts = ns().parts;
    return !!(parts && parts.getPart(id));
  }

  function nameOf(id) {
    const parts = ns().parts;
    const app = ns().app;
    const part = parts && parts.getPart(id);
    if (!part) return id;
    return app && app.naming && app.naming() === 'lab' ? part.lab : part.plain;
  }

  /*
   * The build a decoded code stands for here: a friend's made parts are kept first, and
   * renamed if this shelf already uses their code. Null when they cannot be kept.
   */
  function partsOf(got) {
    if (!got.own || !got.own.length) return got.parts;
    const made = ns().registryUI;
    const map = made && made.adopt(got.own);
    if (!map) return null;
    return got.parts.map(function (id) { return map[id] || id; });
  }

  function toast(title, line) {
    const lab = ns().lab;
    if (lab && lab.toast) lab.toast(title, line);
  }

  function inField() {
    const tag = doc.activeElement ? doc.activeElement.tagName : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function onBench() {
    const app = ns().app;
    return !!(app && app.onBench && app.onBench());
  }

  /* Copying a stretch writes its code where any other program can paste it. */
  doc.addEventListener('splice:copied', function (event) {
    const share = ns().sharecode;
    const ids = event.detail && event.detail.ids;
    if (!share || !ids || !ids.length) return;
    const made = ns().registryUI;
    const text = share.link(share.encode(ids, made && made.ownOf), globalThis.location);
    const clip = globalThis.navigator && globalThis.navigator.clipboard;
    if (!text || !clip || !clip.writeText) return;
    clip.writeText(text).then(function () {
      if (toldOnce) return;
      toldOnce = true;
      toast('Share code copied', 'Paste it to a friend, or onto any bench.');
    }, function () { /* no clipboard here: the in-game copy still works */ });
  });

  /*
   * Ctrl+V on the bench. The game pastes its own clipboard a moment later, so a code
   * found here only has to be handed over first.
   */
  doc.addEventListener('paste', function (event) {
    const share = ns().sharecode;
    const app = ns().app;
    if (!share || !app || !app.setClipboard || !onBench() || inField()) return;
    const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    const got = share.decode(text, known);
    const ids = got.ok ? partsOf(got) : null;
    if (ids) {
      app.setClipboard(ids);
      event.preventDefault();
    } else if (got.error !== 'none') {
      toast('Code not pasted', share.refusal(got) || 'Your shelf of made parts is full.');
    }
  });

  /* ---------------------------------------------------- arriving by link */

  function clearHash() {
    const h = globalThis.history;
    const loc = globalThis.location;
    if (h && h.replaceState && loc) h.replaceState(null, '', loc.pathname + loc.search);
  }

  function offer() {
    const share = ns().sharecode;
    const app = ns().app;
    const lab = ns().lab;
    if (!waiting || !share || !app || !app.setClipboard || !onBench()) return;
    const code = waiting;
    waiting = '';
    clearHash();
    const got = share.decode(code, known);
    const ids = got.ok ? partsOf(got) : null;
    if (!ids) {
      toast('Shared build not opened', share.refusal(got) || 'Your shelf of made parts is full.');
      return;
    }
    got.parts = ids;
    if (!lab || !lab.show) {
      app.setClipboard(got.parts);
      return;
    }
    const line = doc.createElement('p');
    line.className = 'share-line';
    line.textContent = got.parts.map(nameOf).join(' → ');
    lab.show({
      kind: 'info',
      kicker: 'A shared build',
      title: got.parts.length + (got.parts.length === 1 ? ' part' : ' parts') + ', from a friend',
      body: [line],
      actions: [
        { label: 'Lay it down', primary: true, run: function () { app.setClipboard(got.parts, true); } },
        { label: 'Keep for Paste', run: function () { app.setClipboard(got.parts); } },
      ],
    });
  }

  function boot() {
    const share = ns().sharecode;
    const app = ns().app;
    if (!share || !globalThis.location) return;
    waiting = share.fromHash(globalThis.location.hash || '');
    /* A link pasted into the address bar of a game already open. */
    globalThis.addEventListener('hashchange', function () {
      waiting = share.fromHash(globalThis.location.hash || '') || waiting;
      offer();
    });
    if (app && app.on) app.on('level', function () { if (waiting) globalThis.setTimeout(offer, 300); });
    if (!waiting) return;
    /* The bench may already be up, or come up from the world without a new level. */
    const columns = doc.getElementById('columns');
    if (columns && globalThis.MutationObserver) {
      const watch = new globalThis.MutationObserver(function () {
        if (!waiting) { watch.disconnect(); return; }
        globalThis.setTimeout(offer, 300);
      });
      watch.observe(columns, { attributes: true, attributeFilter: ['hidden'] });
    }
    globalThis.setTimeout(offer, 300);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
