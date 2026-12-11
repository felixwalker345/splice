/*
 * Tests for the background music composer. Run with:  node --test
 *
 * The composer is pure, so it is checked here without a browser: it is handed a seeded
 * random source and returns plain data. These tests hold it to the promise that the
 * music is varied, not a short loop.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import audio from '../js/audio.js';

const { composeSong, makeRng, STEPS_PER_BAR } = audio.composer;

function fingerprint(bar) {
  return JSON.stringify([
    bar.notes.map(function (n) { return [n.voice, n.midi, n.t, n.len]; }),
    bar.drums.map(function (d) { return [d.kind, d.t]; }),
  ]);
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

test('a song is long, with several kinds of section', () => {
  for (const seed of SEEDS) {
    const song = composeSong(makeRng(seed));
    assert.ok(song.bars.length >= 48, 'seed ' + seed + ' has ' + song.bars.length + ' bars');
    const kinds = new Set(song.bars.map(function (b) { return b.section; }));
    assert.ok(kinds.has('verse') && kinds.has('chorus') && kinds.has('bridge'));
    /* At least two minutes before the composer writes the next one. */
    const seconds = (song.bars.length * 4 * 60) / song.bpm;
    assert.ok(seconds >= 120, 'seed ' + seed + ' lasts ' + Math.round(seconds) + 's');
  }
});

test('almost every bar of a song is different from every other', () => {
  for (const seed of SEEDS) {
    const song = composeSong(makeRng(seed));
    const unique = new Set(song.bars.map(fingerprint)).size;
    assert.ok(unique / song.bars.length > 0.8, 'seed ' + seed + ': ' + unique + ' of ' + song.bars.length);
  }
});

test('no four bar stretch comes round more than twice in a song', () => {
  for (const seed of SEEDS) {
    const song = composeSong(makeRng(seed));
    const prints = song.bars.map(fingerprint);
    const counts = Object.create(null);
    for (let i = 0; i + 4 <= prints.length; i++) {
      const k = prints.slice(i, i + 4).join('|');
      counts[k] = (counts[k] || 0) + 1;
    }
    const most = Math.max.apply(null, Object.values(counts));
    assert.ok(most <= 2, 'seed ' + seed + ' repeats a four bar stretch ' + most + ' times');
  }
});

test('songs differ from one another', () => {
  const songs = SEEDS.map(function (seed) { return composeSong(makeRng(seed)); });
  const settings = new Set(songs.map(function (s) {
    return [s.key.root, s.key.mode, s.bpm, s.voices.lead, s.form.join(',')].join('/');
  }));
  assert.ok(settings.size >= SEEDS.length - 1);
  const firstBars = new Set(songs.map(function (s) { return fingerprint(s.bars[4]); }));
  assert.ok(firstBars.size >= SEEDS.length - 1);
});

test('the same seed writes the same song', () => {
  assert.deepEqual(composeSong(makeRng(42)), composeSong(makeRng(42)));
});

test('every note sits inside its bar and in a pleasant range', () => {
  for (const seed of SEEDS) {
    for (const bar of composeSong(makeRng(seed)).bars) {
      for (const n of bar.notes) {
        assert.ok(n.t >= 0 && n.len > 0 && n.t + n.len <= STEPS_PER_BAR, JSON.stringify(n));
        assert.ok(n.midi >= 30 && n.midi <= 88, 'pitch ' + n.midi);
        assert.ok(n.vel > 0 && n.vel <= 1.0001, 'level ' + n.vel);
      }
      for (const d of bar.drums) {
        assert.ok(d.t >= 0 && d.t < STEPS_PER_BAR);
        assert.ok(['kick', 'snare', 'hat'].includes(d.kind));
      }
    }
  }
});

/* ------------------------------------------------ scenes, chapters, and the pipes */

const { composeTitle, composeCue, compose, profileFor, CHANTER, DRONES, THEME, PIPE_KEY, MODES } = audio.composer;
const CHANTER_NOTES = new Set(Object.values(CHANTER));
const MANY = Array.from({ length: 40 }, function (_, i) { return i + 1; });

function songsFor(scene, chapter, seeds) {
  return (seeds || MANY).map(function (seed) { return compose(makeRng(seed), scene, chapter); });
}

function leadIn(bar) {
  return bar.notes.filter(function (n) { return n.voice === 'lead'; }).sort(function (a, b) { return a.t - b.t; });
}

