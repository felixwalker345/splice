/*
 * Splice: the year's events on the page (js/events.js holds the rules).
 *
 * Reads the in-game day from js/days.js's store, puts the event's stand up on the
 * campus while one is on (js/world-view.js asks Splice.eventsUI.current()), opens the
 * stand's puzzles on the bench, marks the runs that solve them, and pays. The poster
 * in the corridor says what is on now and what comes next.
 *
 *   Splice.eventsUI.current()   -> {event, year, left} or null
 *   Splice.eventsUI.open()      the stand: this event's three puzzles
 *   Splice.eventsUI.calendar()  what is on, and what is next
 */
(function () {
  'use strict';
  const S = globalThis.Splice || {};
  const E = S.events;
  if (!E) return;
  const doc = document;

  function storage() { try { return globalThis.localStorage || null; } catch (e) { return null; } }
  function read(key) {
    try { const raw = storage() && storage().getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function day() {
    const D = S.days;
    return D ? D.sanitise(read(D.STORAGE_KEY)).day : 1;
  }
  function record() { return E.sanitise(read(E.KEY)); }
  function save(r) { try { if (storage()) storage().setItem(E.KEY, JSON.stringify(r)); } catch (e) { /* private mode */ } }

  function current() { return E.on(day()); }

  function para(text, cls) {
    const p = doc.createElement('p');
    p.className = 'notice-line' + (cls ? ' ' + cls : '');
    p.textContent = text;
    return p;
  }

  function play(now, i) {
    const app = S.app;
    if (!app || !app.enterCustom) return;
    app.enterCustom(E.levelFor(now.event.id, now.year, i));
    if (S.worldView && S.worldView.use) S.worldView.use({ use: 'bench' });
  }

  /* The stand: what the event is, and its puzzles with a tick for each solved. */
  function open() {
    const lab = S.lab;
    const now = current();
    if (!lab || !lab.show) return;
    if (!now) { calendar(); return; }
    const r = record();
    const done = E.solvedCount(r, now.event.id, now.year);
    const body = [para(now.event.blurb),
      para(done + ' of ' + E.PUZZLES + ' solved. ' + (now.left === 1 ? 'Last day today.' : now.left + ' days left.'), 'world-gift')];
    if (r.won[now.event.id + ':' + now.year]) body.push(para('Won this year: ' + now.event.prize.title + '.', 'world-gift'));
    const actions = [];
    for (let i = 0; i < E.PUZZLES; i++) {
      const solved = r.solved[E.puzzleKey(now.event.id, now.year, i)];
      actions.push({ label: 'Puzzle ' + (i + 1) + (solved ? ' ✓' : ''), primary: !solved && !actions.some(function (a) { return a.primary; }),
        run: function () { play(now, i); } });
    }
    actions.push({ label: 'Not now' });
    lab.show({ kicker: 'Year ' + now.year, title: now.event.name, body: body, actions: actions, kind: 'info' });
  }

  function calendar() {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    const d = day();
    const now = E.on(d), nx = E.next(d);
    const body = [];
    body.push(para(now ? now.event.name + ' is on, on the campus, for ' + now.left + (now.left === 1 ? ' more day.' : ' more days.')
      : 'Nothing on today. Day ' + E.dayInYear(d) + ' of ' + E.YEAR + '.'));
    body.push(para('Next: ' + nx.event.name + ', in ' + nx.inDays + (nx.inDays === 1 ? ' day.' : ' days.')));
    for (const e of E.EVENTS) body.push(para(e.name + ': days ' + e.start + ' to ' + (e.start + e.days - 1) + '. ' + e.blurb, 'world-gift'));
    lab.show({ kicker: 'The calendar', title: 'This year', body: body, kind: 'info' });
  }

  /* After a run of an event puzzle: grade it as the daily is graded, and pay. */
  function onRun(payload) {
    const level = payload && payload.level;
    if (!level || !level.event) return [];
    if (!payload.result) return [{ kind: 'warning', mark: '·', text: 'That build could not run.' }];
    const ev = level.event;
    const g = S.daily.grade(ev.puzzle, payload.ctx);
    if (g !== 'hit') {
      return [{ kind: g === 'near' ? 'warning' : 'error', mark: S.daily.SQUARES[g], text: g === 'near' ? 'Close. Every glow is near its target.' : 'Not there yet.' }];
    }
    const got = E.solve(record(), ev.id, ev.year, ev.index);
    save(got.record);
    const lines = [{ kind: 'good', mark: '✓', text: 'Solved for ' + E.byId(ev.id).name.toLowerCase() + '.' }];
    const wallet = S.wallet;
    if (got.coins && wallet && wallet.earn) {
      const paid = wallet.earn(got.coins, 'event');
      if (paid) lines.push({ kind: 'good', mark: '◈', text: paid + ' coins.' });
    }
    if (got.won) {
      const prize = got.won.prize;
      if (wallet && wallet.earn) wallet.earn(prize.coins, 'event');
      if (S.app && S.app.addXp) S.app.addXp(prize.xp, got.won.name);
      lines.push({ kind: 'good', mark: '★', text: 'All three solved: ' + prize.title + '. ' + prize.coins + ' coins and ' + prize.xp + ' XP.' });
      if (S.lab && S.lab.show) S.lab.show({ kicker: got.won.name, title: prize.title, body: [para(got.won.win)], kind: 'info' });
    }
    doc.dispatchEvent(new CustomEvent('splice:event', { detail: { id: ev.id, year: ev.year, index: ev.index, won: !!got.won } }));
    return lines;
  }

  /* A new day that opens an event says so. */
  doc.addEventListener('splice:day', function (event) {
    const d = event.detail && event.detail.day;
    if (!d || !S.lab || !S.lab.toast) return;
    const now = E.on(d);
    if (now && E.dayInYear(d) === now.event.start) S.lab.toast(now.event.name + ' opens today', 'The stand is up on the campus, by the main path.');
  });

  function init() { if (S.app && S.app.on) S.app.on('run', onRun); }
  S.eventsUI = { current: current, open: open, calendar: calendar };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
