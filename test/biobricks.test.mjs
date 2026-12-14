/*
 * Tests for the parts added in the library pass: the rest of the Anderson always-on
 * family, a barely-there landing pad, a middling stopper, brighter and dimmer
 * reporters, the DAPG switch, and the quorum switch, which needs a helper the cell
 * does not make. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import parts from '../js/parts.js';
import engine from '../js/engine.js';
import lessons from '../js/lessons.js';
import labbook from '../js/labbook.js';
import creature from '../js/creature.js';
import challenges from '../js/challenges.js';
import secrets from '../js/secrets.js';
import phage from '../js/phage.js';
import recorder from '../js/recorder.js';

const final = (ids, chemicals) => engine.simulate(ids, { chemicals: chemicals || {} }).final;
const codes = (ids) => engine.validate(ids).warnings.map((w) => w.code);

/* ------------------------------------------------------------- the library */

test('every part the player can see has a way of reaching their hand', () => {
  const granted = lessons.unlockedThrough(99);
  for (const part of parts.PARTS) {
    if (part.shown === false) continue;
    if (part.secret) {
      assert.equal(part.unlockedIn, null, part.id + ' is secret, so no lesson owns it');
      assert.ok(secrets.HIDDEN_PARTS.includes(part.id), part.id + ' should be a secret prize');
    } else if (part.wild) {
      assert.equal(part.unlockedIn, null, part.id + ' is wild, so no lesson owns it');
      assert.ok(part.found, part.id + ' should name the strain that carries it');
      assert.ok(part.source, part.id + ' should name where in the living world it comes from');
    } else if (part.clinical) {
      assert.equal(part.unlockedIn, null, part.id + ' is clinical, so no lesson owns it');
      assert.ok(part.source, part.id + ' should name the work it comes out of');
    } else if (part.phage) {
      assert.equal(part.unlockedIn, null, part.id + ' comes with the outbreak, so no lesson owns it');
      assert.ok(
        phage.KIT_PARTS.includes(part.id) || phage.SPACER_PARTS.includes(part.id),
        part.id + ' should be in the outbreak kit or cut from the phage plate'
      );
      assert.ok(part.source, part.id + ' should name where in the living world it comes from');
    } else if (part.recorder) {
      assert.equal(part.unlockedIn, null, part.id + ' is a recorder part, so no lesson owns it');
      assert.ok(recorder.RECORDER_PARTS.includes(part.id), part.id + ' should be a recorder part');
      assert.ok(part.source, part.id + ' should name the work it comes from');
    } else if (part.collectable) {
      assert.equal(part.unlockedIn, null, part.id + ' is collectable, so no lesson owns it');
      assert.ok(challenges.COLLECTABLES.includes(part.id), part.id + ' should be in the album');
    } else {
      assert.ok(granted.includes(part.id), part.id + ' is granted by no lesson');
    }
  }
});

test('every chemical is granted by the lesson it names', () => {
  for (const id of Object.keys(parts.INDUCERS)) {
    const chem = parts.INDUCERS[id];
    if (chem.wild || chem.clinical) {
      assert.equal(chem.unlockedIn, null, id + ' comes with a strain or a case, not a lesson');
      continue;
    }
    const lesson = lessons.LESSONS.find((l) => (l.chemicals || []).includes(id));
    assert.ok(lesson, id + ' is granted by no lesson');
    assert.equal(lesson.id, chem.unlockedIn, id + ' names the lesson that grants it');
  }
});

test('the new always-on promoters fill the gaps in the family, strongest to weakest', () => {
  const family = parts.PARTS
    .filter((p) => p.type === 'promoter' && p.regulation.kind === 'constitutive')
    .map((p) => p.pmax);
  assert.equal(new Set(family).size, family.length, 'no two share a strength');
  assert.ok(family.length >= 10, 'the family is worth choosing from');
  /* Every step from the strongest down is at most a halving, so tuning is smooth. */
  const sorted = family.slice().sort((a, b) => b - a);
  for (let i = 1; i < sorted.length - 1; i++) {
    assert.ok(sorted[i] >= sorted[i - 1] / 4, sorted[i - 1] + ' to ' + sorted[i] + ' is a cliff');
  }
});

/* ----------------------------------------------------------- brightness */

test('a brighter reporter gives more light for the same reading, and a dimmer one less', () => {
  const base = final(['J23119', 'B0034', 'GFP', 'B0015']).GFP;
  const bright = final(['J23119', 'B0034', 'sfGFP', 'B0015']).sfGFP;
  const cherry = final(['J23119', 'B0034', 'mCherry', 'B0015']).mCherry;
  const blue = final(['J23119', 'B0034', 'BFP', 'B0015']).BFP;
  assert.ok(Math.abs(bright / base - 1.5) < 0.001, 'sfGFP is half again as bright');
  assert.ok(Math.abs(cherry / base - 1.4) < 0.001, 'mCherry is 1.4 times as bright');
  assert.ok(Math.abs(blue / base - 0.8) < 0.001, 'BFP is dimmer');
});

test('brightness is light, not load: the cell carries the same weight either way', () => {
  const plain = engine.validate(['J23119', 'B0034', 'GFP', 'B0015']).burden;
  const bright = engine.validate(['J23119', 'B0034', 'sfGFP', 'B0015']).burden;
  assert.equal(bright, plain);
});

test('the parts that were here before are untouched', () => {
  /* The pinned figure from lesson one: the strong starter and the strong landing pad. */
  assert.equal(Math.round(final(['J23119', 'B0034', 'GFP', 'B0015']).GFP), 937);
  assert.equal(Math.round(final(['J23106', 'B0034', 'GFP', 'B0015']).GFP), 375);
});

