/* Boot the core in a real browser, drag a glow circuit together, fail on any console error.
   Usage: node tools/smoke.mjs [screenshot-folder] */
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const out = process.argv[2] || 'smoke-shots';
mkdirSync(out, { recursive: true });
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(String(e)));
await page.goto('file://' + join(root, 'index.html'));
await page.screenshot({ path: join(out, 'title.png') });
await page.click('#play');
await page.waitForTimeout(450);

async function dragToStrand(id) {
  const piece = page.locator('#tray .piece[data-id="' + id + '"]');
  /* The piece lives in a drawer; pull that drawer out first. */
  if (!(await piece.isVisible())) await piece.locator('xpath=ancestor::div[contains(@class,"drawer")]/button').click(), await page.waitForTimeout(250);
  await piece.scrollIntoViewIfNeeded();
  const from = await piece.boundingBox();
  const to = await page.locator('#strand').boundingBox();
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width - 40, to.y + 60, { steps: 8 });
  await page.mouse.up();
}
for (const id of ['pLac', 'B0034', 'GFP', 'B0015']) await dragToStrand(id);
const placed = await page.locator('#rail .piece').evaluateAll((els) => els.map((e) => e.dataset.id).join(' '));
if (placed !== 'pLac B0034 GFP B0015') problems.push('strand reads "' + placed + '"');
await page.locator('.chem[data-chem="IPTG"]').click();  // by id, so renaming the tube's label can't break it
await page.waitForTimeout(900);
const lit = await page.locator('#cell').evaluate((c) => c.classList.contains('happy') && getComputedStyle(c.querySelector('.cell-glow')).backgroundImage);
if (!lit || lit === 'none') problems.push('the cell did not light up');
await page.screenshot({ path: join(out, 'core.png') });
await browser.close();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('smoke ok:', placed, '| cell lit');
