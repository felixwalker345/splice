/*
 * Splice: the sealed tubes, on the plate reader. js/unknowns.js holds the tubes and
 * marks a report; js/assay-ui.js owns the plate itself. This file is the part of the
 * panel that belongs to a tube: which tubes are open, what plate was read for each,
 * the form the numbers are typed into, the marking, and what a right answer earns.
 *
 * It is kept apart from the reader so that neither file grows past what one person can
 * hold in their head (docs/rules.md, rule 15), and so that the reader works exactly as
 * it did for a player who has not been handed a tube yet.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  if (!doc) return;

  function ns() { return globalThis.Splice || {}; }
  function unknowns() { return ns().unknowns; }
  function assay() { return ns().assay; }
  function reader() { return ns().assayUI; }

  let screened = null;    /* one dose of each chemical, for a tube nobody has opened */
  let showing = null;     /* the tube the panel is on, as the reader last said */

  let marked = null;      /* how the last report on a tube was marked */
  let store = { plates: {}, done: {}, parts: [] };

  /* ------------------------------------------------------- the sealed tubes */

  const KEY = 'splice.assays.v1';

  function load() {
    try {
      const got = JSON.parse(globalThis.localStorage.getItem(KEY));
      store = {
        plates: (got && got.plates) || {},
        done: (got && got.done) || {},
        parts: Array.isArray(got && got.parts) ? got.parts.slice() : [],
      };
    } catch (e) {
      store = { plates: {}, done: {}, parts: [] };
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(store));
    } catch (e) { /* a blocked store is not worth a crash */ }
  }

  function passedLevels() {
    const app = ns().app;
    const stars = app && typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  function openTubes() {
    const u = unknowns();
    return u ? u.openTubes(passedLevels()) : [];
  }

  function tubeOf(id) {
    const u = unknowns();
    return !id || id === 'bench' || !u ? null : u.tubeOf(id);
  }

  /*
   * A screen: one dose of every chemical on the bench, side by side. It is what you do
   * to a strain nobody can open before you spend a plate on it, because a dose curve
   * of the wrong chemical is a flat line and tells you nothing at all.
   */
  function runScreen() {
    const view = reader().bench();
    const a = assay();
    const engine = ns().engine;
    if (!view || !a || !engine) return;
    const ids = reader().sampleConstruct(view);
    const watched = reader().reporter(ids);
    if (!watched) return;
    const base = reader().baseOptions(view);
    const off = engine.simulate(ids, base).final[watched.protein] || 0;
    screened = reader().chemicals().map(function (chem) {
      const options = Object.assign({}, base);
      options.chemicals = Object.assign({}, base.chemicals);
      options.chemicals[chem.id] = chem.onValue;
      const on = engine.simulate(ids, options).final[watched.protein] || 0;
      return { id: chem.id, name: chem.plain, off: off, on: on };
    });
    /* Whichever moved it most is the one worth sweeping, so the picker goes there. */
    const best = screened.slice().sort(function (x, y) { return y.on - x.on; })[0];
    if (best && best.on > off * 1.25) reader().sweepTo(best.id);
    reader().reopen();
  }

  function screenStrip() {
    if (!screened || !screened.length) return null;
    const wrap = el('div', 'assay-screen');
    const most = Math.max.apply(null, screened.map(function (r) { return r.on; }).concat([1]));
    for (const row of screened) {
      const bar = el('span', 'assay-screen-bar');
      bar.style.setProperty('--of', String(Math.max(0.02, row.on / most).toFixed(3)));
      bar.title = row.name + ': ' + Math.round(row.on) + ' AU with one dose';
      bar.appendChild(el('span', 'assay-screen-name', row.name));
      wrap.appendChild(bar);
    }
    return wrap;
  }

  /*
   * The reference strain, read on the same plate. A strength given as a percentage
   * means nothing on its own: the Anderson promoters are reported against one another
   * for exactly that reason, and a reading from yesterday's plate will not do.
   */
  function runReference() {
    const view = reader().bench();
    const a = assay();
    const engine = ns().engine;
    const u = unknowns();
    if (!view || !a || !engine || !u) return;
    const watched = reader().reporter(u.REFERENCE);
    const base = reader().baseOptions(view);
    const kinds = u.REFERENCE.map(function (id) { return ns().parts.getPart(id).type; });
    const maps = a.wobble(kinds, {
      count: Math.max(2, reader().plateSize().replicates), noise: 0.18, seed: 11,
    });
    let total = 0;
    for (let r = 0; r < maps.length; r++) {
      const options = Object.assign({}, base);
      options.mutations = maps[r];
      total += engine.simulate(u.REFERENCE, options).final[watched.protein] || 0;
    }
    reader().setReference({ level: total / maps.length, n: maps.length });
    const sheet = reader().sheet();
    const at = current();
    if (sheet && at && store.plates[at.id]) {
      store.plates[at.id] = Object.assign({}, store.plates[at.id], { withReference: true });
      save();
    }
    renderRead();
  }

  /* ------------------------------------------------------------ the report

     What a characterisation is for. The numbers are typed in by the player, off their
     own figure, and js/unknowns.js marks them — and marks the plate they came off
     separately, because a right number with no controls behind it is not a result. */

  /* The reader's own small builders, so a tube's form looks like the rest of the
     panel rather than like a second panel. */
  function current() { return showing; }

  function el() { return ns().assayUI.el.apply(null, arguments); }
  function pickRow() { return ns().assayUI.pickRow.apply(null, arguments); }
  function select() { return ns().assayUI.select.apply(null, arguments); }
  function available() { return ns().assayUI.chemicals(); }
  function reference() { return ns().assayUI.reference(); }
  function renderRead() { return ns().assayUI.refresh(); }
  function runReference() { return ns().assayUI.readReference(); }

  function field(wrap, label, attrs) {
    const input = doc.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.min = '0';
    input.className = 'assay-field';
    for (const key of Object.keys(attrs || {})) input.setAttribute(key, attrs[key]);
    wrap.appendChild(pickRow(label, input));
    return input;
  }

  function markList() {
    const list = el('ul', 'assay-marks');
    for (const m of marked.marks) {
      const li = el('li', 'assay-mark ' + (m.ok ? 'is-ok' : 'is-off'), m.text);
      if (!m.ok && m.note) li.appendChild(el('span', 'assay-note', ' ' + m.note));
      list.appendChild(li);
    }
    return list;
  }

  function reportBlock(t, points, result) {
    const wrap = el('div', 'assay-report');
    const done = store.done[t.id];
    if (done) {
      const part = ns().parts.getPart(done.part);
      wrap.appendChild(el('p', 'assay-done', t.label + ' is characterised. ' +
        ((part && (part.plain || part.id)) || done.part) + ' is yours.'));
      /* The marks stay up beside it: what was earned is worth less than what was
         right, and a player should be able to read their own report back. */
      if (marked && marked.tube === t.id) wrap.appendChild(markList());
      return wrap;
    }
    const fields = {};
    const form = el('div', 'assay-picks');
    if (t.ask === 'dose') {
      const options = [{ value: '', label: 'Nothing moved it' }];
      for (const chem of available()) options.push({ value: chem.id, label: chem.plain });
      fields.inducer = select(options, '', function () { /* read when reported */ });
      form.appendChild(pickRow('Opens with', fields.inducer));
      fields.ec50 = field(form, 'Half-max dose');
      if (result && result.kind === 'hill' && result.ok) fields.ec50.value = String(result.ec50);
      fields.fold = field(form, 'Fold change');
      const fold = assay().foldOf(points);
      if (fold) fields.fold.value = String(fold);
    } else {
      fields.strength = field(form, 'Percent of reference');
      if (reference()) {
        const best = points.reduce(function (x, p) { return p.mean > x.mean ? p : x; }, points[0]);
        fields.strength.value = String(Math.round((100 * best.mean) / Math.max(1, reference().level)));
      }
      if (t.ask === 'reporter') {
        fields.colour = select(
          ['green', 'yellow', 'red', 'cyan', 'blue', 'magenta'].map(function (c) {
            return { value: c, label: c };
          }), 'green', function () { /* read when reported */ }
        );
        form.appendChild(pickRow('Colour', fields.colour));
      }
    }
    if (t.ask !== 'dose' && !reference()) {
      const beside = el('button', 'btn btn-small', 'Read the reference too');
      beside.type = 'button';
      beside.id = 'assay-reference';
      beside.addEventListener('click', runReference);
      form.appendChild(beside);
    }
    const go = el('button', 'btn btn-small', 'Report it');
    go.type = 'button';
    go.id = 'assay-report';
    go.addEventListener('click', function () {
      submit(t, {
        inducer: fields.inducer ? fields.inducer.value || null : null,
        flat: fields.inducer ? !fields.inducer.value : false,
        ec50: fields.ec50 ? Number(fields.ec50.value) : null,
        fold: fields.fold ? Number(fields.fold.value) : null,
        strength: fields.strength ? Number(fields.strength.value) : null,
        colour: fields.colour ? fields.colour.value : null,
      });
    });
    form.appendChild(go);
    wrap.appendChild(form);

    if (marked && marked.tube === t.id) {
      wrap.appendChild(markList());
      if (marked.refused) {
        for (const fault of marked.evidence.faults) {
          wrap.appendChild(el('p', 'assay-refused', fault.text));
        }
      }
    }
    return wrap;
  }

  function submit(t, report) {
    const u = unknowns();
    if (!u) return;
    const truth = u.truthOf(t);
    marked = u.mark(t, report, truth, store.plates[t.id]);
    if (marked.passed) {
      store.done[t.id] = {
        at: Date.now(), part: t.reward.part,
        numbers: truth.kind === 'dose'
          ? { inducer: truth.inducer, ec50: truth.ec50, fold: truth.fold }
          : { strength: truth.strength, colour: truth.colour },
      };
      if (t.reward.part && store.parts.indexOf(t.reward.part) === -1) {
        store.parts.push(t.reward.part);
        const app = ns().app;
        if (app && typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
      }
      save();
      const wallet = ns().wallet;
      if (wallet && wallet.earn) {
        try { wallet.earn(t.reward.coins, t.label + ' characterised'); } catch (e) { /* the purse is the shop's business */ }
      }
      const app = ns().app;
      if (app && typeof app.addXp === 'function') {
        try { app.addXp(t.reward.xp, 'characterised ' + t.label); } catch (e) { /* no xp is not a crash */ }
      }
      doc.dispatchEvent(new globalThis.CustomEvent('splice:characterised', {
        detail: { tube: t.id, part: t.reward.part, page: u.page(t, truth, store.plates[t.id]) },
      }));
      doc.dispatchEvent(new globalThis.CustomEvent('splice:fx', { detail: { kind: 'win' } }));
    }
    renderRead();
  }


  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.unknownsUI = {
    load: load, save: save, openTubes: openTubes, tubeOf: tubeOf,
    record: function () { return store; },
    plateFor: function (id) { return store.plates[id] || null; },
    rememberPlate: function (id, plate) { store.plates[id] = plate; save(); },
    done: function (id) { return store.done[id] || null; },
    parts: function () { return store.parts.slice(); },
    block: function (tube, points, result) {
      showing = tube;
      return reportBlock(tube, points, result);
    },
    runScreen: runScreen, screenStrip: screenStrip, readReference: runReference,
    /* A new plate clears the marking, not the screen: the screen is what told you
       which plate to run, and it is still true. Changing sample clears both. */
    clearMark: function () { marked = null; },
    forget: function () { marked = null; screened = null; },
  };
})();
