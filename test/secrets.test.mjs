/*
 * Tests for the secrets, the three parts nobody sells, and the hidden chapter they
 * open. Run with:  node --test
 *
 * Two things matter here. A secret must be findable: every build secret is played
 * through the real simulator, so one that cannot be met fails here rather than
 * silently never happening. And a secret must not be stumbled into: the plain answer
 * to an ordinary lesson must not trip one, or it stops being a secret.
 *
 * The hidden chapter's three levels are played the same way as chapters two and
 * three, and each is also played with the best the ordinary bench can do, to prove
 * the drawer's part is the thing that makes it possible.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import secrets from '../js/secrets.js';
import lessons from '../js/lessons.js';
import engine from '../js/engine.js';
import parts from '../js/parts.js';

const { CONSTANTS } = parts;

function viewOf(ids, chemicals) {
  const chem = chemicals || {};
  const result = engine.simulate(ids, { chemicals: chem });
  return {
    construct: ids.slice(),
    chemicals: chem,
    final: result.final,
    validation: engine.validate(ids, chem),
    outcomes: engine.outcomes(result, ids),
    burden: engine.burdenOf(engine.parse(ids).units),
  };
}

function ctxFor(ids, chemicals) {
  const chem = chemicals || {};
  const validation = engine.validate(ids, chem);
  const result = engine.simulate(ids, { chemicals: chem });
  return {
    result: Object.assign({}, result, { chemicals: chem }),
    validation: validation,
    construct: ids.slice(),
    runs: [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: ids.length,
    burden: validation.burden,
  };
}

function plays(lessonId, ids, chemicals) {
  const lesson = lessons.lessonById(lessonId);
  const ctx = ctxFor(ids, chemicals);
  return lesson.objectives.every(function (o) { return o.check(ctx); });
}

/* The answers, every one of them checked against the simulator. */
const RAINBOW = [
  'J23119', 'B0034', 'GFP', 'B0015',
  'J23119', 'B0034', 'RFP', 'B0015',
  'J23119', 'B0034', 'YFP', 'B0015',
  'J23119', 'B0034', 'CFP', 'B0015',
];
const BUSY = [
  'J23119', 'B0034', 'motA', 'B0015',
  'J23119', 'B0034', 'amilCP', 'B0015',
  'J23119', 'B0034', 'luxI', 'B0015',
];
const ECHO = ['J23119', 'B0034', 'luxI', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
const FLAT_OUT = ['J23100', 'B0034', 'sfGFP', 'B0015'];
const TWO_WAYS = [
  'J23119', 'B0034', 'eforRed', 'B0015',
  'J23119', 'B0034', 'GFP', 'B0015',
];
const SPENT = ['J23100', 'B0034', 'GFP', 'DAS', 'B0015'];

/* ------------------------------------------------------------- the record */

test('a secret is paid once and only once', () => {
  let held = secrets.sanitise(null);
  assert.equal(secrets.foundCount(held), 0);
  const first = secrets.record(held, 'echo');
  assert.equal(first.ok, true);
  assert.deepEqual(first.prize, { kind: 'coins', amount: 30 });
  held = first.record;
  assert.equal(secrets.has(held, 'echo'), true);
  const again = secrets.record(held, 'echo');
  assert.equal(again.ok, false);
  assert.equal(again.reason, 'known');
  assert.equal(secrets.record(held, 'not-a-secret').reason, 'unknown');
});

test('a mangled record leaves a player with nothing found rather than a broken page', () => {
  for (const junk of [null, 'nonsense', 42, { found: 'yes' }, { found: { nope: true } }]) {
    const out = secrets.sanitise(junk);
    assert.equal(secrets.foundCount(out), 0);
    assert.deepEqual(secrets.partsFound(out), []);
    assert.equal(secrets.chapterOpen(out), false);
  }
});

test('every secret says what it pays, and no two pay the same part', () => {
  const partsPaid = [];
  for (const secret of secrets.SECRETS) {
    assert.ok(secret.name && secret.rumour && secret.told, secret.id + ' has its words');
    assert.ok(secret.rumour.length > 20, secret.id + ' rumours rather than instructs');
    if (!secret.prize) continue;
    assert.ok(['part', 'coins', 'hat'].includes(secret.prize.kind), secret.id + ' pays something known');
    if (secret.prize.kind === 'part') {
      assert.ok(parts.getPart(secret.prize.id), secret.prize.id + ' is a real part');
      assert.equal(partsPaid.includes(secret.prize.id), false, 'one secret per part');
      partsPaid.push(secret.prize.id);
    }
  }
  assert.deepEqual(partsPaid.slice().sort(), secrets.HIDDEN_PARTS.slice().sort());
});

test('a rumour never names the part it leads to', () => {
  for (const secret of secrets.SECRETS) {
    for (const id of secrets.HIDDEN_PARTS) {
      assert.equal(secret.rumour.indexOf(id), -1, secret.id + ' keeps ' + id + ' to itself');
    }
  }
});

/* --------------------------------------------------- finding them, for real */

test('the rainbow is found by lighting four colours at once', () => {
  const found = secrets.checkRun(null, viewOf(RAINBOW));
  assert.ok(found.includes('rainbow'), 'four colours finds it');
  assert.equal(secrets.checkRun(null, viewOf(['J23119', 'B0034', 'GFP', 'B0015'])).includes('rainbow'), false);
});

test('a cell that swims, stains and calls out with the lamp off finds the red stain', () => {
  const view = viewOf(BUSY);
  assert.ok(view.outcomes.stain, 'the colony is stained');
  assert.ok(secrets.checkRun(null, view).includes('nolamp'), 'all three jobs, no light');
  /* Add a glow and it stops counting: the point is that nothing shines. */
  const lit = viewOf(BUSY.concat(['J23119', 'B0034', 'GFP', 'B0015']));
  assert.equal(secrets.checkRun(null, lit).includes('nolamp'), false);
});

test('a cell drowned in its own poison, with the antidote holding, finds the tag', () => {
  const held = ['J23119', 'B0034', 'ccdB', 'B0015', 'J23119', 'B0034', 'ccdA', 'B0015'];
  const view = viewOf(held);
  assert.equal(view.outcomes.alive, true, 'the antidote holds');
  assert.ok(view.outcomes.poison.level >= view.outcomes.poison.lethal * 2, 'and there is plenty of poison');
  assert.ok(secrets.checkRun(null, view).includes('brink'));
  /* The poison alone kills, and a cell that died finds nothing. */
  const dead = viewOf(['J23110', 'B0034', 'ccdB', 'B0015']);
  assert.equal(dead.outcomes.alive, false);
  assert.equal(secrets.checkRun(null, dead).includes('brink'), false);
});

test('a construct that does nothing, properly, finds the quiet one', () => {
  const nothing = viewOf(['J23117', 'B0033', 'GFP', 'B0015']);
  assert.equal(nothing.validation.errors.length, 0);
  assert.ok(secrets.checkRun(null, nothing).includes('ghost'));
  /* A bright one is not a quiet one. */
  assert.equal(secrets.checkRun(null, viewOf(['J23119', 'B0034', 'GFP', 'B0015'])).includes('ghost'), false);
});

test('a cell that hears its own call finds the echo', () => {
  assert.ok(secrets.checkRun(null, viewOf(ECHO)).includes('echo'));
  assert.equal(secrets.checkRun(null, viewOf(['pLux', 'B0034', 'GFP', 'B0015'])).includes('echo'), false);
});

test('a heavy construct that lives through it finds the load secret', () => {
  const heavy = [];
  for (let i = 0; i < 10; i++) heavy.push('J23119', 'B0034', 'GFP', 'B0015');
  const view = viewOf(heavy);
  assert.ok(view.burden >= 10, 'ten stretches is a real load: ' + view.burden.toFixed(2));
  assert.ok(secrets.checkRun(null, view).includes('tower'));
});

test('passing an ordinary lesson finds no secret by accident', () => {
  const plain = [
    ['J23119', 'B0034', 'GFP', 'B0015'],
    ['J23106', 'B0034', 'GFP', 'B0015'],
    ['pLac', 'B0034', 'GFP', 'B0015'],
    ['J23119', 'B0034', 'amilCP', 'B0015'],
    ['J23119', 'B0031', 'GFP', 'LVA', 'B0015'],
    ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
  ];
  for (const ids of plain) {
    for (const chem of [{}, { IPTG: 1 }]) {
      assert.deepEqual(secrets.checkRun(null, viewOf(ids, chem)), [],
        ids.join(' ') + ' is an ordinary answer and finds nothing');
    }
  }
});

test('a secret already found is not offered again', () => {
  const held = secrets.record(null, 'rainbow').record;
  assert.deepEqual(secrets.checkRun(held, viewOf(RAINBOW)), []);
});

/* ------------------------------------------------------- the hidden chapter */

test('the drawer opens on holding all three parts, and not before', () => {
  let held = secrets.sanitise(null);
  assert.equal(secrets.chapterOpen(held), false);
  held = secrets.record(held, 'rainbow').record;
  held = secrets.record(held, 'nolamp').record;
  assert.equal(secrets.chapterOpen(held), false, 'two of three is not enough');
  const last = secrets.record(held, 'brink');
  assert.equal(last.opensChapter, true, 'the third one says so');
  assert.equal(secrets.chapterOpen(last.record), true);
  assert.deepEqual(secrets.partsFound(last.record).slice().sort(), secrets.HIDDEN_PARTS.slice().sort());
});

test('coins and hats do not open the drawer', () => {
  let held = secrets.sanitise(null);
  for (const id of ['echo', 'ghost', 'tower', 'logo', 'ode']) held = secrets.record(held, id).record;
  assert.equal(secrets.foundCount(held), 5);
  assert.equal(secrets.chapterOpen(held), false);
  assert.equal(secrets.hatFound(held), secrets.HIDDEN_HAT);
});

test('the hidden chapter is marked secret, and is the only one that is', () => {
  const secret = lessons.CHAPTERS.filter(function (c) { return c.secret; });
  assert.equal(secret.length, 1);
  assert.deepEqual(secret[0].levels.slice(), [21, 22, 23]);
  assert.equal(secret[0].starsNeeded, 0, 'finding it was the price');
  assert.equal(lessons.bossOf(secret[0].id), null, 'a drawer has no finale');
});

test('each hidden level grants the part it is about', () => {
  const wanted = { 21: 'J23100', 22: 'eforRed', 23: 'DAS' };
  for (const id of Object.keys(wanted)) {
    const lesson = lessons.lessonById(Number(id));
    assert.ok(lesson.unlocks.includes(wanted[id]), id + ' grants ' + wanted[id]);
  }
});

test('the drawer levels can be solved with the drawer parts', () => {
  assert.ok(plays(21, FLAT_OUT), 'flat out');
  assert.ok(plays(22, TWO_WAYS), 'red by day');
  assert.ok(plays(23, SPENT), 'all work, nothing to show');
});

test('the ordinary bench cannot reach them', () => {
  /* The brightest single stretch the shop and the lessons can build. */
  assert.equal(plays(21, ['J23119', 'B0034', 'sfGFP', 'B0015']), false, 'the bench stops short');
  /* Two stretches reach the light and fail the load, which is the point of the level. */
  assert.equal(plays(21, ['J23119', 'B0034', 'sfGFP', 'B0015', 'J23119', 'B0034', 'sfGFP', 'B0015']), false);
  /* The blue stain is the only other pigment, and it is the wrong colour. */
  assert.equal(plays(22, ['J23119', 'B0034', 'amilCP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015']), false);
  /* Every tag on the bench leaves too much behind. */
  for (const tag of ['LVA', 'AAV', 'ASV']) {
    assert.equal(plays(23, ['J23119', 'B0034', 'GFP', tag, 'B0015']), false, tag + ' is too gentle');
  }
});

test('the drawer parts are hidden until they are found', () => {
  for (const id of secrets.HIDDEN_PARTS) {
    const part = parts.getPart(id);
    assert.ok(part, id + ' exists');
    assert.equal(part.secret, true);
    assert.equal(part.unlockedIn, null, id + ' is granted by no lesson in the ordinary run of things');
    assert.equal(parts.isHidden(part), true);
  }
});

test('the board shows a rumour before, and what you did after', () => {
  const before = secrets.board(null);
  assert.equal(before.length, secrets.SECRETS.length);
  for (const row of before) {
    assert.equal(row.found, false);
    assert.equal(row.name, null, 'an unfound secret keeps its name');
    assert.ok(row.line.length > 20, 'and shows its rumour instead');
  }
  const after = secrets.board(secrets.record(null, 'ode').record);
  const ode = after.find(function (r) { return r.id === 'ode'; });
  assert.equal(ode.found, true);
  assert.equal(ode.name, 'The name on the door');
  assert.deepEqual(ode.prize, { kind: 'coins', amount: 50 });
});

test('the buttery gossips about a secret still to find, a new one where it can', () => {
  const all = secrets.SECRETS.map((s) => s.id);
  const g = secrets.gossip(null, all.slice(1), 0);
  assert.equal(g.id, all[0], 'prefers the one no note has told you about');
  const found = { found: Object.fromEntries(all.map((id) => [id, true])) };
  assert.equal(secrets.gossip(found, [], 3), null, 'nothing to say once all are found');
  assert.ok(secrets.gossip(null, all, 5), 'still says something when every rumour is already heard');
});
