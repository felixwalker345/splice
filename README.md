# Splice

Snap genetic parts together like blocks, run the circuit, and watch what the cell does.

Splice is built for two readers at once. If you have never seen a plasmid, every part
has a plain name, every error message tells you what to do next, and the cell panel
shows you the machinery rather than describing it. If you want to check the model, the
equations are below, the parameters are in one table, and the whole simulation is a
single file with no dependencies and a test suite you can run in one command.

## Opening it

Double-click `index.html`. That is the whole installation. There is no build step, no
package to install, and no server to start.

Splice needs a window at least 1000 pixels wide. On a narrower screen it says so
instead of trying to squeeze.

## Playing it in a browser

The game is published at **https://felixwalker345.github.io/splice/** , which is the
link to share with anyone who should not have to clone a repository first.
`.github/workflows/pages.yml` republishes it on every push to `main`, and can be run by
hand from the Actions tab. There is no build step: it copies `index.html`, `css/`,
`js/` and `assets/` into a staging folder, so the tests, the art tools and the design
notes stay unpublished, and uploads that.

Nothing else changes between the two ways of opening it. Every path in the page is
relative, nothing is fetched at runtime, and progress is kept in `localStorage`, which
means a saved game from the hosted page and one from a local copy are separate.

Turning the site on is a repository setting and has to be done once, by hand: Settings,
then Pages, then set the source to GitHub Actions. Until that is done the workflow runs
and fails at its last step.

## Running the tests

```
node --test
```

Node 20 or newer. There are no runtime dependencies and no development dependencies, so
there is nothing to install first. The tests use the built-in `node:test` runner and
`node:assert`, and they cover the parser, the validator, the reordering helper, and the
numbers in the model.

A browser smoke test also runs in CI (rule 17): it plays level 1 in Chromium and fails on
any console error. To run it yourself, install Playwright once (it is not a dependency of
the game):

```
npm i --no-save playwright && npx playwright install chromium
node tools/smoke.mjs
```

Screenshots land in `smoke-shots/` (ignored by git).

## What is in each file

```
index.html          markup and layout
css/splice.css      the base styling; lab.css (the bench room), world.css, entry.css,
                    onboarding.css and tutorial.css add to it
js/parts.js         the parts library, as plain data
js/engine.js        parse, validate, simulate. Pure functions
js/physiology.js    what the cell can afford: the growth laws and the flask. Pure
js/editor.js        selections, stretch edits, undo and redo, cassettes. Pure
js/lessons.js       lesson definitions and the gamification config
js/labbook.js       the lab book: reference pages, as data
js/app.js           everything that touches the DOM
js/save.js          the progress save: payload to state and back. Pure, no DOM
js/map-ui.js        the map: chapter tabs, level cards, finales, rank panel
js/labbook-ui.js    the lab book screen and the tap-a-word glossary
js/creature.js      creatures and the petri dish colony. Pure functions, like the engine
js/creature-view.js draws the creature and the dish on pixel canvases
js/audio.js         sound effects, the generated music, its scenes and cues, and volume
js/pixelart.js      the pixel art: backdrop, title card, cell view, chrome, effects
js/settings.js      settings: colour-safe glows, calmer effects, keyboard shortcuts
js/chaos.js         chaos events and how a run survives them. Pure
js/challenges.js    speedruns, personal bests, and the collectable parts. Pure
js/challenge-ui.js  the challenge panel and the daily puzzle; feeds the Collection tab
js/daily.js         the daily puzzle: made from the date, streaks, share text. Pure
js/contest.js       the bench-off: scored competitions and their ladders. Pure
js/contest-ui.js    the card table's ladder, and your best score
js/problems.js      the problem board: stated problems, judged on behaviour. Pure
js/problems-ui.js   the board inside the Challenges panel, and what has been solved
js/assay.js         the assay plate: the sweep, its controls, and the curve it fits. Pure
js/unknowns.js      the sealed tubes to characterise, and how a report is marked. Pure
js/assay-ui.js      the plate reader on the bench: the wells, the run and the readings
js/assay-plot.js    its three figures: as a curve, over time, cell by cell
js/unknowns-ui.js   the tube half of the panel: screening, the report form, the reward
js/swim.js          the swimming dish: cells steered by your circuit, run cell by cell. Pure
js/swim-ui.js       the dish on the bench: the canvas, the arenas and what has been cleared
js/noise.js         one cell at a time: molecules counted, bursts, division, lineages. Pure
js/trench.js        the four mother-machine jobs and how a family is marked. Pure
js/trench-ui.js     the machine on the bench: the channels, the family tree, the record
js/reverse.js       reverse engineering: the case files and how a dish is matched. Pure
js/reverse-ui.js    the library's card catalogue, and the record of cracked cases
js/story.js         the storyline and the one-sentence briefings. Plain data
js/shelf.js         kept constructs. Plain data and pure helpers
js/profiles.js      player profiles and save files. Pure; takes the store as an argument
js/migrate.js       the whole-save version and the steps that upgrade an old save. Pure
js/save-boot.js     upgrades every saved player before any other script reads storage
js/profile-ui.js    the profile panel, as a dialog or mounted in a container
js/ranks.js         the rank ladder and what each one unlocks. Plain data
js/rooms.js         the rooms a rank opens, and the promotion scenes. Pure
js/rooms-ui.js      the corridor door, the rooms behind it, and the scene on screen
js/achievements.js  the achievements, their counters and their notes. Pure
js/coins.js         coins, what work pays, and the shop's stock. Pure
js/assistant.js     Priya: what a hint costs, and the bench read-out. Pure
js/shop-ui.js       the purse, the shop, the lab you decorate, and Priya, on app.js's hooks
js/evolution.js     creature stages: what growing the same kind again earns. Pure
js/battle.js        the glow-off: stats from a run, the moves, the bout, the rivals. Pure
js/battle-ui.js     the glow-off panel, on app.js's hooks
js/secrets.js       the secrets, the parts nobody sells, and what opens the drawer. Pure
js/secrets-ui.js    watches each run for them, keeps the two eggs, draws the drawer
js/gel.js           the gel: part lengths, the digest, migration, puzzles. Pure
js/gel-ui.js        the gel tank, the plasmids on the bench and the card
js/microscope.js    the microscope slide: specks, stains and scoring. Pure
js/microscope-ui.js draws the slide and plays the rounds, on app.js's hooks
js/contracts.js     the contracts board: jobs from clients, and judging them. Pure
js/mutations.js     drift in a construct left in the incubator. Pure
js/upgrades.js      lab gear bought with experience. Pure
js/visitors.js      Pellet the cat, and Dr Vance's wagers. Pure
js/lab-ui.js        the lab panel and the gear shop, on app.js's hooks
js/world.js         the walkable rooms: tile maps, props, doors, walking. Pure
js/world-view.js    draws the walkable lab and drives it from the keyboard
js/world-art.js     the sprite atlas and sheet paths; js/world-art-inline.js holds the sheets as
                    data URLs for file:// only. Generated: node tools/build-world-art.mjs
js/look.js          how your scientist looks. Pure
js/look-view.js     recolours the player sheet into one look
js/creator-ui.js    making your scientist: name, skin, hair, coat and pet
js/decor.js         free decorating of the rooms. Pure
js/explore.js       the folded notes hidden around the campus. Pure
js/days.js          in-game days and energy. Pure; the date is passed in
js/cultures.js      cultures grown in tanks, and their rarer variants. Pure
js/farm-ui.js       the culture tanks and the day, on screen
js/events.js        the year's events (science fair, conference, open day). Pure
js/events-ui.js     the event stands on screen
js/friends.js       friendships, gifts and shared stories. Pure
js/friends-ui.js    the friends panel, and the Splice.friendship seam
js/voices.js        how each character talks. Pure, no randomness
js/clients.js       the named people who send the contracts. Pure
js/rivalry.js       Dr Vance's escalating acts and the glow-off finale. Pure
js/quests.js        noticeboard quests with several steps. Pure
js/quests-ui.js     the noticeboard panel
js/grants.js        grant season: term reviews, funding, campus upgrades. Pure
js/grants-ui.js     the grants office and the review scene
js/arc.js           the storyline's beats. Pure
js/arc-ui.js        plays a beat when the moment it belongs to happens
js/onboarding.js    opens the lab a piece at a time for a new player
js/tutorial.js      the coach bubble through the first two levels
test/               one or more test files per module; node --test runs them all
tools/             the art build, the world-art packer, the economy model, the music render
assets/glyphs/      SBOL Visual glyphs, recoloured
assets/ui/          the three hand drawn sprites
assets/sfx/         see CREDITS.md
assets/fonts/       Jersey 10 and Tiny5, with their licences
```

`js/engine.js` depends on `js/parts.js` and on nothing else, and it never touches
`window` or `document`. A test asserts both of those facts, so the separation cannot rot
quietly. That is what makes the model reviewable on its own terms.

### A note on how the files load

The brief asked for ES modules. ES modules cannot be used here, because Chrome refuses
to load a module from a `file://` page, so `import` and "opens by double-clicking with no
server" cannot both be true. Opening without a server was the more valuable of the two,
so each file registers itself on a shared `Splice` namespace in the browser and exports
through `module.exports` in Node. The test file imports `js/engine.js` directly, and the
engine still has exactly one dependency. If you would rather have modules and are happy
to serve the directory, the change is small and local to the four lines at the top of
each file.

## The music

The music is composed in the browser by `js/audio.js` while you play, one whole song at
a time, so it never settles into a loop. It is off until you turn it on, from the title card or
from the Sound button in the top bar, which holds both on and off switches and a volume
for the music and the sound effects, each remembered between visits.

