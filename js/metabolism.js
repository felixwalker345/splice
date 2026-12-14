/*
 * Splice: the factory inside the cell. Pure functions only.
 *
 * A reporter gene makes one protein and you read its level off a meter. An enzyme
 * makes nothing you can read: it takes one molecule and hands back another, and the
 * only way to see what it did is to look at what the cell is full of. Put five of
 * them in a row and the cell stops being a lamp and becomes a factory, turning
 * something it already has into something nobody has ever asked it for.
 *
 * Nothing here knows the name of a pathway. It is handed the enzymes a run happened
 * to express, joins them up by what they take and what they make, and integrates the
 * pools forward. So:
 *
 *   - a missing step shows up as the molecule in front of it piling up, not as an
 *     error message;
 *   - two enzymes that want the same molecule share it, in proportion to how fast
 *     each is working, which is exactly how a real branch point behaves;
 *   - a step that happens on its own (parts.SPONTANEOUS) carries on happening, so a
 *     chain with a hole in it still makes something, usually the wrong colour;
 *   - a molecule that poisons the cell (toxicAbove) slows the whole works down,
 *     so building the first enzyme too strongly makes less dye, not more.
 *
 * Each reaction goes at
 *
 *   v = kcat * (E / enzymeAt) * S / (Km + S) * throttle
 *
 * which is Michaelis and Menten (1913) with the enzyme level written as a share of a
 * full 500 AU, and throttle the tax a poisoned cell pays. Pools are in AU, time in
 * minutes, and the step is parts.CONSTANTS.batchStep.
 *
 * Depends on js/parts.js and nothing else: no window, no document, no clock.
 */
