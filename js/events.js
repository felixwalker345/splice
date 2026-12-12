/*
 * Splice: events through the year. Plain data and pure functions, no DOM; depends on
 * js/daily.js for its puzzles.
 *
 * The in-game calendar (js/days.js counts the days) runs in years of YEAR days. Three
 * events come round each year, each on for a few days: the science fair, the
 * conference and the lab open day. While one is on, a stand goes up on the campus
 * with three puzzles of its own. They are made the way the daily puzzle is made
 * (backwards from a hidden answer, so each has one), from a date nobody plays as a
 * daily, and each event picks the kinds of puzzle that suit it. Solving a puzzle pays;
 * solving all three that year wins the event's prize.
 *
 * Store: splice.events.v1 = { v: 1, solved: { 'fair:1:0': true }, won: { 'fair:1': true } }.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const daily = isNode ? require('./daily.js') : globalThis.Splice.daily;
  const api = factory(daily);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.events = api;
  }
})(function (daily) {
  'use strict';

  const KEY = 'splice.events.v1';
  const YEAR = 30;            // in-game days to a year
  const PUZZLES = 3;          // puzzles at each event
  const PAY = 30;             // coins for each puzzle, the first time that year

  /*
   * The events. `start` is the day of the year it opens, `days` how long it stays.
   * `kinds` are the daily puzzle kinds it sets (js/daily.js KINDS). `base` is the far
   * date its puzzles are cut from, so they never repeat a real day's daily.
   */
  const EVENTS = Object.freeze([
    Object.freeze({
      id: 'fair', name: 'The science fair', start: 8, days: 3, kinds: Object.freeze(['band', 'pair']),
      base: '2040-03-01', prize: Object.freeze({ coins: 120, xp: 60, title: 'A rosette, first in show' }),
      blurb: 'Trestle tables in the quad and a judge with a clipboard. Make something that shows up from the back of the crowd.',
      win: 'The judge pins a rosette to your coat and asks how you did it. You tell her most of it.',
    }),
    Object.freeze({
      id: 'conference', name: 'The conference', start: 18, days: 3, kinds: Object.freeze(['switch', 'pair']),
      base: '2041-06-01', prize: Object.freeze({ coins: 150, xp: 80, title: 'A lanyard, and a talk that went well' }),
      blurb: 'Visiting labs, a poster session and coffee in urns. The questions at the end are about switches.',
      win: 'Nobody asks a question you cannot answer. Somebody from another lab takes a photo of your poster.',
    }),
    Object.freeze({
      id: 'open-day', name: 'The lab open day', start: 26, days: 3, kinds: Object.freeze(['storm', 'band']),
      base: '2042-09-01', prize: Object.freeze({ coins: 180, xp: 100, title: 'The visitors book, full' }),
      blurb: 'School groups, parents and a lot of hands on the glass. Whatever you show has to keep working when something goes wrong.',
      win: 'A child asks if the cells know they are being looked at. The visitors book fills both sides.',
    }),
  ]);

  function byId(id) { return EVENTS.find(function (e) { return e.id === id; }) || null; }

  function yearOf(day) { return Math.floor((Math.max(1, day) - 1) / YEAR) + 1; }
  function dayInYear(day) { return ((Math.max(1, day) - 1) % YEAR) + 1; }

  /* The event on in-game day `day`, with its year and days left, or null. */
  function on(day) {
    const d = dayInYear(day);
    for (const e of EVENTS) {
      if (d >= e.start && d < e.start + e.days) return { event: e, year: yearOf(day), left: e.start + e.days - d };
    }
    return null;
  }

  /* The next event to open after day `day` (not counting one that is on), and in how many days. */
  function next(day) {
    const d = dayInYear(day);
    for (const e of EVENTS) if (e.start > d) return { event: e, year: yearOf(day), inDays: e.start - d };
    const first = EVENTS[0];
    return { event: first, year: yearOf(day) + 1, inDays: YEAR - d + first.start };
  }

  /* The event's puzzles for that year: walk forward from its base date to the kinds it sets. */
  function puzzlesFor(eventId, year) {
    const e = byId(eventId);
    if (!e) return [];
    const out = [];
    let shift = (year - 1) * 40;
    while (out.length < PUZZLES) {
      const p = daily.puzzleFor(daily.shiftKey(e.base, shift));
      shift += 1;
      if (e.kinds.indexOf(p.kind) >= 0) out.push(p);
    }
    return out;
  }

  function puzzleKey(eventId, year, i) { return eventId + ':' + year + ':' + i; }

  /* A puzzle as a bench level, like daily.levelFor but labelled for the event. */
  function levelFor(eventId, year, i) {
    const e = byId(eventId);
    const puzzle = puzzlesFor(eventId, year)[i];
    const base = daily.levelFor(puzzle);
    return Object.freeze(Object.assign({}, base, {
      id: 'event',
      daily: undefined,
      event: Object.freeze({ id: eventId, year: year, index: i, key: puzzleKey(eventId, year, i), puzzle: puzzle }),
      eyebrow: e.name + ', puzzle ' + (i + 1) + ' of ' + PUZZLES,
      intro: e.blurb + ' Only the parts on the bench are yours for this one.',
    }));
  }

  function empty() { return { v: 1, solved: {}, won: {} }; }
  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    const ok = function (k) { return typeof k === 'string' && byId(k.split(':')[0]) && /^[a-z-]+:\d+(:\d+)?$/.test(k); };
    for (const k of Object.keys(raw.solved || {})) if (raw.solved[k] === true && ok(k)) out.solved[k] = true;
    for (const k of Object.keys(raw.won || {})) if (raw.won[k] === true && ok(k)) out.won[k] = true;
    return out;
  }

  function solvedCount(record, eventId, year) {
    const r = sanitise(record);
    let n = 0;
    for (let i = 0; i < PUZZLES; i++) if (r.solved[puzzleKey(eventId, year, i)]) n += 1;
    return n;
  }

  /*
   * Mark a puzzle solved. Returns {record, isNew, coins, won}: coins the first time,
   * and `won` (the event) when that was the last of the three and the prize is due.
   */
  function solve(record, eventId, year, i) {
    const r = sanitise(record);
    const key = puzzleKey(eventId, year, i);
    const isNew = !r.solved[key];
    r.solved[key] = true;
    let won = null;
    const wk = eventId + ':' + year;
    if (!r.won[wk] && solvedCount(r, eventId, year) === PUZZLES) {
      r.won[wk] = true;
      won = byId(eventId);
    }
    return { record: r, isNew: isNew, coins: isNew ? PAY : 0, won: won };
  }

  return { KEY, YEAR, PUZZLES, PAY, EVENTS, byId, yearOf, dayInYear, on, next, puzzlesFor, puzzleKey, levelFor, sanitise, solvedCount, solve };
});
