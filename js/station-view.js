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
    ctx.globalAlpha = lifted ? 0.3 : 0.25;
    ctx.fillStyle = hex('ink');
    path(ctx, poly, x + (lifted ? 2 : 1), y + (lifted ? 3 : 1));
    ctx.fill();
    ctx.globalAlpha = 1;
    path(ctx, poly, x, y);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.fillStyle = hex('white');
    ctx.globalAlpha = 0.5;
    ctx.fillRect(x + 4, y + 3, 3, 1);
    ctx.globalAlpha = 1;
  }

  /* A piece standing on the benchtop, with its name on a little card in front of it. */
  function trayPiece(ctx, p) {
    const A = art();
    piece(ctx, p.x, p.y, p.role, false);
    const part = parts() && parts().getPart(p.id);
    const name = part ? part.plain : p.id;
    const cardY = p.y - 11;
    ctx.fillStyle = hex('sand');
    ctx.fillRect(p.x - 3, cardY, A.PIECE.w + 6, 9);
    ctx.strokeStyle = hex('fawn');
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x - 2.5, cardY + 0.5, A.PIECE.w + 5, 8);
    ctx.save();
    ctx.font = '7px "Tiny5", monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = hex('plum');
    const cut = name.length > 10 ? name.slice(0, 10) : name;
    ctx.fillText(cut, p.x - 1, cardY + 1);
    ctx.restore();
    /* the little contact shadow that says it is standing on the bench */
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(p.x + 2, p.y + A.PIECE.h, A.PIECE.w - 4, 2);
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

  /*
   * The wall behind the bench: warm painted boards rather than the near-black of the
   * reference, lit from the top left, with a shelf of glassware and a few signs of life.
   */
  function wall(ctx, w, h, t) {
    const A = art();
    ctx.fillStyle = hex('umber');
    ctx.fillRect(0, 0, w, A.BENCH.y);
    /* tiles, a shade apart, so the wall is not a flat slab */
    ctx.fillStyle = hex('plum');
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 0, 1, A.BENCH.y);
    for (let y = 0; y < A.BENCH.y; y += 16) ctx.fillRect(0, y, w, 1);
    /* the light falls from the top left */
    const grad = ctx.createLinearGradient(0, 0, w * 0.8, A.BENCH.y);
    grad.addColorStop(0, 'rgba(254,174,52,0.18)');
    grad.addColorStop(1, 'rgba(24,20,37,0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, A.BENCH.y);
    shelf(ctx, 300, 136, t);
    /* a pot plant on the left of the shelf, because somebody works here */
    /* a pot plant high on the wall, because somebody works here */
    ctx.fillStyle = hex('clay');
    ctx.fillRect(8, 112, 12, 9);
    ctx.fillStyle = hex('umber');
    ctx.fillRect(8, 112, 12, 1);
    ctx.fillStyle = hex('moss');
    ctx.fillRect(9, 102, 10, 10);
    ctx.fillStyle = hex('green');
    ctx.fillRect(11, 99, 6, 5);
  }

  /* A shelf of flasks, drawn from the front: bodies, necks and a highlight each. */
  function shelf(ctx, x, y, t) {
    ctx.fillStyle = hex('leather');
    ctx.fillRect(x, y, 64, 3);
    ctx.fillStyle = hex('plum');
    ctx.fillRect(x, y + 3, 64, 1);
    const tints = ['cyan', 'coral', 'lemon', 'sky'];
    for (let i = 0; i < 4; i += 1) {
      const fx = x + 4 + i * 15;
      const bob = Math.sin(t * 1.2 + i) * 0.5;
      ctx.fillStyle = hex('paper');
      ctx.globalAlpha = 0.35;
      ctx.fillRect(fx, y - 13 + bob, 9, 13);
      ctx.globalAlpha = 1;
      ctx.fillStyle = hex(tints[i]);
      ctx.fillRect(fx + 1, y - 7 + bob, 7, 6);
      ctx.fillStyle = hex('white');
      ctx.globalAlpha = 0.6;
      ctx.fillRect(fx + 1, y - 12 + bob, 1, 10);
      ctx.globalAlpha = 1;
    }
  }

  /* The lit screen at eye level, where the rail lives: the brightest thing in the room. */
  function screen(ctx, box, t) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(box.x + 3, box.y + 4, box.w, box.h);
    ctx.globalAlpha = 1;
    /* brass frame */
    ctx.fillStyle = hex('gold');
    ctx.fillRect(box.x - 3, box.y - 3, box.w + 6, box.h + 6);
    ctx.fillStyle = hex('tan');
    ctx.fillRect(box.x - 3, box.y - 3, box.w + 6, 1);
    ctx.fillStyle = hex('rust');
    ctx.fillRect(box.x - 3, box.y + box.h + 2, box.w + 6, 1);
    /* the glass */
    ctx.fillStyle = hex('abyss');
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = hex('pine');
    ctx.globalAlpha = 0.5;
    for (let y = box.y + 1; y < box.y + box.h; y += 3) ctx.fillRect(box.x, y, box.w, 1);
    ctx.globalAlpha = 1;
    /* a soft glow that breathes, so the screen is alive */
    ctx.globalAlpha = 0.1 + Math.sin(t * 1.6) * 0.03;
    ctx.fillStyle = hex('cyan');
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.globalAlpha = 1;
    /* screws at the corners */
    ctx.fillStyle = hex('sand');
    for (const [sx, sy] of [[box.x - 2, box.y - 2], [box.x + box.w, box.y - 2],
      [box.x - 2, box.y + box.h], [box.x + box.w, box.y + box.h]]) ctx.fillRect(sx, sy, 1, 1);
  }

  /* The benchtop seen edge on, and the apron of drawers beneath it. */
  function benchtop(ctx, w, h) {
    const A = art();
    /* the top, a thick warm slab with a lip */
    ctx.fillStyle = hex('fawn');
    ctx.fillRect(0, A.BENCH.y, w, A.BENCH.h);
    ctx.fillStyle = hex('sand');
    ctx.fillRect(0, A.BENCH.y, w, 2);
    ctx.fillStyle = hex('umber');
    ctx.fillRect(0, A.BENCH.y + A.BENCH.h - 2, w, 2);
    /* the apron the drawers sit in */
    ctx.fillStyle = hex('leather');
    ctx.fillRect(0, A.APRON.y, w, h - A.APRON.y);
    ctx.fillStyle = hex('umber');
    ctx.fillRect(0, A.APRON.y, w, 1);
    /* the shadow the top casts on the apron */
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(0, A.APRON.y, w, 4);
    ctx.globalAlpha = 1;
  }

  function drawer(ctx, front) {
    const y = front.y + (front.out ? 3 : 0);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(front.x + 2, y + (front.out ? 5 : 3), front.w, front.h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex(front.shut ? 'umber' : 'clay');
    ctx.fillRect(front.x, y, front.w, front.h);
    ctx.fillStyle = hex(front.shut ? 'leather' : 'tan');
    ctx.fillRect(front.x, y, front.w, 1);
    ctx.strokeStyle = hex('plum');
    ctx.lineWidth = 1;
    ctx.strokeRect(front.x + 0.5, y + 0.5, front.w - 1, front.h - 1);
    /* a brass handle and two screws */
    ctx.fillStyle = hex('gold');
    ctx.fillRect(front.x + front.w / 2 - 8, y + front.h - 9, 16, 3);
    ctx.fillStyle = hex('rust');
    ctx.fillRect(front.x + front.w / 2 - 8, y + front.h - 6, 16, 1);
    ctx.fillStyle = hex('sand');
    ctx.fillRect(front.x + 3, y + 3, 1, 1);
    ctx.fillRect(front.x + front.w - 4, y + 3, 1, 1);
    if (front.shut) return;
    if (front.out) {
      ctx.strokeStyle = hex('lemon');
      ctx.strokeRect(front.x - 0.5, y - 0.5, front.w + 1, front.h + 1);
    }
    if (front.label) label(ctx, front.label, front.x + 4, y + 5, 'white');
  }

  /* The rail across the screen, and the arrow saying which way it reads. */
  function rail(ctx, line) {
    ctx.fillStyle = hex('navy');
    ctx.fillRect(line.x, line.y, line.w, line.h);
    ctx.fillStyle = hex('sky');
    ctx.fillRect(line.x, line.y, line.w, 1);
    ctx.fillStyle = hex('ink');
    ctx.fillRect(line.x, line.y + line.h - 1, line.w, 1);
    const y = line.y + line.h + 7;
    ctx.fillStyle = hex('cyan');
    ctx.fillRect(line.x, y, line.w - 5, 1);
    ctx.beginPath();
    ctx.moveTo(line.x + line.w - 6, y - 3);
    ctx.lineTo(line.x + line.w, y + 0.5);
    ctx.lineTo(line.x + line.w - 6, y + 4);
    ctx.closePath();
    ctx.fill();
  }

  /* The note, pinned on the wall beside the screen. */
  function note(ctx, box) {
    const shown = S.firstday.visible(lesson).note;
    const x = box.x;
    const y = box.y;
    const w = box.w;
    const h = 14 + shown.lines.length * 16;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(x + 2, y + 3, w, h);
    ctx.globalAlpha = 1;
    ctx.fillStyle = hex('sand');
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = hex('blush');
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = hex('red');
    ctx.fillRect(x + w / 2 - 1, y + 1, 3, 3);
    shown.lines.forEach(function (line, i) {
      const ly = y + 10 + i * 16;
      const ticked = i < shown.ticked;
      if (ticked) {
        ctx.strokeStyle = hex('moss');
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 10, ly + 6);
        ctx.lineTo(x + 13, ly + 9);
        ctx.lineTo(x + 19, ly + 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = hex('mist');
        ctx.strokeRect(x + 10.5, ly + 2.5, 7, 7);
      }
    });
  }

  /* The job, written along the top of the screen rather than on a panel. */
  function brief(ctx, box) {
    const shown = S.firstday.visible(lesson).note;
    label(ctx, shown.title, box.x + 4, box.y + 4, 'lemon');
  }

  function speech(ctx, w, h) {
    if (!said.length) return;
    const lines = said[0].lines;
    const who = said[0].who === 'ode' ? 'Professor Ode' : 'Mirren';
    const boxH = 12 + lines.length * 10;
    /* the view is a little shorter than the surface on a laptop, so sit clear of it */
    const y = h - 22 - boxH;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = hex('ink');
    ctx.fillRect(4, y, w - 8, boxH);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hex('gold');
    ctx.lineWidth = 1;
    ctx.strokeRect(4.5, y + 0.5, w - 9, boxH - 1);
    label(ctx, who, 8, y + 2, 'lemon');
    lines.forEach(function (line, i) {
      label(ctx, line, 8, y + 12 + i * 10, 'paper');
    });
  }

  /*
   * Draw the whole close-up, from the front. `at` is where its top left sits in room
   * pixels; the caller has already set the room transform.
   */
  function draw(ctx, at) {
    if (!station || !lesson) return;
    const layout = lay();
    const w = layout.surface.w;
    const h = layout.surface.h;
    const t = now();
    ctx.save();
    ctx.translate(at.x, at.y);
    wall(ctx, w, h, t);
    screen(ctx, layout.screen, t);
    brief(ctx, layout.screen);
    rail(ctx, layout.railLine);
    for (const p of layout.rail) if (!drag || drag.from !== 'rail' || drag.index !== p.index) piece(ctx, p.x, p.y, p.role, false);
    note(ctx, layout.note);
    benchtop(ctx, w, h);
    for (const front of layout.fronts) drawer(ctx, front);
    for (const p of layout.tray) if (!drag || drag.from !== 'tray' || drag.index !== p.index) trayPiece(ctx, p);
    if (wobble && t - wobble.at < 0.3) {
      const shift = Math.round(Math.sin((t - wobble.at) * 60) * 2);
      piece(ctx, wobble.x + shift, wobble.y, wobble.role, false);
    }
    if (drag) piece(ctx, drag.x - art().PIECE.w / 2, drag.y - art().PIECE.h / 2, drag.role, true);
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
