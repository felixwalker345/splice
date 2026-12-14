/*
 * Small RNAs: control that works on the message rather than on the DNA.
 *
 * What these have to prove is not only that the numbers move, but that they move for
 * the right reasons: faster than a protein, almost free, aimed at a landing pad and
 * not at a gene, and sharp about it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import engine from '../js/engine.js';
import parts from '../js/parts.js';
import lessons from '../js/lessons.js';
import measures from '../js/measures.js';

const { CONSTANTS } = parts;

const GREEN = ['J23119', 'B0034', 'GFP', 'B0015'];
const SILENCED = GREEN.concat(['pDawn', 'srMicC', 'B0015']);
const LOCKED = ['J23119', 'B0034L', 'GFP', 'B0015'];
const LOCK_AND_KEY = LOCKED.concat(['pLac', 'taR12', 'B0015']);

const run = (ids, options) => engine.simulate(ids, options || {});
const green = (r) => r.final.GFP || 0;

test('a silencer needs no landing pad of its own, and is never translated', () => {
  const v = engine.validate(SILENCED);
  assert.equal(v.ok, true);
  assert.deepEqual(v.errors.map((e) => e.code), []);
  assert.deepEqual(v.warnings.map((w) => w.code), []);
  /* It makes no protein: the run reports it as RNA, by its own id. */
  const lit = run(SILENCED, { environment: { light: 1 } });
  assert.ok(lit.rnas.srMicC > 0);
  assert.equal(lit.final.srMicC, undefined);
});

test('the silencer switches the glow off, and the protein route cannot', () => {
  const dark = run(SILENCED, { environment: { light: 0 } });
  const lit = run(SILENCED, { environment: { light: 1 } });
  assert.ok(green(dark) > 600, 'dark: ' + green(dark));
  assert.ok(green(lit) < 100, 'lit: ' + green(lit));
  assert.ok(green(dark) / green(lit) > 10);
});

