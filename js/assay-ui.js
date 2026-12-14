/*
 * Splice: the assay bench on the bench.
 *
 * "Assay" opens a plate with a question at the top of it. Pick the one thing you are
 * going to vary — the dose of an inducer, the warmth of the incubator, how many copies
 * the cell carries — say how many wells and how many repeats of each, and the bench
 * runs the whole plate, well by well, in front of you. What comes back is not a star:
 * it is a curve, with the spread of the repeats drawn on every point, and a fit laid
 * over it that names the half-way dose and how sharp the switch is.
 *
 * The maths is in js/assay.js, which is pure. This file runs the model, draws the
 * plate and the plot, and reads the bench and the dials off the page. app.js is
 * untouched: the button goes into the bench's own controls, the construct comes from
 * Splice.app.bench(), and nothing is handed back.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  if (!doc) return;

  const SVG = 'http://www.w3.org/2000/svg';

  let panel = null;
  let spec = { variable: 'dose', chemical: null, points: 6, replicates: 3 };
  let sheet = null;
  let readings = [];      /* one number per well, in well order */
  let courses = [];       /* the textbook repeat's time course, per dose */
  let busy = false;
  let tab = 'dose';

  function ns() { return globalThis.Splice || {}; }
  function bench() {
    const app = ns().app;
    return app && typeof app.bench === 'function' ? app.bench() : null;
  }
  function assay() { return ns().assay; }

  /* ------------------------------------------------------------ the dish */

  /* Which inducers the player actually has: the dials drawn on the bench itself. */
  function available() {
    const out = [];
    for (const btn of doc.querySelectorAll('#chemicals button.chem[data-chem]')) {
      const id = btn.dataset.chem;
      const chem = ns().parts && ns().parts.INDUCERS ? ns().parts.INDUCERS[id] : null;
      if (chem) out.push(chem);
    }
    return out;
  }

  function chemical() {
    const list = available();
    if (!list.length) return null;
    const picked = list.find(function (c) { return c.id === spec.chemical; });
    return picked || list[0];
  }

  /*
   * The dish as it stands, minus the thing being swept. Everything else is held
   * still — that is the whole point of a sweep — so the other dials are read off the
   * bench once and used for every well, and the panel says what they were set to.
   */
  function baseOptions(view) {
    const options = {
      chemicals: Object.assign({}, view.chemicals),
      environment: Object.assign({}, view.environment),
    };
    const crowd = doc.getElementById('crowd');
    const crowdRow = doc.getElementById('crowd-row');
    if (crowd && crowdRow && !crowdRow.hidden) options.crowd = Number(crowd.value);
    const copies = doc.getElementById('copies');
    const copiesRow = doc.getElementById('copies-row');
    if (copies && copiesRow && !copiesRow.hidden) options.copies = Number(copies.value);
    const app = ns().app;
    const level = app && typeof app.level === 'function' ? app.level() : null;
    if (level && typeof level.tEnd === 'number') options.tEnd = level.tEnd;
    return options;
  }

  /* The same options with this well's value put in, whichever dial it belongs to. */
  function optionsFor(base, value) {
    const out = Object.assign({}, base);
    out.chemicals = Object.assign({}, base.chemicals);
    out.environment = Object.assign({}, base.environment);
    if (sheet.as === 'chemical') out.chemicals[sheet.chemical] = value;
    else if (sheet.as === 'environment') out.environment[sheet.variable] = value;
    else out.copies = value;
    return out;
  }

  /* The protein being watched: the first reporter the construct makes. */
  function reporter(construct) {
    const parts = ns().parts;
    if (!parts) return null;
    for (const id of construct) {
      const part = parts.getPart(id);
      if (part && part.reporter && part.protein) return part;
    }
    return null;
  }

  function unitOf() {
    if (!sheet) return '';
    if (sheet.as === 'chemical') {
      const chem = ns().parts && ns().parts.INDUCERS ? ns().parts.INDUCERS[sheet.chemical] : null;
      return chem ? chem.unit : '';
    }
    const kind = assay().variable(sheet.variable);
    return kind && kind.unit ? kind.unit : '';
  }

  /* ---------------------------------------------------------- the panel */

  function dialog() { return doc.getElementById('assay-dialog'); }

  function close() {
    const box = dialog();
    panel = null;
    if (!box) return;
    if (typeof box.close === 'function' && box.open) box.close();
    else box.removeAttribute('open');
  }

  function el(tag, className, text) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function open() {
    const view = bench();
    const box = dialog();
    if (!view || !box) return;
    const body = doc.getElementById('assay-body');
    if (!body) return;
    panel = { view: view };
    body.textContent = '';
    body.appendChild(pickers(view));
    body.appendChild(el('div', 'assay-plate', ''));
    body.appendChild(el('div', 'assay-plot', ''));
    body.appendChild(el('div', 'assay-read', ''));
    renderPlate();
    renderRead();
    if (typeof box.showModal === 'function' && !box.open) box.showModal();
    else box.setAttribute('open', '');
  }

  function pickRow(label, node) {
    const row = el('label', 'assay-pick');
    row.appendChild(el('span', 'assay-pick-label', label));
    row.appendChild(node);
    return row;
  }

  function select(options, value, onPick) {
    const node = doc.createElement('select');
    for (const opt of options) {
      const o = doc.createElement('option');
      o.value = String(opt.value);
      o.textContent = opt.label;
      if (String(opt.value) === String(value)) o.selected = true;
      node.appendChild(o);
    }
    node.addEventListener('change', function () { onPick(node.value); });
    return node;
  }

  function pickers(view) {
    const wrap = el('div', 'assay-top');
    const question = el('p', 'assay-question', questionLine());
    wrap.appendChild(question);

    const row = el('div', 'assay-picks');
    const chems = available();
    const vars = [];
    if (chems.length) vars.push({ value: 'dose', label: 'Dose of an inducer' });
    vars.push({ value: 'temperature', label: 'Incubator warmth' });
    vars.push({ value: 'copies', label: 'Copies of the circuit' });
    if (!chems.length && spec.variable === 'dose') spec.variable = 'temperature';

    row.appendChild(pickRow('Vary', select(vars, spec.variable, function (v) {
      spec.variable = v;
      reopen();
    })));

    if (spec.variable === 'dose' && chems.length) {
      const picked = chemical();
      row.appendChild(pickRow('Which', select(
        chems.map(function (c) { return { value: c.id, label: c.plain + ' (' + c.unit + ')' }; }),
        picked ? picked.id : '',
        function (v) { spec.chemical = v; reopen(); }
      )));
    }

    row.appendChild(pickRow('Wells', select(
      [4, 5, 6, 7, 8].map(function (n) { return { value: n, label: String(n) }; }),
      spec.points, function (v) { spec.points = Number(v); reopen(); }
    )));
    row.appendChild(pickRow('Repeats', select(
      [1, 2, 3, 4].map(function (n) { return { value: n, label: String(n) }; }),
      spec.replicates, function (v) { spec.replicates = Number(v); reopen(); }
    )));

    const go = el('button', 'btn btn-go', busy ? 'Running…' : 'Run the plate');
    go.type = 'button';
    go.id = 'assay-run';
    go.disabled = busy;
    go.addEventListener('click', runPlate);
    row.appendChild(go);
    wrap.appendChild(row);

    const held = el('p', 'assay-held', heldLine(view));
    wrap.appendChild(held);
    return wrap;
  }

  /* The question this plate is asking, in the player's own terms. */
  function questionLine() {
    if (spec.variable === 'dose') {
      const chem = chemical();
      return 'How much ' + (chem ? chem.plain : 'inducer') + ' does it take to switch this on?';
    }
    if (spec.variable === 'temperature') return 'Which warmth does this circuit like best?';
    return 'What do more copies of the circuit buy you?';
  }

  /* What is being held still, which is half of what makes a sweep a measurement. */
  function heldLine(view) {
    const bits = [];
    if (spec.variable !== 'temperature') {
      bits.push((view.environment.temperature || 37) + ' °C');
    }
    for (const chem of available()) {
      if (spec.variable === 'dose' && chemical() && chem.id === chemical().id) continue;
      const at = view.chemicals[chem.id] || 0;
      if (at > 0) bits.push(chem.plain + ' ' + at + ' ' + chem.unit);
    }
    if (!bits.length) return 'Everything else as the bench has it.';
    return 'Held still: ' + bits.join(', ') + '.';
  }

  function reopen() {
    sheet = null;
    readings = [];
    courses = [];
    open();
  }

  /* ----------------------------------------------------------- the plate */

  function renderPlate() {
    const host = panel && doc.querySelector('#assay-body .assay-plate');
    if (!host) return;
    host.textContent = '';
    if (!sheet) {
      host.appendChild(el('p', 'assay-empty', 'The plate is clean. Pick what to vary, then run it.'));
      return;
    }
    const grid = el('div', 'assay-grid');
    grid.style.setProperty('--cols', String(sheet.doses.length));
    for (const well of sheet.wells) {
      const dot = el('div', 'assay-well');
      const value = readings[well.index];
      if (typeof value === 'number') {
        dot.classList.add('is-read');
        const top = Math.max.apply(null, readings.filter(function (v) { return typeof v === 'number'; }));
        dot.style.setProperty('--fill', String(top > 0 ? Math.min(1, value / top) : 0));
      }
      if (well.control === 'blank') dot.classList.add('is-blank');
      dot.title = (well.control === 'blank' ? 'Blank well, nothing added' : sheet.variable + ' ' + well.dose) +
        (typeof value === 'number' ? ' — ' + Math.round(value) + ' AU' : '');
      grid.appendChild(dot);
    }
    host.appendChild(grid);
    const strip = el('div', 'assay-doses');
    for (const dose of sheet.doses) strip.appendChild(el('span', 'assay-dose', String(dose)));
    host.appendChild(strip);
  }

  /* ------------------------------------------------------------ the run */

  function runPlate() {
    const view = bench();
    const a = assay();
    if (busy || !view || !a) return;
    const watched = reporter(view.construct);
    if (!watched) {
      renderRead('Nothing in this build glows, so there is nothing to measure.');
      return;
    }
    const chem = chemical();
    sheet = a.plan({
      variable: spec.variable,
      chemical: chem ? chem.id : null,
      to: spec.variable === 'dose' && chem ? chem.max : undefined,
      points: spec.points,
      replicates: spec.replicates,
    });
    readings = [];
    courses = [];
    busy = true;
    const base = baseOptions(view);
    const kinds = view.construct.map(function (id) {
      const part = ns().parts.getPart(id);
      return part ? part.type : null;
    });
    const maps = a.wobble(kinds, { count: sheet.replicates, noise: 0.18, seed: 7 });
    open();

    /* One well at a time, on a timer, so the plate is seen filling rather than
       appearing. Each step is one run of the model: a few milliseconds. */
    let i = 0;
    const engine = ns().engine;
    const step = function () {
      if (!sheet || i >= sheet.wells.length) {
        busy = false;
        open();
        fire();
        return;
      }
      const well = sheet.wells[i];
      const options = optionsFor(base, well.dose);
      options.mutations = maps[well.replicate];
      let run = null;
      try {
        run = engine.simulate(view.construct, options);
      } catch (err) {
        run = null;
      }
      readings[well.index] = run ? run.final[watched.protein] : null;
      if (run && well.replicate === 0) {
        courses[well.at] = { dose: well.dose, series: run.series[watched.protein], time: run.time };
      }
      i += 1;
      renderPlate();
      globalThis.setTimeout(step, 12);
    };
    globalThis.setTimeout(step, 12);
  }

  function fire() {
    const a = assay();
    const points = a.summarise(sheet, readings);
    const result = a.fit(sheet, points);
    renderRead();
    doc.dispatchEvent(new globalThis.CustomEvent('splice:assay', {
      detail: { variable: sheet.variable, points: points, fit: result },
    }));
    doc.dispatchEvent(new globalThis.CustomEvent('splice:fx', { detail: { kind: 'ping' } }));
  }

  /* ------------------------------------------------------------- the plot */

  function node(name, attrs) {
    const made = doc.createElementNS(SVG, name);
    for (const key of Object.keys(attrs || {})) made.setAttribute(key, String(attrs[key]));
    return made;
  }

  /* Dose sweeps are plotted in logs, because that is the shape a switch has; the blank
     well has no log, so it sits in a lane of its own at the left, marked 0. */
  function scaleX(points) {
    const positive = points.filter(function (p) { return p.dose > 0; });
    if (!positive.length) return null;
    const log = sheet.variable === 'dose';
    const lo = Math.min.apply(null, positive.map(function (p) { return p.dose; }));
    const hi = Math.max.apply(null, positive.map(function (p) { return p.dose; }));
    const left = log && points.some(function (p) { return p.dose === 0; }) ? 58 : 44;
    const span = 392 - left;
    if (!log) {
      return {
        at: function (d) { return left + (hi === lo ? span / 2 : ((d - lo) / (hi - lo)) * span); },
        lo: lo, hi: hi, left: left, log: false,
      };
    }
    const l0 = Math.log10(lo);
    const l1 = Math.log10(hi);
    return {
      at: function (d) {
        if (d <= 0) return 30;
        return left + (l1 === l0 ? span / 2 : ((Math.log10(d) - l0) / (l1 - l0)) * span);
      },
      lo: lo, hi: hi, left: left, log: true,
    };
  }

  function plot(points, result) {
    const wrap = el('div', 'assay-chart');
    const svg = node('svg', { viewBox: '0 0 400 200', role: 'img' });
    svg.setAttribute('aria-label', 'The plate as a curve');
    const top = Math.max.apply(null, points.map(function (p) { return p.mean + p.sem; }).concat([1]));
    const y = function (v) { return 168 - (v / top) * 148; };
    const x = scaleX(points);
    if (!x) return wrap;

    svg.appendChild(node('line', { x1: 26, y1: 168, x2: 394, y2: 168, class: 'axis' }));
    svg.appendChild(node('line', { x1: 26, y1: 18, x2: 26, y2: 168, class: 'axis' }));
    const top_label = node('text', { x: 30, y: 14, class: 'tick', 'text-anchor': 'start' });
    top_label.textContent = Math.round(top) + ' AU';
    svg.appendChild(top_label);

    /* The fitted curve, drawn through the doses actually run. */
    if (result && result.kind === 'hill' && result.ok) {
      let d = '';
      const steps = 60;
      for (let i = 0; i <= steps; i++) {
        const dose = x.lo * Math.pow(x.hi / x.lo, i / steps);
        const r = Math.pow(dose, result.n);
        const level = result.bottom + (result.top - result.bottom) * r / (Math.pow(result.ec50, result.n) + r);
        d += (i ? ' L' : 'M') + x.at(dose).toFixed(1) + ' ' + y(level).toFixed(1);
      }
      svg.appendChild(node('path', { d: d, class: 'fit' }));
      if (result.inside) {
        svg.appendChild(node('line', {
          x1: x.at(result.ec50), y1: y(result.bottom), x2: x.at(result.ec50),
          y2: y(result.top), class: 'ec50',
        }));
      }
    }
    if (result && result.kind === 'line' && result.ok) {
      svg.appendChild(node('line', {
        x1: x.at(x.lo), y1: y(result.intercept + result.slope * x.lo),
        x2: x.at(x.hi), y2: y(result.intercept + result.slope * x.hi), class: 'fit',
      }));
    }

    for (const p of points) {
      const px = x.at(p.dose);
      if (p.sem > 0) {
        svg.appendChild(node('line', { x1: px, y1: y(p.mean - p.sem), x2: px, y2: y(p.mean + p.sem), class: 'bar' }));
        svg.appendChild(node('line', { x1: px - 4, y1: y(p.mean + p.sem), x2: px + 4, y2: y(p.mean + p.sem), class: 'bar' }));
        svg.appendChild(node('line', { x1: px - 4, y1: y(p.mean - p.sem), x2: px + 4, y2: y(p.mean - p.sem), class: 'bar' }));
      }
      svg.appendChild(node('circle', { cx: px, cy: y(p.mean), r: 4, class: p.dose === 0 ? 'dot is-blank' : 'dot' }));
      const label = node('text', { x: px, y: 184, class: 'tick' });
      label.textContent = String(p.dose);
      svg.appendChild(label);
    }
    const unit = node('text', { x: 200, y: 197, class: 'tick' });
    unit.textContent = sheet.variable === 'dose'
      ? (chemical() ? chemical().plain : 'dose') + ' (' + unitOf() + ')'
      : assay().variable(sheet.variable).label + (unitOf() ? ' (' + unitOf() + ')' : '');
    svg.appendChild(unit);
    wrap.appendChild(svg);
    return wrap;
  }

  /* Every dose's time course on one pair of axes: the other way to read a plate. */
  function timePlot() {
    const wrap = el('div', 'assay-chart');
    const svg = node('svg', { viewBox: '0 0 400 200', role: 'img' });
    svg.setAttribute('aria-label', 'Each dose over time');
    const lines = courses.filter(Boolean);
    if (!lines.length) return wrap;
    let top = 1;
    for (const course of lines) for (const v of course.series) if (v > top) top = v;
    const tEnd = lines[0].time[lines[0].time.length - 1] || 1;
    svg.appendChild(node('line', { x1: 26, y1: 168, x2: 394, y2: 168, class: 'axis' }));
    svg.appendChild(node('line', { x1: 26, y1: 18, x2: 26, y2: 168, class: 'axis' }));
    lines.forEach(function (course, i) {
      let d = '';
      const skip = Math.max(1, Math.round(course.series.length / 120));
      for (let k = 0; k < course.series.length; k += skip) {
        const px = 26 + (course.time[k] / tEnd) * 366;
        const py = 168 - (course.series[k] / top) * 148;
        d += (d ? ' L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
      }
      const path = node('path', { d: d, class: 'course' });
      path.style.setProperty('--shade', String(lines.length === 1 ? 1 : i / (lines.length - 1)));
      svg.appendChild(path);
    });
    const ceiling = node('text', { x: 30, y: 14, class: 'tick', 'text-anchor': 'start' });
    ceiling.textContent = Math.round(top) + ' AU';
    svg.appendChild(ceiling);
    const unit = node('text', { x: 200, y: 190, class: 'tick' });
    unit.textContent = 'minutes';
    svg.appendChild(unit);
    wrap.appendChild(svg);
    return wrap;
  }

  /* ---------------------------------------------------------- the reading */

  function rows(result, points) {
    const out = [];
    const u = unitOf();
    if (result.kind === 'hill' && result.ec50 !== undefined) {
      out.push(['Half on at', result.ec50 + (u ? ' ' + u : '') + (result.inside ? '' : ' (past the plate)')]);
      out.push(['Steepness (n)', String(result.n)]);
      out.push(['Floor', result.bottom + ' AU']);
      out.push(['Ceiling', result.top + ' AU']);
      if (result.fold) out.push(['Fold change', result.fold + '×']);
      out.push(['Fit', 'r² ' + result.r2]);
    } else if (result.kind === 'peak' && result.ok) {
      out.push(['Brightest at', result.at + (u ? ' ' + u : '')]);
      out.push(['Dimmest at', result.worst + (u ? ' ' + u : '')]);
      out.push(['Lost at the worst', Math.round(result.drop * 100) + '%']);
    } else if (result.kind === 'line' && result.slope !== undefined) {
      out.push(['Per step', result.slope + ' AU']);
      out.push(['First half', result.firstRise + ' AU per step']);
      out.push(['Second half', result.lateRise + ' AU per step']);
      out.push(['Fit', 'r² ' + result.r2]);
    }
    /* Can the brightest well be told apart from the blank, given the repeats? */
    if (points.length > 1) {
      const blank = points[0];
      const best = points.reduce(function (a, p) { return p.mean > a.mean ? p : a; }, points[0]);
      if (best !== blank) {
        const told = assay().differ(blank, best);
        out.push(['Top vs ' + (blank.dose === 0 ? 'blank' : blank.dose), told.why === 'no-replicates'
          ? 'one repeat each, so no spread to judge'
          : (told.told ? 'clearly apart (t ' + told.t + ')' : 'inside the wobble (t ' + told.t + ')')]);
      }
    }
    return out;
  }

  function renderRead(message) {
    const host = panel && doc.querySelector('#assay-body .assay-read');
    const plotHost = panel && doc.querySelector('#assay-body .assay-plot');
    if (!host || !plotHost) return;
    host.textContent = '';
    plotHost.textContent = '';
    if (message) {
      host.appendChild(el('p', 'assay-note', message));
      return;
    }
    if (!sheet || !readings.filter(function (v) { return typeof v === 'number'; }).length) return;
    const a = assay();
    const points = a.summarise(sheet, readings);
    const result = a.fit(sheet, points);

    const tabs = el('div', 'assay-tabs');
    for (const which of [['dose', 'As a curve'], ['time', 'Over time']]) {
      const btn = el('button', 'btn btn-small' + (tab === which[0] ? ' is-on' : ''), which[1]);
      btn.type = 'button';
      btn.addEventListener('click', function () { tab = which[0]; renderRead(); });
      tabs.appendChild(btn);
    }
    plotHost.appendChild(tabs);
    plotHost.appendChild(tab === 'time' ? timePlot() : plot(points, result));

    host.appendChild(el('p', 'assay-headline', a.describe(result, unitOf())));
    const table = el('dl', 'assay-rows');
    for (const row of rows(result, points)) {
      table.appendChild(el('dt', null, row[0]));
      table.appendChild(el('dd', null, row[1]));
    }
    host.appendChild(table);

    const checks = a.controls(sheet);
    if (!checks.ok) {
      const list = el('ul', 'assay-warn');
      const said = {
        'no-blank': 'No blank well, so there is no floor to measure from.',
        'no-replicates': 'One well per dose: nothing here can be told from the wobble.',
        'few-doses': 'Four wells or more make a curve worth fitting.',
      };
      for (const note of checks.notes) list.appendChild(el('li', null, said[note] || note));
      host.appendChild(list);
    }
  }

  /* ---------------------------------------------------------- the button */

  /*
   * Characterising is what you do to a circuit that already works, so the plate stays
   * out of the way until there is something worth measuring: from lesson 5, and in the
   * free build.
   */
  function wanted() {
    const view = bench();
    if (!view) return false;
    const lessons = ns().lessons;
    const sandbox = lessons && lessons.SANDBOX ? lessons.SANDBOX.id : null;
    if (view.lessonId === sandbox) return true;
    const app = ns().app;
    if (app && typeof app.inCustom === 'function' && app.inCustom()) return true;
    return typeof view.lessonId === 'number' && view.lessonId >= 5;
  }

  function button() {
    const there = doc.getElementById('assay-open');
    if (!wanted()) {
      if (there) there.remove();
      close();
      return;
    }
    if (there) return;
    const controls = doc.querySelector('.bench .controls');
    if (!controls) return;
    const btn = el('button', 'btn', 'Assay');
    btn.type = 'button';
    btn.id = 'assay-open';
    btn.title = 'Sweep one thing across a plate and read the curve';
    btn.addEventListener('click', function () {
      const box = dialog();
      if (box && box.open) close();
      else open();
    });
    const more = controls.querySelector('.bench-more');
    if (more) controls.insertBefore(btn, more);
    else controls.appendChild(btn);
  }

  function start() {
    button();
    const app = ns().app;
    if (app && typeof app.on === 'function') {
      app.on('level', function () {
        sheet = null;
        readings = [];
        courses = [];
        close();
        button();
      });
    }
    const columns = doc.getElementById('columns');
    if (columns && globalThis.MutationObserver) {
      new globalThis.MutationObserver(function () { button(); })
        .observe(columns, { childList: true, subtree: true });
    }
    const box = dialog();
    if (box) {
      for (const shut of box.querySelectorAll('[data-close]')) {
        shut.addEventListener('click', close);
      }
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.assayUI = { open: open, close: close, run: runPlate };
})();
