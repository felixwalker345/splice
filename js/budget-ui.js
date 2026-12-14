/*
 * Splice: what the circuit cost the cell, drawn.
 *
 * The load meter over the construct has always said a number and drawn a line through
 * it. That number is real, but it is not what a cell experiences. What a cell
 * experiences is that your circuit and its own ribosomes are made out of one fixed
 * pot of protein, so taking more of it is taking ribosomes, and taking ribosomes is
 * growing more slowly. See js/physiology.js for the two laws that come from.
 *
 * So this draws two things after a run:
 *
 *   the strip   the cell cut into three - the housekeeping it cannot touch, the
 *               ribosomes, and your circuit - with the doubling time beside it
 *   the flask   the culture grown out over the shift, with the food it is eating and
 *               the four phases named as they happen
 *
 * It reads the game through what the bench already publishes (the 'splice:run' event
 * and Splice.app.bench()), so app.js is untouched.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});

  const W = 260;          /* the flask drawing, in its own units */
  const H = 74;

  function make(tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svg(tag, attrs) {
    const node = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const key of Object.keys(attrs || {})) node.setAttribute(key, attrs[key]);
    return node;
  }

  function panel() {
    return doc.getElementById('budget');
  }

  /* Whether this level is one the budget is part of the brief for. */
  function wanted(result) {
    const lessons = S.lessons;
    const app = S.app;
    if (!result || !result.budget || result.tube) return false;
    if (!lessons || !app || !app.bench) return false;
    const lesson = lessons.lessonById(app.bench().lessonId);
    return !!(lesson && lesson.budget);
  }

  /* The three slices, as percentages that add up to a hundred. */
  function strip(budget) {
    const wrap = make('div', 'cost-strip');
    const slices = [
      { cls: 'house', share: budget.housekeeping, label: 'The cell’s own housekeeping' },
      { cls: 'ribo', share: budget.ribosomes, label: 'Ribosomes' },
      { cls: 'mine', share: budget.circuit, label: 'Your circuit' },
    ];
    const bar = make('div', 'cost-bar');
    for (const slice of slices.slice(0, 3)) {
      const piece = make('span', 'cost-slice cost-' + slice.cls);
      piece.style.width = (slice.share * 100).toFixed(1) + '%';
      piece.title = slice.label + ', ' + Math.round(slice.share * 100) + ' per cent of the cell';
      bar.appendChild(piece);
    }
    /* Whatever is left of the pot: room the circuit has not taken. */
    const spare = make('span', 'cost-slice cost-spare');
    spare.style.width =
      Math.max(0, (1 - budget.housekeeping - budget.ribosomes - budget.circuit) * 100).toFixed(1) + '%';
    spare.title = 'Room your circuit has not taken';
    bar.appendChild(spare);
    wrap.appendChild(bar);

    const keys = make('div', 'cost-keys');
    const spareShare = Math.max(0, 1 - budget.housekeeping - budget.ribosomes - budget.circuit);
    slices.push({ cls: 'spare', share: spareShare, label: 'Not spent' });
    for (const slice of slices) {
      const key = make('span', 'cost-key cost-key-' + slice.cls);
      key.appendChild(make('i', null, ''));
      key.appendChild(make('span', null, slice.label + ' ' + Math.round(slice.share * 100) + '%'));
      keys.appendChild(key);
    }
    wrap.appendChild(keys);
    return wrap;
  }

  /* The flask over the shift: how full it got, and the food going down. */
  function flaskChart(flask) {
    const box = svg('svg', {
      class: 'cost-flask', viewBox: '0 0 ' + W + ' ' + H,
      role: 'img', 'aria-label': 'The culture over the run',
    });
    const last = flask.series[flask.series.length - 1].minute || 1;
    const x = function (minute) { return (minute / last) * W; };
    const y = function (v) { return H - 4 - v * (H - 10); };

    /* The phases, as bands behind the curves. */
    const marks = ['log', 'slowing', 'stationary'];
    let from = 0;
    const bands = [{ phase: 'lag', from: 0 }];
    for (const mark of marks) {
      if (typeof flask.reached[mark] === 'number') bands.push({ phase: mark, from: flask.reached[mark] });
    }
    bands.forEach(function (band, i) {
      const to = i + 1 < bands.length ? bands[i + 1].from : last;
      box.appendChild(svg('rect', {
        class: 'cost-phase cost-phase-' + band.phase,
        x: x(band.from), y: 0, width: Math.max(0, x(to) - x(band.from)), height: H,
      }));
      from = to;
    });

    const line = function (pick, cls) {
      const points = flask.series
        .filter(function (p, i) { return i % 4 === 0 || i === flask.series.length - 1; })
        .map(function (p) { return x(p.minute).toFixed(1) + ',' + y(pick(p)).toFixed(1); })
        .join(' ');
      box.appendChild(svg('polyline', { class: cls, points: points }));
    };
    line(function (p) { return p.food; }, 'cost-food');
    line(function (p) { return p.biomass; }, 'cost-cells');
    return box;
  }

  function verdict(budget, flask) {
    const bits = [];
    if (isFinite(budget.doubling)) {
      bits.push('Doubling every ' + Math.round(budget.doubling) + ' minutes');
    } else {
      bits.push('Not dividing at all');
    }
    bits.push('your circuit has ' + Math.round(budget.taken * 100) + '% of the room');
    if (flask) {
      bits.push('flask ' + Math.round(flask.density * 100) + '% full and ' +
        S.physiology.phaseWord(flask.phase));
    }
    return bits.join(', ') + '.';
  }

  /*
   * Whether to draw the flask as well as the strip. A four-hour run is over long
   * before a culture has done anything worth a curve, so the chart is kept for the
   * levels that are about the shift: the ones that say how long they take.
   */
  function flaskWanted(lesson) {
    if (!lesson) return false;
    return lesson.flask === true || (typeof lesson.tEnd === 'number' && lesson.tEnd >= 480);
  }

  function draw(result) {
    const host = panel();
    if (!host) return;
    if (!wanted(result)) {
      host.hidden = true;
      host.textContent = '';
      return;
    }
    const budget = result.budget;
    const lesson = S.lessons.lessonById(S.app.bench().lessonId);
    const flask = flaskWanted(lesson) ? S.lessons.cultureOf(result) : null;
    host.textContent = '';
    host.hidden = false;

    const head = make('h3', 'cost-head', 'What it cost the cell');
    host.appendChild(head);
    host.appendChild(strip(budget));

    const says = make('p', 'cost-says', verdict(budget, flask));
    if (budget.spent) says.classList.add('cost-bad');
    else if (budget.tight) says.classList.add('cost-tight');
    host.appendChild(says);

    if (flask) {
      host.appendChild(flaskChart(flask));
      const key = make('p', 'cost-flask-key');
      key.appendChild(make('span', 'cost-key-cells', 'cells'));
      key.appendChild(doc.createTextNode(' · '));
      key.appendChild(make('span', 'cost-key-food', 'food'));
      key.appendChild(doc.createTextNode(' · ' + ['lag', 'log', 'slowing', 'stationary']
        .filter(function (p) { return p === 'lag' || typeof flask.reached[p] === 'number'; })
        .map(function (p) { return S.physiology.phaseWord(p); })
        .join(' → ')));
      host.appendChild(key);
    }
  }

  doc.addEventListener('splice:run', function (e) {
    draw(e && e.detail && e.detail.result);
  });
  /* A new brief clears it, so last level's cell is never left on the screen. */
  doc.addEventListener('splice:briefings', function () {
    const host = panel();
    if (host) { host.hidden = true; host.textContent = ''; }
  });

  S.budgetUI = { draw: draw };
})();