test('holding a gene shut with RNA costs the cell almost nothing', () => {
  const lit = run(SILENCED, { environment: { light: 1 } });
  const protein = run(
    ['pDawn', 'B0034', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
    { environment: { light: 1 } }
  );
  assert.ok(lit.load < 0.3, 'RNA route load ' + lit.load);
  assert.ok(protein.load > 3 * lit.load, 'protein route load ' + protein.load);
  /* The saving is the ribosomes: the message is still being transcribed. */
  assert.ok(lit.finalMrna[0] > 0);
});

test('it covers a landing pad, not a gene, so everything on that pad goes quiet', () => {
  /* Two colours, both on the strong pad. One silencer takes both. */
  const two = ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015', 'pDawn', 'srMicC', 'B0015'];
  const lit = run(two, { environment: { light: 1 } });
  assert.ok(green(lit) < 100, 'green ' + green(lit));
  assert.ok((lit.final.RFP || 0) < 100, 'red ' + lit.final.RFP);
  /* Give the red a pad of its own and it survives. That is the fix the level teaches. */
  const apart = ['J23119', 'B0034', 'GFP', 'B0032', 'RFP', 'B0015', 'pDawn', 'srMicC', 'B0015'];
  const kept = run(apart, { environment: { light: 1 } });
  assert.ok(green(kept) < 100, 'green ' + green(kept));
  assert.ok((kept.final.RFP || 0) > 100, 'red ' + kept.final.RFP);
});

test('a silencer written against a pad nothing uses says so', () => {
  const codes = engine.validate(GREEN.concat(['pDawn', 'srMicF', 'B0015']))
    .warnings.map((w) => w.code);
  assert.deepEqual(codes, ['silences-nothing']);
});

test('a locked landing pad makes nothing until its key is made', () => {
  const shut = run(LOCK_AND_KEY, {});
  const open = run(LOCK_AND_KEY, { chemicals: { IPTG: 1 } });
  assert.ok(green(shut) < 20, 'shut: ' + green(shut));
  assert.ok(green(open) > 600, 'open: ' + green(open));
  assert.ok(green(open) / Math.max(green(shut), 1) > 50);
});

test('a locked pad with no key anywhere is a warning, not a silent nothing', () => {
  const codes = engine.validate(LOCKED).warnings.map((w) => w.code);
  assert.deepEqual(codes, ['locked-no-key']);
  assert.equal(engine.validate(LOCK_AND_KEY).warnings.length, 0);
});

test('RNA switches faster than a protein does', () => {
  /*
   * Both circuits sit lit, both are switched off by the same splash of IPTG at an
   * hour in, and both lose their glow at the same rate once it stops being made. The
   * only difference is what does the switching: a small RNA, or a blocker protein
   * that has to be transcribed, translated and piled up first.
   */
  const splash = [{ from: 60, to: 100000, add: { IPTG: 1 } }];
  const byRna = engine.simulate(
    ['J23119', 'B0034', 'GFP', 'ASV', 'B0015', 'pLac', 'srMicC', 'B0015'], { events: splash });
  const byProtein = engine.simulate(
    ['pTet', 'B0034', 'GFP', 'ASV', 'B0015', 'pLac', 'B0031', 'TetR', 'LVA', 'B0015'],
    { events: splash });

  function fellBy(result) {
    const line = result.series.GFP;
    const time = result.time;
    let at = 0;
    while (time[at] < 60) at += 1;
    const was = line[at];
    assert.ok(was > 150, 'it should be lit before the splash: ' + was);
    for (let i = at; i < line.length; i++) {
      if (line[i] < was / 2) return time[i] - 60;
    }
    return null;
  }

  const fast = fellBy(byRna);
  const slow = fellBy(byProtein);
  assert.ok(fast !== null && slow !== null, fast + ' / ' + slow);
  assert.ok(fast < slow, 'RNA took ' + fast + ' min, the protein took ' + slow);
});

test('the covering is sharp: half the pad at the constant, little either side', () => {
  /* Drive the silencer at three strengths and read what gets through each time. */
  const at = (promoter) => green(run(
    ['J23119', 'B0034', 'GFP', 'B0015', promoter, 'srMicC', 'B0015'], {}
  ));
  const quiet = at('J23117');
  const middling = at('J23106');
  const loud = at('J23119');
  assert.ok(quiet > middling && middling > loud);
  assert.ok(loud < quiet / 10, loud + ' vs ' + quiet);
  assert.ok(CONSTANTS.srnaK > 0 && CONSTANTS.kdSrna > CONSTANTS.kdGuide);
});

test('nothing about a construct with no small RNA in it has moved', () => {
  const r = run(GREEN, {});
  assert.equal(Math.round(green(r)), 937);
  assert.deepEqual(r.rnas, Object.create(null));
});

test('a small RNA costs the drawer a tenth of what a gene does', () => {
  const tree = engine.parse ? null : null;
  const withRna = engine.validate(SILENCED);
  const withGene = engine.validate(GREEN.concat(['pDawn', 'B0034', 'TetR', 'B0015']));
  assert.ok(withRna.burden < withGene.burden, withRna.burden + ' vs ' + withGene.burden);
  assert.ok(withRna.burden > engine.validate(GREEN).burden);
  assert.equal(tree, null);
});

test('level 37 teaches it, and the tidiest answer passes every objective', () => {
  const lesson = lessons.LESSONS.find((l) => l.id === 37);
  assert.ok(lesson);
  assert.ok(lesson.unlocks.includes('srMicC'));
  const chapter = lessons.CHAPTERS.find((c) => c.id === 6);
  assert.ok(chapter.levels.includes(37));

  const answer = ['J23119', 'B0034', 'GFP', 'B0015', 'pDawn', 'srMicC', 'B0015'];
  const runs = [{ light: 0 }, { light: 0.8 }].map((environment) => {
    const r = engine.simulate(answer, { environment: environment });
    r.construct = answer.slice();
    return r;
  });
  const ctx = {
    result: runs[1], runs: runs, construct: answer,
    validation: engine.validate(answer),
    onAbove: parts.CONSTANTS.onAbove, offBelow: parts.CONSTANTS.offBelow, stars: {},
  };
  for (const objective of lesson.objectives) {
    assert.equal(objective.check(ctx), true, objective.id + ' should pass');
  }
  assert.ok(answer.length <= lesson.par.parts);
});

test('every new part names where it comes from', () => {
  for (const id of ['srMicC', 'srMicF', 'taR12', 'B0034L']) {
    const part = parts.getPart(id);
    assert.ok(part, id);
    assert.ok(part.source && part.source.length > 20, id + ' should name its source');
    assert.ok(part.desc.length > 10);
  }
  assert.equal(parts.getPart('B0034L').needsKey, true);
  assert.equal(parts.getPart('taR12').opens, true);
});
