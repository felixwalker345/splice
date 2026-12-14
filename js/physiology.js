/*
 * Splice: what the cell can afford. Pure functions only.
 *
 * A cell is not a bench with an unlimited supply of parts on it. It is a fixed
 * amount of protein, made once per generation, and everything it does has to come
 * out of that one pot. Divide the pot three ways:
 *
 *   Q  the housekeeping half it can never touch - the membrane, the walls, the
 *      machinery of being alive at all. Call it 45 per cent and leave it alone.
 *   R  the ribosomes, which are the protein that makes protein.
 *   X  your circuit.
 *
 * Q + R + X is the whole cell, so R and X share what is left. That is the only
 * assumption in here, and everything else follows from it.
 *
 * Two measured laws tie that share to how fast the cells grow. Scott and Hwa found
 * both by starving E. coli in one direction and drugging its ribosomes in the other
 * (Scott, Gunderson, Mateescu, Zhang & Hwa, "Interdependence of cell growth and gene
 * expression: origins and consequences", Science 330:1099, 2010; the clean two-law
 * form here follows Scott, Klumpp, Mateescu & Hwa, "Emergence of robust growth laws
 * from optimal regulation of ribosome synthesis", Mol Syst Biol 10:747, 2014):
 *
 *   growth = gamma * (R - R0)                 what the ribosomes you have can build
 *   growth = nu    * (max - R - X)            what the food you have can supply
 *
 * gamma is how fast a ribosome works (5.9 per hour, flat out). nu is how good the
 * food is (2.5 per hour on minimal salts, 5.8 in rich broth: their own numbers). R0
 * is the tenth of the ribosomes that sit idle however fast the cells are growing.
 *
 * Solve the two together - the cell sets R where they meet, because any other R
 * wastes either ribosomes or food - and the whole thing collapses to one line:
 *
 *   growth = gamma * nu / (gamma + nu) * (max - R0 - X)
 *
 * Read that again, because it is the point of this file. Growth falls off in a
 * straight line as your circuit takes more of the cell, and reaches zero when your
 * circuit has taken about 48 per cent of it. That straight line is not a model
 * anybody chose. It is what comes out when you force useless protein into a cell and
 * weigh what happens, and it is what the load meter on the bench has been standing
 * in for all along.
 *
 * Two consequences the bench can be played with:
 *
 *   - a circuit that works in rich broth can stop working on poor food, because poor
 *     food means fewer ribosomes means less of everything, your gene included;
 *   - a cell that grows slower dilutes its proteins slower, so taking more of the
 *     cell makes each cell hold MORE of what you asked for while making the culture
 *     as a whole make less of it. That trade is a puzzle in itself.
 *
 * batch() grows a flask rather than a cell, and its four phases are not drawn in:
 * cells out of a stationary flask start with their ribosomes down and have to build
 * them before they can grow, which is a lag; the food runs out on Monod's curve
 * (Monod, "The growth of bacterial cultures", Annu Rev Microbiol 3:371, 1949), which
 * is stationary. Nothing here knows the word "lag" except to report it.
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
    ns.physiology = api;
  }
})(function (parts) {
  'use strict';

  const C = parts.CONSTANTS;

  /* The share of the cell that is up for grabs at all: R and X together. */
  const ROOM = C.phiMax - C.phiR0;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function number(v, fallback) {
    return typeof v === 'number' && isFinite(v) ? v : fallback;
  }

  /*
   * How much the food will support, as the nutritional capacity nu, from how much
   * there is of it. One dial does both jobs - how good the medium is and how much of
   * it is left - because to a cell they are the same question, and it answers on
   * Monod's curve: plenty is plenty, and then it falls away fast at the bottom.
   *
   *   nu = nuRich * food / (foodK + food), scaled so rich broth is nuRich exactly
   *
   * So 1 is broth out of the bottle (5.8 per hour), about 0.08 is minimal salts with
   * one poor sugar in them (2.5 per hour, which is the other end of Scott and Hwa's
   * measurements), and 0 is a flask whose cells have eaten everything.
   */
  function nutrition(food) {
    const f = clamp(number(food, 1), 0, 1);
    return (C.nuRich * f) / (C.foodK + f) * (C.foodK + 1);
  }

  /*
   * What the load the bench already measures costs the cell, as a share of its
   * protein. The load is a sum over genes of promoter strength times landing-pad
   * strength, so it is already proportional to how much protein a second the cell is
   * being asked to make; loadShare is the conversion, pinned so that a circuit at the
   * old hard limit has taken about half the room there was.
   */
  function shareOf(load) {
    return clamp(number(load, 0) * C.loadShare, 0, ROOM);
  }

  /*
   * The allocation itself. Hand it a load (or a share outright), the food and how
   * warm it is, and it hands back what the cell looks like inside and how fast it is
   * growing. `heat` is the temperature factor the engine already computes from the
   * square-root law; it multiplies the answer rather than entering the laws, because
   * cold slows a ribosome down without changing what the cell chooses to build.
   */
  function allocate(options) {
    const o = options || {};
    const share = typeof o.share === 'number' ? clamp(o.share, 0, ROOM) : shareOf(o.load);
    const nu = nutrition(o.food);
    const gamma = C.gammaFull;
    const heat = clamp(number(o.heat, 1), 0, 2);
    /* Where the two laws meet: the ribosome share the cell settles on. */
    const phiR = (nu * (C.phiMax - share) + gamma * C.phiR0) / (gamma + nu);
    const pace = (gamma * nu) / (gamma + nu);
    const full = pace * ROOM;                  /* an empty cell on this food */
    let lambda = Math.max(0, pace * (ROOM - share)) * heat;
    /*
     * A floor with nothing under it. A cell doubling once a week is a cell that has
     * stopped, and saying "doubling every nine thousand minutes" is a worse answer
     * than saying it is not dividing, which is what a stationary flask is doing.
     */
    if (lambda < C.lambdaStopped) lambda = 0;
    const doubling = lambda > 0 ? (60 * Math.LN2) / lambda : Infinity;
    return {
      /* the three slices, as fractions of the whole cell */
      housekeeping: C.phiQ,
      ribosomes: phiR,
      circuit: share,
      /* how much of the room there was your circuit has taken, 0 to 1 */
      taken: ROOM > 0 ? share / ROOM : 0,
      room: ROOM,
      nutrition: nu,
      /* growth, per hour, and what it would have been with the cell to itself */
      lambda: lambda,
      lambdaFull: full * heat,
      /*
       * The number everything downstream wants: growth as a fraction of what the same
       * cells would do on the same food with the circuit taken out. Straight out of
       * the law above, it is simply how much of the room is left.
       */
      relative: ROOM > 0 ? (ROOM - share) / ROOM : 0,
      doubling: doubling,
      /*
       * How hard the cell is being pushed. Past `tight` the cells are visibly slower
       * and a careful player should notice; past `spent` they have given up most of
       * their growth and the circuit is eating itself.
       */
      tight: share > ROOM * C.shareTight,
      spent: share > ROOM * C.shareSpent,
    };
  }

  /*
   * The two numbers the model needs from all of this, both written as a share of the
   * same cell in rich broth with nothing on its plasmid, because that is the cell
   * every constant in parts.js was measured in:
   *
   *   translation  how many ribosomes there are to read your message with. Poor food
   *                means fewer; a circuit that has crowded them out means fewer again.
   *   dilution     how fast the cells are dividing, which is the only way an untagged
   *                protein ever leaves. Slower growth means more protein per cell and
   *                fewer cells to hold it.
   *
   * Both are exactly 1 in rich broth with an empty cell, which is why switching this
   * on changes nothing about any run that was made in one.
   */
  function reference() {
    return allocate({ share: 0, food: 1, heat: 1 });
  }

  function translation(share, food) {
    const here = allocate({ share: share, food: food, heat: 1 });
    return here.ribosomes / reference().ribosomes;
  }

  function dilution(share, food) {
    const here = allocate({ share: share, food: food, heat: 1 });
    return here.lambda / reference().lambda;
  }

  /*
   * The same thing from the other end: the strongest circuit that still leaves the
   * cells growing at `keep` of their best. Used by a brief that asks for a budget in
   * biology rather than in blocks.
   */
  function roomFor(keep, food) {
    const k = clamp(number(keep, 0.5), 0, 1);
    return {
      share: ROOM * (1 - k),
      load: (ROOM * (1 - k)) / C.loadShare,
      food: nutrition(food),
    };
  }

  /*
   * ------------------------------------------------------------------- the flask
   *
   * One cell tells you what a circuit does. A flask tells you what a culture does,
   * and they are not the same thing: a flask runs out of food.
   *
   * State: how much there is of it (biomass, in units of a full flask), how much food
   * is left, and where the ribosomes are. The cells are not free to be at their
   * target ribosome share the instant the flask is poured - ppGpp, the alarm molecule
   * that holds ribosome synthesis down while there is nothing to eat (Potrykus &
   * Cashel, "(p)ppGpp: still magical?", Annu Rev Microbiol 62:35, 2008), has to be
   * spent down first, and that takes the better part of half an hour. An inoculum out
   * of an overnight flask therefore starts poor in ribosomes and cannot grow until it
   * has built some. That wait is the lag phase, and nothing in here draws it.
   */
  function batch(options) {
    const o = options || {};
    const minutes = Math.max(1, number(o.minutes, C.tEnd));
    const dt = Math.max(0.05, number(o.dt, C.flaskStep));
    const food0 = clamp(number(o.food, 1), 0, 1);
    const share = typeof o.share === 'number' ? clamp(o.share, 0, ROOM) : shareOf(o.load);
    const heat = clamp(number(o.heat, 1), 0, 2);
    const nu = nutrition(food0);
    const gamma = C.gammaFull;

    /* A fresh flask: a hundredth of a full one, and the cells in it half asleep. */
    let biomass = Math.max(1e-6, number(o.inoculum, C.inoculum));
    let feed = 1;                              /* food left, as a share of the pour */
    let phiR = number(o.ribosomes, C.phiRRested);

    const best = allocate({ share: share, food: food0, heat: heat });
    /*
     * What the same flask would do with the circuit taken out. The phases are judged
     * against that rather than against the burdened cells' own best, because a
     * burdened culture really does take longer to get going, and a player who has
     * taken half the cell should see the flask sit there. A circuit that will never
     * reach that mark counts as growing once it is going as fast as it ever will.
     */
    const empty = allocate({ share: 0, food: food0, heat: heat });
    const goes = Math.min(empty.lambda * C.phaseLog, best.lambda * 0.8);
    const series = [];
    let peak = 0;
    let phase = 'lag';
    const reached = Object.create(null);

    for (let t = 0; t <= minutes + 1e-9; t += dt) {
      /*
       * What there is to eat right now, on Monod's curve. The food left sets both how
       * fast a ribosome can be kept supplied and what share of ribosomes the cell is
       * aiming at: a starving cell is a cell that takes its ribosomes apart.
       */
      /*
       * Two different things the food does, kept apart. How good what is left is, at
       * this moment, sets where the ribosome share wants to be - that is the growth
       * law, and nothing else. How much of the pour is left sets whether a ribosome
       * can be kept supplied at all, which is 1 for as long as there is anything to
       * eat and falls away on Monod's curve at the very bottom, and is the only
       * reason a flask ever stops.
       */
      const left = nutrition(feed * food0);
      const hunger = (feed / (C.foodK + feed)) * (C.foodK + 1);
      const target = (left * (C.phiMax - share) + gamma * C.phiR0) / (gamma + left);
      const lambda = Math.max(0, gamma * (phiR - C.phiR0) * Math.min(1, hunger)) * heat;

      series.push({
        minute: t,
        biomass: biomass,
        food: feed,
        ribosomes: phiR,
        lambda: lambda,
        /*
         * The alarm molecule, as a proxy: high when there is nothing to eat and while
         * the ribosomes are still being rebuilt, low in the middle of a good run.
         */
        ppGpp: clamp(1 - hunger * (phiR / Math.max(target, 1e-6)), 0, 1),
        phase: phase,
      });
      if (lambda > peak) peak = lambda;

      /* Phase, named from what is happening rather than from the clock. */
      if (phase === 'lag' && lambda >= goes) {
        phase = 'log';
        reached.log = t;
      } else if (phase === 'log' && feed <= C.foodK) {
        phase = 'slowing';
        reached.slowing = t;
      } else if (phase === 'slowing' && lambda <= empty.lambda * C.phaseDone) {
        phase = 'stationary';
        reached.stationary = t;
      }

      /* Forward a step. Growth eats food; the ribosomes drift towards their target. */
      const grow = lambda * biomass * (dt / 60);
      biomass = Math.min(1, biomass + grow);
      feed = Math.max(0, feed - grow / Math.max(C.flaskYield, 1e-6));
      phiR += ((target - phiR) / C.ribosomeLag) * dt;
      phiR = clamp(phiR, C.phiR0, C.phiMax);
    }

    const last = series[series.length - 1];
    return {
      series: series,
      /* how full the flask got, 0 to 1 */
      density: last.biomass,
      food: last.food,
      phase: last.phase,
      reached: reached,
      /* the fastest it ever grew, per hour, and the doubling time that goes with it */
      peak: peak,
      doubling: peak > 0 ? (60 * Math.LN2) / peak : Infinity,
      lag: typeof reached.log === 'number' ? reached.log : minutes,
      allocation: best,
    };
  }

  /*
   * ---------------------------------------------------- the flask, as a run
   *
   * The engine already knows how to be told that the world changed part way through a
   * run: that is what events are for (see engine.conditionsAt). So a growing culture
   * does not need a single line of new machinery in the model. Slice the flask into
   * ten-minute pieces and hand the engine, for each piece:
   *
   *   dilute  how fast the cells are dividing, as a share of a cell with nothing on
   *           its plasmid in rich broth - so a protein piles up in a flask that has
   *           stopped growing, which is exactly what happens on the bench
   *   tl      how many ribosomes there are to translate with, on the same scale - a
   *           starving cell has taken its own ribosomes apart, and your gene is
   *           translated more slowly along with everything else
   *   food    what is left to eat, so a promoter that reads starvation can read it
   *
   * Nothing else about the run changes, chaos events pile on top as they always did,
   * and a level that does not ask for a flask is not touched at all.
   */
  function events(options) {
    const o = options || {};
    const slice = Math.max(1, number(o.slice, 10));
    const flask = batch(Object.assign({}, o, { heat: 1 }));
    const minutes = flask.series[flask.series.length - 1].minute;
    const out = [];
    const at = function (minute) {
      let found = flask.series[0];
      for (const point of flask.series) {
        if (point.minute <= minute) found = point;
        else break;
      }
      return found;
    };
    for (let t = 0; t < minutes; t += slice) {
      const point = at(t + slice / 2);
      /*
       * What the food is down to, which the model turns into ribosomes and growth for
       * itself, and on top of that the one thing the food cannot explain: the cells
       * out of the overnight flask have not finished building their ribosomes yet, so
       * for the first hour they translate more slowly than their food says they
       * should. That transient IS the lag phase.
       */
      const target = allocate({
        share: typeof o.share === 'number' ? o.share : shareOf(o.load),
        food: point.food * clamp(number(o.food, 1), 0, 1),
      }).ribosomes;
      out.push({
        from: t,
        to: Math.min(t + slice, minutes + slice),
        scale: { tl: clamp(point.ribosomes / target, 0.05, 1.2) },
        set: { food: point.food * clamp(number(o.food, 1), 0, 1) },
      });
    }
    return { events: out, flask: flask };
  }

  /*
   * A plain-words reading of a flask or an allocation, for the panel and the run
   * report. Kept here so the screen and the tests agree on what counts as tight.
   */
  function phaseWord(phase) {
    return C.phaseWords[phase] || phase;
  }

  return {
    ROOM: ROOM,
    nutrition: nutrition,
    shareOf: shareOf,
    allocate: allocate,
    roomFor: roomFor,
    batch: batch,
    phaseWord: phaseWord,
    events: events,
    translation: translation,
    dilution: dilution,
  };
});
