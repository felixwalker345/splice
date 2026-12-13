/*
 * The stations lab: part roles, the shapes they take on the rail, the drawers they
 * live in, and the run that is carried from bench to incubator to scope.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const stations = require('../js/stations.js');
const parts = require('../js/parts.js');
const engine = require('../js/engine.js');
const profiles = require('../js/profiles.js');
const settings = require('../js/settings.js');

test('the stations module touches neither window nor document', () => {
  const raw = readFileSync(new URL('../js/stations.js', import.meta.url), 'utf8');
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false, 'stations.js must not use document');
  assert.equal(/\bwindow\b/.test(source), false, 'stations.js must not use window');
  assert.equal(/\blocalStorage\b/.test(source), false, 'stations.js must not use localStorage');
});

/* ------------------------------------------------------------------- the roles */

test('every part type has a role and every role has a shape', () => {
  for (const type of parts.TYPE_ORDER) {
    const role = stations.ROLE_OF_TYPE[type];
    assert.ok(role, type + ' has no role');
    assert.ok(stations.shapeOf(role), role + ' has no shape');
  }
});

test('every part in the library has a role', () => {
  for (const p of parts.PARTS) {
    assert.ok(stations.roleOf(p.id), p.id + ' has no role');
  }
});

test('a part nobody has heard of has no role rather than throwing', () => {
  assert.equal(stations.roleOf('NOT_A_PART'), null);
});

/* -------------------------------------------------------------------- the rail */

test('the rail refuses a gene before its starter', () => {
  const rail = stations.place(stations.newRun(), 'J23119', 0).rail;
  assert.equal(stations.canPlace(rail, 'GFP', 0).ok, false);
  assert.equal(stations.canPlace(rail, 'GFP', 1).ok, true);
});

test('a refusal says why, in a line a person could read out', () => {
  const rail = stations.place(stations.newRun(), 'J23119', 0).rail;
  const why = stations.canPlace(rail, 'GFP', 0).why;
  assert.ok(why.length > 0 && why.length < 90);
  assert.ok(!why.includes('\n'));
});

test('the stop piece will not go in front of the gene it stops', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.place(run, 'GFP', 1);
  assert.equal(stations.canPlace(run.rail, 'B0015', 1).ok, false);
  assert.equal(stations.canPlace(run.rail, 'B0015', 2).ok, true);
});

test('lifting a piece off the rail leaves the rest in order', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.place(run, 'GFP', 1);
  run = stations.place(run, 'B0015', 2);
  assert.deepEqual(stations.lift(run.rail, 1), ['J23119', 'B0015']);
});

/* ----------------------------------------------------------------- the drawers */

test('a drawer whose role has no unlocked parts is shut and unlabelled', () => {
  const made = stations.drawers({ unlocked: ['J23119'] }).find((d) => d.role === 'make');
  assert.equal(made.shut, true);
  assert.equal(made.label, null);
  assert.deepEqual(made.parts, []);
});

test('an unlocked drawer carries its parts and a label', () => {
  const start = stations.drawers({ unlocked: ['J23119'] }).find((d) => d.role === 'start');
  assert.equal(start.shut, false);
  assert.ok(start.label);
  assert.deepEqual(start.parts, ['J23119']);
});

test('the drawers come in the order the rail reads', () => {
  const got = stations.drawers({ unlocked: [] }).map((d) => d.role);
  assert.deepEqual(got, stations.ROLES);
});

/* --------------------------------------------------------------------- the run */

test('an empty run describes itself and never throws', () => {
  assert.equal(typeof stations.describe(stations.newRun()), 'string');
});

test('a rail holding only a starter still describes itself', () => {
  const run = stations.place(stations.newRun(), 'J23119', 0);
  assert.equal(typeof stations.describe(run), 'string');
});

test('sealing fits a default RBS in front of every gene', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.place(run, 'GFP', 1);
  run = stations.place(run, 'B0015', 2);
  const ids = stations.seal(run).ids;
  assert.deepEqual(ids, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(engine.validate(ids).ok, true);
});

test('a volume knob the player placed suppresses the default', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.place(run, 'B0031', 1);
  run = stations.place(run, 'GFP', 2);
  run = stations.place(run, 'B0015', 3);
  assert.deepEqual(stations.seal(run).ids, ['J23119', 'B0031', 'GFP', 'B0015']);
});

test('a tube cannot be taken to the scope before the incubator', () => {
  const run = stations.seal(stations.place(stations.newRun(), 'J23119', 0));
  const got = stations.accepts(run, 'scope');
  assert.equal(got.ok, false);
  assert.match(got.why, /warm box/);
});

test('an incubated sample is accepted at the scope', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.incubate(stations.seal(run));
  assert.equal(stations.accepts(run, 'scope').ok, true);
});

test('the bench always accepts you back', () => {
  for (const run of [stations.newRun(), stations.seal(stations.newRun())]) {
    assert.equal(stations.accepts(run, 'bench').ok, true);
  }
});

test('what is in your hands depends on the stage', () => {
  const run = stations.newRun();
  assert.equal(stations.carry(run), null);
  assert.equal(stations.carry(stations.seal(run)), 'tube');
  assert.equal(stations.carry(stations.incubate(stations.seal(run))), 'tube-live');
});

test('placing never changes the run it was given', () => {
  const run = stations.newRun();
  stations.place(run, 'J23119', 0);
  assert.deepEqual(run.rail, []);
});

test('the four stations are the four stations', () => {
  assert.deepEqual(stations.STATIONS, ['bench', 'conditions', 'incubator', 'scope']);
});

/* ------------------------------------------------------------------ the switch */

