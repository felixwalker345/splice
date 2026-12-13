# The stations lab — design

Agreed with Felix in the thread "Rethink the lab and science with Felix", 2026-12-13.

## Why we are doing this

Felix's complaint, in his words: the lab "is trying to do far too much all at
once", is "too text-heavy", has "too many big panels and not enough
interactivity", and "isn't intuitive enough". The science should be "more
interactive, more animated". The parts drawer "shouldn't be just a list".
Things that aren't unlocked shouldn't be shown. The storyline should line up
with the tutorial and explain the whole gene-circuit idea.

Diagnosis: one screen currently asks the player to do everything at once —
choose parts from a list, assemble a strip, set dish conditions, run,
read a number, read a brief, read an inspector. Each of those is a panel of
words, and the build is a list operation rather than a thing you handle. The
science therefore reads as form-filling rather than experimenting.

The long-term goal Felix stated: eventually the total freedom that BioBricks
gives — an open sandbox with no level telling you which parts to use. This
redesign is the ground that has to be cleared first.

## Goals

- One screen, one job. No screen asks for more than one kind of decision.
- The process is visible as a place: the room is the diagram of how science
  works, so the layout teaches without words.
- Animation carries the meaning; words appear only where animation cannot.
- Nothing shown that is not unlocked.
- Everything built here must still work with hundreds of parts and no level
  structure, so the sandbox remains reachable.

## Non-goals

- Not a simulation rewrite. `js/engine.js` and its model stay. This is the
  interface and the loop.
- Not multiple samples in parallel (considered and deliberately deferred; see
  Approaches).
- Not the campus, the map art, the hedges or the corridor walls. Felix was
  explicit that the biology and the way the lab works come first.

## Anti-goals

- A tutorial the player is trapped in.
- A redesign that makes the fiftieth run as slow as the first.
- Any mechanism that only works because a level hand-picked the parts.

## Approaches considered

Three directions were put to Felix for the lab/science loop.

1. **Stations.** A small room where each bench does one job and the player
   carries the sample between them.
2. **Live cell.** One screen, but the cell *is* the screen: parts dropped onto
   a large animated cell, always simulating, no run button.
3. **Puzzle board.** Lean away from simulation towards shaped pieces that only
   fit certain ways, so wrong circuits don't assemble at all.

**Chosen: 1 with 2 folded in** (Felix, "a with b"). Stations give the
structure and fix "too much at once" directly; the living cell becomes what the
scope station shows. 3 was rejected as a whole because it gives up biology
already built, but its best idea — shapes that refuse wrong orders — is kept
for the pieces on the rail.

Within that, each sub-decision was also put to him:

| Decision | Options | Chosen |
|---|---|---|
| Time per job | instant / overnight / minutes | **instant**, one job at a time. Overnight was attractive (uses the days system, makes the lab feel real) but Felix: "there would have to be something to do in the down time", and the honest answer — several samples in parallel — is a bigger change than he wants now. |
| Parts source | freezer box / wall of drawers / shaped pieces | **drawers plus shapes.** A drawer per family, shut when locked, and pieces whose shape only fits one way. |
| Station screens | panel opens / camera moves in / side strip | **camera moves in.** No windows anywhere. |
| Failure | show only / point at the break / ask the cell | **ask the cell, with pointing as a safety net.** |
| Teaching | long rails / guided bench, open campus / short hook | **guided bench**, and until chapter one is done only your own room is open, not the campus (Felix). |
| Existing 34 levels | carry all / rebuild early / collapse to fewer | **cut.** But build one lesson first (see Scope). |

## The room

Four stations, walked between, with a visible tube in your hands.

```
 ┌──────────────────────────────────────┐
 │  [DESIGN BENCH]        [INCUBATOR]   │
 │   drawers + rail        grow it      │
 │                                      │
 │        @you (holding a tube)         │
 │                                      │
 │  [CONDITIONS]            [SCOPE]     │
 │   dials you turn      watch it live  │
 └──────────────────────────────────────┘
```

**Design bench.** The only place parts exist. Four drawers on the wall above
it, one per family; a locked family is a shut drawer, with no label and no
"still to come" list. Inside, parts are physical pieces. The benchtop carries a
**DNA rail** with a direction arrow; pieces sit on it in order.

