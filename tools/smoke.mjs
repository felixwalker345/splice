/*
 * Browser smoke test (rule 17). Boots the real game in Chromium, makes a scientist,
 * walks into the lab, opens level 1, builds the glow circuit, runs it and waits for
 * the pass. Fails on any console error or page error, and saves screenshots.
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   node tools/smoke.mjs [outDir]
 *
 * It serves the repository itself on a free port, so it needs no other server.
 * Not part of `node --test`: that suite needs no browser and no install.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'smoke-shots');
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

function step(name) { console.log('- ' + name); }
async function shot(name) { await page.screenshot({ path: join(OUT, name + '.png') }); }

let failed = null;
try {
  step('title');
  await page.goto(url);
  await page.waitForSelector('#title-start', { state: 'visible' });
  await shot('1-title');

  step('make a scientist');
  await page.click('#title-start');
  await page.waitForSelector('.creator-go', { state: 'visible' });
  await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);
  await shot('2-room');

  step('walk to the bench and press E');
  await page.keyboard.down('w');
  await page.waitForTimeout(300);
  await page.keyboard.up('w');
  await page.keyboard.press('e');
  await page.waitForTimeout(1200);
  /* A fresh player lands on level 1 or on the chapter board: open level 1 either way. */
  if (await page.$('#map .node:visible')) await page.click('#map .node');
  await page.waitForSelector('#run', { state: 'visible' });

  step('build the glow circuit');
  for (let i = 0; i < 3; i++) {
    const id = await page.evaluate(() => {
      const el = [...document.querySelectorAll('[data-part]')]
        .find((e) => e.getBoundingClientRect().width > 0 && e.closest('#palette, .drawer, #drawer'));
      return el ? el.dataset.part : null;
    });
    if (!id) throw new Error('no part to pick at step ' + (i + 1));
    await page.click('[data-part="' + id + '"]');
    await page.waitForTimeout(400);
  }
  await shot('3-built');

  step('a build shared by link lays down, and undoes');
  const built = await page.evaluate(() => Splice.app.bench().construct);
  const code = await page.evaluate((ids) => Splice.sharecode.encode(ids), built);
  await page.evaluate((c) => { location.hash = 'build=' + c; }, code);
  await page.waitForSelector('.notice-actions .btn-run', { state: 'visible', timeout: 5000 });
  await shot('3b-shared');
  await page.click('.notice-actions .btn-run');
  await page.waitForTimeout(500);
  const doubled = await page.evaluate(() => Splice.app.bench().construct.length);
  if (doubled !== built.length * 2) throw new Error('shared build did not lay down: ' + doubled);
  await page.evaluate(() => document.getElementById('undo').click());
  await page.waitForTimeout(300);

  step('run and wait for the pass');
  await page.click('#run');
  /* While it runs, zoom into the living cell: inside it, then onto the strand, and tap a molecule. */
  step('zoom into the cell and tap a molecule');
  for (const stop of ['inside', 'strand']) {
    await page.click('.scope-zoom-btn[aria-label="Zoom in"]');
    await page.waitForFunction((s) => document.querySelector('.cutaway-stage').dataset.zoom === s, stop);
    await page.waitForTimeout(900);
    const lit = await page.evaluate(() => {
      const c = document.querySelector('.scope-micro');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
      return seen.size;
    });
    if (lit < 6) throw new Error('the ' + stop + ' view drew nothing (' + lit + ' colours)');
    await page.locator('#cell-panel').screenshot({ path: join(OUT, '4-' + stop + '.png') });
  }
  await page.click('.scope-micro', { position: { x: 150, y: 150 } });
  const said = await page.textContent('.scope-say');
  if (!said || said.split(/\s+/).length > 12) throw new Error('a tapped molecule said: ' + said);
  await page.click('.scope-zoom-btn[aria-label="Zoom out"]');
  await page.click('.scope-zoom-btn[aria-label="Zoom out"]');
  await page.waitForSelector('#advance:not([hidden])', { timeout: 30000 });
  await shot('4-passed');

  /* The first glow goes into the scrapbook, with a photo, and the book opens on it. */
  step('the first glow is kept in the scrapbook');
  await page.waitForFunction(() => Splice.scrapbook && Splice.scrapbook.count() > 0, null, { timeout: 8000 });
  const kept = await page.evaluate(() => Splice.scrapbook.memories()[0]);
  if (kept.kind !== 'first-glow' || !/^data:image\/jpeg/.test(kept.image || '')) throw new Error('scrapbook kept ' + JSON.stringify(kept).slice(0, 120));
  await shot('4b-kept');
  await page.evaluate(() => Splice.scrapbook.open());
  await page.waitForSelector('.sb-book[open] .sb-photo img', { state: 'visible' });
  await page.waitForTimeout(600);
  await shot('4c-scrapbook');
  await page.evaluate(() => document.querySelector('.sb-book').close());

  /* Rule 10 on the corkboard: no pinned note and no card says more than 12 words. */
  step('the corkboard keeps to the word budget');
  await page.evaluate(() => { Splice.worldView.leave(); Splice.actions.run('to-map'); });
  await page.waitForSelector('#map .node', { state: 'visible' });
  const over = await page.evaluate(() => {
    const W = Splice.words, bad = [];
    const shown = (e) => e.checkVisibility() && e.getClientRects().length > 0;
    function said(root, skipButtons) {
      let out = '';
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const e = walk.currentNode.parentElement;
        if (!shown(e) || (skipButtons && e.closest('button, summary') !== root && e.closest('button, summary'))) continue;
        out += ' ' + walk.currentNode.textContent;
      }
      return out.trim();
    }
    for (const box of document.querySelectorAll('#map .panel, #map button')) {
      if (!shown(box)) continue;
      const text = said(box, box.tagName !== 'BUTTON');
      if (W.count(text) > W.LIMIT) bad.push(W.count(text) + ': ' + text);
    }
    return bad;
  });
  await shot('5-corkboard');
  if (over.length) throw new Error('corkboard over the word budget:\n' + over.join('\n'));
} catch (e) {
  failed = e;
  await shot('fail').catch(() => {});
}

await browser.close();
server.close();

if (failed) console.error('FAILED: ' + failed.message);
for (const e of errors) console.error(e);
if (failed || errors.length) process.exit(1);
console.log('Smoke test passed. Screenshots in ' + OUT);
