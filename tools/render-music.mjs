#!/usr/bin/env node
/*
 * Render the game's music offline, through the real js/audio.js player, into WAV
 * files, and print loudness for each. For listening to a mix change before it ships.
 *
 *   node tools/render-music.mjs [out-dir, default a temp folder] [--seconds 40] [--seed 7] [--source js/audio.js]
 *                              [--stems] [--only name]
 *
 * Each scene is rendered with a few sound effects and a cue dropped on top, the way
 * they land in play. With --stems it also renders drums alone and pitched voices
 * alone, and the bass, the melody, and the bed (pad and arpeggio) each alone, for
 * checking the balance between them. Needs Playwright's Chromium (the
 * page's OfflineAudioContext does the synthesis) and ffmpeg for the loudness readout.
 * Nothing here ships with the game.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : fallback;
};
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : path.join(os.tmpdir(), 'splice-music');
const seconds = Number(opt('seconds', 40));
const seed = Number(opt('seed', 7));
const source = readFileSync(opt('source', 'js/audio.js'), 'utf8');
const stems = args.includes('--stems');
const SR = 44100;

/* What plays in each preview: scene, chapter, and the moments laid over it. */
const PLAN = [
  { name: 'title', scene: 'title', chapter: 1, events: [[6, 'play', 'press'], [12, 'play', 'place']] },
  { name: 'map', scene: 'map', chapter: 1, events: [[8, 'play', 'press'], [16, 'cue', 'unlock'], [26, 'play', 'place']] },
  { name: 'level-ch1', scene: 'level', chapter: 1, events: [[6, 'play', 'place'], [7, 'play', 'place'], [9, 'play', 'remove'], [14, 'play', 'error'], [20, 'cue', 'success'], [30, 'cue', 'star']] },
  { name: 'level-ch4', scene: 'level', chapter: 4, events: [[6, 'play', 'place'], [10, 'play', 'press'], [20, 'cue', 'success'], [30, 'cue', 'levelup']] },
  { name: 'study', scene: 'study', chapter: 1, events: [[8, 'play', 'press'], [20, 'play', 'press']] },
  { name: 'battle-ch2', scene: 'battle', chapter: 2, events: [[10, 'cue', 'alarm'], [16, 'play', 'place'], [24, 'play', 'error'], [30, 'cue', 'victory']] },
  /* The walk-around world: a place (js/music-places.js) laid over the map scene. */
  { name: 'lab-morning', scene: 'map', chapter: 1, place: { room: 'main', hour: 10 }, events: [[12, 'play', 'press']] },
  { name: 'campus-morning', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 9, season: 'spring' }, events: [] },
  { name: 'campus-afternoon', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 14, season: 'summer' }, events: [] },
  { name: 'campus-dusk', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 18, season: 'autumn' }, events: [] },
  { name: 'campus-night-winter', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 23, season: 'winter' }, events: [] },
  { name: 'campus-science-fair', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 13, season: 'spring', festival: 'science-fair' }, events: [] },
  { name: 'chapel', scene: 'map', chapter: 1, place: { room: 'chapel', hour: 16 }, events: [] },
  { name: 'library', scene: 'map', chapter: 1, place: { room: 'library', hour: 11 }, events: [] },
  { name: 'greenhouse', scene: 'map', chapter: 1, place: { room: 'greenhouse', hour: 11 }, events: [] },
  { name: 'dining-hall', scene: 'map', chapter: 1, place: { room: 'dininghall', hour: 19 }, events: [] },
  { name: 'voices', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 10 },
    events: [[4, 'voice', 'priya'], [9, 'voice', 'ode'], [14, 'voice', 'pellet'], [19, 'voice', 'vance'], [24, 'voice', 'iain'],
      [29, 'voice', 'eilidh'], [34, 'cue', 'discover'], [39, 'cue', 'secret']] },
  { name: 'campus-open-day', scene: 'map', chapter: 1, place: { room: 'campus', outdoor: true, hour: 11, season: 'autumn', festival: 'open-day' }, events: [] },
  { name: 'cold-room', scene: 'map', chapter: 1, place: { room: 'cold-room', hour: 11 }, events: [] },
];
/* The place rulebook rides along with the player when it exists (older sources ignore it). */
const placesSrc = existsSync('js/music-places.js') ? readFileSync('js/music-places.js', 'utf8') : '';

