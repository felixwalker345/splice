/*
 * Splice: the two pixel sizes (Felix's pixel-art check, 2026-12-14).
 *
 * Every piece of pixel art is drawn at a whole number of screen pixels per art pixel,
 * nearest-neighbour, and there are only two sizes:
 *
 *   the world pixel  the walk-around rooms and campus, set by js/world-view.js fit():
 *                    2 CSS px on a laptop (whole device pixels on any screen)
 *   the UI pixel     everything drawn over or beside the world: frames, sparks, the
 *                    title sign, the creator, the scope, the creature: 3 CSS px, kept
 *                    as the CSS custom property --px
 *
 * The sky behind the world is one painting (480 by 270), so it takes the smallest whole
 * scale that still covers the window (cover()). Nothing is stretched by a fraction.
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const UI_CSS = 3;

  function dpr() { return (globalThis.devicePixelRatio || 1); }
  /* CSS px that land on a whole number of device pixels, nearest to `css`. */
  function whole(css, ratio) {
    const r = ratio || dpr();
    return Math.max(1, Math.round(css * r)) / r;
  }
  function ui(ratio) { return whole(UI_CSS, ratio); }
  /* The smallest whole scale (in CSS px per art px) at which a w by h picture covers vw by vh. */
  function cover(w, h, vw, vh, ratio) {
    const r = ratio || dpr();
    return Math.max(1, Math.ceil(Math.max(vw / w, vh / h) * r - 1e-6)) / r;
  }

  function apply() {
    const root = globalThis.document && globalThis.document.documentElement;
    if (root) root.style.setProperty('--px', ui() + 'px');
  }

  const api = { UI_CSS: UI_CSS, whole: whole, ui: ui, cover: cover, apply: apply };
  ns.pixelScale = api;
  if (globalThis.document && globalThis.addEventListener) {
    apply();
    globalThis.addEventListener('resize', apply);
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
