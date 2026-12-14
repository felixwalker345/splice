/*
 * Splice: cultures in tanks. Plain data and pure functions, no DOM, no storage.
 *
 * A tank is a plot. Plant a creature you have already grown at the bench, give it an
 * experiment or two each day, and after a few nights it is ready to harvest. What you
 * did to it decides what comes out: a warm room grows a giant, rich broth a swift one,
 * a grow lamp a radiant one, a dose of UV now and then a sport (a mutant that breeds
 * true), and a culture that has had a bit of everything comes out prismatic.
 *
 * Generous by design, and the tests hold it:
 *
 *   - Nothing dies, wilts or goes off. An untended tank simply waits, and a ready one
 *     waits for ever. Being away costs nothing.
 *   - Planting counts as that day's care, so a culture always grows its first night.
 *   - Coins come from finding a variant for the first time, never from repeats, so
 *     sleeping through a hundred days cannot run the shop dry (see docs/economy.md).
 *
 * A kind is what js/creature.js calls a type: colour, freckles and how it swims.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const creature = isNode ? require('./creature.js') : globalThis.Splice.creature;
  /* The season a culture was planted in decides what the open window lets in (js/seasons.js). */
  const seasons = isNode ? require('./seasons.js') : null;
  const api = factory(creature, function () { return seasons || (globalThis.Splice && globalThis.Splice.seasons) || null; });
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.cultures = api;
  }
})(function (creature, seasonsOf) {
  'use strict';

  const STORAGE_KEY = 'splice.cultures.v1';

  /* Tanks along the wall: three to start, two more once the culture room is open. */
  const BASE_TANKS = 3;
  const ROOM_TANKS = 2;
  /* The greenhouse grant (js/grants.js) adds two warm beds, slots 5 and 6. A culture
   * tended there grows two steps a night instead of one: ready in two nights, not three. */
  const GREENHOUSE_TANKS = 2;
  const GREENHOUSE_FIRST = BASE_TANKS + ROOM_TANKS;
  const MAX_TANKS = BASE_TANKS + ROOM_TANKS + GREENHOUSE_TANKS;
  const WARM_STEP = 2;

  /* Nights of care a culture needs before it is ready, and experiments a tank takes a day. */
  const GROW_NIGHTS = 3;
  const PER_DAY = 2;

  /* A harvest counts as this many runs of its kind towards the glow-off stages. */
  const HARVEST_USES = 3;

  const TREATMENTS = Object.freeze([
    Object.freeze({ id: 'warm', name: 'Warm room', note: 'Thirty-seven degrees. Cells grow big and lazy.' }),
    Object.freeze({ id: 'feed', name: 'Rich broth', note: 'More food than they need. They grow quick and restless.' }),
    Object.freeze({ id: 'light', name: 'Grow lamp', note: 'A bright lamp overhead. Reporters fold better and shine.' }),
    Object.freeze({ id: 'uv', name: 'UV lamp', note: 'A short dose of ultraviolet. Mostly nothing; sometimes a sport.' }),
    Object.freeze({ id: 'window', name: 'Open window', note: 'Let the season in. What lives out there moves in.' }),
  ]);
  const TREATMENT_IDS = Object.freeze(TREATMENTS.map(function (t) { return t.id; }));
  /* Prismatic asks for the four lab experiments; the window is the season's, not the lab's. */
  const LAB_IDS = Object.freeze(['warm', 'feed', 'light', 'uv']);

  /*
   * What a harvest can be. `rarity` orders them, `coins` is paid once, the first time
   * the variant is found at all, and `bonus` is the vigour it adds to its kind in a
   * glow-off (vigour only, like the evolution stages, so a good circuit still wins).
   */
  const VARIANTS = Object.freeze([
    Object.freeze({ id: 'hearty', name: 'Hearty', rarity: 'common', coins: 10, bonus: 0.01,
      recipe: 'Any culture, grown with no one experiment ahead of the others.' }),
    Object.freeze({ id: 'giant', name: 'Giant', rarity: 'uncommon', coins: 15, bonus: 0.02,
      recipe: 'Mostly the warm room.' }),
    Object.freeze({ id: 'swift', name: 'Swift', rarity: 'uncommon', coins: 15, bonus: 0.02,
      recipe: 'Mostly rich broth.' }),
    Object.freeze({ id: 'radiant', name: 'Radiant', rarity: 'uncommon', coins: 15, bonus: 0.02,
      recipe: 'Mostly the grow lamp.' }),
    Object.freeze({ id: 'sport', name: 'Sport', rarity: 'rare', coins: 25, bonus: 0.04,
      recipe: 'Mostly UV, and at least three doses of it.' }),
    Object.freeze({ id: 'prismatic', name: 'Prismatic', rarity: 'very rare', coins: 40, bonus: 0.05,
      recipe: 'All four experiments, at least once each.' }),
    /* The seasonal strains: mostly the open window, and the season it was planted in. */
    Object.freeze({ id: 'leafmould', name: 'Leaf-litter', rarity: 'seasonal', coins: 0, bonus: 0.04, season: 'autumn',
      recipe: 'Mostly the open window, planted in autumn. It makes cellulase and eats fallen leaves.' }),
    Object.freeze({ id: 'frost', name: 'Frost-hardy', rarity: 'seasonal', coins: 0, bonus: 0.04, season: 'winter',
      recipe: 'Mostly the open window, planted in winter. Cold-shock proteins keep it going at four degrees.' }),
    Object.freeze({ id: 'petrichor', name: 'Petrichor', rarity: 'seasonal', coins: 0, bonus: 0.04, season: 'spring',
      recipe: 'Mostly the open window, planted in spring. It makes geosmin, the smell of rain on dry earth.' }),
    Object.freeze({ id: 'thermo', name: 'Sun-loving', rarity: 'seasonal', coins: 0, bonus: 0.04, season: 'summer',
      recipe: 'Mostly the open window, planted in summer. Like Thermus, whose polymerase runs PCR.' }),
  ]);
  const VARIANT_IDS = Object.freeze(VARIANTS.map(function (v) { return v.id; }));

  const KIND_IDS = new Set(creature.TYPES.map(function (t) { return t.id; }));
  const MAX_COUNT = 99999;

  function whole(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v)) return lo;
    return Math.max(lo, Math.min(hi, v));
  }

  function variant(id) {
    for (const v of VARIANTS) if (v.id === id) return v;
    return null;
  }

  function tanksFor(perks) {
    return BASE_TANKS + (perks && perks.culture ? ROOM_TANKS : 0);
  }

  /* Which slots are open: the lab's, the culture room's at that rank, the greenhouse's once funded. */
  function openSlots(perks, greenhouse) {
    const out = [];
    for (let i = 0; i < tanksFor(perks); i++) out.push(i);
    if (greenhouse) for (let i = 0; i < GREENHOUSE_TANKS; i++) out.push(GREENHOUSE_FIRST + i);
    return out;
  }

  function isWarm(slot) { return slot >= GREENHOUSE_FIRST && slot < MAX_TANKS; }

  /* options.open (a list of slots) wins; options.tanks (a count from tanksFor) still works. */
  function slotOpen(slot, options) {
    if (options && Array.isArray(options.open)) return options.open.indexOf(slot) >= 0;
    const n = whole((options && options.tanks) || BASE_TANKS, 1, GREENHOUSE_FIRST);
    return slot >= 0 && slot < n;
  }

  /* ------------------------------------------------------------- records */

  function cleanTank(t) {
    if (!t || typeof t !== 'object' || !KIND_IDS.has(t.kind)) return null;
    const care = {};
    for (const id of TREATMENT_IDS) care[id] = whole(t.care && t.care[id], 0, MAX_COUNT);
    const today = Array.isArray(t.today)
      ? t.today.filter(function (id) { return TREATMENT_IDS.indexOf(id) >= 0; }).slice(0, PER_DAY)
      : [];
    return {
      kind: t.kind,
      planted: whole(t.planted, 1, MAX_COUNT),
      growth: whole(t.growth, 0, GROW_NIGHTS),
      care: care,
      today: today,
      tended: !!t.tended || today.length > 0,
    };
  }

  /* Any stored value in, a sound record out. */
  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const tanks = [];
    for (let i = 0; i < MAX_TANKS; i++) tanks.push(cleanTank(Array.isArray(d.tanks) ? d.tanks[i] : null));
    const album = {};
    const src = d.album && typeof d.album === 'object' ? d.album : {};
    for (const id of VARIANT_IDS) {
      const a = src[id];
      if (!a || typeof a !== 'object') continue;
      const kinds = {};
      for (const k of Object.keys(a.kinds || {})) {
        if (KIND_IDS.has(k)) kinds[k] = whole(a.kinds[k], 1, MAX_COUNT);
      }
      album[id] = { first: whole(a.first, 1, MAX_COUNT), kinds: kinds };
    }
    return { tanks: tanks, album: album, harvested: whole(d.harvested, 0, MAX_COUNT) };
  }

  function isReady(tank) {
    return !!tank && tank.growth >= GROW_NIGHTS;
  }

  function stateOf(tank) {
    if (!tank) return 'empty';
    if (isReady(tank)) return 'ready';
    return 'growing';
  }

  /* ------------------------------------------------------------- actions */

  /*
   * Plant a kind in an empty tank. `options.open` lists the open slots (openSlots), and `options.known`, when given, lists the kinds the player has grown:
   * you can only plant what you have found at the bench.
   */
  function plant(record, slot, kind, day, options) {
    const now = sanitise(record);
    if (!KIND_IDS.has(kind)) return { record: now, ok: false, reason: 'unknown-kind' };
    if (options && options.known && options.known.indexOf(kind) < 0) {
      return { record: now, ok: false, reason: 'not-found-yet' };
    }
    if (!slotOpen(slot, options)) return { record: now, ok: false, reason: 'no-tank' };
    if (now.tanks[slot]) return { record: now, ok: false, reason: 'occupied' };
    const next = sanitise(now);
    next.tanks[slot] = cleanTank({ kind: kind, planted: day || 1, growth: 0, tended: true });
    return { record: next, ok: true };
  }

  /* Run one experiment on a growing tank. Two a day at most, one of each kind. */
  function tend(record, slot, treatment) {
    const now = sanitise(record);
    const tank = now.tanks[slot];
    if (TREATMENT_IDS.indexOf(treatment) < 0) return { record: now, ok: false, reason: 'unknown' };
    if (!tank) return { record: now, ok: false, reason: 'empty' };
    if (isReady(tank)) return { record: now, ok: false, reason: 'ready' };
    if (tank.today.length >= PER_DAY) return { record: now, ok: false, reason: 'enough-today' };
    if (tank.today.indexOf(treatment) >= 0) return { record: now, ok: false, reason: 'done-today' };
    const next = sanitise(now);
    const t = next.tanks[slot];
    t.today.push(treatment);
    t.care[treatment] += 1;
    t.tended = true;
    return { record: next, ok: true };
  }

  /* Can this experiment be run on this tank today? Same rules as tend, no change made. */
  function canTend(record, slot, treatment) {
    return tend(record, slot, treatment).ok;
  }

  /*
   * Night falls. Every tank that was looked after today grows one step; the rest wait,
   * exactly as they were. Returns which slots grew and which are ready by morning.
   */
  function night(record) {
    const next = sanitise(record);
    const grew = [];
    const ready = [];
    next.tanks.forEach(function (t, i) {
      if (!t) return;
      if (t.tended && !isReady(t)) {
        t.growth = Math.min(GROW_NIGHTS, t.growth + (isWarm(i) ? WARM_STEP : 1));
        grew.push(i);
      }
      t.today = [];
      t.tended = false;
      if (isReady(t)) ready.push(i);
    });
    return { record: next, grew: grew, ready: ready };
  }

  /*
   * A night of the outbreak (js/phage.js) in one tank. A phage does not slow a culture
   * down politely: it eats the cells, so the tank loses the nights it had put in, and a
   * tank taken all the way goes clear and has to be planted again.
   */
  function blight(record, slot, loss) {
    const next = sanitise(record);
    const tank = next.tanks[slot];
    const hit = typeof loss === 'number' && loss > 0 ? Math.min(1, loss) : 0;
    if (!tank || !hit) return { record: next, wiped: false, nights: 0 };
    if (hit >= 0.95) {
      next.tanks[slot] = null;
      return { record: next, wiped: true, nights: tank.growth };
    }
    const nights = Math.max(1, Math.round(hit * GROW_NIGHTS * 0.5));
    const was = tank.growth;
    tank.growth = Math.max(0, tank.growth - nights);
    return { record: next, wiped: false, nights: was - tank.growth };
  }

  /* What a culture will come out as, from the care it has had. Deterministic. */
  function variantOf(tank) {
    const t = cleanTank(tank);
    if (!t) return null;
    const c = t.care;
    if (LAB_IDS.every(function (id) { return c[id] > 0; })) return variant('prismatic');
    let top = null;
    let tie = false;
    for (const id of TREATMENT_IDS) {
      if (c[id] === 0) continue;
      if (!top || c[id] > c[top]) {
        top = id;
        tie = false;
      } else if (c[id] === c[top]) {
        tie = true;
      }
    }
    if (!top || tie) return variant('hearty');
    if (top === 'warm') return variant('giant');
    if (top === 'feed') return variant('swift');
    if (top === 'light') return variant('radiant');
    if (top === 'window') {
      const S = seasonsOf();
      const id = S && S.of ? S.of(t.planted).id : 'autumn';
      for (const v of VARIANTS) if (v.season === id) return v;
      return variant('hearty');
    }
    return c.uv >= 3 ? variant('sport') : variant('hearty');
  }

  /*
   * Harvest a ready tank. The tank is emptied, the variant goes in the album, and the
   * first find of each variant pays its coins. `day` dates the first find.
   */
  function harvest(record, slot, day) {
    const now = sanitise(record);
    const tank = now.tanks[slot];
    if (!tank) return { record: now, ok: false, reason: 'empty' };
    if (!isReady(tank)) return { record: now, ok: false, reason: 'not-ready' };
    const v = variantOf(tank);
    const next = sanitise(now);
    next.tanks[slot] = null;
    const had = next.album[v.id];
    const isNewVariant = !had;
    const entry = had || { first: whole(day || 1, 1, MAX_COUNT), kinds: {} };
    const isNewPair = !entry.kinds[tank.kind];
    entry.kinds[tank.kind] = Math.min(MAX_COUNT, (entry.kinds[tank.kind] || 0) + 1);
    next.album[v.id] = entry;
    next.harvested = Math.min(MAX_COUNT, next.harvested + 1);
    return {
      record: next,
      ok: true,
      kind: tank.kind,
      variant: v,
      isNewVariant: isNewVariant,
      isNewPair: isNewPair,
      coins: isNewVariant ? v.coins : 0,
      uses: HARVEST_USES,
    };
  }

  /* ------------------------------------------------------------- readings */

  /* The vigour a kind brings to a glow-off from its best harvested variant. */
  function boutBonus(record, kind) {
    const r = sanitise(record);
    let best = 0;
    for (const v of VARIANTS) {
      const a = r.album[v.id];
      if (a && a.kinds[kind] && v.bonus > best) best = v.bonus;
    }
    return best;
  }

  /* The best variant name a kind has been harvested as, or null. */
  function bestVariant(record, kind) {
    const r = sanitise(record);
    let best = null;
    for (const v of VARIANTS) {
      const a = r.album[v.id];
      if (a && a.kinds[kind] && (!best || v.bonus > best.bonus)) best = v;
    }
    return best;
  }

  function progress(record) {
    const r = sanitise(record);
    let found = 0;
    for (const id of VARIANT_IDS) if (r.album[id]) found++;
    return { found: found, total: VARIANTS.length };
  }

  function readyCount(record, open) {
    const r = sanitise(record);
    let n = 0;
    const slots = Array.isArray(open) ? open : null;
    for (let i = 0; i < MAX_TANKS; i++) {
      if (slots ? slots.indexOf(i) < 0 : i >= (open || MAX_TANKS)) continue;
      if (isReady(r.tanks[i])) n++;
    }
    return n;
  }

  /* The most coins the tanks can ever pay, for the economy test. */
  function totalCoins() {
    return VARIANTS.reduce(function (sum, v) { return sum + v.coins; }, 0);
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    BASE_TANKS: BASE_TANKS,
    ROOM_TANKS: ROOM_TANKS,
    MAX_TANKS: MAX_TANKS,
    GREENHOUSE_TANKS: GREENHOUSE_TANKS,
    GREENHOUSE_FIRST: GREENHOUSE_FIRST,
    GROW_NIGHTS: GROW_NIGHTS,
    PER_DAY: PER_DAY,
    HARVEST_USES: HARVEST_USES,
    TREATMENTS: TREATMENTS,
    VARIANTS: VARIANTS,
    variant: variant,
    tanksFor: tanksFor,
    openSlots: openSlots,
    isWarm: isWarm,
    sanitise: sanitise,
    stateOf: stateOf,
    isReady: isReady,
    plant: plant,
    blight: blight,
    tend: tend,
    canTend: canTend,
    night: night,
    variantOf: variantOf,
    harvest: harvest,
    boutBonus: boutBonus,
    bestVariant: bestVariant,
    progress: progress,
    readyCount: readyCount,
    totalCoins: totalCoins,
  };
});
