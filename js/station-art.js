/*
 * Splice: the station close-ups, as geometry. Plain data and pure functions, no DOM.
 *
 * The room is seen from above, but a bench is seen FROM THE FRONT: walk up to one and
 * the camera moves in and you are standing at it, looking at the wall behind, the big
 * lit screen at eye level, the benchtop, and the drawers under it. Glassware, screens
 * and the rail all read properly from the front and look like nothing from above.
 *
 * This file works out where all of that sits and what is under the pointer, so the
 * drawing and the dragging can be tested without a canvas. Everything is in surface
 * pixels, measured from the top left, and the surface is the size of the room canvas so
 * it fills the view exactly.
 *
 * A piece's silhouette follows the notation working biologists already use: a bent
 * arrow starts, an arrow block makes, a T stops. Each is a polygon in a 20 by 12 box.
 *
 * Depends on js/stations.js, and never touches the browser or storage.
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

  /* The size of the room canvas, so a close-up fills the view with nothing left over. */
  const SURFACE = Object.freeze({ w: 384, h: 256 });

  const PIECE = Object.freeze({ w: 30, h: 18 });

  /* The lit screen on the wall at eye level: the rail lives in it, and it is the
     brightest thing you can see, because it is the thing you are building. */
  const SCREEN = Object.freeze({ x: 30, y: 26, w: 294, h: 76 });
  const RAIL = Object.freeze({ x: 42, y: 52, w: 270, h: 22 });

  /* The benchtop, seen edge on, and the apron of drawers beneath it. */
  const BENCH = Object.freeze({ y: 160, h: 12 });
  const APRON = Object.freeze({ y: 172, h: 52 });
  const DRAWER = Object.freeze({ w: 62, h: 36, gap: 6, top: 180 });

  /* Where the open drawer's pieces stand, on the benchtop in front of you. */
  const TRAY = Object.freeze({ y: 142, left: 24, gap: 14 });

  /* The note, pinned on the wall to the right of the screen. */
  const NOTE = Object.freeze({ x: 332, y: 22, w: 38 });

  /*
   * The silhouettes, as polygons in a PIECE-sized box. A point is [x, y] in piece
   * pixels. They are drawn filled, then outlined in a darker shade of the same hue.
   */
  const SHAPES = Object.freeze({
    /* a bent arrow: a low stem that rises and points right */
    tab: Object.freeze([[0, 11], [0, 17], [19, 17], [19, 6], [30, 6], [19, 0], [19, 4], [16, 4], [16, 11]]),
    /* a small knob, a dial seen edge on */
    knob: Object.freeze([[6, 4], [24, 4], [24, 13], [18, 18], [12, 18], [6, 13]]),
    /* an arrow block: the body of a gene, pointing the way it reads */
    block: Object.freeze([[0, 2], [21, 2], [30, 9], [21, 17], [0, 17]]),
    /* a flag on a short post */
    flag: Object.freeze([[3, 0], [21, 0], [21, 9], [3, 9], [3, 18], [0, 18], [0, 0]]),
    /* a T: the stop */
    cap: Object.freeze([[3, 0], [27, 0], [27, 6], [18, 6], [18, 18], [12, 18], [12, 6], [3, 6]]),
  });

  function shapeFor(role) {
    return SHAPES[stations.shapeOf(role)] || SHAPES.block;
  }

  /* --------------------------------------------------------------- the layout */

  /*
   * Where everything sits. `drawers` is what stations.drawers() returned, `open` the
   * role whose drawer is pulled out, and `rail` the list of part ids on the rail.
   */
  function layout(drawers, open, rail) {
    const span = drawers.length * DRAWER.w + (drawers.length - 1) * DRAWER.gap;
    const left = Math.round((SURFACE.w - span) / 2);
    const fronts = drawers.map(function (d, i) {
      return {
        role: d.role,
        shut: d.shut,
        label: d.label,
        x: left + i * (DRAWER.w + DRAWER.gap),
        y: DRAWER.top,
        w: DRAWER.w,
        h: DRAWER.h,
        /* an open drawer is pulled out, so it sits lower and casts further */
        out: d.role === open && !d.shut,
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
        y: TRAY.y,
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
        x: RAIL.x + i * PIECE.w,
        y: RAIL.y + (RAIL.h - PIECE.h) / 2,
        w: PIECE.w,
        h: PIECE.h,
      };
    });
    return {
      surface: { w: SURFACE.w, h: SURFACE.h },
      screen: SCREEN,
      bench: { x: 0, y: BENCH.y, w: SURFACE.w, h: BENCH.h },
      fronts: fronts,
      open: showing ? showing.role : null,
      tray: tray,
      rail: onRail,
      railLine: { x: RAIL.x, y: RAIL.y, w: RAIL.w, h: RAIL.h },
      note: { x: NOTE.x, y: NOTE.y, w: NOTE.w },
    };
  }

  function inside(box, x, y) {
    return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
  }

  /* The piece under a point, rail or tray, or null. The rail is searched first,
     because a piece being dragged along it sits over whatever is behind. */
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
    const at = Math.round((x - RAIL.x) / PIECE.w);
    return Math.max(0, Math.min(n, at));
  }

  /* Is a point over the screen the rail lives in? A drop anywhere else puts it back. */
  function overRail(lay, x, y) {
    return inside(lay.screen, x, y);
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
    SURFACE, PIECE, SCREEN, RAIL, BENCH, APRON, DRAWER, TRAY, NOTE, SHAPES,
    shapeFor, layout, hitPiece, hitFront, slotAt, overRail, fit, inside,
  };
});
