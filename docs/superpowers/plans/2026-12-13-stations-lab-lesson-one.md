# Stations lab — lesson one Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build lesson one of the stations lab — four stations in the main room, parts as shaped pieces in drawers on a DNA rail, a living animated cell at the scope, Mirren and Ode — playable behind a switch, with the existing lab untouched when the switch is off.

**Architecture:** Two new pure modules (`js/stations.js` for the rail, roles, sample and station graph; `js/firstday.js` for the lesson script) plus one DOM module (`js/station-view.js`) that draws each station's close-up on the existing world canvas. `js/world-view.js` gains a camera focus mode so walking up to a station zooms in instead of opening a panel. The simulation (`js/engine.js`) is untouched and consumed as it is today.

**Tech Stack:** Vanilla JS, no build and no dependencies; `Splice` global namespace plus `module.exports`; `node --test` for tests; the Python art pipeline in `tools/art/`.

**Spec:** `docs/superpowers/specs/2026-12-13-stations-lab-design.md`

## Global Constraints

- Vanilla JS, no build step, no dependencies. Files register on the global `Splice` namespace **and** `module.exports`; never ES modules (the game is opened over `file://` as well as http).
- `js/engine.js` and `js/parts.js` stay pure and unchanged by this plan. New pure modules (`js/stations.js`, `js/firstday.js`) must not touch `document`, `window` or `localStorage`; a test asserts this, following `test/lab.test.mjs`.
- Every new storage key must be added to `PLAYER_KEYS` or `DEVICE_KEYS` in `js/profiles.js` or `test/profiles.test.mjs` fails.
- Any new single-key shortcut must not clash; `test/settings.test.mjs` enforces this.
- Only the 128-colour palette in `tools/art/v4.py` and the CSS `:root` palette may be used; `test/pixelart.test.mjs` bans any other hex.
- Art is drawn natively at 24px tiles (1.5 art px per 16px room px), no upscaling, and every sprite gets the v4 finishing layer in `docs/art-style.md`: coloured selout, cast shadow, contact shadow, screws/labels/glints, top-left light.
- British spelling throughout, in code and copy.
- The switch is off by default. With it off, nothing about the current game changes.
- No mechanism may depend on a hand-picked list of part ids. Roles derive from `parts.TYPE_ORDER`.
- Run `node --test` before each commit; every task leaves the suite green.

## Review Focus

1. A part whose `type` is not one of the four lesson-one roles (`tune`, `guide`, `site`, `tag`) must still get a shape and a drawer rather than crashing the bench — pinned in Task 1.
2. An empty rail, and a rail holding only a promoter, must both be describable and simulatable without throwing — pinned in Task 2.
3. Carrying a sample to the wrong station must be refused with Mirren's line, not silently accepted — pinned in Task 2.
4. Reloading mid-lesson must restore the beat, the rail and the carried sample, not drop the player into a half-finished room — pinned in Task 3.
5. A window narrower than the zoomed station surface must letterbox rather than clip the drawers out of reach — pinned in Task 6.

---

### Task 1: Roles and the rail

**Files:**
- Create: `js/stations.js`
- Test: `test/stations.test.mjs`

**Interfaces:**
- Consumes: `parts.PARTS`, `parts.TYPE_ORDER`, `parts.getPart` from `js/parts.js`.
- Produces: `stations.ROLES`, `stations.roleOf(partId) -> string`, `stations.shapeOf(role) -> string`, `stations.drawers({unlocked}) -> [{role, label, parts, shut}]`, `stations.canPlace(rail, partId, index) -> {ok, why}`, `stations.place(rail, partId, index) -> rail`, `stations.lift(rail, index) -> rail`.

- [ ] **Step 1: Write the failing test**

