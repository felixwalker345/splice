/*
 * Splice: the swimming dish on screen. All the DOM, the canvas and the storage; the
 * rules are pure and tested in js/swim.js.
 *
 * Opened by the flow dish in the lab (#swim-open) or Splice.swimView.open(). You pick
 * an arena and a strain, and watch: a minute of dish time a second, or four times that
 * if you are in a hurry. Nothing runs while the lid is shut.
 *
 * One event goes out on document:
 *
 *   'splice:swim'  { arena, trial, passed, says, cleared }  when a trial finishes
 *
 * The cells, their trails, the glow and the mist are drawn by code, which docs/rules.md
 * rule 3 allows: they are abstract. The dish itself is CSS and the room's own art.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const model = S.swim;
  if (!doc || !model) return;

  const SCALE = 5; /* screen pixels to a dish unit */
  const W = model.WIDTH * SCALE;
  const H = model.HEIGHT * SCALE;
  const PACE = 1000; /* milliseconds a dish minute takes while you watch */

  const COLOUR = {
    glass: '#193c3e',
    wall: '#0b5e65',
    mine: '#2ce8f5',
    vance: '#e43b44',
    rival: '#f77622',
    dead: '#5a6988',
    sugar: '#feae34',
    poison: '#a22633',
    light: '#fee761',
    mist: '#3e8948',
    goal: '#c0cbdc',
  };

  let record = model.sanitise(null);
  let arena = null;
  let trialIndex = 0;
  let state = null;
  let results = [];
  let ids = [];
  let strainName = '';
  let playing = false;
  let fast = false;
  let raf = 0;
  let last = 0;
  const el = {};

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }

  function load() {
    const s = store();
    if (!s) { record = model.sanitise(null); return; }
    try { record = model.sanitise(JSON.parse(s.getItem(model.STORAGE_KEY) || 'null')); }
    catch (e) { record = model.sanitise(null); }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(model.STORAGE_KEY, JSON.stringify(record)); } catch (e) { /* a full store is not worth a crash */ }
  }

  /* The strains you have to hand: the bench, and anything saved as a cassette. */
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

  /* ---------------------------------------------------------------- bits */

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

  /* ------------------------------------------------------------ the list */

  function arenaRow(item) {
    const done = record.cleared[item.id];
    const row = node('li', 'swim-row' + (done ? ' is-done' : '') + (arena && arena.id === item.id ? ' is-on' : ''));
    const pick = button(item.title, 'swim-pick');
    pick.addEventListener('click', function () { choose(item); });
    row.appendChild(pick);
    row.appendChild(node('p', 'hint-line', item.brief));
    if (done) row.appendChild(node('p', 'swim-done', 'Cleared in ' + done.blocks + ' blocks'));
    return row;
  }

  function renderList() {
    const list = el.list;
    if (!list) return;
    list.textContent = '';
    const open = model.openArenas(passedLevels());
    if (!open.length) {
      list.appendChild(node('li', 'hint-line', 'The dish is dry. Learn to drive a cell first: that is lesson sixteen.'));
      return;
    }
    for (const item of open) list.appendChild(arenaRow(item));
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
    pick.swimOptions = options;
    const chosen = options[0];
    ids = chosen.ids.slice();
    strainName = chosen.name;
  }

  function onStrainChange() {
    const options = el.strain.swimOptions || [];
    const chosen = options.find(function (o) { return o.name === el.strain.value; });
    if (!chosen) return;
    ids = chosen.ids.slice();
    strainName = chosen.name;
    stop();
    setUp();
  }

  /* ------------------------------------------------------------ the dish */

  function blobGradient(ctx, x, y, r, colour, alpha) {
    const grad = ctx.createRadialGradient(x * SCALE, y * SCALE, 0, x * SCALE, y * SCALE, r * SCALE);
    grad.addColorStop(0, colour);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  function drawFields(ctx, trial) {
    for (const field of trial.fields || []) {
      const colour = field.kind === 'light' ? COLOUR.light : field.hazard ? COLOUR.poison : COLOUR.sugar;
      if (field.ramp) {
        const grad = ctx.createLinearGradient(field.from * SCALE, 0, field.to * SCALE, 0);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, colour);
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = grad;
        ctx.fillRect(field.from * SCALE, 0, W - field.from * SCALE, H);
        ctx.globalAlpha = 1;
      } else if (field.band) {
        blobGradient(ctx, field.at, model.HEIGHT / 2, field.width * 2.2, colour, 0.3);
      } else {
        blobGradient(ctx, field.x, field.y, field.r, colour, field.kind === 'light' ? 0.26 : 0.3);
      }
    }
  }

  /* The call in the water, as a haze over the squares that hold it. */
  function drawSignals(ctx) {
    const names = Object.keys(state.signals);
    if (!names.length) return;
    const cw = W / model.GRID;
    const ch = H / model.ROWS;
    for (const name of names) {
      const grid = state.signals[name];
      for (let i = 0; i < grid.length; i++) {
        const level = grid[i];
        if (level < 0.02) continue;
        ctx.globalAlpha = Math.min(0.3, level * 0.4);
        ctx.fillStyle = COLOUR.mist;
        ctx.fillRect((i % model.GRID) * cw, Math.floor(i / model.GRID) * ch, cw, ch);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawGoal(ctx, trial) {
    const at = trial.goal && trial.goal.at;
    if (!at) return;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = COLOUR.goal;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(at.x * SCALE, at.y * SCALE, at.r * SCALE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCell(ctx, cell, colour, lit) {
    if (!cell.alive) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = COLOUR.dead;
      ctx.beginPath();
      ctx.arc(cell.x * SCALE, cell.y * SCALE, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }
    /* The track it has swum, fading out behind it. */
    if (cell.trail.length >= 4) {
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.18;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cell.trail[0] * SCALE, cell.trail[1] * SCALE);
      for (let i = 2; i < cell.trail.length; i += 2) ctx.lineTo(cell.trail[i] * SCALE, cell.trail[i + 1] * SCALE);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const x = cell.x * SCALE;
    const y = cell.y * SCALE;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cell.dir);
    if (lit > 0.02) {
      ctx.globalAlpha = Math.min(0.5, lit);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    /* The tail: a bundle when it is running, a mess when it is tumbling. */
    ctx.strokeStyle = colour;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const wiggle = cell.tumbling > 0 ? 3.2 : 1.2;
    for (let i = 0; i <= 4; i++) {
      const bx = -3 - i * 1.6;
      const by = Math.sin(i * 1.3 + state.t * (cell.tumbling > 0 ? 40 : 14)) * wiggle;
      if (i === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /* How brightly a cell is glowing, from whatever reporter it carries. */
  function glowOf(strain, cell) {
    if (!strain.reporters.length) return 0;
    let most = 0;
    for (const r of strain.reporters) most = Math.max(most, (cell.levels[r.protein] || 0) / 700);
    return Math.min(1, most);
  }

  function draw() {
    const canvas = el.canvas;
    if (!canvas || !state) return;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    if (canvas.width !== W * ratio) { canvas.width = W * ratio; canvas.height = H * ratio; }
    ctx.scale(ratio, ratio);
    ctx.fillStyle = COLOUR.glass;
    ctx.fillRect(0, 0, W, H);
    drawFields(ctx, state.trial);
    drawSignals(ctx);
    drawGoal(ctx, state.trial);
    for (const cell of state.theirs) {
      drawCell(ctx, cell, COLOUR[state.rival.colour] || COLOUR.rival, glowOf(state.rival, cell));
    }
    for (const cell of state.cells) drawCell(ctx, cell, COLOUR.mine, glowOf(state.strain, cell));
    ctx.strokeStyle = COLOUR.wall;
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  /* ------------------------------------------------------------- the run */

  function setUp() {
    if (!arena) return;
    const trial = arena.trials[trialIndex];
    state = model.start(arena, trial.id, ids.length ? ids : ['J23119', 'B0034', 'GFP', 'B0015'], { seed: 7 });
    renderStatus();
    draw();
  }

  function renderStatus() {
    if (!el.clock) return;
    const trial = arena.trials[trialIndex];
    el.clock.textContent = state
      ? 'Minute ' + Math.round(state.t) + ' of ' + state.minutes
      : '';
    el.goal.textContent = trial.goal.text;
    el.says.textContent = state ? model.describe(state) : '';
    el.trials.textContent = '';
    arena.trials.forEach(function (t, i) {
      const got = results[i];
      const tab = node('li', 'swim-trial' + (i === trialIndex ? ' is-on' : '') + (got ? (got.passed ? ' is-pass' : ' is-fail') : ''));
      tab.textContent = (got ? (got.passed ? '✓ ' : '✗ ') : '') + t.name;
      if (got) tab.appendChild(node('span', 'hint-line', ' ' + got.says));
      el.trials.appendChild(tab);
    });
    el.play.textContent = playing ? 'Pause' : state && state.over ? 'Again' : 'Watch it';
    const warn = ids.length ? engineWarning() : 'Build something at the bench first.';
    el.warn.textContent = warn || '';
    el.warn.hidden = !warn;
  }

  function engineWarning() {
    if (!S.engine) return '';
    const check = S.engine.validate(ids);
    if (check.ok) return '';
    return 'That circuit does not build: ' + (check.errors[0] ? check.errors[0].text : 'check the order.');
  }

  function tick(now) {
    raf = 0;
    if (!playing || !state) return;
    const gap = Math.min(250, now - last);
    last = now;
    const minutes = (gap / PACE) * (fast ? 4 : 1);
    let left = minutes;
    while (left > 0 && !state.over) {
      const dt = Math.min(0.1, left);
      model.step(state, dt);
      left -= dt;
    }
    draw();
    renderStatus();
    if (state.over) finishTrial();
    else raf = globalThis.requestAnimationFrame(tick);
  }

  function play() {
    if (!state) setUp();
    if (state.over) { results = []; trialIndex = 0; setUp(); }
    if (!ids.length) { renderStatus(); return; }
    playing = true;
    last = globalThis.performance ? globalThis.performance.now() : Date.now();
    renderStatus();
    raf = globalThis.requestAnimationFrame(tick);
  }

  function stop() {
    playing = false;
    if (raf) globalThis.cancelAnimationFrame(raf);
    raf = 0;
  }

  function finishTrial() {
    stop();
    const marked = model.mark(state);
    results[trialIndex] = marked;
    tell(marked);
    if (trialIndex < arena.trials.length - 1 && marked.passed) {
      trialIndex += 1;
      setUp();
      play();
      return;
    }
    const all = arena.trials.length === results.filter(Boolean).length
      && results.every(function (r) { return r && r.passed; });
    if (all) award();
    renderStatus();
    draw();
  }

  function tell(marked) {
    const detail = {
      arena: arena.id, trial: arena.trials[trialIndex].id,
      passed: marked.passed, says: marked.says, cleared: model.clearedCount(record),
    };
    doc.dispatchEvent(new globalThis.CustomEvent('splice:swim', { detail: detail }));
  }

  function award() {
    const first = !record.cleared[arena.id];
    record.cleared[arena.id] = { blocks: ids.length };
    save();
    renderList();
    const lines = [];
    if (first) {
      if (S.wallet && S.coins && typeof S.wallet.earn === 'function') {
        const paid = S.wallet.earn(S.coins.PAY.daily, 'swim');
        if (paid) lines.push(paid + ' coins');
      }
      if (S.app && S.app.note) S.app.note('swim-cleared', model.clearedCount(record));
      if (S.audio && S.audio.cue) S.audio.cue('unlock');
    } else if (S.audio && S.audio.play) {
      S.audio.play('success');
    }
    if (S.lab && S.lab.toast) {
      S.lab.toast(arena.title, first
        ? 'The dish does what you asked of it' + (lines.length ? '. ' + lines.join(', ') + '.' : '.')
        : 'Still works.');
    }
  }

  function choose(item) {
    stop();
    arena = item;
    trialIndex = 0;
    results = [];
    renderList();
    el.about.textContent = item.about;
    el.hints.textContent = '';
    item.hints.forEach(function (hint, i) {
      const line = node('li', 'hint-line', hint);
      line.hidden = i > 0;
      el.hints.appendChild(line);
    });
    el.more.hidden = item.hints.length < 2;
    setUp();
  }

  function showNextHint() {
    const hidden = Array.from(el.hints.children).find(function (li) { return li.hidden; });
    if (hidden) hidden.hidden = false;
    el.more.hidden = !Array.from(el.hints.children).some(function (li) { return li.hidden; });
  }

  /* ------------------------------------------------------------- the page */

  function build() {
    const host = doc.getElementById('swim-body');
    if (!host || host.dataset.built) return;
    host.dataset.built = 'yes';

    const left = node('div', 'swim-side');
    left.appendChild(node('h3', null, 'The dishes'));
    el.list = node('ul', 'swim-list');
    left.appendChild(el.list);

    const right = node('div', 'swim-main');
    el.about = node('p', 'swim-about');
    right.appendChild(el.about);

    const bar = node('div', 'swim-bar');
    el.strain = node('select', 'swim-strain');
    el.strain.addEventListener('change', onStrainChange);
    bar.appendChild(el.strain);
    el.play = button('Watch it');
    el.play.addEventListener('click', function () { if (playing) { stop(); renderStatus(); } else play(); });
    bar.appendChild(el.play);
    el.fast = button('×4', 'btn btn-quiet');
    el.fast.addEventListener('click', function () {
      fast = !fast;
      el.fast.classList.toggle('is-on', fast);
    });
    bar.appendChild(el.fast);
    el.clock = node('span', 'swim-clock');
    bar.appendChild(el.clock);
    right.appendChild(bar);

    el.warn = node('p', 'swim-warn');
    el.warn.hidden = true;
    right.appendChild(el.warn);

    el.canvas = node('canvas', 'swim-canvas');
    el.canvas.width = W;
    el.canvas.height = H;
    el.canvas.style.width = W + 'px';
    el.canvas.style.height = H + 'px';
    right.appendChild(el.canvas);

    el.goal = node('p', 'swim-goal');
    right.appendChild(el.goal);
    el.says = node('p', 'hint-line');
    right.appendChild(el.says);
    el.trials = node('ul', 'swim-trials');
    right.appendChild(el.trials);
    el.hints = node('ul', 'swim-hints');
    right.appendChild(el.hints);
    el.more = button('Another hint', 'btn btn-quiet');
    el.more.addEventListener('click', showNextHint);
    el.more.hidden = true;
    right.appendChild(el.more);

    host.appendChild(left);
    host.appendChild(right);
  }

  function open() {
    build();
    load();
    renderList();
    renderStrains();
    const open_ = model.openArenas(passedLevels());
    if (!arena && open_.length) choose(open_[0]);
    else if (arena) { renderStatus(); draw(); }
    const dialog = doc.getElementById('swim-dialog');
    if (dialog && typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
  }

  function init() {
    const dialog = doc.getElementById('swim-dialog');
    if (!dialog) return;
    load();
    dialog.addEventListener('close', stop);
    if (S.actions) S.actions.register('swim-open', open);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.swimView = {
    open: open,
    close: function () {
      stop();
      const dialog = doc.getElementById('swim-dialog');
      if (dialog && dialog.open) dialog.close();
    },
    recordOf: function () { return record; },
    /* For the smoke test: run the chosen dish right through without watching it. */
    settle: function () {
      if (!state) return null;
      while (!state.over) model.step(state, 0.1);
      finishTrial();
      return results;
    },
  };
})();
