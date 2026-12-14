/*
 * Splice: the library plate on the bench.
 *
 * "Library" on the bench opens a plate. Mark a starter, a landing pad, a stopper or a
 * tag as "try these", pick what the winner is judged on, and the bench builds every
 * combination, runs them all, and lays them out as eight glowing dishes. Click the one
 * you want and it goes onto the bench.
 *
 * The science is in js/library.js, which is pure. This file does the three things a
 * pure module cannot: run the model, draw the dishes, and hand the winner over.
 *
 * app.js is untouched: the button is put into the bench's own controls, the construct
 * comes from Splice.app.bench(), the dish conditions are read off the page, and the
 * winner goes back through Splice.app.setClipboard.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  if (!doc) return;

  let panel = null;      /* the plate, once opened */
  let picks = {};        /* block index -> the ids marked for it */
  let measure = 'brightest';
  let rows = [];         /* the screened dishes, best first */
  let signature = '';    /* the construct the marks belong to */
  let busy = false;

  function ns() {
    return globalThis.Splice || {};
  }

  function bench() {
    const app = ns().app;
    return app && typeof app.bench === 'function' ? app.bench() : null;
  }

  function naming() {
    const app = ns().app;
    return app && typeof app.naming === 'function' ? app.naming() : 'plain';
  }

  /* ------------------------------------------------------- the conditions */

  /*
   * The dish as it stands on the bench: what has been poured in, where the dish is
   * standing, how crowded it is and how many copies the cell carries. A plate screened
   * in other conditions would be answering a different question, so it is screened in
   * these, and the panel says so.
   */
  function conditions(view) {
    const options = {
      chemicals: Object.assign({}, view.chemicals),
      environment: Object.assign({}, view.environment),
    };
    const crowd = doc.getElementById('crowd');
    const copies = doc.getElementById('copies');
    if (crowd && !crowd.disabled) options.crowd = Number(crowd.value);
    if (copies && copies.closest('.crowd') && !copies.closest('.crowd').hidden) {
      options.copies = Number(copies.value);
    }
    const level = ns().app && ns().app.level ? ns().app.level() : null;
    if (level && Array.isArray(level.events)) options.events = level.events.slice();
    if (level && typeof level.tEnd === 'number') options.tEnd = level.tEnd;
    return options;
  }

  /* Nothing poured in, dish where it stands: the run a switch is measured against. */
  function restingFor(options) {
    const out = Object.assign({}, options);
    out.chemicals = {};
    return out;
  }

  /*
   * Is anything actually switching this run: something poured in, or the dish moved
   * off where it usually stands. A switch measured with nothing poured in compares a
   * run with itself and reports no switch at all, which is worth saying rather than
   * printing a plate of ones.
   */
  function touched(view) {
    const base = (ns().parts && ns().parts.DEFAULT_ENVIRONMENT) || {};
    for (const key of Object.keys(view.chemicals || {})) {
      if (view.chemicals[key] > 0) return true;
    }
    for (const key of Object.keys(view.environment || {})) {
      if (base[key] !== undefined && base[key] !== view.environment[key]) return true;
    }
    return false;
  }

  /* The reporter being watched: the first one the construct makes. */
  function reporterIn(construct) {
    const parts = ns().parts;
    if (!parts) return null;
    for (const id of construct) {
      const part = parts.getPart(id);
      if (part && part.reporter && part.protein) return { protein: part.protein, colour: part.colour };
    }
    return null;
  }

  /* ------------------------------------------------------------ the panel */

  function dialog() {
    return doc.getElementById('library-dialog');
  }

  function close() {
    const box = dialog();
    panel = null;
    if (!box) return;
    if (typeof box.close === 'function' && box.open) box.close();
    else box.removeAttribute('open');
  }

  function open() {
    const view = bench();
    const box = dialog();
    if (!view || !box) return;
    const sig = view.construct.join(',');
    if (sig !== signature) {
      picks = {};
      rows = [];
      signature = sig;
    }
    panel = doc.getElementById('library-body');
    draw();
    if (!box.open) {
      if (typeof box.showModal === 'function') box.showModal();
      else box.setAttribute('open', '');
    }
    const first = panel && panel.querySelector('button, input');
    if (first) first.focus();
  }

  function note(text, className) {
    const p = doc.createElement('p');
    p.className = className || 'library-note';
    p.textContent = text;
    return p;
  }

  function countPicked() {
    let total = 1;
    let marked = 0;
    for (const key of Object.keys(picks)) {
      const list = picks[key] || [];
      if (list.length > 1) {
        total *= list.length;
        marked += 1;
      }
    }
    return { total: marked ? total : 0, marked: marked };
  }

  /* What each block is called on the plate: "landing pad" when there is only one of
   * them, "landing pad, block 6" when the construct has several and the plate would
   * otherwise show the same word twice. */
  function nameSlots(slots) {
    const seen = Object.create(null);
    for (const slot of slots) seen[slot.what] = (seen[slot.what] || 0) + 1;
    const named = Object.create(null);
    for (const slot of slots) {
      named[slot.index] = seen[slot.what] > 1
        ? slot.what + ', block ' + (slot.index + 1)
        : slot.what;
    }
    return named;
  }

  function slotsOf(view, library) {
    const owned = ns().app && ns().app.partsOwned ? ns().app.partsOwned() : [];
    return library.swapsFor(view.construct, owned);
  }

  function drawSlots(view, library) {
    const slots = slotsOf(view, library);
    const named = nameSlots(slots);
    const wrap = doc.createElement('div');
    wrap.className = 'library-slots';
    if (!slots.length) {
      wrap.appendChild(note('Nothing here can be varied yet. Build a stretch first.'));
      return wrap;
    }
    for (const slot of slots) {
      const row = doc.createElement('div');
      row.className = 'library-slot';
      const label = doc.createElement('span');
      label.className = 'library-what';
      label.textContent = named[slot.index];
      row.appendChild(label);
      const chips = doc.createElement('div');
      chips.className = 'library-chips';
      for (const id of slot.options) {
        const chip = doc.createElement('button');
        chip.type = 'button';
        chip.className = 'library-chip';
        chip.textContent = library.tagOf(id, naming());
        const on = (picks[slot.index] || []).indexOf(id) !== -1;
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on) chip.classList.add('is-on');
        chip.addEventListener('click', function () {
          const list = (picks[slot.index] || []).slice();
          const at = list.indexOf(id);
          if (at === -1) list.push(id);
          else list.splice(at, 1);
          /* Keep the parts-list order, so a plate always reads quiet to loud. */
          picks[slot.index] = slot.options.filter(function (one) { return list.indexOf(one) !== -1; });
          rows = [];
          draw();
        });
        chips.appendChild(chip);
      }
      row.appendChild(chips);
      wrap.appendChild(row);
    }
    return wrap;
  }

  function drawMeasures(library) {
    const wrap = doc.createElement('div');
    wrap.className = 'library-measures';
    const group = doc.createElement('div');
    group.className = 'library-chips';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', 'What wins');
    for (const one of library.MEASURES) {
      const chip = doc.createElement('button');
      chip.type = 'button';
      chip.className = 'library-chip';
      chip.textContent = one.name;
      chip.title = one.blurb;
      if (one.id === measure) chip.classList.add('is-on');
      chip.setAttribute('aria-pressed', one.id === measure ? 'true' : 'false');
      chip.addEventListener('click', function () {
        measure = one.id;
        rows = [];
        draw();
      });
      group.appendChild(chip);
    }
    wrap.appendChild(group);
    const chosen = library.measureById(measure);
    const view = bench();
    if (chosen.off && view && !touched(view)) {
      wrap.appendChild(note('Pour something in first, or there is no switch to measure.',
        'library-blurb is-warning'));
    } else {
      wrap.appendChild(note(chosen.blurb, 'library-blurb'));
    }
    return wrap;
  }

  /* ------------------------------------------------------------ the dishes */

  /*
   * A dish is drawn, not photographed: a disc of agar with a glow in it, as bright as
   * the dish read and in the colour of the reporter being watched. Abstract enough for
   * code to draw (docs/rules.md rule 3).
   */
  function dishFor(row, reporter, brightest, named) {
    const dish = doc.createElement('button');
    dish.type = 'button';
    dish.className = 'library-dish';
    if (row.best) dish.classList.add('is-best');
    if (row.same) dish.classList.add('is-same');
    const level = row.runs && row.runs.on && row.runs.on.final
      ? row.runs.on.final[reporter ? reporter.protein : ''] || 0 : 0;
    const glow = brightest > 0 ? Math.min(1, Math.sqrt(level / brightest)) : 0;
    dish.style.setProperty('--glow', glow.toFixed(3));
    if (reporter && reporter.colour) {
      dish.style.setProperty('--dish-colour', 'var(--reporter-' + reporter.colour + ')');
    }
    const agar = doc.createElement('span');
    agar.className = 'library-agar';
    agar.setAttribute('aria-hidden', 'true');
    dish.appendChild(agar);
    const name = doc.createElement('span');
    name.className = 'library-dish-name';
    name.textContent = row.label || 'as it stands';
    dish.appendChild(name);
    const read = doc.createElement('span');
    read.className = 'library-dish-read';
    read.textContent = row.score ? row.score.text : '';
    dish.appendChild(read);
    if (row.same) {
      const mark = doc.createElement('span');
      mark.className = 'library-dish-mark';
      mark.textContent = 'on the bench now';
      dish.appendChild(mark);
    }
    dish.addEventListener('click', function () { take(row); });
    const what = Object.keys(row.choice || {}).map(function (index) {
      const library = ns().library;
      return (named && named[index] ? named[index] : 'block ' + (Number(index) + 1)) + ': ' +
        library.tagOf(row.choice[index], naming());
    });
    dish.title = what.join(', ') + '. Click to put this build on the bench.';
    return dish;
  }

  function drawPlate(library) {
    const wrap = doc.createElement('div');
    wrap.className = 'library-results';
    if (!rows.length) return wrap;
    const reporter = rows.reporter;
    let brightest = 0;
    for (const row of rows) {
      const level = row.runs && row.runs.on && row.runs.on.final && reporter
        ? row.runs.on.final[reporter.protein] || 0 : 0;
      if (level > brightest) brightest = level;
    }
    wrap.appendChild(note(library.summary(rows, measure), 'library-summary'));
    const grid = doc.createElement('div');
    grid.className = 'library-grid';
    const view = bench();
    const named = view ? nameSlots(slotsOf(view, library)) : {};
    for (const row of rows) grid.appendChild(dishFor(row, reporter, brightest, named));
    wrap.appendChild(grid);
    return wrap;
  }

  function draw() {
    if (!panel) return;
    const library = ns().library;
    const view = bench();
    if (!library || !view) return;
    panel.textContent = '';
    panel.appendChild(note('Vary the knobs, screen the plate, keep the winner.', 'library-lead'));
    panel.appendChild(drawSlots(view, library));
    panel.appendChild(drawMeasures(library));

    const counted = countPicked();
    const plate = counted.total
      ? library.combos(view.construct, picks, library.PLATE, naming())
      : { dishes: [], total: 0, over: 0 };
    const runsEach = library.measureById(measure).off ? 2 : 1;
    const foot = doc.createElement('div');
    foot.className = 'library-foot';
    const go = doc.createElement('button');
    go.type = 'button';
    go.className = 'btn library-go';
    go.textContent = busy ? 'Screening…' : 'Screen the plate';
    go.disabled = busy || !plate.dishes.length ||
      (library.measureById(measure).off && !touched(view));
    go.addEventListener('click', function () { screen(plate); });
    foot.appendChild(go);
    const tally = doc.createElement('span');
    tally.className = 'library-tally';
    tally.textContent = plate.dishes.length
      ? plate.dishes.length + ' dishes, ' + (plate.dishes.length * runsEach) + ' runs' +
        (plate.over ? ' (' + plate.over + ' left off)' : '')
      : 'Mark two or more of something.';
    foot.appendChild(tally);
    panel.appendChild(foot);
    panel.appendChild(drawPlate(library));
  }

  /* ---------------------------------------------------------- the screening */

  function screen(plate) {
    const library = ns().library;
    const engine = ns().engine;
    const view = bench();
    if (!library || !engine || !view || busy) return;
    busy = true;
    draw();
    const options = conditions(view);
    const wants = library.measureById(measure).off;
    const resting = wants ? restingFor(options) : null;
    const reporter = reporterIn(view.construct);
    /*
     * Eight runs of the model is a tenth of a second, but two measures want sixteen,
     * so it is handed to the next frame: the button says "Screening" first rather than
     * the bench freezing with nothing said.
     */
    globalThis.setTimeout(function () {
      const screened = plate.dishes.map(function (dish) {
        const runs = { on: engine.simulate(dish.ids, options) };
        if (resting) runs.off = engine.simulate(dish.ids, resting);
        return Object.assign({}, dish, {
          runs: runs,
          score: library.score(measure, runs, reporter ? reporter.protein : ''),
        });
      });
      rows = library.rank(screened, measure);
      rows.reporter = reporter;
      busy = false;
      draw();
      const found = rows.filter(function (r) { return r.score && r.score.ok; }).length;
      doc.dispatchEvent(new globalThis.CustomEvent('splice:plate', {
        detail: { measure: measure, dishes: rows.length, worked: found },
      }));
      if (found) fx('star');
    }, 16);
  }

  function fx(kind) {
    try {
      doc.dispatchEvent(new globalThis.CustomEvent('splice:fx', { detail: { kind: kind } }));
    } catch (e) {
      /* The plate works without the fanfare. */
    }
  }

  /* The winner, onto the bench. */
  function take(row) {
    const app = ns().app;
    if (!app || typeof app.setBuild !== 'function') return;
    app.setBuild(row.ids.slice());
    signature = row.ids.join(',');
    close();
    fx('success');
  }

  /* ------------------------------------------------------------- the button */

  /*
   * The plate is for tuning something that already works, so it stays out of the way
   * until the player has built a few circuits: from lesson 6, and in the free build.
   */
  function wanted() {
    const view = bench();
    if (!view) return false;
    const lessons = ns().lessons;
    const sandbox = lessons && lessons.SANDBOX ? lessons.SANDBOX.id : null;
    if (view.lessonId === sandbox) return true;
    const app = ns().app;
    if (app && typeof app.inCustom === 'function' && app.inCustom()) return true;
    return typeof view.lessonId === 'number' && view.lessonId >= 6;
  }

  function button() {
    const there = doc.getElementById('library-open');
    if (!wanted()) {
      if (there) there.remove();
      close();
      return;
    }
    if (there) return;
    const controls = doc.querySelector('.bench .controls');
    if (!controls) return;
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.id = 'library-open';
    btn.textContent = 'Plate';
    btn.title = 'A library plate: build every variant at once and screen them';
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
    /* The bench is rebuilt on every level change; the button goes back on with it. */
    const app = ns().app;
    if (app && typeof app.on === 'function') {
      app.on('level', function () {
        picks = {};
        rows = [];
        signature = '';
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
      box.addEventListener('close', function () { panel = null; });
      box.addEventListener('click', function (event) { if (event.target === box) close(); });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
  else start();

  const S = (globalThis.Splice = globalThis.Splice || {});
  S.libraryView = {
    open: open,
    close: close,
    isOpen: function () { const box = dialog(); return !!(box && box.open); },
  };
})();
