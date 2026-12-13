/*
 * A browser check for the case files (rule 17). Seeds a save part way through the game,
 * opens the library's catalogue, takes the switch case, builds an answer and runs it in
 * both dishes. Screenshots to the folder given, errors to stderr.
 *
 *   node tools/check-cases.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'case-shots');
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
  step('seed a save eight levels in');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 8; id++) {
      stars[id] = 3;
      const lesson = L.lessonById(id);
      for (const o of lesson.objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({
      version: 4, lessonId: 9, xp: 1200, stars, objectives,
    }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('open the case files');
  await page.evaluate(() => globalThis.Splice.actions.run('cases-open'));
  await page.waitForSelector('#case-dialog[open]');
  await page.waitForTimeout(300);
  await shot('1-case-files');

  const open = await page.evaluate(() => document.querySelectorAll('#case-body .case-card').length);
  if (open < 3) throw new Error('expected three cases open at eight levels, saw ' + open);

  step('take the switch case');
  await page.evaluate(() => {
    const R = globalThis.Splice.reverse;
    void R;
    const card = [...document.querySelectorAll('#case-body .case-card')]
      .find((c) => c.querySelector('h4').textContent.includes('switch'));
    card.querySelector('button').click();
  });
  await page.waitForSelector('#run', { state: 'visible' });
  await page.waitForTimeout(400);
  await shot('2-case-taken');

  step('build an answer and read both dishes');
  await page.evaluate(async () => {
    /* The drawer keeps a tab per role, so find the tab the part is filed under. */
    for (const id of ['pLac', 'B0034', 'GFP', 'B0015']) {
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
  await shot('3-built');
  await page.click('#run');
  await page.waitForFunction(() => (document.querySelector('.messages') || {}).textContent.includes('AU'), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  await shot('4-dry-run');

  /* The Set up button pours what the next dish asks for: use it as a player would. */
  const pressed = await page.evaluate(() => {
    const row = [...document.querySelectorAll('#objectives li')]
      .find((li) => li.textContent.includes('IPTG in the dish'));
    const btn = row && row.querySelector('.obj-setup');
    if (btn) { btn.click(); return 'set up'; }
    const chem = document.querySelector('#chemicals .chem[data-chem="IPTG"]');
    if (!chem) return 'nothing';
    chem.click();
    return 'rack';
  });
  console.log('  poured by: ' + pressed);
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => document.querySelector('.messages').textContent);
  await page.click('#run');
  await page.waitForFunction((was) => document.querySelector('.messages').textContent !== was, before, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await shot('5-solved');

  const debug = await page.evaluate(() => {
    const app = globalThis.Splice.app;
    const R = globalThis.Splice.reverse;
    const level = app.level();
    const b = app.bench();
    const ctx = { construct: b.construct, runs: [], result: b.result, validation: b.validation };
    /* The game's own context is private; rebuild one from the live run to compare. */
    return {
      rows: level.objectives.map((o) => ({ id: o.id, liveOnly: o.check(ctx), text: o.text })),
      chem: b.chemicals,
      lights: b.result ? R.lightsOf(b.result) : null,
      marks: [...document.querySelectorAll('#objectives li')].map((li) => li.className + '|' + li.querySelector('.obj-mark').textContent),
    };
  });
  console.log('debug ' + JSON.stringify(debug, null, 1).slice(0, 1200));

  const state = await page.evaluate(() => ({
    objectives: [...document.querySelectorAll('#objectives li')].map((li) => li.textContent.trim()),
    record: globalThis.Splice.reverseUI.recordOf().cases,
    messages: (document.querySelector('.messages') || {}).textContent.trim(),
  }));
  console.log(JSON.stringify(state, null, 1));
  if (!state.record.switch || !state.record.switch.solved) throw new Error('the case was not recorded as solved');
} catch (e) {
  failed = e;
  await shot('fail').catch(() => {});
}

await browser.close();
server.close();

if (failed) console.error('FAILED: ' + failed.message);
for (const e of errors) console.error(e);
if (failed || errors.length) process.exit(1);
console.log('Case files check passed. Screenshots in ' + OUT);
