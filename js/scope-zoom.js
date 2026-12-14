/*
 * Splice: zoom the scope from the dish, to one cell, into it, and onto the strand.
 *
 *   Dish    the cell among its neighbours (scope.js's crowd)
 *   Cell    the living cell as it always was
 *   Inside  the cytoplasm: your strand as rings, messages, ribosomes, every protein
 *   Strand  one stretch of your strand: polymerases reading it, ribosomes translating
 *           the message as it peels off, blockers landing and lifting, inducers
 *           grabbing them
 *
 * Scroll or pinch over the scope, or press + and -. Tap a molecule and it says what it
 * is doing, in twelve words or fewer. Every count, rate and share comes from
 * js/scope-micro.js, which reads the engine's own numbers for that moment of the run.
 *
 * Inside and Strand are abstract, so they are drawn here (rule 3): a 100 by 100 pixel
 * canvas over the glass, one art pixel to the UI pixel (3 CSS px, js/pixel-scale.js),
 * nearest-neighbour, in the palette's colours only.
 *
 *   Splice.scopeZoom.attach(scene)    scope.build calls it
 *   Splice.scopeZoom.update(scene, f) scope.frame calls it with that frame's numbers
 *   Splice.scopeZoom.set(z)           0 dish, 1 cell, 2 inside, 3 strand
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const N = 100;
  const STOPS = ['Dish', 'Cell', 'Inside', 'Strand'];
  const FULL = 300;
  /* How often a fully open start piece sends a polymerase off, and how fast they go. */
  const LAUNCH_MS = 950;
  const POL_SPEED = 0.022;
  const RIB_SPEED = 0.017;

  let z = 1, goal = 1, scene = null, frameData = null, census = null, dirty = true;
  let ui = null, raf = null, lastDraw = 0, lastTick = 0, snapTimer = null, unitSel = 0;
  let hits = [], said = null, saidUntil = 0, pal = null;

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const hash = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  function calm() { return document.documentElement.classList.contains('calm'); }
  function still() { return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ---------------------------------------------------------------- palette */

  const NAMES = ['abyss', 'pine', 'ink', 'mist', 'steel', 'slate', 'paper', 'sand', 'orchid', 'grape', 'gold',
    'clay', 'moss', 'green', 'coral', 'cyan', 'lemon', 'sky', 'orange', 'white', 'navy', 'tan', 'promoter', 'rbs',
    'terminator', 'tag', 'guide', 'srna', 'site', 'tune', 'reporter-green', 'reporter-red', 'reporter-yellow', 'reporter-cyan', 'reporter-blue'];
  function palette() {
    if (pal) return pal;
    const cs = getComputedStyle(document.documentElement);
    pal = {};
    for (const n of NAMES) pal[n] = cs.getPropertyValue('--' + n).trim() || '#ffffff';
    return pal;
  }
  function proteinColour(p) {
    if (p.role === 'blocker') return pal.orchid;
    if (p.role === 'helper') return pal.gold;
    return pal['reporter-' + p.colour] || pal['reporter-green'];
  }
  const SPECK = { IPTG: 'white', aTc: 'coral', arabinose: 'gold', DAPG: 'sky', AHL: 'green', C4: 'orange', salt: 'paper', arsenite: 'lemon', mitomycin: 'tan' };
  function blockColour(part) {
    if (!part) return pal.slate;
    if (part.type === 'cds') return part.reporter ? pal['reporter-' + part.colour] || pal['reporter-green'] : part.activates ? pal.gold : pal.orchid;
    return pal[part.type] || pal.mist;
  }

  /* ---------------------------------------------------------------- the dom */

  function mount(svg) {
    const stage = svg.parentElement;
    if (ui && ui.stage === stage) return ui;
    const canvas = document.createElement('canvas');
    canvas.width = N; canvas.height = N;
    canvas.className = 'scope-micro';
    canvas.setAttribute('role', 'img');
    const bar = document.createElement('div');
    bar.className = 'scope-zoom-ui';
    const btn = (label, text) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'scope-zoom-btn'; b.textContent = text; b.setAttribute('aria-label', label);
      return b;
    };
    const out = btn('Zoom out', '−'), inn = btn('Zoom in', '+');
    const prev = btn('Previous stretch', '‹'), next = btn('Next stretch', '›');
    const pips = document.createElement('span');
    pips.className = 'scope-zoom-pips';
    for (const name of STOPS) {
      const p = document.createElement('i');
      p.title = name;
      pips.appendChild(p);
    }
    const which = document.createElement('span');
    which.className = 'scope-zoom-which';
    bar.append(out, pips, inn, prev, which, next);
    const say = document.createElement('p');
    say.className = 'scope-say';
    say.setAttribute('role', 'status');
    say.hidden = true;
    stage.append(canvas, bar, say);

    out.addEventListener('click', () => go(Math.ceil(z - 0.01) - 1));
    inn.addEventListener('click', () => go(Math.floor(z + 0.01) + 1));
    prev.addEventListener('click', () => { unitSel--; dirty = true; wake(); });
    next.addEventListener('click', () => { unitSel++; dirty = true; wake(); });
    stage.addEventListener('wheel', function (e) {
      if (e.ctrlKey && Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const step = e.deltaMode === 1 ? e.deltaY * 0.08 : e.deltaY * 0.0025;
      nudge(z - clamp(step, -0.5, 0.5));
    }, { passive: false });
    stage.addEventListener('dblclick', (e) => { if (e.target === svg || svg.contains(e.target)) go(Math.floor(z + 0.01) + 1); });

    /* Two fingers pinch; one finger taps a molecule. */
    const touches = new Map();
    let pinch = null, downAt = null;
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.scope-zoom-ui')) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      downAt = touches.size === 1 ? { x: e.clientX, y: e.clientY } : null;
      if (touches.size === 2) {
        const [a, b] = [...touches.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: z };
      }
    });
    stage.addEventListener('pointermove', function (e) {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && touches.size === 2) {
        const [a, b] = [...touches.values()];
        nudge(pinch.z + Math.log2((Math.hypot(a.x - b.x, a.y - b.y) || 1) / pinch.d) * 1.3);
      }
    });
    const up = function (e) {
      if (!touches.has(e.pointerId)) return;
      touches.delete(e.pointerId);
      if (touches.size < 2) pinch = null;
      if (downAt && e.type === 'pointerup' && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6 && e.target === canvas) tap(e);
      downAt = null;
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    document.addEventListener('splice:settings', () => { pal = null; dirty = true; wake(); });
    document.addEventListener('visibilitychange', wake);

    ui = { stage: stage, canvas: canvas, ctx: canvas.getContext('2d'), bar: bar, pips: pips, say: say,
      out: out, inn: inn, prev: prev, next: next, which: which };
    return ui;
  }

  /* --------------------------------------------------------------- zooming */

  function nudge(to) {
    z = goal = clamp(to, 0, 3);
    apply();
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => go(Math.round(z)), 260);
  }
  function go(to) {
    clearTimeout(snapTimer);
    goal = clamp(Math.round(to), 0, 3);
    if (still()) z = goal;
    apply();
    wake();
  }

  /* Where the camera is: the SVG zooms through dish and cell, then the canvas takes over. */
  function apply() {
    if (!scene || !ui) return;
    const zoom = scene.zoom, crowd = scene.crowdLayer;
    const k = clamp(z - 1, 0, 1);
    const s = z <= 1 ? 0.45 + 0.55 * z : 1 + k * k * 5;
    const cx = 350 - 30 * k, cy = 350 + 3 * k;
    if (zoom) zoom.setAttribute('transform', 'translate(350 350) scale(' + s.toFixed(4) + ') translate(' + -cx + ' ' + -cy + ')');
    if (crowd) {
      const cs = z <= 1 ? 1 : 1 + k * 3;
      crowd.setAttribute('transform', 'translate(350 350) scale(' + cs.toFixed(4) + ') translate(-350 -350)');
      crowd.setAttribute('opacity', (frameData && frameData.spread ? 1 - smooth(1, 1.4, z) : 1 - smooth(0.2, 0.95, z)).toFixed(3));
    }
    const fade = 1 - smooth(1.3, 1.85, z);
    for (const node of [scene.view, scene.halo]) if (node) node.setAttribute('opacity', fade.toFixed(3));
    const show = smooth(1.35, 1.9, z);
    ui.canvas.style.opacity = show.toFixed(3);
    ui.canvas.style.pointerEvents = show > 0.5 ? 'auto' : 'none';
    const at = Math.round(z);
    [...ui.pips.children].forEach((p, i) => p.classList.toggle('is-here', i === at));
    ui.out.disabled = z <= 0.01;
    ui.inn.disabled = z >= 2.99;
    const many = at === 3 && census && census.units.length > 1;
    ui.prev.hidden = ui.next.hidden = ui.which.hidden = !many;
    if (many) ui.which.textContent = (wrapUnit() + 1) + '/' + census.units.length;
    ui.canvas.setAttribute('aria-label', STOPS[at] + ' view of the cell. Tap a molecule to hear what it does.');
    ui.stage.dataset.zoom = STOPS[at].toLowerCase();
    if (scene.dishShow !== (z < 0.95)) {
      scene.dishShow = z < 0.95;
      if (frameData && ns.scope) ns.scope.frame(scene, frameData);
    }
  }

  function wrapUnit() {
    const n = census ? census.units.length : 1;
    unitSel = ((unitSel % n) + n) % n;
    return unitSel;
  }

  /* --------------------------------------------------------------- the loop */

  function wake() {
    if (raf === null && ui) raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    raf = null;
    const dt = Math.min(100, now - (lastTick || now));
    lastTick = now;
    z = Math.abs(goal - z) > 0.002 ? z + (goal - z) * Math.min(1, dt / 110) : goal;
    apply();
    const visible = ui.stage.isConnected && ui.stage.offsetParent !== null && !document.hidden;
    const moving = Math.abs(goal - z) > 0.002;
    if (visible && z > 1.3 && (dirty || (!still() && now - lastDraw > (calm() ? 66 : 33)))) {
      draw(now);
      lastDraw = now;
      dirty = false;
    }
    if (said && now > saidUntil) { ui.say.hidden = true; said = null; }
    if (visible && (moving || said || (z > 1.3 && !still()))) wake();
  }

  /* ---------------------------------------------------------------- drawing */

  let ctx = null, off = null;
  function px(x, y, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  function box(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
  function hit(x, y, r, info) { hits.push({ x: x, y: y, r: r, info: info }); }

  /* Somewhere to drift: a seeded home and a slow wander, kept inside the glass. */
  function drift(id, t, rx, ry, cx, cy, speed) {
    const a = hash(id) * 6.283, d = Math.sqrt(hash(id + 0.37));
    const w = 0.00035 * (speed || 1) * (calm() ? 0.5 : 1);
    return {
      x: (cx == null ? 50 : cx) + Math.cos(a) * d * rx + 3 * Math.sin(t * w * (0.6 + hash(id + 1.1)) + id) + 1.2 * Math.sin(t * w * 2.7 + id * 3),
      y: (cy == null ? 50 : cy) + Math.sin(a) * d * ry + 3 * Math.cos(t * w * (0.5 + hash(id + 2.3)) + id * 1.7) + 1.2 * Math.cos(t * w * 3.1 + id),
    };
  }

  /* The still part of the cytoplasm, drawn once per palette: deep water, darker to the
     glass's edge in a dither, and big slow shapes of the cell's other machinery. */
  let backdrop = null;
  function cytoplasm(t, glow, reporter) {
    if (!backdrop || backdrop.pal !== pal) {
      const c = document.createElement('canvas');
      c.width = c.height = N;
      const b = c.getContext('2d');
      b.fillStyle = pal.abyss; b.fillRect(0, 0, N, N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const d = Math.hypot(x - 49.5, y - 49.5);
        if ((d > 44 && (x + y) % 2 === 0) || d > 48) { b.fillStyle = pal.ink; b.fillRect(x, y, 1, 1); }
        else if (d < 30 && hash(x * 131 + y) < 0.05) { b.fillStyle = pal.pine; b.fillRect(x, y, 1, 1); }
      }
      backdrop = { canvas: c, pal: pal };
    }
    ctx.drawImage(backdrop.canvas, 0, 0);
    /* Far off, out of focus, the rest of the cell's machinery drifts by. */
    for (let i = 0; i < 9; i++) {
      const q = drift(300 + i * 5.1, t, 46, 46, 50, 50, 0.25);
      ctx.globalAlpha = 0.5;
      box(q.x - 2, q.y - 1, 4, 3, pal.pine); box(q.x - 1, q.y - 2, 2, 5, pal.pine);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 110; i++) {
      const x = (hash(i) * N + (calm() ? 0 : Math.sin(t / 2600 + i) * 1.2)) | 0, y = (hash(i + 0.5) * N + (calm() ? 0 : Math.cos(t / 3100 + i))) | 0;
      px(x, y, i % 3 ? pal.pine : pal.navy);
    }
    if (glow > 0.01) {
      ctx.globalAlpha = 0.14 * glow;
      box(0, 0, N, N, reporter);
      ctx.globalAlpha = 1;
    }
  }

  function bead(p, x, y, grabbed, inducer, glow) {
    const c = proteinColour(p);
    if (p.role === 'blocker') {
      /* A blocker is a pair of the same protein: two lobes. */
      box(x - 2, y - 1, 2, 2, c); box(x + 1, y - 1, 2, 2, c);
      px(x - 2, y - 1, pal.white);
      if (grabbed) px(x, y - 2, pal[SPECK[inducer] || 'lemon']);
    } else if (p.role === 'helper') {
      px(x - 1, y - 1, c); px(x, y, c); px(x + 1, y - 1, c); px(x, y - 1, pal.clay);
      if (grabbed) px(x, y - 2, pal[SPECK[inducer] || 'lemon']);
    } else {
      box(x - 1, y - 1, 2, 2, c);
      if (glow > 0.3) { ctx.globalAlpha = 0.35; box(x - 2, y - 1, 4, 2, c); box(x - 1, y - 2, 2, 4, c); ctx.globalAlpha = 1; px(x - 1, y - 1, pal.white); }
    }
  }

  function grabbedOf(name) {
    for (const u of census.units) if (u.who === name) return { share: u.grabbed, inducer: u.inducer };
    return { share: 0, inducer: null };
  }

  /* Every protein, inducer and message in the cell, drifting. */
  function crowd(t, area, glow, few) {
    let id = 1;
    for (const p of census.proteins) {
      const g = grabbedOf(p.name);
      const n = few ? Math.ceil(p.beads / 3) : p.beads;
      for (let i = 0; i < n; i++, id++) {
        const q = drift(id * 1.618 + p.name.length, t, area.rx, area.ry, area.cx, area.cy);
        const grabbed = i < Math.round(n * g.share);
        bead(p, q.x, q.y, grabbed, g.inducer, glow);
        hit(q.x, q.y, 2, p.role === 'light' ? { kind: 'light', name: p.name, au: p.au }
          : grabbed ? { kind: 'grabbed', who: p.name, inducer: g.inducer }
          : p.role === 'blocker' ? { kind: 'free', who: p.name, au: p.au } : { kind: 'protein', name: p.name, au: p.au });
      }
    }
    for (const ind of census.inducers) {
      const n = few ? Math.ceil(ind.specks / 2) : ind.specks;
      for (let i = 0; i < n; i++, id++) {
        const q = drift(id * 2.414 + 9, t, area.rx + 4, area.ry + 4, area.cx, area.cy, 2.2);
        px(q.x, q.y, pal[SPECK[ind.name] || 'lemon']);
        hit(q.x, q.y, 1.5, { kind: 'inducer', name: ind.name });
      }
    }
  }

  function membrane() {
    for (let x = 0; x < N; x++) {
      const bend = Math.pow((x - 50) / 50, 2) * 8;
      const top = Math.round(5 + bend), bot = Math.round(94 - bend);
      box(x, 0, 1, top, pal.ink);
      box(x, bot + 3, 1, N - bot - 3, pal.ink);
      px(x, top, x % 2 ? pal.mist : pal.paper); px(x, top + 1, pal.slate); px(x, top + 2, x % 2 ? pal.steel : pal.mist);
      px(x, bot, x % 2 ? pal.steel : pal.mist); px(x, bot + 1, pal.slate); px(x, bot + 2, x % 2 ? pal.mist : pal.paper);
      if (x % 8 === 0) { hit(x, top + 1, 3, { kind: 'wall' }); hit(x, bot + 1, 3, { kind: 'wall' }); }
    }
  }

  function drawInside(t, glow, reporter) {
    cytoplasm(t, glow, reporter);
    membrane();
    const parts = scene.parts || [];
    /* Your strand, closed into rings, each with polymerases riding round it. */
    for (let r = 0; r < census.rings; r++) {
      const home = (r / census.rings) * 6.283 + 0.6;
      const wob = drift(500 + r * 7.7, t, 3, 3, 0, 0, 0.4);
      const spread = census.rings > 1 ? 17 : 0;
      const c = { x: 50 + Math.cos(home) * spread * 1.3 + wob.x, y: 50 + Math.sin(home) * spread + wob.y };
      const R = 6;
      for (let a = 0; a < 48; a++) {
        const ang = (a / 48) * 6.283;
        const part = parts[Math.floor((a / 48) * parts.length)];
        px(c.x + Math.cos(ang) * R, c.y + Math.sin(ang) * R * 0.8, blockColour(part));
      }
      scene.units.forEach(function (u, i) {
        const cu = census.units[i];
        if (!cu || cu.rate < 0.01 || !parts.length) return;
        const lap = (t / (1800 / Math.max(cu.rate, 0.08)) + r * 0.37 + i * 0.21) % 1;
        const span = (u.to - u.from + 1) / parts.length;
        const ang = ((u.from / parts.length) + lap * span) * 6.283;
        const x = c.x + Math.cos(ang) * R, y = c.y + Math.sin(ang) * R * 0.8;
        box(x - 1, y - 1, 2, 2, pal.green);
        px(x - 1, y - 1, pal.lemon);
      });
      hit(c.x, c.y, 7, { kind: 'ring', n: census.realCopies || 'many' });
    }
    /* Messages, each with the ribosomes reading it. */
    let msgs = 0;
    for (const u of census.units) msgs += u.rate * 4 * Math.min(2, census.copies);
    msgs = Math.min(14, Math.round(msgs));
    const genes = [];
    for (const u of census.units) for (const g of u.genes) if (!g.stranded) genes.push(g);
    for (let m = 0; m < msgs && genes.length; m++) {
      const g = genes[m % genes.length];
      const q = drift(900 + m * 3.3, t, 34, 26, 50, 50, 1.4);
      for (let s = 0; s < 10; s++) px(q.x + s, q.y + Math.round(Math.sin(s * 0.7 + t / 500 + m)), pal.sand);
      const ribs = Math.max(0, Math.round(g.strength * 3));
      for (let k = 0; k < ribs; k++) {
        const s = ((t / 1400 + k / ribs + m * 0.3) % 1) * 10;
        const y = q.y + Math.round(Math.sin(s * 0.7 + t / 500 + m));
        box(q.x + s - 1, y - 2, 3, 2, pal.paper); px(q.x + s - 1, y - 2, pal.white); box(q.x + s - 1, y + 1, 2, 1, pal.mist);
        px(q.x + s, y - 3, proteinColour({ role: g.reporter ? 'light' : 'blocker', colour: g.colour }));
        hit(q.x + s, y - 1, 2, { kind: 'ribosome', protein: g.name });
      }
      hit(q.x + 4, q.y, 3, { kind: 'message' });
    }
    crowd(t, { rx: 40, ry: 30, cx: 50, cy: 50 }, glow, false);
  }

  /* One stretch of the strand, close up. */
  function drawStrand(t, glow, reporter) {
    cytoplasm(t, glow, reporter);
    const ui0 = wrapUnit();
    const su = scene.units[ui0], cu = census.units[ui0];
    crowd(t, { rx: 42, ry: 14, cx: 50, cy: 84 }, glow, true);
    const Y = 54;
    if (!su || !cu) { helix(8, 92, Y, () => pal.slate); return; }
    const parts = (scene.parts || []).slice(su.from, su.to + 1);
    const W = { promoter: 20, rbs: 6, cds: 18, terminator: 7, tag: 5, srna: 10 };
    let total = 0;
    for (const p of parts) total += W[p.type] || 5;
    const f = Math.min(1, 78 / total);
    let x = Math.round((N - total * f) / 2);
    const lay = parts.map(function (p) { const w = Math.max(3, Math.round((W[p.type] || 5) * f)); const b = { part: p, x: x, w: w }; x += w; return b; });
    const x0 = lay[0].x, x1 = x;
    const colourAt = function (xx) { for (const b of lay) if (xx >= b.x && xx < b.x + b.w) return blockColour(b.part); return pal.slate; };
    helix(2, 98, Y, colourAt);
    for (const b of lay) {
      box(b.x + 1, Y + 7, b.w - 2, 1, blockColour(b.part));
      const p = b.part;
      hit(b.x + b.w / 2, Y + 4, b.w / 2, p.type === 'promoter' ? { kind: 'start', promoter: cu.promoter }
        : p.type === 'rbs' ? { kind: 'landing', rbs: p.lab || p.plain } : p.type === 'cds' ? { kind: 'gene', name: p.lab || p.plain }
        : p.type === 'terminator' ? { kind: 'stop', terminator: p.lab || p.plain }
        : p.type === 'srna' ? { kind: 'silencer', name: p.lab || p.plain } : { kind: 'gene', name: p.lab || p.plain });
    }
    const prom = lay[0];
    const opX = prom.x + Math.round(prom.w * 0.6);
    const term = lay.find((b) => b.part.type === 'terminator');
    const xEnd = term ? term.x + 2 : 104;
    const genes = [];
    let gi = 0;
    for (let i = 0; i < lay.length; i++) {
      if (lay[i].part.type !== 'cds') continue;
      const rbs = i > 0 && lay[i - 1].part.type === 'rbs' ? lay[i - 1] : null;
      const g = cu.genes.find((gg, k) => k >= gi && gg.protein === lay[i].part.protein) || {};
      gi++;
      genes.push({ rbs: rbs, cds: lay[i], strength: rbs ? g.strength || 0 : 0, name: lay[i].part.lab || lay[i].part.plain, colour: proteinColour({ role: lay[i].part.blocks ? 'blocker' : lay[i].part.activates ? 'helper' : 'light', colour: lay[i].part.colour }) });
    }

    /* Who is on the start piece in this window of time, in the share the model gives. */
    const win = calm() ? 2800 : 1400;
    const share = cu.kind === 'repressed' ? 1 - cu.held : cu.kind === 'activated' || cu.kind === 'coactivated' ? cu.docked : 1;
    const gate = function (time) {
      const w = Math.floor(time / win);
      const sat = cu.kind === 'repressed' ? hash(w * 7.13 + ui0) < cu.held : (cu.kind === 'activated' || cu.kind === 'coactivated') ? hash(w * 7.13 + ui0) < cu.docked : false;
      const clamped = cu.clamped > 0 && hash(w * 3.71 + ui0 + 0.5) < cu.clamped;
      return { sat: sat, clamped: clamped, open: (cu.kind === 'repressed' ? !sat : cu.kind === 'activated' || cu.kind === 'coactivated' ? sat : true) && !clamped };
    };
    const now = gate(t), before = gate(t - win);
    const ease = smooth(0, 0.3, (t % win) / win);
    if (cu.kind === 'repressed' || cu.kind === 'coactivated' || cu.kind === 'activated') {
      const w = Math.floor(t / win);
      const away = { x: opX + 14 * Math.sin(w * 2.1), y: Y - 26 - 4 * Math.cos(w) };
      const seat = { x: opX, y: Y - 7 };
      const from = before.sat ? seat : away, to = now.sat ? seat : away;
      const at = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease };
      const who = cu.kind === 'repressed' ? { role: 'blocker' } : { role: 'helper' };
      const grabbed = !now.sat && hash(w * 5.9) < cu.grabbed;
      if (cu.who || cu.kind === 'activated') {
        bead(who, at.x, at.y, grabbed || (cu.kind !== 'repressed' && now.sat), cu.inducer, 0);
        const name = cu.who || 'AraC';
        hit(at.x, at.y, 3, now.sat ? { kind: cu.kind === 'repressed' ? 'held' : 'docked', who: name, promoter: cu.promoter }
          : grabbed ? { kind: 'grabbed', who: name, inducer: cu.inducer } : { kind: 'free', who: name, au: cu.blockerAU });
      }
    } else if (cu.kind === 'sensed') {
      const c = pal[{ cold: 'sky', temperature: 'orange', light: 'lemon' }[cu.sense] || 'cyan'];
      const r = 7 + (calm() ? 0 : Math.round(Math.sin(t / 400)));
      ctx.globalAlpha = 0.25 + 0.75 * cu.open;
      for (let a = 0; a < 24; a += 2) px(opX + Math.cos(a / 24 * 6.283) * r, Y + Math.sin(a / 24 * 6.283) * r, c);
      ctx.globalAlpha = 1;
      hit(opX, Y, 8, { kind: 'sensor', promoter: cu.promoter, sense: cu.sense === 'cold' ? 'cold' : cu.sense });
    }
    if (now.clamped || (before.clamped && ease < 1)) {
      const k = now.clamped ? ease : 1 - ease;
      const y = Y - 6 - (1 - k) * 18;
      box(opX - 5, y - 3, 11, 3, pal.slate); box(opX - 5, y, 2, 5, pal.slate); box(opX + 4, y, 2, 5, pal.slate);
      px(opX - 4, y - 3, pal.mist);
      hit(opX, y, 5, { kind: 'clamp', promoter: cu.promoter });
    }

    /* Polymerases: one sets off every so often, but only while the start piece is open. */
    const strength = cu.rate / Math.max(share * (1 - cu.clamped), 0.05);
    if (!census.running || cu.rate < 0.005) {
      const y = Y - 1;
      ctx.globalAlpha = 0.55;
      polymerase(x0 - 7, y);
      ctx.globalAlpha = 1;
      hit(x0 - 4, y, 4, { kind: 'polymerase', reading: false, promoter: cu.promoter });
      return;
    }
    const every = LAUNCH_MS / Math.max(strength, 0.02);
    const span = (Math.max(xEnd, x1) - opX) / POL_SPEED + 2600;
    for (let k = Math.floor((t - span) / every); k <= Math.floor(t / every); k++) {
      const born = k * every + hash(k + ui0) * every * 0.3;
      if (born > t || !gate(born).open) continue;
      const age = t - born;
      const xp = opX + age * POL_SPEED;
      const done = term && xp >= xEnd;
      const endAge = done ? (xEnd - opX) / POL_SPEED : age;
      const free = age - endAge;
      if (free > 2600) continue;
      const head = done ? xEnd : xp;
      message(head, Y, head - opX, t, free, genes, born, k);
      if (!done && xp < 104) {
        polymerase(xp - 3, Y - 2);
        hit(xp, Y, 4, term ? { kind: 'polymerase', reading: true, promoter: cu.promoter } : xp > x1 ? { kind: 'runaway' } : { kind: 'polymerase', reading: true, promoter: cu.promoter });
      }
    }
    /* A gene with no landing pad: ribosomes hover and never land. */
    for (const b of lay) {
      if (b.part.type !== 'cds' || genes.find((g) => g.cds === b && g.rbs)) continue;
      const y = Y - 16 + Math.round(Math.sin(t / 300) * 2);
      ctx.globalAlpha = 0.6; ribosome(b.x + b.w / 2, y); ctx.globalAlpha = 1;
      hit(b.x + b.w / 2, y, 3, { kind: 'lost-ribosome', protein: b.part.lab || b.part.plain });
    }
  }

  function helix(from, to, Y, colourAt) {
    for (let x = from; x < to; x++) {
      const s = Math.sin(x / 12 * 6.283), a = Math.round(Y + 3 * s), b = Math.round(Y - 3 * s);
      if (x % 2 === 0) for (let y = Math.min(a, b) + 1; y < Math.max(a, b); y++) px(x, y, colourAt(x));
      const front = Math.cos(x / 12 * 6.283) > 0;
      px(x, a, front ? pal.paper : pal.steel);
      px(x, b, front ? pal.steel : pal.paper);
    }
  }

  /* RNA polymerase: a round enzyme clamped over the helix, the strand showing through its jaws. */
  function polymerase(x, y) {
    box(x, y - 2, 7, 1, pal.pine); box(x - 1, y - 1, 9, 7, pal.pine); box(x, y + 6, 7, 1, pal.pine);
    box(x, y - 1, 7, 7, pal.moss);
    box(x + 1, y - 1, 5, 1, pal.green); px(x + 1, y, pal.green); px(x + 2, y - 1, pal.lemon);
    box(x, y + 2, 7, 1, pal.pine);
    px(x + 6, y + 5, pal.pine);
  }
  /* A ribosome: the big part over the small one, the message running between them. */
  function ribosome(x, y) {
    box(x - 2, y - 3, 5, 3, pal.paper); px(x - 2, y - 3, pal.white); px(x + 2, y - 1, pal.mist);
    box(x - 1, y + 1, 4, 2, pal.mist); px(x + 2, y + 2, pal.steel);
  }

  /* The message curls up off the polymerase as it is made; ribosomes ride it from its
     tip, each stringing a chain of protein, and let go at the gene's end. */
  function message(head, Y, len, t, free, genes, born, k) {
    if (len < 2) return;
    const lift = free > 0 ? free * 0.012 : 0;
    ctx.globalAlpha = free > 0 ? Math.max(0, 1 - free / 2600) : 1;
    const point = function (dna) {
      const s = head - dna;
      const rise = 13 * Math.sin(Math.min(s / 36, 1) * Math.PI / 2);
      return { x: head - s * 0.8 + Math.sin(s / 5 + t / 300 + k) * (calm() ? 0.5 : 1), y: Y - 5 - rise - lift + Math.cos(s / 7 + t / 400 + k) * 1.5 };
    };
    for (let d = head - len; d <= head; d += 0.5) { const p = point(d); px(p.x, p.y, pal.sand); }
    hit(point(head - len / 2).x, point(head - len / 2).y, 3, { kind: 'message' });
    for (const g of genes) {
      if (!g.rbs || !(g.strength > 0)) continue;
      const pad = g.rbs.x + g.rbs.w / 2, end = g.cds.x + g.cds.w;
      const ready = born + (pad - (head - len)) / POL_SPEED;
      const gap = 900 / g.strength;
      for (let j = 0; j < 4; j++) {
        const land = ready + j * gap;
        if (land > t) break;
        const at = pad + (t - land) * RIB_SPEED;
        if (at > end || at > head - 1) continue;
        const p = point(at);
        const chain = Math.max(0, Math.round((at - g.cds.x) / 3));
        for (let c = 1; c <= chain; c++) px(p.x - 1 + Math.sin(c) , p.y - 2 - c, g.colour);
        ribosome(p.x, p.y);
        hit(p.x, p.y, 3, { kind: 'ribosome', protein: g.name });
      }
    }
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    if (!scene || !ui) return;
    palette();
    ctx = ui.ctx;
    ctx.imageSmoothingEnabled = false;
    hits = [];
    const t = still() ? 4000 : now;
    const levels = (frameData && frameData.levels) || {};
    let glow = 0, reporter = pal['reporter-green'];
    for (const p of census.proteins) {
      if (p.role !== 'light') continue;
      const k = clamp((levels[p.name] || p.au) / FULL, 0, 1);
      if (k > glow) { glow = k; reporter = proteinColour(p); }
    }
    const strandK = smooth(2.35, 2.75, z);
    if (strandK < 1) {
      const scale = z > 2.2 ? 2 : 1;
      ctx.setTransform(scale, 0, 0, scale, -50 * (scale - 1), -50 * (scale - 1));
      drawInside(t, glow, reporter);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (strandK > 0) {
      /* The strand fades in over the inside, drawn apart and laid on top. */
      const main = ctx;
      if (!off) { off = document.createElement('canvas'); off.width = off.height = N; }
      const keep = hits;
      hits = [];
      ctx = off.getContext('2d');
      drawStrand(t, glow, reporter);
      ctx = main;
      ctx.globalAlpha = strandK;
      ctx.drawImage(off, 0, 0);
      ctx.globalAlpha = 1;
      if (strandK < 0.5) hits = keep;
    }
  }

  function tap(e) {
    const r = ui.canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * N, y = ((e.clientY - r.top) / r.height) * N;
    let best = null, bd = Infinity;
    for (const h of hits) {
      const d = Math.hypot(h.x - x, h.y - y) - h.r;
      if (d < bd) { bd = d; best = h; }
    }
    const info = best && bd < 3 ? best.info : { kind: 'cytoplasm' };
    said = ns.scopeMicro.say(info);
    saidUntil = performance.now() + 4500;
    ui.say.textContent = said;
    ui.say.hidden = false;
    wake();
  }

  /* ------------------------------------------------------------------ hooks */

  function attach(s) {
    scene = s;
    if (!s || !s.svg || !ns.scopeMicro) return;
    mount(s.svg);
    census = null;
    dirty = true;
    apply();
    wake();
  }

  function update(s, f) {
    if (s !== scene) attach(s);
    frameData = f;
    if (!ns.scopeMicro || !scene || !scene.tree) return;
    census = ns.scopeMicro.census({
      tree: scene.tree, levels: f.levels, activities: f.activities,
      chemicals: currentChemicals(f), environment: f.environment,
    });
    dirty = true;
    wake();
  }

  /* A splash or a wash scripted into the run changes the dish while it plays. */
  function currentChemicals(f) {
    const out = Object.assign({}, f.chemicals || {});
    for (const ev of f.events || []) {
      if (!(f.minute >= ev.from && f.minute < ev.to)) continue;
      for (const id of Object.keys(ev.add || {})) out[id] = (out[id] || 0) + ev.add[id];
      for (const id of Object.keys(ev.set || {})) out[id] = ev.set[id];
    }
    return out;
  }

  ns.scopeZoom = {
    attach: attach, update: update, set: go, STOPS: STOPS,
    get zoom() { return z; },
    census: function () { return census; },
  };
})();
