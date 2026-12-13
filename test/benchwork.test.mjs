import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const bw = require('../js/benchwork.js');
const words = require('../js/words.js');
const ranks = require('../js/ranks.js');
const world = require('../js/world.js');
const profiles = require('../js/profiles.js');

const SEEDS = Array.from({ length: 300 }, (_, i) => bw.seedFor('plate', i + 1, i % 7));

test('the module is pure: no DOM, no storage', () => {
  const src = readFileSync(new URL('../js/benchwork.js', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/'[^'\n]*'/g, "''");
  for (const word of ['document', 'window', 'localStorage']) assert.ok(!src.includes(word), word);
});

test('one job for every rank room, each in a room the world has', () => {
  const rooms = [];
  for (const r of ranks.RANKS) for (const u of r.unlocks || []) if (u.kind === 'room') rooms.push(u.id);
  assert.deepEqual(bw.JOBS.map((j) => j.room).sort(), rooms.sort());
  for (const job of bw.JOBS) {
    assert.ok(world.ROOMS[job.room], job.room);
    const used = world.ROOMS[job.room].props.filter((p) => p.use === 'benchwork-' + job.id);
    assert.ok(used.length >= 1, job.room + ' has a prop for ' + job.id);
  }
});

test('every line a job can show fits the word budget', () => {
  const lines = [];
  for (const job of bw.JOBS) lines.push(job.ask);
  for (const s of SEEDS.slice(0, 40)) {
    const p = bw.plate(s);
    p.colonies.forEach((_, i) => lines.push(bw.pickColony(p, i).line));
    const st = bw.student(s);
    st.pieces.forEach((_, i) => lines.push(bw.mark(st, i).line));
    const c = bw.culture(s);
    for (let k = 1; k <= 8; k++) lines.push(bw.platedFrom(c, k).line);
    lines.push('OD ' + c.od);
    const pa = bw.paper(s);
    lines.push(pa.claim, bw.review(pa, true).line, bw.review(pa, false).line);
  }
  for (let t = 0; t <= 120; t += 3) lines.push(bw.heatShock(t).line);
  for (const line of lines) assert.ok(words.count(line) <= words.LIMIT, line);
});

test('a plate always has one brightest glowing colony and some satellites, apart', () => {
  for (const s of SEEDS) {
    const p = bw.plate(s);
    const best = p.colonies.filter((c) => c.glow === 1);
    assert.equal(best.length, 1);
    assert.ok(p.colonies.some((c) => c.glow === 0));
    for (const c of p.colonies) {
      assert.ok(c.glow === 1 || c.glow <= 0.85);
      assert.ok(Math.hypot(c.x, c.y) + c.size <= 0.87);
    }
    for (let i = 0; i < p.colonies.length; i++) for (let j = i + 1; j < p.colonies.length; j++) {
      const a = p.colonies[i], b = p.colonies[j];
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > a.size + b.size, 'colonies overlap');
    }
    const i = p.colonies.indexOf(best[0]);
    assert.equal(bw.pickColony(p, i).ok, true);
    assert.equal(bw.pickColony(p, p.colonies.findIndex((c) => c.glow === 0)).grade, 'dark');
  }
  assert.deepEqual(bw.plate(42), bw.plate(42), 'a seed makes the same plate');
});

test('heat shock: 45 seconds is best, short is timid and long cooks', () => {
  assert.equal(bw.heatShock(45).grade, 'perfect');
  assert.equal(bw.heatShock(41).ok, true);
  assert.equal(bw.heatShock(58).grade, 'fair');
  assert.equal(bw.heatShock(10).grade, 'short');
  assert.equal(bw.heatShock(90).grade, 'long');
  assert.ok(bw.heatShock(45).colonies > bw.heatShock(55).colonies);
  assert.ok(bw.heatShock(25).colonies > bw.heatShock(65).colonies, 'cooking costs more than caution');
});

test('marking: every student circuit is broken, and moving a marked piece fixes it', () => {
  assert.ok(bw.works(['promoter', 'rbs', 'gene', 'terminator']));
  assert.ok(bw.works(['promoter', 'rbs', 'gene', 'rbs', 'gene', 'terminator']));
  for (const s of SEEDS) {
    const st = bw.student(s);
    assert.ok(!bw.works(st.pieces), st.pieces.join(' '));
    assert.ok(st.fixes.length >= 1 && st.fixes.length < st.pieces.length, st.pieces.join(' '));
    for (let i = 0; i < st.pieces.length; i++) assert.equal(bw.mark(st, i).ok, st.fixes.includes(i));
  }
});

test('dilution: there is always a tube that gives a countable plate', () => {
  for (const s of SEEDS) {
    const c = bw.culture(s);
    assert.ok(c.od >= 0.2 && c.od <= 2.4);
    const good = bw.goodTubes(c);
    assert.ok(good.length >= 1 && good.length <= 2, 'od ' + c.od);
    assert.equal(bw.platedFrom(c, 1).grade, 'lawn');
    assert.equal(bw.platedFrom(c, 8).grade, 'sparse');
  }
});

test('peer review: sound figures should be accepted, flawed ones rejected', () => {
  const seen = new Set();
  for (const s of SEEDS) {
    const p = bw.paper(s);
    seen.add(p.flaw);
    assert.equal(bw.review(p, !p.flaw).ok, true);
    assert.equal(bw.review(p, !!p.flaw).ok, false);
    if (p.flaw === 'no-control') assert.equal(p.bars.length, 1);
    else assert.equal(p.bars.length, 2);
    if (p.flaw === 'overlap') assert.ok(p.bars[0].mean + p.bars[0].err > p.bars[1].mean - p.bars[1].err);
    if (!p.flaw) assert.ok(p.bars[0].mean + p.bars[0].err < p.bars[1].mean - p.bars[1].err);
    for (const b of p.bars) assert.equal(b.dots.length, p.flaw === 'one-repeat' ? 1 : 3);
  }
  assert.deepEqual([...seen].sort(), [null, 'no-control', 'one-repeat', 'overlap'].sort());
});

test('a job pays once per in-game day, on the first good result', () => {
  let rec = bw.sanitise(null);
  let out = bw.settle(rec, 'plate', 3, false);
  assert.equal(out.coins, 0); assert.equal(out.record.tries.plate, 1);
  out = bw.settle(out.record, 'plate', 3, true);
  assert.equal(out.coins, bw.REWARD);
  assert.ok(bw.paidToday(out.record, 'plate', 3));
  out = bw.settle(out.record, 'plate', 3, true);
  assert.equal(out.coins, 0, 'not twice a day');
  assert.equal(bw.settle(out.record, 'shock', 3, true).coins, bw.REWARD, 'jobs pay separately');
  assert.equal(bw.settle(out.record, 'plate', 4, true).coins, bw.REWARD, 'and again tomorrow');
  assert.equal(bw.settle(out.record, 'nope', 4, true).coins, 0);
  assert.deepEqual(bw.sanitise(JSON.parse(JSON.stringify(out.record))), out.record);
});

test('the record is kept per player', () => {
  assert.ok(profiles.PLAYER_KEYS.includes(bw.STORAGE_KEY));
});
