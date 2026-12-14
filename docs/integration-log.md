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

## 2026-12-14 02:15 - after the first wave, main at 4b10e52 (#212)

- About 20 PRs landed (#182 to #212). 1,256 tests pass, smoke passes, play-through
  passes, 61 fps in every room on both saves.
- #211 merged with conflict markers in js/mystery-ui.js and the game did not boot;
  #212 (mystery thread) removed them and added test/no-conflict-markers.test.mjs. Merged.
- Fixed here (things two features put in the same place):
  - The shed threw "prop is not defined" for every player: #209's "Ask where to look"
    hunk had landed in `shed()` instead of `talk()` in js/world-view.js, so the swab tip
    never showed either. Moved into `talk()`.
  - The frosted freezer-box note (explore) lay on the cold room's heat-shock bath; moved
    to 12,6 by the freezers.
  - The mystery's lantern-night rubbing lay under the festival stand, which is out on
    exactly that night; moved to 6,23 beside the Glow Stones it is a rubbing of.
  - The allotments were solid at 57,13, an invisible wall left behind when they moved
    to 64,12; now solid under their drawing. The allotment swab spot moved off the beds
    to 65,14.
- New invariant tests: floor finds (notes, mystery finds, swab spots) never share a
  tile with each other or a usable prop; a prop's solid footprint sits under its
  drawing.

## 2026-12-14 04:35 - app.js ceiling, main at a340ae2 (#227)

- Main went red at about 04:25: js/app.js reached 3802 lines against its 3793 ceiling
  after #218/#219/#221, which turned every open PR's CI red. #227 moved the SBOL glyph
  table and SVG helper into js/glyphs.js; app.js is 3679 and APP_MAX follows it down.
  Any PR that adds lines to app.js now has to move as many out.
- The play-through now reads each room as dressed (`Splice.worldView.props()`: its own
  props plus notes, mystery finds, swab spots, people and decor) and fails on two usable
  things sharing a tile. It also plays the late save on each of the four festival days,
  by day and after dark (campus, hall, lab, greenhouse). All pass: 1,336 tests, smoke,
  play-through, 61 fps everywhere.

## 2026-12-14 05:40 - corkboard word budget

- Decision while Felix is away (coordinator): keep rule 10 as it is and shorten the
  corkboard's lines. New `Splice.words.CORK` / `corkLine()`: one line per level, sized
  so the chapter heading plus the line keep to 12 words (chapter 7's long title leaves
  five). The bench's goal strip keeps the longer GOALS lines. Shut lines shortened too
  ("Pass the one before.", "Needs 20 stars. You have 12.", "After the chapter 6
  finale."). The board's opening line now fits beside its title, and the star total
  hides while it is 0.
- New test in test/integration.test.mjs holds every heading + line pair to the budget.
  The play-through now points at every card on the board and fails on any panel over
  12 words (it was a warning). `RUNS=fresh,late` picks runs.

## 2026-12-14 06:10 - quiet hour, joining features up

- No merges since #244. 1,566 tests, smoke and play-through green.
- Fourteen document events had no listener. Most are fine as seams, but three are
  moments the scrapbook (#220) should keep, so it now listens for them: a new strain
  bottled from the terrarium ('splice:terrarium-bottle', which now carries the
  strain's name), a written genome that divides ('splice:genome'), and graduation
  ('splice:graduated', kept like a promotion).
- Still unheard, left as seams: 'splice:phage', 'splice:plate', 'splice:swim',
  'splice:season', 'splice:terrarium'.

## 2026-12-14 14:55 - the biology swarm, guarded

- Five engine threads merged in one afternoon: #247 (single cells, bursts, lineage),
  #248 (growth laws, food, the flask), #249 (maturation: protein first, light later),
  #250 (the plate reader, tubes, histograms), #251 (circuits evolve and break), plus
  #252 (the family tree). Main was checked after each: 1,597 -> 1,632 -> 1,666 -> 1,700
  tests, and the play-through run again on every new head. Nothing merged red.
- One real clash, caught before it landed: #251 and chapter nine (#248) both took level
  45. In LESSONS it was a duplicate id; in story.js the second `45:` briefings key
  silently won, which failed 'an idea is introduced once' and 'briefings accumulate'.
  The evolution thread renumbered its level to 48 (lessons, chapter six, story, CORK,
  the passage check) and rebased. The lessons.js module signature also needed both
  modules at once: factory(engine, parts, metabolism, physiology, lineage).
- New: tools/benches.mjs. The play-through plays a level and walks the rooms, but never
  opened the panels these features hang off the Splice.app seam, so five new benches
  could all have been broken with every test green. It seeds a late save, runs a level,
  then opens the assay plate, the mother machine and the shaker, and checks the
  cost-of-the-cell strip drew, failing on an empty panel or a console error. Add a
  check to it whenever a feature adds a panel with its own open().
- Final state of main (e549f4e): 1,700 tests, play-through green at 60-61 fps in every
  room and on every festival day and night, benches check green, app.js 3,638 on its
  ceiling of 3,638, every level in a chapter and carrying a CORK line, every new file
  under 800 lines.
