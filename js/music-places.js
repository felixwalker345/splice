/*
 * Splice: what the music sounds like where the player is standing.
 *
 * Cosy games keep their music fresh by tying it to place and time: a tune per hour
 * of the day, a different feel each season, quiet stretches where only the world is
 * heard, and a short motif that tells you where you are before you look. This file
 * is that rulebook for the walk-around world. It is pure (no audio, no DOM): given
 * a place, it says how the composer in js/audio.js should write, what space the
 * music sits in, how long to rest between songs, and the place's own motif.
 *
 *   moodFor({ room, outdoor, hour, season, festival, raining, outbreak }) -> {
 *     id,        a key that changes when the music ought to change
 *     band,      'dawn' | 'morning' | 'afternoon' | 'dusk' | 'night'
 *     profile,   fields laid over the composer's profile (modes, bpms, sounds, ...)
 *     space,     { reverb, echo, tone }: send levels 0-1 and a low-pass cutoff in Hz
 *     rest,      [min, max] seconds of quiet after a song
 *     motif,     two bars of [step, length, scale degree], the place's own tune
 *   }
 *
 * On a fair day (the open day, the science fair) the campus song opens with the game's
 * own theme instead, like a band striking up.
 *
 * Every motif and character is original to this game. No pipes, drones or grace
 * notes (Felix, 2026-12-11).
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.Splice = globalThis.Splice || {}).musicPlaces = api;
})(function () {
  'use strict';

  /* The hours of the day as five moods, the way a life-sim changes its tune by the clock. */
  function bandOf(hour) {
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    if (h >= 5 && h < 8) return 'dawn';
    if (h >= 8 && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 20) return 'dusk';
    return 'night';
  }

  /* Outdoors, the clock leads. */
  const BANDS = {
    dawn: {
      profile: { modes: ['lydian', 'ionian'], bpms: [84, 88, 92], swings: [0], leadWaves: ['soft', 'bell'], arpWaves: ['bell', 'pluck'],
        padWaves: ['soft'], verseGrooves: [null, 'light'], chorusGroovesA: ['light'], chorusGroovesB: ['light', 'half'], bridgeGrooves: [null],
        introGroove: 0, energy: 0.3, arp: 0.7, harm: 0.4, lift: 0.2, padStyles: ['hold', 'hold', 'pulse'] },
      space: { reverb: 0.4, echo: 0.25, tone: 3200 }, rest: [20, 45],
    },
    morning: {
      profile: { modes: ['ionian', 'ionian', 'mixolydian'], bpms: [100, 104, 108, 112], swings: [0, 0, 0.08], leadWaves: ['pulse25', 'square', 'soft'],
        arpWaves: ['pluck', 'pulse12'], verseGrooves: ['light', 'half'], chorusGroovesA: ['half', 'shuffle'], chorusGroovesB: ['groove', 'shuffle'],
        bridgeGrooves: ['light', 'half'], energy: 0.65, arp: 0.8, harm: 0.6, lift: 0.3, padStyles: ['off', 'stab', 'hold'] },
      space: { reverb: 0.22, echo: 0.12, tone: 4200 }, rest: [12, 30],
    },
    afternoon: {
      profile: { modes: ['mixolydian', 'ionian', 'dorian'], bpms: [104, 110, 116], swings: [0.08, 0.1, 0], leadWaves: ['pulse25', 'square', 'soft'],
        arpWaves: ['pulse12', 'pluck'], verseGrooves: ['half', 'shuffle', 'light'], chorusGroovesA: ['shuffle', 'groove'], chorusGroovesB: ['groove', 'skip', 'shuffle'],
        bridgeGrooves: ['half', 'light'], energy: 0.75, arp: 0.9, harm: 0.7, lift: 0.4, padStyles: ['off', 'stab', 'pulse'] },
      space: { reverb: 0.2, echo: 0.1, tone: 4200 }, rest: [12, 30],
    },
    dusk: {
      profile: { modes: ['dorian', 'mixolydian', 'aeolian'], bpms: [88, 92, 96], swings: [0, 0.08], leadWaves: ['soft', 'pulse25'], arpWaves: ['pluck', 'bell'],
        padWaves: ['soft', 'pulse12'], verseGrooves: [null, 'light'], chorusGroovesA: ['light', 'half'], chorusGroovesB: ['half'], bridgeGrooves: [null, 'light'],
        introGroove: 0, energy: 0.4, arp: 0.7, harm: 0.5, lift: 0.2, padStyles: ['hold', 'pulse'] },
      space: { reverb: 0.35, echo: 0.22, tone: 3400 }, rest: [20, 45],
    },
    night: {
      profile: { modes: ['lydian', 'aeolian', 'dorian'], bpms: [66, 72, 76], swings: [0], leadWaves: ['bell', 'soft'], arpWaves: ['bell'],
        padWaves: ['soft'], verseGrooves: [null], chorusGroovesA: [null], chorusGroovesB: [null, 'light'], bridgeGrooves: [null],
        introGroove: 0, energy: 0, arp: 0.55, harm: 0.35, lift: 0, padStyles: ['hold'] },
      space: { reverb: 0.5, echo: 0.3, tone: 2800 }, rest: [30, 75],
    },
  };

  /* Indoors, the room leads and the clock only softens it after dark. */
  const ROOMS = {
    main: { modes: ['ionian', 'mixolydian'], bpms: [96, 100, 104], leadWaves: ['pulse25', 'soft'], arpWaves: ['pluck'], verseGrooves: ['light', 'half'],
      chorusGroovesA: ['half', 'shuffle'], chorusGroovesB: ['groove', 'shuffle'], energy: 0.55, padStyles: ['off', 'hold'], space: [0.18, 0.1, 3800] },
    hall: { modes: ['mixolydian', 'dorian'], bpms: [92, 96], leadWaves: ['soft', 'pulse25'], verseGrooves: ['light'], chorusGroovesA: ['half'],
      chorusGroovesB: ['half', 'light'], energy: 0.4, padStyles: ['stab', 'hold'], space: [0.3, 0.2, 3600] },
    chapel: { modes: ['lydian', 'ionian', 'dorian'], bpms: [60, 66, 70], leadWaves: ['soft'], arpWaves: ['bell'], padWaves: ['soft'], noDrums: true,
      energy: 0, padStyles: ['hold'], space: [0.7, 0.15, 3000] },
    library: { modes: ['dorian', 'ionian'], bpms: [72, 76, 80], leadWaves: ['soft'], arpWaves: ['pluck'], noDrums: true, energy: 0,
      padStyles: ['hold', 'pulse'], space: [0.35, 0.12, 3000], quiet: 0.8 },
    dininghall: { modes: ['ionian', 'mixolydian'], bpms: [108, 112, 116], swings: [0.1], leadWaves: ['square', 'pulse25'], arpWaves: ['pluck', 'pulse12'],
      verseGrooves: ['shuffle'], chorusGroovesA: ['shuffle', 'groove'], chorusGroovesB: ['shuffle', 'skip'], energy: 0.75, padStyles: ['off', 'stab'], space: [0.4, 0.1, 4000] },
    buttery: { modes: ['mixolydian', 'ionian'], bpms: [104, 110], swings: [0.1], leadWaves: ['soft', 'pulse25'], verseGrooves: ['shuffle', 'half'],
      chorusGroovesA: ['shuffle'], chorusGroovesB: ['shuffle', 'groove'], energy: 0.6, padStyles: ['off'], space: [0.15, 0.08, 3800] },
    greenhouse: { modes: ['mixolydian', 'lydian', 'ionian'], bpms: [96, 100, 106], leadWaves: ['soft'], arpWaves: ['pluck', 'bell'],
      verseGrooves: ['light'], chorusGroovesA: ['light', 'half'], chorusGroovesB: ['half'], energy: 0.45, padStyles: ['hold', 'off'], space: [0.3, 0.25, 3600] },
    tower: { modes: ['lydian', 'ionian'], bpms: [80, 84, 88], leadWaves: ['bell', 'soft'], arpWaves: ['bell'], verseGrooves: [null, 'light'],
      chorusGroovesA: ['light'], chorusGroovesB: ['half'], energy: 0.3, padStyles: ['hold'], space: [0.5, 0.25, 3400] },
    lodge: { modes: ['ionian', 'mixolydian'], bpms: [92, 96], leadWaves: ['soft', 'pulse25'], arpWaves: ['pluck'], verseGrooves: ['light'],
      chorusGroovesA: ['half'], chorusGroovesB: ['half'], energy: 0.4, padStyles: ['off', 'hold'], space: [0.15, 0.08, 3600] },
    'college-room': { modes: ['ionian', 'lydian'], bpms: [76, 80, 84], leadWaves: ['soft'], arpWaves: ['pluck', 'bell'], noDrums: true, energy: 0,
      padStyles: ['hold', 'pulse'], space: [0.15, 0.15, 3200], quiet: 0.85 },
    'common-room': { modes: ['mixolydian', 'dorian'], bpms: [92, 98], swings: [0.1], leadWaves: ['soft'], verseGrooves: ['shuffle', 'light'],
      chorusGroovesA: ['shuffle'], chorusGroovesB: ['shuffle', 'half'], energy: 0.5, padStyles: ['off', 'hold'], space: [0.2, 0.12, 3600] },
    'cold-room': { modes: ['aeolian', 'dorian'], bpms: [76, 82], leadWaves: ['bell', 'soft'], arpWaves: ['bell'], verseGrooves: [null],
      chorusGroovesA: ['light'], chorusGroovesB: ['light'], energy: 0.2, padStyles: ['hold'], space: [0.45, 0.3, 3000] },
    'culture-room': { modes: ['dorian', 'mixolydian'], bpms: [88, 94], leadWaves: ['soft'], arpWaves: ['pluck'], verseGrooves: ['light', 'half'],
      chorusGroovesA: ['half'], chorusGroovesB: ['half', 'groove'], energy: 0.45, padStyles: ['pulse', 'hold'], space: [0.25, 0.2, 3400] },
    'own-bench': { modes: ['ionian', 'mixolydian'], bpms: [100, 106], leadWaves: ['pulse25', 'soft'], arpWaves: ['pluck', 'pulse12'],
      verseGrooves: ['half', 'light'], chorusGroovesA: ['groove', 'half'], chorusGroovesB: ['groove'], energy: 0.6, padStyles: ['off', 'stab'], space: [0.15, 0.1, 3800] },
    'teaching-room': { modes: ['ionian'], bpms: [100, 104], leadWaves: ['square', 'pulse25'], arpWaves: ['pulse12'], verseGrooves: ['light'],
      chorusGroovesA: ['half', 'four'], chorusGroovesB: ['four'], energy: 0.55, padStyles: ['stab', 'off'], space: [0.25, 0.08, 4000] },
    'corner-office': { modes: ['dorian', 'ionian'], bpms: [84, 90], leadWaves: ['soft', 'pulse25'], arpWaves: ['pluck'], verseGrooves: ['light', null],
      chorusGroovesA: ['half'], chorusGroovesB: ['half'], energy: 0.35, padStyles: ['hold', 'stab'], space: [0.25, 0.12, 3400] },
  };

  /* The seasons lean the harmony and the sounds; they never replace the place. */
  const SEASONS = {
    autumn: { modes: ['dorian', 'mixolydian'], arpWaves: ['pluck'], bpm: -4, energy: 0 },
    winter: { modes: ['lydian', 'aeolian'], arpWaves: ['bell'], bpm: -8, energy: -0.15, reverb: 0.12 },
    spring: { modes: ['ionian', 'lydian'], arpWaves: ['pluck', 'pulse12'], bpm: 2, energy: 0.05 },
    summer: { modes: ['mixolydian', 'ionian'], swings: [0.1, 0.08], bpm: 4, energy: 0.1 },
  };

  /* A festival day sounds like one: a fair has a brass-band bounce, lantern night has bells. */
  const FESTIVALS = {
    'open-day': { modes: ['ionian', 'mixolydian'], bpms: [112, 116, 120], verseGrooves: ['four', 'groove'], chorusGroovesA: ['four', 'march'],
      chorusGroovesB: ['march', 'busy'], energy: 0.9, lift: 0.8, quote: true },
    'science-fair': { modes: ['mixolydian', 'ionian'], bpms: [116, 120, 124], swings: [0.1], verseGrooves: ['shuffle', 'skip'],
      chorusGroovesA: ['shuffle', 'groove'], chorusGroovesB: ['skip', 'busy'], energy: 0.9, lift: 0.7, quote: true },
    conference: { modes: ['dorian', 'ionian'], bpms: [104, 108], verseGrooves: ['four', 'half'], chorusGroovesA: ['four'], chorusGroovesB: ['groove'],
      energy: 0.7 },
    'living-light': { modes: ['lydian'], bpms: [72, 76, 80], leadWaves: ['bell'], arpWaves: ['bell'], verseGrooves: [null, 'light'],
      chorusGroovesA: ['light'], chorusGroovesB: ['light', 'half'], energy: 0.3, reverb: 0.3 },
  };

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rngOf(seed) {
    let s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * A place's own motif: two bars, the same every visit, so the lab always greets
   * you with the lab's tune. Written from the place's name: a rising or falling
   * opening, a held note in the middle, and a phrase that comes home to the tonic.
   */
  const RHYTHMS = [
    [[0, 4], [4, 2], [6, 2], [8, 8]],
    [[0, 6], [6, 2], [8, 4], [12, 4]],
    [[0, 2], [2, 2], [4, 4], [8, 6], [14, 2]],
    [[0, 4], [4, 4], [8, 2], [10, 2], [12, 4]],
    [[0, 3], [3, 3], [6, 2], [8, 8]],
  ];
  function motifOf(id) {
    const rng = rngOf(hash('motif:' + id));
    const bars = [];
    let deg = [0, 2, 4][Math.floor(rng() * 3)];
    for (let b = 0; b < 2; b++) {
      const r = RHYTHMS[Math.floor(rng() * RHYTHMS.length)];
      const bar = r.map(function (n, i) {
        if (i > 0) deg += [-2, -1, 1, 1, 2, 3, -3][Math.floor(rng() * 7)];
        deg = Math.max(-2, Math.min(7, deg));
        return [n[0], n[1], deg];
      });
      bars.push(bar);
    }
    /* Home at the end: the last note lands on the tonic or its octave. */
    const last = bars[1][bars[1].length - 1];
    last[2] = last[2] > 3 ? 7 : 0;
    return bars;
  }

  function placeIdOf(info) {
    if (!info) return null;
    if (info.outdoor || info.room === 'campus') return 'campus';
    return String(info.room || 'main');
  }

  function shiftBpms(list, by) {
    return list.map(function (b) { return Math.max(56, b + by); });
  }

  /* Profile fields copied straight through from a table row onto the composer's profile. */
  const FIELDS = ['modes', 'bpms', 'swings', 'leadWaves', 'arpWaves', 'padWaves', 'harmWaves', 'verseGrooves', 'chorusGroovesA',
    'chorusGroovesB', 'bridgeGrooves', 'introGroove', 'energy', 'arp', 'harm', 'lift', 'quote'];

  function lay(out, row) {
    for (const f of FIELDS) if (row[f] !== undefined) out[f] = Array.isArray(row[f]) ? row[f].slice() : row[f];
    if (row.padStyles) out.padStyles = row.padStyles.slice();
  }

  function moodFor(info) {
    const place = placeIdOf(info);
    if (!place) return null;
    const band = bandOf(info.hour);
    const outdoor = place === 'campus';
    const profile = {};
    let space;
    let rest;
    if (outdoor) {
      const b = BANDS[band];
      lay(profile, b.profile);
      /* The quiet hours sit a little further back. */
      profile.level = { dawn: 0.9, dusk: 0.9, night: 0.8 }[band] || 1;
      space = Object.assign({}, b.space);
      rest = b.rest.slice();
    } else {
      const r = ROOMS[place] || ROOMS.main;
      lay(profile, r);
      if (r.noDrums) {
        profile.verseGrooves = [null]; profile.chorusGroovesA = [null]; profile.chorusGroovesB = [null]; profile.bridgeGrooves = [null];
        profile.introGroove = 0;
      }
      space = { reverb: r.space[0], echo: r.space[1], tone: r.space[2] };
      rest = [8, 24];
      if (band === 'night') {
        profile.bpms = shiftBpms(profile.bpms, -8);
        profile.energy = Math.max(0, profile.energy - 0.2);
        space.tone -= 400;
        rest = [16, 40];
      }
      if (r.quiet) profile.level = r.quiet;
    }
    const season = info.season && SEASONS[info.season];
    if (season) {
      /* The season adds its modes to the place's, so both are heard over a few songs. */
      profile.modes = profile.modes.concat(season.modes);
      if (season.arpWaves) profile.arpWaves = (profile.arpWaves || []).concat(season.arpWaves);
      if (season.swings && profile.swings) profile.swings = profile.swings.concat(season.swings);
      profile.bpms = shiftBpms(profile.bpms, season.bpm);
      profile.energy = Math.max(0, Math.min(1, profile.energy + season.energy));
      if (season.reverb) space.reverb = Math.min(0.8, space.reverb + season.reverb);
    }
    const fest = outdoor && info.festival && FESTIVALS[info.festival];
    if (fest && band !== 'night') {
      lay(profile, fest);
      if (fest.reverb) space.reverb = Math.min(0.8, space.reverb + fest.reverb);
      rest = [6, 14];
    } else if (fest && info.festival === 'living-light') {
      lay(profile, fest);
      space.reverb = Math.min(0.8, space.reverb + fest.reverb);
    }
    /*
     * An outbreak (js/phage.js) puts a wobble through everything, indoors and out: the
     * mode goes to the two darkest ones, the tempo drags, the lead detunes, and the
     * top comes off the sound, as though the whole lab were holding its breath. It is
     * laid on last so nothing else can cheer it up.
     */
    if (info.outbreak) {
      profile.modes = ['aeolian', 'phrygian'];
      profile.bpms = shiftBpms(profile.bpms, -14);
      profile.leadWaves = ['soft', 'detuned'];
      profile.padWaves = ['soft'];
      profile.energy = Math.max(0, profile.energy * 0.55);
      profile.lift = 0;
      profile.harm = Math.max(0, (profile.harm || 0) * 0.6);
      space.tone = Math.min(space.tone, 1900);
      space.reverb = Math.min(0.8, space.reverb + 0.18);
      rest = [rest[0] + 8, rest[1] + 14];
    }
    if (info.raining && outdoor) {
      profile.energy = Math.max(0, profile.energy * 0.5);
      profile.bpms = shiftBpms(profile.bpms, -6);
      space.tone = Math.min(space.tone, 2600);
      rest = [rest[0] + 10, rest[1] + 20];
    }
    profile.motif = motifOf(place);
    const id = [place, outdoor || band === 'night' ? band : 'day', info.season || '-', fest ? info.festival : '-', info.raining && outdoor ? 'rain' : 'dry', info.outbreak ? 'phage' : '-'].join('/');
    return { id: id, place: place, band: band, profile: profile, space: space, rest: rest, motif: profile.motif };
  }

  /*
   * Each character's own few notes, heard when you talk to them, the way a cosy game
   * lets you recognise a neighbour before they speak. One bar of [step, length, scale
   * degree], a sound, and an octave. Written to fit the person:
   */
  const CHARACTERS = {
    priya: { wave: 'pluck', octave: 1, bar: [[0, 1, 4], [1, 1, 5], [2, 1, 4], [3, 1, 2], [4, 1, 4], [5, 1, 5], [6, 4, 7]] }, // three things at once
    ode: { wave: 'soft', octave: 0, bar: [[0, 4, 0], [4, 2, 2], [6, 2, 4], [8, 8, 7]] }, // unhurried, a little grand
    pellet: { wave: 'bell', octave: 1, bar: [[0, 6, 7], [6, 2, 5], [8, 8, 4]] }, // a cat stretching and dozing off
    vance: { wave: 'square', octave: 1, bar: [[0, 2, 4], [2, 1, 3], [3, 1, 2], [4, 2, 3], [6, 10, -1]] }, // a sly turn, ending off home
    morag: { wave: 'pulse25', octave: 0, bar: [[0, 3, 0], [3, 1, 0], [4, 2, 4], [6, 2, 2], [8, 6, 4]] }, // boots on cobbles
    agnes: { wave: 'soft', octave: 1, bar: [[0, 2, 2], [2, 2, 4], [4, 4, 5], [8, 6, 4]] }, // pinned and proper
    iain: { wave: 'pulse25', octave: 0, bar: [[0, 1, 0], [1, 1, 0], [2, 1, 0], [3, 1, 0], [4, 4, 4], [8, 6, 0]] }, // the engine running somewhere
    lorna: { wave: 'bell', octave: 1, bar: [[0, 4, 2], [4, 4, 3], [8, 8, 6]] }, // looks at everything first: a question
    coll: { wave: 'square', octave: 1, bar: [[0, 2, 0], [2, 2, 1], [4, 2, 2], [6, 2, 3], [8, 6, 4]] }, // up the scale, like a lesson
    bex: { wave: 'pulse25', octave: 1, bar: [[0, 3, 0], [3, 3, 0], [6, 2, 5], [8, 2, 4], [10, 6, 0]] }, // off the beat
    sandy: { wave: 'soft', octave: 0, bar: [[0, 3, 4], [3, 1, 5], [4, 4, 4], [8, 3, 2], [11, 1, 1], [12, 4, 0]] }, // swaying with a feed bucket
    eilidh: { wave: 'bell', octave: 1, bar: [[0, 2, 4], [2, 2, 6], [4, 4, 8], [8, 2, 6], [10, 6, 4]] }, // a wave rolling in
    rab: { wave: 'pluck', octave: 0, bar: [[0, 2, 0], [2, 2, 2], [4, 2, 4], [6, 2, 2], [8, 6, 0]] }, // kneading, awake since three
  };

  /* Anybody without a written motif still gets one of their own, from their name. */
  function characterOf(id) {
    const key = String(id || '');
    if (CHARACTERS[key]) return CHARACTERS[key];
    const m = motifOf('who:' + key);
    return { wave: 'pluck', octave: 1, bar: m[1] };
  }

  return { characterOf: characterOf, CHARACTERS: CHARACTERS, bandOf: bandOf, moodFor: moodFor, motifOf: motifOf, placeIdOf: placeIdOf, BANDS: BANDS, ROOMS: ROOMS, SEASONS: SEASONS, FESTIVALS: FESTIVALS };
});
