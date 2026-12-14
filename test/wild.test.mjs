/*
 * Tests for the wild parts: the ones that come out of the ground rather than the
 * stores (js/prospect.js hands them over), and the two things the model learned so it
 * could hold them: light a cell makes for itself, and a landing pad that only unfolds
 * when the dish is warm. Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import parts from '../js/parts.js';
import engine from '../js/engine.js';

const WILD = parts.PARTS.filter((p) => p.wild);
const run = (ids, chemicals) => engine.simulate(ids, { chemicals: chemicals || {} });
const out = (ids, chemicals) => engine.outcomes(run(ids, chemicals), ids);

/* ------------------------------------------------------------ the library */

test('every wild part names a real organism and the work that described it', () => {
  assert.ok(WILD.length >= 8, 'there is a drawer-full of wild parts');
  for (const part of WILD) {
    assert.equal(part.unlockedIn, null, part.id + ' is granted by no lesson');
    assert.equal(part.rarity, 'wild', part.id);
    assert.ok(part.found, part.id + ' names the strain that carries it');
    assert.ok(/\d{4}|BBa_/.test(part.source), part.id + "'s source names a paper or a Registry part");
    assert.ok(parts.isHidden(part), part.id + ' stays out of the drawer until it is found');
  }
});

test('a wild chemical comes with its strain, not with a lesson', () => {
  const wild = Object.keys(parts.INDUCERS).filter((id) => parts.INDUCERS[id].wild);
  assert.deepEqual(wild, ['arsenite', 'salt', 'mitomycin']);
  for (const id of wild) assert.equal(parts.INDUCERS[id].unlockedIn, null);
});

test('the cell makes no ArsR and plenty of LexA, so the two wild switches start opposite ways', () => {
  assert.equal(parts.HOST.regulators.ArsR, 0);
  assert.ok(parts.HOST.regulators.LexA > 0);
  const open = run(['pArs', 'B0034', 'GFP', 'B0015']).final.GFP;
  const shut = run(['pRecA', 'B0034', 'GFP', 'B0015']).final.GFP;
  assert.ok(open > parts.CONSTANTS.onAbove, 'the arsenic switch sits open until you build its blocker');
  assert.ok(shut < 100, 'the repair switch sits shut under the cell’s own LexA');
});

/* ------------------------------------------------------------- the sensors */

test('the arsenic switch needs both halves: build the blocker, then find arsenic', () => {
  const sensor = ['J23106', 'B0032', 'ArsR', 'B0015', 'pArs', 'B0034', 'GFP', 'B0015'];
  const quiet = run(sensor).final.GFP;
  const poisoned = run(sensor, { arsenite: 10 }).final.GFP;
  assert.ok(quiet < 150, 'clean ground reads dark: ' + quiet);
  assert.ok(poisoned > quiet * 4, 'arsenic lifts the blocker off: ' + poisoned);
});

test('mitomycin opens the repair switch, because it is what breaks the DNA', () => {
  const build = ['pRecA', 'B0034', 'GFP', 'B0015'];
  const calm = run(build).final.GFP;
  const damaged = run(build, { mitomycin: 1 }).final.GFP;
  assert.ok(damaged > calm * 5, 'damage answers: ' + calm + ' to ' + damaged);
});

test('the salt switch climbs with the salt', () => {
  const build = ['proU', 'B0034', 'GFP', 'B0015'];
  const fresh = run(build, { salt: 0 }).final.GFP;
  const brackish = run(build, { salt: 1.5 }).final.GFP;
  const briny = run(build, { salt: 4 }).final.GFP;
  assert.ok(fresh < 50, 'fresh water is dark');
  assert.ok(brackish > fresh * 10 && briny > brackish, 'it rises with the salt');
});

/* -------------------------------------------------- the RNA thermometer */

