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
 * Sealed tubes (js/unknowns.js) are read on the same plate: pick one as the sample and
 * the reader runs it without ever showing you what is inside, which is the only honest
 * way to ask a player to characterise something.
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
  let spec = { variable: 'dose', chemical: null, points: 6, replicates: 3, blanks: 2, negatives: 2 };
  let sample = 'bench';   /* 'bench', or the id of a sealed tube */
  let reference = null;   /* the reference strain, read on the same plate */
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
  function unknowns() { return ns().unknowns; }
  function tubesUI() { return ns().unknownsUI; }

  function openTubes() {
    const ui = tubesUI();
    return ui ? ui.openTubes() : [];
  }

  function tube() {
    const ui = tubesUI();
    const t = ui ? ui.tubeOf(sample) : null;
    /* A tube that is not open — a save loaded further back, say — is not a sample. */
    if (t && !openTubes().some(function (open) { return open.id === t.id; })) {
      sample = 'bench';
      return null;
    }
    return t;
  }

  /* What goes in the wells: your own build, or whatever is in the sealed tube. */
  function sampleConstruct(view) {
    const t = tube();
    if (t) return t.hidden.slice();
    return ((view && view.construct) || []).slice();
  }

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
    /* What a screen found, if one was run: it belongs above the plate, because it is
       what tells you which plate is worth running. */
    const strip = tubesUI() ? tubesUI().screenStrip() : null;
    if (strip) body.appendChild(strip);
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
    const tubes = openTubes();
    if (tubes.length) {
      const options = [{ value: 'bench', label: 'This circuit' }];
      for (const t of tubes) {
        options.push({ value: t.id, label: t.label + (tubesUI().done(t.id) ? ' \u2713' : '') });
      }
      row.appendChild(pickRow('Sample', select(options, sample, function (v) {
        sample = v;
        reference = null;
        if (tubesUI()) tubesUI().forget();
        reopen();
      })));
    }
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
    /* The two kinds of control well. They sit beside the sweep rather than inside it,
       and a player is free to leave them off and see what that costs. */
    for (const control of [['Blanks', 'blanks'], ['Negatives', 'negatives']]) {
      row.appendChild(pickRow(control[0], select(
        [0, 1, 2, 3, 4].map(function (n) { return { value: n, label: String(n) }; }),
        spec[control[1]], function (v) { spec[control[1]] = Number(v); reopen(); }
      )));
    }

    const go = el('button', 'btn btn-go', busy ? 'Running…' : 'Run the plate');
    go.type = 'button';
    go.id = 'assay-run';
    go.disabled = busy;
    go.addEventListener('click', runPlate);
    row.appendChild(go);
    if (tube()) {
      const look = el('button', 'btn btn-small', 'Screen it');
      look.type = 'button';
      look.id = 'assay-screen';
      look.title = 'One dose of every chemical you have, to see which one it answers';
      look.addEventListener('click', function () { if (tubesUI()) tubesUI().runScreen(); });
      row.appendChild(look);
    }
    wrap.appendChild(row);

    const held = el('p', 'assay-held', heldLine(view));
    wrap.appendChild(held);
    return wrap;
  }

  /* The question this plate is asking, in the player's own terms. */
  function questionLine() {
    const t = tube();
    if (t) return t.brief;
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
    grid.classList.toggle('has-controls', !!(sheet.blanks || sheet.negatives));
    for (const well of sheet.wells) {
      const dot = el('div', 'assay-well');
      const value = readings[well.index];
      if (typeof value === 'number') {
        dot.classList.add('is-read');
        const top = Math.max.apply(null, readings.filter(function (v) { return typeof v === 'number'; }));
        dot.style.setProperty('--fill', String(top > 0 ? Math.min(1, value / top) : 0));
      }
      if (well.control) dot.classList.add('is-' + well.control);
      const said = {
        blank: 'Blank: medium, no cells',
        negative: 'Negative control: these cells, no reporter',
        'nothing-added': 'Nothing added',
      };
      dot.title = (said[well.control] || sheet.variable + ' ' + well.dose) +
        (typeof value === 'number' ? ' \u2014 ' + Math.round(value) + ' AU' : '');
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
    const ids = sampleConstruct(view);
    const watched = reporter(ids);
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
      blanks: spec.blanks,
      negatives: spec.negatives,
    });
    readings = [];
    courses = [];
    if (tubesUI()) tubesUI().clearMark();
    busy = true;
    const base = baseOptions(view);
    const kinds = ids.map(function (id) {
      const part = ns().parts.getPart(id);
      return part ? part.type : null;
    });
    const maps = a.wobble(kinds, { count: sheet.replicates, noise: 0.18, seed: 7 });
    /* The same cells with the reporter gene taken out, for the negative control wells. */
    const u = unknowns();
    const bare = u ? u.negativeOf(ids) : null;
    /* The instrument's own scatter, seeded so a plate read twice reads twice the same
       and a player cannot shake a number loose by reading again. */
    let seed = 1013 + sheet.wells.length;
    const next = function () {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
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
      /* A blank holds medium and nothing else, so there is nothing to run: what it
         reads is the instrument on its own. */
      if (well.control === 'blank') {
        readings[well.index] = a.readWell(0, next, false);
        i += 1;
        renderPlate();
        globalThis.setTimeout(step, 12);
        return;
      }
      const inWell = well.control === 'negative' ? bare : ids;
      /* The negative control is run at the top of the sweep: whatever the cells do
         there, they do it without the reporter. */
      const dose = well.control === 'negative' ? sheet.doses[sheet.doses.length - 1] : well.dose;
      const options = optionsFor(base, dose);
      options.mutations = maps[well.replicate];
      let run = null;
      try {
        run = inWell && inWell.length ? engine.simulate(inWell, options) : null;
      } catch (err) {
        run = null;
      }
      const made = run && run.final[watched.protein] ? run.final[watched.protein] : 0;
      readings[well.index] = a.readWell(made, next, true);
      if (run && well.control === null && well.replicate === 0) {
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
    /* What was on the plate, kept: a number is only as good as the experiment behind
       it, and js/unknowns.js marks the two separately. */
    if (tubesUI()) {
      tubesUI().rememberPlate(sample, {
        variable: sheet.variable, doses: sheet.doses.length, replicates: sheet.replicates,
        blanks: sheet.blanks, negatives: sheet.negatives, wells: sheet.wells.length,
        withReference: !!reference, at: Date.now(),
      });
    }
    renderRead();
    doc.dispatchEvent(new globalThis.CustomEvent('splice:assay', {
      detail: { variable: sheet.variable, points: points, fit: result },
    }));
    doc.dispatchEvent(new globalThis.CustomEvent('splice:fx', { detail: { kind: 'ping' } }));
  }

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
    /* Can the brightest well be told apart from the darkest, given the repeats? */
    if (points.length > 1) {
      const dark = points[0];
      const best = points.reduce(function (a, p) { return p.mean > a.mean ? p : a; }, points[0]);
      if (best !== dark) {
        const told = assay().differ(dark, best);
        out.push(['Top vs ' + (dark.dose === 0 ? 'nothing added' : dark.dose), told.why === 'no-replicates'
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
    for (const which of [['dose', 'As a curve'], ['time', 'Over time'], ['cells', 'Cell by cell']]) {
      const btn = el('button', 'btn btn-small' + (tab === which[0] ? ' is-on' : ''), which[1]);
      btn.type = 'button';
      btn.addEventListener('click', function () { tab = which[0]; renderRead(); });
      tabs.appendChild(btn);
    }
    plotHost.appendChild(tabs);
    const figures = ns().assayPlot;
    if (figures) {
      if (tab === 'time') plotHost.appendChild(figures.time(courses, unitOf()));
      else if (tab === 'cells') plotHost.appendChild(figures.cells());
      else plotHost.appendChild(figures.curve(points, result, unitOf()));
    }

    host.appendChild(el('p', 'assay-headline', a.describe(result, unitOf())));
    const table = el('dl', 'assay-rows');
    for (const row of rows(result, points)) {
      table.appendChild(el('dt', null, row[0]));
      table.appendChild(el('dd', null, row[1]));
    }
    host.appendChild(table);

    if (points.corrected) {
      host.appendChild(el('p', 'assay-note', 'Taken off every well: ' + points.blank +
        ' AU instrument, ' + points.autoGlow + ' AU cells.'));
    }
    if (reference) {
      const best = points.reduce(function (x, p) { return p.mean > x.mean ? p : x; }, points[0]);
      host.appendChild(el('p', 'assay-note', 'Against the reference on this plate: ' +
        Math.round((100 * best.mean) / Math.max(1, reference.level)) + '%.'));
    }
    const t = tube();
    if (t && tubesUI()) host.appendChild(tubesUI().block(t, points, result));

    const checks = a.controls(sheet);
    if (!checks.ok) {
      const list = el('ul', 'assay-warn');
      const said = {
        'no-blank': 'No blank well: the instrument is still in every number.',
        'no-negative': 'No negative control: the cells\u2019 own glow is in the floor.',
        'no-zero': 'No well with nothing added, so there is no floor at all.',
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
    const tubes = tubesUI();
    if (tubes) {
      tubes.load();
      const app0 = ns().app;
      /* The parts a characterised tube earns reach the drawer through the hook seam,
         so app.js is untouched. */
      if (app0 && typeof app0.setExtraUnlocked === 'function') {
        app0.setExtraUnlocked(function () { return tubes.parts(); });
      }
    }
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
  globalThis.Splice.assayUI = {
    /* The tube half of the panel (js/unknowns-ui.js) draws into the same panel, with
       the same small builders, and asks the reader to read the reference strain. */
    el: el, pickRow: pickRow, select: select,
    chemicals: available,
    bench: bench, sampleConstruct: sampleConstruct, reporter: reporter,
    baseOptions: baseOptions, optionsFor: optionsFor,
    plateSize: function () { return { replicates: spec.replicates }; },
    sweepTo: function (chemId) { spec.variable = 'dose'; spec.chemical = chemId; },
    sheet: function () { return sheet; },
    reference: function () { return reference; },
    setReference: function (r) { reference = r; },
    readReference: function () { const ui = tubesUI(); if (ui) ui.readReference(); },
    screen: function () { const ui = tubesUI(); if (ui) ui.runScreen(); },
    reopen: reopen,
    refresh: function () { renderRead(); },
    open: function (which) {
      if (which) {
        sample = which;
        reference = null;
        sheet = null;
        readings = [];
        if (tubesUI()) tubesUI().forget();
      }
      open();
    },
    close: close, run: runPlate,
    record: function () { return tubesUI() ? tubesUI().record() : null; },
  };
})();
