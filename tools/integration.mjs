/*
 * Integration play-through: the checks that catch features fighting each other once
 * many land on main at once. Boots the real game in Chromium three times:
 *
 *   fresh  - a new player: creator, the lab, every room on the map, every prop used once
 *   late   - a save seeded to the last chapter: corkboard, a late level run, every room
 *   old    - an unversioned save from before js/migrate.js: it loads and gets stamped
 *   fests  - the late save on each festival day, by day and after dark
 *
 * Fails on any console or page error, a prop whose use throws, a room under 30 frames
 * a second, a save that loses its stars or its version, or a corkboard panel over the
 * word budget with any card pointed at. Prints frame rates and screenshots.
 *
 *   npm i --no-save playwright && npx playwright install chromium
 *   node tools/integration.mjs [outDir]
 *   RUNS=fresh,late node tools/integration.mjs   (just those runs)
 *
 * Not part of `node --test` (that suite needs no browser), nor of CI: it takes a few
 * minutes. tools/smoke.mjs is the quick one CI runs.
 */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const lessons = require(join(ROOT, 'js/lessons.js'));
const arc = require(join(ROOT, 'js/arc.js'));
const migrate = require(join(ROOT, 'js/migrate.js'));
const OUT = process.argv[2] || join(ROOT, 'integration-shots');
const MIN_FPS = 30;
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
const browser = await chromium.launch();

const problems = [];
const warnings = [];
const report = [];
function bad(run, what) { problems.push(run + ': ' + what); console.log('  ! ' + what); }

/* A save at the start of the last chapter: every earlier level and boss on three stars. */
function lateSave() {
  const last = lessons.CHAPTERS[lessons.CHAPTERS.length - 1];
  const stars = {}, objectives = {};
  for (const c of lessons.CHAPTERS) {
    if (c === last) continue;
    for (const id of c.levels.concat(c.boss ? [c.boss] : [])) {
      stars[id] = 3;
      const l = lessons.lessonById(id);
      for (const o of (l && l.objectives) || []) objectives[id + ':' + o.id] = true;
    }
  }
  const xp = Object.keys(stars).length * 3 * lessons.XP_PER_STAR;
  return {
    'splice.progress.v1': JSON.stringify({ version: 4, lessonId: last.levels[0], xp: xp, stars: stars, objectives: objectives }),
    'splice.arc.v1': JSON.stringify({ order: arc.BEATS.slice(0, -3).map((b) => b.id), terms: 4 }),
    'splice.tutorial.v1': 'done',
  };
}

async function newPage(run, seed) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') bad(run, 'console: ' + m.text()); });
  page.on('pageerror', (e) => bad(run, 'page: ' + e.message));
  page.on('requestfailed', (r) => bad(run, 'request: ' + r.url()));
  if (seed) {
    await page.addInitScript((data) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    }, seed);
  }
  await page.goto(url);
  await page.waitForSelector('#title-start', { state: 'visible' });
  return page;
}

async function intoWorld(page) {
  await page.click('#title-start');
  await page.waitForSelector('.creator-go', { state: 'visible', timeout: 5000 }).catch(() => {});
  if (await page.$('.creator-go:visible')) await page.click('.creator-go');
  await page.waitForSelector('#world:not([hidden])');
  await page.waitForTimeout(800);
}

/* Close whatever a prop opened: dialogs, the bench, the corkboard, back into the room. */
async function settle(page) {
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120); }
  await page.evaluate(() => {
    for (const d of document.querySelectorAll('dialog[open]')) d.close();
    /* Escape on the bench opens the settings, which are not a <dialog>. */
    if (Splice.settings && Splice.settings.isOpen && Splice.settings.isOpen()) Splice.settings.close();
    const w = document.querySelector('#world');
    if (w && w.hidden && Splice.worldView.arrive) Splice.worldView.arrive();
  });
  await page.waitForTimeout(200);
}

async function fps(page, ms) {
  return page.evaluate((ms) => new Promise((done) => {
    let n = 0; const t0 = performance.now();
    (function tick() { n++; if (performance.now() - t0 < ms) requestAnimationFrame(tick); else done(Math.round(n * 1000 / (performance.now() - t0))); })();
  }), ms);
}