It is written in the style of the classic handheld monster-collecting RPGs: a bright
pulse lead, a second pulse a third under it or running fast arpeggios, a gritty
wavetable bass bouncing in octaves, and noise drums. Only the style is borrowed. Every
tune is original to this game, and none quotes or imitates an existing melody.

What it writes depends on where you are:

| Scene | What it sounds like |
|---|---|
| `title` | A heroic march: a snare roll, then the signature theme over a bouncing bass, then again with the whole band and a harmony line |
| `map` | Bright, bouncing town tunes that open by quoting the theme |
| `level` | Brisk major route tunes that quicken level by level, with busier drums and a likelier lift into the last chorus |
| `battle` | A chapter's boss, or any level with chaos on: fast and minor, a running sixteenth-note bass, and an intro that climbs into the fight |
| `study` | Quiet and slow with no drums, for reading the lab book |

Good news in the game is answered in the music's own key, and the music dips under it:

| Cue | When the game plays it |
|---|---|
| `success` | A run earns experience |
| `star` | A run earns a star or a badge |
| `unlock` | A run passes the level, opening the next one |
| `chapter` | The player moves on to the next level |
| `levelup` | A run earns a promotion to the next lab rank |
| `victory` | A run beats a chapter's boss |
| `alarm` | A chaos event strikes during a run |

With the music off, the plain sound effects play instead.

### Hooks for other screens

Everything is on `Splice.audio`, safe to call at any time, music on or off:

```js
Splice.audio.setScene('title');                  // or 'map', 'study'
Splice.audio.setScene('level', { chapter: 3 });  // chapters 1 to 8; later ones hold at 8
Splice.audio.setScene('battle', { chapter: 3 }); // a boss, or chaos on
Splice.audio.setPlace({ room: 'chapel', hour: 18, season: 'winter' }); // the walk-around world (js/world-view.js calls it)
Splice.audio.cue('star');                        // true if it played, false if the music is off
if (!Splice.audio.cue('unlock')) Splice.audio.play('success');
Splice.audio.nowPlaying();                       // scene, chapter, key, section, or null
Splice.audio.setMusicVolume(0.5);                // 0 to 1; setEffectsVolume likewise
```

A scene change waits for the next beat, so the music never cuts off mid-note.

In the walk-around world the map music follows the place (`js/music-places.js`): each room
and the campus has its own two-bar motif that opens and closes its songs, its own sounds
(soft leads, bells, plucks), reverb and echo, and on the campus the hour (dawn, morning,
afternoon, dusk, night), the season, festivals and rain change the mood. After a song on
the campus there is a quiet stretch before the next, so the world's own sounds come through.
Previews: `node tools/render-music.mjs out --only campus-dusk` (see the plan list in the tool).
Setting the scene that is already playing changes nothing. `test/music.test.mjs` holds the
composer to all of this, from the chapter growth to the theme being played in full.

## Coins, the shop and the lab

Stars and experience measure how well you did. Coins are what the work paid, and they
are spent on things nobody needs: posters, plants, a lamp, hats for your creature, a
part or two, and Priya's retainer. The rules are in `js/coins.js` (payouts, stock,
prices, buying) and `js/assistant.js` (what a hint costs, and the bench read-out). Both
are pure, so `test/coins.test.mjs` can prove the two things that matter: nothing is paid
twice, and nothing is bought for less than it costs.

`js/shop-ui.js` draws the purse in the top bar, the shop over the game, the corner of
the lab you decorate, and Priya in the mission column. A decoration sits in one of four
slots (wall, bench, floor, ceiling); one is up per slot, and buying a second for a slot
is a choice rather than a replacement. The trophy cabinet, once bought, reads the stars,
achievements and creatures the rest of the game already knows about.

### The stall, the rare pieces and the sets

The shop opens on **Today**: a stall of three things at a quarter off, worked out from
the date alone, so two people playing on the same day see the same stall and tomorrow's
is already decided. Every third day one of the **limited** pieces is out as well, at
full price. Those three (a signed photograph of Professor Ode, a meteorite, a lava lamp)
cannot be bought on any other day; they take it in turns, so one you miss comes round
again rather than being gone for good.

Decorations also come in four **sets**, and finishing one is worth something beyond the
look of it: the posters make every run pay a tenth more, the plants knock a quarter off
Priya's hints, the lamps put one extra thing on the stall each day, and somewhere to sit
sends your creature to a glow-off with a little more vigour. The sets are listed under
The lab with what is still wanted. `coins.setsFor`, `coins.bonusFor` and `coins.stallFor`
are pure, so the rotation, the turn-taking and the bonuses are all tested.

Other modules pay out through the purse rather than keeping their own:

```js
Splice.wallet.balance();                  // coins in hand
Splice.wallet.earn(20, 'daily');          // pays, and says so in the run's messages
Splice.wallet.spend(15, 'hint');          // false if there is not enough
Splice.wallet.owns('assistant-retainer'); // has this been bought
Splice.wallet.bonus('vigour');            // what the finished sets are worth
Splice.wallet.stall();                    // what is out on the stall today
```

Every change fires `splice:coins` on `document`, with `{ balance, delta, reason }`.
`Splice.wallet` only exists where `js/shop-ui.js` is loaded, so feature-detect it: the
challenge panel does, which is why a build without the shop simply pays nothing.

## The glow-off, and growing up

A friendly bout between your creature and a bench down the corridor, in
`js/battle.js`. It exists to make one point: a gene can do more than glow.

`battle.statsFor({ construct, result, outcomes })` reads the engine's own account of a
run and nothing else. Reporters become **glow**, motor protein **dash**, pigment
**stain**, the poison over its antidote **venom**, the antidote **guard**, and the
crowd signal the cell leaks **call**. Each of those unlocks a move: Flash, Charge,
Blend, Cloud, Rally, and Nudge, which anything can do. Vigour is mostly breadth: a
circuit that can do three things has three ways to stay in the bout.

`battle.fight(you, rival, { seed })` plays it out and returns every round as a line of
text, so the same two circuits always have the same bout. The six rivals are real
constructs, simulated like anyone else's, and `test/battle.test.mjs` plays the ladder
through to prove each one sees off the one before it.

`js/evolution.js` counts how often each kind of creature has been grown and gives it a
stage: Fresh, Settled, Seasoned, Veteran, Elder. A stage adds vigour and a title, never
damage, so loyalty can carry a close bout but never beats a better circuit.

## Secrets, and the bottom drawer

Nothing in `js/secrets.js` is on a list of things to do. Eight secrets are found by
building something no level ever asks for, or by poking at the lab until it pokes back,
and each one pays: coins, a hat, or one of three parts no shop sells and no lesson
grants. `J23100` reads faster than anything on the bench, `eforRed` stains a colony red
rather than blue, and `ssrA-DAS` loses a protein almost as fast as it is made.

Hold all three and chapter five, **The bottom drawer**, appears on the map: three levels
in somebody else's handwriting, each one impossible with the ordinary bench and
straightforward with the part it is about. A test plays all three both ways round to
prove it.

The two that are not builds at all are the sign over the door, which comes loose if you
straighten it often enough, and the professor's name typed at the map. The drawer itself
stays off the wall until the first secret is found, so a player who has found nothing is
never told there is anything to find; until then each one shows only a rumour, and a
test holds those rumours to naming no part.

A chapter marked `secret` is left off the map entirely until an add-on says otherwise,
through a new hook:

```js
Splice.app.setChapterGate(function (chapter) { return iSayItIsOpen(chapter); });
Splice.app.refreshMap();   // redraw the map after something opens
```

## The model

Arbitrary units throughout, labelled AU in the interface. The parameters are internally
consistent, which is why the tests can pin them down, but they are not yet traced to
published measurements. See "What is not yet sourced" below.

### Transcription units

A promoter starts a unit. The unit collects (ribosome entry site, gene) pairs until a
terminator or the next promoter. Blocks before the first promoter belong to no unit, and
nothing is made from them.

### Readthrough

A terminator is not a wall. Each one carries a `readthrough`, the fraction of
polymerases that carry on past it and transcribe whatever stretch comes next, so a gene
is transcribed by its own promoter plus every promoter upstream of it, each discounted
by the terminators in between:

```
A_gene = sum over units u at or before the gene of  A_u * product of readthrough
         of every terminator between u and the gene
```

A unit with no terminator stops nothing, so it counts as a readthrough of 1 and drives
the next stretch at full rate. That is what the missing-terminator warning means. Two
weak terminators in a row multiply: 0.15 past the first and 0.15 past the second leaves
2.25 percent getting through to the third stretch. A terminator with readthrough above
`leakyAbove` (0.05) earns a warning, but only when a later unit has a gene for the
reading to run into.

### Promoter activity

```
A = Pmax * regulation
```

Constitutive promoters have `regulation = 1`.

Repressed promoters, where `R` is the amount of the blocker present and `I` is the
concentration of the chemical that pulls it off:

```
R_eff      = R / (1 + (I / Ki) ^ 2)
regulation = 1 / (1 + (R_eff / K) ^ n)
```

Activated promoters, where `S` is the concentration of the signal:

```
regulation = (S / Ks) ^ n / (1 + (S / Ks) ^ n)
```

Coactivated promoters need two things at once: a helper protein the circuit makes, `A`,
and the signal that makes that helper able to open the promoter. The signal activates
the helper, and the active helper opens the promoter:

```
A*         = A * (S / Ks) ^ n / (1 + (S / Ks) ^ n)
regulation = (A* / Ka) ^ n / (1 + (A* / Ka) ^ n)
```

Neither one does anything alone, which is what makes the quorum switch pLux a two part
problem rather than another button.

