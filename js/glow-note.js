/*
 * Splice: the protein is there, and it is not glowing yet.
 *
 * A fluorescent protein is made dark. The cell finishes it some minutes later, one
 * molecule at a time, and only then does it give off light. So at the end of a short
 * run the reading on the bench can be well under the protein the cell actually holds,
 * and a player who does not know that reads a working circuit as a weak one. One line
 * after the run, only when a maturing light is noticeably behind its own protein.
 *
 * It hangs off the hook seam on Splice.app and touches nothing else, so app.js keeps
 * shrinking (rule 15). What is glowing comes from the run itself (result.litFinal),
 * never from a sum worked out here.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  if (!app || typeof app.on !== 'function') return;

  /* Under this share of the protein glowing, the reading is worth a word. */
  const BEHIND = 0.85;
  /* Below this there is no protein to speak of, and another line says so. */
  const FLOOR = 1;

  app.on('run', function (e) {
    const result = e && e.result;
    if (!result || !Array.isArray(result.matures) || !result.matures.length) return null;
    const litFinal = result.litFinal || {};
    const final = result.final || {};

    const lines = [];
    const said = Object.create(null);
    for (const entry of result.matures) {
      const name = entry.protein;
      /* Two genes can feed one protein; the player is told about the protein once. */
      if (said[name]) continue;
      said[name] = true;
      const there = final[name] || 0;
      const glowing = litFinal[name] || 0;
      if (there < FLOOR) continue;
      if (glowing / there >= BEHIND) continue;
      const share = Math.round((glowing / there) * 100);
      lines.push({
        kind: 'warning',
        mark: '~',
        code: 'glow',
        text:
          'Some of the ' + name + ' is there but not yet glowing. ' +
          'The cell holds ' + Math.round(there) + ' AU of it and only ' +
          Math.round(glowing) + ' AU is giving off light, ' + share + '% of it. ' +
          name + ' is made dark and takes about ' + Math.round(entry.minutes) +
          ' minutes to half light up, and the cells divide about every half hour. ' +
          'So the newest of it is always dark, and the slower it lights the more of ' +
          'it is shared out between daughter cells before it ever does.',
      });
    }
    return lines.length ? lines : null;
  });
})();
