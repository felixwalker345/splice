# Art list

A running list of every sprite and room still to draw or texture for the SpriteCook pass.
Each piece needs Felix's approval before it goes in (docs/rules.md).

- **Adding:** when you greybox something, add it here in the same commit.
- **Ticking off:** tick it when its approved art is merged.
- **Sizes** are in room tiles (16 px). Art is drawn at 24 px a tile (docs/art-style.md).

## The campus, rebuilt from empty (2026-12-13)

The campus is being rebuilt one place at a time around the porters' lodge, which sets the scale:
buildings about 9 tiles wide, doors the height of a person. Step one is the way in.

- [x] Porters' lodge, 9 x 8 (SpriteCook).
- [x] Signpost (SpriteCook), blank boards for now.
- [x] Chapel, 8 x 9 (SpriteCook), on the quad's north side.
- [x] Buttery, 11 x 6 (SpriteCook), east of the lodge.
- [x] Boathouse, 9 x 8 (SpriteCook), on the river's north bank.
- [x] Dining hall, 22 x 9 (SpriteCook, three pieces joined), heading the quad.
- [x] Ivory tower, 3 x 12 (SpriteCook): the ranks.
- [x] Grass and gravel paths (SpriteCook tileset textures, cut to soft curves by tools/art/ground_tiles.py).
- [x] River water and bridge (SpriteCook). The towpath is gravel.
- [x] Quad lawn with mown stripes, gravel paths, founder's statue, benches, lampposts, bus stop, noticeboard (SpriteCook).
- [x] Lab building, 16 x 9 (SpriteCook, centre and two wings). Its door leads into the corridor.
- [x] Oak, willows, apple trees and the event stand (SpriteCook).
- [x] Campus hedge: SpriteCook pieces laid round the edge by tools/art/ground_tiles.py.
- [x] Domed arch (the gate), west and east ranges, wall and railing, library, punt (SpriteCook).

- [x] Botanic garden greenhouse, fellows' garden (shed, pond, Glow Stones) (SpriteCook).
- [x] Grant pieces: fountain and observatory (SpriteCook).
- [x] Allotments and the market stall (SpriteCook).
- [ ] Grant plot: roped-off ground with a sign, where an unfunded grant will stand. Greybox, drawn in code by world-view.js `drawPlot`.
- [x] The grants office: moved out of the corridor into a bursary in the ivory tower, with the bursar, her desk and a strongbox (SpriteCook).

## Rooms not built yet

Every campus building opens onto a room (Felix, 2026-12-13). Each starts as a greybox.

