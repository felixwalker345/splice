/*
 * What a circuit does besides glow: a motor, a pigment, a call between cells, and a
 * poison. Run with:  node --test
 *
 * The numbers here are the ones the levels will be built on, so they are checked
 * against the simulator rather than asserted from memory.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../js/engine.js');
const parts = require('../js/parts.js');
const creature = require('../js/creature.js');

const run = (ids, chemicals) => engine.simulate(ids, { chemicals: chemicals || {} });
const out = (ids, chemicals) => engine.outcomes(run(ids, chemicals), ids);

/* ---------------------------------------------------------------- parts */

test('every effect part names a kind the engine knows', () => {
  /* 'record' is read off a finished run by js/recorder.js rather than inside the
     equations, which is why it is not in engine.outcomes. */
  const known = ['motility', 'tumble', 'pigment', 'scent', 'signal', 'toxin', 'antidote', 'lumen',
    'dose', 'nuclease', 'restriction', 'methylase', 'record', 'enzyme'];
  const withEffect = parts.PARTS.filter((p) => p.effect);
  assert.ok(withEffect.length >= 5);
  for (const part of withEffect) {
    assert.equal(part.type, 'cds', part.id + ' carries an effect but is not a gene');
    assert.ok(known.includes(part.effect.kind), part.id + ' has an unknown effect');
    assert.equal(part.reporter, false, part.id + ' does something, so it is not a reporter');
  }
});

test('an antidote names a toxin that exists', () => {
  const proteins = parts.PARTS.filter((p) => p.effect && p.effect.kind === 'toxin')
    .map((p) => p.protein);
  for (const part of parts.PARTS.filter((p) => p.effect && p.effect.kind === 'antidote')) {
    assert.ok(proteins.includes(part.effect.against), part.id + ' guards against nothing');
  }
});

/* --------------------------------------------------------------- motion */

test('a motor gene makes the cell swim, and nothing else does', () => {
  const motor = out(['J23119', 'B0034', 'motA', 'B0015']);
  assert.equal(motor.swim, 1);
  assert.ok(motor.motor > 900);
  assert.equal(out(['J23119', 'B0034', 'GFP', 'B0015']).swim, 0);
});

test('a weak motor only half drives the cell', () => {
  const weak = out(['J23117', 'B0031', 'motA', 'B0015']);
  assert.ok(weak.swim > 0 && weak.swim < 0.1, 'swim was ' + weak.swim);
});

test('a motor gives back what the load took', () => {
  const heavy = ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015'];
  const still = creature.describe(run(heavy), heavy);
  const driven = heavy.concat(['J23119', 'B0034', 'motA', 'B0015']);
  const moving = creature.describe(run(driven), driven);
  assert.ok(moving.swim > still.swim, still.swim + ' -> ' + moving.swim);
  assert.equal(moving.motor > 0.9, true);
});

/* -------------------------------------------------------------- pigment */

test('a pigment gene stains the colony, with no lamp needed', () => {
  const stain = out(['J23119', 'B0034', 'amilCP', 'B0015']).stain;
  assert.equal(stain.colour, 'blue');
  assert.equal(stain.strength, 1);
  assert.equal(out(['J23119', 'B0034', 'GFP', 'B0015']).stain, null);
});

test('a stain is not a glow', () => {
  const ids = ['J23119', 'B0034', 'amilCP', 'B0015'];
  const beast = creature.describe(run(ids), ids);
  assert.equal(beast.colour, 'none');
  assert.equal(beast.stain, 'blue');
  assert.ok(beast.lines.some((l) => /Stained blue/.test(l)));
});

/* ------------------------------------------------------------ signalling */

test('a calling gene builds the crowd signal up by itself', () => {
  const ids = ['J23119', 'B0034', 'luxI', 'B0015'];
  const result = run(ids);
  assert.ok(result.signals.AHL > 0.7 && result.signals.AHL < 0.9, 'signal was ' + result.signals.AHL);
});

