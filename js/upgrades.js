/*
 * Splice: lab upgrades. Plain data and pure functions; nothing here touches the DOM or
 * storage.
 *
 * Experience buys gear for the lab. Experience is never taken away, because ranks are
 * measured on everything you have ever earned; an upgrade spends from a separate purse,
 * and what is left to spend is what you have earned minus what you have spent.
 *
 * Every upgrade changes how the game plays, not how it looks: a faster incubator, a
 * cooler shelf that calms mutations, a wider contracts board.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.upgrades = api;
  }
})(function () {
  'use strict';

  /*
   * The gear. `needs` names another upgrade that must be in the lab first, so the
   * bench grows in an order that makes sense. `effect` is read by whoever cares:
   *
   *   animationScale   runs animate this many times as long
   *   mutationChance   the chance of a mutation, as a multiple of the usual one
   *   settleBonus      extra calm runs before the cells can drift at all
   *   boardSize        contracts pinned to the board at once
   *   catChance        how often the cat comes by, as a multiple
   *   rivalBonus       the rival's wagers pay this many times as much
   *   photoFrames      photo mode gets its printed frames
   */
  const UPGRADES = Object.freeze([
    Object.freeze({
      id: 'incubator',
      name: 'A faster incubator',
      cost: 300,
      blurb: 'Warms up in seconds rather than minutes. The same 240 simulated minutes, ' +
        'over twice as quickly on the bench.',
      effect: Object.freeze({ animationScale: 0.45 }),
      mark: '▦',
    }),
    Object.freeze({
      id: 'shelf',
      name: 'A cold shelf',
      cost: 500,
      blurb: 'Cells kept cool between runs drift far less. Mutations become half as ' +
        'likely, and take an extra run to show up at all.',
      effect: Object.freeze({ mutationChance: 0.5, settleBonus: 2 }),
      mark: '❄',
    }),
    Object.freeze({
      id: 'board',
      name: 'A bigger notice board',
      cost: 600,
      blurb: 'Room for five jobs on the wall instead of three, so there is always ' +
        'something worth taking.',
      effect: Object.freeze({ boardSize: 5 }),
      mark: '▤',
    }),
    Object.freeze({
      id: 'catbed',
      name: 'A bed for the cat',
      cost: 200,
      blurb: 'A cushion by the warm vent. Pellet comes by three times as often, and ' +
        'she is good company.',
      effect: Object.freeze({ catChance: 3 }),
      mark: '✿',
    }),
    Object.freeze({
      id: 'tripod',
      name: 'A camera tripod',
      cost: 350,
      blurb: 'Steady shots of the bench. Photo mode gets its printed frames and a ' +
        'proper caption plate.',
      effect: Object.freeze({ photoFrames: true }),
      mark: '◳',
    }),
    Object.freeze({
      id: 'whiteboard',
      name: 'A whiteboard for wagers',
      cost: 800,
      needs: 'board',
      blurb: 'Keeps score against the rival down the corridor. Her wagers pay half ' +
        'again as much.',
      effect: Object.freeze({ rivalBonus: 1.5 }),
      mark: '✎',
    }),
    Object.freeze({
      id: 'quiet-room',
      name: 'A quiet incubator room',
      cost: 1200,
      needs: 'shelf',
      blurb: 'Vibration-damped, temperature-logged, nobody slamming the door. Cells ' +
        'drift only rarely, and the incubator is faster again.',
      effect: Object.freeze({ mutationChance: 0.35, settleBonus: 3, animationScale: 0.35 }),
      mark: '◍',
    }),
  ]);

  function upgradeById(id) {
    return UPGRADES.find(function (u) { return u.id === id; }) || null;
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { owned: Object.create(null), spent: 0 };
    if (!data || typeof data !== 'object') return out;
    if (data.owned && typeof data.owned === 'object') {
      for (const id of Object.keys(data.owned)) {
        if (data.owned[id] && upgradeById(id)) out.owned[id] = true;
      }
    }
    /* Spent is rebuilt from what is owned, so a hand-edited file cannot cheat or lose. */
    out.spent = Object.keys(out.owned).reduce(function (sum, id) {
      return sum + upgradeById(id).cost;
    }, 0);
    if (typeof data.spent === 'number' && data.spent > out.spent) out.spent = Math.floor(data.spent);
    return out;
  }

  function owns(record, id) {
    return !!(record && record.owned && record.owned[id]);
  }

  /* Experience left to spend: everything earned, minus everything spent. */
  function available(record, xp) {
    return Math.max(0, Math.floor(xp || 0) - sanitise(record).spent);
  }

  /* Whether an upgrade can be bought now, and why not when it cannot. */
  function offer(record, xp, upgrade) {
    const r = sanitise(record);
    if (owns(r, upgrade.id)) return { can: false, owned: true, why: 'In the lab already.' };
    if (upgrade.needs && !owns(r, upgrade.needs)) {
      return { can: false, owned: false, why: 'Needs ' + upgradeById(upgrade.needs).name.toLowerCase() + ' first.' };
    }
    const left = available(r, xp);
    if (left < upgrade.cost) {
      return { can: false, owned: false, why: (upgrade.cost - left) + ' more XP to spend.' };
    }
    return { can: true, owned: false, why: '' };
  }

  /* Buy one. Pure: returns the record it leaves behind, or the reason it did not. */
  function buy(record, xp, upgrade) {
    const can = offer(record, xp, upgrade);
    if (!can.can) return { record: sanitise(record), bought: false, why: can.why };
    const next = sanitise(record);
    next.owned[upgrade.id] = true;
    next.spent += upgrade.cost;
    return { record: next, bought: true, why: '' };
  }

  /*
   * Everything the lab's gear adds up to. Later upgrades win on a shared key, except
   * the ones where less is better, where the kindest number wins.
   */
  function effects(record) {
    const r = sanitise(record);
    const out = {
      animationScale: 1,
      mutationChance: 1,
      settleBonus: 0,
      boardSize: null,
      catChance: 1,
      rivalBonus: 1,
      photoFrames: false,
    };
    for (const u of UPGRADES) {
      if (!owns(r, u.id)) continue;
      const e = u.effect;
      if (typeof e.animationScale === 'number') out.animationScale = Math.min(out.animationScale, e.animationScale);
      if (typeof e.mutationChance === 'number') out.mutationChance = Math.min(out.mutationChance, e.mutationChance);
      if (typeof e.settleBonus === 'number') out.settleBonus = Math.max(out.settleBonus, e.settleBonus);
      if (typeof e.boardSize === 'number') out.boardSize = Math.max(out.boardSize || 0, e.boardSize);
      if (typeof e.catChance === 'number') out.catChance = Math.max(out.catChance, e.catChance);
      if (typeof e.rivalBonus === 'number') out.rivalBonus = Math.max(out.rivalBonus, e.rivalBonus);
      if (e.photoFrames) out.photoFrames = true;
    }
    return out;
  }

  /* What the lab is worth, for the achievements and the shop's heading. */
  function ownedCount(record) {
    return Object.keys(sanitise(record).owned).length;
  }

  return {
    UPGRADES: UPGRADES,
    upgradeById: upgradeById,
    sanitise: sanitise,
    owns: owns,
    available: available,
    offer: offer,
    buy: buy,
    effects: effects,
    ownedCount: ownedCount,
  };
});
