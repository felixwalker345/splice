/*
 * Splice: the five measures a real characterisation reports.
 *
 * A run already works all of this out inside the model; until now the bench showed
 * only the last number. These are the readings a paper on a part would give:
 *
 *   output strength      how much there is when it has settled
 *   response time        how long it took to get most of the way there
 *   background (leak)    how much there is with nothing switching it on
 *   on/off ratio         the first divided by the third
 *   reliability          how alike the cells in the flask are
 *   resource use         how much of the cell's making the circuit is taking
 *
 * Pure: no window and no document, and nothing here runs the model. It is handed the
 * runs it needs and reads them. js/measures-ui.js does the running and the drawing.
 */
(function (factory) {
  'use strict';
  const api = factory(typeof require === 'function' ? require('./parts.js') : globalThis.Splice.parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.measures = api;
  }
})(function (parts) {
  'use strict';

  const CONSTANTS = parts.CONSTANTS;

  /* The fraction of its settled level a run has to reach to count as "there". */
  const REACHED = 0.9;

  function finalOf(result, name) {
    if (!result || !result.final) return 0;
    const value = result.final[name];
    return typeof value === 'number' ? value : 0;
  }

  /*
   * How long the run took to get REACHED of the way to where it settled, in minutes.
   * A circuit that rises and falls again (a blinker) first crosses on the way up, which
   * is the honest answer to "how fast does it respond".
   *
   * null when there is nothing to time: nothing made, or so little that the number
   * would be noise rather than a reading.
   */
  function responseTime(result, name, fraction) {
    const end = finalOf(result, name);
    if (!(end > 1)) return null;
    const line = result.series && result.series[name];
    const time = result.time;
    if (!line || !time || line.length !== time.length) return null;
    const want = end * (typeof fraction === 'number' ? fraction : REACHED);
    for (let i = 1; i < line.length; i++) {
      if (line[i] >= want) {
        /* Between the two steps either side of the crossing, rather than at a step. */
        const span = line[i] - line[i - 1];
        const part = span > 0 ? (want - line[i - 1]) / span : 0;
        return time[i - 1] + part * (time[i] - time[i - 1]);
      }
    }
    return null;
  }

  /*
   * Background expression: what the same construct makes with nothing poured in and the
   * dish left as it is. `off` is that run. On a circuit with nothing to switch (an
   * always-on starter) the two runs are the same, and the ratio is 1, which is the
   * truth about it rather than a missing reading.
   */
  function leak(result, off, name) {
    const on = finalOf(result, name);
    if (!off) return null;
    const dark = finalOf(off, name);
    return {
      on: on,
      off: dark,
      /* A floor on the divisor, so a dark cell does not report a ratio of thousands. */
      ratio: on / Math.max(dark, 1),
      switched: Math.abs(on - dark) > 1,
    };
  }

  /* How alike the cells in the flask are: the range they cover, and how many read on. */
  function variation(spread, name, onAbove) {
    if (!spread || !spread.cells || !spread.cells.length) return null;
    const levels = spread.cells.map(function (cell) {
      const value = cell.final ? cell.final[name] : 0;
      return typeof value === 'number' ? value : 0;
    });
    const sorted = levels.slice().sort(function (a, b) { return a - b; });
    const mean = levels.reduce(function (a, b) { return a + b; }, 0) / levels.length;
    let sq = 0;
    for (const value of levels) sq += (value - mean) * (value - mean);
    const sd = Math.sqrt(sq / levels.length);
    const above = typeof onAbove === 'number' ? onAbove : CONSTANTS.onAbove;
    return {
      of: levels.length,
      on: levels.filter(function (v) { return v > above; }).length,
      lowest: sorted[0],
      highest: sorted[sorted.length - 1],
      mean: mean,
      /* Spread as a share of the average, which is how cell-to-cell noise is reported. */
      cv: mean > 0 ? sd / mean : 0,
    };
  }

  /* What the circuit is costing the cell to run. */
  function resources(result) {
    if (!result) return null;
    return {
      load: typeof result.load === 'number' ? result.load : 0,
      limit: CONSTANTS.loadLimit,
      squeeze: typeof result.squeeze === 'number' ? result.squeeze : 1,
      copies: typeof result.copies === 'number' ? result.copies : 1,
    };
  }

  function round(value) {
    return Math.round(value);
  }

  function minutes(value) {
    return value >= 100 ? round(value) + ' min' : value.toFixed(value < 10 ? 1 : 0) + ' min';
  }

  function times(ratio) {
    if (ratio >= 100) return round(ratio) + '×';
    if (ratio >= 10) return ratio.toFixed(0) + '×';
    return ratio.toFixed(1) + '×';
  }

  /*
   * The whole card for one reporter: a headline short enough for the bench, and a row
   * for each measure behind it. Every row says what it means in its own words, because
   * the point of showing them is that a player learns what a characterisation is.
   */
  function card(input) {
    const result = input.result;
    const name = input.name;
    const rows = [];
    const strength = finalOf(result, name);
    const reached = responseTime(result, name, input.fraction);
    const background = leak(result, input.off, name);
    const spread = variation(input.spread, name, input.onAbove);
    const cost = resources(result);

    rows.push({
      key: 'strength',
      label: 'Output strength',
      value: round(strength) + ' AU',
      detail: 'How much ' + name + ' there is once it has settled.',
    });

    if (reached !== null) {
      rows.push({
        key: 'response',
        label: 'Response time',
        value: minutes(reached),
        detail: 'How long it took to reach nine tenths of that level.',
      });
    }

    if (background && background.switched) {
      rows.push({
        key: 'leak',
        label: 'Background',
        value: round(background.off) + ' AU',
        detail: 'What it makes with nothing added and the dish left alone. A switch leaks.',
      });
      rows.push({
        key: 'ratio',
        label: 'On/off ratio',
        value: times(background.ratio),
        detail: 'Output divided by background. Higher is a cleaner switch.',
      });
    }

    if (spread) {
      rows.push({
        key: 'reliability',
        label: 'Reliability',
        value: spread.on + ' of ' + spread.of + ' cells on',
        detail: 'The same DNA in ' + spread.of + ' cells gave ' + round(spread.lowest) +
          ' to ' + round(spread.highest) + ' AU, a spread of ' +
          round(spread.cv * 100) + '% around the average.',
      });
    }

    if (cost) {
      rows.push({
        key: 'resources',
        label: 'Resource use',
        value: (cost.load < 1 ? cost.load.toFixed(2) : cost.load.toFixed(1)) +
        ' of ' + cost.limit.toFixed(1),
        detail: cost.squeeze < 0.995
          ? 'Past what the cell can make: everything is running at ' +
            round(cost.squeeze * 100) + '% speed.'
          : 'How much of the cell’s making this circuit is taking. Past ' +
            cost.limit.toFixed(1) + ' it starts to slow everything down.',
      });
    }

    const head = [name + ' ' + round(strength) + ' AU'];
    if (reached !== null) head.push('up in ' + minutes(reached));
    else if (background && background.switched) head.push(times(background.ratio) + ' on to off');

    return { line: head.join(', '), rows: rows };
  }

  return {
    REACHED: REACHED,
    responseTime: responseTime,
    leak: leak,
    variation: variation,
    resources: resources,
    card: card,
  };
});
