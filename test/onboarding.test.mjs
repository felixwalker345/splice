/*
 * Tests for easing a new player in (js/onboarding.js). Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import onboarding from '../js/onboarding.js';
import registered from './registered-actions.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/onboarding.css', import.meta.url), 'utf8');

test('every gate names a registered action, or a real element the stylesheet hides until it opens', () => {
  for (const g of onboarding.GATES) {
    if (registered.has(g.id)) continue;
    assert.ok(html.includes('id="' + g.id + '"'), g.id + ' is neither an action nor in index.html');
    assert.ok(css.includes('html.onb:not(.has-' + g.after + ') #' + g.id + ' '), g.id + ' has no rule');
  }
});

test('a new player starts with the top bar nearly empty, and chapter one opens it all', () => {
  assert.equal(onboarding.openAt(0).length, 0);
  assert.equal(onboarding.openAt(onboarding.MAX).length, onboarding.GATES.length);
});

test('levels are counted by stars held, and capped', () => {
  assert.equal(onboarding.passedCount({}), 0);
  assert.equal(onboarding.passedCount({ 1: 2, 2: 0, 3: 1 }), 2);
  assert.equal(onboarding.passedCount({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 101: 1, 6: 3 }), onboarding.MAX);
});

test('passing a level says what opened, in a sentence', () => {
  const fresh = onboarding.newlyOpen(1, 2);
  assert.deepEqual(fresh.map((g) => g.id), ['shop-open', 'rooms-open']);
  assert.equal(onboarding.openedNote(fresh), 'Now open in the lab: the shop and the rooms.');
  assert.equal(onboarding.openedNote([]), '');
});

test('a press on something closed says when it opens', () => {
  const shop = onboarding.GATES.find((g) => g.id === 'shop-open');
  assert.equal(onboarding.notYet(shop), 'The shop opens after 2 levels. For now, the bench is where it starts.');
  const clock = onboarding.GATES.find((g) => g.id === 'chal-open');
  assert.match(onboarding.notYet(clock), /once chapter one is done/);
});

test('isOpen reads a gate by its button id, and anything without a gate is open', () => {
  assert.equal(onboarding.isOpen('board-open', { 1: 3 }), false);
  assert.equal(onboarding.isOpen('board-open', { 1: 1, 2: 1, 3: 1, 4: 1 }), true);
  assert.equal(onboarding.isOpen('not-a-gate', {}), true);
});

test('contracts wait for the board to open, so level one pays for no unseen job', () => {
  const labUi = readFileSync(new URL('../js/lab-ui.js', import.meta.url), 'utf8');
  assert.match(labUi, /isOpen\('board-open'/);
  assert.match(labUi, /scored\(level\) && boardOpen\(\)/);
});

test('in the walk-around room, the pop-ups inside .app can rise above the room', () => {
  const world = readFileSync(new URL('../css/world.css', import.meta.url), 'utf8');
  assert.match(world, /html\.in-room \.app \{ z-index: auto; \}/);
});
