/*
 * Splice: the bus stop at the front gate. Field trips off campus (js/trips.js says
 * where the bus goes and what each place wants).
 *
 * The stop opens one board: the day's puzzle from town, and the places the bus will
 * take you. Take a trip and you get the ride, the person who lives with the problem,
 * and then the bench, with their problem on it as a custom level. Solve it and the
 * place sends a postcard and something for the shelf.
 *
 * Browser only. It reaches app.js through the hook seam, as the problem board does.
 */
(function (root) {
  'use strict';
  const doc = root.document;
  if (!doc) return;
  const S = (root.Splice = root.Splice || {});
  const trips = S.trips;
  const app = S.app;
  if (!trips || !app) return;

  const KEY = 'splice.trips.v1';
  let record = trips.sanitise(null);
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
    try { record = trips.sanitise(JSON.parse(root.localStorage.getItem(KEY))); }
    catch (e) { record = trips.sanitise(null); }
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
    const d = el('dialog', 'prop-dialog panel trips');
    d.id = 'trips-dialog';
    d.setAttribute('aria-labelledby', 'trips-h');
    const head = el('header', 'prop-dialog-head');
    const h = el('h2', null, 'The bus stop');
    h.id = 'trips-h';
    head.appendChild(h);
    head.appendChild(btn('Close', 'btn btn-quiet', function () { d.close(); }));
    d.appendChild(head);
    ui.line = el('p', 'hint-line', '');
    d.appendChild(ui.line);
    ui.list = el('ul', 'trip-list');
    d.appendChild(ui.list);
    ui.foot = el('p', 'trip-foot', '');
    d.appendChild(ui.foot);
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    doc.body.appendChild(d);
    ui.dialog = d;
  }

  function row(trip, done) {
    const item = el('li', 'trip-row' + (done ? ' is-done' : ''));
    const name = el('p', 'trip-name', trip.place);
    if (done) name.appendChild(el('span', 'trip-stamp', ' postcard'));
    item.appendChild(name);
    item.appendChild(el('p', 'hint-line', trip.brief));
    item.appendChild(btn(done ? 'Go again' : 'Take the bus', done ? 'btn' : 'btn btn-run', function () {
      ui.dialog.close();
      travel(trip);
    }));
    if (done) item.appendChild(btn('Read the postcard', 'btn', function () { postcard(trip); }));
    item.appendChild(el('p', 'trip-who', trip.person.name + ', ' + trip.person.role));
    return item;
  }

  function open(hooks) {
    if (!ui.dialog) build();
    load();
    const open_ = trips.openTrips(passed());
    const next = trips.nextTrip(passed());
    ui.line.textContent = open_.length ? 'The bus leaves on the hour.' : 'No bus yet. Pass a few levels.';
    ui.list.replaceChildren();
    if (hooks && hooks.daily) {
      const item = el('li', 'trip-row trip-daily');
      item.appendChild(el('p', 'trip-name', 'The puzzle from town'));
      item.appendChild(btn('Have a go', 'btn', function () { ui.dialog.close(); hooks.daily(); }));
      ui.list.appendChild(item);
    }
    for (const trip of open_) ui.list.appendChild(row(trip, !!record.done[trip.id]));
    /*
     * Pathology asks you back. The ward is its own board (js/clinic-ui.js) and only
     * appears once Dr Brodie has had you out to the hospital once.
     */
    if (record.done.hospital && S.clinicUI) {
      const ward = el('li', 'trip-row trip-ward');
      ward.appendChild(el('p', 'trip-name', 'The county hospital, again'));
      ward.appendChild(el('p', 'hint-line', 'Dr Brodie has cases she cannot solve.'));
      ward.appendChild(btn('Go to the ward', 'btn btn-run', function () {
        ui.dialog.close();
        S.clinicUI.open();
      }));
      ui.list.appendChild(ward);
    }
    const have = trips.doneCount(record);
    const parts = [have + ' of ' + trips.TRIPS.length + ' postcards'];
    if (next) parts.push('next stop at ' + next.after + ' levels');
    ui.foot.textContent = parts.join(' · ');
    if (!ui.dialog.open) ui.dialog.showModal();
    sound('press');
  }

  /* --------------------------------------------------------------- the ride */

  /* The journey, then the person, then the bench. Abstract art only (docs/rules.md). */
  function travel(trip) {
    const lab = S.lab;
    if (!lab || !lab.show) { begin(trip); return; }
    const ride = el('div', 'trip-ride');
    ride.appendChild(el('div', 'trip-road'));
    lab.show({
      kind: 'scene',
      kicker: 'Field trip',
      title: trip.place,
      body: [ride, el('p', 'notice-line', trip.travel)],
      actions: [{ label: 'Get off the bus', primary: true, run: function () { meet(trip); } }],
    });
    sound('press');
  }

  function meet(trip) {
    const lab = S.lab;
    if (!lab || !lab.show) { begin(trip); return; }
    const said = el('p', 'notice-line world-said', trip.greeting);
    lab.show({
      kind: 'info',
      kicker: trip.person.role,
      title: trip.person.name,
      body: [said, el('p', 'notice-line', trip.brief)],
      actions: [
        { label: 'Take the job', primary: true, run: function () { begin(trip); } },
        { label: 'Not today' },
      ],
    });
  }

  function begin(trip) {
    if (S.worldView && S.worldView.leave) S.worldView.leave();
    if (S.actions) S.actions.run('to-bench');
    app.enterCustom(trips.levelFor(trip));
  }

  function postcard(trip) {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    /* One box at a time: the board steps out of the way first. */
    if (ui.dialog && ui.dialog.open) ui.dialog.close();
    const card = el('div', 'trip-card');
    card.appendChild(el('p', 'trip-card-text', trip.postcard));
    card.appendChild(el('p', 'trip-card-from', trip.place));
    lab.show({
      kind: 'info',
      kicker: 'Postcard',
      title: trip.place,
      body: [card, el('p', 'notice-line', 'On the shelf: ' + trip.souvenir.name.toLowerCase() + '.')],
      actions: [{ label: 'Pin it up', primary: true }],
    });
  }

  /* ----------------------------------------------------------------- the run */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.trip) return null;
    const trip = trips.tripById(level.trip);
    if (!trip) return null;

    const met = level.objectives.filter(function (o) { return o.check(payload.ctx); });
    if (met.length !== level.objectives.length) return null;

    const first = !record.done[trip.id];
    if (first) {
      record.done[trip.id] = { blocks: payload.construct.length };
      save();
      app.note('trips-done', trips.doneCount(record));
      doc.dispatchEvent(new globalThis.CustomEvent('splice:postcard', { detail: { trip: trip.id, place: trip.place } }));
    }
    const lines = [{
      kind: 'good', mark: '✓', lead: true,
      text: first ? trip.person.name.split(' ').pop() + ' can use that.' : 'Still works out there.',
    }];
    if (first) {
      lines.push({ kind: 'good', mark: '✉', text: 'A postcard from ' + trip.place.replace(/^The /, 'the ') + '.' });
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
    const paid = wallet.earn(coins.PAY.daily, 'field trip');
    if (!paid) return null;
    return { kind: 'good', mark: '◈', text: 'They pay your fare. ' + paid + ' coins.' };
  }

  /* ------------------------------------------------------------------ wiring */

  load();
  app.on('run', onRun);
  S.tripsUI = {
    open: open, onRun: onRun, postcard: postcard,
    recordOf: function () { return record; },
  };
})(globalThis);
