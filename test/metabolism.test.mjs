/*
 * The factory: the pathway solver, and chapter eight's levels solved against it.
 * Run with: node --test
 *
 * The first half tests the model on its own (a chain joins up, a branch splits, a hole
 * shows as a pile-up, a pile-up poisons). The second half builds the answer each
 * level's hints point at, runs it through the real simulator, and checks the real
 * objectives, so a level that cannot be solved fails here and not in front of a player.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import metabolism from '../js/metabolism.js';
import engine from '../js/engine.js';
import lessons from '../js/lessons.js';
import parts from '../js/parts.js';

const { METABOLITES, CONSTANTS } = parts;

/* An enzyme at a level, in the shape engine.outcomes() hands over. */
function enzyme(id, level) {
  const part = parts.getPart(id);
  return { part: id, protein: part.protein, kind: 'enzyme', effect: part.effect, level: level };
}

function batch(enzymes, chemicals, minutes) {
  return metabolism.batch({ enzymes: enzymes, chemicals: chemicals || {}, minutes: minutes || CONSTANTS.tEnd });
}

/* ------------------------------------------------------------- the model */

test('a cell with no enzyme in it runs no factory at all', () => {
  const run = batch([]);
  assert.equal(run.ran, false);
  assert.equal(run.products.length, 0);
  assert.equal(run.main, null);
});

