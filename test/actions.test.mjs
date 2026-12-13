/* Tests for named actions (js/actions.js). Run with:  node --test */
import test from 'node:test';
import assert from 'node:assert/strict';

import actions from '../js/actions.js';

test('an action runs by name, and an unknown one does nothing', () => {
  let n = 0;
  actions.register('t-open', function () { n += 1; });
  assert.equal(actions.has('t-open'), true);
  assert.equal(actions.run('t-open'), true);
  assert.equal(n, 1);
  assert.equal(actions.run('t-nothing'), false);
});

test('a guard can refuse a run', () => {
  let n = 0;
  actions.register('t-gated', function () { n += 1; });
  actions.guard(function (name) { return name !== 't-gated'; });
  assert.equal(actions.run('t-gated'), false);
  assert.equal(n, 0);
});
