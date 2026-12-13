/*
 * Strand joins: which neighbouring pieces lock together on the bench, and the snap when
 * a piece goes in. It reads only the strip's DOM (the classes app.js gives each block),
 * so it decides no biology: a join reads right when the second piece is what a cell
 * expects after the first. Pieces still go in any order; a wrong neighbour just sits
 * loose, and the cell shows what that does when it runs.
 *
 *   Splice.strandJoins.reads(a, b) -> true when role b may follow role a
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});

  const ROLES = ['promoter', 'rbs', 'cds', 'terminator'];
  /* Start then Volume then Make then Stop; a second Volume and Make after a Make is an
     operon; a Stop can be doubled, and a new Start may follow a Stop. */
  const NEXT = {
    promoter: ['rbs'],
    rbs: ['cds'],
    cds: ['terminator', 'rbs'],
    terminator: ['terminator', 'promoter'],
  };

  function reads(a, b) { return !!(NEXT[a] && NEXT[a].indexOf(b) >= 0); }

  function roleOf(block) {
    for (const r of ROLES) if (block.classList.contains('block-' + r)) return r;
    return null;
  }

  function sig(block) { return (roleOf(block) || block.className) + '|' + (block.title || ''); }

  let before = [];

  function mark(strip) {
    const wraps = [].slice.call(strip.querySelectorAll('.block-wrap'));
    const blocks = wraps.map(function (w) { return w.querySelector('.block'); });
    const now = blocks.map(function (b) { return b ? sig(b) : ''; });
    /* One piece more than last time: the first place the two lists differ is the new one. */
    let fresh = -1;
    if (now.length === before.length + 1) {
      fresh = now.length - 1;
      for (let i = 0; i < before.length; i++) if (now[i] !== before[i]) { fresh = i; break; }
    }
    wraps.forEach(function (w, i) {
      w.classList.remove('is-locked', 'is-loose', 'is-snapping');
      const prev = i > 0 && blocks[i - 1] ? roleOf(blocks[i - 1]) : null;
      const role = blocks[i] ? roleOf(blocks[i]) : null;
      if (!prev || !role) return;
      w.classList.add(reads(prev, role) ? 'is-locked' : 'is-loose');
    });
    if (fresh >= 0 && wraps[fresh]) {
      const w = wraps[fresh];
      /* The next piece along locks onto this one too, so it bites with it. */
      void w.offsetWidth;
      w.classList.add('is-snapping');
      if (wraps[fresh + 1]) wraps[fresh + 1].classList.add('is-snapping');
      setTimeout(function () { w.classList.remove('is-snapping'); if (wraps[fresh + 1]) wraps[fresh + 1].classList.remove('is-snapping'); }, 500);
    }
    before = now;
  }

  function watch() {
    const strip = document.getElementById('strip');
    if (!strip || typeof MutationObserver === 'undefined') return;
    new MutationObserver(function () { mark(strip); }).observe(strip, { childList: true });
    mark(strip);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch);
    else watch();
  }

  ns.strandJoins = { reads: reads };
  if (typeof module !== 'undefined' && module.exports) module.exports = ns.strandJoins;
})();
