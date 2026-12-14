/*
 * Short words (Felix's rule 10: no more than 12 words on screen at once).
 *
 * Every line the bench shows is a headline of 12 words or fewer. The full text
 * stays one tap away, under "Why?". Problems the model finds get a hand-written
 * headline by their code; any other line is cut to its first sentence or clause,
 * and failing that its first ten words.
 *
 * Pure: no window or document, so the tests can count the words.
 */
(function () {
  'use strict';

  const LIMIT = 12;

  /* One per engine.validate code. */
  const SHORT = Object.freeze({
    'no-promoter': 'Nothing starts the reading. Put a Start first.',
    /* js/lineage-note.js and js/lineage-ui.js: a construct that will not last. */
    'lineage': 'It works. It will not keep working.',
    'passage': 'Most of this flask has stopped doing the job.',
    'cds-without-rbs': 'This gene has no Volume block in front of it.',
    'tag-without-cds': 'A tag needs a gene just before it.',
    'dial-without-promoter': 'A dial needs a Start just before it.',
    'rbs-without-cds': 'This Volume block has no gene after it.',
    'before-promoter': 'These blocks sit before any Start, so they do nothing.',
    'no-terminator': 'The reading never stops. End with a Stop.',
    'readthrough': 'Reading leaks past a weak Stop.',
    'no-activator': 'Nothing makes what opens this switch.',
    'no-scissors': 'Nothing makes dCas9, so the guide does nothing.',
    'no-guide': 'dCas9 is made, but no guide aims it.',
    'silences-nothing': 'Nothing uses the Volume block that silencer covers.',
    'half-a-protein': 'Half a protein does nothing. The other half is missing.',
    'locked-no-key': 'That Volume block is locked. Nothing makes its key.',
    'two-backbones': 'A construct rides in one ring, not two.',
    'lone-site': 'This landing site has no partner.',
    'no-flipper': 'Nothing makes the recombinase these sites need.',
    'no-sites': 'This recombinase has no sites to work on.',
    'duplicate-cds': 'Fine: two copies of one gene, so their output adds up.',
    'burden': 'Heavy load: a real cell would grow slowly.',
    'growth': 'Off 37°C: the cells divide at another speed.',
    'glow': 'Made, but not glowing yet. It lights up slowly.',
    'timer': 'The level holds the dish to its own schedule.',
    'wash': 'The dish was rinsed. What followed, the cell did alone.',
  });

  function count(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    return words.length;
  }

  function firstWords(text, n) {
    return String(text).trim().split(/\s+/).slice(0, n).join(' ');
  }

  /* The line to show for a full text: itself if short, else its first sentence or clause. */
  /* limit: words allowed, LIMIT unless a heading beside the line already uses some. */
  function headline(text, limit) {
    const max = limit || LIMIT;
    const full = String(text || '').trim();
    if (count(full) <= max) return full;
    const sentence = full.split(/(?<=[.!?])\s+/)[0];
    if (count(sentence) <= max) return sentence;
    const clause = sentence.split(/(?<=[,:;])\s+/)[0].replace(/[,:;]$/, '.');
    if (count(clause) <= max && count(clause) >= 3) return clause;
    return firstWords(full, Math.max(2, max - 2)) + '…';
  }

  /* A message as {line, detail}: detail is null when the line already says it all. */
  function shorten(text, code, limit) {
    const full = String(text || '').trim();
    const line = (code && SHORT[code]) || headline(full, limit);
    return { line: line, detail: line === full ? null : full };
  }

  /*
   * Each level's goal in twelve words or fewer, for the goal strip. Cutting the full goal
   * at a clause lost the point ("Dark on its own.") or broke off mid-sentence; these keep
   * the whole ask. The full goal still sits behind "Why?".
   */
  const GOALS = {
    3: 'Red when the incubator is hot, green when it is cold.',
    4: 'Smell of bananas with sugar, of nothing without it.',
    5: 'Mend the lamp: dark without aTc, glowing with it.',
    7: 'Dark on the bench, lit in the cold and under the lamp.',
    8: 'Dark on its own, lit by IPTG or by sugar.',
    10: 'Dose the sugar so nearly every cell reads on, none too bright.',
    11: 'Strong parts, green between 40 and 100 AU, inside ten minutes.',
    12: 'Glow on its own, and go dark when you add IPTG.',
    13: 'Flip to red with aTc, and stay red after washing it.',
    14: 'Make the green glow rise and fall three times, steadily.',
    15: 'Fix the bench: green above 600, red between 40 and 120.',
    19: 'Dark when nearly alone, lit in a full flask.',
    20: 'Glow while fed IPTG, and die without it.',
    21: 'Green above 1500 AU on a load no heavier than 1.2.',
    23: 'Read flat out, with under 50 AU of green.',
    24: "Silence a stretch you can't change, on demand, with IPTG.",
    26: 'Ignore the first splash of sugar, and go out on the second.',
    27: 'Four jobs at once from one cell, all done well.',
    29: 'Make the reporter strain glow in the cold, without touching it.',
    31: 'Turn a rack bottle into a message the next strain hears.',
    32: 'Light up only with company, and know the difference.',
    33: 'Call across the flask, wait for the answer, then light up.',
    34: 'Four colours and a smell from one flask, shared between cells.',
    35: 'Glow at 37, dark in the cold room and the heat.',
    36: 'Ignore ten minutes of light. Answer two hours of it.',
    102: 'A commission in three parts, the last cheap and bright.',
    103: 'Inspection: a gate that says no, a side picked, a stop.',
    104: 'Field trial: it works, waits for company, and may go outside.',
    105: 'Hand the strain over: quiet, every colour, and retirable.',
    106: 'Keep to your own channel, be heard, and hear the answer.',
  };

  /*
   * Each level's line on the corkboard. Shorter than GOALS: the chapter heading sits
   * above it in the same panel, and the two together keep to LIMIT (rule 10, held by
   * test/integration.test.mjs). The bench's goal strip keeps GOALS.
   */
  const CORK = {
    48: 'Make it survive a month in the flask.',
    1: 'Build a cell that glows green.',
    2: 'A green glow IPTG switches on.',
    3: 'Red when hot, green when cold.',
    4: 'Bananas with sugar, nothing without.',
    5: 'Mend the lamp that ignores aTc.',
    101: 'Three jobs, one night, a misbehaving lab.',
    6: 'Green glow between 250 and 350 AU.',
    7: 'Dark, but lit by cold and by lamp.',
    8: 'Dark alone, lit by IPTG or sugar.',
    9: 'Green for IPTG, red for sugar.',
    10: 'Dose sugar: nearly every cell on, none wild.',
    102: 'Three-part commission, the last cheap and bright.',
    11: 'Strong parts, green 40 to 100 AU, quickly.',
    12: 'Glow alone, go dark with IPTG.',
    13: 'Flip red with aTc, stay red after washing.',
    14: 'Green rises and falls three times, steadily.',
    15: 'Fix the bench: green over 600, red 40-120.',
    35: 'Glow at 37, dark when cold or hot.',
    103: 'Inspection: a no gate, a picked side, a stop.',
    16: 'A cell that drives itself along.',
    17: 'Stain it blue, nothing glowing.',
    18: 'Switch on with nothing added.',
    19: 'Dark alone, lit in a crowd.',
    20: 'Glow on IPTG, die without.',
    104: 'Field trial: works, waits, goes outside.',
    21: 'Green over 1500 AU, load 1.2 max.',
    22: 'Red to the eye, green under lamp.',
    23: 'Read flat out, under 50 AU green.',
    24: 'Silence a locked stretch on demand, with IPTG.',
    25: 'One splash of sugar puts it out forever.',
    26: 'Ignore one sugar splash, go out on two.',
    36: 'Ignore brief light, answer two hours of it.',
    37: 'Green in the dark.',
    38: 'Green only with IPTG and sugar both.',
    39: 'Glowing by half past, not merely made.',
    27: 'Four jobs from one cell, all done well.',
    28: 'Two colours, each on its given number.',
    29: 'Make the reporter strain glow cold, untouched.',
    105: 'Hand it over: quiet, every colour, retirable.',
    30: 'Answer DAPG, nothing else.',
    31: 'Send the neighbours a message.',
    32: 'Light only with company.',
    33: 'Call, hear back, then light.',
    34: 'Four colours, a smell, shared.',
    106: 'Own channel, heard, hearing back.',
    40: 'Build the five-step violacein dye chain.',
    41: 'Deoxyviolacein batch, nine parts in ten pure.',
    42: 'Mend a poisoned chain.',
    43: 'Purple and indigo, one cell, both jars.',
    44: 'Stop halfway: half red, half orange.',
    45: 'Three colours on, cells still dividing briskly.',
    46: 'Minimal salts: green over 1000, flask filling.',
    47: 'Dark while it grows, green once starved.',
    108: 'Two colours, brisk cells, flask fills.',
    107: 'Dye house: pure violacein, unpoisoned, in budget.',
  };

  /* Each idea a briefing teaches, by its id in story.js, in one line. The full text sits behind "Why?". */
  const IDEAS = Object.freeze({
    'pathway': 'Enzymes in a row make something the cell never made.',
    'purity': 'A batch is judged on how much, and how pure.',
    'pileup': 'A step that cannot keep up poisons its own cell.',
    'feedstock': 'A chain is only as big as its feedstock.',
    'stopping': 'Quieten the last enzyme and the batch comes out mixed.',
    'allocation': 'Your circuit and the ribosomes share one cell.',
    'food': 'Poor food means fewer ribosomes for your gene.',
    'stationary': 'A flask that has eaten everything stops growing.',
    'unit': 'Start, Volume, gene, Stop: the cell reads them in that order.',
    'reporter': 'A glow lets you see the circuit working.',
    'burden': 'Everything you make costs the cell. Too much and it slows.',
    'repressor': 'A blocker sits on a start and holds it shut.',
    'inducer': 'Some chemicals pull a blocker off, so a dark cell lights.',
    'sensing': 'Some starts read the dish itself: warmth, light, crowding.',
    'two-genes': 'One stretch can carry several genes. Copies of one gene add up.',
    'activator': 'This start stays shut until its chemical arrives to open it.',
    'scent': 'Some genes make a smell you can check with the lid off.',
    'feedback': 'Your circuit can make the blocker that shuts its own start.',
    'debugging': 'Run it first, then change one thing at a time.',
    'band': 'Some targets have a top too: too bright fails as well.',
    'window': 'Both sensors shut one lamp. The gap they leave is the answer.',
    'persistence': 'A switch needing two things is slow, so it can time one.',
    'srna': 'RNA covers the landing pad: no protein made, almost no cost.',
    'maturing': 'A glow is made dark. It lights up minutes later.',
    'split': 'Half a protein is nothing. Two halves meet and work.',
    'tuning': 'Brightness is start strength times Volume strength. Tune either.',
    'budget': 'Some briefs cap the blocks. Fewer blocks is the better circuit.',
    'two-inputs': 'Two stretches can make one protein. Either one lights the cell.',
    'routing': 'Give each chemical its own start and colour to tell them apart.',
    'dose': 'How much chemical you add decides how far a switch opens.',
    'noise': 'Every cell lands a bit differently, so leave a margin.',
    'stability': 'A broken cell grows faster than one carrying your circuit.',
    'spoiling': 'A tag makes a protein break down fast, so it clears quickly.',
    'inverting': 'A signal that makes a blocker turns the output off.',
    'latching': 'Two blockers that shut each other pick a side and hold it.',
    'ring': 'Three blockers in a ring never settle, so the glow keeps time.',
    'leaking': 'A Stop is not perfect: some reading leaks into the next stretch.',
    'output': 'A gene can do a job: this one makes the cell swim.',
    'pigment': 'A pigment is a colour you can see with the lamp off.',
    'calling': 'A cell can make a signal and leak it out for neighbours.',
    'crowding': 'Neighbours leak the signal too, so a crowd makes more of it.',
    'containment': 'A cell that dies outside your conditions is safe to take out.',
    'crispr': 'A guide sends dCas9 to any start you name and shuts it.',
    'recombinase': 'A recombinase cuts out the DNA between two sites, for good.',
    'counting': 'Cut out a Stop and the next stretch reads: the cell remembers.',
    'sharing': 'Genes share the ribosomes: more of one means less of another.',
    'dials': 'Copy number sets overall loudness. A spacer tunes one start.',
    'coculture': 'Two strains can split a job and talk through small molecules.',
    'channels': 'Two circuits in one flask need different signals, or they mix up.',
    'relay': 'A cell can hear one signal and pass on a different one.',
    'company': 'Test it with neighbours, and alone, where it should do nothing.',
    'roundtrip': 'One cell calls on one channel and hears the reply on another.',
    'division': 'Too much for one cell? Split the work between two strains.',
    'headroom': 'The same glow from fewer stretches costs the cell less.',
    'labelling': 'One colony can show a pigment and a glow at once.',
    'turnover': 'What stays is the balance of making it and losing it.',
  });

  function ideaLine(item) {
    const short = item && IDEAS[item.id];
    const full = item ? item.line : '';
    if (short) return { line: short, detail: short === full ? null : full };
    return shorten(full);
  }

  /* The corkboard's line for a level: CORK, else the goal strip's line. */
  function corkLine(lesson) {
    return (lesson && CORK[lesson.id]) || goalLine(lesson).line;
  }

  function goalLine(lesson) {
    const short = lesson && GOALS[lesson.id];
    if (short) return { line: short, detail: short === lesson.goal ? null : lesson.goal };
    return shorten(lesson ? lesson.goal : '');
  }

  /*
   * A run's report as one row (rule 10). Rows are {kind, text, code, lead}. The row
   * shown is the first error, else a row the caller marked as the one to lead with (a
   * level's own nudge, which says in plain words why the run missed), else the first
   * warning the model raised (code set), else the first row; everything else waits
   * behind a "+N" tap. Rewards repeat in the level-passed box.
   */
  function lead(rows) {
    const list = (rows || []).filter(function (r) { return r && r.text; });
    if (!list.length) return { row: null, rest: [] };
    const row = list.find(function (r) { return r.kind === 'error'; }) ||
      list.find(function (r) { return r.lead === true; }) ||
      list.find(function (r) { return r.kind === 'warning' && r.code; }) || list[0];
    return { row: row, rest: list.filter(function (r) { return r !== row; }) };
  }

  /* The level-passed box's one line: XP, achievements and the next star, in 12 words. */
  function passLine(n) {
    const bits = [];
    if (n.gained) bits.push('+' + n.gained + ' XP');
    const b = (n.badges || []).length;
    if (b) bits.push(b === 1 ? 'an achievement' : b + ' achievements');
    let line = bits.length ? bits.join(', ') + '.' : '';
    const next = (n.missed || [])[0];
    if (next) {
      const low = /^[A-Z][a-z]/.test(next) ? next.charAt(0).toLowerCase() + next.slice(1) : next;
      const more = 'Next star: ' + low.replace(/\.$/, '') + '.';
      line = count(line + ' ' + more) <= LIMIT ? (line + ' ' + more).trim() : (line || more);
    }
    return line;
  }

  const api = { LIMIT: LIMIT, lead: lead, passLine: passLine, SHORT: SHORT, GOALS: GOALS, IDEAS: IDEAS, ideaLine: ideaLine, count: count, headline: headline, shorten: shorten, goalLine: goalLine, CORK: CORK, corkLine: corkLine };
  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.words = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
