/*
 * Splice: mutations. Plain data and pure functions; nothing here touches the DOM or
 * storage.
 *
 * Keep one construct in the incubator run after run and the cells start to drift. A
 * mutation lands on one block and changes what that block does, as a plain factor on
 * its output, handed to engine.simulate as its mutations option: { blockIndex: factor }.
 *
 *   A promoter's factor scales its output.
 *   A Start here block's factor scales how hard the ribosomes land.
 *   A gene's factor scales how much protein that copy makes.
 *
 * A mutation is tied to the construct it appeared in, by the construct's own shape, so
 * rebuilding that block clears it: that is the fix. Leaving it is the other option, and
 * some of them are a gift.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.mutations = api;
  }
})(function () {
  'use strict';

  /* Runs of one unchanged construct before the cells are old enough to drift. */
  const SETTLE_RUNS = 3;
  /* The chance of a mutation on each run past that, before any upgrade calms it. */
  const CHANCE = 0.34;
  /* No more than this many at once, so a bench never becomes unreadable. */
  const MAX_LIVE = 2;

  /*
   * The kinds. `factor` is what the block does afterwards, as a multiple of what it
   * did before. `on` lists the part types a kind can land on.
   */
  const KINDS = Object.freeze([
    Object.freeze({
      id: 'weak',
      name: 'A slipped letter',
      factor: 0.45,
      on: Object.freeze(['promoter', 'rbs', 'cds']),
      note: 'works at about half strength now',
      good: false,
    }),
    Object.freeze({
      id: 'dead',
      name: 'A broken block',
      factor: 0.0,
      on: Object.freeze(['promoter', 'cds']),
      note: 'does nothing at all any more',
      good: false,
    }),
    Object.freeze({
      id: 'strong',
      name: 'A lucky letter',
      factor: 1.8,
      on: Object.freeze(['promoter', 'rbs', 'cds']),
      note: 'works almost twice as hard now',
      good: true,
    }),
    Object.freeze({
      id: 'leaky',
      name: 'A leaky switch',
      factor: 1.25,
      on: Object.freeze(['promoter']),
      note: 'leaks a little more than it should',
      good: false,
    }),
  ]);

  function kindById(id) {
    return KINDS.find(function (k) { return k.id === id; }) || null;
  }

  /* The construct's shape, so a mutation knows which bench it belongs to. */
  function signature(construct) {
    return (construct || []).join('+');
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { sig: '', runs: 0, live: [], fixed: 0, kept: 0 };
    if (!data || typeof data !== 'object') return out;
    if (typeof data.sig === 'string') out.sig = data.sig;
    if (typeof data.runs === 'number' && data.runs >= 0) out.runs = Math.floor(data.runs);
    if (typeof data.fixed === 'number' && data.fixed >= 0) out.fixed = Math.floor(data.fixed);
    if (typeof data.kept === 'number' && data.kept >= 0) out.kept = Math.floor(data.kept);
    if (Array.isArray(data.live)) {
      for (const m of data.live) {
        if (!m || typeof m !== 'object') continue;
        const kind = kindById(m.kind);
        if (!kind) continue;
        if (typeof m.index !== 'number' || m.index < 0) continue;
        out.live.push({ index: Math.floor(m.index), kind: kind.id, partId: String(m.partId || '') });
      }
      out.live = out.live.slice(0, MAX_LIVE);
    }
    return out;
  }

  /*
   * The record after a run of `construct`. Changing the construct resets the clock and
   * clears any mutation whose block is no longer the block it landed on: that is how a
   * player fixes one, by rebuilding it.
   */
  function afterRun(record, construct, parts, random, options) {
    const prev = sanitise(record);
    const sig = signature(construct);
    const next = { sig: sig, runs: 0, live: [], fixed: prev.fixed, kept: prev.kept };

    if (prev.sig === sig) {
      next.runs = prev.runs + 1;
      next.live = prev.live.slice();
    } else {
      /* A changed bench: keep only mutations still sitting on their own part. */
      const kept = prev.live.filter(function (m) {
        return construct && construct[m.index] === m.partId;
      });
      next.fixed += prev.live.length - kept.length;
      next.live = kept;
      next.runs = 1;
    }

    const chance = options && typeof options.chance === 'number' ? options.chance : CHANCE;
    const settle = options && typeof options.settle === 'number' ? options.settle : SETTLE_RUNS;
    const rng = typeof random === 'function' ? random : Math.random;

    const appeared = next.runs > settle && next.live.length < MAX_LIVE && rng() < chance
      ? pick(construct, parts, next.live, rng)
      : null;
    if (appeared) next.live.push(appeared);
    return { record: next, appeared: appeared };
  }

  /* Pick a block and a kind that suits it. Returns null when nothing can mutate. */
  function pick(construct, parts, live, rng) {
    const taken = Object.create(null);
    for (const m of live) taken[m.index] = true;
    const spots = [];
    (construct || []).forEach(function (id, index) {
      if (taken[index]) return;
      const part = parts && parts.getPart ? parts.getPart(id) : null;
      if (!part) return;
      if (['promoter', 'rbs', 'cds'].indexOf(part.type) === -1) return;
      spots.push({ index: index, id: id, type: part.type });
    });
    if (!spots.length) return null;
    const spot = spots[Math.min(spots.length - 1, Math.floor(rng() * spots.length))];
    const kinds = KINDS.filter(function (k) { return k.on.indexOf(spot.type) !== -1; });
    const kind = kinds[Math.min(kinds.length - 1, Math.floor(rng() * kinds.length))];
    return { index: spot.index, kind: kind.id, partId: spot.id };
  }

  /* The mutations option for engine.simulate. */
  function factors(record) {
    const out = Object.create(null);
    for (const m of sanitise(record).live) {
      const kind = kindById(m.kind);
      if (kind) out[m.index] = (out[m.index] === undefined ? 1 : out[m.index]) * kind.factor;
    }
    return out;
  }

  /* One mutation in a sentence. `name` turns a part id into words. */
  function describe(mutation, name) {
    const kind = kindById(mutation.kind);
    if (!kind) return '';
    const who = name ? name(mutation.partId) : mutation.partId;
    return kind.name + ': your ' + who + ' ' + kind.note + '.';
  }

  /* True when every live mutation is one a player would be glad of. */
  function allGood(record) {
    const live = sanitise(record).live;
    return live.length > 0 && live.every(function (m) {
      const kind = kindById(m.kind);
      return !!kind && kind.good;
    });
  }

  /* Runs still to go before the cells could drift, for the panel. */
  function runsToDrift(record, construct, settle) {
    const r = sanitise(record);
    const want = typeof settle === 'number' ? settle : SETTLE_RUNS;
    if (r.sig !== signature(construct)) return want + 1;
    return Math.max(0, want + 1 - r.runs);
  }

  return {
    SETTLE_RUNS: SETTLE_RUNS,
    CHANCE: CHANCE,
    MAX_LIVE: MAX_LIVE,
    KINDS: KINDS,
    kindById: kindById,
    signature: signature,
    sanitise: sanitise,
    afterRun: afterRun,
    factors: factors,
    describe: describe,
    allGood: allGood,
    runsToDrift: runsToDrift,
  };
});