```js
test('every part type has a role and a shape', () => {
  for (const type of parts.TYPE_ORDER) {
    const role = stations.ROLE_OF_TYPE[type];
    assert.ok(role, type + ' has no role');
    assert.ok(stations.shapeOf(role), role + ' has no shape');
  }
});

test('every part in the library has a role', () => {
  for (const p of parts.PARTS) assert.ok(stations.roleOf(p.id), p.id);
});

test('the rail refuses a gene before its promoter', () => {
  const rail = stations.place([], 'J23119', 0);
  assert.equal(stations.canPlace(rail, 'GFP', 0).ok, false);
  assert.equal(stations.canPlace(rail, 'GFP', 1).ok, true);
});

test('a drawer whose role has no unlocked parts is shut and unlabelled', () => {
  const d = stations.drawers({ unlocked: ['J23119'] }).find((x) => x.role === 'make');
  assert.equal(d.shut, true);
  assert.equal(d.label, null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/stations.test.mjs`
Expected: FAIL — `js/stations.js` does not exist.

- [ ] **Step 3: Implement `js/stations.js`**

Follow the module shape at the top of `js/editor.js` (IIFE registering on `Splice` and `module.exports`). `ROLE_OF_TYPE` maps all eight entries of `parts.TYPE_ORDER` to roles: `promoter → 'start'`, `rbs` and `tune → 'loud'`, `cds` and `guide → 'make'`, `terminator → 'stop'`, `site` and `tag → 'mark'`. `shapeOf` returns one of `'tab' | 'knob' | 'block' | 'cap' | 'flag'`. `canPlace` enforces role order `start, loud?, make, stop` by comparing role positions, and returns `{ok: false, why: 'A gene cannot come before its starter.'}` style reasons in British English.

- [ ] **Step 4: Run tests**

Run: `node --test test/stations.test.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add js/stations.js test/stations.test.mjs
git commit -m "Stations: part roles, shapes and the rail's placement rules"
```

---

### Task 2: The sample, the stations and carrying

**Files:**
- Modify: `js/stations.js`
- Test: `test/stations.test.mjs`

**Interfaces:**
- Consumes: Task 1's rail functions.
- Produces: `stations.STATIONS` (`['bench','conditions','incubator','scope']`), `stations.newRun() -> run`, `stations.seal(run) -> run` (rail becomes a carried tube), `stations.incubate(run) -> run` (tube becomes a sample), `stations.accepts(run, station) -> {ok, why}`, `stations.describe(run) -> string`.

- [ ] **Step 1: Write the failing test**

```js
test('an empty rail describes itself and never throws', () => {
  assert.equal(typeof stations.describe(stations.newRun()), 'string');
});

test('a tube cannot be taken to the scope before the incubator', () => {
  const run = stations.seal(stations.place(stations.newRun(), 'J23119', 0));
  const got = stations.accepts(run, 'scope');
  assert.equal(got.ok, false);
  assert.match(got.why, /warm box/);
});

test('sealing fits a default RBS in front of every gene', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.place(run, 'GFP', 1);
  run = stations.place(run, 'B0015', 2);
  const ids = stations.seal(run).ids;
  assert.deepEqual(ids, ['J23119', 'B0034', 'GFP', 'B0015']);
  assert.equal(engine.validate(engine.parse(ids)).problems.length, 0);
});

test('an incubated sample is accepted at the scope', () => {
  let run = stations.place(stations.newRun(), 'J23119', 0);
  run = stations.incubate(stations.seal(run));
  assert.equal(stations.accepts(run, 'scope').ok, true);
});
```

- [ ] **Step 2: Run test to verify it fails.** Expected: FAIL — `stations.seal is not a function`.

- [ ] **Step 3: Implement the run lifecycle in `js/stations.js`.** A run is `{rail, stage: 'building'|'sealed'|'living', ids}`. `accepts` returns Mirren's wording for a refusal ("I think it goes in the warm box first?"). `newRun` must tolerate an empty rail everywhere.

The spec's RBS decision lives here: a gene piece on the rail carries its RBS invisibly, so `seal` inserts `DEFAULT_RBS = 'B0034'` in front of each `make` piece that has no `loud` piece before it. That is what keeps `engine.validate` free of `cds-without-rbs` while the player has only been taught three ideas. When the volume knob is revealed in a later lesson, a `loud` piece the player places suppresses the default — no engine change, and the rail is the only thing that knows.

