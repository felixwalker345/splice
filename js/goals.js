/*
 * Splice: goals you set yourself in the free build.
 *
 * The free build had every part and nothing to aim at, which is a workshop with no
 * job in it. This file is the job: a short list of targets built from what you own,
 * each one checked against your own runs rather than against a hand-picked answer.
 *
 * Pure. Depends on js/parts.js only, and never touches window or document, so the
 * same catalogue can be tested without a browser. The UI lives in js/goals-ui.js.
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
    ns.goals = api;
  }
})(function (parts) {
  'use strict';

  const { CONSTANTS, INDUCERS, PARTS } = parts;
  const ON = CONSTANTS.onAbove;   /* 300 AU: reads as on */
  const OFF = CONSTANTS.offBelow; /* 100 AU: reads as off */

  /* ------------------------------------------------------------ reading a run */

  /*
   * A run here is an engine result: final protein levels, the chemicals it was run
   * with, the load it ended at, the construct it came from and the dish it sat in.
   * Everything below reads only those, so a run from any screen can be judged.
   */
  function level(run, protein) {
    const final = (run && run.final) || null;
    if (!final || final[protein] === undefined) return undefined;
    return final[protein];
  }

  function chemLevel(run, id) {
    const chems = (run && run.chemicals) || {};
    return chems[id] || 0;
  }

  function temperature(run) {
    const env = (run && run.environment) || {};
    return env.temperature === undefined ? 37 : env.temperature;
  }

  function blocks(run) {
    const ids = run && (run.construct || run.ids);
    return ids ? ids.length : Infinity;
  }

  /*
   * What a goal needs to know about one run. The engine's result does not carry the
   * list of blocks it came from, so the bench hands that in beside it.
   */
  function record(result, construct) {
    if (!result) return null;
    return {
      final: result.final,
      chemicals: result.chemicals,
      environment: result.environment,
      load: result.load,
      construct: (construct || result.construct || []).slice(),
    };
  }

  function loadOf(run) {
    return run && typeof run.load === 'number' ? run.load : Infinity;
  }

  function round(v) {
    return v === undefined ? null : Math.round(v) + ' AU';
  }

  /* The best a protein ever read across these runs, for a progress line. */
  function best(runs, protein) {
    let top;
    for (const run of runs) {
      const v = level(run, protein);
      if (v !== undefined && (top === undefined || v > top)) top = v;
    }
    return top;
  }

  /* ---------------------------------------------------------------- the goals */

  /*
   * Each goal is plain data: a kind, the numbers it wants and the words it shows.
   * Data rather than closures so a chosen goal can be saved and read back, and so a
   * test can state one without building the catalogue around it.
   */

  function reportersIn(owned) {
    const held = new Set(owned.parts || []);
    const out = [];
    const seen = new Set();
    for (const part of PARTS) {
      if (!part.reporter || !held.has(part.id) || seen.has(part.protein)) continue;
      seen.add(part.protein);
      out.push({ protein: part.protein, colour: part.colour, name: part.plain });
    }
    return out;
  }

  /* A chemical switch you can actually build: the chemical and a promoter that hears it. */
  function switchesIn(owned) {
    const held = new Set(owned.parts || []);
    const chems = new Set(owned.chemicals || []);
    const out = [];
    for (const part of PARTS) {
      const reg = part.regulation;
      if (part.type !== 'promoter' || !reg || !held.has(part.id)) continue;
      const chem = reg.inducer || (reg.blocker && blockerChemical(reg.blocker));
      if (!chem || !chems.has(chem) || !INDUCERS[chem]) continue;
      if (out.some(function (s) { return s.chem === chem; })) continue;
      out.push({ chem: chem, name: INDUCERS[chem].plain, repressed: reg.kind === 'repressed' });
    }
    return out;
  }

  /* The chemical that opens a promoter held shut by this blocker, if there is one. */
  function blockerChemical(blocker) {
    for (const id of Object.keys(INDUCERS)) {
      if (INDUCERS[id].blocker === blocker) return id;
    }
    return null;
  }

  function has(owned, id) {
    return (owned.parts || []).indexOf(id) !== -1;
  }

  /*
   * Build every goal that makes sense for what is in the drawer. A goal for a part
   * nobody owns would be a locked door, so it is never offered.
   */
  function catalogue(owned) {
    const held = owned || {};
    const reporters = reportersIn(held);
    const out = [];
    if (!reporters.length) return out;
    const first = reporters[0];

    for (const r of reporters) {
      out.push({
        id: 'bright-' + r.protein,
        kind: 'bright',
        text: 'Push ' + r.name.toLowerCase() + ' past 800 AU',
        why: 'A strong promoter and a strong landing pad, together.',
        protein: r.protein, above: 800,
      });
      out.push({
        id: 'tune-' + r.protein,
        kind: 'tune',
        text: 'Settle ' + r.name.toLowerCase() + ' between 200 and 400 AU',
        why: 'Dimming is harder than brightening. Trade down a part at a time.',
        protein: r.protein, lo: 200, hi: 400,
      });
    }

    for (const s of switchesIn(held)) {
      out.push({
        id: 'switch-' + s.chem,
        kind: 'switch',
        text: 'Dark on its own, lit by ' + s.name,
        why: 'Two runs: one with nothing in, one with the chemical in.',
        chem: s.chem, protein: first.protein,
      });
      out.push({
        id: 'invert-' + s.chem,
        kind: 'invert',
        text: 'Lit on its own, darkened by ' + s.name,
        why: 'Put a blocker in the way, so the chemical turns the light off.',
        chem: s.chem, protein: first.protein,
      });
    }

    if (reporters.length > 1) {
      out.push({
        id: 'duo',
        kind: 'duo',
        text: 'Two colours lit at once',
        why: 'One cell, two stretches, both reading.',
        a: reporters[0].protein, b: reporters[1].protein, above: ON,
      });
    }

    out.push({
      id: 'lean',
      kind: 'lean',
      text: 'Past 800 AU on a load under 1.5',
      why: 'Bright is easy. Bright and cheap is the job.',
      protein: first.protein, above: 800, load: 1.5,
    });
    out.push({
      id: 'small',
      kind: 'small',
      text: 'Lit, in four blocks or fewer',
      why: 'Every block costs the cell something.',
      protein: first.protein, above: ON, blocks: 4,
    });

    if (has(held, 'pHeat') || has(held, 'pCold')) {
      out.push({
        id: 'thermometer',
        kind: 'thermometer',
        text: 'Lit at 37 °C, dark at 30 °C',
        why: 'No chemical at all: the dish itself is the switch.',
        protein: first.protein, hot: 36, cold: 32,
      });
    }

    return out;
  }

  /* ------------------------------------------------------------- the checking */

  /*
   * Judge a goal against the runs of one construct, newest last. Returns whether it
   * is met and a short line of progress, which is what the player reads while they
   * are still short of it.
   */
  function check(goal, runs) {
    const list = (runs || []).filter(function (r) { return r && r.final; });
    if (!goal || !list.length) return { met: false, progress: null };
    const latest = list[list.length - 1];

    if (goal.kind === 'bright') {
      const top = best(list, goal.protein);
      return { met: top !== undefined && top > goal.above, progress: round(top) };
    }

    if (goal.kind === 'tune') {
      const met = list.some(function (run) {
        const v = level(run, goal.protein);
        return v !== undefined && v >= goal.lo && v <= goal.hi;
      });
      return { met: met, progress: round(level(latest, goal.protein)) };
    }

    if (goal.kind === 'switch' || goal.kind === 'invert') {
      const wantsLitWith = goal.kind === 'invert' ? false : true;
      let dark = false, lit = false;
      for (const run of list) {
        const inThere = chemLevel(run, goal.chem) > 0;
        const v = level(run, goal.protein);
        const isLit = v !== undefined && v > ON;
        const isDark = v === undefined || v < OFF;
        /* The run with the chemical in must be the lit one, or the dark one, by kind. */
        if (inThere === wantsLitWith && isLit) lit = true;
        if (inThere !== wantsLitWith && isDark) dark = true;
      }
      return {
        met: dark && lit,
        progress: (dark ? 'dark ✓' : 'dark —') + ', ' + (lit ? 'lit ✓' : 'lit —'),
      };
    }

    if (goal.kind === 'duo') {
      const met = list.some(function (run) {
        return (level(run, goal.a) || 0) > goal.above && (level(run, goal.b) || 0) > goal.above;
      });
      return {
        met: met,
        progress: round(level(latest, goal.a)) + ', ' + round(level(latest, goal.b)),
      };
    }

    if (goal.kind === 'lean') {
      const met = list.some(function (run) {
        return (level(run, goal.protein) || 0) > goal.above && loadOf(run) < goal.load;
      });
      const load = loadOf(latest);
      return {
        met: met,
        progress: round(level(latest, goal.protein)) +
          ', load ' + (isFinite(load) ? load.toFixed(2) : '—'),
      };
    }

    if (goal.kind === 'small') {
      const met = list.some(function (run) {
        return (level(run, goal.protein) || 0) > goal.above && blocks(run) <= goal.blocks;
      });
      const n = blocks(latest);
      return {
        met: met,
        progress: round(level(latest, goal.protein)) + ', ' + (isFinite(n) ? n : '—') + ' blocks',
      };
    }

    if (goal.kind === 'thermometer') {
      let hot = false, cold = false;
      for (const run of list) {
        const t = temperature(run);
        const v = level(run, goal.protein);
        if (t >= goal.hot && v !== undefined && v > ON) hot = true;
        if (t <= goal.cold && (v === undefined || v < OFF)) cold = true;
      }
      return {
        met: hot && cold,
        progress: (hot ? 'warm ✓' : 'warm —') + ', ' + (cold ? 'cold ✓' : 'cold —'),
      };
    }

    return { met: false, progress: null };
  }

  /* Offer a few goals at a time, so the choice is a glance rather than a list. */
  function offer(owned, count, taken, random) {
    const done = new Set(taken || []);
    const pool = catalogue(owned).filter(function (g) { return !done.has(g.id); });
    const pick = random || Math.random;
    const out = [];
    const want = Math.min(count || 3, pool.length);
    while (out.length < want) {
      const g = pool.splice(Math.floor(pick() * pool.length), 1)[0];
      if (!g) break;
      out.push(g);
    }
    return out;
  }

  return {
    catalogue: catalogue,
    record: record,
    check: check,
    offer: offer,
    ON: ON,
    OFF: OFF,
  };
});