**Conditions bench.** The dish's temperature, light, food and chemicals, as
dials you turn — not a stack of sliders in a panel.

**Incubator.** Turns a design into a living sample. You put the tube in,
something visibly happens through the glass, you take a sample out. This is
what teaches, wordlessly, that a design and a living thing are different
objects.

**Scope.** The living cell, full screen: your DNA visible inside it drawn
exactly as it was on the rail, promoters pulsing when they fire, beads of
protein streaming off a gene and filling the cell, the glow being the sum of
what is being made rather than a number. Always running. No run button.

**Camera.** Walking up to a station slides the camera down and in to that
station's surface, room still visible at the edges. Step back or press the
interact key to pull out. There are no modal panels in the lab.

**Looking requires walking** (my call). If the scope were readable from the
bench the walk would be a tax rather than the rhythm.

## The pieces and the shapes

The shape encodes the **role**, not the part, so three hundred parts live
inside four shapes and the rail stays honest at any library size:

- *start here* (promoter) — one shape
- *how loudly* (RBS) — one shape, introduced later; see below
- *what to make* (CDS) — one shape
- *stop* (terminator) — one shape

Shapes refuse a wrong order mechanically: a dull thunk and a wobble, never red
text. Drawing note: the real-world symbols for these (a bent arrow for a
promoter, an arrow block for a coding sequence, a T for a terminator) are the
standard scientific notation and are what we should draw our own pieces after,
so a player who learns our pieces has learned the actual notation. We draw them
ourselves in the v4 style and palette; we do not import glyph art, because the
SBOL Visual site's content licence is CC BY-NC-ND and the glyphs' own licensing
is not clearly stated.

**The RBS** (my call, Felix delegated it). A gene piece arrives with its RBS
built in, and later you learn you can swap it — a volume knob you had been
ignoring. The alternative, teaching four parts in lesson one, makes the first
ten minutes much heavier for the least visual of the four ideas. It is a small
simplification told to beginners, corrected explicitly in-game when the knob is
revealed.

## The loop

Instant, one job at a time:

1. A job arrives **from a person**, never from a panel. Professor Ode comes to
   your bench, says one or two lines, and leaves a short note pinned by the
   rail — three words, not a paragraph. "Make it glow."
2. You build on the rail, set the dish if the job needs it, carry it to the
   incubator, carry the sample to the scope.
3. The **note ticks itself live** as each condition comes true while you watch
   the cell. No results pop-up, no objectives checklist, no star screen pushed
   at you. Stars still exist underneath for ranks.
4. **Ode comes over for the payoff**: looks down the scope first, then says
   something in her own voice.

**Diagnosis.** You click any piece inside the cell and it says in one line what
it is doing right now. That poking *is* the game. If you are stuck, the scope
highlights the first piece in the chain that isn't doing its job, with one
short line — never a paragraph.

**The walk must not become a tax** (my call). Once a station's lesson is
passed, the sample follows you, and from the scope you can reach back and
change a piece without walking. The walk teaches, then gets out of the way.

## Voices

- **Mirren**, a fellow student who started a week before you, is the teaching
  voice for chapter one. She is deliberately not an expert — she can say "I
  think it's this one?" and be wrong, which a professor cannot. Never more than
  two lines at once.
- **Professor Ode** sets the jobs and delivers the payoff. Dry, brisk, looks at
  the work before she looks at you.

## Lesson one, beat by beat