test('every scene and chapter writes long, varied songs in range', () => {
  const cases = [['map'], ['study']].concat([1, 2, 3, 4, 5, 6, 7, 8].map(function (c) { return ['level', c]; }));
  for (const [scene, chapter] of cases) {
    for (const seed of SEEDS) {
      const song = compose(makeRng(seed), scene, chapter);
      const label = scene + ' ' + (chapter || '') + ' seed ' + seed;
      assert.ok((song.bars.length * 4 * 60) / song.bpm >= 120, label + ' is too short');
      const unique = new Set(song.bars.map(fingerprint)).size;
      assert.ok(unique / song.bars.length > 0.75, label + ': ' + unique + ' of ' + song.bars.length);
      for (const bar of song.bars) {
        for (const n of bar.notes) {
          assert.ok(n.t >= 0 && n.len > 0 && n.t + n.len <= STEPS_PER_BAR, label + ' ' + JSON.stringify(n));
          assert.ok(n.midi >= 30 && n.midi <= 88, label + ' pitch ' + n.midi);
          assert.ok(n.vel > 0 && n.vel <= 1.0001, label + ' level ' + n.vel);
        }
      }
    }
  }
});

test('the music grows with the chapters: faster, busier, and harder hitting', () => {
  function stats(chapter) {
    const songs = songsFor('level', chapter);
    let bpm = 0;
    let hits = 0;
    let weight = 0;
    let bars = 0;
    for (const s of songs) {
      bpm += s.bpm;
      for (const bar of s.bars) {
        bars += 1;
        hits += bar.drums.length;
        for (const d of bar.drums) weight += d.vel;
      }
    }
    return { bpm: bpm / songs.length, hits: hits / bars, weight: weight / bars };
  }
  const one = stats(1);
  const three = stats(3);
  const six = stats(6);
  assert.ok(one.bpm < three.bpm && three.bpm < six.bpm, JSON.stringify([one.bpm, three.bpm, six.bpm]));
  assert.ok(one.hits < three.hits, 'drum hits per bar ' + one.hits + ' then ' + three.hits);
  assert.ok(one.weight < six.weight, 'drum weight per bar ' + one.weight + ' then ' + six.weight);
  /* Chapter numbers out of range are held to the first and the last. */
  assert.equal(profileFor('level', 0).chapter, 1);
  assert.equal(profileFor('level', 99).chapter, 8);
  assert.equal(profileFor('level', 'nonsense').chapter, 1);
});

test('study music, for reading, has no drums', () => {
  for (const song of songsFor('study')) {
    for (const bar of song.bars) assert.equal(bar.drums.length, 0);
    assert.ok(song.bpm <= 80);
  }
});

test('the map is calmer than a late level, and leans towards the pipes', () => {
  const map = songsFor('map');
  const late = songsFor('level', 6);
  const mean = function (list) { return list.reduce(function (a, s) { return a + s.bpm; }, 0) / list.length; };
  assert.ok(mean(map) < mean(late));
  const piped = map.filter(function (s) { return s.pipe; }).length;
  assert.ok(piped >= map.length / 2, piped + ' of ' + map.length + ' map songs are pipe songs');
});

/* Every pipe song from every scene, plus the title music. */
function pipeSongs() {
  const out = [];
  for (const scene of ['map', 'level', 'study']) {
    for (const s of songsFor(scene, 3)) if (s.pipe) out.push(s);
  }
  for (const seed of SEEDS) out.push(composeTitle(makeRng(seed)));
  return out;
}

test('a pipe song keeps its melody to the nine chanter notes, over drones on A', () => {
  const songs = pipeSongs();
  assert.ok(songs.length > 20, 'only ' + songs.length + ' pipe songs to check');
  for (const s of songs) {
    assert.deepEqual(s.drone, DRONES);
    assert.equal(s.voices.lead, 'chanter');
    for (const bar of s.bars) {
      for (const n of leadIn(bar)) {
        assert.ok(CHANTER_NOTES.has(n.midi), 'lead note ' + n.midi + ' is off the chanter');
        if (n.grace) assert.ok(CHANTER_NOTES.has(n.grace), 'gracenote ' + n.grace + ' is off the chanter');
      }
    }
  }
});

test('a pipe song never lifts a key: the chanter cannot', () => {
  for (const s of pipeSongs()) {
    for (const bar of s.bars) {
      assert.ok(bar.root === PIPE_KEY.root || bar.root === 62, 'bar root ' + bar.root);
    }
  }
});

