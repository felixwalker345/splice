/*
 * Splice: chaos events. Plain data and small pure functions. Nothing here touches the
 * DOM.
 *
 * A chaos event is a surprise that strikes part way through a run: a virus, a heat
 * shock, a sugar rush. Each one is a timed change to the model's rate constants or to
 * the chemicals in the cell, handed to engine.simulate as its events option, so the
 * maths is the same maths and the change is plain to read.
 *
 * A circuit survives when every reporter that glows in a calm run of the same construct
 * and chemicals still glows, above the ON line, at the end of the chaotic one. A run in
 * which nothing glows has nothing to lose, so chaos leaves it alone.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.chaos = api;
  }
})(function () {
  'use strict';

  /*
   * The events. from and to are simulated minutes inside the 240 minute run; scale and
   * add follow engine.simulate's events option. They all end well before the run does,
   * so a circuit has time to recover, and how far it recovers is the test.
   *
   * The numbers are tuned so that the strong, simple answer to every lesson survives all
   * three, while a lean answer that only just clears 300 AU does not. That makes chaos a
   * trade against the light load star: robustness costs load.
   */
  const EVENTS = Object.freeze([
    Object.freeze({
      id: 'virus',
      name: 'Virus',
      mark: '✶',
      warn: 'A virus got in!',
      desc: 'A virus takes over the ribosomes, so the cell makes protein at a fifth of the usual pace for 50 minutes.',
      from: 150,
      to: 200,
      scale: Object.freeze({ ktl: 0.2 }),
      add: null,
    }),
    Object.freeze({
      id: 'heat',
      name: 'Heat shock',
      mark: '≋',
      warn: 'Heat shock!',
      desc: 'The cell overheats, and its proteins unfold and get cleared five times as fast for an hour.',
      from: 140,
      to: 200,
      scale: Object.freeze({ kdp: 5 }),
      add: null,
    }),
    Object.freeze({
      id: 'sugar',
      name: 'Sugar rush',
      mark: '◇',
      warn: 'Sugar rush!',
      desc: 'A flood of sugar. The cell grows in a rush, so its proteins thin out two and a half times as fast, and any sugar switch gets a jolt.',
      from: 150,
      to: 200,
      scale: Object.freeze({ kdp: 2.5 }),
      add: Object.freeze({ arabinose: 0.5 }),
    }),
  ]);

  function eventById(id) {
    return EVENTS.find(function (e) { return e.id === id; }) || null;
  }

  /* One event, chosen with the random source given, which returns [0, 1). */
  function pick(random) {
    const r = typeof random === 'function' ? random() : Math.random();
    const i = Math.min(EVENTS.length - 1, Math.max(0, Math.floor(r * EVENTS.length)));
    return EVENTS[i];
  }

  /* The events option for engine.simulate, for one chaos event. */
  function simEvents(event) {
    if (!event) return [];
    return [{ from: event.from, to: event.to, scale: event.scale || {}, add: event.add || null }];
  }

  /* The reporters that read ON in a run, by protein name. */
  function litReporters(result, onAbove) {
    if (!result || !result.genes) return [];
    const out = [];
    for (const gene of result.genes) {
      const name = gene.protein;
      if (!gene.cds.reporter || out.indexOf(name) !== -1) continue;
      if ((result.final[name] || 0) > onAbove) out.push(name);
    }
    return out;
  }

  /*
   * Judge a chaotic run against a calm run of the same construct and chemicals.
   * Returns { applies, survived, lit, lost, levels }. applies is false when nothing
   * glowed in the calm run, and then survived is false too, because nothing was tested.
   */
  function judge(calm, chaotic, onAbove) {
    const lit = litReporters(calm, onAbove);
    const lost = lit.filter(function (name) {
      return !((chaotic && chaotic.final && chaotic.final[name]) > onAbove);
    });
    const levels = Object.create(null);
    for (const name of lit) {
      levels[name] = {
        calm: calm.final[name],
        chaos: chaotic && chaotic.final ? chaotic.final[name] || 0 : 0,
        low: lowest(chaotic, name),
      };
    }
    return {
      applies: lit.length > 0,
      survived: lit.length > 0 && lost.length === 0,
      lit: lit,
      lost: lost,
      levels: levels,
    };
  }

  /* The lowest level a protein fell to over the run, after it first rose. */
  function lowest(result, name) {
    if (!result || !result.series || !result.series[name]) return 0;
    const s = result.series[name];
    let peak = 0;
    let low = Infinity;
    for (const v of s) {
      if (v > peak) peak = v;
      else if (v < peak && v < low) low = v;
    }
    return low === Infinity ? s[s.length - 1] : low;
  }

  /* True once every event has been survived at least once. */
  function allSurvived(survived) {
    return EVENTS.every(function (e) { return !!(survived && survived[e.id]); });
  }

  return {
    EVENTS: EVENTS,
    eventById: eventById,
    pick: pick,
    simEvents: simEvents,
    litReporters: litReporters,
    judge: judge,
    lowest: lowest,
    allSurvived: allSurvived,
  };
});
