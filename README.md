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

## Running the tests

```
node --test
```

Node 20 or newer. There are no runtime dependencies and no development dependencies, so
there is nothing to install first. The tests use the built-in `node:test` runner and
`node:assert`, and they cover the parser, the validator, the reordering helper, and the
numbers in the model.

## What is in each file

```
index.html          markup and layout
css/splice.css      all styling
js/parts.js         the parts library, as plain data
js/engine.js        parse, validate, simulate. Pure functions
js/lessons.js       lesson definitions and the gamification config
js/app.js           everything that touches the DOM
js/audio.js         sound effects, the generated music bed, and their toggles
test/engine.test.mjs
test/lessons.test.mjs
test/music.test.mjs
assets/glyphs/      SBOL Visual glyphs, recoloured
assets/ui/          the three hand drawn sprites
assets/sfx/         see CREDITS.md
assets/fonts/       see CREDITS.md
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

## The model

Arbitrary units throughout, labelled AU in the interface. The parameters are internally
consistent, which is why the tests can pin them down, but they are not yet traced to
published measurements. See "What is not yet sourced" below.

### Transcription units

A promoter starts a unit. The unit collects (ribosome entry site, gene) pairs until a
terminator or the next promoter. Blocks before the first promoter belong to no unit, and
nothing is made from them.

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

`R` is the host background plus anything the circuit itself is making, so a circuit that
expresses its own blocker shuts its own promoter. That coupling is live in the
integrator, not bolted on afterwards.

### Per gene

```
dm/dt = A - kdm * m
dp/dt = ktl * rbs * m - kdp * p
```

One mRNA per gene, one pool per protein species. Two copies of the same gene feed the
same pool, which is why the interface warns that they add together.

### Constants

| Constant | Value | Meaning |
|---|---|---|
| `kdm` | 0.23 per minute | mRNA degradation |
| `kdp` | 0.0231 per minute | protein loss by dilution, at a 30 minute doubling time |
| `ktl` | 5.0 | protein per mRNA per minute, at an RBS strength of 1.0 |

### Parts

| Promoter | Pmax | Regulation |
|---|---|---|
| J23119 | 1.00 | constitutive |
| J23106 | 0.40 | constitutive |
| J23117 | 0.06 | constitutive |
| pLac | 1.00 | repressed by LacI, K = 0.15, n = 2 |
| pTet | 1.20 | repressed by TetR, K = 0.10, n = 2 |
| pBAD | 0.90 | activated by arabinose, Ks = 0.20, n = 2 |

| Ribosome entry site | Strength |
|---|---|
| B0034 | 1.00 |
| B0032 | 0.30 |
| B0031 | 0.07 |

| Terminator | Readthrough |
|---|---|
| B0015 | 0.02 |
| B0010 | 0.15 |

Readthrough is carried in the data but nothing reads it yet. It is there so that the
lesson which needs it does not have to change the parts file.

| Chemical | Parameter |
|---|---|
| IPTG | Ki = 0.10 mM |
| aTc | Ki = 0.05 ug/mL |
| arabinose | Ks = 0.20 % w/v, an activator, so it uses Ks rather than Ki |

### The host

The chassis is a standard laboratory strain, and its genome supplies some regulators:

```
LacI  1.0 AU
AraC  present, so pBAD responds to arabinose with no AraC part needed
TetR  0.0
```

The absence of TetR is deliberate and is stated in the interface. It means pTet sits
fully on until the user expresses TetR themselves, which is the job of lesson five.
It is not a bug and it has not been papered over.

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
- The original repressilator parameters.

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

## Editing the construct

Parts are not only added at the end. Every gap between blocks is clickable, and the
one with the cyan marker is where the next part from the palette goes, so a part can
be dropped in anywhere along the strip. Each block has a small `×` that takes it
out from any position, and the keyboard still works on a focused block: the arrow keys
move it and Delete removes it. The marker and the selection are plain state, not the
DOM, so the strip is always redrawn from the construct.

## Adding a part

`js/parts.js` is the extension point. It is plain data, and nothing else needs editing.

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
  `repressed` (with `blocker`, `K`, and `n`), or `activated` (with `inducer`, `Ks`,
  and `n`).
- `rbs` needs `strength`, relative to B0034.
- `cds` needs `protein` and `colour`, and sets `reporter: true` if its level should be
  shown on the counter, or `blocks` if it is a blocker.
- `terminator` needs `readthrough`.

`shown: false` keeps a part in the model but out of the interface, which is how the weak
terminator B0010 is held back until the model reads `readthrough`. `unlockedIn` names the lesson that grants the part;
anything the current lesson has not granted appears with a padlock saying which lesson
will.

A new part needs no new glyph. Glyphs are chosen by `type`, so the four SBOL shapes
cover every part there will ever be.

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
   transcription unit with its own promoter. Earns the Full Spectrum badge.
4. **Switch on with sugar.** Unlocks pBAD and the sugar chemical (arabinose). The same
   dark/lit/one-construct shape as lesson two, but the opposite mechanism: pBAD is an
   activator, off until sugar switches it on, rather than a promoter held shut by a
   blocker. B0032 is again the deliberate near miss, landing at 218 AU with sugar.
5. **Make your own blocker.** Unlocks pTet, the TetR gene, and the aTc chemical. The
   host makes no TetR, so the aTc switch starts wide open: the seed glows on its own.
   The job is to build the blocker yourself in a second transcription unit, keeping
   the switch dark without aTc and lit with it. The trap is quantitative and is the
   point of the lesson: a strong promoter and strong entry site make so much TetR that
   aTc cannot pull it off, so the blocker has to be driven weakly (J23117 + B0031).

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

## The shelf

A level resets to its seed when it is opened and the sandbox holds one construct, so
without somewhere to put them the game forgets everything a player builds. The shelf is
that drawer: Keep under the construct puts the construct, the chemicals in it, where it
came from, its grade and its load on the shelf, under a name. Anything kept can be
opened in the sandbox to carry on with, or thrown out.

A three star answer is kept automatically, once per answer, because that is the
construct a player comes back for and the game would otherwise throw it away.

The shelf lives under its own storage key, `splice.shelf.v1`, apart from the progress
payload, so neither can break the other. It holds forty constructs and the oldest fall
off the end. `js/shelf.js` is pure data and pure functions, and the tests cover the
things that matter: an entry never shares a reference with the bench it came from, a
malformed or hostile store gives an empty shelf rather than an error, and a stored
entry missing its fields is filled in rather than trusted.

## What this pass does not do

Deliberately not built yet: logic gates across more than two inputs, terminator readthrough (B0010 and the weak
terminator are held out of the interface until the model reads `readthrough`), nested
custom blocks, cell division, the chart toggle, and SBML or GenBank export. Where it
cost nothing, the data model makes room for them.
