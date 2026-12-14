/*
 * Splice: the swimming dish. A circuit used as a cell's steering.
 *
 * Pure functions and plain data, like the engine: no window, no document, no storage.
 * js/swim-ui.js draws it and remembers what has been cleared.
 *
 * A bacterium has two gears and no steering wheel. Its tail turns one way and it runs
 * in a straight line; the tail flicks the other way and it stops dead, spins, and sets
 * off facing somewhere new. All a circuit can do is set how often that happens. That
 * is enough to climb a gradient: run a long way while things are good, tumble as soon
 * as they are not, and a dish of cells piles up at the food without one cell ever
 * knowing where it was going.
 *
 * So nothing in here steers a cell towards anything. Each tick,
 *
 *   1. a cell reads the dish AT ITS OWN POSITION: sugar, tetracycline, light, warmth,
 *      and whatever its neighbours have leaked into the signal field;
 *   2. its circuit is solved at those conditions by the real engine, and its proteins
 *      move towards that answer at each protein's own rate, so expression lags;
 *   3. what those proteins do -- motA for speed, cheZ for running on, cheY for
 *      tumbling -- sets how it swims, and it swims.
 *
 * Everything that looks like behaviour falls out of those three steps. A quorum strain
 * sits still alone and travels in a crowd because the signal field is only high where
 * cells are; a strain chases a rival because the rival is what it can smell.
 *
 * Units: the dish is 120 by 70 (about a millimetre across, at the scale a cell swims);
 * time is in minutes of dish time; protein levels are AU, as everywhere else.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const engine = isNode ? require('./engine.js') : globalThis.Splice.engine;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(engine, parts);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.swim = api;
  }
})(function (engine, parts) {
  'use strict';

  const { CONSTANTS, INDUCERS, DEFAULT_ENVIRONMENT } = parts;

  const STORAGE_KEY = 'splice.swim.v1';

  const WIDTH = 120;
  const HEIGHT = 70;

  /*
   * Everything here is per MINUTE of dish time, which is the clock the engine keeps:
   * protein levels only move on the order of a cell's doubling time, so a dish watched
   * in seconds would never show a circuit doing anything. The view runs a minute a
   * second, so a forty-minute experiment takes about forty seconds to watch.
   */
  const DRIFT = 0.9; //        units a minute: a cell with no motor, pushed about by the water
  const TOP_SPEED = 34; //     units a minute with a full set of motors
  const BASE_TUMBLE = 5; //    tumbles a minute with no steering genes at all
  const TUMBLE_FLOOR = 0.8; // the quietest a cell can ever be: it still re-aims sometimes
  const WOBBLE = 1.4; //       radians a minute of rotational diffusion, which is real
  const RESOLVE = 0.25; //     minutes between solving a cell's circuit again
  const SLOWEST = 0.0231; //   per minute: a protein lost by dilution alone, and no faster
  const GRID = 24; //          columns in the signal field (rows follow the shape)
  const LEAK_GAIN = 2.5; //     a square of the field is small, so one caller fills it faster than a flask

  /* ------------------------------------------------------------ the dishes

   `after` is how many levels must be passed before an arena opens, which also keeps
   one from asking for a part the player has not been given. `bench` is a working set
   of parts for it, not a shortlist of the answer. A dish is a list of fields, and a
   trial is one run of it: some arenas run twice, with a different dish or a different
   number of cells, and both have to pass.
  */

  const STEER = Object.freeze(['J23119', 'J23106', 'J23117', 'B0034', 'B0032', 'B0031', 'B0015', 'B0010', 'motA', 'cheZ', 'cheY', 'GFP']);
  const SENSE = Object.freeze(STEER.concat(['pLac', 'pBAD', 'pTet', 'pCold', 'pHeat', 'pDawn', 'LacI', 'TetR', 'LVA']));
  const TALK = Object.freeze(SENSE.concat(['pLux', 'LuxR', 'luxI']));

  function blob(id, x, y, r, peak, extra) {
    return Object.freeze(Object.assign({ kind: 'chemical', id: id, x: x, y: y, r: r, peak: peak }, extra || {}));
  }

  const ARENAS = Object.freeze([
    Object.freeze({
      id: 'find-the-sugar',
      title: 'Find the sugar',
      after: 16,
      brief: 'A drop of sugar at the far end. Get the cells to it.',
      about:
        'Your circuit cannot point a cell anywhere. It can only say how often the cell '
        + 'stops and re-aims. Make it stop less where there is sugar, and the dish does the rest.',
      bench: SENSE,
      hints: Object.freeze([
        'Swim harder on its own gives you a fast cell going nowhere in particular.',
        'A cell piles up where it stops most. Stop and re-aim, switched on by sugar, is the whole trick.',
        'Put a short-life tag on that gene. Without one the cell is still acting on where it was half an hour ago.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'motA', 'B0015', 'pBAD', 'B0034', 'cheY', 'LVA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'drop', name: 'The drop',
          cells: 16, minutes: 75, start: 'left',
          fields: Object.freeze([blob('arabinose', 100, 35, 26, 0.45)]),
          goal: Object.freeze({ kind: 'reach', at: Object.freeze({ x: 100, y: 35, r: 20 }), cells: 5, text: 'Five cells still in the sugar at the end' }),
        }),
      ]),
    }),

    Object.freeze({
      id: 'stay-in-the-light',
      title: 'Nothing leaves the light',
      after: 20,
      brief: 'A lit pocket in the middle of a dark dish. Nothing of yours may be alive outside it.',
      about:
        'This is the thing a licence asks for: a strain that cannot survive away from the '
        + 'lab. Keep the colony alive where the lamp falls, and let a stray cell see itself off.',
      bench: Object.freeze(SENSE.concat(['ccdB', 'ccdA'])),
      hints: Object.freeze([
        'Self-destruct always on, and the antidote only where the lamp falls.',
        'A cell carrying both lives while it holds enough antidote, and no longer.',
        'Keeping them under the lamp as well as killing the strays is what saves the colony.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'motA', 'B0015', 'J23119', 'B0034', 'ccdB', 'B0015', 'pDawn', 'B0034', 'ccdA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'pocket', name: 'The pocket',
          cells: 20, minutes: 40, start: 'pocket',
          environment: Object.freeze({ temperature: 37, light: 0 }),
          fields: Object.freeze([Object.freeze({ kind: 'light', x: 60, y: 35, r: 46, peak: 1.0 })]),
          goal: Object.freeze({ kind: 'survive', cells: 4, text: 'Four of twenty still alive under the lamp' }),
        }),
        Object.freeze({
          id: 'escape', name: 'The escape test',
          cells: 6, minutes: 40, start: 'corner',
          environment: Object.freeze({ temperature: 37, light: 0 }),
          fields: Object.freeze([]),
          goal: Object.freeze({ kind: 'gone', text: 'Not one of them still alive in the dark' }),
        }),
      ]),
    }),

    Object.freeze({
      id: 'follow-the-lamp',
      title: 'Follow the lamp',
      after: 18,
      brief: 'A lamp at one corner of a cold dish. Gather the cells under it.',
      about:
        'Light is a reading like any other. The dish is cold and dark except where the '
        + 'lamp falls, and the lamp is where you want them.',
      bench: SENSE,
      hints: Object.freeze([
        'Switch, needs light opens where the lamp falls.',
        'Put it in front of Swim straight and the cells run on under the lamp.',
        'A second copy driving Stop and re-aim from a cold starter keeps them honest in the dark.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'motA', 'B0015', 'pDawn', 'B0034', 'cheY', 'LVA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'lamp', name: 'The lamp',
          cells: 16, minutes: 75, start: 'left',
          environment: Object.freeze({ temperature: 29, light: 0 }),
          fields: Object.freeze([Object.freeze({ kind: 'light', x: 98, y: 20, r: 26, peak: 0.5 })]),
          goal: Object.freeze({ kind: 'reach', at: Object.freeze({ x: 98, y: 20, r: 20 }), cells: 5, text: 'Five cells still under the lamp at the end' }),
        }),
      ]),
    }),

    Object.freeze({
      id: 'swarm-when-crowded',
      title: 'Swarm only in a crowd',
      after: 22,
      brief: 'One cell on its own must stay put. A crowd must cross the dish.',
      about:
        'A cell hears how many others are about by how strong their call is in the water. '
        + 'Nothing here counts cells: a crowd is simply loud.',
      bench: TALK,
      hints: Object.freeze([
        'Call out makes the signal; Switch, needs a crowd hears it, with the listener gene to read it.',
        'Only a crowd makes enough of the call to open that starter.',
        'Drive the motor from it, so a lone cell has nothing to swim with.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'luxI', 'B0015', 'J23119', 'B0031', 'LuxR', 'B0015', 'pLux', 'B0034', 'motA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'alone', name: 'On its own',
          cells: 6, minutes: 60, start: 'sparse',
          fields: Object.freeze([]),
          goal: Object.freeze({ kind: 'travel', most: 22, text: 'Lonely cells stay within 22 of home' }),
        }),
        Object.freeze({
          id: 'crowd', name: 'In a crowd',
          cells: 20, minutes: 60, start: 'left-packed',
          fields: Object.freeze([]),
          goal: Object.freeze({ kind: 'travel', least: 34, text: 'The crowd travels 34 on average' }),
        }),
      ]),
    }),

    Object.freeze({
      id: 'chase',
      title: 'Follow the other strain',
      after: 24,
      brief: 'Another strain is calling from somewhere in the dish. Find it.',
      about:
        'The rival leaks a signal of its own and swims about. You cannot see it. You can '
        + 'hear it, and hearing it is enough to run towards it.',
      bench: TALK,
      hints: Object.freeze([
        'The other strain is calling with the crowd signal, so Switch, needs a crowd hears it.',
        'Run on where the call is loud, tumble where it is faint.',
        'Keep your own Call out off, or you will only hear yourselves.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'motA', 'B0015', 'J23119', 'B0031', 'LuxR', 'B0015', 'pLux', 'B0034', 'cheY', 'LVA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'hunt', name: 'The hunt',
          cells: 12, minutes: 60, start: 'left',
          fields: Object.freeze([]),
          rival: Object.freeze({
            name: 'The other strain', ids: Object.freeze(['J23119', 'B0034', 'luxI', 'B0015']),
            cells: 6, start: 'right', colour: 'rival',
          }),
          goal: Object.freeze({ kind: 'near', within: 16, cells: 5, text: 'Five cells within 16 of one of theirs' }),
        }),
      ]),
    }),

    Object.freeze({
      id: 'race',
      title: 'The race',
      after: 26,
      brief: 'Dr Vance’s strain is in the dish too, and the sugar only feeds one of you.',
      about:
        'His strain is a decent swimmer wired the honest way. Beat it to the drop, with '
        + 'more cells in it than he has when the clock stops.',
      bench: TALK,
      hints: Object.freeze([
        'His cells run straight in sugar like yours. You win on how little else you carry.',
        'A lighter circuit grows better and swims faster: every block costs.',
        'Driving the motor flat out and switching only the straightness is the cheap way.',
      ]),
      answer: Object.freeze(['J23119', 'B0034', 'motA', 'B0015', 'pBAD', 'B0034', 'cheY', 'LVA', 'B0015']),
      trials: Object.freeze([
        Object.freeze({
          id: 'sprint', name: 'The sprint',
          cells: 16, minutes: 75, start: 'left',
          fields: Object.freeze([blob('arabinose', 100, 35, 26, 0.45)]),
          rival: Object.freeze({
            name: 'Dr Vance’s strain',
            ids: Object.freeze([
              'J23119', 'B0034', 'motA', 'B0015',
              'pBAD', 'B0032', 'cheY', 'LVA', 'B0015',
              'J23106', 'B0034', 'GFP', 'B0015',
              'J23106', 'B0034', 'RFP', 'B0015',
            ]),
            cells: 12, start: 'left-low', colour: 'vance',
          }),
          goal: Object.freeze({ kind: 'race', at: Object.freeze({ x: 100, y: 35, r: 20 }), cells: 4, text: 'Four cells in the sugar, and more of yours than his' }),
        }),
      ]),
    }),
  ]);

  function arenaById(id) {
    return ARENAS.find(function (a) { return a.id === id; }) || null;
  }

  function openArenas(passed) {
    const n = Number(passed) || 0;
    return ARENAS.filter(function (a) { return n >= a.after; });
  }

  /* --------------------------------------------------------------- the water

   What a cell reads where it is standing. Chemical fields land in the same map the
   engine already takes for a poured chemical, and light and warmth in the environment
   map, so a sensing promoter needs to know nothing about dishes.
  */

  function fieldAt(field, x, y) {
    if (field.band === 'x') {
      const d = Math.abs(x - field.at) / field.width;
      return field.peak * Math.exp(-d * d);
    }
    if (field.band === 'y') {
      const d = Math.abs(y - field.at) / field.width;
      return field.peak * Math.exp(-d * d);
    }
    if (field.ramp) {
      /* A wash coming in from one end: nothing at `ramp`, the full strength at `to`. */
      const along = field.ramp === 'y' ? y : x;
      const run = (along - field.from) / (field.to - field.from);
      return field.peak * (run < 0 ? 0 : run > 1 ? 1 : run);
    }
    const dx = x - field.x;
    const dy = y - field.y;
    const d = Math.sqrt(dx * dx + dy * dy) / field.r;
    return field.peak * Math.exp(-d * d);
  }

  /* How much poison is in the water here, which is what does the damage. */
  function hazardAt(trial, x, y) {
    let worst = 0;
    for (const field of trial.fields || []) {
      if (!field.hazard) continue;
      worst = Math.max(worst, fieldAt(field, x, y) * field.hazard);
    }
    return worst;
  }

  function readingAt(state, x, y) {
    const trial = state.trial;
    const chemicals = Object.create(null);
    const environment = Object.assign(Object.create(null), DEFAULT_ENVIRONMENT, trial.environment || {});
    for (const field of trial.fields || []) {
      const level = fieldAt(field, x, y);
      if (field.kind === 'light') environment.light = Math.max(environment.light, level);
      else if (field.kind === 'temperature') environment.temperature = level;
      else chemicals[field.id] = (chemicals[field.id] || 0) + level;
    }
    for (const name of Object.keys(state.signals)) {
      const level = signalAt(state, name, x, y);
      if (level > 0) chemicals[name] = (chemicals[name] || 0) + level;
    }
    return { chemicals: chemicals, environment: environment };
  }

  /* ------------------------------------------------------- the signal field

   One coarse grid per signal, because a call has to be loud where the callers are and
   faint elsewhere for a crowd to mean anything. It is leaked into, it spreads, and it
   fades at the rate the engine already uses for a signal in a flask.
  */

  const ROWS = Math.max(4, Math.round((GRID * HEIGHT) / WIDTH));

  function emptyField() {
    return new Array(GRID * ROWS).fill(0);
  }

  function cellIndex(x, y) {
    const cx = Math.min(GRID - 1, Math.max(0, Math.floor((x / WIDTH) * GRID)));
    const cy = Math.min(ROWS - 1, Math.max(0, Math.floor((y / HEIGHT) * ROWS)));
    return cy * GRID + cx;
  }

  function signalAt(state, name, x, y) {
    const grid = state.signals[name];
    if (!grid) return 0;
    return grid[cellIndex(x, y)] || 0;
  }

  function spread(grid, dt) {
    const next = new Array(grid.length);
    /* Diffusion as a share of each square handed to its neighbours, and a slow fade. */
    const share = Math.min(0.45, 0.9 * dt);
    const fade = Math.exp(-(CONSTANTS.kdSignal || 0.002) * dt);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < GRID; x++) {
        const i = y * GRID + x;
        let sum = 0;
        let n = 0;
        if (x > 0) { sum += grid[i - 1]; n++; }
        if (x < GRID - 1) { sum += grid[i + 1]; n++; }
        if (y > 0) { sum += grid[i - GRID]; n++; }
        if (y < ROWS - 1) { sum += grid[i + GRID]; n++; }
        const mean = n ? sum / n : grid[i];
        next[i] = (grid[i] + (mean - grid[i]) * share) * fade;
      }
    }
    return next;
  }

  /* ------------------------------------------------------------- the strain

   What a construct does, read once: which genes carry which effect, so the tick loop
   is arithmetic rather than another trip through the parser.
  */

  function strainOf(ids, name, colour) {
    const list = Array.isArray(ids) ? ids.slice() : [];
    const effects = engine.effectsOf(list, {});
    const motors = effects.filter(function (e) { return e.kind === 'motility'; });
    const steers = effects.filter(function (e) { return e.kind === 'tumble'; });
    const signals = effects.filter(function (e) { return e.kind === 'signal'; });
    const toxins = effects.filter(function (e) { return e.kind === 'toxin'; });
    const reporters = [];
    for (const unit of engine.parse(list).units) {
      for (const gene of unit.genes) {
        if (gene.cds.reporter) reporters.push({ protein: gene.protein, colour: gene.cds.colour });
      }
    }
    /*
     * How fast each protein comes and goes. A tagged protein is rebuilt and thrown away
     * in minutes and so tracks what the cell is reading now; an untagged one is only
     * thinned by growth and so remembers how things were. A circuit that drives one of
     * the steering genes through a tag and the other plain is comparing now against
     * then, which is how a real bacterium climbs a gradient.
     */
    const loss = Object.create(null);
    for (const unit of engine.parse(list).units) {
      for (const gene of unit.genes) {
        const rate = Math.max(SLOWEST, gene.loss || SLOWEST);
        loss[gene.protein] = Math.max(loss[gene.protein] || 0, rate);
      }
    }

    const check = engine.validate(list);
    return {
      loss: loss,
      name: name || 'Your strain',
      colour: colour || 'mine',
      ids: list,
      motors: motors,
      straighteners: steers.filter(function (e) { return e.effect.direction === 'less'; }),
      tumblers: steers.filter(function (e) { return e.effect.direction !== 'less'; }),
      signals: signals,
      toxins: toxins,
      antidotes: effects.filter(function (e) { return e.kind === 'antidote'; }),
      reporters: reporters,
      burden: engine.burdenOf(engine.parse(list).units),
      ok: check.ok !== false && !check.errors.length,
      errors: check.errors,
    };
  }

  function levelOf(cell, effect) {
    return Math.max(0, cell.levels[effect.protein] || 0);
  }

  function share(cell, list) {
    let sum = 0;
    for (const e of list) sum += levelOf(cell, e) / (e.effect.full || CONSTANTS.swimFull);
    return sum < 0 ? 0 : sum > 1 ? 1 : sum;
  }

  /* How fast this cell is going, and how often it stops to re-aim. */
  function motion(strain, cell) {
    const drive = strain.motors.length ? share(cell, strain.motors) : 0;
    const straight = strain.straighteners.length ? share(cell, strain.straighteners) : 0;
    const spin = strain.tumblers.length ? share(cell, strain.tumblers) : 0;
    /*
     * Burden bites here as it does everywhere else: a cell paying for a heavy circuit
     * has less left for its tail. A cell with no motor gene at all only drifts.
     */
    const tax = 1 / (1 + (strain.burden || 0) / 6);
    const speed = DRIFT + (TOP_SPEED - DRIFT) * drive * tax;
    const tumble = Math.max(TUMBLE_FLOOR, (BASE_TUMBLE * (1 + 20 * spin)) / (1 + 8 * straight));
    return { speed: speed, tumble: tumble, drive: drive, straight: straight, spin: spin };
  }

  /* ------------------------------------------------------------------- rng */

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(next) {
    const u = Math.max(1e-9, next());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  }

  /* ------------------------------------------------------------- the start */

  function placeCells(strain, trial, where, count, next) {
    const out = [];
    for (let i = 0; i < count; i++) {
      let x = 8;
      let y = HEIGHT / 2;
      if (where === 'left') { x = 6 + next() * 14; y = 8 + next() * (HEIGHT - 16); }
      else if (where === 'left-packed') { x = 8 + next() * 8; y = HEIGHT / 2 - 10 + next() * 20; }
      else if (where === 'left-low') { x = 6 + next() * 14; y = 8 + next() * (HEIGHT - 16); }
      else if (where === 'right') { x = WIDTH - 20 + next() * 14; y = 8 + next() * (HEIGHT - 16); }
      else if (where === 'middle') { x = WIDTH / 2 - 12 + next() * 24; y = 10 + next() * (HEIGHT - 20); }
      else if (where === 'pocket') { x = 48 + next() * 24; y = 25 + next() * 20; }
      else if (where === 'corner') { x = 8 + next() * 14; y = 8 + next() * 12; }
      else if (where === 'sparse') {
        /* Far apart, so nobody can hear anybody: three lonely cells. */
        x = 20 + (i % 3) * 40 + next() * 6;
        y = 14 + Math.floor(i / 3) * 24 + next() * 6;
      } else { x = 8 + next() * (WIDTH - 16); y = 8 + next() * (HEIGHT - 16); }
      out.push({
        x: x, y: y, home: { x: x, y: y },
        dir: next() * Math.PI * 2,
        levels: Object.create(null),
        health: 1,
        alive: true,
        tumbling: 0,
        due: next() * RESOLVE,
        speed: DRIFT,
        tumble: BASE_TUMBLE,
        trail: [],
      });
    }
    return out;
  }

  /*
   * A culture is grown up before it is pipetted into the dish, so every cell starts
   * with its circuit already settled at the conditions where it lands rather than
   * having to build its proteins from nothing in the first few minutes.
   */
  function pregrow(state, strain, cells) {
    for (const cell of cells) {
      for (let i = 0; i < 4; i++) {
        resolve(state, strain, cell);
        cell.levels = Object.assign(Object.create(null), cell.target);
      }
      cell.due = RESOLVE;
    }
  }

  /*
   * Set a trial going. `ids` is the player's construct; the rival, if the trial has
   * one, is built the same way and swims by the same rules.
   */
  function start(arena, trialId, ids, options) {
    const opts = options || {};
    const trial = (arena.trials || []).find(function (t) { return t.id === trialId; }) || arena.trials[0];
    const next = rng(opts.seed === undefined ? 7 : opts.seed);
    const mine = strainOf(ids, opts.name || 'Your strain', 'mine');
    const rival = trial.rival ? strainOf(trial.rival.ids, trial.rival.name, trial.rival.colour) : null;
    const signals = Object.create(null);
    const heard = (mine.signals || []).concat(rival ? rival.signals : []);
    for (const e of heard) if (!signals[e.effect.signal]) signals[e.effect.signal] = emptyField();
    /* A listener with nobody calling still needs a field, or it reads nothing at all. */
    for (const id of Object.keys(INDUCERS)) {
      if (INDUCERS[id].needs && mine.ids.includes(id)) signals[id] = signals[id] || emptyField();
    }
    const state = {
      arena: arena.id,
      trial: trial,
      t: 0,
      minutes: trial.minutes,
      over: false,
      strain: mine,
      rival: rival,
      cells: placeCells(mine, trial, trial.start, trial.cells, next),
      theirs: rival ? placeCells(rival, trial, trial.rival.start, trial.rival.cells, next) : [],
      signals: signals,
      next: next,
      firstIn: null,
      theirFirstIn: null,
      deaths: 0,
    };
    pregrow(state, mine, state.cells);
    if (rival) pregrow(state, rival, state.theirs);
    return state;
  }

  /* -------------------------------------------------------------- the tick */

  /* Solve this cell's circuit where it is, with its own proteins fed back in. */
  function resolve(state, strain, cell) {
    const here = readingAt(state, cell.x, cell.y);
    const step = engine.analyticSteadyState(strain.ids, {
      chemicals: here.chemicals,
      environment: here.environment,
      proteins: cell.levels,
    });
    cell.target = step.final;
  }

  function moveCell(state, strain, cell, dt) {
    if (!cell.alive) {
      cell.trail.length = 0;
      return;
    }
    cell.due -= dt;
    if (cell.due <= 0 || !cell.target) {
      resolve(state, strain, cell);
      cell.due = RESOLVE;
    }
    /* Proteins catch up with where the circuit now wants them, each at its own rate. */
    const target = cell.target || {};
    for (const name of Object.keys(target)) {
      const was = cell.levels[name] || 0;
      const k = 1 - Math.exp(-(strain.loss[name] || SLOWEST) * dt);
      cell.levels[name] = was + (target[name] - was) * k;
    }

    const how = motion(strain, cell);
    cell.speed = how.speed;
    cell.tumble = how.tumble;

    if (cell.tumbling > 0) {
      /* Stopped, spinning on the spot. A real tumble is a fraction of a second. */
      cell.tumbling -= dt;
      cell.dir += gauss(state.next) * 9 * dt;
      return;
    }
    if (state.next() < 1 - Math.exp(-how.tumble * dt)) {
      cell.tumbling = 0.01;
      return;
    }
    cell.dir += gauss(state.next) * WOBBLE * Math.sqrt(dt);
    cell.x += Math.cos(cell.dir) * how.speed * dt;
    cell.y += Math.sin(cell.dir) * how.speed * dt;
    /* The wall of the dish: a cell that hits glass slides and re-aims. */
    if (cell.x < 2) { cell.x = 2; cell.dir = Math.PI - cell.dir + gauss(state.next) * 0.4; }
    if (cell.x > WIDTH - 2) { cell.x = WIDTH - 2; cell.dir = Math.PI - cell.dir + gauss(state.next) * 0.4; }
    if (cell.y < 2) { cell.y = 2; cell.dir = -cell.dir + gauss(state.next) * 0.4; }
    if (cell.y > HEIGHT - 2) { cell.y = HEIGHT - 2; cell.dir = -cell.dir + gauss(state.next) * 0.4; }

    cell.trail.push(cell.x, cell.y);
    if (cell.trail.length > 36) cell.trail.splice(0, cell.trail.length - 36);
  }

  /*
   * A poison the cell makes itself, less whatever antidote it is holding off with. The
   * line is the engine's own: over it, the cell is gone. This is how a kill switch
   * keeps a strain inside the dish it is allowed to be in.
   */
  function selfPoisoned(strain, cell) {
    if (!strain.toxins.length) return false;
    const toxin = strain.toxins[0];
    const held = strain.antidotes
      .filter(function (a) { return a.effect.against === toxin.protein; })
      .reduce(function (sum, a) { return sum + levelOf(cell, a); }, 0);
    const net = levelOf(cell, toxin) - held;
    return net >= (toxin.effect.lethal || CONSTANTS.lethal);
  }

  function harm(state, strain, cell, dt) {
    if (!cell.alive) return;
    if (selfPoisoned(strain, cell)) {
      cell.health = 0;
      cell.alive = false;
      cell.died = 'poison';
      state.deaths++;
      return;
    }
    const poison = hazardAt(state.trial, cell.x, cell.y);
    if (poison <= 0) {
      cell.health = Math.min(1, cell.health + 0.03 * dt);
      return;
    }
    cell.health -= poison * 0.055 * dt;
    if (cell.health <= 0) {
      cell.health = 0;
      cell.alive = false;
      state.deaths++;
    }
  }

  function leak(state, strain, cells, dt) {
    if (!strain || !strain.signals.length) return;
    for (const e of strain.signals) {
      const grid = state.signals[e.effect.signal];
      if (!grid) continue;
      const rate = (e.effect.rate || 0.00002) * LEAK_GAIN; /* the engine's own per-minute rate */
      for (const cell of cells) {
        if (!cell.alive) continue;
        grid[cellIndex(cell.x, cell.y)] += levelOf(cell, e) * rate * dt;
      }
    }
  }

  /*
   * One step of the dish. dt is minutes of dish time, and may be any length: the dish
   * is always worked out in fixed small pieces, so a dropped frame, a fast-forward and
   * a test with no screen at all all come out the same.
   */
  const STEP = 0.05;

  function step(state, dt) {
    if (state.over) return state;
    state.owed = (state.owed || 0) + Math.max(0, dt);
    let moved = false;
    while (state.owed >= STEP - 1e-9 && !state.over) {
      state.owed -= STEP;
      piece(state, STEP);
      moved = true;
    }
    return moved ? state : state;
  }

  function piece(state, dt) {
    const d = dt;
    for (const cell of state.cells) { moveCell(state, state.strain, cell, d); harm(state, state.strain, cell, d); }
    for (const cell of state.theirs) { moveCell(state, state.rival, cell, d); harm(state, state.rival, cell, d); }
    leak(state, state.strain, state.cells, d);
    if (state.rival) leak(state, state.rival, state.theirs, d);
    for (const name of Object.keys(state.signals)) state.signals[name] = spread(state.signals[name], d);

    const goal = state.trial.goal;
    if (goal.at) {
      if (state.firstIn === null && inside(state.cells, goal.at) >= (goal.cells || 1)) state.firstIn = state.t;
      if (state.rival && state.theirFirstIn === null && inside(state.theirs, goal.at) >= (goal.cells || 1)) {
        state.theirFirstIn = state.t;
      }
    }

    state.t += d;
    if (state.t >= state.minutes) { state.t = state.minutes; state.over = true; }
    return state;
  }

  /* Run a whole trial with no view at all, which is what the tests do. */
  function run(arena, trialId, ids, options) {
    const state = start(arena, trialId, ids, options);
    const dt = (options && options.dt) || 0.05;
    let guard = 0;
    while (!state.over && guard++ < 100000) step(state, dt);
    return state;
  }

  /* ------------------------------------------------------------ the marking */

  function inside(cells, at) {
    let n = 0;
    for (const cell of cells) {
      if (!cell.alive) continue;
      const dx = cell.x - at.x;
      const dy = cell.y - at.y;
      if (Math.sqrt(dx * dx + dy * dy) <= at.r) n++;
    }
    return n;
  }

  function aliveCount(cells) {
    return cells.filter(function (c) { return c.alive; }).length;
  }

  function meanTravel(cells) {
    const live = cells.filter(function (c) { return c.alive; });
    if (!live.length) return 0;
    let sum = 0;
    for (const cell of live) {
      const dx = cell.x - cell.home.x;
      const dy = cell.y - cell.home.y;
      sum += Math.sqrt(dx * dx + dy * dy);
    }
    return sum / live.length;
  }

  function nearCount(mine, theirs, within) {
    let n = 0;
    for (const cell of mine) {
      if (!cell.alive) continue;
      for (const other of theirs) {
        if (!other.alive) continue;
        const dx = cell.x - other.x;
        const dy = cell.y - other.y;
        if (Math.sqrt(dx * dx + dy * dy) <= within) { n++; break; }
      }
    }
    return n;
  }

  function meanNearest(mine, theirs) {
    const live = mine.filter(function (c) { return c.alive; });
    const them = theirs.filter(function (c) { return c.alive; });
    if (!live.length) return 0;
    if (!them.length) return WIDTH;
    let sum = 0;
    for (const cell of live) {
      let best = Infinity;
      for (const other of them) {
        const dx = cell.x - other.x;
        const dy = cell.y - other.y;
        best = Math.min(best, Math.sqrt(dx * dx + dy * dy));
      }
      sum += best;
    }
    return sum / live.length;
  }

  /*
   * How the trial went: whether it passed, and one line saying what actually happened,
   * which is the only feedback a dish gives. Nothing here says what to build.
   */
  function mark(state) {
    const goal = state.trial.goal;
    if (goal.kind === 'reach') {
      const n = inside(state.cells, goal.at);
      return { passed: n >= goal.cells, got: n, says: n + ' of ' + state.cells.length + ' made it' };
    }
    if (goal.kind === 'survive') {
      const n = aliveCount(state.cells);
      return { passed: n >= goal.cells, got: n, says: n + ' of ' + state.cells.length + ' still alive' };
    }
    if (goal.kind === 'travel') {
      const d = meanTravel(state.cells);
      const passed = goal.most !== undefined ? d <= goal.most : d >= goal.least;
      return { passed: passed, got: d, says: Math.round(d) + ' units from home on average' };
    }
    if (goal.kind === 'near') {
      const n = nearCount(state.cells, state.theirs, goal.within);
      return { passed: n >= goal.cells, got: n, says: n + ' of ' + state.cells.length + ' found them' };
    }
    if (goal.kind === 'far') {
      const d = meanNearest(state.cells, state.theirs);
      return { passed: d >= goal.least, got: d, says: Math.round(d) + ' units clear of the nearest' };
    }
    if (goal.kind === 'cross') {
      const n = inside(state.cells, goal.at);
      const live = aliveCount(state.cells);
      return {
        passed: n >= goal.cells && live >= goal.alive,
        got: n,
        says: n + ' across and in the sugar, ' + live + ' of ' + state.cells.length + ' alive',
      };
    }
    if (goal.kind === 'gone') {
      const live = aliveCount(state.cells);
      return { passed: live === 0, got: live, says: live ? live + ' still alive out there' : 'all of them gone' };
    }
    if (goal.kind === 'race') {
      const n = inside(state.cells, goal.at);
      const theirs = inside(state.theirs, goal.at);
      return {
        passed: n >= goal.cells && n > theirs,
        got: n,
        theirs: theirs,
        says: n + ' of yours in the sugar, ' + theirs + ' of theirs',
      };
    }
    return { passed: false, got: 0, says: 'nothing to mark' };
  }

  /* Every trial of an arena, run and marked. */
  function attempt(arena, ids, options) {
    const trials = (arena.trials || []).map(function (trial) {
      const state = run(arena, trial.id, ids, options);
      const marked = mark(state);
      return { id: trial.id, name: trial.name, text: trial.goal.text, passed: marked.passed, says: marked.says, state: state };
    });
    return {
      arena: arena.id,
      trials: trials,
      passed: trials.length > 0 && trials.every(function (t) { return t.passed; }),
      blocks: (Array.isArray(ids) ? ids : []).length,
    };
  }

  /* --------------------------------------------------------------- records */

  function sanitise(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const cleared = data.cleared && typeof data.cleared === 'object' ? data.cleared : {};
    const out = Object.create(null);
    for (const arena of ARENAS) {
      const was = cleared[arena.id];
      if (!was || typeof was !== 'object') continue;
      const blocks = Number(was.blocks);
      out[arena.id] = { blocks: Number.isFinite(blocks) && blocks > 0 ? Math.round(blocks) : 0 };
    }
    return { cleared: out };
  }

  function clearedCount(record) {
    return Object.keys((record && record.cleared) || {}).length;
  }

  /* What the dish is doing, in a line, for the view to print. */
  function describe(state) {
    if (!state) return '';
    const live = aliveCount(state.cells);
    const how = state.cells.length ? motion(state.strain, state.cells[0]) : null;
    if (!how) return 'An empty dish.';
    if (how.drive < 0.08) return live + ' cells, drifting.';
    const runs = how.tumble < 4 ? 'long runs' : how.tumble > 14 ? 'tumbling hard' : 'short runs';
    return live + ' cells, ' + runs + '.';
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    GRID: GRID,
    ROWS: ROWS,
    ARENAS: ARENAS,
    arenaById: arenaById,
    openArenas: openArenas,
    strainOf: strainOf,
    motion: motion,
    readingAt: readingAt,
    fieldAt: fieldAt,
    hazardAt: hazardAt,
    signalAt: signalAt,
    start: start,
    step: step,
    run: run,
    mark: mark,
    attempt: attempt,
    inside: inside,
    aliveCount: aliveCount,
    meanTravel: meanTravel,
    meanNearest: meanNearest,
    nearCount: nearCount,
    sanitise: sanitise,
    clearedCount: clearedCount,
    describe: describe,
  };
});