`R` is the host background plus anything the circuit itself is making, so a circuit that
expresses its own blocker shuts its own promoter. That coupling is live in the
integrator, not bolted on afterwards.

### Recombinases

Two sites of one family, in the order they are placed, mark the stretch between them.
The matching recombinase cuts that stretch out, and `f`, the share of it that has gone,
only ever rises:

```
df/dt = kFlip * (R ^ 4 / (R ^ 4 + flipK ^ 4)) * (1 - f)
```

A promoter inside a cut stretch drives nothing and a gene inside it is not there to be
read, each scaled by `1 - f`. Fourth power and deliberately steep, so the trickle a
resting switch leaves behind does not fire it over an afternoon. Nothing in the model
ever brings `f` back down: it is the one change to a cell the player cannot undo.

### Two strains in one flask

`coculture(idsA, idsB, options)` runs two constructs in one dish. Each cell keeps its
own mRNA, protein and DNA; only the small molecules cross. Chemicals and conditions
reach both, and signals are the dish's: every cell adds to the pool in proportion to
`share` (how much of the flask it is, default half each) and every cell reads all of
what is there. It returns `{ cells: [runA, runB], signals, signalSeries, time }`.

A level with a `partner` construct runs the player's construct beside it and reports
the flask under `result.flask`; the cell drawn on the page is still the player's own.

### A second channel

Two strains in one flask need more than one thing to say. C4-HSL is a second quorum
signal with its own receiver and its own switch: rhlI makes it, RhlR hears it, pRhl
answers to the pair of them, all on the same numbers as the lux channel and none of
them able to hear the other's molecule. Nothing in the engine changed for it. Signals
are keyed by name throughout, and the dish's pool holds every signal either strain can
make, so a second channel is parts data and no more.

That is what a round trip is built from: a cell that calls on one channel, a cell that
answers on the other, and a receiver for the answer rather than for its own call. A
cell that can hear itself lights up in an empty flask, which is the test every level
of chapter seven ends on.

### The two dials

`simulate` takes `copies`, how many of the construct the cell carries as a multiple of
the usual plasmid. It multiplies every unit's activity, so it sets how loud the whole
circuit is and nothing about the balance inside it, and the load rises with it. A
`tune` block multiplies one unit's activity, so it sets the balance; `burdenOf` counts
it too, so turning a starter down really does leave more of the cell for the rest.

### Sharing the cell out

Before the ribosomes, the polymerases. A cell holds a few thousand RNA polymerases and
nearly all of them are busy with its own genes; what a circuit gets is the spare, and
the starters on the strand compete for it:

```
demand    = sum over genes of the reading rate driving it
txSqueeze = demand <= txLimit ? 1 : txLimit / demand
```

So six loud starters do not give six times one starter's output, and adding a gene can
dim the gene beside it with no shortage of ribosomes at all. It is also why winding the
copy number up stops helping and then starts hurting: every copy adds demand, and the
ring itself costs `ringCost` on top. Bremer and Dennis (EcoSal Plus, 2008) put the free
polymerase at a small fraction of the cell's few thousand; `txLimit` itself is a
calibration, set where a circuit heavier than any lesson asks for begins to feel it.

Everything is translated by the same ribosomes. Up to `loadLimit` there are enough to
go round and nothing is slowed; past it they are shared out:

```
load    = kdm * sum over genes of rbs strength * m
squeeze = load <= loadLimit ? 1 : loadLimit / load
```

`squeeze` multiplies every gene's translation, its own reporter included, so the total
the cell can make is capped and more of one thing is less of everything else. The load
is counted as it stands rather than as the drawer adds it up, so a gene being held shut
costs nothing while it is shut. The warning on the bench still comes earlier, at
`burdenLimit`, because a heavy cell is worth mentioning before it is in trouble.

### What the cell can afford

That hard line is a stand-in. What a cell really does is share one fixed amount of
protein between the ribosomes that make protein and whatever else it has been asked to
make, so taking more of it is taking ribosomes, and taking ribosomes is growing more
slowly. `js/physiology.js` is that, in the form Scott and Hwa measured it:

```
growth = gamma * (R - R0)              what the ribosomes you have can build
growth = nu    * (max - R - X)         what the food you have can supply
      => growth = gamma*nu/(gamma+nu) * (max - R0 - X)
```

`X` is your circuit's share of the cell, converted from the load at `loadShare` per
unit. So growth falls in a straight line as the circuit takes more of the cell and
reaches zero at about 48 per cent of it, which is what forcing useless protein into
E. coli actually does (Science 330:1099, 2010; Mol Syst Biol 10:747, 2014).

Two factors come out of it, both exactly 1 in rich broth with an empty cell, which is
the cell every other constant here was measured in: how many ribosomes there are to
translate with, and how fast the cells divide, which is the only way an untagged
protein ever leaves one. So nothing that was here before moves, and from chapter nine
on, `options.budget` makes the circuit's own share count too, in place of the hard
line at `loadLimit`.

`physiology.batch` grows a flask rather than a cell, and its lag, log, slowing and
stationary phases are not scripted: the lag is the ribosomes being rebuilt in cells
that came out of an overnight flask, and stationary phase is the food running out on
Monod's curve (Annual Review of Microbiology 3:371, 1949). `physiology.events` hands
that flask to the engine as the timed changes it already understands, so a level can
be run in a growing culture without a line of new machinery in the model.

### Per gene

```
dm/dt = A_gene - kdm * m
dp/dt = ktl * rbs * brightness * m - loss * p
```

One mRNA per gene. `loss` is the gene's own protein loss rate: `kdp` for an untagged
gene, and `ln 2 / halfLife` for one carrying a degradation tag. `brightness` is the
light a reporter gives for the same reading, against the original GFP at 1.00; every
part without one counts as 1.00, so it changes nothing that was here before. It is
light rather than weight: burden is still `Pmax * rbs`, so a brighter reporter is a way
of reaching a target without leaning harder on the cell.

### Made, then lit

Finishing the protein is not finishing the job. A fluorescent protein has to fold, and
then three of its own residues have to react with each other and with oxygen to form
the chromophore; until that has happened the protein is in the cell and gives off no
light. So each maturing pool carries its dark share:

```
d(dark)/dt = made - (degrade + dilution) * dark - kmat * dark
lit        = pool - dark          kmat = ln 2 / mature
```

`mature` is the measured half-maturation time of that protein, in minutes, and it is a
field on the part: 4.1 for GFPmut3, 13.6 for sfGFP, 22.8 for mCherry2-L, and the best
part of an hour for the first red of all. Balleza, Kim and Cluzel timed sixty
fluorescent proteins in living *E. coli* (*Nature Methods* 15:47, 2018); every part
names where its own figure came from in `matureSource`, and the two that were not in
that survey say so.

A run reports `lit` beside `series` and `litFinal` beside `final`. The protein numbers
are untouched by any of this - the dark share is a slice of the pool, not a pool of its
own - so everything that reads a protein level reads what it always read, and what
maturation adds is a second line: how much of it is glowing yet.

Two consequences are worth the trouble. A reading taken early reads only what has had
time to light up, so a job with a deadline wants a quick protein whatever the catalogue
says about brightness. And in cells that halve every half hour, a protein slower to
light than the cells are to divide is thinned out faster than it matures: less than half
of it is ever glowing, which is why the brightest protein on paper can be the dimmest in
a growing flask.

Protein is held in pools rather than one lump per species: a pool is one protein at one
loss rate, and the level reported for a species is the sum of its pools. Two copies of
the same gene feed the same pool and add together, which is what the interface warns
about, but a tagged copy and an untagged copy are held apart, because they are not being
destroyed at the same speed.

### Degradation tags

A tag goes straight after the gene it marks and sets how fast that protein is destroyed.
An untagged protein is only thinned out as the cell grows, a half life of 30 minutes,
which is `kdp`. A tag replaces that with its own:

| Tag | Half life | Loss rate |
|---|---|---|
| ssrA-LVA | 2 min | 0.347 per minute |
| ssrA-AAV | 6 min | 0.116 per minute |
| ssrA-ASV | 15 min | 0.046 per minute |

The ordering is the published one, LVA fastest and ASV slowest, but the figures are
scaled for a 240 minute run rather than taken from a measurement; see "What is not yet
sourced".

Speed is the point rather than level. Without a tag a blocker never falls far enough to
let its promoter open again inside a run, so a NOT gate reads dark whatever its input. A
tag is what makes the inverter, the latch and the blinker of chapter three possible.

### Constants

| Constant | Value | Meaning |
|---|---|---|
| `kdm` | 0.23 per minute | mRNA degradation |
| `kdp` | 0.0231 per minute | protein loss by dilution, at a 30 minute doubling time |
| `ktl` | 5.0 | protein per mRNA per minute, at an RBS strength of 1.0 |
| `txLimit` | 8.0 | total reading rate the spare polymerases keep up with |

### Parts

| Promoter | Pmax | Regulation |
|---|---|---|
| J23119 | 1.00 | constitutive |
| J23111 | 0.58 | constitutive |
| J23106 | 0.40 | constitutive |
| J23110 | 0.33 | constitutive |
| J23116 | 0.16 | constitutive |
| J23114 | 0.10 | constitutive |
| J23117 | 0.06 | constitutive |
| pLac | 1.00 | repressed by LacI, K = 0.15, n = 2 |
| pTet | 1.20 | repressed by TetR, K = 0.10, n = 2 |
| pBAD | 0.90 | activated by arabinose, Ks = 0.20, n = 2 |
| pLam | 1.10 | repressed by cI, K = 0.10, n = 2 |
| pPhlF | 1.00 | repressed by PhlF, K = 0.12, n = 2 |
| pLux | 0.95 | coactivated by LuxR with 3OC6-HSL, Ka = 30 AU, Ks = 0.20, n = 2 |
| pHeat | 1.00 | senses temperature, half open at 39.5 °C, width 0.7, leak 0.02 |
| pCold | 0.90 | senses temperature falling, half open at 30 °C, width 1.2, leak 0.02 |
| pDawn | 0.90 | senses blue light, half open at 0.35, width 0.07, leak 0.02 |

