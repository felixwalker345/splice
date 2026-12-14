/*
 * Splice: achievements. Plain data and pure functions, no DOM, no storage.
 *
 * Stars grade one level. Achievements are for everything that cuts across levels: the
 * lean answer, the hundredth run, the circuit that lived through a virus, every
 * chemical tried at least once. Each one says what it wants in plain words before it
 * is earned, because an achievement nobody can aim at is only a surprise.
 *
 * Three ideas keep this honest and testable:
 *
 *   view    what one run looked like: the objective context the level's own checks
 *           read, plus the level and the run's outcome. Nothing is invented here.
 *   stats   the counters that outlive a run, updated by recordRun. Pure: hand it the
 *           old stats and a view, get the new stats back.
 *   notes   facts other modules know and this one cannot: a chaos event survived, a
 *           creature found, a dish full of glowing cells. They arrive through note(),
 *           which is the only way in, so an achievement that depends on a module that
 *           is not loaded simply stays unearned.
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
    ns.achievements = api;
  }
})(function (parts) {
  'use strict';

  const { PARTS, INDUCERS } = parts;

  /* What counts as lean: a construct of this many blocks or fewer. */
  const LEAN_BLOCKS = 4;

  /* Every part a player can actually reach, which is what "all of them" means. */
  function shownParts() {
    return PARTS.filter(function (p) { return p.shown; }).map(function (p) { return p.id; });
  }

  /* ------------------------------------------------------------- the stats */

  function newStats() {
    return {
      runs: 0,
      cleanRuns: 0,
      levelsCleared: [],
      threeStarred: [],
      partsUsed: [],
      chemicalsUsed: [],
      sandboxRuns: 0,
      kept: 0,
      /* The leanest passing answer ever given, in blocks and in load. */
      leanestBlocks: null,
      lightestLoad: null,
      /* What other modules have told us. See note(). */
      notes: Object.create(null),
    };
  }

  function addTo(list, value) {
    if (list.indexOf(value) === -1) list.push(value);
  }

  /*
   * Fold one run into the stats. Returns a new stats object; the one handed in is not
   * touched, so a caller can compare before and after.
   */
  function recordRun(stats, view) {
    const next = cloneStats(stats);
    const ctx = (view && view.ctx) || {};
    const level = (view && view.level) || null;
    const outcome = (view && view.outcome) || {};
    const sandbox = !!(view && view.sandbox);

    next.runs += 1;
    if (sandbox) next.sandboxRuns += 1;
    if (ctx.validation && ctx.validation.errors && ctx.validation.errors.length === 0) {
      next.cleanRuns += 1;
    }
    for (const id of ctx.construct || []) addTo(next.partsUsed, id);
    for (const id of Object.keys((ctx.result && ctx.result.chemicals) || {})) {
      if (((ctx.result.chemicals || {})[id] || 0) > 0) addTo(next.chemicalsUsed, id);
    }

    if (level && outcome.passed && !sandbox) {
      addTo(next.levelsCleared, level.id);
      if (outcome.stars >= 3) addTo(next.threeStarred, level.id);
      const blocks = (ctx.construct || []).length;
      if (next.leanestBlocks === null || blocks < next.leanestBlocks) next.leanestBlocks = blocks;
      const load = typeof ctx.burden === 'number' ? ctx.burden : null;
      if (load !== null && (next.lightestLoad === null || load < next.lightestLoad)) {
        next.lightestLoad = load;
      }
    }
    return next;
  }

  /* Count a construct kept on the shelf. */
  function recordKeep(stats) {
    const next = cloneStats(stats);
    next.kept += 1;
    return next;
  }

  /*
   * Record something another module knows. value is a plain number or true; a number
   * is kept at its highest, so "200 cells glowed at once" survives the dish emptying.
   * Returns new stats.
   */
  function note(stats, id, value) {
    const next = cloneStats(stats);
    const v = value === undefined ? true : value;
    if (typeof v === 'number') {
      const had = typeof next.notes[id] === 'number' ? next.notes[id] : -Infinity;
      next.notes[id] = Math.max(had, v);
    } else {
      next.notes[id] = !!v;
    }
    return next;
  }

  function cloneStats(stats) {
    const base = newStats();
    const from = stats || base;
    return {
      runs: from.runs || 0,
      cleanRuns: from.cleanRuns || 0,
      levelsCleared: (from.levelsCleared || []).slice(),
      threeStarred: (from.threeStarred || []).slice(),
      partsUsed: (from.partsUsed || []).slice(),
      chemicalsUsed: (from.chemicalsUsed || []).slice(),
      sandboxRuns: from.sandboxRuns || 0,
      kept: from.kept || 0,
      leanestBlocks: from.leanestBlocks === undefined ? null : from.leanestBlocks,
      lightestLoad: from.lightestLoad === undefined ? null : from.lightestLoad,
      notes: Object.assign(Object.create(null), from.notes || {}),
    };
  }

  /* Read a note that holds a number, or 0 when nothing has been recorded. */
  function noteValue(stats, id) {
    const v = stats && stats.notes ? stats.notes[id] : undefined;
    return typeof v === 'number' ? v : 0;
  }

  function noted(stats, id) {
    const v = stats && stats.notes ? stats.notes[id] : undefined;
    return typeof v === 'number' ? v > 0 : !!v;
  }

  /* -------------------------------------------------------- the achievements

   Each check is handed { ctx, level, outcome, stats, sandbox }. The stats are already
   updated with the run being judged, so "a hundred runs" is true on the hundredth.
  */

  const ACHIEVEMENTS = Object.freeze([
    Object.freeze({
      id: 'first-light',
      name: 'First Light',
      xp: 25,
      desc: 'Green glow passed 300 AU for the first time.',
      wants: 'Make a cell glow green.',
      check: function (v) {
        return !!v.ctx.result && (v.ctx.result.final.GFP || 0) > v.ctx.onAbove;
      },
    }),
    Object.freeze({
      id: 'full-spectrum',
      name: 'Full Spectrum',
      xp: 25,
      desc: 'Green and red both glowed at once.',
      wants: 'Get both colours over 300 AU in one cell.',
      check: function (v) {
        return !!v.ctx.result &&
          (v.ctx.result.final.GFP || 0) > v.ctx.onAbove &&
          (v.ctx.result.final.RFP || 0) > v.ctx.onAbove;
      },
    }),
    Object.freeze({
      id: 'clean-build',
      name: 'Clean Build',
      xp: 25,
      desc: 'Passed a level with no errors and no warnings.',
      wants: 'Pass a level with nothing flagged at all.',
      check: function (v) {
        return !!v.outcome.passed &&
          v.ctx.validation.errors.length === 0 &&
          v.ctx.validation.warnings.length === 0;
      },
    }),
    Object.freeze({
      id: 'minimalist',
      name: 'Minimalist',
      xp: 25,
      desc: 'Passed a level with ' + LEAN_BLOCKS + ' blocks or fewer.',
      wants: 'Pass a level without a block to spare.',
      check: function (v) {
        return !!v.outcome.passed && v.ctx.construct.length <= LEAN_BLOCKS;
      },
    }),
    Object.freeze({
      id: 'featherweight',
      name: 'Featherweight',
      xp: 25,
      desc: 'Passed a level with the load at 0.40 or less.',
      wants: 'Pass a level that barely troubles the cell.',
      check: function (v) {
        return !!v.outcome.passed && typeof v.ctx.burden === 'number' && v.ctx.burden <= 0.4 + 1e-9;
      },
    }),
    Object.freeze({
      id: 'three-stars',
      name: 'Full Marks',
      xp: 50,
      desc: 'Took all three stars on a level.',
      wants: 'Meet the goal, the block par and the load par at once.',
      check: function (v) {
        return v.stats.threeStarred.length > 0;
      },
    }),
    Object.freeze({
      id: 'honours',
      name: 'Honours',
      xp: 75,
      desc: 'Three stars on every level in chapter one.',
      wants: 'Go back for the stars you left behind in chapter one.',
      check: function (v) {
        const chapter = (v.chapters || []).find(function (c) { return c.id === 1; });
        if (!chapter) return false;
        return chapter.levels.every(function (id) {
          return v.stats.threeStarred.indexOf(id) !== -1;
        });
      },
    }),
    Object.freeze({
      id: 'well-read',
      name: 'Well Read',
      xp: 50,
      desc: 'Every chemical on the shelf has been tried at least once.',
      wants: 'Run something with each of the three chemicals.',
      check: function (v) {
        return Object.keys(INDUCERS).every(function (id) {
          return v.stats.chemicalsUsed.indexOf(id) !== -1;
        });
      },
    }),
    Object.freeze({
      id: 'quartermaster',
      name: 'Quartermaster',
      xp: 50,
      desc: 'Every part in the drawer has been used in a run.',
      wants: 'Put each part into a construct at least once.',
      check: function (v) {
        return shownParts().every(function (id) {
          return v.stats.partsUsed.indexOf(id) !== -1;
        });
      },
    }),
    Object.freeze({
      id: 'fifty-runs',
      name: 'Bench Hours',
      xp: 25,
      desc: 'Fifty runs. The bench is starting to feel like yours.',
      wants: 'Keep running circuits.',
      check: function (v) { return v.stats.runs >= 50; },
    }),
    Object.freeze({
      id: 'two-hundred-runs',
      name: 'Old Hand',
      xp: 50,
      desc: 'Two hundred runs.',
      wants: 'Keep running circuits. A lot of them.',
      check: function (v) { return v.stats.runs >= 200; },
    }),
    Object.freeze({
      id: 'curator',
      name: 'Curator',
      xp: 25,
      desc: 'Ten constructs kept on the shelf.',
      wants: 'Keep ten constructs worth coming back to.',
      check: function (v) { return v.stats.kept >= 10; },
    }),
    Object.freeze({
      id: 'free-hand',
      name: 'Free Hand',
      xp: 25,
      desc: 'Twenty runs in the sandbox, with nothing being marked.',
      wants: 'Build for the sake of it.',
      check: function (v) { return v.stats.sandboxRuns >= 20; },
    }),
    /* ---- the ones other modules tell us about ---- */
    Object.freeze({
      id: 'survivor',
      name: 'Survivor',
      xp: 50,
      desc: 'A circuit came through a chaos event still glowing.',
      wants: 'Turn chaos on and keep your reporters lit.',
      needs: 'chaos',
      check: function (v) { return noted(v.stats, 'chaos-survived'); },
    }),
    Object.freeze({
      id: 'hardy',
      name: 'Hardy',
      xp: 75,
      desc: 'Survived every kind of chaos event at least once.',
      wants: 'Live through the virus, the heat shock and the sugar rush.',
      needs: 'chaos',
      check: function (v) { return noted(v.stats, 'chaos-all-survived'); },
    }),
    Object.freeze({
      id: 'shoestring',
      name: 'Shoestring',
      xp: 75,
      desc: 'Survived a chaos event with ' + LEAN_BLOCKS + ' blocks or fewer.',
      wants: 'Live through chaos on the leanest circuit that works.',
      needs: 'chaos',
      /*
       * A note holding a number is kept at its highest, which is the wrong way round
       * for a smallest-ever block count, so this one is a plain fact: whoever records
       * it has the construct in hand and can measure it against LEAN_BLOCKS.
       */
      check: function (v) { return noted(v.stats, 'chaos-survived-lean'); },
    }),
    Object.freeze({
      id: 'glowing-city',
      name: 'Glowing City',
      xp: 50,
      desc: 'Two hundred cells glowing in the dish at once.',
      wants: 'Grow a colony until the whole dish is lit.',
      needs: 'creatures',
      check: function (v) { return noteValue(v.stats, 'cells-lit') >= 200; },
    }),
    Object.freeze({
      id: 'menagerie',
      name: 'Menagerie',
      xp: 50,
      desc: 'Six kinds of creature grown.',
      wants: 'Build circuits different enough to grow different creatures.',
      needs: 'creatures',
      check: function (v) { return noteValue(v.stats, 'creatures-found') >= 6; },
    }),
    Object.freeze({
      id: 'glass-world',
      name: 'Glass World',
      xp: 75,
      desc: 'Two strains living side by side in the terrarium.',
      wants: 'Put two strains in the glass and keep them both alive.',
      needs: 'creatures',
      check: function (v) { return noteValue(v.stats, 'terrarium-together') >= 2; },
    }),
    Object.freeze({
      id: 'overheard',
      name: 'Overheard',
      xp: 100,
      desc: 'One strain lit up by a neighbour\'s signal.',
      wants: 'Put a quorum strain in the glass with something that calls out.',
      needs: 'creatures',
      check: function (v) { return noted(v.stats, 'terrarium-chorus'); },
    }),
    Object.freeze({
      id: 'first-swimmer',
      name: 'First Swimmer',
      xp: 75,
      desc: 'A circuit that drives a cell to where it wants to be.',
      wants: 'Clear a dish at the swimming dish on the bench.',
      needs: 'swim',
      check: function (v) { return noteValue(v.stats, 'swim-cleared') >= 1; },
    }),
    Object.freeze({
      id: 'chemotaxis',
      name: 'Chemotaxis',
      xp: 150,
      desc: 'Every dish in the flow tray cleared.',
      wants: 'Clear all six dishes: sugar, lamp, licence, crowd, rival and race.',
      needs: 'swim',
      check: function (v) { return noteValue(v.stats, 'swim-cleared') >= 6; },
    }),
    Object.freeze({
      id: 'bottled-up',
      name: 'Bottled Up',
      xp: 100,
      desc: 'Three kinds bottled out of the terrarium.',
      wants: 'Keep a strain alive in the glass for a day, three different kinds.',
      needs: 'creatures',
      check: function (v) { return noteValue(v.stats, 'terrarium-bottled') >= 3; },
    }),
    Object.freeze({
      id: 'minimal-cell',
      name: 'Minimal Cell',
      xp: 150,
      desc: 'A genome of 531 kb or less that still divides.',
      wants: 'Cut the design board down to syn3.0 and transplant it.',
      needs: 'lab',
      check: function (v) { return noted(v.stats, 'genome-minimal'); },
    }),
    Object.freeze({
      id: 'what-does-this-do',
      name: 'What Does This Do?',
      xp: 75,
      desc: 'All five unknown-function clusters screened.',
      wants: 'Screen the unknowns on the design board instead of guessing.',
      needs: 'lab',
      check: function (v) { return noted(v.stats, 'genome-screened-all'); },
    }),
    Object.freeze({
      id: 'under-contract',
      name: 'Under Contract',
      xp: 50,
      desc: 'A job from the contracts board delivered.',
      wants: 'Take a contract off the board and meet its terms.',
      needs: 'lab',
      check: function (v) { return noted(v.stats, 'contracts-done'); },
    }),
    Object.freeze({
      id: 'preferred-supplier',
      name: 'Preferred Supplier',
      xp: 100,
      desc: 'Four contracts delivered.',
      wants: 'Keep the board clear.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'contracts-done') >= 4; },
    }),
    Object.freeze({
      id: 'kitted-out',
      name: 'Kitted Out',
      xp: 75,
      desc: 'Three pieces of gear bought for the lab.',
      wants: 'Spend experience on the bench itself.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'upgrades-bought') >= 3; },
    }),
    Object.freeze({
      id: 'corridor-rival',
      name: 'Corridor Rival',
      xp: 75,
      desc: "Three of Dr Vance's wagers won.",
      wants: 'Take her bets and win them.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'wagers-won') >= 3; },
    }),
    Object.freeze({
      id: 'good-company',
      name: 'Good Company',
      xp: 75,
      desc: 'Three people in this building call you a friend.',
      wants: 'Keep working with the same people, and let the cat in.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'friends-made') >= 3; },
    }),
    Object.freeze({
      id: 'glow-off',
      name: 'The Glow-off',
      xp: 150,
      desc: 'Dr Vance beaten at her own bench.',
      wants: 'Take her last wager and out-shine her entry.',
      needs: 'lab',
      check: function (v) { return noted(v.stats, 'rivalry-finale'); },
    }),
    Object.freeze({
      id: 'rung-back',
      name: 'Rung Back',
      xp: 100,
      desc: 'Three jobs delivered for one client.',
      wants: 'Finish what a client started, then what they ask for next.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'client-regular') >= 3; },
    }),
    Object.freeze({
      id: 'cat-person',
      name: 'Cat Person',
      xp: 25,
      desc: 'Pellet has been in ten times.',
      wants: 'Keep working. She will turn up.',
      needs: 'lab',
      check: function (v) { return noteValue(v.stats, 'cat-visits') >= 10; },
    }),
    Object.freeze({
      id: 'mutant',
      name: 'Mutant',
      xp: 50,
      desc: 'A mutation turned up in a circuit and was put to work rather than fixed.',
      wants: 'Leave a lucky mutation in place and pass something with it.',
      needs: 'lab',
      check: function (v) { return noted(v.stats, 'mutation-exploited'); },
    }),
    Object.freeze({
      id: 'clean-slide',
      name: 'Clean Slide',
      xp: 50,
      desc: 'Every protein on a microscope slide tagged, with nothing tagged in error.',
      wants: 'Stain a run, then tag every speck asked for and leave the clutter alone.',
      needs: 'microscope',
      check: function (v) { return noted(v.stats, 'microscope-sweep'); },
    }),
    Object.freeze({
      id: 'cytologist',
      name: 'Cytologist',
      xp: 75,
      desc: 'A hundred proteins tagged down the microscope.',
      wants: 'Keep taking slides: every speck you tag counts towards it.',
      needs: 'microscope',
      check: function (v) { return noteValue(v.stats, 'proteins-tagged') >= 100; },
    }),
    Object.freeze({
      id: 'gel-reader',
      name: 'Gel Reader',
      xp: 50,
      desc: 'An unlabelled plasmid named from its bands alone.',
      wants: 'Read the gel at the tank and pick the plasmid the bands came from.',
      needs: 'gel',
      check: function (v) { return noteValue(v.stats, 'gels-read') >= 1; },
    }),
    Object.freeze({
      id: 'steady-hand',
      name: 'Steady Hand',
      xp: 75,
      desc: 'Five plasmids read off the gel in a row, without a wrong call.',
      wants: 'Keep a run going at the gel tank: five right, one after another.',
      needs: 'gel',
      check: function (v) { return noted(v.stats, 'gel-streak'); },
    }),
  ]);

  function byId(id) {
    return ACHIEVEMENTS.find(function (a) { return a.id === id; }) || null;
  }

  /*
   * Which achievements this view has just earned, given the ones already held. An
   * achievement is earned once and never lost, so held ids are never re-checked and a
   * later worse run cannot take one away.
   */
  function earnedNow(view, held) {
    const have = held || Object.create(null);
    const out = [];
    for (const achievement of ACHIEVEMENTS) {
      if (have[achievement.id]) continue;
      let got = false;
      try {
        got = !!achievement.check(view);
      } catch (e) {
        got = false; /* a broken check never breaks a run */
      }
      if (got) out.push(achievement);
    }
    return out;
  }

  /* What all of them are worth, for the rank thresholds to be sane against. */
  function totalXp() {
    return ACHIEVEMENTS.reduce(function (sum, a) { return sum + a.xp; }, 0);
  }

  return {
    ACHIEVEMENTS: ACHIEVEMENTS,
    LEAN_BLOCKS: LEAN_BLOCKS,
    byId: byId,
    newStats: newStats,
    cloneStats: cloneStats,
    recordRun: recordRun,
    recordKeep: recordKeep,
    note: note,
    noted: noted,
    noteValue: noteValue,
    earnedNow: earnedNow,
    totalXp: totalXp,
  };
});