test('the new lab is off until someone turns it on', () => {
  assert.equal(settings.DEFAULTS.newLab, false);
});

test('the lesson keeps its place per player, not per device', () => {
  assert.ok(profiles.PLAYER_KEYS.includes('splice.firstday.v1'));
  assert.equal(profiles.DEVICE_KEYS.includes('splice.firstday.v1'), false);
});

/* ------------------------------------------------------------ the bench surface */

const art = require('../js/station-art.js');

const DRAWERS = stations.drawers({ unlocked: ['J23119', 'GFP', 'B0015'] });

test('the station-art module touches neither window nor document', () => {
  const raw = readFileSync(new URL('../js/station-art.js', import.meta.url), 'utf8');
  const source = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/\bdocument\b/.test(source), false);
  assert.equal(/\bwindow\b/.test(source), false);
});

test('every role has a silhouette', () => {
  for (const role of stations.ROLES) assert.ok(art.shapeFor(role).length >= 4, role);
});

test('a silhouette stays inside its piece box', () => {
  for (const role of stations.ROLES) {
    for (const [x, y] of art.shapeFor(role)) {
      assert.ok(x >= 0 && x <= art.PIECE.w, role + ' x');
      assert.ok(y >= 0 && y <= art.PIECE.h, role + ' y');
    }
  }
});

test('there is a drawer front per role, left to right, none overlapping', () => {
  const lay = art.layout(DRAWERS, 'start', []);
  assert.equal(lay.fronts.length, stations.ROLES.length);
  for (let i = 1; i < lay.fronts.length; i += 1) {
    assert.ok(lay.fronts[i].x >= lay.fronts[i - 1].x + lay.fronts[i - 1].w, 'fronts overlap');
  }
  assert.ok(lay.fronts[lay.fronts.length - 1].x + lay.fronts[0].w <= art.SURFACE.w);
  assert.ok(lay.fronts[0].x >= 0, 'the drawers run off the left');
});

test('the close-up is seen from the front: wall, screen, bench, then drawers', () => {
  const lay = art.layout(DRAWERS, 'start', []);
  assert.ok(lay.screen.y + lay.screen.h < lay.bench.y, 'the screen is above the benchtop');
  assert.ok(lay.fronts[0].y > lay.bench.y, 'the drawers are under the benchtop');
  assert.equal(lay.surface.w, 384);
  assert.equal(lay.surface.h, 256);
});

test('the rail sits inside the lit screen', () => {
  const lay = art.layout(DRAWERS, 'start', ['J23119', 'GFP', 'B0015']);
  for (const p of lay.rail) {
    assert.ok(art.inside(lay.screen, p.x, p.y), 'a piece hangs out of the screen');
  }
});

test('the open drawer is pulled out and the others are not', () => {
  const lay = art.layout(DRAWERS, 'make', []);
  assert.equal(lay.fronts.find((f) => f.role === 'make').out, true);
  assert.equal(lay.fronts.find((f) => f.role === 'start').out, false);
});

test('only the open drawer lays its pieces out', () => {
  assert.deepEqual(art.layout(DRAWERS, 'start', []).tray.map((p) => p.id), ['J23119']);
  assert.deepEqual(art.layout(DRAWERS, 'make', []).tray.map((p) => p.id), ['GFP']);
  assert.deepEqual(art.layout(DRAWERS, 'loud', []).tray, []);
});

test('a shut drawer cannot be the open one', () => {
  const lay = art.layout(stations.drawers({ unlocked: [] }), 'start', []);
  assert.equal(lay.open, null);
  assert.deepEqual(lay.tray, []);
});

test('the pointer finds the piece it is over, and nothing where there is none', () => {
  const lay = art.layout(DRAWERS, 'start', ['J23119', 'GFP']);
  const second = lay.rail[1];
  assert.equal(art.hitPiece(lay, second.x + 2, second.y + 2).index, 1);
  assert.equal(art.hitPiece(lay, art.SURFACE.w - 1, art.SURFACE.h - 1), null);
});

test('the pointer finds a drawer front', () => {
  const lay = art.layout(DRAWERS, 'start', []);
  const front = lay.fronts[2];
  assert.equal(art.hitFront(lay, front.x + 1, front.y + 1).role, front.role);
});

test('a drop lands in the gap it is nearest, and never off the rail', () => {
  const lay = art.layout(DRAWERS, 'start', ['J23119', 'GFP']);
  assert.equal(art.slotAt(lay, art.RAIL.x + 1), 0);
  assert.equal(art.slotAt(lay, art.RAIL.x + art.PIECE.w + 1), 1);
  assert.equal(art.slotAt(lay, -500), 0);
  assert.equal(art.slotAt(lay, 5000), 2);
});

test('a drop on the screen is over the rail, and one on the drawers is not', () => {
  const lay = art.layout(DRAWERS, 'start', []);
  assert.equal(art.overRail(lay, art.RAIL.x + 4, art.RAIL.y + 4), true);
  assert.equal(art.overRail(lay, lay.fronts[0].x + 4, lay.fronts[0].y + 4), false);
});

test('the surface letterboxes into a window too narrow for it', () => {
  const got = art.fit({ w: 200, h: 400 });
  assert.ok(got.w <= 200 && got.h <= 400);
  assert.ok(got.x >= 0 && got.y >= 0);
  assert.ok(got.scale >= 1);
});

test('the surface is scaled up by whole numbers only', () => {
  const got = art.fit({ w: 900, h: 600 });
  assert.equal(got.scale, Math.floor(got.scale));
  assert.equal(got.w % art.SURFACE.w, 0);
});
