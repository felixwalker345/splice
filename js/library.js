/*
 * Splice: the library plate. Build eight variants at once and screen them.
 *
 * A real lab almost never guesses a part strength. It builds a library: the same
 * circuit over and over with a different landing pad, or a different starter, or a
 * different tag, then plates them all out and picks the colony that does what was
 * wanted. The genes stay the same; the knobs around them are varied. That is what
 * this is.
 *
 *   mark a block as "try these"   ->  swapsFor
 *   the plate that makes          ->  combos
 *   what counts as the winner     ->  MEASURES, score
 *   the order they come out in    ->  rank
 *
 * Only the regulatory blocks can be varied: starters, landing pads, stoppers, tags
 * and dials. Swapping a gene for another gene would change what is being measured
 * rather than tune it, so the plate refuses to: a library answers "how hard?", not
 * "which protein?".
 *
 * Pure: nothing here touches the page or the store, and nothing here runs the model.
 * It is handed the runs and reads them, exactly as js/measures.js is. The running and
 * the drawing belong to the view beside it.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), measures: require('./measures.js') }
    : { parts: globalThis.Splice.parts, measures: globalThis.Splice.measures };
  const api = factory(deps.parts, deps.measures);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.library = api;
  }
})(function (parts, measures) {
  'use strict';

  const { getPart } = parts;

  /* The most dishes one plate holds. Eight is what fits on the bench and in the head. */
  const PLATE = 8;

  /* The block types a library may vary, and what each is called on the plate. */
  const VARIES = Object.freeze({
    promoter: 'starter',
    rbs: 'landing pad',
    terminator: 'stopper',
    tag: 'tag',
    tune: 'dial',
  });

  /* ------------------------------------------------------------- the slots */

  /*
   * Which blocks of a construct could be varied, and what they could be varied to.
   * `owned` is the parts the player has; a slot is only offered when there are at
   * least two things to put in it, since a slot with one choice is not a library.
   *
   * The alternatives keep the order the parts list has them in, which is weakest
   * first for the Anderson starters and the landing pads: a plate then reads left to
   * right as quiet to loud.
   */
  /* What a starter listens for: the shape of its regulation, and what switches it. */
  function kindOf(part) {
    const reg = part.regulation || {};
    return [reg.kind || 'constitutive', reg.blocker || reg.activator || reg.sense || ''].join(':');
  }

  function swapsFor(construct, owned) {
    const have = new Set(owned || []);
    const slots = [];
    (construct || []).forEach(function (id, index) {
      const part = getPart(id);
      if (!part || !VARIES[part.type]) return;
      const options = [];
      for (const other of parts.PARTS) {
        if (other.type !== part.type) continue;
        if (other.id !== id && !have.has(other.id)) continue;
        /*
         * A starter is only swapped for one that listens for the same thing. Putting
         * an always-on starter where a switch was does not tune the circuit, it makes
         * a different circuit, and the plate would be comparing two different answers.
         */
        if (part.type === 'promoter' && kindOf(other) !== kindOf(part)) continue;
        options.push(other.id);
      }
      if (options.length < 2) return;
      slots.push({
        index: index,
        id: id,
        type: part.type,
        what: VARIES[part.type],
        options: options,
      });
    });
    return slots;
  }

  /* --------------------------------------------------------- the variants */

  /*
   * Every combination of the choices made, in order, capped at one plate. The first
   * dish is always the construct as it stands, when that construct is one of the
   * combinations, so the plate shows what varying it actually bought.
   */
  /*
   * What a part is called on a plate: its own name with the family stripped off the
   * front, the way the drawer shows a family of parts ("Volume, strong" -> "strong"),
   * so a row of eight dishes reads as strong / medium / weak rather than as the same
   * three words over and over.
   */
  function tagOf(id, naming) {
    const part = getPart(id);
    if (!part) return id;
    const full = (naming === 'lab' ? part.lab : part.plain) || part.lab || part.plain || id;
    const cut = full.search(/[,:]/);
    return cut === -1 ? full : full.slice(cut + 1).trim();
  }

  function combos(construct, picks, limit, naming) {
    const cap = typeof limit === 'number' && limit > 0 ? limit : PLATE;
    const slots = Object.keys(picks || {})
      .map(function (key) { return Number(key); })
      .filter(function (index) {
        return Number.isInteger(index) && index >= 0 && index < construct.length &&
          Array.isArray(picks[index]) && picks[index].length > 0;
      })
      .sort(function (a, b) { return a - b; });

    if (!slots.length) return { dishes: [], total: 0, slots: [] };

    let rows = [{}];
    let total = 1;
    for (const index of slots) {
      const choices = picks[index];
      total *= choices.length;
      const next = [];
      for (const row of rows) {
        for (const id of choices) {
          const copy = Object.assign({}, row);
          copy[index] = id;
          next.push(copy);
        }
      }
      rows = next;
    }

    /* The construct as it stands goes first, so the plate has a "before" in it. */
    rows.sort(function (a, b) {
      const sameA = slots.every(function (i) { return a[i] === construct[i]; });
      const sameB = slots.every(function (i) { return b[i] === construct[i]; });
      return (sameB ? 1 : 0) - (sameA ? 1 : 0);
    });

    const dishes = rows.slice(0, cap).map(function (choice, n) {
      const ids = construct.slice();
      for (const index of slots) ids[index] = choice[index];
      return {
        n: n,
        ids: ids,
        choice: choice,
        label: slots.map(function (index) {
          return tagOf(choice[index], naming);
        }).join(' \u00b7 '),
        same: slots.every(function (i) { return choice[i] === construct[i]; }),
      };
    });

    return { dishes: dishes, total: total, slots: slots, over: Math.max(0, total - dishes.length) };
  }

  /* --------------------------------------------------------- the measures */

  /*
   * What the plate is screened for. `off` says whether the measure needs a second run
   * of each variant with nothing poured in, which doubles the screening time and is
   * only asked for when the measure is about a switch. `better` is which way is good.
   */
  const MEASURES = Object.freeze([
    Object.freeze({
      id: 'brightest', name: 'Brightest', off: false, better: 'high',
      blurb: 'The most light at the end of the run.',
    }),
    Object.freeze({
      id: 'switch', name: 'Biggest switch', off: true, better: 'high',
      blurb: 'The widest gap between switched on and left alone.',
    }),
    Object.freeze({
      id: 'quickest', name: 'Quickest', off: false, better: 'low',
      blurb: 'Soonest to most of the way there. Dark dishes do not count.',
    }),
    Object.freeze({
      id: 'lean', name: 'Leanest that works', off: false, better: 'low',
      blurb: 'The least load on the cell, of the ones still bright enough.',
    }),
  ]);

  function measureById(id) {
    for (const m of MEASURES) if (m.id === id) return m;
    return MEASURES[0];
  }

  /* Bright enough to count as working, for the lean measure. */
  const WORKS = 200;

  function finalOf(run, name) {
    if (!run || !run.final) return 0;
    const value = run.final[name];
    return typeof value === 'number' ? value : 0;
  }

  /*
   * Read one dish. `runs` is { on, off }: the run in the conditions on the bench, and
   * (for a switch) the same construct with nothing poured in. `reporter` is the
   * protein being watched.
   *
   * Returns { value, text, ok }. `value` is always "more is the number", whichever
   * way the measure runs; `ok` is false for a dish that cannot be ranked at all,
   * which goes to the back of the plate rather than pretending to a score.
   */
  function score(measureId, runs, reporter) {
    const measure = measureById(measureId);
    const on = runs && runs.on;
    const level = finalOf(on, reporter);
    if (measure.id === 'brightest') {
      return { value: level, text: Math.round(level) + ' AU', ok: true };
    }
    if (measure.id === 'switch') {
      const reading = measures.leak(on, runs && runs.off, reporter);
      if (!reading || !isFinite(reading.ratio)) {
        return { value: 0, text: 'nothing to compare', ok: false };
      }
      return {
        value: reading.ratio,
        text: '×' + (reading.ratio >= 10 ? Math.round(reading.ratio) : reading.ratio.toFixed(1)),
        ok: level > 1,
      };
    }
    if (measure.id === 'quickest') {
      const time = measures.responseTime(on, reporter);
      if (time === null) return { value: 0, text: 'never got going', ok: false };
      return { value: time, text: Math.round(time) + ' min', ok: true };
    }
    /* lean */
    const load = on && typeof on.load === 'number' ? on.load : 0;
    if (!(level >= WORKS)) {
      return { value: load, text: 'too dark', ok: false };
    }
    return { value: load, text: load.toFixed(2), ok: true };
  }

  /*
   * The plate in order, best first. Dishes that could not be ranked keep their place
   * at the back in the order they were made, so the plate never shuffles for no
   * reason. Every row gets `place` (1 for the winner) and `best`.
   */
  function rank(rows, measureId) {
    const measure = measureById(measureId);
    const sign = measure.better === 'low' ? 1 : -1;
    const out = rows.slice().sort(function (a, b) {
      const aOk = a.score && a.score.ok;
      const bOk = b.score && b.score.ok;
      if (aOk !== bOk) return aOk ? -1 : 1;
      if (!aOk) return a.n - b.n;
      const d = sign * (a.score.value - b.score.value);
      if (d !== 0) return d;
      return a.n - b.n;
    });
    out.forEach(function (row, i) {
      row.place = i + 1;
      row.best = i === 0 && !!(row.score && row.score.ok);
    });
    return out;
  }

  /*
   * One line about what the plate found, for the player who reads nothing else. Needs
   * the ranked rows. <= 12 words after the measure's name, by the word budget.
   */
  function summary(rows, measureId) {
    const ranked = rows.filter(function (r) { return r.score && r.score.ok; });
    if (!ranked.length) return 'Nothing on the plate worked.';
    const best = ranked[0];
    if (ranked.length === 1) return 'One dish worked: ' + best.score.text + '.';
    const worst = ranked[ranked.length - 1];
    const measure = measureById(measureId);
    const gap = measure.better === 'low'
      ? (worst.score.value > 0 && best.score.value > 0
        ? (worst.score.value / best.score.value).toFixed(1) : null)
      : (best.score.value > 0 && worst.score.value > 0
        ? (best.score.value / worst.score.value).toFixed(1) : null);
    if (!gap || gap === '1.0') return 'Best: ' + best.score.text + '. The plate is even.';
    return 'Best ' + best.score.text + ', worst ' + worst.score.text +
      ': ×' + gap + ' apart.';
  }

  return {
    PLATE: PLATE,
    VARIES: VARIES,
    MEASURES: MEASURES,
    WORKS: WORKS,
    measureById: measureById,
    tagOf: tagOf,
    swapsFor: swapsFor,
    combos: combos,
    score: score,
    rank: rank,
    summary: summary,
  };
});
