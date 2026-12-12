/*
 * Splice: everything that touches the DOM.
 *
 * The model lives in js/engine.js and knows nothing about this file. This one reads
 * the construct out of the interface, hands it to the model, and draws what comes back.
 *
 * No modal dialogues, no alert, no confirm, no prompt.
 */
(function () {
  'use strict';

  const parts = globalThis.Splice.parts;
  const engine = globalThis.Splice.engine;
  const lessons = globalThis.Splice.lessons;
  const story = globalThis.Splice.story;
  const shelf = globalThis.Splice.shelf;
  const ranks = globalThis.Splice.ranks;
  const rooms = globalThis.Splice.rooms;
  const labbook = globalThis.Splice.labbook;
  const achievements = globalThis.Splice.achievements;
  const audio = globalThis.Splice.audio;
  const editor = globalThis.Splice.editor;

  const { CONSTANTS, HOST, INDUCERS, ENVIRONMENT, DEFAULT_ENVIRONMENT, PARTS, TYPE_ORDER, TYPE_LABELS, getPart } = parts;

  /* ====================================================== glyphs and sprites

   The SBOL glyph outlines, copied from the files in assets/glyphs/ so the page works
   when opened straight from disk: a file:// page is not allowed to fetch its own SVG
   files, so the geometry has to be in the script. The shapes are the published ones,
   unchanged. Each dy shifts the glyph so the backbone lands at y = 45 in a 45 by 60
   frame, and each dy was read from that glyph's own specification SVG.
  */
  const GLYPH_FRAME = { w: 45, h: 60, backbone: 45 };

  const GLYPHS = {
    promoter: {
      dy: 3.820179,
      paths: [
        'm 29.000111,5.2464081 8.5,7.4999999 -8.5,7.3333',
        'm 7.5001114,39.746408 0,-27 28.9999996,0',
      ],
    },
    rbs: {
      dy: 11.086,
      paths: [
        'm 9.4999973,32.499997 25.9999997,0 0,-5 c 0,-10 -6,-15 -13,-15 -7,0 -12.9999997,5 -12.9999997,15 z',
      ],
    },
    cds: {
      dy: 22.500003,
      paths: [
        'm 5.2562231,33.900582 23.6111729,0 10.876433,-11.400584 -10.876433,-11.400585 -23.6111729,0 z',
      ],
    },
    /*
     * The tag mark is not an SBOL glyph: the published set used here has none for a
     * degradation tag, so this one is plain geometry written out as path data, a stem
     * with a pennant on it. See CREDITS.md.
     */
    tag: {
      dy: 0,
      paths: [
        'm 22.5,45 0,-21',
        'm 22.5,24 13,6 -13,6 z',
      ],
    },
    /*
     * The guide mark is not an SBOL glyph either: a hairpin of RNA with a tail,
     * written out as path data the same way the tag is. See CREDITS.md.
     */
    guide: {
      dy: 0,
      paths: [
        'm 14,39 0,-13 c 0,-7 9,-7 9,0 l 0,13',
        'm 23,39 10,0',
      ],
    },
    /*
     * Nor is the landing site mark: a bracket pointing along the DNA, the pair of them
     * facing the same way, written out as path data like the tag. See CREDITS.md.
     */
    /*
     * The dial mark is not an SBOL glyph either: a small knob with a pointer, written
     * out as path data like the tag and the guide. See CREDITS.md.
     */
    tune: {
      dy: 0,
      paths: [
        'm 22.5,38 a 6,6 0 1 1 0.01,0',
        'm 22.5,32 4,-4',
      ],
    },
    site: {
      dy: 0,
      paths: [
        'm 15,26 8,0 0,13 -8,0',
        'm 23,32.5 7,0',
        'm 27,29 3,3.5 -3,3.5',
      ],
    },
    terminator: {
      dy: 8.314501,
      paths: [
        'm 22.499997,34.989391 0,-24.000001',
        'm 7.4999973,9.9893904 29.9999997,0',
      ],
    },
  };

  /* The three hand drawn sprites, as rects on a 16 by 16 integer grid. */
  const SPRITES = {
    polymerase: [[4,2,8],[2,3,12],[1,4,14],[0,5,16],[0,6,16],[0,7,16],[0,8,15],[0,9,14],[1,10,4],[9,10,5],[1,11,3],[10,11,4],[1,12,2],[11,12,3]],
    ribosome: [[5,2,6],[3,3,10],[2,4,12],[2,5,12],[3,6,10],[2,7,12],[1,8,14],[0,9,16],[0,10,16],[1,11,14],[2,12,12],[4,13,8]],
    protein: [[6,4,4],[5,5,6],[4,6,8],[4,7,8],[4,8,8],[4,9,8],[5,10,6],[6,11,4]],
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';

  function svgEl(name, attrs) {
    const el = document.createElementNS(SVG_NS, name);
    if (attrs) {
      for (const key of Object.keys(attrs)) el.setAttribute(key, attrs[key]);
    }
    return el;
  }

  /* An inline glyph for a part type, sized to fill its box. */
  function glyphSvg(type, className) {
    const spec = GLYPHS[type];
    const svg = svgEl('svg', {
      viewBox: '0 0 ' + GLYPH_FRAME.w + ' ' + GLYPH_FRAME.h,
      class: className,
      'shape-rendering': 'crispEdges',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '3',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      focusable: 'false',
      'aria-hidden': 'true',
    });
    const g = svgEl('g', { transform: 'translate(0 ' + spec.dy + ')' });
    for (const d of spec.paths) g.appendChild(svgEl('path', { d: d }));
    svg.appendChild(g);
    return svg;
  }

  /* A sprite as a group of rects, drawn at 16 by 16 unless scaled by the caller. */
  function spriteGroup(name, className) {
    const g = svgEl('g', { class: className, 'aria-hidden': 'true' });
    for (const r of SPRITES[name]) {
      g.appendChild(svgEl('rect', { x: r[0], y: r[1], width: r[2], height: 1 }));
    }
    return g;
  }

  /* ================================================================== state */

  const STORAGE_KEY = 'splice.progress.v1';
  const HISTORY_LIMIT = 24; /* the brief asks for at least 20 */
  const FIRST_LESSON = lessons.LESSONS[0];

  /*
   * The lesson in play, and the parts unlocked by it and every lesson before it.
   * Both are kept in step with state.lessonId by applyLesson, so the whole interface
   * reads from one place and a later lesson is a data-only addition to lessons.js.
   */
  let LESSON = FIRST_LESSON;
  let UNLOCKED = new Set(lessons.unlockedThrough(LESSON.id));
  let CHEMS = new Set(lessons.chemicalsThrough(LESSON.id));
  const RUNS_KEPT = 12;

  const state = {
    lessonId: FIRST_LESSON.id,
    construct: LESSON.seed.slice(),
    selected: null,
    /*
     * A stretch of blocks, as an anchor and a head, or null when only the one block
     * in focus is in play. Every edit works on the stretch, so one block and twenty
     * take the same path through the code.
     */
    selection: null,
    /* The last stretch copied or cut, ready to be pasted back in. */
    clipboard: [],
    /* Cassettes: stretches saved under a name. Stored under their own key. */
    cassettes: [],
    /* Where the next part from the palette goes: a gap index, 0 to length. null is the end. */
    insertAt: null,
    naming: 'plain',
    chemicals: {},
    /* How crowded the dish is, as a multiple of ordinary density. See engine. */
    crowd: 1,
    /* How many copies of the construct the cell carries, as a multiple of the usual. */
    copies: 1,
    /* The conditions the dish is in, which a sensing promoter reads. See parts. */
    environment: Object.assign({}, DEFAULT_ENVIRONMENT),
    history: [],
    future: [],
    xp: 0,
    objectivesMet: Object.create(null), /* "1:glow" -> true, awarded once each */
    /* lesson id -> best star count, 0 to 3. The grade, kept at its best. */
    stars: Object.create(null),
    /* Which screen is up: the map, or a level on the bench. */
    screen: 'map',
    /* Constructs kept on the shelf, newest first. Stored under its own key. */
    shelf: [],
    /* The screen to come back to when the shelf is closed. */
    cameFrom: 'map',
    /* The sandbox keeps its own construct, so neither mode overwrites the other. */
    sandboxConstruct: [],
    campaignConstruct: null,
    /* Achievements earned, by id. Earned once, and never taken away again. */
    badges: Object.create(null),
    /* The counters the achievements are judged on, kept across every level. */
    stats: achievements.newStats(),
    failedRuns: 0,
    /* This lesson's runs, each { construct, chemicals, final }, newest last. */
    runs: [],
    lastRun: null,
    lastValidation: null,
    running: false,
    /* Lab book: pages already read, so a newly unlocked page can be flagged. */
    seenPages: Object.create(null),
    labbookOpen: false,
    labbookPage: null,
  };

  for (const id of Object.keys(INDUCERS)) state.chemicals[id] = 0;

  /* ------------------------------------------------------- lesson control */

  /*
   * The parts on the bench for a level. The sandbox grants everything a lesson can
   * teach; a lesson grants what it has taught. Collected parts from the album join
   * either, and an uncollected one is never granted.
   */
  function unlockedFor(id) {
    const out = id === lessons.SANDBOX.id
      ? new Set(PARTS.filter(function (p) { return p.shown && !parts.isHidden(p); }).map(function (p) { return p.id; }))
      : new Set(lessons.unlockedThrough(id));
    for (const extra of extraUnlocked()) out.add(extra);
    return out;
  }

  /* Point LESSON and UNLOCKED at a lesson by id. Returns false for an unbuilt id. */
  function applyLesson(id) {
    const sandbox = id === lessons.SANDBOX.id;
    const lesson = sandbox ? lessons.SANDBOX : lessons.lessonById(id);
    if (!lesson) return false;
    state.lessonId = id;
    LESSON = lesson;
    /* A boss sits past its chapter's levels, and grants only what they taught. */
    const grants = lesson.grantsThrough || id;
    UNLOCKED = unlockedFor(sandbox ? id : grants);
    CHEMS = sandbox ? new Set(Object.keys(INDUCERS)) : new Set(lessons.chemicalsThrough(grants));
    /* A chemical this lesson has not granted is never left switched on. */
    for (const chem of Object.keys(state.chemicals)) {
      if (!CHEMS.has(chem)) state.chemicals[chem] = 0;
    }
    emit('level', { level: LESSON });
    return true;
  }

  /* The next built lesson after the current one, or null when there is none yet. */
  function nextLessonId() {
    if (inSandbox()) return null;
    /* A boss ends its chapter: the way on is back to the map. */
    if (lessons.isBoss(LESSON)) return null;
    return lessons.lessonById(state.lessonId + 1) ? state.lessonId + 1 : null;
  }

  function inSandbox() {
    return state.lessonId === lessons.SANDBOX.id && !inCustom();
  }

  /*
   * A custom level, such as the daily puzzle, is played on the bench like any level but
   * sits outside the campaign: state.lessonId keeps the campaign level, nothing is
   * scored or saved into the campaign, and leaving it loses nothing.
   */
  function inCustom() {
    return !!(LESSON && LESSON.custom);
  }

  function enterCustom(level) {
    if (!level || !level.custom) return;
    stopAnimation();
    if (inSandbox()) state.sandboxConstruct = state.construct.slice();
    else if (!inCustom()) state.campaignConstruct = state.construct.slice();
    LESSON = level;
    UNLOCKED = new Set(level.unlocks || []);
    CHEMS = new Set(level.chemicals || []);
    for (const chem of Object.keys(state.chemicals)) state.chemicals[chem] = 0;
    state.construct = (level.seed || []).slice();
    state.selected = null;
    state.insertAt = null;
    resetHistory();
    state.failedRuns = 0;
    state.runs = [];
    state.lastRun = null;
    state.lastValidation = null;
    emit('level', { level: LESSON });
    renderLessonHeader();
    showScreen('build');
    render();
  }

  /* A level is open once the one before it is passed, and its chapter is open. */
  /* The boss of a chapter opens once every level in that chapter has been passed. */
  function bossOpen(chapter) {
    if (!chapter || !chapter.boss) return false;
    if (!lessons.chapterOpen(chapter, state.stars)) return false;
    return chapter.levels.every(function (id) { return lessonPassed(id); });
  }

  function levelOpen(id) {
    const boss = lessons.CHAPTERS.find(function (c) { return c.boss === id; });
    if (boss) return bossOpen(boss);
    const chapter = lessons.chapterOf(id);
    if (!chapter) return false;
    if (!chapterShown(chapter)) return false;
    if (!lessons.chapterOpen(chapter, state.stars)) return false;
    const first = chapter.levels[0];
    if (id === first) return true;
    /* Inside chapter one, levels come one at a time. Chapter two is open all at once. */
    if (chapter.id !== 1) return true;
    return lessonPassed(id - 1);
  }

  function sandboxOpen() {
    return lessons.CHAPTERS[0].levels.every(function (id) { return lessonPassed(id); });
  }

  /* A lesson is passed once every one of its objectives has been awarded. */
  function lessonPassed(id) {
    const lesson = lessons.lessonById(id);
    if (!lesson) return false;
    return lesson.objectives.every(function (o) {
      return !!state.objectivesMet[id + ':' + o.id];
    });
  }

  /* Move on to the next lesson. Starts it from its own seed with a clean slate. */
  function advance() {
    const next = nextLessonId();
    if (next === null || !lessonPassed(state.lessonId)) return;
    applyLesson(next);
    resetBench();
    /* The music moves on with the player: a cadence home, then the next level's music. */
    if (!audio.cue('chapter')) audio.play('success');
    syncMusic();

    /* Say what the new lesson has added to the lab book, so the pip is never a mystery. */
    const fresh = labbook.newAt(next);
    if (fresh.length) {
      renderMessages(state.lastValidation || { errors: [], warnings: [] }, [{
        kind: 'good',
        mark: '\u25a6',
        text: 'The lab book has ' + (fresh.length === 1 ? 'a new page' : fresh.length + ' new pages') +
          ': ' + fresh.map(function (page) { return labbook.title(page, state.naming); }).join(', ') +
          '. Press L to read.',
      }]);
    }
  }

  /* Put the bench back to the lesson's own seed, with a clean slate. */
  function resetBench() {
    if (state.running) stopAnimation();
    state.construct = LESSON.seed.slice();
    state.selected = null;
    state.selection = null;
    resetHistory();
    state.failedRuns = 0; /* hints count failures on the current lesson only */
    state.insertAt = null;
    state.runs = [];
    for (const chem of Object.keys(state.chemicals)) state.chemicals[chem] = 0;
    state.lastRun = null;
    state.lastValidation = null;
    save();
    renderLessonHeader();
    render();
  }

  /* ================================================================= hooks

   A small seam for add-on modules, such as the challenge panel in
   js/challenge-ui.js, so they can follow the game without reaching into its state.

     on('level', fn)    a level was entered, fn({ level })
     on('run', fn)      a run finished scoring, fn({ level, construct, chemicals,
                        result, validation, outcome, ctx }); fn may return a list of
                        { kind, mark, text } lines to show with the run's messages
     setSimOptions(fn)  fn({ level, construct, chemicals }) returns extra options for
                        engine.simulate, such as chaos events or mutations, or null.
                        Several add-ons can each set one: their events are joined and
                        their mutations multiplied together
     setChapterGate(fn)  say that a chapter marked secret is open, so the map shows
                        it; without one, a secret chapter stays off the map
     setExtraUnlocked(fn)  fn() returns part ids to add to the palette, such as
                        collected or bought parts; call refreshUnlocked() when it
                        changes. Several add-ons can each set one, and the palette gets
                        them all
     naming()           'plain' or 'lab', the names the player has asked for
     xp()               the experience earned so far
     addXp(n, why)      pay experience for something an add-on judged, such as a
                        lab contract; why is shown with the run's messages
     setAnimationScale(x)  play run animations x times as long (0.5 is twice as fast)
     stars()            a copy of the stars held, by level id
     achievementCount() { held, total }, counting only the achievements on the board
     bench()            what is on the bench now: { construct, chemicals, validation,
                        result }, all copies, for an add-on that reads it out
     note(id, value)    record a fact only the add-on knows, for the achievements
                        that ask for it: 'chaos-survived', 'chaos-all-survived',
                        'chaos-survived-leanest' (blocks), 'cells-lit',
                        'creatures-found', 'contracts-done', 'upgrades-bought',
                        'wagers-won', 'cat-visits', 'mutation-exploited'. A number is kept at its highest; leave
                        value out for a plain fact.
  */
  const listeners = Object.create(null);
  /* Several add-ons can each contribute, so both of these are lists. */
  const simOptionsHooks = [];
  const extraUnlockedHooks = [];
  const chapterGateHooks = [];
  let animationScale = 1;

  function emit(name, payload) {
    const out = [];
    for (const fn of listeners[name] || []) {
      try {
        const lines = fn(payload);
        if (Array.isArray(lines)) for (const line of lines) out.push(line);
      } catch (e) {
        /* An add-on failing must never break a run. */
        if (globalThis.console) globalThis.console.error(e);
      }
    }
    return out;
  }

  /*
   * Whether a chapter the map would otherwise hide is open. A chapter marked secret
   * is left off the map and cannot be entered until an add-on says it is open, so
   * the game works exactly as before where no add-on is loaded.
   */
  function chapterShown(chapter) {
    if (!chapter || !chapter.secret) return true;
    for (const hook of chapterGateHooks) {
      try {
        if (hook(chapter)) return true;
      } catch (e) {
        /* An add-on failing leaves the chapter shut, which is the safe way round. */
      }
    }
    return false;
  }

  function extraUnlocked() {
    const out = [];
    for (const hook of extraUnlockedHooks) {
      try {
        for (const id of hook() || []) if (out.indexOf(id) === -1) out.push(id);
      } catch (e) {
        /* One add-on failing leaves the others' parts in place. */
      }
    }
    return out;
  }

  /*
   * The extra options for a run, with every add-on's events joined, so chaos weather
   * and anything else that bends a run can both be on at once.
   */
  function extraSimOptions(construct, chemicals) {
    if (!simOptionsHooks.length) return null;
    let merged = null;
    for (const hook of simOptionsHooks) {
      let got = null;
      try {
        got = hook({ level: LESSON, construct: construct, chemicals: chemicals });
      } catch (e) {
        if (globalThis.console) globalThis.console.error(e);
      }
      if (!got) continue;
      merged = merged || {};
      if (Array.isArray(got.events)) merged.events = (merged.events || []).concat(got.events);
      if (got.mutations) {
        merged.mutations = merged.mutations || {};
        for (const k of Object.keys(got.mutations)) {
          merged.mutations[k] = (merged.mutations[k] === undefined ? 1 : merged.mutations[k]) * got.mutations[k];
        }
      }
    }
    return merged;
  }

  /*
   * What the rooms this rank has opened are worth: extra shelf and cassette slots, and
   * the rooms' own fittings. Rooms are an add-on, so a missing module is no error.
   */
  function roomPerks() {
    if (!rooms || typeof rooms.perksFor !== 'function') {
      return { keepSlots: 0, cassetteSlots: 0, lectern: false, culture: false, archive: false };
    }
    return rooms.perksFor(state.xp);
  }

  /* One badge gets its reason; several fold into one line so a run report stays short. */
  function badgeLines(badges) {
    if (!badges || !badges.length) return [];
    if (badges.length === 1) {
      return [{ kind: 'good', mark: '\u2605', text: 'Achievement, ' + badges[0].name + '. ' + badges[0].desc }];
    }
    const names = badges.map(function (got) { return got.name; }).join(', ');
    return [{ kind: 'good', mark: '\u2605', text: badges.length + ' achievements: ' + names + '.' }];
  }

  /* Experience an add-on pays out, with a line for the run's messages if one is showing. */
  function addXp(n, why) {
    const amount = Math.floor(Number(n));
    if (!(amount > 0)) return;
    state.xp += amount;
    save();
    renderProgress();
    const line = { kind: 'good', mark: '+', text: amount + ' XP' + (why ? ', ' + why : '') + '.' };
    if (scoring) pendingNotes.push(line);
    else appendMessages([line]);
  }

  globalThis.Splice.app = {
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
    },
    setSimOptions: function (fn) { if (typeof fn === 'function') simOptionsHooks.push(fn); },
    setExtraUnlocked: function (fn) { if (typeof fn === 'function') extraUnlockedHooks.push(fn); },
    setChapterGate: function (fn) {
      if (typeof fn !== 'function') return;
      chapterGateHooks.push(fn);
      /* An add-on can register after the map was first drawn, so draw it again. */
      if (state.screen === 'map' && el.chapters) renderMap();
    },
    refreshMap: function () { if (state.screen === 'map' && el.chapters) renderMap(); },
    chapterShown: chapterShown,
    xp: function () { return state.xp; },
    addXp: addXp,
    setAnimationScale: function (x) {
      animationScale = typeof x === 'number' && x > 0 && isFinite(x) ? x : 1;
    },
    /* Read-only views of the game, for an add-on that shows what you have done. */
    stars: function () { return Object.assign({}, state.stars); },
    achievementCount: function () {
      const shown = achievements.ACHIEVEMENTS.filter(function (a) {
        return !a.needs || moduleLoaded(a.needs);
      });
      let held = 0;
      for (const item of shown) if (state.badges[item.id]) held += 1;
      return { held: held, total: shown.length };
    },
    bench: function () {
      return {
        construct: state.construct.slice(),
        chemicals: Object.assign({}, state.chemicals),
        environment: Object.assign({}, state.environment),
        validation: state.lastValidation,
        result: state.lastRun,
      };
    },
    note: function (id, value) { noteFact(id, value); },
    refreshUnlocked: function () {
      UNLOCKED = unlockedFor(state.lessonId);
      render();
    },
    restartLevel: resetBench,
    /* Chaos switched on or off, so the music can turn to a fight or back. */
    setChaos: function (on) {
      chaosOn = !!on;
      syncMusic();
    },
    enterCustom: enterCustom,
    inCustom: inCustom,
    level: function () { return LESSON; },
    /* 'plain' or 'lab': which set of names an add-on should show. */
    naming: function () { return state.naming; },
    isRunning: function () { return state.running; },
    /* How long a run's animation lasts, in ms, so timed effects can line up with it. */
    animationMs: function () { return reducedMotion() ? 0 : DURATION * animationScale; },
  };

  /* ---------------------------------------------------------- persistence */

  function load() {
    let raw = null;
    try {
      raw = globalThis.localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return; /* storage unavailable: carry on with the defaults */
    }
    if (!raw) return;
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (e) {
      return; /* unreadable: carry on with the defaults */
    }
    if (!data || typeof data !== 'object') return;

    /*
     * Restore the lesson first, so UNLOCKED is right before the saved construct is
     * filtered against it below. A save from before lessons were tracked, or one
     * naming an unbuilt lesson, falls back to the first lesson.
     */
    if (typeof data.lessonId === 'number' && lessons.lessonById(data.lessonId)) {
      applyLesson(data.lessonId);
    }

    if (typeof data.xp === 'number' && isFinite(data.xp) && data.xp >= 0) {
      state.xp = Math.floor(data.xp);
    }
    if (data.naming === 'lab' || data.naming === 'plain') state.naming = data.naming;
    if (data.objectives && typeof data.objectives === 'object') {
      for (const key of Object.keys(data.objectives)) {
        if (data.objectives[key]) state.objectivesMet[key] = true;
      }
    }
    if (data.badges && typeof data.badges === 'object') {
      for (const key of Object.keys(data.badges)) {
        if (data.badges[key]) state.badges[key] = true;
      }
    }
    /*
     * The achievement counters arrived with payload 4. An older save simply starts
     * them at nothing, which costs a player only the counting achievements, and a
     * payload too mangled to read is treated the same way rather than being fatal.
     */
    if (data.stats && typeof data.stats === 'object') {
      try {
        state.stats = achievements.cloneStats(data.stats);
      } catch (e) {
        state.stats = achievements.newStats();
      }
    }
    if (typeof data.failedRuns === 'number' && data.failedRuns >= 0) {
      state.failedRuns = Math.floor(data.failedRuns);
    }
    /*
     * Stars arrived with payload 3. A payload 2 save has no grades, so every lesson it
     * records as passed is credited with its first star: the pass it genuinely earned,
     * and nothing it cannot be shown to have earned.
     */
    if (data.stars && typeof data.stars === 'object') {
      for (const key of Object.keys(data.stars)) {
        const n = Math.floor(data.stars[key]);
        if (isFinite(n) && n > 0) {
          state.stars[key] = Math.min(lessons.STARS_PER_LESSON, n);
        }
      }
    } else {
      for (const lesson of lessons.LESSONS) {
        if (lessonPassed(lesson.id)) state.stars[lesson.id] = 1;
      }
    }
    if (Array.isArray(data.runs)) {
      state.runs = data.runs.filter(function (run) {
        return run && Array.isArray(run.construct) && run.final && typeof run.final === 'object' &&
          run.chemicals && typeof run.chemicals === 'object';
      }).slice(-RUNS_KEPT);
    }
    if (data.seenPages && typeof data.seenPages === 'object') {
      for (const key of Object.keys(data.seenPages)) {
        if (data.seenPages[key]) state.seenPages[key] = true;
      }
    }
    if (Array.isArray(data.construct)) {
      const kept = data.construct.filter(function (id) {
        return typeof id === 'string' && getPart(id) && UNLOCKED.has(id);
      });
      state.construct = kept;
    }
    /* The sandbox construct is held apart, and is only filtered against the parts
       that exist, because the sandbox grants every one of them. */
    if (Array.isArray(data.sandbox)) {
      state.sandboxConstruct = data.sandbox.filter(function (id) {
        return typeof id === 'string' && !!getPart(id);
      });
    }
    if (data.screen === 'build' || data.screen === 'map') state.screen = data.screen;
    if (inSandbox()) {
      /* A save made in the sandbox reopens there, with the right construct in hand. */
      state.campaignConstruct = state.construct.slice();
      state.construct = state.sandboxConstruct.slice();
    }
  }

  function save() {
    const data = {
      v: 4,
      lessonId: state.lessonId,
      xp: state.xp,
      naming: state.naming,
      objectives: state.objectivesMet,
      stars: state.stars,
      badges: state.badges,
      stats: state.stats,
      failedRuns: state.failedRuns,
      runs: state.runs,
      construct: inSandbox() || inCustom() ? (state.campaignConstruct || []) : state.construct,
      sandbox: inSandbox() ? state.construct : state.sandboxConstruct,
      screen: state.screen,
      seenPages: state.seenPages,
    };
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      /* Nothing to do. Progress simply will not survive a reload. */
    }
  }

  /* ------------------------------------------------------------- the strip */

  /*
   * The step-back and step-forward stacks. js/editor.js owns what an edit means to
   * them; this view hands it the two lists and the limit they hold at.
   */
  function historyView() {
    return { past: state.history, future: state.future, limit: HISTORY_LIMIT };
  }

  function resetHistory() {
    state.history.length = 0;
    state.future.length = 0;
  }

  function pushHistory() {
    editor.record(historyView(), state.construct);
  }

  function setConstruct(next, options) {
    const opts = options || {};
    if (!opts.noHistory) pushHistory();
    state.construct = next;
    if (state.selected !== null && state.selected >= next.length) {
      state.selected = next.length ? next.length - 1 : null;
    }
    /* A stretch that now hangs over the end is pulled back inside the construct. */
    state.selection = editor.clampSelection(state.selection, next.length);
    state.lastRun = null;
    save();
    render();
    if (opts.focusIndex !== undefined) focusBlock(opts.focusIndex);
  }

  /* The gap the next part goes into, always within the construct. */
  function insertIndex() {
    const n = state.construct.length;
    return state.insertAt === null ? n : Math.max(0, Math.min(n, state.insertAt));
  }

  /* Put a part in at the marker, then move the marker past it, so clicks build in order. */
  function addPart(id) {
    if (!UNLOCKED.has(id)) return;
    const at = insertIndex();
    const next = engine.insertAt(state.construct, at, id);
    state.selected = at;
    if (state.insertAt !== null) state.insertAt = at + 1;
    audio.play('place');
    setConstruct(next, { focusIndex: at });
    snapFx(at, getPart(id));
  }

  /* Choose a gap. Choosing the end gap goes back to adding at the end. */
  function chooseGap(index) {
    state.insertAt = index >= state.construct.length ? null : index;
    audio.play('press');
    renderStrip(lastFlagged);
  }

  function moveBlock(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= state.construct.length) return;
    const next = state.construct.slice();
    const held = next[index];
    next[index] = next[target];
    next[target] = held;
    state.selected = target;
    audio.play('press');
    setConstruct(next, { focusIndex: target });
  }

  function removeBlock(index) {
    const gone = el.strip.querySelectorAll('.block')[index];
    if (gone) juice('remove', gone.getBoundingClientRect(), 'stone');
    const next = engine.removeAt(state.construct, index);
    /* Keep the marker on the same gap, relative to the blocks around it. */
    if (state.insertAt !== null && state.insertAt > index) state.insertAt -= 1;
    state.selected = next.length ? Math.min(index, next.length - 1) : null;
    audio.play('remove');
    setConstruct(next, { focusIndex: state.selected === null ? undefined : state.selected });
  }

  /* Step back, or forward again. Both land in the same place: a construct to show. */
  function stepHistory(direction) {
    const next = direction === 'back'
      ? editor.undo(historyView(), state.construct)
      : editor.redo(historyView(), state.construct);
    if (!next) return;
    state.construct = next;
    if (state.selected !== null && state.selected >= state.construct.length) {
      state.selected = state.construct.length ? state.construct.length - 1 : null;
    }
    state.selection = editor.clampSelection(state.selection, state.construct.length);
    state.lastRun = null;
    audio.play('press');
    save();
    render();
  }

  function undo() {
    stepHistory('back');
  }

  function redo() {
    stepHistory('forward');
  }

  /* ========================================================= the selection

   One block or twenty: every edit works on a stretch. The stretch is an anchor and
   a head, in the order the player made them, and with nothing selected it falls back
   to the block in focus, so the single-block keys keep working unchanged.
  */

  function selectionRange() {
    const n = state.construct.length;
    if (state.selection) return editor.range(state.selection, n);
    if (state.selected !== null && state.selected < n) {
      return { from: state.selected, to: state.selected };
    }
    return null;
  }

  function selectOne(index) {
    state.selected = index;
    state.selection = null;
  }

  /* Stretch the selection out to a block, keeping the end the player started from. */
  function extendTo(index) {
    const anchor = state.selection
      ? state.selection.anchor
      : state.selected === null ? index : state.selected;
    state.selection = { anchor: anchor, head: index };
    state.selected = index;
  }

  function selectRange(from, to) {
    state.selection = from === to ? null : { anchor: from, head: to };
    state.selected = to;
  }

  function selectAll() {
    if (!state.construct.length) return;
    selectRange(0, state.construct.length - 1);
    renderStrip(lastFlagged);
    renderSelection();
    focusBlock(state.selected);
  }

  /* ---------------------------------------------------- stretch operations */

  function copySelection() {
    const r = selectionRange();
    if (!r) return 0;
    state.clipboard = editor.slice(state.construct, r.from, r.to);
    audio.play('press');
    renderSelection();
    return state.clipboard.length;
  }

  function deleteSelection() {
    const r = selectionRange();
    if (!r) return;
    const nodes = el.strip.querySelectorAll('.block');
    for (let i = r.from; i <= r.to; i++) {
      if (nodes[i]) juice('remove', nodes[i].getBoundingClientRect(), 'stone');
    }
    const next = editor.removeRange(state.construct, r.from, r.to);
    if (state.insertAt !== null && state.insertAt > r.from) {
      state.insertAt = Math.max(r.from, state.insertAt - (r.to - r.from + 1));
    }
    state.selection = null;
    state.selected = next.length ? Math.min(r.from, next.length - 1) : null;
    audio.play('remove');
    setConstruct(next, { focusIndex: state.selected === null ? undefined : state.selected });
  }

  function cutSelection() {
    if (!copySelection()) return;
    deleteSelection();
  }

  /* Paste at the marker, which is where every other part goes in too. */
  function pasteClipboard() {
    if (!state.clipboard.length) return;
    const blocked = state.clipboard.filter(function (id) { return !UNLOCKED.has(id); });
    if (blocked.length) {
      showPartNote('That cut holds a part this bench has not got yet.');
      return;
    }
    const at = insertIndex();
    const next = editor.insertMany(state.construct, at, state.clipboard);
    selectRange(at, at + state.clipboard.length - 1);
    if (state.insertAt !== null) state.insertAt = at + state.clipboard.length;
    audio.play('place');
    setConstruct(next, { focusIndex: at });
    snapFx(at, getPart(state.clipboard[0]));
  }

  function duplicateSelection() {
    const r = selectionRange();
    if (!r) return;
    const out = editor.duplicateRange(state.construct, r.from, r.to);
    selectRange(out.from, out.to);
    if (state.insertAt !== null && state.insertAt > r.to) {
      state.insertAt += out.to - out.from + 1;
    }
    audio.play('place');
    setConstruct(out.ids, { focusIndex: out.from });
    snapFx(out.from, getPart(out.ids[out.from]));
  }

  /* One step along, for the whole stretch. */
  function nudgeSelection(delta) {
    const r = selectionRange();
    if (!r) return;
    const out = editor.nudgeRange(state.construct, r.from, r.to, delta);
    if (!out) return;
    selectRange(out.from, out.to);
    audio.play('press');
    setConstruct(out.ids, { focusIndex: out.to });
  }

  /* Drop the stretch at a gap, which is what a drag ends in. */
  function dropSelection(from, to, gap) {
    const out = editor.moveRange(state.construct, from, to, gap);
    if (out.from === from && out.to === to) {
      renderStrip(lastFlagged);
      return;
    }
    selectRange(out.from, out.to);
    audio.play('place');
    setConstruct(out.ids, { focusIndex: out.from });
  }

  /* ============================================================= cassettes

   A stretch saved under a name, to be dropped in whole later. Cassettes live under
   their own storage key, apart from progress and apart from the shelf, so one of
   them going wrong cannot take the others with it.
  */

  function loadCassettes() {
    let raw = null;
    try {
      raw = globalThis.localStorage.getItem(editor.STORAGE_KEY);
    } catch (e) {
      return;
    }
    state.cassettes = editor.readCassettes(raw);
  }

  function saveCassettes() {
    try {
      globalThis.localStorage.setItem(editor.STORAGE_KEY, editor.writeCassettes(state.cassettes));
    } catch (e) {
      /* Nothing to do. Cassettes simply will not survive a reload. */
    }
  }

  function makeCassette(name) {
    const r = selectionRange();
    if (!r) return null;
    const entry = editor.createCassette({
      parts: editor.slice(state.construct, r.from, r.to),
      name: name || '',
    });
    if (!entry) return null;
    state.cassettes = editor.addCassette(
      state.cassettes, entry, editor.CASSETTE_LIMIT + roomPerks().cassetteSlots
    );
    saveCassettes();
    audio.play('success');
    renderPalette();
    renderSelection();
    return entry;
  }

  function throwOutCassette(id) {
    state.cassettes = editor.removeCassette(state.cassettes, id);
    saveCassettes();
    audio.play('remove');
    renderPalette();
  }

  function addCassetteToConstruct(entry) {
    const missing = editor.missingFrom(entry, UNLOCKED);
    if (missing.length) {
      showPartNote('This cassette needs a part this bench has not got yet.');
      return;
    }
    const at = insertIndex();
    const next = editor.insertMany(state.construct, at, entry.parts);
    selectRange(at, at + entry.parts.length - 1);
    if (state.insertAt !== null) state.insertAt = at + entry.parts.length;
    audio.play('place');
    setConstruct(next, { focusIndex: at });
    snapFx(at, getPart(entry.parts[0]));
  }

  function focusBlock(index) {
    const node = document.querySelector('.block[data-index="' + index + '"]');
    if (node) node.focus();
  }

  /* ================================================================ naming */

  function nameOf(part) {
    return state.naming === 'lab' ? part.lab : part.plain;
  }

  function otherNameOf(part) {
    return state.naming === 'lab' ? part.plain : part.lab;
  }

  /* Both names always render, so switching changes no layout. */
  function nameBlock(part) {
    const wrap = document.createElement('span');
    wrap.className = 'part-names';
    const big = document.createElement('span');
    big.className = 'name-big';
    big.textContent = nameOf(part);
    const small = document.createElement('span');
    small.className = 'name-small';
    small.textContent = otherNameOf(part);
    wrap.appendChild(big);
    wrap.appendChild(small);
    return wrap;
  }

  /* ============================================================== elements */

  const el = {};
  function grab() {
    const ids = [
      'palette', 'strip', 'strip-empty', 'run', 'undo', 'fix', 'clear', 'messages',
      'objectives', 'achievements', 'ach-count', 'ach-note', 'chemicals', 'sliders', 'fine', 'hint', 'hint-text',
      'notebook', 'notebook-count', 'notebook-list',
      'counter', 'cutaway', 'cutaway-note', 'replay', 'replay-play', 'replay-back',
      'replay-step', 'replay-scrub', 'replay-time', 'replay-chart', 'replay-now', 'chassis', 'cell-panel', 'xp-fill',
      'xp-text', 'level-name', 'naming-plain', 'naming-lab', 'mute', 'music',
      'lesson-goal', 'lesson-intro', 'eyebrow', 'objectives-h', 'mission-h', 'advance',
      'stars', 'stars-count', 'load-bar', 'load-fill', 'load-par', 'load-text',
      'map', 'columns', 'chapters', 'map-total', 'sandbox-card', 'sandbox-state',
      'enter-sandbox', 'to-map', 'panel-stars', 'panel-chemicals',
      'opening', 'story', 'briefings', 'briefing-list', 'title-hook',
      'music-volume', 'effects-volume',
      'shelf', 'shelf-note', 'shelf-back', 'to-shelf', 'kept', 'shelf-empty',
      'keep', 'keep-name', 'keep-said', 'nameplate', 'rank-panel', 'rank-name',
      'rank-blurb', 'rank-next', 'rank-cosmetics',
      'app', 'cutaway-art',
      'labbook', 'labbook-open', 'labbook-close', 'labbook-veil', 'labbook-contents',
      'labbook-page', 'labbook-count', 'labbook-pip',
      'crowd', 'crowd-row', 'crowd-text', 'copies', 'copies-row', 'copies-text', 'conditions',
      'redo', 'selection-bar', 'selection-count', 'copy-stretch', 'duplicate-stretch',
      'delete-stretch', 'make-cassette', 'cassette-name', 'paste-stretch',
      'inspector', 'inspector-title', 'inspector-other', 'inspector-lines',
      'inspector-notes', 'inspector-empty',
    ];
    for (const id of ids) el[id] = document.getElementById(id);
  }

  /* =============================================================== palette */

  function renderPalette() {
    const host = el.palette;
    host.textContent = '';
    /*
     * Locked parts wait in one folded drawer at the bottom, rather than between the
     * parts in hand: on level one there are three dozen of them, and a new player had
     * to scroll past a wall of padlocks to find the three parts the level asks for.
     */
    const later = document.createElement('div');
    later.className = 'part-later-list';
    let laterCount = 0;

    for (const type of TYPE_ORDER) {
      const group = PARTS.filter(function (p) {
        /*
         * A part the bench hides until it is held - a collectable or a secret - shows
         * once it is owned, and never as a padlock.
         */
        if (inCustom()) return p.type === type && UNLOCKED.has(p.id); /* only today's bench */
        return p.type === type && p.shown && (!parts.isHidden(p) || UNLOCKED.has(p.id));
      });
      if (!group.length) continue;

      const section = document.createElement('div');
      section.className = 'part-group';
      const heading = document.createElement('h3');
      heading.textContent =
        state.naming === 'lab' ? TYPE_LABELS[type].lab : TYPE_LABELS[type].plain;
      section.appendChild(heading);
      let inHand = 0;

      for (const part of group) {
        const unlocked = UNLOCKED.has(part.id);
        if (unlocked) inHand += 1;
        else laterCount += 1;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'part part-' + part.type;
        button.dataset.part = part.id;
        button.disabled = !unlocked;

        button.appendChild(glyphSvg(part.type, 'part-glyph'));
        const names = nameBlock(part);
        if (!unlocked) {
          const lock = document.createElement('span');
          lock.className = 'lock';
          const lesson = part.unlockedIn;
          const title = lessons.LESSON_TITLES[lesson] || 'a later level';
          lock.textContent = 'Locked until level ' + lesson + ', ' + title;
          names.appendChild(lock);
          button.title = 'Locked. Unlocks in level ' + lesson + ', ' + title + '.';
        } else {
          button.title = part.desc;
          /*
           * A part this level has just granted is called out, with what it is for.
           * Not on level one, where everything is new and the briefings cover it:
           * the tag is for an opportunity that has just appeared, not for a full
           * drawer.
           */
          if (!inSandbox() && LESSON.id > 1 && part.unlockedIn === LESSON.id) {
            button.classList.add('is-new');
            const tag = document.createElement('span');
            tag.className = 'new-tag';
            tag.textContent = 'New: ' + part.desc;
            names.appendChild(tag);
          }
        }
        button.appendChild(names);

        /* One line description on hover and on focus, for every part. */
        button.setAttribute(
          'aria-label',
          nameOf(part) + ', ' + otherNameOf(part) + '. ' +
            (unlocked ? part.desc : button.title)
        );
        if (unlocked) {
          button.addEventListener('click', function () {
            addPart(part.id);
          });
        }
        button.addEventListener('focus', function () {
          showPartNote(unlocked ? part.desc : button.title);
        });
        button.addEventListener('mouseenter', function () {
          showPartNote(unlocked ? part.desc : button.title);
        });
        (unlocked ? section : later).appendChild(button);
      }
      if (inHand) host.appendChild(section);
    }

    renderCassetteGroup(host);

    if (laterCount) {
      const box = document.createElement('details');
      box.className = 'part-group part-later';
      const summary = document.createElement('summary');
      summary.textContent = 'Still to come: ' + laterCount + (laterCount === 1 ? ' part' : ' parts');
      box.appendChild(summary);
      box.appendChild(later);
      host.appendChild(box);
    }
  }

  /*
   * The cassettes drawer, under the parts. Each one goes in whole at the marker. A
   * cassette holding a part this bench has not got is shown, but cannot be used: it
   * is a thing to look forward to rather than a thing to hide.
   */
  function renderCassetteGroup(host) {
    if (!state.cassettes.length) return;

    const section = document.createElement('div');
    section.className = 'part-group cassette-group';
    const heading = document.createElement('h3');
    heading.textContent = 'Cassettes';
    section.appendChild(heading);

    for (const entry of state.cassettes) {
      const missing = editor.missingFrom(entry, UNLOCKED);
      const row = document.createElement('div');
      row.className = 'cassette-row';

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'part part-cassette';
      button.disabled = missing.length > 0;
      const names = document.createElement('span');
      names.className = 'part-names';
      const big = document.createElement('span');
      big.className = 'name-big';
      big.textContent = entry.name;
      const small = document.createElement('span');
      small.className = 'name-small';
      small.textContent = entry.parts.length + (entry.parts.length === 1 ? ' block' : ' blocks');
      names.appendChild(big);
      names.appendChild(small);
      if (missing.length) {
        const lock = document.createElement('span');
        lock.className = 'lock';
        lock.textContent = 'Needs a part this bench has not got';
        names.appendChild(lock);
      }
      button.appendChild(names);
      const desc = entry.parts.map(function (id) {
        const part = getPart(id);
        return part ? nameOf(part) : id;
      }).join(', ');
      button.title = missing.length ? 'Not usable here: ' + desc : 'Drop in: ' + desc;
      button.setAttribute('aria-label', entry.name + '. A cassette of ' + desc + '.');
      button.addEventListener('click', function () {
        addCassetteToConstruct(entry);
      });
      button.addEventListener('focus', function () { showPartNote(button.title); });
      button.addEventListener('mouseenter', function () { showPartNote(button.title); });

      const bin = document.createElement('button');
      bin.type = 'button';
      bin.className = 'cassette-bin';
      bin.textContent = '\u00d7';
      bin.title = 'Throw this cassette out';
      bin.setAttribute('aria-label', 'Throw out the cassette ' + entry.name);
      bin.addEventListener('click', function () {
        throwOutCassette(entry.id);
      });

      row.appendChild(button);
      row.appendChild(bin);
      section.appendChild(row);
    }

    host.appendChild(section);
  }

  let noteTimer = null;
  let baseNote = '';
  function setBaseNote(text) {
    baseNote = text;
    if (!state.running) el['cutaway-note'].textContent = text;
  }
  function showPartNote(text) {
    if (state.running) return;
    el['cutaway-note'].textContent = text;
    if (noteTimer) globalThis.clearTimeout(noteTimer);
    noteTimer = globalThis.setTimeout(function () {
      if (!state.running) el['cutaway-note'].textContent = baseNote;
    }, 4000);
  }

  /* ================================================================ strip */

  let lastFlagged = null;

  /* A gap between blocks. Click it to choose where the next part goes. */
  function gapButton(index) {
    const n = state.construct.length;
    const gap = document.createElement('button');
    gap.type = 'button';
    gap.className = 'gap';
    gap.dataset.gap = String(index);
    if (insertIndex() === index) gap.classList.add('is-active');
    const where = index === 0 ? 'at the start' : index === n ? 'at the end'
      : 'between position ' + index + ' and ' + (index + 1);
    gap.setAttribute('aria-label', 'Add new parts ' + where);
    gap.title = 'Add new parts here';
    gap.setAttribute('aria-pressed', insertIndex() === index ? 'true' : 'false');
    const mark = document.createElement('span');
    mark.className = 'gap-mark';
    mark.setAttribute('aria-hidden', 'true');
    gap.appendChild(mark);
    gap.addEventListener('click', function () {
      chooseGap(index);
    });
    return gap;
  }

  function renderStrip(flagged) {
    lastFlagged = flagged || null;
    const host = el.strip;
    host.textContent = '';
    el['strip-empty'].hidden = state.construct.length > 0;

    state.construct.forEach(function (id, index) {
      const part = getPart(id);
      if (!part) return;
      host.appendChild(gapButton(index));

      const wrap = document.createElement('div');
      wrap.className = 'block-wrap';

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'block block-' + part.type;
      button.dataset.index = String(index);
      const range = selectionRange();
      if (range && index >= range.from && index <= range.to) button.classList.add('is-selected');
      if (state.selected === index) button.classList.add('is-head');
      if (flagged && flagged.has(index)) button.classList.add('is-flagged');

      button.appendChild(glyphSvg(part.type, 'block-glyph'));
      const names = nameBlock(part);
      names.className = 'block-names';
      button.appendChild(names);

      button.setAttribute(
        'aria-label',
        'Position ' + (index + 1) + ' of ' + state.construct.length + ', ' +
          nameOf(part) + ', ' + otherNameOf(part) + '. ' + part.desc +
          ' Arrow keys move it, Shift and arrow keys select more, Delete removes it.'
      );
      button.title = part.desc;

      button.addEventListener('focus', function () {
        /* A shift-click focuses the block it lands on. The anchor has to survive
           that, or every stretch would be one block long. */
        if (!shiftPress && !state.selection) state.selected = index;
        markSelected();
        showPartNote(part.desc);
        renderInspector();
      });
      /*
       * A plain click takes the one block; a shift-click stretches the selection out
       * to it, the way a list of files behaves everywhere else.
       */
      button.addEventListener('click', function (event) {
        shiftPress = false;
        if (dragMoved) return;
        if (event.shiftKey) extendTo(index);
        else selectOne(index);
        markSelected();
        renderSelection();
        renderInspector();
      });
      button.addEventListener('keydown', function (event) {
        const key = event.key;
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          event.preventDefault();
          const delta = key === 'ArrowLeft' ? -1 : 1;
          if (event.shiftKey) {
            /* Shift reaches out to the next block instead of moving anything. */
            const to = Math.max(0, Math.min(state.construct.length - 1, index + delta));
            extendTo(to);
            renderStrip(lastFlagged);
            renderSelection();
            renderInspector();
            focusBlock(to);
          } else {
            nudgeSelection(delta);
          }
        } else if (key === 'Delete' || key === 'Backspace') {
          event.preventDefault();
          deleteSelection();
        }
      });
      button.addEventListener('pointerdown', function (event) {
        shiftPress = !!event.shiftKey;
        if (!event.shiftKey) beginDrag(event, index);
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'block-remove';
      remove.textContent = '×';
      remove.title = 'Take this block out';
      remove.setAttribute('aria-label', 'Take out ' + nameOf(part) + ', position ' + (index + 1));
      remove.addEventListener('click', function () {
        removeBlock(index);
      });

      wrap.appendChild(button);
      wrap.appendChild(remove);
      host.appendChild(wrap);
    });
    if (state.construct.length) host.appendChild(gapButton(state.construct.length));
  }

  function markSelected() {
    const range = selectionRange();
    const nodes = el.strip.querySelectorAll('.block');
    for (const node of nodes) {
      const index = Number(node.dataset.index);
      node.classList.toggle('is-selected', !!range && index >= range.from && index <= range.to);
      node.classList.toggle('is-head', index === state.selected);
    }
  }

  /* ================================================================= drag

   Dragging a block, or a selected stretch, to another gap. A press is not a drag
   until the pointer has travelled a few pixels, so a click stays a click, and the
   gap the stretch would land in lights up as the pointer passes it.
  */

  let dragging = null;
  let dragMoved = false;
  /* True between the press and the click of a shift-click, so focus leaves the
     anchor where the player put it. */
  let shiftPress = false;

  function blockCentres() {
    const out = [];
    const nodes = el.strip.querySelectorAll('.block');
    for (const node of nodes) {
      const box = node.getBoundingClientRect();
      out.push(box.left + box.width / 2);
    }
    return out;
  }

  function beginDrag(event, index) {
    if (event.button !== undefined && event.button !== 0) return;
    if (state.running) return;
    const range = selectionRange();
    /* Dragging a block outside the selection takes that block on its own. */
    const inside = range && index >= range.from && index <= range.to;
    dragging = {
      from: inside ? range.from : index,
      to: inside ? range.to : index,
      startX: event.clientX,
      pointerId: event.pointerId,
      gap: null,
    };
    dragMoved = false;
  }

  function moveDrag(event) {
    if (!dragging) return;
    if (!dragMoved && Math.abs(event.clientX - dragging.startX) < 6) return;
    if (!dragMoved) {
      dragMoved = true;
      el.strip.classList.add('is-dragging');
      for (let i = dragging.from; i <= dragging.to; i++) {
        const node = el.strip.querySelector('.block[data-index="' + i + '"]');
        if (node) node.classList.add('is-lifted');
      }
    }
    const gap = editor.nearestGap(blockCentres(), event.clientX);
    if (gap === dragging.gap) return;
    dragging.gap = gap;
    const gaps = el.strip.querySelectorAll('.gap');
    for (const node of gaps) {
      node.classList.toggle('is-drop', Number(node.dataset.gap) === gap);
    }
  }

  function endDrag() {
    if (!dragging) return;
    const held = dragging;
    dragging = null;
    el.strip.classList.remove('is-dragging');
    for (const node of el.strip.querySelectorAll('.is-lifted')) node.classList.remove('is-lifted');
    for (const node of el.strip.querySelectorAll('.gap.is-drop')) node.classList.remove('is-drop');
    if (!dragMoved || held.gap === null) return;
    dropSelection(held.from, held.to, held.gap);
    /* Let the click that follows the drop fall on the floor. */
    globalThis.setTimeout(function () { dragMoved = false; }, 0);
  }

  /*
   * The editing keys, the ones every editor has: step back and forward, copy, cut,
   * paste, duplicate, select the lot. They all carry a modifier, so they work in a
   * text field's absence and never clash with the single-key shortcuts.
   */
  function wireStripKeys() {
    document.addEventListener('keydown', function (event) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (!onBench()) return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = event.key.toLowerCase();

      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        event.preventDefault();
        redo();
      } else if (key === 'c') {
        event.preventDefault();
        copySelection();
      } else if (key === 'x') {
        event.preventDefault();
        cutSelection();
      } else if (key === 'v') {
        event.preventDefault();
        pasteClipboard();
      } else if (key === 'd') {
        event.preventDefault();
        duplicateSelection();
      } else if (key === 'a') {
        event.preventDefault();
        selectAll();
      }
    });
  }

  function wireDrag() {
    document.addEventListener('pointermove', moveDrag);
    document.addEventListener('pointerup', endDrag);
    document.addEventListener('pointercancel', endDrag);
  }

  /* ======================================================== selection bar

   What can be done to the stretch in hand, and the count, so a player can see that
   four blocks are selected rather than guess it from the highlight.
  */

  function renderSelection() {
    const range = selectionRange();
    const size = range ? range.to - range.from + 1 : 0;
    const bar = el['selection-bar'];
    if (!bar) return;
    bar.hidden = size === 0;
    if (size) {
      el['selection-count'].textContent = size === 1
        ? 'Block ' + (range.from + 1) + ' in hand'
        : size + ' blocks in hand, ' + (range.from + 1) + ' to ' + (range.to + 1);
    }
    el['paste-stretch'].disabled = state.clipboard.length === 0;
    el['paste-stretch'].textContent = state.clipboard.length
      ? 'Paste ' + state.clipboard.length
      : 'Paste';
    if (el['cassette-name'] && !el['cassette-name'].value && range) {
      el['cassette-name'].placeholder = editor.suggestName(
        editor.slice(state.construct, range.from, range.to), state.naming
      );
    }
  }

  /* ============================================================ inspector

   What the model makes of the block in hand: the stretch it belongs to, the job it
   does there, and any note the checker has pinned to it. Every line comes out of
   js/editor.js, which reads it from the model, so the panel cannot drift from the
   maths behind the Run button.
  */

  function renderInspector() {
    const host = el.inspector;
    if (!host) return;
    const range = selectionRange();
    const index = state.selected;
    const found = range && index !== null ? editor.inspect(state.construct, index, { naming: state.naming }) : null;

    el['inspector-empty'].hidden = !!found;
    el['inspector-title'].textContent = found ? found.title : '';
    el['inspector-other'].textContent = found ? found.other : '';
    el['inspector-lines'].textContent = '';
    el['inspector-notes'].textContent = '';
    if (!found) return;

    for (const line of found.lines) {
      const li = document.createElement('li');
      li.textContent = line;
      el['inspector-lines'].appendChild(li);
    }
    for (const note of found.notes) {
      const li = document.createElement('li');
      li.className = 'inspector-note is-' + note.kind;
      const mark = document.createElement('span');
      mark.className = 'note-mark';
      mark.textContent = note.kind === 'error' ? '\u2715' : '!';
      li.appendChild(mark);
      li.appendChild(document.createTextNode(' ' + note.text));
      el['inspector-notes'].appendChild(li);
    }
  }

  /* ============================================================= messages */

  function renderMessages(validation, extra) {
    el.messages.textContent = '';
    appendMessages(
      validation.errors.map(function (item) { return { kind: 'error', mark: '✕', text: item.message }; })
        .concat(validation.warnings.map(function (item) {
          return { kind: 'warning', mark: '!', text: item.message };
        }))
        .concat(extra || [])
    );
  }

  /* Add message rows, leaving whatever is already there in place. */
  function appendMessages(lines) {
    const host = el.messages;
    const add = function (kind, mark, text) {
      const row = document.createElement('div');
      row.className = 'msg msg-' + kind;
      const m = document.createElement('span');
      m.className = 'msg-mark';
      m.setAttribute('aria-hidden', 'true');
      m.textContent = mark;
      const t = document.createElement('span');
      t.textContent = text;
      row.appendChild(m);
      row.appendChild(t);
      host.appendChild(row);
    };

    for (const item of lines || []) add(item.kind, item.mark, item.text);
  }

  /* ============================================================ objectives */

  function objectiveContext(result, validation) {
    return {
      result: result,
      validation: validation,
      construct: state.construct.slice(),
      runs: state.runs,
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
      /* The two star measures. Both are properties of the construct, not of the run. */
      parts: state.construct.length,
      burden: validation ? validation.burden : 0,
    };
  }

  /* A boss stage's heading: its number, its name and the line that sets it up. */
  function stageRow(stage, index, done) {
    const li = document.createElement('li');
    li.className = done ? 'stage-row is-done' : 'stage-row';
    const mark = document.createElement('span');
    mark.className = 'obj-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = done ? '✓' : '▸';
    const body = document.createElement('span');
    const name = document.createElement('span');
    name.className = 'stage-name';
    name.textContent = 'Stage ' + (index + 1) + '. ' + stage.title;
    const brief = document.createElement('span');
    brief.className = 'stage-brief';
    brief.textContent = stage.brief;
    body.appendChild(name);
    body.appendChild(brief);
    li.appendChild(mark);
    li.appendChild(body);
    li.setAttribute('aria-label', name.textContent + (done ? ', cleared' : '') + '. ' + stage.brief);
    return li;
  }

  function renderObjectives() {
    const host = el.objectives;
    host.textContent = '';
    const ctx = objectiveContext(state.lastRun, state.lastValidation || engine.validate(state.construct, { naming: state.naming }));

    const stages = lessons.isBoss(LESSON) ? LESSON.stages : null;
    const met = Object.create(null);
    for (const objective of LESSON.objectives) {
      met[objective.id] = !!state.objectivesMet[LESSON.id + ':' + objective.id];
    }
    const stageNow = stages ? lessons.stageOf(LESSON, met) : 0;

    for (const objective of LESSON.objectives) {
      /*
       * A boss shows the stage it is on and the ones already cleared. A stage still to
       * come is named but not spelled out, so the gauntlet arrives a stage at a time.
       */
      if (stages) {
        const index = stages.findIndex(function (stage) {
          return stage.objectives.indexOf(objective.id) !== -1;
        });
        if (index > stageNow) continue;
        if (stages[index].objectives[0] === objective.id) {
          host.appendChild(stageRow(stages[index], index, index < stageNow));
        }
      }
      const key = LESSON.id + ':' + objective.id;
      const metBefore = !!state.objectivesMet[key];
      const metNow = state.lastRun ? objective.check(ctx) : false;

      const li = document.createElement('li');
      if (metBefore || metNow) li.classList.add('is-met');

      const mark = document.createElement('span');
      mark.className = 'obj-mark';
      mark.textContent = metBefore || metNow ? '✓' : '○';
      const text = document.createElement('span');
      text.className = 'obj-text';
      text.textContent = objective.text;
      const value = document.createElement('span');
      value.className = 'obj-value';
      const progress = state.lastRun || state.lastValidation ? objective.progress(ctx) : null;
      value.textContent = progress === null ? '' : progress;

      li.appendChild(mark);
      li.appendChild(text);
      li.appendChild(value);
      li.setAttribute(
        'aria-label',
        objective.text + (metBefore || metNow ? ', met' : ', not met yet') +
          (progress ? ', ' + progress : '')
      );
      host.appendChild(li);
    }
  }

  /*
   * The three stars for the lesson in play. A star held from an earlier attempt shows
   * filled; a star the construct on screen would earn right now shows as within reach,
   * so the grade can be read while building rather than only after a run.
   */
  function renderStars() {
    const host = el.stars;
    host.textContent = '';
    const validation =
      state.lastValidation || engine.validate(state.construct, { naming: state.naming });
    const ctx = objectiveContext(state.lastRun, validation);
    ctx.lessonPassed = true; /* ask what this construct would be graded if it passed */
    const would = lessons.starsFor(LESSON, ctx);
    const held = state.stars[LESSON.id] || 0;
    const passed = lessonPassed(LESSON.id);

    el['stars-count'].textContent = held + ' of ' + lessons.STARS_PER_LESSON;

    would.forEach(function (star, index) {
      const earned = index < held;
      /* The first star is the pass itself, so it is never "within reach" on its own. */
      const close = !earned && star.met && (star.id === 'goal' ? false : passed || !!state.lastRun);

      const li = document.createElement('li');
      if (earned) li.classList.add('is-earned');
      if (close) li.classList.add('is-close');

      const mark = document.createElement('span');
      mark.className = 'star-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = earned ? '★' : '☆';
      const text = document.createElement('span');
      text.className = 'star-text';
      text.textContent = star.text;

      li.appendChild(mark);
      li.appendChild(text);
      li.setAttribute(
        'aria-label',
        star.text + (earned ? ', earned' : close ? ', this construct would earn it' : ', not earned yet')
      );
      host.appendChild(li);
    });
  }

  /* The load the construct puts on the cell, against the limit and against par. */
  function renderLoad(validation) {
    const limit = CONSTANTS.burdenLimit;
    const burden = validation ? validation.burden : 0;
    const fraction = Math.max(0, Math.min(1, burden / limit));
    el['load-fill'].style.width = Math.round(fraction * 100) + '%';
    el['load-fill'].classList.toggle('is-over', burden > limit);
    el['load-text'].textContent = burden.toFixed(2);
    el['load-text'].classList.toggle('is-over', burden > limit);

    const par = LESSON.par ? LESSON.par.burden : null;
    const marker = el['load-par'];
    if (par === null || par > limit) {
      marker.hidden = true;
    } else {
      marker.hidden = false;
      marker.style.left = Math.round((par / limit) * 100) + '%';
      marker.title = 'Par for the third star: ' + par;
    }
    el['load-bar'].setAttribute(
      'aria-label',
      'Load on the cell, ' + burden.toFixed(2) + ' of a limit of ' + limit.toFixed(1) +
        (par === null ? '' : ', par for the third star is ' + par)
    );
  }

  /*
   * The achievements board. Every achievement says what it wants before it is earned,
   * because one nobody can aim at is only a surprise. The ones that need a module
   * that is not on the page are left out rather than shown as unreachable.
   */
  /*
   * The badge wall: every achievement as a plaque on the lab wall, earned ones in
   * brass and the rest as empty frames with a hook. Picking one reads it out below,
   * so the wall stays a wall rather than turning back into a list.
   */
  function renderAchievements() {
    const host = el.achievements;
    host.textContent = '';
    const note = el['ach-note'];
    const shown = achievements.ACHIEVEMENTS.filter(function (a) {
      return !a.needs || moduleLoaded(a.needs);
    });
    let held = 0;

    for (const item of shown) {
      const earned = !!state.badges[item.id];
      if (earned) held += 1;
      const li = document.createElement('li');
      li.className = 'badge-frame' + (earned ? ' is-earned' : '');

      const plaque = document.createElement('button');
      plaque.type = 'button';
      plaque.className = 'badge-plaque';
      const mark = document.createElement('span');
      mark.className = 'badge-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = earned ? '★' : '☆';
      const name = document.createElement('span');
      name.className = 'badge-name';
      name.textContent = item.name;
      plaque.append(mark, name);
      plaque.setAttribute(
        'aria-label',
        item.name + (earned ? ', earned. ' + item.desc : ', not earned yet. ' + item.wants)
      );
      plaque.title = earned ? item.desc : item.wants;
      plaque.addEventListener('click', function () {
        if (!note) return;
        note.textContent = item.name + ' (' + item.xp + ' XP). ' +
          (earned ? item.desc : item.wants);
      });
      li.appendChild(plaque);
      host.appendChild(li);
    }

    el['ach-count'].textContent = held + ' of ' + shown.length;
    if (note && !note.textContent) {
      note.textContent = 'Pick a badge to read it. The empty frames are the ones still to earn.';
    }
  }

  /* Whether an add-on an achievement depends on is actually on the page. */
  function moduleLoaded(name) {
    const ns = globalThis.Splice || {};
    if (name === 'chaos') return !!ns.chaos;
    if (name === 'creatures') return !!ns.creature;
    if (name === 'lab') return !!ns.contracts;
    if (name === 'microscope') return !!ns.microscope;
    if (name === 'gel') return !!ns.gel;
    return false;
  }

  function renderProgress() {
    /* Until the first level is passed, the room says how to walk and where to go. */
    const intro = document.getElementById('world-intro');
    if (intro) intro.hidden = state.xp > 0;
    const rank = ranks.rankFor(state.xp);
    el['level-name'].textContent = rank.name;
    el['xp-fill'].style.width = Math.round(rank.fraction * 100) + '%';
    /* Short on the door plate; the whole sentence is on the bar's label and tooltip. */
    el['xp-text'].textContent =
      rank.next ? state.xp + ' / ' + (state.xp + rank.toNext) + ' XP' : state.xp + ' XP';
    el['xp-text'].title =
      rank.next ? rank.toNext + ' XP to ' + rank.next.name : 'Top rank';
    document.getElementById('xp-bar').setAttribute(
      'aria-label',
      'Rank ' + rank.name + ', ' + state.xp + ' experience points' +
        (rank.next ? ', ' + rank.toNext + ' more to ' + rank.next.name : '')
    );
    renderBench(rank);
  }

  /*
   * The bench dressing a rank has handed over. Each cosmetic is a class on the app, so
   * the drawing stays in the stylesheet and this only says which ones are earned.
   */
  function renderBench(rank) {
    const held = ranks.cosmeticsOfKind(state.xp, 'bench');
    const have = new Set(held.map(function (item) { return item.id; }));
    for (const id of Object.keys(ranks.COSMETICS)) {
      if (ranks.COSMETICS[id].kind !== 'bench') continue;
      el.app.classList.toggle('bench-' + id, have.has(id));
    }
    /* The nameplate carries the rank itself, so a promotion is visible on the bench. */
    if (el.nameplate) {
      el.nameplate.hidden = !have.has('nameplate');
      const ui = globalThis.Splice.profileUI;
      const who = ui ? ui.activeName() : null;
      el.nameplate.textContent = who ? who + ', ' + rank.name : rank.name;
    }
    wearEarnedHat();
  }

  /*
   * Put the newest earned hat on the creature. The creature view owns how a hat looks
   * and whether it has one by that name, so this only ever asks; when that code is not
   * loaded, or does not know the hat, nothing happens and nothing breaks.
   */
  function wearEarnedHat() {
    const view = globalThis.Splice.creatureView;
    if (!view || typeof view.setHat !== 'function' || typeof view.hats !== 'function') return;
    const hat = ranks.hatFor(state.xp);
    if (!hat) return;
    try {
      const known = view.hats() || [];
      const has = known.some(function (h) { return (h && h.id ? h.id : h) === hat.id; });
      /* Never take off a hat the player chose themselves; only put one on. */
      if (has && !view.hat()) view.setHat(hat.id);
    } catch (e) {
      /* A cosmetic is never worth breaking a render over. */
    }
  }

  /* ============================================================ chemicals */

  /*
   * How crowded the dish is. A signal is leaked by every cell around this one, so a
   * quorum circuit answers to this rather than to anything you add. It only appears
   * once the bench holds a part that cares, because on every other level it would be
   * one more control doing nothing.
   */
  const CROWD_WORDS = [
    { at: 0.1, text: 'nearly on its own' },
    { at: 0.3, text: 'a thin smear of cells' },
    { at: 0.8, text: 'a growing colony' },
    { at: 1.4, text: 'a flask, as usual' },
    { at: 99, text: 'packed, wall to wall' },
  ];

  function crowdWords(value) {
    for (const band of CROWD_WORDS) if (value <= band.at) return band.text;
    return CROWD_WORDS[CROWD_WORDS.length - 1].text;
  }

  /*
   * The copy-number dial. One knob on the whole circuit at once: every starter on the
   * construct reads that many times over, so it sets how loud everything is and
   * nothing at all about the balance between one stretch and another.
   */
  const COPY_WORDS = [
    { at: 0.3, text: 'one copy, in the chromosome' },
    { at: 0.7, text: 'a low-copy plasmid' },
    { at: 1.3, text: 'the usual plasmid' },
    { at: 2.5, text: 'a high-copy plasmid' },
    { at: 99, text: 'as many as the cell will carry' },
  ];

  function copyWords(value) {
    for (const band of COPY_WORDS) if (value <= band.at) return band.text;
    return COPY_WORDS[COPY_WORDS.length - 1].text;
  }

  function renderCopies() {
    const row = el['copies-row'];
    if (!row) return;
    const wanted = !!LESSON.copies;
    row.hidden = !wanted;
    if (!wanted) return;
    el.copies.value = String(state.copies);
    el['copies-text'].textContent = copyWords(state.copies) +
      ' (' + state.copies.toFixed(2) + ' times usual)';
  }

  function renderCrowd() {
    const row = el['crowd-row'];
    if (!row) return;
    const wanted = UNLOCKED.has('luxI') || UNLOCKED.has('pLux');
    row.hidden = !wanted;
    if (!wanted) return;
    el.crowd.value = String(state.crowd);
    el['crowd-text'].textContent = crowdWords(state.crowd) +
      ' (' + state.crowd.toFixed(2) + ' times usual)';
  }

  /*
   * The conditions the dish is in: a dial per sense, and only for the senses a part
   * on the bench can actually read. A dial that nothing reads is a dial that teaches
   * nothing, so it is not drawn at all.
   */
  function sensesInPlay() {
    const senses = [];
    for (const id of UNLOCKED) {
      const part = getPart(id);
      if (!part || part.type !== 'promoter') continue;
      const reg = part.regulation || {};
      if (reg.kind !== 'sensed') continue;
      if (senses.indexOf(reg.sense) === -1) senses.push(reg.sense);
    }
    return senses;
  }

  function conditionWords(spec, value) {
    for (const band of spec.words || []) if (value <= band.at) return band.text;
    return '';
  }

  function conditionText(spec, value) {
    const words = conditionWords(spec, value);
    const reading = spec.unit === 'pH'
      ? 'pH ' + value.toFixed(1)
      : value.toFixed(spec.step < 0.1 ? 2 : 1) + (spec.unit ? ' ' + spec.unit : '');
    return words ? reading + ', ' + words : reading;
  }

  function renderEnvironment() {
    const host = el.conditions;
    if (!host) return;
    const senses = sensesInPlay();
    host.textContent = '';
    host.hidden = senses.length === 0;
    if (!senses.length) return;

    const heading = document.createElement('h4');
    heading.className = 'conditions-head';
    heading.textContent = 'The dish is in';
    host.appendChild(heading);

    for (const key of senses) {
      const spec = ENVIRONMENT[key];
      if (!spec) continue;
      const row = document.createElement('div');
      row.className = 'slider-row condition-row';
      const id = 'condition-' + key;
      const label = document.createElement('label');
      label.setAttribute('for', id);
      label.textContent = spec.plain + ', ' + conditionText(spec, state.environment[key]);
      const range = document.createElement('input');
      range.type = 'range';
      range.id = id;
      range.min = String(spec.min);
      range.max = String(spec.max);
      range.step = String(spec.step);
      range.value = String(state.environment[key]);
      range.title = spec.desc;
      range.addEventListener('input', function () {
        state.environment[key] = Number(range.value);
        state.lastRun = null;
        label.textContent = spec.plain + ', ' + conditionText(spec, state.environment[key]);
      });
      row.appendChild(label);
      row.appendChild(range);
      host.appendChild(row);
    }
  }

  function renderChemicals() {
    renderCrowd();
    renderCopies();
    renderEnvironment();
    const host = el.chemicals;
    const sliders = el.sliders;
    host.textContent = '';
    sliders.textContent = '';

    const shown = Object.keys(INDUCERS).filter(function (id) {
      return INDUCERS[id].shown;
    });

    for (const id of shown) {
      const chem = INDUCERS[id];
      const on = state.chemicals[id] > 0;

      /* A chemical no lesson so far has granted shows with a padlock, like a part. */
      if (!CHEMS.has(id)) {
        const lessonId = lessons.chemicalLesson(id) || chem.unlockedIn;
        const title = lessons.LESSON_TITLES[lessonId] || 'a later lesson';
        const locked = document.createElement('button');
        locked.type = 'button';
        locked.className = 'chem';
        locked.disabled = true;
        const lockLed = document.createElement('span');
        lockLed.className = 'chem-led';
        lockLed.setAttribute('aria-hidden', 'true');
        const lockLabel = document.createElement('span');
        lockLabel.textContent = chem.plain;
        const lockUnit = document.createElement('span');
        lockUnit.className = 'chem-unit';
        lockUnit.textContent = 'locked';
        locked.appendChild(lockLed);
        locked.appendChild(lockLabel);
        locked.appendChild(lockUnit);
        locked.title = 'Locked. Unlocks in lesson ' + lessonId + ', ' + title + '.';
        locked.setAttribute('aria-label', chem.plain + '. ' + locked.title);
        host.appendChild(locked);
        continue;
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chem';
      button.dataset.chem = id;
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
      const led = document.createElement('span');
      led.className = 'chem-led';
      led.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = chem.plain;
      const unit = document.createElement('span');
      unit.className = 'chem-unit';
      unit.textContent = on ? state.chemicals[id] + ' ' + chem.unit : 'off';
      button.appendChild(led);
      button.appendChild(label);
      button.appendChild(unit);
      button.title = chem.desc;
      button.setAttribute('aria-label', chem.plain + ', ' + chem.desc + (on ? ' On.' : ' Off.'));
      button.addEventListener('click', function () {
        state.chemicals[id] = state.chemicals[id] > 0 ? 0 : chem.onValue;
        state.lastRun = null;
        audio.play('press');
        render();
      });
      host.appendChild(button);

      const row = document.createElement('div');
      row.className = 'slider-row';
      const sliderId = 'slider-' + id;
      const sliderLabel = document.createElement('label');
      sliderLabel.setAttribute('for', sliderId);
      sliderLabel.textContent =
        chem.plain + ', ' + state.chemicals[id].toFixed(2) + ' ' + chem.unit;
      const range = document.createElement('input');
      range.type = 'range';
      range.id = sliderId;
      range.min = '0';
      range.max = String(chem.max);
      range.step = String(chem.step);
      range.value = String(state.chemicals[id]);
      range.addEventListener('input', function () {
        state.chemicals[id] = Number(range.value);
        sliderLabel.textContent =
          chem.plain + ', ' + state.chemicals[id].toFixed(2) + ' ' + chem.unit;
        state.lastRun = null;
        const target = host.querySelector('.chem[data-chem="' + id + '"]');
        if (target) {
          target.setAttribute('aria-pressed', state.chemicals[id] > 0 ? 'true' : 'false');
          target.querySelector('.chem-unit').textContent =
            state.chemicals[id] > 0 ? state.chemicals[id] + ' ' + chem.unit : 'off';
        }
      });
      row.appendChild(sliderLabel);
      row.appendChild(range);
      sliders.appendChild(row);
    }
  }

  /* ================================================================ render */

  function render() {
    const validation = engine.validate(state.construct, { naming: state.naming });
    state.lastValidation = validation;

    const flagged = new Set();
    for (const item of validation.errors) {
      for (const index of item.indices) flagged.add(index);
    }

    renderPalette();
    renderStrip(flagged);
    renderMessages(validation);
    renderObjectives();
    renderStars();
    renderLoad(validation);
    renderAchievements();
    renderProgress();
    renderChemicals();
    renderChassis();
    renderMode();
    renderSelection();
    renderInspector();
    renderNotebook();

    el.undo.disabled = !editor.canUndo(historyView());
    el.redo.disabled = !editor.canRedo(historyView());
    el.clear.disabled = state.construct.length === 0;

    const fix = engine.suggestFix(state.construct);
    el.fix.hidden = !fix;

    updateAdvance();

    el['naming-plain'].classList.toggle('is-on', state.naming === 'plain');
    el['naming-lab'].classList.toggle('is-on', state.naming === 'lab');
    el['naming-plain'].setAttribute('aria-pressed', state.naming === 'plain' ? 'true' : 'false');
    el['naming-lab'].setAttribute('aria-pressed', state.naming === 'lab' ? 'true' : 'false');

    el.hint.hidden = !(state.failedRuns >= LESSON.hintAfter);
    if (!el.hint.hidden) {
      const index = Math.min(
        LESSON.hints.length - 1,
        state.failedRuns - LESSON.hintAfter
      );
      el['hint-text'].textContent = LESSON.hints[index];
    }

    updateLabBookPip();
    if (state.labbookOpen) {
      renderLabBookContents();
      if (state.labbookPage) showLabBookPage(state.labbookPage);
    }

    drawScene(validation);
  }

  /* =========================================================== the cutaway

   A cutaway, not a whole cell: the mechanism is the lesson. The DNA runs across the
   middle as a double line with the user's own glyphs on it. Above it, protein
   accumulates. Below it, mRNA is drawn as it is transcribed and ribosomes ride along.

   Every position is a plain function of the animation clock, so a frame can be drawn
   at any time without integrating, which is what lets reduced motion simply draw the
   last frame and stop.
  */

  const VIEW = { w: 900, h: 320 };
  const BACKBONE_Y = 176;
  const MRNA_Y = 230;
  const PITCH = 84;
  const GSCALE = 1.5;
  const DURATION = 9000; /* ms of animation for the 240 simulated minutes */
  const MAX_PARTICLES = 40;

  /*
   * The frame is split in two, working in tandem. On the left, the whole cell: a rod
   * shaped capsule that fills with the reporter colour as protein builds up. On the
   * right, the circuit itself, drawn large as a detail of one stretch of that cell's
   * DNA, with its polymerase, mRNA, and ribosomes. Two callout lines join the detail
   * ring on the cell to the circuit frame, so the right panel reads as a zoom of the
   * left. Both are driven by the same animation frame.
   */
  const CELL = { x: 58, y: 44, w: 150, h: 234, cx: 133, cy: 161 };
  const CIRC = { x0: 324, x1: 876, top: 44, bottom: 292 };
  const DETAIL = { cx: CELL.x + CELL.w - 26, cy: 150, r: 21 };

  let scene = null;
  let cellArt = null;
  let raf = null;
  let animStart = 0;

  function reducedMotion() {
    return (
      globalThis.matchMedia &&
      globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  /* A small seeded generator, so particle placement is stable between frames. */
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /*
   * Where a block sits in the cutaway. The scene keeps a fixed 900 by 300 frame so the
   * panel never changes height, and instead centres the construct inside it, tightening
   * the spacing only when a long construct would otherwise run off the end.
   */
  let geom = { x0: CIRC.x0, pitch: PITCH, scale: GSCALE };

  function layoutGeometry(count) {
    const band = CIRC.x1 - CIRC.x0;
    const usable = band - 20;
    const pitch = count > 0 ? Math.min(PITCH, usable / count) : PITCH;
    const scale = Math.min(GSCALE, pitch / 55);
    const content = count > 0 ? (count - 1) * pitch + GLYPH_FRAME.w * scale : 0;
    const x0 = Math.max(CIRC.x0, CIRC.x0 + (band - content) / 2);
    return { x0: x0, pitch: pitch, scale: scale };
  }

  function blockX(index) {
    return geom.x0 + index * geom.pitch;
  }

  function blockCentre(index) {
    return blockX(index) + (GLYPH_FRAME.w * geom.scale) / 2;
  }

  /* The palette colour a gene's colour token maps to. Green is the default. */
  /* Through the --reporter-* properties, so the colour-safe setting can swap them. */
  const GENE_COLOURS = {
    red: 'var(--reporter-red)', yellow: 'var(--reporter-yellow)', cyan: 'var(--reporter-cyan)',
    blue: 'var(--reporter-blue)',
  };
  function geneColour(part) {
    return GENE_COLOURS[part.colour] || 'var(--reporter-green)';
  }

  /* The light ramp a gene's colour token glows with in the pixel cell view. */
  const GENE_KINDS = { red: 'red', yellow: 'warm', cyan: 'cyan' };
  function geneKind(part) {
    return GENE_KINDS[part.colour] || 'green';
  }

  function colourFor(part) {
    if (part.type === 'promoter') return 'var(--promoter)';
    if (part.type === 'rbs') return 'var(--rbs)';
    if (part.type === 'guide') return 'var(--guide)';
    if (part.type === 'site') return 'var(--site)';
    if (part.type === 'tune') return 'var(--tune)';
    if (part.type === 'cds') return geneColour(part);
    return 'var(--terminator)';
  }

  function buildScene(validation) {
    const svg = el.cutaway;
    const desc = svg.querySelector('desc');
    svg.textContent = '';
    if (desc) svg.appendChild(desc);

    const tree = validation.tree;
    const orphan = new Set(tree.orphans.map(function (b) { return b.index; }));

    geom = layoutGeometry(state.construct.length);
    const width = VIEW.w;
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + VIEW.h);

    /*
     * The cell, the detail ring, the circuit window and the DNA itself are pixel art,
     * drawn on the canvas under this SVG by js/pixelart.js. The SVG keeps what the
     * player reads: the captions, their own part glyphs, and the molecules.
     */
    const wash = null;
    const membrane = null;

    /* Small captions. */
    const cap = function (x, y, text, anchor) {
      const t = svgEl('text', { x: x, y: y, 'text-anchor': anchor || 'middle' });
      t.style.fill = 'var(--sand)';
      t.style.font = '18px "Jersey 10", monospace';
      t.textContent = text;
      return t;
    };
    svg.appendChild(cap(CELL.cx, CELL.y - 16, 'the cell'));
    svg.appendChild(cap(CIRC.x0 - 6, CIRC.top - 10, 'the circuit', 'start'));

    /* The user's glyphs, sitting on the backbone, each casting a little light. */
    const glyphLights = [];
    state.construct.forEach(function (id, index) {
      const part = getPart(id);
      if (!part) return;
      const spec = GLYPHS[part.type];
      const g = svgEl('g', {
        transform:
          'translate(' + blockX(index) + ' ' + (BACKBONE_Y - GLYPH_FRAME.backbone * geom.scale) +
          ') scale(' + geom.scale + ')',
        'stroke-width': '4',
        fill: 'none',
        'stroke-linecap': 'square',
        'stroke-linejoin': 'round',
      });
      g.style.stroke = orphan.has(index) ? 'var(--faint)' : colourFor(part);
      const inner = svgEl('g', { transform: 'translate(0 ' + spec.dy + ')' });
      for (const d of spec.paths) inner.appendChild(svgEl('path', { d: d }));
      g.appendChild(inner);
      svg.appendChild(g);
      if (!orphan.has(index)) {
        glyphLights.push({
          x: blockCentre(index), y: BACKBONE_Y - 18, r: 34, s: 0.32,
          kind: part.type === 'promoter' ? 'warm' : part.type === 'rbs' ? 'cyan'
            : part.type === 'terminator' ? 'red' : part.colour === 'red' ? 'red' : 'green',
        });
      }
    });

    const animLayer = svgEl('g', {});
    svg.appendChild(animLayer);

    /*
     * Work out, per unit, where transcription starts and stops, and how hard its
     * promoter is firing. The activity is taken from the model directly rather than
     * from a run, because a construct with errors never gets a run, and its promoter
     * still fires: that is the whole point of showing the failure rather than saying it.
     */
    const restingLevels = engine.blockerLevels({});
    const units = tree.units.map(function (unit) {
      const startX = blockCentre(unit.promoterIndex);
      /*
       * How far the unit reaches: the last block that belongs to it, counting the
       * ones that are in error. Transcription runs across a gene that cannot be
       * translated, and the animation has to show it doing so.
       */
      let lastIndex = unit.promoterIndex;
      if (unit.terminator) lastIndex = Math.max(lastIndex, unit.terminator.index);
      for (const gene of unit.genes) lastIndex = Math.max(lastIndex, gene.cdsIndex);
      for (const block of unit.genesWithoutRbs) lastIndex = Math.max(lastIndex, block.index);
      for (const block of unit.danglingRbs) lastIndex = Math.max(lastIndex, block.index);
      return {
        unit: unit,
        x0: startX,
        x1: Math.max(startX + 30, blockCentre(lastIndex)),
        restingActivity: engine.activity(
          unit.promoter,
          Object.assign({}, state.environment, state.chemicals),
          restingLevels
        ),
        headX: startX,
      };
    });

    /* mRNA strands and the polymerase, one of each per unit. */
    const mrna = units.map(function () {
      const line = svgEl('line', {
        x1: 0, y1: MRNA_Y, x2: 0, y2: MRNA_Y, 'stroke-width': '3',
      });
      /* Kept for its geometry; the strand itself is drawn as pixel art. */
      line.style.stroke = 'var(--paper)';
      return line;
    });

    const polys = units.map(function () {
      const g = spriteGroup('polymerase', 'sprite-poly');
      g.style.fill = 'var(--gold)';
      animLayer.appendChild(g);
      return g;
    });

    /* Ribosomes that can land, and ribosomes that cannot. */
    const riders = [];
    units.forEach(function (u, unitIndex) {
      for (const gene of u.unit.genes) {
        /* How many ribosomes are on the strand at once stands in for the rate at
           which they land, which is what the Start here block sets. */
        const count = Math.max(1, Math.round(4 * Math.sqrt(gene.strength)));
        for (let j = 0; j < count; j++) {
          const g = spriteGroup('ribosome', 'sprite-ribo');
          g.style.fill = 'var(--rbs)';
          animLayer.appendChild(g);
          /* They ride from the landing pad to the end of the unit, so a busy mRNA
             reads as a line of ribosomes rather than one clump. */
          riders.push({
            node: g, unitIndex: unitIndex, gene: gene, slot: j / count,
            fromX: blockCentre(gene.rbsIndex),
            toX: Math.max(blockCentre(gene.cdsIndex) + 40, u.x1),
          });
        }
      }
    });

    const strays = [];
    units.forEach(function (u, unitIndex) {
      for (const block of u.unit.genesWithoutRbs) {
        for (let j = 0; j < 2; j++) {
          const g = spriteGroup('ribosome', 'sprite-ribo');
          g.style.fill = 'var(--rbs)';
          animLayer.appendChild(g);
          strays.push({
            node: g, unitIndex: unitIndex, x: blockCentre(block.index), phase: j * 0.5,
          });
        }
      }
    });

    /*
     * Which protein the counter and the panel border follow. A gene that cannot be
     * made still names the counter, so a failing build reads GFP 0 AU rather than
     * going blank, which says nothing.
     */
    let reporter = null;
    const claim = function (part, index) {
      if (reporter || !part.reporter) return;
      reporter = {
        name: part.protein,
        kind: geneKind(part),
        colour: geneColour(part),
        spawnX: blockCentre(index),
      };
    };
    for (const u of units) {
      for (const gene of u.unit.genes) claim(gene.cds, gene.cdsIndex);
    }
    for (const u of units) {
      for (const block of u.unit.genesWithoutRbs) claim(block.part, block.index);
    }

    /*
     * The protein pool lives inside the cell. Each particle has a home somewhere in
     * the capsule; they are sorted low to high so the cell fills from the bottom as
     * the level climbs. A few drift in; the rest hold their home with a small wander.
     */
    const random = rng(1337);
    const rx = CELL.w / 2 - 16;
    const ry = CELL.h / 2 - 16;
    const homes = [];
    while (homes.length < MAX_PARTICLES) {
      const a = random() * 2 - 1;
      const b = random() * 2 - 1;
      if (a * a + b * b <= 1) homes.push({ hx: CELL.cx + a * rx, hy: CELL.cy + b * ry });
    }
    homes.sort(function (p, q) { return q.hy - p.hy; }); /* lowest first */

    const particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const g = spriteGroup('protein', 'sprite-protein');
      g.style.fill = reporter ? reporter.colour : 'var(--reporter-green)';
      g.setAttribute('visibility', 'hidden');
      animLayer.appendChild(g);
      particles.push({
        node: g, hx: homes[i].hx, hy: homes[i].hy,
        phase: random() * Math.PI * 2,
        speed: 0.6 + random() * 0.8,
        amp: 3 + random() * 5,
      });
    }

    /* Transit dots carry product from the circuit into the cell, along the callout. */
    const TRANSIT = 7;
    const transit = [];
    const fromX = reporter ? reporter.spawnX : (CIRC.x0 + CIRC.x1) / 2;
    for (let i = 0; i < TRANSIT; i++) {
      const g = spriteGroup('protein', 'sprite-protein');
      g.style.fill = reporter ? reporter.colour : 'var(--reporter-green)';
      g.setAttribute('visibility', 'hidden');
      animLayer.appendChild(g);
      transit.push({ node: g, slot: i / TRANSIT, fromX: fromX });
    }

    scene = {
      svg: svg, width: width, units: units, mrna: mrna, polys: polys,
      riders: riders, strays: strays, particles: particles, transit: transit,
      reporter: reporter, wash: wash, membrane: membrane, glyphLights: glyphLights,
      reporterKind: reporter ? reporter.kind : null,
      validation: validation, run: null,
    };

    el['cell-panel'].style.setProperty('--reporter', reporter ? reporter.colour : 'var(--reporter-green)');
    return scene;
  }

  /* Position everything for a given point in the animation, 0 to 1. */
  function applyFrame(progress) {
    if (!scene) return;
    const t = progress * DURATION;
    const run = scene.run;
    const lights = scene.glyphLights.slice();

    /* Promoter output sets how fast the polymerase crawls. */
    scene.units.forEach(function (u, i) {
      /* A traced run has each starter's pace at every moment, so a scrub shows it change. */
      const activity = run ? replayActivity(run, i, progress) : u.restingActivity;
      const span = u.x1 - u.x0;
      let headX = u.x0;

      if (activity > 0.001) {
        const cycle = Math.min(30000, 1200 / Math.max(activity, 0.02));
        const cycles = t / cycle;
        headX = u.x0 + span * (cycles - Math.floor(cycles));
        scene.polys[i].setAttribute('visibility', 'visible');
        scene.polys[i].setAttribute(
          'transform',
          'translate(' + (headX - 13) + ' ' + (BACKBONE_Y - 30) + ') scale(1.7)'
        );
        scene.mrna[i].setAttribute('visibility', 'visible');
        scene.mrna[i].setAttribute('x1', u.x0);
        scene.mrna[i].setAttribute('x2', headX);
      } else {
        /* No output: the polymerase waits at the promoter and no mRNA appears. */
        scene.polys[i].setAttribute('visibility', 'visible');
        scene.polys[i].setAttribute(
          'transform',
          'translate(' + (u.x0 - 13) + ' ' + (BACKBONE_Y - 30) + ') scale(1.7)'
        );
        scene.mrna[i].setAttribute('visibility', 'hidden');
      }
      u.headX = headX;
      u.activeNow = activity > 0.001;
      lights.push({
        x: headX, y: BACKBONE_Y - 12, r: u.activeNow ? 64 : 40,
        s: u.activeNow ? 0.9 : 0.35, kind: 'warm',
      });
    });

    /* Ribosomes ride the part of the mRNA that has been made. */
    for (const rider of scene.riders) {
      const u = scene.units[rider.unitIndex];
      const made = u.headX > rider.fromX;
      if (!made) {
        rider.node.setAttribute('visibility', 'hidden');
        continue;
      }
      const lap = (t / 2600 + rider.slot) % 1;
      const x = rider.fromX + (rider.toX - rider.fromX) * lap;
      if (x > u.headX) {
        rider.node.setAttribute('visibility', 'hidden');
        continue;
      }
      rider.node.setAttribute('visibility', 'visible');
      lights.push({ x: x, y: MRNA_Y - 6, r: 24, s: 0.55, kind: 'cyan' });
      rider.node.setAttribute(
        'transform',
        'translate(' + (x - 10) + ' ' + (MRNA_Y - 18) + ') scale(1.3)'
      );
    }

    /*
     * A gene with no Start here block in front of it: ribosomes come down to the
     * mRNA and never land. This is the failure the lesson is about, so it is shown
     * rather than described.
     */
    for (const stray of scene.strays) {
      const u = scene.units[stray.unitIndex];
      /* They wait by the mRNA for as long as the unit is being transcribed at all. */
      const made = u.activeNow && u.x1 > stray.x - 30;
      if (!made) {
        stray.node.setAttribute('visibility', 'hidden');
        continue;
      }
      const cycle = ((t / 2000 + stray.phase) % 1);
      const dip = Math.sin(cycle * Math.PI); /* down, then back up, never touching */
      const y = MRNA_Y - 70 + dip * 38;
      const x = stray.x - 26 + cycle * 52;
      stray.node.setAttribute('visibility', 'visible');
      stray.node.setAttribute(
        'transform', 'translate(' + (x - 12) + ' ' + y + ') scale(1.5)'
      );
    }

    /* Protein accumulates. The level fills the cell: more dots, and a stronger wash. */
    let level = 0;
    if (run && scene.reporter) {
      const series = run.series[scene.reporter.name] || [];
      if (series.length) {
        const index = Math.min(series.length - 1, Math.round(progress * (series.length - 1)));
        level = series[index];
      }
    }
    const frac = Math.min(1, level / CONSTANTS.onAbove);

    /* The cell fills from the bottom: the first dots are the lowest homes. */
    const target = Math.min(MAX_PARTICLES, Math.round(frac * MAX_PARTICLES));
    scene.particles.forEach(function (p, i) {
      if (i >= target) {
        p.node.setAttribute('visibility', 'hidden');
        return;
      }
      const x = p.hx + p.amp * Math.sin(t / 900 + p.phase);
      const y = p.hy + p.amp * 0.6 * Math.cos(t / 1100 + p.phase * 1.3);
      p.node.setAttribute('visibility', 'visible');
      p.node.setAttribute('transform', 'translate(' + (x - 8) + ' ' + (y - 8) + ') scale(1.0)');
    });

    /* The wash rises with the level; the membrane brightens toward the colour. */
    if (scene.wash) scene.wash.setAttribute('opacity', (frac * 0.5).toFixed(3));
    if (scene.membrane) {
      scene.membrane.style.stroke = frac > 0.02
        ? 'color-mix(in srgb, ' + scene.reporter.colour + ' ' + Math.round(frac * 100) + '%, var(--paper))'
        : 'var(--paper)';
    }

    /* Transit dots run from the circuit into the cell when product is being made. */
    for (const tr of scene.transit) {
      if (!(scene.reporter && run && level > 1)) {
        tr.node.setAttribute('visibility', 'hidden');
        continue;
      }
      const lap = (t / 2200 + tr.slot) % 1;
      const x = tr.fromX + (DETAIL.cx - tr.fromX) * lap;
      const y = (BACKBONE_Y - 8) + (DETAIL.cy - (BACKBONE_Y - 8)) * lap;
      tr.node.setAttribute('visibility', lap < 0.92 ? 'visible' : 'hidden');
      if (lap < 0.92) lights.push({ x: x, y: y, r: 20, s: 0.5, kind: scene.reporterKind });
      tr.node.setAttribute('transform', 'translate(' + (x - 7) + ' ' + (y - 7) + ') scale(0.9)');
    }

    /* Hand the pixel art layer what it needs to light the scene. */
    if (cellArt) {
      cellArt.update({
        frac: frac,
        reporter: scene.reporterKind,
        units: scene.units.map(function (u) {
          return { x0: u.x0, headX: u.headX, active: u.activeNow };
        }),
        lights: lights,
        rising: progress < 1 && frac < 1,
      });
    }

    /* The counter, and the panel border brightening toward the reporter colour. */
    if (scene.reporter && run) {
      el.counter.textContent = scene.reporter.name + ' ' + Math.round(level) + ' AU';
      el['cell-panel'].style.setProperty('--glow', String(frac.toFixed(3)));
    } else if (scene.reporter) {
      el.counter.textContent = scene.reporter.name + ' 0 AU';
      el.counter.title = 'Nothing is being made yet.';
      el['cell-panel'].style.setProperty('--glow', '0');
    } else {
      el.counter.textContent = '';
      el['cell-panel'].style.setProperty('--glow', '0');
    }
  }

  function stopAnimation() {
    if (raf !== null) {
      globalThis.cancelAnimationFrame(raf);
      raf = null;
    }
    state.running = false;
    el.run.classList.remove('is-running');
    el.run.textContent = 'Run';
  }

  function drawScene(validation) {
    stopAnimation();
    buildScene(validation);
    scene.run = state.lastRun;
    applyFrame(state.lastRun ? 1 : 0);
    renderReplay(1);
  }

  /* ================================================================= replay

   After a run the player can step back through it: a scrubber under the cell, a
   play button, and steps of ten minutes. The cell, the polymerases and the counter
   all follow the scrubber, a small chart draws every protein the circuit makes with
   a line at the moment shown, and a caption says which starters are reading then.
   It is the same run, read at another moment, so cause can be seen before effect.
  */

  const REPLAY_STEPS = 1000; /* the scrubber's resolution */
  const REPLAY_JUMP = 10; /* minutes per step button */
  let replayAt = 1;

  /* The sample of a traced run nearest a point in the animation, 0 to 1. */
  function sampleIndex(run, progress) {
    const last = run.time.length - 1;
    return Math.max(0, Math.min(last, Math.round(progress * last)));
  }

  function replayActivity(run, unitIndex, progress) {
    const line = run.unitSeries && run.unitSeries[unitIndex];
    if (!line || !line.length) return run.unitActivity[unitIndex] || 0;
    return line[Math.min(line.length - 1, sampleIndex(run, progress))] || 0;
  }

  /* A CSS colour token resolved to something a canvas can paint with. */
  function paintOf(colour) {
    const m = /var\((--[\w-]+)\)/.exec(colour || '');
    if (!m) return colour || '#fff';
    const v = globalThis.getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
    return v || '#fff';
  }

  /* The proteins worth a line on the chart, each with its colour. */
  function replayLines(run) {
    const out = [];
    for (const name of run.species) {
      const part = PARTS.find(function (p) { return p.type === 'cds' && p.protein === name; });
      out.push({
        name: name,
        label: name,
        colour: part && part.reporter ? paintOf(geneColour(part)) : paintOf('var(--muted)'),
        series: run.series[name] || [],
      });
    }
    return out;
  }

  function drawReplayChart(run, progress) {
    const canvas = el['replay-chart'];
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const lines = replayLines(run);
    let top = CONSTANTS.onAbove * 1.5;
    for (const line of lines) for (const v of line.series) if (v > top) top = v;
    const yOf = function (v) { return h - 3 - (v / top) * (h - 8); };
    /* The on and off lines, faint, so a level can be read against them. */
    ctx.fillStyle = paintOf('var(--muted)');
    ctx.globalAlpha = 0.35;
    for (const bar of [CONSTANTS.onAbove, CONSTANTS.offBelow]) {
      const y = Math.round(yOf(bar));
      for (let x = 0; x < w; x += 6) ctx.fillRect(x, y, 3, 1);
    }
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    for (const line of lines) {
      const n = line.series.length;
      if (!n) continue;
      ctx.strokeStyle = line.colour;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const v = line.series[Math.min(n - 1, Math.round((x / (w - 1)) * (n - 1)))];
        if (x === 0) ctx.moveTo(x, yOf(v)); else ctx.lineTo(x, yOf(v));
      }
      ctx.stroke();
    }
    /* Any event (a splash, a wash, a heat shock) is shaded where it is live. */
    const tEnd = run.tEnd || run.time[run.time.length - 1];
    ctx.fillStyle = paintOf('var(--paper)');
    ctx.globalAlpha = 0.12;
    for (const ev of run.events || []) {
      const x0 = (Math.max(0, ev.from) / tEnd) * w;
      const x1 = (Math.min(tEnd, ev.to) / tEnd) * w;
      if (x1 > x0) ctx.fillRect(x0, 0, x1 - x0, h);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = paintOf('var(--paper)');
    ctx.fillRect(Math.round(progress * (w - 1)), 0, 2, h);
  }

  /* What was being poured in, washed out or changed at one minute. */
  function liveEvents(run, minute) {
    const words = [];
    for (const ev of run.events || []) {
      if (!(minute >= ev.from && minute < ev.to)) continue;
      const bits = [];
      for (const id of Object.keys(ev.add || {})) {
        const chem = INDUCERS[id];
        bits.push((chem ? nameOf(chem) : id) + ' poured in');
      }
      for (const id of Object.keys(ev.set || {})) {
        const chem = INDUCERS[id];
        bits.push((chem ? nameOf(chem) : id) + ' washed out');
      }
      if (!bits.length && ev.scale) bits.push(ev.label || 'the cell under stress');
      if (bits.length) words.push(bits.join(', '));
    }
    return words;
  }

  function renderReplay(progress) {
    const run = scene && scene.run;
    if (!el.replay) return;
    el.replay.hidden = !run;
    if (!run) return;
    replayAt = progress;
    const i = sampleIndex(run, progress);
    const minute = Math.round(run.time[i]);
    const tEnd = Math.round(run.time[run.time.length - 1]);
    el['replay-scrub'].value = String(Math.round(progress * REPLAY_STEPS));
    el['replay-time'].textContent = 'Minute ' + minute + ' of ' + tEnd;
    el['replay-play'].textContent = state.running ? 'Pause' : 'Play';
    el['replay-play'].setAttribute('aria-pressed', state.running ? 'true' : 'false');
    drawReplayChart(run, progress);

    /* Which starters are reading now, and how hard, then the levels they have built. */
    const reading = (run.units || []).map(function (unit, u) {
      const pace = replayActivity(run, u, progress);
      const full = (unit.promoter.pmax || 1) * (run.copies || 1);
      const share = Math.max(0, Math.min(1, pace / full));
      const words = share < 0.05 ? 'shut' : share > 0.8 ? 'flat out'
        : Math.round(share * 100) + '%';
      return nameOf(unit.promoter) + ': ' + words;
    });
    const levels = replayLines(run).map(function (line) {
      const v = line.series[Math.min(line.series.length - 1, i)] || 0;
      return line.label + ' ' + Math.round(v) + ' AU';
    });
    const parts = [];
    const live = liveEvents(run, minute);
    if (live.length) parts.push('Now: ' + live.join('; ') + '.');
    if (reading.length) parts.push('Starters ' + reading.join(' · ') + '.');
    if (levels.length) parts.push('Built so far ' + levels.join(' · ') + '.');
    el['replay-now'].textContent = parts.join(' ');
  }

  /* Show one moment of the last run, stopping any playback. */
  function seekReplay(progress) {
    if (!scene || !scene.run) return;
    const p = Math.max(0, Math.min(1, progress));
    if (state.running) stopAnimation();
    applyFrame(p);
    renderReplay(p);
  }

  function wireReplay() {
    if (!el.replay) return;
    el['replay-scrub'].max = String(REPLAY_STEPS);
    el['replay-scrub'].addEventListener('input', function () {
      seekReplay(Number(el['replay-scrub'].value) / REPLAY_STEPS);
    });
    const jump = function (sign) {
      const run = scene && scene.run;
      if (!run) return;
      const tEnd = run.time[run.time.length - 1] || CONSTANTS.tEnd;
      seekReplay(replayAt + sign * REPLAY_JUMP / tEnd);
    };
    el['replay-back'].addEventListener('click', function () { jump(-1); });
    el['replay-step'].addEventListener('click', function () { jump(1); });
    el['replay-play'].addEventListener('click', function () {
      if (!scene || !scene.run) return;
      if (state.running) {
        stopAnimation();
        renderReplay(replayAt);
        return;
      }
      startAnimation(function () { renderReplay(1); }, replayAt >= 1 ? 0 : replayAt);
      renderReplay(replayAt >= 1 ? 0 : replayAt);
    });
  }

  function startAnimation(onDone, from) {
    stopAnimation();
    const start = typeof from === 'number' && from > 0 && from < 1 ? from : 0;
    state.running = true;
    el.run.classList.add('is-running');
    el.run.textContent = 'Running';

    if (reducedMotion()) {
      /* Freeze the sprites and jump the counter to its final value. */
      applyFrame(1);
      renderReplay(1);
      stopAnimation();
      if (onDone) onDone();
      return;
    }

    animStart = globalThis.performance.now() - start * DURATION * animationScale;
    const tick = function (now) {
      const progress = Math.min(1, (now - animStart) / (DURATION * animationScale));
      applyFrame(progress);
      renderReplay(progress);
      if (progress < 1) {
        raf = globalThis.requestAnimationFrame(tick);
      } else {
        stopAnimation();
        if (onDone) onDone();
      }
    };
    raf = globalThis.requestAnimationFrame(tick);
  }

  /* ==================================================================== run */

  /* The lines for everything a circuit does that is not light. */
  function outcomeLines(what) {
    const lines = [];
    if (what.swim > 0.2) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The cell drives itself along: ' + Math.round(what.motor) +
          ' AU of motor, which is ' + Math.round(what.swim * 100) + '% of a full set.',
      });
    }
    if (what.stain && what.stain.strength > 0.1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The colony is stained ' + what.stain.colour + ', at ' +
          Math.round(what.stain.level) + ' AU. That colour needs no lamp on it.',
      });
    }
    if (what.scent && what.scent.strength > 0.1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'Lift the lid and the flask smells of ' + what.scent.name + ': ' +
          Math.round(what.scent.level) + ' AU of the enzyme, ' +
          Math.round(what.scent.strength * 100) + '% of a smell you could not miss.',
      });
    }
    for (const name of Object.keys(what.signals)) {
      if (what.signals[name] <= 0.005) continue;
      const chem = INDUCERS[name];
      lines.push({
        kind: 'good', mark: '~',
        text: 'It is calling out: ' + what.signals[name].toFixed(2) +
          (chem ? ' ' + chem.unit : '') + ' of ' + (chem ? nameOf(chem) : name) +
          ' made by the cell itself, on top of anything you added.',
      });
    }
    if (what.poison && what.poison.dead) {
      lines.push({
        kind: 'warning', mark: '!',
        text: 'The cell killed itself' +
          (what.poison.at === null ? '' : ' at minute ' + Math.round(what.poison.at)) +
          ': ' + Math.round(what.poison.net) + ' AU of poison, past the ' +
          what.poison.lethal + ' AU it can take.',
      });
    } else if (what.poison && what.poison.level > 1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The poison sits at ' + Math.round(what.poison.net) + ' AU after the antidote, under the ' +
          what.poison.lethal + ' AU line. The cell lives.',
      });
    }
    return lines;
  }

  function noteFor(validation, result) {
    if (!state.construct.length) return 'Add some parts, then run.';
    if (validation.errors.some(function (e) { return e.code === 'no-promoter'; })) {
      return 'No promoter, so nothing starts reading the DNA. The polymerase has nowhere to begin.';
    }
    if (validation.errors.some(function (e) { return e.code === 'cds-without-rbs'; })) {
      return 'Watch the ribosomes: with no Start here block they come down to the mRNA and cannot land.';
    }
    if (!result) return 'Fix the errors above, then run again.';
    if (!scene || !scene.reporter) {
      return 'This circuit makes no reporter, so there is nothing to see glowing.';
    }
    return 'The polymerase crawls along the DNA, ribosomes ride the mRNA, and protein builds up above.';
  }

  /*
   * Which achievements a view has just earned. The caller pays for them, because the
   * experience and the message belong with whatever prompted the check.
   */
  function achievementsEarned(ctx, outcome, sandbox) {
    return achievements.earnedNow({
      ctx: ctx,
      level: LESSON,
      outcome: outcome || {},
      stats: state.stats,
      sandbox: !!sandbox,
      chapters: lessons.CHAPTERS,
    }, state.badges);
  }

  /* Pay for a list of achievements. Returns the experience it cost. */
  function payFor(earned) {
    let gained = 0;
    for (const got of earned) {
      state.badges[got.id] = true;
      state.xp += got.xp;
      gained += got.xp;
    }
    return gained;
  }

  /*
   * A fact only another module knows, handed over through Splice.app.note: a chaos
   * event survived, a creature grown, a dish full of light. It can finish an
   * achievement on its own, so anything it completes is awarded and said straight
   * away rather than waiting for the next run.
   */
  /*
   * While a run is being scored the page is told about it, and an add-on can answer
   * with a fact of its own part way through. Anything earned that way is held here so
   * it is shown with the run's own messages rather than being wiped by them.
   */
  let scoring = false;
  let pendingNotes = [];
  /* Each run's report is numbered, so a stale one is never announced. */
  let reportSeq = 0;
  const RESULT_AFTER_MS = 4000;
  const RESULT_HOLD_MS = 900;

  function noteFact(id, value) {
    if (typeof id !== 'string' || !id) return;
    const before = state.stats;
    state.stats = achievements.note(state.stats, id, value);
    /*
     * Surviving chaos on a lean circuit is two facts, and only this side knows the
     * second: how many blocks were on the bench when it happened.
     */
    if (id === 'chaos-survived' && value !== false &&
        state.construct.length && state.construct.length <= achievements.LEAN_BLOCKS) {
      state.stats = achievements.note(state.stats, 'chaos-survived-lean');
    }
    const ctx = objectiveContext(state.lastRun, state.lastValidation);
    ctx.lessonPassed = lessonPassed(LESSON.id);
    const earned = achievementsEarned(
      ctx,
      { passed: ctx.lessonPassed, stars: state.stars[LESSON.id] || 0 },
      inSandbox()
    );
    if (!earned.length) {
      if (state.stats !== before) save();
      renderAchievements();
      return;
    }
    const gained = payFor(earned);
    save();
    renderAchievements();
    renderProgress();
    const lines = badgeLines(earned);
    if (gained) lines.push({ kind: 'good', mark: '+', text: gained + ' XP.' });
    if (scoring) {
      for (const line of lines) pendingNotes.push(line);
      return;
    }
    appendMessages(lines);
    audio.play('success');
    document.dispatchEvent(new CustomEvent('splice:award', {
      detail: { earned: earned.map(function (b) { return { id: b.id, name: b.name, desc: b.desc, xp: b.xp }; }), gained: gained },
    }));
  }

  function award(validation, result) {
    /* A custom level keeps its own score, through the run hook, and earns nothing here. */
    if (inCustom()) {
      return { gained: 0, badges: [], passed: false, nudge: null, stars: 0, starsGained: 0, starsHeld: 0 };
    }
    const ctx = objectiveContext(result, validation);
    let gained = 0;
    let progressed = false; /* an objective ticked for the first time */
    const earned = [];

    /*
     * Objectives are awarded one by one and kept, because some cannot all hold in one
     * run: a switch is dark on one run and lit on the next. The lesson counts as passed
     * on a run that finishes the set, or on any run that meets every one at once.
     */
    const wasPassed = lessonPassed(LESSON.id);
    let allNow = true;
    for (const objective of LESSON.objectives) {
      const key = LESSON.id + ':' + objective.id;
      const met = objective.check(ctx);
      if (!met) allNow = false;
      if (met && !state.objectivesMet[key]) {
        state.objectivesMet[key] = true;
        progressed = true;
      }
    }
    /* The sandbox has no objectives, so an empty set must not read as a pass. */
    const sandbox = inSandbox();
    const allMet = !sandbox && (allNow || (!wasPassed && lessonPassed(LESSON.id)));

    ctx.lessonPassed = allMet;

    /*
     * Stars, and the experience that comes with them. A lesson keeps its best grade, so
     * a later scruffier answer never takes a star away, and only stars not already held
     * are paid for.
     */
    const starsNow = lessons.starCount(LESSON, ctx);
    const held = state.stars[LESSON.id] || 0;
    let starsGained = 0;
    if (starsNow > held) {
      starsGained = starsNow - held;
      state.stars[LESSON.id] = starsNow;
      state.xp += starsGained * lessons.XP_PER_STAR;
      gained += starsGained * lessons.XP_PER_STAR;
    }

    /*
     * Achievements. The run is folded into the counters first, so a total this run
     * completes is already true when the checks read it, and each achievement is
     * earned once and never lost.
     */
    const outcome = { passed: allMet, stars: starsNow };
    state.stats = achievements.recordRun(state.stats, {
      ctx: ctx,
      level: LESSON,
      outcome: outcome,
      sandbox: sandbox,
    });
    for (const got of achievementsEarned(ctx, outcome, sandbox)) {
      state.badges[got.id] = true;
      state.xp += got.xp;
      gained += got.xp;
      earned.push(got);
    }

    /* A run that earned something was progress, so it does not count towards a hint. */
    if (!allMet && !gained && !progressed) state.failedRuns += 1;
    save();
    const nudge = LESSON.nudge && !allMet ? LESSON.nudge(ctx) : null;
    return {
      gained: gained,
      badges: earned,
      passed: allMet,
      nudge: nudge,
      stars: starsNow,
      starsGained: starsGained,
      starsHeld: state.stars[LESSON.id] || 0,
    };
  }

  function run() {
    /* Pressing Run again during a run starts it over, rather than doing nothing. */
    if (state.running) stopAnimation();
    scoring = true;
    pendingNotes = [];
    const xpBefore = state.xp;

    const validation = engine.validate(state.construct, { naming: state.naming });
    state.lastValidation = validation;

    let result = null;
    if (validation.ok && state.construct.length) {
      /* A copy of the chemicals, so changing them later does not rewrite this run. */
      const options = {
        chemicals: Object.assign({}, state.chemicals),
        environment: Object.assign({}, state.environment),
        crowd: state.crowd,
        copies: state.copies,
      };
      const extraOptions = extraSimOptions(state.construct.slice(), Object.assign({}, state.chemicals));
      /*
       * A level can script the run itself: a wash that takes a chemical away part way
       * through is the only way to ask whether a circuit remembers anything. Anything
       * chaos adds is piled on top rather than replacing it.
       */
      if (Array.isArray(LESSON.events)) options.events = LESSON.events.slice();
      /* A level whose brief takes longer than the usual four hours says how long. */
      if (typeof LESSON.tEnd === 'number') options.tEnd = LESSON.tEnd;
      if (extraOptions && Array.isArray(extraOptions.events)) {
        options.events = (options.events || []).concat(extraOptions.events);
      }
      if (extraOptions && extraOptions.mutations) options.mutations = extraOptions.mutations;
      /* The cell on the page is traced, so the replay can show each starter's pace. */
      result = engine.simulate(state.construct, Object.assign({ trace: true }, options));
      /*
       * A level that is scored on a flask rather than on one cell runs the same
       * construct in several, each with its own small wobble. The first of them is
       * the steady cell, which is the one drawn on the page.
       */
      if (LESSON.spread) {
        result.spread = engine.spread(state.construct, options, LESSON.spread);
      }
      /*
       * A co-culture level runs the same construct again beside the strain the brief
       * supplies, in one flask: what crosses between them is only the small molecules.
       * The cell on the page is still your own; the flask is reported beside it.
       */
      if (Array.isArray(LESSON.partner)) {
        result.flask = engine.coculture(state.construct, LESSON.partner, options);
      }
      state.runs.push({
        construct: state.construct.slice(),
        chemicals: Object.assign({}, state.chemicals),
        environment: Object.assign({}, state.environment),
        crowd: state.crowd,
        copies: state.copies,
        signals: Object.assign({}, result.signals),
        partner: result.flask
          ? Object.assign({}, result.flask.cells[1].final)
          : null,
        final: Object.assign({}, result.final),
      });
      if (state.runs.length > RUNS_KEPT) state.runs.splice(0, state.runs.length - RUNS_KEPT);
    }
    state.lastRun = result;

    /*
     * Award before the animation plays, so nothing is ever lost part way through.
     * Objectives are only ever awarded from a run that actually simulated, which is
     * why an empty or broken construct cannot score.
     */
    let outcome;
    const rankBefore = ranks.rankFor(state.xp).name;
    if (result) {
      outcome = award(validation, result);
      outcome.promoted = ranks.rankFor(state.xp).name !== rankBefore;
    } else {
      state.failedRuns += 1;
      save();
      outcome = { gained: 0, badges: [], passed: false, stars: 0 };
    }

    /*
     * Now the run is scored, tell anything else on the page about it, such as the
     * creature panel. It comes after the award so that a fact it answers with cannot
     * be judged against a half-scored run.
     */
    document.dispatchEvent(new CustomEvent('splice:run', {
      detail: {
        result: result,
        validation: validation,
        construct: state.construct.slice(),
        chemicals: Object.assign({}, state.chemicals),
        environment: Object.assign({}, state.environment),
      },
    }));

    /* Rebuild the scene for this run, then animate it, errors and all. */
    buildScene(validation);
    scene.run = result;

    const extra = [];
    if (result && scene.reporter) {
      const level = Math.round(result.final[scene.reporter.name] || 0);
      const says = result.state[scene.reporter.name];
      extra.push({
        kind: says === 'on' ? 'good' : 'warning',
        mark: says === 'on' ? '✓' : '·',
        text:
          scene.reporter.name + ' settles at ' + level + ' AU after ' +
          Math.round(result.time[result.time.length - 1]) + ' minutes, which reads as ' +
          (says === 'on' ? 'on' : says === 'off' ? 'off' : 'neither on nor off') +
          '. On is above ' + CONSTANTS.onAbove + ' AU, off is below ' + CONSTANTS.offBelow + ' AU.',
      });
    }
    /* A co-culture level says what the other strain in the flask did. */
    if (result && result.flask) {
      const theirs = result.flask.cells[1];
      const shown = theirs.species.filter(function (name) {
        const part = PARTS.find(function (p) { return p.protein === name && p.reporter; });
        return !!part;
      });
      const words = shown.length
        ? shown.map(function (name) {
          return name + ' ' + Math.round(theirs.final[name]) + ' AU';
        }).join(', ')
        : 'nothing to show';
      extra.push({
        kind: shown.some(function (name) { return theirs.state[name] === 'on'; }) ? 'good' : 'warning',
        mark: '~',
        text:
          'In the flask beside ' + (LESSON.partnerName || 'the other strain') + ': ' +
          words + '. Nothing crossed between the two cells but the small molecules.',
      });
    }

    /* A cell that has run out of ribosomes says so, because it explains every number. */
    if (result && result.squeeze < 0.995) {
      extra.push({
        kind: 'warning',
        mark: '!',
        text:
          'The ribosomes have run out. The load is ' + result.load.toFixed(1) +
          ' against a limit of ' + CONSTANTS.loadLimit + ', so everything here is being ' +
          'made at ' + Math.round(result.squeeze * 100) + '% speed, this reporter included. ' +
          'Taking a gene out leaves more for the rest.',
      });
    }

    /* A level that washes the dish part way through says so, every run. */
    if (result && Array.isArray(LESSON.events)) {
      for (const ev of LESSON.events) {
        if (!ev.set) continue;
        for (const id of Object.keys(ev.set)) {
          const chem = INDUCERS[id];
          extra.push({
            kind: 'warning',
            mark: '~',
            text: (chem ? nameOf(chem) : id) + ' was washed out of the dish at minute ' +
              Math.round(ev.from) + '. Whatever happened after that, the cell did on its own.',
          });
        }
      }
    }
    /* The rest of the flask, on a level that is scored across cells rather than one. */
    if (result && result.spread && scene.reporter) {
      const name = scene.reporter.name;
      const levels = result.spread.cells
        .map(function (cell) { return Math.round(cell.final[name] || 0); })
        .sort(function (a, b) { return a - b; });
      const on = engine.howMany(result.spread, function (f) {
        return (f[name] || 0) > CONSTANTS.onAbove;
      });
      extra.push({
        kind: on.in === on.of ? 'good' : 'warning',
        mark: '~',
        text: 'The other cells are not the same: ' + levels.join(', ') + ' AU across ' +
          on.of + ' of them, ' + on.in + ' of which read as on.',
      });
    }
    /*
     * What the cell did besides glow. A circuit with a motor, a pigment, a call or a
     * poison in it says so in its own line, so the thing the player built is read
     * back to them rather than hidden inside the numbers.
     */
    if (result) {
      for (const line of outcomeLines(engine.outcomes(result, state.construct))) extra.push(line);
    }

    if (outcome.passed) {
      const next = nextLessonId();
      extra.push({
        kind: 'good',
        mark: '★',
        text: 'Level passed, ' + outcome.stars + ' of ' + lessons.STARS_PER_LESSON +
          ' stars. ' + LESSON.goal + (next ? ' Press Next level to carry on.' : ' Back to the map for the rest.'),
      });
      /* Name what the other stars wanted, so a second attempt knows what to aim at. */
      const ctx = objectiveContext(result, validation);
      ctx.lessonPassed = true;
      for (const star of lessons.starsFor(LESSON, ctx)) {
        if (!star.met) {
          extra.push({ kind: 'warning', mark: '☆', text: 'Star missed: ' + star.text + '.' });
        }
      }
    }
    /* A run that did not pass: each goal still open, and what this run read for it. */
    const missed = globalThis.Splice.report;
    if (!outcome.passed && result && missed && !inSandbox() && LESSON.objectives && LESSON.objectives.length) {
      const stages = lessons.isBoss(LESSON) ? LESSON.stages : null;
      const metNow = Object.create(null);
      for (const o of LESSON.objectives) metNow[o.id] = !!state.objectivesMet[LESSON.id + ':' + o.id];
      const stageNow = stages ? lessons.stageOf(LESSON, metNow) : 0;
      const missCtx = objectiveContext(result, validation);
      const lines = missed.missedLines(LESSON.objectives, missCtx,
        function (o) { return metNow[o.id]; },
        function (o) {
          if (!stages) return true;
          const index = stages.findIndex(function (stage) { return stage.objectives.indexOf(o.id) !== -1; });
          return index <= stageNow;
        });
      for (const line of lines) extra.push(line);
    }
    if (outcome.nudge) {
      extra.push({ kind: 'warning', mark: '→', text: outcome.nudge });
    }
    for (const line of badgeLines(outcome.badges)) extra.push(line);
    if (outcome.gained) {
      extra.push({ kind: 'good', mark: '+', text: outcome.gained + ' XP.' });
    }
    for (const line of emit('run', {
      level: LESSON,
      construct: state.construct.slice(),
      chemicals: Object.assign({}, state.chemicals),
      result: result,
      validation: validation,
      outcome: outcome,
      ctx: objectiveContext(result, validation),
    })) {
      extra.push(line);
    }

    if (outcome.passed) keepIfBest(outcome);

    /* Achievements an add-on completed mid-run, shown with the rest of the run. */
    for (const line of pendingNotes) extra.push(line);
    pendingNotes = [];
    scoring = false;

    renderMessages(validation, extra);
    renderObjectives();
    renderStars();
    renderLoad(validation);
    renderAchievements();
    renderProgress();
    updateAdvance();

    el.hint.hidden = !(state.failedRuns >= LESSON.hintAfter) || outcome.passed;
    if (!el.hint.hidden) {
      const index = Math.min(LESSON.hints.length - 1, state.failedRuns - LESSON.hintAfter);
      el['hint-text'].textContent = LESSON.hints[index];
    }

    setBaseNote(noteFor(validation, result));

    /* With the music on, good news is answered in the music's own key; otherwise by
       the plain effect. */
    if (validation.errors.length) audio.play('error');
    else if (outcome.promoted) cueOr('levelup');
    else if (outcome.passed && outcome.gained) cueOr(lessons.isBoss(LESSON) ? 'victory' : 'unlock');
    else if (outcome.starsGained || outcome.badges.length) cueOr('star');
    else if (outcome.gained) cueOr('success');
    else audio.play('press');

    if (validation.errors.length) {
      const flagged = el.strip.querySelector('.block.is-flagged') || el.strip;
      juice('error', flagged.getBoundingClientRect(), 'red');
    }

    const report = {
      level: LESSON.id,
      title: LESSON.title,
      sandbox: inSandbox(),
      custom: inCustom(),
      passed: !!outcome.passed,
      stars: outcome.stars || 0,
      starsGained: outcome.starsGained || 0,
      gained: outcome.gained || 0,
      badges: (outcome.badges || []).map(function (b) { return { id: b.id, name: b.name, desc: b.desc, xp: b.xp }; }),
      missed: outcome.passed ? lessons.starsFor(LESSON, Object.assign(objectiveContext(result, validation), { lessonPassed: true }))
        .filter(function (star) { return !star.met; }).map(function (star) { return star.text; }) : [],
      hasNext: nextLessonId() !== null,
      xpBefore: xpBefore,
      xpAfter: state.xp,
      errors: validation.errors.length,
    };
    /*
     * The result, for the pop-up boxes: when the cell has finished filling, or after a
     * few seconds of it, whichever is first, so a long fill never keeps the news back.
     * A newer run cancels an older one's report.
     */
    const reportId = ++reportSeq;
    const announce = function () {
      if (reportId !== reportSeq || report.sent) return;
      report.sent = true;
      document.dispatchEvent(new CustomEvent('splice:result', { detail: report }));
    };
    globalThis.setTimeout(announce, RESULT_AFTER_MS);
    startAnimation(function () {
      /* A beat to look at the lit cell before the box covers it. */
      globalThis.setTimeout(announce, RESULT_HOLD_MS);
      setBaseNote(noteFor(validation, result));
      /* The payoff lands when the cell has finished filling, not before. */
      if (outcome.passed || outcome.gained) {
        const ramp = (scene && scene.reporterKind) || 'green';
        juice('success', el['cutaway-art'] ? el['cutaway-art'].getBoundingClientRect() : null, ramp,
          { passed: !!outcome.passed });
        el['cell-panel'].classList.remove('is-cheering');
        void el['cell-panel'].offsetWidth;
        el['cell-panel'].classList.add('is-cheering');
      }
    });
  }

  /* ============================================================== lab book

   The reference, over the top of the game. It never changes the construct or the
   lesson, so opening it costs the player nothing. Pages unlock with the lessons, and
   a locked page still shows its title and which lesson will open it, so the book is
   also a map of what is still to come.

   Other code reaches it through globalThis.Splice.openLabBook(id), which is how a
   first-time explanation elsewhere in the game can say "read more" and land on the
   right page.
  */

  /* Pages unlocked at the lesson in play that the player has not read yet. */
  function unreadPages() {
    return labbook.PAGES.filter(function (page) {
      return page.unlockedIn <= state.lessonId && !state.seenPages[page.id];
    });
  }

  function updateLabBookPip() {
    const unread = unreadPages().length;
    el['labbook-pip'].hidden = unread === 0;
    el['labbook-open'].title = unread
      ? unread + (unread === 1 ? ' new page' : ' new pages') + ' in the lab book (L)'
      : 'Open the lab book (L)';
  }

  function labBookEntry(page, unlocked) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'labbook-entry';
    const name = labbook.title(page, state.naming);

    if (!unlocked) {
      button.classList.add('is-locked');
      button.disabled = true;
      const title = lessons.LESSON_TITLES[page.unlockedIn];
      button.innerHTML = '';
      button.appendChild(document.createTextNode(name + ' '));
      const lock = document.createElement('span');
      lock.className = 'labbook-lock';
      lock.textContent = '(lesson ' + page.unlockedIn + (title ? ', ' + title : '') + ')';
      button.appendChild(lock);
      return button;
    }

    button.textContent = name;
    if (!state.seenPages[page.id]) button.classList.add('is-new');
    if (state.labbookPage === page.id) {
      button.classList.add('is-open');
      button.setAttribute('aria-current', 'true');
      /* Keep the open page in view, since a See also link can jump across sections. */
      openEntry = button;
    }
    button.addEventListener('click', function () {
      showLabBookPage(page.id);
    });
    return button;
  }

  let openEntry = null;

  function renderLabBookContents() {
    const host = el['labbook-contents'];
    host.innerHTML = '';
    openEntry = null;
    for (const section of labbook.contents(state.lessonId)) {
      const heading = document.createElement('p');
      heading.className = 'labbook-section';
      heading.textContent = section.title;
      host.appendChild(heading);
      for (const entry of section.pages) {
        host.appendChild(labBookEntry(entry.page, entry.unlocked));
      }
    }
    if (openEntry && openEntry.scrollIntoView) {
      openEntry.scrollIntoView({ block: 'nearest' });
    }

    const counts = labbook.counts(state.lessonId);
    el['labbook-count'].textContent =
      counts.unlocked + ' of ' + counts.total + ' pages open. The rest arrive with the lessons.';
  }

  function paragraphs(host, texts) {
    for (const text of texts || []) {
      const p = document.createElement('p');
      p.textContent = text;
      host.appendChild(p);
    }
  }

  /* Render one page, mark it read, and refresh the contents so the flags keep up. */
  function showLabBookPage(id) {
    const page = labbook.getPage(id);
    const host = el['labbook-page'];
    host.innerHTML = '';

    if (!page) {
      const p = document.createElement('p');
      p.className = 'labbook-blocked';
      p.textContent = 'There is no page for that yet.';
      host.appendChild(p);
      return;
    }

    state.labbookPage = page.id;

    const heading = document.createElement('h3');
    heading.textContent = labbook.title(page, state.naming);
    host.appendChild(heading);

    const other = labbook.otherTitle(page, state.naming);
    if (other) {
      const line = document.createElement('p');
      line.className = 'labbook-other';
      line.textContent = state.naming === 'lab' ? 'In plain words: ' + other
                                                : 'In lab words: ' + other;
      host.appendChild(line);
    }

    if (!labbook.isUnlocked(page.id, state.lessonId)) {
      const p = document.createElement('p');
      p.className = 'labbook-blocked';
      const title = lessons.LESSON_TITLES[page.unlockedIn];
      p.textContent = 'This page opens at lesson ' + page.unlockedIn +
        (title ? ', ' + title : '') + '.';
      host.appendChild(p);
      renderLabBookContents();
      return;
    }

    const summary = document.createElement('p');
    summary.className = 'labbook-summary';
    summary.textContent = page.summary;
    host.appendChild(summary);

    paragraphs(host, page.body);

    if (page.inSplice && page.inSplice.length) {
      const h = document.createElement('h4');
      h.textContent = 'In Splice';
      host.appendChild(h);
      paragraphs(host, page.inSplice);
    }

    const related = (page.related || [])
      .map(function (rid) { return labbook.getPage(rid); })
      .filter(function (other) {
        return other && other.id !== page.id && labbook.isUnlocked(other.id, state.lessonId);
      });
    if (related.length) {
      const h = document.createElement('h4');
      h.textContent = 'See also';
      host.appendChild(h);
      const row = document.createElement('div');
      row.className = 'labbook-related';
      for (const other of related) {
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'labbook-link';
        link.textContent = labbook.title(other, state.naming);
        link.addEventListener('click', function () { showLabBookPage(other.id); });
        row.appendChild(link);
      }
      host.appendChild(row);
    }

    if (!state.seenPages[page.id]) {
      state.seenPages[page.id] = true;
      save();
    }
    renderLabBookContents();
    updateLabBookPip();
    host.scrollTop = 0;
  }

  /* What the book should open on: the page asked for, else the last one read. */
  function openLabBook(id) {
    const wanted = labbook.getPage(id);
    const fallback = labbook.getPage(state.labbookPage) ||
      labbook.pagesInOrder().filter(function (page) {
        return labbook.isUnlocked(page.id, state.lessonId);
      })[0];
    const page = wanted || fallback;

    state.labbookOpen = true;
    el.labbook.hidden = false;
    syncMusic();
    el['labbook-open'].setAttribute('aria-expanded', 'true');
    renderLabBookContents();
    if (page) showLabBookPage(page.id);
    el['labbook-page'].focus();
    audio.play('press');
  }

  function closeLabBook() {
    if (!state.labbookOpen) return;
    state.labbookOpen = false;
    el.labbook.hidden = true;
    syncMusic();
    el['labbook-open'].setAttribute('aria-expanded', 'false');
    updateLabBookPip();
    el['labbook-open'].focus();
  }

  /* =============================================================== glossary

   Any lab word in the game's text can be tapped for its meaning. The words and the
   meanings are the lab book's (labbook.markTerms and labbook.define), so a definition
   is written once, on its page. Text is marked as it lands in the places the game
   explains things, watched with one MutationObserver; a container with the class
   no-glossary is left alone. A tap shows the page's one-line summary in a small box,
   with a way into the full page.
  */

  const GLOSSARY_SEL = '#objectives, #messages, #hint-text, #inspector, #lesson-intro, ' +
    '#lesson-goal, #cutaway-note, #briefing-list, #story, .tut-text, .glossary';
  const GLOSSARY_SKIP = 'button, a, input, textarea, select, option, .term, .no-glossary, svg, canvas';
  let glossaryObserver = null;
  let termPop = null;

  /* Mark the glossary words in one container, the first time each appears. */
  function glossify(root) {
    if (!root || !root.isConnected || root.closest('.no-glossary')) return;
    const seen = new Set();
    root.querySelectorAll('.term').forEach(function (t) { seen.add(t.dataset.term); });
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (parent && parent.closest(GLOSSARY_SKIP)) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const pieces = labbook.markTerms(node.nodeValue, seen);
      if (!pieces.some(function (p) { return p.id; })) continue;
      const frag = document.createDocumentFragment();
      for (const piece of pieces) {
        if (!piece.id) {
          frag.appendChild(document.createTextNode(piece.text));
          continue;
        }
        const term = document.createElement('span');
        term.className = 'term';
        term.dataset.term = piece.id;
        term.setAttribute('role', 'button');
        term.setAttribute('tabindex', '0');
        term.textContent = piece.text;
        frag.appendChild(term);
      }
      node.parentNode.replaceChild(frag, node);
    }
  }

  /* Mark every container in a batch of changes, without the observer seeing its own. */
  function glossifyAll(roots) {
    if (glossaryObserver) glossaryObserver.disconnect();
    for (const root of roots) glossify(root);
    if (glossaryObserver) {
      glossaryObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }

  function hideTerm() {
    if (termPop) termPop.hidden = true;
  }

  function showTerm(node) {
    const meaning = labbook.define(node.dataset.term, state.naming);
    if (!meaning) return;
    if (!termPop) {
      termPop = document.createElement('div');
      termPop.className = 'term-pop';
      termPop.setAttribute('role', 'dialog');
      termPop.setAttribute('aria-label', 'Meaning');
      document.body.appendChild(termPop);
    }
    termPop.textContent = '';
    const title = document.createElement('strong');
    title.className = 'term-pop-title';
    title.textContent = meaning.title;
    const line = document.createElement('p');
    line.className = 'term-pop-line';
    line.textContent = meaning.summary;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'btn btn-quiet term-pop-more';
    more.textContent = 'Open in the lab book';
    more.addEventListener('click', function () {
      hideTerm();
      openLabBook(meaning.id);
    });
    termPop.appendChild(title);
    termPop.appendChild(line);
    termPop.appendChild(more);
    termPop.hidden = false;
    /* Under the word, kept on screen. */
    const r = node.getBoundingClientRect();
    const w = Math.min(320, globalThis.innerWidth - 16);
    termPop.style.width = w + 'px';
    termPop.style.left = Math.max(8, Math.min(globalThis.innerWidth - w - 8, r.left)) + 'px';
    const below = r.bottom + 6;
    const h = termPop.offsetHeight;
    termPop.style.top = (below + h > globalThis.innerHeight ? Math.max(8, r.top - h - 6) : below) + 'px';
    more.focus({ preventScroll: true });
  }

  function wireGlossary() {
    if (typeof globalThis.MutationObserver !== 'function') return;
    glossaryObserver = new globalThis.MutationObserver(function (mutations) {
      const roots = new Set();
      for (const m of mutations) {
        const at = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        const root = at && at.closest(GLOSSARY_SEL);
        if (root) roots.add(root);
        /* A container added whole, such as a new coach bubble, carries its own text. */
        for (const added of m.addedNodes || []) {
          if (added.nodeType !== 1) continue;
          if (added.matches(GLOSSARY_SEL)) roots.add(added);
          added.querySelectorAll(GLOSSARY_SEL).forEach(function (n) { roots.add(n); });
        }
      }
      if (roots.size) glossifyAll(roots);
    });
    glossifyAll(document.querySelectorAll(GLOSSARY_SEL));
    document.addEventListener('click', function (event) {
      const term = event.target.closest && event.target.closest('.term');
      if (term) {
        event.stopPropagation();
        showTerm(term);
        return;
      }
      if (termPop && !termPop.hidden && !termPop.contains(event.target)) hideTerm();
    }, true);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && termPop && !termPop.hidden) {
        hideTerm();
        return;
      }
      const term = event.target.closest && event.target.closest('.term');
      if (term && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        showTerm(term);
      }
    });
  }

  function wireLabBook() {
    el['labbook-open'].addEventListener('click', function () {
      if (state.labbookOpen) closeLabBook();
      else openLabBook(null);
    });
    el['labbook-close'].addEventListener('click', closeLabBook);
    el['labbook-veil'].addEventListener('click', closeLabBook);

    /*
     * Escape closes it, and L opens it from anywhere that is not a text field or a
     * slider, so a player can look something up without reaching for the mouse.
     */
    globalThis.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && state.labbookOpen) {
        event.preventDefault();
        closeLabBook();
        return;
      }
      if (event.key !== 'l' && event.key !== 'L') return;
      if (profileOpen()) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      /* Single-key shortcuts can be turned off in the settings. */
      const prefs = globalThis.Splice.settings;
      if (prefs && (!prefs.get().shortcuts || prefs.isOpen())) return;
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      event.preventDefault();
      if (state.labbookOpen) closeLabBook();
      else openLabBook(null);
    });

    /* The hook other parts of the game link through. */
    globalThis.Splice.openLabBook = openLabBook;
  }

  /* ================================================================== juice

   Small, loud moments: a part snapping in, one coming out, a circuit that works.
   Each also announces itself as a 'splice:fx' event on the document, with the kind
   in event.detail, so the sound side can hook any of them without touching this.
  */

  const RAMP_FOR_TYPE = { promoter: 'warm', rbs: 'cyan', cds: 'green', terminator: 'red' };

  function juice(kind, rect, ramp, extra) {
    const pixel = globalThis.Splice.pixel;
    const fx = pixel && pixel.fx;
    if (fx && rect) {
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (kind === 'snap') fx.burst(cx, cy + rect.height * 0.15, { ramp: ramp, count: 22, speed: 1.5, up: 0.6 });
      if (kind === 'remove') fx.burst(cx, cy, { ramp: 'stone', count: 14, speed: 1.1, gravity: 0.08 });
      if (kind === 'success') {
        fx.burst(cx, cy, { ramp: ramp, count: 90, speed: 2.6, up: 1, life: 1300, big: 0.4 });
        fx.burst(cx, cy, { ramp: 'warm', count: 40, speed: 1.8, up: 1.4, life: 1100 });
      }
      if (kind === 'error') fx.burst(cx, cy, { ramp: 'red', count: 12, speed: 1, gravity: 0.1 });
    }
    if (pixel) {
      if (kind === 'success') pixel.shake(el.app, 3);
      if (kind === 'error') pixel.shake(el.app, 1);
    }
    document.dispatchEvent(new CustomEvent('splice:fx', { detail: Object.assign({ kind: kind }, extra || {}) }));
  }

  function snapFx(index, part) {
    const block = el.strip.querySelectorAll('.block')[index];
    if (!block || !part) return;
    block.classList.remove('is-new');
    void block.offsetWidth;
    block.classList.add('is-new');
    juice('snap', block.getBoundingClientRect(), RAMP_FOR_TYPE[part.type], { type: part.type });
  }

  /* ================================================================== title */

  let titleUp = false;

  /* The title card's own music toggle, so the theme can be heard before the game. */
  function updateTitleMusic() {
    const button = document.getElementById('title-music');
    if (!button) return;
    const on = audio.isMusicOn();
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.textContent = on ? '\u266b Music on' : '\u266b Music off';
  }

  /* The title sign is drawn from the room's own sprite sheet, at whole pixels. */
  function drawTitleSign() {
    const canvas = document.getElementById('title-sign');
    const art = globalThis.Splice.worldArt;
    if (!canvas || !art || !art.atlas.sign) return;
    const a = art.atlas.sign, k = art.scale || 1;
    const img = new Image();
    img.onload = function () {
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, a[0] * k, a[1] * k, a[2] * k, a[3] * k, 0, 0, a[2] * k, a[3] * k);
    };
    img.src = art.sheets.props;
  }

  function showTitle() {
    const title = document.getElementById('title');
    if (!title) return;
    titleUp = true;
    syncMusic();
    const titleMusic = document.getElementById('title-music');
    if (titleMusic) {
      updateTitleMusic();
      titleMusic.addEventListener('click', function () {
        audio.toggleMusic();
        updateTitleMusic();
        updateMusic();
      });
    }
    /* The room itself is the backdrop (js/world-view.js drifts its camera while the title is up). */
    title.classList.add('over-room');
    drawTitleSign();
    /* A returning player gets Continue rather than Start. */
    const start = document.getElementById('title-start');
    if (state.xp > 0 || state.lessonId !== FIRST_LESSON.id) start.textContent = 'Continue';
    el.app.setAttribute('aria-hidden', 'true');
    el.app.inert = true;
    start.focus();

    const close = function () {
      if (title.classList.contains('is-leaving')) return;
      title.classList.add('is-leaving');
      titleUp = false;
      syncMusic();
      el.app.removeAttribute('aria-hidden');
      el.app.inert = false;
      audio.play('press');
      document.removeEventListener('keydown', onKey);
      const finish = function () {
        title.hidden = true;
        el.run.focus();
      };
      if (reducedMotion()) finish();
      else globalThis.setTimeout(finish, 420);
      document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'start' } }));
    };
    const onKey = function (event) {
      if (event.target && event.target.id === 'title-music' && event.key !== 'Escape') return;
      /* The profile can be opened from the title card; keys there are its own. */
      if (profileOpen() || (event.target && event.target.closest && event.target.closest('.title-switch'))) return;
      if (document.querySelector('.creator[open]')) return;
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
        event.preventDefault();
        go();
      }
    };
    /* A player who has never made their scientist makes one first, then walks in. */
    const go = function () {
      const creator = globalThis.Splice.creator;
      const view = globalThis.Splice.worldView;
      if (creator && creator.needed() && !document.querySelector('.creator[open]')) {
        creator.open({ first: true, then: function () { close(); if (view && view.arrive) view.arrive(); } });
        return;
      }
      close();
    };
    start.addEventListener('click', go);
    title.addEventListener('click', function (event) {
      if (event.target === title) go();
    });
    document.addEventListener('keydown', onKey);
  }

  /* =================================================================== wire */

  /*
   * The creature panel counts things this file cannot see: how many kinds have been
   * grown, and how much of the dish is alight. They arrive as events, and go straight
   * into the achievement notes.
   */
  function wireAchievements() {
    /* A new name belongs on the nameplate straight away. */
    document.addEventListener('splice:profile', renderProgress);
    document.addEventListener('splice:creature', function (event) {
      const detail = event.detail || {};
      if (typeof detail.found === 'number') noteFact('creatures-found', detail.found);
    });
    document.addEventListener('splice:dish', function (event) {
      const detail = event.detail || {};
      if (typeof detail.lit === 'number') noteFact('cells-lit', detail.lit);
    });
  }

  function wire() {
    el['to-map'].addEventListener('click', function () {
      audio.play('press');
      toMap();
    });
    el['to-shelf'].addEventListener('click', function () {
      audio.play('press');
      if (state.screen !== 'shelf') state.cameFrom = state.screen;
      showScreen('shelf');
    });
    el['shelf-back'].addEventListener('click', function () {
      audio.play('press');
      showScreen(state.cameFrom === 'build' ? 'build' : 'map');
    });
    el.keep.addEventListener('click', function () {
      const entry = keepConstruct({ name: el['keep-name'].value });
      if (!entry) return;
      el['keep-name'].value = '';
      audio.play('success');
      say('Kept as "' + entry.name + '". It is on the shelf.');
    });
    el['enter-sandbox'].addEventListener('click', function () {
      audio.play('press');
      enterSandbox();
    });
    el.run.addEventListener('click', run);
    wireReplay();
    el.undo.addEventListener('click', undo);
    el.redo.addEventListener('click', redo);
    el['copy-stretch'].addEventListener('click', function () {
      const n = copySelection();
      if (n) showPartNote(n === 1 ? 'One block copied.' : n + ' blocks copied.');
    });
    el['paste-stretch'].addEventListener('click', pasteClipboard);
    el['duplicate-stretch'].addEventListener('click', duplicateSelection);
    el['delete-stretch'].addEventListener('click', deleteSelection);
    el['make-cassette'].addEventListener('click', function () {
      const entry = makeCassette(el['cassette-name'].value);
      if (!entry) return;
      el['cassette-name'].value = '';
      showPartNote('Saved as the cassette "' + entry.name + '". It is under the parts.');
    });
    el['cassette-name'].addEventListener('keydown', function (event) {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      el['make-cassette'].click();
    });
    wireStripKeys();
    wireDrag();
    el.clear.addEventListener('click', function () {
      if (!state.construct.length) return;
      state.selected = null;
      state.selection = null;
      state.insertAt = null;
      audio.play('remove');
      setConstruct([]);
    });
    el.fix.addEventListener('click', function () {
      const fixed = engine.suggestFix(state.construct);
      if (!fixed) return;
      audio.play('place');
      setConstruct(fixed);
    });

    el['naming-plain'].addEventListener('click', function () {
      state.naming = 'plain';
      save();
      audio.play('press');
      render();
    });
    el['naming-lab'].addEventListener('click', function () {
      state.naming = 'lab';
      save();
      audio.play('press');
      render();
    });

    el.mute.addEventListener('click', function () {
      const muted = audio.toggle();
      updateMute();
      if (!muted) audio.play('press');
    });

    el.advance.addEventListener('click', advance);
    wireLabBook();
    wireGlossary();

    el.music.addEventListener('click', function () {
      audio.toggleMusic();
      updateMusic();
    });

    if (el.copies) {
      el.copies.addEventListener('input', function () {
        state.copies = Number(el.copies.value);
        state.lastRun = null;
        renderCopies();
      });
    }

    if (el.crowd) {
      el.crowd.addEventListener('input', function () {
        state.crowd = Number(el.crowd.value);
        state.lastRun = null;
        renderCrowd();
      });
    }

    el['music-volume'].addEventListener('input', function () {
      audio.setMusicVolume(Number(el['music-volume'].value) / 100);
    });
    el['effects-volume'].addEventListener('input', function () {
      audio.setEffectsVolume(Number(el['effects-volume'].value) / 100);
    });
    /* A tick at the new level, so the effects slider can be judged by ear. */
    el['effects-volume'].addEventListener('change', function () {
      audio.play('press');
    });
  }

  function updateMute() {
    const muted = audio.isMuted();
    el.mute.setAttribute('aria-pressed', muted ? 'false' : 'true');
    el.mute.textContent = muted ? '♪ Sound off' : '♪ Sound on';
    el.mute.title = muted ? 'Turn sound on' : 'Turn sound off';
  }

  /*
   * Point the music at wherever the player is. The music grows level by level, so a
   * level's number is what it is given as its chapter; the sandbox, open to everything,
   * gets the fullest music.
   */
  let chaosOn = false; /* told by the challenges screen, through Splice.app.setChaos */

  function syncMusic() {
    if (titleUp) audio.setScene('title');
    else if (state.labbookOpen) audio.setScene('study');
    else if (state.screen === 'map' || state.screen === 'shelf') audio.setScene('map');
    else if (lessons.isBoss(LESSON) || (chaosOn && !inSandbox())) {
      /* A boss, or chaos switched on, is a fight: the battle music. */
      audio.setScene('battle', { chapter: LESSON.chapter || LESSON.id || lessons.LESSONS.length });
    } else audio.setScene('level', { chapter: LESSON.id || lessons.LESSONS.length });
  }

  function cueOr(name) {
    if (!audio.cue(name)) audio.play('success');
  }

  function updateVolume() {
    const v = audio.getVolume();
    el['music-volume'].value = String(Math.round(v.music * 100));
    el['effects-volume'].value = String(Math.round(v.effects * 100));
  }

  function updateMusic() {
    const on = audio.isMusicOn();
    el.music.setAttribute('aria-pressed', on ? 'true' : 'false');
    el.music.textContent = on ? '♫ Music on' : '♫ Music off';
    el.music.title = on ? 'Turn the background music off' : 'Turn the background music on';
  }

  /*
   * A browser will not start audio before a gesture, so music saved as on from a past
   * visit cannot play at load. Arm a one-time listener that starts it at the first
   * click or key, then updates the button to match.
   */
  function armMusicResume() {
    if (!audio.isMusicOn()) return;
    const go = function () {
      if (!audio.isMusicOn()) return; /* turned off since, on the title card */
      audio.startMusic();
      updateMusic();
      updateTitleMusic();
    };
    globalThis.addEventListener('pointerdown', go, { once: true });
    globalThis.addEventListener('keydown', go, { once: true });
  }

  /* The switch each of HOST's notes is about, in the same order. */
  const CHASSIS_SWITCHES = ['pLac', 'pBAD', 'pTet', 'pLam', 'pPhlF', 'pLux'];

  function renderChassis() {
    const lab = state.naming === 'lab';
    const name = lab ? HOST.name : HOST.plainName;
    /*
     * Each note is about one switch. Only the switches already in the drawer get a
     * note: on level one, a line about the IPTG switch's blocker was the first thing
     * a new player read, about a part they could not have and had never heard of.
     */
    const keep = function (note, i) { return UNLOCKED.has(CHASSIS_SWITCHES[i]); };
    const notes = (lab ? HOST.notes : HOST.plainNotes).filter(keep);
    const other = (lab ? HOST.plainNotes : HOST.notes).filter(keep);
    const empty = 'Healthy, and doing nothing special until you give it a circuit.';
    el.chassis.textContent = name + '. ' + (notes.length ? notes.join(' ') : empty);
    /* The other wording on hover, so a reader can always reach the precise version. */
    el.chassis.title = (lab ? HOST.plainName : HOST.name) + '. ' + (other.length ? other.join(' ') : empty);
  }

  /* The mission panel's heading, goal, and intro for the lesson in play. */
  function renderLessonHeader() {
    el['mission-h'].textContent = LESSON.title;
    el['lesson-goal'].textContent = LESSON.goal;
    el['lesson-intro'].textContent = LESSON.intro;
    el.story.textContent = inSandbox()
      ? story.SANDBOX_STORY
      : inCustom() ? '' : (story.storyFor(LESSON.id) || '');
    renderBriefings();
  }

  /*
   * The ideas this level is the first to lean on, one line each. They are shown on the
   * level that introduces them and not again, which is what makes them worth reading.
   * The long version lives in the lab book, so Read more appears whenever the lab book
   * is loaded and nothing breaks when it is not.
   */
  function renderBriefings() {
    const host = el['briefing-list'];
    host.textContent = '';
    const items = inSandbox() || inCustom() ? [] : story.briefingsFor(LESSON.id);
    el.briefings.hidden = items.length === 0;
    /*
     * Tell the page what is new on this level, so the lab can pop it up in a box: the
     * ideas above, and any part this level has just put in the drawer.
     */
    const fresh = inSandbox() || inCustom() || LESSON.id <= 1 ? [] : PARTS.filter(function (p) {
      return p.shown && p.unlockedIn === LESSON.id;
    }).map(function (p) { return { id: p.id, name: nameOf(p), desc: p.desc, type: p.type }; });
    document.dispatchEvent(new CustomEvent('splice:briefings', {
      detail: { level: LESSON.id, title: LESSON.title, goal: LESSON.goal, items: items.slice(), parts: fresh },
    }));
    if (!items.length) return;

    for (const item of items) {
      const li = document.createElement('li');
      li.className = 'briefing';

      const title = document.createElement('span');
      title.className = 'briefing-title';
      title.textContent = item.title;
      const line = document.createElement('span');
      line.className = 'briefing-line';
      line.textContent = item.line;

      li.appendChild(title);
      li.appendChild(line);

      if (typeof globalThis.Splice.openLabBook === 'function') {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'btn btn-quiet btn-small';
        more.textContent = 'Read more';
        more.setAttribute('aria-label', 'Read more about ' + item.title + ' in the lab book');
        more.addEventListener('click', function () {
          audio.play('press');
          globalThis.Splice.openLabBook(item.lab);
        });
        li.appendChild(more);
      }

      host.appendChild(li);
    }
  }

  /* =================================================================== map

   The map is the front door: every level, the stars it is holding, and the way into
   the sandbox. It is drawn from the same lesson data the bench uses, so a level added
   to js/lessons.js appears here with no further work.
  */

  function showScreen(name) {
    state.screen = name;
    el.map.hidden = name !== 'map';
    el.columns.hidden = name !== 'build';
    el.shelf.hidden = name !== 'shelf';
    el['to-map'].hidden = name === 'map' || name === 'shelf';
    el['to-shelf'].hidden = name === 'shelf';
    if (name === 'map') renderMap();
    if (name === 'shelf') renderShelf();
    el['to-map'].hidden = name === 'map';
    if (name === 'map') renderMap();
    save();
    syncMusic();
  }

  /* Leave whatever is on the bench and go back to the map, keeping both constructs. */
  function toMap() {
    stopAnimation();
    if (inSandbox()) state.sandboxConstruct = state.construct.slice();
    showScreen('map');
  }

  /*
   * Open a level on the bench. A level is entered from its own seed with a clean slate,
   * exactly as Next level does, so an attempt always starts from the same place.
   */
  function enterLevel(id) {
    if (!levelOpen(id)) return;
    if (inSandbox()) state.sandboxConstruct = state.construct.slice();
    applyLesson(id);
    state.construct = LESSON.seed.slice();
    state.campaignConstruct = null;
    state.selected = null;
    state.insertAt = null;
    resetHistory();
    state.failedRuns = 0;
    state.runs = [];
    for (const chem of Object.keys(state.chemicals)) state.chemicals[chem] = 0;
    state.crowd = 1;
    state.copies = 1;
    state.environment = Object.assign({}, DEFAULT_ENVIRONMENT);
    state.lastRun = null;
    state.lastValidation = null;
    renderLessonHeader();
    showScreen('build');
    render();
  }

  function enterSandbox() {
    if (!sandboxOpen()) return;
    if (!inSandbox() && !inCustom()) state.campaignConstruct = state.construct.slice();
    applyLesson(lessons.SANDBOX.id);
    state.construct = state.sandboxConstruct.slice();
    state.selected = null;
    state.insertAt = null;
    resetHistory();
    state.runs = [];
    state.lastRun = null;
    state.lastValidation = null;
    renderLessonHeader();
    showScreen('build');
    render();
  }

  /* A row of three stars, filled to the count held. */
  function starRow(count) {
    const wrap = document.createElement('span');
    wrap.className = 'node-stars';
    for (let i = 0; i < lessons.STARS_PER_LESSON; i++) {
      const star = document.createElement('span');
      star.className = i < count ? 'node-star is-earned' : 'node-star';
      star.setAttribute('aria-hidden', 'true');
      star.textContent = i < count ? '★' : '☆';
      wrap.appendChild(star);
    }
    wrap.setAttribute('aria-label', count + ' of ' + lessons.STARS_PER_LESSON + ' stars');
    return wrap;
  }

  /* The rank panel on the map: where you are, and what the next promotion hands over. */
  function renderRankPanel() {
    const rank = ranks.rankFor(state.xp);
    el['rank-name'].textContent = rank.name;
    el['rank-blurb'].textContent = rank.blurb;
    el['rank-next'].textContent = rank.next
      ? rank.toNext + ' XP to ' + rank.next.name + '.'
      : 'Nothing left to be promoted to.';

    const host = el['rank-cosmetics'];
    host.textContent = '';
    for (const rankStep of ranks.RANKS) {
      for (const item of rankStep.unlocks) {
        const held = state.xp >= rankStep.at;
        const li = document.createElement('li');
        li.className = held ? 'cosmetic is-held' : 'cosmetic';
        const mark = document.createElement('span');
        mark.className = 'cosmetic-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = item.kind === 'hat' ? '\u25D4' : item.kind === 'room' ? '\u25EB' : '\u25A3';
        const body = document.createElement('span');
        const name = document.createElement('span');
        name.className = 'cosmetic-name';
        name.textContent = item.name + (held ? '' : ', at ' + rankStep.name);
        const desc = document.createElement('span');
        desc.className = 'cosmetic-desc';
        desc.textContent = item.desc;
        body.appendChild(name);
        body.appendChild(desc);
        li.appendChild(mark);
        li.appendChild(body);
        li.setAttribute(
          'aria-label',
          item.name + ', ' + (held ? 'unlocked' : 'unlocks at ' + rankStep.name) + '. ' + item.desc
        );
        host.appendChild(li);
      }
    }
  }

  /* A chapter's finale, on the map. */
  function bossNode(chapter, boss) {
    const isOpen = bossOpen(chapter);
    const held = state.stars[boss.id] || 0;
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'node node-boss';
    if (!isOpen) node.classList.add('is-locked');
    if (held >= lessons.STARS_PER_LESSON) node.classList.add('is-full');
    if (boss.id === state.lessonId && state.screen === 'build' && !inCustom()) {
      node.classList.add('is-here');
    }
    node.disabled = !isOpen;

    const number = document.createElement('span');
    number.className = 'node-number';
    number.textContent = 'Finale';
    const title = document.createElement('span');
    title.className = 'node-title';
    title.textContent = boss.title;
    const goal = document.createElement('span');
    goal.className = 'node-goal';
    goal.textContent = isOpen
      ? boss.goal + ' Three stages, and chaos on.'
      : 'Pass every level in this chapter to open the finale.';

    node.appendChild(number);
    node.appendChild(title);
    node.appendChild(goal);
    node.appendChild(starRow(held));
    node.setAttribute(
      'aria-label',
      'Chapter ' + chapter.id + ' finale, ' + boss.title + ', ' + held + ' of ' +
        lessons.STARS_PER_LESSON + ' stars' + (isOpen ? '' : ', locked')
    );
    node.addEventListener('click', function () {
      audio.play('press');
      enterLevel(boss.id);
    });
    return node;
  }

  /* The chapter the map is showing; null picks the chapter of the level in play. */
  let mapChapter = null;

  function renderMap() {
    renderRankPanel();
    const total = lessons.totalStars(state.stars);
    /* The first-week opening only while it is still true; after that the stars say it. */
    el['opening'].textContent = story.OPENING.lines.join(' ');
    el['opening'].hidden = total > 0;
    const most = lessons.LESSONS.length * lessons.STARS_PER_LESSON;
    el['map-total'].textContent = total + ' of ' + most + ' stars.';

    const host = el.chapters;
    host.textContent = '';

    /*
     * One chapter at a time. Every chapter's card at once was a wall: five boards of
     * levels, most of them locked. Now a row of tabs names the chapters, and the board
     * below shows the one picked: by default the chapter of the level in play.
     */
    const shownChapters = lessons.CHAPTERS.filter(chapterShown);
    const here = shownChapters.find(function (c) {
      return c.levels.indexOf(state.lessonId) >= 0 || c.boss === state.lessonId;
    }) || shownChapters[0];
    if (!shownChapters.some(function (c) { return c.id === mapChapter; })) mapChapter = here ? here.id : null;
    const tabs = document.createElement('div');
    tabs.className = 'chapter-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Chapters');
    for (const chapter of lessons.CHAPTERS) {
      /* A hidden chapter keeps its place, so the numbers run on without a gap. */
      if (!chapterShown(chapter)) {
        const shut = document.createElement('button');
        shut.type = 'button';
        shut.className = 'chapter-tab is-locked is-hidden-chapter';
        shut.disabled = true;
        shut.textContent = 'Chapter ' + chapter.id + ' \u00b7 ?';
        shut.title = 'Not on any list. Not yet.';
        tabs.appendChild(shut);
        continue;
      }
      const open = lessons.chapterOpen(chapter, state.stars);
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'chapter-tab' + (open ? '' : ' is-locked') + (chapter.id === mapChapter ? ' is-on' : '');
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', chapter.id === mapChapter ? 'true' : 'false');
      const ids = chapter.levels.concat(chapter.boss ? [chapter.boss] : []);
      const got = ids.reduce(function (n, id) { return n + (state.stars[id] || 0); }, 0);
      tab.textContent = 'Chapter ' + chapter.id + (open ? ' \u00b7 ' + got + '/' + ids.length * lessons.STARS_PER_LESSON + ' \u2605' : ' \u00b7 locked');
      tab.title = chapter.title;
      tab.addEventListener('click', function () {
        mapChapter = chapter.id;
        audio.play('press');
        renderMap();
        const again = host.querySelector('.chapter-tab.is-on');
        if (again) again.focus();
      });
      tabs.appendChild(tab);
    }
    host.appendChild(tabs);

    for (const chapter of shownChapters) {
      if (chapter.id !== mapChapter) continue;
      const open = lessons.chapterOpen(chapter, state.stars);
      const section = document.createElement('section');
      section.className = open ? 'panel chapter' : 'panel chapter is-locked';

      const head = document.createElement('h3');
      head.textContent = 'Chapter ' + chapter.id + '. ' + chapter.title;
      const tale = document.createElement('p');
      tale.className = 'chapter-story';
      tale.textContent = story.chapterStory(chapter.id) || '';
      const blurb = document.createElement('p');
      blurb.className = 'chapter-blurb';
      blurb.textContent = open
        ? chapter.blurb
        : 'Locked. ' + chapter.starsNeeded + ' stars opens this chapter, and you have ' +
          lessons.totalStars(state.stars) + '.';
      section.appendChild(head);
      if (open && tale.textContent) section.appendChild(tale);
      section.appendChild(blurb);

      const list = document.createElement('div');
      list.className = 'nodes';

      for (const id of chapter.levels) {
        const lesson = lessons.lessonById(id);
        if (!lesson) continue;
        const isOpen = levelOpen(id);
        const held = state.stars[id] || 0;

        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'node';
        if (!isOpen) node.classList.add('is-locked');
        if (held >= lessons.STARS_PER_LESSON) node.classList.add('is-full');
        if (id === state.lessonId && state.screen === 'build' && !inCustom()) node.classList.add('is-here');
        node.disabled = !isOpen;

        const number = document.createElement('span');
        number.className = 'node-number';
        number.textContent = String(id);
        const title = document.createElement('span');
        title.className = 'node-title';
        title.textContent = lesson.title;
        const goal = document.createElement('span');
        goal.className = 'node-goal';
        goal.textContent = isOpen
          ? lesson.goal
          : open
            ? 'Pass the level before it to open this.'
            : 'Chapter ' + chapter.id + ' opens at ' + chapter.starsNeeded + ' stars.';

        node.appendChild(number);
        node.appendChild(title);
        node.appendChild(goal);
        node.appendChild(starRow(held));
        node.setAttribute(
          'aria-label',
          'Level ' + id + ', ' + lesson.title + ', ' + held + ' of ' +
            lessons.STARS_PER_LESSON + ' stars' + (isOpen ? '' : ', locked')
        );
        node.addEventListener('click', function () {
          audio.play('press');
          enterLevel(id);
        });
        list.appendChild(node);
      }

      /* The boss sits under its chapter's levels, wider, and opens last. */
      const boss = lessons.bossOf(chapter.id);
      if (boss) list.appendChild(bossNode(chapter, boss));

      section.appendChild(list);
      host.appendChild(section);
    }

    const open = sandboxOpen();
    el['sandbox-state'].textContent = open
      ? story.SANDBOX_STORY + ' Every part, every chemical, and your construct is kept here.'
      : 'Opens once every level in chapter one is passed.';
    el['enter-sandbox'].disabled = !open;
  }

  /*
   * What the mission column shows depends on the mode. A level shows its objectives,
   * its stars and its hints; the sandbox has none of those, so they step aside rather
   * than sit there empty.
   */
  function renderMode() {
    const sandbox = inSandbox();
    el.objectives.hidden = sandbox;
    el['objectives-h'].hidden = sandbox;
    el['panel-stars'].hidden = sandbox || inCustom();
    el.eyebrow.textContent = sandbox ? 'Free build' : LESSON.eyebrow || 'Level ' + LESSON.id;
    /* The sandbox opens its fine control, because dialling a dose is the point of it. */
    if (sandbox) el.fine.open = true;
  }

  /* ================================================================= shelf

   Kept constructs. The shelf is stored under its own key, so it survives changes to
   the progress payload, and a shelf that cannot be read is simply empty rather than
   fatal.
  */

  function loadShelf() {
    let raw = null;
    try {
      raw = globalThis.localStorage.getItem(shelf.STORAGE_KEY);
    } catch (e) {
      return;
    }
    state.shelf = shelf.parse(raw);
  }

  function saveShelf() {
    try {
      globalThis.localStorage.setItem(shelf.STORAGE_KEY, shelf.serialise(state.shelf));
    } catch (e) {
      /* Nothing to do: the shelf simply will not survive a reload. */
    }
  }

  /* The name offered when the player keeps something without typing one. */
  function defaultName() {
    if (inSandbox()) return 'Sandbox build';
    return LESSON.title;
  }

  /* Keep what is on the bench. A construct with nothing in it is not worth keeping. */
  function keepConstruct(options) {
    const opts = options || {};
    if (!state.construct.length) {
      say('There is nothing on the bench to keep.');
      return null;
    }
    const validation = state.lastValidation ||
      engine.validate(state.construct, { naming: state.naming });
    const entry = shelf.createEntry({
      name: opts.name || defaultName(),
      construct: state.construct,
      chemicals: state.chemicals,
      source: inSandbox() || inCustom() ? 0 : LESSON.id,
      sourceTitle: inSandbox() ? '' : LESSON.title,
      stars: inSandbox() || inCustom() ? 0 : (state.stars[LESSON.id] || 0),
      burden: validation.burden,
      levels: madeLevels(state.lastRun),
      worked: opts.worked === true,
    });
    state.shelf = shelf.addEntry(state.shelf, entry, shelf.LIMIT + roomPerks().keepSlots);
    saveShelf();
    /* A kept construct is one of the things the achievements count. */
    state.stats = achievements.recordKeep(state.stats);
    const earned = achievementsEarned(
      objectiveContext(state.lastRun, state.lastValidation),
      { passed: lessonPassed(LESSON.id), stars: state.stars[LESSON.id] || 0 },
      inSandbox()
    );
    if (earned.length) {
      payFor(earned);
      renderProgress();
    }
    save();
    renderAchievements();
    return entry;
  }

  /*
   * What a run made that a player would look at again: the glowing, swimming, smelling
   * proteins, not the blockers working behind them.
   */
  function madeLevels(run) {
    const out = {};
    if (!run || !run.final) return out;
    for (const name of Object.keys(run.final)) {
      const part = PARTS.find(function (p) { return p.type === 'cds' && p.protein === name; });
      if (part && (part.reporter || part.effect)) out[name] = run.final[name];
    }
    return out;
  }

  function say(text) {
    el['keep-said'].textContent = text;
    globalThis.setTimeout(function () {
      if (el['keep-said'].textContent === text) el['keep-said'].textContent = '';
    }, 4000);
  }

  /*
   * A three star answer is kept without being asked for, once per answer, because the
   * construct that earned it is exactly the one a player comes back for and the game
   * would otherwise throw it away when the level is reopened.
   */
  function keepIfBest(outcome) {
    if (inSandbox() || inCustom() || !outcome.passed) return;
    if (shelf.holds(state.shelf, state.construct, LESSON.id)) return;
    const three = outcome.stars >= lessons.STARS_PER_LESSON;
    keepConstruct({ name: LESSON.title + (three ? ', three stars' : ', worked'), worked: true });
    renderNotebook();
  }

  /*
   * The notebook on the bench: what was kept from this level, the ones that worked
   * first, each one a press away from being back on the bench. It reads the shelf, so
   * there is one store, and stays hidden when there is nothing in it.
   */
  function renderNotebook() {
    if (!el.notebook) return;
    const source = inSandbox() || inCustom() ? 0 : LESSON.id;
    const entries = shelf.forSource(state.shelf, source);
    el.notebook.hidden = entries.length === 0;
    el['notebook-count'].textContent = String(entries.length);
    const host = el['notebook-list'];
    host.textContent = '';
    for (const entry of entries) {
      const li = document.createElement('li');
      li.className = 'notebook-item' + (entry.worked ? ' is-worked' : '');
      const name = document.createElement('span');
      name.className = 'kept-name';
      name.textContent = (entry.worked ? '✓ ' : '') + entry.name;
      const sum = document.createElement('span');
      sum.className = 'kept-from';
      sum.textContent = shelf.when(entry) + ' · ' + shelf.summarise(entry);
      const put = document.createElement('button');
      put.type = 'button';
      put.className = 'btn btn-small';
      put.textContent = 'Put on the bench';
      const missing = entry.construct.filter(function (id) { return !UNLOCKED.has(id); });
      put.disabled = missing.length > 0;
      put.title = missing.length ? 'Needs parts this bench does not have' : 'Replace what is on the bench with this';
      put.addEventListener('click', function () {
        audio.play('press');
        putOnBench(entry.id);
      });
      li.appendChild(name);
      li.appendChild(sum);
      li.appendChild(put);
      host.appendChild(li);
    }
  }

  /* Back onto the bench as it was kept, chemicals too; Undo takes it off again. */
  function putOnBench(id) {
    const entry = shelf.findEntry(state.shelf, id);
    if (!entry || entry.construct.some(function (p) { return !UNLOCKED.has(p); })) return;
    setConstruct(entry.construct.slice());
    for (const chem of Object.keys(state.chemicals)) {
      state.chemicals[chem] = CHEMS.has(chem) ? (entry.chemicals[chem] || 0) : 0;
    }
    state.selected = null;
    state.selection = null;
    state.lastRun = null;
    save();
    render();
    say('"' + entry.name + '" is back on the bench. Run it to see it again.');
  }

  /* Copy a kept construct into the sandbox and open it there. */
  function openKept(id) {
    const entry = shelf.findEntry(state.shelf, id);
    if (!entry || !sandboxOpen()) return;
    enterSandbox();
    state.construct = entry.construct.slice();
    state.sandboxConstruct = state.construct.slice();
    for (const chem of Object.keys(state.chemicals)) {
      state.chemicals[chem] = entry.chemicals[chem] || 0;
    }
    state.selected = null;
    state.insertAt = null;
    resetHistory();
    state.lastRun = null;
    save();
    render();
  }

  function renderShelf() {
    const host = el.kept;
    host.textContent = '';
    el['shelf-note'].textContent = sandboxOpen()
      ? 'Everything you have kept. Open one in the sandbox to carry on with it.'
      : 'Everything you have kept. The sandbox opens at the end of chapter one, and ' +
        'these can be opened there.';
    el['shelf-empty'].hidden = state.shelf.length > 0;

    for (const group of shelf.notebook(state.shelf)) {
      const head = document.createElement('li');
      head.className = 'kept-group';
      head.textContent = group.title;
      host.appendChild(head);
      for (const entry of group.entries) renderKept(host, entry);
    }
  }

  function renderKept(host, entry) {
    {
      const li = document.createElement('li');
      li.className = 'kept-item' + (entry.worked ? ' is-worked' : '');

      const name = document.createElement('span');
      name.className = 'kept-name';
      name.textContent = (entry.worked ? '✓ ' : '') + entry.name;

      const from = document.createElement('span');
      from.className = 'kept-from';
      from.textContent = shelf.sourceLine(entry) + ' · ' + shelf.when(entry);

      const sum = document.createElement('span');
      sum.className = 'kept-sum';
      sum.textContent = shelf.summarise(entry);

      const strip = document.createElement('span');
      strip.className = 'kept-strip';
      for (const id of entry.construct) {
        const part = getPart(id);
        if (!part) continue;
        const chip = document.createElement('span');
        chip.className = 'kept-chip chip-' + part.type;
        chip.textContent = nameOf(part);
        chip.title = part.desc;
        strip.appendChild(chip);
      }

      const actions = document.createElement('span');
      actions.className = 'kept-actions';
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'btn';
      open.textContent = 'Open in the sandbox';
      open.disabled = !sandboxOpen();
      open.addEventListener('click', function () {
        audio.play('press');
        openKept(entry.id);
      });
      const drop = document.createElement('button');
      drop.type = 'button';
      drop.className = 'btn btn-quiet';
      drop.textContent = 'Throw out';
      drop.addEventListener('click', function () {
        audio.play('remove');
        state.shelf = shelf.removeEntry(state.shelf, entry.id);
        saveShelf();
        renderShelf();
        renderNotebook();
      });
      actions.appendChild(open);
      actions.appendChild(drop);

      li.appendChild(name);
      li.appendChild(from);
      li.appendChild(sum);
      li.appendChild(strip);
      li.appendChild(actions);
      host.appendChild(li);
    }
  }

  /* Show the Next level button once this level is passed and another is built. */
  function updateAdvance() {
    el.advance.hidden = inCustom() || !(nextLessonId() !== null && lessonPassed(state.lessonId));
  }

  /* ============================================================== shortcuts

   The single-key shortcuts the settings screen lists. js/settings.js decides which
   key means what, and when keys are off; these say what each one does on the bench.
  */

  function onBench() {
    return state.screen === 'build' && !state.running;
  }

  const SHORTCUT_ACTIONS = {
    run: function () {
      if (state.screen === 'build' && !el.run.disabled) el.run.click();
    },
    undo: function () {
      if (onBench() && !el.undo.disabled) el.undo.click();
    },
    part: function (n) {
      if (!onBench()) return;
      const usable = el.palette.querySelectorAll('.part:not([disabled])');
      const button = usable[n - 1];
      if (button) button.click();
    },
    markLeft: function () {
      if (onBench()) chooseGap(Math.max(0, insertIndex() - 1));
    },
    markRight: function () {
      if (onBench()) chooseGap(Math.min(state.construct.length, insertIndex() + 1));
    },
    strip: function () {
      if (state.screen !== 'build') return;
      const target = el.strip.querySelector('.block.is-selected') || el.strip.querySelector('.block') ||
        el.strip.querySelector('.gap');
      if (target) target.focus();
    },
    palette: function () {
      if (state.screen !== 'build') return;
      const first = el.palette.querySelector('.part:not([disabled])');
      if (first) first.focus();
    },
    map: function () {
      if (!el['to-map'].hidden) el['to-map'].click();
    },
    profile: function () {
      const ui = globalThis.Splice.profileUI;
      if (!ui) return;
      if (ui.isOpen()) ui.close();
      else ui.open();
    },
  };

  function profileOpen() {
    const ui = globalThis.Splice.profileUI;
    return !!(ui && ui.isOpen());
  }

  function mountSettings() {
    const prefs = globalThis.Splice.settings;
    if (!prefs) return;
    prefs.mount({
      actions: SHORTCUT_ACTIONS,
      /* Escape or Close shuts the profile; every other key waits until it has gone. */
      blocked: function () {
        const lab = globalThis.Splice.lab;
        return titleUp || state.labbookOpen || profileOpen() || !!(lab && lab.busy && lab.busy());
      },
    });
  }

  function init() {
    grab();
    mountSettings();
    const pixel = globalThis.Splice.pixel;
    if (pixel) {
      pixel.init();
      const canvas = document.getElementById('cutaway-art');
      if (canvas && canvas.getContext) {
        cellArt = new pixel.CellArt(canvas);
        cellArt.start(reducedMotion() || pixel.reducedMotion());
      }
    }
    audio.init();
    load();
    loadShelf();
    loadCassettes();

    /* The title card carries the storyline's opening, from the one place it lives. */
    if (el['title-hook']) el['title-hook'].textContent = story.OPENING.lines.join(' ');

    renderLessonHeader();
    renderChassis();
    showScreen(state.screen);
    updateMute();
    updateMusic();
    updateVolume();
    armMusicResume();
    wire();
    wireAchievements();
    render();
    updateLabBookPip();
    showTitle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
