import test from 'node:test';
import assert from 'node:assert/strict';
import W from '../js/world.js';
import wander from '../js/world-wander.js';

/* A room with its cast standing at their SPOTS, as js/world-view.js dresses it. */
function dressed(id) {
  const base = W.ROOMS[id];
  const people = (W.SPOTS[id] || []).map((s, i) => ({ id: 'npc-' + i, npc: 'n' + i, x: s[0], y: s[1], w: 1, h: 1, solid: null, use: 'talk' }));
  return Object.assign({}, base, { props: base.props.concat(people) });
}

for (const id of Object.keys(W.SPOTS)) {
  if (!(W.SPOTS[id] || []).length) continue;
  test('people in ' + id + ' stay near home and out of the way', () => {
    const room = dressed(id);
    const player = { x: -100, y: -100 };
    const cast = room.props.filter((p) => p.npc);
    const homes = cast.map((p) => [p.x, p.y]);
    const moved = cast.map(() => false);
    for (let t = 0; t < 120; t += 1 / 30) {
      cast.forEach((p, i) => {
        wander.move(room, p, player, t, i);
        assert.ok(Math.abs(p.x - homes[i][0]) <= wander.RANGE && Math.abs(p.y - homes[i][1]) <= wander.RANGE, id + ': strayed');
        if (p.x !== homes[i][0] || p.y !== homes[i][1]) {
          moved[i] = true;
          assert.ok(!wander.keepClear(room, p.x, p.y), id + ': stood in a doorway or in front of something you use');
        }
      });
    }
    // somebody in every room gets up and strolls, unless their patch has no free tile at all
    const anyFree = cast.some((p) => {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if ((dx || dy) && wander.free(room, p.wander.home[0] + dx, p.wander.home[1] + dy, player, new Set(cast))) return true;
      }
      return false;
    });
    if (anyFree) assert.ok(moved.some(Boolean), id + ': nobody moved');
  });
}

test('talking to someone stops them where they stand', () => {
  const room = dressed('library');
  const p = room.props.find((q) => q.npc);
  wander.setup(p, 0);
  wander.hold(p);
  const at = [p.x, p.y];
  for (let t = 0; t < 3; t += 1 / 30) wander.move(room, p, { x: -100, y: -100 }, t, 0);
  assert.deepEqual([p.x, p.y], at);
});

test('nobody walks onto the player', () => {
  const room = dressed('library');
  const p = room.props.find((q) => q.npc);
  wander.setup(p, 0);
  const player = { x: 0, y: 0 };
  for (let t = 0; t < 60; t += 1 / 30) {
    wander.move(room, p, player, t, 0);
    player.x = p.wander.to ? p.wander.to[0] * W.TILE + 8 : player.x;   // stand where they were heading
    player.y = p.wander.to ? p.wander.to[1] * W.TILE + 14 : player.y;
    assert.ok(Math.hypot(p.px - player.x, p.py - player.y) >= 1 || !p.wander.to);
  }
});
