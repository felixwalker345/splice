/*
 * A browser check for the swimming dish (rule 17). Seeds a save well into chapter four,
 * saves the worked answers as cassettes, opens the dish from the lab bench and watches
 * each one run to the end.
 *
 *   node tools/check-swim.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'swim-shots');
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
    const cassettes = globalThis.Splice.swim.ARENAS.map((a) => ({ name: a.title, ids: a.answer }));
    localStorage.setItem('splice.cassettes.v1', JSON.stringify({ cassettes }));
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('open the swimming dish');
  await page.evaluate(() => globalThis.Splice.actions.run('swim-open'));
  await page.waitForSelector('#swim-dialog[open]');
  await page.waitForTimeout(400);
  const dishes = await page.evaluate(() => document.querySelectorAll('.swim-row').length);
  console.log('  dishes open: ' + dishes);
  if (dishes < 6) throw new Error('expected six dishes, saw ' + dishes);
  await shot('1-dishes');

  step('watch the sugar dish for a few seconds');
  await page.evaluate(() => {
    const pick = document.querySelector('.swim-strain');
    pick.value = 'Find the sugar';
    pick.dispatchEvent(new Event('change'));
  });
  await page.click('.swim-bar .btn');
  await page.waitForTimeout(2500);
  await shot('2-swimming');

  step('run every dish out, each with its own answer');
  const got = await page.evaluate(async () => {
    const S = globalThis.Splice;
    const out = [];
    for (const arena of S.swim.ARENAS) {
      const pick = document.querySelector('.swim-strain');
      pick.value = arena.title;
      pick.dispatchEvent(new Event('change'));
      const row = [...document.querySelectorAll('.swim-row')]
        .find((r) => r.textContent.includes(arena.title));
      row.querySelector('button').click();
      let results = null;
      for (let i = 0; i < arena.trials.length; i++) results = S.swimView.settle();
      out.push({
        id: arena.id,
        passed: results.every((r) => r && r.passed),
        says: results.map((r) => r && r.says).join('; '),
      });
    }
    return out;
  });
  for (const item of got) console.log('  ' + (item.passed ? 'PASS ' : 'FAIL ') + item.id + ': ' + item.says);
  await page.waitForTimeout(300);
  await shot('3-cleared');

  const lost = got.filter((g) => !g.passed);
  if (lost.length) throw new Error('these dishes were not won by their own answer: ' + lost.map((l) => l.id).join(', '));

  const cleared = await page.evaluate(() => Object.keys(globalThis.Splice.swimView.recordOf().cleared).length);
  console.log('  cleared and remembered: ' + cleared);
  if (cleared < 6) throw new Error('expected six cleared, saw ' + cleared);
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
