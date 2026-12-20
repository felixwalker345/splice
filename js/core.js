/*
 * Splice core: drag genetic parts onto a strand of DNA and watch the cell respond.
 * Everything biological lives in engine.js and parts.js; this file is only the screen.
 */
(function () {
  'use strict';
  const { parts, engine, goals } = globalThis.Splice;
  const $ = (id) => document.getElementById(id);
  const SAVE_KEY = 'splice.core.v1';

  /* The starter tray: enough for a glow, a switch, a NOT gate, a toggle and a repressilator. */
  const TRAY = [
    ['Starters', 'They start the reading', ['J23100', 'J23106', 'pLac', 'pTet', 'pBAD', 'pLam']],
    ['Volume', 'How loudly the recipe is read', ['B0034', 'B0032', 'B0031']],
    ['Recipes', 'What the cell makes', ['GFP', 'RFP', 'BFP', 'YFP', 'LacI', 'TetR', 'cI']],
    ['Spoilers', 'Makes the protein fade fast', ['LVA']],
    ['Stoppers', 'They stop the reading', ['B0015']],
  ];
  const CHEMS = ['IPTG', 'aTc', 'arabinose'];
  /* What each tube in the rack looks like; colour only, no meaning. */
  const TUBE = { IPTG: '#e8d24a', aTc: '#e8954a', arabinose: '#7ac4e8' };
  const COLOURS = { green: '--green', red: '--red', blue: '--blue', yellow: '--yellow', cyan: '--cyan' };
  const GLYPH = { promoter: 'promoter', rbs: 'rbs', cds: 'cds', terminator: 'terminator' };

  const state = { ids: [], chems: {}, selected: -1, done: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (saved && Array.isArray(saved.ids)) {
      state.ids = saved.ids.filter((id) => parts.getPart(id));
      state.chems = saved.chems || {};
      state.done = Array.isArray(saved.done) ? saved.done : [];
    }
  } catch (e) { /* a broken save just means an empty bench */ }
  const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify({ ids: state.ids, chems: state.chems, done: state.done }));

  const cssColour = (name) => getComputedStyle(document.documentElement).getPropertyValue(COLOURS[name] || '--soft').trim();

  /* ------------------------------------------------------------------ fit the window */
  let zoom = 1;
  function fit() {
    zoom = Math.min(innerWidth / 1280, innerHeight / 800);
    document.documentElement.style.setProperty('--zoom', zoom);
  }
  addEventListener('resize', fit);
  fit();

  /* ------------------------------------------------------------------ sound */
  /* Soft rounded tones: a triangle wave with a quick attack and a gentle fade. */
  const MUTE_KEY = 'splice.mute';
  let audio = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  function blip(freq, length, delay, slide) {
    if (muted) return;
    try {
      audio = audio || new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + (delay || 0);
      o.type = 'triangle'; o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(freq * (slide || 1.25), t + length);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + length + 0.02);
    } catch (e) { /* no sound is fine */ }
  }
  const sounds = {
    pick: () => blip(520, 0.07),
    drop: () => { blip(660, 0.08); blip(990, 0.1, 0.05); },
    remove: () => blip(330, 0.16, 0, 0.6),
    toggle: () => blip(590, 0.09),
    drawer: () => blip(220, 0.12, 0, 0.8),
    refuse: () => blip(160, 0.14, 0, 0.9),
    /* A goal passed: a little rising tune. */
    win: () => [523, 659, 784, 1047].forEach((f, i) => blip(f, 0.16, i * 0.09, 1)),
  };
  function renderMute() {
    const b = $('mute');
    b.setAttribute('aria-pressed', String(muted));
    b.title = muted ? 'Sound off' : 'Sound on';
  }
  $('mute').addEventListener('click', () => {
    muted = !muted;
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    renderMute();
    sounds.toggle();
  });
  renderMute();

  /* ------------------------------------------------------------------ pieces */
  function makePiece(id) {
    const part = parts.getPart(id);
    const el = document.createElement('div');
    el.className = 'piece role-' + part.type;
    el.dataset.id = id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', part.plain || id);
    el.title = part.plain + ': ' + part.desc;
    if (GLYPH[part.type]) {
      const img = document.createElement('img');
      img.src = 'assets/glyphs/' + GLYPH[part.type] + '.svg';
      img.alt = '';
      el.append(img);
    } else {
      const mark = document.createElement('span');
      mark.className = 'tagmark';
      mark.textContent = '✂';
      el.append(mark);
    }
    if (part.reporter) {
      el.classList.add('reporter');
      el.style.setProperty('--c', cssColour(part.colour));
    }
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = part.plain;
    const code = document.createElement('span');
    code.className = 'code';
    code.textContent = part.lab || id;
    el.append(name, code);
    return el;
  }

  /* The tray is a wall of drawers, one per role, one pulled out at a time. A shut
     drawer shows its role's glyph and name; an open one says what the role does. */
  function renderTray() {
    const tray = $('tray');
    TRAY.forEach(([title, says, ids], n) => {
      const first = parts.getPart(ids[0]);
      const drawer = document.createElement('div');
      drawer.className = 'drawer';
      drawer.dataset.role = first.type;
      const front = document.createElement('button');
      front.type = 'button';
      front.className = 'drawer-front';
      front.setAttribute('aria-label', title);
      front.setAttribute('aria-expanded', 'false');
      const icon = document.createElement(GLYPH[first.type] ? 'img' : 'span');
      if (GLYPH[first.type]) { icon.src = 'assets/glyphs/' + GLYPH[first.type] + '.svg'; icon.alt = ''; } else icon.textContent = '✂';
      const word = document.createElement('span');
      word.className = 'drawer-word';
      word.textContent = title;
      front.append(icon, word);
      const box = document.createElement('div');
      box.className = 'group';
      const small = document.createElement('p');
      small.className = 'says';
      small.textContent = says;
      box.append(small);
      for (const id of ids) if (parts.getPart(id)) box.append(makePiece(id));
      drawer.append(front, box);
      front.addEventListener('click', () => openDrawer(drawer));
      tray.append(drawer);
      if (n === 0) openDrawer(drawer, true);
    });
  }
  function openDrawer(drawer, quiet) {
    for (const d of $('tray').children) {
      const open = d === drawer;
      d.classList.toggle('open', open);
      d.firstChild.setAttribute('aria-expanded', String(open));
    }
    if (!quiet) sounds.drawer();
  }

  function renderChems() {
    for (const id of CHEMS) {
      const b = document.createElement('button');
      b.className = 'chem';
      b.type = 'button';
      b.style.setProperty('--liquid', TUBE[id]);
      const tube = document.createElement('span');
      tube.className = 'tube';
      tube.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.textContent = parts.INDUCERS[id].plain || id;
      b.append(tube, name);
      b.title = parts.INDUCERS[id].desc;
      b.setAttribute('aria-pressed', String(!!state.chems[id]));
      b.addEventListener('click', () => {
        state.chems[id] = !state.chems[id];
        b.setAttribute('aria-pressed', String(state.chems[id]));
        sounds.toggle();
        update();
      });
      $('chems').append(b);
    }
  }

  function renderRail(slotAt, hideIndex) {
    const rail = $('rail');
    rail.textContent = '';
    state.ids.forEach((id, i) => {
      if (i === slotAt) rail.append(slot());
      const el = makePiece(id);
      el.dataset.index = i;
      if (i === hideIndex) el.classList.add('ghost');
      if (i === state.selected) el.classList.add('selected');
      rail.append(el);
    });
    if (slotAt >= state.ids.length) rail.append(slot());
    $('hint').hidden = state.ids.length > 0 || slotAt >= 0;
  }
  function slot() { const s = document.createElement('div'); s.className = 'slot'; return s; }

  /* ------------------------------------------------------------------ drag and drop */
  let drag = null;

  function gapAt(x) {
    const pieces = [...$('rail').querySelectorAll('.piece:not(.ghost)')];
    let gap = 0;
    for (const p of pieces) {
      const r = p.getBoundingClientRect();
      if (x > r.left + r.width / 2) gap = Number(p.dataset.index) + 1;
    }
    /* With a piece lifted off the strand, indices past it shift down by one. */
    if (drag && drag.from >= 0 && gap > drag.from) gap -= 1;
    return gap;
  }
  const overStrand = (e) => {
    const r = $('strand').getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 20 && e.clientY <= r.bottom + 20;
  };

  document.addEventListener('pointerdown', (e) => {
    const piece = e.target.closest('.piece');
    if (!piece || e.button !== 0) return;
    const from = piece.closest('#rail') ? Number(piece.dataset.index) : -1;
    drag = { id: piece.dataset.id, from, x: e.clientX, y: e.clientY, el: null, piece };
  });

  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.el) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      drag.el = makePiece(drag.id);
      drag.el.classList.add('lifted');
      document.body.append(drag.el);
      sounds.pick();
    }
    /* The lifted piece is zoomed like the stage, so its position is in stage pixels. */
    drag.el.style.left = e.clientX / zoom - 42 + 'px';
    drag.el.style.top = e.clientY / zoom - 50 + 'px';
    const over = overStrand(e);
    $('strand').classList.toggle('over', over);
    const listWithout = drag.from >= 0 ? drag.from : -1;
    if (over) {
      const g = gapAt(e.clientX);
      /* The slot is drawn among the full list, so map back past the lifted piece. */
      renderRail(listWithout >= 0 && g >= listWithout ? g + 1 : g, listWithout);
    } else {
      renderRail(-1, listWithout);
    }
  });

  document.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    $('strand').classList.remove('over');
    if (!d.el) { click(d); return; }
    d.el.remove();
    let ids = state.ids;
    if (d.from >= 0) ids = engine.removeAt(ids, d.from);
    if (overStrand(e)) {
      drag = d; const g = gapAt(e.clientX); drag = null;
      ids = engine.insertAt(ids, g, d.id);
      state.selected = g;
      sounds.drop();
      commit(ids, g);
    } else {
      if (d.from >= 0) { sounds.remove(); gulp(); }
      state.selected = -1;
      commit(ids, -1);
    }
  });

  function click(d) {
    if (d.from < 0) {
      state.selected = state.ids.length;
      sounds.drop();
      commit(engine.insertAt(state.ids, state.ids.length, d.id), state.ids.length);
    } else {
      state.selected = state.selected === d.from ? -1 : d.from;
      sounds.toggle();
      renderRail(-1, -1);
      showNote();
    }
  }

  /* Keyboard play: Tab to a piece; Enter or Space adds it (from a drawer) or picks it
     (on the line); the arrows move a picked piece; Delete throws it in the bin. */
  function focusRail(i) {
    const el = $('rail').querySelector('[data-index="' + i + '"]');
    if (el) el.focus();
  }
  document.addEventListener('keydown', (e) => {
    const piece = e.target.closest && e.target.closest('.piece');
    if (piece && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      const from = piece.closest('#rail') ? Number(piece.dataset.index) : -1;
      if (from < 0) click({ id: piece.dataset.id, from });
      else { state.selected = from; sounds.toggle(); renderRail(-1, -1); showNote(); }
      focusRail(from < 0 ? state.ids.length - 1 : from);
      return;
    }
    if (e.key === 'Escape' && state.selected >= 0) {
      state.selected = -1; renderRail(-1, -1); showNote();
      return;
    }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && state.selected >= 0 && piece && piece.closest('#rail')) {
      e.preventDefault();
      const to = state.selected + (e.key === 'ArrowLeft' ? -1 : 1);
      if (to < 0 || to >= state.ids.length) { sounds.refuse(); return; }
      const from = state.selected, id = state.ids[from];
      state.selected = to;
      sounds.drop();
      commit(engine.insertAt(engine.removeAt(state.ids, from), to, id), to);
      focusRail(to);
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selected >= 0) {
      gulp();
      sounds.remove();
      const ids = engine.removeAt(state.ids, state.selected);
      state.selected = -1;
      commit(ids, -1);
    }
  });

  function gulp() {
    const bin = $('clear');
    bin.classList.remove('gulp'); void bin.offsetWidth; bin.classList.add('gulp');
  }
  $('clear').addEventListener('click', () => {
    if (state.ids.length) gulp();
    state.selected = -1;
    sounds.remove();
    commit([], -1);
  });

  function commit(ids, popIndex) {
    state.ids = ids;
    renderRail(-1, -1);
    if (popIndex >= 0) {
      const el = $('rail').querySelector('[data-index="' + popIndex + '"]');
      if (el) el.classList.add('pop');
    }
    update();
  }

  /* ------------------------------------------------------------------ the run */
  let lastCheck = null;

  function update() {
    save();
    const chemicals = {};
    for (const id of CHEMS) if (state.chems[id]) chemicals[id] = parts.INDUCERS[id].onValue;
    lastCheck = engine.validate(state.ids);
    const result = state.ids.length ? engine.simulate(state.ids, { chemicals }) : null;
    drawGraph(result);
    drawCell(result);
    checkGoals();
    showNote();
  }

  /* A goal runs the circuit itself, under its own conditions, so the chemical
     buttons cannot be left in a winning position by accident. */
  function checkGoals() {
    const run = (chemicals) => engine.simulate(state.ids, { chemicals: chemicals || {} });
    const won = state.ids.length ? goals.passing(run) : [];
    const fresh = won.filter((id) => !state.done.includes(id));
    if (fresh.length) {
      state.done = state.done.concat(fresh);
      save();
      sounds.win();
      /* Say which goal was passed, not just that one was: a goal can be met out of
         turn, and a tick appearing beside a different question only puzzles people. */
      const last = goals.GOALS.filter((g) => fresh.includes(g.id)).pop();
      state.cheer = 'Done! ' + last.text;
      $('goal').classList.add('won');
      clearTimeout(cheerTimer);
      cheerTimer = setTimeout(() => {
        state.cheer = null;
        $('goal').classList.remove('won');
        renderGoal();
      }, 2600);
    }
    renderGoal();
  }

  let cheerTimer = null;

  function renderGoal() {
    const goal = $('goal');
    goal.textContent = '';
    const ticks = document.createElement('span');
    ticks.className = 'ticks';
    goals.GOALS.forEach((g, i) => {
      const done = state.done.includes(g.id);
      const mark = document.createElement(done ? 'b' : 'span');
      mark.textContent = done ? '●' : '○';
      mark.title = (i + 1) + '. ' + g.text + (done ? ' ✓' : '');
      ticks.append(mark);
    });
    goal.append(ticks);
    if (state.cheer) { goal.append(state.cheer); return; }
    const next = goals.current(state.done);
    goal.append(next ? next.text : 'All done. Build whatever you like.');
  }

  function showNote() {
    const note = $('note');
    note.className = 'note';
    $('rail').querySelectorAll('.bad').forEach((el) => el.classList.remove('bad'));
    if (state.selected >= 0 && state.ids[state.selected]) {
      const p = parts.getPart(state.ids[state.selected]);
      note.textContent = p.lab + ': ' + p.desc;
      return;
    }
    const problem = lastCheck && (lastCheck.errors[0] || lastCheck.warnings[0]);
    if (problem) {
      note.classList.add(lastCheck.errors[0] ? 'error' : 'warn');
      note.textContent = problem.message;
      for (const i of problem.indices || []) {
        const el = $('rail').querySelector('[data-index="' + i + '"]');
        if (el) el.classList.add('bad');
      }
    } else {
      note.textContent = '';
    }
  }

  function drawGraph(result) {
    const svg = $('graph'), legend = $('legend');
    svg.textContent = ''; legend.textContent = '';
    const ns = 'http://www.w3.org/2000/svg';
    const axis = document.createElementNS(ns, 'line');
    Object.entries({ x1: 0, y1: 199, x2: 1000, y2: 199, class: 'axis' }).forEach(([k, v]) => axis.setAttribute(k, v));
    svg.append(axis);
    if (!result) return;
    const names = Object.keys(result.series);
    let top = 1;
    for (const n of names) for (const v of result.series[n]) if (v > top) top = v;
    const tEnd = result.time[result.time.length - 1] || 1;
    for (const n of names) {
      const p = parts.getPart(n);
      const colour = p && p.reporter ? cssColour(p.colour) : cssColour('none');
      const series = result.series[n];
      const step = Math.max(1, Math.floor(series.length / 300));
      let pts = '';
      for (let i = 0; i < series.length; i += step) {
        pts += (result.time[i] / tEnd * 1000).toFixed(1) + ',' + (198 - series[i] / top * 186).toFixed(1) + ' ';
      }
      const line = document.createElementNS(ns, 'polyline');
      line.setAttribute('points', pts);
      line.setAttribute('class', 'curve' + (p && p.reporter ? '' : ' blocker'));
      line.style.stroke = colour;
      svg.append(line);
      /* The curve draws itself in from the left, like a pen on a chart recorder. */
      line.setAttribute('pathLength', '1');
      if (line.animate) line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing: 'ease-out' });
      const li = document.createElement('li');
      li.style.color = colour;
      li.textContent = (p ? p.lab : n) + ' ' + Math.round(result.final[n]) + ' AU';
      legend.append(li);
    }
  }

  function drawCell(result) {
    const glow = $('cell').querySelector('.cell-glow');
    const lit = (result && result.litFinal) || {};
    const stops = [];
    let strongest = 0;
    for (const [name, amount] of Object.entries(lit)) {
      const p = parts.getPart(name);
      if (!p || amount < 20) continue;
      strongest = Math.max(strongest, amount);
      stops.push(cssColour(p.colour));
    }
    $('cell').classList.toggle('happy', stops.length > 0);
    if (!stops.length) { glow.style.opacity = 0; return; }
    glow.style.background = stops.length === 1
      ? 'radial-gradient(circle, ' + stops[0] + ', transparent 75%)'
      : 'linear-gradient(90deg, ' + stops.join(', ') + ')';
    glow.style.opacity = Math.min(1, 0.25 + strongest / 800);
  }

  $('play').addEventListener('click', () => {
    $('title').classList.add('gone');
    sounds.win();
    setTimeout(() => { $('title').hidden = true; }, 400);
  });

  renderTray();
  renderChems();
  renderRail(-1, -1);
  update();
})();
