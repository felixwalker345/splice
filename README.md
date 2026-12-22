# Splice

Drag genetic parts onto a strand of DNA, add a chemical, and watch the cell light up.

Splice is one screen: a wall of drawers, a desk, a strand of DNA and a cell under the
microscope. Underneath it is a real model of gene expression, and that model is the part
of this repository worth reading. Everything else is a way of touching it.

Built for ages 10 and up, and for anyone who wants to see what a gene circuit is.

## Opening it

Double-click `index.html`. That is the whole installation: no build step, no packages,
no server. It is also published at <https://felixwalker345.github.io/splice/>.

## Playing it

Pull open a drawer and drag a piece onto the DNA. Drag a piece off, or into the bin, to
get rid of it. Click a piece to read what it does. The tubes pour a chemical into the
dish. The cell re-reads your DNA as you build, so there is no Run button.

A first circuit, left to right: **Milk-sugar switch**, **Full volume**, **Green glow**,
**Stop** — then tip in the milk sugar.

Six short goals run along the top, from "Make the cell glow green" to an inverter that
goes dark when the chemical goes in. Your desk and your ticks are kept in `localStorage`
under `splice.core.v1`.

## The science, in one line each

Every piece is a real part from the iGEM Registry, under an everyday name. The small
print under each name is the real one, and clicking a piece tells you both. There is a
longer page for teachers in [docs/science.md](docs/science.md).

## Running the tests

`node --test` runs the model tests (Node 20 or newer, nothing to install).

`node tools/smoke.mjs` opens the real page in Chromium, drags a circuit together, tips
in a chemical, checks the cell lights, and fails on any console error. It needs
Playwright: `npm i --no-save playwright && npx playwright install chromium`.

## What is in each file

| File | What it is |
|---|---|
| `js/parts.js` | The parts library: every promoter, RBS, gene, tag and terminator, each with its Registry ID or paper, its everyday name and its lab name. The extension point. |
| `js/engine.js` | The simulation. Pure functions, no window, no document, depends only on `parts.js` (and the two below). A test asserts that. |
| `js/metabolism.js` | The pathway solver, pure in the same way. |
| `js/physiology.js` | What the cell can afford: proteome budget and growth. |
| `js/editor.js` | Selection, ranges and list edits, pure, for the screen to lean on. |
| `js/goals.js` | The six goals. Pure: each runs the circuit itself under the conditions it cares about, so a goal cannot be passed by leaving a tube in a lucky position. |
| `js/core.js` | The screen: drawers, dragging, the cell, the goal card. No maths of its own, and a test asserts that too. |
| `css/core.css` | All of the styling. |
| `assets/art/` | The desk, drawers, tubes, tiles and cell. |

## House rules

[docs/rules.md](docs/rules.md) holds the rules this project is built under: greybox
before art, a word budget on screen, delete rather than hide, and no system added
without one taken away. [docs/later.md](docs/later.md) is where ideas wait.

## History

This was a much larger game: a campus, rooms, NPCs, a story, a shop, quests, minigames
and about forty other systems. It was stripped back to this core on 2026-12-20, and all
of it is still in the history at commit `17f7070` if any of it is ever wanted again.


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

## Adding a part

`js/parts.js` is the extension point, and it is plain data. A part added there works
everywhere at once, because every other file reads the library rather than a list of
its own. To put the part in a drawer as well, add its id to the matching row of `TRAY`
in `js/core.js`; a test checks that every id in `TRAY` is a real part.

Add one object to `PARTS`:

```js
{
  id: 'J23101', type: 'promoter', plain: 'Always on, medium', lab: 'J23101',
  desc: 'Reads the DNA after it all the time, a little faster than medium.',
  pmax: 0.70, regulation: { kind: 'constitutive' },
  unlockedIn: 1, shown: true,
}
```

Every part needs `id`, `type`, `plain`, `lab`, `desc`, `unlockedIn`, and `shown`.
`plain` is the everyday name a child reads, `lab` the real one in the small print, and
`desc` the line shown when the piece is clicked. The rest depends on the type:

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
  shown as a glow, `blocks` if it is a blocker, or `activates` if it is an opener.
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