(function (factory) {
  'use strict';
  const parts =
    typeof module === 'object' && module.exports
      ? require('./parts.js')
      : globalThis.Splice.parts;
  const api = factory(parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.metabolism = api;
  }
})(function (parts) {
  'use strict';

  const { CONSTANTS, METABOLITES, SPONTANEOUS, INDUCERS } = parts;

  function metabolite(id) {
    return METABOLITES[id] || null;
  }

  /* -------------------------------------------------------------- the chain */

  /*
   * The reactions a cell can run, from the enzymes it is expressing.
   *
   * `enzymes` is the list engine.outcomes() hands over: one entry per enzyme part, with
   * the level of its protein at the end of the run. An enzyme with a second job (VioC
   * finishes both cores) contributes both. Spontaneous steps are always in the list,
   * with no enzyme behind them.
   */
  function reactions(enzymes) {
    const out = [];
    for (const entry of enzymes || []) {
      const effect = entry.effect || {};
      if (effect.kind !== 'enzyme') continue;
      const jobs = [effect];
      if (effect.also) jobs.push(effect.also);
      for (const job of jobs) {
        if (!metabolite(job.from) || !metabolite(job.to)) continue;
        out.push({
          part: entry.part,
          protein: entry.protein,
          level: Math.max(0, entry.level || 0),
          from: job.from,
          to: job.to,
          kcat: job.kcat,
          km: job.km,
          /* How many of the molecule in front it takes for each one it makes. VioB
             couples two imines into one pair, so that step costs twice. */
          takes: job.takes || 1,
          spontaneous: false,
        });
      }
    }
    for (const step of SPONTANEOUS) {
      out.push({
        part: null, protein: null, level: 0,
        from: step.from, to: step.to, rate: step.rate, note: step.note, takes: 1,
        spontaneous: true,
      });
    }
    return out;
  }

  /* How much of each molecule the cell is handed for free, each minute. */
  function supplies(chemicals) {
    const chems = chemicals || {};
    const out = Object.create(null);
    for (const id of Object.keys(METABOLITES)) {
      const m = METABOLITES[id];
      let rate = m.supply || 0;
      if (m.fedBy) {
        const poured = Math.max(0, chems[m.fedBy] || 0);
        rate += poured * (m.perUnit || 0);
      }
      if (rate > 0) out[id] = rate;
    }
    return out;
  }

  /* ------------------------------------------------------------- the batch */

  /*
   * Run the factory forward and see what comes out.
   *
   *   enzymes    one entry per enzyme part, with its protein level at the end of the run
   *   chemicals  what is in the dish, so a feedstock on the dials raises the supply
   *   minutes    how long the batch runs (the run's own length, by default)
   *
   * Protein levels are taken as settled: the pathway is solved against the cell the
   * circuit ended up as, which is the same thing the glow is read off. The result is
   * everything a player needs to see the works:
   *
   *   pools      what the cell is holding at the end, per molecule
   *   peak       the most it ever held of each, which is what poisons it
   *   made       AU of each molecule made over the whole batch
   *   flow       per reaction, how fast it ran at the end and how much it carried
   *   products   the sellable ends, biggest first, each with its share of the lot
   *   main       the biggest product, or null for a cell that made nothing
   *   purity     the main product's share, 0 to 1. The score a dye order is judged on
   *   worth      coins the batch would fetch, at each product's own price
   *   toxic      molecules that went over the line, worst first
   *   throttle   how hard the cell was working by the end, 1 being unpoisoned
   *   blocked    molecules piling up with nothing to take them on: the missing steps
   */
  function batch(options) {
    const opts = options || {};
    const steps = reactions(opts.enzymes);
    const feed = supplies(opts.chemicals);
    const minutes = opts.minutes === undefined ? CONSTANTS.tEnd : opts.minutes;
    const dt = opts.dt || CONSTANTS.batchStep;
    const full = CONSTANTS.enzymeAt;

    const pools = Object.create(null);
    const peak = Object.create(null);
    const made = Object.create(null);
    for (const id of Object.keys(METABOLITES)) {
      pools[id] = 0;
      peak[id] = 0;
      made[id] = 0;
    }
    const carried = steps.map(function () { return 0; });
    const rateNow = steps.map(function () { return 0; });

    let throttle = 1;
    const wanted = new Array(steps.length);

    for (let t = 0; t < minutes - 1e-9; t += dt) {
      /*
       * How poisoned the cell is, from what it is holding right now. A molecule over
       * its line taxes everything, the supply included: a sick cell neither feeds its
       * pathway nor runs it. One line of arithmetic, and it is what makes an
       * unbalanced chain worse than a weak one.
       */
      let over = 0;
      for (const id of Object.keys(METABOLITES)) {
        const limit = METABOLITES[id].toxicAbove;
        if (limit && pools[id] > limit) over += (pools[id] - limit) / limit;
      }
      throttle = 1 / (1 + over);

      /* What each reaction would like to do this step. */
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const s = pools[step.from];
        let v;
        if (step.spontaneous) v = step.rate * s;
        else v = step.kcat * (step.level / full) * (s / (step.km + s));
        v *= throttle;
        wanted[i] = v > 0 ? v : 0;
      }

      /*
       * Nothing may take out more than there is. Where two enzymes want the same
       * molecule and between them want more than the pool holds, both are scaled back
       * by the same factor, so the split stays in proportion to how fast each was
       * going. That is the branch point: VioD and VioC pulling on the same core.
       */
      for (const id of Object.keys(METABOLITES)) {
        let asked = 0;
        for (let i = 0; i < steps.length; i++) if (steps[i].from === id) asked += wanted[i] * steps[i].takes;
        asked += (METABOLITES[id].drain || 0) * pools[id];
        const have = pools[id] + (feed[id] || 0) * throttle * dt;
        if (asked * dt > have && asked > 0) {
          const scale = have / (asked * dt);
          for (let i = 0; i < steps.length; i++) if (steps[i].from === id) wanted[i] *= scale;
        }
      }

      for (const id of Object.keys(feed)) {
        const add = feed[id] * throttle * dt;
        pools[id] += add;
        made[id] += add;
      }
      for (let i = 0; i < steps.length; i++) {
        const moved = wanted[i] * dt;
        if (moved <= 0) continue;
        pools[steps[i].from] -= moved * steps[i].takes;
        pools[steps[i].to] += moved;
        made[steps[i].to] += moved;
        carried[i] += moved;
        rateNow[i] = wanted[i];
      }
      /* What the cell takes back for its own business: an amino acid it was always
         going to put in a protein, a building block bound for the membrane. */
      for (const id of Object.keys(METABOLITES)) {
        const drain = METABOLITES[id].drain;
        if (drain) pools[id] -= drain * pools[id] * dt * throttle;
      }
      for (const id of Object.keys(METABOLITES)) {
        if (pools[id] < 0) pools[id] = 0;
        if (pools[id] > peak[id]) peak[id] = pools[id];
      }
    }

    /* ------------------------------------------------------ reading it back */

    const flow = steps.map(function (step, i) {
      return {
        part: step.part,
        protein: step.protein,
        from: step.from,
        to: step.to,
        spontaneous: step.spontaneous,
        rate: rateNow[i],
        carried: carried[i],
      };
    });

    const products = [];
    let total = 0;
    for (const id of Object.keys(METABOLITES)) {
      if (!METABOLITES[id].product) continue;
      /* A product that was made and then taken on by another enzyme does not count
         twice: what is left for sale is what was made less what was taken away. */
      let takenOn = 0;
      for (let i = 0; i < steps.length; i++) if (steps[i].from === id) takenOn += carried[i] * steps[i].takes;
      const left = Math.max(0, made[id] - takenOn);
      if (left <= 0.01) continue;
      products.push({
        id: id,
        plain: METABOLITES[id].plain,
        colour: METABOLITES[id].colour,
        made: left,
        worth: METABOLITES[id].worth || 0,
      });
      total += left;
    }
    products.sort(function (a, b) { return b.made - a.made; });
    for (const product of products) product.share = total > 0 ? product.made / total : 0;

    const toxic = [];
    for (const id of Object.keys(METABOLITES)) {
      const limit = METABOLITES[id].toxicAbove;
      if (!limit || peak[id] <= limit) continue;
      toxic.push({ id: id, plain: METABOLITES[id].plain, peak: peak[id], limit: limit });
    }
    toxic.sort(function (a, b) { return b.peak / b.limit - a.peak / a.limit; });

    /*
     * A pile-up with nowhere to go. Not every full pool is a mistake: the molecule at
     * the end of a chain is meant to sit there. This is the other kind, a molecule
     * with no enzyme and no spontaneous step waiting for it, which is how the panel
     * points at the step that was left out.
     */
    const blocked = [];
    for (const id of Object.keys(METABOLITES)) {
      if (METABOLITES[id].product || METABOLITES[id].supply) continue;
      if (pools[id] < 20) continue;
      const onward = steps.some(function (step) { return step.from === id && (step.spontaneous || step.level > 1); });
      if (!onward) blocked.push({ id: id, plain: METABOLITES[id].plain, pool: pools[id] });
    }
    blocked.sort(function (a, b) { return b.pool - a.pool; });

    const main = products.length ? products[0] : null;
    const worth = products.reduce(function (sum, p) {
      return sum + (p.worth * p.made) / CONSTANTS.yieldFull;
    }, 0);

    return {
      ran: steps.some(function (step) { return !step.spontaneous && step.level > 1; }),
      pools: pools,
      peak: peak,
      made: made,
      flow: flow,
      products: products,
      main: main,
      total: total,
      purity: main && total > 0 ? main.made / total : 0,
      yield: main ? Math.min(1, main.made / CONSTANTS.yieldFull) : 0,
      worth: worth,
      toxic: toxic,
      blocked: blocked,
      throttle: throttle,
      minutes: minutes,
    };
  }

  /* How much of one product a batch made. The wording levels and panels both use. */
  function madeOf(result, id) {
    if (!result || !result.products) return 0;
    const found = result.products.find(function (p) { return p.id === id; });
    return found ? found.made : 0;
  }

  /* That product's share of everything sellable, 0 to 1. */
  function shareOf(result, id) {
    if (!result || !result.total) return 0;
    return madeOf(result, id) / result.total;
  }

  /*
   * The chain as it would be drawn: every molecule the enzymes in play can reach from
   * what the cell supplies, in the order they are reached, with the step that leads to
   * each. Used by the pathway panel, and by nothing in the model.
   */
  function chainOf(flow) {
    const steps = (flow || []).filter(function (f) { return f.spontaneous ? f.carried > 0.01 : true; });
    const starts = Object.keys(METABOLITES).filter(function (id) { return METABOLITES[id].supply; });
    const seen = Object.create(null);
    const order = [];
    const queue = starts.slice();
    while (queue.length) {
      const id = queue.shift();
      if (seen[id]) continue;
      seen[id] = true;
      order.push(id);
      for (const step of steps) if (step.from === id && !seen[step.to]) queue.push(step.to);
    }
    const reached = order.filter(function (id) {
      if (METABOLITES[id].supply) return steps.some(function (s) { return s.from === id; });
      return true;
    });
    /* The jars at the end: a branch reaches two products at once, and a row that ends
       in them reads as a chain rather than as a list with the ends buried in it. */
    return reached.filter(function (id) { return !METABOLITES[id].product; })
      .concat(reached.filter(function (id) { return METABOLITES[id].product; }));
  }

  /* Every feedstock on the dials, for the bench to draw a dial for. */
  function feedstocks() {
    return Object.keys(INDUCERS)
      .filter(function (id) { return INDUCERS[id].kind === 'feed'; })
      .map(function (id) { return INDUCERS[id]; });
  }

  return {
    METABOLITES: METABOLITES,
    reactions: reactions,
    supplies: supplies,
    batch: batch,
    madeOf: madeOf,
    shareOf: shareOf,
    chainOf: chainOf,
    feedstocks: feedstocks,
  };
});
