# Splice as a game: the layer above the lessons

Date: 2026-12-10. Status: design, approved to build in two pull requests.

## Intent

Splice today teaches. Five lessons run in a line, each one passes or does not, and
experience points go up. Nothing grades a solution, nothing asks for a second attempt,
and when the fifth lesson is done the game stops. This design adds the layer that turns
the teaching into a game: a graded solution, a map to move across, a reason to go back,
and a room with no objectives at the end of it.

The biology stays exactly as it is. Nothing here changes `js/engine.js`, the parameters,
or the model. Every new objective is checked against simulation output, as the existing
ones are, so any circuit that genuinely works passes.

## Goals

- A solution is graded, not just accepted. Three stars per level.
- A player can see where they are, what is next, and what they left behind.
- Finishing the taught lessons opens harder levels that assume the teaching.
- A player who wants to play rather than be taught has somewhere to do it.
- The cost of a circuit is visible while building it, not only after a run.

## Non-goals

- No change to the model, the parameters, or `js/engine.js` internals. Other work is in
  that file; this layer reads it and does not touch it.
- No new biology parts beyond what `js/parts.js` already carries. Challenge levels are
  built from the parts that exist.
- No build step, no dependencies, no server. It still opens from `file://`.
- No timers, no lives, no streaks, no daily anything. The pressure in Splice is the
  puzzle, not the clock.

## Anti-goals

Things that would make this a worse game even if they worked:

- Stars for speed or for fewer runs. Running the circuit is how you learn what it does;
  charging for it teaches guessing.
- A score that hides its own formula. Every star says what it wants before the run.
- Locking a level behind a perfect score on the one before it. Progress needs one star;
  the other two are for coming back.

## Constraints found in the code

- `js/engine.js` is pure and depends only on `js/parts.js`, asserted by a test. The star
  rules therefore live in `js/lessons.js` as pure functions over a context object that
  `js/app.js` assembles, which is how objectives already work.
- A switch level cannot be judged from one run: it is dark on one and lit on the next.
  Objectives are already awarded one at a time and kept. Stars two and three are
  therefore measured on the construct, not on a run, so they survive the same split.
- `engine.burdenOf` exists and `validate` already returns `burden`, so the burden meter
  and the burden star need no new maths.
- Inverters do not work with the present parts. `pTet` has `K = 0.10`, so TetR at 1 AU
  already shuts it, and the weakest promoter with the weakest entry site still makes
  65 AU of TetR. A NOT gate needs a degradation tag or a much weaker driver, so no
  challenge level asks for one. Noted here so the next person does not try.
- Saved progress is `splice.progress.v1` holding a `v: 2` payload. Stars need a wider
  shape, so the payload goes to `v: 3` and v2 saves migrate rather than reset.

## Approaches considered

**A. Stars and a map on top of the lesson model (chosen).** Keep one linear list of
levels in `js/lessons.js`, widen each entry with `par` and an optional `bonus`
objective, and add a screen that draws the list as a map. The lesson layer stays plain
data with pure checks, the tests that pin it keep working, and chapter two is more data
in the same shape.

**B. A separate challenge mode beside the lessons.** Two parallel progressions, each
with its own state. Rejected: it doubles the state and the screens for one idea, and it
splits the parts unlock chain in two, so a challenge either re-teaches its parts or
silently depends on lesson progress.

**C. Procedural targets.** Generate a brightness target per attempt and grade the
distance. Rejected: it reads as a slot machine, every attempt is a new puzzle rather
than a better answer to the same one, and the hints that make Splice kind cannot be
written for a level that does not exist yet.

## The design

### Stars

Three per level, each stated on the level before the first run.

1. **Goal.** Every existing objective met. This is the pass, and it is what unlocks.
2. **Tidy.** Passed with no more than `par.parts` blocks in the construct.
3. **Light**, or a named bonus. When a level declares a `bonus` objective, the third
   star is that objective. Otherwise it is burden at or below `par.burden`.

Stars two and three are judged on the construct that completed the level, so a switch
level grades the construct that was run both ways. Stars are kept at their best: a
later scruffier solution never takes a star away.

Experience: 50 points per star, and the existing badges stay as they are. That replaces
50 per objective, so a three-star pass is worth a little more than the old pass and a
bare pass a little less.

### The map

A screen of its own, reached from the header and shown first on a fresh save. Levels are
nodes in two chapters, each node showing its number, its title, and its three stars
filled or empty. A locked node says what opens it.

- **Chapter one, Learning to splice:** the five lessons that exist. Node *n* opens when
  node *n − 1* has its first star.
- **Chapter two, Harder problems:** five challenge levels, the first opening at eight
  stars across chapter one. These assume the teaching: no intro paragraph, one line of
  brief, hints still free because that principle is not up for negotiation.
- **Sandbox** sits at the end of the map and opens when chapter one is finished.

The build screen is unchanged. A level is entered from the map and left back to it.

### Chapter two

Five levels, every one verified reachable with the existing parts:

1. **Dim the lights.** Green between 300 and 450 AU. The medium promoter with the strong
   entry site lands at 375. Teaches that brighter is not the only target.
2. **Bright and faint.** Green above 600 AU and red between 100 and 300 AU, from one
   construct. The strong promoter with a strong then a medium entry site gives 937 and
   281.
3. **Either will do.** Dark with nothing, lit with IPTG, lit with sugar. Two
   transcription units feeding one reporter: 21, 933, 831.
4. **Traffic lights.** Green with IPTG and no sugar, red with sugar and no IPTG, one
   construct. Verified at 933/0 and 21/811.
5. **Travelling light.** Any green above 300 AU with burden at or below 0.40, which
   rules out every strong-promoter answer and forces the medium one. Here the goal star
   and the burden star are the same idea, so this level declares a bonus instead: do it
   with no stop block wasted, exactly four parts.

### The burden meter

Burden is already computed on every validation. The build screen gains a small meter
under the construct: a bar from zero to the burden limit of 2.0, the number beside it,
and the existing heavy-load warning wording when it is over. It updates as parts are
placed, so the cost of a design is visible before the run rather than after it.

### Sandbox

Every part marked `shown`, every chemical, the fine-control sliders open from the start,
no objectives, no stars, no experience. Its construct is saved separately from the
campaign so neither overwrites the other. Everything else about the build screen is the
same, including the cell panel and the burden meter.

## What is left to the builder

- Exact node layout and spacing on the map, within the palette and the no-radius rule.
- The wording of each chapter two brief and its hints, in plain words and British
  spelling, following the voice already in `js/lessons.js`.
- Whether the map draws as SVG or as positioned elements. Either is fine; SVG matches
  the cell panel.

## Delivery

- **Pull request one.** This document, the star model in `js/lessons.js`, `par` and
  `bonus` on the five existing levels, star display on the build screen, the burden
  meter, experience per star, save payload `v: 3` with a v2 migration, and tests.
- **Pull request two.** The map screen, chapter two, and the sandbox.
