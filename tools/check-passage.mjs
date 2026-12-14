/*
 * A browser check for the shaker (rule 17). Seeds a save, builds a construct with a part
 * repeated in it, carries it forward thirty days and watches the circuit stop working.
 *
 *   node tools/check-passage.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'passage-shots');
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

/* A briefing box drifts over the bench after a level is entered; move it out of the shot. */
async function clearVeil() {
  for (let i = 0; i < 3; i++) {
    const gone = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.notice-veil button')].filter((n) => n.getClientRects().length);
      if (!b.length) return true;
      (b.find((n) => /bench/i.test(n.textContent)) || b[b.length - 1]).click();
      return false;
    });
    if (gone) return;
    await page.waitForTimeout(300);
  }
}

/* The construct the lab would build first, and the one it would build second. */
const GREEDY = ['pTet', 'B0034', 'GFP', 'B0015', 'pTet', 'B0034', 'RFP', 'B0015'];

let failed = null;
try {
  step('seed a save with a lab, a day and some stars');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 11; id++) {
      stars[id] = 3;
      for (const o of L.lessonById(id).objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 12, xp: 2600, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('walk to the bench');
  await page.evaluate(() => globalThis.Splice.worldView.leave());
  await page.evaluate(() => globalThis.Splice.actions.run('to-bench'));
  await page.waitForTimeout(500);
  for (let i = 0; i < 6; i++) {
    const atBench = await page.evaluate(() => {
      const world = document.getElementById('world');
      if (world && world.hidden) return true;
      const veil = [...document.querySelectorAll('.notice-veil button')].filter((b) => b.getClientRects().length);
      const go = veil.find((b) => /bench/i.test(b.textContent)) || veil[veil.length - 1];
      if (go) go.click();
      return false;
    });
    if (atBench) break;
    await page.waitForTimeout(350);
  }
  await page.waitForSelector('#run', { state: 'visible' });

  step('build two units out of the same three parts');
  await page.evaluate((ids) => globalThis.Splice.app.setBuild(ids), GREEDY);
  await page.waitForTimeout(300);

  step('open the shaker');
  await page.evaluate(() => globalThis.Splice.actions.run('passage-open'));
  await page.waitForSelector('#passage-dialog[open]');
  await page.waitForTimeout(400);
  const verdict = await page.evaluate(() => document.querySelector('.passage-fresh').textContent.replace(/\s+/g, ' ').trim());
  console.log('  ' + verdict);
  await shot('1-on-the-bench');

  step('put it on the shaker and carry it forward a fortnight');
  await page.evaluate(() => globalThis.Splice.shaker.put());
  await page.waitForTimeout(200);
  for (let week = 0; week < 2; week++) {
    await page.evaluate(() => globalThis.Splice.shaker.push(0));
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(300);
  const report = await page.evaluate(() => globalThis.Splice.shaker.report());
  console.log('  ' + JSON.stringify(report));
  await shot('2-a-fortnight-on');

  step('screen twelve colonies off the plate');
  await page.evaluate(() => globalThis.Splice.shaker.screen(0));
  await page.waitForSelector('.passage-plate');
  await page.waitForTimeout(300);
  await shot('3-twelve-colonies');
  const colonies = await page.evaluate(() => [...document.querySelectorAll('.passage-colony')].map((b) => b.className.includes('is-fine') ? 'o' : '.').join(''));
  console.log('  colonies: ' + colonies);
  await page.evaluate(() => globalThis.Splice.shaker.leave());

  step('leave it another fortnight');
  for (let week = 0; week < 2; week++) {
    await page.evaluate(() => globalThis.Splice.shaker.push(0));
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(300);
  await shot('4-a-month-on');
  const month = await page.evaluate(() => globalThis.Splice.shaker.report());
  console.log('  ' + JSON.stringify(month));

  step('take the aged strain to the bench and run it');
  await page.evaluate(() => globalThis.Splice.shaker.bench(0));
  await page.evaluate(() => document.querySelector('#passage-dialog [data-close]').click());
  await page.evaluate(() => {
    globalThis.__ran = 0;
    globalThis.Splice.app.on('run', function () { globalThis.__ran += 1; return null; });
  });
  await page.waitForSelector('#run', { state: 'visible' });
  await page.evaluate(() => document.getElementById('run').click());
  await page.waitForFunction(() => globalThis.__ran > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await clearVeil();
  await shot('5-run-aged');
  const aged = await page.evaluate(() => ({
    messages: document.querySelector('.messages').textContent.replace(/\s+/g, ' ').trim().slice(0, 400),
    red: (globalThis.Splice.app.bench().result.final || {}).RFP,
  }));
  console.log('  aged RFP: ' + aged.red);
  console.log('  ' + aged.messages);

  step('and the same construct fresh, for comparison');
  await page.evaluate(() => globalThis.Splice.shaker.bench(-1));
  await page.evaluate(() => { globalThis.__ran = 0; });
  await page.evaluate(() => document.getElementById('run').click());
  await page.waitForFunction(() => globalThis.__ran > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  await clearVeil();
  await shot('6-run-fresh');
  const fresh = await page.evaluate(() => (globalThis.Splice.app.bench().result.final || {}).RFP);
  console.log('  fresh RFP: ' + fresh);

  if (!(month[0].working < 0.2)) throw new Error('the flask survived a month it should not have');
  if (!(fresh > 10)) throw new Error('it did not work on day one either: ' + fresh);
  if (!(aged.red < fresh / 5)) throw new Error('the aged strain still works: ' + aged.red + ' of ' + fresh);
  step('breed a better part');
  await page.evaluate(() => globalThis.Splice.actions.run('passage-open'));
  await page.waitForSelector('#passage-dialog[open]', { state: 'visible' });
  const canBreed = await page.evaluate(() => globalThis.Splice.shaker.breedable());
  console.log('  breedable: ' + JSON.stringify(canBreed));
  await page.evaluate((id) => globalThis.Splice.shaker.breed(id), canBreed[0]);
  await page.waitForTimeout(400);
  await shot('7-bred');
  const bred = await page.evaluate(() => ({
    said: (document.querySelector('.passage-message') || {}).textContent || '',
    own: (globalThis.Splice.parts.ownParts() || []).map((p) => p.id + ' ' + (p.gain || 1).toFixed(2)),
  }));
  console.log('  ' + bred.said);
  console.log('  own parts: ' + JSON.stringify(bred.own));

  step('level 48: built to last');
  const level = await page.evaluate(() => {
    const L = globalThis.Splice.lessons.lessonById(48);
    const lin = globalThis.Splice.lineage;
    const held = (ids) => lin.holdsFor(ids, { antibiotic: false }, 30);
    const answer = ['J23111', 'B0032', 'GFP', 'B0015', 'J23116', 'B0034', 'RFP', 'B0010'];
    return { title: L.title, goal: L.goal, seedHeld: held(L.seed), answerHeld: held(answer) };
  });
  console.log('  ' + JSON.stringify(level));
  if (!(level.seedHeld < 0.1)) throw new Error('the level seed survives: ' + level.seedHeld);
  if (!(level.answerHeld >= 0.5)) throw new Error('the level cannot be passed: ' + level.answerHeld);
  if (!bred.own.length) throw new Error('nothing was bred');

} catch (e) {
  failed = e;
  await shot('fail').catch(() => {});
}

await browser.close();
server.close();

if (failed) console.error('FAILED: ' + failed.message);
for (const e of errors) console.error(e);
if (failed || errors.length) process.exit(1);
console.log('Shaker check passed. Screenshots in ' + OUT);
