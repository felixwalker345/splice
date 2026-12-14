/*
 * Splice: the history wing, in the library. js/museum.js says what is in the cases.
 *
 * The case opens one board: the experiments the wing has unlocked, oldest first, each
 * with the year on it. Pick one and you get the label (twelve words, as the glass has
 * it), then the letter if you want it, then your own bench with the paper's job on it.
 * Rebuild it and the citation goes up beside the case, with something for the glass.
 *
 * Browser only. It reaches app.js through the hook seam, as the bus stop does.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;
  const S = (root.Splice = root.Splice || {});
  const museum = S.museum;
  const app = S.app;
  if (!museum || !app) return;

  const KEY = 'splice.museum.v1';
  let record = museum.sanitise(null);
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
    try { record = museum.sanitise(JSON.parse(root.localStorage.getItem(KEY))); }
    catch (e) { record = museum.sanitise(null); }
  }
  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(record)); } catch (e) { /* private mode */ }
  }
  function sound(name) { if (S.audio && S.audio.play) S.audio.play(name); }
  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  /* ------------------------------------------------------------- the cases */

  function build() {
    const d = el('dialog', 'prop-dialog panel museum');
    d.id = 'museum-dialog';
    d.setAttribute('aria-labelledby', 'museum-h');
    const head = el('header', 'prop-dialog-head');
    const h = el('h2', null, 'The history wing');
    h.id = 'museum-h';
    head.appendChild(h);
    head.appendChild(btn('Close', 'btn btn-quiet', function () { d.close(); }));
    d.appendChild(head);
    ui.line = el('p', 'hint-line', '');
    d.appendChild(ui.line);
    ui.list = el('ul', 'museum-list');
    d.appendChild(ui.list);
    ui.glassHead = el('p', 'museum-glass-head', 'In the glass');
    ui.glassHead.hidden = true;
    d.appendChild(ui.glassHead);
    ui.glass = el('ul', 'museum-glass');
    d.appendChild(ui.glass);
    ui.foot = el('p', 'museum-foot', '');
    d.appendChild(ui.foot);
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    doc.body.appendChild(d);
    ui.dialog = d;
  }

  function row(exhibit, done) {
    const item = el('li', 'museum-row' + (done ? ' is-done' : ''));
    const plate = el('p', 'museum-year', String(exhibit.year));
    item.appendChild(plate);
    const name = el('p', 'museum-name', exhibit.title);
    if (done) name.appendChild(el('span', 'museum-stamp', ' rebuilt'));
    item.appendChild(name);
    item.appendChild(el('p', 'hint-line', exhibit.card));
    item.appendChild(btn(done ? 'Build it again' : 'Rebuild it', done ? 'btn' : 'btn btn-run', function () {
      ui.dialog.close();
      label(exhibit);
    }));
    item.appendChild(btn('The story', 'btn', function () {
      ui.dialog.close();
      letter(exhibit);
    }));
    item.appendChild(el('p', 'museum-who', exhibit.people + ' · ' + exhibit.where));
    return item;
  }

  function open() {
    if (!ui.dialog) build();
    load();
    const shown = museum.openExhibits(passed());
    const next = museum.nextExhibit(passed());
    ui.line.textContent = shown.length ? 'Seven experiments. All of them really happened.' : 'The wing is still locked. Pass a few levels.';
    ui.list.replaceChildren();
    for (const exhibit of shown) ui.list.appendChild(row(exhibit, !!record.done[exhibit.id]));
    ui.glass.replaceChildren();
    const inGlass = museum.relics(record);
    ui.glassHead.hidden = inGlass.length === 0;
    for (const relic of inGlass) {
      ui.glass.appendChild(el('li', 'museum-relic', relic.name + ' · ' + relic.year));
    }
    const have = museum.doneCount(record);
    const bits = [have + ' of ' + museum.EXHIBITS.length + ' rebuilt'];
    if (next) bits.push('next case at ' + next.after + ' levels');
    ui.foot.textContent = bits.join(' · ');
    if (!ui.dialog.open) ui.dialog.showModal();
    sound('press');
  }

  /* ---------------------------------------------------- label, letter, bench */

  /* What the glass says: the card, the year, and the paper underneath it. */
  function label(exhibit) {
    const lab = S.lab;
    if (!lab || !lab.show) { begin(exhibit); return; }
    const card = el('div', 'museum-card');
    card.appendChild(el('p', 'museum-card-line', exhibit.card));
    card.appendChild(el('p', 'museum-card-cite', museum.citation(exhibit)));
    const body = [card, el('p', 'notice-line', exhibit.brief)];
    if (exhibit.honest) body.push(el('p', 'museum-honest', exhibit.honest));
    lab.show({
      kind: 'info',
      kicker: exhibit.people,
      title: exhibit.title + ', ' + exhibit.year,
      body: body,
      actions: [
        { label: 'To the bench', primary: true, run: function () { begin(exhibit); } },
        { label: 'Read the letter', run: function () { letter(exhibit); } },
      ],
    });
    sound('press');
  }

  /* The long text lives here, where dialogue is allowed to be long. */
  function letter(exhibit) {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    const sheet = el('div', 'museum-letter');
    for (const para of exhibit.letter) sheet.appendChild(el('p', 'museum-letter-line', para));
    sheet.appendChild(el('p', 'museum-figure', 'Their figure: ' + exhibit.figure));
    const cite = el('p', 'museum-card-cite', museum.citation(exhibit));
    if (exhibit.paper.doi) cite.appendChild(el('span', 'museum-doi', ' doi:' + exhibit.paper.doi));
    sheet.appendChild(cite);
    if (exhibit.paper.also) sheet.appendChild(el('p', 'museum-card-cite', 'See also: ' + exhibit.paper.also));
    if (exhibit.paper.note) sheet.appendChild(el('p', 'museum-honest', exhibit.paper.note));
    lab.show({
      kind: 'info',
      kicker: exhibit.where,
      title: exhibit.title,
      body: [sheet],
      actions: [
        { label: 'To the bench', primary: true, run: function () { begin(exhibit); } },
        { label: 'Back to the cases', run: function () { open(); } },
      ],
    });
  }

  function begin(exhibit) {
    if (S.worldView && S.worldView.leave) S.worldView.leave();
    if (S.actions) S.actions.run('to-bench');
    app.enterCustom(museum.levelFor(exhibit));
  }

  /* ------------------------------------------------------------- the result */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.exhibit) return null;
    const exhibit = museum.exhibitById(level.exhibit);
    if (!exhibit) return null;

    const met = level.objectives.filter(function (o) { return o.check(payload.ctx); });
    if (met.length !== level.objectives.length) return null;

    const first = !record.done[exhibit.id];
    if (first) {
      record.done[exhibit.id] = { blocks: payload.construct.length };
      save();
      app.note('museum-done', museum.doneCount(record));
    }
    const lines = [{
      kind: 'good', mark: '✓', lead: true,
      text: first ? 'That is their result, ' + exhibit.year + '.' : 'It still does what it did.',
    }];
    if (first) {
      lines.push({ kind: 'good', mark: '✶', text: 'In the glass: ' + exhibit.relic.name + '.' });
      const paid = pay();
      if (paid) lines.push(paid);
      if (S.audio && S.audio.cue) S.audio.cue('unlock');
      plaque(exhibit);
    }
    return lines;
  }

  /*
   * What goes up on the wall once you have rebuilt it: their figure, the citation, and
   * the thing for the glass. It queues behind the level-passed box, so it is read last.
   */
  function plaque(exhibit) {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    const card = el('div', 'museum-card');
    card.appendChild(el('p', 'museum-card-line', 'Their figure: ' + exhibit.figure));
    const cite = el('p', 'museum-card-cite', museum.citation(exhibit));
    if (exhibit.paper.doi) cite.appendChild(el('span', 'museum-doi', ' doi:' + exhibit.paper.doi));
    card.appendChild(cite);
    lab.show({
      kind: 'info',
      kicker: 'The history wing',
      title: exhibit.title + ', rebuilt',
      body: [card, el('p', 'notice-line', 'In the case now: ' + exhibit.relic.name + '.')],
      actions: [{ label: 'Leave it up', primary: true }],
    });
  }

  function pay() {
    const wallet = S.wallet;
    const coins = S.coins;
    if (!wallet || !coins || typeof wallet.earn !== 'function') return null;
    const paid = wallet.earn(coins.PAY.daily, 'the history wing');
    if (!paid) return null;
    return { kind: 'good', mark: '◈', text: 'The wing pays its copyists. ' + paid + ' coins.' };
  }

  /* ------------------------------------------------------------------ wiring */

  load();
  app.on('run', onRun);
  S.museumUI = {
    open: open, onRun: onRun, label: label, letter: letter,
    recordOf: function () { return record; },
  };
})(globalThis);
