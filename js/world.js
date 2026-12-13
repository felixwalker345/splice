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
    tiles: [
      '########################',
      '###ww#####ww#######ww###',
      '###ww#####ww#######ww###',
      '########################',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '#......................#',
      '###########dd###########',
    ],
    start: { x: 192, y: 216, facing: 'up' },
    props: [
      // on the back wall
      { id: 'frames',     x: 1,  y: 1, w: 1, h: 2, wall: true, use: 'ach-open',      label: 'Awards' },
      { id: 'coathook',   x: 2,  y: 1, w: 1, h: 2, wall: true, use: 'profile-open',  label: 'Your lab coat: players and saves' },
      { id: 'map',        x: 5,  y: 1, w: 3, h: 2, wall: true, use: 'to-map',        label: 'The map' },
      { id: 'clock',      x: 8,  y: 1, w: 1, h: 1, wall: true, use: 'chal-open',     label: 'Challenges' },
      { id: 'whiteboard', x: 12, y: 1, w: 3, h: 2, wall: true, use: 'labbook-open',  label: 'The lab book' },
      { id: 'poster',     x: 15, y: 1, w: 1, h: 2, wall: true, use: null,            label: null },
      { id: 'noticeboard', x: 21, y: 1, w: 2, h: 2, wall: true, use: 'board-open',   label: 'Visitors and contracts' },
      // standing against the back wall
      { id: 'scope',      x: 3,  y: 4, w: 2, h: 2, solid: [3, 4, 2, 2],  use: 'scope',     label: 'Look down the microscope' },
      { id: 'sink',       x: 9,  y: 3, w: 2, h: 2, solid: [9, 4, 2, 1],  use: null,        label: null },
      { id: 'shelf',      x: 16, y: 2, w: 3, h: 3, solid: [16, 4, 3, 1], use: 'to-shelf',  label: 'The shelf' },
      { id: 'incubator',  x: 19, y: 3, w: 2, h: 2, solid: [19, 4, 2, 1], use: 'incubator', label: 'Check your creature' },
      { id: 'bigplant',   x: 22, y: 3, w: 1, h: 2, solid: [22, 4, 1, 1], use: null,        label: null },
      { id: 'plant',      x: 1,  y: 4, w: 1, h: 1, solid: [1, 4, 1, 1],  use: null,        label: null },
      { id: 'bin',        x: 7,  y: 4, w: 1, h: 1, solid: [7, 4, 1, 1],  use: null,        label: null },
      // the middle of the room
      { id: 'rug',        x: 8,  y: 9, w: 7, h: 4, decal: true,          use: null,        label: null },
      { id: 'bench',      x: 9,  y: 7, w: 6, h: 2, solid: [9, 7, 6, 2],  use: 'bench',     label: 'Build a circuit' },
      { id: 'stool',      x: 8,  y: 8, w: 1, h: 1, solid: null,          use: null,        label: null },
      { id: 'stool2', art: 'stool', x: 15, y: 8, w: 1, h: 1, solid: null, use: null,       label: null },
      // the sides
      { id: 'radio',      x: 1,  y: 7, w: 1, h: 1, solid: [1, 7, 1, 1],  use: 'settings-open', label: 'Settings' },
      { id: 'till',       x: 1,  y: 10, w: 2, h: 2, solid: [1, 10, 2, 2], use: 'shop-open', label: 'The shop' },
      { id: 'tv',         x: 21, y: 7, w: 2, h: 2, solid: [21, 7, 2, 2], use: 'battle-open', label: 'The glow-off' },
      { id: 'tank',       x: 21, y: 11, w: 2, h: 2, solid: [21, 11, 2, 2], use: 'gel-open', label: 'Gel tank' },
      { id: 'armchair',   x: 16, y: 12, w: 2, h: 1, solid: [16, 12, 2, 1], use: 'bed-sleep', label: 'Nap in the armchair: end the day' },
      { id: 'floorlamp',  x: 19, y: 12, w: 1, h: 1, solid: [19, 12, 1, 1], use: 'lamp',   label: 'The lamp' },
      { id: 'boxes',      x: 1,  y: 13, w: 2, h: 2, solid: [1, 14, 2, 1], use: null,       label: null },
      // the culture tanks along the front wall: `tank` is the slot in js/cultures.js
      { id: 'labtank1', art: 'culturetank', tank: 0, x: 3, y: 13, w: 2, h: 2, solid: [3, 14, 2, 1], use: 'cultures-open', label: 'Your culture tanks' },
      { id: 'labtank2', art: 'culturetank', tank: 1, x: 5, y: 13, w: 2, h: 2, solid: [5, 14, 2, 1], use: 'cultures-open', label: 'Your culture tanks' },
      { id: 'labtank3', art: 'culturetank', tank: 2, x: 7, y: 13, w: 2, h: 2, solid: [7, 14, 2, 1], use: 'cultures-open', label: 'Your culture tanks' },
      // bought with a grant (js/grants.js): only there once it is
      { id: 'kettle',     x: 11, y: 4, w: 1, h: 1, solid: [11, 4, 1, 1], grant: 'kettle', use: 'grant-info', label: 'The kettle' },
    ],
    exits: [
      { x: 11, y: 15, w: 2, h: 1, to: 'hall', label: 'Out to the corridor' },
    ],
    entries: { hall: { x: 192, y: 228, facing: 'up' } },
    // warm lamp light pools hanging over the room, in room pixels
    lamps: [[96, 120], [288, 110], [312, 176]],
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
      { id: 'poster', x: 5, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
      { id: 'frames', x: 10, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
      { id: 'noticeboard', x: 15, y: 1, w: 2, h: 2, wall: true, use: 'rooms-open', label: 'Your rooms, and what each rank opens' },
      { id: 'clock', x: 21, y: 1, w: 1, h: 1, wall: true, use: null, label: null },
      { id: 'hall-poster', art: 'poster', x: 26, y: 1, w: 1, h: 2, wall: true, use: 'events-info', label: 'The calendar: what is on this year' },
      { id: 'plant', x: 4, y: 4, w: 1, h: 1, solid: [4, 4, 1, 1], use: null, label: null },
      { id: 'hall-plant', art: 'bigplant', x: 10, y: 3, w: 1, h: 2, solid: [10, 4, 1, 1], use: null, label: null },
      { id: 'bin', x: 17, y: 4, w: 1, h: 1, solid: [17, 4, 1, 1], use: null, label: null },
      { id: 'hall-plant2', art: 'bigplant', x: 21, y: 3, w: 1, h: 2, solid: [21, 4, 1, 1], use: null, label: null },
      { id: 'parkbench', x: 25, y: 6, w: 2, h: 1, solid: [25, 6, 2, 1], use: null, label: null },
      { id: 'hall-bench', art: 'parkbench', x: 5, y: 6, w: 2, h: 1, solid: [5, 6, 2, 1], use: null, label: null },
      { id: 'grants-desk', art: 'desk', x: 8, y: 6, w: 2, h: 1, solid: [8, 6, 2, 1], use: 'grants-open', label: 'The grants office' },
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
    { id: 'plant', x: 1, y: 4, w: 1, h: 1, solid: [1, 4, 1, 1], use: null, label: null },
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
    { id: 'boxes', x: 13, y: 8, w: 2, h: 2, solid: [13, 9, 2, 1], use: null, label: null },
    { id: 'bin', x: 1, y: 9, w: 1, h: 1, solid: [1, 9, 1, 1], use: null, label: null },
  ], [[128, 120, 'paper']]);

  const TEACHING_ROOM = rankRoom('teaching-room', 'The teaching room', 'school', [1, 2, 13, 14], [
    { id: 'chalkboard', x: 5, y: 1, w: 6, h: 2, wall: true, use: null, label: null },
    { id: 'clock', x: 11, y: 1, w: 1, h: 1, wall: true, use: null, label: null },
    { id: 'lectern', x: 7, y: 4, w: 2, h: 2, solid: [7, 5, 2, 1], use: INFO, label: 'The lectern: everything explained so far' },
    { id: 'desk', x: 2, y: 7, w: 2, h: 2, solid: [2, 7, 2, 1], use: null, label: null },
    { id: 'desk2', art: 'desk', x: 5, y: 7, w: 2, h: 2, solid: [5, 7, 2, 1], use: null, label: null },
    { id: 'desk3', art: 'desk', x: 9, y: 7, w: 2, h: 2, solid: [9, 7, 2, 1], use: null, label: null },
    { id: 'desk4', art: 'desk', x: 12, y: 7, w: 2, h: 2, solid: [12, 7, 2, 1], use: null, label: null },
    { id: 'plant', x: 14, y: 4, w: 1, h: 1, solid: [14, 4, 1, 1], use: null, label: null },
  ], [[128, 90], [128, 140]]);

  const CULTURE_ROOM = rankRoom('culture-room', 'The culture room', 'culture', [], [
    { id: 'plaque', x: 8, y: 1, w: 1, h: 1, wall: true, use: INFO, label: 'What this room gives you' },
    { id: 'culturetank', tank: 3, x: 1, y: 3, w: 2, h: 2, solid: [1, 4, 2, 1], use: 'cultures-open', label: 'The tanks: watch your cultures grow' },
    { id: 'culturetank2', tank: 4, x: 4, y: 3, w: 2, h: 2, solid: [4, 4, 2, 1], use: 'cultures-open', label: 'The tanks: watch your cultures grow' },
    { id: 'culturetank3', x: 10, y: 3, w: 2, h: 2, solid: [10, 4, 2, 1], use: INFO, label: 'The tanks: watch your cultures grow' },
    { id: 'culturetank4', art: 'culturetank', x: 13, y: 3, w: 2, h: 2, solid: [13, 4, 2, 1], use: INFO, label: 'The tanks: watch your cultures grow' },
    { id: 'armchair', x: 6, y: 8, w: 2, h: 1, solid: [6, 8, 2, 1], use: null, label: null },
    { id: 'floorlamp', x: 9, y: 8, w: 1, h: 1, solid: [9, 8, 1, 1], use: 'lamp', label: 'The lamp' },
    { id: 'bigplant', x: 14, y: 8, w: 1, h: 2, solid: [14, 9, 1, 1], use: null, label: null },
  ], [[152, 136]]);

  const CORNER_OFFICE = rankRoom('corner-office', 'The corner office', 'office', [2, 3, 12, 13], [
    { id: 'frames', x: 8, y: 1, w: 1, h: 2, wall: true, use: null, label: null },
    { id: 'books', x: 5, y: 2, w: 3, h: 3, solid: [5, 4, 3, 1], use: INFO, label: 'Your archive: every rank so far' },
    { id: 'globe', x: 14, y: 3, w: 1, h: 2, solid: [14, 4, 1, 1], use: null, label: null },
    { id: 'rug', x: 4, y: 6, w: 7, h: 3, decal: true, use: null, label: null },
    { id: 'bigdesk', x: 5, y: 5, w: 6, h: 3, solid: [5, 6, 6, 2], use: INFO, label: 'Your desk, Professor' },
    { id: 'armchair', x: 12, y: 8, w: 2, h: 1, solid: [12, 8, 2, 1], use: null, label: null },
    { id: 'bigplant', x: 1, y: 8, w: 1, h: 2, solid: [1, 9, 1, 1], use: null, label: null },
    { id: 'floorlamp', x: 14, y: 8, w: 1, h: 1, solid: [14, 8, 1, 1], use: 'lamp', label: 'The lamp' },
  ], [[128, 110], [220, 140]]);

  /* ------------------------------------------------------------ the campus */

  /*
   * The campus is 56 by 36 tiles. The old quad (the lab, library, greenhouse, pond) sits
   * top left; the river runs down the east side with a footbridge on the main path; past
   * it are the allotments, the founder's statue and the orchard; the long path south ends
   * at the front gate and its bus stop, and a trail west of it leads to the Glow Stones.
   * Extra tiles outdoors:  r  river (solid)   b  bridge planks   :  tilled soil
   */
  function riverX(y) { return 39 + Math.round(1.6 * Math.sin(y / 4.2)); }

  function campusTiles() {
    const W = 56, H = 36;
    const g = [];
    for (let y = 0; y < H; y++) {
      let row = '';
      for (let x = 0; x < W; x++) {
        let c = '.';
        const rx = riverX(y);
        if (y === 0 || y === H - 1 || x === 0 || x === W - 1) c = 'T';
        // the hidden garden behind the greenhouse: hedged in, one gap at its right end
        else if ((y === 3 && x >= 24 && x <= 31) || (x === 23 && y >= 1 && y <= 3) || (x === 33 && y >= 1 && y <= 3)) c = 'T';
        else if (x >= rx - 1 && x <= rx + 1) c = (y === 10 || y === 11) ? 'b' : 'r';
        else if ((y === 10 || y === 11) && x > 0 && x <= 48) c = '=';
        else if (x >= 45 && x <= 48 && y >= 9 && y <= 12) c = '=';                 // the statue's square
        else if ((x === 46 || x === 47) && ((y >= 3 && y < 9) || (y > 12 && y <= 24))) c = '=';
        else if ((x === 16 || x === 17) && y >= 8 && y < H - 1) c = '=';
        else if ((x === 6 || x === 7 || x === 26 || x === 27) && y === 10) c = '=';
        // the trail to the Glow Stones winds west off the south path
        else if (x >= 8 && x < 16 && (y === 28 || y === 29)) c = '=';
        else if (x >= 4 && x <= 8 && y >= 15 && y <= 17) c = '~';
        else if ((x >= 22 && x <= 25 && y === 14) || (x >= 10 && x <= 13 && y === 14) || (x >= 3 && x <= 9 && y === 18)) c = ',';
        // allotment beds either side of the north path
        else if (((x >= 42 && x <= 44) || (x >= 49 && x <= 51)) && ((y >= 3 && y <= 4) || (y >= 6 && y <= 7))) c = ':';
        // wild meadow flowers in the south-west
        else if (y >= 22 && x < 36 && (x * 7 + y * 13) % 23 === 0) c = ',';
        else if ((x - 28) * (x - 28) + (y - 21) * (y - 21) * 3 < 9) c = ',';     // a wildflower bank
        row += c;
      }
      g.push(row);
    }
    return g;
  }

  const CAMPUS = {
    id: 'campus',
    name: 'The campus',
    look: 'outdoor',
    outdoor: true,
    wallRows: 0,
    tiles: campusTiles(),
    start: { x: 272, y: 156, facing: 'down' },
    props: [
      { id: 'labhouse', x: 12, y: 2, w: 10, h: 6, solid: [12, 3, 10, 5], use: null, label: null },
      { id: 'library', x: 2, y: 4, w: 8, h: 6, solid: [2, 5, 8, 5], use: 'soon', label: 'The library: a grant would open it', grant: 'library', always: true },
      { id: 'greenhouse', x: 24, y: 4, w: 8, h: 6, solid: [24, 5, 8, 5], use: 'soon', label: 'The greenhouse: a grant would open it', grant: 'greenhouse', always: true },
      { id: 'dome', x: 5, y: 3, w: 2, h: 2, over: true, grant: 'observatory', use: null, label: null },
      { id: 'fountain', x: 24, y: 14, w: 3, h: 3, solid: [24, 15, 3, 2], grant: 'fountain', use: 'grant-info', label: 'The fountain' },
      { id: 'market', x: 7, y: 12, w: 3, h: 2, solid: [7, 13, 3, 1], grant: 'market', use: 'grant-info', label: 'The market stall' },
      { id: 'signpost', x: 19, y: 12, w: 2, h: 1, solid: [19, 12, 2, 1], use: null, label: null },
      { id: 'lamppost', x: 15, y: 9, w: 1, h: 1, solid: [15, 9, 1, 1], use: null, label: null },
      { id: 'lamppost2', art: 'lamppost', x: 18, y: 9, w: 1, h: 1, solid: [18, 9, 1, 1], use: null, label: null },
      { id: 'lamppost3', art: 'lamppost', x: 11, y: 12, w: 1, h: 1, solid: [11, 12, 1, 1], use: null, label: null },
      { id: 'lamppost4', art: 'lamppost', x: 23, y: 12, w: 1, h: 1, solid: [23, 12, 1, 1], use: null, label: null },
      { id: 'parkbench', x: 13, y: 12, w: 2, h: 1, solid: [13, 12, 2, 1], use: null, label: null },
      { id: 'parkbench2', art: 'parkbench', x: 4, y: 13, w: 2, h: 1, solid: [4, 13, 2, 1], use: null, label: null },
      { id: 'tree', x: 1, y: 12, w: 2, h: 3, solid: [1, 14, 2, 1], use: null, label: null },
      { id: 'tree2', art: 'tree', x: 10, y: 16, w: 2, h: 3, solid: [10, 18, 2, 1], use: null, label: null },
      { id: 'tree3', art: 'tree', x: 21, y: 16, w: 2, h: 3, solid: [21, 18, 2, 1], use: null, label: null },
      { id: 'tree4', art: 'tree', x: 28, y: 13, w: 2, h: 3, solid: [28, 15, 2, 1], use: null, label: null },
      { id: 'tree5', art: 'tree', x: 30, y: 17, w: 2, h: 3, solid: [30, 19, 2, 1], use: null, label: null },
      { id: 'tree6', art: 'tree', x: 24, y: 18, w: 2, h: 3, solid: [24, 20, 2, 1], use: null, label: null },
      { id: 'tree7', art: 'tree', x: 13, y: 18, w: 2, h: 3, solid: [13, 20, 2, 1], use: null, label: null },
      { id: 'garden-bench', art: 'parkbench', x: 25, y: 1, w: 2, h: 1, solid: [25, 1, 2, 1], use: null, label: null },
      { id: 'booth', x: 18, y: 15, w: 2, h: 2, solid: [18, 16, 2, 1], event: true, use: 'event-open', label: 'The stand' },
      { id: 'shed', x: 2, y: 18, w: 3, h: 2, solid: [2, 18, 3, 2], use: 'shed', label: "The groundskeeper's shed" },
      // across the river
      { id: 'statue', x: 46, y: 9, w: 2, h: 3, solid: [46, 11, 2, 1], use: 'read', label: "The founder's statue",
        text: 'Dr Isobel Glenbrae, 1871 to 1949. She coaxed the first glowing yeast out of a whisky barrel in the cellar of this house, then left the house to anyone curious enough to keep going.' },
      { id: 'shed2', art: 'shed', x: 52, y: 4, w: 3, h: 2, solid: [52, 4, 3, 2], use: 'read', label: 'The allotments',
        text: 'Each bed belongs to whoever weeded it last. This year: radishes, a stubborn pumpkin, and a row of potatoes somebody is sure will glow.' },
      { id: 'lamppost5', art: 'lamppost', x: 44, y: 9, w: 1, h: 1, solid: [44, 9, 1, 1], use: null, label: null },
      { id: 'lamppost6', art: 'lamppost', x: 49, y: 12, w: 1, h: 1, solid: [49, 12, 1, 1], use: null, label: null },
      { id: 'lamppost7', art: 'lamppost', x: 37, y: 9, w: 1, h: 1, solid: [37, 9, 1, 1], use: null, label: null },
      { id: 'parkbench3', art: 'parkbench', x: 43, y: 12, w: 2, h: 1, solid: [43, 12, 2, 1], use: null, label: null },
      { id: 'orchard1', art: 'tree', x: 42, y: 14, w: 2, h: 3, solid: [42, 16, 2, 1], use: null, label: null },
      { id: 'orchard2', art: 'tree', x: 42, y: 18, w: 2, h: 3, solid: [42, 20, 2, 1], use: null, label: null },
      { id: 'orchard3', art: 'tree', x: 42, y: 22, w: 2, h: 3, solid: [42, 24, 2, 1], use: null, label: null },
      { id: 'orchard4', art: 'tree', x: 50, y: 14, w: 2, h: 3, solid: [50, 16, 2, 1], use: null, label: null },
      { id: 'orchard5', art: 'tree', x: 50, y: 18, w: 2, h: 3, solid: [50, 20, 2, 1], use: null, label: null },
      { id: 'orchard6', art: 'tree', x: 50, y: 22, w: 2, h: 3, solid: [50, 24, 2, 1], use: null, label: null },
      { id: 'orchard7', art: 'tree', x: 53, y: 16, w: 2, h: 3, solid: [53, 18, 2, 1], use: null, label: null },
      { id: 'orchard8', art: 'tree', x: 53, y: 20, w: 2, h: 3, solid: [53, 22, 2, 1], use: null, label: null },
      { id: 'tree8', art: 'tree', x: 34, y: 4, w: 2, h: 3, solid: [34, 6, 2, 1], use: null, label: null },
      { id: 'tree9', art: 'tree', x: 43, y: 28, w: 2, h: 3, solid: [43, 30, 2, 1], use: null, label: null },
      { id: 'tree10', art: 'tree', x: 48, y: 30, w: 2, h: 3, solid: [48, 32, 2, 1], use: null, label: null },
      { id: 'tree11', art: 'tree', x: 51, y: 26, w: 2, h: 3, solid: [51, 28, 2, 1], use: null, label: null },
      // the long walk south
      { id: 'tree12', art: 'tree', x: 30, y: 25, w: 2, h: 3, solid: [30, 27, 2, 1], use: null, label: null },
      { id: 'tree13', art: 'tree', x: 24, y: 23, w: 2, h: 3, solid: [24, 25, 2, 1], use: null, label: null },
      { id: 'tree14', art: 'tree', x: 8, y: 20, w: 2, h: 3, solid: [8, 22, 2, 1], use: null, label: null },
      { id: 'tree15', art: 'tree', x: 26, y: 30, w: 2, h: 3, solid: [26, 32, 2, 1], use: null, label: null },
      { id: 'lamppost8', art: 'lamppost', x: 15, y: 20, w: 1, h: 1, solid: [15, 20, 1, 1], use: null, label: null },
      { id: 'lamppost9', art: 'lamppost', x: 18, y: 27, w: 1, h: 1, solid: [18, 27, 1, 1], use: null, label: null },
      { id: 'parkbench4', art: 'parkbench', x: 13, y: 24, w: 2, h: 1, solid: [13, 24, 2, 1], use: null, label: null },
      { id: 'parkbench5', art: 'parkbench', x: 18, y: 22, w: 2, h: 1, solid: [18, 22, 2, 1], use: null, label: null },
      { id: 'busstop', x: 19, y: 31, w: 2, h: 2, solid: [19, 32, 2, 1], use: 'read', label: 'The bus stop',
        text: 'The number 12 into town. Runs on the hour, give or take the sheep. Someone has scratched a tiny glowing fish into the timetable.' },
      { id: 'gate', x: 15, y: 32, w: 4, h: 3, solid: [15, 34, 4, 1], use: 'read', label: 'The front gate',
        text: 'Glenbrae Institute of Living Light. Founded 1911. Visitors welcome. Glowing samples are not to leave the grounds.' },
      // the Glow Stones
      { id: 'stone1', art: 'stone', x: 5, y: 25, w: 1, h: 2, solid: [5, 26, 1, 1], use: 'read', label: 'The Glow Stones',
        text: 'Nobody knows who set these up. On the darkest night of the year, students swear the moss on them glows a faint green.' },
      { id: 'stone2', art: 'stone', x: 2, y: 27, w: 1, h: 2, solid: [2, 28, 1, 1], use: null, label: null },
      { id: 'stone3', art: 'stone', x: 8, y: 26, w: 1, h: 2, solid: [8, 27, 1, 1], use: null, label: null },
      { id: 'stone4', art: 'stone', x: 3, y: 30, w: 1, h: 2, solid: [3, 31, 1, 1], use: null, label: null },
      { id: 'stone5', art: 'stone', x: 7, y: 30, w: 1, h: 2, solid: [7, 31, 1, 1], use: null, label: null },
    ],
    exits: [{ x: 16, y: 8, w: 2, h: 1, to: 'hall', label: 'Into the lab building' }],
    entries: { hall: { x: 272, y: 158, facing: 'down' } },
    lamps: [[248, 150], [296, 150], [184, 196], [376, 196], [712, 150], [792, 198], [600, 150], [248, 326], [296, 438]],
  };

  /*
   * The campus hedge is a living border, not a ruled line: two tiles deep where there is
   * room, three in a few bulges, thinning back to one beside anything you can walk up to.
   * Paths and the river run out through it, so they lead somewhere.
   */
  function hedged(tiles, keepClear) {
    const H = tiles.length, W = tiles[0].length;
    const g = tiles.map(function (r) { return r.split(''); });
    const near = function (x, y) {
      return keepClear.some(function (k) {
        return x >= k[0] - 2 && x < k[0] + k[2] + 2 && y >= k[1] - 2 && y < k[1] + k[3] + 2;
      });
    };
    for (let pass = 0; pass < 3; pass++) for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
        if (edge !== pass) continue;
        if (edge === 0) {
          /* a path or the river meeting the edge carries on out through the hedge */
          const inward = y === 0 ? g[1][x] : y === H - 1 ? g[H - 2][x] : null;
          if (inward === '=' || inward === 'r') g[y][x] = inward;
          continue;
        }
        if (g[y][x] !== '.' && g[y][x] !== ',') continue;
        const along = y === edge || y === H - 1 - edge ? x : y;
        const bulge = Math.sin(along / 3.1) + Math.sin(along / 1.7 + 2) > 0.9;
        /* one step further out, towards the border: a bulge only grows from hedge */
        const ox = x === edge ? x - 1 : x === W - 1 - edge ? x + 1 : x;
        const oy = y === edge ? y - 1 : y === H - 1 - edge ? y + 1 : y;
        if (g[oy][ox] !== 'T' || near(x, y)) continue;
        if (edge === 1 || bulge) g[y][x] = 'T';
      }
    }
    /* a lone bump reads as a post, not a hedge: trim it */
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
        if (g[y][x] !== 'T' || tiles[y][x] === 'T') continue;
        const alongX = y === edge || y === H - 1 - edge;
        if ((alongX ? g[y][x - 1] : g[y - 1][x]) !== 'T' && (alongX ? g[y][x + 1] : g[y + 1][x]) !== 'T') g[y][x] = '.';
      }
    }
    return g.map(function (r) { return r.join(''); });
  }
  CAMPUS.tiles = hedged(CAMPUS.tiles, CAMPUS.props.map(function (p) { return [p.x, p.y, p.w, p.h]; })
    .concat([[9, 16, 1, 1], [28, 1, 1, 1], [3, 2, 1, 1], [20, 1, 1, 1]])   // the notes of js/explore.js
    .concat([[6, 12, 1, 1], [20, 13, 1, 1], [29, 11, 1, 1], [3, 16, 1, 1], [14, 15, 1, 1]]));  // SPOTS.campus

  /*
   * Where the people of js/friends.js stand in each room, in tiles, taken in cast
   * order: [x, y, facing]. Each is a 1-tile solid you talk to with E.
   */
  const SPOTS = {
    main: [[5, 8, 'right']],
    hall: [[22, 5, 'left'], [13, 6, 'down'], [27, 5, 'down'], [3, 6, 'right'], [19, 7, 'up']],
    campus: [[6, 12, 'down'], [20, 13, 'left'], [29, 11, 'down'], [3, 16, 'right'], [14, 15, 'down']],
    'teaching-room': [[10, 5, 'down'], [4, 5, 'down']],
    'culture-room': [[8, 6, 'down'], [12, 7, 'left'], [3, 7, 'down']],
    'corner-office': [[11, 5, 'down'], [3, 6, 'down']],
    'own-bench': [], 'cold-room': [],
  };

  const ROOMS = {
    main: MAIN_LAB, hall: HALL, campus: CAMPUS, 'own-bench': OWN_BENCH, 'cold-room': COLD_ROOM,
    'teaching-room': TEACHING_ROOM, 'culture-room': CULTURE_ROOM, 'corner-office': CORNER_OFFICE,
  };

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
      if (s && tx >= s[0] && tx < s[0] + s[2] && ty >= s[1] && ty < s[1] + s[3]) return true;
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
