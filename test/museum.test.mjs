/*
 * The history wing: seven experiments that were really done, each rebuildable on the
 * bench the case lends you, by the time the wing unlocks it.
 *
 * The citations are checked here too, because a museum that cites a paper wrongly is
 * worse than one that cites none.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const museum = require('../js/museum.js');
const parts = require('../js/parts.js');
const lessons = require('../js/lessons.js');
const engine = require('../js/engine.js');
const words = require('../js/words.js');

test('every exhibit is rebuilt by the circuit on its card', () => {
  for (const exhibit of museum.EXHIBITS) {
    const verdict = museum.judge(exhibit, exhibit.answer);
    const missed = verdict.rows.filter((r) => !r.met).map((r) => r.id);
    assert.equal(verdict.solved, true, exhibit.id + ' is unsolved by its own answer: ' + missed.join(', '));
    for (const id of exhibit.answer) {
      assert.ok(exhibit.bench.indexOf(id) !== -1, exhibit.id + ' needs ' + id + ', which the case does not lend');
    }
    assert.equal(engine.validate(exhibit.answer, {}).errors.length, 0, exhibit.id + "'s circuit has errors");
  }
});

test('a case asks for nothing the player has not been given by then', () => {
  const grantedBy = new Map();
  for (const lesson of lessons.LESSONS) {
    for (const id of lesson.unlocks || []) if (!grantedBy.has(id)) grantedBy.set(id, lesson.id);
  }
  for (const exhibit of museum.EXHIBITS) {
    for (const id of exhibit.bench) {
      const at = grantedBy.get(id);
      assert.ok(at !== undefined, exhibit.id + ': no lesson grants ' + id);
      assert.ok(at <= exhibit.after, exhibit.id + ' opens after ' + exhibit.after + ' levels but needs ' + id + ' from level ' + at);
    }
    for (const id of exhibit.chemicals || []) {
      assert.ok(parts.INDUCERS[id], exhibit.id + ' names a chemical that does not exist: ' + id);
    }
  }
});

test('a glowing do-nothing strain rebuilds none of them', () => {
  for (const exhibit of museum.EXHIBITS) {
    assert.equal(museum.judge(exhibit, ['J23119', 'B0034', 'GFP', 'B0015']).solved, false, exhibit.id);
  }
});

test('no two cases hold the same circuit', () => {
  const seen = new Set();
  for (const exhibit of museum.EXHIBITS) {
    const key = exhibit.answer.join(',');
    assert.equal(seen.has(key), false, exhibit.id + ' repeats another case');
    seen.add(key);
  }
});

test('the cases open oldest first, in the order the wing unlocks them', () => {
  const afters = museum.EXHIBITS.map((e) => e.after);
  assert.deepEqual(afters.slice().sort((a, b) => a - b), afters, 'cases unlock in order');
  assert.deepEqual(museum.openExhibits(0), []);
  assert.equal(museum.nextExhibit(0).id, museum.EXHIBITS[0].id);
  assert.equal(museum.openExhibits(99).length, museum.EXHIBITS.length);
  assert.equal(museum.nextExhibit(99), null);
});

test('every exhibit names a real paper, a year, people and a place', () => {
  const relics = new Set();
  for (const exhibit of museum.EXHIBITS) {
    const p = exhibit.paper;
    assert.ok(p && p.authors && p.title && p.journal, exhibit.id);
    assert.equal(p.year, exhibit.year, exhibit.id + ': the card and the paper disagree on the year');
    assert.ok(/\d/.test(p.pages), exhibit.id + ': no volume, pages or part number');
    assert.ok(exhibit.people && exhibit.where, exhibit.id);
    assert.ok(exhibit.letter.length >= 2 && exhibit.figure, exhibit.id + ' has no story');
    assert.equal(relics.has(exhibit.relic.id), false, 'two cases hold ' + exhibit.relic.id);
    relics.add(exhibit.relic.id);
    assert.ok(museum.citation(exhibit).indexOf(String(exhibit.year)) !== -1, exhibit.id);
  }
});

/* The DOIs are the ones PubMed holds for these papers; a typo here is a wrong citation. */
test('the DOIs are the published ones', () => {
  const known = {
    operon: '10.1016/s0022-2836(61)80072-7',
    toggle: '10.1038/35002131',
    repressilator: '10.1038/35002125',
    edge: '10.1016/j.cell.2009.04.048',
  };
  for (const id of Object.keys(known)) {
    assert.equal(museum.exhibitById(id).paper.doi, known[id], id);
  }
  /* The 1958 note and the registry parts have no DOI, and must not invent one. */
  for (const id of ['pajamo', 'eaudcoli', 'anderson']) {
    assert.equal(museum.exhibitById(id).paper.doi, null, id);
  }
  assert.equal(museum.exhibitById('pajamo').paper.pmid, '13547552');
});

