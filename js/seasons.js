/*
 * Splice: the campus calendar. Plain data and pure functions, no DOM, no storage, no clock.
 *
 * The lab's days (js/days.js, one per sleep) roll into seasons, and the seasons into an
 * academic year that starts, as every university year does, in autumn:
 *
 *   autumn  Michaelmas term   leaves come down, the litter-eaters get to work
 *   winter  Hilary term       frost, short days, the cold-lovers wake up
 *   spring  Trinity term      blossom, April showers, the smell of rain on dry earth
 *   summer  Long Vacation     long light, punts, the heat-lovers bloom
 *
 * Seven days a season, so a year is four weeks of play and every season comes round
 * while it is still fresh. Each season holds one festival on a fixed day.
 *
 * Everything here is decided by the day number alone, so it needs no saving and every
 * player meets the same midwinter on the same day.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.seasons = Object.assign(ns.seasons || {}, api);
  }
})(function () {
  'use strict';

  const DAYS_PER_SEASON = 7;

  const SEASONS = Object.freeze([
    Object.freeze({ id: 'autumn', name: 'Autumn', term: 'Michaelmas term',
      science: 'Fallen leaves are cellulose. Microbes with cellulase turn them back into soil.' }),
    Object.freeze({ id: 'winter', name: 'Winter', term: 'Hilary term',
      science: 'Cold slows enzymes down. Some microbes make cold-shock proteins and carry on.' }),
    Object.freeze({ id: 'spring', name: 'Spring', term: 'Trinity term',
      science: 'The smell after rain is geosmin, made by Streptomyces in the soil.' }),
    Object.freeze({ id: 'summer', name: 'Summer', term: 'Long Vacation',
      science: 'Thermus aquaticus lives in hot springs. Its polymerase, Taq, powers PCR.' }),
  ]);
  const SEASON_IDS = Object.freeze(SEASONS.map(function (s) { return s.id; }));
  const YEAR_DAYS = DAYS_PER_SEASON * SEASONS.length;

  /* One festival a season, on a fixed day of it (1-7). */
  const FESTIVALS = Object.freeze([
    Object.freeze({ id: 'open-day', season: 'autumn', day: 4, name: 'Open Day', keeper: 'priya',
      blurb: 'Visitors on the quad, and questions to answer.' }),
    Object.freeze({ id: 'living-light', season: 'winter', day: 4, name: 'Festival of Living Light', keeper: 'bex',
      blurb: 'Midwinter. Glowing cultures light the quad.' }),
    Object.freeze({ id: 'science-fair', season: 'spring', day: 5, name: 'Science Fair', keeper: 'coll',
      blurb: "Coll's class judges the campus's best finds." }),
    Object.freeze({ id: 'conference', season: 'summer', day: 4, name: 'Summer Conference', keeper: 'ode',
      blurb: 'Give a talk. Survive the questions.' }),
  ]);

  function whole(n, lo) {
    const v = Math.floor(Number(n));
    return Number.isFinite(v) ? Math.max(lo, v) : lo;
  }

  function season(id) {
    for (const s of SEASONS) if (s.id === id) return s;
    return null;
  }
  function festival(id) {
    for (const f of FESTIVALS) if (f.id === id) return f;
    return null;
  }

  /* Day 1 is the first morning of autumn, year 0. */
  function of(day) {
    const d = whole(day, 1) - 1;
    const s = SEASONS[Math.floor(d / DAYS_PER_SEASON) % SEASONS.length];
    const dayOf = (d % DAYS_PER_SEASON) + 1;
    let fest = null;
    for (const f of FESTIVALS) if (f.season === s.id && f.day === dayOf) fest = f.id;
    return { id: s.id, name: s.name, term: s.term, dayOf: dayOf, year: Math.floor(d / YEAR_DAYS), festival: fest };
  }

  /* The next festival from `day` (today counts): { id, name, in } with `in` days to go. */
  function nextFestival(day) {
    const d = whole(day, 1);
    for (let k = 0; k <= YEAR_DAYS; k++) {
      const f = of(d + k).festival;
      if (f) return { id: f, name: festival(f).name, in: k };
    }
    return null;
  }

  /*
   * The weather at an hour of a day: 'rain', 'snow', 'mist' or 'clear'. FNV-1a over the
   * date and hour, as js/world.js always did, with each season's own chances: wet
   * autumns, snowy winters, April showers, dry summers, and misty autumn and winter
   * mornings.
   */
  function hashOf(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h;
  }
  const WET = Object.freeze({ autumn: 4, winter: 5, spring: 5, summer: 9 });
  function weather(dateKey, hour, seasonId) {
    const id = season(seasonId) ? seasonId : 'autumn';
    const h = hashOf(String(dateKey) + ':' + hour);
    const hr = Math.floor(Number(hour) || 0);
    if (h % WET[id] === 0) return id === 'winter' ? 'snow' : 'rain';
    if (id === 'winter' && h % 13 === 1) return 'rain';
    if ((id === 'autumn' || id === 'winter') && hr >= 6 && hr < 10 && (h >>> 4) % 3 === 0) return 'mist';
    return 'clear';
  }

  /*
   * Short winter days, long summer evenings: the hour the light is drawn for. The day is
   * stretched or squeezed about half past twelve, so a winter dusk starts near half past
   * three and a midsummer night never quite goes dark. The clock itself never changes.
   */
  const STRETCH = Object.freeze({ autumn: 1.1, winter: 1.5, spring: 1, summer: 0.72 });
  function lightHour(hour, seasonId) {
    const f = STRETCH[seasonId] || 1;
    let d = (((Number(hour) || 0) - 12.5) % 24 + 24) % 24;
    if (d >= 12) d -= 24;
    d = Math.max(-12, Math.min(12, d * f));
    return ((12.5 + d) % 24 + 24) % 24;
  }

  /*
   * How each season colours the campus, drawn by js/world-seasons.js: a wash over the
   * whole outdoors (`tint`, [r, g, b, alpha] laid with `op`), what lies on the ground, and
   * what drifts through the air. Colours are from the Endesga palette.
   */
  const LOOK = Object.freeze({
    autumn: Object.freeze({ tint: [247, 118, 34, 0.16], op: 'overlay', ground: 'litter', air: 'leaves',
      colours: ['#f77622', '#e43b44', '#feae34', '#b86f50', '#be4a2f'] }),
    winter: Object.freeze({ tint: [192, 203, 220, 0.3], op: 'multiply', ground: 'frost', air: 'flurry',
      colours: ['#ffffff', '#c0cbdc', '#8b9bb4'] }),
    spring: Object.freeze({ tint: [99, 199, 77, 0.1], op: 'overlay', ground: 'flowers', air: 'petals',
      colours: ['#f6757a', '#ffffff', '#e8b796', '#fee761'] }),
    summer: Object.freeze({ tint: [254, 174, 52, 0.16], op: 'overlay', ground: null, air: 'down',
      colours: ['#ffffff', '#fee761', '#ead4aa'] }),
  });

  return {
    DAYS_PER_SEASON: DAYS_PER_SEASON,
    YEAR_DAYS: YEAR_DAYS,
    SEASONS: SEASONS,
    SEASON_IDS: SEASON_IDS,
    FESTIVALS: FESTIVALS,
    LOOK: LOOK,
    season: season,
    festival: festival,
    of: of,
    nextFestival: nextFestival,
    weather: weather,
    lightHour: lightHour,
  };
});
