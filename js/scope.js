/*
 * The scope: one big living cell, and the run played out on the player's own strand.
 *
 * The cell is a sprite (assets/bench/cell-pixel.png, SpriteCook, approved art). Only
 * the abstract things are drawn here (rules 3 and 16): the plasmid ring inside the
 * cell, protein beads, the glow, the polymerase riding the strand on the bench, and
 * ribosomes that cannot land. Nothing in this file decides biology: app.js hands in
 * the validation tree and, each frame, how hard each starter fires and how much
 * reporter there is.
 *
 *   Splice.scope.build({ svg, construct, getPart, tree, colourFor, geneColour, geneKind })
 *     -> scene { units, reporter, reporterKind }
 *   Splice.scope.frame(scene, { t, activities, level, frac, run })
 *   Splice.scope.clear()
 *
 * The plasmid ring keeps one g[data-index] per part, so js/cell-talk.js can still
 * be asked about any part from inside the cell.
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const SVGNS = 'http://www.w3.org/2000/svg';

  /* The frame: a square lens. The sprites are pixel art, scaled by whole numbers:
     the lens (116 px) six times, the cell (112 by 50) four times, the tails twice. The
     cell and tails are clipped to the glass, so the tails run off the edge of view. */
  const VIEW = { w: 700, h: 700 };
  const LENS = { x: 2, y: 2, w: 696, h: 696 };
  const CELL = { x: 96, y: 250, w: 448, h: 200, cx: 320, cy: 350 };
  const TAILS = { x: 532, y: 299, w: 252, h: 102 };
  const GLASS = { cx: 350, cy: 350, r: 300 };
  /* Where protein can sit inside the cell: an ellipse clear of the wall. */
  const INSIDE = { cx: 320, cy: 353, rx: 178, ry: 52 };
  const RING = { cx: 320, cy: 350, r: 34, width: 10 };
  /* The parts take this much of the ring, clockwise from the top; the rest is backbone. */
  const RING_SHARE = 0.62;
  const BEADS = 36;
  const FLYERS = 6;

  function el(name, attrs) {
    const node = document.createElementNS(SVGNS, name);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }

  /* A small seeded generator, so beads sit in the same places every frame. */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function arcPath(a0, a1) {
    const p = function (a) {
      return (RING.cx + RING.r * Math.sin(a)).toFixed(1) + ' ' + (RING.cy - RING.r * Math.cos(a)).toFixed(1);
    };
    const large = a1 - a0 > Math.PI ? 1 : 0;
    return 'M ' + p(a0) + ' A ' + RING.r + ' ' + RING.r + ' 0 ' + large + ' 1 ' + p(a1);
  }

  /* ------------------------------------------------ the layer over the bench */

  /* Beads flying from the strand to the cell, and the polymerase on the strand, live
     in one fixed layer over the page, so they can cross from the bench into the scope. */
  let fly = null;
  function flyLayer() {
    if (fly && fly.isConnected) return fly;
    fly = el('svg', { class: 'scope-fly', 'aria-hidden': 'true' });
    document.body.appendChild(fly);
    return fly;
  }

  function blockRect(index) {
    const node = document.querySelector('#strip .block[data-index="' + index + '"]');
    return node ? node.getBoundingClientRect() : null;
  }

  function stripEnd() {
    const strip = document.getElementById('strip');
    if (!strip) return null;
    const box = strip.getBoundingClientRect();
    return box.right - 70;
  }

  /* ------------------------------------------------------------------ build */

  function build(o) {
    const svg = o.svg;
    const desc = svg.querySelector('desc');
    svg.textContent = '';
    if (desc) svg.appendChild(desc);
    svg.setAttribute('viewBox', '0 0 ' + VIEW.w + ' ' + VIEW.h);

    const tree = o.tree;
    const orphan = new Set(tree.orphans.map(function (b) { return b.index; }));

    /* Defs: the glow, a soft radial wash in the reporter colour. */
    const defs = el('defs', {});
    const grad = el('radialGradient', { id: 'scope-glow-grad' });
    const s0 = el('stop', { offset: '0%', 'stop-opacity': '0.95' });
    const s1 = el('stop', { offset: '70%', 'stop-opacity': '0.45' });
    const s2 = el('stop', { offset: '100%', 'stop-opacity': '0' });
    for (const s of [s0, s1, s2]) { s.style.stopColor = 'var(--reporter)'; grad.appendChild(s); }
    defs.appendChild(grad);
    const clip = el('clipPath', { id: 'scope-glass' });
    clip.appendChild(el('circle', { cx: GLASS.cx, cy: GLASS.cy, r: GLASS.r }));
    defs.appendChild(clip);
    svg.appendChild(defs);

    /* The halo behind the cell, then the cell, then the light inside it. */
    svg.appendChild(el('image', { href: 'assets/bench/scope-pixel.png', x: LENS.x, y: LENS.y, width: LENS.w, height: LENS.h, class: 'scope-lens' }));
    const halo = el('ellipse', { cx: CELL.cx + 40, cy: CELL.cy, rx: 260, ry: 130, fill: 'url(#scope-glow-grad)', opacity: 0, class: 'scope-halo' });
    svg.appendChild(halo);
    const view = el('g', { 'clip-path': 'url(#scope-glass)' });
    svg.appendChild(view);
    const wobble = el('g', { class: 'scope-cell' });
    const tails = el('image', { href: 'assets/bench/tails-pixel.png', x: TAILS.x, y: TAILS.y, width: TAILS.w, height: TAILS.h, class: 'scope-tails' });
    wobble.appendChild(tails);
    wobble.appendChild(el('image', {
      href: 'assets/bench/cell-pixel.png', x: CELL.x, y: CELL.y, width: CELL.w, height: CELL.h,
      preserveAspectRatio: 'none', class: 'scope-cell-art',
    }));
    const wash = el('ellipse', { cx: INSIDE.cx, cy: INSIDE.cy, rx: INSIDE.rx + 20, ry: INSIDE.ry + 22, fill: 'url(#scope-glow-grad)', opacity: 0, class: 'scope-wash' });
    wobble.appendChild(wash);
    view.appendChild(wobble);

    /* The plasmid ring: the player's strand, curled up inside the cell. */
    const ring = el('g', { class: 'scope-ring' });
    ring.appendChild(el('circle', { cx: RING.cx, cy: RING.cy, r: RING.r, class: 'scope-backbone', 'stroke-width': RING.width, fill: 'none' }));
    const n = o.construct.length;
    const step = n ? (RING_SHARE * Math.PI * 2) / n : 0;
    const gapA = n > 1 ? 0.05 : 0;
    o.construct.forEach(function (id, index) {
      const part = o.getPart(id);
      if (!part) return;
      const g = el('g', { 'data-index': index, class: 'scope-part' });
      const a0 = index * step + gapA / 2, a1 = (index + 1) * step - gapA / 2;
      g.appendChild(el('path', { d: arcPath(a0, a1), class: 'scope-part-hit', 'stroke-width': RING.width + 14, fill: 'none' }));
      const arc = el('path', { d: arcPath(a0, a1), 'stroke-width': RING.width, fill: 'none', 'stroke-linecap': 'butt' });
      arc.style.stroke = orphan.has(index) ? 'var(--faint)' : o.colourFor(part);
      g.appendChild(arc);
      ring.appendChild(g);
    });
    wobble.appendChild(ring);
    const ringHead = el('circle', { r: 10, class: 'scope-ring-poly', visibility: 'hidden' });
    wobble.appendChild(ringHead);

    /* Units: where each starter's reading begins and ends, on the strand and the ring. */
    const units = tree.units.map(function (unit) {
      let last = unit.promoterIndex;
      if (unit.terminator) last = Math.max(last, unit.terminator.index);
      for (const gene of unit.genes) last = Math.max(last, gene.cdsIndex);
      for (const b of unit.genesWithoutRbs) last = Math.max(last, b.index);
      for (const b of unit.danglingRbs) last = Math.max(last, b.index);
      return {
        unit: unit, from: unit.promoterIndex, to: last, stops: !!unit.terminator,
        restingActivity: o.restingActivity ? o.restingActivity(unit) : 0,
        head: 0, active: false,
      };
    });

    /* Which protein the counter and the glow follow. */
    let reporter = null;
    const claim = function (part, index) {
      if (reporter || !part.reporter) return;
      reporter = { name: part.protein, kind: o.geneKind(part), colour: o.geneColour(part), index: index };
    };
    for (const u of units) for (const gene of u.unit.genes) claim(gene.cds, gene.cdsIndex);
    for (const u of units) for (const b of u.unit.genesWithoutRbs) claim(b.part, b.index);

    /* Beads: each has a home inside the cell; the cell fills from the middle out. */
    const random = rng(1337);
    const homes = [];
    while (homes.length < BEADS) {
      const a = random() * 2 - 1, b = random() * 2 - 1;
      const d = a * a + b * b;
      if (d <= 1 && Math.hypot(a * INSIDE.rx, b * INSIDE.ry) > RING.r + 12) homes.push({ x: INSIDE.cx + a * INSIDE.rx, y: INSIDE.cy + b * INSIDE.ry, d: d });
    }
    homes.sort(function (p, q) { return p.d - q.d; });
    const beadLayer = el('g', { class: 'scope-beads' });
    const beads = homes.map(function (h, i) {
      const c = el('circle', { r: 6, cx: h.x, cy: h.y, visibility: 'hidden' });
      beadLayer.appendChild(c);
      return { node: c, x: h.x, y: h.y, phase: random() * 6.28, amp: 3 + random() * 5, i: i };
    });
    wobble.appendChild(beadLayer);

    /* The bench layer: polymerase per unit, flyers, and ribosomes that cannot land. */
    const layer = flyLayer();
    layer.textContent = '';
    const polys = units.map(function () {
      const p = el('ellipse', { rx: 15, ry: 10, class: 'strand-poly', visibility: 'hidden' });
      layer.appendChild(p);
      return p;
    });
    const flyers = [];
    for (const u of units) {
      for (const gene of u.unit.genes) {
        for (let j = 0; j < FLYERS; j++) {
          const c = el('circle', { r: 7, class: 'strand-bead', visibility: 'hidden' });
          c.style.fill = o.geneColour(gene.cds);
          layer.appendChild(c);
          flyers.push({ node: c, unit: u, index: gene.cdsIndex, strength: gene.strength || 1, slot: j / FLYERS, reporter: !!(reporter && gene.cdsIndex === reporter.index) });
        }
      }
    }
    const strays = [];
    for (const u of units) {
      for (const b of u.unit.genesWithoutRbs) {
        const c = el('circle', { r: 8, class: 'strand-stray', visibility: 'hidden' });
        layer.appendChild(c);
        strays.push({ node: c, unit: u, index: b.index });
      }
    }

    svg.style.setProperty('--reporter', reporter ? reporter.colour : 'var(--reporter-green)');
    return {
      svg: svg, units: units, reporter: reporter, reporterKind: reporter ? reporter.kind : null,
      halo: halo, wash: wash, wobble: wobble, tails: tails, ringHead: ringHead, beads: beads,
      polys: polys, flyers: flyers, strays: strays, step: step, run: null,
    };
  }

  /* ------------------------------------------------------------------ frame */

  /*
   * Position everything for one moment. t is milliseconds of animation; activities
   * holds each unit's firing now (0 to about 1); frac is how full of reporter the
   * cell is (0 to 1). Every position is a plain function of t, so any frame can be
   * drawn on its own (a scrub, or reduced motion drawing only the last).
   */
  function frame(scene, f) {
    if (!scene) return;
    const t = f.t || 0;
    const end = stripEnd();

    /* The cell breathes, and a full cell strains a little. */
    const strain = f.strain || 0;
    const sx = 1 + 0.008 * Math.sin(t / 700) + strain * 0.01 * Math.sin(t / 90);
    scene.wobble.setAttribute('transform', 'translate(' + CELL.cx + ' ' + CELL.cy + ') scale(' + sx.toFixed(4) + ' ' + (2 - sx).toFixed(4) + ') translate(' + -CELL.cx + ' ' + -CELL.cy + ')');

    scene.units.forEach(function (u, i) {
      const activity = f.activities ? f.activities[i] || 0 : u.restingActivity;
      u.active = activity > 0.001;
      const poly = scene.polys[i];
      const a = blockRect(u.from);
      if (!a) { poly.setAttribute('visibility', 'hidden'); return; }
      /* Without a stop piece the polymerase runs on past the strand and off the end. */
      const b = u.stops ? blockRect(u.to) : null;
      const x0 = a.left + a.width * 0.3;
      const x1 = u.stops && b ? b.left + b.width * 0.35 : (end || a.right + 200) + 40;
      let p = 0;
      u.cycle = Math.min(30000, 1200 / Math.max(activity, 0.02));
      if (u.active) p = (t / u.cycle) % 1;
      u.head = p;
      const x = x0 + (x1 - x0) * p;
      const y = a.top + a.height * 0.44;
      poly.setAttribute('visibility', 'visible');
      poly.setAttribute('cx', x.toFixed(1));
      poly.setAttribute('cy', y.toFixed(1));
      poly.classList.toggle('is-reading', u.active);
      poly.classList.toggle('is-lost', u.active && !u.stops && x > (end || x1) - 10);
      u.x0 = x0; u.x1 = x1; u.headX = x; u.y = y;
    });

    /* The ring's own polymerase dot, following the first reading unit. */
    const first = scene.units.find(function (u) { return u.active; });
    if (first && scene.step) {
      const span = (first.to - first.from + 1) * scene.step;
      const a = first.from * scene.step + span * first.head;
      scene.ringHead.setAttribute('cx', (RING.cx + RING.r * Math.sin(a)).toFixed(1));
      scene.ringHead.setAttribute('cy', (RING.cy - RING.r * Math.cos(a)).toFixed(1));
      scene.ringHead.setAttribute('visibility', 'visible');
    } else {
      scene.ringHead.setAttribute('visibility', 'hidden');
    }

    /* Beads fly up from each gene the polymerase has passed, toward the cell. */
    const cellBox = scene.svg.getBoundingClientRect();
    const tx = cellBox.left + cellBox.width / 2, ty = cellBox.top + cellBox.height / 2;
    const seen = cellBox.width > 0;
    for (const fl of scene.flyers) {
      const u = fl.unit, r = seen && blockRect(fl.index);
      /* Once the polymerase has first read past the gene, protein keeps coming. */
      const reached = r && u.x1 > u.x0 ? Math.max(0, (r.left - u.x0) / (u.x1 - u.x0)) * u.cycle : 0;
      const made = u.active && r && t > reached;
      const show = made && fl.slot < Math.min(1, 0.35 + 0.65 * fl.strength);
      if (!show) { fl.node.setAttribute('visibility', 'hidden'); continue; }
      const lap = (t / 1800 + fl.slot) % 1;
      const fx = r.left + r.width / 2, fy = r.top + r.height * 0.3;
      const bend = Math.sin(lap * Math.PI) * 60;
      const x = fx + (tx - fx) * lap + bend * 0.4;
      const y = fy + (ty - fy) * lap - bend * (ty < fy ? 1 : -1) * 0.3;
      fl.node.setAttribute('visibility', lap < 0.9 ? 'visible' : 'hidden');
      fl.node.setAttribute('cx', x.toFixed(1));
      fl.node.setAttribute('cy', y.toFixed(1));
    }

    /* A gene with no Volume piece: ribosomes bob over it and never land. */
    for (const s of scene.strays) {
      const r = blockRect(s.index);
      if (!(s.unit.active && r)) { s.node.setAttribute('visibility', 'hidden'); continue; }
      const c = (t / 1600) % 1;
      s.node.setAttribute('visibility', 'visible');
      s.node.setAttribute('cx', (r.left + r.width * (0.2 + 0.6 * c)).toFixed(1));
      s.node.setAttribute('cy', (r.top + 16 - Math.sin(c * Math.PI) * 12).toFixed(1));
    }

    /* The cell fills with beads, and glows with them. */
    const frac = Math.max(0, Math.min(1, f.frac || 0));
    const target = Math.round(frac * BEADS);
    for (const b of scene.beads) {
      if (b.i >= target) { b.node.setAttribute('visibility', 'hidden'); continue; }
      b.node.setAttribute('visibility', 'visible');
      b.node.setAttribute('cx', (b.x + b.amp * Math.sin(t / 900 + b.phase)).toFixed(1));
      b.node.setAttribute('cy', (b.y + b.amp * 0.6 * Math.cos(t / 1100 + b.phase * 1.3)).toFixed(1));
    }
    /* The tails beat faster the busier the cell. */
    const beat = Math.sin(t / (160 - 60 * frac));
    scene.tails.setAttribute('transform', 'translate(' + TAILS.x + ' ' + (TAILS.y + TAILS.h / 2) + ') skewY(' + (beat * 6).toFixed(2) + ') translate(' + -TAILS.x + ' ' + -(TAILS.y + TAILS.h / 2) + ')');
    scene.wash.setAttribute('opacity', (0.5 * frac).toFixed(3));
    scene.halo.setAttribute('opacity', (0.75 * frac).toFixed(3));
    scene.svg.style.setProperty('--glow', frac.toFixed(3));
  }

  function clear() {
    if (fly) fly.textContent = '';
  }

  ns.scope = { build: build, frame: frame, clear: clear, VIEW: VIEW, CELL: CELL };
})();
