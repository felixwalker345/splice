/*
 * The names the game registers with js/actions.js, read from the source, so tests can
 * check that a prop or a gate names something that opens. Not a test file itself.
 */
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../js/', import.meta.url);
const names = new Set();
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.js')) continue;
  const src = readFileSync(new URL(file, dir), 'utf8');
  for (const m of src.matchAll(/(?:actions\.register|wireDialog)\('([a-z-]+)'/g)) names.add(m[1]);
}
export default names;