- [x] Porters' lodge interior: drawn (pigeonholes = the post, counter, key rack, waiting bench).
- [x] Library interior: drawn (stacks, lectern = the lab book, reading tables, card catalogue).
- [x] Chapel interior: drawn (altar = the story so far, pews).
- [x] Dining hall interior: drawn (high table = events, four long tables, portrait).
- [x] Buttery interior: drawn (counter = gossip, cake shelf, two tables).
- [x] Ivory tower interior: drawn (stair = the ranks, four portraits).
- [x] Side range doors: SpriteCook porch, mirrored for the east range.
- [x] Your college room: drawn (bed = sleep till morning, desk, wardrobe).
- [x] Common room: drawn (fireplace, low table, card table; armchairs drawn).
- [x] Each building has its own floor and wall (SpriteCook textures): lodge quarry tiles, library parquet and damask, chapel flagstones and arcade, hall stone flags and linenfold, buttery chequers and glazed brick, tower marble and gilt, college-room carpet and wallpaper, common-room carpet and oxblood.
- [ ] The greenhouse interior (warm beds, PR for item 5 of the 2026-12-13 list): greybox floor and wall, borrowed from the lab. Wants its own SpriteCook pair (terracotta tile floor, glass-and-iron wall), room-greenhouse-floor/wall.png, then rerun tools/art/room_ground.py and tools/build-world-art.mjs.
- [ ] More pieces per building, when credits allow: library ladder, hall candelabra and sideboard, buttery coffee urn, lodge umbrella stand and parcels (the parcels use the lab's boxes for now).
- [ ] Greenhouse interior (opens with a grant).

## Rooms with older art

These have the hand-coded v4 art. Redo them only if the SpriteCook style replaces it.

- [x] The lab (18 x 13): floor, wall, window and all the furniture are SpriteCook (floor and wall laid by tools/art/room_ground.py).
- [x] The lab's seven wall pieces (awards, coat hook, map, clock, whiteboard, poster, noticeboard) (SpriteCook).
- [x] The corridor: the lab's floor, panelling and wall pieces, with the new doors and doormat (SpriteCook). Still v4: the park benches and the grants desk, and the green frame round the edge.
- [ ] Your own bench: new floor, panelling, frame and the shared furniture; old pieces left are listed below.
- [ ] The cold room: new floor, panelling, frame and the shared furniture; old pieces left are listed below.
- [ ] The teaching room: new floor, panelling, frame and the shared furniture; old pieces left are listed below.
- [ ] The culture room: new floor, panelling, frame and the shared furniture; old pieces left are listed below.
- [ ] The corner office: new floor, panelling, frame and the shared furniture; old pieces left are listed below.

Every room's furniture is now SpriteCook (batch 11 drew the last old pieces).

- [x] The late shop: brass orrery, the last head in oils, gown and tam (SpriteCook, 2026-12-13).

## People and creatures

- [x] The cast (SpriteCook, chunky people style): front-facing idles; they stroll about their patch with a small bob. Still to draw: walk frames for the cast (about 110 credits each).
- [x] Pellet the cat (SpriteCook).
- [x] The creature on the slide and in the collection: the workbench cell sprite, repainted in its glow colour by js/cell-paint.js (no face). The dish colonies are procedural pixel rods on an outlined lawn (rule 3).
- [x] The player (five drawn bases with eight-frame walks four ways, recoloured to your look in js/look-view.js) and the following cat and dog (SpriteCook). The axolotl and the glasses, beard and freckles extras are not drawn yet.

## Interface

- [ ] Part icons: drawer tabs, bricks and the construct strip (also noted in docs/later.md).

### Buttons

- [ ] Main action button: Run, To the bench and Start (`.btn-run`), with normal, hover, pressed and disabled states.
- [ ] Standard and small buttons (`.btn`, `.btn-small`), the quiet text-like button (`.btn-quiet`) and the "Why?" link.
- [ ] Tabs: Cell, Creature, Dish and Collection; the drawer's role tabs; the map's chapter tabs.
- [ ] Toggles and dials: the reagent rack switches and the dish's sliders.
- [ ] The key-cap chips in hints (E, F, Esc, WASD).

### Workbench panels

- [x] The bench surface behind everything: wood with a brick wall above it.
- [x] Parts drawer panel, with its role tabs and the Start, Volume, Make, Stop card at the foot.
- [x] Goal strip: the level name, goal rows with ticks, and the Full brief drop-down.
- [x] Construct mat (Your construct), with the load meter and the run messages box under it.
- [x] Results panel frame: Cell, Creature, Dish and Collection views, plus the replay bar.
- [ ] Reagent rack and The dish is in, with their switches and sliders.
- [x] Top bar: logo plate, Back to the room, coin chip, rank and XP bar, and the Plain words / Lab words switch.
- [x] Brick cards in the drawer and on the construct, one colour per role.

### Pop-ups

- [x] The pop-up box frame (`.notice`): briefings, level passed, story scenes, promotions. It needs a 9-slice frame.
- [x] Toasts (`.onb-toast` and the lab toasts) at the top of the screen (css/popup-kit.css).
- [x] The small "Why?" and cell-talk speech bubbles (`.term-pop`).
- [x] Dialogs: settings, shop, lab book and grants (`dialog`).
- [x] The world hint bar (css/popup-kit.css).
- [ ] The decorating tray (`.world-decor`).

### Bench work (rank-room jobs, greybox)

- [x] Close-ups for js/benchwork-ui.js, painted HD: agar plate, ice bucket, 42 °C water bath, tube (assets/bench/benchwork/). Colonies, glow, dilution tubes and the figure stay code/CSS.
- [x] A water bath prop for the cold room (`waterbath`). The own-bench plates use the lab `incubator` sprite, which fits.

### Field trips (js/trips-ui.js, greybox)

- [ ] The bus-window ride on the trip scene (`.trip-ride`): CSS bands stand in for hills, trees and road.
- [ ] A postcard face per place (`.trip-card`): Cairn Geyser, the county hospital, the Rockall station, the Ferry Road brewery, the city water works, Kilbarra salt marsh.
- [ ] A souvenir sprite per place, for the shelf: sinter pebble, slide, deep shell, bottle cap, tap washer, driftwood.

### The ward (js/clinic-ui.js, greybox)

- [ ] A patient card face (`.case-card`): a hospital file corner, a clip, a name band.
- [ ] A letter face (`.case-letter`): handwriting on thin paper, one per ward if it is cheap.
- [ ] Nothing else. The ward is a board and two boxes; the science happens on the bench.

## The Glenbrae mystery (js/mystery.js)

- **The dish on the windowsill** (corner office, wall prop `dish`): a small petri dish with a dried
  ring in it, and a lit version for once it is rebuilt. Standing in with the mug sprite.
- **A find on the ground**: the folded-note sprite is standing in for all eleven finds. A brass in a
  chapel floor, a card, a rubbing and a photograph would each read better as their own 8x6 piece.

### Bioprospecting (js/prospect.js, greybox)

- [ ] A swab-spot marker, 1 tile: a glass tube and a cotton swab pushed into the ground, so a place
  worth culturing reads as one at a glance. Eleven spots share it today as a flat brown box.
- [ ] Four spots want a prop of their own, since nothing on the campus stands for them yet:
  the compost heap (steaming on a cold morning), the old cast-iron pump by the fellows' garden,
  the grit bin by the gate, and a stack of buttery crates.
- [ ] The field notes board in the corridor (`fieldnotes`) borrows the chalkboard sprite. A pinned
  sheaf of collecting cards in Glenbrae's hand would be better.
- [ ] A plate sprite per strain for the field-note cards, painted HD like the bench close-ups:
  the glowing one, the orange one, the red one, the yellow one, the green jelly, and clear agar.

### Bio-art (the gallery wall)

- [ ] The gallery frames on the lab wall. For now the easel and the wall reuse the lab poster sprite and a CSS frame; the dish, the colonies and the glow are code, as rule 3 allows.
### The terrarium (js/terrarium-ui.js)

- [ ] A terrarium prop for the culture room: a wide glass tank on a stand, straight-on, in the room sprite style. It stands in for `culturetank` art today.
- [ ] A frame for the glass itself inside the pop-up (lid, brass clips, water line). The cells, glow, mist and sugar inside stay code: they are abstract (rule 3).
- [ ] `trench` — a small glass-and-steel chip on the lab bench with a row of fine channels cut into it, a tube at each end. Opens the mother machine (js/trench-ui.js). Borrowing the water bath's sprite until it is drawn.
- [ ] `flowdish` — a shallow glass flow dish on the lab bench, lid off, a drop of something at one end. Opens the swimming dish (js/swim-ui.js). Borrowing the water bath's sprite until it is drawn.

### The factory (chapter eight)

- [ ] A dye press for the shop (`dye-press`): cast iron, a wheel, a tray of pressed dye cakes.
  It borrows the water bath sprite today.
- [ ] A shelf of stoppered pigment jars (`pigment-shelf`, 2x1 wall): purple through to orange.
  It borrows the buttery shelf today.
- [ ] The pathway panel's jars, molecules and arrows are code, as rule 3 allows (an abstract
  subject). If the bench ever gets painted glassware, the jars could take it.
