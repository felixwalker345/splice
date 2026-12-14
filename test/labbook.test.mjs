/*
 * Tests for the Splice lab book. Run with:  node --test
 *
 * labbook.js is plain data and pure helpers, so it can be checked without a DOM. These
 * tests pin the things the rest of the game relies on: every part and chemical has a
 * page, the ids other code links through resolve, numbers quoted on a page match
 * js/parts.js, and unlocking follows the lessons rather than running ahead of them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import labbook from '../js/labbook.js';
import parts from '../js/parts.js';
import lessons from '../js/lessons.js';

const { PARTS, INDUCERS, CONSTANTS } = parts;

test('every shown part has a page, unlocked by the same lesson as the part', () => {
  /* Collectable parts come from the parts album, not a lesson, so the album is their page. */
  for (const part of PARTS.filter((p) => p.shown !== false && !parts.isHidden(p))) {
    const page = labbook.getPage(part.id);
    assert.ok(page, 'no lab book page for ' + part.id);
    assert.equal(page.unlockedIn, part.unlockedIn);
    assert.equal(page.plain, part.plain);
    assert.equal(page.lab, part.lab);
    assert.equal(page.section, part.type);
  }
});

test('hidden parts (album, secret and wild) have no lab book page', () => {
  for (const part of PARTS.filter((p) => parts.isHidden(p))) {
    assert.equal(labbook.getPage(part.id), null, part.id);
  }
});

test('every chemical has a page, unlocked with the chemical', () => {
  for (const id of Object.keys(INDUCERS)) {
    /* A wild chemical arrives with a strain, a clinical one with a case on the ward. */
    if (INDUCERS[id].wild || INDUCERS[id].clinical) {
      assert.equal(labbook.getPage(id), null, id + ' comes with a strain or a case, so it has no page');
      continue;
    }
    const page = labbook.getPage(id);
    assert.ok(page, 'no lab book page for ' + id);
    assert.equal(page.unlockedIn, INDUCERS[id].unlockedIn);
    assert.equal(page.section, 'chemicals');
  }
});

test('the concept ids other code links through all resolve', () => {
  const linked = [
    'promoter', 'rbs', 'gene', 'cds', 'terminator', 'readthrough', 'reporter', 'units',
    'stretch', 'repressor', 'blocker', 'inducer', 'activator', 'chassis', 'burden',
    'band', 'dose', 'inverter', 'strength', 'au', 'dna', 'construct', 'expression',
  ];
  for (const id of linked) {
    assert.ok(labbook.getPage(id), 'no page reachable as ' + id);
  }
});

test('an alias lands on the same page as the real id', () => {
  assert.equal(labbook.getPage('cds').id, 'gene');
  assert.equal(labbook.getPage('stretch').id, 'units');
  assert.equal(labbook.getPage('blocker').id, 'repressor');
  assert.equal(labbook.getPage('nonsense'), null);
  assert.equal(labbook.getPage(null), null);
});

test('every page has a summary, a body, and a section that exists', () => {
  const sections = new Set(labbook.SECTIONS.map((s) => s.id));
  for (const page of labbook.PAGES) {
    assert.ok(page.summary && page.summary.length > 10, page.id + ' has no summary');
    assert.ok(Array.isArray(page.body) && page.body.length >= 1, page.id + ' has no body');
    assert.ok(sections.has(page.section), page.id + ' sits in no listed section');
    assert.ok(typeof page.unlockedIn === 'number' && page.unlockedIn >= 1);
  }
});

test('every related id resolves, so no See also link is dead', () => {
  for (const page of labbook.PAGES) {
    for (const id of page.related || []) {
      assert.ok(labbook.getPage(id), page.id + ' points at a missing page, ' + id);
    }
  }
});

test('page ids are unique', () => {
  const seen = new Set();
  for (const page of labbook.PAGES) {
    assert.ok(!seen.has(page.id), 'duplicate page id ' + page.id);
    seen.add(page.id);
  }
});

test('nothing unlocks later than the last lesson that exists', () => {
  const lastTitled = Math.max(...Object.keys(lessons.LESSON_TITLES).map(Number));
  for (const page of labbook.PAGES) {
    assert.ok(page.unlockedIn <= lastTitled,
      page.id + ' unlocks at lesson ' + page.unlockedIn + ', which has no title');
  }
});

