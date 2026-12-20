/* The screen's own checks: every part it offers is real, and every file it loads exists. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const parts = require('../js/parts.js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const core = readFileSync(join(root, 'js', 'core.js'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');

test('every part in the tray exists in the parts library', () => {
  const tray = core.match(/const TRAY = \[[\s\S]*?\n  \];/)[0];
  /* Each row is [heading, what it says, [part ids]]; only the last holds parts. */
  const partIds = [...tray.matchAll(/\[([^[\]]*)\]\]/g)]
    .flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((n) => n[1]));
  assert.ok(partIds.length > 10, 'the tray should be worth opening');
  for (const id of partIds) assert.ok(parts.getPart(id), id + ' is not a part');
});

test('every chemical button is a real inducer', () => {
  const line = core.match(/const CHEMS = \[([^\]]*)\]/)[1];
  for (const m of line.matchAll(/'([^']+)'/g)) assert.ok(parts.INDUCERS[m[1]], m[1] + ' is not an inducer');
});

test('the page loads only files that exist', () => {
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.ok(existsSync(join(root, m[1])), m[1] + ' is missing');
  }
});

test('the screen asks the engine for the maths, it does not do its own', () => {
  assert.ok(!/Math\.exp|\*\s*dt|kdp/.test(core), 'core.js should hold no simulation maths');
  for (const call of ['engine.simulate', 'engine.validate', 'engine.insertAt', 'engine.removeAt']) {
    assert.ok(core.includes(call), 'core.js should use ' + call);
  }
});
