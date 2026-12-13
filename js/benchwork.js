/*
 * Splice: bench work, the one job each promotion room lets you do.
 *
 * A room you earn should change what you can do, not only how many jars fit on a
 * shelf. Each rank room holds one small piece of real lab work, done with your hands
 * in a few seconds:
 *
 *   own bench      pick a colony    after a transformation the colonies vary; find the best
 *   cold room      heat shock       42 degrees for about 45 seconds lets the plasmid in
 *   teaching room  marking          a student's circuit has one piece out of place
 *   culture room   dilute and plate only a plate with 30 to 300 colonies can be counted
 *   corner office  peer review      accept a figure only with repeats, a control and a clear gap
 *
 * Every job is a fresh puzzle each try, made from a seed so tests can pin one down,
 * and pays coins the first time it is done well on each in-game day (docs/economy.md).
 *
 * Plain data and pure functions. No DOM, no storage.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.benchwork = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.benchwork.v1';
  /* Coins for the first good result of the day, per job. Small: a daily, not a level. */
  const REWARD = 12;

  /* One job per room. `room` is the rank room's id in js/ranks.js and js/world.js. */
  const JOBS = Object.freeze([
    Object.freeze({ id: 'plate', room: 'own-bench', name: 'Pick a colony',
      ask: 'Pick the brightest colony to grow on.' }),
    Object.freeze({ id: 'shock', room: 'cold-room', name: 'Heat shock',
      ask: 'Hold the tube in. Let go near 45 seconds.' }),
    Object.freeze({ id: 'mark', room: 'teaching-room', name: 'Marking',
      ask: 'One piece is in the wrong place. Tap it.' }),
    Object.freeze({ id: 'dilute', room: 'culture-room', name: 'Dilute and plate',
      ask: 'Plate the tube that gives 30 to 300 colonies.' }),
    Object.freeze({ id: 'review', room: 'corner-office', name: 'Peer review',
      ask: 'Accept or reject: the inducer switches the glow on.' }),
  ]);
  const BY_ID = Object.freeze(JOBS.reduce(function (out, job) { out[job.id] = job; return out; }, {}));
  const BY_ROOM = Object.freeze(JOBS.reduce(function (out, job) { out[job.room] = job; return out; }, {}));

  /* A small seeded generator (mulberry32), so a seed always makes the same puzzle. */
  function rng(seed) {
    let a = (Math.floor(Number(seed)) || 0) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function seedFor(jobId, day, tries) {
    const i = JOBS.findIndex(function (j) { return j.id === jobId; });
    return (whole(day, 1, 99999) * 7919 + whole(tries, 0, 99999) * 131 + (i + 1) * 17) >>> 0;
  }
  function whole(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }
  function round(n, places) {
    const f = Math.pow(10, places);
    return Math.round(n * f) / f;
  }

  /* ------------------------------------------------------- pick a colony */

  /*
   * A plate after a transformation: some colonies took the plasmid and glow, by
   * different amounts (where it landed, how many copies), and the small dark ones are
   * satellites, cells living off the antibiotic their neighbours broke down. Positions
   * are in a unit circle; the brightest is unique by a clear margin.
   */
  function plate(seed, opts) {
    const r = rng(seed);
    const glowing = (opts && opts.glowing) || 5;
    const dark = (opts && opts.dark !== undefined) ? opts.dark : 6;
    const out = [];
    function place(size) {
      for (let tries = 0; tries < 200; tries++) {
        const ang = r() * Math.PI * 2, rad = Math.sqrt(r()) * (0.86 - size);
        const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad;
        if (out.every(function (c) { return Math.hypot(c.x - x, c.y - y) > c.size + size + 0.04; })) {
          return { x: round(x, 3), y: round(y, 3) };
        }
      }
      return null;
    }
    const levels = [];
    for (let i = 0; i < glowing; i++) levels.push(i === 0 ? 1 : round(0.3 + r() * 0.55, 2));
    for (let i = 0; i < levels.length; i++) {
      const size = round(0.06 + r() * 0.04, 3);
      const at = place(size);
      if (at) out.push({ x: at.x, y: at.y, size: size, glow: levels[i] });
    }
    for (let i = 0; i < dark; i++) {
      const size = round(0.025 + r() * 0.02, 3);
      const at = place(size);
      if (at) out.push({ x: at.x, y: at.y, size: size, glow: 0 });
    }
    /* Shuffle so the brightest is not always drawn first. */
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return { colonies: out };
  }
  function pickColony(p, index) {
    const c = p && p.colonies && p.colonies[index];
    if (!c) return { ok: false, grade: 'miss', line: 'Pick a colony on the plate.' };
    const best = Math.max.apply(null, p.colonies.map(function (k) { return k.glow; }));
    if (c.glow === 0) return { ok: false, grade: 'dark', line: 'A satellite. It never took the plasmid.' };
    if (c.glow >= best) return { ok: true, grade: 'best', line: 'The brightest clone. Streak it out and keep it.' };
    return { ok: false, grade: 'dim', line: 'It glows, but a brighter one is on the plate.' };
  }

  /* --------------------------------------------------------- heat shock */

  /*
   * Chemically competent cells take up a plasmid when shocked at 42 degrees: about 45
   * seconds is the usual protocol. Too short and few take it up; too long and the
   * cells die. Returns how many colonies the plate grows, and a grade.
   */
  const SHOCK_BEST = 45;
  function heatShock(seconds) {
    const s = Math.max(0, Number(seconds) || 0);
    const off = s - SHOCK_BEST;
    /* Cooking is worse than being timid: the long side falls off faster. */
    const width = off > 0 ? 14 : 20;
    const colonies = Math.round(150 * Math.exp(-(off * off) / (2 * width * width)));
    const miss = Math.abs(off);
    if (miss <= 5) return { ok: true, grade: 'perfect', colonies: colonies, line: 'A plate full of colonies. Textbook.' };
    if (miss <= 15) return { ok: true, grade: 'fair', colonies: colonies, line: off < 0 ? 'Some took it. A little longer next time.' : 'Some survived. A little shorter next time.' };
    if (off < 0) return { ok: false, grade: 'short', colonies: colonies, line: 'Too short. The plasmid barely got in.' };
    return { ok: false, grade: 'long', colonies: colonies, line: 'Too long. The cells cooked.' };
  }

  /* ----------------------------------------------------------- marking */

  /*
   * A student's construct, one piece out of place. A working one reads promoter, then
   * (RBS, gene) one or more times, then a terminator. `fixes` holds every piece that,
   * moved somewhere else, makes it work, since swapping two neighbours has two answers.
   */
  const LETTER = { promoter: 'P', rbs: 'R', gene: 'G', terminator: 'T' };
  function works(pieces) {
    return /^P(RG)+T$/.test(pieces.map(function (p) { return LETTER[p]; }).join(''));
  }
  function moved(pieces, from, to) {
    const out = pieces.slice();
    const item = out.splice(from, 1)[0];
    out.splice(to, 0, item);
    return out;
  }
  function fixesOf(pieces) {
    const out = [];
    for (let i = 0; i < pieces.length; i++) {
      for (let j = 0; j < pieces.length; j++) {
        if (j !== i && works(moved(pieces, i, j))) { out.push(i); break; }
      }
    }
    return out;
  }
  function student(seed) {
    const r = rng(seed);
    const genes = r() < 0.4 ? 2 : 1;
    const right = ['promoter'];
    for (let g = 0; g < genes; g++) right.push('rbs', 'gene');
    right.push('terminator');
    for (let tries = 0; tries < 50; tries++) {
      const from = Math.floor(r() * right.length);
      const to = Math.floor(r() * right.length);
      const pieces = moved(right, from, to);
      if (works(pieces)) continue;
      return { pieces: pieces, fixes: fixesOf(pieces) };
    }
    return { pieces: ['rbs', 'promoter', 'gene', 'terminator'], fixes: fixesOf(['rbs', 'promoter', 'gene', 'terminator']) };
  }
  const MARK_WHY = Object.freeze({
    promoter: 'The promoter starts the reading. It goes first.',
    rbs: 'The RBS sits just before its gene.',
    gene: 'Each gene follows its own RBS.',
    terminator: 'The terminator stops the reading. It goes last.',
  });
  function mark(s, index) {
    const piece = s && s.pieces && s.pieces[index];
    if (!piece) return { ok: false, line: 'Tap a piece of the circuit.' };
    if (s.fixes.indexOf(index) >= 0) return { ok: true, line: 'Right. ' + MARK_WHY[piece] };
    return { ok: false, line: 'That one is fine where it is.' };
  }

  /* -------------------------------------------------- dilute and plate */

  /*
   * An overnight culture at a cell density read from its OD (OD 1 is about 8 x 10^8
   * cells per ml in E. coli). Ten-fold dilutions down a row of tubes; 0.1 ml of the
   * chosen tube goes on a plate. Only 30 to 300 colonies can be counted honestly.
   */
  const CELLS_PER_OD = 8e8;
  const PLATED_ML = 0.1;
  const TUBES = 8;
  function culture(seed) {
    const r = rng(seed);
    const od = round(0.2 + r() * 2.2, 1);
    return { od: od, perMl: od * CELLS_PER_OD, tubes: TUBES };
  }
  function platedFrom(c, tube) {
    const k = whole(tube, 1, TUBES);
    const count = Math.round(c.perMl * Math.pow(10, -k) * PLATED_ML);
    if (count > 300) return { ok: false, grade: 'lawn', count: count, line: 'A lawn. Far too many to count.' };
    if (count < 30) return { ok: false, grade: 'sparse', count: count, line: count + ' colonies. Too few to trust.' };
    return { ok: true, grade: 'countable', count: count, line: count + ' colonies. Countable, so the count is real.' };
  }
  /* The tubes that would have worked, for tests and for the answer shown after. */
  function goodTubes(c) {
    const out = [];
    for (let k = 1; k <= TUBES; k++) if (platedFrom(c, k).ok) out.push(k);
    return out;
  }

  /* ------------------------------------------------------- peer review */

  /*
   * A figure from a paper: the reporter's glow without and with the inducer, as bars
   * with error bars and a dot per repeat. A sound figure has both bars, three repeats
   * and a gap wider than the error bars. Each flawed one breaks exactly one of those.
   */
  const FLAWS = Object.freeze(['no-control', 'one-repeat', 'overlap']);
  const REVIEW_WHY = Object.freeze({
    'sound': 'Control, three repeats, a clear gap. A fair claim.',
    'no-control': 'No bar without the inducer. Bright compared with what?',
    'one-repeat': 'One dot each. It could be luck. Repeat it.',
    'overlap': 'The error bars overlap. That gap could be noise.',
  });
  function paper(seed) {
    const r = rng(seed);
    const flaw = r() < 0.4 ? null : FLAWS[Math.floor(r() * FLAWS.length)];
    const off = round(80 + r() * 120, 0);
    const on = flaw === 'overlap' ? round(off * (1.15 + r() * 0.2), 0) : round(off * (2.5 + r() * 2), 0);
    const spread = flaw === 'overlap' ? round(off * 0.35, 0) : round(off * 0.12, 0);
    const n = flaw === 'one-repeat' ? 1 : 3;
    function dots(mean) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(n === 1 ? mean : round(mean + (r() - 0.5) * spread * 1.6, 0));
      return out;
    }
    const bars = [];
    if (flaw !== 'no-control') bars.push({ label: 'without', mean: off, err: n === 1 ? 0 : spread, dots: dots(off) });
    bars.push({ label: 'with', mean: on, err: n === 1 ? 0 : spread, dots: dots(on) });
    return { claim: 'The inducer switches the glow on.', bars: bars, flaw: flaw };
  }
  function review(p, accept) {
    const sound = !p.flaw;
    const ok = sound === !!accept;
    return { ok: ok, line: (ok ? 'Right. ' : 'Not quite. ') + REVIEW_WHY[p.flaw || 'sound'] };
  }

  /* ------------------------------------------------------- the record */

  /* Any stored value in, a sound record out: which day each job last paid, and tries today. */
  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const paid = {}, tries = {};
    for (const job of JOBS) {
      paid[job.id] = whole(d.paid && d.paid[job.id], 0, 99999);
      tries[job.id] = whole(d.tries && d.tries[job.id], 0, 99999);
    }
    return { paid: paid, tries: tries, done: whole(d.done, 0, 999999) };
  }
  function paidToday(record, jobId, day) {
    return sanitise(record).paid[jobId] === whole(day, 1, 99999);
  }
  /*
   * After an attempt: count the try, and if it went well and the job has not paid
   * today, pay. Returns the new record and the coins earned (0 or REWARD).
   */
  function settle(record, jobId, day, ok) {
    const rec = sanitise(record);
    if (!BY_ID[jobId]) return { record: rec, coins: 0 };
    const d = whole(day, 1, 99999);
    rec.tries[jobId] += 1;
    if (!ok) return { record: rec, coins: 0 };
    rec.done += 1;
    if (rec.paid[jobId] === d) return { record: rec, coins: 0 };
    rec.paid[jobId] = d;
    return { record: rec, coins: REWARD };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    REWARD: REWARD,
    JOBS: JOBS,
    job: function (id) { return BY_ID[id] || null; },
    forRoom: function (roomId) { return BY_ROOM[roomId] || null; },
    rng: rng,
    seedFor: seedFor,
    plate: plate,
    pickColony: pickColony,
    SHOCK_BEST: SHOCK_BEST,
    heatShock: heatShock,
    works: works,
    student: student,
    mark: mark,
    culture: culture,
    platedFrom: platedFrom,
    goodTubes: goodTubes,
    paper: paper,
    review: review,
    sanitise: sanitise,
    paidToday: paidToday,
    settle: settle,
  };
});
