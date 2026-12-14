/*
 * Splice: player profiles. Several players on one computer, each with their own
 * progress, and a save file that can be taken away and brought back.
 *
 * How it works, and why it touches nothing else
 * ---------------------------------------------
 * Every part of the game keeps its own record under its own storage key, and every one
 * of them already reads that key at load. So the active profile simply lives in those
 * keys, exactly as before, and the game never needs to know profiles exist. A profile
 * that is not being played is kept parked, as a copy of those keys, under one key of
 * its own. Switching parks the current player, unparks the next, and reloads the page.
 *
 * A save from before profiles is therefore already a profile: the first time this runs
 * it finds the keys full and calls their owner Player 1. Nothing is converted.
 *
 * Which keys belong to a player, and which to the computer
 * --------------------------------------------------------
 * Progress, the shelf, the bestiary, challenge bests, daily puzzles and the creature's
 * hat belong to a player. Sound, music, volume and the settings screen belong to
 * whoever is sitting at the computer, so they stay put when the player changes.
 *
 * The save file
 * -------------
 * Plain JSON: { format: 'splice-save', version: 1, name, exported, data }, where data
 * holds the raw stored text of each player key. Importing checks it hard (known keys
 * only, strings only, a size limit, a progress record that really is an object), and
 * the game's own loaders are defensive on top of that, so a hand-edited file can cost
 * a player some progress but cannot break the game.
 *
 * Pure: every function takes the store (anything with getItem, setItem, removeItem)
 * as an argument, so the tests drive it with a plain Map. No window, no document.
 */
