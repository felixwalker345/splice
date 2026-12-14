/*
 * The ward (js/clinic.js). What is tested here is mostly the safety: a case is only
 * passed when the strain is quiet where it should be quiet, dosed where it is wanted,
 * and dead where it must not live. The obvious wrong answers are tested too, because
 * a case nobody can fail teaches nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const clinic = require('../js/clinic.js');
const gel = require('../js/gel.js');
const profiles = require('../js/profiles.js');

const judge = (id, ids) => clinic.judge(clinic.caseById(id), ids);
const failed = (verdict) => verdict.rows.filter((r) => !r.met).map((r) => r.id);

/* ------------------------------------------------------------- the cases */

test('every case names its people, its bench and the work it comes out of', () => {
  assert.equal(clinic.CASES.length, 5);
  for (const kase of clinic.CASES) {
    assert.ok(kase.after >= 1, kase.id + ' must open after some levels');
    assert.ok(kase.person.name && kase.person.role, kase.id + ' needs a doctor');
    assert.ok(kase.patient.name && kase.patient.line, kase.id + ' needs a patient');
    assert.ok(kase.note.length > 40, kase.id + ' should say what the circuit really is');
    assert.ok(/\d{4}/.test(kase.note), kase.id + ' should name the year of a paper');
    assert.ok(kase.letter, kase.id + ' needs a letter back');
    assert.ok(kase.goals.length >= 3, kase.id + ' needs a safety condition, not just a job');
    for (const id of kase.answer) {
      assert.ok(kase.bench.includes(id), kase.id + ' answers with ' + id + ', which is not on its bench');
    }
  }
});

test('the cases open in order, and only once enough levels are passed', () => {
  const afters = clinic.CASES.map((c) => c.after);
  assert.deepEqual(afters, [...afters].sort((a, b) => a - b));
  assert.equal(clinic.openCases(0).length, 0);
  assert.equal(clinic.openCases(22).length, 2);
  assert.equal(clinic.openCases(99).length, 5);
  assert.equal(clinic.nextCase(99), null);
  assert.equal(clinic.nextCase(0).id, 'urine');
});

test('every case is solved by the answer it carries', () => {
  for (const kase of clinic.CASES) {
    const verdict = clinic.judge(kase, kase.answer);
    assert.ok(verdict.solved, kase.id + ' is unsolved by its own answer: ' + failed(verdict));
  }
});

/* ------------------------------------------------------- the safety is the puzzle */

test('a medicine that is always on fails the gut case, however well it works', () => {
  const always = ['J23106', 'B0034', 'IL10', 'B0015'];
  const verdict = judge('gut', always);
  assert.equal(verdict.solved, false);
  assert.deepEqual(failed(verdict), ['healthy-none']);
});

test('the sensor on its own is not a medicine', () => {
  const sensorOnly = ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0034', 'GFP', 'B0015'];
  assert.deepEqual(failed(judge('gut', sensorOnly)), ['flare-dose']);
});

test('a strain that kills the pathogen with nobody listening fails the burns case', () => {
  const loud = ['J23106', 'B0034', 'pyoS5', 'B0015', 'J23106', 'B0034', 'dspB', 'B0015'];
  assert.deepEqual(failed(judge('pseudomonas', loud)), ['quiet']);
});

test('the pathogen case wants both the killing and the slime enzyme', () => {
  const killOnly = ['J23106', 'B0034', 'LasR', 'B0015', 'pLas', 'B0034', 'pyoS5', 'B0015'];
  assert.deepEqual(failed(judge('pseudomonas', killOnly)), ['strip']);
});

test('a child’s dose is a band: the adult build is too strong', () => {
  const adult = ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0034', 'IL10', 'B0015'];
  assert.deepEqual(failed(judge('dose', adult)), ['child-band', 'child-off']);
  const tooQuiet = ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0033', 'IL10', 'B0015'];
  assert.deepEqual(failed(judge('dose', tooQuiet)), ['child-band']);
});

test('a working medicine with no kill switch does not leave the safety committee', () => {
  const noSwitch = ['J23106', 'B0034', 'TtrR', 'B0015', 'pTtr', 'B0034', 'IL10', 'B0015'];
  assert.deepEqual(failed(judge('containment', noSwitch)), ['air-dead']);
});

