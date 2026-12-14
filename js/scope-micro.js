/*
 * Splice: the cell up close, as numbers. Pure functions only (no window, no document).
 *
 * The scope can zoom from the dish down to one cell, into it, and onto the strand
 * itself (js/scope-zoom.js draws that). Everything it draws is counted here from the
 * engine's own state at that moment of the run, so what you see is the true state:
 *
 *   census(input) -> { units, proteins, inducers, rings }
 *     input: { tree, levels, activities, chemicals, environment }
 *   say(thing) -> one line, never more than twelve words, about one molecule.
 *
 * A repressor on a start piece is drawn sitting there for exactly the share of the time
 * the engine's model says it holds it shut; an inducer clings to that share of the
 * repressors it pulls off; polymerases leave the start piece as often as it fires.
 */
(function (factory) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const parts = node ? require('./parts.js') : globalThis.Splice.parts;
  const engine = node ? require('./engine.js') : globalThis.Splice.engine;
  const api = factory(parts, engine);
  if (node) module.exports = api;
  else (globalThis.Splice = globalThis.Splice || {}).scopeMicro = api;
})(function (parts, engine) {
  'use strict';

  const { CONSTANTS, INDUCERS } = parts;
  /* The most beads of one protein drawn at once, and the AU at which it is about two thirds full. */
  const MAX_BEADS = 24;
  const BEAD_AU = 250;
  const MAX_SPECKS = 18;

  const clamp01 = (x) => (x > 0 ? (x < 1 ? x : 1) : 0);
  /* AU to a number of beads: more is always more, and it never runs off the page. */
  function beads(au, max) {
    const n = Math.round((max || MAX_BEADS) * (1 - Math.exp(-Math.max(0, au || 0) / BEAD_AU)));
    return au > 0.5 ? Math.max(1, n) : 0;
  }

  function inducerForBlocker(name) {
    for (const id of Object.keys(INDUCERS)) if (INDUCERS[id].blocker === name) return INDUCERS[id];
    return null;
  }

  function nameOf(part) { return (part && (part.lab || part.plain || part.id)) || 'it'; }

  /*
   * One unit's start piece: who sits on it, for what share of the time, and what is
   * clinging to them. Mirrors engine.regulation, read the other way round.
   */
  function startPiece(promoter, chemicals, blockers) {
    const reg = (promoter && promoter.regulation) || { kind: 'constitutive' };
    const chem = chemicals || {};
    const out = { kind: reg.kind, who: null, held: 0, docked: 0, inducer: null, grabbed: 0, sense: null };
    if (reg.kind === 'repressed') {
      const R = blockers[reg.blocker] || 0;
      const inducer = inducerForBlocker(reg.blocker);
      const I = inducer ? chem[inducer.id] || 0 : 0;
      const grabbed = inducer ? 1 - 1 / (1 + Math.pow(I / inducer.Ki, CONSTANTS.inducerHill)) : 0;
      const free = R * (1 - grabbed);
      out.who = reg.blocker;
      out.held = clamp01(1 - 1 / (1 + Math.pow(free / reg.K, reg.n)));
      out.inducer = inducer ? inducer.id : null;
      out.grabbed = clamp01(grabbed);
      out.blockerAU = R;
    } else if (reg.kind === 'activated') {
      const S = chem[reg.inducer] || 0;
      const x = Math.pow(S / reg.Ks, reg.n);
      out.inducer = reg.inducer;
      out.docked = clamp01(x / (1 + x));
    } else if (reg.kind === 'coactivated') {
      const A = blockers[reg.activator] || 0;
      const S = chem[reg.inducer] || 0;
      const s = Math.pow(S / reg.Ks, reg.n);
      const x = Math.pow((A * s / (1 + s)) / reg.Ka, reg.n);
      out.who = reg.activator;
      out.inducer = reg.inducer;
      out.grabbed = clamp01(s / (1 + s));
      out.docked = clamp01(x / (1 + x));
      out.blockerAU = A;
    } else if (reg.kind === 'sensed') {
      out.sense = reg.sense === 'temperature' && reg.direction === 'down' ? 'cold' : reg.sense;
    }
    return out;
  }

  /*
   * Everything in the cell at one moment. activities is each unit's firing now (null
   * before a run: nothing is read yet); levels is every protein in AU.
   */
  function census(input) {
    const tree = input.tree || { units: [] };
    const levels = input.levels || {};
    const chemicals = input.chemicals || {};
    const running = !!input.activities;
    const blockers = engine.blockerLevels(levels);
    const ring = (tree.backbones || [])[0];
    const copies = ring && typeof ring.part.copies === 'number' ? ring.part.copies : 1;
    /* dCas9 led by a guide clamps the start piece the guide names: shut = c^2 / (1 + c^2). */
    const targets = Object.create(null);
    for (const u of tree.units) for (const g of u.guides || []) for (const id of [].concat(g.target || [])) targets[id] = true;
    const c = (blockers.dCas9 || levels.dCas9 || 0) / (CONSTANTS.crisprK || 25);
    const clampShare = (c * c) / (1 + c * c);

    const units = tree.units.map(function (unit, i) {
      const promoter = unit.promoter || {};
      const pmax = promoter.pmax || 1;
      const activity = running ? input.activities[i] || 0 : 0;
      const genes = unit.genes.map(function (g) {
        return { protein: g.protein, name: nameOf(g.cds), rbs: nameOf(g.rbs), strength: g.strength || 0,
          colour: g.cds.colour || 'blocker', reporter: !!g.cds.reporter, tagged: !!g.tag };
      });
      for (const b of unit.genesWithoutRbs) {
        genes.push({ protein: b.part.protein, name: nameOf(b.part), rbs: null, strength: 0,
          colour: b.part.colour || 'blocker', reporter: !!b.part.reporter, tagged: false, stranded: true });
      }
      return Object.assign(startPiece(promoter, chemicals, blockers), {
        index: i, promoter: nameOf(promoter), stops: !!unit.terminator,
        terminator: unit.terminator ? nameOf(unit.terminator.part || unit.terminator) : null,
        firing: activity,
        /* How often a polymerase sets off, against the strongest start piece there is. */
        rate: clamp01(activity / 1.2),
        open: clamp01(activity / pmax),
        genes: genes, clamped: targets[promoter.id] ? clamp01(clampShare) : 0,
      });
    });

    /* Every protein the cell holds, the host's own blockers included. */
    const proteins = [];
    const seen = Object.create(null);
    const role = function (name) {
      for (const u of tree.units) {
        for (const g of u.genes) {
          if (g.protein !== name) continue;
          if (g.cds.blocks) return 'blocker';
          if (g.cds.activates) return 'helper';
          if (g.cds.reporter) return 'light';
        }
      }
      return 'blocker';
    };
    const colourOf = function (name) {
      for (const u of tree.units) for (const g of u.genes) if (g.protein === name) return g.cds.colour || null;
      return null;
    };
    const add = function (name, au) {
      if (seen[name] || !(au > 0.5)) return;
      seen[name] = true;
      proteins.push({ name: name, au: au, beads: beads(au), role: role(name), colour: colourOf(name) });
    };
    for (const name of Object.keys(levels)) add(name, levels[name]);
    for (const name of Object.keys(blockers)) add(name, blockers[name]);

    /* Inducers soaked in from the dish, as many as there is of them against the dose that works. */
    const inducers = [];
    for (const id of Object.keys(chemicals)) {
      const dose = chemicals[id] || 0;
      if (!(dose > 0)) continue;
      const on = (INDUCERS[id] && INDUCERS[id].onValue) || 1;
      inducers.push({ name: id, dose: dose, specks: Math.max(2, Math.round(Math.min(1.5, dose / on) * (MAX_SPECKS / 1.5))) });
    }

    return {
      running: running, units: units, proteins: proteins, inducers: inducers,
      /* Rings of the construct drawn in the cell: more copies, more rings. */
      rings: Math.max(1, Math.min(6, Math.round(3 * copies))), copies: copies,
      realCopies: ring ? ring.part.realCopies || null : '20 to 30',
    };
  }

  /* ------------------------------------------------------------------ words */

  /* A line about one thing the player tapped. Never more than twelve words. */
  function say(t) {
    const au = function (n) { return Math.round(n || 0) + ' AU'; };
    switch (t && t.kind) {
      case 'polymerase':
        return t.reading ? 'Polymerase reading ' + t.promoter + ', copying genes into a message.'
          : 'Polymerase waiting. ' + t.promoter + ' is not firing.';
      case 'runaway': return 'No stop piece: the polymerase reads on, off the end.';
      case 'message': return 'A message copied off the strand. Ribosomes read it.';
      case 'ribosome': return 'Ribosome reading the message, stringing together ' + t.protein + '.';
      case 'lost-ribosome': return 'Ribosome with nowhere to land: ' + t.protein + ' has no RBS.';
      case 'held': return t.who + ' sitting on ' + t.promoter + ', holding it shut.';
      case 'docked': return t.who + ' docked on ' + t.promoter + ', calling polymerase in.';
      case 'grabbed': return t.inducer + ' has grabbed this ' + t.who + '. It cannot hold on.';
      case 'free': return t.who + ' drifting free. ' + au(t.au) + ' in the cell.';
      case 'inducer': return t.name + ' soaked in from the dish.';
      case 'light': return t.name + ' glowing. ' + au(t.au) + ' in this cell.';
      case 'protein': return t.name + ', ' + au(t.au) + ', made from your strand.';
      case 'sensor': return t.promoter + ' feels the ' + t.sense + ' and fires with it.';
      case 'clamp': return 'dCas9, led by its guide, clamped over ' + t.promoter + '.';
      case 'ring': return 'Your strand, closed into a ring. ' + t.n + ' copies here.';
      case 'start': return t.promoter + ': where polymerase lands and starts reading.';
      case 'landing': return t.rbs + ': where ribosomes land on the message.';
      case 'gene': return t.name + ': the recipe the ribosomes follow.';
      case 'silencer': return t.name + ': a small RNA that sticks over a landing pad.';
      case 'stop': return t.terminator + ': the polymerase lets go here.';
      case 'wall': return 'The cell wall. Inducers slip through it.';
      default: return 'Cytoplasm: crowded, wet, always moving.';
    }
  }

  return { census: census, say: say, beads: beads, startPiece: startPiece, MAX_BEADS: MAX_BEADS };
});
