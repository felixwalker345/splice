/*
 * Splice: bring every saved player up to date (js/migrate.js, via js/profiles.js)
 * before any other part of the game reads its key. index.html loads this third,
 * straight after those two, for that reason.
 */
(function () {
  'use strict';
  try {
    if (globalThis.localStorage) globalThis.Splice.profiles.upgradeAll(globalThis.localStorage);
  } catch (e) {
    /* Storage blocked or full: the game's own loaders fall back to a fresh start. */
  }
})();