(function (factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./migrate.js') : globalThis.Splice.migrate);
  if (node) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.profiles = api;
  }
})(function (migrate) {
  'use strict';

  /* What a player owns. Add a key here when a new part of the game saves something. */
  const PLAYER_KEYS = Object.freeze([
    'splice.progress.v1',
    'splice.shelf.v1',
    'splice.cassettes.v1',
    'splice.registry.v1',
    'splice.benchwork.v1',
    'splice.assays.v1',
    'splice.bestiary.v1',
    'splice.challenges.v1',
    'splice.goals.v1',
    'splice.daily.v1',
    'splice.reverse.v1',
    'splice.problems.v1',
    'splice.swim.v1',
    'splice.trench.v1',
    'splice.sketch.v1',
    'splice.trips.v1',
    'splice.clinic.v1',
    'splice.museum.v1',
    'splice.contest.v1',
    'splice.workshop.v1',
    'splice.microscope.v1',
    'splice.gel.v1',
    'splice.lab.v1',
    'splice.friends.v1',
    'splice.arcs.v1',
    'splice.quests.v1',
    'splice.arc.v1',
    'splice.graduation.v1',
    'splice.hat.v1',
    'splice.coins.v1',
    'splice.assistant.v1',
    'splice.look.v1',
    'splice.decor.v1',
    'splice.clock.v1',
    'splice.explore.v1',
    'splice.mystery.v1',
    'splice.events.v1',
    'splice.battle.v1',
    'splice.evolution.v1',
    'splice.secrets.v1',
    'splice.grants.v1',
    'splice.days.v1',
    'splice.cultures.v1',
    'splice.bioart.v1',
    'splice.companion.v1',
    'splice.terrarium.v1',
    'splice.phage.v1', /* the outbreak: the phage, what it has learned, the nights */
    'splice.lineage.v1', /* the passage bench: strains on the shelf and what they have lost */
    'splice.festivals.v1', /* festivals joined each year, season remarks heard */
    'splice.prospect.v1',
    'splice.scrapbook.v1',
    'splice.genome.v1',
    'splice.tutorial.v1',
    'splice.lab.seen.v1', /* which level briefings this player has read */
    migrate.VERSION_KEY, /* the whole save's version, see js/migrate.js */
  ]);

  /* What the computer owns, listed so a test can prove the two lists never overlap. */
  const DEVICE_KEYS = Object.freeze([
    'splice.settings.v1',
    'splice.muted.v1',
    'splice.music.v1',
    'splice.volume.v1',
    'splice.listen.v1',
  ]);

  const INDEX_KEY = 'splice.profiles.v1';
  const PARKED_PREFIX = 'splice.profile.';
  const MAX_PROFILES = 6;
  const NAME_MAX = 20;
  const FILE_FORMAT = 'splice-save';
  const FILE_VERSION = 1;
  /* Far beyond any real save (the shelf caps at 40, runs at a handful), well short of
     what would choke the browser's storage. */
  const FILE_MAX_CHARS = 2000000;

  /* ---------------------------------------------------------------- names */

  function cleanName(raw, fallback) {
    let name = typeof raw === 'string' ? raw : '';
    /* No control characters, no runs of space, nothing longer than fits a nameplate. */
    name = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    if (name.length > NAME_MAX) name = name.slice(0, NAME_MAX).trim();
    return name || fallback || 'Player';
  }

  /* The first "Player N" nobody has taken yet. */
  function freshName(list) {
    const taken = new Set((list || []).map(function (p) { return p.name.toLowerCase(); }));
    for (let n = 1; ; n++) {
      const name = 'Player ' + n;
      if (!taken.has(name.toLowerCase())) return name;
    }
  }

  function freshId(list) {
    const used = new Set((list || []).map(function (p) { return p.id; }));
    for (let n = 1; ; n++) {
      const id = 'p' + n;
      if (!used.has(id)) return id;
    }
  }

  /* ---------------------------------------------------------------- storage */

  function get(store, key) {
    try {
      return store.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function put(store, key, value) {
    try {
      if (value === null || value === undefined) store.removeItem(key);
      else store.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function parseJson(raw) {
    if (typeof raw !== 'string') return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  /* ---------------------------------------------------------------- the index */

  function normaliseIndex(raw) {
    const out = { active: null, profiles: [] };
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.profiles)) return out;
    const seen = new Set();
    for (const p of raw.profiles) {
      if (!p || typeof p.id !== 'string' || !/^p\d{1,4}$/.test(p.id) || seen.has(p.id)) continue;
      seen.add(p.id);
      out.profiles.push({
        id: p.id,
        name: cleanName(p.name, freshName(out.profiles)),
        created: typeof p.created === 'string' ? p.created : null,
        played: typeof p.played === 'string' ? p.played : null,
      });
      if (out.profiles.length >= MAX_PROFILES) break;
    }
    if (out.profiles.some(function (p) { return p.id === raw.active; })) out.active = raw.active;
    else if (out.profiles.length) out.active = out.profiles[0].id;
    return out;
  }

  /*
   * The index, made if there is none. Whatever is in the player keys already belongs
   * to the first profile, which is how a save from before profiles carries over.
   */
  function ensure(store, now) {
    const index = normaliseIndex(parseJson(get(store, INDEX_KEY)));
    if (!index.profiles.length) {
      const first = { id: 'p1', name: 'Player 1', created: now || null, played: now || null };
      index.profiles.push(first);
      index.active = first.id;
      writeIndex(store, index);
    }
    return index;
  }

  function writeIndex(store, index) {
    return put(store, INDEX_KEY, JSON.stringify(index));
  }

  function active(store) {
    const index = ensure(store);
    return index.profiles.find(function (p) { return p.id === index.active; });
  }

  /* ---------------------------------------------------------------- snapshots */

  /* The player keys as they stand, as raw stored text. Keys with nothing are left out. */
  function snapshot(store) {
    const out = {};
    for (const key of PLAYER_KEYS) {
      const raw = get(store, key);
      if (typeof raw === 'string') out[key] = raw;
    }
    return out;
  }

  /* Make the player keys exactly this snapshot: anything it lacks is cleared. */
  function restore(store, snap) {
    let ok = true;
    for (const key of PLAYER_KEYS) {
      const raw = snap && typeof snap[key] === 'string' ? snap[key] : null;
      ok = put(store, key, raw) && ok;
    }
    return ok;
  }

  /* A profile's saved keys, whether it is the one being played or one parked. */
  function dataOf(store, id) {
    const index = ensure(store);
    if (id === index.active) return snapshot(store);
    const parked = parseJson(get(store, PARKED_PREFIX + id));
    return cleanData(parked) || {};
  }

  /* Keep only player keys holding strings. Returns null for anything that is not an object. */
  function cleanData(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out = {};
    for (const key of PLAYER_KEYS) {
      if (typeof raw[key] === 'string') out[key] = raw[key];
    }
    return out;
  }

  /* ---------------------------------------------------------------- the save version */

  /*
   * Run js/migrate.js over the player being played and every parked player. Each is
   * upgraded on its own, so one damaged parked copy cannot stop the rest. Only keys a
   * step changed are written. Returns how many players were upgraded.
   */
  function upgradeAll(store) {
    let upgraded = 0;
    const before = snapshot(store);
    const active = migrate.upgrade(before);
    if (active.changed) {
      for (const key of PLAYER_KEYS) {
        const next = typeof active.data[key] === 'string' ? active.data[key] : null;
        if (next !== (key in before ? before[key] : null)) put(store, key, next);
      }
      upgraded++;
    }
    const index = normaliseIndex(parseJson(get(store, INDEX_KEY)));
    for (const p of index.profiles) {
      if (p.id === index.active) continue;
      const parked = cleanData(parseJson(get(store, PARKED_PREFIX + p.id)));
      if (!parked) continue;
      const got = migrate.upgrade(parked);
      if (!got.changed) continue;
      if (put(store, PARKED_PREFIX + p.id, JSON.stringify(cleanData(got.data)))) upgraded++;
    }
    return upgraded;
  }

  /* ---------------------------------------------------------------- changes */

  function create(store, name, now, data) {
    const index = ensure(store, now);
    if (index.profiles.length >= MAX_PROFILES) return { ok: false, reason: 'full' };
    const profile = {
      id: freshId(index.profiles),
      name: cleanName(name, freshName(index.profiles)),
      created: now || null,
      played: null,
    };
    if (!put(store, PARKED_PREFIX + profile.id, JSON.stringify(cleanData(data) || {}))) {
      return { ok: false, reason: 'storage' };
    }
    index.profiles.push(profile);
    writeIndex(store, index);
    return { ok: true, profile: profile };
  }

  function rename(store, id, name) {
    const index = ensure(store);
    const profile = index.profiles.find(function (p) { return p.id === id; });
    if (!profile) return { ok: false, reason: 'missing' };
    profile.name = cleanName(name, profile.name);
    writeIndex(store, index);
    return { ok: true, profile: profile };
  }

  /*
   * Park the current player and unpark another. The caller reloads the page after,
   * because every part of the game read its key when it started.
   *
   * Order matters, so a failure part way never loses anyone: the current player is
   * parked first, and only once that has been written are their keys overwritten.
   */
  function switchTo(store, id, now) {
    const index = ensure(store, now);
    if (id === index.active) return { ok: true, same: true };
    const next = index.profiles.find(function (p) { return p.id === id; });
    if (!next) return { ok: false, reason: 'missing' };
    const current = index.profiles.find(function (p) { return p.id === index.active; });

    if (!put(store, PARKED_PREFIX + current.id, JSON.stringify(snapshot(store)))) {
      return { ok: false, reason: 'storage' };
    }
    const incoming = dataOf(store, next.id);
    if (!restore(store, incoming)) {
      /* Put the current player back as they were, and leave everything else alone. */
      restore(store, dataOf(store, current.id));
      put(store, PARKED_PREFIX + current.id, null);
      return { ok: false, reason: 'storage' };
    }
    put(store, PARKED_PREFIX + next.id, null);
    current.played = now || current.played;
    next.played = now || next.played;
    index.active = next.id;
    writeIndex(store, index);
    return { ok: true, profile: next };
  }

  /* Delete a parked profile. The one being played cannot be deleted from under itself. */
  function remove(store, id) {
    const index = ensure(store);
    if (id === index.active) return { ok: false, reason: 'active' };
    const at = index.profiles.findIndex(function (p) { return p.id === id; });
    if (at < 0) return { ok: false, reason: 'missing' };
    index.profiles.splice(at, 1);
    put(store, PARKED_PREFIX + id, null);
    writeIndex(store, index);
    return { ok: true };
  }

  /* Overwrite the player being played with a save file's data. The caller reloads. */
  function replaceActive(store, data) {
    const clean = cleanData(data);
    if (!clean) return { ok: false, reason: 'bad' };
    const before = snapshot(store);
    if (!restore(store, clean)) {
      restore(store, before);
      return { ok: false, reason: 'storage' };
    }
    return { ok: true };
  }

  /* ---------------------------------------------------------------- summaries */

  /*
   * What a profile card shows, read straight from the stored text. `deps` lends the
   * modules that know how to count: { ranks, achievements, creature, starsMax }, any of
   * which may be missing, in which case that line is simply left out.
   */
  function summarise(data, deps) {
    const d = deps || {};
    const progress = parseJson(data && data['splice.progress.v1']) || {};
    const out = {
      started: !!(data && data['splice.progress.v1']),
      xp: 0, stars: 0, starsMax: d.starsMax || null,
      rank: null, achievements: 0, achievementsMax: null,
      creatures: 0, creaturesMax: null, mascot: null, kept: 0, hat: null,
    };
    if (typeof progress.xp === 'number' && isFinite(progress.xp) && progress.xp > 0) {
      out.xp = Math.floor(progress.xp);
    }
    if (progress.stars && typeof progress.stars === 'object') {
      for (const key of Object.keys(progress.stars)) {
        const n = Math.floor(progress.stars[key]);
        if (isFinite(n) && n > 0) out.stars += Math.min(3, n);
      }
    }
    if (progress.badges && typeof progress.badges === 'object') {
      const known = d.achievements ? new Set(d.achievements.ACHIEVEMENTS.map(function (a) { return a.id; })) : null;
      for (const key of Object.keys(progress.badges)) {
        if (progress.badges[key] && (!known || known.has(key))) out.achievements++;
      }
    }
    if (d.achievements) out.achievementsMax = d.achievements.ACHIEVEMENTS.length;
    if (d.ranks) out.rank = d.ranks.rankFor(out.xp).name || null;

    const book = parseJson(data && data['splice.bestiary.v1']);
    if (book && typeof book === 'object') {
      let best = null;
      for (const key of Object.keys(book)) {
        const entry = book[key];
        if (!entry || typeof entry !== 'object') continue;
        out.creatures++;
        const count = typeof entry.count === 'number' ? entry.count : 1;
        if (entry.creature && typeof entry.creature === 'object' && (!best || count > best.count)) {
          best = { count: count, creature: entry.creature };
        }
      }
      if (d.creature) out.creatures = d.creature.progress(book).found;
      out.mascot = best ? best.creature : null;
    }
    if (d.creature) out.creaturesMax = d.creature.progress({}).total;

    const shelf = parseJson(data && data['splice.shelf.v1']);
    const entries = Array.isArray(shelf) ? shelf : shelf && Array.isArray(shelf.entries) ? shelf.entries : [];
    out.kept = entries.length;

    const hat = data && data['splice.hat.v1'];
    out.hat = typeof hat === 'string' && /^[a-z0-9-]{1,24}$/.test(hat) ? hat : null;
    return out;
  }

  /* ---------------------------------------------------------------- the save file */

  function exportFile(store, id, now) {
    const index = ensure(store, now);
    const profile = index.profiles.find(function (p) { return p.id === (id || index.active); });
    if (!profile) return null;
    return JSON.stringify({
      format: FILE_FORMAT,
      version: FILE_VERSION,
      name: profile.name,
      exported: now || null,
      data: dataOf(store, profile.id),
    }, null, 1);
  }

  /* A file name a player will recognise in their downloads. */
  function fileName(name, now) {
    const slug = cleanName(name, 'player').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'player';
    const day = typeof now === 'string' ? now.slice(0, 10) : '';
    return 'splice-' + slug + (day ? '-' + day : '') + '.json';
  }

  /*
   * Read a save file. Returns { ok: true, name, data } or { ok: false, reason }, where
   * reason is one a player can be told: 'big', 'unreadable', 'not-splice', 'newer',
   * 'empty' or 'damaged'.
   */
  function parseFile(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'unreadable' };
    if (text.length > FILE_MAX_CHARS) return { ok: false, reason: 'big' };
    const file = parseJson(text);
    if (!file || typeof file !== 'object') return { ok: false, reason: 'unreadable' };
    if (file.format !== FILE_FORMAT) return { ok: false, reason: 'not-splice' };
    if (typeof file.version !== 'number' || file.version > FILE_VERSION) return { ok: false, reason: 'newer' };
    const data = cleanData(file.data);
    const held = data ? Object.keys(data).filter(function (k) { return k !== migrate.VERSION_KEY; }) : [];
    if (!held.length) return { ok: false, reason: 'empty' };
    /* Saved by a newer game: this one cannot know what its keys mean. */
    if (migrate.isNewer(data)) return { ok: false, reason: 'newer' };
    /* The progress record is the one the game cannot do without. It must be an object. */
    if (data['splice.progress.v1'] !== undefined) {
      const progress = parseJson(data['splice.progress.v1']);
      if (!progress || typeof progress !== 'object' || Array.isArray(progress)) {
        return { ok: false, reason: 'damaged' };
      }
    }
    return { ok: true, name: cleanName(file.name, 'Imported'), data: data };
  }

  const REASONS = Object.freeze({
    big: 'That file is far too big to be a Splice save.',
    unreadable: 'That file could not be read. Is it the .json file Splice saved?',
    'not-splice': 'That file is not a Splice save.',
    newer: 'That save comes from a newer Splice. Update the game and try again.',
    empty: 'That save has no progress in it.',
    damaged: 'That save is damaged, so it was left alone.',
    full: 'There is room for ' + MAX_PROFILES + ' players. Delete one to make room.',
    storage: 'The browser would not store it. It may be full, or in private mode.',
    active: 'You cannot delete the player you are playing as. Switch first.',
    missing: 'That player is not here any more.',
    bad: 'That save could not be used.',
  });

  return {
    PLAYER_KEYS: PLAYER_KEYS,
    DEVICE_KEYS: DEVICE_KEYS,
    INDEX_KEY: INDEX_KEY,
    PARKED_PREFIX: PARKED_PREFIX,
    MAX_PROFILES: MAX_PROFILES,
    NAME_MAX: NAME_MAX,
    FILE_FORMAT: FILE_FORMAT,
    FILE_VERSION: FILE_VERSION,
    REASONS: REASONS,
    cleanName: cleanName,
    upgradeAll: upgradeAll,
    ensure: ensure,
    active: active,
    snapshot: snapshot,
    dataOf: dataOf,
    create: create,
    rename: rename,
    switchTo: switchTo,
    remove: remove,
    replaceActive: replaceActive,
    summarise: summarise,
    exportFile: exportFile,
    fileName: fileName,
    parseFile: parseFile,
  };
});
