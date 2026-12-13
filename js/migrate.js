/*
 * Splice: the whole-save version, and the steps that bring an old save up to date.
 *
 * A player's save is spread over many storage keys (the list is PLAYER_KEYS in
 * js/profiles.js). Each key's owner reads it defensively, but nothing said which
 * shape the save as a whole was in, so a change that touched two keys at once had no
 * safe place to happen. This file is that place.
 *
 * The version lives in its own player key, VERSION_KEY, so it travels with the player:
 * it is parked with them, exported in their save file and brought back on import. A
 * save with no version is version 0, which is every save made before this file.
 *
 * To change the save's shape: add a step to STEPS whose `to` is SAVE_VERSION + 1, and
 * raise SAVE_VERSION. A step takes the player's data (key -> raw stored text) and
 * returns the new data; a key it leaves out is deleted. Steps must cope with any key
 * missing or broken, since a hand-edited save file can hold anything.
 *
 * Pure: no window, no document, no storage. js/profiles.js applies it to the store.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.migrate = api;
  }
})(function () {
  'use strict';

  const VERSION_KEY = 'splice.save.v1';

  /*
   * Version 1 is the first stamped save. It changes nothing: every key already loads
   * as it is, so the step only marks the save as known.
   */
  const STEPS = Object.freeze([
    { to: 1, run: function (data) { return data; } },
  ]);

  const SAVE_VERSION = STEPS[STEPS.length - 1].to;

  /* The version a player's data says it is: 0 when unstamped or unreadable. */
  function versionOf(data) {
    const raw = data && data[VERSION_KEY];
    if (typeof raw !== 'string' || !/^\d{1,6}$/.test(raw)) return 0;
    return Number(raw);
  }

  /*
   * Bring one player's data up to date. Returns { data, from, to, changed }. A save
   * from a newer game is handed back untouched (changed false), so an older copy of
   * the game never rewrites what it does not understand. `steps` is for the tests.
   */
  function upgrade(data, steps) {
    const list = steps || STEPS;
    const latest = list.length ? list[list.length - 1].to : 0;
    const from = versionOf(data);
    let out = Object.assign({}, data || {});
    if (from >= latest) return { data: out, from: from, to: from, changed: false };
    for (const step of list) {
      if (step.to <= from) continue;
      const next = step.run(Object.assign({}, out));
      out = next && typeof next === 'object' ? next : out;
    }
    out[VERSION_KEY] = String(latest);
    return { data: out, from: from, to: latest, changed: true };
  }

  /* True when this game is too old to read the data. */
  function isNewer(data) {
    return versionOf(data) > SAVE_VERSION;
  }

  return {
    VERSION_KEY: VERSION_KEY,
    SAVE_VERSION: SAVE_VERSION,
    STEPS: STEPS,
    versionOf: versionOf,
    upgrade: upgrade,
    isNewer: isNewer,
  };
});
