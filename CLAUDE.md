# Splice

Drag genetic parts onto a strand of DNA and watch the cell respond. That is the whole game.

Read `docs/rules.md` before changing anything, and `docs/later.md` for parked ideas.

- `js/engine.js`, `js/parts.js`, `js/metabolism.js`, `js/physiology.js` and `js/editor.js`
  are pure: no `window`, no `document`, and tests assert it. The maths lives there.
- `js/goals.js` is pure too: the six goals, each one running the circuit itself.
- `js/core.js` is the screen only, and holds no simulation maths of its own.
- `assets/art/` is written by `tools/art/desk_sprites.py`. Change the script, re-run it,
  and do not edit the PNGs by hand.
- Labels are everyday words ("Milk-sugar switch"), with the lab name in small print.
  `docs/science.md` explains the science and says what the model does not do.
- Tests: `node --test`. Browser check: `node tools/smoke.mjs` (needs Playwright).
- The game was stripped back to this core on 2026-12-20. Do not bring old systems back
  without asking Felix; the old game is at commit `17f7070`.
