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

/* --------------------------------------------------- scenes, chapters, and cues */

const { composeTitle, composeCue, compose, profileFor, THEME, TITLE_KEY, MODES } = audio.composer;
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

test('the map is calmer than a late level, and opens by quoting the theme', () => {
  const map = songsFor('map');
  const late = songsFor('level', 6);
  const mean = function (list) { return list.reduce(function (a, s) { return a + s.bpm; }, 0) / list.length; };
  assert.ok(mean(map) < mean(late));
  for (const s of map) {
    const head = THEME[0].map(function (n) {
      const d = ((n[2] % 7) + 7) % 7;
      return s.key.root + s.key.scale[d] + 12 * (Math.floor(n[2] / 7) + 1);
    });
    assert.deepEqual(leadIn(s.bars[0]).map(function (n) { return n.midi; }), head);
  }
});

test('no song uses a bagpipe sound, drones, or gracenotes', () => {
  const songs = ['map', 'level', 'study'].flatMap(function (scene) { return songsFor(scene, 3); })
    .concat(SEEDS.map(function (seed) { return composeTitle(makeRng(seed)); }));
  for (const s of songs) {
    assert.ok(['pulse25', 'pulse12', 'square', 'triangle', 'sawtooth'].includes(s.voices.lead), s.voices.lead);
    assert.equal(s.drone, undefined);
    for (const bar of s.bars) for (const n of bar.notes) assert.equal(n.grace, undefined);
  }
});

