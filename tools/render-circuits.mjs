#!/usr/bin/env node
/*
 * Render a few circuits as the tunes the Listen button plays (js/sonify.js through
 * js/audio.js's playScore), to mp3, so the mapping can be heard without the game.
 *
 *   node tools/render-circuits.mjs [outDir]
 *
 * Needs Playwright's Chromium (its OfflineAudioContext does the synthesis) and ffmpeg.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import os from 'node:os';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const engine = require('../js/engine.js');
const sonify = require('../js/sonify.js');
const lessons = require('../js/lessons.js');

const outDir = process.argv[2] || path.join(os.tmpdir(), 'splice-circuits');
mkdirSync(outDir, { recursive: true });
const SR = 44100;
const n = 241;
const ramp = (f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

const CIRCUITS = {
  'glow': engine.simulate(['J23119', 'B0034', 'GFP', 'B0015'], {}),
  'two-colours': engine.simulate(['J23119', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'RFP', 'B0015'], {}),
  'repressilator': engine.simulate([
    'pLac', 'B0034', 'TetR', 'AAV', 'B0015', 'pTet', 'B0034', 'cI', 'AAV', 'B0015',
    'pLam', 'B0034', 'LacI', 'AAV', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'], {}),
  'latch-washed': engine.simulate([
    'pTet', 'B0032', 'cI', 'AAV', 'B0034', 'RFP', 'B0015',
    'pLam', 'B0034', 'TetR', 'LVA', 'B0034', 'GFP', 'B0015'], { chemicals: { aTc: 0.5 }, events: lessons.lessonById(13).events }),
  /* Shapes the levels reach in other ways, written by hand. */
  'toggle-flip': { species: ['GFP', 'RFP'], squeeze: 1, series: {
    GFP: ramp((x) => (x < 0.5 ? 900 * Math.min(1, x * 5) : 900 * Math.exp(-(x - 0.5) * 12))),
    RFP: ramp((x) => (x < 0.5 ? 10 : 900 * Math.min(1, (x - 0.5) * 5))) } },
  'noisy-strained': { species: ['GFP'], squeeze: 0.6, series: { GFP: ramp((x) => 600 * Math.min(1, x * 3)) },
    spread: { cells: [150, 900, 300, 750, 450, 600].map((v) => ({ final: { GFP: v } })) } },
};

const src = ['js/parts.js', 'js/audio.js'].map((f) => readFileSync(f, 'utf8')).join('\n;\n');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto('about:blank');
for (const [name, run] of Object.entries(CIRCUITS)) {
  const score = sonify.score(run, { seconds: 9 });
  const b64 = await page.evaluate(async ({ src, score, SR }) => {
    const store = { 'splice.muted.v1': '0' };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true,
      value: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } } });
    const offline = new OfflineAudioContext(1, Math.ceil(SR * (score.seconds + 1)), SR);
    globalThis.AudioContext = function () { return offline; };
    delete globalThis.Splice;
    (0, eval)(src);
    globalThis.Splice.audio.init();
    globalThis.Splice.audio.setMuted(false);
    globalThis.Splice.audio.playScore(score);
    const data = (await offline.startRendering()).getChannelData(0);
    const pcm = new Int16Array(data.length);
    for (let i = 0; i < data.length; i++) pcm[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
    let bin = '';
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }, { src, score, SR });
  const raw = path.join(outDir, name + '.raw');
  writeFileSync(raw, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', raw, '-b:a', '160k', path.join(outDir, name + '.mp3')]);
  console.log(name.padEnd(16), sonify.describe(score));
}
await browser.close();
