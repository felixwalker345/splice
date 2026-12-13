# Art list

A running list of every sprite and room still to draw or texture for the SpriteCook pass.
Each piece needs Felix's approval before it goes in (docs/rules.md).

- **Adding:** when you greybox something, add it here in the same commit.
- **Ticking off:** tick it when its approved art is merged.
- **Sizes** are in room tiles (16 px). Art is drawn at 24 px a tile (docs/art-style.md).

## Campus buildings that are greyboxes (no art yet)

The `grey` props in js/world.js.

- [ ] Professors' lodgings, 12 x 5: a row of windows, one lit per rank reached. The code lights them, so the sprite needs window slots.
- [ ] Chapel, 7 x 5. It has a bell tower and keeps the hours.
- [ ] Dining hall, 5 x 10. The event stand goes up at its south door.
- [ ] Porters' lodge, 4 x 3: a gatehouse beside the arch.
- [ ] College range, west side, 7 x 3.
- [ ] College range, east side, 5 x 3.
- [ ] Buttery, 6 x 3: a cafe.
- [ ] Boathouse, 4 x 3, on the river bank.

## Campus pieces with placeholder or out-of-date art

- [ ] Hedge: the outline is tile-blocky and wants an autotile set.
- [ ] Signpost: still says LAB and POND, with arrows from the old layout. It should point to the quad, the gate and the Backs.
- [ ] Quad lawns: plain grass for now. They want mown stripes.
- [ ] Punts on the river, by the boathouse (new).

## Rooms not built yet

- [ ] Library interior (opens with a grant).
- [ ] Greenhouse interior (opens with a grant).

## Rooms with older art

These have the hand-coded v4 art. Redo them only if the SpriteCook style replaces it.

- [ ] The lab
- [ ] The corridor
- [ ] Your own bench
- [ ] The cold room
- [ ] The teaching room
- [ ] The culture room
- [ ] The corner office
- [ ] Campus ground: grass, paths, river, soil

## People and creatures

- [ ] People: Felix wants to revisit them.
- [ ] Pets.

## Interface

- [ ] Part icons: drawer tabs, bricks and the construct strip (also noted in docs/later.md).

### Buttons

- [ ] Main action button: Run, To the bench and Start (`.btn-run`), with normal, hover, pressed and disabled states.
- [ ] Standard and small buttons (`.btn`, `.btn-small`), the quiet text-like button (`.btn-quiet`) and the "Why?" link.
- [ ] Tabs: Cell, Creature, Dish and Collection; the drawer's role tabs; the map's chapter tabs.
- [ ] Toggles and dials: the reagent rack switches and the dish's sliders.
- [ ] The key-cap chips in hints (E, F, Esc, WASD).

### Workbench panels

- [ ] The bench surface behind everything: wood with a brick wall above it.
- [ ] Parts drawer panel, with its role tabs and the Start, Volume, Make, Stop card at the foot.
- [ ] Goal strip: the level name, goal rows with ticks, and the Full brief drop-down.
- [ ] Construct mat (Your construct), with the load meter and the run messages box under it.
- [ ] Results panel frame: Cell, Creature, Dish and Collection views, plus the replay bar.
- [ ] Reagent rack and The dish is in, with their switches and sliders.
- [ ] Top bar: logo plate, Back to the room, coin chip, rank and XP bar, and the Plain words / Lab words switch.
- [ ] Brick cards in the drawer and on the construct, one colour per role.

### Pop-ups

- [ ] The pop-up box frame (`.notice`): briefings, level passed, story scenes, promotions. It needs a 9-slice frame.
- [ ] Toasts (`.onb-toast` and the lab toasts) at the top of the screen.
- [ ] The small "Why?" and cell-talk speech bubbles (`.term-pop`).
- [ ] Dialogs: settings, shop, lab book and grants (`dialog`).
- [ ] The world hint bar and the decorating tray (`.world-decor`).