The always-on promoters are the Anderson family, on the scale that puts J23119 at 1.00.
Two more of them, J23104 and J23105, and the near-silent J23113, come from the parts
album rather than from a lesson.

| Ribosome entry site | Strength |
|---|---|
| B0034 | 1.00 |
| B0032 | 0.30 |
| B0031 | 0.07 |
| B0033 | 0.02 |

| Reporter | Brightness |
|---|---|
| GFP | 1.00 |
| RFP | 1.00 |
| sfGFP | 1.50 |
| mCherry | 1.40, from the album |
| BFP | 0.80 |
| YFP, CFP | 1.00, from the album |

| Degradation tag | Half life |
|---|---|
| ssrA-LVA | 2 min |
| ssrA-AAV | 6 min |
| ssrA-ASV | 15 min |

| Terminator | Readthrough |
|---|---|
| B0015 | 0.02 |
| B0011 | 0.08 |
| B0010 | 0.15 |

Readthrough is live in the model: see "Readthrough" above. The strong terminator B0015
still lets 2 percent through, which is why two copies of the same gene in a row land at
2.02 times one copy rather than exactly twice.

### What a gene does besides glow

A reporter is a measuring instrument. A gene with a job carries an `effect` in
`js/parts.js`, which is the one field the engine reads to work out what the cell ends
up doing:

| Gene | Effect | What it means |
|---|---|---|
| motA | `motility`, full 500 AU | the cell drives itself along instead of drifting |
| amilCP | `pigment`, blue, full 500 AU | the colony is stained, with no lamp on it |
| luxI | `signal` AHL, rate 0.00002 per AU per minute | makes the crowd signal the cell leaks out |
| ccdB | `toxin`, lethal 250 AU | past that level, over any antidote, the cell dies |
| ccdA | `antidote` against CcdB | holds the poison off, AU for AU |

`engine.outcomes(result, ids)` reads a finished run and returns all of it at once:
`swim` from 0 to 1, `stain`, `signals`, `poison` (with the minute it crossed, read off
the time course) and `alive`. The messages under the construct and the creature both
come from that one function, so they can never disagree.

A signal is **not** a protein. It gets a slot of its own in the state vector, is made
at `rate` times the level of the protein that makes it, and is lost at `kdSignal`,
0.0231 per minute, which is the same dilution a protein sees. A promoter reads it
exactly as it reads a chemical poured into the dish, and what the circuit makes is
added to what you poured, so a quorum switch cannot tell the two apart and a cell can
switch itself on with its own call. `engine.simulate` returns it under `signals` and
`signalSeries`, never under `final`, so nothing that iterates proteins trips over it.

The signal `luxI` makes is the same 3OC6-HSL the crowd slider pours in, so the rate is
set on that scale rather than in AU: a strong always-on `luxI` settles at 937 AU of
LuxI and holds the signal at about 0.81, past the Ks of 0.20, while the weak starter
J23117 leaves it near 0.05 and the switch shut. pLux still needs LuxR as well, so a
cell that calls to itself takes three genes: the caller, the helper, and whatever the
switch is driving.

### Crowding

A signal is leaked by every cell in the dish, not only by the one being modelled, so
`simulate` takes a `crowd`: a multiple of ordinary density, 1 by default, which scales
how fast a signal is made. 0.05 is a cell nearly on its own, 2 is packed wall to wall.
That is what makes a quorum circuit count the crowd rather than its own output, and it
is the whole of level nineteen. The interface shows it as a slider in the chemicals
panel, and only once the bench holds a part that cares about it. Each run records the
crowding it was made at, so an objective can ask for one answer sparse and another
packed.

Death is reported, not simulated: the run carries on after the toxin crosses, and the
outcome says at which minute it did. `analyticSteadyState` ignores signals on purpose,
since a cell calling to itself has feedback in it.

| Chemical | Parameter |
|---|---|
| IPTG | Ki = 0.10 mM |
| aTc | Ki = 0.05 ug/mL |
| arabinose | Ks = 0.20 % w/v, an activator, so it uses Ks rather than Ki |
| DAPG | Ki = 0.08 uM |
| 3OC6-HSL | Ks = 0.20 nM on pLux, and it needs LuxR as well as the signal |

### The host

The chassis is a standard laboratory strain, and its genome supplies some regulators:

```
LacI  1.0 AU
AraC  present, so pBAD responds to arabinose with no AraC part needed
TetR  0.0
cI    0.0
PhlF  0.0
LuxR  0.0
```

The absence of TetR is deliberate and is stated in the interface. It means pTet sits
fully on until the user expresses TetR themselves, which is the job of lesson five.
It is not a bug and it has not been papered over. cI is absent for the same reason, so
pLam also starts wide open and only closes once the circuit makes its own cI, and so is
PhlF, so the DAPG switch starts open too.

LuxR is the other way round. The quorum promoter pLux needs it, the host makes none, and
no chemical can stand in for it, so pLux is shut until the circuit builds its own helper.
A construct that uses pLux and makes no LuxR earns a warning (`no-activator`) saying so,
because the promoter looks perfectly healthy and the signal alone does nothing.

### Integration

RK4 at a fixed step, `dt = 0.2` minutes, over 240 minutes. The simulation returns the
whole time course as well as the final value per protein.

### Thresholds

A protein reads as ON above 300 AU and OFF below 100 AU.

### Steady state against a 240 minute run

Worth knowing before you check the numbers. The figures below are steady states, the
values the equations settle to:

```
J23119 + B0034 + GFP + B0015
  mRNA     4.35 AU     which is Pmax / kdm
  GFP      941 AU      which is ktl * rbs * m / kdp

pLac + B0034 + GFP + B0015, no IPTG
  regulation  0.0220
  GFP         21 AU, so OFF

the same circuit, IPTG at 1.0 mM
  regulation  0.996
  GFP         937 AU, so ON
```

A 240 minute run does not quite reach those values. Protein is lost by dilution with a
time constant of `1 / kdp`, which is 43.3 minutes, and 240 minutes is only 5.5 of those,
so a run lands about 0.39 percent short of the steady state. The first circuit settles at
937 AU after 240 minutes against a steady state of 941 AU. Both are asserted in the
tests, separately, so neither number can drift. The integrator is also checked against
the analytic steady state to within one percent, and halving the step changes the answer
by less than 0.1 percent.

## What is not yet sourced

The parameters above are internally consistent and the tests hold them in place, but
they are not yet traced to published measurements. Nothing in this repository should be
read as a quantitative claim about a real cell.

TODO, the citation pass:

- Anderson promoter relative strengths, from the iGEM Registry of Standard Biological
  Parts.
- Repressor response functions, from the Voigt lab's Cello work.
- The original repressilator parameters. The ring in level fourteen is a repressilator
  in shape but not in numbers: its period comes out near 80 minutes, against the two to
  three hours reported for the real one.
- ssrA tag half lives. The three tags here are 2, 6 and 15 minutes, which keeps the
  published ordering but is faster than the measured half lives, so that a tagged
  protein clears well inside a 240 minute run.

Each of the three needs its numbers pulled across, the units reconciled with the AU
scale used here, and a note in this file recording what was changed and what was kept.

## The cell panel

The panel is one picture split in two, working in tandem. On the left is the whole
cell: a rod shaped capsule that fills with the reporter's colour, from the bottom up,
as protein builds over the run, and whose membrane brightens with it. On the right is
the circuit itself, drawn large as a detail of one stretch of that cell's DNA, with
the polymerase crawling, the mRNA growing behind it, and ribosomes riding to make
protein. Two callout lines join a small ring on the cell to the circuit frame, so the
right side reads as a zoom of the left, and product dots run along them from the
circuit into the cell. Both sides are positions on the same animation clock, so one
run drives the whole picture. The counter and the panel's glow follow the first
reporter, as before.

The panel fits whatever width the centre column has: the construct strip scrolls
sideways when it is long, and the cell picture scales, so the right column is never
pushed off the page.

## Your creature and the petri dish

Every run grows a little creature, in the panel under the cell. It is not decoration:
each trait reads off the run, so the creature says something true about the circuit.

| Trait | Comes from |
|---|---|
| Glow | the reporter proteins, full at 900 AU |
| Colour | green, red, yellow, cyan or blue from one reporter. Amber from green with red, as red and green light look yellow-orange. Any other blend is worn as stripes. A reporter counts once it gives a quarter of the light. Dark below 100 AU |
| Freckles | one dark spot per 150 AU of blocker the circuit makes itself, up to six. The host's own LacI does not count |
| Swimming | the load: `1 - burden / 2.0`. A light load leaves energy to swim, a heavy one drifts |
| Tails | one per transcription unit, up to three |
| Size | a little plumper as the load climbs |

The name is built from the same traits, so a heavy amber circuit that represses itself
is a Freckled Marigold Drifter. The same construct always grows the same creature.
`Splice.creature.describe(run, construct)` returns it as plain JSON, and
`Splice.creatureView.drawPortrait(canvas, creature, timeMs)` draws it, for thumbnails.

The Petri dish tab seeds one of your cells in the middle of a dish and lets it grow.