test('the integrator and the direct solution agree about a brighter reporter', () => {
  const ids = ['J23106', 'B0032', 'mCherry', 'B0015'];
  const run = engine.simulate(ids, { tEnd: 2000 }).final.mCherry;
  const direct = engine.analyticSteadyState(ids).final.mCherry;
  assert.ok(Math.abs(run - direct) / direct < 0.01, run + ' against ' + direct);
});

/* --------------------------------------------------------- the DAPG switch */

test('the DAPG switch is wide open until the circuit makes PhlF, and DAPG opens it again', () => {
  const open = final(['pPhlF', 'B0034', 'GFP', 'B0015']).GFP;
  const shut = ['J23117', 'B0032', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'GFP', 'B0015'];
  assert.ok(open > engine.CONSTANTS.onAbove, 'open on its own: ' + open);
  assert.ok(final(shut).GFP < engine.CONSTANTS.offBelow, 'PhlF shuts it');
  assert.ok(final(shut, { DAPG: 1.0 }).GFP > engine.CONSTANTS.onAbove, 'DAPG opens it');
});

test('DAPG is a fourth channel: it does not touch the other three switches', () => {
  const dry = final(['pLac', 'B0034', 'GFP', 'B0015']).GFP;
  assert.equal(final(['pLac', 'B0034', 'GFP', 'B0015'], { DAPG: 2.0 }).GFP, dry);
});

/* ------------------------------------------------------- the quorum switch */

test('the quorum switch needs the helper and the signal together', () => {
  const circuit = ['J23119', 'B0031', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  const off = engine.CONSTANTS.offBelow;
  const on = engine.CONSTANTS.onAbove;
  /* Not nothing: a quorum promoter fires now and then on its own (its leak). Not light. */
  const alone = final(['pLux', 'B0034', 'GFP', 'B0015'], { AHL: 0.5 }).GFP;
  assert.ok(alone > 0 && alone < off / 5, 'no helper, no light: ' + alone);
  assert.ok(final(circuit).GFP < off, 'helper without signal stays dark');
  assert.ok(final(circuit, { AHL: 0.5 }).GFP > on, 'helper with signal lights up');
});

test('a quorum promoter with nothing to open it is warned about, not silently dark', () => {
  assert.ok(codes(['pLux', 'B0034', 'GFP', 'B0015']).includes('no-activator'));
  const made = ['J23119', 'B0031', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  assert.ok(!codes(made).includes('no-activator'), 'the circuit makes its own helper');
  /* The warning points at the promoter, so the interface can mark it. */
  const warning = engine.validate(['pLux', 'B0034', 'GFP', 'B0015']).warnings
    .find((w) => w.code === 'no-activator');
  assert.deepEqual(warning.indices, [0]);
  assert.ok(engine.validate(['pLux', 'B0034', 'GFP', 'B0015']).ok, 'a warning never blocks a run');
});

test('the host makes none of the two new regulators, and says so', () => {
  assert.equal(parts.HOST.regulators.PhlF, 0);
  assert.equal(parts.HOST.regulators.LuxR, 0);
  assert.equal(parts.HOST.notes.length, parts.HOST.plainNotes.length);
});

/* ------------------------------------------------- the book and the album */

test('every new part and chemical has a lab book page that quotes the model', () => {
  for (const id of ['J23110', 'J23111', 'J23114', 'J23116', 'B0033', 'B0011',
    'sfGFP', 'BFP', 'PhlF', 'LuxR', 'pPhlF', 'pLux', 'DAPG', 'AHL']) {
    const page = labbook.getPage(id);
    assert.ok(page, id + ' has no page');
    assert.ok(page.body.join(' ').length > 40, id + ' says too little');
  }
  assert.match(labbook.getPage('pLux').body.join(' '), /LuxR/);
  assert.match(labbook.getPage('AHL').body.join(' '), /LuxR/);
  assert.match(labbook.getPage('sfGFP').body.join(' '), /1\.50/);
  assert.match(labbook.getPage('B0033').body.join(' '), /0\.02/);
});

test('the collectable parts stay out of the book, because the album is their page', () => {
  for (const id of challenges.COLLECTABLES) assert.equal(labbook.getPage(id), null, id);
});

test('the two new collectables can drop', () => {
  const owned = Object.create(null);
  for (const id of challenges.COLLECTABLES) {
    if (id !== 'mCherry' && id !== 'J23113') owned[id] = true;
  }
  assert.equal(challenges.drop(owned, () => 0), 'mCherry');
  assert.equal(challenges.drop(owned, () => 0.99), 'J23113');
  /* And once both are owned the album is full, so nothing drops. */
  owned.mCherry = true;
  owned.J23113 = true;
  assert.equal(challenges.drop(owned, () => 0), null);
});

/* ------------------------------------------------------------- creatures */

test('a blue reporter makes a blue creature, and the bestiary has room for it', () => {
  const ids = ['J23119', 'B0034', 'BFP', 'B0015'];
  const c = creature.describe(engine.simulate(ids), ids);
  assert.equal(c.colour, 'blue');
  assert.match(c.lines[0], /Glows blue/);
  assert.ok(creature.TYPES.some((t) => t.colour === 'blue'), 'blue creatures are collectable');
  assert.ok(creature.TYPES.find((t) => t.id === creature.typeOf(c)), 'its type is in the book');
});

test('blue with green is a mixed creature, worn as stripes', () => {
  const ids = ['J23119', 'B0034', 'BFP', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  const c = creature.describe(engine.simulate(ids), ids);
  assert.equal(c.colour, 'mixed');
  assert.deepEqual(c.colours.slice().sort(), ['blue', 'green']);
});
