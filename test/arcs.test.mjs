import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const arcs = require('../js/arcs.js');
const friends = require('../js/friends.js');
const world = require('../js/world.js');

function allLines() {
  const out = [];
  for (const who of arcs.cast()) {
    const arc = arcs.ARCS[who];
    out.push(arc.open);
    for (const b of arc.beats) {
      out.push(...b.lines);
      if (b.hint) out.push(b.hint);
      for (const extra of Object.values(b.also || {})) out.push(...extra);
      for (const o of b.choice ? b.choice.options : []) {
        out.push(...o.lines, ...(o.later ? o.later.lines : []), ...o.after, o.farewell, o.label);
      }
    }
  }
  return out;
}

test('every arc belongs to somebody friends.js knows', () => {
  for (const who of arcs.cast()) assert.ok(friends.storiesOf(who).length, who);
});

test('no line on screen tops the twelve-word budget', () => {
  for (const line of allLines()) {
    assert.ok(arcs.wordCount(line) <= arcs.WORDS, `${arcs.wordCount(line)} words: ${line}`);
  }
});

test('no two lines are the same', () => {
  const lines = allLines();
  assert.equal(new Set(lines).size, lines.length);
});

test('every arc ends on a choice of two with a payoff and a farewell', () => {
  for (const who of arcs.cast()) {
    const beats = arcs.ARCS[who].beats;
    const last = beats[beats.length - 1];
    assert.ok(last.choice && last.choice.options.length >= 2, who);
    for (const o of last.choice.options) {
      assert.ok(o.later && o.later.lines.length, `${who}/${o.id} later`);
      assert.ok(o.after.length && o.farewell, `${who}/${o.id} after`);
    }
    assert.ok(['friend', 'close'].includes(last.at), who);
    for (const b of beats.slice(0, -1)) assert.equal(b.choice, undefined, b.id);
  }
});

test('every meeting place is a real room', () => {
  for (const who of arcs.cast()) {
    for (const b of arcs.ARCS[who].beats) {
      if (b.where) assert.ok(world.ROOMS[b.where.room], b.id + ' ' + b.where.room);
      for (const o of b.choice ? b.choice.options : []) if (o.room) assert.ok(world.ROOMS[o.room.room], o.id);
    }
  }
});

test('beats wait for the friendship, in order, and for the right hour and room', () => {
  let r = arcs.sanitise(null);
  assert.equal(arcs.offer(r, 'priya', { level: 'met', room: 'main', hour: 18 }), null);
  const hint = arcs.offer(r, 'priya', { level: 'warm', room: 'main', hour: 10 });
  assert.equal(hint.kind, 'hint');
  const beat = arcs.offer(r, 'priya', { level: 'warm', room: 'main', hour: 18 });
  assert.equal(beat.kind, 'beat');
  assert.equal(beat.beat.id, 'priya-jar');
  r = arcs.see(r, 'priya-jar');
  /* the next one needs a friend, not just warm */
  assert.equal(arcs.offer(r, 'priya', { level: 'warm', room: 'campus', hour: 8 }), null);
  assert.equal(arcs.offer(r, 'priya', { level: 'friend', room: 'campus', hour: 8 }).beat.id, 'priya-timetable');
});

test('a meeting moves the person, and only in its window', () => {
  const r = arcs.sanitise(null);
  assert.equal(arcs.whereIs(r, 'priya', { level: 'friend', hour: 8 }), undefined);
  const r2 = arcs.see(r, 'priya-jar');
  assert.equal(arcs.whereIs(r2, 'priya', { level: 'friend', hour: 8 }).room, 'campus');
  assert.equal(arcs.whereIs(r2, 'priya', { level: 'friend', hour: 14 }), undefined);
});

test('windows wrap midnight', () => {
  const w = { from: 21, to: 5 };
  assert.ok(arcs.within(w, 23) && arcs.within(w, 2));
  assert.ok(!arcs.within(w, 12));
});

test('the world flag gates Vance until the glow-off is settled', () => {
  const r = arcs.sanitise(null);
  const at = { level: 'close', room: 'hall', hour: 22 };
  assert.equal(arcs.offer(r, 'vance', at), null);
  assert.equal(arcs.offer(r, 'vance', { ...at, flags: { 'glow-off': true } }).beat.id, 'vance-late');
});

test('also-lines join when their flag is true', () => {
  let r = arcs.sanitise(null);
  r = arcs.see(arcs.see(r, 'ode-window'), 'ode-register');
  const at = { level: 'close', room: 'chapel', hour: 23 };
  const plain = arcs.offer(r, 'ode', at).lines.length;
  assert.equal(arcs.offer(r, 'ode', { ...at, flags: { relit: true } }).lines.length, plain + 1);
});

