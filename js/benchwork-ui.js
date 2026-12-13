/*
 * Splice: bench work on screen. One small close-up per rank room (js/benchwork.js says
 * what each job is and how it is judged). A prop in the room names the job through
 * js/actions.js as 'benchwork-<id>'; this file opens one dialog and draws the job in it.
 *
 * Greybox, on purpose (docs/rules.md, rule 7): flat shapes, and only the abstract
 * things are drawn by code (colonies, glow, a plotted figure). Browser only.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;
  const S = (root.Splice = root.Splice || {});
  const bw = S.benchwork;
  if (!bw || !S.actions) return;

  const DAYS_KEY = 'splice.days.v1';
  const PIECE_ART = { promoter: 'part-promoter', rbs: 'part-rbs', gene: 'part-gene', terminator: 'part-terminator' };
  const PIECE_NAME = { promoter: 'Start', rbs: 'Volume', gene: 'Make', terminator: 'Stop' };

  function el(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function btn(label, cls, run) {
    const b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }
  function read(key) {
    try { return JSON.parse(root.localStorage.getItem(key)); } catch (e) { return null; }
  }
  function write(key, value) {
    try { root.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode */ }
  }
  function day() {
    const d = read(DAYS_KEY);
    return S.days ? S.days.sanitise(d).day : (d && d.day) || 1;
  }
  function sound(name) { if (S.audio && S.audio.play) S.audio.play(name); }
  function reduced() { return root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches; }

  /* ------------------------------------------------------------ the dialog */

  const ui = {};
  function build() {
    const d = el('dialog', 'prop-dialog panel benchwork');
    d.id = 'benchwork-dialog';
    d.setAttribute('aria-labelledby', 'benchwork-h');
    const head = el('header', 'prop-dialog-head');
    ui.title = el('h2', null, '');
    ui.title.id = 'benchwork-h';
    head.appendChild(ui.title);
    const close = btn('Close', 'btn btn-quiet', function () { d.close(); });
    head.appendChild(close);
    d.appendChild(head);
    ui.line = el('p', 'bw-line');
    ui.line.setAttribute('aria-live', 'polite');
    d.appendChild(ui.line);
    ui.stage = el('div', 'bw-stage');
    d.appendChild(ui.stage);
    const foot = el('footer', 'bw-foot');
    ui.again = btn('Again', 'btn', function () { start(ui.job.id); });
    ui.coins = el('span', 'bw-coins');
    foot.appendChild(ui.coins);
    foot.appendChild(ui.again);
    d.appendChild(foot);
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    d.addEventListener('close', function () { stopAnim(); });
    doc.body.appendChild(d);
    ui.dialog = d;
  }

  let anim = 0;
  function stopAnim() { if (anim) root.cancelAnimationFrame(anim); anim = 0; }

  function start(jobId) {
    const job = bw.job(jobId);
    if (!job) return;
    if (!ui.dialog) build();
    stopAnim();
    ui.job = job;
    const rec = bw.sanitise(read(bw.STORAGE_KEY));
    const today = day();
    ui.seed = bw.seedFor(job.id, today, rec.tries[job.id]);
    ui.done = false;
    ui.title.textContent = job.name;
    say(job.ask, null);
    ui.again.hidden = true;
    ui.coins.textContent = bw.paidToday(rec, job.id, today) ? 'Paid today' : bw.REWARD + ' coins today';
    ui.stage.replaceChildren();
    ui.stage.dataset.job = job.id;
    DRAW[job.id](ui.stage, ui.seed);
    if (!ui.dialog.open) ui.dialog.showModal();
    sound('press');
  }

  function say(text, ok) {
    ui.line.textContent = text;
    ui.line.classList.remove('is-good', 'is-bad');
    if (ok === true) ui.line.classList.add('is-good');
    if (ok === false) ui.line.classList.add('is-bad');
    /* Restart the little pop so every answer moves (rule 11). */
    void ui.line.offsetWidth;
    ui.line.classList.toggle('bw-pop', ok !== null);
  }

  /* Every attempt ends here: say how it went, pay once a day, offer another. */
  function finish(ok, line) {
    if (ui.done) return;
    ui.done = true;
    const out = bw.settle(read(bw.STORAGE_KEY), ui.job.id, day(), ok);
    write(bw.STORAGE_KEY, out.record);
    say(line, ok);
    sound(ok ? 'success' : 'error');
    if (out.coins && S.wallet && S.wallet.earn) S.wallet.earn(out.coins, ui.job.name);
    if (bw.paidToday(out.record, ui.job.id, day())) ui.coins.textContent = 'Paid today';
    ui.again.hidden = false;
    ui.again.focus();
  }

  /* ---------------------------------------------------------- the plates */

  /* An agar plate under blue light, drawn by code because colonies are abstract glow. */
  function plateCanvas(size) {
    const c = el('canvas', 'bw-plate');
    c.width = size; c.height = size;
    return c;
  }
  /* The painted dish (SpriteCook, assets/bench/benchwork/); colonies are drawn on it. */
  const DISH = new root.Image();
  DISH.src = 'assets/bench/benchwork/plate.png';
  function drawPlate(c, colonies, opts) {
    const g = c.getContext('2d');
    if (!g) return;
    const R = c.width / 2;
    g.clearRect(0, 0, c.width, c.height);
    if (DISH.complete && DISH.naturalWidth) {
      g.drawImage(DISH, 0, 0, c.width, c.height);
      /* The plate sits on a blue light box: dim the agar so the glow shows. */
      g.fillStyle = 'rgba(24, 30, 64, 0.55)';
      g.beginPath(); g.arc(R, R, R * 0.9, 0, Math.PI * 2); g.fill();
    } else {
      g.fillStyle = '#2b3140';
      g.beginPath(); g.arc(R, R, R - 2, 0, Math.PI * 2); g.fill();
    }
    const pulse = opts && opts.t ? 0.85 + 0.15 * Math.sin(opts.t / 300) : 1;
    colonies.forEach(function (col, i) {
      const x = R + col.x * R, y = R + col.y * R, r = Math.max(1.5, col.size * R);
      if (col.glow > 0) {
        const halo = g.createRadialGradient(x, y, 0, x, y, r * 2.4);
        halo.addColorStop(0, 'rgba(150,255,140,' + (0.55 * col.glow * pulse).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(150,255,140,0)');
        g.fillStyle = halo;
        g.beginPath(); g.arc(x, y, r * 2.4, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgb(' + Math.round(120 + 110 * col.glow) + ',' + Math.round(170 + 85 * col.glow) + ',120)';
      } else {
        g.fillStyle = '#efe3c4';
      }
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      if (opts && (opts.hover === i || opts.picked === i)) {
        g.strokeStyle = opts.picked === i ? '#ffd36b' : '#ffffff';
        g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.stroke();
      }
    });
  }
  /* A plate of n colonies from a count, scattered by seed; past 300 it is a lawn. */
  function countColonies(n, seed) {
    const r = bw.rng(seed);
    const out = [];
    const shown = Math.min(n, 700);
    const size = n > 300 ? 0.012 : 0.022;
    for (let i = 0; i < shown; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.84;
      out.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, size: size, glow: 0.7 });
    }
    return out;
  }
  function hitColony(c, colonies, event) {
    const box = c.getBoundingClientRect();
    const R = c.width / 2;
    const x = ((event.clientX - box.left) / box.width) * c.width;
    const y = ((event.clientY - box.top) / box.height) * c.height;
    let best = -1, near = Infinity;
    colonies.forEach(function (col, i) {
      const d = Math.hypot(R + col.x * R - x, R + col.y * R - y) - col.size * R;
      if (d < near) { near = d; best = i; }
    });
    return near < 14 ? best : -1;
  }

  /* ------------------------------------------------------------ the jobs */

  const DRAW = {
    plate: function (stage, seed) {
      const p = bw.plate(seed);
      const c = plateCanvas(300);
      c.setAttribute('aria-label', 'A plate of colonies');
      stage.appendChild(c);
      let hover = -1, picked = -1;
      function frame(t) {
        drawPlate(c, p.colonies, { hover: hover, picked: picked, t: reduced() ? 0 : t });
        anim = root.requestAnimationFrame(frame);
      }
      frame(0);
      c.addEventListener('pointermove', function (e) { hover = ui.done ? -1 : hitColony(c, p.colonies, e); c.style.cursor = hover >= 0 ? 'pointer' : 'default'; });
      c.addEventListener('click', function (e) {
        if (ui.done) return;
        const i = hitColony(c, p.colonies, e);
        if (i < 0) return;
        picked = i;
        const out = bw.pickColony(p, i);
        /* After a miss, ring the one you should have had. */
        if (!out.ok) setTimeout(function () { picked = p.colonies.findIndex(function (k) { return k.glow === 1; }); }, 700);
        finish(out.ok, out.line);
      });
    },

    shock: function (stage) {
      const rig = el('div', 'bw-rig');
      const ice = el('div', 'bw-ice');
      const bath = el('div', 'bw-bath');
      ice.setAttribute('aria-label', 'Ice');
      bath.setAttribute('aria-label', 'Water bath at 42 degrees');
      const tube = el('div', 'bw-tube');
      const clock = el('div', 'bw-clock', '0 s');
      rig.append(ice, bath, tube, clock);
      const hold = btn('Hold', 'btn bw-hold', function () {});
      stage.append(rig, hold);
      let t0 = 0, held = false;
      const SPEED = 10; /* ten lab seconds to one real one */
      function tick(t) {
        if (!held) return;
        clock.textContent = Math.floor(((t - t0) / 1000) * SPEED) + ' s';
        anim = root.requestAnimationFrame(tick);
      }
      function down(e) {
        if (ui.done || held) return;
        if (e && e.preventDefault) e.preventDefault();
        held = true; t0 = root.performance.now();
        rig.classList.add('is-in');
        sound('place');
        anim = root.requestAnimationFrame(tick);
      }
      function up() {
        if (!held) return;
        held = false; stopAnim();
        const secs = ((root.performance.now() - t0) / 1000) * SPEED;
        clock.textContent = Math.round(secs) + ' s';
        rig.classList.remove('is-in');
        const out = bw.heatShock(secs);
        const c = plateCanvas(150);
        c.setAttribute('aria-label', out.colonies + ' colonies');
        drawPlate(c, countColonies(out.colonies, ui.seed), null);
        stage.appendChild(c);
        hold.disabled = true;
        finish(out.ok, out.line);
      }
      hold.addEventListener('pointerdown', down);
      hold.addEventListener('pointerup', up);
      hold.addEventListener('pointerleave', up);
      hold.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') down(e); });
      hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') up(); });
      setTimeout(function () { hold.focus(); }, 0);
    },

    mark: function (stage, seed) {
      const st = bw.student(seed);
      const row = el('div', 'bw-strand');
      st.pieces.forEach(function (piece, i) {
        const b = btn('', 'bw-piece', function () {
          if (ui.done) return;
          const out = bw.mark(st, i);
          b.classList.add(out.ok ? 'is-right' : 'is-wrong');
          if (!out.ok) st.fixes.forEach(function (k) { row.children[k].classList.add('is-right'); });
          finish(out.ok, out.line);
        });
        b.setAttribute('aria-label', PIECE_NAME[piece]);
        const img = el('img');
        img.src = 'assets/bench/' + PIECE_ART[piece] + '.png';
        img.alt = '';
        b.appendChild(img);
        b.appendChild(el('span', null, PIECE_NAME[piece]));
        row.appendChild(b);
      });
      stage.appendChild(row);
    },

    dilute: function (stage, seed) {
      const c0 = bw.culture(seed);
      stage.appendChild(el('div', 'bw-od', 'OD ' + c0.od.toFixed(1)));
      const rack = el('div', 'bw-rack');
      const plate = plateCanvas(170);
      plate.hidden = true;
      for (let k = 1; k <= c0.tubes; k++) {
        const t = btn('', 'bw-dtube', function () {
          if (ui.done) return;
          const out = bw.platedFrom(c0, k);
          t.classList.add(out.ok ? 'is-right' : 'is-wrong');
          if (!out.ok) bw.goodTubes(c0).forEach(function (g) { rack.children[g - 1].classList.add('is-right'); });
          plate.hidden = false;
          plate.setAttribute('aria-label', out.count + ' colonies');
          drawPlate(plate, countColonies(out.count, ui.seed + k), null);
          finish(out.ok, out.line);
        });
        t.style.setProperty('--cloud', String(Math.max(0.04, 0.9 - k * 0.12)));
        t.appendChild(el('span', 'bw-dlabel', '10'));
        t.lastChild.appendChild(el('sup', null, '-' + k));
        t.setAttribute('aria-label', 'Tube ' + k + ', diluted ten to the minus ' + k);
        rack.appendChild(t);
      }
      stage.append(rack, plate);
    },

    review: function (stage, seed) {
      const p = bw.paper(seed);
      stage.appendChild(figure(p));
      const row = el('div', 'bw-verdict');
      row.append(
        btn('Accept', 'btn', function () { if (!ui.done) finish(bw.review(p, true).ok, bw.review(p, true).line); }),
        btn('Reject', 'btn', function () { if (!ui.done) finish(bw.review(p, false).ok, bw.review(p, false).line); })
      );
      stage.appendChild(row);
    },
  };

  /* A bar chart with error bars and a dot per repeat, as an SVG. */
  function figure(p) {
    const NS = 'http://www.w3.org/2000/svg';
    function s(tag, attrs) {
      const n = doc.createElementNS(NS, tag);
      for (const k in attrs) n.setAttribute(k, attrs[k]);
      return n;
    }
    const W = 280, H = 190, base = 160, top = 14;
    const max = Math.max.apply(null, p.bars.map(function (b) { return Math.max(b.mean + b.err, Math.max.apply(null, b.dots)); })) * 1.1;
    const y = function (v) { return base - (v / max) * (base - top); };
    const svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'bw-figure', role: 'img', 'aria-label': 'Glow without and with the inducer' });
    svg.appendChild(s('line', { x1: 40, y1: top, x2: 40, y2: base, class: 'bw-axis' }));
    svg.appendChild(s('line', { x1: 40, y1: base, x2: W - 10, y2: base, class: 'bw-axis' }));
    const slots = p.bars.length === 1 ? [{ label: 'without' }, p.bars[0]] : p.bars;
    slots.forEach(function (b, i) {
      const cx = 100 + i * 110;
      const label = s('text', { x: cx, y: H - 10, class: 'bw-tick' });
      label.textContent = b.label;
      svg.appendChild(label);
      if (b.mean === undefined) return;
      svg.appendChild(s('rect', { x: cx - 28, y: y(b.mean), width: 56, height: base - y(b.mean), class: i ? 'bw-bar is-on' : 'bw-bar' }));
      if (b.err) {
        svg.appendChild(s('line', { x1: cx, y1: y(b.mean + b.err), x2: cx, y2: y(b.mean - b.err), class: 'bw-err' }));
        svg.appendChild(s('line', { x1: cx - 8, y1: y(b.mean + b.err), x2: cx + 8, y2: y(b.mean + b.err), class: 'bw-err' }));
        svg.appendChild(s('line', { x1: cx - 8, y1: y(b.mean - b.err), x2: cx + 8, y2: y(b.mean - b.err), class: 'bw-err' }));
      }
      b.dots.forEach(function (v, k) {
        svg.appendChild(s('circle', { cx: cx - 12 + k * 12, cy: y(v), r: 3.5, class: 'bw-dot' }));
      });
    });
    return svg;
  }

  /* One name per room's prop (js/world.js), spelled out so tests can read them. */
  S.actions.register('benchwork-plate', function () { start('plate'); });
  S.actions.register('benchwork-shock', function () { start('shock'); });
  S.actions.register('benchwork-mark', function () { start('mark'); });
  S.actions.register('benchwork-dilute', function () { start('dilute'); });
  S.actions.register('benchwork-review', function () { start('review'); });

  S.benchworkUI = { open: start };
})(typeof window !== 'undefined' ? window : globalThis);
