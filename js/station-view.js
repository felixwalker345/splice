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
  let warming = 0;       /* seconds left in the incubator */
  let looked = 0;        /* seconds the sample has been under the lens */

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

  /*
   * GREYBOX. Nothing here is trying to be art: flat shapes, clear edges, one colour per
   * job, so the only thing either of us can judge is whether the lesson plays well.
   * It gets drawn properly once it is fun in grey (docs/rules.md, rule 7).
   */

  function path(ctx, poly, x, y) {
    ctx.beginPath();
    ctx.moveTo(x + poly[0][0], y + poly[0][1]);
    for (let i = 1; i < poly.length; i += 1) ctx.lineTo(x + poly[i][0], y + poly[i][1]);
    ctx.closePath();
  }

  function box(ctx, r, fill, edge) {
    ctx.fillStyle = hex(fill);
    ctx.fillRect(r.x, r.y, r.w, r.h);
    if (!edge) return;
    ctx.strokeStyle = hex(edge);
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }

  function label(ctx, text, x, y, colour, size) {
    ctx.font = (size || 8) + 'px "Tiny5", monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = hex(colour || 'paper');
    ctx.fillText(text, x, y);
  }

  /* A piece: its role's silhouette, flat, with a plain outline. */
  function piece(ctx, x, y, role, lifted) {
    const poly = art().shapeFor(role);
    if (lifted) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = hex('ink');
      path(ctx, poly, x + 3, y + 4);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    path(ctx, poly, x, y);
    ctx.fillStyle = hex(ROLE_COLOUR[role] || 'paper');
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = hex(ROLE_EDGE[role] || 'slate');
    ctx.stroke();
  }

  /* A piece waiting on the bench, with its name under it. */
  function trayPiece(ctx, p) {
    const A = art();
    piece(ctx, p.x, p.y, p.role, false);
    const part = parts() && parts().getPart(p.id);
    const name = part ? part.plain : p.id;
    label(ctx, name.length > 11 ? name.slice(0, 11) : name, p.x, p.y - 9, 'mist', 7);
  }

  /* The wall and the benchtop: two flat bands, nothing more. */
  function room(ctx, w, h) {
    const A = art();
    box(ctx, { x: 0, y: 0, w: w, h: A.BENCH.y }, 'panel');
    box(ctx, { x: 0, y: A.BENCH.y, w: w, h: A.BENCH.h }, 'steel');
    box(ctx, { x: 0, y: A.APRON.y, w: w, h: h - A.APRON.y }, 'slate');
  }

  /* The screen the rail lives in. */
  function screen(ctx, r) {
    box(ctx, r, 'abyss', 'steel');
  }

  /*
   * The rail, with an empty slot drawn for every gap a piece could go in, so where to
   * drop is never a guess, and an arrow saying which way it reads.
   */
  function rail(ctx, line, count, hover) {
    const A = art();
    const slots = count + 1;
    for (let i = 0; i < slots; i += 1) {
      const x = line.x + i * A.PIECE.w;
      if (i < count) continue;
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = hex(hover === i ? 'lemon' : 'steel');
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, line.y + 0.5, A.PIECE.w - 1, line.h - 1);
      ctx.setLineDash([]);
    }
    const y = line.y + line.h + 8;
    ctx.fillStyle = hex('steel');
    ctx.fillRect(line.x, y, line.w - 5, 1);
    ctx.beginPath();
    ctx.moveTo(line.x + line.w - 6, y - 3);
    ctx.lineTo(line.x + line.w, y + 0.5);
    ctx.lineTo(line.x + line.w - 6, y + 4);
    ctx.closePath();
    ctx.fill();
  }

  /* The note: the job, and a box per line that ticks itself. */
  function note(ctx, at) {
    const shown = S.firstday.visible(lesson).note;
    const h = 12 + shown.lines.length * 14;
    box(ctx, { x: at.x, y: at.y, w: at.w, h: h }, 'ink', 'steel');
    shown.lines.forEach(function (line, i) {
      const ly = at.y + 8 + i * 14;
      const ticked = i < shown.ticked;
      box(ctx, { x: at.x + 11, y: ly, w: 9, h: 9 }, ticked ? 'green' : 'panel', 'steel');
    });
  }

  /* The job, in as few words as it can be said in (docs/rules.md, rule 10). */
  function brief(ctx, r) {
    label(ctx, S.firstday.visible(lesson).note.title, r.x + 5, r.y + 5, 'lemon');
  }

  function drawer(ctx, front) {
    const y = front.y + (front.out ? 4 : 0);
    box(ctx, { x: front.x, y: y, w: front.w, h: front.h },
      front.shut ? 'panel' : (front.out ? 'navy' : 'slate'),
      front.out ? 'lemon' : 'ink');
    if (front.shut || !front.label) return;
    label(ctx, front.label, front.x + 5, y + 5, 'paper');
  }

  /*
   * The one thing you can do at this station right now, as a box you press. In grey
   * this stands in for handling the thing itself; the words stay inside the budget.
   */
  function actionBox(lay) {
    const A = art();
    const r = { x: Math.round(A.SURFACE.w / 2) - 46, y: A.BENCH.y - 34, w: 92, h: 20 };
    if (station === 'bench') {
      const ready = S.stations.canLift ? S.stations.canLift(run) : hasStop();
      return ready ? Object.assign(r, { label: 'Pick it up', act: 'lift' }) : null;
    }
    if (station === 'incubator') {
      if (warming > 0) return Object.assign(r, { label: 'Warming...', act: null });
      if (run.stage === 'sealed') return Object.assign(r, { label: 'Put it in', act: 'warm' });
      if (run.stage === 'living') return Object.assign(r, { label: 'Take it out', act: 'take' });
      return Object.assign(r, { label: 'Nothing to warm', act: null });
    }
    if (station === 'scope') {
      if (run.stage !== 'living') return Object.assign(r, { label: 'Nothing to look at', act: null });
      return null;
    }
    return null;
  }

  function hasStop() {
    return run.rail.some(function (id) { return S.stations.roleOf(id) === 'stop'; });
  }

  function drawAction(ctx, lay) {
    const r = actionBox(lay);
    if (!r) return;
    box(ctx, r, r.act ? 'navy' : 'panel', r.act ? 'lemon' : 'steel');
    label(ctx, r.label, r.x + 6, r.y + 6, r.act ? 'white' : 'mist');
  }

  function speech(ctx, w, h) {
    if (!said.length) return;
    const lines = said[0].lines;
    const who = said[0].who === 'ode' ? 'Professor Ode' : 'Mirren';
    const boxH = 12 + lines.length * 10;
    const y = h - 22 - boxH;
    box(ctx, { x: 4, y: y, w: w - 8, h: boxH }, 'ink', 'steel');
    label(ctx, who, 8, y + 2, 'lemon');
    lines.forEach(function (line, i) {
      label(ctx, line, 8, y + 12 + i * 10, 'paper');
    });
  }

  /* The incubator, from the front: a box with a door and a light. */
  function drawIncubator(ctx, w, h) {
    const A = art();
    room(ctx, w, h);
    const door = { x: Math.round(w / 2) - 70, y: 40, w: 140, h: 92 };
    box(ctx, door, 'abyss', 'steel');
    /* the light, on while it is warming */
    box(ctx, { x: door.x + door.w - 14, y: door.y + 6, w: 8, h: 8 },
      warming > 0 ? 'red' : 'panel', 'steel');
    if (run.stage === 'living' || warming > 0) {
      const grow = warming > 0 ? 1 - warming / 2.5 : 1;
      box(ctx, { x: door.x + 20, y: door.y + door.h - 20 - Math.round(40 * grow), w: 100, h: Math.round(40 * grow) }, 'pine', 'moss');
    }
    label(ctx, 'The warm box', door.x, door.y - 11, 'mist', 7);
  }

  /* The microscope, from the front: the lens field with the living cell in it. */
  function drawScope(ctx, w, h, t) {
    const A = art();
    room(ctx, w, h);
    const field = { x: Math.round(w / 2) - 110, y: 24, w: 220, h: 110 };
    box(ctx, field, 'ink', 'steel');
    if (run.stage === 'living' && S.cellView) S.cellView.draw(ctx, field, t);
    label(ctx, 'Down the lens', field.x, field.y - 11, 'mist', 7);
  }

  /* Draw the whole close-up, from the front, in grey. */
  function draw(ctx, at) {
    if (!station || !lesson) return;
    const layout = lay();
    const w = layout.surface.w;
    const h = layout.surface.h;
    const t = now();
    ctx.save();
    ctx.translate(at.x, at.y);
    if (station !== 'bench') {
      if (station === 'incubator') drawIncubator(ctx, w, h);
      else drawScope(ctx, w, h, t);
      drawAction(ctx, layout);
      speech(ctx, w, h);
      ctx.restore();
      return;
    }
    room(ctx, w, h);
    screen(ctx, layout.screen);
    brief(ctx, layout.screen);
    rail(ctx, layout.railLine, layout.rail.length, drag ? art().slotAt(layout, drag.x) : -1);
    for (const p of layout.rail) if (!drag || drag.from !== 'rail' || drag.index !== p.index) piece(ctx, p.x, p.y, p.role, false);
    note(ctx, layout.note);
    for (const front of layout.fronts) drawer(ctx, front);
    for (const p of layout.tray) if (!drag || drag.from !== 'tray' || drag.index !== p.index) trayPiece(ctx, p);
    if (wobble && now() - wobble.at < 0.3) {
      const shift = Math.round(Math.sin((now() - wobble.at) * 60) * 3);
      piece(ctx, wobble.x + shift, wobble.y, wobble.role, false);
    }
    if (drag) piece(ctx, drag.x - art().PIECE.w / 2, drag.y - art().PIECE.h / 2, drag.role, true);
    drawAction(ctx, layout);
    speech(ctx, w, h);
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
      wobble = { at: now(), x: art().RAIL.x + slot * art().PIECE.w, y: art().RAIL.y + 2, role: held.role };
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