- Cells divide every `ln 2 / kdp` minutes, which is the 30 minute doubling time the
  dilution rate already assumes, slowed by up to half again under a heavy load. The dish
  holds 200 cells.
- Each cell's proteins head for the level a 240 minute run of the real engine gives
  under that cell's own chemicals, at the rate `kdp`, which is how fast a dividing cell
  can change what it holds.
- Each cell carries its own expression noise, and a daughter inherits her mother's with a
  small nudge, so the colony grows patches of brighter and dimmer cousins.
- Click the dish to drip a chemical. Only the chemicals the circuit's switches answer to
  are offered. A drop spreads by diffusion, as a Gaussian whose width grows as
  `sigma^2 = s0^2 + 2 D t` with `s0 = 5` and `D = 0.6` dish units squared per minute, and
  whose peak falls so the total amount is kept. Cells near the drop flip first, and a
  wave of light spreads out from it.

One real second is 20 simulated minutes. With reduced motion turned on, the dish jumps
straight to the end of the run, and each drop jumps an hour on. The panel only animates
while it is on screen.

The Bestiary tab collects every kind of creature you have grown. A kind is a colour
(dark, green, red, yellow, cyan, amber or striped), plain or freckled, and a darter,
paddler or drifter: 42 kinds in all. The first of each kind is kept, with the date and
how many times you have grown it since, and the gaps show as silhouettes with a hint.
It is kept in local storage under `splice.bestiary.v1`.

Creatures can wear hats. Three come built in (beanie, top hat and mortarboard), and
nothing puts one on yet: that is for lab ranks to decide. The hooks are
`Splice.creatureView.setHat(id)`, `setHat(null)`, `hats()`, and
`registerHat(id, { name, draw(ctx, anchor, palette) })` for new ones.

Two more events go out on `document`: `splice:creature` after every run, with the
creature, its kind, whether it is new to the bestiary, and how many kinds are found;
and `splice:dish` a few times a second while the dish grows, with its cell count, how
many are lit, and the minutes gone.

`js/app.js` fires a `splice:run` event on `document` after every run, with the run, the
validation, the construct, and the chemicals in `detail`. The creature panel listens for
it, and anything else can too.

## The gel tank

Somebody leaves a plasmid on the bench with no label. Cut it, run the pieces down the
gel, and work out from where the bands land which of the plasmids on the bench it was.
It is the one piece of lab work in the game that needs no simulation: it is addition on
lengths of DNA, and every length is on the card beside the tank.

| What the gel does | How |
|---|---|
| The cut | a double digest at the scar in front of every promoter, so a piece is one transcription unit, from its promoter to just before the next |
| The backbone | the plasmid the construct is carried in adds a band of 2686 bp to every lane, and anything sitting before the first promoter travels with it |
| How far a band runs | with the logarithm of its length, between 4000 bp at the well and 80 bp at the far end, so every halving moves a band the same distance |
| What counts as two bands | lengths six per cent apart. Closer than that and they run as one, on the gel and in the puzzle |
| The plasmids on the bench | the answer, plus mutations of it, each one checked against every other to be readable before the puzzle is handed over. No puzzle is a coin toss |
| Getting harder | one stretch and three plasmids, then two stretches, then four plasmids, then three stretches with degradation tags in the mix |

Part lengths are the real ones, rounded, and they live in `js/gel.js` rather than in
`js/parts.js` because nothing else in the game asks how long a part is. **Adding a part
means adding its length there**, and `test/gel.test.mjs` fails by name if you forget.

Reading a plasmid right pays coins, more for a run of them, and a wrong call shows
whose bands they were and what every plasmid on the bench would have given. Two
achievements come from it: Gel Reader and Steady Hand. The record lives under
`splice.gel.v1`.

## The microscope

A run that makes something can be put under the microscope, from the button under the
cell. The cell is stained, the view zooms in, and each round names one protein to tag:
click every speck of it and leave the rest alone.

The slide is honest about where its colours come from. A reporter glows its own colour,
because it needs no stain. A blocker is invisible in a real cell, so it takes the colour
of the stain used on it: violet, then magenta, then silver, handed out brightest protein
first so the key never shuffles between slides. Reporters are round specks; blockers are
short rods. The clutter is ribosomes and loose mRNA, small and grey, and a tap that
catches one counts against you.

| What the slide does | How |
|---|---|
| Which proteins appear | every protein above 25 AU at the end of the run |
| How many specks each one gets | one per 60 AU, from 4 to 14 |
| Where the specks sit | one to a cell of a 12 by 12 grid, scattered from a seed built out of the construct and the chemicals, so the same run always gives the same slide |
| What a round asks for | one protein per round, up to three, faintest asked for first |
| The score | the share of the asked-for specks tagged, each wrong tap costing one find. Three stars for a clean sweep, two above 80 per cent, one above half |

`js/microscope.js` is pure and depends only on `js/parts.js`, like the engine, and
`test/microscope.test.mjs` plays a slide through. The drawing and the storage live in
`js/microscope-ui.js`, which follows the game through the hooks on `Splice.app` and
keeps its own record under `splice.microscope.v1`. Two achievements come from it: a
clean slide, and a hundred proteins tagged.

## Editing the construct

Parts are not only added at the end. Every gap between blocks is clickable, and the
one with the cyan marker is where the next part from the palette goes, so a part can
be dropped in anywhere along the strip. Each block has a small `×` that takes it
out from any position, and the keyboard still works on a focused block: the arrow keys
move it and Delete removes it. The marker and the selection are plain state, not the
DOM, so the strip is always redrawn from the construct.

### Stretches

Nothing in a circuit is one block long. A selection is therefore a stretch: an anchor
and a head, made by shift-clicking a second block or by holding Shift with the arrow
keys, and every edit works on the whole of it. Copy, cut, paste, duplicate and delete
sit on the bar under the strip, and on the keys every editor uses:

| Keys | What it does |
| --- | --- |
| Shift and click, or Shift and arrows | Take in a stretch |
| Ctrl or Cmd with C, X, V | Copy, cut, paste at the marker |
| Ctrl or Cmd with D | Duplicate the stretch, in place |
| Ctrl or Cmd with A | Take in the whole construct |
| Ctrl or Cmd with Z, and with Shift | Step back, and step forward again |

A block can also be dragged to another gap, and dragging any block of a selected
stretch takes the stretch with it. `js/editor.js` holds all of it as pure functions
from one list of part ids to another, the step-back and step-forward stacks included,
so `js/app.js` is left with the pointers, the keys and the paint.

### Cassettes

A stretch worth having again is saved as a cassette: a name and a list of part ids,
under `splice.cassettes.v1`, apart from both the progress payload and the shelf.
Cassettes show in a drawer under the parts and go in whole at the marker. A cassette
holding a part this level has not granted is shown but cannot be used, so a cassette
built in the sandbox is a thing to look forward to on a level rather than a way round
the lesson. Twenty-four are kept, newest first.

### The inspector

Under the strip, the block in hand is described from the model rather than from a
second copy of the rules: which stretch it belongs to, what drives it, what it makes,
how fast it is lost, and any error or warning the checker has pinned to that block.
`editor.inspect` builds it from `engine.parse` and `engine.validate`, so the panel
cannot drift from the maths behind the Run button.

## Challenges

The Challenges panel, under the achievements, holds three things to do once a level is
cleared. None of them touches the main save: they keep their own record under
`splice.challenges.v1`, and the free build never records anything.

### Chaos events

Press Chaos on, and every run in which something glows gets a surprise part way
through. Each event is a timed change to the model, handed to `engine.simulate` as its
`events` option, so the maths is the same maths:

| Event | When | What changes |
|---|---|---|
| Virus | 150 to 200 min | `ktl` times 0.2, the ribosomes are taken over |
| Heat shock | 140 to 200 min | `kdp` times 5, proteins unfold and are cleared |
| Sugar rush | 150 to 200 min | `kdp` times 2.5 as the cell grows in a rush, and arabinose up by 0.5 |

A circuit survives when every reporter that glows on a calm run of the same construct
and chemicals still reads ON at the end of the chaotic one. The numbers are set so the
strong four-block answer to lesson one survives all three, ending around 640 to 730 AU,
while the lean one on the medium promoter, which settles at 375 AU, survives none. That
makes chaos a trade against the light load star: spare glow costs load. The tests pin
both of those facts.

With no events, `simulate` is exactly what it was, and a test checks that too.

### Speedruns and fewest blocks

Start speedrun puts the level back to its seed and starts the clock; the clock stops
on the run that clears it. A clear means one construct met every objective, so a switch
still has to be dark and then lit from the same design. Every clear, timed or not, also
counts towards the fewest blocks record. Both bests are kept per level.

### The parts album

Six collectable parts are in `js/parts.js`, marked `collectable: true` with
`unlockedIn: null`: Yellow glow (YFP), Cyan glow (CFP), J23104, J23105, B0030, and
B0012. One drops, at random from those not yet owned, the first time each level reaches
three stars, and one more the first time every chaos event has been survived. A part
found goes straight into the palette. A collectable part never shows as a padlock: the
album is where the missing ones are.

### The bench-off

Four scored competitions on the card table in the common room (`js/contest.js`,
`js/contest-ui.js`): brightest per block, both colours at once, the widest switch, and
quickest to the line. Each states one rule for scoring and nothing else. The bench is
open, so the job is to find a better circuit than anyone else has.

The department's entries are real constructs, scored by the same engine at the same
moment the table is drawn, so no score is a number somebody typed in and the ladder
cannot drift away from the simulation. Scores are always "higher is better", so one
table draws them all, and your best sits in the ladder by score rather than in a list
of its own. A test checks that every ladder can actually be beaten.