- [ ] **Step 4: Run tests.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add js/stations.js test/stations.test.mjs
git commit -m "Stations: the run lifecycle and what each station accepts"
```

---

### Task 3: The first-day script

**Files:**
- Create: `js/firstday.js`
- Test: `test/firstday.test.mjs`

**Interfaces:**
- Consumes: `stations.accepts`, `stations.roleOf`.
- Produces: `firstday.BEATS`, `firstday.start(saved) -> state`, `firstday.advance(state, event) -> state`, `firstday.visible(state) -> {drawers, stations, lines, note}`, `firstday.nudge(state, idleSeconds) -> string|null`, `firstday.save(state) -> plain`, `firstday.done(state) -> boolean`.

The beats, lines and the note's wording are fixed by the spec's "Lesson one, beat by beat" section and must be copied from it verbatim.

- [ ] **Step 1: Write the failing test**

```js
test('only the starter drawer is open on the first beat', () => {
  const v = firstday.visible(firstday.start(null));
  assert.deepEqual(v.drawers, ['start']);
  assert.deepEqual(v.stations, ['bench']);
});

test('the note gains its first tick when a gene joins a starter', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  s = firstday.advance(s, { kind: 'placed', role: 'make' });
  assert.equal(firstday.visible(s).note.ticked, 1);
});

test('a saved state restores the same beat', () => {
  let s = firstday.start(null);
  s = firstday.advance(s, { kind: 'placed', role: 'start' });
  assert.deepEqual(firstday.save(firstday.start(firstday.save(s))), firstday.save(s));
});

test('three nudges escalate from a hint to being told', () => {
  const s = firstday.start(null);
  assert.equal(firstday.nudge(s, 5), null);
  assert.ok(firstday.nudge(s, 20));
});
```

- [ ] **Step 2: Run test to verify it fails.** Expected: FAIL — module missing.

- [ ] **Step 3: Implement `js/firstday.js`.** `BEATS` is an ordered array of `{id, opens: {drawers, stations}, lines, note}`. `advance` takes events `placed`, `refused`, `sealed`, `incubated`, `looked`, `idle` and returns a new state, never mutating. `nudge` escalates after 20 seconds idle and tells outright on the third.

- [ ] **Step 4: Run tests.** Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add js/firstday.js test/firstday.test.mjs
git commit -m "Stations: the first-day lesson script"
```

---

### Task 4: The switch

**Files:**
- Modify: `js/profiles.js`, `js/settings.js`, `index.html`
- Test: `test/stations.test.mjs`, `test/profiles.test.mjs`

**Interfaces:**
- Produces: the device key `splice.stations.v1` and `Splice.stations.enabled() -> boolean`.

- [ ] **Step 1: Write the failing test**

```js
test('the stations key is registered as a device key', () => {
  assert.ok(profiles.DEVICE_KEYS.includes('splice.stations.v1'));
});
```

- [ ] **Step 2: Run test to verify it fails.** Expected: FAIL.

- [ ] **Step 3: Add the key and a "Try the new lab" checkbox** to the settings screen next to the existing tutorial restart button, defaulting to off. It is a device key, not a player key: it is a preview toggle, not part of a save.

- [ ] **Step 4: Run `node --test`.** Expected: PASS, whole suite green.

- [ ] **Step 5: Commit**

```bash
git add js/profiles.js js/settings.js index.html test/
git commit -m "Stations: a settings switch for the new lab, off by default"
```

---

### Task 5: The art

**Files:**
- Create: `tools/art/v5s.py`
- Modify: `tools/art/build.py`, `assets/world/` output, `js/world-art.js` (generated)
- Test: `test/pixelart.test.mjs`

Sprites needed: the five piece shapes in each role's colour; a drawer front shut and open; the open drawer's interior with pieces laid in it; the benchtop close-up surface with the DNA rail and its direction arrow; a tube, empty and full, both as a held item; the incubator's glass with something visible happening behind it; the scope's lamp lit.

Piece silhouettes follow the standard notation — a bent arrow for a starter, an arrow block for a gene, a T for a stop — drawn in our own palette and style, as the spec's "pieces and the shapes" section requires. Do not import glyph art.

