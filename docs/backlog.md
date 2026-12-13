# Backlog

Ranked list of what is weakest in Splice, from a critic's play-through on 2026-12-13
(fresh save to level 1 by hand, then seeded saves for a returning Professor at chapter 6
and for level 30). Judged as a game director and as a biologist, against docs/rules.md.

Each line: **what** · impact / effort · owner · why. Impact and effort are H/M/L.
Owner names the thread that holds that area today; "open" means nobody does. Ranked by
impact over effort, so a cheap fix with real reach sits above a big one.

When an item is done, strike it through with the PR number. New findings go at the end
of their tier with a date; re-rank when a tier fills.

## Open now (2026-12-13 evening)

In order: 5 (the late bench, BioBricks core thread), 8 (words on the level cards). Everything else above the line is done.

## Top five

1. ~~**The game is silent on a first visit.**~~ Fixed alongside this file (PR below): effects now start on. · H / XS · open · Every sound effect was muted by default, and the title screen's only switch turned on music, not effects; the mute switch lived behind the radio in settings. Rule 11 (every action answers) failed for every new player.
2. ~~**The story ends at chapter four, then the game keeps going.**~~ Done (PRs #141, #142, #143): beats for chapters five to seven and both late finales, the ending moved to 106; re-played 2026-12-13. · H / M · open · `arc-ui.js` treats boss 104 as the last boss: the open day and the "kept" epilogue play there, then chapters five to seven (14 levels and bosses 105 and 106) run after the ending with no beats, no scenes and no reason. Needs beats for chapter 6 and 7 openings, both bosses, and a real ending moved to 106; the chapter-four ending becomes a midpoint.
3. ~~**A returning player has no "what next".**~~ Fixed in PR #139: E at the bench resumes the job; the hint line and a badge on the bench name the next one. · H / S · menus / campus · The walking hint hides once XP is above 0, the room has no goal or HUD, and pressing E at the bench opens the chapter corkboard instead of the level you were on. Coming back at chapter six, the room is identical to day one and nothing says where to go. Add one in-world pointer to the next job (the bench glows, a note on the corkboard) and let E at the bench resume the current level.
4. ~~**Late game pays into an empty purse.**~~ Fixed in PRs #144 (Head of Department and Dean wait for their finales) and the late shop PR (1,000 coins of rank-only decorations). Grant funding left over: fixed in PR #151 (campus £195k -> £283k, the last piece is chapter seven's, about £4k spare). · H / M · open · docs/economy.md's curve stops at chapter 4/5 and ranks top out at Dean (7,200 XP), which a typical player reaches around chapter six. Chapters six and seven give XP and coins with nothing left to buy or reach. Extend the model and its test to chapter seven, then add a late sink (campus upgrades, the rank rooms) instead of a new currency (rule 12).
5. **The bench does not scale to the late levels.** Mostly done: drawer families (PR 138), the other strain shown (PR 140), living cell to level 34 (PR 149). Left, seen at level 30 on 2026-12-13: six role icons still crowd the drawer header, and three goals each carry a Set up button. · H / M · BioBricks core · At level 30 the drawer squeezes six role icons into the header, part names are cut ("Always-on,"), three goals with three "Set up" buttons fill the brief, and a "two strains in one flask" level still shows one strip and one cell. Late chapters need the same calm pass level 1 got.

## High impact

6. ~~**Levels are passed before the run is shown.**~~ Fixed (PR 147): the verdict waits for the fill; re-played, the pass lands at minute 240. · H / S · cell + levels 2-10 · On level 1 the goals tick and Next Level appears at minute 163 of 240 while the cell still reads 317 AU and the report says 937. Hold the verdict until the replay ends (or the player skips), so the win lands with the glow.
7. ~~**Only five generated sound effects for the whole bench.**~~ Fixed (PR 153): any control whose screen plays no sound gets the press, and a screen's own sound is never doubled. Real CC0 samples are still wanted, but kenney.nl refuses scripted downloads from here. · H / S · open · place, press, remove, error, success are square-wave beeps; drawer tabs, Why?, tutorial, setup, cell-talk, profile and quest screens make no sound at all (no `audio.play` in drawer.js, bench-layout.js, why.js, tutorial.js, setup.js, cell-talk.js, profile-ui.js, quests-ui.js, friends-ui.js, arc-ui.js). kenney.nl is now on the network allowlist, so a CC0 UI pack can replace them (assets/sfx/README.md explains why it was empty).
8. ~~**No screen meets the 12-word budget outside the bench.**~~ Fixed for the corkboard: cards show number, title and stars only; one line under the chapter name shows the goal of the next job or the card you point at; rank blurb and sandbox line gone (about 185 words down to under 90, 31-40 outside buttons). tools/smoke.mjs now fails if any pinned note or card tops 12 words. The creator, briefings and level 30's brief were not part of this pass. · M / M · menus · The chapter corkboard shows about 150 words (bench, rank, sandbox, daily panels plus every level card); the creator, briefings and level 30's brief are all well over. The rule-10 test only counts bench headlines. Extend the counter to the map and pop-ups, then cut.
9. ~~**No browser smoke test in CI.**~~ Fixed (PR 152): `tools/smoke.mjs` plays level 1 in Chromium in CI and uploads screenshots. · M / S · open · CI runs `node --test` only; the 30-odd UI files are never loaded in a browser there, though rule 17 asks for a screenshot from "the browser smoke test". One Playwright job that boots, makes a scientist, opens level 1, builds and runs it, and fails on any console error would catch most regressions.
10. ~~**Science: E. coli drawn with one polar flagellum.**~~ Fixed (PR 148): flagella all round the body. · M / XS · cell + levels 2-10 · E. coli is peritrichous (flagella all round the body). A single tail at one pole reads as Vibrio or Pseudomonas, and the cell is the game's main image.

## Medium

11. ~~**"Load on the cell" and "Block N in hand" show on level 1.**~~ Fixed (PR 141): the load meter was already hidden; the selection count now waits for level 2, leaving a Delete button that says what it does. · M / XS · BioBricks core · Two unexplained readouts appear after the first placement; memory says PR 93 hid the load meter at level 1, so this may be a regression.
12. ~~**Settings are only reachable from the radio in the room.**~~ Fixed (PR 154): a cog in the header opens settings from the bench and the map. · M / S · menus · No key, no button on the bench or map. Colour-safe and calm-motion modes exist but a player who needs them has to find a radio first. Add a cog to the header and a key (Esc menu).
13. ~~**The run report is cut off mid-sentence.**~~ Fixed (PR 141): the slip grows to hold the verdict (up to 108 px) instead of clipping at a fixed 60. · M / XS · BioBricks core · "GFP settles at 937 AU after 240 minutes, which reads as" is clipped in its box at 1280x800.
14. ~~**First load is 8.2 MB in 113 requests with no loading screen.**~~ Mostly fixed (PR 156): sprites load as PNGs over http (8.3 -> 6.9 MB, heap 31 -> 15 MB). What is left is the art itself: props.png is 1.8 MB with 237k colours, a palette decision for the art thread. · M / S · art · Fine on broadband, slow on a school network or phone hotspot (GitHub Pages). Pack the world sprites into an atlas and run them through a lossless PNG squeeze; show a progress bar while they load.
15. ~~**Plain words / Lab words sits on every screen, unexplained.**~~ Fixed (PR 154): the switch moved into settings, with one line on what each does. · M / XS · menus · A permanent two-button toggle in the header with no hint of what changes. Move it to settings, or explain it once with a Why?.
16. ~~**The corkboard's left column overflows.**~~ Fixed (PR 155): the sandbox and daily notes are one line each, and the column fits. · L / XS · menus · At 1280x800 with the daily puzzle open, its button is clipped at the bottom edge.

## Low

17. ~~**The creator previews the pet from behind.**~~ Fixed elsewhere: the creator shows the new front-facing cat. · L / XS · art · The cat in "Your scientist" is its back view, an orange blob with ears; show the front.
18. ~~**Chapters six and seven open together.**~~ Fixed (PR 155): chapter seven also waits for chapter six's finale (`after: 105`). · L / XS · open · Both are star-gated (36 and 48) and chapters one to four alone give 72 stars, so a player finishing chapter four sees both unlocked at once with no hint which comes first. Either gate seven on six's finale or say on the tab that six comes first.
19. ~~**Old saves meet the character creator again.**~~ Fixed (PR 155): a returning player reads "New: choose how you look." · L / XS · menus · A save with progress but no look key (anyone from before the creator) is sent through "Your scientist" as if new. Fine, but greet them: "New: choose how you look".

## Found on the re-play (2026-12-13, evening)

20. ~~**The pixel font's 9 reads as a 3.**~~ Fixed (PR below): label digits come from Jersey 10 via a unicode-range face. · M / S · art · On the cell readout, "GFP 937 AU" reads as "337" at 1280x800, next to a goal that says 937. Numbers are the score; a digit that misreads is a real problem. Fix the 9 glyph or use the body font for figures.

## Checked and fine

- 60 fps on the title, walking in the room, and the bench; 31 MB heap; no console errors on any path played.
- Hands on a part within about 4 seconds of reaching level 1, well inside rule 9's 30 seconds.
- The 956 unit tests pass in about 12 seconds, and CI now also plays level 1 in a browser.
- Re-play 2026-12-13 evening: a chapter six scene plays when level 24 opens, E at the bench resumes the job, and the room names the next one.
