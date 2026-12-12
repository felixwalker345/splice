/*
 * Splice: creature evolution. Plain data and pure functions, no DOM, no storage.
 *
 * A creature grows on being used. Every run that grows the same kind of creature
 * again counts towards that kind, and at the thresholds below it takes a new stage:
 * a title it is called by, and a small bonus in a friendly bout. Nothing here is lost
 * by building something else: each kind keeps its own count, so a favourite stays a
 * favourite while you go off and try other things.
 *
 * A kind is what js/creature.js calls a type: colour, freckles and how it swims.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.evolution = api;
  }
})(function () {
  'use strict';

  /*
   * The stages. `at` is how many runs of that kind it takes to reach the stage, and
   * `bonus` is the fraction added to its battle stats there, so an Elder of a weak
   * kind can still be beaten by a fresh creature with a better circuit: the ladder is
   * a reward for loyalty rather than a way round building something good.
   */
  const STAGES = Object.freeze([
    Object.freeze({ level: 1, title: 'Fresh', at: 0, bonus: 0, note: 'Grown once, and still surprised about it.' }),
    Object.freeze({ level: 2, title: 'Settled', at: 3, bonus: 0.06, note: 'It knows the dish now.' }),
    Object.freeze({ level: 3, title: 'Seasoned', at: 8, bonus: 0.12, note: 'Been through a few afternoons.' }),
    Object.freeze({ level: 4, title: 'Veteran', at: 16, bonus: 0.18, note: 'Has seen the incubator fail twice.' }),
    Object.freeze({ level: 5, title: 'Elder', at: 28, bonus: 0.25, note: 'Older than most of the equipment.' }),
  ]);

  const MAX_USES = 99999;

  function clampCount(n) {
    const i = Math.floor(n);
    return isFinite(i) && i > 0 ? Math.min(MAX_USES, i) : 0;
  }

  /* The stage a count of runs has reached. */
  function stageFor(uses) {
    const n = clampCount(uses);
    let out = STAGES[0];
    for (const stage of STAGES) if (n >= stage.at) out = stage;
    return out;
  }

  /* What the next stage is and how far off it is, or null at the top. */
  function nextFor(uses) {
    const n = clampCount(uses);
    const stage = stageFor(n);
    const next = STAGES.find(function (s) { return s.level === stage.level + 1; });
    if (!next) return null;
    return { stage: next, toGo: Math.max(1, next.at - n) };
  }

  /* --------------------------------------------------------------- record */

  function sanitise(data) {
    const out = { v: 1, kinds: Object.create(null) };
    if (!data || typeof data !== 'object') return out;
    const kinds = data.kinds && typeof data.kinds === 'object' ? data.kinds : {};
    for (const id of Object.keys(kinds)) {
      const n = clampCount(kinds[id]);
      if (n > 0) out.kinds[id] = n;
    }
    return out;
  }

  function usesOf(record, kind) {
    return clampCount(record && record.kinds ? record.kinds[kind] : 0);
  }

  /*
   * Count one more run of a kind. Returns a new record, the stage it is at now, and
   * whether that run moved it up, so the game can make something of the moment.
   */
  function record(data, kind) {
    const next = sanitise(data);
    if (!kind) return { record: next, stage: STAGES[0], grew: false, uses: 0 };
    const before = usesOf(next, kind);
    const after = clampCount(before + 1);
    next.kinds[kind] = after;
    const was = stageFor(before);
    const now = stageFor(after);
    return {
      record: next,
      stage: now,
      uses: after,
      grew: now.level > was.level,
    };
  }

  /* The kinds grown most, best first, for a roster to pick a champion from. */
  function ranked(data) {
    const r = sanitise(data);
    return Object.keys(r.kinds)
      .map(function (kind) {
        return { kind: kind, uses: r.kinds[kind], stage: stageFor(r.kinds[kind]) };
      })
      .sort(function (a, b) { return b.uses - a.uses || (a.kind < b.kind ? -1 : 1); });
  }

  /* What a creature of this kind is called, with its stage in front. */
  function titleFor(data, kind, name) {
    const stage = stageFor(usesOf(data, kind));
    const plain = name || 'creature';
    return stage.level === 1 ? plain : stage.title + ' ' + plain;
  }

  return {
    STAGES: STAGES,
    STORAGE_KEY: 'splice.evolution.v1',
    stageFor: stageFor,
    nextFor: nextFor,
    sanitise: sanitise,
    usesOf: usesOf,
    record: record,
    ranked: ranked,
    titleFor: titleFor,
  };
});
