/*
 * Splice: the living cell at the microscope.
 *
 * The cell is abstract, so it is drawn by code (docs/rules.md: procedural only where
 * the subject is abstract). It is always running: there is no run button anywhere.
 * What you see is the construct you built sitting inside a cell as a loop of DNA, the
 * promoters pulsing when they fire, beads of protein streaming off a gene that is being
 * read, and the cell slowly filling with whatever colour it is making.
 *
 * The maths is js/engine.js and is not touched here: this asks it what the cell settles
 * at and then takes about eight seconds to get there, so that making a thing visibly
 * takes time.
 */
(function (root) {
  'use strict';

  const S = root.Splice || (root.Splice = {});

  const FILL_SECONDS = 8;
  const BEAD_LIFE = 1.6;

  let ids = [];
  let outcome = null;     /* what the engine says this construct settles at */
  let since = 0;          /* seconds since the sample went under the lens */
  let beads = [];

  function hex(name) {
    const pal = S.pixel && S.pixel.ENDESGA32;
    return (pal && pal[name]) || '#ffffff';
  }

  /* ----------------------------------------------------------------- the maths */

  /* Ask the engine where this construct ends up. Never throws on a half-built rail. */
  function settle(list) {
    try {
      const run = S.engine.simulate(list, {});
      return {
        level: run && run.final ? Math.max.apply(null, Object.keys(run.final).map(function (k) { return run.final[k]; }).concat([0])) : 0,
        colour: colourOf(list),
        run: run,
      };
    } catch (err) {
      return { level: 0, colour: 'green', run: null };
    }
  }

  /* The glow a construct makes, from the first reporter on it. */
  function colourOf(list) {
    const parts = S.parts;
    for (const id of list) {
      const part = parts && parts.getPart(id);
      if (part && part.type === 'cds' && part.colour) return part.colour;
    }
    return 'green';
  }

  function open(run) {
    ids = (run && run.ids && run.ids.length ? run.ids : (run && run.rail) || []).slice();
    outcome = settle(ids);
    since = 0;
    beads = [];
  }

  function tick(dt) {
    since += dt;
    const making = outcome && outcome.level > 20;
    if (making && beads.length < 24 && Math.random() < dt * 14) {
      beads.push({ x: 0, y: 0, a: Math.random() * Math.PI * 2, r: 2, life: 0 });
    }
    for (const b of beads) {
      b.life += dt;
      b.r += dt * 26;
    }
    beads = beads.filter(function (b) { return b.life < BEAD_LIFE; });
  }

  /* How full the cell is, 0 to 1, easing in so it fills rather than jumps. */
  function fullness() {
    if (!outcome || outcome.level <= 20) return 0;
    return Math.min(1, since / FILL_SECONDS);
  }

  function done() {
    return fullness() >= 1;
  }

  /* ----------------------------------------------------------------- the paint */

  function draw(ctx, box, t) {
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const rx = Math.min(box.w, box.h * 1.6) / 2 - 8;
    const ry = Math.min(box.h / 2 - 8, rx * 0.62);
    /* the dish behind it */
    ctx.fillStyle = hex('ink');
    ctx.fillRect(box.x, box.y, box.w, box.h);
    /* the cell */
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = hex('slate');
    ctx.fill();
    const full = fullness();
    if (full > 0) {
      ctx.globalAlpha = 0.25 + full * 0.6;
      ctx.fillStyle = hex(outcome.colour === 'green' ? 'green' : outcome.colour);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = hex('steel');
    ctx.lineWidth = 1;
    ctx.stroke();
    /* the loop of DNA, with your pieces on it */
    const art = S.stationArt;
    const n = ids.length;
    const span = n * art.PIECE.w;
    let px = cx - span / 2;
    const py = cy - art.PIECE.h / 2;
    ctx.strokeStyle = hex('mist');
    ctx.beginPath();
    ctx.moveTo(px - 6, cy);
    ctx.lineTo(px + span + 6, cy);
    ctx.stroke();
    for (const id of ids) {
      const role = S.stations.roleOf(id);
      const poly = art.shapeFor(role);
      ctx.beginPath();
      ctx.moveTo(px + poly[0][0], py + poly[0][1]);
      for (let i = 1; i < poly.length; i += 1) ctx.lineTo(px + poly[i][0], py + poly[i][1]);
      ctx.closePath();
      const pulse = role === 'start' && outcome && outcome.level > 20
        ? 0.6 + Math.abs(Math.sin(t * 3)) * 0.4 : 1;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = hex((S.stationView && S.stationView.ROLE_COLOUR[role]) || 'paper');
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = hex('ink');
      ctx.stroke();
      px += art.PIECE.w;
    }
    /* beads of protein drifting out of the gene */
    ctx.fillStyle = hex(outcome && outcome.colour === 'green' ? 'green' : 'lemon');
    for (const b of beads) {
      const bx = cx + Math.cos(b.a) * b.r;
      const by = cy + Math.sin(b.a) * b.r * 0.6;
      ctx.globalAlpha = Math.max(0, 1 - b.life / BEAD_LIFE) * 0.8;
      ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  /*
   * What a piece is doing right now, in one line. This is how you diagnose: you ask the
   * cell rather than reading a report.
   */
  function ask(index) {
    const id = ids[index];
    if (!id) return '';
    const part = S.parts && S.parts.getPart(id);
    const name = part ? part.plain : id;
    const role = S.stations.roleOf(id);
    const on = outcome && outcome.level > 20;
    if (role === 'start') return on ? name + ': reading the DNA after it.' : name + ': shut, so nothing after it is read.';
    if (role === 'make') return on ? name + ': being made, and filling the cell.' : name + ': waiting to be read.';
    if (role === 'stop') return name + ': where reading stops.';
    if (role === 'loud') return name + ': how loudly the gene after it is read.';
    return name + '.';
  }

  /* The first piece in the chain that is not doing its job, or -1. */
  function firstBreak() {
    if (!ids.length) return -1;
    if (outcome && outcome.level > 20) return -1;
    for (let i = 0; i < ids.length; i += 1) {
      if (S.stations.roleOf(ids[i]) === 'start') return i;
    }
    return 0;
  }

  S.cellView = { open, tick, draw, ask, done, fullness, firstBreak, settle, FILL_SECONDS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
