/*
 * Splice: grant season, on screen.
 *
 * Keeps the tally for the term in progress (stars from runs, achievements, contracts
 * from the coins they pay, new creatures), closes a term when enough levels have been
 * passed, plays the review as a scene in the lab's own pop-up box, and runs the grants
 * office (a word with the bursar in the ivory tower) and the roped-off plots where funding is spent.
 *
 * Others can read it through Splice.grantsUI: open(), offer(id), owns(id), bonuses(), funds().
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
        /* When the storyline has its own scene for this term, the panel has already walked in. */
        const arc = mod('arc');
        if (arc && arc.BEATS.some(function (b) { return b.at.kind === 'term' && b.at.key === term + 1; })) { next(); return; }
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
            'There is ' + grants.pretty(record.funds) + ' in the grant account. Roped-off plots on campus show what it could build.',
          ])],
          actions: [
            { label: 'To the grants office', primary: true, run: function () { officer(); } },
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

  /*
   * No list: each thing a grant builds has a roped-off plot where it will stand, and
   * pressing E there offers it (offer). The bursar at her desk in the ivory tower says
   * what is in the account and when the panel sits, and funds the one grant with no
   * plot of its own, the library subscription.
   */
  function fund(id) {
    const out = grants.build(record, id);
    if (!out.ok) return;
    record = out.record;
    const audio = mod('audio');
    if (audio && typeof audio.play === 'function') audio.play('success');
    changed(null);
  }

  function offer(id) {
    const lab = mod('lab');
    const piece = grants.campusById(id);
    if (!lab || typeof lab.show !== 'function' || !piece || grants.owns(record, id)) return;
    const can = record.funds >= piece.cost;
    lab.show({
      kind: 'scene',
      kicker: 'A grant',
      title: piece.name,
      body: [lines([piece.blurb, can
        ? 'It costs ' + grants.pretty(piece.cost) + '.'
        : grants.pretty(piece.cost - record.funds) + ' more needed.'])],
      actions: can
        ? [{ label: 'Fund it', primary: true, run: function () { fund(id); } }, { label: 'Not now' }]
        : [{ label: 'Not yet', primary: true }],
    });
  }

  function officer() {
    const lab = mod('lab');
    if (!lab || typeof lab.show !== 'function') return;
    const toGo = grants.TERM_LENGTH - (passed() % grants.TERM_LENGTH);
    const actions = [{ label: 'Thanks', primary: true }];
    if (!grants.owns(record, 'library')) {
      actions.unshift({ label: 'Fund the library', run: function () { offer('library'); } });
    }
    lab.show({
      kind: 'scene',
      kicker: 'The grants office',
      title: grants.pretty(record.funds) + ' in the account',
      body: [lines(['The panel sits after ' + toGo + (toGo === 1 ? ' more level.' : ' more levels.')])],
      actions: actions,
    });
  }

  function init() {
    record = grants.begin(record, passed());
    save();
    /* The shop may have drawn its stall before the campus was read. */
    doc.dispatchEvent(new CustomEvent('splice:grants', {
      detail: { funds: record.funds, owned: Object.assign({}, record.owned), review: null },
    }));
  }

  Splice.grantsUI = {
    open: officer,
    offer: offer,
    owns: function (id) { return grants.owns(record, id); },
    bonuses: function () { return grants.bonuses(record); },
    funds: function () { return record.funds; },
    /* For tests and the console: what the panel would say if it sat now. */
    preview: function () { return grants.review(record.tally); },
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
