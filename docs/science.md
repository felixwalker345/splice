# The science behind Splice

A page for teachers, parents and anyone who wants to know how honest the game is. It
assumes no biology; the sections get deeper as they go.

## What the player is actually doing

A cell reads DNA in one direction, like a sentence. Splice gives the player that
sentence as a row of pieces, and the cell reads it left to right:

| On screen | The real thing | What it does |
|---|---|---|
| Starter | Promoter | The place the cell starts reading, and how fast |
| Volume | Ribosome binding site | How much protein is made from what is read |
| Recipe | Gene (coding sequence) | What protein gets made |
| Fade tag | Degradation tag | Marks the protein to be destroyed quickly |
| Stop | Terminator | Where the cell stops reading |

A working circuit needs all four in order: a starter, a volume, a recipe, a stopper. A
recipe with no starter in front of it does nothing, and the game says so rather than
failing silently. That is a real rule, not a game rule.

## The everyday names, and the real ones

Every piece carries its lab name in small print, and clicking it names both. Nothing is
invented: the parts come from the iGEM Registry of Standard Biological Parts.

| In the game | Really | Note |
|---|---|---|
| Always on, fast / slow | BBa_J23100, BBa_J23106 | The Anderson promoter family. J23100 is the one the others are measured against; J23106 runs at 0.47 of it. |
| Full / Half / Low volume | BBa_B0034, B0032, B0031 | Standard ribosome binding sites, strong to weak. |
| Stop | BBa_B0015 | The usual double terminator. |
| Green / Red / Blue / Yellow glow | GFP and its relatives | Fluorescent proteins, the standard way of seeing whether a gene is on. |
| Milk-sugar switch | the *lac* promoter | Shut by the LacI blocker. |
| Milk sugar (the tube) | IPTG | A lactose look-alike the cell cannot eat, which is exactly why labs use it: it flips the switch without being used up. |
| Antibiotic switch and tube | the *tet* promoter, aTc | aTc is a tetracycline that barely kills at the doses used here. |
| Plant-sugar switch and tube | the *ara* promoter, arabinose | A sugar found in plants. |
| Virus switch, virus blocker | the lambda promoter and cI | From bacteriophage lambda, a virus that infects *E. coli*. |
| Fade tag | the ssrA-LVA tag | Half the protein is gone in about two minutes. |

## What the model does

It is a real set of differential equations, not a lookup table of right answers. Each
transcription unit makes mRNA at a rate set by its promoter, mRNA is translated into
protein at a rate set by the ribosome binding site, and both decay. The equations and
every parameter are written out in the project's README, under "The model".

Three things follow from that, and they are the interesting ones to point at:

- **A blocker is a protein like any other.** Build a circuit that makes LacI and the
  milk-sugar switch closes, because the model does not care that the blocker came from
  the player rather than the cell.
- **A chemical does not switch a gene on. It takes a blocker off.** That is why the
  inverter goal works: put the blocker's own gene behind a switch, and adding the
  chemical turns the light *off*.
- **Making protein costs the cell something.** Ask for too much at once and growth
  slows, which the model carries as a budget rather than a penalty.

## What the model does not do

Honesty matters more here than completeness.

- The numbers are in arbitrary units, labelled AU. They are internally consistent, and
  the tests hold them in place, but they are not traced to published measurements. The
  README says so at more length under "What is not yet sourced".
- Everything happens in one perfectly mixed dish of identical cells. There is no
  mutation, no plasmid loss and no variation between cells.
- Nothing in the game is laboratory advice, and none of it should be used as a design
  for real work.

## Where this goes next

The six goals teach, in order: make a protein, choose which protein, set how much, make
two at once, put a gene behind a switch, and invert it. A class that gets through all
six has built a NOT gate, which is the first logic gate of synthetic biology, and has
done it with real parts under their real names.
