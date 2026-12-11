/*
 * Splice: challenge modes and the parts album. Plain data and small pure functions.
 * Nothing here touches the DOM or storage; js/challenge-ui.js does both.
 *
 *   attempts    which objectives one construct has met, so a clear is a clear by one
 *               design, even when a switch needs two runs to show it
 *   bests       personal bests per level: the fastest clear, and the fewest blocks
 *   album       the collectable parts, and which one drops next
 */
(function (factory) {
  'use strict';
  const parts =
    typeof module === 'object' && module.exports
      ? require('./parts.js')
      : globalThis.Splice.parts;
  const api = factory(parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.challenges = api;
  }
})(function (parts) {
  'use strict';

  /* -------------------------------------------------------------- attempts */

  /*
   * A fresh attempt at a level. met maps a construct, joined with commas, to the
   * objective ids that construct has met so far in this attempt.
   */
  function newAttempt(levelId, startedAt) {
    return { levelId: levelId, startedAt: startedAt || 0, met: Object.create(null), cleared: null };
  }

  /*
   * Record one run against an attempt. ctx is the objective context the level's checks
   * read. Returns the attempt, updated in place, and sets attempt.cleared to
   * { parts, construct } the first time one construct has met every objective.
   * Returns justCleared true on that run only.
   */
  function recordRun(attempt, level, ctx) {
    if (!attempt || !level || !ctx || !ctx.result || !ctx.construct) {
      return { attempt: attempt, justCleared: false };
    }
    const key = ctx.construct.join(',');
    const have = attempt.met[key] || (attempt.met[key] = []);
    for (const objective of level.objectives) {
      if (have.indexOf(objective.id) === -1 && objective.check(ctx)) have.push(objective.id);
    }
    const all = level.objectives.every(function (o) { return have.indexOf(o.id) !== -1; });
    if (all && !attempt.cleared) {
      attempt.cleared = { parts: ctx.construct.length, construct: ctx.construct.slice() };
      return { attempt: attempt, justCleared: true };
    }
    return { attempt: attempt, justCleared: false };
  }

  /* ----------------------------------------------------------------- bests */

  /*
   * Fold one clear into the personal bests. bests maps a level id to { ms, parts }.
   * ms is left out of a clear that was not timed. Returns a new map and which records
   * fell, so the caller can celebrate.
   */
  function recordBest(bests, levelId, clear) {
    const out = Object.assign(Object.create(null), bests || {});
    const was = out[levelId] || {};
    const now = Object.assign({}, was);
    let newTime = false;
    let newParts = false;
    if (typeof clear.ms === 'number' && clear.ms >= 0 && (typeof was.ms !== 'number' || clear.ms < was.ms)) {
      now.ms = Math.round(clear.ms);
      newTime = true;
    }
    if (typeof clear.parts === 'number' && (typeof was.parts !== 'number' || clear.parts < was.parts)) {
      now.parts = clear.parts;
      newParts = true;
    }
    out[levelId] = now;
    return {
      bests: out,
      newTime: newTime,
      newParts: newParts,
      firstTime: typeof was.ms !== 'number' && newTime,
      firstParts: typeof was.parts !== 'number' && newParts,
    };
  }

  /* A stopwatch reading, as 0:42.3 or 12:05.0. */
  function formatTime(ms) {
    if (typeof ms !== 'number' || !isFinite(ms) || ms < 0) return '-';
    const tenths = Math.floor(ms / 100);
    const minutes = Math.floor(tenths / 600);
    const seconds = Math.floor((tenths % 600) / 10);
    const t = tenths % 10;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds + '.' + t;
  }

  /* ----------------------------------------------------------------- album */

  /* Every collectable part, in album order. */
  const COLLECTABLES = Object.freeze(
    parts.PARTS.filter(function (p) { return p.collectable; }).map(function (p) { return p.id; })
  );

  /* Where drops come from, and what the album says about each source. */
  const DROP_RULES = Object.freeze({
    threeStars: 'A rare part drops the first time any level reaches three stars.',
    chaos: 'One drops the first time your circuits have survived every chaos event.',
  });

  /*
   * The part that drops next, or null once the album is full. Chosen with the random
   * source given, which returns [0, 1), from the parts not yet owned.
   */
  function drop(owned, random) {
    const have = owned || {};
    const left = COLLECTABLES.filter(function (id) { return !have[id]; });
    if (!left.length) return null;
    const r = typeof random === 'function' ? random() : Math.random();
    return left[Math.min(left.length - 1, Math.max(0, Math.floor(r * left.length)))];
  }

  /* True on the run that first lifts a level to three stars. */
  function reachedThree(outcome, perLevel) {
    if (!outcome || typeof outcome.starsHeld !== 'number') return false;
    const most = perLevel || 3;
    return outcome.starsHeld >= most && (outcome.starsGained || 0) > 0;
  }

  /* --------------------------------------------------------------- storage */

  /*
   * Tidy whatever was in storage into a usable record. Anything unexpected is dropped
   * rather than trusted, so a hand-edited or old save cannot break the panel.
   */
  function sanitise(data) {
    const out = {
      v: 1,
      chaosOn: false,
      bests: Object.create(null),
      survived: Object.create(null),
      album: Object.create(null),
      drops: Object.create(null),
    };
    if (!data || typeof data !== 'object') return out;
    out.chaosOn = data.chaosOn === true;
    if (data.bests && typeof data.bests === 'object') {
      for (const key of Object.keys(data.bests)) {
        const b = data.bests[key];
        if (!b || typeof b !== 'object') continue;
        const clean = {};
        if (typeof b.ms === 'number' && isFinite(b.ms) && b.ms >= 0) clean.ms = Math.round(b.ms);
        if (typeof b.parts === 'number' && isFinite(b.parts) && b.parts > 0) clean.parts = Math.floor(b.parts);
        if (Object.keys(clean).length) out.bests[key] = clean;
      }
    }
    if (data.survived && typeof data.survived === 'object') {
      for (const key of Object.keys(data.survived)) {
        if (data.survived[key] === true) out.survived[key] = true;
      }
    }
    if (data.album && typeof data.album === 'object') {
      for (const id of Object.keys(data.album)) {
        if (data.album[id] === true && COLLECTABLES.indexOf(id) !== -1) out.album[id] = true;
      }
    }
    if (data.drops && typeof data.drops === 'object') {
      for (const key of Object.keys(data.drops)) {
        if (typeof data.drops[key] === 'string') out.drops[key] = data.drops[key];
      }
    }
    return out;
  }

  /* A small seeded random source, so drops and events can be replayed in tests. */
  function seeded(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  return {
    newAttempt: newAttempt,
    recordRun: recordRun,
    recordBest: recordBest,
    formatTime: formatTime,
    COLLECTABLES: COLLECTABLES,
    DROP_RULES: DROP_RULES,
    drop: drop,
    reachedThree: reachedThree,
    sanitise: sanitise,
    seeded: seeded,
  };
});
