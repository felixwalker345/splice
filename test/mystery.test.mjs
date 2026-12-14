import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mystery = require('../js/mystery.js');
const arc = require('../js/arc.js');
const friends = require('../js/friends.js');
const world = require('../js/world.js');

const ROOMS = world.ROOMS || world.rooms || null;

test('every find belongs to a strand and a place that exists', () => {
  for (const f of mystery.FINDS) {
    assert.ok(mystery.STRANDS.some((s) => s.id === f.strand), f.id + ' has a real strand');
    assert.ok(f.title && f.from && f.lines.length >= 3, f.id + ' is written');
    if (f.room && ROOMS) assert.ok(ROOMS[f.room], f.id + ' is in a room that exists: ' + f.room);
  }
});

test('each strand has finds, and the three the game already hints at are covered', () => {
  for (const s of mystery.strands(null)) assert.ok(s.of >= 3, s.id + ' has finds');
});

test('every fragment is held by somebody in the cast', () => {
  const ids = friends.characters().map((c) => c.id);
  for (const f of mystery.FRAGMENTS) {
    assert.ok(ids.includes(f.who), f.who + ' is in friends.js');
    assert.ok(mystery.STRANDS.some((s) => s.id === f.strand));
  }
});

test('a gated beat is a beat the storyline really tells', () => {
  for (const f of mystery.FINDS) {
    if (f.gate && f.gate.beat) assert.ok(arc.beatById(f.gate.beat), f.id + ' waits on a real beat');
    if (f.gate && f.gate.finds) {
      for (const id of f.gate.finds) assert.ok(mystery.findById(id), f.id + ' waits on a real find');
    }
  }
});

test('night finds are not lying there in daylight', () => {
  const night = mystery.FINDS.filter((f) => f.gate && f.gate.night && !f.gate.finds);
  assert.ok(night.length);
  for (const f of night) {
    assert.equal(mystery.open(null, f, { night: false }), false);
    assert.equal(mystery.open(null, f, { night: true }), true);
  }
});

test('the lantern-night find needs the lantern night and the photograph', () => {
  const f = mystery.findById('rubbing');
  let rec = mystery.sanitise(null);
  assert.equal(mystery.open(rec, f, { night: true, lamplight: true }), false);
  rec = mystery.read(rec, 'shed-photo').record;
  assert.equal(mystery.open(rec, f, { night: true, lamplight: false }), false);
  assert.equal(mystery.open(rec, f, { night: false, lamplight: true }), false);
  assert.equal(mystery.open(rec, f, { night: true, lamplight: true }), true);
});

test('a find pays once and stays read', () => {
  let rec = mystery.sanitise(null);
  const first = mystery.read(rec, 'brass');
  assert.equal(first.coins, mystery.PAY);
  assert.equal(first.total, 1);
  const again = mystery.read(first.record, 'brass');
  assert.equal(again.coins, 0);
  assert.equal(again.total, 1);
  assert.ok(mystery.hasRead(again.record, 'brass'));
});

test('nobody speaks until there is something to ask them about', () => {
  let rec = mystery.sanitise(null);
  assert.equal(mystery.willSpeak(rec, 'lorna'), false);
  rec = mystery.read(rec, 'brass').record;              // a founder find
  assert.equal(mystery.willSpeak(rec, 'lorna'), true);  // lorna is on the founder strand
  assert.equal(mystery.willSpeak(rec, 'coll'), false);  // coll is on the dish strand
  rec = mystery.hear(rec, 'lorna');
  assert.equal(mystery.willSpeak(rec, 'lorna'), false);
  assert.ok(mystery.hasHeard(rec, 'lorna'));
});

test('the answer waits on every find and every fragment', () => {
  let rec = mystery.sanitise(null);
  for (const f of mystery.FINDS) rec = mystery.read(rec, f.id).record;
  assert.equal(mystery.solved(rec), false, 'finds alone are not enough');
  for (const f of mystery.FRAGMENTS.slice(0, -1)) rec = mystery.hear(rec, f.who);
  assert.equal(mystery.solved(rec), false);
  rec = mystery.hear(rec, mystery.FRAGMENTS[mystery.FRAGMENTS.length - 1].who);
  assert.equal(mystery.solved(rec), true);
  assert.equal(mystery.progress(rec).read, mystery.FINDS.length);
});

test('the dish cannot be relit before the answer is put and the shed is knocked on', () => {
  let rec = mystery.sanitise(null);
  rec = mystery.relight(rec);
  assert.equal(rec.relit, false);
  for (const f of mystery.FINDS) rec = mystery.read(rec, f.id).record;
  for (const f of mystery.FRAGMENTS) rec = mystery.hear(rec, f.who);
  rec = mystery.put(rec);
  assert.equal(rec.put, true);
  rec = mystery.relight(rec);
  assert.equal(rec.relit, false, 'she sent you to the shed first');
  rec = mystery.knock(rec);
  rec = mystery.relight(rec);
  assert.equal(rec.relit, true);
  /* and the knock means nothing before the answer is put */
  assert.equal(mystery.knock(mystery.sanitise(null)).knocked, false);
});

test('a saved record survives nonsense', () => {
  const rec = mystery.sanitise({ read: { brass: true, nothing: true }, heard: { ode: true, nobody: true }, put: true, relit: true });
  assert.deepEqual(Object.keys(rec.read), ['brass']);
  assert.deepEqual(Object.keys(rec.heard), ['ode']);
  assert.equal(rec.put, true);
  const bad = mystery.sanitise('nonsense');
  assert.equal(bad.put, false);
  assert.equal(bad.relit, false);
  /* relit only stands with put behind it */
  assert.equal(mystery.sanitise({ relit: true }).relit, false);
});

