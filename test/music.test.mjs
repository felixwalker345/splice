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