test('the caller and the helper together light the cell, with nothing poured in', () => {
  const quorum = ['J23119', 'B0034', 'luxI', 'B0015', 'J23119', 'B0032', 'LuxR', 'B0015',
    'pLux', 'B0034', 'GFP', 'B0015'];
  assert.equal(run(quorum).state.GFP, 'on');

  /* The helper on its own hears nothing, so the switch stays shut. */
  const helperOnly = ['J23119', 'B0032', 'LuxR', 'B0015', 'pLux', 'B0034', 'GFP', 'B0015'];
  assert.equal(run(helperOnly).state.GFP, 'off');
});

test('the call adds to what was poured in rather than replacing it', () => {
  const ids = ['J23119', 'B0034', 'luxI', 'B0015'];
  const alone = run(ids).signals.AHL;
  const topped = run(ids, { AHL: 0.5 }).signals.AHL;
  /* The slider is not in the cell's books, so what it makes is unchanged... */
  assert.ok(Math.abs(alone - topped) < 1e-9);
  /* ...but the promoter sees both at once. */
  const gate = ['J23119', 'B0031', 'luxI', 'B0015', 'J23119', 'B0032', 'LuxR', 'B0015',
    'pLux', 'B0034', 'GFP', 'B0015'];
  assert.ok(run(gate, { AHL: 0.5 }).final.GFP > run(gate).final.GFP);
});

test('a call behind a switch waits for the chemical', () => {
  const ids = ['pLac', 'B0034', 'luxI', 'B0015', 'J23119', 'B0032', 'LuxR', 'B0015',
    'pLux', 'B0034', 'GFP', 'B0015'];
  assert.equal(run(ids).state.GFP, 'off');
  assert.equal(run(ids, { IPTG: 1 }).state.GFP, 'on');
});

test('a signal is not a protein: it keeps its own books', () => {
  const ids = ['J23119', 'B0034', 'luxI', 'B0015'];
  const result = run(ids);
  assert.equal(result.species.includes('AHL'), false);
  assert.equal(result.final.AHL, undefined);
  assert.ok(result.signals.AHL > 0);
  assert.equal(result.signalSeries.AHL.length, result.time.length);
});

/* --------------------------------------------------------------- poison */

test('a poison past the line kills the cell, and says when', () => {
  const ids = ['pLac', 'B0034', 'ccdB', 'B0015'];
  const dead = out(ids, { IPTG: 1 });
  assert.equal(dead.alive, false);
  assert.equal(dead.poison.dead, true);
  assert.ok(dead.poison.at > 0 && dead.poison.at < 60, 'died at ' + dead.poison.at);

  const alive = out(ids, {});
  assert.equal(alive.alive, true);
  assert.equal(alive.poison.at, null);
});

test('the antidote holds the poison off', () => {
  const ids = ['J23119', 'B0034', 'ccdB', 'B0015', 'J23119', 'B0034', 'ccdA', 'B0015'];
  const held = out(ids);
  assert.equal(held.poison.net, 0);
  assert.equal(held.alive, true);
});

test('a kill switch is a poison behind a switch, and a creature reports its death', () => {
  const ids = ['pLac', 'B0034', 'ccdB', 'B0015', 'J23119', 'B0034', 'GFP', 'B0015'];
  const beast = creature.describe(run(ids, { IPTG: 1 }), ids);
  assert.equal(beast.alive, false);
  assert.ok(beast.lines.some((l) => /did not survive/i.test(l)));
  assert.equal(creature.describe(run(ids, {}), ids).alive, true);
});

/* ------------------------------------------------------------- outcomes */

test('a circuit that only glows does nothing else', () => {
  const plain = out(['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(plain.swim, 0);
  assert.equal(plain.stain, null);
  assert.equal(plain.poison, null);
  assert.deepEqual(Object.keys(plain.signals), []);
  assert.equal(plain.alive, true);
  assert.deepEqual(plain.effects, []);
});

test('every effect in the construct is listed once, with its level', () => {
  const ids = ['J23119', 'B0034', 'motA', 'B0015', 'J23119', 'B0034', 'motA', 'B0015'];
  const listed = out(ids).effects;
  assert.equal(listed.length, 1);
  assert.equal(listed[0].part, 'motA');
  assert.ok(listed[0].level > 1000, 'two copies add up: ' + listed[0].level);
});
