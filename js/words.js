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
    'lone-site': 'This landing site has no partner.',
    'no-flipper': 'Nothing makes the recombinase these sites need.',
    'no-sites': 'This recombinase has no sites to work on.',
    'duplicate-cds': 'One gene appears twice. The copies add up.',
    'burden': 'Heavy load: a real cell would grow slowly.',
  });

  function count(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    return words.length;
  }

  function firstWords(text, n) {
    return String(text).trim().split(/\s+/).slice(0, n).join(' ');
  }

  /* The line to show for a full text: itself if short, else its first sentence or clause. */
  function headline(text) {
    const full = String(text || '').trim();
    if (count(full) <= LIMIT) return full;
    const sentence = full.split(/(?<=[.!?])\s+/)[0];
    if (count(sentence) <= LIMIT) return sentence;
    const clause = sentence.split(/(?<=[,:;])\s+/)[0].replace(/[,:;]$/, '.');
    if (count(clause) <= LIMIT && count(clause) >= 3) return clause;
    return firstWords(full, LIMIT - 2) + '…';
  }

  /* A message as {line, detail}: detail is null when the line already says it all. */
  function shorten(text, code) {
    const full = String(text || '').trim();
    const line = (code && SHORT[code]) || headline(full);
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
    102: 'A commission in three parts, the last cheap and bright.',
    103: 'Inspection: a gate that says no, a side picked, a stop.',
    104: 'Field trial: it works, waits for company, and may go outside.',
    105: 'Hand the strain over: quiet, every colour, and retirable.',
    106: 'Keep to your own channel, be heard, and hear the answer.',
  };

  function goalLine(lesson) {
    const short = lesson && GOALS[lesson.id];
    if (short) return { line: short, detail: short === lesson.goal ? null : lesson.goal };
    return shorten(lesson ? lesson.goal : '');
  }

  const api = { LIMIT: LIMIT, SHORT: SHORT, GOALS: GOALS, count: count, headline: headline, shorten: shorten, goalLine: goalLine };
  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.words = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