### The history wing (js/museum-ui.js)

- [ ] A glass display case for the library, straight-on, 2x3 tiles: brass frame, a shelf of
  relics behind glass, a small brass plaque under it. It borrows the bookshelf sprite today.
- [ ] Seven relic sprites for the glass, painted HD like the bench close-ups: a page of enzyme
  curves, a mating plate, a stoppered vial, the strength chart, a pulse trace, a strip of film
  with one blinking cell, and a plate with a heart printed in outline.
### Promotions (js/rooms-ui.js, found in the stranger test, 2026-12-14)

- [ ] A painted picture per rank room for the promotion scene (own bench, cold room, teaching room, culture room, corner office). Today it is a 48x30 code-drawn canvas in flat teal and blue, which clashes with the oak pop-up and the pixel rooms. Straight-on, same style as the room sprites, about 320x200.
- [ ] Mote, the creature that "grows" in a toast on day two ("Mote grew! Now a rod. Keepsake: Long shadow.") shows as a green blob by the player with no name or introduction. A small sprite per stage, and a first-meeting line, would explain it.
### The design board (js/genome-ui.js)

- [ ] A design board prop for the corner office wall, 2 tiles: a pinboard with a long paper
  strip of a genome across it, scissors on a string. It stands in for `lab-wall-whiteboard`
  today.
- [ ] The outcome dish: the plate is a code-drawn circle with code-drawn colonies (abstract,
  so rule 3 allows it). A painted petri dish close-up in the bench style would be better.

### The greenhouse inside (js/world.js GREENHOUSE, stranger test 2026-12-14)

- [ ] Its own interior surfaces. From outside it is a glass palm house; inside it reuses the lab's plaster wall, wood panelling and plank floor, so it reads as another lab room. Wants a glazed back wall (white iron frames, sky and leaves behind) and a tiled or gravel floor with a drain, in the room sprite style.
- [ ] The two warm tanks borrow the culture tank. A tank sitting in a heated sand tray or under a heat lamp would say "warm" at a glance.

### The shaker (js/lineage-ui.js)

- [ ] A shaking incubator for the lab's left wall, 1 tile: a glass-fronted box with two or
  three conical flasks on a tray, broth slopping to one side. It borrows `waterbath` today,
  which reads as a water bath rather than a shaker.
