/*
 * Splice: the station close-ups.
 *
 * When you walk up to a bench in the new lab, the camera moves in (js/world-view.js
 * does the moving) and this file draws that bench's own surface over the room: drawer
 * fronts with their handles, the open drawer's pieces, the DNA rail with its direction
 * arrow, and the note pinned beside it that ticks itself as the job comes true.
 *
 * There is no window and no panel. The surface is drawn in room pixels on the world
 * canvas, so the room is still there around the edges and the zoom is the only thing
 * that changed.
 *
 * Where the pieces sit and what the pointer is over is js/station-art.js; what a rail
 * means is js/stations.js; which drawer is open on which beat is js/firstday.js. This
 * file owns the paint and the dragging, and nothing else.
 */
(function (root) {
  'use strict';

  const S = root.Splice || (root.Splice = {});
  const doc = root.document;

  const SAVE_KEY = 'splice.firstday.v1';

  /* The colour a piece takes, by the role it plays: the drawers are colour-coded too. */
  const ROLE_COLOUR = {
    start: 'green',
    loud: 'gold',
    make: 'sky',
    mark: 'orchid',
    stop: 'coral',
  };

  /* A darker partner for each, for the coloured outline the art standard asks for. */
  const ROLE_EDGE = {
    start: 'pine',
    loud: 'rust',
    make: 'navy',
    mark: 'grape',
    stop: 'wine',
  };

  let el = null;              /* the world canvas, once mounted */
  let info = null;            /* how to turn CSS pixels into room pixels */
  let station = null;         /* which station is open, or null */
  let run = null;             /* the job in hand */
  let lesson = null;          /* the first-day state */
  let openDrawer = 'start';
  let drag = null;            /* {id, role, from, index, x, y} while a piece is lifted */
  let wobble = null;          /* {at, x, y, role} a refused drop, for a moment */
  let said = [];              /* lines showing on the surface now */
  let idleAt = 0;

  function art() { return S.stationArt; }
  function parts() { return S.parts; }
  function hex(name) {
    const pal = S.pixel && S.pixel.ENDESGA32;
    return (pal && pal[name]) || '#ffffff';
  }

  /* ----------------------------------------------------------------- the save */

  function load() {
    try {
      return JSON.parse(root.localStorage.getItem(SAVE_KEY) || 'null');
    } catch (err) {
      return null;
    }
  }

  function keep() {
    try {
      root.localStorage.setItem(SAVE_KEY, JSON.stringify(S.firstday.save(lesson)));
    } catch (err) { /* a full or blocked store is not worth stopping the lesson for */ }
  }

  /* --------------------------------------------------------------- the lesson */

  function begin() {
    if (!lesson) lesson = S.firstday.start(load());
    if (!run) run = S.stations.newRun();
    const shown = S.firstday.visible(lesson);
    if (!shown.drawers.includes(openDrawer)) openDrawer = shown.drawers[0];
    said = shown.lines;
  }

  function step(event) {
    const before = lesson;
    lesson = S.firstday.advance(lesson, event);
    if (lesson !== before) {
      const shown = S.firstday.visible(lesson);
      said = shown.lines;
      keep();
      if (S.audio && S.audio.play) S.audio.play('tick');
    }
    idleAt = now();
  }

  function now() { return Date.now() / 1000; }

  /* The drawers this beat has opened, as stations.drawers() entries. */
  function drawers() {
    const open = new Set(S.firstday.visible(lesson).drawers);
    /* Lesson one hands out one part per role; outside it, everything the player owns. */
    const unlocked = ownedParts();
    return S.stations.drawers({ unlocked: unlocked }).map(function (d) {
      if (open.has(d.role)) return d;
      return { role: d.role, shape: d.shape, label: null, parts: [], shut: true };
    });
  }

  function ownedParts() {
    const app = S.app;
    if (app && app.unlockedParts) return app.unlockedParts();
    /* Lesson one's three pieces, which are also the first three any save owns. */
    return ['J23119', 'GFP', 'B0015'];
  }

  function lay() {
    return art().layout(drawers(), openDrawer, run.rail);
  }

  /* ---------------------------------------------------------------- the paint */

  /* A filled polygon with the coloured outline, cast shadow and glint the art asks for. */
  function piece(ctx, x, y, role, lifted) {
    const poly = art().shapeFor(role);
    const fill = hex(ROLE_COLOUR[role] || 'paper');
    const edge = hex(ROLE_EDGE[role] || 'slate');
    if (lifted) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = hex('ink');
      path(ctx, poly, x + 2, y + 3);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = hex('ink');
      path(ctx, poly, x + 1, y + 1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    path(ctx, poly, x, y);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = edge;
    ctx.stroke();
    /* top-left light: a one-pixel glint */
    ctx.fillStyle = hex('white');
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x + 3, y + 2, 2, 1);
    ctx.globalAlpha = 1;
  }

  function path(ctx, poly, x, y) {
    ctx.beginPath();
    ctx.moveTo(x + poly[0][0], y + poly[0][1]);
    for (let i = 1; i < poly.length; i += 1) ctx.lineTo(x + poly[i][0], y + poly[i][1]);
    ctx.closePath();
  }

  function label(ctx, text, x, y, colour) {
    ctx.font = '8px "Tiny5", monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = hex('ink');
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = hex(colour || 'paper');
    ctx.fillText(text, x, y);
  }

  /* The benchtop the whole surface sits on: painted wood, brass trim, a contact shadow. */
  function benchtop(ctx, w, h) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(2, 4, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex('umber');
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = hex('leather');
    for (let y = 2; y < h; y += 7) ctx.fillRect(1, y, w - 2, 5);
    ctx.fillStyle = hex('fawn');
    for (let y = 2; y < h; y += 7) ctx.fillRect(1, y, w - 2, 1);
    ctx.strokeStyle = hex('gold');
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
    ctx.fillStyle = hex('plum');
    ctx.fillRect(0, h - 2, w, 2);
  }

  function drawer(ctx, front) {
    const body = front.shut ? 'slate' : 'steel';
    ctx.fillStyle = hex('ink');
    ctx.globalAlpha = 0.3;
    ctx.fillRect(front.x + 1, front.y + 2, front.w, front.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex(body);
    ctx.fillRect(front.x, front.y, front.w, front.h);
    ctx.fillStyle = hex(front.shut ? 'panel' : 'mist');
    ctx.fillRect(front.x, front.y, front.w, 1);
    ctx.strokeStyle = hex('panel');
    ctx.lineWidth = 1;
    ctx.strokeRect(front.x + 0.5, front.y + 0.5, front.w - 1, front.h - 1);
    /* a brass handle, and two screws */
    ctx.fillStyle = hex('gold');
    ctx.fillRect(front.x + front.w / 2 - 5, front.y + front.h - 6, 10, 2);
    ctx.fillStyle = hex('tan');
    ctx.fillRect(front.x + 3, front.y + 3, 1, 1);
    ctx.fillRect(front.x + front.w - 4, front.y + 3, 1, 1);
    if (front.shut) return;
    if (front.role === openDrawer) {
      ctx.strokeStyle = hex('lemon');
      ctx.strokeRect(front.x - 0.5, front.y - 0.5, front.w + 1, front.h + 1);
    }
    if (front.label) label(ctx, front.label, front.x + 3, front.y + 4, 'white');
  }

  function rail(ctx, line) {
    ctx.fillStyle = hex('slate');
    ctx.fillRect(line.x, line.y, line.w, line.h);
    ctx.fillStyle = hex('steel');
    ctx.fillRect(line.x, line.y, line.w, 1);
    ctx.fillStyle = hex('panel');
    ctx.fillRect(line.x, line.y + line.h - 1, line.w, 1);
    /* the direction arrow: this is the way the rail reads */
    const y = line.y + line.h + 4;
    ctx.fillStyle = hex('mist');
    ctx.fillRect(line.x, y, line.w - 5, 1);
    ctx.beginPath();
    ctx.moveTo(line.x + line.w - 6, y - 3);
    ctx.lineTo(line.x + line.w, y + 0.5);
    ctx.lineTo(line.x + line.w - 6, y + 4);
    ctx.closePath();
    ctx.fill();
  }

  function note(ctx, w) {
    const shown = S.firstday.visible(lesson).note;
    const x = w - 70;
    const y = 6;
    const h = 14 + shown.lines.length * 9;
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(x + 2, y + 3, 64, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex('sand');
    ctx.fillRect(x, y, 64, h);
    ctx.strokeStyle = hex('blush');
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, 63, h - 1);
    /* the pin */
    ctx.fillStyle = hex('red');
    ctx.fillRect(x + 30, y + 1, 3, 3);
    label(ctx, shown.title, x + 4, y + 5, 'plum');
    shown.lines.forEach(function (line, i) {
      const ly = y + 15 + i * 9;
      const ticked = i < shown.ticked;
      if (ticked) {
        ctx.strokeStyle = hex('moss');
        ctx.beginPath();
        ctx.moveTo(x + 4, ly + 4);
        ctx.lineTo(x + 6, ly + 6);
        ctx.lineTo(x + 9, ly + 1);
        ctx.stroke();
      } else {
        ctx.strokeStyle = hex('mist');
        ctx.strokeRect(x + 4.5, ly + 1.5, 4, 4);
      }
      label(ctx, line, x + 12, ly, ticked ? 'umber' : 'steel');
    });
  }

  function speech(ctx, w, h) {
    if (!said.length) return;
    const lines = said[0].lines;
    const who = said[0].who === 'ode' ? 'Professor Ode' : 'Mirren';
    const boxH = 10 + lines.length * 9;
    const y = h - boxH - 4;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(4, y, w - 8, boxH);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hex('steel');
    ctx.lineWidth = 1;
    ctx.strokeRect(4.5, y + 0.5, w - 9, boxH - 1);
    label(ctx, who, 8, y + 2, 'lemon');
    lines.forEach(function (line, i) {
      label(ctx, line, 8, y + 11 + i * 9, 'paper');
    });
  }

  /*
   * Draw the whole surface. `at` is where its top left sits in room pixels; the caller
   * has already set the room transform, so everything here is in room pixels.
   */
  function draw(ctx, at) {
    if (!station || !lesson) return;
    const layout = lay();
    ctx.save();
    ctx.translate(at.x, at.y);
    benchtop(ctx, layout.surface.w, layout.surface.h);
    for (const front of layout.fronts) drawer(ctx, front);
    rail(ctx, layout.railLine);
    for (const p of layout.tray) if (!drag || drag.from !== 'tray' || drag.index !== p.index) piece(ctx, p.x, p.y, p.role, false);
    for (const p of layout.rail) if (!drag || drag.from !== 'rail' || drag.index !== p.index) piece(ctx, p.x, p.y, p.role, false);
    if (wobble && now() - wobble.at < 0.3) {
      const shift = Math.round(Math.sin((now() - wobble.at) * 60) * 2);
      piece(ctx, wobble.x + shift, wobble.y, wobble.role, false);
    }
    if (drag) piece(ctx, drag.x - art().PIECE.w / 2, drag.y - art().PIECE.h / 2, drag.role, true);
    note(ctx, layout.surface.w);
    speech(ctx, layout.surface.w, layout.surface.h);
    ctx.restore();
  }

  /* --------------------------------------------------------------- the pointer */

  /* A pointer event's position in surface pixels, or null if it is off the surface. */
  function at(event) {
    if (!info || !el) return null;
    const box = el.getBoundingClientRect();
    const roomX = (event.clientX - box.left) / info.css + info.cam.x;
    const roomY = (event.clientY - box.top) / info.css + info.cam.y;
    const origin = info.origin;
    return { x: roomX - origin.x, y: roomY - origin.y };
  }

  function onDown(event) {
    if (!station) return;
    const p = at(event);
    if (!p) return;
    const layout = lay();
    const front = art().hitFront(layout, p.x, p.y);
    if (front && !front.shut) {
      openDrawer = front.role;
      if (S.audio && S.audio.play) S.audio.play('press');
      event.preventDefault();
      return;
    }
    const hit = art().hitPiece(layout, p.x, p.y);
    if (hit) {
      drag = { id: hit.id, role: hit.role, from: hit.from, index: hit.index, x: p.x, y: p.y };
      event.preventDefault();
    }
  }

  function onMove(event) {
    if (!drag) return;
    const p = at(event);
    if (!p) return;
    drag.x = p.x;
    drag.y = p.y;
  }

  function onUp(event) {
    if (!drag) return;
    const held = drag;
    drag = null;
    const p = at(event) || { x: -999, y: -999 };
    const layout = lay();
    if (!art().overRail(layout, p.x, p.y)) {
      if (held.from === 'rail') {
        run = { rail: S.stations.lift(run.rail, held.index), stage: 'building', ids: [] };
        step({ kind: 'lifted', role: held.role });
      }
      return;
    }
    const from = held.from === 'rail'
      ? { rail: S.stations.lift(run.rail, held.index), stage: 'building', ids: [] }
      : run;
    const slot = art().slotAt(layout, p.x);
    const can = S.stations.canPlace(from.rail, held.id, slot);
    if (!can.ok) {
      wobble = { at: now(), x: art().RAIL.left + slot * art().PIECE.w, y: art().RAIL.top + 2, role: held.role };
      if (S.audio && S.audio.play) S.audio.play('thunk');
      step({ kind: 'refused', role: held.role, why: can.why });
      return;
    }
    run = S.stations.place(from, held.id, slot);
    if (S.audio && S.audio.play) S.audio.play('click');
    step({ kind: 'placed', role: held.role });
  }

  /* ----------------------------------------------------------------- the seams */

  function open(which) {
    station = which;
    begin();
    idleAt = now();
  }

  function close() {
    station = null;
    drag = null;
  }

  function isOpen() { return !!station; }
  function current() { return run; }
  function state() { return lesson; }
  function nudge() {
    if (!lesson) return null;
    return S.firstday.nudge(lesson, now() - idleAt);
  }

  /* world-view tells us how to read the pointer each frame. */
  function setInfo(next) { info = next; }

  function mount(canvas) {
    el = canvas;
    if (!el) return;
    el.addEventListener('pointerdown', onDown);
    doc.addEventListener('pointermove', onMove);
    doc.addEventListener('pointerup', onUp);
  }

  S.stationView = {
    ROLE_COLOUR, ROLE_EDGE, SAVE_KEY,
    mount, open, close, isOpen, draw, setInfo, current, state, nudge,
    /* for tests and for the room: start the lesson again from the top */
    restart: function () { lesson = S.firstday.start(null); run = S.stations.newRun(); openDrawer = 'start'; keep(); },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