/* Silence parts of the mix by rewriting levels in the source, for stems. */
function variant(kind) {
  const quiet = source.replace('function play(name) {', 'function play(name) { return;');
  if (kind === 'drums') return quiet.replace(/(bass|pad|arp|lead|harm): \[[0-9.]+,/g, '$1: [0,');
  if (kind === 'pitched') return quiet.replace('gain.connect(musicDuck);', 'gain.connect(musicDuck); vel = 0;');
  if (kind === 'music') return quiet;
  /* bass, melody (lead and harmony), bed (pad and arpeggio): one group alone. */
  const groups = { bass: ['bass'], melody: ['lead', 'harm'], bed: ['pad', 'arp'] };
  if (groups[kind]) {
    return quiet.replace('gain.connect(musicDuck);', 'gain.connect(musicDuck); vel = 0;')
      .replace(/(bass|pad|arp|lead|harm): \[([0-9.]+),/g, (m, v, n) => `${v}: [${groups[kind].includes(v) ? n : 0},`);
  }
  return source;
}

async function renderOne(page, src, plan) {
  return page.evaluate(async ({ src, plan, seconds, seed, SR, placesSrc }) => {
    /* Fresh state each time: a seeded random, storage that says music is on. */
    let s = seed >>> 0;
    Math.random = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const store = { 'splice.music.v1': 'on', 'splice.muted.v1': '0' };
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
    });
    const offline = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
    globalThis.AudioContext = function () { return offline; };
    let pending = null;
    globalThis.setTimeout = (fn) => { pending = fn; return 1; };
    globalThis.clearTimeout = () => { pending = null; };
    delete globalThis.Splice;
    if (placesSrc) (0, eval)(placesSrc);
    (0, eval)(src);
    const audio = globalThis.Splice.audio;
    audio.init();
    audio.setMuted(false);
    if (plan.place && audio.setPlace) audio.setPlace(plan.place);
    audio.setScene(plan.scene, { chapter: plan.chapter });
    audio.startMusic();
    const events = plan.events.slice().sort((a, b) => a[0] - b[0]);
    /* Suspend points must fall on whole render quanta (128 frames) or they clash. */
    const quantum = 128 / SR;
    const step = 28 * quantum;
    const tick = (k) => {
      const t = k * step;
      if (t >= seconds - step) return;
      offline.suspend(t).then(() => {
        /* Book the next stop first: play() resumes a suspended context itself. */
        tick(k + 1);
        while (events.length && events[0][0] <= t) {
          const e = events.shift();
          audio[e[1]](e[2]);
        }
        const fn = pending;
        pending = null;
        if (fn) fn();
        if (offline.state === 'suspended') offline.resume();
      });
    };
    tick(1);
    const buf = await offline.startRendering();
    const data = buf.getChannelData(0);
    /* 16-bit PCM, handed back as base64. */
    const pcm = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) pcm[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
    let bin = '';
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { src, plan, seconds, seed, SR, placesSrc });
}

function wav(pcm) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('about:blank');
const kinds = stems ? ['full', 'music', 'drums', 'pitched', 'bass', 'melody', 'bed'] : ['full'];
const only = opt('only', null);
for (const plan of PLAN.filter((p) => !only || p.name === only)) {
  for (const kind of kinds) {
    const b64 = await renderOne(page, variant(kind), plan);
    const file = path.join(outDir, `${plan.name}${kind === 'full' ? '' : '-' + kind}.wav`);
    writeFileSync(file, wav(Buffer.from(b64, 'base64')));
    const res = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i "${file}" -af ebur128=peak=sample -f null - 2>&1 | sed -n '/Summary/,$p' | grep -E " I:| LRA:| Peak:" | tr -s ' ' | tr '\\n' ' '`], { encoding: 'utf8' });
    console.log(file.padEnd(40), res.trim());
  }
}
await browser.close();
