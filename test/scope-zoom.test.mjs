/*
 * Zooming into the cell: every molecule the scope draws is counted from the engine's
 * own numbers (js/scope-micro.js), and what it says when tapped fits the word budget.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
const read = (...p) => readFileSync(join(here, '..', ...p), 'utf8');
const engine = require('../js/engine.js');
const micro = require('../js/scope-micro.js');

const treeOf = (ids) => engine.validate(ids).tree;
const switchStrand = ['pLac', 'B0034', 'GFP', 'B0010'];

test('the zoom loads in order and stays small (rule: new files under 800 lines)', () => {
  const html = read('index.html');
  const at = (f) => html.indexOf('src="js/' + f + '"');
  assert.ok(at('engine.js') < at('scope-micro.js') && at('scope-micro.js') < at('scope.js'));
  assert.ok(at('scope.js') < at('scope-zoom.js') && at('scope-zoom.js') < at('app.js'));
  for (const f of ['scope-micro.js', 'scope-zoom.js', 'scope.js']) assert.ok(read('js', f).split('\n').length < 800, f);
});

test('the census is pure: no window, no document', () => {
  const src = read('js', 'scope-micro.js');
  assert.doesNotMatch(src.replace(/\/\*[\s\S]*?\*\//g, ''), /\b(window|document)\b/);
});

test('a blocker sits on its start piece exactly as long as the model holds it shut', () => {
  const tree = treeOf(switchStrand);
  const shut = micro.census({ tree, levels: {}, activities: [0.01], chemicals: {} }).units[0];
  const open = micro.census({ tree, levels: {}, activities: [0.9], chemicals: { IPTG: 1 } }).units[0];
  assert.equal(shut.who, 'LacI');
  assert.ok(shut.held > 0.9, 'no IPTG: LacI holds pLac shut ' + shut.held);
  assert.ok(open.held < 0.2, 'IPTG: LacI mostly lifted ' + open.held);
  assert.ok(open.grabbed > 0.9 && shut.grabbed === 0, 'IPTG clings to the LacI it pulls off');
  /* The share it is open matches the engine's own regulation, leak aside. */
  const promoter = tree.units[0].promoter;
  const blockers = engine.blockerLevels({});
  const reg = engine.regulation(promoter, { IPTG: 1 }, blockers);
  assert.ok(Math.abs((1 - open.held) - reg) < 0.02);
});

test('polymerases set off as often as the start piece fires, and only during a run', () => {
  const tree = treeOf(switchStrand);
  const before = micro.census({ tree, levels: {}, activities: null, chemicals: {} });
  const slow = micro.census({ tree, levels: {}, activities: [0.1], chemicals: {} });
  const fast = micro.census({ tree, levels: {}, activities: [0.9], chemicals: {} });
  assert.equal(before.running, false);
  assert.equal(before.units[0].rate, 0);
  assert.ok(fast.units[0].rate > slow.units[0].rate);
});

test('more protein is always more beads, never past the cap', () => {
  let last = 0;
  for (const au of [0, 1, 10, 50, 100, 300, 1000, 5000]) {
    const n = micro.beads(au);
    assert.ok(n >= last && n <= micro.MAX_BEADS, au + ' AU -> ' + n);
    last = n;
  }
  assert.equal(micro.beads(0), 0);
  assert.equal(micro.beads(2), 1);
});

test('every protein in the cell is counted, the host blockers included', () => {
  const c = micro.census({ tree: treeOf(switchStrand), levels: { GFP: 400 }, activities: [0.9], chemicals: { IPTG: 1 } });
  const names = c.proteins.map((p) => p.name);
  assert.ok(names.includes('GFP') && names.includes('LacI'));
  assert.equal(c.proteins.find((p) => p.name === 'GFP').role, 'light');
  assert.ok(c.inducers.find((i) => i.name === 'IPTG').specks > 0);
});

test('a missing stop piece and a missing landing pad both show', () => {
  const c = micro.census({ tree: treeOf(['pLac', 'GFP']), levels: {}, activities: [0.5], chemicals: {} });
  assert.equal(c.units[0].stops, false);
  assert.ok(c.units[0].genes[0].stranded);
});

test('everything a tapped molecule says fits the 12-word budget', () => {
  const long = 'Lengthyname';
  const kinds = ['polymerase', 'runaway', 'message', 'ribosome', 'lost-ribosome', 'held', 'docked', 'grabbed', 'free',
    'inducer', 'light', 'protein', 'sensor', 'clamp', 'ring', 'start', 'landing', 'gene', 'stop', 'wall', 'cytoplasm'];
  for (const kind of kinds) {
    for (const reading of [true, false]) {
      const line = micro.say({ kind, reading, promoter: long, protein: long, who: long, inducer: long, name: long,
        au: 1234, sense: 'cold', n: '20 to 30', rbs: long, terminator: long });
      assert.ok(line.split(/\s+/).length <= 12, kind + ': ' + line);
      assert.doesNotMatch(line, /undefined|NaN/, kind);
    }
  }
});
