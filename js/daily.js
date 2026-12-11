/*
 * Splice: the daily puzzle. Plain data and pure functions. Nothing here touches the
 * DOM, the clock, or storage: the day is passed in, so a test can ask for any day.
 *
 * Every day gets one puzzle, made from the date alone, so it is the same puzzle for
 * everyone and needs no server. The puzzle is built backwards: a hidden answer is put
 * together from real parts and run through the engine, and the targets are read off
 * what that answer actually does. So every puzzle has at least one answer, by
 * construction, and the tests check a year of them.
 *
 * Four kinds of puzzle take turns:
 *   band    land one glow inside a band, on a small bench, in a few blocks
 *   pair    land two glows in two bands at once
 *   switch  a switch that is dark without its chemical and in a band with it
 *   storm   keep a glow above the ON line through a chaos event that always strikes
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), engine: require('./engine.js'), chaos: require('./chaos.js') }
    : { parts: globalThis.Splice.parts, engine: globalThis.Splice.engine, chaos: globalThis.Splice.chaos };
  const api = factory(deps.parts, deps.engine, deps.chaos);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.daily = api;
  }
})(function (parts, engine, chaos) {
  'use strict';

  const { CONSTANTS, getPart } = parts;

  /* Day one. Puzzle numbers count from here, so the first daily is number 1. */
  const EPOCH = '2026-12-11';
  const KINDS = Object.freeze(['band', 'pair', 'switch', 'storm']);

  const PROMOTERS = Object.freeze(['J23119', 'J23106', 'J23117']);
  const RBSES = Object.freeze(['B0034', 'B0032', 'B0031']);
  const REPORTERS = Object.freeze(['GFP', 'RFP']);
  const SWITCHES = Object.freeze([
    Object.freeze({ promoter: 'pLac', chemical: 'IPTG' }),
    Object.freeze({ promoter: 'pBAD', chemical: 'arabinose' }),
  ]);
  /* Parts that may turn up on the bench as decoys. None is collectable. */
  const DECOYS = Object.freeze(['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0010', 'LacI', 'pBAD', 'pLac']);

  /* ------------------------------------------------------------------ dates */

  /* A local calendar date as YYYY-MM-DD. */
  function dateKey(date) {
    const d = date || new Date();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /* Whole days from one key to another, by the calendar, so clock changes never count. */
  function daysBetween(a, b) {
    const pa = a.split('-').map(Number);
    const pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }

  /* The key a whole number of days away. */
  function shiftKey(key, days) {
    const p = key.split('-').map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    return d.getUTCFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /* The puzzle number for a day. Day one is 1. */
  function numberFor(key) {
    return daysBetween(EPOCH, key) + 1;
  }

  /* --------------------------------------------------------------- randomness */

  /* A 32 bit hash of a string, so a date becomes a seed. */
  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  /* mulberry32: small, fast, and the same in every browser. */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function choose(random, list) {
    return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  }

  /* ------------------------------------------------------------------ bands */

  /*
   * A band around a level: 15 percent either side, at least 40 AU wide each way, and
   * never reaching down into the dark. Rounded to tens so it reads cleanly.
   */
  function bandAround(v) {
    const half = Math.max(40, v * 0.15);
    const lo = Math.max(CONSTANTS.offBelow, Math.floor((v - half) / 10) * 10);
    const hi = Math.ceil((v + half) / 10) * 10;
    return { lo: lo, hi: hi };
  }

  function inBand(v, band) {
    return typeof v === 'number' && v >= band.lo && v <= band.hi;
  }

  function nameOf(id) {
    const p = getPart(id);
    return p ? p.plain : id;
  }

  /* ------------------------------------------------------------- the puzzles */

  /* One transcription unit: promoter, entry site, reporter, stop. */
  function unit(promoter, rbs, gene) {
    return [promoter, rbs, gene, 'B0015'];
  }

  /*
   * Hidden answers worth asking for. A band answer must actually glow, or the puzzle
   * is just "build nothing", so the weakest combinations are skipped.
   */
  function glowingUnit(random, gene) {
    for (let tries = 0; tries < 50; tries++) {
      const ids = unit(choose(random, PROMOTERS), choose(random, RBSES), gene);
      const v = engine.simulate(ids).final[gene];
      if (v > 150) return { ids: ids, level: v };
    }
    const ids = unit('J23106', 'B0034', gene);
    return { ids: ids, level: engine.simulate(ids).final[gene] };
  }

  function makeBand(random) {
    const gene = choose(random, REPORTERS);
    const hidden = glowingUnit(random, gene);
    const band = bandAround(hidden.level);
    return {
      kind: 'band',
      title: 'Land in the band',
      goal: nameOf(gene) + ' between ' + band.lo + ' and ' + band.hi + ' AU.',
      answer: hidden.ids,
      targets: [{ protein: gene, band: band }],
      chemicals: [],
    };
  }

  function makePair(random) {
    const first = glowingUnit(random, 'GFP');
    const second = glowingUnit(random, 'RFP');
    const ids = first.ids.concat(second.ids);
    const result = engine.simulate(ids);
    const g = bandAround(result.final.GFP);
    const r = bandAround(result.final.RFP);
    return {
      kind: 'pair',
      title: 'Two at once',
      goal: 'Green glow between ' + g.lo + ' and ' + g.hi + ' AU, and red glow between ' +
        r.lo + ' and ' + r.hi + ' AU, in one cell.',
      answer: ids,
      targets: [{ protein: 'GFP', band: g }, { protein: 'RFP', band: r }],
      chemicals: [],
    };
  }

  function makeSwitch(random) {
    const sw = choose(random, SWITCHES);
    const gene = choose(random, REPORTERS);
    const chem = parts.INDUCERS[sw.chemical];
    /* Only a strong entry site lifts a switch well clear of the dark, so use it. */
    const ids = unit(sw.promoter, 'B0034', gene);
    const lit = engine.simulate(ids, { chemicals: { [sw.chemical]: chem.onValue } }).final[gene];
    const band = bandAround(lit);
    return {
      kind: 'switch',
      title: 'Flip the switch',
      goal: nameOf(gene) + ' dark with no ' + chem.plain + ', then between ' + band.lo +
        ' and ' + band.hi + ' AU with ' + chem.plain + ', from one construct.',
      answer: ids,
      targets: [{ protein: gene, band: band }],
      chemicals: [sw.chemical],
      switchOn: sw.chemical,
    };
  }

  function makeStorm(random) {
    const event = choose(random, chaos.EVENTS);
    const gene = choose(random, REPORTERS);
    /* Find a single unit that survives; the strongest always does. */
    let ids = unit('J23119', 'B0034', gene);
    for (let tries = 0; tries < 30; tries++) {
      const candidate = unit(choose(random, PROMOTERS), choose(random, RBSES), gene);
      const v = engine.simulate(candidate, { events: chaos.simEvents(event) }).final[gene];
      if (v > CONSTANTS.onAbove) {
        ids = candidate;
        break;
      }
    }
    return {
      kind: 'storm',
      title: 'Weather the ' + event.name.toLowerCase(),
      goal: 'A ' + event.name.toLowerCase() + ' strikes every run at ' + event.from +
        ' minutes. Keep ' + nameOf(gene).toLowerCase() + ' above ' + CONSTANTS.onAbove +
        ' AU to the end.',
      answer: ids,
      targets: [{ protein: gene, band: { lo: CONSTANTS.onAbove, hi: Infinity } }],
      chemicals: [],
      event: event.id,
    };
  }

  const MAKERS = { band: makeBand, pair: makePair, switch: makeSwitch, storm: makeStorm };

  /*
   * The puzzle for a day. The kind cycles so a week has a mix, and everything else
   * comes from the day's seed. The bench is the hidden answer's parts plus three
   * decoys, shuffled, and the block limit is the hidden answer's length.
   */
  function puzzleFor(key) {
    const random = rng(hash('splice:' + key));
    const number = numberFor(key);
    const kind = KINDS[((number % KINDS.length) + KINDS.length) % KINDS.length];
    const spec = MAKERS[kind](random);

    const bench = [];
    for (const id of spec.answer) if (bench.indexOf(id) === -1) bench.push(id);
    let guard = 0;
    while (bench.length < new Set(spec.answer).size + 3 && guard++ < 100) {
      const id = choose(random, DECOYS);
      if (bench.indexOf(id) === -1) bench.push(id);
    }
    /* A fixed order on the bench: the palette sorts by type anyway. */
    bench.sort();

    return Object.freeze({
      key: key,
      number: number,
      kind: spec.kind,
      title: spec.title,
      goal: spec.goal + ' Use ' + spec.answer.length + ' blocks or fewer.',
      answer: Object.freeze(spec.answer.slice()),
      maxBlocks: spec.answer.length,
      bench: Object.freeze(bench),
      chemicals: Object.freeze(spec.chemicals.slice()),
      targets: Object.freeze(spec.targets),
      switchOn: spec.switchOn || null,
      event: spec.event || null,
    });
  }

  /* ---------------------------------------------------------------- judging */

  function bandText(band) {
    return band.hi === Infinity ? 'above ' + band.lo + ' AU' : band.lo + ' to ' + band.hi + ' AU';
  }

  function levelOf(run, protein) {
    return run && run.final ? run.final[protein] : undefined;
  }

  function chemIn(run, id) {
    return !!(run && run.chemicals && run.chemicals[id] > 0);
  }

  /* The runs of this exact construct so far, the current one included. */
  function sameConstruct(ctx) {
    const key = ctx.construct.join(',');
    const out = (ctx.runs || []).filter(function (r) {
      return r.construct && r.construct.join(',') === key;
    });
    if (out.indexOf(ctx.result) === -1) out.push(ctx.result);
    return out;
  }

  /*
   * The objectives for a puzzle, in the shape the game's levels use, so the mission
   * panel shows them like any other level. Each checks simulation output only.
   */
  function objectivesFor(puzzle) {
    const out = [];
    for (const target of puzzle.targets) {
      const p = target.protein;
      if (puzzle.switchOn) {
        const chemId = puzzle.switchOn;
        const plain = parts.INDUCERS[chemId].plain;
        out.push({
          id: 'dark-' + p,
          text: nameOf(p) + ' dark with no ' + plain + ', below ' + CONSTANTS.offBelow + ' AU',
          check: function (ctx) {
            return sameConstruct(ctx).some(function (r) {
              return !chemIn(r, chemId) && levelOf(r, p) !== undefined && levelOf(r, p) < CONSTANTS.offBelow;
            });
          },
          progress: function (ctx) {
            const v = levelOf(ctx.result, p);
            return v === undefined || chemIn(ctx.result, chemId) ? null : Math.round(v) + ' AU';
          },
        });
        out.push({
          id: 'lit-' + p,
          text: nameOf(p) + ' ' + bandText(target.band) + ' with ' + plain,
          check: function (ctx) {
            return sameConstruct(ctx).some(function (r) {
              return chemIn(r, chemId) && inBand(levelOf(r, p), target.band);
            });
          },
          progress: function (ctx) {
            const v = levelOf(ctx.result, p);
            return v === undefined || !chemIn(ctx.result, chemId) ? null : Math.round(v) + ' AU';
          },
        });
      } else {
        out.push({
          id: 'band-' + p,
          text: nameOf(p) + ' ' + bandText(target.band) +
            (puzzle.event ? ', through the storm' : ''),
          check: function (ctx) {
            return !!ctx.result && inBand(levelOf(ctx.result, p), target.band);
          },
          progress: function (ctx) {
            const v = levelOf(ctx.result, p);
            return v === undefined ? null : Math.round(v) + ' AU';
          },
        });
      }
    }
    out.push({
      id: 'blocks',
      text: puzzle.maxBlocks + ' blocks or fewer, with no errors',
      check: function (ctx) {
        return ctx.construct.length <= puzzle.maxBlocks && ctx.validation.errors.length === 0;
      },
      progress: function (ctx) {
        return ctx.construct.length + ' of ' + puzzle.maxBlocks;
      },
    });
    return out;
  }

  /*
   * How one run went, for the share grid: hit when every objective holds, near when
   * every target glow is within twice its band's reach, miss otherwise.
   */
  function grade(puzzle, ctx) {
    const objectives = objectivesFor(puzzle);
    if (ctx.result && objectives.every(function (o) { return o.check(ctx); })) return 'hit';
    if (!ctx.result) return 'miss';
    const near = puzzle.targets.every(function (t) {
      const v = levelOf(ctx.result, t.protein);
      if (v === undefined) return false;
      if (puzzle.switchOn && !chemIn(ctx.result, puzzle.switchOn)) return v < CONSTANTS.offBelow * 2;
      const hi = t.band.hi === Infinity ? Infinity : t.band.hi + (t.band.hi - t.band.lo);
      const lo = t.band.lo - (t.band.hi === Infinity ? t.band.lo / 3 : t.band.hi - t.band.lo);
      return v >= lo && v <= hi;
    });
    return near ? 'near' : 'miss';
  }

  /* The level object the game plays, built from a puzzle. */
  function levelFor(puzzle) {
    return Object.freeze({
      id: 'daily',
      custom: true,
      daily: puzzle,
      eyebrow: 'Daily puzzle #' + puzzle.number,
      title: puzzle.title,
      goal: puzzle.goal,
      intro: 'One puzzle a day, the same for everyone. Only the parts on the bench are ' +
        'yours today. Every run counts towards your share grid.',
      unlocks: puzzle.bench,
      chemicals: puzzle.chemicals,
      seed: Object.freeze([]),
      par: null,
      hintAfter: Infinity,
      hints: Object.freeze([]),
      objectives: Object.freeze(objectivesFor(puzzle).map(Object.freeze)),
      events: puzzle.event ? chaos.simEvents(chaos.eventById(puzzle.event)) : null,
    });
  }

  /* ---------------------------------------------------------------- streaks */

  /*
   * The streak on a day: consecutive solved days ending today, or ending yesterday
   * while today is still unsolved, so a streak does not break before the day is out.
   */
  function streak(solved, today) {
    const has = function (k) { return !!(solved && solved[k]); };
    let day = has(today) ? today : shiftKey(today, -1);
    let n = 0;
    while (has(day)) {
      n++;
      day = shiftKey(day, -1);
    }
    return n;
  }

  /* The longest run of consecutive solved days on record. */
  function bestStreak(solved) {
    const keys = Object.keys(solved || {}).filter(function (k) { return solved[k]; }).sort();
    let best = 0;
    let run = 0;
    let prev = null;
    for (const k of keys) {
      run = prev && daysBetween(prev, k) === 1 ? run + 1 : 1;
      if (run > best) best = run;
      prev = k;
    }
    return best;
  }

  /* --------------------------------------------------------------- sharing */

  const SQUARES = Object.freeze({ hit: '🟩', near: '🟨', miss: '⬛' });
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function prettyDate(key) {
    const p = key.split('-').map(Number);
    return p[2] + ' ' + MONTHS[p[1] - 1] + ' ' + p[0];
  }

  /*
   * The text a player can paste anywhere. It gives the result away, not the answer:
   * the grid, the run count, the blocks used, and the streak.
   */
  function shareText(puzzle, entry, streakNow) {
    const grid = (entry.grid || []).map(function (g) { return SQUARES[g] || SQUARES.miss; }).join('');
    const lines = [
      'Splice daily #' + puzzle.number + ', ' + prettyDate(puzzle.key),
      puzzle.title,
      grid,
    ];
    if (entry.solved) {
      lines.push('Solved in ' + entry.runs + (entry.runs === 1 ? ' run' : ' runs') + ' with ' +
        entry.blocks + ' blocks.');
    } else {
      lines.push('Not solved yet, ' + entry.runs + (entry.runs === 1 ? ' run' : ' runs') + ' in.');
    }
    if (streakNow > 0) lines.push('Streak ' + streakNow + (streakNow === 1 ? ' day' : ' days') + '.');
    return lines.join('\n');
  }

  /* --------------------------------------------------------------- records */

  /* A day's record after one more run. Runs after the solve are not counted. */
  function recordRun(entry, gradeNow, blocks) {
    const was = entry || { runs: 0, grid: [], solved: false, blocks: null };
    if (was.solved) return was;
    const next = {
      runs: was.runs + 1,
      grid: was.grid.concat([gradeNow]).slice(-30),
      solved: gradeNow === 'hit',
      blocks: gradeNow === 'hit' ? blocks : null,
    };
    return next;
  }

  /* Tidy stored records, dropping anything malformed. */
  function sanitise(data) {
    const out = { v: 1, days: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.days || typeof data.days !== 'object') return out;
    for (const key of Object.keys(data.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
      const d = data.days[key];
      if (!d || typeof d !== 'object') continue;
      const runs = Math.floor(d.runs);
      if (!isFinite(runs) || runs < 0) continue;
      const grid = Array.isArray(d.grid)
        ? d.grid.filter(function (g) { return g === 'hit' || g === 'near' || g === 'miss'; }).slice(-30)
        : [];
      out.days[key] = {
        runs: runs,
        grid: grid,
        solved: d.solved === true,
        blocks: typeof d.blocks === 'number' && isFinite(d.blocks) ? Math.floor(d.blocks) : null,
      };
    }
    return out;
  }

  function solvedDays(record) {
    const out = Object.create(null);
    for (const key of Object.keys(record.days)) if (record.days[key].solved) out[key] = true;
    return out;
  }

  return {
    EPOCH: EPOCH,
    KINDS: KINDS,
    SQUARES: SQUARES,
    dateKey: dateKey,
    daysBetween: daysBetween,
    shiftKey: shiftKey,
    numberFor: numberFor,
    hash: hash,
    rng: rng,
    bandAround: bandAround,
    inBand: inBand,
    puzzleFor: puzzleFor,
    objectivesFor: objectivesFor,
    grade: grade,
    levelFor: levelFor,
    streak: streak,
    bestStreak: bestStreak,
    shareText: shareText,
    recordRun: recordRun,
    sanitise: sanitise,
    solvedDays: solvedDays,
    prettyDate: prettyDate,
  };
});