- [ ] **Step 1: Write the failing test** — extend `test/pixelart.test.mjs` to assert every new sprite named in `props.json` exists in the atlas and uses only palette colours.
- [ ] **Step 2: Run it.** Expected: FAIL — sprites missing.
- [ ] **Step 3: Draw them** in `tools/art/v5s.py`, registered from `build.py`, then `python3 tools/art/build.py && node tools/build-world-art.mjs`. Every sprite gets the v4 finishing layer.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit** (do not commit `tools/art/__pycache__`).

```bash
git add tools/art/v5s.py tools/art/build.py assets/world js/world-art.js test/pixelart.test.mjs
git commit -m "Stations art: pieces, drawers, benchtop rail, tube and incubator glass"
```

---

### Task 6: Camera focus

**Files:**
- Modify: `js/world-view.js`, `js/world.js`
- Test: `test/world.test.mjs`

**Interfaces:**
- Produces: `worldView.focus(propId)` and `worldView.unfocus()`; props gain an optional `station` field naming which station they are.

- [ ] **Step 1: Write the failing test**

```js
test('the main lab has exactly the four stations', () => {
  const got = world.MAIN_LAB.props.filter((p) => p.station).map((p) => p.station).sort();
  assert.deepEqual(got, ['bench', 'conditions', 'incubator', 'scope']);
});

test('a station surface narrower than the window letterboxes rather than clips', () => {
  const v = world.stationView({ w: 320, h: 208 }, { w: 200, h: 400 });
  assert.ok(v.w <= 200 && v.h <= 400);
  assert.ok(v.x >= 0 && v.y >= 0);
});
```

- [ ] **Step 2: Run test to verify it fails.** Expected: FAIL.
- [ ] **Step 3: Add the `station` field to the bench, scope and incubator props and a new conditions-bench prop in `MAIN_LAB`; add `world.stationView(surface, window)` returning the letterboxed rect; in `world-view.js` add `focus`/`unfocus` easing the camera to that rect over about 300 ms and suppressing walking while focused.** With the switch off, `use` behaves exactly as it does now; with it on, a prop carrying `station` calls `focus` instead of `leave()`.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/world.js js/world-view.js test/world.test.mjs
git commit -m "Stations: four station props and a camera that moves in instead of a panel"
```

---

### Task 7: The design bench close-up

**Files:**
- Create: `js/station-view.js`, `css/stations.css`
- Modify: `index.html`
- Test: `test/stations.test.mjs`

**Interfaces:**
- Consumes: `stations.drawers`, `stations.canPlace`, `stations.place`, `firstday.visible`, `worldView.focus`.
- Produces: `stationView.open(station, run)`, `stationView.close()`, `stationView.state()` for tests.

- [ ] **Step 1: Write the failing test** — a DOM-free test on `stationView`'s pure helpers: `stationView.hitPiece(layout, x, y)` returns the piece under a point, and `stationView.slotAt(layout, x)` returns the rail index a drop lands in.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement the bench surface** drawn on the world canvas: drawer fronts along the top, the open drawer's pieces below, the rail across the middle with its direction arrow. Dragging a piece to the rail places it; a refused placement plays a dull thunk through `Splice.audio` and wobbles the piece, with no text. Locked drawers draw as shut fronts with no label.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/station-view.js css/stations.css index.html test/stations.test.mjs
git commit -m "Stations: the design bench close-up, drawers and the rail"
```

---

### Task 8: The note by the rail

**Files:**
- Modify: `js/station-view.js`, `js/firstday.js`
- Test: `test/firstday.test.mjs`

- [ ] **Step 1: Write the failing test** — `firstday.checkNote(state, outcomes)` ticks each line the moment its condition is true and never unticks a line once ticked.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement `checkNote` and draw the note** as a pinned slip beside the rail, its lines ticking with a small animation. No results pop-up, no objectives list, no star screen.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/firstday.js js/station-view.js test/firstday.test.mjs
git commit -m "Stations: the note by the rail ticks itself as the job comes true"
```

---

### Task 9: The incubator and the carried tube

**Files:**
- Modify: `js/station-view.js`, `js/world-view.js`
- Test: `test/stations.test.mjs`

- [ ] **Step 1: Write the failing test** — `stations.carry(run)` returns the sprite name of what is in the player's hands for each stage (`null`, `'tube'`, `'tube-live'`).
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement it:** lifting the rail seals the run, the tube draws in the player's hands as they walk, and the incubator's close-up shows the door closing, a warm hum through `Splice.audio`, something visible through the glass, and a sample to take out.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/stations.js js/station-view.js js/world-view.js test/stations.test.mjs
git commit -m "Stations: carry the tube, and the incubator that visibly does something"
```

