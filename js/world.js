/*
 * Splice: the walkable rooms. Plain data and pure functions, no DOM, no dependencies.
 *
 * A room is a grid of 16 pixel tiles written as strings, one character a tile, plus a
 * list of props. The player is a point at their feet with a small box around it; the
 * box, not the sprite, is what bumps into walls and benches, so the head can overlap
 * a bench top the way it does in any cosy top-down game.
 *
 * Everything here works in room pixels (16 to a tile). js/world-view.js scales that up
 * and draws it, and owns the keyboard; this file only answers "where am I now?" and
 * "what am I facing?", so both can be tested without a browser.
 *
 * A prop's `use` names what pressing E does. Most name the id of a button the
 * one-screen lab already has (the map, the shelf, the shop...), so walking up to the
 * corkboard does exactly what clicking it did. 'bench' opens the circuit editor.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.world = api;
  }
})(function () {
  'use strict';

  const TILE = 16;
  const SPEED = 64;            // room pixels a second, four tiles
  const FEET = { w: 10, h: 6 }; // the box that collides, centred on x, ending at y
  const REACH = 10;            // how far in front of the feet E looks
  const FRAME_TIME = 0.14;     // seconds per walk frame
  const DIRS = ['down', 'left', 'right', 'up'];

  /*
   * Tile characters. Anything not listed is floor.
   *   #  wall (solid)
   *   w  window in the wall (solid)
   *   .  floor
   *   d  door: floor you can stand on, marks a way out
   *   D  a door in the back wall: floor, unless its room is locked
   * Outdoors (the campus):
   *   .  grass   =  path   ,  flowers   T  hedge (solid)   ~  water (solid)
   */
  const SOLID_TILES = new Set(['#', 'w', 'T', '~', 'r']);

  /*
   * The main lab. 24 by 16 tiles = 384 by 256 room pixels; the camera follows you
   * when the window can't show it all. The top four rows are the back wall: the top
   * with its pipe, two rows of plaster and the wainscot. The door is bottom middle.
   *
   * Prop kinds: a floor prop stands on the floor and is sorted by its feet; `wall`
   * hangs on the back wall (used by standing below it, facing up); `decal` lies flat
   * on the floor under everything (the rug). Props with no `use` are dressing.
   */
  const MAIN_LAB = {
    id: 'main',
    name: 'The lab',
    look: 'warm',
    wallRows: 4,
    /*
     * Resized (Felix, 2026-12-13) to the SpriteCook furniture, which is drawn life-size against
     * the player: 18 x 13, a room rather than a hall. Four corners: the work in the middle (bench,
     * microscope, the incubator just behind), the cultures by the left wall, the shop and
     * the gel tank on the left, somewhere to sit on the right. The door is in the front wall.
     */
    tiles: [
      '##################',
      '###ww#############',
      '###ww#############',
      '##################',
      '#................#',
      '#................#',
      '#................#',
      '#................#',
      '#................#',
      '#................#',
      '#................#',
      '#................#',
      '########dd########',
    ],
    start: { x: 144, y: 168, facing: 'up' },
    props: [
      // on the back wall
      { id: 'window', art: 'lab-window', x: 3, y: 0, w: 2, h: 4, wall: true, solid: null, use: null, label: null },
      { id: 'frames', art: 'lab-wall-frames', x: 1,  y: 1, w: 1, h: 2, wall: true, use: 'ach-open',      label: 'Awards' },
      { id: 'coathook', art: 'lab-wall-coat', x: 2,  y: 1, w: 1, h: 2, wall: true, use: 'profile-open',  label: 'Your lab coat: players and saves' },
      { id: 'map', art: 'lab-wall-map', x: 5,  y: 1, w: 3, h: 2, wall: true, use: 'to-map',        label: 'The map' },
      { id: 'clock', art: 'lab-wall-clock', x: 8,  y: 1, w: 1, h: 1, wall: true, use: 'chal-open',     label: 'Challenges' },
      { id: 'whiteboard', art: 'lab-wall-whiteboard', x: 11, y: 1, w: 3, h: 2, wall: true, use: 'labbook-open',  label: 'The lab book' },
      { id: 'poster', art: 'lab-wall-poster', x: 14, y: 1, w: 1, h: 2, wall: true, use: 'bioart-open',  label: 'The gallery wall: paint a dish' },
      { id: 'noticeboard', art: 'lab-wall-noticeboard', x: 15, y: 1, w: 2, h: 2, wall: true, use: 'board-open',   label: 'Visitors and contracts' },
      // standing against the back wall, clear of the things you use there: the shelf under the
      // window, the incubator on the bare wall just behind the bench, the sink under the poster
      { id: 'shelf',      x: 3,  y: 2, w: 2, h: 3, solid: [3, 4, 2, 1],  use: 'to-shelf',  label: 'The shelf' },
      // the bin is where a contaminated plate goes, so it is where an outbreak is watched from
      { id: 'bin', art: 'lab-bin', x: 8,  y: 4, w: 1, h: 1, solid: [8, 4, 1, 1],  use: 'phage-open', label: 'The quarantine bin' },
      { id: 'incubator',  x: 9,  y: 3, w: 2, h: 2, solid: [9, 4, 2, 1],  use: 'incubator', label: 'Check your cultures' },
      { id: 'sink', art: 'lab-sink', x: 14, y: 3, w: 2, h: 2, solid: [14, 4, 2, 1], use: 'drawer-open', label: 'The drawer under the sink' },
      { id: 'bigplant', art: 'lab-plant-tall', x: 16, y: 3, w: 1, h: 2, solid: [16, 4, 1, 1], use: null,        label: null },
      // the middle of the room: the bench, with the microscope on it (`over`: drawn after it);
      // face the microscope from behind the bench. `on`: it moves when the bench is moved
      { id: 'rug', art: 'lab-rug', x: 5,  y: 8, w: 7, h: 4, decal: true,          use: null,        label: null },
      { id: 'scope',      x: 10, y: 6, w: 1, h: 1, over: true, on: 'bench', use: 'scope',     label: 'Look down the microscope' },
      /* The flow dish: your own strain, swimming. Greybox art for now (docs/art-list.md). */
      { id: 'flowdish', art: 'waterbath', x: 7, y: 6, w: 1, h: 1, over: true, on: 'bench', use: 'swim-open', label: 'The swimming dish' },
      /* The mother machine: one cell watched for generations. Greybox art (docs/art-list.md). */
      { id: 'trench', art: 'waterbath', x: 8, y: 6, w: 1, h: 1, over: true, on: 'bench', use: 'trench-open', label: 'The mother machine' },
      { id: 'bench',      x: 6,  y: 6, w: 6, h: 2, solid: [6, 6, 6, 2],  use: 'bench',     label: 'Build a circuit' },
      { id: 'stool', art: 'lab-stool', x: 12, y: 7, w: 1, h: 1, solid: null,          use: null,        label: null },
      { id: 'stool2', art: 'lab-stool', x: 5, y: 7, w: 1, h: 1, solid: null, use: null,        label: null },
      // the left: the shop till, the gel tank, and the culture tanks in a row
      { id: 'till', art: 'lab-till', x: 1, y: 6, w: 4, h: 2, solid: [1, 6, 4, 2],  use: 'shop-open', label: 'The shop' },
      { id: 'tank', art: 'lab-gel', x: 1,  y: 8, w: 2, h: 2, solid: [1, 8, 2, 2],  use: 'gel-open',  label: 'Gel tank' },
      // `tank` is the slot in js/cultures.js
      { id: 'labtank1', art: 'culturetank', tank: 0, x: 1, y: 10, w: 1, h: 2, solid: [1, 11, 1, 1], use: 'cultures-open', label: 'Your culture tanks' },
      { id: 'labtank2', art: 'culturetank', tank: 1, x: 2, y: 10, w: 1, h: 2, solid: [2, 11, 1, 1], use: 'cultures-open', label: 'Your culture tanks' },
      { id: 'labtank3', art: 'culturetank', tank: 2, x: 3, y: 10, w: 1, h: 2, solid: [3, 11, 1, 1], use: 'cultures-open', label: 'Your culture tanks' },
      /* the shaker: strains carried forward, a passage a night (js/lineage-ui.js) */
      { id: 'shaker', art: 'waterbath', x: 4, y: 10, w: 1, h: 1, solid: [4, 10, 1, 1], use: 'passage-open', label: 'The shaker: carry a strain forward' },
      // the right: somewhere to sit
      { id: 'tv', art: 'lab-tv', x: 15, y: 6, w: 2, h: 2, solid: [15, 6, 2, 2], use: 'battle-open', label: 'The glow-off' },
      { id: 'radio', art: 'lab-radio', x: 16, y: 8, w: 1, h: 1, solid: [16, 8, 1, 1], use: 'settings-open', label: 'Settings' },
      { id: 'armchair', art: 'lab-armchair', x: 13, y: 10, w: 2, h: 1, solid: [13, 10, 2, 1], use: 'bed-sleep', label: 'Sleep in the armchair till morning' },
      { id: 'floorlamp', art: 'lab-lamp', x: 15, y: 10, w: 1, h: 1, solid: [15, 10, 1, 1], use: 'lamp',   label: 'The lamp' },
      { id: 'plant', art: 'lab-plant-small', x: 16, y: 10, w: 1, h: 1, solid: [16, 10, 1, 1], use: null,      label: null },
      // bought with a grant (js/grants.js): only there once it is
      { id: 'kettle',     x: 12, y: 4, w: 1, h: 1, solid: [12, 4, 1, 1], grant: 'kettle', use: 'grant-info', label: 'The kettle' },
    ],
    exits: [
      { x: 8, y: 12, w: 2, h: 1, to: 'hall', label: 'Out to the corridor' },
    ],
    entries: { hall: { x: 144, y: 180, facing: 'up' } },
  };


  /* ------------------------------------------------------------ the corridor */

  // The rank rooms open off the corridor, in the order the ranks hand them over
  // (js/ranks.js); `lock` names the room, and js/world-view.js shuts the doors of rooms
  // you have not earned.
  const DOORS = [
    { x: 2, to: 'main', lock: null, label: 'The lab' },
    { x: 7, to: 'own-bench', lock: 'own-bench', label: 'Your own bench' },
    { x: 12, to: 'cold-room', lock: 'cold-room', label: 'The cold room' },
    { x: 18, to: 'teaching-room', lock: 'teaching-room', label: 'The teaching room' },
    { x: 23, to: 'culture-room', lock: 'culture-room', label: 'The culture room' },
    { x: 28, to: 'corner-office', lock: 'corner-office', label: 'The corner office' },
  ];

  function hallTiles() {
    const row3 = '################################'.split('');
    for (const d of DOORS) { row3[d.x] = 'D'; row3[d.x + 1] = 'D'; }
    const floor = '#' + '.'.repeat(30) + '#';
    return ['################################', '################################', '################################',
      row3.join(''), floor, floor, floor, floor, '###############dd###############'];
  }

  const HALL = {
    id: 'hall',
    name: 'The corridor',
    look: 'hall',
    wallRows: 4,
    tiles: hallTiles(),
    start: { x: 256, y: 120, facing: 'up' },
    props: DOORS.map(function (d) {
      return { id: 'door-' + d.to, art: 'door', x: d.x, y: 1, w: 2, h: 3, wall: true, use: 'door', to: d.to, lock: d.lock, label: d.label };
    }).concat([
      { id: 'poster', art: 'lab-wall-poster', x: 5, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
      { id: 'frames', art: 'lab-wall-frames', x: 10, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
      { id: 'clock', art: 'lab-wall-clock', x: 21, y: 1, w: 1, h: 1, wall: true, use: null, label: null },
      /* The field notes hang in the corridor, where the collecting cards always hung. */
      { id: 'fieldnotes', art: 'chalkboard', x: 14, y: 1, w: 2, h: 2, wall: true, use: 'field-open',
        label: 'The field notes: what you have cultured off the campus' },
      { id: 'hall-poster', art: 'lab-wall-poster', x: 26, y: 1, w: 1, h: 2, wall: true, use: 'events-info', label: 'The calendar: what is on this year' },
      { id: 'plant', art: 'lab-plant-small', x: 4, y: 4, w: 1, h: 1, solid: [4, 4, 1, 1], use: null, label: null },
      { id: 'hall-plant', art: 'lab-plant-tall', x: 10, y: 3, w: 1, h: 2, solid: [10, 4, 1, 1], use: null, label: null },
      { id: 'bin', art: 'lab-bin', x: 17, y: 4, w: 1, h: 1, solid: [17, 4, 1, 1], use: null, label: null },
      { id: 'hall-plant2', art: 'lab-plant-tall', x: 21, y: 3, w: 1, h: 2, solid: [21, 4, 1, 1], use: null, label: null },
      { id: 'parkbench', x: 25, y: 6, w: 2, h: 1, solid: [25, 6, 2, 1], use: null, label: null },
      { id: 'hall-bench', art: 'parkbench', x: 5, y: 6, w: 2, h: 1, solid: [5, 6, 2, 1], use: null, label: null },
    ]),
    exits: DOORS.map(function (d) {
      return { x: d.x, y: 3, w: 2, h: 1, to: d.to, lock: d.lock, label: d.label };
    }).concat([{ x: 15, y: 8, w: 2, h: 1, to: 'campus', label: 'Out onto the campus' }]),
    entries: DOORS.reduce(function (out, d) {
      out[d.to] = { x: d.x * TILE + TILE, y: 82, facing: 'down' };
      return out;
    }, { campus: { x: 256, y: 124, facing: 'up' } }),
    lamps: [[64, 100], [256, 100], [448, 100]],
  };

  /* ------------------------------------------------------------ the rank rooms */

  function rankTiles(windows) {
    const wall = '################';
    const win = wall.split('');
    for (const x of windows) win[x] = 'w';
    const floor = '#' + '.'.repeat(14) + '#';
    return [wall, win.join(''), win.join(''), wall, floor, floor, floor, floor, floor, floor, '#######dd#######'];
  }

  function rankRoom(id, name, look, windows, props, lamps) {
    return {
      id: id, name: name, look: look, wallRows: 4, tiles: rankTiles(windows),
      start: { x: 128, y: 150, facing: 'up' },
      props: props,
      exits: [{ x: 7, y: 10, w: 2, h: 1, to: 'hall', label: 'Back to the corridor' }],
      entries: { hall: { x: 128, y: 150, facing: 'up' } },
      lamps: lamps || [[128, 110]],
    };
  }

  const INFO = 'room-info';
  const OWN_BENCH = rankRoom('own-bench', 'Your own bench', 'mint', [3, 4, 9, 10], [
    { id: 'plaque', x: 1, y: 1, w: 1, h: 1, wall: true, use: INFO, label: 'What this room gives you' },
    { id: 'frames', x: 7, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
    { id: 'shelf', x: 12, y: 2, w: 3, h: 3, solid: [12, 4, 3, 1], use: 'to-shelf', label: 'The shelf' },
    { id: 'plates', art: 'incubator', x: 1, y: 3, w: 2, h: 2, solid: [1, 4, 2, 1], use: 'benchwork-plate', label: 'Your plates: pick a colony' },
    { id: 'bench', x: 5, y: 6, w: 6, h: 2, solid: [5, 6, 6, 2], use: 'bench', label: 'Build a circuit at your own bench' },
    { id: 'stool', x: 4, y: 7, w: 1, h: 1, solid: null, use: null, label: null },
    { id: 'bigplant', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
    { id: 'floorlamp', x: 1, y: 8, w: 1, h: 1, solid: [1, 8, 1, 1], use: 'lamp', label: 'The lamp' },
  ], [[40, 140], [128, 100]]);

  const COLD_ROOM = rankRoom('cold-room', 'The cold room', 'cold', [], [
    { id: 'plaque', x: 8, y: 1, w: 1, h: 1, wall: true, use: INFO, label: 'What this room gives you' },
    { id: 'freezer', x: 1, y: 3, w: 2, h: 2, solid: [1, 4, 2, 1], use: INFO, label: 'The freezers: your kept cassettes' },
    { id: 'freezer2', art: 'freezer', x: 3, y: 3, w: 2, h: 2, solid: [3, 4, 2, 1], use: null, label: null },
    { id: 'freezer3', art: 'freezer', x: 11, y: 3, w: 2, h: 2, solid: [11, 4, 2, 1], use: null, label: null },
    { id: 'freezer4', art: 'freezer', x: 13, y: 3, w: 2, h: 2, solid: [13, 4, 2, 1], use: null, label: null },
    { id: 'shelf', x: 6, y: 2, w: 3, h: 3, solid: [6, 4, 3, 1], use: 'to-shelf', label: 'The shelf' },
    { id: 'bath', art: 'waterbath', x: 13, y: 8, w: 2, h: 2, solid: [13, 9, 2, 1], use: 'benchwork-shock', label: 'The 42 degree bath: heat-shock cells' },
    { id: 'bin', x: 1, y: 9, w: 1, h: 1, solid: [1, 9, 1, 1], use: null, label: null },
  ], [[128, 120, 'paper']]);

  const TEACHING_ROOM = rankRoom('teaching-room', 'The teaching room', 'school', [1, 2, 13, 14], [
    { id: 'chalkboard', x: 5, y: 1, w: 6, h: 2, wall: true, use: null, label: null },
    { id: 'clock', x: 11, y: 1, w: 1, h: 1, wall: true, use: null, label: null },
    { id: 'lectern', x: 7, y: 4, w: 2, h: 2, solid: [7, 5, 2, 1], use: INFO, label: 'The lectern: everything explained so far' },
    { id: 'desk', x: 2, y: 7, w: 2, h: 2, solid: [2, 7, 2, 1], use: 'benchwork-mark', label: 'A student\'s circuit: mark it' },
    { id: 'desk2', art: 'desk', x: 5, y: 7, w: 2, h: 2, solid: [5, 7, 2, 1], use: 'benchwork-mark', label: 'A student\'s circuit: mark it' },
    { id: 'desk3', art: 'desk', x: 9, y: 7, w: 2, h: 2, solid: [9, 7, 2, 1], use: 'benchwork-mark', label: 'A student\'s circuit: mark it' },
    { id: 'desk4', art: 'desk', x: 12, y: 7, w: 2, h: 2, solid: [12, 7, 2, 1], use: 'benchwork-mark', label: 'A student\'s circuit: mark it' },
    { id: 'plant', x: 14, y: 4, w: 1, h: 1, solid: [14, 4, 1, 1], use: null, label: null },
  ], [[128, 90], [128, 140]]);

  const CULTURE_ROOM = rankRoom('culture-room', 'The culture room', 'culture', [], [
    { id: 'plaque', x: 8, y: 1, w: 1, h: 1, wall: true, use: INFO, label: 'What this room gives you' },
    { id: 'culturetank', tank: 3, x: 1, y: 3, w: 2, h: 2, solid: [1, 4, 2, 1], use: 'cultures-open', label: 'The tanks: watch your cultures grow' },
    { id: 'culturetank2', art: 'culturetank', tank: 4, x: 4, y: 3, w: 2, h: 2, solid: [4, 4, 2, 1], use: 'cultures-open', label: 'The tanks: watch your cultures grow' },
    { id: 'culturetank3', art: 'culturetank', x: 10, y: 3, w: 2, h: 2, solid: [10, 4, 2, 1], use: 'benchwork-dilute', label: 'An overnight culture: dilute and plate it' },
    { id: 'terrarium', art: 'culturetank', x: 13, y: 3, w: 2, h: 2, solid: [13, 4, 2, 1], use: 'terrarium-open', label: 'The terrarium: a glass world of your own strains' },
    { id: 'armchair', x: 6, y: 8, w: 2, h: 1, solid: [6, 8, 2, 1], use: null, label: null },
    { id: 'floorlamp', x: 9, y: 8, w: 1, h: 1, solid: [9, 8, 1, 1], use: 'lamp', label: 'The lamp' },
    { id: 'bigplant', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
  ], [[152, 136]]);

  const CORNER_OFFICE = rankRoom('corner-office', 'The corner office', 'office', [2, 3, 12, 13], [
    { id: 'frames', x: 8, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
    { id: 'books', x: 5, y: 2, w: 3, h: 3, solid: [5, 4, 3, 1], use: INFO, label: 'Your archive: every rank so far' },
    { id: 'globe', x: 14, y: 3, w: 1, h: 2, solid: [14, 4, 1, 1], use: null, label: null },
    /* The design board: nine hundred genes on the wall, and which of them the cell needs. */
    { id: 'genomeboard', art: 'lab-wall-whiteboard', x: 11, y: 1, w: 2, h: 2, wall: true, solid: null,
      use: 'genome-open', label: 'The design board: what the cell can live without' },
    /* The dish that has not glowed since 2003 (js/mystery.js). Greybox until it is drawn. */
    { id: 'dish', art: 'deco-mug', x: 2, y: 3, w: 1, h: 1, wall: true, solid: null, use: 'dish', label: 'The dish on the windowsill' },
    { id: 'rug', x: 4, y: 6, w: 7, h: 3, decal: true, use: null, label: null },
    { id: 'bigdesk', x: 5, y: 5, w: 6, h: 3, solid: [5, 6, 6, 2], use: 'benchwork-review', label: 'Your desk: review a paper' },
    { id: 'armchair', x: 12, y: 8, w: 2, h: 1, solid: [12, 8, 2, 1], use: null, label: null },
    { id: 'bigplant', x: 1, y: 8, w: 1, h: 2, solid: [1, 9, 1, 1], use: null, label: null },
    { id: 'floorlamp', x: 14, y: 8, w: 1, h: 1, solid: [14, 8, 1, 1], use: 'lamp', label: 'The lamp' },
  ], [[128, 110], [220, 140]]);

  /* ------------------------------------------------------------ the campus */

  /*
   * Rebuilt from empty around the new art (Felix, 2026-12-13): an old, slightly mythical
   * seat of learning, grown one place at a time. Every building is drawn to the scale of
   * the porters' lodge (9 tiles wide, its door the height of a person).
   *
   * Built so far: the quad and its buildings, the gate street, and the river along the
   * south with a bridge from town and the boathouse on its north bank.
   * Tiles:  .  grass   ,  wild flowers   =  stone path   T  hedge
   */
  const CAMPUS_W = 72, CAMPUS_H = 40;
  /*
   * Laid out like Edinburgh's Old College (Felix, 2026-12-13): one great quad, its buildings
   * round it, entered through a gate in the middle of the south range. Every sprite faces
   * south, so the north side shows its fronts to the quad (chapel, dining hall, ivory tower)
   * and the south range shows its fronts to the gate street (lodge, buttery), its roofs to
   * the quad. A straight axis runs from the bridge, through the gate, across the lawn to the
   * dining hall's door: the one formal line. Everything else wanders.
   */
  const LAWN = [14, 13, 30, 6];       // the quad's lawn [x, y, w, h]; a path rings it
  const AXIS = [31, 32];              // the axis's two columns
  const LAB_DOOR = [61, 12];          // the tile below the lab building's door (two wide)
  const STREET_Y = 28;                // the gate street's first row (it wanders round here)
  const RIVER = [33, 36];             // the river's rows, running east to west

  /*
   * Paths wander (Felix, 2026-12-13: "not so straight and defined"). Each is a list of points
   * in tiles; between them the line bends a little, and its width swells and narrows as if
   * worn by feet rather than laid by a surveyor.
   */
  const TRAILS = [
    { w: 1.1, pts: [[1, 28.6], [8, 28.2], [16, 29], [24, 28.4], [31.5, 28.8], [40, 28.3], [46, 29], [49.5, 28.6]] },  // the gate street
    { w: 0.8, pts: [[61.5, 12.6], [50, 13.2], [47, 12.6], [44.5, 12.5]] },                                          // lab door to the quad
    { w: 0.6, pts: [[44.2, 19.5], [45.6, 19.7], [46.6, 19.6]] },                                                       // to the common room porch
    { w: 0.65, pts: [[20, 12], [20.2, 7], [20.6, 3], [30, 2.6], [42, 2.5], [52, 2.4], [60, 2.6]] },                                    // behind the lab
    { w: 0.7, pts: [[13, 19.5], [12.4, 22], [12.7, 25], [12.3, 28.4]] },                                           // the quad's west corner to the street
    { w: 0.6, pts: [[7.5, 12.4], [10, 12.7], [13, 12.5]] },                                                         // the library door to the quad
    { w: 0.6, pts: [[52, 13], [52.2, 18], [52.6, 23.5], [69, 23.6]] },                                              // down to the botanic garden
    { w: 0.62, pts: [[1, 37.4], [20, 37.6], [31.5, 37.4], [50, 37.6], [63, 37.5]] },                               // the towpath
  ];

  function onTrail(x, y) {
    const cx = x + 0.5, cy = y + 0.5;
    for (let k = 0; k < TRAILS.length; k++) {
      const t = TRAILS[k], pts = t.pts;
      for (let i = 0; i < pts.length - 1; i++) {
        const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0), steps = Math.ceil(len * 3);
        for (let j = 0; j <= steps; j++) {
          const u = j / steps;
          // a gentle bend off the straight line, zero at each end so joins stay joined
          const bend = Math.sin(u * Math.PI) * 0.6 * Math.sin(i * 2.3 + k);
          const nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
          const px = x0 + (x1 - x0) * u + nx * bend, py = y0 + (y1 - y0) * u + ny * bend;
          const along = i + u;
          const r = t.w * (1 + 0.22 * Math.sin(along * 2.1 + k * 1.7) + 0.12 * Math.sin(along * 5.3 + k));
          if (Math.hypot(cx - px, cy - py) < r) return true;
        }
      }
    }
    return false;
  }

  function campusTiles() {
    const g = [];
    const lawn = function (x, y) { return x >= LAWN[0] && x < LAWN[0] + LAWN[2] && y >= LAWN[1] && y < LAWN[1] + LAWN[3]; };
    const ring = function (x, y) { return x >= LAWN[0] - 1 && x <= LAWN[0] + LAWN[2] && y >= LAWN[1] - 1 && y <= LAWN[1] + LAWN[3]; };
    const axis = function (x) { return x === AXIS[0] || x === AXIS[1]; };
    for (let y = 0; y < CAMPUS_H; y++) {
      let row = '';
      for (let x = 0; x < CAMPUS_W; x++) {
        let c = '.';
        if (y >= RIVER[0] && y <= RIVER[1]) c = axis(x) ? 'b' : 'r';                       // the river, and the bridge from town
        else if (y === 0 || y === CAMPUS_H - 1 || x === 0 || x === CAMPUS_W - 1) c = 'T';
        else if (lawn(x, y)) c = axis(x) ? '=' : (y === LAWN[1] || y === LAWN[1] + LAWN[3] - 1) && x % 2 === 0 ? ',' : '.';
        else if (ring(x, y)) c = '=';                                                       // round the quad
        else if (axis(x) && y > LAWN[1] + LAWN[3] && y < RIVER[0]) c = '=';                // through the gate to the bridge
        else if ((x === LAB_DOOR[0] || x === LAB_DOOR[0] + 1) && y === LAB_DOOR[1]) c = '=';  // the lab's doorstep
        else if (onTrail(x, y)) c = '=';
        else if ((x * 7 + y * 13) % 11 === 0 && (y < 3 || y > 20)) c = ',';
        row += c;
      }
      g.push(row);
    }
    return g;
  }

  /* A tree keeps its trunk on [x, y + 2] (two tiles); the drawn crown spreads round it. */
  const tree = function (id, x, y, art) { return { id: id, art: art, x: x - 2, y: y - 2, w: 6, h: 5, solid: [x, y + 2, 2, 1], use: null, label: null }; };
  const lamp = function (id, x, y) { return { id: id, art: 'lamppost', x: x, y: y, w: 1, h: 1, solid: [x, y, 1, 1], use: null, label: null }; };
  const seat = function (id, x, y) { return { id: id, art: 'campusbench', x: x, y: y, w: 3, h: 1, solid: [x, y, 3, 1], use: null, label: null }; };
  /* A building with no art yet stands as a flat grey box (greybox first: docs/rules.md). */
  const grey = function (id, x, y, w, h, colour, more) {
    return Object.assign({ id: id, grey: colour, x: x, y: y, w: w, h: h, solid: [x, y + 1, w, h - 1], use: null, label: null }, more || {});
  };

  const CAMPUS = {
    id: 'campus',
    name: 'The campus',
    look: 'outdoor',
    outdoor: true,
    wallRows: 0,
    tiles: campusTiles(),
    lawn: LAWN,
    start: { x: 512, y: 470, facing: 'up' },
    props: [
      // the north side of the quad, fronts to the lawn
      { id: 'chapel', x: 12, y: 3, w: 8, h: 9, solid: [12, 7, 8, 5], gap: [15, 2], use: null, label: null },
      { id: 'dininghall', x: 21, y: 3, w: 22, h: 9, solid: [21, 7, 22, 5], gap: [31, 2], use: null, label: null },
      { id: 'tower', x: 44, y: 1, w: 9, h: 11, solid: [44, 7, 9, 5], gap: [48, 2], use: null, label: null,
        // one window lit per rank, bottom tier first, the dome last (source px of the drawing)
        rankLights: { src: 202, glass: [[48, 170, 7, 16], [147, 170, 7, 16], [62, 115, 7, 16], [133, 115, 7, 16], [97, 70, 7, 16]] } },
      // the founder in the middle of the quad, benches along the lawn's north edge
      { id: 'statue', x: 31, y: 15, w: 2, h: 1, solid: [31, 15, 2, 1], use: 'read', label: 'The founder',
        text: 'Dr Isobel Glenbrae, founder of the Glenbrae Institute of Living Light, 1911. She holds the first glowing flask.' },
      seat('bench1', 23, 13), seat('bench2', 38, 13),
      // outside the quad's north-west corner, the library
      { id: 'library', x: 3, y: 3, w: 9, h: 9, solid: [3, 7, 9, 5], gap: [7, 2], use: null, label: null },
      // the west and east ranges close the quad's sides, gable ends to the street
      { id: 'range-west', art: 'range', x: 8, y: 13, w: 4, h: 12, solid: [8, 13, 4, 12], use: null, label: null },
      { id: 'range-east', art: 'range', x: 47, y: 14, w: 4, h: 12, solid: [47, 14, 4, 12], use: null, label: null },
      // porches on the quad side of each range, doors facing south (a w of 1.5 sits them flush)
      { id: 'porch-west', art: 'range-porch', x: 12, y: 16, w: 1.5, h: 3, solid: [12, 17, 2, 2], use: null, label: null },
      { id: 'porch-east', art: 'range-porch-m', x: 46, y: 16, w: 1.5, h: 3, solid: [46, 17, 2, 2], use: null, label: null },
      // the east side: the lab building, grey until it is drawn
      { id: 'labhouse', x: 54, y: 3, w: 16, h: 9, solid: [54, 5, 16, 7], use: null, label: null },
      // the south range, fronts to the gate street: the lodge, the gate, the buttery
      { id: 'lodge', x: 19, y: 20, w: 9, h: 8, solid: [19, 24, 9, 4], gap: [23, 2], use: null, label: null },
      // the domed arch on the axis: the way into the quad (gap: the walk-through under it)
      { id: 'arch', x: 28, y: 20, w: 8, h: 8, solid: [28, 24, 8, 4], gap: [AXIS[0], 2], opening: 86, use: 'read', label: 'The college gate',
        text: 'Glenbrae Institute of Living Light. Founded 1911. Visitors welcome. Glowing samples are not to leave the grounds.' },
      { id: 'buttery', x: 36, y: 22, w: 11, h: 6, solid: [36, 25, 11, 3], gap: [43, 2], use: null, label: null },
      lamp('lamppost', 18, 27), lamp('lamppost2', 47, 27), lamp('lamppost3', 11, 26), lamp('lamppost4', 43, 21),
      // the railing between the west range and the lodge
      { id: 'wall', x: 13, y: 23, w: 5, h: 5, solid: [13, 26, 5, 2], use: null, label: null },
      // the gate street, and the river beyond it
      { id: 'signpost', x: 27, y: 30, w: 2, h: 1, solid: [27, 30, 2, 1], use: null, label: null },
      { id: 'busstop', x: 33, y: 29, w: 3, h: 3, solid: [33, 31, 3, 1], use: 'trips', label: 'The bus stop: field trips, and the puzzle from town' },
      { id: 'booth', x: 3, y: 25, w: 4, h: 3, solid: [3, 27, 4, 1], event: true, use: 'event-open', label: 'The stand' },
      { id: 'noticeboard', x: 20, y: 29, w: 3, h: 2, solid: [20, 30, 3, 1], use: 'board-open', label: 'The noticeboard: the post' },
      { id: 'punt', x: 40, y: 33, w: 11, h: 2, use: null, label: null },
      { id: 'boathouse', x: 51, y: 25, w: 9, h: 8, solid: [51, 25, 9, 7], use: 'punt', label: 'The boathouse: take the punt out' },
      tree('oak1', 4, 30, 'oak'), tree('willow1', 14, 30, 'willow'), tree('willow2', 46, 30, 'willow'),
      { id: 'bridge', x: AXIS[0], y: RIVER[0] - 1, w: 2, h: 5, decal: true, solid: null, use: null, label: null },
      tree('apple1', 6, 14, 'appletree'), tree('apple2', 67, 11, 'appletree'),
      // the fellows' garden, west of the quad: the groundskeeper's shed, the pond, the Glow Stones
      { id: 'shed', x: 2, y: 13, w: 3, h: 3, solid: [2, 14, 3, 2], use: 'shed', label: "The groundskeeper's shed" },
      { id: 'pond', x: 2, y: 17, w: 4, h: 4, solid: [2, 17, 4, 4], use: null, label: null },
      { id: 'glowstones', x: 2, y: 21, w: 4, h: 4, solid: [2, 23, 4, 2], use: 'read', label: 'The Glow Stones',
        text: 'Nobody knows who set these up. On the darkest night of the year, students swear the moss on them glows a faint green.' },
      // the botanic garden, east of the quad
      { id: 'greenhouse', x: 53, y: 15, w: 9, h: 8, solid: [53, 19, 9, 4], gap: [57, 2], use: 'soon', label: 'The greenhouse: a grant would open it', grant: 'greenhouse', always: true },
      Object.assign(grey('allotments', 64, 12, 3, 2, null, { art: 'allotments', use: 'read', label: 'The allotments',
        text: 'Each bed belongs to whoever weeded it last. This year: radishes, a stubborn pumpkin, and a row of potatoes somebody is sure will glow.' }), { solid: [64, 13, 3, 1] }),
      // bought with grants (js/grants.js): only there once they are
      { id: 'fountain', x: 38, y: 15, w: 3, h: 3, solid: [38, 16, 3, 2], use: 'grant-info', label: 'The fountain', grant: 'fountain' },
      grey('market', 24, 30, 3, 2, null, { art: 'market', use: 'grant-info', label: 'The market stall', grant: 'market' }),
      { id: 'dome', art: 'observatory', x: 64, y: 15, w: 4, h: 6, solid: [64, 18, 4, 3], use: 'grant-info', label: 'The observatory', grant: 'observatory' },
    ],
    exits: [
      { x: LAB_DOOR[0], y: LAB_DOOR[1], w: 2, h: 1, to: 'hall', label: 'Into the lab building' },
      { x: 23, y: 27, w: 2, h: 1, to: 'lodge', label: "Into the porters' lodge" },
      { x: 7, y: 11, w: 2, h: 1, to: 'library', label: 'Into the library' },
      { x: 15, y: 11, w: 2, h: 1, to: 'chapel', label: 'Into the chapel' },
      { x: 31, y: 11, w: 2, h: 1, to: 'dininghall', label: 'Into the dining hall' },
      { x: 43, y: 27, w: 2, h: 1, to: 'buttery', label: 'Into the buttery' },
      { x: 48, y: 11, w: 2, h: 1, to: 'tower', label: 'Into the ivory tower' },
      { x: 12, y: 19, w: 2, h: 1, to: 'college-room', label: 'Into your college room' },
      { x: 46, y: 19, w: 1, h: 1, to: 'common-room', label: 'Into the common room' },
      { x: 57, y: 22, w: 2, h: 1, to: 'greenhouse', lock: 'greenhouse', label: 'Into the greenhouse' },
    ],
    entries: {
      hall: { x: (LAB_DOOR[0] + 1) * 16, y: (LAB_DOOR[1] + 1) * 16 + 14, facing: 'down' },
      lodge: { x: 24 * 16, y: 29 * 16 + 2, facing: 'down' },
      library: { x: 8 * 16, y: 12 * 16 + 12, facing: 'down' },
      chapel: { x: 16 * 16, y: 12 * 16 + 12, facing: 'down' },
      dininghall: { x: 32 * 16, y: 12 * 16 + 12, facing: 'down' },
      buttery: { x: 44 * 16, y: 28 * 16 + 12, facing: 'down' },
      tower: { x: 49 * 16, y: 12 * 16 + 12, facing: 'down' },
      'college-room': { x: 13 * 16, y: 20 * 16 + 12, facing: 'down' },
      'common-room': { x: 46 * 16 + 8, y: 20 * 16 + 12, facing: 'down' },
      greenhouse: { x: 58 * 16, y: 23 * 16 + 12, facing: 'down' },
    },
  };
  CAMPUS.lamps = CAMPUS.props.filter(function (p) { return p.art === 'lamppost'; })
    .map(function (p) { return [p.x * 16 + 8, p.y * 16 + 6]; });

  /*
   * The campus hedge: a clipped box hedge round the edge, drawn from SpriteCook pieces by
   * tools/art/ground_tiles.py. It stands two tiles deep along the top, down both sides to the
   * river, and along the foot below the towpath, where the path south runs out through a gap.
   */
  function ringed(tiles) {
    const H = tiles.length, W = tiles[0].length;
    return tiles.map(function (row, y) {
      return row.split('').map(function (c, x) {
        if (c === 'r' || c === 'b') return c;
        const side = x <= 1 || x >= W - 2;
        if (y <= 1 || (side && y < RIVER[0])) return 'T';
        if (y >= H - 2) return tiles[H - 2][x] === '=' ? '=' : 'T';      // the path south runs out
        if (y === H - 3 && (x === 0 || x === W - 1)) return 'T';
        return c === 'T' ? '.' : c;
      }).join('');
    });
  }
  CAMPUS.tiles = ringed(CAMPUS.tiles);

  /*
   * Where the people of js/friends.js stand in each room, in tiles, taken in cast
   * order: [x, y, facing]. Each is a 1-tile solid you talk to with E.
   */
  const SPOTS = {
    main: [[5, 8, 'right']],
    hall: [[22, 5, 'left'], [13, 6, 'down'], [27, 5, 'down'], [3, 6, 'right'], [19, 7, 'up']],
    // Iain by the bus stop, Sandy on the quad (Morag, Bex and others are indoors now)
    campus: [[37, 30, 'left'], [18, 16, 'right']],
    'teaching-room': [[10, 5, 'down'], [4, 5, 'down']],
    'culture-room': [[8, 6, 'down'], [12, 7, 'left'], [3, 7, 'down']],
    'corner-office': [[11, 5, 'down'], [3, 6, 'down']],
    'own-bench': [], 'cold-room': [], lodge: [], library: [[12, 4, 'down']], chapel: [[12, 4, 'left']], dininghall: [[4, 9, 'up']], buttery: [[11, 7, 'left']], tower: [[11, 7, 'left']], 'college-room': [], 'common-room': [[3, 7, 'right']], greenhouse: [],
  };

  /* ------------------------------------------------------------ inside the campus buildings */
  /*
   * Every campus building opens onto a room of its own (Felix: "all buildings should be
   * enterable"). Greybox first: grey() furniture until the room is drawn. The door is the
   * 'dd' in the front wall and leads back out to the campus.
   */
  function inside(id, name, look, windows, props, lamps) {
    return {
      id: id, name: name, look: look, wallRows: 4, tiles: rankTiles(windows),
      start: { x: 128, y: 150, facing: 'up' },
      props: props,
      exits: [{ x: 7, y: 10, w: 2, h: 1, to: 'campus', label: 'Back outside' }],
      entries: { campus: { x: 128, y: 150, facing: 'up' } },
      lamps: lamps || [[128, 110]],
    };
  }

  const art = function (id, artName, x, y, w, h, solid, more) {
    return Object.assign({ id: id, art: artName, x: x, y: y, w: w, h: h, solid: solid, use: null, label: null }, more || {});
  };
  const onWall = function (id, artName, x, w, more) {
    return Object.assign({ id: id, art: artName, x: x, y: 1, w: w, h: 2, solid: null, wall: true, use: null, label: null }, more || {});
  };

  const LODGE = inside('lodge', "The porters' lodge", 'warm', [7, 8, 9, 10], [
    onWall('pigeonholes', 'lodge-pigeonholes', 1, 4, { use: 'board-open', label: 'The pigeonholes: the post' }),
    onWall('keyrack', 'lodge-keyrack', 13, 2),
    art('counter', 'bigdesk', 5, 5, 3, 2, [5, 6, 3, 1]),
    art('counter2', 'bigdesk', 8, 5, 3, 2, [8, 6, 3, 1]),
    art('waiting-bench', 'campusbench', 1, 8, 3, 2, [1, 9, 3, 1]),
    onWall('lodge-notices', 'lab-wall-noticeboard', 7, 2),
    art('parcels', 'boxes', 11, 5, 1, 2, [11, 6, 1, 1]),
    art('parcels-2', 'boxes', 12, 5, 1, 2, [12, 6, 1, 1]),
    { id: 'bigplant', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
  ]);

  const LIBRARY = inside('library', 'The library', 'warm', [7, 8], [
    art('books-1', 'books', 1, 2, 2, 2, [1, 3, 2, 1]),
    art('books-2', 'books', 3, 2, 2, 2, [3, 3, 2, 1]),
    art('stack-west', 'shelf', 5, 1, 2, 3, [5, 3, 2, 1]),
    art('stack-east', 'shelf', 9, 1, 2, 3, [9, 3, 2, 1]),
    art('books-3', 'books', 11, 2, 2, 2, [11, 3, 2, 1]),
    art('books-4', 'books', 13, 2, 2, 2, [13, 3, 2, 1]),
    art('lectern', 'lectern', 7, 4, 2, 2, [7, 5, 2, 1], { use: 'labbook-open', label: 'The lectern: the lab book' }),
    art('reading-west', 'library-readingtable', 2, 6, 4, 2, [2, 7, 4, 1]),
    art('reading-east', 'library-readingtable', 10, 6, 4, 2, [10, 7, 4, 1]),
    art('catalogue', 'library-catalogue', 1, 8, 2, 2, [1, 9, 2, 1], { use: 'cases-open', label: 'The case files: circuits nobody wrote down' }),
    art('history-cases', 'shelf', 11, 8, 2, 3, [11, 9, 2, 1], { use: 'museum', label: 'The history wing: experiments that were really done' }),
    art('library-globe', 'globe', 13, 8, 1, 2, [13, 9, 1, 1]),
    art('library-orrery', 'deco-orrery', 4, 8, 1, 2, [4, 9, 1, 1]),
    onWall('library-clock', 'lab-wall-clock', 7, 2, { y: 0 }),
    { id: 'bigplant', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
  ], [[64, 120], [192, 120]]);

  const CHAPEL = inside('chapel', 'The chapel', 'warm', [3, 4, 11, 12], [
    art('altar', 'chapel-altar', 6, 1, 4, 3, [6, 3, 4, 1], { use: 'story', label: 'The altar: the story so far' }),
    art('candles-west', 'chapel-candles', 5, 2, 1, 2, [5, 3, 1, 1]),
    art('candles-east', 'chapel-candles', 10, 2, 1, 2, [10, 3, 1, 1]),
    art('organ', 'chapel-organ', 13, 2, 2, 2, [13, 3, 2, 1]),
    art('pew-1', 'chapel-pew', 2, 5, 3, 2, [2, 6, 3, 1]),
    art('pew-2', 'chapel-pew', 11, 5, 3, 2, [11, 6, 3, 1]),
    art('pew-3', 'chapel-pew', 2, 7, 3, 2, [2, 8, 3, 1]),
    art('pew-4', 'chapel-pew', 11, 7, 3, 2, [11, 8, 3, 1]),
  ], [[128, 70], [64, 140], [192, 140]]);

  const WHATS_ON = { use: 'events-info', label: "The high table: what's on" };
  const DINING_HALL = inside('dininghall', 'The dining hall', 'warm', [3, 4, 11, 12], [
    onWall('portrait', 'hall-founder', 7, 2),
    onWall('master-west', 'deco-portrait-oils', 3, 1),
    onWall('master-east', 'deco-portrait-oils', 12, 1),
    art('high-table', 'hall-hightable', 3, 4, 5, 2, [3, 5, 5, 1], WHATS_ON),
    art('high-table-2', 'hall-hightable', 8, 4, 5, 2, [8, 5, 5, 1], WHATS_ON),
    art('long-table-1', 'hall-refectory', 2, 6, 2, 3, [2, 7, 2, 2]),
    art('long-table-2', 'hall-refectory', 5, 6, 2, 3, [5, 7, 2, 2]),
    art('long-table-3', 'hall-refectory', 9, 6, 2, 3, [9, 7, 2, 2]),
    art('long-table-4', 'hall-refectory', 12, 6, 2, 3, [12, 7, 2, 2]),
  ], [[64, 120], [192, 120]]);

  const BUTTERY = inside('buttery', 'The buttery', 'warm', [2, 3, 12, 13], [
    onWall('cake-shelf', 'buttery-shelf', 6, 3),
    onWall('menu', 'chalkboard', 1, 3),
    art('counter', 'buttery-counter', 4, 4, 7, 2, [4, 5, 7, 1], { use: 'gossip', label: "The counter: today's gossip" }),
    art('table-west', 'buttery-cafetable', 1, 7, 3, 2, [1, 8, 3, 1]),
    art('table-east', 'buttery-cafetable', 12, 7, 3, 2, [12, 8, 3, 1]),
    { id: 'bigplant', x: 14, y: 4, w: 1, h: 2, solid: [14, 5, 1, 1], use: null, label: null },
  ]);

  const TOWER = inside('tower', 'The ivory tower', 'warm', [7, 8], [
    art('stair', 'tower-stair', 6, 2, 4, 4, [6, 3, 4, 3], { use: 'ranks', label: 'The stair: the ranks' }),
    onWall('portrait-1', 'tower-portrait-student', 1, 2),
    onWall('portrait-2', 'tower-portrait-postdoc', 3, 2),
    onWall('portrait-3', 'tower-portrait-lecturer', 11, 2),
    onWall('portrait-4', 'tower-portrait-professor', 13, 2),
    // the bursary: the grants office lives here now, by the ranks (Felix: "a desk in a hall is not good enough")
    art('bursar', 'npc-bursar', 2, 4, 1, 2, [2, 5, 1, 1]),
    art('grants-desk', 'grants-desk', 1, 5, 3, 2, [1, 6, 3, 1], { use: 'grants-open', label: 'The bursary: grants' }),
    art('grants-safe', 'grants-safe', 4, 4, 1, 2, [4, 5, 1, 1]),
    art('tower-globe', 'globe', 12, 4, 1, 2, [12, 5, 1, 1]),
    { id: 'bigplant', x: 1, y: 8, w: 1, h: 2, solid: [1, 9, 1, 1], use: null, label: null },
    { id: 'bigplant2', art: 'lab-plant-tall', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
  ], [[128, 120]]);

  // the side ranges, entered by the porches on their quad sides
  const COLLEGE_ROOM = inside('college-room', 'Your college room', 'warm', [7, 8], [
    art('bed', 'room-bed', 1, 4, 2, 3, [1, 5, 2, 2], { use: 'bed-sleep', label: 'Your bed: sleep till morning' }),
    art('desk', 'desk', 10, 4, 2, 2, [10, 5, 2, 1], { use: 'casebook', label: 'Your desk: the casebook' }),
    art('wardrobe', 'room-wardrobe', 13, 2, 2, 3, [13, 4, 2, 1]),
    art('room-books', 'books', 4, 2, 2, 2, [4, 3, 2, 1], { use: 'scrapbook-open', label: 'Your shelf: the scrapbook' }),
    art('room-plant', 'lab-plant-small', 12, 4, 1, 1, [12, 4, 1, 1]),
    { id: 'rug', x: 5, y: 6, w: 4, h: 2, decal: true, solid: null, use: null, label: null },
    { id: 'floorlamp', x: 14, y: 8, w: 1, h: 1, solid: [14, 8, 1, 1], use: 'lamp', label: 'The lamp' },
  ]);

  const COMMON_ROOM = inside('common-room', 'The common room', 'warm', [3, 4, 11, 12], [
    art('fireplace', 'common-fireplace', 6, 1, 4, 3, [6, 3, 4, 1]),
    art('common-books-west', 'books', 2, 2, 2, 2, [2, 3, 2, 1]),
    art('common-books-east', 'books', 12, 2, 2, 2, [12, 3, 2, 1]),
    art('common-globe', 'globe', 14, 4, 1, 2, [14, 5, 1, 1]),
    { id: 'armchair', x: 4, y: 5, w: 2, h: 1, solid: [4, 5, 2, 1], use: null, label: null },
    { id: 'armchair2', art: 'lab-armchair', x: 10, y: 5, w: 2, h: 1, solid: [10, 5, 2, 1], use: null, label: null },
    art('coffee-table', 'common-coffeetable', 7, 5, 2, 1, [7, 5, 2, 1]),
    art('sofa', 'common-sofa', 6, 6, 4, 2, [6, 7, 4, 1]),
    art('card-table', 'common-cardtable', 12, 8, 3, 2, [12, 9, 3, 1], { use: 'contest-open', label: 'The card table: the bench-off' }),
    onWall('puzzle-board', 'lab-wall-noticeboard', 10, 2, { use: 'workshop-open', label: 'The puzzle board: make and swap puzzles' }),
    { id: 'bigplant', x: 1, y: 8, w: 1, h: 2, solid: [1, 9, 1, 1], use: null, label: null },
  ], [[128, 80], [64, 140], [192, 140]]);

  /*
   * The greenhouse, once a grant has paid for it (js/grants.js): two warm beds for cultures
   * (js/cultures.js slots 5 and 6), which grow two steps a night, among the tomatoes.
   * The campus door is locked ('greenhouse' in world-view's shut set) until it is funded.
   */
  const WARM = 'A warm tank: cultures grow a night faster here';
  const GREENHOUSE = inside('greenhouse', 'The greenhouse', 'culture', [2, 3, 5, 6, 9, 10, 12, 13], [
    { id: 'warmbed-1', art: 'culturetank', tank: 5, x: 5, y: 3, w: 2, h: 2, solid: [5, 4, 2, 1], use: 'cultures-open', label: WARM },
    { id: 'warmbed-2', art: 'culturetank', tank: 6, x: 9, y: 3, w: 2, h: 2, solid: [9, 4, 2, 1], use: 'cultures-open', label: WARM },
    art('beds-west', 'allotments', 1, 6, 3, 2, [1, 7, 3, 1]),
    art('beds-east', 'allotments', 12, 6, 3, 2, [12, 7, 3, 1]),
    art('palm-west', 'lab-plant-tall', 1, 3, 1, 2, [1, 4, 1, 1]),
    art('palm-east', 'lab-plant-tall', 14, 3, 1, 2, [14, 4, 1, 1]),
    art('fern', 'deco-plant-spider', 3, 3, 1, 2, [3, 4, 1, 1]),
    art('cactus', 'deco-plant-cactus', 12, 3, 1, 2, [12, 4, 1, 1]),
    art('pot-1', 'lab-plant-small', 2, 9, 1, 1, [2, 9, 1, 1]),
    art('pot-2', 'lab-plant-small', 13, 9, 1, 1, [13, 9, 1, 1]),
  ], [[88, 110], [168, 110]]);

  const ROOMS = {
    greenhouse: GREENHOUSE,
    'college-room': COLLEGE_ROOM, 'common-room': COMMON_ROOM,
    tower: TOWER, lodge: LODGE, library: LIBRARY, chapel: CHAPEL, dininghall: DINING_HALL, buttery: BUTTERY,
    main: MAIN_LAB, hall: HALL, campus: CAMPUS, 'own-bench': OWN_BENCH, 'cold-room': COLD_ROOM,
    'teaching-room': TEACHING_ROOM, 'culture-room': CULTURE_ROOM, 'corner-office': CORNER_OFFICE,
  };
  /*
   * Furniture that has a SpriteCook drawing already (the lab's, or the campus bench) wears it
   * in every room, so no old piece stands next to a new one. A prop with its own art keeps it.
   */
  const REDRAWN = {
    frames: 'lab-wall-frames', clock: 'lab-wall-clock', plant: 'lab-plant-small', bigplant: 'lab-plant-tall',
    stool: 'lab-stool', floorlamp: 'lab-lamp', bin: 'lab-bin', armchair: 'lab-armchair', rug: 'lab-rug',
    parkbench: 'campusbench',
  };
  for (const id of Object.keys(ROOMS)) {
    for (const p of ROOMS[id].props) {
      const now = REDRAWN[p.art || p.id];
      if (now) p.art = now;
    }
  }

  /*
   * The weather: rain for some hours, the same for every player at that hour. FNV-1a
   * over the date and hour, so it is decided ahead and needs no saving.
   */
  function weather(dateKey, hour) {
    let h = 0x811c9dc5;
    const text = String(dateKey) + ':' + hour;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h % 6 === 0 ? 'rain' : 'clear';
  }

  /* What your feet are on, for the sound of your steps. */
  const SURFACE_OF_LOOK = { warm: 'wood', mint: 'wood', school: 'wood', culture: 'wood', hall: 'tile', cold: 'tile', office: 'carpet' };
  function surfaceAt(room, x, y) {
    if (room.outdoor) {
      const c = tileAt(room, Math.floor(x / TILE), Math.floor((y - 1) / TILE));
      return c === '=' ? 'stone' : c === 'b' ? 'wood' : 'grass';
    }
    return SURFACE_OF_LOOK[room.look] || 'wood';
  }

  /* Where you appear in `room` coming from room `from`. */
  function entry(room, from) {
    const e = (room.entries && room.entries[from]) || room.start;
    return { x: e.x, y: e.y, facing: e.facing || 'down', moving: false, frame: 0, clock: 0 };
  }

  function tileAt(room, tx, ty) {
    const row = room.tiles[ty];
    if (!row || tx < 0 || tx >= row.length) return '#';
    return row[tx];
  }

  /* Is this tile blocked, by the walls or by a prop's solid part? */
  function blocked(room, tx, ty, shut, ignore) {
    if (SOLID_TILES.has(tileAt(room, tx, ty))) return true;
    if (shut && shut.size) {
      for (const e of room.exits || []) {
        if (e.lock && shut.has(e.lock) && tx >= e.x && tx < e.x + e.w && ty >= e.y && ty < e.y + e.h) return true;
      }
    }
    for (const p of room.props) {
      const s = p.solid;
      if (ignore && ignore.has(p)) continue;
      if (s && tx >= s[0] && tx < s[0] + s[2] && ty >= s[1] && ty < s[1] + s[3] &&
          !(p.gap && tx >= p.gap[0] && tx < p.gap[0] + p.gap[1])) return true;   // gap: a way through, as under an arch
    }
    return false;
  }

  function feetBox(x, y) {
    return { x0: x - FEET.w / 2, y0: y - FEET.h, x1: x + FEET.w / 2, y1: y };
  }

  /* Does the feet box at (x, y) overlap anything solid? */
  function collides(room, x, y, shut, ignore) {
    const b = feetBox(x, y);
    const tx0 = Math.floor(b.x0 / TILE), tx1 = Math.floor((b.x1 - 0.001) / TILE);
    const ty0 = Math.floor(b.y0 / TILE), ty1 = Math.floor((b.y1 - 0.001) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) if (blocked(room, tx, ty, shut, ignore)) return true;
    }
    return false;
  }

  /*
   * The props whose solid part is under the feet box at (x, y): something put down
   * where you stand, or a prop that appeared. You can walk off these (they are ignored
   * while you are on them), so you are never stuck; walls still hold.
   */
  function underFeet(room, x, y) {
    const b = feetBox(x, y), out = new Set();
    const tx0 = Math.floor(b.x0 / TILE), tx1 = Math.floor((b.x1 - 0.001) / TILE);
    const ty0 = Math.floor(b.y0 / TILE), ty1 = Math.floor((b.y1 - 0.001) / TILE);
    for (const p of room.props) {
      const s = p.solid;
      if (s && s[0] <= tx1 && s[0] + s[2] > tx0 && s[1] <= ty1 && s[1] + s[3] > ty0) out.add(p);
    }
    return out;
  }

  function newPlayer(room) {
    const s = room.start;
    return { x: s.x, y: s.y, facing: s.facing || 'down', moving: false, frame: 0, clock: 0 };
  }

  /*
   * Advance the player by dt seconds. `input` is {up, down, left, right} booleans.
   * Each axis moves on its own, so walking into a wall at an angle slides along it.
   * Diagonals are normalised so they are not faster. Returns a new state.
   */
  /*
   * The world's clock runs faster than real time: DAY_SECONDS of play is a whole day.
   * A new player starts at START_HOUR, mid-morning.
   */
  const DAY_SECONDS = 20 * 60;
  const START_HOUR = 9;
  function hourAt(seconds) {
    const h = START_HOUR + (Math.max(0, seconds || 0) / DAY_SECONDS) * 24;
    return h % 24;
  }
  function dayAt(seconds) {
    return Math.floor((START_HOUR / 24) + Math.max(0, seconds || 0) / DAY_SECONDS);
  }

  function step(room, state, input, dt, shut) {
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const next = Object.assign({}, state);
    next.moving = dx !== 0 || dy !== 0;
    if (!next.moving) {
      next.frame = 0;
      next.clock = 0;
      return next;
    }
    // Facing follows the most recent clear direction; vertical wins a tie so
    // walking diagonally up a room shows your back.
    if (dy !== 0) next.facing = dy < 0 ? 'up' : 'down';
    if (dx !== 0 && dy === 0) next.facing = dx < 0 ? 'left' : 'right';
    const len = Math.hypot(dx, dy);
    const dist = SPEED * Math.min(dt, 0.1);
    const mx = (dx / len) * dist, my = (dy / len) * dist;
    const on = underFeet(room, next.x, next.y);
    if (!collides(room, next.x + mx, next.y, shut, on)) next.x += mx;
    if (!collides(room, next.x, next.y + my, shut, on)) next.y += my;
    next.clock = state.clock + dt;
    next.frame = Math.floor(next.clock / FRAME_TIME) % 4;
    return next;
  }

  /* The point E checks: just in front of the feet, the way the player faces. */
  function lookPoint(state) {
    const off = { up: [0, -FEET.h - REACH], down: [0, REACH], left: [-REACH - FEET.w / 2, -3], right: [REACH + FEET.w / 2, -3] };
    const o = off[state.facing] || off.down;
    return { x: state.x + o[0], y: state.y + o[1] };
  }

  /*
   * The prop the player is facing, or null. Floor props are found by the look point
   * landing on them; wall props (the map, the clock) count when you stand under them
   * facing up, since you can't walk into a wall to touch them.
   */
  function facingProp(room, state) {
    const p = lookPoint(state);
    const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
    let best = null;
    for (const prop of room.props) {
      if (!prop.use) continue;
      const inX = tx >= prop.x && tx < prop.x + prop.w;
      if (prop.wall) {
        const wallFoot = room.wallRows || prop.y + prop.h;
        if (state.facing === 'up' && inX && ty < wallFoot + 2) best = best || prop;
        continue;
      }
      if (prop.decal) continue;
      if (inX && ty >= prop.y && ty < prop.y + prop.h) return prop;
    }
    return best;
  }

  /* The exit the player is standing on, or null. */
  function exitAt(room, state) {
    const tx = Math.floor(state.x / TILE), ty = Math.floor((state.y - 1) / TILE);
    for (const e of room.exits || []) {
      if (tx >= e.x && tx < e.x + e.w && ty >= e.y && ty < e.y + e.h) return e;
    }
    return null;
  }

  /*
   * What E would use: the prop you face, or else the exit you stand on, if it does
   * something. Returns {use, label} or null.
   */
  function usable(room, state) {
    const prop = facingProp(room, state);
    if (prop) return prop;
    const exit = exitAt(room, state);
    return exit && exit.use ? exit : null;
  }

  /* Draw order: things whose feet are lower on screen are drawn later (in front). */
  function sortY(prop) {
    return (prop.solid ? prop.solid[1] + prop.solid[3] : prop.y + prop.h) * TILE;
  }

  return {
    TILE, SPEED, FEET, DIRS, ROOMS, MAIN_LAB, DOORS, SPOTS,
    DAY_SECONDS, START_HOUR, hourAt, dayAt,
    tileAt, blocked, collides, newPlayer, entry, weather, surfaceAt, step, lookPoint, facingProp, exitAt, usable, sortY,
  };
});
