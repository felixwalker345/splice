/*
 * Splice: days and energy. Plain data and pure functions, no DOM, no storage, no clock:
 * the real date is passed in, so a test can ask for any morning.
 *
 * The lab keeps its own calendar. A day lasts until you go to bed, and sleeping moves
 * to the next one. Energy is what a day holds: each experiment you choose to run at the
 * culture tanks spends a little, and a night's sleep fills it again.
 *
 * Three promises, which the tests hold:
 *
 *   - Energy only ever limits the tanks. The puzzle levels, the map, the shop and
 *     everything else cost nothing and never wait for a day to pass.
 *   - You can always sleep, at any hour and with any energy left, so you are never
 *     stuck in a day.
 *   - Nothing is lost by being away. The calendar does not move without you. Coming back
 *     on a new real day gives a well-rested morning with energy to spare, which is the
 *     reason to come back tomorrow; nothing is ever taken for having stayed away.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.days = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.days.v1';

  /* A day's energy, and the extra a well-rested morning brings on top. */
  const MAX_ENERGY = 10;
  const RESTED_BONUS = 4;

  /* What each experiment costs. Harvesting is free: a reward never waits. */
  const COSTS = Object.freeze({
    plant: 2,
    swab: 1,
    screen: 1,
    passage: 1,
    tend: 1,
    harvest: 0,
    paint: 2,
  });

  /* How the day looks, read from how much of it has been spent. */
  const PHASES = Object.freeze([
    Object.freeze({ id: 'morning', name: 'Morning', from: 0 }),
    Object.freeze({ id: 'afternoon', name: 'Afternoon', from: 0.34 }),
    Object.freeze({ id: 'evening', name: 'Evening', from: 0.67 }),
    Object.freeze({ id: 'night', name: 'Late', from: 1 }),
  ]);

  const MAX_DAY = 99999;

  function whole(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function isDate(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  }

  /* Any stored value in, a sound record out. A new player wakes on day one, full of beans. */
  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const day = whole(d.day === undefined ? 1 : d.day, 1, MAX_DAY);
    const cap = whole(d.cap === undefined ? MAX_ENERGY : d.cap, MAX_ENERGY, MAX_ENERGY + RESTED_BONUS);
    const energy = whole(d.energy === undefined ? cap : d.energy, 0, cap);
    return {
      day: day,
      energy: energy,
      cap: cap,
      woke: isDate(d.woke) ? d.woke : null,
      slept: whole(d.slept || 0, 0, MAX_DAY),
    };
  }

  function costOf(action) {
    return Object.prototype.hasOwnProperty.call(COSTS, action) ? COSTS[action] : null;
  }

  function canAfford(record, action) {
    const cost = costOf(action);
    if (cost === null) return false;
    return sanitise(record).energy >= cost;
  }

  /* Spend energy on an action. Refuses rather than going below nothing. */
  function spend(record, action) {
    const now = sanitise(record);
    const cost = costOf(action);
    if (cost === null) return { record: now, ok: false, reason: 'unknown' };
    if (now.energy < cost) return { record: now, ok: false, reason: 'tired', short: cost - now.energy };
    const next = sanitise(now);
    next.energy = now.energy - cost;
    return { record: next, ok: true, cost: cost };
  }

  /*
   * Go to bed. Always allowed. The next day starts with full energy, and with a few
   * points over if this is the first sleep on a new real day (`today`, as YYYY-MM-DD).
   * The first sleep ever counts as rested too, so the welcome is a warm one.
   */
  function sleep(record, today) {
    const now = sanitise(record);
    const rested = isDate(today) && today !== now.woke;
    const cap = MAX_ENERGY + (rested ? RESTED_BONUS : 0);
    const next = {
      day: Math.min(MAX_DAY, now.day + 1),
      energy: cap,
      cap: cap,
      woke: isDate(today) ? today : now.woke,
      slept: Math.min(MAX_DAY, now.slept + 1),
    };
    return { record: next, rested: rested, day: next.day };
  }

  /* How far through the day we are, from 0 (fresh) to 1 (nothing left). */
  function spentShare(record) {
    const r = sanitise(record);
    return r.cap ? 1 - r.energy / r.cap : 1;
  }

  function phaseOf(record) {
    const share = spentShare(record);
    let phase = PHASES[0];
    for (const p of PHASES) if (share >= p.from) phase = p;
    return phase;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    MAX_ENERGY: MAX_ENERGY,
    RESTED_BONUS: RESTED_BONUS,
    COSTS: COSTS,
    PHASES: PHASES,
    sanitise: sanitise,
    costOf: costOf,
    canAfford: canAfford,
    spend: spend,
    sleep: sleep,
    phaseOf: phaseOf,
  };
});
