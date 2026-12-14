import test from 'node:test';
import assert from 'node:assert/strict';
import places from '../js/music-places.js';
import audio from '../js/audio.js';

const C = audio.composer;
const ROOMS = ['main', 'hall', 'chapel', 'library', 'dininghall', 'buttery', 'greenhouse', 'tower', 'lodge',
  'college-room', 'common-room', 'cold-room', 'culture-room', 'own-bench', 'teaching-room', 'corner-office'];

test('the clock falls into five moods', () => {
  assert.equal(places.bandOf(6), 'dawn');
  assert.equal(places.bandOf(9), 'morning');
  assert.equal(places.bandOf(14), 'afternoon');
  assert.equal(places.bandOf(18.5), 'dusk');
  assert.equal(places.bandOf(23), 'night');
  assert.equal(places.bandOf(2), 'night');
});

test('every room has a mood, and the campus changes with the hour', () => {
  for (const room of ROOMS) {
    const m = places.moodFor({ room, hour: 10 });
    assert.ok(m.profile.modes.length && m.profile.bpms.length, room);
    assert.ok(m.space.tone > 1000 && m.rest[1] > m.rest[0], room);
  }
  const ids = new Set([6, 9, 14, 18, 23].map((h) => places.moodFor({ room: 'campus', outdoor: true, hour: h }).id));
  assert.equal(ids.size, 5);
  const night = places.moodFor({ room: 'campus', outdoor: true, hour: 23 });
  const noon = places.moodFor({ room: 'campus', outdoor: true, hour: 13 });
  assert.ok(Math.max(...night.profile.bpms) < Math.min(...noon.profile.bpms), 'night is slower than the afternoon');
  assert.ok(night.rest[0] > noon.rest[0], 'night leaves longer quiet');
});

test('each place keeps its own motif, the same every visit, ending at home', () => {
  const seen = new Set();
  for (const room of ROOMS.concat(['campus'])) {
    const a = places.motifOf(room);
    assert.deepEqual(a, places.motifOf(room));
    assert.equal(a.length, 2);
    for (const bar of a) for (const n of bar) assert.ok(n[0] + n[1] <= 16, room);
    assert.ok([0, 7].includes(a[1][a[1].length - 1][2]), room);
    seen.add(JSON.stringify(a));
  }
  assert.ok(seen.size >= 14, 'nearly every place sounds different');
});

test('seasons, festivals and rain lean the mood without losing the place', () => {
  const base = places.moodFor({ room: 'campus', outdoor: true, hour: 10 });
  const winter = places.moodFor({ room: 'campus', outdoor: true, hour: 10, season: 'winter' });
  assert.notEqual(base.id, winter.id);
  assert.ok(winter.profile.modes.includes('lydian'));
  assert.deepEqual(winter.motif, base.motif);
  const fair = places.moodFor({ room: 'campus', outdoor: true, hour: 10, season: 'spring', festival: 'science-fair' });
  assert.ok(fair.profile.energy > base.profile.energy);
  const wet = places.moodFor({ room: 'campus', outdoor: true, hour: 10, raining: true });
  assert.ok(wet.space.tone <= 2600 && wet.profile.energy < base.profile.energy);
  /* Indoors, a festival does not change the room's music. */
  const lab = places.moodFor({ room: 'main', hour: 10, festival: 'open-day' });
  assert.equal(lab.profile.energy, places.moodFor({ room: 'main', hour: 10 }).profile.energy);
});

test('the chapel and the library have no drums, and a place song opens and closes on its motif', () => {
  for (const room of ['chapel', 'library']) {
    const mood = places.moodFor({ room, hour: 11 });
    const song = C.compose(C.makeRng(3), 'map', 1, mood);
    assert.equal(song.bars.reduce((n, b) => n + b.drums.length, 0), 0, room);
    assert.equal(song.place, room);
    assert.deepEqual(song.rest, mood.rest);
  }
  const mood = places.moodFor({ room: 'greenhouse', hour: 11 });
  const song = C.compose(C.makeRng(9), 'map', 1, mood);
  const first = song.bars[0].notes.filter((n) => n.voice === 'lead').map((n) => n.t);
  assert.deepEqual(first, mood.motif[0].map((n) => n[0]));
});

test('new sounds come from the place: bells at night, soft leads at dawn', () => {
  const night = places.moodFor({ room: 'campus', outdoor: true, hour: 1 });
  const voices = new Set();
  for (let s = 1; s < 12; s++) voices.add(C.compose(C.makeRng(s), 'map', 1, night).voices.lead);
  for (const v of voices) assert.ok(['bell', 'soft'].includes(v), v);
});

test('without a place, the map still plays the town tune that quotes the theme', () => {
  const song = C.compose(C.makeRng(5), 'map', 1);
  assert.equal(song.place, null);
  assert.equal(song.rest, null);
});

test('setPlace is safe before the music starts and reports the place', () => {
  assert.equal(audio.setPlace(null), null);
  const m = audio.setPlace({ room: 'chapel', hour: 10 });
  assert.equal(m.place, 'chapel');
  assert.equal(audio.getPlace().place, 'chapel');
  audio.setPlace(null);
  assert.equal(audio.getPlace(), null);
});

test('every character has a motif of their own, in one bar, on a gentle sound', () => {
  const key = { root: 50, scale: C.MODES.ionian, mode: 'ionian' };
  const seen = new Set();
  for (const who of Object.keys(places.CHARACTERS)) {
    const c = places.characterOf(who);
    for (const n of c.bar) assert.ok(n[0] + n[1] <= 16, who);
    const spec = C.composeVoice(who, key);
    assert.ok(spec.notes.length > 3 && spec.steps <= 16, who);
    for (const n of spec.notes) assert.ok(n.midi >= 48 && n.midi <= 88, who + ' ' + n.midi);
    seen.add(JSON.stringify(c.bar));
  }
  assert.equal(seen.size, Object.keys(places.CHARACTERS).length, 'no two characters share a motif');
  assert.deepEqual(places.characterOf('stranger'), places.characterOf('stranger'));
  assert.equal(C.composeVoice('', key), null);
});

test('discovery and secret stings exist and stay short', () => {
  const key = { root: 50, scale: C.MODES.ionian, mode: 'ionian' };
  for (const name of ['discover', 'secret']) {
    assert.ok(audio.cues.includes(name));
    const spec = C.composeCue(name, key);
    assert.ok(spec && spec.steps <= 16, name);
  }
  assert.equal(audio.voice('ode'), false, 'silent while the music is off');
});

test('a fair day strikes up the game theme; an ordinary day opens on the campus motif', () => {
  const fair = places.moodFor({ room: 'campus', outdoor: true, hour: 11, festival: 'open-day' });
  const song = C.compose(C.makeRng(4), 'map', 1, fair);
  const lead = song.bars[0].notes.filter((n) => n.voice === 'lead').map((n) => n.t);
  assert.deepEqual(lead, C.THEME[0].map((n) => n[0]));
  const plain = places.moodFor({ room: 'campus', outdoor: true, hour: 11 });
  assert.notEqual(plain.profile.quote, true);
});
