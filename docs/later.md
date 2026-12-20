# Later

Parked ideas (rule 14). Write new work found mid-task here instead of building it. One line each, with the date.


## Campus places waiting to be rebuilt (2026-12-13)

The campus restarted from empty around the new art (see docs/art-list.md). Until each place
returns, its job is out of reach: the grant pieces (fountain, market stall, observatory, greenhouse: the grants
office still sells them, but nothing shows on the map yet), the five campus people, the
groundskeeper's shed, and three notes (pond-card, garden-letter, library-scrap, parked with
room: null in js/explore.js). Put each back when its place is rebuilt.


## Repressor thresholds sit far below what a gene makes (2026-12-14)

A promoter a blocker holds shut has no floor of its own in the model, because it cannot
have one yet. K, the amount of blocker that half shuts a promoter, is a tenth of an AU,
while one gene on a strong landing pad makes about 900. So every blocker in the game is
saturating: repression is a switch, never a dial, and a floor of even half a per cent
under a leaky promoter makes enough blocker to shut the next promoter down the line. That
is what kills the latch (level 13) and the ring of three (level 14) the moment a floor
goes in.

The honest fix is to move K up into the hundreds, where a real repressor sits relative to
a real cell's protein count, and to raise the host's own LacI with it so an untouched lac
switch still reads at a fortieth of maximum. Then repression is graded, negative feedback
works, a cascade has finite gain, and leak is the thing that limits it, exactly as in a
real circuit. It also changes the answer to nearly every level from chapter three on: an
inverter would need its blocker made hard rather than made faintly, and the reference
answers, hints and pars would all be rewritten. Worth doing as a deliberate rebalance
with a play-test, not as a side effect.
## Field trips (2026-12-14)

- A walkable room at each trip destination, instead of the pop-up scene: a boardwalk over the hot spring, the pathology bench, the trench hut.
- Souvenirs should stand on the shelf in js/shelf.js rather than only on the trip board.
- Swabbing the trip places, if the bioprospecting thread's wild microbes land: each place has its own strains.
- A second job at a place you have already solved, so a trip can be a repeat visit with new people.

## The factory (2026-12-14)

- A fermenter in the culture room: run a batch of the dye your best construct makes, overnight,
  for coins. The model is already there (`Splice.metabolism.batch`); what is missing is a reason
  to run a chain twice.
- Dyeing something with what you made: a scarf, a coat, the lab's own door. A use for a jar.
- Feeding the chain by engineering the cell's own supply of tryptophan, rather than pouring it in:
  the real answer to a precursor limit, and a second kind of puzzle on the same pathway.
- More chains: mevalonate feeding the carotenoids, artemisinic acid, the shikimate route. Each
  one is a few parts in js/parts.js now that the solver is general.
- Intermediates that leak out of the cell and feed the strain next door, which would let a
  pathway be split across two cells in a co-culture (chapter seven's machinery, chapter eight's).
## The history wing (2026-12-14)

- A walkable room off the library instead of one case: cases down both walls, a bench in the
  middle, and the relic you earned standing in the glass rather than listed in a dialog.
- More experiments, when the model can carry them: Levskaya's bacterial photography (2005),
  Elowitz's noise measurement (2002), Ro's artemisinic acid pathway (2006), Cello (2016).
- A reading room: the letter for an exhibit you have rebuilt could be a page in the lab book,
  so the papers collect somewhere instead of only being read once.
- Bistability. The toggle exhibit admits that this model has no memory; giving the engine
  cooperative repression and a slower dilution would let the real toggle be rebuilt honestly.
- Show the damage on the construct strip. When the bench is running a strain off the shaker
  (js/lineage-ui.js), the blocks the flask has lost are still drawn as if they were there.
  Greying out the deleted stretch would say what happened without a word of explanation.
- Freeze a vial on day one. Priya says nobody ever does it; there is no button for it either.
  A freezer in the lab that keeps a dated copy of a strain, to thaw when the flask has gone.

## The plate reader (2026-12-14)

- A notebook of plates: every reading filed with its date, conditions and controls, and a
  later job able to cite one ("your own plate of 12 March says 0.23 mM"). The reader keeps
  only the last plate per sample today.
- An OD channel beside the fluorescence one, so a reading can be normalised per cell. The
  growth is already in the model; it needs a second line on the figure and a dial for which
  to plot.
- A tube the player sends out for someone else to characterise: a round-robin, where two
  labs' numbers for the same part disagree and the plate behind each says why.
- Error bars on the fit itself: a confidence band on the half-max dose, so a thin plate gives
  a wide one and a player can see what another three wells would buy.
- A tube that is two strains in one, so the histogram is the only way to see it at all: the
  average sits where nothing lives.
- Tubes that ask for a response time or a load rather than a dose, since js/measures.js
  already reports both.


## What the strip-back put aside (2026-12-20)

Splice was cut back to the drag-and-drop core on Felix's word: the whole campus, story,
economy, minigames, lessons, creatures, music and the rest came out of the tree. None of
it is lost; it is in the history at commit `17f7070` and on branch
`claude/project-thread-bs4c44`. Anything that comes back comes back one piece at a time,
and only once the core is fun on its own. Also parked: the four-station lab design
(branch `claude/project-thread-wz09hs`) and the long-bench plan.
