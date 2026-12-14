/*
 * Splice: how a circuit dies of old age. Plain data and pure functions; nothing here
 * touches the DOM or storage.
 *
 * Every other part of this game asks whether a construct works. This asks whether it
 * will still work in a month, which is a different question with a different answer.
 *
 * The whole of it is one idea: a cell that breaks your circuit grows faster than one
 * that carries it. Making protein costs ribosomes and energy, and a cell that stops
 * making it gets that back. So a broken cell is not a loss, it is a competitor, and
 * once one appears in a flask of a billion it only has to be slightly faster to end up
 * being all of them. Burden is therefore not a warning light. It is the speed at which
 * your own work is deleted.
 *
 * Four ways a circuit breaks, each with its own rate and its own cure:
 *
 *   point     one letter changes. 2.1e-10 per base per generation in E. coli (Lee,
 *             Popodi, Tang & Foster, PNAS 2012, 109:E2774). Slow, unavoidable, and
 *             only a danger because selection does the rest of the work.
 *   repeat    two identical stretches of DNA in one construct recombine, and
 *             everything between them is gone. Orders of magnitude faster than a
 *             point mutation, and the one failure you can design away: build the same
 *             circuit out of different parts and it stops happening (Sleight,
 *             Bartley, Lieviant & Sauro, Nucleic Acids Research 2010, 38:2624;
 *             Bzymek & Lovett, PNAS 2001, 98:8319).
 *   hop       an IS element jumps out of the cell's own chromosome and lands in your
 *             strongest promoter. The commonest observed killer of a high-expression
 *             construct, and gone entirely in a strain with no IS elements left
 *             (Umenhoffer et al., Microbial Cell Factories 2010, 9:38) - which is what
 *             the design board's "Jumping genes" cluster is.
 *   loss      the ring itself is not inherited by one daughter. Costs nothing to the
 *             cell that drops it, so it sweeps like any other break, unless the medium
 *             kills whatever is not carrying it.
 *
 * The rates here are the published orders of magnitude, with the repeat and hop rates
 * tuned up a little so that a month of passaging in game time shows what a year of it
 * shows in a real lab. The structure is honest even where the second digit is not; the
 * model is the one in Barrick's EFM Calculator (Jack, Leonard, Mishler, Renda, Woods,
 * Sun & Barrick, ACS Synthetic Biology 2015, 4:939), which predicts exactly this:
 * repeats and IS hotspots first, single bases last.
 *
 * Nothing in here changes the engine. The output of a passage is the map
 * engine.simulate already takes as its `mutations` option, { blockIndex: factor }, so
 * an aged strain is run by the same code that runs a fresh one. That is the point: you
 * do not get told your circuit has died, you run it and watch it not work.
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
    ns.lineage = api;
  }
})(function (engine, parts) {
  'use strict';

  const STORAGE_KEY = 'splice.lineage.v1';

  /*
   * A 1:100 dilution every morning is log2(100) = 6.64 doublings, which is how a
   * passaging experiment is actually counted (it is the unit the long-term E. coli
   * experiment reports in). One in-game day is one passage.
   */
  const GENS_PER_DAY = 6.64;

  /* Per base per generation, Lee et al. 2012. */
  const POINT_RATE = 2.1e-10;

  /*
   * How many bases of each kind of part you can break and notice. A promoter's -35 and
   * -10 boxes and the spacing between them; a ribosome site's dozen-odd bases; a gene's
   * start, its stops and the residues that matter. Not the length of the part: the
   * length of the part that is load-bearing.
   */
  const TARGET = Object.freeze({
    promoter: 60, rbs: 20, cds: 320, terminator: 45,
    tag: 30, guide: 20, srna: 45, site: 34, tune: 20, backbone: 0,
  });

  /* How long each kind of part is, for working out what a repeat of it costs. */
  const LENGTH = Object.freeze({
    promoter: 55, rbs: 18, cds: 740, terminator: 95,
    tag: 36, guide: 100, srna: 80, site: 34, tune: 24, backbone: 0,
  });

  /*
   * Deletion between two perfect direct repeats, per cell per generation. Bzymek &
   * Lovett measured about 1e-4 for repeats of a hundred bases or so, falling steeply
   * as the repeat gets shorter and gently as the two copies get further apart. The
   * shape below is theirs; the constant is set so that a construct with two of the
   * same promoter in it is in real trouble within a month of passaging.
   */
  const REPEAT_BASE = 1.1e-4;

  /* An IS element landing in a busy promoter, per unit per generation. */
  const HOP_BASE = 5e-6;

  /* The ring not making it into one daughter, per division, before selection. */
  const LOSS_BASE = 2.2e-5;

  /* A flask. The frequency one new mutant starts at is one over this. */
  const FLASK = 2e9;

  /*
   * What a break is worth to the cell that has it. A dead gene gives back everything
   * the circuit was costing; a weakened promoter gives back some of it. Burden here is
   * engine.burdenOf, the same number the load meter shows.
   *
   * Ceroni, Algar, Stan & Ellis (Nature Methods 2015, 12:415) measured the growth cost
   * of expression directly with a capacity monitor: a heavy construct costs a tenth to
   * a fifth of the growth rate. costOf returns that as a selection coefficient.
   */
  function costOf(burden, copies) {
    const b = Number.isFinite(burden) ? Math.max(0, burden) : 0;
    const c = Number.isFinite(copies) && copies > 0 ? copies : 1;
    const s = 0.008 + 0.022 * b + 0.015 * Math.max(0, c - 1);
    return Math.min(0.42, Math.round(s * 1e4) / 1e4);
  }

  /* --------------------------------------------------------------- the construct */

  function partOf(id) {
    return parts.getPart(id);
  }

  /*
   * The construct read as DNA rather than as a circuit: every block, its kind, and how
   * many bases of it are load-bearing. Unknown ids are skipped rather than guessed at.
   */
  function blocks(ids) {
    const out = [];
    const list = Array.isArray(ids) ? ids : [];
    for (let i = 0; i < list.length; i++) {
      const p = partOf(list[i]);
      if (!p) continue;
      out.push({
        index: i,
        id: list[i],
        type: p.type,
        name: p.lab || p.id,
        target: TARGET[p.type] || 0,
        length: LENGTH[p.type] || 0,
      });
    }
    return out;
  }

  /*
   * Identical blocks. Two copies of the same part are two copies of the same DNA, and
   * that is the whole condition for homologous recombination between direct repeats.
   * Returns one entry per repeated part, with the span between the first and last copy
   * (everything in that span goes when it deletes).
   */
  function repeatsIn(ids) {
    const seen = new Map();
    for (const b of blocks(ids)) {
      if (!b.length) continue;
      const at = seen.get(b.id) || [];
      at.push(b.index);
      seen.set(b.id, at);
    }
    const out = [];
    for (const [id, at] of seen) {
      if (at.length < 2) continue;
      const b = blocks(ids).find(function (x) { return x.id === id; });
      out.push({
        id: id,
        name: b.name,
        type: b.type,
        times: at.length,
        at: at.slice(),
        length: b.length,
        spacer: at[at.length - 1] - at[0],
        rate: repeatRate(b.length, at[at.length - 1] - at[0]) * (at.length - 1),
      });
    }
    out.sort(function (a, b) { return b.rate - a.rate; });
    return out;
  }

  /*
   * Repeat length matters a great deal, the distance between the copies hardly at all.
   * Below about twenty bases there is nothing for RecA to hold on to and the rate
   * collapses, which is why two different ribosome sites are a weaker fix than two
   * different promoters.
   */
  function repeatRate(length, spacer) {
    const L = Number.isFinite(length) ? length : 0;
    if (L < 18) return 0;
    const grip = Math.min(5, Math.pow(L / 100, 0.9));
    const apart = 1 / (1 + Math.max(0, spacer) / 40);
    return REPEAT_BASE * grip * apart;
  }

  /* -------------------------------------------------------------------- hazards */

  /*
   * Every way this construct can break, as a rate per cell per generation and a factor
   * saying what the block does afterwards. `where` is the block's position in ids,
   * which is what engine.simulate's `mutations` option is keyed on.
   *
   * Options: { copies, isFree, antibiotic, mutagen, headroom }.
   */
  function hazards(ids, options) {
    const opt = options || {};
    const list = blocks(ids);
    if (!list.length) return [];
    const copies = copiesOf(ids, opt);
    const burden = burdenOf(ids, opt);
    const s = costOf(burden, copies);
    const mutagen = Number.isFinite(opt.mutagen) && opt.mutagen > 0 ? opt.mutagen : 1;
    const out = [];

    /*
     * One letter. A loss of function has to beat every copy of the ring in that cell,
     * so a high-copy plasmid is harder to break this way and easier to break every
     * other way, because it costs more to carry.
     */
    for (const b of list) {
      if (!b.target) continue;
      const rate = POINT_RATE * b.target * mutagen / Math.max(1, copies);
      if (rate <= 0) continue;
      out.push({
        kind: 'point', where: b.index, rate: rate, factor: 0, s: s,
        part: b.name,
        why: 'One letter changes in ' + b.name + ' and it stops working.',
      });
    }

    /* Two of the same part. Everything between the copies goes with them. */
    for (const r of repeatsIn(ids)) {
      if (r.rate <= 0) continue;
      out.push({
        kind: 'repeat', where: r.at[r.at.length - 1], rate: r.rate * mutagen, factor: 0, s: s,
        part: r.name, span: r.spacer,
        why: 'Two copies of ' + r.name + ' recombine, and the ' + r.spacer +
          ' block' + (r.spacer === 1 ? '' : 's') + ' between them are deleted.',
      });
    }

    /* A jumping gene, into whichever promoter is working hardest. */
    if (!opt.isFree) {
      for (const b of list) {
        if (b.type !== 'promoter') continue;
        const p = partOf(b.id);
        const busy = Math.min(1.5, (p && p.pmax) || 0.2);
        const rate = HOP_BASE * busy * mutagen;
        if (rate <= 0) continue;
        out.push({
          kind: 'hop', where: b.index, rate: rate, factor: 0, s: s,
          part: b.name,
          why: 'An IS element from the cell’s own genome lands in ' + b.name + '.',
        });
      }
    }

    /*
     * The ring left behind at a division. Keeping an antibiotic in the medium does not
     * stop it happening, it stops it mattering: the daughter without the ring dies.
     */
    if (!opt.antibiotic) {
      out.push({
        kind: 'loss', where: null,
        rate: LOSS_BASE * (1 + burden / 4) / Math.max(0.5, copies), factor: 0, s: s + 0.01,
        part: 'the ring',
        why: 'One daughter is born without the ring at all, and it is the faster of the two.',
      });
    }

    out.sort(function (a, b) { return b.rate - a.rate; });
    return out;
  }

  function copiesOf(ids, options) {
    const opt = options || {};
    if (Number.isFinite(opt.copies) && opt.copies > 0) return opt.copies;
    for (const id of Array.isArray(ids) ? ids : []) {
      const p = partOf(id);
      if (p && p.type === 'backbone' && Number.isFinite(p.copies)) return p.copies;
    }
    return 1;
  }

  function burdenOf(ids, options) {
    const opt = options || {};
    if (Number.isFinite(opt.burden)) return opt.burden;
    try {
      const plan = engine.validate(Array.isArray(ids) ? ids : [], { headroom: opt.headroom });
      if (plan && Number.isFinite(plan.burden)) return plan.burden;
      if (plan && plan.units) return engine.burdenOf(plan.units);
    } catch (e) { /* an unbuildable construct has no future to predict */ }
    return 0;
  }

  /* ----------------------------------------------------------------- the sweep */

  /*
   * Carry a flask forward, generation by generation. Each hazard's variant starts at
   * nothing, is fed by new mutants arising out of whatever is still working, and then
   * grows at its own advantage against the rest of the flask. This is the ordinary
   * deterministic treatment of mutation and selection, and it is enough: in a flask of
   * two billion the first mutant appears within a generation or two of the rate saying
   * it should, so the stochastic part is not where the drama is.
   */
  function sweep(list, generations, onStep) {
    const hs = (list || []).filter(function (h) { return h.rate > 0; });
    const gens = Math.max(0, Math.round(generations || 0));
    const f = hs.map(function () { return 0; });
    let working = 1;
    for (let g = 1; g <= gens; g++) {
      let taken = 0;
      for (let i = 0; i < hs.length; i++) taken += f[i];
      const alive = Math.max(0, 1 - taken);
      /* New mutants, each starting from one cell in the flask. */
      for (let i = 0; i < hs.length; i++) f[i] += hs[i].rate * alive;
      /* Growth. A broken cell grows (1+s) times as fast as one still doing the work. */
      let total = 0;
      const grown = [];
      for (let i = 0; i < hs.length; i++) {
        const v = f[i] * (1 + hs[i].s);
        grown.push(v);
        total += v;
      }
      const rest = Math.max(0, 1 - taken);
      total += rest;
      for (let i = 0; i < hs.length; i++) f[i] = total > 0 ? grown[i] / total : 0;
      let now = 0;
      for (let i = 0; i < hs.length; i++) now += f[i];
      working = Math.max(0, 1 - now);
      if (typeof onStep === 'function') onStep(g, working, f);
    }
    return { working: working, frequencies: f, hazards: hs };
  }

  /*
   * How many generations until half the flask has stopped doing the job. Counted by
   * running the sweep, so it cannot disagree with a passage. Returns null when the
   * construct outlasts the search (ten thousand generations is four years of daily
   * passaging; past that it is fair to call it stable).
   */
  const SEARCH = 10000;

  function halfLife(list) {
    let found = null;
    sweep(list, SEARCH, function (g, working) {
      if (found === null && working < 0.5) found = g;
    });
    return found;
  }

  /*
   * How much of the flask is still doing the job after so many days. Cheaper than a
   * half-life, because it stops at the day asked about rather than searching for one,
   * which is what a level's objective needs: it is checked on every run.
   */
  function holdsFor(ids, options, days) {
    const gens = Math.max(0, Math.round((Number(days) || 0) * GENS_PER_DAY));
    return sweep(hazards(ids, options), gens).working;
  }

  /* ----------------------------------------------------------------- the survey */

  /*
   * What the bench can tell you before you have passaged anything: the rates, the
   * half-life, a score out of a hundred, and what to do about it.
   */
  function survey(ids, options) {
    const opt = options || {};
    const list = hazards(ids, opt);
    const copies = copiesOf(ids, opt);
    const burden = burdenOf(ids, opt);
    const cost = costOf(burden, copies);
    const rate = list.reduce(function (a, h) { return a + h.rate; }, 0);
    const half = halfLife(list);
    return {
      burden: Math.round(burden * 100) / 100,
      copies: copies,
      cost: cost,
      hazards: list,
      repeats: repeatsIn(ids),
      rate: rate,
      halfLife: half,
      days: half === null ? null : Math.round(half / GENS_PER_DAY),
      score: scoreOf(half),
      grade: gradeOf(half),
      advice: advice(ids, opt, list, cost),
    };
  }

  /*
   * A score out of a hundred, from the half-life. Thirty days of passaging is the bar
   * the lab actually cares about, so that sits in the middle of the scale rather than
   * at the top of it.
   */
  function scoreOf(half) {
    if (half === null) return 100;
    const days = half / GENS_PER_DAY;
    const v = 100 * Math.min(1, Math.log10(1 + days) / Math.log10(1 + 120));
    return Math.max(0, Math.round(v));
  }

  /* The grade is read off the half-life in days, so it means the same thing always. */
  function gradeOf(half) {
    if (half === null) return 'Stable';
    const days = half / GENS_PER_DAY;
    if (days >= 90) return 'Stable';
    if (days >= 45) return 'Holds a season';
    if (days >= 20) return 'Holds a month';
    if (days >= 7) return 'Holds a week';
    return 'Gone by Friday';
  }

  /*
   * What to change, strongest first, and never more than one thing to think about at a
   * time. Each line names the thing and what it buys.
   */
  function advice(ids, options, list, cost) {
    const out = [];
    const reps = repeatsIn(ids);
    for (const r of reps.slice(0, 2)) {
      out.push('Two ' + r.name + '. Swap one for a different ' + wordFor(r.type) + '.');
    }
    if (cost > 0.14) out.push('It is expensive to carry. A quieter volume block buys years.');
    const copies = copiesOf(ids, options);
    if (copies > 1.2) out.push('A ring with fewer copies costs the cell less to keep.');
    if (!reps.length && cost <= 0.14 && copies <= 1.2) {
      const hop = (list || []).find(function (h) { return h.kind === 'hop'; });
      if (hop) out.push('Nothing left but jumping genes. Trim them out on the design board.');
    }
    if (!out.length) out.push('Nothing to fix. This one will outlive you.');
    return out;
  }

  function wordFor(type) {
    if (type === 'promoter') return 'starter';
    if (type === 'rbs') return 'volume block';
    if (type === 'terminator') return 'stop';
    if (type === 'cds') return 'gene';
    return 'part';
  }

  /* ---------------------------------------------------------------- a passage */

  function rng(seed) {
    let a = (Number.isFinite(seed) ? seed : 1) >>> 0 || 1;
    return function () {
      a += 0x6d2b79f5;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * Grow the strain for a while and see what comes back.
   *
   * cfg: { days, generations, antibiotic, mutagen, isFree, copies, seed, burden }
   *
   * Returns the fraction of the flask still doing the job, the mutation map for one
   * cell drawn out of that flask (which is what you then run on the bench), and a short
   * log of what happened and when. The map is keyed by position in ids and carries a
   * factor, exactly as engine.simulate's `mutations` option wants it.
   */
  function passage(ids, cfg) {
    const c = cfg || {};
    const gens = Number.isFinite(c.generations)
      ? Math.max(0, Math.round(c.generations))
      : Math.round(Math.max(0, c.days || 0) * GENS_PER_DAY);
    const list = hazards(ids, c);
    const log = [];
    let last = 1;
    const seen = {};
    const out = sweep(list, gens, function (g, working, f) {
      for (let i = 0; i < f.length; i++) {
        if (!seen[i] && f[i] > 0.05) {
          seen[i] = true;
          log.push({
            at: g, day: Math.round(g / GENS_PER_DAY), kind: list[i].kind,
            text: list[i].why,
          });
        }
      }
      for (const mark of [0.9, 0.5, 0.1]) {
        if (last > mark && working <= mark) {
          log.push({
            at: g, day: Math.round(g / GENS_PER_DAY), kind: 'fell',
            text: Math.round(mark * 100) + '% of the flask still doing the job.',
          });
        }
      }
      last = working;
    });

    /* Draw one cell out of the flask, in proportion to what is in it. */
    const pick = rng(Number.isFinite(c.seed) ? c.seed : 7)();
    let run = 0;
    let chosen = null;
    for (let i = 0; i < out.frequencies.length; i++) {
      run += out.frequencies[i];
      if (pick < run) { chosen = out.hazards[i]; break; }
    }

    const mutations = {};
    let lost = false;
    if (chosen) {
      if (chosen.kind === 'loss') lost = true;
      else if (chosen.where !== null) mutations[chosen.where] = chosen.factor;
      /* A repeat takes everything between its copies, not just the block it lands on. */
      if (chosen.kind === 'repeat') {
        const r = repeatsIn(ids).find(function (x) { return x.name === chosen.part; });
        if (r) for (let i = r.at[0]; i <= r.at[r.at.length - 1]; i++) mutations[i] = 0;
      }
    }

    return {
      generations: gens,
      days: Math.round((gens / GENS_PER_DAY) * 10) / 10,
      working: Math.round(out.working * 1000) / 1000,
      frequencies: out.frequencies,
      hazards: out.hazards,
      cell: chosen ? chosen.kind : 'fine',
      lost: lost,
      mutations: mutations,
      log: log,
    };
  }

  /*
   * Twelve colonies off the plate, as a screen. Each one is drawn independently, so a
   * late flask gives you mostly broken colonies and one or two that still work: that is
   * what screening is, and it is why it stops working once the sweep is finished.
   */
  function colonies(ids, cfg, count) {
    const c = cfg || {};
    const n = Number.isFinite(count) && count > 0 ? Math.round(count) : 12;
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(passage(ids, Object.assign({}, c, { seed: (c.seed || 7) * 97 + i * 7919 })));
    }
    /* Shuffled, because a plate is not sorted: the good ones are not all at the top. */
    const next = rng((c.seed || 7) * 31 + n);
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const swap = out[i];
      out[i] = out[j];
      out[j] = swap;
    }
    return out;
  }

  /* ----------------------------------------------------- directed evolution */

  /*
   * The other direction. Raise the mutation rate, then only let through the cells that
   * do more of what you want, and the population walks uphill. This is how a real
   * variant is made (Esvelt, Carlson & Liu, Nature 2011, 472:499, for the continuous
   * version of it; a morbidostat or turbidostat for the steady-pressure version:
   * Toprak et al., Nature Genetics 2012, 44:101).
   *
   * rounds of mutagenesis and selection on one part. Each round the best of the batch
   * is kept and mutagenised again, so the gain compounds and the steps get smaller:
   * most of the easy improvements in a promoter are gone after four or five rounds.
   *
   * Returns { gain, rounds: [{ round, tried, best, gain }] }. The gain goes into
   * js/registry.js as a part's `gain`, which the engine already applies.
   */
  const EVOLVE_CAP = 3.4;

  function evolve(cfg) {
    const c = cfg || {};
    const next = rng(Number.isFinite(c.seed) ? c.seed : 11);
    const rounds = Math.max(1, Math.min(8, Math.round(c.rounds || 1)));
    const tried = Math.max(4, Math.min(96, Math.round(c.batch || 24)));
    const mutagen = Math.max(1, Math.min(200, c.mutagen || 50));
    let gain = Number.isFinite(c.from) && c.from > 0 ? c.from : 1;
    const log = [];
    for (let r = 1; r <= rounds; r++) {
      /*
       * Diminishing returns, and they are real rather than a game rule: the nearer a
       * part is to the best it can be, the smaller the fraction of mutations that
       * improve it at all.
       */
      const room = Math.max(0, (EVOLVE_CAP - gain) / EVOLVE_CAP);
      let best = gain;
      for (let i = 0; i < tried; i++) {
        const hit = next() < 0.06 * room * Math.log10(mutagen + 9);
        if (!hit) continue;
        const step = 1 + next() * 0.5 * room;
        if (gain * step > best) best = gain * step;
      }
      const won = Math.min(EVOLVE_CAP, Math.round(best * 1000) / 1000);
      log.push({ round: r, tried: tried, gain: won, step: Math.round((won - gain) * 1000) / 1000 });
      gain = won;
    }
    return { gain: Math.round(gain * 100) / 100, rounds: log, cap: EVOLVE_CAP };
  }

  /*
   * A turbidostat: hold the culture at a fixed density and never stop diluting it, so
   * selection runs continuously rather than once a morning. Thirty generations a day
   * instead of six and a half, which is why the instrument exists.
   */
  const TURBIDOSTAT_GENS = 30;

  function sanitise(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const strains = Array.isArray(r.strains) ? r.strains : [];
    return {
      strains: strains.filter(function (s) {
        return s && Array.isArray(s.ids) && s.ids.length;
      }).slice(0, 8).map(function (s) {
        return {
          name: String(s.name || 'Strain').slice(0, 40),
          ids: s.ids.map(String).slice(0, 40),
          generations: Math.max(0, Math.round(Number(s.generations) || 0)),
          antibiotic: !!s.antibiotic,
          turbidostat: !!s.turbidostat,
          mutagen: Math.max(1, Math.min(200, Number(s.mutagen) || 1)),
          born: Math.max(0, Math.round(Number(s.born) || 0)),
          seed: Math.max(1, Math.round(Number(s.seed) || 7)),
        };
      }),
      evolved: Math.max(0, Math.round(Number(r.evolved) || 0)),
      passaged: Math.max(0, Math.round(Number(r.passaged) || 0)),
    };
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    GENS_PER_DAY: GENS_PER_DAY,
    TURBIDOSTAT_GENS: TURBIDOSTAT_GENS,
    POINT_RATE: POINT_RATE,
    EVOLVE_CAP: EVOLVE_CAP,
    TARGET: TARGET,
    LENGTH: LENGTH,
    blocks: blocks,
    repeatsIn: repeatsIn,
    repeatRate: repeatRate,
    costOf: costOf,
    hazards: hazards,
    sweep: sweep,
    halfLife: halfLife,
    holdsFor: holdsFor,
    survey: survey,
    scoreOf: scoreOf,
    gradeOf: gradeOf,
    passage: passage,
    colonies: colonies,
    evolve: evolve,
    sanitise: sanitise,
  };
});