Everything stays on this machine. Nothing is sent anywhere, and the tests forbid this
code from mentioning a network at all. Your best is kept per player in
`splice.contest.v1`.

### The swimming dish

A circuit used as a cell's steering, on the flow dish on the lab bench
(`js/swim.js`, `js/swim-ui.js`). A bacterium has two gears and no steering wheel: its
tail turns one way and it runs in a straight line, or flicks the other way and it stops
dead, spins and sets off somewhere new. All a circuit can do is set how often that
happens, and that is enough. `cheZ` keeps a cell running on, `cheY` makes it stop and
re-aim, and `motA` is still what gives it speed.

Nothing in the dish steers anything. Every tick each cell reads the dish *where it is
standing* -- sugar, tetracycline, the lamp, the warmth, and whatever its neighbours have
leaked into the signal field -- its circuit is solved at those conditions by the real
engine, and its proteins move towards that answer at each protein's own loss rate, so
expression lags. What the proteins do is how it swims. A cell piles up at the sugar
because it stops most often there; a lone cell sits still and a crowd travels because
the signal field is only loud where callers are; a strain finds a rival it cannot see
because it can smell it. Two things fall out of that which are worth knowing: a steering
gene wants a short-life tag, or the cell is acting on where it was half an hour ago, and
a kill switch wants its antidote to be the thing the sensor makes.

Six dishes, opening as the campaign goes on: find the sugar, nothing leaves the light (a
containment licence, with an escape test), follow the lamp, swarm only in a crowd, follow
the other strain, and a race against Dr Vance. Each one is marked on what the dish did,
each has a worked answer that a test plays through, and a test also proves that a fast
cell with no steering wins none of them. The record is `splice.swim.v1`;
`tools/check-swim.mjs` plays all six in a real browser.

### The mother machine

The flask model in `js/engine.js` is right about ten billion cells and wrong about one.
`js/noise.js` counts molecules instead: whole numbers, made in bursts, shared out by a
coin toss when the cell divides. Three things come out of that which no amount of
integrating will give you.

Expression is bursty. A switchable starter flicks open and shut rather than sitting at a
setting, and while it is open a handful of messages are made; each message is then read
many times before it is destroyed, so protein arrives in parcels of about `ktl x RBS
strength / kdm`. Make the same light with a strong landing pad and you get few big
parcels and a wide family; make it with a weak pad and a stronger starter and you get
many small ones and a narrow family, at the same average. That is the Ozbudak 2002
result, and it is a job you can play.

Division is a coin toss. Nothing counts anything out: every molecule, message and
plasmid ring picks a daughter, so the split is binomial and the fewer there are of a
thing the more lopsided it gets. Rings replicate back towards a set point rather than
simply doubling, which is why copy number scatters without a line ever losing the
construct. Dilution is not a reaction here at all -- molecules are lost only to their own
tag, and the halving happens where it really happens. Averaged over a cycle the trench
and the flask agree to within a sixth, which a test holds to.

What you watch is a mother machine: channels closed at one end, the mother held at the
top, her daughters pushed down behind her and out. Under the channels the same cells are
drawn as a family tree, so a state that is handed down is a block of one colour and a
cell that changed its mind is a row that breaks the pattern. Four jobs: watch sisters
disagree, hold a brightness quietly, split one strain into two states that both hold,
and survive a dose that nothing in the dish could see coming -- which only a population
already split survives, and only if holding the defence was paying for itself in the
cells that had it. The record is `splice.trench.v1`; `tools/check-trench.mjs` plays all
four in a real browser.

### The problem board

Stated biological problems, outside the campaign, posted on the lab clock's Challenges
panel (`js/problems.js`, `js/problems-ui.js`). A problem says what the cell has to do
and leaves how to it: nothing is seeded, no answer is shown, and it is judged on what
the dish does, so any circuit that behaves right is right. They are harder than the
levels beside them on purpose, because a level teaches one idea and a problem asks for
a working strain: smell the cold room, a light that comes on in the dark, both inputs
or nothing, bright on a load under 1.5, a reading in four blocks, a latch that holds
after the wash.

Each goal is a small spec, turned into an objective of the shape the mission panel
already draws: a `reading` (a colour, on or off or inside a band, in named conditions),
a `scent` with the lid off, a `budget` of blocks, a `load`, or a `hold`, which reads the
time course at one minute so a scripted wash can be judged. A problem is posted once
enough levels are passed to have been given its parts, and a test plays every problem
with a reference answer, checks the bench holds it, and checks that circuits doing the
wrong thing are refused. Solved problems are kept per player in `splice.problems.v1`.

### Reverse engineering: the case files

Somebody else's circuit, hidden, and the readings their dish gave. The library's card
catalogue (`js/reverse.js`, `js/reverse-ui.js`) hands you the notebook and nothing
else: a row per condition, with what that plate read in it. Build anything that reads
the same and the case is cracked.

Nothing compares your parts with theirs. A case is judged on behaviour alone: every
colour the hidden dish shows must read the same in yours, within a quarter either way
or 40 AU on a dim plate, whichever is kinder, and two dark dishes count as the same
whatever the numbers. A colour of your own that their plate never showed is a miss. So
a weak starter on a strong site and a strong starter on a weak site are both right if
the light comes out the same, and the late case is built so that several answers do.

The readings are never written by hand. Each case carries a hidden construct that is
run through the engine when the case is opened, so a change to the simulation moves
the case rather than making it unsolvable. A test plays every case with its own answer,
checks that each bench holds an answer and asks for nothing the player has not been
given by then, and that a circuit which behaves differently is refused.

A case is played as a custom level, like the daily puzzle, with one objective per
dish. The record is per player, in `splice.reverse.v1`.

### The daily puzzle

One puzzle a day, made from the date alone by `js/daily.js`, so it needs no server and
is the same for everyone. It is on the map and in the Challenges panel. Four kinds take
turns: land a glow in a band, land two glows in two bands, flip a switch into a band,
or keep a glow on through a chaos event that strikes every run.

