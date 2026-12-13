/*
 * A browser check for the bench-off (rule 17). Seeds a save, opens the card table,
 * enters the per-block event, builds a three-block entry and posts a score.
 *
 *   node tools/check-contest.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'bench-off-shots');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  try {
    const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch (e) {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
await mkdir(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('page: ' + e.message));
page.on('requestfailed', (r) => errors.push('request: ' + r.url()));

async function shot(name) { await page.screenshot({ path: join(OUT, name + '.png') }); }
function step(name) { console.log('- ' + name); }

let failed = null;
try {
  step('seed a save twelve levels in');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 13; id++) {
      stars[id] = 3;
      for (const o of L.lessonById(id).objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 14, xp: 2200, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('open the card table');
  await page.evaluate(() => globalThis.Splice.actions.run('contest-open'));
  await page.waitForSelector('#bench-off-dialog[open]');
  await page.waitForTimeout(400);
  await shot('1-ladders');

  const events = await page.evaluate(() => document.querySelectorAll('.bench-off-card').length);
  console.log('  events open: ' + events);
  if (events < 4) throw new Error('expected four events, saw ' + events);

  step('enter the brightest per block');
  await page.evaluate(() => {
    const card = [...document.querySelectorAll('.bench-off-card')]
      .find((c) => c.querySelector('h4').textContent.includes('per block'));
    card.querySelector('button').click();
  });
  await page.waitForSelector('#run', { state: 'visible' });
  await page.waitForTimeout(500);
  await shot('2-entered');

  step('build a three block entry and post a score');
  await page.evaluate(() => {
    for (const id of ['J23119', 'B0034', 'sfGFP']) {
      let tile = document.querySelector('[data-part="' + id + '"]');
      if (!tile) {
        for (const tab of document.querySelectorAll('.drawer-tabs button, [role="tab"]')) {
          tab.click();
          tile = document.querySelector('[data-part="' + id + '"]');
          if (tile) break;
        }
      }
      if (!tile) throw new Error('no tile for ' + id);
      tile.click();
    }
  });
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => document.querySelector('.messages').textContent);
  await page.click('#run');
  await page.waitForFunction((was) => document.querySelector('.messages').textContent !== was, before, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await shot('3-posted');

  step('back to the table to see where it put us');
  await page.evaluate(() => globalThis.Splice.contestUI.open());
  await page.waitForTimeout(400);
  await shot('4-table');

  const state = await page.evaluate(() => ({
    objectives: [...document.querySelectorAll('#objectives li')].map((li) => li.textContent.trim()),
    best: globalThis.Splice.contestUI.recordOf().best,
    top: [...document.querySelectorAll('.bench-off-table .is-you')].map((tr) => tr.textContent.trim()),
    messages: (document.querySelector('.messages') || {}).textContent.trim(),
  }));
  console.log(JSON.stringify(state, null, 1));
  if (!state.best['per-block']) throw new Error('no score was posted');
  if (!state.top.length) throw new Error('your row is not on the table');
} catch (e) {
  failed = e;
  await shot('fail').catch(() => {});
}

await browser.close();
server.close();

if (failed) console.error('FAILED: ' + failed.message);
for (const e of errors) console.error(e);
if (failed || errors.length) process.exit(1);
console.log('Bench-off check passed. Screenshots in ' + OUT);
