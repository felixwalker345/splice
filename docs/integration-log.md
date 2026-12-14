# Integration log

Running notes from the integration QA thread while many features land on main at once
(the night of 2026-12-14). Each entry: what main was, what was checked, what broke, what
was fixed and where. Newest at the bottom.

How to check main:

- `node --test` - the unit suite, including `test/integration.test.mjs` (prop ids,
  props in bounds, two usable props on one tile, shortcut keys).
- `node tools/smoke.mjs` - quick browser check CI runs: level 1 in Chromium.
- `node tools/integration.mjs` - slow browser play-through: a fresh save, a late save
  (start of the last chapter) and an unversioned old save. Enters every room, uses every
  prop once, measures each room's frame rate, checks the save version stamp
  (`js/migrate.js`) and that stars survive a reload. Screenshots in `integration-shots/`.

## 2026-12-14 01:45 - baseline, main at e52b9d4 (#181)

- 1,064 tests pass. Smoke passes. Integration play-through passes: 17 rooms, every prop
  used, 61 fps everywhere (headless Chromium, 1280x800), fresh and old saves stamped
  with save version 1.
- Added `tools/integration.mjs`, `test/integration.test.mjs` and this log.
- Found, not fixed (a writing job, not a code one): the corkboard's chapter panel shows
  its heading plus the pointed card's goal line, and for 40 of 40 levels that pair is
  14 to 19 words, over the 12-word budget (rule 10). The smoke test only passes because
  it reads the panel before any card is pointed at. Either the goal lines get shorter
  (about 6 words) or rule 10 counts the heading and the goal line as two notes. Left
  for Felix / the stranger-test thread; the play-through reports it as a warning.
- Two solid footprints overlap on the campus (range-east and porch-east, tiles 47,17
  and 47,18). Harmless: both are solid, nothing is used there.
