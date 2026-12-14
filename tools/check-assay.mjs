/*
 * A browser check for the plate reader and the sealed tubes (rule 17). Seeds a save,
 * opens the reader on the bench, reads a plate of the player's own circuit with its
 * controls on, then takes a sealed tube: screens it for what opens it, reads a dose
 * curve, reports the numbers, and checks the part it earns reaches the drawer. Then
 * reports the same numbers off a plate with no controls, which must be refused.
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
  step('seed a save sixteen levels in');
  await page.goto(url);
  await page.evaluate(() => {
    const stars = {};
    const objectives = {};
    const L = globalThis.Splice.lessons;
    for (let id = 1; id <= 16; id++) {
      stars[id] = 3;
      for (const o of L.lessonById(id).objectives) objectives[id + ':' + o.id] = true;
    }
    localStorage.setItem('splice.progress.v1', JSON.stringify({ version: 4, lessonId: 17, xp: 3200, stars, objectives }));
    localStorage.setItem('splice.tutorial.v1', 'done');
  });
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  await page.click('#title-start');
  if (await page.$('.creator-go')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);

  step('to the bench, and build a switch worth measuring');
  await page.evaluate(() => globalThis.Splice.worldView.use({ use: 'bench' }));
  await page.waitForSelector('#run', { state: 'visible' });
  await page.evaluate(() => {
    for (const veil of document.querySelectorAll('.notice-veil, .notice')) veil.remove();
    globalThis.Splice.app.restartLevel();
    globalThis.Splice.app.setClipboard(['pLac', 'B0034', 'GFP', 'B0015'], true);
  });
  await page.waitForTimeout(400);

  step('open the plate reader and read your own circuit');
  await page.evaluate(() => globalThis.Splice.assayUI.open());
  await page.waitForSelector('#assay-dialog[open]');
  await page.waitForTimeout(300);
  await shot('1-reader');
  await page.click('#assay-run');
  await page.waitForFunction(() => !document.getElementById('assay-run').disabled, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const own = await page.textContent('#assay-body .assay-headline');
  const taken = await page.evaluate(() => {
    const notes = [...document.querySelectorAll('#assay-body .assay-read .assay-note')].map((p) => p.textContent);
    return notes.join(' | ');
  });
  console.log('  own circuit: ' + own.replace(/\s+/g, ' '));
  console.log('  ' + taken);
  if (!/Taken off every well/.test(taken)) throw new Error('the controls were not taken off: ' + taken);
  await shot('2-curve');

  step('the other two views draw something');
  for (const [label, name] of [['Over time', '3-time'], ['Cell by cell', '4-cells']]) {
    await page.evaluate((l) => {
      [...document.querySelectorAll('#assay-body .assay-tabs .btn')].find((b) => b.textContent === l).click();
    }, label);
    await page.waitForTimeout(600);
    const marks = await page.evaluate(() => document.querySelectorAll('#assay-body .assay-plot svg *').length);
    if (marks < 5) throw new Error(label + ' drew nothing (' + marks + ' marks)');
    console.log('  ' + label + ': ' + marks + ' marks');
    await shot(name);
  }
  await page.evaluate(() => {
    [...document.querySelectorAll('#assay-body .assay-tabs .btn')].find((b) => b.textContent === 'As a curve').click();
  });

  step('take a sealed tube and screen it for what opens it');
  await page.evaluate(() => globalThis.Splice.assayUI.open('tube-31'));
  await page.waitForTimeout(300);
  await page.click('#assay-screen');
  await page.waitForTimeout(600);
  const bars = await page.evaluate(() => [...document.querySelectorAll('.assay-screen-bar')].map((b) => b.title));
  console.log('  screen: ' + bars.join(' | '));
  if (bars.length < 2) throw new Error('the screen showed nothing');
  await shot('5-screened');

  step('read its dose curve');
  await page.click('#assay-run');
  await page.waitForFunction(() => !document.getElementById('assay-run').disabled, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const read = await page.evaluate(() => {
    const rows = {};
    const list = document.querySelectorAll('#assay-body .assay-rows dt');
    for (const dt of list) rows[dt.textContent] = dt.nextElementSibling.textContent;
    return rows;
  });
  console.log('  tube 31: ' + JSON.stringify(read));
  await shot('6-tube-curve');

  step('report the numbers, off this plate');
  await page.evaluate(() => {
    const form = document.querySelector('#assay-body .assay-report');
    form.querySelector('select').value = 'IPTG';
    document.getElementById('assay-report').click();
  });
  await page.waitForTimeout(300);
  const marks = await page.evaluate(() => [...document.querySelectorAll('#assay-body .assay-mark')]
    .map((li) => (li.classList.contains('is-ok') ? '✓ ' : '× ') + li.textContent));
  console.log('  marked:\n    ' + marks.join('\n    '));
  await shot('7-marked');
  const done = await page.evaluate(() => Splice.unknownsUI.done('tube-31'));
  if (!done) throw new Error('a right report off a good plate did not pass');

  step('the part it earned is in the drawer');
  const earned = await page.evaluate(() => {
    const owned = Splice.app.partsOwned().includes('YFP');
    const tab = [...document.querySelectorAll('#palette button')].find((b) => b.textContent.trim() === 'Make');
    if (tab) tab.click();
    return { owned, drawer: !!document.querySelector('[data-part="YFP"]') };
  });
  console.log('  YFP: ' + JSON.stringify(earned));
  if (!earned.owned || !earned.drawer) throw new Error('the characterised part never reached the bench');
  await shot('8-earned');

  step('the same numbers off a plate with no controls are refused');
  const refused = await page.evaluate(async () => {
    Splice.assayUI.open('tube-55');
    const picks = [...document.querySelectorAll('#assay-body .assay-picks .assay-pick')];
    const set = (label, value) => {
      const row = picks.find((p) => p.textContent.startsWith(label));
      const node = row.querySelector('select');
      node.value = String(value);
      node.dispatchEvent(new Event('change'));
    };
    set('Repeats', 1);
    set('Blanks', 0);
    set('Negatives', 0);
    return true;
  });
  if (!refused) throw new Error('could not set up the thin plate');
  await page.click('#assay-run');
  await page.waitForFunction(() => !document.getElementById('assay-run').disabled, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const thin = await page.evaluate(() => {
    const truth = Splice.unknowns.truthOf(Splice.unknowns.tubeOf('tube-55'));
    const form = document.querySelector('#assay-body .assay-report');
    form.querySelector('select').value = truth.inducer;
    form.querySelectorAll('.assay-field')[0].value = String(truth.ec50);
    document.getElementById('assay-report').click();
    return {
      marks: [...document.querySelectorAll('#assay-body .assay-mark')]
        .map((li) => (li.classList.contains('is-ok') ? '✓ ' : '× ') + li.textContent),
      refused: [...document.querySelectorAll('#assay-body .assay-refused')].map((p) => p.textContent),
      passed: !!Splice.unknownsUI.done('tube-55'),
    };
  });
  console.log('  numbers: ' + thin.marks.join(' / '));
  console.log('  refused: ' + thin.refused.join(' '));
  await shot('9-refused');
  if (thin.passed) throw new Error('a claim off a plate with no controls was accepted');
  if (!thin.refused.length) throw new Error('nothing said why it was refused');
  if (!thin.marks.every((m) => m.startsWith('✓'))) {
    throw new Error('the numbers themselves should still be right: ' + thin.marks.join(' / '));
  }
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
console.log('plate reader and tubes: all good. Shots in ' + OUT);