test('a kill switch with no antidote dies in the patient too', () => {
  const allDead = ['J23106', 'B0034', 'ccdB', 'B0015', 'J23106', 'B0034', 'TtrR', 'B0015',
    'pTtr', 'B0034', 'IL10', 'B0015'];
  const verdict = judge('containment', allDead);
  assert.equal(verdict.solved, false);
  assert.ok(failed(verdict).includes('gut-alive'), 'the strain should be dead in the gut as well');
});

test('the diagnostic has to tell a crowded sample from a clean one', () => {
  const alwaysRed = ['J23106', 'B0034', 'lacZ', 'B0015'];
  assert.deepEqual(failed(judge('urine', alwaysRed)), ['clean-pale']);
});

/* ----------------------------------------------------------------- the readings */

test('a dose is read off the run, and a circuit with no drug in it has none', () => {
  const plain = ['J23119', 'B0034', 'GFP', 'B0015'];
  const run = engine.simulate(plain);
  run.construct = plain;
  assert.equal(clinic.doseOf(run, 'IL-10'), 0);
  assert.equal(clinic.stainOf(run, 'red'), 0);

  const drug = ['J23119', 'B0034', 'IL10', 'B0015'];
  const made = engine.simulate(drug);
  made.construct = drug;
  assert.ok(clinic.doseOf(made, 'IL-10') > 150, 'an always-on gene should make plenty');
  assert.equal(clinic.doseOf(made, 'pyocin S5'), 0, 'one drug is not another');
});

test('the oxygen switch is shut in the room and open where the air is gone', () => {
  const build = ['pFdhF', 'B0034', 'GFP', 'B0015'];
  const air = engine.simulate(build, { environment: { oxygen: 21 } }).final.GFP;
  const gut = engine.simulate(build, { environment: { oxygen: 0 } }).final.GFP;
  assert.ok(air < parts.CONSTANTS.offBelow, 'it should read as off in open air');
  assert.ok(gut > parts.CONSTANTS.onAbove, 'it should read as on with no oxygen');
  assert.ok(gut / Math.max(air, 1e-6) > 20, 'the switch should be a switch, not a nudge');
});

/* --------------------------------------------------------------- the rest of it */

test('the clinical parts stay out of the drawer, and name their papers', () => {
  const clinical = parts.PARTS.filter((p) => p.clinical);
  assert.ok(clinical.length >= 9);
  for (const part of clinical) {
    assert.ok(parts.isHidden(part), part.id + ' should not be in the ordinary stock');
    assert.equal(part.unlockedIn, null, part.id + ' is granted by no lesson');
    assert.ok(/\d{4}/.test(part.source || ''), part.id + ' should name the work it models');
    assert.ok(gel.LENGTHS[part.id] > 0, part.id + ' has no length for its band');
  }
  /* Every part a case hands out is one of them, or ordinary stock. */
  for (const kase of clinic.CASES) {
    for (const id of kase.bench) assert.ok(parts.getPart(id), kase.id + ' lends ' + id + ', which is not a part');
    for (const id of kase.chemicals) assert.ok(parts.INDUCERS[id], kase.id + ' pours ' + id + ', which is not a chemical');
  }
});

test('the ward keeps one record, and it is a player’s own', () => {
  assert.ok(profiles.PLAYER_KEYS.includes('splice.clinic.v1'));
  const record = clinic.sanitise({ done: { gut: { blocks: 8 }, nonsense: { blocks: 2 } } });
  assert.deepEqual(Object.keys(record.done), ['gut']);
  assert.equal(clinic.doneCount(record), 1);
  assert.equal(clinic.letters(record).length, 1);
  assert.equal(clinic.letters(record)[0].from, 'Jonah Price');
  assert.equal(clinic.doneCount(clinic.sanitise(null)), 0);
});

test('the ward says in plain words that it is not medical advice', () => {
  assert.match(clinic.DISCLAIMER, /not advice/i);
  assert.ok(clinic.DISCLAIMER.split(/\s+/).length <= 12, 'the line has to fit the word budget');
});

test('nothing in js/clinic.js touches the page', () => {
  const src = require('node:fs').readFileSync(new URL('../js/clinic.js', import.meta.url), 'utf8');
  for (const word of ['document', 'window.', 'localStorage']) {
    assert.ok(!src.includes(word), 'js/clinic.js should stay pure: found ' + word);
  }
});