/* Walk every room, use every prop once, measure each room's frame rate. */
async function tour(page, run, only) {
  const ids = only || await page.evaluate(() => Object.keys(Splice.world.ROOMS));
  const rates = {};
  for (const id of ids) {
    await page.evaluate((id) => Splice.worldView.enter(id), id);
    await page.waitForTimeout(500);
    if (await page.evaluate(() => Splice.worldView.room()) !== id) { bad(run, 'could not enter ' + id); continue; }
    rates[id] = await fps(page, 1500);
    if (rates[id] < MIN_FPS) bad(run, id + ' runs at ' + rates[id] + ' fps');
    await page.screenshot({ path: join(OUT, run + '-room-' + id + '.png') });
    /* The room as dressed right now: its own props plus what other features lay in it
       (notes, mystery finds, swab spots, people, decor). Two usable things on one tile
       means one of them can never be reached. */
    const dressed = await page.evaluate(() => Splice.worldView.props().map((p) =>
      ({ id: p.id, x: p.x, y: p.y, w: p.w || 1, h: p.h || 1, use: p.use, wall: !!p.wall, over: !!p.over, decal: !!p.decal, npc: !!p.npc })));
    const used = dressed.filter((p) => p.use && !p.decal && !p.npc);
    for (let i = 0; i < used.length; i++) {
      for (let j = i + 1; j < used.length; j++) {
        const a = used[i], b = used[j];
        if (a.wall !== b.wall || a.over || b.over) continue;
        if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) bad(run, id + ': ' + a.id + ' and ' + b.id + ' share a tile');
      }
    }
    const props = used.filter((p) => p.use !== 'door').map((p) => p.id);
    for (const pid of props) {
      const err = await page.evaluate(([id, pid]) => {
        try {
          if (Splice.worldView.room() !== id) Splice.worldView.enter(id);
          const prop = Splice.worldView.props().find((p) => p.id === pid);
          if (prop) Splice.worldView.use(prop);
          return null;
        } catch (e) { return e.message; }
      }, [id, pid]);
      if (err) bad(run, id + '/' + pid + ' throws: ' + err);
      await page.waitForTimeout(250);
      await settle(page);
    }
  }
  report.push(run + ' fps: ' + Object.entries(rates).map(([k, v]) => k + ' ' + v).join(', '));
}

async function wordBudget(page, run) {
  await page.evaluate(() => { Splice.worldView.leave(); Splice.actions.run('to-map'); });
  await page.waitForSelector('#map .node', { state: 'visible' });
  await page.screenshot({ path: join(OUT, run + '-corkboard.png') });
  /* Read the board as it stands, then with each card pointed at in turn: the panel
     shows that card's goal line under the chapter heading. */
  const cards = await page.$$('#map .node');
  const seen = new Set();
  for (let i = -1; i < cards.length; i++) {
    if (i >= 0) { await cards[i].hover().catch(() => {}); await page.waitForTimeout(60); }
    const over = await page.evaluate(() => {
      const W = Splice.words, out = [];
      const shown = (e) => e.checkVisibility() && e.getClientRects().length > 0;
      /* The same reading as tools/smoke.mjs: a panel's words, less the buttons inside it. */
      function said(root, skipButtons) {
        let text = '';
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const e = walk.currentNode.parentElement;
          if (!shown(e) || (skipButtons && e.closest('button, summary') !== root && e.closest('button, summary'))) continue;
          text += ' ' + walk.currentNode.textContent;
        }
        return text.trim();
      }
      for (const box of document.querySelectorAll('#map .panel, #map button')) {
        if (!shown(box)) continue;
        const text = said(box, box.tagName !== 'BUTTON');
        if (W.count(text) > W.LIMIT) out.push(W.count(text) + ': ' + text.replace(/\s+/g, ' ').slice(0, 90));
      }
      return out;
    });
    for (const o of over) if (!seen.has(o)) { seen.add(o); bad(run, 'corkboard over budget ' + o); }
  }
}

