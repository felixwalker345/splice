/*
 * Tests for the time of day in the walkable rooms (js/world-light.js).
 * Run with:  node --test
 *
 * What matters here: night fades in and out instead of switching at 19:00; nights stay
 * light enough to play in (Felix, 2026-12-13: "too dark at night"); the sky goes gold,
 * then rose, then blue; and pools of light lift the dark in steps, never all the way.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import light from '../js/world-light.js';

test('day is day, night is night, and dusk and dawn fade between them', () => {
  assert.equal(light.nightAmount(12), 0);
  assert.equal(light.nightAmount(23), 1);
  assert.equal(light.nightAmount(2), 1);
  const dusk = [17, 18, 19, 20, 20.5].map(light.nightAmount);
  for (let i = 1; i < dusk.length; i++) assert.ok(dusk[i] > dusk[i - 1], 'dusk darkens hour by hour');
  const dawn = [5, 6, 7, 7.5].map(light.nightAmount);
  for (let i = 1; i < dawn.length; i++) assert.ok(dawn[i] < dawn[i - 1], 'dawn brightens hour by hour');
  assert.equal(light.nightAmount(36), light.nightAmount(12), 'hours wrap');
});

test('no hour jumps: a minute never changes the light by much', () => {
  for (let m = 0; m < 24 * 60; m++) {
    const step = Math.abs(light.nightAmount((m + 1) / 60) - light.nightAmount(m / 60));
    assert.ok(step < 0.02, 'jump at minute ' + m);
  }
});

test('nights are dim, not black', () => {
  assert.ok(light.darkness(1, false, false) <= 0.65, 'outdoors');
  assert.ok(light.darkness(1, true, false) <= 0.55, 'indoors, the lamps are on');
  assert.ok(light.darkness(1, false, true) <= 0.8, 'even in the rain');
  assert.ok(light.darkness(0, false, false) < 0.05, 'the day needs no shade outdoors');
});

test('the sky goes gold, rose, then blue', () => {
  assert.deepEqual(light.skyTint(0), [255, 255, 255]);
  const gold = light.skyTint(0.25), rose = light.skyTint(0.55), night = light.skyTint(1);
  assert.ok(gold[0] > gold[2] + 60, 'gold is warm');
  assert.ok(rose[0] > rose[1], 'rose is red over green');
  assert.ok(night[2] > night[0] + 50, 'night is blue');
});

test('light lifts the dark in a few steps and never removes it all', () => {
  const steps = new Set();
  for (let v = 0; v <= 1; v += 0.01) steps.add(light.keep(v));
  assert.ok(steps.size <= 4, 'stepped, not smooth');
  assert.ok(Math.min(...steps) >= 0.35, 'soft contrast: the brightest pool keeps some night');
});

test('lit glass and flames are told apart from stone and wood', () => {
  assert.ok(light.hot(254, 231, 97, 255), 'yellow window glass');
  assert.ok(light.hot(247, 160, 50, 255), 'a flame');
  assert.ok(!light.hot(234, 212, 170, 255), 'sandstone');
  assert.ok(!light.hot(115, 62, 57, 255), 'dark wood');
  assert.ok(!light.hot(254, 231, 97, 0), 'see-through pixels');
  assert.ok(light.glass(200, 215, 230, 255), 'pale window glass');
  assert.ok(!light.glass(254, 231, 97, 255), 'not lit glass');
});

test('painted-dark lanterns sit on their sprites', async () => {
  const art = (await import('../js/world-art.js')).default;
  for (const [key, glass] of Object.entries(light.LANTERNS)) {
    const a = art.atlas[key];
    assert.ok(a, key + ' is in the atlas');
    for (const g of glass) assert.ok(g[0] >= 0 && g[1] >= 0 && g[0] + g[2] <= a[2] && g[1] + g[3] <= a[3], key + ' lantern inside the sprite');
  }
});