test('a choice pays off days later, then they stand somewhere new and say new things', () => {
  let r = arcs.sanitise(null);
  for (const b of arcs.ARCS.priya.beats) r = arcs.see(r, b.id);
  r = arcs.choose(r, 'priya', 'reef', 10);
  /* away at the reef for two days */
  assert.equal(arcs.whereIs(r, 'priya', { day: 11 }), null);
  assert.equal(arcs.offer(r, 'priya', { day: 11 }), null);
  assert.equal(arcs.farewell(r, 'priya'), arcs.ARCS.priya.open);
  const later = arcs.offer(r, 'priya', { day: 12 });
  assert.equal(later.kind, 'later');
  r = arcs.settle(r, 'priya');
  assert.deepEqual(arcs.keepsakes(r).map((k) => k.id), ['sea-glass']);
  assert.equal(arcs.offer(r, 'priya', { day: 13 }), null);
  assert.ok(arcs.remarks(r, 'priya').length);
  assert.equal(arcs.ended(r, 'priya').choice, 'reef');
  assert.match(arcs.farewell(r, 'priya'), /Marine/);
  /* a second choice does not overwrite the first */
  assert.equal(arcs.choose(r, 'priya', 'brother', 14).chose.priya, 'reef');
});

test('payoff rooms: Ode at the shed at dusk, Pellet by your bench', () => {
  let r = arcs.sanitise(null);
  for (const b of arcs.ARCS.ode.beats) r = arcs.see(r, b.id);
  r = arcs.settle(arcs.choose(r, 'ode', 'walk', 3), 'ode');
  assert.equal(arcs.whereIs(r, 'ode', { hour: 18, day: 5 }).room, 'campus');
  assert.equal(arcs.whereIs(r, 'ode', { hour: 10, day: 5 }), undefined);
  for (const b of arcs.ARCS.pellet.beats) r = arcs.see(r, b.id);
  r = arcs.settle(arcs.choose(r, 'pellet', 'storm', 3), 'pellet');
  assert.equal(arcs.whereIs(r, 'pellet', { hour: 3, day: 9 }).room, 'main');
});

test('one chat a day counts', () => {
  let got = arcs.chat(null, 'ode', 4);
  assert.ok(got.fresh);
  got = arcs.chat(got.record, 'ode', 4);
  assert.ok(!got.fresh);
  assert.ok(arcs.chat(got.record, 'ode', 5).fresh);
});

test('nobody has a farewell before their arc starts', () => {
  for (const who of arcs.cast()) assert.equal(arcs.farewell(null, who), null);
});

test('sanitise throws out junk', () => {
  const r = arcs.sanitise({ seen: { nope: true, 'ode-window': true }, chose: { ode: 'fly', priya: 'reef' }, keep: [3, 'x'] });
  assert.deepEqual(Object.keys(r.seen), ['ode-window']);
  assert.deepEqual(Object.keys(r.chose), ['priya']);
  assert.deepEqual(r.keep, ['x']);
});

test('the arcs keep the no-randomness rule', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../js/arcs.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random|Date\.now/.test(src));
});

test('every meeting spot is open floor and not somebody else\'s usual place', () => {
  for (const who of arcs.cast()) {
    for (const b of arcs.ARCS[who].beats) {
      const spots = [b.where].concat((b.choice ? b.choice.options : []).map((o) => o.room)).filter((s) => s && s.x != null);
      for (const s of spots) {
        const room = world.ROOMS[s.room];
        assert.ok(!world.blocked(room, s.x, s.y), `${who} ${s.room} ${s.x},${s.y} is blocked`);
        const home = friends.characters().filter((c) => c.room === s.room && c.id !== who);
        const taken = (world.SPOTS[s.room] || []).slice(0, home.length);
        assert.ok(!taken.some(([x, y]) => x === s.x && y === s.y), `${who} stands on someone in ${s.room}`);
      }
    }
  }
});

test('every client has a story of their own', () => {
  const clients = require('../js/clients.js');
  for (const c of clients.CLIENTS || clients.PEOPLE || []) assert.ok(arcs.ARCS[c.id], c.id);
  assert.equal(arcs.cast().length, 13);
});

test('a client met at home only at some hours stays home, and hints otherwise', () => {
  const r = arcs.sanitise(null);
  assert.equal(arcs.whereIs(r, 'rab', { level: 'warm', hour: 6 }), undefined);
  assert.equal(arcs.offer(r, 'rab', { level: 'warm', room: 'hall', hour: 14 }).kind, 'hint');
  assert.equal(arcs.offer(r, 'rab', { level: 'warm', room: 'hall', hour: 5 }).kind, 'beat');
});
