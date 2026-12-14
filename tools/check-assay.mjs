/*
 * A browser check for the plate reader (rule 17). Seeds a save, opens the reader on the
 * bench, reads a plate of the player's own circuit, then takes a sealed tube: screens it
 * for what opens it, reads a dose curve, reports the numbers, and checks the part is
 * earned. Also checks that the same report off a plate with no controls is refused.
 *
 *   node tools/check-assay.mjs [outDir]
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || join(ROOT, 'assay-shots');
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
  step('seed a save thirteen levels in');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 13; id++) {
      stars[id] = 3;
      for (const o of L.lessonById(id).objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 14, xp: 2400, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('to the bench, and build a switch to measure');
  await page.evaluate(() => globalThis.Splice.worldView.use({ use: 'bench' }));
  await page.waitForSelector('#run', { state: 'visible' });
  await page.evaluate(() => {
    for (const veil of document.querySelectorAll('.notice-veil, .notice')) veil.remove();
    globalThis.Splice.app.restartLevel();
    globalThis.Splice.app.setClipboard(['pLac', 'B0034', 'GFP', 'B0015'], true);
  });
  await page.waitForTimeout(400);

  console.log('  bench: ' + (await page.evaluate(() => Splice.app.bench().construct.join(' '))));

  step('open the plate reader');
  await page.evaluate(() => document.getElementById('assay-open').click());
  await page.waitForSelector('#assay-dialog[open]');
  await page.waitForTimeout(300);
  await shot('1-reader');

  step('a plate with no controls is refused before it is read');
  const refused = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('#assay-dialog .assay-number')];
    const set = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('change')); };
    set(inputs[0], 1); set(inputs[1], 0); set(inputs[2], 0);
    return { fault: document.querySelector('#assay-dialog .assay-fault').textContent,
      disabled: document.querySelector('#assay-dialog .btn-run').disabled };
  });
  console.log('  ' + JSON.stringify(refused));
  if (!refused.fault || !refused.disabled) throw new Error('an uncontrolled plate was allowed');
  await shot('2-refused');

  step('put the controls back and read the plate');
  await page.evaluate(() => {
    const inputs = [...document.querySelectorAll('#assay-dialog .assay-number')];
    const set = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('change')); };
    set(inputs[0], 3); set(inputs[1], 2); set(inputs[2], 2);
  });
  await page.click('#assay-dialog .btn-run');
  await page.waitForTimeout(600);
  const own = await page.textContent('#assay-dialog .assay-numbers');
  console.log('  own circuit: ' + own);
  if (!/Half-max/.test(own)) throw new Error('no curve off the bench circuit: ' + own);
  await shot('3-curve');

  step('the other two views draw something');
  for (const [view, name] of [['cells', '4-cells'], ['time', '5-time']]) {
    await page.evaluate((v) => {
      [...document.querySelectorAll('#assay-dialog .assay-views .seg')].find((b) => b.dataset.view === v).click();
    }, view);
    await page.waitForTimeout(500);
    const colours = await page.evaluate(() => {
      const c = document.querySelector('#assay-dialog .assay-figure');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
      return seen.size;
    });
    if (colours < 4) throw new Error('the ' + view + ' figure drew nothing (' + colours + ' colours)');
    console.log('  ' + view + ': ' + colours + ' colours, ' + (await page.textContent('#assay-dialog .assay-numbers')));
    await shot(name);
  }

  step('take a sealed tube and screen it');
  await page.evaluate(() => {
    const pick = document.querySelector('#assay-dialog .assay-select');
    pick.value = 'tube-31';
    pick.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    [...document.querySelectorAll('#assay-dialog .btn-quiet')].find((b) => b.textContent === 'Screen it').click();
  });
  await page.waitForTimeout(600);
  const bars = await page.evaluate(() => [...document.querySelectorAll('#assay-dialog .screen-bar')].map((b) => b.title));
  console.log('  screen: ' + bars.join(' | '));
  if (bars.length < 2) throw new Error('the screen showed nothing');
  await shot('6-screened');

  step('read its dose curve');
  await page.click('#assay-dialog .btn-run');
  await page.waitForTimeout(800);
  const read = await page.textContent('#assay-dialog .assay-numbers');
  console.log('  tube 31: ' + read);
  const ec50 = Number((read.match(/Half-max ([\d.]+)/) || [])[1]);
  const fold = Number((read.match(/([\d.]+)-fold/) || [])[1]);
  if (!(ec50 > 0) || !(fold > 1)) throw new Error('nothing to report: ' + read);
  await shot('7-tube-curve');

  step('report the numbers read off the plate');
  await page.evaluate((nums) => {
    const form = document.querySelector('#assay-dialog .assay-report-in');
    const pick = form.querySelector('select');
    pick.value = 'IPTG';
    const fields = form.querySelectorAll('.assay-number');
    fields[0].value = String(nums.ec50);
    fields[1].value = String(nums.fold);
    [...form.querySelectorAll('button')].find((b) => b.textContent === 'Report it').click();
  }, { ec50, fold });
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('#assay-dialog .assay-report').scrollIntoView(false));
  const marks = await page.evaluate(() => [...document.querySelectorAll('#assay-dialog .assay-mark')]
    .map((li) => (li.classList.contains('is-ok') ? '✓ ' : '× ') + li.textContent));
  console.log('  marked:\n    ' + marks.join('\n    '));
  await shot('8-marked');
  const done = await page.evaluate(() => Splice.assayUI.record().done['tube-31'] || null);
  if (!done) throw new Error('a right report did not pass: ' + marks.join(' / '));

  step('the part it earned is on the bench');
  await page.evaluate(() => document.querySelector('#assay-dialog').close());
  await page.waitForTimeout(300);
  const has = await page.evaluate(() => Splice.app.partsOwned().includes('YFP'));
  if (!has) throw new Error('the characterised part was not granted');
  const inDrawer = await page.evaluate(() => {
    /* The drawer shows one role at a time: open Recipes, where a glowing gene lives. */
    const tab = [...document.querySelectorAll('#palette button')]
      .find((b) => b.textContent.trim() === 'Make');
    if (tab) tab.click();
    return !!document.querySelector('[data-part="YFP"]');
  });
  console.log('  YFP owned: ' + has + ', in the drawer: ' + inDrawer);
  console.log('  parts shown: ' + (await page.evaluate(() => [...document.querySelectorAll('[data-part]')].map((e) => e.dataset.part).join(' '))));
  console.log('  tabs: ' + (await page.evaluate(() => [...document.querySelectorAll('#palette button')].map((b) => b.textContent.trim()).slice(0, 14).join(' | '))));
  await shot('9-earned');
} catch (e) {
  failed = e;
}

if (errors.length) console.log('page errors:\n  ' + errors.join('\n  '));
await browser.close();
server.close();
if (failed) {
  console.error('FAILED: ' + failed.message);
  process.exit(1);
}
if (errors.length) {
  console.error('FAILED: the page reported errors');
  process.exit(1);
}
console.log('plate reader: all good. Shots in ' + OUT);