test('the opening lesson already has enough of the book to be useful', () => {
  const first = labbook.counts(1);
  assert.ok(first.unlocked >= 15, 'only ' + first.unlocked + ' pages open at lesson one');
  assert.ok(first.unlocked < first.total, 'nothing is left to unlock');
  /* The four kinds of block are all introduced in lesson one, so all four are open. */
  for (const id of ['promoter', 'rbs', 'gene', 'terminator']) {
    assert.ok(labbook.isUnlocked(id, 1), id + ' should be open at lesson one');
  }
  /* Blockers and inverters are later lessons, and must not be given away early. */
  assert.ok(!labbook.isUnlocked('repressor', 1));
  assert.ok(!labbook.isUnlocked('inverter', 4));
  assert.ok(labbook.isUnlocked('inverter', 5));
});

test('unlocking only ever adds pages, and the last level opens the book', () => {
  const last = Math.max(...Object.keys(lessons.LESSON_TITLES).map(Number));
  let previous = 0;
  for (let lesson = 1; lesson <= last; lesson++) {
    const count = labbook.counts(lesson).unlocked;
    assert.ok(count >= previous, 'lesson ' + lesson + ' lost pages');
    previous = count;
  }
  assert.equal(labbook.counts(last).unlocked, labbook.PAGES.length);
});

test('a part page quotes the part data rather than a copy of it', () => {
  const b0034 = labbook.getPage('B0034');
  assert.match(b0034.body.join(' '), /1\.00/);
  assert.match(b0034.body.join(' '), new RegExp(String(CONSTANTS.ktl)));

  const b0015 = labbook.getPage('B0015');
  assert.match(b0015.body.join(' '), /Readthrough 0\.02/);

  const pLac = labbook.getPage('pLac');
  assert.match(pLac.body.join(' '), /LacI/);
  assert.match(pLac.body.join(' '), /0\.15/); /* its K */

  const iptg = labbook.getPage('IPTG');
  assert.match(iptg.body.join(' '), /0\.1/); /* its Ki */
  assert.match(iptg.inSplice.join(' '), /mM/);
});

test('a promoter page predicts the level the model actually settles at', () => {
  /* The page quotes the steady state for that promoter with the strong B0034 pad. */
  const expected = Math.round((CONSTANTS.ktl * 1 * 1.0) / (CONSTANTS.kdm * CONSTANTS.kdp));
  assert.match(labbook.getPage('J23119').inSplice.join(' '), new RegExp(String(expected)));
});

test('the thresholds page states the thresholds the engine uses', () => {
  const page = labbook.getPage('au');
  assert.match(page.summary, new RegExp(String(CONSTANTS.onAbove)));
  assert.match(page.summary, new RegExp(String(CONSTANTS.offBelow)));
});

test('the burden page states the limit the validator warns at', () => {
  assert.match(labbook.getPage('burden').inSplice.join(' '),
    new RegExp(String(CONSTANTS.burdenLimit)));
});

test('contents lists every page exactly once, with locks resolved', () => {
  const sections = labbook.contents(3);
  const listed = sections.flatMap((s) => s.pages.map((e) => e.page.id));
  assert.equal(listed.length, labbook.PAGES.length);
  assert.equal(new Set(listed).size, listed.length);
  for (const section of sections) {
    for (const entry of section.pages) {
      assert.equal(entry.unlocked, entry.page.unlockedIn <= 3);
    }
  }
});

test('newAt names the pages a lesson adds, and nothing else', () => {
  for (let lesson = 1; lesson <= 6; lesson++) {
    for (const page of labbook.newAt(lesson)) {
      assert.equal(page.unlockedIn, lesson);
    }
  }
  assert.deepEqual(labbook.newAt(2).map((p) => p.id).sort(),
    labbook.PAGES.filter((p) => p.unlockedIn === 2).map((p) => p.id).sort());
});

test('titles follow the naming the player chose', () => {
  const page = labbook.getPage('rbs');
  assert.equal(labbook.title(page, 'plain'), page.plain);
  assert.equal(labbook.title(page, 'lab'), page.lab);
  assert.equal(labbook.otherTitle(page, 'plain'), page.lab);
  assert.equal(labbook.title(null, 'plain'), '');
});

test('the lab book touches neither window nor document', async () => {
  const source = await (await import('node:fs/promises')).readFile('js/labbook.js', 'utf8');
  assert.ok(!/\bdocument\b/.test(source), 'labbook.js must not touch document');
  assert.ok(!/\bwindow\b/.test(source), 'labbook.js must not touch window');
});
