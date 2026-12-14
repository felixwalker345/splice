/*
 * A browser check for the mother machine (rule 17). Seeds a save well into chapter
 * four, saves the worked answers as cassettes, opens the machine from the lab bench,
 * watches a trench fill, and then runs every job out with its own answer.
 *
 *   node tools/check-trench.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'trench-shots');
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
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('page: ' + e.message));
page.on('requestfailed', (r) => errors.push('request: ' + r.url()));

async function shot(name) { await page.screenshot({ path: join(OUT, name + '.png') }); }
function step(name) { console.log('- ' + name); }

let failed = null;
try {
  step('seed a save thirty levels in, with the worked answers on cassettes');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 30; id++) {
      const lesson = L.lessonById(id);
      if (!lesson) continue;
      stars[id] = 3;
      for (const o of lesson.objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 31, xp: 9000, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
    const cassettes = globalThis.Splice.trench.JOBS.map((j) => ({ name: j.title, ids: j.answer }));
    localStorage.setItem('splice.cassettes.v1', JSON.stringify({ cassettes }));
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('open the mother machine');
  await page.evaluate(() => globalThis.Splice.actions.run('trench-open'));
  await page.waitForSelector('#trench-dialog[open]');
  await page.waitForTimeout(400);
  const open = await page.evaluate(() => document.querySelectorAll('.trench-row').length);
  console.log('  jobs open: ' + open);
  if (open < 4) throw new Error('expected four jobs, saw ' + open);
  await shot('1-jobs');

  step('watch the latch job fill the channels');
  await page.evaluate(() => {
    const row = [...document.querySelectorAll('.trench-row')]
      .find((r) => r.textContent.includes('Both minds at once'));
    row.querySelector('button').click();
    const pick = document.querySelector('.trench-strain');
    pick.value = 'Both minds at once';
    pick.dispatchEvent(new Event('change'));
  });
  await page.click('.trench-bar .btn');
  await page.waitForTimeout(2200);
  await shot('2-watching');
  await page.evaluate(() => { globalThis.Splice.trenchView.settle(); });
  await page.waitForTimeout(400);
  await shot('3-split-and-tree');

  step('run every job out, each with its own answer');
  const got = await page.evaluate(async () => {
    const S = globalThis.Splice;
    const out = [];
    for (const job of S.trench.JOBS) {
      const row = [...document.querySelectorAll('.trench-row')]
        .find((r) => r.textContent.includes(job.title));
      row.querySelector('button').click();
      const pick = document.querySelector('.trench-strain');
      pick.value = job.title;
      pick.dispatchEvent(new Event('change'));
      const result = S.trenchView.settle();
      out.push({ id: job.id, passed: !!(result && result.passed), says: (result && result.lines || []).join('; ') });
    }
    return out;
  });
  for (const item of got) console.log('  ' + (item.passed ? 'PASS ' : 'FAIL ') + item.id + ': ' + item.says);
  await page.waitForTimeout(300);
  await shot('4-cleared');

  const lost = got.filter((g) => !g.passed);
  if (lost.length) throw new Error('these jobs were not done by their own answer: ' + lost.map((l) => l.id).join(', '));

  const cleared = await page.evaluate(() => Object.keys(globalThis.Splice.trenchView.recordOf().cleared).length);
  console.log('  cleared and remembered: ' + cleared);
  if (cleared < 4) throw new Error('expected four cleared, saw ' + cleared);
} catch (e) {
  failed = e;
  await shot('x-failed');
}

await browser.close();
server.close();

if (errors.length) {
  console.error('\nerrors:\n' + errors.join('\n'));
  process.exit(1);
}
if (failed) {
  console.error('\n' + failed.message);
  process.exit(1);
}
console.log('\nthe dish behaves. shots in ' + OUT);