test('the five steps join themselves up into a chain, with nothing naming the pathway', () => {
  const run = batch(
    ['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 500)),
    { tryptophan: 1 },
  );
  assert.equal(run.main.id, 'violacein');
  assert.ok(run.main.made > 100, run.main.made + ' AU of violacein');
  assert.ok(run.purity > 0.7, 'mostly the one dye: ' + run.purity);
  /* And the chain it drew is the real order, start to finish. */
  const chain = metabolism.chainOf(run.flow);
  assert.deepEqual(
    chain.filter((id) => ['trp', 'ipa', 'dimer', 'pdv', 'pv', 'violacein'].includes(id)),
    ['trp', 'ipa', 'dimer', 'pdv', 'pv', 'violacein'],
  );
});

test('taking the fourth step out sends the fork the other way', () => {
  const run = batch(
    ['vioA', 'vioB', 'vioE', 'vioC'].map((id) => enzyme(id, 500)),
    { tryptophan: 1 },
  );
  assert.equal(run.main.id, 'deoxyviolacein');
  assert.equal(metabolism.madeOf(run, 'violacein'), 0);
  assert.ok(run.purity > 0.85, 'and the batch is clean: ' + run.purity);
});

test('with neither of the last two steps the core turns to waste by itself', () => {
  const run = batch(['vioA', 'vioB', 'vioE'].map((id) => enzyme(id, 500)), { tryptophan: 1 });
  assert.equal(run.main.id, 'prodeoxy');
  assert.ok(run.main.worth < 2, 'and nobody buys it');
});

test('a hole in the chain shows as the molecule in front of it piling up', () => {
  const run = batch(
    ['vioA', 'vioB', 'vioD', 'vioC'].map((id) => enzyme(id, 500)),
    { tryptophan: 1 },
  );
  assert.equal(run.products.length, 0);
  assert.deepEqual(run.blocked.map((b) => b.id), ['dimer']);
});

test('the branch at the fork splits in proportion, not all one way', () => {
  const both = batch(
    ['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 500)),
    { tryptophan: 1 },
  );
  assert.ok(metabolism.madeOf(both, 'violacein') > 0);
  assert.ok(metabolism.madeOf(both, 'deoxyviolacein') > 0, 'the side route still gets a share');
  /* Quietening the fifth step starves the side route faster than the main one. */
  const quiet = batch(
    [enzyme('vioA', 500), enzyme('vioB', 500), enzyme('vioE', 500), enzyme('vioD', 500), enzyme('vioC', 120)],
    { tryptophan: 1 },
  );
  assert.ok(metabolism.shareOf(quiet, 'violacein') > metabolism.shareOf(both, 'violacein'));
});

test('a reactive molecule left to pile up poisons the cell and the yield falls', () => {
  const balanced = batch(
    ['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 400)),
    { tryptophan: 1 },
  );
  const lopsided = batch(
    [enzyme('vioA', 900), enzyme('vioB', 30), enzyme('vioE', 400), enzyme('vioD', 400), enzyme('vioC', 400)],
    { tryptophan: 1 },
  );
  assert.equal(balanced.toxic.length, 0);
  assert.deepEqual(lopsided.toxic.map((t) => t.id), ['ipa']);
  assert.ok(lopsided.throttle < 0.6, 'the sick cell is working at ' + lopsided.throttle);
  assert.ok(
    metabolism.madeOf(lopsided, 'violacein') < metabolism.madeOf(balanced, 'violacein') / 4,
    'and makes a fraction of the dye',
  );
});

test('feeding the dish raises the yield, and nothing else does it for free', () => {
  const fed = batch(['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 500)), { tryptophan: 2 });
  const hungry = batch(['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 500)), {});
  assert.ok(fed.main.made > hungry.main.made * 2, fed.main.made + ' vs ' + hungry.main.made);
});

test('two chains off one feedstock compete for it', () => {
  const alone = batch([enzyme('tnaA', 500), enzyme('FMO', 500)], { tryptophan: 1 });
  const shared = batch(
    [enzyme('tnaA', 500), enzyme('FMO', 500)].concat(
      ['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 500)),
    ),
    { tryptophan: 1 },
  );
  assert.ok(metabolism.madeOf(shared, 'indigo') < metabolism.madeOf(alone, 'indigo'));
  assert.ok(metabolism.madeOf(shared, 'violacein') > 0, 'and the other chain got its share');
});

test('a product another enzyme takes on is not counted twice', () => {
  const red = batch(['crtE', 'crtB', 'crtI'].map((id) => enzyme(id, 500)));
  const orange = batch(['crtE', 'crtB', 'crtI', 'crtY'].map((id) => enzyme(id, 500)));
  assert.equal(metabolism.shareOf(red, 'lycopene'), 1);
  assert.ok(metabolism.shareOf(orange, 'carotene') > 0.6);
  assert.ok(
    Math.abs(orange.total - (metabolism.madeOf(orange, 'lycopene') + metabolism.madeOf(orange, 'carotene'))) < 0.01,
    'the lot adds up',
  );
});

test('the same batch twice is the same batch: nothing random in it', () => {
  const once = batch(['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 410)), { tryptophan: 0.7 });
  const twice = batch(['vioA', 'vioB', 'vioE', 'vioD', 'vioC'].map((id) => enzyme(id, 410)), { tryptophan: 0.7 });
  assert.equal(once.main.made, twice.main.made);
  assert.equal(once.purity, twice.purity);
});

test('every enzyme in the library points at molecules the factory knows', () => {
  const enzymes = parts.PARTS.filter((p) => p.effect && p.effect.kind === 'enzyme');
  assert.ok(enzymes.length >= 11);
  for (const part of enzymes) {
    for (const job of [part.effect, part.effect.also].filter(Boolean)) {
      assert.ok(METABOLITES[job.from], part.id + ' takes an unknown molecule: ' + job.from);
      assert.ok(METABOLITES[job.to], part.id + ' makes an unknown molecule: ' + job.to);
      assert.ok(job.kcat > 0 && job.km > 0, part.id + ' has no kinetics');
    }
    assert.ok(part.source, part.id + ' names no source (rule 20)');
  }
});

test('every molecule the chains can reach is a product or has a step out of it', () => {
  const steps = metabolism.reactions(
    parts.PARTS.filter((p) => p.effect && p.effect.kind === 'enzyme').map((p) => enzyme(p.id, 500)),
  );
  for (const id of Object.keys(METABOLITES)) {
    const m = METABOLITES[id];
    if (m.product || m.supply) continue;
    assert.ok(
      steps.some((s) => s.from === id),
      id + ' is a dead end nothing can empty',
    );
  }
});

/* --------------------------------------------------- chapter eight solved */

const UNIT = (promoter, rbs, gene) => [promoter, rbs, gene, 'B0015'];

/* The answers the hints point at. */
const ANSWERS = {
  35: {
    ids: [].concat(
      UNIT('J23119', 'B0034', 'vioA'),
      UNIT('J23119', 'B0034', 'vioB'),
      UNIT('J23119', 'B0034', 'vioE'),
      UNIT('J23119', 'B0034', 'vioD'),
      UNIT('J23119', 'B0034', 'vioC'),
    ),
    chemicals: { tryptophan: 1 },
  },
  36: {
    ids: [].concat(
      UNIT('J23119', 'B0034', 'vioA'),
      UNIT('J23119', 'B0034', 'vioB'),
      UNIT('J23119', 'B0034', 'vioE'),
      UNIT('J23119', 'B0034', 'vioC'),
    ),
    chemicals: { tryptophan: 1 },
  },
  37: {
    ids: [].concat(
      UNIT('J23119', 'B0034', 'vioA'),
      UNIT('J23119', 'B0034', 'vioB'),
      UNIT('J23119', 'B0034', 'vioE'),
      UNIT('J23119', 'B0034', 'vioD'),
      UNIT('J23119', 'B0034', 'vioC'),
    ),
    chemicals: { tryptophan: 1 },
  },
  38: {
    ids: [].concat(
      UNIT('J23119', 'B0034', 'tnaA'),
      UNIT('J23119', 'B0034', 'FMO'),
      UNIT('J23119', 'B0034', 'vioA'),
      UNIT('J23119', 'B0034', 'vioB'),
      UNIT('J23119', 'B0034', 'vioE'),
      UNIT('J23119', 'B0034', 'vioD'),
      UNIT('J23119', 'B0034', 'vioC'),
    ),
    chemicals: { tryptophan: 2 },
  },
  39: {
    ids: [].concat(
      UNIT('J23119', 'B0034', 'crtE'),
      UNIT('J23119', 'B0034', 'crtB'),
      UNIT('J23119', 'B0034', 'crtI'),
      UNIT('J23119', 'B0032', 'crtY'),
    ),
    chemicals: {},
  },
  107: {
    ids: ['J23119', 'B0034', 'vioA', 'J23119', 'B0034', 'vioB', 'J23119', 'B0034', 'vioE',
      'J23119', 'B0034', 'vioD', 'J23119', 'B0032', 'vioC', 'B0015'],
    chemicals: { tryptophan: 2 },
  },
};

function ctxFor(ids, chemicals) {
  const options = { chemicals: chemicals || {} };
  const validation = engine.validate(ids);
  const result = engine.simulate(ids, options);
  return {
    result: Object.assign({}, result, { chemicals: options.chemicals, construct: ids.slice() }),
    validation: validation,
    construct: ids.slice(),
    runs: [{ construct: ids.slice(), chemicals: options.chemicals, final: Object.assign({}, result.final) }],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

for (const id of Object.keys(ANSWERS).map(Number)) {
  test('level ' + id + ' is solved by the answer its hints point at', () => {
    const answer = ANSWERS[id];
    const ctx = ctxFor(answer.ids, answer.chemicals);
    const lesson = lessons.lessonById(id);
    for (const objective of lesson.objectives) {
      assert.ok(
        objective.check(ctx),
        'level ' + id + ' objective ' + objective.id + ' missed: ' + objective.progress(ctx),
      );
    }
    assert.equal(ctx.validation.errors.length, 0, 'and the build is legal');
  });
}

test('the chapter sits behind chapter seven and every enzyme it grants is granted once', () => {
  const eight = lessons.CHAPTERS.find((c) => c.id === 8);
  assert.equal(eight.after, 106);
  assert.deepEqual(eight.levels.slice(), [35, 36, 37, 38, 39]);
  const granted = [];
  for (const id of eight.levels.concat([eight.boss])) {
    granted.push(...lessons.lessonById(id).unlocks);
  }
  const enzymes = parts.PARTS.filter((p) => p.effect && p.effect.kind === 'enzyme').map((p) => p.id);
  assert.deepEqual(granted.slice().sort(), enzymes.slice().sort());
  assert.equal(new Set(granted).size, granted.length, 'and no part is handed out twice');
});

test('the seeded pile-up in level 37 really is poisoned before it is mended', () => {
  const lesson = lessons.lessonById(37);
  const ctx = ctxFor(lesson.seed.slice(), {});
  const what = engine.outcomes(ctx.result, lesson.seed.slice());
  assert.ok(what.factory.toxic.length > 0, 'the level starts broken');
  const objective = lesson.objectives.find((o) => o.id === 'nothing-over');
  assert.equal(objective.check(ctx), false);
  assert.ok(lesson.nudge(ctx).includes('Imine'));
});

test('the pathway solver touches no browser globals and leans only on the parts library', async () => {
  const { readFileSync } = await import('node:fs');
  const raw = readFileSync(new URL('../js/metabolism.js', import.meta.url), 'utf8');
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false);
  assert.equal(/\bwindow\b/.test(source), false);
  const requires = source.match(/require\((['"])(.*?)\1\)/g) || [];
  assert.deepEqual(requires, ["require('./parts.js')"]);
});
