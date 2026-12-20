# Splice

Drag genetic parts onto a strand of DNA and watch the cell respond. That is the whole game.

Read `docs/rules.md` before changing anything, and `docs/later.md` for parked ideas.

- `js/engine.js`, `js/parts.js`, `js/metabolism.js`, `js/physiology.js` and `js/editor.js`
  are pure: no `window`, no `document`, and tests assert it. The maths lives there.
- `js/core.js` is the screen only, and holds no simulation maths of its own.
- Tests: `node --test`. Browser check: `node tools/smoke.mjs` (needs Playwright).
- The game was stripped back to this core on 2026-12-20. Do not bring old systems back
  without asking Felix; the old game is at commit `17f7070`.
