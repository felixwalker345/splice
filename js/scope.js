/*
 * The scope: one big living cell, and the run played out on the player's own strand.
 *
 * The cell is a sprite (assets/bench/cell-body.png + cell-flagella.png, SpriteCook). Only
 * the abstract things are drawn here (rules 3 and 16): the plasmid ring inside the
 * cell, protein beads, the glow, the polymerase riding the strand on the bench, and
 * ribosomes that cannot land. Nothing in this file decides biology: app.js hands in
 * the validation tree and, each frame, how hard each starter fires and how much
 * reporter there is.
 *
 *   Splice.scope.build({ svg, construct, getPart, tree, colourFor, geneColour, geneKind })
 *     -> scene { units, reporter, reporterKind }
 *   Splice.scope.frame(scene, { t, activities, levels, run, chemicals, environment, spread })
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
     the lens (116 px) six times, the cell twice. E. coli is peritrichous, so its
     flagella leave from all round the body (a separate layer, on the body's canvas,
     so they can beat); they are clipped to the glass and run off the edge of view. */
  const VIEW = { w: 700, h: 700 };
  const LENS = { x: 2, y: 2, w: 696, h: 696 };
  const CELL = { x: 92, y: 249, w: 456, h: 202, cx: 320, cy: 350 };
  /* The 326 by 168 canvas the body and flagella share, drawn twice size. */
  const SPRITE = { x: 52, y: 181, w: 652, h: 336 };
  const GLASS = { cx: 350, cy: 350, r: 300 };
  /* Where the other cells of a flask sit, around the big one, at one screen unit a pixel. */
  const CROWD = [[150, 120], [294, 92], [438, 120], [190, 186], [400, 190],
    [130, 470], [270, 500], [414, 472], [206, 556], [356, 560], [520, 420]];
  /* Where protein can sit inside the cell: an ellipse clear of the wall. */
  const INSIDE = { cx: 320, cy: 353, rx: 178, ry: 52 };
  const RING = { cx: 320, cy: 350, r: 34, width: 10 };
  /* The parts take this much of the ring, clockwise from the top; the rest is backbone. */
  const RING_SHARE = 0.62;
  const BEADS = 48;
  const SPECKS = 14;
  /* What a full cell of each kind of protein means, in AU (the reporter's "on"). */
  const FULL = 300;
  /* Bead colours by the gene's colour token. Blockers and smells are not lights. */
  const BEAD_COLOURS = {
    green: 'var(--reporter-green)', red: 'var(--reporter-red)', yellow: 'var(--reporter-yellow)',
    cyan: 'var(--reporter-cyan)', blue: 'var(--reporter-blue)', blocker: 'var(--blocker-bead)',
    scent: 'var(--scent-bead)',
  };
  function beadColour(part) { return BEAD_COLOURS[part.colour] || 'var(--paper)'; }
  /* Inducers in the dish, each its own speck colour. */
  const SPECK_COLOURS = { IPTG: '#eef3ff', aTc: '#ff9ad5', arabinose: '#ffcf6a', DAPG: '#9ad8ff', AHL: '#c6ff8a', C4: '#ffb27a' };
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
    const tails = el('image', { href: 'assets/bench/cell-flagella.png', x: SPRITE.x, y: SPRITE.y, width: SPRITE.w, height: SPRITE.h, class: 'scope-tails' });
    wobble.appendChild(tails);
    wobble.appendChild(el('image', {
      href: 'assets/bench/cell-body.png', x: SPRITE.x, y: SPRITE.y, width: SPRITE.w, height: SPRITE.h,
      class: 'scope-cell-art',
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

    /* Which protein the counter and the glow follow: the first light in the strand. */
    let reporter = null;
    const claim = function (part, index) {
      if (reporter || !part.reporter) return;
      reporter = { name: part.protein, kind: o.geneKind(part), colour: o.geneColour(part), index: index };
    };
    for (const u of units) for (const gene of u.unit.genes) claim(gene.cds, gene.cdsIndex);
    for (const u of units) for (const b of u.unit.genesWithoutRbs) claim(b.part, b.index);

    /* Every protein the strand can make, once each, in strand order. */
    const proteins = [];
    const seenProtein = Object.create(null);
    for (const u of units) {
      for (const gene of u.unit.genes) {
        const part = gene.cds;
        if (!part.protein || seenProtein[part.protein]) continue;
        seenProtein[part.protein] = true;
        proteins.push({ name: part.protein, colour: beadColour(part), reporter: !!part.reporter,
          scent: part.effect && part.effect.kind === 'scent' ? (part.effect.full || 500) : 0,
          tagged: u.unit.genes.some(function (g) { return g.cds.protein === part.protein && g.tag; }) });
      }
    }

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
      const c = el('circle', { r: 6, cx: h.x, cy: h.y, visibility: 'hidden', class: 'scope-bead' });
      beadLayer.appendChild(c);
      return { node: c, x: h.x, y: h.y, phase: random() * 6.28, amp: 3 + random() * 5, i: i };
    });
    wobble.appendChild(beadLayer);

    /* The dish around the cell: a tint for its temperature and light, inducer specks
       drifting through, banana smell rising, and (on a flask level) the other cells. */
    const tint = el('circle', { cx: GLASS.cx, cy: GLASS.cy, r: GLASS.r, class: 'scope-tint', opacity: 0 });
    view.insertBefore(tint, view.firstChild);
    const specks = [];
    const speckLayer = el('g', { class: 'scope-specks' });
    for (let i = 0; i < SPECKS * 3; i++) {
      const c = el('rect', { width: 12, height: 12, rx: 2, visibility: 'hidden' });
      speckLayer.appendChild(c);
      specks.push({ node: c, x: GLASS.cx + (random() * 2 - 1) * 260, y: GLASS.cy + (random() * 2 - 1) * 260, phase: random() * 6.28, speed: 0.4 + random() * 0.6 });
    }
    view.appendChild(speckLayer);
    const puffs = [];
    for (let i = 0; i < 8; i++) {
      const c = el('circle', { r: 10, class: 'scope-puff', visibility: 'hidden' });
      view.appendChild(c);
      puffs.push({ node: c, x: CELL.x + 60 + random() * (CELL.w - 120), slot: i / 8 });
    }
    const crowd = [];
    const crowdLayer = el('g', { class: 'scope-crowd' });
    for (const spot of CROWD) {
      const g = el('image', { href: 'assets/bench/cell-peri.png', x: spot[0] - 10, y: spot[1] - 17, width: 160, height: 82, visibility: 'hidden', class: 'scope-mini' });
      crowdLayer.appendChild(g);
      crowd.push(g);
    }
    view.insertBefore(crowdLayer, wobble);

    /* On a co-culture level the other strain swims below, glowing with its own reporter,
       and the signal the two share drifts between them. */
    let partner = null;
    if (o.partner && o.partner.length) {
      const lit = o.partner.map(o.getPart).find(function (part) { return part && part.reporter; });
      const node = el('image', { href: 'assets/bench/cell-peri.png', x: 236, y: 478, width: 260, height: 134, class: 'scope-partner' });
      view.insertBefore(node, wobble);
      const signals = [];
      for (let i = 0; i < 10; i++) {
        const c = el('circle', { r: 5, class: 'scope-signal', visibility: 'hidden' });
        view.appendChild(c);
        signals.push({ node: c, phase: random() * 6.28, x: 210 + random() * 220 });
      }
      partner = { node: node, reporter: lit ? lit.protein : null, colour: lit ? o.geneColour(lit) : null, signals: signals };
    }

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
          c.style.fill = beadColour(gene.cds);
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

    /* What sits on each start piece: blockers that shut it, a helper that opens it,
       or a sensor ring. How much of it is there is read from the firing each frame. */
    const regs = units.map(function (u) {
      const reg = (u.unit.promoter && u.unit.promoter.regulation) || {};
      const g = el('g', { class: 'strand-reg strand-reg-' + (reg.kind || 'none'), visibility: 'hidden' });
      if (reg.kind === 'repressed') {
        g.appendChild(el('rect', { x: -22, y: -9, width: 20, height: 18, rx: 5 }));
        g.appendChild(el('rect', { x: 2, y: -9, width: 20, height: 18, rx: 5 }));
      } else if (reg.kind === 'activated') {
        g.appendChild(el('path', { d: 'M -16 -8 h 32 v 10 l -8 8 h -16 l -8 -8 z' }));
      } else if (reg.kind === 'sensed') {
        const sense = reg.sense === 'temperature' && reg.direction === 'down' ? 'cold' : reg.sense;
        g.appendChild(el('circle', { r: 30, fill: 'none', class: 'strand-sense strand-sense-' + sense }));
      }
      layer.appendChild(g);
      return { node: g, kind: reg.kind, pmax: (u.unit.promoter && u.unit.promoter.pmax) || 1 };
    });

    /* dCas9 carried by a guide clamps the start piece the guide names. */
    const targets = Object.create(null);
    for (const u of units) for (const guide of u.unit.guides || []) for (const id of [].concat(guide.target || [])) targets[id] = true;
    const hasCas = o.construct.some(function (id) { const part = o.getPart(id); return part && part.protein === 'dCas9'; });
    const clamps = units.map(function (u) {
      if (!hasCas || !u.unit.promoter || !targets[u.unit.promoter.id]) return null;
      const g = el('path', { d: 'M -24 6 v -14 q 0 -12 12 -12 h 24 q 12 0 12 12 v 14 h -10 v -10 q 0 -6 -6 -6 h -16 q -6 0 -6 6 v 10 z', class: 'strand-clamp', visibility: 'hidden' });
      layer.appendChild(g);
      return g;
    });

    /* A recombinase joins two matching sites and loops the stretch between them out. */
    for (const node of document.querySelectorAll('#strip .block')) { node.style.opacity = ''; node.style.filter = ''; }
    const loops = (tree.regions || []).map(function (region) {
      const path = el('path', { class: 'strand-loop', fill: 'none', visibility: 'hidden' });
      layer.appendChild(path);
      return { node: path, region: region };
    });

    svg.style.setProperty('--reporter', reporter ? reporter.colour : 'var(--reporter-green)');
    return {
      proteins: proteins, partner: partner, regs: regs, clamps: clamps, loops: loops, inducers: o.inducers || {}, tint: tint, specks: specks, puffs: puffs, crowd: crowd,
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

    /* The cell fills with beads, one colour per protein, and glows with its lights. */
    const levels = f.levels || {};
    const np = scene.proteins.length;
    let frac = 0, lit = null;
    const want = scene.proteins.map(function (pr) {
      const k = Math.max(0, Math.min(1, (levels[pr.name] || 0) / FULL));
      if (pr.reporter && k > frac) { frac = k; lit = pr; }
      return Math.round(k * BEADS / Math.max(1, np));
    });
    for (const b of scene.beads) {
      const which = np ? b.i % np : -1;
      if (which < 0 || Math.floor(b.i / np) >= want[which]) { b.node.setAttribute('visibility', 'hidden'); continue; }
      /* A tagged protein is chewed up and remade all the time: its beads blink out and back. */
      if (scene.proteins[which].tagged && ((t / 700 + b.phase) % 1) < 0.22) { b.node.setAttribute('visibility', 'hidden'); continue; }
      b.node.style.fill = scene.proteins[which].colour;
      b.node.setAttribute('visibility', 'visible');
      b.node.setAttribute('cx', (b.x + b.amp * Math.sin(t / 900 + b.phase)).toFixed(1));
      b.node.setAttribute('cy', (b.y + b.amp * 0.6 * Math.cos(t / 1100 + b.phase * 1.3)).toFixed(1));
    }
    if (lit) scene.svg.style.setProperty('--reporter', lit.colour);

    /* Blockers sit on a start piece while they hold it shut and lift off as it opens;
       a helper docks as a sugar switch opens; a sensor ring brightens as it reads. */
    scene.units.forEach(function (u, i) {
      const reg = scene.regs[i];
      const a = blockRect(u.from);
      if (!reg || !reg.kind || reg.kind === 'constitutive' || !a) { if (reg) reg.node.setAttribute('visibility', 'hidden'); return; }
      const activity = f.activities ? f.activities[i] || 0 : u.restingActivity;
      const open = Math.max(0, Math.min(1, activity / reg.pmax));
      const x = a.left + a.width / 2, y = a.top + a.height * 0.44;
      let dy = 0, op = 1;
      if (reg.kind === 'repressed') { dy = -42 * open; op = 1 - open; }
      else if (reg.kind === 'activated') { dy = -42 * (1 - open); op = open; }
      else op = 0.25 + 0.75 * open;
      reg.node.setAttribute('visibility', op > 0.04 ? 'visible' : 'hidden');
      reg.node.setAttribute('opacity', op.toFixed(2));
      reg.node.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + (y + dy).toFixed(1) + ')');
    });

    /* The clamp sits down as dCas9 builds: silencing = c^2 / (1 + c^2), c = dCas9 / K. */
    const crisprK = (ns.parts && ns.parts.CONSTANTS && ns.parts.CONSTANTS.crisprK) || 25;
    scene.clamps.forEach(function (node, i) {
      if (!node) return;
      const a = blockRect(scene.units[i].from);
      const c = (levels.dCas9 || 0) / crisprK;
      const shut = (c * c) / (1 + c * c);
      if (!a || shut < 0.03) { node.setAttribute('visibility', 'hidden'); return; }
      node.setAttribute('visibility', 'visible');
      node.setAttribute('opacity', shut.toFixed(2));
      node.setAttribute('transform', 'translate(' + (a.left + a.width / 2).toFixed(1) + ' ' + (a.top + a.height * 0.44 - 40 * (1 - shut)).toFixed(1) + ')');
    });

    /* Each loop tightens as its stretch is cut; what is cut out fades from the strand. */
    scene.loops.forEach(function (loop, r) {
      const cut = f.flips ? f.flips[r] || 0 : 0;
      const a = blockRect(loop.region.from), b = blockRect(loop.region.to);
      if (!a || !b) return;
      for (let i = loop.region.from + 1; i < loop.region.to; i++) {
        const node = document.querySelector('#strip .block[data-index="' + i + '"]');
        if (node) { node.style.opacity = cut > 0.01 ? (1 - 0.75 * cut).toFixed(2) : ''; node.style.filter = cut > 0.01 ? 'grayscale(' + cut.toFixed(2) + ')' : ''; }
      }
      if (cut < 0.02) { loop.node.setAttribute('visibility', 'hidden'); return; }
      const x0 = a.left + a.width / 2, x1 = b.left + b.width / 2, y = a.top + 6;
      const lift = 18 + 30 * cut;
      loop.node.setAttribute('d', 'M ' + x0.toFixed(1) + ' ' + y.toFixed(1) + ' C ' + x0.toFixed(1) + ' ' + (y - lift).toFixed(1) + ' ' + x1.toFixed(1) + ' ' + (y - lift).toFixed(1) + ' ' + x1.toFixed(1) + ' ' + y.toFixed(1));
      loop.node.setAttribute('visibility', 'visible');
      loop.node.setAttribute('opacity', (0.35 + 0.65 * cut).toFixed(2));
    });

    /* Inducers drift through the dish and into the cell, as many as there is of them.
       A splash or a wash scripted into the run changes the dish while it plays. */
    const chems = Object.assign({}, f.chemicals || {});
    for (const ev of f.events || []) {
      if (!(f.minute >= ev.from && f.minute < ev.to)) continue;
      for (const id of Object.keys(ev.add || {})) chems[id] = (chems[id] || 0) + ev.add[id];
      for (const id of Object.keys(ev.set || {})) chems[id] = ev.set[id];
    }
    let k = 0;
    for (const name of Object.keys(chems)) {
      const amount = chems[name] || 0;
      const on = (scene.inducers[name] && scene.inducers[name].onValue) || 1;
      const n = amount > 0 ? Math.max(2, Math.round(Math.min(1.5, amount / on) * SPECKS)) : 0;
      for (let j = 0; j < n && k < scene.specks.length; j++, k++) {
        const sp = scene.specks[k];
        sp.node.style.fill = SPECK_COLOURS[name] || '#ffffff';
        sp.node.setAttribute('visibility', 'visible');
        sp.node.setAttribute('x', (sp.x + 22 * Math.sin(t / (1300 / sp.speed) + sp.phase)).toFixed(1));
        sp.node.setAttribute('y', (sp.y + 18 * Math.cos(t / (1700 / sp.speed) + sp.phase)).toFixed(1));
      }
    }
    for (; k < scene.specks.length; k++) scene.specks[k].node.setAttribute('visibility', 'hidden');

    /* The dish itself: blue when cold, amber when hot, pale gold under the lamp. */
    const env = f.environment || {};
    const temp = env.temperature === undefined ? 37 : env.temperature;
    const light = env.light || 0;
    let tintColour = null, tintK = 0;
    if (temp < 35) { tintColour = '#5aa8ff'; tintK = Math.min(1, (37 - temp) / 12); }
    else if (temp > 39) { tintColour = '#ff8a3c'; tintK = Math.min(1, (temp - 37) / 8); }
    if (light > 0.05 && light * 0.8 > tintK) { tintColour = '#fff2a8'; tintK = Math.min(1, light); }
    scene.tint.setAttribute('opacity', tintColour ? (0.38 * tintK).toFixed(3) : '0');
    if (tintColour) scene.tint.style.fill = tintColour;

    /* A smell rises off the cell as the scent gene's product builds. */
    let smell = 0;
    for (const pr of scene.proteins) if (pr.scent) smell = Math.max(smell, Math.min(1, (levels[pr.name] || 0) / pr.scent));
    for (const pf of scene.puffs) {
      if (smell < 0.05) { pf.node.setAttribute('visibility', 'hidden'); continue; }
      const lap = (t / 2600 + pf.slot) % 1;
      pf.node.setAttribute('visibility', 'visible');
      pf.node.setAttribute('cx', (pf.x + 14 * Math.sin(lap * 9 + pf.slot * 6)).toFixed(1));
      pf.node.setAttribute('cy', (CELL.y + 30 - lap * 200).toFixed(1));
      pf.node.setAttribute('r', (8 + lap * 16).toFixed(1));
      pf.node.setAttribute('opacity', (smell * 0.7 * (1 - lap)).toFixed(3));
    }

    /* On a flask level the other cells show too, each glowing as its own run ended. */
    const cells = f.spread && f.spread.cells ? f.spread.cells.slice(1) : [];
    const rep = scene.reporter && scene.reporter.name;
    scene.crowd.forEach(function (node, i) {
      const cell = cells[i];
      if (!cell || !rep) { node.setAttribute('visibility', 'hidden'); return; }
      const glow = Math.max(0, Math.min(1.6, ((cell.final[rep] || 0) / FULL) * (f.progress || 0)));
      node.setAttribute('visibility', 'visible');
      node.style.filter = 'brightness(' + (0.55 + 0.35 * Math.min(1, glow)).toFixed(2) + ') drop-shadow(0 0 ' + (glow * 9).toFixed(1) + 'px var(--reporter))';
    });

    if (scene.partner) {
      const theirs = f.partner || {};
      const pv = scene.partner.reporter ? ((theirs.levels || {})[scene.partner.reporter] || 0) / FULL : 0;
      const glow = Math.max(0, Math.min(1.6, pv));
      const hue = scene.partner.colour || 'var(--reporter)';
      scene.partner.node.style.filter = 'brightness(' + (0.6 + 0.6 * Math.min(1, glow)).toFixed(2) + ') drop-shadow(0 0 ' + (glow * 16).toFixed(1) + 'px ' + hue + ') drop-shadow(0 0 ' + (glow * 5).toFixed(1) + 'px ' + hue + ')';
      /* As much of the shared signal as there is, against the dose that opens its switch. */
      let signal = 0;
      for (const name of Object.keys(theirs.signals || {})) {
        const on = (scene.inducers[name] && scene.inducers[name].onValue) || 1;
        signal = Math.max(signal, (theirs.signals[name] || 0) / on);
      }
      const n = Math.round(Math.min(1, signal) * scene.partner.signals.length);
      scene.partner.signals.forEach(function (sg, i) {
        if (i >= n) { sg.node.setAttribute('visibility', 'hidden'); return; }
        const lap = ((t / 2600) + sg.phase / 6.28) % 1;
        sg.node.setAttribute('visibility', 'visible');
        sg.node.setAttribute('cx', (sg.x + 14 * Math.sin(t / 700 + sg.phase)).toFixed(1));
        sg.node.setAttribute('cy', (452 + 40 * Math.sin(lap * Math.PI * 2)).toFixed(1));
      });
    }

    /* The flagella beat faster the busier the cell. */
    const beat = Math.sin(t / (160 - 60 * frac));
    scene.tails.setAttribute('transform', 'translate(' + CELL.cx + ' ' + CELL.cy + ') scale(' + (1 + beat * 0.035).toFixed(4) + ' ' + (1 - beat * 0.035).toFixed(4) + ') skewY(' + (beat * 2).toFixed(2) + ') translate(' + -CELL.cx + ' ' + -CELL.cy + ')');
    scene.wash.setAttribute('opacity', (0.5 * frac).toFixed(3));
    scene.halo.setAttribute('opacity', (0.75 * frac).toFixed(3));
    scene.svg.style.setProperty('--glow', frac.toFixed(3));
    return frac;
  }

  function clear() {
    if (fly) fly.textContent = '';
  }

  /* A long strand shrinks to fit the rail instead of running off its end, so every
     piece (and the polymerase riding it) stays in view. Never below half size. */
  function fitStrip() {
    const strip = document.getElementById('strip');
    const wrap = strip && strip.parentElement;
    if (!wrap || !wrap.clientWidth) return;
    strip.style.zoom = '';
    const need = strip.scrollWidth;
    const room = wrap.clientWidth;
    strip.style.zoom = need > room ? String(Math.max(0.5, room / need)) : '';
  }

  function watchStrip() {
    const strip = document.getElementById('strip');
    if (!strip || typeof MutationObserver === 'undefined') return;
    let queued = false;
    const soon = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; fitStrip(); });
    };
    new MutationObserver(soon).observe(strip, { childList: true });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(soon).observe(strip.parentElement);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchStrip);
    else watchStrip();
  }

  ns.scope = { build: build, frame: frame, clear: clear, fitStrip: fitStrip, VIEW: VIEW, CELL: CELL };
})();
