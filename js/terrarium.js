/*
 * Splice: the terrarium. A glass world where the strains you have built live together.
 *
 * Pure functions and plain data, like the engine: no window, no document, no storage.
 * js/terrarium-ui.js does the drawing and remembering.
 *
 * What it is: up to four strains share one glass. Every hour of terrarium time,
 *
 *   1. each strain's circuit is solved at the conditions the glass is in, by the real
 *      engine (engine.analyticSteadyState, settled against its own blockers);
 *   2. what those circuits make goes into the glass: signals leak out, pigment stains,
 *      a poison gene can see its own strain off;
 *   3. everybody eats from the same sugar, and grows by what is left after its circuit
 *      has been paid for. A heavy circuit grows slowly and loses the race for food.
 *
 * Nothing here is scripted. A quorum strain is dark on its own and lights up when a
 * caller moves in next door, because the engine reads the signal the caller leaked;
 * a glass runs out of sugar and crashes because four strains ate it. Both fall out of
 * the maths rather than being written down anywhere.
 *
 * Everything is per hour of terrarium time. Protein levels are AU, as everywhere else;
 * population is the share of the glass a strain fills, 0 to 1.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const engine = isNode ? require('./engine.js') : globalThis.Splice.engine;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const creature = isNode ? require('./creature.js') : globalThis.Splice.creature;
  const api = factory(engine, parts, creature);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.terrarium = api;
  }
})(function (engine, parts, creature) {
  'use strict';

  const STORAGE_KEY = 'splice.terrarium.v1';

  const LIMIT = 4; /* strains the glass holds */
  const HOURS = 24; /* hours in a terrarium day */

  const C = Object.freeze({
    /* Growth. rmax is what a strain with no circuit at all manages in an hour. */
    rmax: 0.5,
    death: 0.03,
    cap: 1, /* how much glass there is to fill */
    seed: 0.04, /* how much of the glass a new strain starts as */
    /* Food. Sugar is in grains; ks is the level at which a strain grows half speed. */
    sugarStart: 120,
    sugarMax: 240,
    ks: 25,
    uptake: 7, /* grains an hour a full glass of cells eats, at full speed */
    feed: 60, /* grains a sprinkle adds */
    /* Signals: minutes an hour, so the engine's own per-minute rates carry over. */
    minutes: 60,
    /* How much of its growth a circuit costs, against engine.CONSTANTS.burdenLimit. */
    burdenCost: 0.9,
    /* Hours a strain must hold its own in the glass before it can be bottled. */
    bottleAfter: 24,
    bottleShare: 0.1,
    bottleUses: 2, /* what a bottling is worth towards its kind's glow-off stage */
    bottleCoins: 20, /* paid once per kind, the first time one is bottled */
    /* A poison gene past its lethal level kills this much of its strain an hour. */
    poison: 0.6,
    /*
     * The weather in the glass. It is a room, not an incubator: it sits at the
     * warmth you set it to, drops away overnight and picks up around midday, and
     * takes what light the window gives unless the lamp is on. A temperature or
     * light sensing promoter reads all of that, so a circuit can keep time by it.
     */
    warmth: 28, /* degrees, what the dial sits at to start with */
    nightChill: 5,
    noonWarmth: 3,
    daylight: 0.55,
    noonLight: 0.25,
    lamplight: 0.75,
  });

  const SIGNAL_DECAY = engine.CONSTANTS.kdSignal * C.minutes;
  const BURDEN_LIMIT = engine.CONSTANTS.burdenLimit;

  /* ------------------------------------------------------------- strains */

  /*
   * What a construct is and does, worked out once when it moves in: the engine does
   * all of it, so a strain can never claim something its DNA does not say.
   */
  function profile(ids) {
    const construct = (ids || []).slice();
    const tree = engine.parse(construct);
    const reporters = [];
    const listens = [];
    for (const unit of tree.units) {
      const reg = unit.promoter.regulation || {};
      if (reg.inducer && listens.indexOf(reg.inducer) === -1) listens.push(reg.inducer);
      for (const gene of unit.genes) {
        if (gene.cds.reporter && reporters.indexOf(gene.protein) === -1) reporters.push(gene.protein);
      }
    }
    return {
      ids: construct,
      burden: engine.burdenOf(tree.units),
      reporters: reporters,
      listens: listens,
      units: tree.units.length,
    };
  }

  /*
   * Settle a strain's proteins at the conditions in the glass. Blockers and openers
   * it makes itself feed back into its own promoters, so the levels are iterated to a
   * fixed point rather than read off once.
   */
  function settle(ids, chemicals, environment, before) {
    let proteins = before && typeof before === 'object' ? before : {};
    let final = proteins;
    for (let i = 0; i < 6; i++) {
      const step = engine.analyticSteadyState(ids, {
        chemicals: chemicals, environment: environment, proteins: proteins,
      });
      final = step.final;
      let moved = 0;
      for (const name of Object.keys(final)) {
        moved = Math.max(moved, Math.abs((final[name] || 0) - (proteins[name] || 0)));
      }
      proteins = final;
      if (moved < 0.5) break;
    }
    return final;
  }

  /* ------------------------------------------------------------- records */

  function num(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function cleanResident(r) {
    if (!r || typeof r !== 'object' || !Array.isArray(r.ids) || !r.ids.length) return null;
    const ids = r.ids.filter(function (id) { return typeof id === 'string' && parts.getPart(id); });
    if (!ids.length) return null;
    return {
      name: typeof r.name === 'string' && r.name ? r.name.slice(0, 40) : 'A strain',
      ids: ids,
      pop: num(r.pop, 0, C.cap, C.seed),
      /* The hour it moved in, so the glass knows how long it has held. */
      since: Math.max(0, Math.floor(num(r.since, 0, 1e6, 0))),
      held: Math.max(0, Math.floor(num(r.held, 0, 1e6, 0))),
      proteins: r.proteins && typeof r.proteins === 'object' ? r.proteins : {},
    };
  }

  /*
   * A night of the outbreak (js/phage.js) in the glass. Each resident is hit by its
   * own share: a strain carrying a defence keeps most of its people, one without it
   * is eaten, and a strain taken all the way is gone from the glass for good.
   */
  function blight(saved, losses) {
    const glass = sanitise(saved);
    const by = {};
    for (const l of losses || []) {
      if (l && typeof l.index === 'number') by[l.index] = Math.max(0, Math.min(1, l.loss || 0));
    }
    const gone = [];
    glass.residents = glass.residents.filter(function (r, i) {
      const hit = by[i] || 0;
      r.pop = Math.max(0, r.pop * (1 - hit));
      if (r.pop <= 0.004) {
        gone.push(r.name);
        return false;
      }
      return true;
    });
    return { glass: glass, gone: gone };
  }

  /* A glass read back from storage, or a fresh one. Never throws, never nulls. */
  function sanitise(saved) {
    const s = saved && typeof saved === 'object' ? saved : {};
    const list = Array.isArray(s.residents) ? s.residents : [];
    const residents = [];
    for (const r of list) {
      const clean = cleanResident(r);
      if (clean) residents.push(clean);
      if (residents.length >= LIMIT) break;
    }
    const pool = Object.create(null);
    const saw = s.pool && typeof s.pool === 'object' ? s.pool : {};
    for (const name of Object.keys(parts.INDUCERS)) {
      if (typeof saw[name] === 'number') pool[name] = num(saw[name], 0, 1000, 0);
    }
    return {
      hour: Math.max(0, Math.floor(num(s.hour, 0, 1e6, 0))),
      sugar: num(s.sugar, 0, C.sugarMax, C.sugarStart),
      residents: residents,
      pool: pool,
      /* What you have poured in and left in: sliders, not weather. */
      chemicals: cleanChemicals(s.chemicals),
      environment: cleanEnvironment(s.environment),
      /* Kinds already bottled out of this glass: each pays only the first time. */
      bottled: Array.isArray(s.bottled) ? s.bottled.filter(function (k) { return typeof k === 'string'; }) : [],
      /* The glass's own record book. */
      best: {
        crowd: num(s.best && s.best.crowd, 0, 1, 0),
        glow: num(s.best && s.best.glow, 0, 1e6, 0),
        days: Math.max(0, Math.floor(num(s.best && s.best.days, 0, 1e6, 0))),
        together: Math.max(0, Math.floor(num(s.best && s.best.together, 0, LIMIT, 0))),
      },
    };
  }

  function cleanChemicals(saw) {
    const out = Object.create(null);
    const seen = saw && typeof saw === 'object' ? saw : {};
    for (const name of Object.keys(parts.INDUCERS)) {
      if (typeof seen[name] === 'number') {
        const max = parts.INDUCERS[name].max || 1;
        out[name] = num(seen[name], 0, max, 0);
      }
    }
    return out;
  }

  function cleanEnvironment(saw) {
    const seen = saw && typeof saw === 'object' ? saw : {};
    const out = Object.create(null);
    out.temperature = typeof seen.temperature === 'number' ? num(seen.temperature, 18, 42, C.warmth) : C.warmth;
    out.light = seen.light ? 1 : 0;
    return out;
  }

  /* --------------------------------------------------------------- living */

  /*
   * What the glass is like this hour: the dial, bent by the time of day, and whatever
   * light is falling on it. Everything a sensing promoter reads comes from here, so
   * the day and the night are real conditions rather than a tint on the picture.
   */
  function weather(saved) {
    const glass = saved && saved.residents ? saved : sanitise(saved);
    const hour = glass.hour % HOURS;
    const night = hour >= 18 || hour < 6;
    /* A cosine over the day: coldest before dawn, warmest in the early afternoon. */
    const swing = Math.cos(((hour - 14) / HOURS) * 2 * Math.PI);
    const base = typeof glass.environment.temperature === 'number' ? glass.environment.temperature : C.warmth;
    const temperature = base + swing * (swing > 0 ? C.noonWarmth : C.nightChill);
    const sun = night ? 0 : C.daylight + Math.max(0, swing) * C.noonLight;
    const lamp = glass.environment.light ? C.lamplight : 0;
    return { temperature: temperature, light: Math.max(sun, lamp), night: night, lamp: !!lamp };
  }

  function monod(sugar) {
    return sugar > 0 ? sugar / (C.ks + sugar) : 0;
  }

  /* What one strain is doing this hour, before anybody grows. */
  function reading(resident, glass) {
    const prof = profile(resident.ids);
    /* The glass holds the signals, so every strain reads what every strain leaked. */
    const conditions = Object.assign(Object.create(null), glass.chemicals, glass.pool);
    const sky = weather(glass);
    const proteins = settle(resident.ids, conditions,
      { temperature: sky.temperature, light: sky.light }, resident.proteins);
    const effects = engine.effectsOf(resident.ids, proteins);

    let glow = 0, brightest = null, most = 0;
    for (const name of prof.reporters) {
      const level = Math.max(0, proteins[name] || 0);
      glow += level;
      if (level > most) { most = level; brightest = name; }
    }

    const leaks = Object.create(null);
    let poison = 0, antidote = 0, lethal = engine.CONSTANTS.lethal || 250;
    let stain = null;
    for (const e of effects) {
      if (e.kind === 'signal') {
        leaks[e.effect.signal] = (leaks[e.effect.signal] || 0) + e.effect.rate * e.level;
      } else if (e.kind === 'toxin') {
        poison += e.level;
        lethal = e.effect.lethal || lethal;
      } else if (e.kind === 'antidote') {
        antidote += e.level;
      } else if (e.kind === 'pigment' && !stain) {
        stain = e.effect.colour;
      }
    }
    const harm = Math.max(0, poison - antidote) / lethal;

    return {
      name: resident.name,
      ids: resident.ids,
      pop: resident.pop,
      colour: stain || brightest,
      proteins: proteins,
      glow: glow,
      stain: stain,
      burden: prof.burden,
      /* Every strain pays for its circuit out of the same growth. */
      fitness: 1 / (1 + C.burdenCost * (prof.burden / BURDEN_LIMIT)),
      leaks: leaks,
      harm: harm,
    };
  }

  /*
   * One hour in the glass. Pure: the glass handed in is never touched, and the one
   * handed back is new. Returns { glass, readings } so a screen can draw the hour
   * it just lived through without solving everything over again.
   */
  function step(saved) {
    const glass = sanitise(saved);
    const readings = glass.residents.map(function (r) { return reading(r, glass); });
    const total = readings.reduce(function (sum, r) { return sum + r.pop; }, 0);
    const room = Math.max(0, 1 - total / C.cap);
    const food = monod(glass.sugar);

    /* Growth, and what it eats. Both from the same mouthful, so they always agree. */
    let eaten = 0;
    const residents = readings.map(function (r, i) {
      const grow = C.rmax * food * r.fitness * room;
      const die = C.death + C.poison * Math.min(1, r.harm);
      const pop = Math.max(0, r.pop + r.pop * (grow - die));
      eaten += C.uptake * r.pop * food * r.fitness;
      const resident = glass.residents[i] || {};
      return {
        name: r.name, ids: r.ids, pop: pop, proteins: r.proteins,
        since: resident.since || 0,
        /* Hours it has held its own, which is what a bottling is earned by. */
        held: pop >= C.bottleShare ? (resident.held || 0) + 1 : (resident.held || 0),
      };
    });

    /* A strain too thin to see is gone; the glass does not keep ghosts. */
    const left = residents.filter(function (r) { return r.pop > 0.002; });

    /* Signals: leaked by each strain in proportion to how much glass it fills. */
    const pool = Object.create(null);
    const names = new Set(Object.keys(glass.pool));
    for (const r of readings) for (const name of Object.keys(r.leaks)) names.add(name);
    for (const name of names) {
      let made = 0;
      for (const r of readings) made += r.pop * (r.leaks[name] || 0) * C.minutes;
      const was = glass.pool[name] || 0;
      const now = was + made - SIGNAL_DECAY * was;
      if (now > 1e-6 || made > 0) pool[name] = Math.max(0, now);
    }

    const sugar = Math.max(0, Math.min(C.sugarMax, glass.sugar - eaten));

    /* The record book: what this glass has managed, at its best. */
    const glow = readings.reduce(function (sum, r) { return sum + r.pop * r.glow; }, 0);
    const best = {
      crowd: Math.max(glass.best.crowd, total),
      glow: Math.max(glass.best.glow, glow),
      days: Math.max(glass.best.days, left.length ? Math.floor((glass.hour + 1) / HOURS) : 0),
      together: Math.max(glass.best.together, left.length),
    };

    return {
      glass: {
        hour: glass.hour + 1,
        sugar: sugar,
        residents: left,
        pool: pool,
        chemicals: glass.chemicals,
        environment: glass.environment,
        bottled: glass.bottled,
        best: best,
      },
      readings: readings,
      eaten: eaten,
      crowd: total,
    };
  }

  /* Several hours at once, for a screen that skips ahead. */
  function run(saved, hours) {
    let out = { glass: sanitise(saved), readings: [], eaten: 0, crowd: 0 };
    const n = Math.max(1, Math.min(240, Math.floor(hours || 1)));
    for (let i = 0; i < n; i++) out = step(out.glass);
    return out;
  }

  /* ------------------------------------------------------------- tending */

  function introduce(saved, strain) {
    const glass = sanitise(saved);
    const clean = cleanResident(Object.assign({ pop: C.seed }, strain || {}));
    if (!clean) return { glass: glass, added: false, why: 'That is not a circuit.' };
    if (glass.residents.length >= LIMIT) {
      return { glass: glass, added: false, why: 'The glass is full.' };
    }
    clean.pop = C.seed;
    clean.since = glass.hour;
    clean.held = 0;
    glass.residents = glass.residents.concat([clean]);
    return { glass: glass, added: true, why: '' };
  }

  function remove(saved, index) {
    const glass = sanitise(saved);
    glass.residents = glass.residents.filter(function (r, i) { return i !== index; });
    return glass;
  }

  function feed(saved) {
    const glass = sanitise(saved);
    glass.sugar = Math.min(C.sugarMax, glass.sugar + C.feed);
    return glass;
  }

  /*
   * What kind of creature a strain in the glass is, by the same reckoning as the
   * bench: its settled proteins read as a creature, and that creature as a type.
   */
  function kindOf(resident, saved) {
    const glass = saved && saved.residents ? saved : sanitise(saved);
    const read = reading(cleanResident(resident), glass);
    return creature.typeOf(creature.describe({ final: read.proteins }, resident.ids));
  }

  /* Whether a strain has earned its bottle: a full day of holding its own. */
  function canBottle(resident) {
    return !!resident && (resident.held || 0) >= C.bottleAfter;
  }

  /*
   * Bottle a strain: it comes out of the glass and counts towards its kind, the way
   * a harvested culture does. Coins are paid once per kind, as everywhere else
   * (docs/economy.md), so a glass left running for a month cannot print money.
   */
  function bottle(saved, index) {
    const glass = sanitise(saved);
    const resident = glass.residents[index];
    if (!resident) return { ok: false, glass: glass, why: 'Nothing there.' };
    if (!canBottle(resident)) {
      return { ok: false, glass: glass, why: 'Not held a full day yet.' };
    }
    const kind = kindOf(resident, glass);
    const isNew = glass.bottled.indexOf(kind) === -1;
    glass.residents = glass.residents.filter(function (r, i) { return i !== index; });
    if (isNew) glass.bottled = glass.bottled.concat([kind]);
    return {
      ok: true, glass: glass, name: resident.name, kind: kind, isNew: isNew,
      uses: C.bottleUses, coins: isNew ? C.bottleCoins : 0, why: '',
    };
  }

  /* Pour something in, or set the weather, and leave it that way. */
  function pour(saved, name, value) {
    const glass = sanitise(saved);
    const inducer = parts.INDUCERS[name];
    if (!inducer) return glass;
    glass.chemicals[name] = num(value, 0, inducer.max || 1, 0);
    return glass;
  }

  function setWeather(saved, key, value) {
    const glass = sanitise(saved);
    if (key === 'temperature') glass.environment.temperature = num(value, 18, 42, C.warmth);
    if (key === 'light') glass.environment.light = num(value, 0, 1, 0);
    return glass;
  }

  /* ------------------------------------------------------------ the verdict */

  /*
   * What the glass looks like from outside, in words short enough for the lid.
   * Read from the state alone, so the screen never has to judge anything itself.
   */
  function describe(saved, readings) {
    const glass = sanitise(saved);
    const list = Array.isArray(readings) && readings.length
      ? readings : glass.residents.map(function (r) { return reading(r, glass); });
    const crowd = list.reduce(function (sum, r) { return sum + r.pop; }, 0);
    const glow = list.reduce(function (sum, r) { return sum + r.pop * r.glow; }, 0);

    let state = 'quiet';
    if (!list.length) state = 'empty';
    else if (glass.sugar < C.ks / 4) state = 'starving';
    else if (crowd > 0.85 * C.cap) state = 'crowded';
    else if (glow > engine.CONSTANTS.onAbove) state = 'glowing';
    else if (crowd > 0.2) state = 'settled';

    const headline = {
      empty: 'Nothing lives here yet.',
      starving: 'The sugar has run out.',
      crowded: 'Packed glass. Growth has stopped.',
      glowing: 'The glass is glowing.',
      settled: 'Settled. Everybody is holding.',
      quiet: 'Quiet. Early days.',
    }[state];

    const residents = list.map(function (r) {
      const share = crowd > 0 ? r.pop / crowd : 0;
      let how = 'holding';
      if (r.harm > 1) how = 'poisoned';
      else if (r.pop < 0.02) how = 'fading';
      else if (share > 0.6 && list.length > 1) how = 'taking over';
      else if (r.fitness > 0.8 && r.pop > 0.2) how = 'thriving';
      return {
        name: r.name, pop: r.pop, share: share, glow: r.glow, stain: r.stain,
        colour: r.colour, leaks: r.leaks, burden: r.burden, how: how,
        held: (glass.residents[list.indexOf(r)] || {}).held || 0,
        ready: canBottle(glass.residents[list.indexOf(r)]),
      };
    });

    return {
      best: glass.best,
      bottled: glass.bottled.slice(),
      state: state, headline: headline, crowd: crowd, glow: glow,
      sugar: glass.sugar, hour: glass.hour, day: Math.floor(glass.hour / HOURS) + 1,
      night: weather(glass).night,
      weather: weather(glass),
      signals: Object.assign(Object.create(null), glass.pool),
      residents: residents,
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    LIMIT: LIMIT,
    HOURS: HOURS,
    C: C,
    sanitise: sanitise,
    blight: blight,
    weather: weather,
    profile: profile,
    settle: settle,
    reading: reading,
    step: step,
    run: run,
    introduce: introduce,
    bottle: bottle,
    canBottle: canBottle,
    kindOf: kindOf,
    remove: remove,
    feed: feed,
    pour: pour,
    setWeather: setWeather,
    describe: describe,
  };
});
