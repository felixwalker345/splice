/*
 * Splice: what a circuit does besides glow, said in words.
 *
 * engine.outcomes() hands back numbers: a motor, a stain, a light the cell makes for
 * itself, a smell, a call, a poison. This turns those into the lines the run report
 * shows under the reading, and nothing else. Plain functions, no DOM.
 *
 * `name` is how the caller spells a chemical, so the Plain and Lab wordings both work.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.outcomeLines = api.lines;
  }
})(function () {
  'use strict';

  const parts = typeof require === 'function' ? require('./parts.js') : globalThis.Splice.parts;
  const INDUCERS = parts.INDUCERS;

  /* The lines for everything a circuit does that is not light. */
  function outcomeLines(what, options) {
    const nameOf = (options && options.name) || function (chem) { return chem.plain; };
    const lines = [];
    if (what.swim > 0.2) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The cell drives itself along: ' + Math.round(what.motor) +
          ' AU of motor, which is ' + Math.round(what.swim * 100) + '% of a full set.',
      });
    }
    if (what.stain && what.stain.strength > 0.1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The colony is stained ' + what.stain.colour + ', at ' +
          Math.round(what.stain.level) + ' AU. That colour needs no lamp on it.',
      });
    }
    if (what.lumen && what.lumen.strength > 0.1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'Switch the lamp off and it still shines: ' + Math.round(what.lumen.level) +
          ' AU of the light-making enzyme, ' + Math.round(what.lumen.strength * 100) +
          '% of a glow you could read by.',
      });
    }
    if (what.scent && what.scent.strength > 0.1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'Lift the lid and the flask smells of ' + what.scent.name + ': ' +
          Math.round(what.scent.level) + ' AU of the enzyme, ' +
          Math.round(what.scent.strength * 100) + '% of a smell you could not miss.',
      });
    }
    for (const name of Object.keys(what.signals)) {
      if (what.signals[name] <= 0.005) continue;
      const chem = INDUCERS[name];
      lines.push({
        kind: 'good', mark: '~',
        text: 'It is calling out: ' + what.signals[name].toFixed(2) +
          (chem ? ' ' + chem.unit : '') + ' of ' + (chem ? nameOf(chem) : name) +
          ' made by the cell itself, on top of anything you added.',
      });
    }
    if (what.poison && what.poison.dead) {
      lines.push({
        kind: 'warning', mark: '!',
        text: 'The cell killed itself' +
          (what.poison.at === null ? '' : ' at minute ' + Math.round(what.poison.at)) +
          ': ' + Math.round(what.poison.net) + ' AU of poison, past the ' +
          what.poison.lethal + ' AU it can take.',
      });
    } else if (what.poison && what.poison.level > 1) {
      lines.push({
        kind: 'good', mark: '~',
        text: 'The poison sits at ' + Math.round(what.poison.net) + ' AU after the antidote, under the ' +
          what.poison.lethal + ' AU line. The cell lives.',
      });
    }
    return lines;
    return lines;
  }

  return { lines: outcomeLines };
});