async function fresh() {
  console.log('fresh save');
  const page = await newPage('fresh', { 'splice.none': '' });
  await page.screenshot({ path: join(OUT, 'fresh-title.png') });
  await intoWorld(page);
  await page.screenshot({ path: join(OUT, 'fresh-lab.png') });
  await tour(page, 'fresh');
  const v = await page.evaluate((k) => localStorage.getItem(k), migrate.VERSION_KEY);
  if (v !== String(migrate.SAVE_VERSION)) bad('fresh', 'save version is ' + v + ', want ' + migrate.SAVE_VERSION);
  await wordBudget(page, 'fresh');
  await page.close();
}

async function late() {
  console.log('late save');
  const page = await newPage('late', lateSave());
  await intoWorld(page);
  await page.screenshot({ path: join(OUT, 'late-lab.png') });
  await wordBudget(page, 'late');
  const last = lessons.CHAPTERS[lessons.CHAPTERS.length - 1].levels[0];
  /* The first open card not yet on full stars: level 30 on this save. */
  const node = await page.$('#map .node:not(.is-locked):not(.is-full):visible');
  if (node) {
    await node.click();
    await page.waitForSelector('#run', { state: 'visible' });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(OUT, 'late-brief.png') });
    const go = page.getByRole('button', { name: /to the bench/i });
    if (await go.isVisible()) await go.click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, 'late-bench.png') });
    await page.click('#run', { timeout: 5000 }).catch((e) => bad('late', 'run: ' + e.message.split('\n')[0]));
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(OUT, 'late-ran.png') });
  } else bad('late', 'no corkboard card for level ' + last);
  await settle(page);
  await page.evaluate(() => Splice.worldView.enter('main'));
  await tour(page, 'late');
  await page.reload();
  await page.waitForSelector('#title-start', { state: 'visible' });
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('splice.progress.v1') || '{}'));
  if (!kept.stars || Object.keys(kept.stars).length < 30) bad('late', 'stars lost on reload');
  await page.close();
}

async function old() {
  console.log('old unversioned save');
  const seed = lateSave();
  const page = await newPage('old', seed);
  await intoWorld(page);
  const v = await page.evaluate((k) => localStorage.getItem(k), migrate.VERSION_KEY);
  if (v !== String(migrate.SAVE_VERSION)) bad('old', 'not stamped: version ' + v);
  await page.close();
}

/*
 * Each festival day (js/seasons.js) on the late save, once by day and once after dark:
 * the stand, the lanterns, the night-only swab spots and finds all come out then.
 */
async function festivals() {
  const seasons = require(join(ROOT, 'js/seasons.js'));
  for (let day = 1; day <= seasons.YEAR_DAYS; day++) {
    const on = seasons.of(day);
    if (!on || !on.festival) continue;
    for (const [when, s] of [['day', 120], ['night', 600]]) {
      const run = on.festival + '-' + when;
      console.log(run);
      const seed = Object.assign(lateSave(), {
        'splice.days.v1': JSON.stringify({ day: day }),
        'splice.clock.v1': JSON.stringify({ s: s }),
      });
      const page = await newPage(run, seed);
      await intoWorld(page);
      await tour(page, run, ['campus', 'hall', 'main', 'greenhouse']);
      await page.close();
    }
  }
}

/* RUNS=fresh,late picks some of the runs; all of them by default. */
const RUNS = (process.env.RUNS || 'festivals,fresh,late,old').split(',');
try {
  if (RUNS.includes('festivals')) await festivals();
  if (RUNS.includes('fresh')) await fresh();
  if (RUNS.includes('late')) await late();
  if (RUNS.includes('old')) await old();
} catch (e) {
  bad('run', 'stopped: ' + e.message.split('\n')[0]);
}
await browser.close();
server.close();
for (const r of report) console.log(r);
if (warnings.length) console.log('\n' + warnings.length + ' warning(s):\n' + warnings.join('\n'));
if (problems.length) {
  console.error('\n' + problems.length + ' problem(s):\n' + problems.join('\n'));
  process.exit(1);
}
console.log('Integration play-through passed. Screenshots in ' + OUT);
