import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/*
 * A merge conflict left in a shipped file is a blank screen: the browser stops at the
 * first <<<<<<< and nothing after it runs. Unit tests do not catch it in a file the
 * tests never require, so this looks at everything the page loads.
 */
test('no file the game ships still has merge conflict markers in it', () => {
  const dirs = ['js', 'css', 'test', 'tools'];
  const files = ['index.html'];
  for (const dir of dirs) {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (/\.(m?js|css|html)$/.test(name)) files.push(join(dir, name));
    }
  }
  const bad = files.filter((f) => /^(<{7}|={7}|>{7})( |$)/m.test(readFileSync(join(ROOT, f), 'utf8')));
  assert.deepEqual(bad, [], 'conflict markers left in: ' + bad.join(', '));
});
