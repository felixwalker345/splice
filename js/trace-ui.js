/*
 * Splice: the sketchpad under the cell. Draw the behaviour you want, then build it.
 *
 * Every other panel on this bench tells you what your cell did. This one lets you say
 * what it should do first: drag a curve of light over the run's four hours, and after
 * every run the pad lays what actually happened over your drawing and scores the two
 * for shape (js/trace.js does the scoring, and only shape: both curves are scaled to
 * their own peak, so a dim cell that does the right thing beats a bright one that sits
 * still).
 *
 * A shape request on the problem board hands the pad its curve already drawn, and then
 * the pad cannot be drawn on: that one is the brief, not a guess.
 *
 * It builds its own markup inside the existing replay block and reaches app.js only
 * through the hook seam, as js/listen-ui.js does.
 */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  const KEY = 'splice.sketch.v1';

  let on = false;            /* the player has opened the pad */
  let points = null;         /* the curve they drew */
  let target = null;         /* a curve the level asks for, which cannot be drawn on */
  let last = null;           /* the shape of the last run */
  let dragging = false;
  let lastAt = null;       /* the point the drag last touched */
  let els = null;

  function ns() { return globalThis.Splice || {}; }
  function trace() { return ns().trace; }

  /* --------------------------------------------------------------- storage */

  function load() {
    const t = trace();
    try {
      const raw = JSON.parse(globalThis.localStorage.getItem(KEY) || 'null');
      on = !!(raw && raw.on);
      points = t.sanitise(raw && raw.points);
    } catch (e) {
      on = false;
      points = t.blank();
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify({ v: 1, on: on, points: points }));
    } catch (e) { /* a blocked store is not worth a crash */ }
  }

  /* ---------------------------------------------------------------- drawing */

  function paintOf(value) {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.appendChild(probe);
    const out = globalThis.getComputedStyle(probe).color;
    probe.remove();
    return out;
  }

  function colourOf(name) {
    return paintOf('var(--reporter-' + (name || 'green') + ', #4ec04e)');
  }

  function line(ctx, curve, w, h, colour, dash) {
    const t = trace();
    if (!curve || !curve.length) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = dash ? 3 : 2;
    ctx.setLineDash(dash ? [6, 5] : []);
    ctx.beginPath();
    for (let x = 0; x < w; x++) {
      const v = t.at(curve, x / (w - 1));
      const y = h - 3 - v * (h - 8);
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw() {
    if (!els) return;
    const canvas = els.canvas;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    /* Quarter-hour marks, so when a thing happens can be read off the pad. */
    ctx.fillStyle = paintOf('var(--muted)');
    ctx.globalAlpha = 0.3;
    for (let i = 1; i < 4; i++) ctx.fillRect(Math.round((i / 4) * w), 0, 1, h);
    ctx.globalAlpha = 1;
    const wanted = target || points;
    line(ctx, wanted, w, h, paintOf('var(--sand)'), true);
    if (last) line(ctx, last.points, w, h, colourOf(last.colour), false);
  }

  /* The pad reads left to right as the run's minutes, bottom to top as the light. */
  function put(event) {
    if (target || !els) return;
    const box = els.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    const y = Math.min(1, Math.max(0, 1 - (event.clientY - box.top) / box.height));
    const i = Math.round(x * (points.length - 1));
    const v = Math.round(y * 100) / 100;
    /* Fill in what a fast drag skipped over, in a straight line, so there are no gaps. */
    if (lastAt !== null && Math.abs(i - lastAt) > 1) {
      const step = i > lastAt ? 1 : -1;
      const span = Math.abs(i - lastAt);
      for (let k = 1; k < span; k++) {
        const at = lastAt + step * k;
        points[at] = Math.round((points[lastAt] + (v - points[lastAt]) * (k / span)) * 100) / 100;
      }
    }
    points[i] = v;
    lastAt = i;
    draw();
    verdict();
  }

  /* ---------------------------------------------------------------- scoring */

  function compare() {
    const t = trace();
    if (!last) return null;
    const want = target || points;
    if (!t.drawn(want)) return null;
    return {
      closeness: t.closeness(last.points, want),
      note: t.note(last, want, last.peak >= minPeak(), minPeak()),
    };
  }

  function minPeak() {
    return target ? 100 : 60;
  }

  function verdict() {
    if (!els) return;
    const t = trace();
    if (!last) {
      els.line.textContent = target ? 'The curve to match. Run something and see.'
        : 'Drag a curve: what should the light do?';
      return;
    }
    const want = target || points;
    if (!t.drawn(want)) {
      els.line.textContent = 'Nothing drawn yet. Drag a curve and run again.';
      return;
    }
    const c = compare();
    els.line.textContent = Math.round(c.closeness * 100) + '% alike. ' + c.note;
  }

  /* ------------------------------------------------------------------ mount */

  function show() {
    if (!els) return;
    const open = on || !!target;
    els.pad.hidden = !open;
    els.button.setAttribute('aria-pressed', on || target ? 'true' : 'false');
    els.button.classList.toggle('is-on', open);
    els.clear.hidden = !!target || !open;
    /* A brief's curve is not a thing to switch on and off, so it is a label, not a button. */
    els.button.hidden = !!target;
    els.head.hidden = !target;
    els.canvas.classList.toggle('is-locked', !!target);
    if (open) { draw(); verdict(); }
  }

  function mount() {
    const replay = document.getElementById('replay');
    if (!replay || document.getElementById('pad')) return;

    /* Its own block beside the replay, not inside it: the pad is for before a run as
       much as after one, and the replay block is not there until a run has happened. */
    const wrap = document.createElement('div');
    wrap.className = 'pad-block';
    wrap.id = 'pad-block';
    const bar = document.createElement('div');
    bar.className = 'pad-bar';

    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'sketch';
    button.className = 'btn btn-quiet replay-btn sketch-btn';
    button.title = 'Draw what the light should do, then build it';
    button.textContent = 'Sketchpad';
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.id = 'pad-clear';
    clear.className = 'btn btn-quiet replay-btn pad-clear';
    clear.textContent = 'Clear';
    const head = document.createElement('p');
    head.className = 'pad-head';
    head.id = 'pad-head';
    head.textContent = 'The curve to match';
    head.hidden = true;
    bar.append(button, head, clear);

    const pad = document.createElement('div');
    pad.className = 'pad';
    pad.id = 'pad';
    pad.hidden = true;
    const canvas = document.createElement('canvas');
    canvas.className = 'pad-canvas';
    canvas.id = 'pad-canvas';
    canvas.width = 600;
    canvas.height = 110;
    canvas.setAttribute('aria-hidden', 'true');
    const text = document.createElement('p');
    text.className = 'pad-line';
    text.id = 'pad-line';
    text.setAttribute('aria-live', 'polite');
    pad.append(canvas, text);
    wrap.append(bar, pad);
    replay.parentNode.insertBefore(wrap, replay.nextSibling);

    els = { pad: pad, canvas: canvas, line: text, clear: clear, button: button, head: head };

    button.addEventListener('click', function () {
      if (target) return; /* a brief's curve stays up */
      on = !on;
      save();
      show();
    });
    clear.addEventListener('click', function () {
      points = trace().blank();
      save();
      draw();
      verdict();
    });
    canvas.addEventListener('pointerdown', function (e) {
      if (target) return;
      dragging = true;
      lastAt = null;
      put(e);
      e.preventDefault();
      /* Keeping the pointer means a drag off the edge still draws; some pointers
         cannot be captured, and that is no reason to lose the drawing. */
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* draw anyway */ }
    });
    canvas.addEventListener('pointermove', function (e) { if (dragging) put(e); });
    const end = function () { if (dragging) { dragging = false; lastAt = null; save(); } };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    load();
    show();
  }

  /* ------------------------------------------------------------- the level */

  function targetFor(level) {
    const problems = ns().problems;
    const t = trace();
    if (!level || !level.problem || !problems || !t) return null;
    const problem = problems.problemById(level.problem);
    return problem && problem.shape ? t.shapeNamed(problem.shape) : null;
  }

  function hookLevel() {
    const app = ns().app;
    if (!app || !app.on) return;
    app.on('level', function (payload) {
      target = targetFor(payload && payload.level);
      last = null;
      show();
    });
  }

  document.addEventListener('splice:run', function (event) {
    const t = trace();
    const result = event.detail && event.detail.result;
    if (!t || !result) { last = null; return; }
    const colour = target ? 'green' : brightest(result) || 'green';
    last = t.curveOf(result, colour);
    last.colour = colour;
    if (els && (on || target)) { draw(); verdict(); }
  });

  /* Which colour the pad follows when no brief names one: the one that shone most. */
  function brightest(result) {
    const problems = ns().problems;
    if (!problems || !problems.lightsOf) return null;
    const lights = problems.lightsOf(result);
    let best = null;
    for (const colour of Object.keys(lights)) {
      if (!best || lights[colour] > lights[best]) best = colour;
    }
    return lights[best] > 0 ? best : null;
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.sketch = {
    isOn: function () { return on || !!target; },
    curve: function () { return (points || []).slice(); },
    target: function () { return target ? target.slice() : null; },
    score: compare,
  };

  hookLevel();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
