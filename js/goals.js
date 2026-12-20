/*
 * Six short goals, in order. Each is a question put to the circuit, never to the
 * player's chemical buttons: a goal runs the circuit itself, under the conditions it
 * cares about, so it cannot be passed by leaving a switch in the right position.
 *
 * Pure, in the same way as the engine: it touches nothing in the browser.
 * `run(chemicals)` is handed in by the caller.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.goals = api;
  }
})(function () {
  'use strict';

  /* Bright enough to see across the room; dark enough to call it off. */
  const LIT = 200;
  const DARK = 30;
  const lit = (result, name) => (result.litFinal && result.litFinal[name]) || 0;

  const GOALS = [
    {
      id: 'green',
      text: 'Make the cell glow green.',
      check: (run) => lit(run({}), 'GFP') >= LIT,
    },
    {
      id: 'red',
      text: 'Now make it red, with no green.',
      check: (run) => { const r = run({}); return lit(r, 'RFP') >= LIT && lit(r, 'GFP') < DARK; },
    },
    {
      id: 'dim',
      text: 'Make a faint green. Turn the volume down.',
      check: (run) => { const g = lit(run({}), 'GFP'); return g >= 40 && g <= 150; },
    },
    {
      id: 'both',
      text: 'Make green and red in one cell.',
      check: (run) => { const r = run({}); return lit(r, 'GFP') >= 100 && lit(r, 'RFP') >= 100; },
    },
    {
      id: 'switch',
      text: 'Make it green only when milk sugar is in.',
      check: (run) => lit(run({ IPTG: 1 }), 'GFP') >= LIT && lit(run({}), 'GFP') < DARK,
    },
    {
      id: 'inverter',
      text: 'Now the other way: milk sugar turns it off.',
      check: (run) => lit(run({}), 'GFP') >= LIT && lit(run({ IPTG: 1 }), 'GFP') < DARK,
    },
  ];

  /* The first goal not yet done, or null when they are all done. */
  function current(done) {
    return GOALS.find((g) => !(done || []).includes(g.id)) || null;
  }

  /* Which goals this circuit passes. Checked all at once, so a goal can be met early. */
  function passing(run) {
    return GOALS.filter((g) => {
      try { return g.check(run); } catch (e) { return false; }
    }).map((g) => g.id);
  }

  return { GOALS: GOALS, current: current, passing: passing, LIT: LIT, DARK: DARK };
});
