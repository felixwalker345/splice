/*
 * A browser check for the puzzle board (rule 17). Seeds a save, opens the board in the
 * common room, makes a puzzle, proves it, copies its code and plays it back as a friend's.
 *
 *   node tools/check-workshop.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'workshop-shots');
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
  step('seed a save eleven levels in');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 11; id++) {
      stars[id] = 3;
      for (const o of L.lessonById(id).objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 12, xp: 1800, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('open the puzzle board');
  await page.evaluate(() => globalThis.Splice.actions.run('workshop-open'));
  await page.waitForSelector('#workshop-dialog[open]');
  await page.waitForTimeout(400);
  await shot('1-board');

  const daily = await page.evaluate(() => document.querySelector('.workshop-card.is-daily').textContent.trim());
  console.log('  today: ' + daily.replace(/\s+/g, ' '));

  step('make a puzzle: two colours at once');
  await page.evaluate(() => {
    const make = [...document.querySelectorAll('.workshop-templates .btn')].find((b) => b.textContent === 'Two colours');
    make.click();
  });
  await page.waitForSelector('.workshop-editor');
  await page.waitForTimeout(300);
  await shot('2-maker');

  const snags = await page.evaluate(() => [...document.querySelectorAll('.workshop-snag')].map((p) => p.textContent));
  console.log('  snags: ' + JSON.stringify(snags));

  step('name it and test it');
  await page.evaluate(() => {
    const field = document.querySelector('.workshop-editor input');
    field.value = 'Traffic lights';
    field.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    const test = [...document.querySelectorAll('.workshop-editor .btn')].find((b) => b.textContent === 'Test it');
    if (test.disabled) throw new Error('Test it is blocked: ' + [...document.querySelectorAll('.workshop-snag')].map((p) => p.textContent).join('; '));
    test.click();
  });
  await page.waitForSelector('#run', { state: 'visible' });
  await page.waitForTimeout(500);
  await shot('3-testing');

  step('build an answer and run it');
  await page.evaluate(() => {
    for (const id of ['J23119', 'B0034', 'GFP', 'B0015', 'J23119', 'B0034', 'RFP', 'B0015']) {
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
  const was = await page.evaluate(() => document.querySelector('.messages').textContent);
  await page.click('#run');
  await page.waitForFunction((old) => document.querySelector('.messages').textContent !== old, was, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await shot('4-proven');

  const proven = await page.evaluate(() => ({
    mine: globalThis.Splice.workshopUI.recordOf().mine,
    messages: document.querySelector('.messages').textContent.trim(),
  }));
  console.log(JSON.stringify(proven, null, 1));
  const made = proven.mine[0];
  if (!made || !made.best) throw new Error('the puzzle was not proven');

  step('share it, then take it as a friend would');
  const code = await page.evaluate(() => globalThis.Splice.workshop.encode(globalThis.Splice.workshopUI.recordOf().mine[0]));
  console.log('  code: ' + code);
  await page.evaluate(() => globalThis.Splice.actions.run('workshop-open'));
  await page.waitForSelector('#workshop-dialog[open]');
  await page.waitForTimeout(300);
  await shot('5-yours');

  const own = await page.evaluate((c) => globalThis.Splice.workshopUI.addCode(c), code);
  if (own !== true) throw new Error('the code was refused');
  const mineBack = await page.evaluate(() => globalThis.Splice.workshopUI.recordOf().got.length);
  if (mineBack !== 0) throw new Error('your own puzzle was filed as a friend\'s');

  /* Now one from somebody else: the same puzzle, under their name. */
  const theirs = await page.evaluate(() => {
    const W = globalThis.Splice.workshop;
    const p = W.sanitise({
      title: 'Mirren\'s band', template: 'band', params: { colour: 'green', lo: 200, hi: 400 },
      parts: ['J23110', 'J23119', 'B0034', 'B0031', 'GFP', 'B0015'], best: 4, author: 'Mirren',
    });
    return W.encode(p);
  });
  const added = await page.evaluate((c) => globalThis.Splice.workshopUI.addCode(c), theirs);
  if (added !== true) throw new Error("a friend's code was refused");
  await page.evaluate(() => globalThis.Splice.workshopUI.render());
  await page.waitForTimeout(300);
  await shot('6-from-friends');

  step("play a friend's puzzle and beat their best");
  await page.evaluate(() => {
    const card = [...document.querySelectorAll('.workshop-card')].find((c) => c.textContent.includes('Mirren'));
    card.querySelector('.btn').click();
  });
  await page.waitForSelector('#run', { state: 'visible' });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    for (const id of ['J23110', 'B0034', 'GFP', 'B0015']) {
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
  const before = await page.evaluate(() => document.querySelector('.messages').textContent);
  await page.click('#run');
  await page.waitForFunction((old) => document.querySelector('.messages').textContent !== old, before, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await shot('7-beaten');

  const end = await page.evaluate(() => ({
    best: globalThis.Splice.workshopUI.recordOf().best,
    messages: document.querySelector('.messages').textContent.trim(),
  }));
  console.log(JSON.stringify(end, null, 1));
  if (!Object.keys(end.best).length) throw new Error("the friend's puzzle was not scored");
} catch (e) {
  failed = e;
  await shot('fail').catch(() => {});
}

await browser.close();
server.close();

if (failed) console.error('FAILED: ' + failed.message);
for (const e of errors) console.error(e);
if (failed || errors.length) process.exit(1);
console.log('Puzzle board check passed. Screenshots in ' + OUT);
