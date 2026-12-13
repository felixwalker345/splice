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

  const api = { LIMIT: LIMIT, SHORT: SHORT, count: count, headline: headline, shorten: shorten };
  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.words = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
