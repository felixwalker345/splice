/*
 * Splice: the plate reader on the bench. js/assay.js says what an experiment is and
 * works the numbers out; js/unknowns.js holds the sealed tubes and marks a report. This
 * file is the instrument: a plate to fill in, a button to read it, and the figure that
 * comes out.
 *
 * It builds its own dialog and its own button in the bench controls rather than adding
 * markup to the page, and it reaches app.js only through the hook seam, as the problem
 * board does. Greybox on purpose (docs/rules.md, rule 7): flat boxes, and only the
 * abstract things — wells, a curve, a histogram — drawn by code.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const assay = S.assay;
  const unknowns = S.unknowns;
  const app = S.app;
  const parts = S.parts;
  if (!doc || !assay || !unknowns || !app || !parts) return;

  const KEY = 'splice.assays.v1';
  const INDUCERS = parts.INDUCERS;

  /* Dose ladders. Doubling steps, because a dose-response is read on a log scale and a
     ladder of equal steps spends every well at the top of the curve. */
  const LADDERS = Object.freeze([
    { id: 'wide', label: 'Wide: 6 doses', of: function (max) { return [0, max / 32, max / 16, max / 8, max / 4, max / 2, max]; } },
    { id: 'fine', label: 'Fine: 9 doses', of: function (max) { return [0, max / 64, max / 32, max / 16, max / 8, max / 4, max / 2, max * 0.75, max]; } },
    { id: 'narrow', label: 'Narrow: 5 doses', of: function (max) { return [0, max / 8, max / 4, max / 2, max]; } },
  ]);

  const TEMPS = Object.freeze([20, 25, 30, 33, 37, 40, 42]);
  const COPIES = Object.freeze([1, 2, 4, 8, 16]);

  let record = { plates: {}, done: {}, parts: [] };
  let dialog = null;
  const ui = {};
  let state = {
    sample: 'bench', ladder: 'wide', dial: null, replicates: 3, blanks: 2, negatives: 2,
    reading: null, summary: null, curve: null, view: 'curve', screened: null, marked: null,
    takeAuto: false,
  };

  /* ------------------------------------------------------------- the store */

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(KEY);
      const got = raw ? JSON.parse(raw) : null;
      record = {
        plates: (got && got.plates) || {},
        done: (got && got.done) || {},
        parts: Array.isArray(got && got.parts) ? got.parts.slice() : [],
      };
    } catch (e) {
      record = { plates: {}, done: {}, parts: [] };
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(record));
    } catch (e) { /* a blocked store is not worth a crash */ }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined && text !== null) out.textContent = text;
    return out;
  }

  function button(label, cls, run) {
    const b = node('button', cls || 'btn', label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  function sound(name) { if (S.audio && S.audio.play) S.audio.play(name); }

  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* Which chemicals the player has been given. The plate can only pour what the bench
     can pour. */
  function chemicals() {
    const n = passed() + 1;
    return Object.keys(INDUCERS).filter(function (id) {
      const inducer = INDUCERS[id];
      /* A chemical with no level behind it is not on the shelf yet. */
      return inducer.shown !== false && typeof inducer.unlockedIn === 'number' && inducer.unlockedIn <= n;
    });
  }

  /* --------------------------------------------------------- what is in the wells */

  function tube() {
    return state.sample === 'bench' ? null : unknowns.tubeOf(state.sample);
  }

  /* The construct the plate runs: the player's own, or a sealed tube's hidden one. */
  function construct() {
    const t = tube();
    if (t) return t.hidden.slice();
    const bench = typeof app.bench === 'function' ? app.bench() : null;
    return ((bench && bench.construct) || []).slice();
  }

  function design() {
    const ids = construct();
    const dial = state.dial || firstDial();
    const values = dosesFor(dial);
    return assay.plan({
      construct: ids,
      vary: { kind: dial.kind, id: dial.id, values: values },
      replicates: state.replicates,
      blanks: state.blanks,
      negatives: state.negatives,
    });
  }

  function dials() {
    const out = chemicals().map(function (id) {
      return { kind: 'chemical', id: id, label: INDUCERS[id].plain + ' (' + INDUCERS[id].unit + ')' };
    });
    out.push({ kind: 'environment', id: 'temperature', label: 'Temperature' });
    out.push({ kind: 'copies', id: 'copies', label: 'Copies of the ring' });
    return out;
  }

  function firstDial() {
    const all = dials();
    return all[0];
  }

  function dosesFor(dial) {
    if (!dial) return [];
    if (dial.kind === 'environment') return TEMPS.slice();
    if (dial.kind === 'copies') return COPIES.slice();
    const max = (INDUCERS[dial.id] && INDUCERS[dial.id].max) || 1;
    const ladder = LADDERS.find(function (l) { return l.id === state.ladder; }) || LADDERS[0];
    return ladder.of(max).map(function (v) { return Math.round(v * 1000) / 1000; });
  }

  /* ------------------------------------------------------------- the dialog */

  function build() {
    const d = node('dialog', 'prop-dialog panel assay');
    d.id = 'assay-dialog';
    d.setAttribute('aria-labelledby', 'assay-h');

    const head = node('header', 'prop-dialog-head');
    const title = node('h2', null, 'Plate reader');
    title.id = 'assay-h';
    head.append(title, button('Close', 'btn btn-quiet', function () { d.close(); }));
    d.appendChild(head);

    ui.brief = node('p', 'assay-brief');
    d.appendChild(ui.brief);

    /* What is in the wells. */
    const sampleRow = node('div', 'assay-row');
    sampleRow.appendChild(node('label', 'assay-label', 'Sample'));
    ui.sample = node('select', 'assay-select');
    ui.sample.addEventListener('change', function () {
      state.sample = ui.sample.value;
      state.reading = null; state.summary = null; state.curve = null;
      state.screened = null; state.marked = null;
      render();
    });
    sampleRow.appendChild(ui.sample);
    ui.screen = button('Screen it', 'btn btn-quiet', runScreen);
    sampleRow.appendChild(ui.screen);
    d.appendChild(sampleRow);

    ui.screenOut = node('div', 'assay-screen');
    d.appendChild(ui.screenOut);

    /* The design. */
    const designRow = node('div', 'assay-row assay-design');
    designRow.appendChild(node('label', 'assay-label', 'Vary'));
    ui.dial = node('select', 'assay-select');
    ui.dial.addEventListener('change', function () {
      const all = dials();
      state.dial = all[ui.dial.selectedIndex] || all[0];
      render();
    });
    designRow.appendChild(ui.dial);
    ui.ladder = node('select', 'assay-select');
    for (const l of LADDERS) {
      const o = node('option', null, l.label);
      o.value = l.id;
      ui.ladder.appendChild(o);
    }
    ui.ladder.addEventListener('change', function () { state.ladder = ui.ladder.value; render(); });
    designRow.appendChild(ui.ladder);
    designRow.appendChild(counter('Wells a dose', 'replicates', 1, 8));
    designRow.appendChild(counter('Blanks', 'blanks', 0, 4));
    designRow.appendChild(counter('Negatives', 'negatives', 0, 4));
    d.appendChild(designRow);

    ui.fault = node('p', 'assay-fault');
    ui.fault.setAttribute('aria-live', 'polite');
    d.appendChild(ui.fault);

    ui.plate = node('div', 'assay-plate');
    d.appendChild(ui.plate);

    const actions = node('div', 'assay-row');
    ui.read = button('Read the plate', 'btn btn-run', runPlate);
    actions.appendChild(ui.read);
    ui.views = node('div', 'assay-views');
    for (const v of [['curve', 'Curve'], ['cells', 'Cell by cell'], ['time', 'Over time']]) {
      const b = button(v[1], 'seg', function () { state.view = v[0]; render(); });
      b.dataset.view = v[0];
      ui.views.appendChild(b);
    }
    actions.appendChild(ui.views);
    d.appendChild(actions);

    ui.figure = node('canvas', 'assay-figure');
    ui.figure.width = 520;
    ui.figure.height = 230;
    d.appendChild(ui.figure);
    ui.numbers = node('p', 'assay-numbers');
    ui.numbers.setAttribute('aria-live', 'polite');
    d.appendChild(ui.numbers);

    ui.report = node('div', 'assay-report');
    d.appendChild(ui.report);

    doc.body.appendChild(d);
    return d;
  }

  function counter(label, key, lo, hi) {
    const wrap = node('span', 'assay-count');
    wrap.appendChild(node('label', 'assay-label', label));
    const input = node('input', 'assay-number');
    input.type = 'number';
    input.min = String(lo);
    input.max = String(hi);
    input.value = String(state[key]);
    input.addEventListener('change', function () {
      const n = Math.max(lo, Math.min(hi, Math.round(Number(input.value) || lo)));
      state[key] = n;
      input.value = String(n);
      render();
    });
    wrap.appendChild(input);
    ui[key + 'Input'] = input;
    return wrap;
  }

  /* --------------------------------------------------------------- running */

  /* A screen: one dose of every chemical on the bench, which is how you find out what a
     strain answers to before you spend a plate on it. */
  function runScreen() {
    const t = tube();
    const ids = construct();
    if (!ids.length) return;
    const engine = S.engine;
    const name = assay.reporterOf(ids);
    if (!engine || !name) return;
    sound('click');
    const off = engine.simulate(ids, { tEnd: 240 }).final[name.protein] || 0;
    const rows = chemicals().map(function (id) {
      const on = engine.simulate(ids, {
        tEnd: 240, chemicals: { [id]: INDUCERS[id].onValue },
      }).final[name.protein] || 0;
      return { id: id, name: INDUCERS[id].plain, off: off, on: on, fold: off > 1 ? on / off : null };
    });
    state.screened = rows;
    if (t && rows.length) {
      const best = rows.slice().sort(function (a, b) { return b.on - a.on; })[0];
      const all = dials();
      const found = all.find(function (dd) { return dd.kind === 'chemical' && dd.id === best.id; });
      if (found) state.dial = found;
    }
    render();
  }

  function runPlate() {
    const d = design();
    if (!d.ok) {
      sound('refuse');
      render();
      return;
    }
    sound('run');
    const reading = assay.read(d, { seed: 11 + Math.floor(Math.random() * 1000) });
    state.reading = reading;
    state.summary = assay.summarise(reading);
    state.curve = assay.fit(state.summary.points);
    state.view = 'curve';
    /* What was on the plate, kept so that a report later can be judged on the
       experiment behind it rather than on the number alone. */
    const t = tube();
    record.plates[t ? t.id : 'bench'] = {
      dial: d.dial.kind, dialId: d.dial.id, doses: d.doses.length, replicates: d.replicates,
      blanks: d.blanks, negatives: d.negatives, wells: d.wells.length,
      withReference: false, at: Date.now(),
    };
    save();
    render();
  }

  /* The reference strain, read on the same plate: the only way a strength in percent
     means anything. */
  function runReference() {
    const d = design();
    if (!d.ok) { sound('refuse'); render(); return; }
    sound('run');
    const mine = assay.read(d, { seed: 23 });
    const refDesign = assay.plan({
      construct: unknowns.REFERENCE.slice(),
      vary: { kind: d.dial.kind, id: d.dial.id, values: d.doses },
      replicates: d.replicates, blanks: d.blanks, negatives: d.negatives,
    });
    const ref = assay.read(refDesign, { seed: 24 });
    state.reading = mine;
    state.summary = assay.summarise(mine);
    state.reference = assay.summarise(ref);
    state.curve = assay.fit(state.summary.points);
    state.view = 'curve';
    const t = tube();
    record.plates[t ? t.id : 'bench'] = {
      dial: d.dial.kind, dialId: d.dial.id, doses: d.doses.length, replicates: d.replicates,
      blanks: d.blanks, negatives: d.negatives, wells: d.wells.length + ref.wells.length,
      withReference: true, at: Date.now(),
    };
    save();
    render();
  }

  /* --------------------------------------------------------------- drawing */

  function colourOf(name) {
    const map = {
      green: '#6fe08a', yellow: '#ffe07a', red: '#ff8a7a', cyan: '#7adcff',
      blue: '#8fb6ff', magenta: '#ff9ae0', white: '#e8f0ff',
    };
    return map[name] || '#6fe08a';
  }

  function drawPlate(d, reading) {
    ui.plate.textContent = '';
    const grid = node('div', 'plate-grid');
    grid.style.setProperty('--cols', String(Math.max(1, d.doses.length + 1)));
    const most = reading
      ? Math.max.apply(null, reading.wells.map(function (w) { return w.value; }).concat([1]))
      : 1;
    const byPlace = new Map();
    for (const w of (reading ? reading.wells : d.wells)) byPlace.set(w.row + ',' + w.col, w);
    const rows = Math.max(d.replicates, d.blanks + d.negatives, 1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c <= d.doses.length; c++) {
        const well = byPlace.get(r + ',' + c);
        const cell = node('span', 'well' + (well ? ' is-' + well.kind : ' is-empty'));
        if (well && well.value !== undefined) {
          const strength = Math.min(1, Math.max(0, (well.value - 20) / Math.max(1, most - 20)));
          cell.style.setProperty('--glow', String(strength.toFixed(3)));
          cell.style.setProperty('--hue', colourOf(d.colour));
          cell.title = well.id + ': ' + Math.round(well.value) + ' AU';
        } else if (well) {
          cell.title = well.id + ': ' + (well.kind === 'sample' ? String(well.dose) : well.kind);
        }
        grid.appendChild(cell);
      }
    }
    ui.plate.appendChild(grid);
    const key = node('p', 'plate-key');
    key.append(
      node('span', 'plate-key-bit', d.doses.length + ' doses'),
      node('span', 'plate-key-bit', d.replicates + ' a dose'),
      node('span', 'plate-key-bit', d.blanks + ' blank'),
      node('span', 'plate-key-bit', d.negatives + ' negative')
    );
    ui.plate.appendChild(key);
  }

  /* The figure. A curve with error bars, a histogram, or a time course: all three are
     the same axes with different marks on them. */
  function drawFigure() {
    const c = ui.figure;
    const g = c.getContext ? c.getContext('2d') : null;
    if (!g) return;
    const w = c.width;
    const h = c.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0d1420';
    g.fillRect(0, 0, w, h);
    const pad = { l: 48, r: 14, t: 14, b: 30 };
    g.strokeStyle = '#3a4a62';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(pad.l, pad.t);
    g.lineTo(pad.l, h - pad.b);
    g.lineTo(w - pad.r, h - pad.b);
    g.stroke();
    if (!state.summary) {
      g.fillStyle = '#7f90a8';
      g.font = '13px system-ui, sans-serif';
      g.fillText('Read a plate to see the figure.', pad.l + 12, h / 2);
      return;
    }
    if (state.view === 'cells') return drawCells(g, w, h, pad);
    if (state.view === 'time') return drawTime(g, w, h, pad);
    return drawCurve(g, w, h, pad);
  }

  function axisText(g, text, x, y, align) {
    g.fillStyle = '#8fa0b8';
    g.font = '11px system-ui, sans-serif';
    g.textAlign = align || 'center';
    g.fillText(text, x, y);
    g.textAlign = 'left';
  }

  function drawCurve(g, w, h, pad) {
    const points = state.summary.points;
    const colour = colourOf(state.reading.design.colour);
    const doses = points.map(function (p) { return p.dose; });
    const top = Math.max.apply(null, points.map(function (p) { return p.mean + (p.sd || 0); }).concat([10]));
    const lo = Math.min.apply(null, doses.filter(function (d) { return d > 0; }).concat([1]));
    const hi = Math.max.apply(null, doses.concat([1]));
    /* Log doses, with "nothing added" put a decade below the lowest, where it belongs
       on a log axis and where everyone draws it. */
    const zero = lo / 10;
    const xOf = function (dose) {
      const v = Math.log10(Math.max(zero, dose || zero));
      const span = Math.log10(hi) - Math.log10(zero) || 1;
      return pad.l + ((v - Math.log10(zero)) / span) * (w - pad.l - pad.r);
    };
    const yOf = function (value) {
      return h - pad.b - (Math.max(0, value) / top) * (h - pad.t - pad.b);
    };

    /* The fitted curve behind the points, so the points are what the eye lands on. */
    if (state.curve && state.curve.turned) {
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let i = 0; i <= 80; i++) {
        const dose = Math.pow(10, Math.log10(zero) + (i / 80) * (Math.log10(hi) - Math.log10(zero)));
        const y = yOf(state.curve.at(dose));
        if (i === 0) g.moveTo(xOf(dose), y);
        else g.lineTo(xOf(dose), y);
      }
      g.stroke();
      /* Where the curve reaches half of its range: the number the plate is for. */
      const x = xOf(state.curve.ec50);
      g.strokeStyle = 'rgba(255,224,122,0.55)';
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(x, pad.t);
      g.lineTo(x, h - pad.b);
      g.stroke();
      g.setLineDash([]);
    }

    /* Zero, now that the cells' own light has been taken off: anything the error bars
       cross it is not telling you anything. */
    if (state.summary.negative !== null) {
      const y = yOf(0);
      g.strokeStyle = 'rgba(255,138,122,0.5)';
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(pad.l, y);
      g.lineTo(w - pad.r, y);
      g.stroke();
      g.setLineDash([]);
    }

    for (const p of points) {
      const x = xOf(p.dose);
      const y = yOf(p.mean);
      if (p.sd) {
        g.strokeStyle = colour;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(x, yOf(p.mean - p.sd));
        g.lineTo(x, yOf(p.mean + p.sd));
        g.moveTo(x - 4, yOf(p.mean - p.sd));
        g.lineTo(x + 4, yOf(p.mean - p.sd));
        g.moveTo(x - 4, yOf(p.mean + p.sd));
        g.lineTo(x + 4, yOf(p.mean + p.sd));
        g.stroke();
      }
      g.fillStyle = colour;
      g.beginPath();
      g.arc(x, y, 3.5, 0, Math.PI * 2);
      g.fill();
    }

    const dial = state.reading.design.dial;
    axisText(g, dial.name + (dial.unit ? ' (' + dial.unit + ')' : ''), (pad.l + w - pad.r) / 2, h - 8);
    axisText(g, '0', xOf(zero), h - pad.b + 14);
    axisText(g, String(hi), xOf(hi), h - pad.b + 14);
    axisText(g, Math.round(top) + ' AU', pad.l - 6, pad.t + 8, 'right');
  }

  function drawCells(g, w, h, pad) {
    const engine = S.engine;
    if (!engine) return;
    const d = state.reading.design;
    const dose = d.doses[d.doses.length - 1];
    const spread = engine.spread(d.construct, assay.optionsFor(d, dose, { tEnd: 240 }), {
      count: 240, noise: 0.42, seed: 7,
    });
    const hist = assay.histogram(spread.cells.map(function (cell) { return cell.final[d.reporter] || 0; }));
    if (!hist) return;
    const most = Math.max.apply(null, hist.bins.map(function (b) { return b.count; }).concat([1]));
    const width = (w - pad.l - pad.r) / hist.bins.length;
    g.fillStyle = colourOf(d.colour);
    for (let i = 0; i < hist.bins.length; i++) {
      const bar = (hist.bins[i].count / most) * (h - pad.t - pad.b);
      g.fillRect(pad.l + i * width + 1, h - pad.b - bar, Math.max(1, width - 2), bar);
    }
    axisText(g, 'Brightness, one cell at a time', (pad.l + w - pad.r) / 2, h - 8);
    axisText(g, 'Cells', pad.l - 6, pad.t + 8, 'right');
    state.hist = hist;
  }

  function drawTime(g, w, h, pad) {
    const engine = S.engine;
    if (!engine) return;
    const d = state.reading.design;
    const colour = colourOf(d.colour);
    const lines = [];
    const show = d.doses.length > 4
      ? [d.doses[0], d.doses[Math.floor(d.doses.length / 2)], d.doses[d.doses.length - 1]]
      : d.doses;
    let top = 10;
    for (const dose of show) {
      const run = engine.simulate(d.construct, assay.optionsFor(d, dose, { tEnd: 300 }));
      const course = assay.timeCourse(run, d.reporter, { every: 20, seed: 3 + show.indexOf(dose) });
      if (!course) continue;
      lines.push({ dose: dose, points: course.points });
      for (const p of course.points) top = Math.max(top, p.value);
    }
    const xOf = function (t) { return pad.l + (t / 300) * (w - pad.l - pad.r); };
    const yOf = function (v) { return h - pad.b - (v / top) * (h - pad.t - pad.b); };
    let shade = 1;
    for (const line of lines) {
      g.strokeStyle = colour;
      g.globalAlpha = shade;
      g.lineWidth = 1.6;
      g.beginPath();
      line.points.forEach(function (p, i) {
        if (i === 0) g.moveTo(xOf(p.t), yOf(p.value));
        else g.lineTo(xOf(p.t), yOf(p.value));
      });
      g.stroke();
      for (const p of line.points) {
        g.fillStyle = colour;
        g.fillRect(xOf(p.t) - 1.5, yOf(p.value) - 1.5, 3, 3);
      }
      g.globalAlpha = 1;
      shade *= 0.55;
    }
    axisText(g, 'Minutes', (pad.l + w - pad.r) / 2, h - 8);
    axisText(g, Math.round(top) + ' AU', pad.l - 6, pad.t + 8, 'right');
  }

  /* --------------------------------------------------------------- numbers */

  function numbers() {
    if (!state.summary) return '';
    if (state.view === 'cells' && state.hist) {
      const cv = state.hist.cv !== null ? Math.round(state.hist.cv * 100) + '%' : '-';
      return 'Spread ' + cv + (state.hist.twoHumped ? ', two populations.' : ', one population.');
    }
    if (state.view === 'time') return 'One well, read every 20 minutes.';
    const fit = state.curve;
    if (!fit) return 'Not enough doses to fit a curve.';
    if (!fit.turned) return 'Flat: nothing here answers that dial.';
    const unit = state.reading.design.dial.unit || '';
    const bits = ['Half-max ' + round(fit.ec50, 3) + ' ' + unit];
    if (fit.fold) bits.push(round(fit.fold, 0) + '-fold');
    bits.push('fit ' + round(fit.r2, 2));
    if (state.reference) {
      const mine = Math.max(0, fit.top);
      const ref = Math.max(1, Math.max.apply(null, state.reference.points.map(function (p) { return p.mean; })));
      bits.push('vs reference ' + Math.round((100 * mine) / ref) + '%');
    }
    return bits.join(' · ');
  }

  function round(value, places) {
    if (value === null || value === undefined || !isFinite(value)) return '-';
    const f = Math.pow(10, places || 0);
    return String(Math.round(value * f) / f);
  }

  /* ---------------------------------------------------------- the report */

  function reportForm(t) {
    const wrap = node('div', 'assay-report-in');
    const fields = {};
    if (t.ask === 'dose') {
      const pick = node('select', 'assay-select');
      pick.appendChild(Object.assign(node('option', null, 'It is not a switch'), { value: '' }));
      for (const id of chemicals()) {
        const o = node('option', null, INDUCERS[id].plain);
        o.value = id;
        pick.appendChild(o);
      }
      fields.inducer = pick;
      wrap.append(node('label', 'assay-label', 'Opens with'), pick);
      fields.ec50 = numberField(wrap, 'Half-max dose');
      fields.fold = numberField(wrap, 'Fold change');
    } else {
      fields.strength = numberField(wrap, 'Percent of reference');
      if (t.ask === 'reporter') {
        const pick = node('select', 'assay-select');
        for (const colour of ['green', 'yellow', 'red', 'cyan', 'blue', 'magenta']) {
          const o = node('option', null, colour);
          o.value = colour;
          pick.appendChild(o);
        }
        fields.colour = pick;
        wrap.append(node('label', 'assay-label', 'Colour'), pick);
      }
    }
    wrap.appendChild(button('Report it', 'btn', function () {
      submit(t, {
        inducer: fields.inducer ? fields.inducer.value || null : null,
        flat: fields.inducer ? !fields.inducer.value : false,
        ec50: fields.ec50 ? Number(fields.ec50.value) : null,
        fold: fields.fold ? Number(fields.fold.value) : null,
        strength: fields.strength ? Number(fields.strength.value) : null,
        colour: fields.colour ? fields.colour.value : null,
      });
    }));
    return wrap;
  }

  function numberField(wrap, label) {
    const input = node('input', 'assay-number');
    input.type = 'number';
    input.step = 'any';
    input.min = '0';
    wrap.append(node('label', 'assay-label', label), input);
    return input;
  }

  function submit(t, report) {
    const truth = unknowns.truthOf(t);
    const marked = unknowns.mark(t, report, truth, record.plates[t.id]);
    state.marked = marked;
    if (marked.passed) {
      sound('win');
      record.done[t.id] = {
        at: Date.now(), part: t.reward.part,
        numbers: truth.kind === 'dose'
          ? { inducer: truth.inducer, ec50: truth.ec50, fold: truth.fold }
          : { strength: truth.strength, colour: truth.colour },
      };
      if (t.reward.part && record.parts.indexOf(t.reward.part) === -1) {
        record.parts.push(t.reward.part);
        if (typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
      }
      save();
      pay(t);
      doc.dispatchEvent(new globalThis.CustomEvent('splice:characterised', {
        detail: { tube: t.id, part: t.reward.part, page: unknowns.page(t, truth, record.plates[t.id]) },
      }));
    } else {
      sound('refuse');
    }
    render();
  }

  function pay(t) {
    if (S.wallet && S.wallet.earn) {
      try { S.wallet.earn(t.reward.coins, t.label + ' characterised'); } catch (e) { /* the purse is the shop's business */ }
    }
    if (typeof app.addXp === 'function') {
      try { app.addXp(t.reward.xp); } catch (e) { /* no xp is not a crash */ }
    }
  }

  /* --------------------------------------------------------------- render */

  function render() {
    if (!dialog) return;
    const t = tube();
    const open = unknowns.openTubes(passed());

    /* Samples. */
    if (ui.sample.childElementCount !== open.length + 1 || ui.sample.value !== state.sample) {
      ui.sample.textContent = '';
      const mine = node('option', null, 'This circuit');
      mine.value = 'bench';
      ui.sample.appendChild(mine);
      for (const tb of open) {
        const o = node('option', null, tb.label + (record.done[tb.id] ? ' ✓' : ''));
        o.value = tb.id;
        ui.sample.appendChild(o);
      }
      ui.sample.value = state.sample;
    }

    ui.brief.textContent = t ? t.brief : 'Vary one thing. Repeat each point. Keep the controls on.';
    ui.screen.hidden = false;

    /* The screen's bars. */
    ui.screenOut.textContent = '';
    if (state.screened) {
      const most = Math.max.apply(null, state.screened.map(function (r) { return r.on; }).concat([1]));
      for (const row of state.screened) {
        const bar = node('span', 'screen-bar');
        bar.style.setProperty('--of', String(Math.max(0.02, row.on / most).toFixed(3)));
        bar.title = row.name + ': ' + Math.round(row.on) + ' AU';
        bar.appendChild(node('span', 'screen-name', row.name));
        ui.screenOut.appendChild(bar);
      }
    }

    /* Dials. */
    const all = dials();
    if (!state.dial) state.dial = all[0];
    if (ui.dial.childElementCount !== all.length) {
      ui.dial.textContent = '';
      for (const dd of all) ui.dial.appendChild(node('option', null, dd.label));
    }
    const at = all.findIndex(function (dd) { return dd.kind === state.dial.kind && dd.id === state.dial.id; });
    ui.dial.selectedIndex = at < 0 ? 0 : at;
    ui.ladder.hidden = state.dial.kind !== 'chemical';
    ui.ladder.value = state.ladder;

    const d = design();
    ui.fault.textContent = d.errors.length ? d.errors[0].text : '';
    ui.read.disabled = !d.ok;
    drawPlate(d, state.reading && state.reading.design.dial.id === d.dial.id ? state.reading : null);

    for (const b of ui.views.children) {
      b.setAttribute('aria-pressed', String(b.dataset.view === state.view));
      b.disabled = !state.summary;
    }
    drawFigure();
    ui.numbers.textContent = numbers();

    /* The report. */
    ui.report.textContent = '';
    if (t) {
      const done = record.done[t.id];
      if (done) {
        ui.report.appendChild(node('p', 'assay-done', t.label + ' is characterised. ' +
          ((parts.getPart(done.part) || {}).plain || done.part) + ' is yours.'));
      } else {
        if (t.ask !== 'dose') {
          ui.report.appendChild(button('Read it beside the reference', 'btn btn-quiet', runReference));
        }
        ui.report.appendChild(reportForm(t));
      }
      if (state.marked) {
        const list = node('ul', 'assay-marks');
        for (const m of state.marked.marks) {
          const li = node('li', 'assay-mark ' + (m.ok ? 'is-ok' : 'is-off'), m.text);
          if (!m.ok && m.note) li.appendChild(node('span', 'assay-note', ' ' + m.note));
          list.appendChild(li);
        }
        ui.report.appendChild(list);
        if (state.marked.refused) {
          for (const f of state.marked.evidence.faults) {
            ui.report.appendChild(node('p', 'assay-fault', f.text));
          }
        }
      }
    }
  }

  /* ----------------------------------------------------------------- open */

  function open(sample) {
    if (!dialog) dialog = build();
    if (sample) state.sample = sample;
    load();
    render();
    if (!dialog.open) dialog.showModal();
    sound('open');
  }

  /* The button on the bench, put in beside Run rather than into the page's markup. */
  function place() {
    const controls = doc.querySelector('.controls');
    if (!controls || doc.getElementById('assay-open')) return;
    const b = button('Plate reader', 'btn', function () { open(); });
    b.id = 'assay-open';
    b.title = 'Measure what you built: doses, repeats, controls';
    const run = doc.getElementById('run');
    if (run && run.nextSibling) controls.insertBefore(b, run.nextSibling);
    else controls.appendChild(b);
  }

  load();
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', place);
  else place();

  /* The parts a characterised tube earns, handed to the bench through the hook seam. */
  if (typeof app.setExtraUnlocked === 'function') {
    app.setExtraUnlocked(function () { return record.parts.slice(); });
  }

  S.assayUI = { open: open, record: function () { return record; }, render: render };
})();
