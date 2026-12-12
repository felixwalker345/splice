/*
 * Splice: the shelf, where kept constructs live. Plain data and pure functions, no
 * DOM, no dependencies.
 *
 * A construct a player wants again is worth keeping, and the game forgets everything
 * else: a level resets to its seed when you open it, and the sandbox holds only the
 * one construct you have in hand. The shelf is the drawer beside the bench. Anything
 * kept can be read back, copied into the sandbox, and thrown out again.
 *
 * It is stored under its own key, apart from the progress payload, so a shelf written
 * by a later version of the game cannot break a save and neither can the reverse.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.shelf = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.shelf.v1';
  const LIMIT = 40; /* oldest fall off the end */
  /*
   * A rank's own bench adds shelf slots (see js/rooms.js), so the live limit can be
   * higher than LIMIT. Storage holds up to this ceiling whatever rank is loaded, and
   * only adding enforces what has actually been earned: a shelf is never quietly
   * truncated because a save was read before the experience in it was.
   */
  const CEILING = 96;
  const NAME_LIMIT = 48;

  /* A readable id that also sorts, with a counter so two in one millisecond differ. */
  let counter = 0;
  function nextId(now) {
    counter += 1;
    return String(now) + '-' + counter;
  }

  /*
   * Build an entry. Everything is copied, so an entry never shares a reference with
   * the bench it came from, and a name is trimmed, capped, and never empty.
   */
  function createEntry(fields) {
    const f = fields || {};
    const now = typeof f.at === 'number' ? f.at : Date.now();
    const construct = Array.isArray(f.construct) ? f.construct.slice() : [];
    const chemicals = {};
    for (const id of Object.keys(f.chemicals || {})) {
      const v = Number(f.chemicals[id]);
      if (isFinite(v) && v > 0) chemicals[id] = v;
    }
    return {
      id: f.id || nextId(now),
      name: cleanName(f.name) || 'Untitled',
      construct: construct,
      chemicals: chemicals,
      /* Where it came from: a level id, or 0 for the sandbox. */
      source: typeof f.source === 'number' ? f.source : 0,
      sourceTitle: typeof f.sourceTitle === 'string' ? f.sourceTitle : '',
      stars: clampStars(f.stars),
      burden: isFinite(Number(f.burden)) ? Number(f.burden) : 0,
      /* What it made when it was kept, protein by protein, so the notebook can say. */
      levels: cleanLevels(f.levels),
      /* Whether it passed the level it was kept from, when it was kept. */
      worked: f.worked === true,
      at: now,
    };
  }

  /* At most a handful of whole-number readings, each a finite number above nothing. */
  const LEVELS_KEPT = 6;
  function cleanLevels(levels) {
    const out = {};
    if (!levels || typeof levels !== 'object') return out;
    for (const name of Object.keys(levels).slice(0, LEVELS_KEPT)) {
      const v = Number(levels[name]);
      if (/^[\w-]{1,24}$/.test(name) && isFinite(v) && v >= 0) out[name] = Math.round(v);
    }
    return out;
  }

  function cleanName(name) {
    if (typeof name !== 'string') return '';
    const trimmed = name.replace(/\s+/g, ' ').trim();
    return trimmed.slice(0, NAME_LIMIT);
  }

  function clampStars(n) {
    const v = Math.floor(Number(n));
    if (!isFinite(v) || v < 0) return 0;
    return Math.min(3, v);
  }

  /*
   * A new list with the entry at the front. The oldest fall off at the limit, which is
   * LIMIT unless a room has earned more slots.
   */
  function limitOr(limit) {
    const v = Math.floor(Number(limit));
    return isFinite(v) && v > LIMIT ? Math.min(v, CEILING) : LIMIT;
  }

  function addEntry(list, entry, limit) {
    const next = [entry].concat((list || []).filter(function (e) {
      return e.id !== entry.id;
    }));
    return next.slice(0, limitOr(limit));
  }

  function removeEntry(list, id) {
    return (list || []).filter(function (e) { return e.id !== id; });
  }

  function findEntry(list, id) {
    return (list || []).find(function (e) { return e.id === id; }) || null;
  }

  /*
   * Whether the shelf already holds this exact construct from this source, so the
   * automatic keep after a three star run cannot pile up copies of one answer.
   */
  function holds(list, construct, source) {
    const key = (construct || []).join(',');
    return (list || []).some(function (e) {
      return e.source === source && e.construct.join(',') === key;
    });
  }

  /*
   * The notebook: the same entries, read as a record of what was built where. A
   * level's page lists what was kept from it, the ones that worked first and then the
   * newest; the sandbox is the last page.
   */
  function forSource(list, source) {
    return (list || []).filter(function (e) { return e.source === source; })
      .sort(function (a, b) {
        if (a.worked !== b.worked) return a.worked ? -1 : 1;
        return b.at - a.at;
      });
  }

  function notebook(list) {
    const sources = [];
    for (const e of list || []) if (sources.indexOf(e.source) < 0) sources.push(e.source);
    sources.sort(function (a, b) {
      if (a === 0) return 1;
      if (b === 0) return -1;
      return a - b;
    });
    return sources.map(function (source) {
      const entries = forSource(list, source);
      return {
        source: source,
        title: source === 0 ? 'The sandbox'
          : 'Level ' + source + (entries[0].sourceTitle ? ', ' + entries[0].sourceTitle : ''),
        entries: entries,
      };
    });
  }

  /* Read a stored shelf. Anything unreadable or malformed gives an empty shelf. */
  function parse(raw) {
    if (typeof raw !== 'string' || !raw) return [];
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return [];
    }
    if (!data || !Array.isArray(data.entries)) return [];
    return data.entries
      .filter(function (e) {
        return e && typeof e === 'object' && Array.isArray(e.construct) && e.construct.length;
      })
      .map(function (e) { return createEntry(e); })
      .slice(0, CEILING);
  }

  function serialise(list) {
    return JSON.stringify({ v: 1, entries: (list || []).slice(0, CEILING) });
  }

  /* The line under a name: what it is made of and how it graded. */
  function summarise(entry) {
    const blocks = entry.construct.length;
    const parts = [
      blocks + (blocks === 1 ? ' block' : ' blocks'),
      'load ' + entry.burden.toFixed(2),
    ];
    const chems = Object.keys(entry.chemicals);
    if (chems.length) {
      parts.push('with ' + chems.join(' and '));
    }
    if (entry.source > 0) {
      parts.push(entry.stars + ' of 3 stars');
    }
    const made = Object.keys(entry.levels || {});
    if (made.length) {
      parts.push('made ' + made.map(function (name) {
        return name + ' ' + entry.levels[name] + ' AU';
      }).join(', '));
    }
    return parts.join(' · ');
  }

  /* Where it came from, in words. */
  function sourceLine(entry) {
    if (entry.source === 0) return 'From the sandbox';
    return 'From level ' + entry.source + (entry.sourceTitle ? ', ' + entry.sourceTitle : '');
  }

  /*
   * The day something was kept, as a plain date. Deliberately not "3 hours ago":
   * a shelf is read weeks later, when an exact day is more use than a countdown.
   */
  function when(entry, now) {
    const then = new Date(entry.at);
    const today = new Date(typeof now === 'number' ? now : Date.now());
    const sameDay = then.toDateString() === today.toDateString();
    if (sameDay) {
      return 'Today, ' + String(then.getHours()).padStart(2, '0') + ':' +
        String(then.getMinutes()).padStart(2, '0');
    }
    return then.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    LIMIT: LIMIT,
    CEILING: CEILING,
    limitOr: limitOr,
    NAME_LIMIT: NAME_LIMIT,
    createEntry: createEntry,
    addEntry: addEntry,
    removeEntry: removeEntry,
    findEntry: findEntry,
    holds: holds,
    parse: parse,
    serialise: serialise,
    summarise: summarise,
    sourceLine: sourceLine,
    when: when,
    forSource: forSource,
    notebook: notebook,
  };
});
