import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const lessons = require('../js/lessons.js');

const all = () => true;

test('a fresh player is sent to level one', () => {
  assert.equal(lessons.nextJob(all, () => false), 1);
});

test('a chapter finale comes after its levels, before the next chapter', () => {
  const passed = (id) => id <= 5;
  assert.equal(lessons.nextJob(all, passed), 101);
});

test('closed levels are skipped, and a finished game has no next job', () => {
  const done = new Set([1, 2, 3, 4, 5, 101]);
  const open = (id) => id !== 6;
  assert.equal(lessons.nextJob(open, (id) => done.has(id)), 7);
  assert.equal(lessons.nextJob(all, all), null);
});

test('a returning chapter-six player is pointed at chapter six, not seven', () => {
  const ch = (n) => lessons.CHAPTERS.find((c) => c.id === n);
  const before = new Set();
  for (const c of lessons.CHAPTERS) if (c.id < 6) { c.levels.forEach((i) => before.add(i)); if (c.boss) before.add(c.boss); }
  assert.equal(lessons.nextJob(all, (id) => before.has(id)), ch(6).levels[0]);
});

test('E at the bench resumes the job rather than opening the map', () => {
  const view = readFileSync(new URL('../js/world-view.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  assert.match(view, /prop\.use === 'bench'\) S\.actions\.run\('to-bench'\)/);
  assert.match(app, /actions\.register\('to-bench'/);
});
