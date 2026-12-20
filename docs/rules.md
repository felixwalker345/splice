# Splice rules

Agreed 2026-12-13, as a companion to the project PDR. These rules apply to every change, whoever makes it, people and coding assistants alike. Where older docs disagree (including docs/art-style.md and the stations design), these rules win.

Why they exist, in three lines:

1. The art is drawn by code. A rule makes the same mark everywhere; the last bit of detail is a pixel-by-pixel decision a script cannot make.
2. Fun and finish were being built at the same time, so nobody learned whether a loop was fun until a lot of art had been spent on it.
3. Systems were added faster than any one was finished.

## Art

> **Changed 2026-12-20 by Felix ("back to the pixel art python generated"):** the stripped-back game's pixel art is drawn by code, in `tools/art/desk_sprites.py`, which writes `assets/art/`. Rule 1 is lifted for it; change the script and re-run it rather than editing the PNGs. No SpriteCook credits are spent on it.

> **Changed 2026-12-13 01:10 by Felix ("replace for now"):** for now, sprites come from the SpriteCook plugin instead of being drawn by hand. Every sprite needs Felix's approval before it goes into the game. There is no rule against AI-generated assets. Rules 1, 4, 5 and 16 below are replaced by this until Felix says otherwise; code still packs atlases, checks the palette and tests.

1. **(Replaced for now, see the note above.) No script draws a sprite.** Code may pack atlases, check the palette, recolour and test. It may not place the pixels of a person, prop, tile or building. Every finished sprite is drawn by hand in Aseprite (or the free LibreSprite or Pixelorama). The drawing half of `tools/art/` is retired; the packing and palette checks stay.
2. **Decide who holds the pencil before phase one.** Felix draws, a commissioned pixel artist draws to a style sheet Felix writes, or the style changes to one code does well. If none is chosen, lower the bar on purpose rather than by drift.
3. **Procedural only where the subject is abstract.** The living cell, protein beads, glow, light through the incubator glass, weather and particles can stay code (canvas or shaders). People, props and places are hand-drawn.
4. **If hand-drawing, consider 16 px people** on the existing 24 px tiles. Decide once and write it in docs/art-style.md.
5. **One reference board per asset.** Before drawing, pin two or three shipped-game screenshots at the same scale. Judge the finished sprite beside them at 1x and 3x. References set the bar only; nothing is traced.
6. **Art is the last pass on a station, not the first** (see rule 7).

## Fun

7. **Greybox first.** Each station is built in flat boxes with placeholder sounds until a playtester enjoys it. Only then is it drawn. Each gate is two gates: "fun in grey", then "beautiful".
8. **The stranger test.** Every gate includes one person who has never seen a plasmid, playing with no help while Felix watches and says nothing. Note where they stop, what they say aloud, and whether they want to carry on. Felix's own play counts but cannot be the only test.
9. **Hands within 30 seconds.** A new player is touching something in the lab within 30 seconds of entering it.
10. **A word budget.** Outside dialogue, no screen shows more than 12 words at once. A test counts visible text in each station.
11. **Every action answers.** Each click, drop and refusal has a sound and a motion. No silent clicks, no instant state changes without a tween.

## Scope

12. **One in, one out.** No new system, meter, room or level type without deleting one. Full freeze on new features until phase three's cut is done.
13. **Delete, do not hide.** The hidden one-screen lab, the three sensors with no level, and the five events nobody listens to go now. Hidden code still has to be read, tested and reasoned about.
14. **Parked ideas go in [docs/later.md](later.md)**, never into code behind a flag nobody turns on.
15. **app.js only shrinks.** Stations code goes in new files under 800 lines each. Moving map and save code out of app.js is a precondition for phase one.

## Working with coding assistants

16. **(Replaced for now.) Assistants never draw art.** For now: assistants may make sprites with SpriteCook, and none goes into the game until Felix approves it.
17. **Show, then claim.** Any change a player can see comes with a screenshot from the browser smoke test before it is called done. Passing unit tests is not done; Felix playing it is.
18. **One task per session, from the plan.** A session that finds new work writes it into docs/later.md and stops, rather than building it.

## Science

19. **Use the real SBOL Visual glyphs, with credit.** The 2015 PLOS Biology paper releases the symbols under CC0; the later specifications (2.1 onwards) are CC BY 4.0. Credit them in CREDITS.md as CC BY 4.0 to be safe. This replaces the stations design's caution.
20. **Every part carries its source.** Each entry in js/parts.js names its Registry ID or paper.

## Roadmap changes

- **New phase zero:** choose the art route (rule 2), add these rules, split map and save code out of app.js, delete the hidden lab.
- **Phase one splits:** 1a is lesson one in greybox, passed by the stranger test; 1b is the same lesson drawn to the standard.
- **Stars become histograms** when the 34 levels collapse to 18 jobs in phase three.

Games to study before building any station: [docs/reference-games.md](reference-games.md).
