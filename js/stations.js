/*
 * Splice: the stations lab. Plain data and pure functions, no DOM.
 *
 * The lab is four benches you walk between, and a job is a thing you carry. This file
 * owns what that means, so it can be tested without a room to walk around in:
 *
 *   - the ROLE a part plays, derived from its type, so a library of three hundred parts
 *     still only has a handful of shapes and a handful of drawers;
 *   - the RAIL, an ordered list of parts whose shapes refuse a wrong order, so a wrong
 *     circuit cannot be assembled rather than being assembled and then failing;
 *   - the RUN, which starts as a rail you are building, becomes a tube you have sealed,
 *     and becomes a living sample once it has been in the incubator.
 *
 * The rail also keeps one small promise the player has not earned yet: a gene piece
 * carries its ribosome entry site invisibly, so a beginner who has been taught three
 * ideas can still build something the simulator accepts. Placing a 'loud' piece
 * yourself overrides it. The engine never knows the difference.
 *
 * Depends on js/parts.js, and never touches window, document or storage.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(parts);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.stations = api;
  }
})(function (parts) {
  'use strict';

  const { getPart } = parts;

  /*
   * The roles, in the order the rail reads them. Every part type in parts.TYPE_ORDER
   * maps into one of these, so a new part family gets a shape and a drawer for free.
   */
  const ROLES = Object.freeze(['start', 'loud', 'make', 'mark', 'stop']);

  const ROLE_OF_TYPE = Object.freeze({
    promoter: 'start',
    rbs: 'loud',
    tune: 'loud',
    cds: 'make',
    guide: 'make',
    site: 'mark',
    tag: 'mark',
    terminator: 'stop',
  });

  /*
   * One silhouette per role, after the notation working biologists already use: a bent
   * arrow starts, an arrow block makes, a T stops. Drawn in our own palette; see
   * docs/superpowers/specs/2026-12-13-stations-lab-design.md.
   */
  const SHAPE_OF_ROLE = Object.freeze({
    start: 'tab',
    loud: 'knob',
    make: 'block',
    mark: 'flag',
    stop: 'cap',
  });

  const ROLE_LABELS = Object.freeze({
    start: 'Starters',
    loud: 'How loudly',
    make: 'Recipes',
    mark: 'Markers',
    stop: 'Stops',
  });

  /* What a 'make' piece quietly brings with it until the player is taught otherwise. */
  const DEFAULT_RBS = 'B0034';

  const STATIONS = Object.freeze(['bench', 'conditions', 'incubator', 'scope']);

  /* --------------------------------------------------------------------- roles */

  function shapeOf(role) {
    return SHAPE_OF_ROLE[role] || null;
  }

  function roleOf(partId) {
    const part = getPart(partId);
    if (!part) return null;
    return ROLE_OF_TYPE[part.type] || null;
  }

  function roleIndex(role) {
    return ROLES.indexOf(role);
  }

  /* ---------------------------------------------------------------------- rail */

  /*
   * A rail is in order when each piece's role comes no earlier than the one before it.
   * That one rule is the whole grammar: a gene cannot precede its starter, a stop
   * cannot precede what it stops, and a dial sits between the two.
   */
  function inOrder(rail) {
    let last = -1;
    for (const id of rail) {
      const at = roleIndex(roleOf(id));
      if (at < 0) return false;
      if (at < last) return false;
      last = at;
    }
    return true;
  }

  const WHY = Object.freeze({
    start: 'A starter has to come before what it starts.',
    loud: 'The dial belongs between the starter and the gene.',
    make: 'A gene cannot come before the starter that reads it.',
    mark: 'A marker sits after the gene it marks.',
    stop: 'A stop has to come after what it stops.',
  });

  /* Can this part go into gap `index` (in front of the piece at that index)? */
  function canPlace(rail, partId, index) {
    const role = roleOf(partId);
    if (!role) return { ok: false, why: 'That is not a piece this bench knows.' };
    const list = Array.isArray(rail) ? rail : (rail && rail.rail) || [];
    const at = Math.max(0, Math.min(list.length, index));
    const next = list.slice(0, at).concat([partId], list.slice(at));
    if (!inOrder(next)) return { ok: false, why: WHY[role] };
    return { ok: true, why: '' };
  }

  function place(run, partId, index) {
    const list = railOf(run);
    const at = Math.max(0, Math.min(list.length, index));
    return withRail(run, list.slice(0, at).concat([partId], list.slice(at)));
  }

  function lift(rail, index) {
    const list = Array.isArray(rail) ? rail : railOf(rail);
    return list.slice(0, index).concat(list.slice(index + 1));
  }

  /* ------------------------------------------------------------------- drawers */

  /*
   * One drawer per role, always in rail order. A drawer with nothing unlocked in it is
   * shut and carries no label, because a locked thing should not advertise itself.
   */
  function drawers(opts) {
    const unlocked = new Set((opts && opts.unlocked) || []);
    return ROLES.map(function (role) {
      const held = parts.PARTS
        .filter(function (p) { return unlocked.has(p.id) && roleOf(p.id) === role; })
        .map(function (p) { return p.id; });
      const shut = held.length === 0;
      return {
        role: role,
        shape: shapeOf(role),
        label: shut ? null : ROLE_LABELS[role],
        parts: held,
        shut: shut,
      };
    });
  }

  /* ----------------------------------------------------------------------- run */

  function newRun() {
    return { rail: [], stage: 'building', ids: [] };
  }

  function railOf(run) {
    if (!run) return [];
    return Array.isArray(run) ? run.slice() : (run.rail || []).slice();
  }

  function withRail(run, rail) {
    const base = run && !Array.isArray(run) ? run : newRun();
    return { rail: rail, stage: base.stage || 'building', ids: (base.ids || []).slice() };
  }

  /*
   * Sealing turns the rail into the list of ids the engine will see. Each 'make' piece
   * with no 'loud' piece in front of it gets the default one fitted.
   */
  function fit(rail) {
    const out = [];
    for (const id of rail) {
      if (roleOf(id) === 'make' && roleOf(out[out.length - 1]) !== 'loud') out.push(DEFAULT_RBS);
      out.push(id);
    }
    return out;
  }

  function seal(run) {
    const rail = railOf(run);
    return { rail: rail, stage: 'sealed', ids: fit(rail) };
  }

  function incubate(run) {
    const sealed = run && run.stage === 'sealed' ? run : seal(run);
    return { rail: sealed.rail.slice(), stage: 'living', ids: sealed.ids.slice() };
  }

  /* What each station will take from you, and Mirren's wording when it will not. */
  function accepts(run, station) {
    const stage = (run && run.stage) || 'building';
    if (station === 'bench' || station === 'conditions') return { ok: true, why: '' };
    if (station === 'incubator') {
      if (stage === 'building') return { ok: false, why: 'Pick the rail up first — it only travels in a tube.' };
      return { ok: true, why: '' };
    }
    if (station === 'scope') {
      if (stage !== 'living') return { ok: false, why: 'I think it goes in the warm box first?' };
      return { ok: true, why: '' };
    }
    return { ok: false, why: 'Nothing happens over there yet.' };
  }

  /* The sprite in the player's hands, or null for empty-handed. */
  function carry(run) {
    const stage = (run && run.stage) || 'building';
    if (stage === 'sealed') return 'tube';
    if (stage === 'living') return 'tube-live';
    return null;
  }

  /* One line naming what is on the rail, for the bench caption and for tests. */
  function describe(run) {
    const rail = railOf(run);
    if (rail.length === 0) return 'An empty rail.';
    const named = rail.map(function (id) {
      const part = getPart(id);
      return part ? part.plain : id;
    });
    return named.join(' → ');
  }

  return {
    ROLES, ROLE_OF_TYPE, ROLE_LABELS, SHAPE_OF_ROLE, STATIONS, DEFAULT_RBS,
    shapeOf, roleOf, roleIndex, inOrder,
    canPlace, place, lift, drawers,
    newRun, seal, incubate, accepts, carry, describe, fit,
  };
});
