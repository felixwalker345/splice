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
