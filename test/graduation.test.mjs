/*
 * Tests for graduation day and the credits (js/graduation.js): the walk reaches the door,
 * the warmest friends stand nearest it, nobody says the same thing twice, Ode's speech is
 * about this player, Felix comes first in the credits, and the music ends on the theme.
 *
 * Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import G from '../js/graduation.js';
import audio from '../js/audio.js';
import world from '../js/world.js';
import friends from '../js/friends.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function roster(levels) {
  // levels: [[id, pointsAt]]
  return levels.map(function ([id, points]) {
    return { id: id, name: friends.nameOf(id), points: points, level: friends.levelAt(points) };
  });
}

test('graduation.js stays pure: no DOM, no storage, no chance', () => {
  const src = readFileSync(join(root, 'js', 'graduation.js'), 'utf8');
  const body = src.replace(/globalThis\.Splice[^;]*;/g, '');
  for (const banned of ['document.', 'window.', 'localStorage', 'Math.random', 'Date.now']) {
    assert.equal(body.includes(banned), false, 'graduation.js must not use ' + banned);
  }
});

test('the walk runs from the bridge to the hall step and ends facing Ode', () => {
  const start = G.along(0), end = G.along(G.routeLength() + 5);
  assert.equal(start.done, false);
  assert.equal(end.done, true);
  assert.equal(end.facing, 'up');
  assert.ok(end.y > G.ODE[1], 'the walker stops below Ode, facing her');
  const campus = world.ROOMS.campus;
  assert.ok(start.y < campus.tiles.length * 16, 'the bridge is on the campus');
  // it takes a ceremony's time, not a sprint's
  const seconds = G.routeLength() / G.WALK_SPEED;
  assert.ok(seconds > 10 && seconds < 40, 'the walk takes ' + seconds.toFixed(1) + 's');
});

test('the walk goes round the founder, not through her', () => {
  const statue = world.ROOMS.campus.props.find(function (p) { return p.id === 'statue'; });
  const [sx, sy, sw, sh] = statue.solid.map(function (v) { return v * 16; });
  for (let d = 0; d <= G.routeLength(); d += 2) {
    const p = G.along(d);
    const inside = p.x > sx - 6 && p.x < sx + sw + 6 && p.y > sy && p.y < sy + sh + 8;
    assert.equal(inside, false, 'walked through the statue at ' + p.x.toFixed(0) + ',' + p.y.toFixed(0));
  }
});

test('the warmest friends stand nearest the door, Ode is on the step not in the crowd', () => {
  const list = G.guests(roster([['morag', 2], ['priya', 30], ['ode', 40], ['iain', 14], ['pellet', 6]]));
  assert.deepEqual(list.map(function (g) { return g.id; }), ['priya', 'iain', 'pellet', 'morag']);
  assert.equal(list[0].level, 'close');
  const door = G.ODE;
  const dist = function (g) { return Math.hypot(g.x - door[0], g.y - door[1]); };
  // they stand in pairs either side of the path: each pair is further out than the one before
  for (let i = 2; i < list.length; i++) assert.ok(dist(list[i]) > dist(list[i - 2]), list[i].id + ' stands nearer than a warmer friend');
});

test('guests fill the spots without sharing one, and without the undrawn', () => {
  const everyone = friends.PEOPLE.map(function (p, i) { return [p.id, i * 3]; });
  const list = G.guests(roster(everyone), function (id) { return id !== 'vance'; });
  assert.ok(list.length <= G.SPOTS.length);
  assert.equal(list.some(function (g) { return g.id === 'vance'; }), false);
  const keys = new Set(list.map(function (g) { return g.x + ',' + g.y; }));
  assert.equal(keys.size, list.length);
});

test('nobody says the same thing twice as you pass', () => {
  const list = G.guests(roster([['priya', 30], ['iain', 25], ['morag', 23], ['agnes', 22], ['coll', 13], ['bex', 12], ['pellet', 7]]));
  const lines = G.passing(list, null).map(function (l) { return l.line; });
  assert.equal(new Set(lines).size, lines.length);
  for (const l of G.passing(list, null)) assert.ok(l.line.length > 10 && !l.line.includes('%s'));
  // a friend's own farewell (js/arcs.js) wins over the generic line
  const own = G.passing(list, function (id) { return id === 'iain' ? 'Iain hands you a bottle with your name on it.' : null; });
  assert.equal(own.find(function (l) { return l.id === 'iain'; }).line, 'Iain hands you a bottle with your name on it.');
});

test("Ode's speech is about this player", () => {
  const f = {
    name: 'Ailsa Brodie', stars: 61, rank: 'Reader', companion: 'Wisp', rivalry: 'won', dish: true, mystery: true,
    friends: G.guests(roster([['priya', 30], ['iain', 14]])),
    memories: [
      { title: 'First glow', line: 'The day the cell first glowed green' },
      { title: 'The latch', line: 'the night the toggle switch finally held' },
      { title: 'The fair', line: 'the science fair, in the rain' },
    ],
  };
  const s = G.speech(f);
  const all = s.lines.join(' ');
  for (const want of ['Ailsa Brodie', '61 stars', 'Wisp', 'Vance', '2003', 'the day the cell first glowed green',
    'the night the toggle switch finally held', 'the science fair', 'Priya', 'Reader', 'Graduated']) {
    assert.ok(all.includes(want), 'the speech should mention ' + want);
  }
  assert.equal(s.who, 'Professor Ode');
  assert.equal(new Set(s.lines).size, s.lines.length);
});

test('a bare save still gets a whole speech', () => {
  const s = G.speech({});
  assert.ok(s.lines.length >= 5);
  assert.ok(s.lines.join(' ').includes('The cat came'));
  assert.equal(s.lines.join(' ').includes('undefined'), false);
  assert.equal(s.lines.join(' ').includes('null'), false);
});

test('the credits open on Felix, alone, and the player is in the cast', () => {
  const cards = G.credits({ name: 'Ailsa', friends: G.guests(roster([['priya', 30]])), companion: 'Wisp' });
  assert.deepEqual(cards[0], { head: 'Made by', lines: ['Felix Walker'], big: true });
  const cast = cards.find(function (c) { return c.head === 'Starring'; });
  assert.equal(cast.lines[0], 'You, as Ailsa');
  assert.ok(cast.lines.some(function (l) { return l.includes('Priya'); }));
  assert.ok(cards.some(function (c) { return c.lines.some(function (l) { return l.includes('Wisp'); }); }));
  assert.equal(cards[cards.length - 1].lines[0], 'Thank you for playing.');
});

test('every outside source in the credits is one CREDITS.md names', () => {
  const credits = readFileSync(join(root, 'CREDITS.md'), 'utf8');
  for (const name of ['SBOL Visual', 'Endesga', 'Jersey 10', 'Tiny5', 'Chris Anderson', 'SpriteCook', 'mortarboard']) {
    assert.ok(credits.includes(name), 'CREDITS.md should name ' + name);
  }
});

test('the music builds: the walk hints at the theme, the credits play it and end home', () => {
  const C = audio.composer;
  const walk = G.score(C, 'walk'), roll = G.score(C, 'credits');
  for (const s of [walk, roll]) {
    assert.ok(s.steps > 0 && s.stepLen > 0);
    for (const n of s.notes) {
      assert.ok(Number.isFinite(n.midi) && n.t >= 0 && n.t + n.len <= s.steps + 0.001, 'a note in the score');
    }
  }
  // the walk has no drums; the credits only get them on the last time round
  assert.equal(walk.drums.length, 0);
  const firstDrum = Math.min.apply(null, roll.drums.map(function (d) { return d.t; }));
  assert.ok(firstDrum >= 16 * 16, 'drums come in on the third pass');
  // the theme's opening climb is in the credits lead, three times
  const opening = C.THEME[0].length;
  const leadsAtBarStarts = [0, 8, 16].map(function (bar) {
    return roll.notes.filter(function (n) { return n.voice === 'lead' && n.t >= bar * 16 && n.t < bar * 16 + 16; }).length;
  });
  for (const k of leadsAtBarStarts) assert.equal(k, opening);
  // it ends on the home chord
  const last = roll.notes.filter(function (n) { return n.t === roll.steps - 32; });
  assert.ok(last.some(function (n) { return n.voice === 'pad' && (n.midi - C.TITLE_KEY.root) % 12 === 0; }));
  // and lasts as long as credits should
  const seconds = roll.steps * roll.stepLen;
  assert.ok(seconds > 60 && seconds < 110, 'credits music runs ' + seconds.toFixed(0) + 's');
});

test('the tour stays on the campus', () => {
  const campus = world.ROOMS.campus;
  const W = campus.tiles[0].length * 16, H = campus.tiles.length * 16;
  for (let k = 0; k <= 1; k += 0.05) {
    const c = G.tourAt(k);
    assert.ok(c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H);
  }
});

test('the record: graduated once, watched as often as you like', () => {
  let r = G.sanitise(null);
  assert.equal(r.graduated, false);
  r = G.graduate(G.graduate(r));
  assert.deepEqual(r, { graduated: true, watched: 2 });
  assert.deepEqual(G.sanitise({ graduated: 'yes', watched: -3 }), { graduated: false, watched: 0 });
});

test('the page loads the ceremony, its style and the mortarboard', () => {
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('js/graduation.js') && html.includes('js/graduation-ui.js'));
  assert.ok(html.indexOf('js/graduation.js') < html.indexOf('js/graduation-ui.js'));
  assert.ok(html.indexOf('js/world-view.js') < html.indexOf('js/graduation-ui.js'));
  assert.ok(html.includes('css/graduation.css'));
  assert.ok(existsSync(join(root, 'assets', 'world', 'spritecook', 'mortarboard.png')));
});

test('a save carries the graduation with the player', () => {
  const src = readFileSync(join(root, 'js', 'profiles.js'), 'utf8');
  assert.ok(src.includes("'splice.graduation.v1'"));
});
