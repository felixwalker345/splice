import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../js/world-fidget.js');
const W = require('../js/world.js');

test('plants rustle, clocks tick, chairs creak', () => {
  assert.equal(F.kindOf('lab-plant-tall').sound, 'rustle');
  assert.equal(F.kindOf('lab-wall-clock').sound, 'tick');
  assert.equal(F.kindOf('lab-armchair').motion, 'squash');
  assert.equal(F.kindOf('appletree').specks, 'apple');
});

test('doors, windows and buildings never fidget', () => {
  for (const art of ['door', 'doorshut', 'lab-window', 'lodge', 'chapel', 'lamppost']) assert.equal(F.kindOf(art), null, art);
});

test('every sound a fidget asks for exists in audio.js', () => {
  const src = readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
  const block = src.slice(src.indexOf('const FIDGETS = {'), src.indexOf('function fidget('));
  for (const [, k] of F.KINDS) assert.ok(block.includes('    ' + k.sound + ': ['), k.sound);
});

test('labels stay short (rule 10)', () => {
  for (const [, k] of F.KINDS) assert.ok(k.label.split(' ').length <= 5, k.label);
});

test('most decor in the rooms answers a poke', () => {
  let decor = 0, answers = 0;
  for (const r of Object.values(W.ROOMS)) {
    for (const p of r.props) {
      if (p.use || p.npc || p.grey || p.gap || p.decal) continue;
      decor++;
      if (F.kindOf(p.art || p.id)) answers++;
    }
  }
  assert.ok(answers / decor > 0.6, answers + ' of ' + decor);
});

test('the clock tells the time the way people say it', () => {
  assert.equal(F.timeSaid(14), "Two o'clock");
  assert.equal(F.timeSaid(14.34), 'Twenty past two');
  assert.equal(F.timeSaid(9.5), 'Half past nine');
  assert.equal(F.timeSaid(10.75), 'Quarter to eleven');
  assert.equal(F.timeSaid(23.92), 'Five to twelve');
  assert.equal(F.timeSaid(11.99), "Twelve o'clock");
});

test('facing a plant offers to rustle it', () => {
  const room = W.ROOMS.main;
  const plant = room.props.find((p) => /plant/.test(p.art || '') && !p.use && !p.wall);
  assert.ok(plant);
  const f = F.create({ world: W, scale: 1.5 });
  const T = W.TILE;
  const look = W.lookPoint({ x: 0, y: 0, facing: 'up' });
  const state = { x: (plant.x + 0.5) * T, y: (plant.y + 0.5) * T - look.y, facing: 'up' };
  const got = f.ahead(room, state);
  assert.ok(got && got.prop === plant, 'found ' + (got && got.prop.id));
  assert.equal(got.use, 'fidget');
});
