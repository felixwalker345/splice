/*
 * A browser check for chapter nine (rule 17). Seeds a save at the chapter, builds the
 * answer to each level on the bench, runs it, and screenshots the budget panel: the
 * cell cut three ways, and the flask over the shift.
 *
 *   node tools/check-budget.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'budget-shots');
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
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
await mkdir(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('page: ' + e.message));

const S = 'B0015';
const CASES = [
  { id: 45, name: '1-three-at-once-naive', build: ['J23119', 'B0034', 'GFP', S, 'J23119', 'B0034', 'RFP', S, 'J23119', 'B0034', 'BFP', S], dials: {} },
  { id: 45, name: '2-three-at-once-tuned', build: ['J23106', 'B0034', 'GFP', S, 'J23106', 'B0034', 'RFP', S, 'J23106', 'B0034', 'BFP', S], dials: {} },
  { id: 46, name: '3-thin-soup', build: ['J23119', 'B0034', 'GFP', S], dials: { food: 0.1 } },
  { id: 46, name: '4-thin-soup-too-heavy', build: ['J23119', 'B0034', 'GFP', S, 'J23119', 'B0034', 'GFP', S], dials: { food: 0.1 } },
  { id: 47, name: '5-after-the-food', build: ['pStarve', 'B0034', 'GFP', S], dials: {} },
];

/* Close whatever the level opened on arrival: a briefing, a scene, the lab book. */
async function dismiss() {
  for (let i = 0; i < 4; i++) {
    const done = await page.evaluate(() => {
      let shut = 0;
      for (const d of document.querySelectorAll('dialog[open]')) { d.close(); shut += 1; }
      const scene = document.getElementById('arc-scene');
      if (scene && !scene.hidden) { scene.hidden = true; shut += 1; }
      const veil = document.querySelector('.notice-veil');
      if (veil) { veil.remove(); shut += 1; }
      return shut === 0;
    });
    if (done) return;
    await page.waitForTimeout(200);
  }
}

let failed = null;
try {
  for (const c of CASES) {
    console.log('- level ' + c.id + ': ' + c.name);
    await page.goto(url);
    await page.evaluate((lessonId) => {
      const stars = {}, objectives = {};
      const L = globalThis.Splice.lessons;
      for (const lesson of L.LESSONS) {
        if (lesson.id >= 45 && lesson.id < 100) continue;
        stars[lesson.id] = 3;
        for (const o of lesson.objectives || []) objectives[lesson.id + ':' + o.id] = true;
      }
      localStorage.setItem('splice.progress.v1', JSON.stringify({
        version: 4, lessonId: lessonId, xp: 9000, stars, objectives,
      }));
      localStorage.setItem('splice.tutorial.v1', 'done');
    }, c.id);
    await page.reload();
    await page.waitForSelector('#title-start', { state: 'visible' });
    await page.click('#title-start');
    if (await page.$('.creator-go')) await page.click('.creator-go');
    await page.waitForSelector('#world:not([hidden])', { timeout: 15000 });
    await page.waitForTimeout(700);
    /* Straight to the bench, which is where the level the save names is waiting. */
    await dismiss();
    await page.evaluate(() => {
      globalThis.Splice.actions.run('to-bench');
      /* Step out of the room, as walking to the bench does. */
      if (globalThis.Splice.worldView && globalThis.Splice.worldView.leave) globalThis.Splice.worldView.leave();
    });
    await page.waitForSelector('#run', { state: 'visible', timeout: 15000 });
    /* The walk-in keeps the room on screen for a moment; let it finish, then clear
       whatever the brief opened on top of the bench. */
    await page.waitForFunction(() => document.getElementById('world').hidden, null, { timeout: 8000 })
      .catch(() => {});
    await page.waitForTimeout(600);
    await dismiss();

    await page.evaluate((c) => {
      globalThis.Splice.app.setBuild(c.build);
      for (const key of Object.keys(c.dials)) {
        const dial = document.getElementById('condition-' + key);
        if (!dial) throw new Error('no dial for ' + key);
        dial.value = String(c.dials[key]);
        dial.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, c);
    await page.waitForTimeout(250);
    await dismiss();
    await page.evaluate(() => document.getElementById('run').click());
    await page.waitForFunction(
      () => { const r = globalThis.Splice.app.bench().result; return !!(r && r.budget); },
      null, { timeout: 30000 }
    ).catch(async () => {
      const seen = await page.evaluate(() => ({
        construct: globalThis.Splice.app.bench().construct,
        errors: (globalThis.Splice.app.bench().validation || {}).errors,
        running: globalThis.Splice.app.isRunning(),
        messages: (document.querySelector('.messages') || {}).textContent,
      }));
      throw new Error('no run: ' + JSON.stringify(seen).slice(0, 400));
    });
    /* Shoot it the moment the panel is drawn: a passed level walks you back to the lab. */
    await page.waitForSelector('#budget:not([hidden])', { timeout: 10000 });
    await page.locator('#budget').screenshot({ path: join(OUT, c.name + '-panel.png') });
    await page.screenshot({ path: join(OUT, c.name + '.png') });
    const got = await page.evaluate(() => {
      const r = globalThis.Splice.app.bench().result;
      return {
        load: Math.round(r.load * 100) / 100,
        doubling: Math.round(r.budget.doubling),
        taken: Math.round(r.budget.taken * 100),
        gfp: Math.round(r.final.GFP || 0),
        food: globalThis.Splice.app.bench().environment.food,
        hidden: (document.getElementById('budget') || {}).hidden,
        says: (document.querySelector('.cost-says') || {}).textContent,
        screen: globalThis.Splice.app.onBench(),
        worldHidden: document.getElementById('world').hidden,
        budgetBox: JSON.stringify(document.getElementById('budget').getBoundingClientRect()),
      };
    });
    console.log('  ' + JSON.stringify(got));
    if (got.hidden !== false) throw new Error('the budget panel did not show on level ' + c.id);
  }
} catch (e) {
  failed = e;
}

await browser.close();
server.close();
if (errors.length) console.log('errors:\n  ' + errors.join('\n  '));
if (failed) { console.error('FAILED: ' + failed.message); process.exit(1); }
if (errors.length) process.exit(1);
console.log('ok');