---

### Task 10: The living cell

**Files:**
- Create: `js/cell-view.js`
- Modify: `js/station-view.js`
- Test: `test/stations.test.mjs`

**Interfaces:**
- Consumes: `engine.simulate(ids, options)` with `trace: true` (see `docs/superpowers/specs` and `js/app.js`'s existing replay use), `engine.outcomes`.
- Produces: `cellView.open(run)`, `cellView.ask(pieceIndex) -> string`, `cellView.tick(dt)`.

- [ ] **Step 1: Write the failing test**

```js
test('asking a piece says what it is doing now, in one line', () => {
  const line = cellView.ask(stateWithPromoterOn, 0);
  assert.ok(line.length < 90);
  assert.ok(!line.includes('\n'));
});

test('the first break is the earliest piece not doing its job', () => {
  assert.equal(cellView.firstBreak(stateWithShutPromoter), 0);
});
```

- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement the cell:** full-surface cell with the DNA loop inside drawn from the same piece sprites as the rail, promoters pulsing when active, beads streaming off an expressing gene, the cell's colour filling over about eight seconds rather than jumping. Always simulating — no run button. Clicking a piece calls `ask`; `firstBreak` drives the stuck highlight.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/cell-view.js js/station-view.js test/stations.test.mjs
git commit -m "Stations: the living cell at the scope, always running, askable"
```

---

### Task 11: Mirren, Ode and the end of the lesson

**Files:**
- Modify: `js/firstday.js`, `js/world.js`, `js/world-view.js`, `js/voices.js`
- Test: `test/firstday.test.mjs`, `test/voices.test.mjs`

- [ ] **Step 1: Write the failing test** — Mirren has a voice entry in `js/voices.js` and never speaks more than two lines at once; the corridor door is shut until `firstday.done(state)` is true.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement it:** Mirren stands at the bench as an NPC in `SPOTS`, her lines come from the beats, Ode enters for the payoff and looks down the scope before speaking, the dust sheet comes off the conditions bench, and the room's exit unlocks. Nothing on the campus opens.
- [ ] **Step 4: Run `node --test`.** Expected: PASS.
- [ ] **Step 5: Commit**

```bash
git add js/firstday.js js/world.js js/world-view.js js/voices.js test/
git commit -m "Stations: Mirren teaches it, Ode pays it off, the door opens"
```

---

### Task 12: Play it

**Files:**
- Create: `/mnt/project-files/stations-lab/slice/*.png`

- [ ] **Step 1: Serve and play.** `python3 -m http.server`, Playwright at 1280x800, switch on, walk the whole lesson from the taped door to the door opening.
- [ ] **Step 2: Screenshot each beat** at `deviceScaleFactor: 2` into `/mnt/project-files/stations-lab/slice/`.
- [ ] **Step 3: Check the console is clean** and that with the switch off the old lab is byte-for-byte the game it was.
- [ ] **Step 4: Run the full suite.** `node --test`. Expected: all green.
- [ ] **Step 5: Open the PR** with the screenshots linked, and report to Felix in the thread.

---

## Deliberately not in this plan

- **The walk stops being a tax.** The spec's rule that a passed station lets the sample follow you, and that you can reach back from the scope to change a piece, only matters once there is a second lesson to repeat. It is the first task of the next plan.
- **The conditions dials.** Lesson one only uncovers that bench; the dials themselves belong to lesson two.
- **The cut.** Folding the fifteen-odd systems to seven and collapsing the 34 levels to roughly eighteen jobs happens after Felix has played this slice and said the stations feel right. An inventory of what dies is written before anything is deleted.
