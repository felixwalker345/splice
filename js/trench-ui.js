/*
 * Splice: the trench on screen. All the DOM, both canvases and the storage; the rules
 * are pure and tested in js/noise.js and js/trench.js.
 *
 * Opened by the mother machine in the lab (#trench-open) or Splice.trenchView.open().
 * You pick a job and a strain, and watch: one channel per column, the mother held at
 * the closed end, her daughters pushed down behind her and out of the picture. Under
 * the channels the same cells are drawn again as a family tree, time running left to
 * right, so a state that gets handed down is a line you can follow with a finger.
 *
 * One event goes out on document:
 *
 *   'splice:trench'  { job, passed, mean, cv, cleared }  when a job finishes
 *
 * The cells and the tree are drawn by code, which docs/rules.md rule 3 allows: a cell
 * this close up is an abstract thing. The machine around them is CSS and room art.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const model = S.noise;
  const jobs = S.trench;
  if (!doc || !model || !jobs) return;

  const WIDE = 700; /* the canvas never grows past this, so the panel always fits */
  let LANE = 46; /* screen pixels across one channel, narrowed when there are many */
  let CELL = 13; /* across a cell */
  const TOP = 26; /* the closed end of the channels */
  const TREE_H = 190;
  const PACE = 420; /* milliseconds a dish minute takes while you watch */

  const COLOUR = {
    glass: '#0d2b33',
    chip: '#15323b',
    wall: '#2a4f5a',
    body: '#8ba7ae',
    dead: '#4a5560',
    green: '#4fe36b',
    red: '#f0506a',
    blue: '#64b6ff',
    ink: '#c0cbdc',
    faint: 'rgba(192,203,220,0.35)',
    track: '#16343d',
    branch: 'rgba(192,203,220,0.75)',
    dose: '#ffb347',
  };

  let record = jobs.sanitise(null);
  let job = null;
  let run = null;
  let result = null;
  let ids = [];
  let strainName = '';
  let playing = false;
  let fast = false;
  let raf = 0;
  let last = 0;
  let watching = 0; /* which channel the tree is drawn for */
  const el = {};

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }

  function load() {
    const s = store();
    if (!s) { record = jobs.sanitise(null); return; }
    try { record = jobs.sanitise(JSON.parse(s.getItem(jobs.STORAGE_KEY) || 'null')); }
    catch (e) { record = jobs.sanitise(null); }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(jobs.STORAGE_KEY, JSON.stringify(record)); } catch (e) { /* a full store is not a crash */ }
  }

  function cassettes() {
    const s = store();
    if (!s) return [];
    try {
      const data = JSON.parse(s.getItem('splice.cassettes.v1') || 'null');
      const list = data && Array.isArray(data.cassettes) ? data.cassettes : [];
      return list.filter(function (c) { return c && Array.isArray(c.ids) && c.ids.length; });
    } catch (e) { return []; }
  }

  function benchStrain() {
    const bench = S.app && S.app.bench ? S.app.bench() : null;
    const built = bench && Array.isArray(bench.construct) ? bench.construct.filter(Boolean) : [];
    return built.length ? built : null;
  }

  function passedLevels() {
    const stars = S.app && S.app.stars ? S.app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* ------------------------------------------------------------------ bits */

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  function button(label, cls) {
    const b = node('button', cls || 'btn', label);
    b.type = 'button';
    return b;
  }

  /* ------------------------------------------------------------- the list */

  function jobRow(item) {
    const done = record.cleared[item.id];
    const row = node('li', 'trench-row' + (done ? ' is-done' : '') + (job && job.id === item.id ? ' is-on' : ''));
    const pick = button(item.title, 'trench-pick');
    pick.addEventListener('click', function () { choose(item); });
    row.appendChild(pick);
    row.appendChild(node('p', 'hint-line', item.brief));
    if (done) row.appendChild(node('p', 'trench-done', 'Done in ' + done.blocks + ' blocks'));
    return row;
  }

  function renderList() {
    if (!el.list) return;
    el.list.textContent = '';
    const open = jobs.jobsFor(passedLevels());
    if (!open.length) {
      el.list.appendChild(node('li', 'hint-line', 'Nothing yet. Tag a gene first: that is lesson eleven.'));
      return;
    }
    for (const item of open) el.list.appendChild(jobRow(item));
  }

  /* ----------------------------------------------------------- the strain */

  function renderStrains() {
    const pick = el.strain;
    if (!pick) return;
    pick.textContent = '';
    const options = [];
    const bench = benchStrain();
    if (bench) options.push({ name: 'What is on the bench', ids: bench });
    for (const c of cassettes()) options.push({ name: c.name || 'A saved strain', ids: c.ids });
    if (!options.length) {
      pick.appendChild(new globalThis.Option('Nothing built yet', ''));
      ids = [];
      return;
    }
    for (const item of options) pick.appendChild(new globalThis.Option(item.name, item.name));
    pick.trenchOptions = options;
    ids = options[0].ids.slice();
    strainName = options[0].name;
  }

  function onStrainChange() {
    const options = el.strain.trenchOptions || [];
    const chosen = options.find(function (o) { return o.name === el.strain.value; });
    if (!chosen) return;
    ids = chosen.ids.slice();
    strainName = chosen.name;
    setUp();
  }

  /* ------------------------------------------------------- drawing a cell */

  /* A cell's colour: its reporters mixed, over the plain grey of a cell making none. */
  function tintOf(cell) {
    if (!cell.alive) return { fill: COLOUR.dead, glow: 0, dead: true };
    const shades = model.shades(run.plan, cell);
    /*
     * A cell carrying what the dose asks for shows it, even when the player has put no
     * colour on that gene: otherwise the one fact the job turns on is invisible.
     */
    if (run.challenge) {
      const held = model.levels(run.plan, cell)[run.challenge.protein] || 0;
      if (held >= run.challenge.needs) shades.blue = Math.max(shades.blue || 0, 0.7);
    }
    let best = 0;
    let colour = COLOUR.body;
    for (const name of Object.keys(shades)) {
      if (shades[name] <= best) continue;
      best = shades[name];
      colour = COLOUR[name] || COLOUR.green;
    }
    const lit = Math.min(1, best);
    return { fill: lit > 0.03 ? mix(COLOUR.body, colour, Math.min(1, lit * 1.4)) : COLOUR.body, glow: lit };
  }

  function mix(a, b, k) {
    const pa = hex(a);
    const pb = hex(b);
    const out = pa.map(function (v, i) { return Math.round(v + (pb[i] - v) * k); });
    return 'rgb(' + out.join(',') + ')';
  }

  function hex(s) {
    return [1, 3, 5].map(function (i) { return parseInt(s.slice(i, i + 2), 16); });
  }

  function drawTrench() {
    const ctx = el.canvas.getContext('2d');
    const w = el.canvas.width;
    const h = el.canvas.height;
    ctx.fillStyle = COLOUR.glass;
    ctx.fillRect(0, 0, w, h);
    if (!run) return;

    run.lanes.forEach(function (lane, i) {
      const x = 14 + i * LANE;
      /* The channel: a slot cut in the chip, closed at the top. */
      ctx.fillStyle = COLOUR.chip;
      ctx.fillRect(x - 4, TOP - 10, CELL + 8, h - TOP - 4);
      ctx.strokeStyle = i === watching ? COLOUR.ink : COLOUR.wall;
      ctx.lineWidth = i === watching ? 2 : 1;
      ctx.strokeRect(x - 4.5, TOP - 10.5, CELL + 9, h - TOP - 3);

      let y = TOP;
      lane.line.forEach(function (cell, depth) {
        const length = Math.max(10, (cell.size / model.TUNE.bornAt) * 15);
        const tint = tintOf(cell);
        if (tint.glow > 0.05) {
          ctx.shadowColor = tint.fill;
          ctx.shadowBlur = 8 + 14 * tint.glow;
        }
        ctx.fillStyle = tint.fill;
        rod(ctx, x, y, CELL, length);
        ctx.shadowBlur = 0;
        if (tint.dead) {
          /* A cell the dose stopped: hollow, and left where it fell. */
          ctx.strokeStyle = COLOUR.glass;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x + 2, y + length / 2);
          ctx.lineTo(x + CELL - 2, y + length / 2);
          ctx.stroke();
        }
        if (depth === 0) {
          /* The mother: the one cell that never washes away. */
          ctx.strokeStyle = COLOUR.ink;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 7, y - 3);
          ctx.lineTo(x + CELL + 7, y - 3);
          ctx.stroke();
        }
        y += length + 3;
      });
    });

    /* The clock, and the dose if one has landed. */
    ctx.fillStyle = COLOUR.ink;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(Math.round(run.t) + ' min', 14, 14);
    if (run.dosed) {
      ctx.fillStyle = COLOUR.dose;
      ctx.fillText(run.challenge.says, 90, 14);
    }
  }

  function rod(ctx, x, y, w, h) {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + w, y + h - r);
    ctx.arc(x + r, y + h - r, r, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
  }

  /* -------------------------------------------------------- the family tree

   One channel's history. Every cell is a line running from its birth to its own next
   division; at a division the line drops a short branch to the daughter and carries on.
   The colour is the state the cell was in at the time, so a decision that is handed
   down shows as a whole corner of the tree in one colour.
  */

  function drawTree() {
    const ctx = el.tree.getContext('2d');
    const w = el.tree.width;
    const h = el.tree.height;
    ctx.fillStyle = COLOUR.glass;
    ctx.fillRect(0, 0, w, h);
    if (!run) return;
    const lane = run.lanes[watching];
    if (!lane) return;

    /*
     * The mother's line, and the daughters she has thrown off lately. Each daughter is
     * her own line from the moment she was born until she is pushed out of the picture,
     * in the colour she was showing: a decision handed down is a row that matches the
     * one above it, and a cell that changed its mind is a row that does not.
     */
    const window_ = Math.min(run.minutes, 160);
    const from = Math.max(0, run.t - window_);
    const span = Math.max(1, run.t - from);
    const atX = function (t) { return 40 + ((Math.max(from, t) - from) / span) * (w - 54); };

    const mine = run.births.filter(function (b) {
      return b.lane === watching && b.at >= from && b.mother === lane.mother.id;
    });
    const byId = Object.create(null);
    for (const cell of lane.line.concat(lane.washed)) byId[cell.id] = cell;

    const rows = [lane.mother.id];
    const lines = Object.create(null);
    lines[lane.mother.id] = { from: from, to: run.t, marks: [], now: model.shades(run.plan, lane.mother) };
    for (const b of mine) {
      rows.push(b.daughter);
      const cell = byId[b.daughter];
      lines[b.mother].marks.push({ t: b.at, tint: b.motherShades });
      lines[b.daughter] = {
        from: b.at,
        to: cell && cell.washedAt ? cell.washedAt : run.t,
        marks: [],
        now: cell ? model.shades(run.plan, cell) : b.daughterShades,
        born: b.daughterShades,
      };
    }
    /* A daughter's own divisions, so her line is coloured along its length too. */
    for (const b of run.births) {
      if (b.lane !== watching || !lines[b.mother] || b.mother === lane.mother.id) continue;
      lines[b.mother].marks.push({ t: b.at, tint: b.motherShades });
    }
    for (const id of Object.keys(lines)) {
      lines[id].marks.sort(function (x, y) { return x.t - y.t; });
    }

    const rowH = Math.min(24, (h - 26) / Math.max(1, rows.length));
    const atY = function (id) {
      const i = rows.indexOf(id);
      return 16 + (i < 0 ? rows.length - 1 : i) * rowH + rowH / 2;
    };

    ctx.lineWidth = Math.max(2, rowH - 5);
    ctx.lineCap = 'butt';
    /* A track under every line first: a cell showing no colour is still a cell. */
    ctx.strokeStyle = COLOUR.track;
    for (const id of Object.keys(lines)) {
      stroke(ctx, atX(lines[id].from), atY(id), atX(lines[id].to));
    }
    for (const id of Object.keys(lines)) {
      const line = lines[id];
      const y = atY(id);
      let at = line.from;
      for (const mark of line.marks) {
        if (mark.t > line.to) break;
        ctx.strokeStyle = shade(mark.tint);
        stroke(ctx, atX(at), y, atX(mark.t));
        at = mark.t;
      }
      ctx.strokeStyle = shade(line.now);
      stroke(ctx, atX(at), y, atX(line.to));
    }

    /* The branches: a drop from mother to daughter at the moment of division. */
    ctx.strokeStyle = COLOUR.branch;
    ctx.lineWidth = 2;
    for (const b of mine) {
      if (!lines[b.daughter]) continue;
      const x = atX(b.at);
      ctx.beginPath();
      ctx.moveTo(x, atY(b.mother));
      ctx.lineTo(x, atY(b.daughter));
      ctx.stroke();
      ctx.fillStyle = COLOUR.branch;
      ctx.beginPath();
      ctx.arc(x, atY(b.daughter), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (run.challenge && run.challenge.at >= from && run.t >= run.challenge.at) {
      ctx.strokeStyle = COLOUR.dose;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(atX(run.challenge.at), 8);
      ctx.lineTo(atX(run.challenge.at), h - 4);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.fillStyle = COLOUR.ink;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('mother', 2, atY(lane.mother.id) + 3);
    rows.forEach(function (id, i) {
      if (i === 0) return;
      ctx.fillText('daughter ' + i, 2, atY(id) + 3);
    });
    ctx.fillText(Math.round(from) + ' min', 40, h - 3);
    const nowAt = 'now, ' + Math.round(run.t) + ' min';
    ctx.fillText(nowAt, w - 8 - ctx.measureText(nowAt).width, h - 3);
  }

  function stroke(ctx, x1, y, x2) {
    if (x2 <= x1) return;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  }

  /* A cell's colours as one line colour: dark when it is off, its own colour when on. */
  function shade(tint) {
    let best = 0;
    let colour = COLOUR.green;
    for (const name of Object.keys(tint || {})) {
      if (tint[name] <= best) continue;
      best = tint[name];
      colour = COLOUR[name] || COLOUR.green;
    }
    return mix('#1d3a44', colour, Math.min(1, best * 1.3));
  }

  /* ------------------------------------------------------------ the status */

  function renderStatus() {
    if (!el.goal) return;
    el.goal.textContent = job ? job.goal : '';
    el.clock.textContent = run ? Math.round(run.t) + ' / ' + run.minutes + ' min' : '';
    el.play.textContent = playing ? 'Pause' : run && run.t >= run.minutes ? 'Again' : 'Watch it';
    el.marks.textContent = '';
    if (!job) return;
    const marks = result ? result.marks : job.marks.map(function (m) { return { says: m.says, met: false }; });
    for (const m of marks) {
      el.marks.appendChild(node('li', 'trench-mark' + (m.met ? ' is-met' : ''), (m.met ? '✓ ' : '· ') + m.says));
    }
    el.says.textContent = result ? result.lines.join(' · ') : liveLine();
  }

  /* While it is running, the numbers so far: the same two every job is marked on. */
  function liveLine() {
    if (!run || !run.plan.ok) return 'Nothing to watch yet.';
    const r = model.readOut(run, null);
    return 'Average ' + Math.round(r.mean) + ' AU, spread ' + Math.round(r.cv * 100) + '%';
  }

  /* --------------------------------------------------------------- running */

  function setUp() {
    stop();
    result = null;
    run = null;
    if (!job) return;
    if (!ids.length) {
      el.warn.hidden = false;
      el.warn.textContent = 'Build something on the bench first.';
      renderStatus();
      return;
    }
    run = jobs.begin(job, ids, {});
    el.warn.hidden = run.plan.ok;
    if (!run.plan.ok) el.warn.textContent = 'This strain reads nothing: it needs a starter and a gene.';
    sizeCanvas();
    renderStatus();
    draw();
  }

  function sizeCanvas() {
    const lanes = run ? run.lanes.length : 8;
    LANE = Math.min(46, Math.floor((WIDE - 28) / lanes));
    CELL = Math.max(7, LANE - 33);
    const w = 28 + lanes * LANE;
    el.canvas.width = w;
    el.canvas.height = 240;
    el.canvas.style.width = w + 'px';
    el.canvas.style.height = '240px';
    el.tree.width = w;
    el.tree.height = TREE_H;
    el.tree.style.width = w + 'px';
    el.tree.style.height = TREE_H + 'px';
  }

  function draw() {
    drawTrench();
    drawTree();
  }

  function play() {
    if (!run || !run.plan.ok) return;
    if (run.t >= run.minutes) setUp();
    if (!run) return;
    playing = true;
    last = 0;
    renderStatus();
    raf = globalThis.requestAnimationFrame(tick);
  }

  function tick(now) {
    if (!playing) return;
    if (!last) last = now;
    const seconds = Math.min(0.2, (now - last) / 1000);
    last = now;
    /*
     * Always a whole number of the model's own windows, so a watched run and a checked
     * run come out the same. A dropped frame costs time, never fairness.
     */
    const want = (seconds * 1000 * (fast ? 4 : 1)) / PACE;
    const windows = Math.floor(want / run.step);
    if (windows > 0) model.advance(run, windows * run.step);
    draw();
    el.clock.textContent = Math.round(run.t) + ' / ' + run.minutes + ' min';
    el.says.textContent = liveLine();
    if (run.t >= run.minutes - 1e-9) {
      finish();
      return;
    }
    raf = globalThis.requestAnimationFrame(tick);
  }

  function stop() {
    playing = false;
    if (raf) globalThis.cancelAnimationFrame(raf);
    raf = 0;
  }

  function finish() {
    stop();
    result = jobs.mark(job, run);
    if (result.passed) award();
    renderStatus();
    draw();
    doc.dispatchEvent(new globalThis.CustomEvent('splice:trench', {
      detail: {
        job: job.id,
        passed: result.passed,
        mean: result.mean,
        cv: result.cv,
        cleared: jobs.clearedCount(record),
      },
    }));
  }

  function award() {
    const first = !record.cleared[job.id];
    record.cleared[job.id] = { blocks: ids.length };
    save();
    renderList();
    const lines = [];
    if (first) {
      if (S.wallet && S.coins && typeof S.wallet.earn === 'function') {
        const paid = S.wallet.earn(S.coins.PAY.daily, 'trench');
        if (paid) lines.push(paid + ' coins');
      }
      if (S.app && S.app.note) S.app.note('trench-cleared', jobs.clearedCount(record));
      if (S.audio && S.audio.cue) S.audio.cue('unlock');
    } else if (S.audio && S.audio.play) {
      S.audio.play('success');
    }
    if (S.lab && S.lab.toast) {
      S.lab.toast(job.title, first
        ? 'The family did what you asked' + (lines.length ? '. ' + lines.join(', ') + '.' : '.')
        : 'Still holds.');
    }
  }

  function choose(item) {
    stop();
    job = item;
    watching = 0;
    renderList();
    el.about.textContent = item.note;
    setUp();
  }

  /* --------------------------------------------------------------- the page */

  function build() {
    const host = doc.getElementById('trench-body');
    if (!host || host.dataset.built) return;
    host.dataset.built = 'yes';

    const left = node('div', 'trench-side');
    left.appendChild(node('h3', null, 'The jobs'));
    el.list = node('ul', 'trench-list');
    left.appendChild(el.list);

    const right = node('div', 'trench-main');
    el.about = node('p', 'trench-about');
    right.appendChild(el.about);

    const bar = node('div', 'trench-bar');
    el.strain = node('select', 'trench-strain');
    el.strain.addEventListener('change', onStrainChange);
    bar.appendChild(el.strain);
    el.play = button('Watch it');
    el.play.addEventListener('click', function () {
      if (playing) { stop(); renderStatus(); } else play();
    });
    bar.appendChild(el.play);
    el.fast = button('×4', 'btn btn-quiet');
    el.fast.addEventListener('click', function () {
      fast = !fast;
      el.fast.classList.toggle('is-on', fast);
    });
    bar.appendChild(el.fast);
    el.clock = node('span', 'trench-clock');
    bar.appendChild(el.clock);
    right.appendChild(bar);

    el.warn = node('p', 'trench-warn');
    el.warn.hidden = true;
    right.appendChild(el.warn);

    el.canvas = node('canvas', 'trench-canvas');
    el.canvas.addEventListener('click', function (ev) {
      if (!run) return;
      const box = el.canvas.getBoundingClientRect();
      const lane = Math.floor((ev.clientX - box.left - 10) / LANE);
      if (lane >= 0 && lane < run.lanes.length) {
        watching = lane;
        draw();
      }
    });
    right.appendChild(el.canvas);
    right.appendChild(node('p', 'trench-caption', 'The family of the channel you tap'));
    el.tree = node('canvas', 'trench-tree');
    right.appendChild(el.tree);

    el.goal = node('p', 'trench-goal');
    right.appendChild(el.goal);
    el.says = node('p', 'hint-line');
    right.appendChild(el.says);
    el.marks = node('ul', 'trench-marks');
    right.appendChild(el.marks);

    host.appendChild(left);
    host.appendChild(right);
    sizeCanvas();
  }

  function open() {
    build();
    load();
    renderList();
    renderStrains();
    const open_ = jobs.jobsFor(passedLevels());
    if (!job && open_.length) choose(open_[0]);
    else if (job) { renderStatus(); draw(); }
    const dialog = doc.getElementById('trench-dialog');
    if (dialog && typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
  }

  function init() {
    const dialog = doc.getElementById('trench-dialog');
    if (!dialog) return;
    load();
    dialog.addEventListener('close', stop);
    if (S.actions) S.actions.register('trench-open', open);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.trenchView = {
    open: open,
    close: function () {
      stop();
      const dialog = doc.getElementById('trench-dialog');
      if (dialog && dialog.open) dialog.close();
    },
    recordOf: function () { return record; },
    /* For the smoke test: run the chosen job right through without watching it. */
    settle: function () {
      if (!run) return null;
      stop();
      model.advance(run, run.minutes - run.t);
      finish();
      return result;
    },
  };
})();
