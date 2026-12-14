/*
 * Splice: grant season.
 *
 * Every few levels a term ends, and the lab is reviewed. A small panel (Professor Ode,
 * someone from the funding council, and a man from estates who has brought his own
 * biscuits) reads what you did that term, marks it, and the council pays funding.
 * Funding is its own purse, kept apart from coins and experience, and it buys one
 * thing: improvements to the lab and the campus around it.
 *
 * Why its own purse: coins and XP are paced by docs/economy.md, and a third income
 * poured into either would break that curve. Funding can only buy the campus list
 * below, and the only campus pieces that touch the rest of the economy do it through
 * the small bonus kinds the shop already reads (hints, stall, vigour), capped by
 * test/economy.test.mjs. None of them adds coins or XP: the curve has no slack for
 * another income, and in-game days and cultures are next in line for it.
 *
 * A term is counted in levels, not days: TERM_LENGTH first passes of campaign levels.
 * When the game grows a calendar, termOf() is the one place to change.
 *
 * Plain data and pure functions. No DOM, no storage, no dependencies.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.grants = api;
  }
})(function () {
  'use strict';

  /* Levels passed for the first time that make a term. Two terms to a chapter. */
  const TERM_LENGTH = 3;
  const TERM_NAMES = Object.freeze(['Michaelmas', 'Lent', 'Easter']);

  /*
   * What the panel marks, out of 100. Stars carry most of it, because stars are the
   * work; the rest rewards doing a bit of everything rather than grinding one thing.
   * `cap` is the most of that thing a single term counts.
   */
  const CRITERIA = Object.freeze([
    Object.freeze({ id: 'stars', label: 'Stars taken', cap: 9, weight: 60 }),
    Object.freeze({ id: 'badges', label: 'Achievements', cap: 3, weight: 15 }),
    Object.freeze({ id: 'contracts', label: 'Contracts delivered', cap: 1, weight: 10 }),
    Object.freeze({ id: 'creatures', label: 'New creatures grown', cap: 3, weight: 15 }),
  ]);

  /* Highest first. Nobody fails a review: the panel is strict, not cruel. */
  const GRADES = Object.freeze([
    Object.freeze({ id: 'outstanding', name: 'Outstanding', at: 85, stamp: 'A*' }),
    Object.freeze({ id: 'excellent', name: 'Excellent', at: 70, stamp: 'A' }),
    Object.freeze({ id: 'strong', name: 'Strong', at: 50, stamp: 'B' }),
    Object.freeze({ id: 'promising', name: 'Promising', at: 0, stamp: 'C' }),
  ]);

  /* Funding, in thousands of pounds: a floor for turning up, and the rest by score. */
  const FUNDING_FLOOR = 10;
  const FUNDING_PER_POINT = 0.2; // so a perfect term pays 30

  /*
   * The campus. `bonus` uses the same kinds the shop's sets do, so the shop reads
   * them without knowing where they came from. Pieces with no bonus are there to be
   * looked at; the world can draw them (Splice.grantsUI.owns(id)).
   */
  const CAMPUS = Object.freeze([
    Object.freeze({
      id: 'kettle',
      name: 'A proper kettle',
      cost: 22,
      blurb: 'For the common room. Everyone goes into a glow-off a little perkier, creatures included.',
      bonus: Object.freeze({ kind: 'vigour', value: 0.03 }),
    }),
    Object.freeze({
      id: 'library',
      name: 'A library subscription',
      cost: 36,
      blurb: 'Priya reads the journals now instead of guessing, and charges less for it.',
      bonus: Object.freeze({ kind: 'hints', value: 0.15 }),
    }),
    Object.freeze({
      id: 'market',
      name: 'A market licence',
      cost: 44,
      blurb: 'The stall gets a second trestle table, and one more thing on it every day.',
      bonus: Object.freeze({ kind: 'stall', value: 1 }),
    }),
    Object.freeze({
      id: 'fountain',
      name: 'A fountain in the quad',
      cost: 51,
      blurb: 'It glows at night. Nobody on the estates team will say how.',
      bonus: null,
    }),
    Object.freeze({
      id: 'greenhouse',
      name: 'The rooftop greenhouse',
      cost: 58,
      blurb: 'Glass on the roof, tomatoes mostly, and two warm tanks where cultures grow a night faster.',
      bonus: null,
    }),
    Object.freeze({
      id: 'observatory',
      name: 'The old observatory, reopened',
      cost: 86,
      blurb: 'A little domed observatory between the hall and the lab, with the telescope working again.',
      bonus: null,
    }),
    /*
     * The last one, and the only piece of the campus the lab asked for itself: once
     * there is dye to sell, there is a reason to own the shed on the bank.
     */
    Object.freeze({
      id: 'dyeworks',
      name: 'The dye works on the bank',
      cost: 45,
      blurb: 'The old boat shed by the river, re-roofed, with vats and a drying line for the dye the lab now sells.',
      bonus: null,
    }),
    Object.freeze({
      id: 'culture-store',
      name: 'A culture store under the stairs',
      cost: 38,
      blurb: 'Shelves, a cold wall and a logbook, so a flask that has stopped growing is ' +
        'put away rather than poured down the sink.',
      bonus: null,
    }),
  ]);

  const STORAGE_KEY = 'splice.grants.v1';
  const HISTORY_LIMIT = 40;

  function clampInt(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  /* ------------------------------------------------------------- terms */

  /* Which term a player is in, from how many campaign levels they have passed. */
  function termOf(passed) {
    return Math.floor(clampInt(passed, 0, 9999) / TERM_LENGTH);
  }

  function termName(index) {
    const i = clampInt(index, 0, 9999);
    return TERM_NAMES[i % TERM_NAMES.length] + ' term, year ' + (Math.floor(i / TERM_NAMES.length) + 1);
  }

  /* An empty tally for a term in progress. */
  function freshTally() {
    return { stars: 0, badges: 0, contracts: 0, creatures: 0 };
  }

  /* Add something to the tally. Returns a new tally. */
  function count(tally, what, n) {
    const next = Object.assign(freshTally(), tally || {});
    if (Object.prototype.hasOwnProperty.call(next, what)) next[what] = clampInt(next[what] + (n === undefined ? 1 : n), 0, 9999);
    return next;
  }

  /* ------------------------------------------------------------ review */

  function gradeFor(score) {
    for (const g of GRADES) if (score >= g.at) return g;
    return GRADES[GRADES.length - 1];
  }

  function fundingFor(score) {
    return FUNDING_FLOOR + Math.round(clampInt(score, 0, 100) * FUNDING_PER_POINT);
  }

  /*
   * What the panel has to say about each line. Written as remarks rather than advice,
   * in the panel's voices, and chosen by how the line went.
   */
  const REMARKS = {
    stars: ['"The stars are thin this term," says Professor Ode, not unkindly.',
      '"A solid run of stars," says Professor Ode.',
      '"Every star on the board," says Professor Ode. "I checked twice."'],
    badges: ['The council member finds nothing new to write down, and writes that down.',
      'The council member underlines something and nods.',
      'The council member runs out of space on the form and turns it over.'],
    contracts: ['The estates man asks whether the lab does outside work at all.',
      'The estates man says a client rang to say thank you, which never happens.',
      'The estates man says a client rang to say thank you, which never happens.'],
    creatures: ['The dish on the windowsill looks the same as last term.',
      'Something new is swimming in the dish on the windowsill.',
      'The panel spends five minutes watching the dish on the windowsill.'],
  };

  /*
   * Mark a term. tally is what the player did ({stars, badges, contracts, creatures}).
   * Returns {score, grade, funding, lines:[{id,label,got,cap,marks,weight,remark}]}.
   */
  function review(tally) {
    const t = Object.assign(freshTally(), tally || {});
    const lines = [];
    let score = 0;
    for (const c of CRITERIA) {
      const got = clampInt(t[c.id], 0, 9999);
      const counted = Math.min(got, c.cap);
      const marks = Math.round((counted / c.cap) * c.weight);
      score += marks;
      const level = counted === 0 ? 0 : counted >= c.cap ? 2 : 1;
      lines.push({ id: c.id, label: c.label, got: got, cap: c.cap, marks: marks, weight: c.weight, remark: REMARKS[c.id][level] });
    }
    score = clampInt(score, 0, 100);
    return { score: score, grade: gradeFor(score), funding: fundingFor(score), lines: lines };
  }

  /* --------------------------------------------------------- the record */

  function sanitise(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const owned = {};
    for (const c of CAMPUS) if (r.owned && r.owned[c.id]) owned[c.id] = true;
    const tally = freshTally();
    for (const k of Object.keys(tally)) tally[k] = clampInt(r.tally && r.tally[k], 0, 9999);
    const history = Array.isArray(r.history) ? r.history.slice(-HISTORY_LIMIT).map(function (h) {
      return {
        term: clampInt(h && h.term, 0, 9999),
        score: clampInt(h && h.score, 0, 100),
        grade: gradeFor(clampInt(h && h.score, 0, 100)).id,
        funding: clampInt(h && h.funding, 0, 999),
      };
    }) : [];
    return {
      v: 1,
      started: !!r.started,
      reviewed: clampInt(r.reviewed, 0, 9999),
      funds: clampInt(r.funds, 0, 999999),
      awarded: clampInt(r.awarded, 0, 999999),
      owned: owned,
      tally: tally,
      history: history,
    };
  }

  function serialise(record) {
    return JSON.stringify(sanitise(record));
  }

  /*
   * First sight of a save: the terms already behind the player are counted as
   * reviewed, so an old save starts its first term now rather than being paid
   * for work done before grant season existed.
   */
  function begin(record, passed) {
    const r = sanitise(record);
    if (r.started) return r;
    r.started = true;
    r.reviewed = termOf(passed);
    return r;
  }

  /*
   * After a level is passed: if the count of passed levels has finished a term that
   * has not been reviewed, review it. Returns {record, review|null, term}. One review
   * per call, so a save that somehow skipped two terms gets them one at a time.
   */
  function close(record, passed) {
    const r = begin(record, passed);
    const due = termOf(passed);
    if (due <= r.reviewed) return { record: r, review: null, term: r.reviewed };
    const term = r.reviewed;
    const result = review(r.tally);
    r.reviewed = term + 1;
    r.funds = clampInt(r.funds + result.funding, 0, 999999);
    r.awarded = clampInt(r.awarded + result.funding, 0, 999999);
    r.tally = freshTally();
    r.history = r.history.concat([{ term: term, score: result.score, grade: result.grade.id, funding: result.funding }]).slice(-HISTORY_LIMIT);
    return { record: r, review: result, term: term };
  }

  function tallyUp(record, what, n) {
    const r = sanitise(record);
    r.tally = count(r.tally, what, n);
    return r;
  }

  /* ---------------------------------------------------------- the campus */

  function campusById(id) {
    return CAMPUS.find(function (c) { return c.id === id; }) || null;
  }

  function owns(record, id) {
    return !!(record && record.owned && record.owned[id]);
  }

  /* Spend funding on a campus piece. Refuses rather than go negative or buy twice. */
  function build(record, id) {
    const r = sanitise(record);
    const piece = campusById(id);
    if (!piece) return { record: r, ok: false, reason: 'unknown' };
    if (r.owned[id]) return { record: r, ok: false, reason: 'owned' };
    if (r.funds < piece.cost) return { record: r, ok: false, reason: 'poor', short: piece.cost - r.funds };
    r.funds -= piece.cost;
    r.owned[id] = true;
    return { record: r, ok: true, piece: piece };
  }

  /* The total of one bonus kind from what has been built. */
  function bonusFor(record, kind) {
    let total = 0;
    for (const c of CAMPUS) if (c.bonus && c.bonus.kind === kind && owns(record, c.id)) total += c.bonus.value;
    return total;
  }

  /* Every bonus kind at once, for handing to the shop. */
  function bonuses(record) {
    const out = {};
    for (const c of CAMPUS) {
      if (c.bonus && owns(record, c.id)) out[c.bonus.kind] = (out[c.bonus.kind] || 0) + c.bonus.value;
    }
    return out;
  }

  function pretty(n) {
    return '£' + clampInt(n, 0, 999999) + 'k';
  }

  return {
    TERM_LENGTH: TERM_LENGTH,
    TERM_NAMES: TERM_NAMES,
    CRITERIA: CRITERIA,
    GRADES: GRADES,
    CAMPUS: CAMPUS,
    FUNDING_FLOOR: FUNDING_FLOOR,
    FUNDING_PER_POINT: FUNDING_PER_POINT,
    STORAGE_KEY: STORAGE_KEY,
    termOf: termOf,
    termName: termName,
    freshTally: freshTally,
    count: count,
    review: review,
    gradeFor: gradeFor,
    fundingFor: fundingFor,
    sanitise: sanitise,
    serialise: serialise,
    begin: begin,
    close: close,
    tallyUp: tallyUp,
    campusById: campusById,
    owns: owns,
    build: build,
    bonusFor: bonusFor,
    bonuses: bonuses,
    pretty: pretty,
  };
});