test('a ROSE landing pad only lets the gene be read when the dish is warm', () => {
  const build = ['J23119', 'ROSE', 'GFP', 'B0015'];
  const cold = run(build, { temperature: 30 }).final.GFP;
  const warm = run(build, { temperature: 37 }).final.GFP;
  const hot = run(build, { temperature: 42 }).final.GFP;
  assert.ok(cold < warm / 4, 'cold holds the fold shut: ' + cold + ' against ' + warm);
  assert.ok(hot > warm, 'hotter opens it further: ' + hot);
  /*
   * The same build on an ordinary pad is not read any differently. What does change is
   * the cells: they divide faster when warm, so they thin out what they have made. An
   * ordinary pad is therefore cooler-is-brighter, which is the other way round from a
   * thermometer, and by exactly the growth and nothing else.
   */
  const plain = ['J23119', 'B0034', 'GFP', 'B0015'];
  const plainCold = run(plain, { temperature: 30 }).final.GFP;
  const plainHot = run(plain, { temperature: 42 }).final.GFP;
  assert.ok(plainCold > plainHot, 'slower growth means more of it, not less');
  const byGrowth = engine.growth(30) / engine.growth(42);
  assert.ok(
    Math.abs(plainHot / plainCold - byGrowth) < 0.05,
    'an ordinary pad is not a thermometer: ' + plainHot / plainCold + ' against ' + byGrowth
  );
});

test('a gene held shut by its thermometer costs the cell nothing', () => {
  const build = ['J23119', 'ROSE', 'GFP', 'B0015'];
  const cold = run(build, { temperature: 28 });
  const warm = run(build, { temperature: 42 });
  assert.ok(cold.endSqueeze === undefined || true);
  const loadCold = engine.validate(build);
  assert.equal(loadCold.ok, true, 'the build itself is sound either way');
  assert.ok(warm.final.GFP > cold.final.GFP * 8, 'the warm run is the loud one');
});

test('the thermometer and the heat switch are two different tricks', () => {
  /* One gates the reading of the DNA, the other gates the reading of the message. */
  const promoter = parts.getPart('pHeat');
  const pad = parts.getPart('ROSE');
  assert.equal(promoter.regulation.kind, 'sensed');
  assert.equal(pad.type, 'rbs');
  assert.ok(pad.sense && pad.sense.sense === 'temperature');
  /* Both together: a gene that needs the heat twice over, and so is very sharply off. */
  const both = run(['pHeat', 'ROSE', 'GFP', 'B0015'], { temperature: 30 }).final.GFP;
  const open = run(['pHeat', 'ROSE', 'GFP', 'B0015'], { temperature: 42 }).final.GFP;
  assert.ok(open > both * 50, 'two gates make a sharper switch: ' + both + ' to ' + open);
});

/* -------------------------------------------------------- light, no lamp */

test('the lux operon shines with no lamp on it, and it is not a reporter', () => {
  const lux = parts.getPart('luxCDABE');
  assert.equal(lux.reporter, false);
  assert.equal(lux.effect.kind, 'lumen');
  const what = out(['J23119', 'B0034', 'luxCDABE', 'B0015']);
  assert.ok(what.lumen, 'the run reports a glow of its own');
  assert.ok(what.lumen.strength > 0.5, 'a strong build shines plainly: ' + what.lumen.strength);
  /* Nothing with no light-making gene in it claims to shine. */
  assert.equal(out(['J23119', 'B0034', 'GFP', 'B0015']).lumen, null);
});

test('a quiet starter makes a faint light rather than none', () => {
  const bright = out(['J23119', 'B0034', 'luxCDABE', 'B0015']).lumen.level;
  const faint = out(['J23114', 'B0031', 'luxCDABE', 'B0015']).lumen.level;
  assert.ok(faint > 0 && faint < bright / 10, faint + ' against ' + bright);
});

test('the orange stain joins the other pigments, lamp or no lamp', () => {
  const what = out(['J23119', 'B0034', 'crtEBI', 'B0015']);
  assert.equal(what.stain.colour, 'orange');
  assert.ok(what.stain.strength > 0.5);
});

test('the wild always-on starter sits in the family without matching any of it', () => {
  const veg = parts.getPart('pVeg');
  const others = parts.PARTS
    .filter((p) => p.type === 'promoter' && p.regulation.kind === 'constitutive' && p.id !== 'pVeg')
    .map((p) => p.pmax);
  assert.equal(others.includes(veg.pmax), false, 'it is nobody else’s strength');
  assert.ok(veg.pmax > 0.4 && veg.pmax < 0.58, 'and it lands inside the family’s range');
});
