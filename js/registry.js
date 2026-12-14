/*
 * Splice: your own registered parts. Plain data and pure functions; nothing here
 * touches the DOM or storage.
 *
 * Real labs that find a better part measure it and send it to a registry under their
 * team's name, so the next lab can find it. Here, a lucky mutation (js/mutations.js)
 * that has run at least once on the bench has been measured, and the player can
 * register it: it gets a code with their initials, the numbers it was measured at,
 * and a card in the Collection.
 *
 * An entry: { code, parent, type, kind, factor, plain, tuned, by, at }
 *   parent   the part id it grew from, such as 'pLac'
 *   factor   what the mutation does, as a multiple of the parent
 *   plain    the reporter's reading with the parent part, in AU
 *   tuned    the same build's reading with this part, in AU
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.registry = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.registry.v1';
  /* A shelf, not a database: room for a career's worth of lucky finds. */
  const LIMIT = 30;

  function num(x) {
    return typeof x === 'number' && isFinite(x) && x >= 0 ? x : 0;
  }

  function cleanEntry(e) {
    if (!e || typeof e !== 'object') return null;
    if (typeof e.code !== 'string' || !/^[A-Z]{1,3}-\d{3}$/.test(e.code)) return null;
    if (typeof e.parent !== 'string' || !e.parent) return null;
    return {
      code: e.code,
      parent: e.parent,
      type: typeof e.type === 'string' ? e.type : '',
      kind: typeof e.kind === 'string' ? e.kind : '',
      factor: num(e.factor),
      plain: Math.round(num(e.plain)),
      tuned: Math.round(num(e.tuned)),
      by: typeof e.by === 'string' ? e.by.slice(0, 40) : '',
      at: typeof e.at === 'string' ? e.at.slice(0, 10) : '',
    };
  }

  /* The list as stored, cleaned. Anything unreadable is dropped, never thrown. */
  function read(raw) {
    let data = null;
    try {
      data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) {
      data = null;
    }
    if (!Array.isArray(data)) return [];
    const out = [];
    for (const e of data) {
      const clean = cleanEntry(e);
      if (clean && !out.some(function (o) { return o.code === clean.code; })) out.push(clean);
    }
    return out.slice(0, LIMIT);
  }

  function write(list) {
    return JSON.stringify(read(list));
  }

  /* Up to three capitals from a name: "Felix Walker" is FW. Nobody named is LAB. */
  function initials(name) {
    const words = String(name || '').split(/[^A-Za-z]+/).filter(Boolean);
    const out = words.map(function (w) { return w[0].toUpperCase(); }).join('').slice(0, 3);
    return out || 'LAB';
  }

  /* The next code for this player: their initials and a running number. */
  function nextCode(list, name) {
    const head = initials(name);
    let n = 0;
    for (const e of read(list)) {
      if (e.code.split('-')[0] !== head) continue;
      n = Math.max(n, parseInt(e.code.split('-')[1], 10));
    }
    return head + '-' + String(n + 1).padStart(3, '0');
  }

  /* Whether this find is on the shelf already: the same part, changed the same way. */
  function has(list, parent, kind) {
    return read(list).some(function (e) { return e.parent === parent && e.kind === kind; });
  }

  /*
   * Register a find. `find`: { parent, type, kind, factor, plain, tuned, by, at }.
   * Returns { list, entry }, with entry null when it is already registered or the
   * shelf is full.
   */
  function register(list, find) {
    const now = read(list);
    if (!find || !find.parent || has(now, find.parent, find.kind || '')) return { list: now, entry: null };
    if (now.length >= LIMIT) return { list: now, entry: null };
    const entry = cleanEntry({
      code: nextCode(now, find.by),
      parent: find.parent,
      type: find.type,
      kind: find.kind || '',
      factor: find.factor,
      plain: find.plain,
      tuned: find.tuned,
      by: find.by || '',
      at: find.at || '',
    });
    if (!entry) return { list: now, entry: null };
    return { list: [entry].concat(now), entry: entry };
  }

  /* How much better it measured, as "1.8×", from the readings if there are any. */
  function gain(entry) {
    if (entry.plain > 0 && entry.tuned > 0) return (entry.tuned / entry.plain).toFixed(1) + '×';
    return entry.factor ? entry.factor.toFixed(1) + '×' : '';
  }

  /* The card in the Collection's parts album, in the album's own row shape. */
  function card(entry, nameOf) {
    const parentName = typeof nameOf === 'function' ? nameOf(entry.parent) : entry.parent;
    const reading = entry.plain > 0 && entry.tuned > 0
      ? entry.tuned + ' AU, plain ' + entry.plain + '.'
      : '';
    return {
      id: 'registered:' + entry.code,
      type: 'registered',
      kind: 'registered part',
      rarity: 'Yours',
      owned: true,
      name: entry.code,
      lab: parentName + ', ' + gain(entry),
      desc: ('By ' + (entry.by || 'you') + '. ' + reading).trim(),
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    LIMIT: LIMIT,
    read: read,
    write: write,
    initials: initials,
    nextCode: nextCode,
    has: has,
    register: register,
    gain: gain,
    card: card,
  };
});