test('a pipe melody runs on without a gap, and graces its beats and repeated notes', () => {
  for (const s of pipeSongs()) {
    let prev;
    for (const bar of s.bars) {
      const lead = leadIn(bar);
      if (!lead.length) {
        prev = undefined; /* a bar or more of silence is a deliberate break */
        continue;
      }
      assert.equal(lead[0].t, 0, 'a pipe bar starts with a gap');
      for (let i = 0; i < lead.length; i++) {
        const n = lead[i];
        const end = i + 1 < lead.length ? lead[i + 1].t : STEPS_PER_BAR;
        assert.equal(n.t + n.len, end, 'a gap or overlap in the chanter line');
        const before = i > 0 ? lead[i - 1].midi : prev;
        if (n.midi === before) assert.ok(n.grace, 'a repeated ' + n.midi + ' with no gracenote');
        if (n.t % 4 === 0 && n.midi < CHANTER.highA) assert.ok(n.grace, 'an ungraced beat note');
        if (n.grace) assert.ok(n.grace > n.midi, 'a gracenote below its note');
      }
      prev = lead[lead.length - 1].midi;
    }
  }
});

test('the title music strikes in the drones, then plays the theme twice', () => {
  for (const seed of SEEDS) {
    const s = composeTitle(makeRng(seed));
    assert.equal(s.scene, 'title');
    assert.equal(leadIn(s.bars[0]).length, 0);
    assert.equal(leadIn(s.bars[1]).length, 0);
    assert.ok(s.bars[0].drone > 0, 'the drones open the title music');
    const themeMidis = THEME.map(function (bar) {
      return bar.map(function (n) {
        const d = ((n[2] % 7) + 7) % 7;
        return PIPE_KEY.root + MODES.mixolydian[d] + 12 * (Math.floor(n[2] / 7) + 1);
      });
    });
    for (const start of [2, 10]) {
      for (let b = 0; b < 8; b++) {
        assert.deepEqual(leadIn(s.bars[start + b]).map(function (n) { return n.midi; }), themeMidis[b],
          'theme bar ' + (b + 1) + ' at bar ' + (start + b));
      }
    }
    /* The second time round has the band under it. */
    const voices = new Set(s.bars.slice(10, 18).flatMap(function (b) { return b.notes.map(function (n) { return n.voice; }); }));
    assert.ok(voices.has('pad') && voices.has('bass'));
  }
});

test('the signature theme keeps to the chanter and ends at home', () => {
  const flat = THEME.flat();
  for (const n of flat) assert.ok(n[2] >= -1 && n[2] <= 7, 'degree ' + n[2] + ' is off the chanter');
  for (const bar of THEME) {
    let t = 0;
    for (const n of bar) {
      assert.equal(n[0], t, 'a gap in the theme');
      t += n[1];
    }
    assert.equal(t, STEPS_PER_BAR);
  }
  assert.equal(flat[flat.length - 1][2], 0);
  assert.equal(THEME[3][THEME[3].length - 1][2], 4, 'the first half rests on E');
});

test('cues are short, in the key they are given, and unknown cues are refused', () => {
  const keys = [PIPE_KEY, { root: 52, scale: MODES.aeolian, mode: 'aeolian' }, { root: 55, scale: MODES.ionian, mode: 'ionian' }];
  for (const key of keys) {
    for (const name of audio.cues) {
      const c = composeCue(name, key, false);
      assert.ok(c && c.notes.length, name);
      assert.ok(c.steps > 0 && c.steps <= 32, name + ' lasts ' + c.steps + ' steps');
      for (const n of c.notes) {
        const pc = (((n.midi - key.root) % 12) + 12) % 12;
        assert.ok(key.scale.includes(pc), name + ' note ' + n.midi + ' is out of key');
        assert.ok(n.midi >= 30 && n.midi <= 88);
      }
    }
  }
  assert.equal(composeCue('fanfare', PIPE_KEY), null);
  const piped = composeCue('unlock', PIPE_KEY, true);
  assert.ok(piped.notes.some(function (n) { return n.grace; }), 'a pipe cue has gracenotes');
});

test('the hooks are safe to call without a browser', () => {
  assert.deepEqual(audio.setScene('map'), { scene: 'map', chapter: 1 });
  assert.deepEqual(audio.setScene('level', { chapter: 3 }), { scene: 'level', chapter: 3 });
  assert.deepEqual(audio.setScene('somewhere'), { scene: 'level', chapter: 3 });
  assert.deepEqual(audio.getScene(), { scene: 'level', chapter: 3 });
  assert.equal(audio.cue('success'), false, 'no cue without the music on');
  assert.equal(audio.setMusicVolume(2), 1);
  assert.equal(audio.setMusicVolume(-1), 0);
  assert.equal(audio.setEffectsVolume(0.5), 0.5);
  assert.deepEqual(audio.getVolume(), { music: 0, effects: 0.5 });
  assert.deepEqual(audio.scenes, ['title', 'map', 'level', 'study']);
});
