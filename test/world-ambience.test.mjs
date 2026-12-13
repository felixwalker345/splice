import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const A = require('../js/world-ambience.js');
const W = require('../js/world.js');
const ART = require('../js/world-art.js');

test('the river splits into runs either side of the bridge', () => {
  const runs = A.riverRuns(['..rrbbrr.', 'rrr......']);
  assert.deepEqual(runs, [{ y: 0, x0: 2, x1: 4 }, { y: 0, x0: 6, x1: 8 }, { y: 1, x0: 0, x1: 3 }]);
});

test('the campus river has water on both sides of the bridge', () => {
  const runs = A.riverRuns(W.ROOMS.campus.tiles);
  assert.ok(runs.length >= 2);
  assert.ok(runs.some((r) => r.x0 > 0), 'water starts east of the bridge, so the piers trail a wake');
});

test('smoke rises only from buildings that have chimneys, at their chimney', () => {
  const out = A.chimneysIn([{ key: 'lodge', x: 10, y: 20 }, { key: 'chapel', x: 0, y: 0 }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].x, 10 + A.CHIMNEYS.lodge[0]);
});

test('every chimney and fire names a sprite in the atlas, inside it', () => {
  for (const [k, c] of Object.entries(A.CHIMNEYS)) {
    const a = ART.atlas[k];
    assert.ok(a, k + ' is in the atlas');
    assert.ok(c[0] > 0 && c[0] < a[2], k + ' chimney sits on the sprite');
  }
  for (const k of Object.keys(A.FIRES)) assert.ok(ART.atlas[k], k + ' is in the atlas');
  for (const [k, list] of Object.entries(A.CANDLES)) for (const c of list) assert.ok(c[0] < ART.atlas[k][2] && c[1] < ART.atlas[k][3], k + ' candle on the sprite');
  for (const [k, r] of Object.entries(A.SCREENS)) assert.ok(r[0] + r[2] <= ART.atlas[k][2] && r[1] + r[3] <= ART.atlas[k][3], k + ' screen on the sprite');
});

test('sun leans one way in the morning and the other in the evening', () => {
  assert.ok(A.sunSlant(8) < 0);
  assert.ok(A.sunSlant(17) > 0);
  assert.equal(A.sunSlant(30), 1);
});

test('a flame flickers but never goes out', () => {
  for (let t = 0; t < 20; t += 0.07) {
    const f = A.flicker(t, 3);
    assert.ok(f > 0.65 && f <= 1.0001);
  }
});