Each puzzle is built backwards. A hidden answer is put together from real parts and run
through the engine, and the targets, the bench (the answer's parts plus three decoys)
and the block limit are read off it, so every puzzle has an answer by construction. A
test solves a whole year of them.

Every run that simulates is a guess and goes on the share grid: green for solved,
yellow when every glow is near its target, black otherwise. Runs after the solve do not
count. The streak counts back from today, or from yesterday while today is still open,
so it never breaks before the day is out. Copy result puts the grid, the run count,
the blocks and the streak on the clipboard, and never the answer.

The daily is played as a custom level: `Splice.app.enterCustom(level)` puts it on the
bench while the campaign level and its construct wait untouched, and it earns no stars
or experience. Its record lives under `splice.daily.v1`.

## The lab

Five things sit around the bench, all of them built on the hook seam in `js/app.js` and
all of them keeping their own record under `splice.lab.v1`, so the campaign save is never
touched.

**Visitors.** Pellet, the lab cat, turns up unannounced and contributes nothing but
company. Dr Imogen Vance, from down the corridor, arrives with a wager: pass this level
in five blocks, or on your very next run, or with the load under 1.00. Winning one pays
experience; losing one means she tells the story at coffee. `js/visitors.js` holds the
lines and the judging, and takes its randomness as an argument so a test can decide the
afternoon.

**The contracts board.** Clients pin jobs to the wall: a brewery that wants a sugar
alarm, a children's ward that wants a night light that never gets too bright, a water
board that wants an arsenic sniffer. A contract's ask is plain data, so it can be shown
as a sentence and judged the way a level's objectives are judged, against the recent runs
of one construct. A job that asks for a dark run and a bright one needs both. Some pay a
rare part, which goes straight into the palette through `setExtraUnlocked`.

**Mutations.** Leave one construct in the incubator run after run and the cells drift. A
mutation lands on a block and becomes a factor on what that block does, handed to
`engine.simulate` as its `mutations` option: `{ blockIndex: factor }`. A promoter's
factor scales its output, a Volume block's scales how hard the ribosomes land, a
gene's scales the protein that copy makes. Rebuilding the block clears it; that is the
fix. Some of them are a gift, and leaving one in place to use it earns an achievement.

**Lab gear.** Experience buys a faster incubator, a cold shelf that calms mutations, a
bigger notice board, a bed for the cat, a whiteboard for wagers and a
quiet incubator room. Experience is never taken away, because ranks are measured on
everything ever earned: the shop spends from a separate purse, and what is left to spend
is what you have earned minus what you have spent.

## Adding a part

`js/parts.js` is the extension point. It is plain data, and the only other file a new
part needs is `js/gel.js`, which must learn how long it is in base pairs, or the gel
would show it as nothing. A test names the part you forgot.

Add one object to `PARTS`:

```js
{
  id: 'J23101', type: 'promoter', plain: 'Always-on, medium strong', lab: 'J23101',
  desc: 'Reads the DNA after it all the time, a little faster than medium.',
  pmax: 0.70, regulation: { kind: 'constitutive' },
  unlockedIn: 1, shown: true,
}
```

Every part needs `id`, `type`, `plain`, `lab`, `desc`, `unlockedIn`, and `shown`. The
rest depends on the type:

- `promoter` needs `pmax` and a `regulation` block, whose `kind` is `constitutive`,
  `repressed` (with `blocker`, `K`, and `n`), `activated` (with `inducer`, `Ks`, and
  `n`), `coactivated` (with `activator`, `inducer`, `Ka`, `Ks`, and `n`), or `sensed`
  (with `sense`, `direction`, `at`, `width`, and `leak`), which reads a condition in
  `ENVIRONMENT` rather than anything poured in:
  regulation = leak + (1 − leak) / (1 + e^(−(V − at) / width)), the sign flipped for a
  falling sense. A new
  blocker or opener also needs its protein listed in `HOST.regulators`, at 0.0 where
  the host makes none, so the model tracks it.
- `rbs` needs `strength`, relative to B0034.
- `cds` needs `protein` and `colour`, and sets `reporter: true` if its level should be
  shown on the counter, `blocks` if it is a blocker, or `activates` if it is an opener.
  A reporter may carry `brightness`, the light it gives per unit of reading against the
  original GFP at 1.00.
- `terminator` needs `readthrough`.
- `tag` needs `halfLife`, in minutes.
- `guide` needs `target`, one promoter id or a list of them.
- `tune` needs `factor`, what it leaves the starter in front of it running at. It goes
  straight after its promoter, before the landing pad, and one promoter takes one dial.
- `site` needs `family`, naming the recombinase that works on it. A `cds` that carries
  `flips` with the same family name is that recombinase.

`shown: false` keeps a part in the model but out of the interface. `unlockedIn` names the lesson that grants the part;
anything the current lesson has not granted appears with a padlock saying which lesson
will.

A new part also needs no new lab book page. Pages for parts and chemicals are built
from `js/parts.js`, so the figures quoted on a page are the figures the model uses, and
a new part appears in the book as soon as it appears in the palette.

A new part needs no new glyph. Glyphs are chosen by `type`, so the four SBOL shapes
cover every part there will ever be.

## The lab book

The lab book is the reference the player can open at any time, with the L key or the
button in the top bar. It opens over the game rather than replacing it, so looking
something up never costs anyone their construct.

`js/labbook.js` holds it, as plain data and pure helpers. It depends on `js/parts.js`
and nothing else, and a test asserts that it touches neither `window` nor `document`, so
the prose can be read and checked on its own.

There are two kinds of page:

- **Concept pages**, written by hand: DNA, the construct, from DNA to protein, a
  stretch, arbitrary units, the four kinds of block, readthrough, blockers, inducers,
  activators, dose, target bands, inverters, the chassis, load on the cell, reporters,
  and tuning by part choice.
- **Part and chemical pages**, generated from `js/parts.js`. Their numbers cannot drift
  from the model, because they are the model's own numbers, and the tests pin several
  of them.

Each page carries a plain title and a lab title, so it follows the naming the player
chose, a one-line summary, what the thing is and how it works, an "In Splice" section
saying how the game models it, and links to related pages.

A page unlocks at the lesson that first uses it, and a locked page still shows its title
and which lesson will open it, so the contents is also a map of what is still to come.
A page the player has not read yet is flagged, and the button in the bar carries a dot
while anything is unread.

Other code links into the book through `Splice.openLabBook(id)`, which opens it at that
page. Ids are stable, and common synonyms resolve too, so `openLabBook('cds')` and
`openLabBook('gene')` reach the same page. That hook is what lets a first-time
explanation elsewhere in the game say "read more" without repeating the prose.

## The lessons

1. **Make it glow.** Promoter, ribosome entry site, GFP, terminator. Pass with green
   glow above 300 AU and no errors.
2. **Switch it on.** Unlocks pLac, the medium entry site B0032, the LacI gene, and the
   IPTG chemical. The host's own LacI holds pLac shut, so the job is a construct that
   is dark (below 100 AU) with no IPTG and lit (above 300 AU) with it. The third
   objective checks the two runs used the same construct, so swapping a weak promoter
   for a strong one between runs does not count. Two traps are deliberate and the
   hints name them: B0032 lands at 281 AU with IPTG, just short, and expressing extra
   LacI swamps the IPTG, so the switch never opens.
3. **Two colours.** Unlocks RFP. Build one cell that glows green and red at once,
   above 300 AU each, with no errors. Either route works and the hints name both: a
   second gene in the same unit, each with its own entry site, or a whole second
   transcription unit with its own promoter. Earns the Full Spectrum achievement.
4. **Switch on with sugar.** Unlocks pBAD and the sugar chemical (arabinose). The same
   dark/lit/one-construct shape as lesson two, but the opposite mechanism: pBAD is an
   activator, off until sugar switches it on, rather than a promoter held shut by a
   blocker. B0032 is again the deliberate near miss, landing at 218 AU with sugar.
5. **Make your own blocker.** Unlocks pTet, the TetR gene, the weak terminator B0010,
   and the aTc chemical. The
   host makes no TetR, so the aTc switch starts wide open: the seed glows on its own.
   The job is to build the blocker yourself in a second transcription unit, keeping
   the switch dark without aTc and lit with it. The trap is quantitative and is the
   point of the lesson: a strong promoter and strong entry site make so much TetR that
   aTc cannot pull it off, so the blocker has to be driven weakly (J23117 + B0031).

### Chapter three, Logic

Opens on 20 stars. These five are the first to ask the cell for a decision rather than a
reading, and all of them lean on degradation tags.

11. **Make it spoil.** Unlocks the three tags. The strong starter and strong entry site
    have to stay, so the only way into the 40 to 100 AU band is a tag, and the second
    objective rules out the weak-parts route: the glow has to be halfway there inside
    ten minutes, which an untagged protein never is. LVA lands at 63 AU, AAV at 188 and
    ASV at 470, so one of the three is right and the hints say what the other two do.
12. **Say no.** The NOT gate. pLac drives tagged TetR, and TetR shuts pTet, which drives
    the green. Lit at 582 AU with no IPTG and dark at 19 AU with it. Both dials matter:
    the blocker needs the weak entry site B0031 and the fast tag, and every other
    combination leaves the gate dark in both states, which is the trap the level is
    about.
13. **One at a time.** The toggle. Two stretches, each making the blocker for the
    other's starter, with a colour hung off each side. Green alone at 337 AU with no
    IPTG, red alone at 932 AU with it, and never both.
14. **Make it blink.** The repressilator: pLac makes TetR, pTet makes cI, pLam makes
    LacI, all three tagged, with the green hung off one of them. Unlocks cI and pLam.
    The objective is the rhythm rather than the brightness, three rises and falls in one
    run, which is what the model actually gives: a period near 80 minutes and a swing of
    about 12 to 29 AU. The middle tag is the one that keeps time, because untagged
    blockers are too slow to come round inside a run and the fastest tag damps the ring.
15. **Stop means stop.** A repair job, and the only level that opens on a broken
    construct. The red stretch reads at 197 AU instead of 75 because the weak terminator
    B0010 in front of it is letting 15 percent of the reading through. Swapping it for a
    strong one is the fix.

### Chapter four, Out in the world

Opens on 30 stars. Light stops being the point here: every level is judged on what the
cell does, through `engine.outcomes`, and the reference answers are played against the
real simulator in `test/chapter-four.test.mjs`.

16. **Get it moving.** Unlocks motA. A full set of motors is 500 AU, and the strong
    pair lands at 937, so the teaching answer takes all three stars. Nothing in this
    level glows at all, which is the point being made.
17. **Blue without a lamp.** Unlocks amilCP. The bench opens on last chapter's glowing
    construct, and the second objective asks for every reporter under 100 AU, so the
    glow has to come out rather than be dimmed.
18. **Call and answer.** Unlocks luxI. The quorum switch and its helper came with
    chapter three, and pouring the signal in is what the player already knows how to
    do; here the cell makes its own. Caller, helper and switch is 12 blocks at a load
    of 2.25, and the objective refuses any run with the slider on.
19. **Wait for a crowd.** No new parts: the puzzle is the setting. The same construct
    has to be dark at 0.10 crowding and lit at 0.90 or more, so it takes two runs. A
    strong helper opens the switch on almost no signal and fails the first half; the
    weak entry site B0031 in front of LuxR is the answer, at 24 AU alone and 730 in a
    full flask.
20. **Nothing leaves the lab.** Unlocks ccdB and ccdA. The containment circuit is
    chapter three's NOT gate pointed at a poison: pLac makes tagged TetR, TetR shuts
    pTet, and pTet drives the toxin. Fed IPTG it lives and glows; starved it passes
    250 AU of poison and dies at minute 20. The strong entry site in front of the
    blocker leaks enough to hold the poison off even with no IPTG, which is the trap.

The finale, **The field trial**, is three stages in order: something that works (motor
and stain in one cell), only in company (the quorum circuit, run sparse and packed),
and the licence (fed and starved). Chaos is on, as in every finale. Two copies of the
reporter on the quorum switch are what carry that stage through a heat shock while
still leaving it dark alone.

Objectives are awarded one at a time and kept, because a switch cannot be dark and
lit in the same run. Lessons two, four, and five share one set of switch checks, each
naming only its reporter and its chemical. A lesson can also declare a `nudge`, one
line after each run saying what to try next, and a `chemicals` list; chemicals no
lesson has granted yet show with a padlock, like parts.

## Stars

Every lesson is graded out of three, and all three say what they want before the first
run.

1. **The goal.** Every objective met. This is the pass, and it is what opens the next
   lesson.
2. **Tidy.** Passed with no more blocks than the lesson's `par.parts`.
3. **Light.** Passed with the load on the cell at or below `par.burden`, or, where a
   lesson declares a `bonus` objective, that objective instead.

Stars two and three are properties of the construct rather than of a run. That is
deliberate: a switch lesson is dark on one run and lit on the next, so no single run
could carry the grade. A lesson keeps its best grade, so going back with a scruffier
answer never costs a star, and each star is worth 50 experience the first time it is
earned.

Par for every lesson is checked against the simulator in `test/stars.test.mjs`, so a
star cannot ask for something the unlocked parts cannot reach.

The load on the cell is the burden the validator already computes: the sum over genes
of promoter strength times entry site strength. The meter under the construct shows it
against the limit of 2.0, with a notch at par for the third star, and it updates as
parts are placed rather than only after a run.

## The map, the chapters, and the sandbox

The game opens on the map rather than on a level. Every level is a node showing its
number, its title and the stars it is holding, and the map is drawn from the lesson
data, so a level added to `js/lessons.js` appears there with no further work.

- **Chapter one, Learning to splice.** The five lessons. Each one opens when the one
  before it is passed.
- **Chapter three, Logic.** Five levels, open together once 20 stars are held, built on
  degradation tags: an inverter, a toggle, a blinker, and a readthrough repair.
- **Chapter two, Harder problems.** Five challenge levels, open together once eight
  stars are held across chapter one. They unlock no new parts, because the lessons
  granted them all, and they carry no teaching: a goal, a hint ladder, and a target
  that is usually a band rather than a threshold. Every one was checked against the
  simulator before it was written, and `test/chapter-two.test.mjs` keeps it that way.
- **The sandbox** opens once chapter one is finished. Every part, every chemical, the
  fine control open, nothing marked. It keeps its own construct, so the campaign and
  the sandbox never overwrite each other.

Levels six to ten are, in order: land the glow in a band; one bright colour and one
faint; a light either chemical can switch on; a colour per chemical; and dialling a
dose until the glow sits just over the line.

## The storyline and the briefings

`js/story.js` holds two things, deliberately kept apart.

**The story** is the thread through the game: an opening, a line for each chapter, and
a line or two for each level saying who asked for this and why. It is colour and never
instruction. A test holds it to that by checking no story line names a part.

**The briefings** are the explanations. Each names one idea the game is about to lean
on for the first time, in a sentence, in plain words, and a level lists the ideas it
introduces. The interface shows them on the level that introduces them and not again.
Every briefing carries a `lab` id rather than the long version, so the lab book holds
the detail and this file does not repeat it: a Read more button appears whenever
`Splice.openLabBook` is loaded, and nothing breaks when it is not.

Tests pin the rules that make the briefings worth reading: every level introduces at
least one idea, an idea is introduced exactly once and no later than the level that
needs it, nothing is written and never shown, and no briefing names a part, because a
briefing explains an idea and never hands over the answer.

Parts carry their own first-time note: from level two on, a part the current level has
just granted is tagged in the palette with what it is for.

## Lab ranks

Experience buys a rank, and a rank hands over something you can see: Undergrad at a
borrowed bench, Postgrad at 300, Postdoc at 1,200, Lecturer at 2,500, Reader at 3,900, and
Professor at 5,200. A typical player is promoted once early in chapter one and then once
at each chapter's finale; [docs/economy.md](docs/economy.md) has the whole curve.
`js/ranks.js` holds the ladder and is plain data, like the lesson layer.

Three kinds of thing are unlocked, kept apart on purpose:

- **bench** dressing, drawn here: a nameplate carrying your rank, a lamp over the
  construct, a brass plaque on the frame. Each is a class on the app, so the drawing
  lives in the stylesheet.
- **hats**, worn by the creature. `ranks.hatFor(xp)` says which one is earned and
  `js/creature-view.js` owns how it looks, so neither file reaches into the other.
- **rooms** of the lab, one per promotion. `js/ranks.js` names them; `js/rooms.js`
  holds what is in each one, what it is worth, and the scene that hands over the key.

A rank reached is a rank held. A test checks the top rank asks for more than every star
on every level, so Professor means something, but that taking every star and every
achievement does reach it.

### The rooms, and the promotion scene

A title with a sticker on it is not a reward, so every promotion opens a room. The
corridor door on the wall shows all five, the open ones you can walk into and the later
ones locked with the rank that opens them:

| Room | Rank | What it is worth |
| --- | --- | --- |
| Your own bench | Postgrad | A window bench and a shelf of your own: ten more kept constructs |
| The cold room | Postdoc | Racks at four degrees: sixteen more cassettes than the drawer takes |
| The teaching room | Lecturer | A lectern holding every briefing you have been given, to read again |
| The culture room | Reader | Lit tanks down the wall, your last creature growing in one |
| The corner office | Professor | Your name on the door, and the whole climb on the wall behind the desk |

The slots a room earns are passed in rather than built in: `shelf.addEntry(list, entry,
limit)` and `editor.addCassette(list, entry, limit)` default to the bench's own forty
and twenty-four, and `js/app.js` passes `shelf.LIMIT + rooms.perksFor(xp).keepSlots`.
Storage holds up to a higher ceiling either way, so a shelf is never quietly truncated
because a save was read before the experience in it was.

A promotion plays a short scene: Professor Ode, who runs the lab and tops the glow-off
ladder, says three or four lines and hands over the key. `rooms.promotionFor(xpBefore,
xpAfter)` decides when, so it plays on the run that crosses the line and never again,
and the office keeps every scene to be read back. `js/rooms.js` is pure, `js/rooms-ui.js`
draws it, and the rooms themselves are pixel art in `js/lab.js` like every other prop.

## The chapter finales

Each chapter ends in a boss: one level in three stages, opened by passing every level
in the chapter, and sitting across the bottom of that chapter on the map.

A boss's objectives are a flat list, as every level's are. The `stages` only say which
of them belong together and in what order, and a stage is reached once every objective
of the stage before it is met. Nothing else in the scoring, the saving or the stars had
to change, and because an objective met is kept, each stage can want a different
construct: clear one, tear it down, build the next.

Chaos comes on when you walk in, because that is the level's own terms, and the toggle
still works if you would rather it did not. That constrains the design: no stage is
graded as a band, and the dark side of a gate is given room to 200 AU, because a sugar
rush genuinely does raise a sugar switch. `test/bosses.test.mjs` plays a reference
answer through every stage calm and under all three events, so a stage that only works
on a calm day cannot get in.

*The night shift* ends chapter one, *The commission* chapter two, and *The inspection*
chapter three: a gate that says no, a cell that picks a side, and a stop that holds.

*Nobody works alone* ends chapter seven, and it is the first finale judged in a flask:
it carries a `partner` as its levels do, and `tEnd` of 360 rather than 240, because a
round trip across two cells is three steps of protein and a heat shock knocks all three
down at once. At four hours the last stage is still climbing back when the run ends.

A boss grants what its chapter taught and nothing from the chapter after, which is what
`grantsThrough` is for. Its stars are measured where every level's are, on the construct
you end on, so the last stage is the one worth building well.

## Achievements

Stars grade one level. Achievements are for everything that cuts across levels: the
lean answer, the hundredth run, every chemical tried at least once, a circuit that came
through a chaos event still glowing. `js/achievements.js` holds all eighteen and is
pure: no DOM, no storage, nothing but `parts.js` under it.

Each one says what it wants *before* it is earned, because an achievement nobody can
aim at is only a surprise. The board swaps that line for what you did once it is yours.

Three pieces keep it testable:

- a **view** of one run: the same context the level's own objectives are checked
  against, plus the level and what the run scored.
- the **stats**, the counters that outlive a run. `recordRun(stats, view)` is pure, so
  a caller can compare before and after.
- **notes**, for facts only another module knows: a chaos event survived, a creature
  grown, a dish full of light. They arrive through `Splice.app.note(id, value)`, which
  is the only way in. A number is kept at its highest; leave the value out for a plain
  fact. The ids are `chaos-survived`, `chaos-all-survived`, `chaos-survived-lean`,
  `cells-lit` and `creatures-found`.

An achievement that names a module in `needs` is left off the board entirely when that
module is not on the page, rather than sitting there unreachable. An achievement is
earned once and never lost, so a later scruffier run cannot take one back.

The three badges that came before kept their ids, so a save made before this carries
its badges straight over.

## Profiles and save files

The Profile button (or Y) opens who is playing: their name, rank, experience, stars,
achievements, creatures and shelf, with their most-grown creature in its hat. Up to six
players can share one computer, each with their own bench. The title card says who is
playing, with a Change button.

`js/profiles.js` is pure and does the bookkeeping. The player being played lives in the
same storage keys as always (progress, shelf, bestiary, challenges, daily puzzle, hat),
so nothing else in the game knows profiles exist, and a save from before profiles simply
becomes Player 1. Other players are parked as a copy of those keys under
`splice.profile.<id>`, and switching parks one, unparks the other and reloads. Sound,
music, volume and settings belong to the computer and never move. A test fails if any
file stores a key that profiles.js does not list as one or the other, so a new saved
thing has to be placed on purpose.

Download save writes a `.json` file (`format: 'splice-save'`); Load save reads one back as
a new player or over the current one, after checking it hard. `js/profile-ui.js` draws
the panel as a dialog, or inside any container passed to `Splice.profileUI.mount()`, and
anything with a `data-open-profile` attribute opens it.

The save as a whole has a version, kept in its own player key (`splice.save.v1`), so it
is parked, exported and imported with the player. A save with none is version 0, which is
every save made before it existed. `js/save-boot.js` runs first on every page load and
brings the active player and every parked one up to date through the steps in
`js/migrate.js`; a save file from a newer game is refused rather than rewritten. To change
the shape of a save, add a step there and raise its version, and old saves keep working.

## What this pass does not do

Deliberately not built yet: logic across more than two inputs, nested custom blocks,
cell division, the chart toggle, and SBML or GenBank export. What the dish
itself does with crowding is still only a number: the colony drawn in the petri dish
does not yet feed its own cell count back into the crowding slider, and co-culture, two
cell types in one dish signalling to each other, would need a second cell in the model
rather than a second stretch of DNA. Where it cost nothing, the
data model makes room for them.
