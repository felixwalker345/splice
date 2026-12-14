import { test } from 'node:test';
import assert from 'node:assert/strict';
import seasons from '../js/seasons.js';
import worldSeasons from '../js/world-seasons.js';
import { readFileSync } from 'node:fs';

test('the year starts in autumn and turns every seven days', () => {
  assert.deepEqual([1, 7, 8, 15, 22, 28, 29].map((d) => seasons.of(d).id),
    ['autumn', 'autumn', 'winter', 'spring', 'summer', 'summer', 'autumn']);
  assert.equal(seasons.of(8).dayOf, 1);
  assert.equal(seasons.of(28).year, 0);
  assert.equal(seasons.of(29).year, 1);
  assert.equal(seasons.YEAR_DAYS, 28);
});

test('bad days are read as day one', () => {
  for (const d of [undefined, null, 'x', -5, 0, NaN]) assert.equal(seasons.of(d).id, 'autumn');
});

test('each season has exactly one festival, on its day', () => {
  for (const s of seasons.SEASON_IDS) {
    const days = [];
    for (let d = 1; d <= 28; d++) if (seasons.of(d).id === s && seasons.of(d).festival) days.push(d);
    assert.equal(days.length, 1, s);
  }
  assert.equal(seasons.of(11).festival, 'living-light');
  assert.equal(seasons.of(4).festival, 'open-day');
  assert.equal(seasons.of(4 + 28).festival, 'open-day');
});

test('the next festival counts today and wraps into next year', () => {
  assert.deepEqual(seasons.nextFestival(1), { id: 'open-day', name: 'Open Day', in: 3 });
  assert.equal(seasons.nextFestival(4).in, 0);
  assert.equal(seasons.nextFestival(26).id, 'open-day');
  assert.equal(seasons.nextFestival(26).in, 6);
});

test('weather is decided by date and hour, and fits the season', () => {
  const seen = { autumn: new Set(), winter: new Set(), spring: new Set(), summer: new Set() };
  for (const s of seasons.SEASON_IDS) {
    for (let d = 0; d < 60; d++) for (let h = 0; h < 24; h++) seen[s].add(seasons.weather('day-' + d, h, s));
    assert.equal(seasons.weather('day-3', 7, s), seasons.weather('day-3', 7, s));
  }
  assert.ok(seen.winter.has('snow'));
  assert.ok(!seen.summer.has('snow') && !seen.spring.has('snow') && !seen.autumn.has('snow'));
  assert.ok(seen.autumn.has('mist') && !seen.summer.has('mist'));
  assert.ok(seen.summer.has('rain') && seen.summer.has('clear'));
});

test('summer is drier than autumn', () => {
  const wet = (s) => { let n = 0; for (let d = 0; d < 100; d++) for (let h = 0; h < 24; h++) if (seasons.weather('day-' + d, h, s) === 'rain') n++; return n; };
  assert.ok(wet('summer') < wet('autumn'));
});

test('winter days are short and summer evenings long, and noon is noon', () => {
  for (const s of seasons.SEASON_IDS) assert.equal(seasons.lightHour(12.5, s), 12.5);
  assert.ok(seasons.lightHour(16, 'winter') > 17, 'a winter four o\'clock is already dusk');
  assert.ok(seasons.lightHour(19, 'summer') < 17.5, 'a summer seven o\'clock is still day');
  for (const s of seasons.SEASON_IDS) for (let h = 0; h < 24; h += 0.25) {
    const l = seasons.lightHour(h, s);
    assert.ok(l >= 0 && l < 24, s + ' ' + h);
  }
  // the dead of night stays night in winter (no wrap back round to evening)
  assert.ok(seasons.lightHour(0.5, 'winter') < 5 || seasons.lightHour(0.5, 'winter') > 20.5);
});

test('every season has a look in the palette', () => {
  const css = readFileSync(new URL('../css/splice.css', import.meta.url), 'utf8').toLowerCase();
  for (const s of seasons.SEASON_IDS) {
    const look = seasons.LOOK[s];
    assert.ok(look && look.tint.length === 4 && look.air);
    for (const c of look.colours) assert.ok(css.includes(c.toLowerCase()), c + ' is not a palette colour');
  }
});


test('lanterns hang on paths, and specks never land in the river', () => {
  const tiles = ['====rrr', '..==rr.', '=====r='];
  const spots = worldSeasons.lanternSpots(tiles);
  for (const s of spots) assert.equal(tiles[Math.floor(s.y / 16)][Math.floor(s.x / 16)], '=');
  const specks = worldSeasons.groundSpecks(tiles, 'litter', ['#f77622']);
  assert.ok(specks.length > 0);
  for (const s of specks) assert.notEqual(tiles[Math.floor(s.y / 16)][Math.floor(s.x / 16)], 'r');
  assert.deepEqual(worldSeasons.groundSpecks(tiles, null, []), []);
});