This is the vertical slice. It gets built and made genuinely good before
anything else is touched (Felix: "i want one lesson (the tutorial) working as i
intend before doing the rest").

**Before it starts.** Character creation, then you arrive, walk a corridor and
through a door with your name freshly taped to it. Inside: a bench with four
shut drawers, a dark incubator, a scope with its lamp off, a dials bench under a
dust sheet, a window, a bed. The only light on is the bench. Mirren is already
there holding a clipboard upside down.

> "Right. Ode wants something glowing by this afternoon. She said it's easy."
> *(pause)* "She says that a lot."

**Beat one — start here.** Camera sinks into the benchtop. The top-left drawer
slides open on its own; the others stay shut and dark. One piece inside. You
drag it onto the rail.

> "That's a promoter. It's the bit that says *start here*."
> *(as it clicks in)* "Nothing happens yet. It's a starting line with no race."

The note appears pinned by the rail: **"Make it glow."** Nothing ticked.

**Beat two — what to make.** Second drawer opens, one piece. Placing it before
the promoter is refused — dull thunk, wobble, no error text. After it, a click
and the pieces visibly join. The note's first line ticks.

> "Oh — it only goes one way round. That makes sense, actually. You can't read
> instructions before you get to them."

**The stop piece** arrives as a thing you discover is missing rather than a
thing you are handed:

> "Hang on, does it need a full stop?"

Third drawer opens. You add it. Three ideas in one beat, but really one idea: a
sentence has a beginning, a middle and an end — and framing it as her question
means the player agrees with something rather than being told it.

**Beat three — carry it.** Lift the rail and it becomes a tube in your hands,
visible as you walk. The incubator's light comes on for the first time. Put the
tube in, door closes, warm hum, a few seconds of something visibly happening
through the glass, take out a sample.

**Beat four — the cell.** Carry it to the scope; the lamp comes on as you
approach. Camera in. The cell fills the screen, cytoplasm moving slightly, your
three pieces visible on a loop of DNA inside it. The promoter pulses. Beads
stream off the gene and drift out, and the cell comes up green over about eight
seconds — a fill, not a jump, so that making things visibly takes time. The
note's last line ticks.

> "It's working." *(beat)* "That's actually really pretty."

**The payoff.** Ode comes in and looks down the scope before she looks at you.

> "Mm. Bright enough." *(straightening up)* "Mirren, show them where the dials
> are. And someone open a window, it's like a greenhouse in here."

The dust sheet comes off the conditions bench, so lesson one ends by pointing
at lesson two rather than at a menu. The door out of your room unlocks; nothing
on the campus is open yet except the corridor.

**No fail state.** The only wrong things possible are a piece in backwards
(refused by the shapes) and walking the sample to the wrong station, where
Mirren says "I think it goes in the warm box first?". Twenty seconds idle gets a
nudge; three nudges and she tells you outright.

**What the player owns at the end.** Four ideas — start here, what to make,
where it stops, making takes time — and the walk-build-carry-look rhythm,
before any science gets hard.

## Scope and sequencing

1. **Lesson one as a vertical slice.** The room, four stations, the camera, the
   drawers, the shapes, the rail, the incubator, the living cell, Mirren, Ode,
   the ticking note. Playable, good, judged by Felix.
2. **Then the cut.** Fold the fifteen-odd existing systems to about seven,
   cutting what hasn't earned its keep, and collapse the 34 levels to roughly
   eighteen jobs each shaped around a station and an idea. An exact inventory
   of what dies is written before anything is deleted.
3. **Then outward** towards the open sandbox.

**Merging** (my call, Felix delegated it): merge in pieces behind a switch, so
the live game keeps working and Felix can flip to the new lab and play it as it
comes together. He has been clear he wants to steer with his own eyes, and that
matters more here than keeping the tree tidy. The switch is removed once the
new lab is the only lab.

## What the builder should know

- `js/engine.js` is pure and stays pure. The new interface is a consumer of it,
  like the current one.
- The existing walkable room (`js/world.js`, `js/world-view.js`,
  `js/decor.js`) is the foundation; the stations are props in the main room, and
  the camera-in is a new mode of `world-view`, not a new screen.
- Art is realistically the larger half of this job: a benchtop readable close
  up, four drawers and their interiors, a piece per family, a carried tube, an
  incubator that does something through glass, and the animated cell — all at
  the v4 standard in `docs/art-style.md`.
- Things that quietly die: the map screen as the way in, the briefings pop-up,
  the objectives list, the results pop-up, the star screen, the reagent rack as
  a panel, the run button. Some hold other threads' work, hence the inventory
  first.
- Open kits were considered for the art and rejected: the good CC0 ones
  (Kenney, Ninja Adventure, the OpenGameArt lab tilesets) are generic 16px and
  would fight the v4 standard, and most are unreachable from the build
  container anyway. The two things worth borrowing are free to borrow: the
  standard notation's shape vocabulary, and the Lospec/Endesga palette work
  already in use.

## Left to the builder

- Exact dial set at the conditions bench for lesson two.
- Camera easing, zoom levels and how much of the room stays visible.
- Whether the carried tube is an inventory item or purely visual in the slice.
- The shape grammar's exact silhouettes, within the notation above.
