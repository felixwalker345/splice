/* The desk's pixel art: every sprite the stylesheet asks for exists. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'css', 'core.css'), 'utf8');

test('every image the stylesheet uses is in assets/', () => {
  const urls = [...css.matchAll(/url\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(urls.length > 10, 'the desk should be drawn');
  for (const u of urls) assert.ok(existsSync(join(root, 'css', u)), u + ' is missing (run python3 tools/art/desk_sprites.py)');
});
