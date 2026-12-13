/*
 * Splice: named actions. Each screen registers what opens it under a name, and the
 * walkable lab (or a key, or a box's button) runs it by that name.
 *
 * This replaces the old one-screen lab's row of hidden prop buttons, which the room
 * used to click on the player's behalf. The names are the old button ids
 * ('shop-open', 'to-map', ...), so js/world.js props and js/onboarding.js gates
 * keep working unchanged. A guard can refuse a run, which is how a feature that has
 * not opened yet says "not yet".
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.actions = api;
  }
})(function () {
  'use strict';

  const handlers = new Map();
  const guards = [];

  /* Name what opens a screen. A second register replaces the first. */
  function register(name, fn) {
    if (typeof fn === 'function') handlers.set(name, fn);
  }

  /* A guard is asked before every run; returning false stops it. */
  function guard(fn) {
    if (typeof fn === 'function') guards.push(fn);
  }

  /* Run an action by name. False when nothing is registered or a guard said no. */
  function run(name) {
    const fn = handlers.get(name);
    if (!fn) return false;
    for (const g of guards) if (g(name) === false) return false;
    fn();
    return true;
  }

  function has(name) { return handlers.has(name); }

  return { register: register, guard: guard, run: run, has: has };
});
