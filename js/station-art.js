/*
 * Splice: the station surfaces, as geometry. Plain data and pure functions, no DOM.
 *
 * When you walk up to a bench the camera moves in and the bench's own surface is drawn
 * over the room: drawer fronts along the top, the open drawer's pieces below them, and
 * the DNA rail across the middle. This file works out where all of that sits and what
 * is under the pointer, so the drawing and the dragging can be tested without a canvas.
 *
 * Everything is in room pixels, measured from the top left of the surface, so the view
 * can place it at any zoom.
 *
 * A piece's silhouette follows the notation working biologists already use: a bent
 * arrow starts, an arrow block makes, a T stops. Each is a polygon in a 20 by 12 box,
 * drawn in the part family's colour by js/station-view.js.
 *
 * Depends on js/stations.js, and never touches window, document or storage.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const stations = isNode ? require('./stations.js') : globalThis.Splice.stations;
  const api = factory(stations);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.stationArt = api;
  }
})(function (stations) {
  'use strict';

  /* The bench surface, in room pixels. Wider than tall, like a benchtop seen from above. */
  const SURFACE = Object.freeze({ w: 208, h: 128 });

  const PIECE = Object.freeze({ w: 20, h: 12 });
  const DRAWER = Object.freeze({ w: 36, h: 22, gap: 4, top: 6 });
  const TRAY = Object.freeze({ top: 34, h: 32, gap: 3, left: 8 });
  const RAIL = Object.freeze({ top: 84, h: 16, left: 12, right: 12 });

  /*
   * The silhouettes, as polygons in a PIECE-sized box. A point is [x, y] in piece
   * pixels. They are drawn filled, then outlined in a darker shade of the same hue.
   */
  const SHAPES = Object.freeze({
    /* a bent arrow: a low stem that rises and points right */
    tab: Object.freeze([[0, 7], [0, 11], [13, 11], [13, 4], [20, 4], [13, 0], [13, 3], [11, 3], [11, 7]]),
    /* a small knob, a dial seen edge on */
    knob: Object.freeze([[4, 3], [16, 3], [16, 9], [12, 12], [8, 12], [4, 9]]),
    /* an arrow block: the body of a gene, pointing the way it reads */
    block: Object.freeze([[0, 1], [14, 1], [20, 6], [14, 11], [0, 11]]),
    /* a flag on a short post */
    flag: Object.freeze([[2, 0], [14, 0], [14, 6], [2, 6], [2, 12], [0, 12], [0, 0]]),
    /* a T: the stop */
    cap: Object.freeze([[2, 0], [18, 0], [18, 4], [12, 4], [12, 12], [8, 12], [8, 4], [2, 4]]),
  });

  function shapeFor(role) {
    return SHAPES[stations.shapeOf(role)] || SHAPES.block;
  }

  /* --------------------------------------------------------------- the layout */

  /*
   * Where everything sits. `drawers` is what stations.drawers() returned, `open` the
   * role whose tray is showing, and `rail` the list of part ids on the rail.
   */
  function layout(drawers, open, rail) {
    const fronts = drawers.map(function (d, i) {
      return {
        role: d.role,
        shut: d.shut,
        label: d.label,
        x: DRAWER.gap + i * (DRAWER.w + DRAWER.gap),
        y: DRAWER.top,
        w: DRAWER.w,
        h: DRAWER.h,
      };
    });
    const showing = drawers.find(function (d) { return d.role === open && !d.shut; }) || null;
    const tray = (showing ? showing.parts : []).map(function (id, i) {
      return {
        id: id,
        role: showing.role,
        from: 'tray',
        index: i,
        x: TRAY.left + i * (PIECE.w + TRAY.gap),
        y: TRAY.top + (TRAY.h - PIECE.h) / 2,
        w: PIECE.w,
        h: PIECE.h,
      };
    });
    const onRail = rail.map(function (id, i) {
      return {
        id: id,
        role: stations.roleOf(id),
        from: 'rail',
        index: i,
        x: RAIL.left + i * PIECE.w,
        y: RAIL.top + (RAIL.h - PIECE.h) / 2,
        w: PIECE.w,
        h: PIECE.h,
      };
    });
    return {
      surface: { w: SURFACE.w, h: SURFACE.h },
      fronts: fronts,
      open: showing ? showing.role : null,
      tray: tray,
      rail: onRail,
      railLine: { x: RAIL.left, y: RAIL.top, w: SURFACE.w - RAIL.left - RAIL.right, h: RAIL.h },
    };
  }

  function inside(box, x, y) {
    return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
  }

  /* The piece under a point, tray or rail, or null. The rail is searched first,
     because a piece being dragged along it sits over the tray behind. */
  function hitPiece(lay, x, y) {
    for (const p of lay.rail) if (inside(p, x, y)) return p;
    for (const p of lay.tray) if (inside(p, x, y)) return p;
    return null;
  }

  /* The drawer front under a point, or null. */
  function hitFront(lay, x, y) {
    for (const f of lay.fronts) if (inside(f, x, y)) return f;
    return null;
  }

  /*
   * The gap on the rail a drop at this x lands in: 0 in front of the first piece, one
   * past the last for the end. Snaps to whichever gap the point is nearest.
   */
  function slotAt(lay, x) {
    const n = lay.rail.length;
    const at = Math.round((x - RAIL.left) / PIECE.w);
    return Math.max(0, Math.min(n, at));
  }

  /* Is a point over the rail at all? A drop anywhere else puts the piece back. */
  function overRail(lay, x, y) {
    const line = lay.railLine;
    return x >= line.x - PIECE.w && x < line.x + line.w + PIECE.w
      && y >= line.y - PIECE.h && y < line.y + line.h + PIECE.h;
  }

  /*
   * The letterboxed rect the surface gets inside a box of this size (the canvas): as
   * big as fits at a whole-number scale, centred, and never past the edges.
   */
  function fit(box) {
    const scale = Math.max(1, Math.floor(Math.min(box.w / SURFACE.w, box.h / SURFACE.h)));
    const w = SURFACE.w * scale;
    const h = SURFACE.h * scale;
    return {
      scale: scale,
      w: Math.min(w, box.w),
      h: Math.min(h, box.h),
      x: Math.max(0, Math.round((box.w - w) / 2)),
      y: Math.max(0, Math.round((box.h - h) / 2)),
    };
  }

  return {
    SURFACE, PIECE, DRAWER, TRAY, RAIL, SHAPES,
    shapeFor, layout, hitPiece, hitFront, slotAt, overRail, fit, inside,
  };
});