test('the title music swells in, then plays the theme twice', () => {
  for (const seed of SEEDS) {
    const s = composeTitle(makeRng(seed));
    assert.equal(s.scene, 'title');
    assert.equal(leadIn(s.bars[0]).length, 0);
    assert.equal(leadIn(s.bars[1]).length, 0);
    const themeMidis = THEME.map(function (bar) {
      return bar.map(function (n) {
        const d = ((n[2] % 7) + 7) % 7;
        return TITLE_KEY.root + MODES.ionian[d] + 12 * (Math.floor(n[2] / 7) + 1);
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
    assert.ok(voices.has('pad') && voices.has('bass') && voices.has('arp'));
    for (const bar of s.bars) {
      for (const n of bar.notes) assert.ok(n.t + n.len <= STEPS_PER_BAR && n.midi >= 30 && n.midi <= 88);
    }
  }
});

test('the signature theme keeps within a ninth and ends at home', () => {
  const flat = THEME.flat();
  for (const n of flat) assert.ok(n[2] >= -1 && n[2] <= 7, 'degree ' + n[2] + ' is out of range');
  for (const bar of THEME) {
    let t = 0;
    for (const n of bar) {
      assert.equal(n[0], t, 'a gap in the theme');
      t += n[1];
    }
    assert.equal(t, STEPS_PER_BAR);
  }
  assert.equal(flat[flat.length - 1][2], 0);
  assert.equal(THEME[3][THEME[3].length - 1][2], 4, 'the first half rests on the fifth');
});

test('cues are short, in the key they are given, and unknown cues are refused', () => {
  const keys = [TITLE_KEY, { root: 52, scale: MODES.aeolian, mode: 'aeolian' }, { root: 55, scale: MODES.ionian, mode: 'ionian' }];
  for (const key of keys) {
    for (const name of audio.cues) {
      const c = composeCue(name, key);
      assert.ok(c && c.notes.length, name);
      assert.ok(c.steps > 0 && c.steps <= 32, name + ' lasts ' + c.steps + ' steps');
      for (const n of c.notes) {
        const pc = (((n.midi - key.root) % 12) + 12) % 12;
        assert.ok(key.scale.includes(pc), name + ' note ' + n.midi + ' is out of key');
        assert.ok(n.midi >= 30 && n.midi <= 88);
      }
    }
  }
  assert.equal(composeCue('fanfare', TITLE_KEY), null);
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
  assert.deepEqual(audio.scenes, ['title', 'map', 'level', 'study', 'battle']);
  assert.deepEqual(audio.setScene('battle', { chapter: 2 }), { scene: 'battle', chapter: 2 });
});

/* ------------------------------------------------- the handheld monster-RPG sound */

test('the music is written for a handheld: pulse leads, a wavetable bass, noise drums', () => {
  const songs = ['map', 'level', 'battle'].flatMap(function (scene) { return songsFor(scene, 4, SEEDS); })
    .concat(SEEDS.map(function (seed) { return composeTitle(makeRng(seed)); }));
  for (const s of songs) {
    assert.ok(['square', 'pulse25', 'pulse12'].includes(s.voices.lead), s.scene + ' lead ' + s.voices.lead);
    assert.ok(['pulse12', 'pulse25'].includes(s.voices.harm), s.scene + ' harmony ' + s.voices.harm);
    assert.ok(['pulse12', 'pulse25'].includes(s.voices.pad), s.scene + ' chords ' + s.voices.pad);
  }
  /* Choruses carry a second pulse a third under the tune. */
  for (const s of songsFor('level', 3, SEEDS)) {
    const harm = s.bars.filter(function (b) { return b.section === 'chorus'; })
      .flatMap(function (b) { return b.notes.filter(function (n) { return n.voice === 'harm'; }); });
    assert.ok(harm.length > 8, 'only ' + harm.length + ' harmony notes');
  }
});

test('route tunes are brisk and bright, and quicken with the chapters', () => {
  for (const s of songsFor('level', 1)) {
    assert.ok(s.bpm >= 110, 'chapter 1 at ' + s.bpm);
    assert.ok(['ionian', 'mixolydian'].includes(s.key.mode), s.key.mode);
  }
  for (const s of songsFor('level', 8)) assert.ok(s.bpm <= 144 && s.bpm >= 130, 'chapter 8 at ' + s.bpm);
});

test('battles are fast, minor, driven, and open with a climb into the fight', () => {
  const battles = songsFor('battle', 3);
  const routes = songsFor('level', 3);
  const hits = function (list) {
    let h = 0;
    let n = 0;
    for (const s of list) for (const b of s.bars) { h += b.drums.length; n += 1; }
    return h / n;
  };
  assert.ok(hits(battles) > hits(routes), 'battle drums ' + hits(battles) + ' vs ' + hits(routes));
  for (const s of battles) {
    assert.equal(s.scene, 'battle');
    assert.ok(s.bpm >= 150, 'battle at ' + s.bpm);
    assert.ok(['aeolian', 'dorian'].includes(s.key.mode));
    assert.ok((s.bars.length * 4 * 60) / s.bpm >= 120);
    /* The intro's arpeggios climb a semitone a beat. */
    const arp = s.bars[0].notes.filter(function (n) { return n.voice === 'arp' && n.t % 4 === 0; }).map(function (n) { return n.midi; });
    assert.deepEqual(arp.map(function (m) { return m - arp[0]; }), [0, 1, 2, 3]);
    /* The bass runs in sixteenths somewhere in every battle. */
    const sixteenths = s.bars.some(function (b) {
      return b.notes.filter(function (n) { return n.voice === 'bass' && n.len === 1; }).length >= 8;
    });
    assert.ok(sixteenths);
  }
});

test('the fanfares are short, in key, and one plays for each big moment', () => {
  for (const name of ['levelup', 'victory', 'alarm']) assert.ok(audio.cues.includes(name), name);
  const victory = composeCue('victory', TITLE_KEY);
  const success = composeCue('success', TITLE_KEY);
  assert.ok(victory.steps > success.steps, 'a victory is grander than a success');
  const last = victory.notes.filter(function (n) { return n.voice === 'lead'; }).pop();
  assert.equal(((last.midi - TITLE_KEY.root) % 12 + 12) % 12, 0, 'the victory lands home');
  assert.ok(victory.notes.some(function (n) { return n.voice === 'harm'; }), 'with the second pulse under it');
});
