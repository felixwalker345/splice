/*
 * Tests for the missed-goal lines after a run (js/report.js). Run with:  node --test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const report = require('../js/report.js');
const lessons = require('../js/lessons.js');

const level1 = lessons.lessonById(1);

test('a missed goal is named, with what the run read for it', () => {
  const ctx = { result: { final: { GFP: 182.4 } }, onAbove: 300, validation: { errors: [], warnings: [] } };
  const lines = report.missedLines(level1.objectives, ctx, () => false);
  const glow = lines.find((l) => /green glow above 300 AU/.test(l.text));
  assert.ok(glow, JSON.stringify(lines));
  assert.equal(glow.text, 'Not yet: green glow above 300 AU. This run: 182 AU.');
});

test('a goal met now, or met on an earlier run, is not mentioned', () => {
  const ctx = { result: { final: { GFP: 900 } }, onAbove: 300, validation: { errors: [], warnings: [] } };
  const lines = report.missedLines(level1.objectives, ctx, () => false);
  assert.ok(!lines.some((l) => /green glow/.test(l.text)));
  const none = report.missedLines(level1.objectives, { result: null, onAbove: 300 }, () => true);
  assert.equal(none.length, 0);
});

test('the lines report and never advise', () => {
  const ctx = { result: { final: { GFP: 10 } }, onAbove: 300, validation: { errors: [], warnings: [] } };
  for (const l of report.missedLines(level1.objectives, ctx, () => false)) {
    assert.match(l.text, /^Not yet: /);
    assert.doesNotMatch(l.text, /\b(try|should|add|remove|swap|because)\b/i);
  }
});

test('a goal that cannot be shown yet is left out', () => {
  const ctx = { result: { final: { GFP: 10 } }, onAbove: 300 };
  assert.equal(report.missedLines(level1.objectives, ctx, () => false, () => false).length, 0);
});