test('the card on the glass keeps to the word budget', () => {
  for (const exhibit of museum.EXHIBITS) {
    assert.ok(words.count(exhibit.card) <= words.LIMIT, exhibit.id + ': ' + exhibit.card);
    assert.ok(words.count(exhibit.title) <= words.LIMIT, exhibit.id + ': ' + exhibit.title);
    for (const goal of exhibit.goals) {
      assert.ok(words.count(goal.text) <= words.LIMIT, exhibit.id + ': ' + goal.text);
    }
  }
});

test('where the model cannot do what the cells did, the label says so', () => {
  /* Three of the seven are honest about a limit; the rest need no excuse. */
  const honest = museum.EXHIBITS.filter((e) => e.honest);
  assert.ok(honest.length >= 3, 'the labels have stopped admitting anything');
  for (const exhibit of honest) assert.ok(exhibit.honest.length > 30, exhibit.id);
});

test('the clock exhibit is judged on turning over, not on being bright', () => {
  const ring = museum.exhibitById('repressilator');
  const steady = engine.simulate(['J23119', 'B0034', 'GFP', 'B0015'], {});
  assert.equal(museum.turnsOf(steady, 'green').length, 0, 'a steady light counts as turning');
  const run = engine.simulate(ring.answer, {});
  assert.ok(museum.turnsOf(run, 'green').length >= 3, 'the ring does not turn over');
});

test('the level a case hands the bench carries its own script and nothing seeded', () => {
  for (const exhibit of museum.EXHIBITS) {
    const level = museum.levelFor(exhibit);
    assert.equal(level.seed.length, 0, exhibit.id + ' seeds the bench');
    assert.equal(level.objectives.length, exhibit.goals.length, exhibit.id);
    assert.equal(level.exhibit, exhibit.id);
    if (exhibit.events) assert.ok(level.events.length === exhibit.events.length, exhibit.id);
  }
  /* The toggle is pushed by a pulse the level brings, not by the rack. */
  const toggle = museum.exhibitById('toggle');
  assert.equal(toggle.events[0].from, 60);
  assert.deepEqual(toggle.events[0].set, { IPTG: 1.0 });
});

test('a saved wing survives nonsense, and the glass follows it', () => {
  assert.deepEqual(museum.sanitise(null).done, Object.create(null));
  const record = museum.sanitise({ v: 1, done: { toggle: { blocks: 18 }, nothing: { blocks: 2 }, edge: 'no' } });
  assert.deepEqual(Object.keys(record.done), ['toggle']);
  assert.equal(museum.doneCount(record), 1);
  const glass = museum.relics(record);
  assert.equal(glass.length, 1);
  assert.equal(glass[0].year, 2000);
});

test('the wing is wired into the library and the save file', () => {
  const world = readFileSync(new URL('../js/world.js', import.meta.url), 'utf8');
  assert.ok(/use: 'museum'/.test(world), 'nothing in the world opens the wing');
  const view = readFileSync(new URL('../js/world-view.js', import.meta.url), 'utf8');
  assert.ok(view.indexOf("prop.use === 'museum'") !== -1, 'the prop is not routed');
  const profiles = readFileSync(new URL('../js/profiles.js', import.meta.url), 'utf8');
  assert.ok(profiles.indexOf('splice.museum.v1') !== -1, 'the wing is not saved per player');
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const src of ['js/museum.js', 'js/museum-ui.js', 'css/museum.css']) {
    assert.ok(index.indexOf(src) !== -1, index + ' does not load ' + src);
  }
});

test('the wing is pure: no window, no document', () => {
  const source = readFileSync(new URL('../js/museum.js', import.meta.url), 'utf8');
  assert.equal(/\bdocument\b|\bwindow\b/.test(source), false);
});