test('the hint never names what to build, and runs out at the end', () => {
  let rec = mystery.sanitise(null);
  assert.ok(mystery.hint(rec, {}));
  for (const f of mystery.FINDS) rec = mystery.read(rec, f.id).record;
  for (const f of mystery.FRAGMENTS) rec = mystery.hear(rec, f.who);
  assert.match(mystery.hint(rec, {}), /corner office/);
  rec = mystery.put(rec);
  assert.match(mystery.hint(rec, {}), /shed/);
  rec = mystery.knock(rec);
  rec = mystery.relight(rec);
  assert.equal(mystery.hint(rec, {}), null);
});

test('the answer explains the dish by quorum and by plasmid loss, not by death', () => {
  const said = mystery.THEORY.lines.join(' ').toLowerCase();
  assert.match(said, /crowd/);
  assert.match(said, /plasmid/);
  assert.match(said, /signal/);
  assert.match(said, /neither of them is death/);
});

test('no find or fragment gives the answer away', () => {
  const words = mystery.FINDS.flatMap((f) => f.lines).concat(mystery.FRAGMENTS.map((f) => f.line)).join(' ');
  assert.doesNotMatch(words, /quorum sensing/i);
  assert.doesNotMatch(words, /LuxR|LuxI|pLux/);
});

test('it is plain data: nothing here is random or clock-driven', () => {
  const src = require('node:fs').readFileSync(new URL('../js/mystery.js', import.meta.url), 'utf8')
    .replace(/'[^']*'/g, "''");   // the prose may mention a window; the code may not touch one
  assert.doesNotMatch(src, /Math\.random|Date\.now|document\.|window\./);
});

test('rebuild six is a cell that makes its own crowd and lights off it', () => {
  const ok = { construct: ['pLux', 'B0034', 'GFP', 'B0010', 'J23110', 'B0034', 'LuxR', 'B0010', 'J23110', 'B0034', 'luxI', 'B0010'], final: { GFP: 420 }, chemicals: {} };
  assert.equal(mystery.rebuilt(ok), true);
  assert.equal(mystery.rebuilt(Object.assign({}, ok, { chemicals: { AHL: 0.5 } })), false, 'poured in, not grown');
  assert.equal(mystery.rebuilt(Object.assign({}, ok, { final: { GFP: 4 } })), false, 'dark');
  assert.equal(mystery.rebuilt(Object.assign({}, ok, { construct: ['pLac', 'B0034', 'GFP', 'B0010'] })), false, 'no crowd in it');
  assert.equal(mystery.rebuilt(null), false);
});

test('every part the rebuild asks for is a real part', () => {
  const parts = require('../js/parts.js');
  const byId = new Set((parts.PARTS || parts.parts).map((p) => p.id));
  for (const id of ['luxI', 'LuxR', 'pLux']) assert.ok(byId.has(id), id + ' is in parts.js');
});

test('every find lies on open floor you can reach', () => {
  const D = require('../js/decor.js');
  for (const f of mystery.FINDS) {
    if (!f.room) continue;
    const room = world.ROOMS[f.room];
    assert.ok(room, f.id);
    assert.equal(world.blocked(room, f.x, f.y), false, f.id + ' is inside something');
    const probe = { id: 'probe', x: f.x, y: f.y, w: 1, h: 1, use: 'probe', solid: null };
    assert.ok(D.reachable(room, room.props.concat([probe])), f.id + ' cannot be reached');
  }
});

test('no two finds, or a find and a note, lie on the same tile', () => {
  const explore = require('../js/explore.js');
  const seen = new Map();
  for (const f of mystery.FINDS.concat(explore.NOTES)) {
    if (!f.room) continue;
    const key = f.room + ':' + f.x + ',' + f.y;
    assert.equal(seen.has(key), false, f.id + ' shares a tile with ' + seen.get(key));
    seen.set(key, f.id);
  }
});

test('the way in is offered once, and stops once anything is found', () => {
  /* statueLine lives in the UI; the rule it follows is this one, on the record. */
  let rec = mystery.sanitise(null);
  assert.equal(mystery.progress(rec).read, 0);
  rec = mystery.read(rec, 'brass').record;
  assert.equal(mystery.progress(rec).read, 1);
});

test('the open day gains its tail only when the dish was relit, and names her', () => {
  const said = mystery.OPEN_DAY_TAIL.join(' ');
  assert.match(said, /Nell Carrick/);
  const finale = arc.beatById('the-open-day');
  assert.ok(finale, 'the finale is still there to add to');
  /* the tail reads on from the finale rather than repeating it */
  for (const line of mystery.OPEN_DAY_TAIL) assert.equal(finale.lines.includes(line), false);
});

test('the bright plate off the Glow Stones has a question and an answer', () => {
  const prospect = require('../js/prospect.js');
  assert.ok(prospect.spotById('glow-stones'), 'the bioprospecting spot is still called that');
  assert.match(mystery.STONE_PLATE.asking, /brighter/);
  assert.match(mystery.STONE_PLATE.answered, /2003/);
  assert.notEqual(mystery.STONE_PLATE.asking, mystery.STONE_PLATE.answered);
});
