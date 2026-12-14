/*
 * Splice: the ward board. Dr Brodie's cases (js/clinic.js says what each one needs).
 *
 * Reached from the bus stop once pathology has had you out once: the hospital asks you
 * back, and the board lists who is waiting. Take a case and you meet the doctor, read
 * the patient's line, and then the bench, with their problem on it as a custom level.
 * Solve it and a letter comes back.
 *
 * Browser only. It reaches app.js through the hook seam, as the trips board does.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;
  const S = (root.Splice = root.Splice || {});
  const clinic = S.clinic;
  const app = S.app;
  if (!clinic || !app) return;

  const KEY = 'splice.clinic.v1';
  let record = clinic.sanitise(null);
  const ui = {};

  function el(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function btn(label, cls, run) {
    const b = el('button', cls || 'btn', label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }
  function load() {
    try { record = clinic.sanitise(JSON.parse(root.localStorage.getItem(KEY))); }
    catch (e) { record = clinic.sanitise(null); }
  }
  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(record)); } catch (e) { /* private mode */ }
  }
  function sound(name) { if (S.audio && S.audio.play) S.audio.play(name); }
  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* ------------------------------------------------------------ the board */

  function build() {
    const d = el('dialog', 'prop-dialog panel clinic');
    d.id = 'clinic-dialog';
    d.setAttribute('aria-labelledby', 'clinic-h');
    const head = el('header', 'prop-dialog-head');
    const h = el('h2', null, 'The ward');
    h.id = 'clinic-h';
    head.appendChild(h);
    head.appendChild(btn('Close', 'btn btn-quiet', function () { d.close(); }));
    d.appendChild(head);
    ui.line = el('p', 'hint-line', '');
    d.appendChild(ui.line);
    ui.list = el('ul', 'case-list');
    d.appendChild(ui.list);
    ui.foot = el('p', 'case-foot', '');
    d.appendChild(ui.foot);
    d.appendChild(el('p', 'clinic-small', clinic.DISCLAIMER));
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    doc.body.appendChild(d);
    ui.dialog = d;
  }

  function row(kase, done) {
    const item = el('li', 'case-row' + (done ? ' is-done' : ''));
    const name = el('p', 'case-name', kase.title);
    if (done) name.appendChild(el('span', 'case-stamp', ' letter'));
    item.appendChild(name);
    item.appendChild(el('p', 'case-who', kase.patient.name + ', ' + kase.patient.age + ' · ' + kase.ward));
    item.appendChild(el('p', 'hint-line', kase.brief));
    item.appendChild(btn(done ? 'Look again' : 'Take the case', done ? 'btn' : 'btn btn-run', function () {
      ui.dialog.close();
      meet(kase);
    }));
    if (done) item.appendChild(btn('Read the letter', 'btn', function () { letter(kase); }));
    return item;
  }

  function open() {
    if (!ui.dialog) build();
    load();
    const open_ = clinic.openCases(passed());
    const next = clinic.nextCase(passed());
    ui.line.textContent = open_.length
      ? 'Somebody is waiting on each of these.'
      : 'Nothing for you yet. Pass a few more levels.';
    ui.list.replaceChildren();
    for (const kase of open_) ui.list.appendChild(row(kase, !!record.done[kase.id]));
    const have = clinic.doneCount(record);
    const bits = [have + ' of ' + clinic.CASES.length + ' letters'];
    if (next) bits.push('next case at ' + next.after + ' levels');
    ui.foot.textContent = bits.join(' · ');
    if (!ui.dialog.open) ui.dialog.showModal();
    sound('press');
  }

  /* --------------------------------------------------------- the handover */

  /* The doctor, then the patient, then the bench. Abstract art only (docs/rules.md). */
  function meet(kase) {
    const lab = S.lab;
    if (!lab || !lab.show) { begin(kase); return; }
    const said = el('p', 'notice-line world-said', kase.greeting);
    lab.show({
      kind: 'info',
      kicker: kase.person.role,
      title: kase.person.name,
      body: [said, el('p', 'notice-line', kase.brief)],
      actions: [
        { label: 'Who is it for?', primary: true, run: function () { patient(kase); } },
        { label: 'Not today' },
      ],
    });
    sound('press');
  }

  function patient(kase) {
    const lab = S.lab;
    if (!lab || !lab.show) { begin(kase); return; }
    const card = el('div', 'case-card');
    card.appendChild(el('p', 'case-card-name', kase.patient.name + ', ' + kase.patient.age));
    card.appendChild(el('p', 'case-card-line', kase.patient.line));
    lab.show({
      kind: 'info',
      kicker: kase.ward,
      title: 'The patient',
      body: [card, el('p', 'notice-line', kase.care)],
      actions: [{ label: 'Go to the bench', primary: true, run: function () { begin(kase); } }],
    });
  }

  function begin(kase) {
    if (S.worldView && S.worldView.leave) S.worldView.leave();
    if (S.actions) S.actions.run('to-bench');
    app.enterCustom(clinic.levelFor(kase));
  }

  function letter(kase) {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    /* One box at a time: the board steps out of the way first. */
    if (ui.dialog && ui.dialog.open) ui.dialog.close();
    const card = el('div', 'case-letter');
    card.appendChild(el('p', 'case-letter-text', kase.letter));
    card.appendChild(el('p', 'case-letter-from', kase.patient.name));
    lab.show({
      kind: 'info',
      kicker: 'Letter',
      title: kase.ward,
      body: [card, el('p', 'clinic-small', kase.note)],
      actions: [{ label: 'Keep it', primary: true }],
    });
  }

  /* ----------------------------------------------------------------- the run */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.clinicCase) return null;
    const kase = clinic.caseById(level.clinicCase);
    if (!kase) return null;

    const met = level.objectives.filter(function (o) { return o.check(payload.ctx); });
    if (met.length !== level.objectives.length) return null;

    const first = !record.done[kase.id];
    if (first) {
      record.done[kase.id] = { blocks: payload.construct.length };
      save();
      app.note('clinic-done', clinic.doneCount(record));
    }
    const lines = [{
      kind: 'good', mark: '✓', lead: true,
      text: first ? 'Safe in every condition they asked for.' : 'Still safe in all of them.',
    }];
    if (first) {
      lines.push({ kind: 'good', mark: '✉', text: 'A letter from ' + kase.patient.name.split(' ')[0] + '.' });
      const paid = pay();
      if (paid) lines.push(paid);
      if (S.audio && S.audio.cue) S.audio.cue('unlock');
    }
    return lines;
  }

  function pay() {
    const wallet = S.wallet;
    const coins = S.coins;
    if (!wallet || !coins || typeof wallet.earn !== 'function') return null;
    const paid = wallet.earn(coins.PAY.daily, 'ward case');
    if (!paid) return null;
    return { kind: 'good', mark: '◈', text: 'The trust pays for the work. ' + paid + ' coins.' };
  }

  /* ------------------------------------------------------------------ wiring */

  load();
  app.on('run', onRun);
  S.clinicUI = {
    open: open, onRun: onRun, letter: letter,
    recordOf: function () { return record; },
  };
})(globalThis);
