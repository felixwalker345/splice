/*
 * Splice: grant season, on screen.
 *
 * Keeps the tally for the term in progress (stars from runs, achievements, contracts
 * from the coins they pay, new creatures), closes a term when enough levels have been
 * passed, plays the review as a scene in the lab's own pop-up box, and runs the grants
 * office where funding is spent on the campus.
 *
 * Others can read it through Splice.grantsUI: open(), owns(id), bonuses(), funds().
 * 'splice:grants' fires on document whenever the record changes, with
 * {funds, owned, review} (review only when a term was just marked).
 *
 * The rules are in js/grants.js. Loaded after app.js, shop-ui.js, lab.js and rooms-ui.js.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;
  const Splice = (root.Splice = root.Splice || {});
  const grants = Splice.grants;
  if (!grants) return;

  function mod(name) { return Splice[name] || null; }

  function el(tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  /* ------------------------------------------------------------- record */

  let record = load();

  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(grants.STORAGE_KEY);
      return grants.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      return grants.sanitise(null);
    }
  }

  function save() {
    try {
      if (root.localStorage) root.localStorage.setItem(grants.STORAGE_KEY, grants.serialise(record));
    } catch (e) { /* a full or blocked store loses this term's tally, nothing worse */ }
  }

  function changed(review) {
    save();
    doc.dispatchEvent(new CustomEvent('splice:grants', {
      detail: { funds: record.funds, owned: Object.assign({}, record.owned), review: review || null },
    }));
    if (dialog() && dialog().open) render();
  }

  /* Campaign levels passed: every level holding at least one star, sandbox aside. */
  function passed() {
    const app = mod('app');
    if (!app || typeof app.stars !== 'function') return 0;
    const stars = app.stars();
    let n = 0;
    for (const id of Object.keys(stars)) if (Number(id) > 0 && stars[id] > 0) n += 1;
    return n;
  }

  function tally(what, n) {
    if (!n) return;
    record = grants.tallyUp(record, what, n);
    save();
  }

  /* ------------------------------------------------------------ listening */

  doc.addEventListener('splice:result', function (event) {
    const d = event.detail || {};
    if (d.sandbox || d.custom) return;
    tally('stars', d.starsGained || 0);
    tally('badges', (d.badges || []).length);
    if (!d.passed) return;
    const out = grants.close(record, passed());
    record = out.record;
    if (out.review) {
      changed(out.review);
      playReview(out.term, out.review);
    } else {
      save();
    }
  });

  doc.addEventListener('splice:award', function (event) {
    tally('badges', ((event.detail || {}).earned || []).length);
  });

  doc.addEventListener('splice:creature', function (event) {
    if ((event.detail || {}).isNew) tally('creatures', 1);
  });

  doc.addEventListener('splice:coins', function (event) {
    const d = event.detail || {};
    if (d.delta > 0 && typeof d.reason === 'string' && d.reason.indexOf('contract') === 0) tally('contracts', 1);
  });

  /* ------------------------------------------------------------ the scene */

  function marksTable(review) {
    const table = el('table', 'grants-marks');
    const body = el('tbody');
    for (const line of review.lines) {
      const tr = el('tr');
      tr.appendChild(el('th', null, line.label));
      tr.appendChild(el('td', 'grants-got', Math.min(line.got, line.cap) + ' / ' + line.cap));
      tr.appendChild(el('td', 'grants-pts', line.marks + ' of ' + line.weight));
      body.appendChild(tr);
    }
    table.appendChild(body);
    return table;
  }

  function lines(texts) {
    const box = el('div', 'scene-lines');
    for (const t of texts) box.appendChild(el('p', 'scene-line', t));
    return box;
  }

  function playReview(term, review) {
    const lab = mod('lab');
    if (!lab || typeof lab.show !== 'function') return;
    const name = grants.termName(term);
    const kicker = 'Grant season';
    const beats = [
      function () {
        lab.show({
          kind: 'scene',
          kicker: kicker,
          title: name,
          body: [lines([
            'The term is over, and the review panel files into the seminar room.',
            'Professor Ode, someone from the funding council with a clipboard, and a man from estates who has brought his own biscuits.',
          ])],
          actions: [{ label: 'Go on', primary: true, run: next }],
        });
      },
      function () {
        lab.show({
          kind: 'scene',
          kicker: kicker,
          title: 'The panel’s marks',
          body: [marksTable(review), lines(review.lines.map(function (l) { return l.remark; }))],
          actions: [{ label: 'Go on', primary: true, run: next }],
        });
      },
      function () {
        const audio = mod('audio');
        if (audio && typeof audio.cue === 'function' && !audio.cue('chapter')) audio.play('success');
        const stamp = el('p', 'grants-stamp grants-' + review.grade.id, review.grade.stamp);
        lab.show({
          kind: 'scene',
          kicker: kicker,
          title: review.grade.name + ', ' + review.score + ' out of 100',
          body: [stamp, lines([
            'The council awards the lab ' + grants.pretty(review.funding) + '.',
            'There is ' + grants.pretty(record.funds) + ' in the grant account. Estates would like to know what you want built.',
          ])],
          actions: [
            { label: 'To the grants office', primary: true, run: function () { open(); } },
            { label: 'Later' },
          ],
        });
      },
    ];
    let i = 0;
    function next() { i += 1; if (beats[i]) beats[i](); }
    beats[0]();
  }

  /* ------------------------------------------------------- the grants office */

  function dialog() { return doc.getElementById('grants-dialog'); }

  function render() {
    const body = doc.getElementById('grants-body');
    if (!body) return;
    body.textContent = '';
    const head = el('p', 'grants-funds', 'In the grant account: ' + grants.pretty(record.funds));
    body.appendChild(head);
    const toGo = grants.TERM_LENGTH - (passed() % grants.TERM_LENGTH);
    body.appendChild(el('p', 'grants-next',
      grants.termName(record.reviewed) + ' is under way. The panel sits after ' + toGo +
      (toGo === 1 ? ' more level' : ' more levels') + ' passed.'));

    const list = el('ul', 'grants-list');
    for (const piece of grants.CAMPUS) {
      const have = grants.owns(record, piece.id);
      const li = el('li', 'grants-piece' + (have ? ' is-built' : ''));
      li.appendChild(el('h3', 'grants-name', piece.name));
      li.appendChild(el('p', 'grants-blurb', piece.blurb));
      if (have) {
        li.appendChild(el('p', 'grants-built', 'Built'));
      } else {
        const b = el('button', 'btn', 'Build for ' + grants.pretty(piece.cost));
        b.type = 'button';
        b.disabled = record.funds < piece.cost;
        b.addEventListener('click', function () {
          const out = grants.build(record, piece.id);
          if (!out.ok) return;
          record = out.record;
          const audio = mod('audio');
          if (audio && typeof audio.play === 'function') audio.play('success');
          changed(null);
        });
        li.appendChild(b);
      }
      list.appendChild(li);
    }
    body.appendChild(list);

    if (record.history.length) {
      const past = el('ul', 'grants-history');
      for (const h of record.history.slice(-6).reverse()) {
        const g = grants.GRADES.find(function (x) { return x.id === h.grade; });
        past.appendChild(el('li', null, grants.termName(h.term) + ': ' + g.name + ' (' + h.score + '), ' + grants.pretty(h.funding)));
      }
      body.appendChild(el('h3', 'grants-name', 'Past reviews'));
      body.appendChild(past);
    }
  }

  function open() {
    const d = dialog();
    if (!d || typeof d.showModal !== 'function') return;
    render();
    if (!d.open) d.showModal();
  }

  function init() {
    record = grants.begin(record, passed());
    save();
    const d = dialog();
    if (d) {
      for (const close of d.querySelectorAll('[data-close]')) close.addEventListener('click', function () { d.close(); });
      d.addEventListener('click', function (event) { if (event.target === d) d.close(); });
    }
    for (const b of doc.querySelectorAll('[data-open-grants]')) b.addEventListener('click', open);
    /* The shop may have drawn its stall before the campus was read. */
    doc.dispatchEvent(new CustomEvent('splice:grants', {
      detail: { funds: record.funds, owned: Object.assign({}, record.owned), review: null },
    }));
  }

  Splice.grantsUI = {
    open: open,
    owns: function (id) { return grants.owns(record, id); },
    bonuses: function () { return grants.bonuses(record); },
    funds: function () { return record.funds; },
    /* For tests and the console: what the panel would say if it sat now. */
    preview: function () { return grants.review(record.tally); },
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
