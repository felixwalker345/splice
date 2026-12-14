/*
 * Splice: do the benches that hang off the hook seam still open?
 *
 *   node tools/benches.mjs
 *
 * The play-through (tools/integration.mjs) walks the rooms and plays a level; it does
 * not touch the panels that other features hang off Splice.app. This opens each one on
 * a late save, after a real run, and fails on an empty panel or a console error. Not
 * part of `node --test` (it needs a browser), nor of CI. Add a check here whenever a
 * feature adds a panel with its own Splice.<thing>.open().
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lessons = require(join(ROOT, 'js/lessons.js'));
const arc = require(join(ROOT, 'js/arc.js'));
const TYPES = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.woff2':'font/woff2', '.ttf':'font/ttf', '.svg':'image/svg+xml', '.mp3':'audio/mpeg' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try { const b = await readFile(join(ROOT, p === '/' ? 'index.html' : p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
const out = process.argv[2] || join(ROOT, 'bench-shots'); await mkdir(out, { recursive: true });
function lateSave() {
  const last = lessons.CHAPTERS[lessons.CHAPTERS.length - 1];
  const stars = {}, objectives = {};
  for (const c of lessons.CHAPTERS) { if (c === last) continue;
    for (const id of c.levels.concat(c.boss ? [c.boss] : [])) { stars[id] = 3;
      const l = lessons.lessonById(id);
      for (const o of (l && l.objectives) || []) objectives[id + ':' + o.id] = true; } }
  const xp = Object.keys(stars).length * 3 * lessons.XP_PER_STAR;
  return { 'splice.progress.v1': JSON.stringify({ version: 4, lessonId: last.levels[0], xp, stars, objectives }),
    'splice.arc.v1': JSON.stringify({ order: arc.BEATS.slice(0, -3).map(b => b.id), terms: 4 }),
    'splice.tutorial.v1': 'done' };
}
const bad = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', m => { if (m.type() === 'error') bad.push('console: ' + m.text()); });
page.on('pageerror', e => bad.push('page: ' + e.message));
await page.addInitScript(d => { localStorage.clear(); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v); }, lateSave());
await page.goto(url);
await page.waitForSelector('#title-start', { state: 'visible' });
await page.click('#title-start');
await page.waitForSelector('.creator-go', { state: 'visible', timeout: 5000 }).catch(() => {});
if (await page.$('.creator-go:visible')) await page.click('.creator-go');
await page.waitForSelector('#world:not([hidden])');
await page.waitForTimeout(800);
/* onto the bench, so the run-dependent panels have a construct */
await page.evaluate(() => { Splice.worldView.leave(); Splice.actions.run('to-map'); });
await page.waitForSelector('#map .node', { state: 'visible' });
const node = await page.$('#map .node:not(.is-locked):not(.is-full)');
if (node) { await node.click(); await page.waitForSelector('#run', { state: 'visible' });
  await page.waitForTimeout(1500);
  const go = page.getByRole('button', { name: /to the bench/i });
  if (await go.isVisible().catch(() => false)) await go.click().catch(() => {});
  await page.waitForTimeout(600);
  await page.locator('.notice-veil').waitFor({ state: 'hidden', timeout: 10000 }).catch(() => {});
  await page.click('#run', { timeout: 10000 }).catch(e => bad.push('run: ' + e.message.split('\n')[0]));
  await page.waitForTimeout(3000);
} else bad.push('no corkboard card');
async function shot(n) { await page.screenshot({ path: join(out, n + '.png') }); }
await shot('bench-after-run');
/* 1. budget strip + flask (PR 248) - drawn after a run */
const budget = await page.evaluate(() => {
  const el = document.querySelector('.budget-strip, #budget, [class*="budget"]');
  return el ? { found: true, text: (el.textContent || '').slice(0, 80) } : { found: false };
});
if (!budget.found) bad.push('budget: nothing drawn after a run');
/* 2. glow note (PR 249) */
const glow = await page.evaluate(() => !!document.querySelector('[class*="glow-note"], .glow-note'));
/* 3. assay plate (PR 250/246) */
const assay = await page.evaluate(async () => {
  if (!Splice.assayUI) return 'no assayUI';
  Splice.assayUI.open(); await new Promise(r => setTimeout(r, 300));
  const d = document.getElementById('assay-dialog');
  return d && d.open ? 'open' : 'did not open';
});
if (assay !== 'open') bad.push('assay plate: ' + assay);
await shot('assay');
await page.evaluate(() => Splice.assayUI && Splice.assayUI.close());
/* 4. mother machine (PR 247) */
const trench = await page.evaluate(async () => {
  if (!Splice.trenchView) return 'no trenchView';
  Splice.trenchView.open(); await new Promise(r => setTimeout(r, 400));
  const d = document.getElementById('trench-dialog');
  return d && d.open ? 'open' : 'did not open';
});
if (trench !== 'open') bad.push('mother machine: ' + trench);
await shot('trench');
await page.evaluate(() => Splice.trenchView && Splice.trenchView.close());
/* 5. the shaker / passage bench (PR 251) */
const shaker = await page.evaluate(async () => {
  if (!Splice.shaker) return 'no shaker';
  Splice.shaker.open(); await new Promise(r => setTimeout(r, 400));
  const d = document.querySelector('#passage-dialog, .passage-dialog');
  return d && d.open ? 'open' : 'did not open';
});
if (shaker !== 'open') bad.push('shaker: ' + shaker);
await shot('shaker');
console.log(JSON.stringify({ budget, glow, assay, trench, shaker, bad }, null, 1));
await browser.close(); server.close();
process.exit(bad.length ? 1 : 0);
