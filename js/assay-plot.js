/*
 * Splice: the three figures the plate reader draws. The plate itself and the numbers
 * are in js/assay-ui.js; the maths is in js/assay.js. This file only draws:
 *
 *   as a curve     every dose, with the spread on each point and the fit laid over
 *   over time      one well per dose, read as the hours pass
 *   cell by cell   the same flask one cell at a time, which is where an average lies
 *
 * SVG rather than canvas, so a figure can be looked at closely and a point can carry
 * its own reading as a title. Kept apart from the panel so that neither file grows
 * past what one person can hold in their head (docs/rules.md, rule 15).
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  if (!doc) return;
  const SVG = 'http://www.w3.org/2000/svg';

  function ns() { return globalThis.Splice || {}; }
  function assay() { return ns().assay; }
  function reader() { return ns().assayUI; }
  function el(tag, className, text) {
    const made = doc.createElement(tag);
    if (className) made.className = className;
    if (text !== undefined) made.textContent = text;
    return made;
  }

  /* ------------------------------------------------------------- the plot */

  function node(name, attrs) {
    const made = doc.createElementNS(SVG, name);
    for (const key of Object.keys(attrs || {})) made.setAttribute(key, String(attrs[key]));
    return made;
  }

  /* Dose sweeps are plotted in logs, because that is the shape a switch has; the blank
     well has no log, so it sits in a lane of its own at the left, marked 0. */
  function scaleX(points) {
    const sheet = reader().sheet();
    const positive = points.filter(function (p) { return p.dose > 0; });
    if (!positive.length) return null;
    const log = sheet.variable === 'dose';
    const lo = Math.min.apply(null, positive.map(function (p) { return p.dose; }));
    const hi = Math.max.apply(null, positive.map(function (p) { return p.dose; }));
    const left = log && points.some(function (p) { return p.dose === 0; }) ? 58 : 44;
    const span = 392 - left;
    if (!log) {
      return {
        at: function (d) { return left + (hi === lo ? span / 2 : ((d - lo) / (hi - lo)) * span); },
        lo: lo, hi: hi, left: left, log: false,
      };
    }
    const l0 = Math.log10(lo);
    const l1 = Math.log10(hi);
    return {
      at: function (d) {
        if (d <= 0) return 30;
        return left + (l1 === l0 ? span / 2 : ((Math.log10(d) - l0) / (l1 - l0)) * span);
      },
      lo: lo, hi: hi, left: left, log: true,
    };
  }

  function plot(points, result, unit) {
    const sheet = reader().sheet();
    const wrap = el('div', 'assay-chart');
    const svg = node('svg', { viewBox: '0 0 400 200', role: 'img' });
    svg.setAttribute('aria-label', 'The plate as a curve');
    const top = Math.max.apply(null, points.map(function (p) { return p.mean + p.sem; }).concat([1]));
    const y = function (v) { return 168 - (v / top) * 148; };
    const x = scaleX(points);
    if (!x) return wrap;

    svg.appendChild(node('line', { x1: 26, y1: 168, x2: 394, y2: 168, class: 'axis' }));
    svg.appendChild(node('line', { x1: 26, y1: 18, x2: 26, y2: 168, class: 'axis' }));
    const top_label = node('text', { x: 30, y: 14, class: 'tick', 'text-anchor': 'start' });
    top_label.textContent = Math.round(top) + ' AU';
    svg.appendChild(top_label);

    /* The fitted curve, drawn through the doses actually run. */
    if (result && result.kind === 'hill' && result.ok) {
      let d = '';
      const steps = 60;
      for (let i = 0; i <= steps; i++) {
        const dose = x.lo * Math.pow(x.hi / x.lo, i / steps);
        const r = Math.pow(dose, result.n);
        const level = result.bottom + (result.top - result.bottom) * r / (Math.pow(result.ec50, result.n) + r);
        d += (i ? ' L' : 'M') + x.at(dose).toFixed(1) + ' ' + y(level).toFixed(1);
      }
      svg.appendChild(node('path', { d: d, class: 'fit' }));
      if (result.inside) {
        svg.appendChild(node('line', {
          x1: x.at(result.ec50), y1: y(result.bottom), x2: x.at(result.ec50),
          y2: y(result.top), class: 'ec50',
        }));
      }
    }
    if (result && result.kind === 'line' && result.ok) {
      svg.appendChild(node('line', {
        x1: x.at(x.lo), y1: y(result.intercept + result.slope * x.lo),
        x2: x.at(x.hi), y2: y(result.intercept + result.slope * x.hi), class: 'fit',
      }));
    }

    for (const p of points) {
      const px = x.at(p.dose);
      if (p.sem > 0) {
        svg.appendChild(node('line', { x1: px, y1: y(p.mean - p.sem), x2: px, y2: y(p.mean + p.sem), class: 'bar' }));
        svg.appendChild(node('line', { x1: px - 4, y1: y(p.mean + p.sem), x2: px + 4, y2: y(p.mean + p.sem), class: 'bar' }));
        svg.appendChild(node('line', { x1: px - 4, y1: y(p.mean - p.sem), x2: px + 4, y2: y(p.mean - p.sem), class: 'bar' }));
      }
      svg.appendChild(node('circle', { cx: px, cy: y(p.mean), r: 4, class: p.dose === 0 ? 'dot is-blank' : 'dot' }));
      const label = node('text', { x: px, y: 184, class: 'tick' });
      label.textContent = String(p.dose);
      svg.appendChild(label);
    }
    const along = node('text', { x: 200, y: 197, class: 'tick' });
    const varied = assay().variable(sheet.variable);
    along.textContent = (varied ? varied.label : sheet.variable) + (unit ? ' (' + unit + ')' : '');
    svg.appendChild(along);
    wrap.appendChild(svg);
    return wrap;
  }

  /* Every dose's time course on one pair of axes: the other way to read a plate. */
  function timePlot(courses, unit) {
    const sheet = reader().sheet();
    const wrap = el('div', 'assay-chart');
    const svg = node('svg', { viewBox: '0 0 400 200', role: 'img' });
    svg.setAttribute('aria-label', 'Each dose over time');
    const lines = courses.filter(Boolean);
    if (!lines.length) return wrap;
    let top = 1;
    for (const course of lines) for (const v of course.series) if (v > top) top = v;
    const tEnd = lines[0].time[lines[0].time.length - 1] || 1;
    svg.appendChild(node('line', { x1: 26, y1: 168, x2: 394, y2: 168, class: 'axis' }));
    svg.appendChild(node('line', { x1: 26, y1: 18, x2: 26, y2: 168, class: 'axis' }));
    lines.forEach(function (course, i) {
      let d = '';
      const skip = Math.max(1, Math.round(course.series.length / 120));
      for (let k = 0; k < course.series.length; k += skip) {
        const px = 26 + (course.time[k] / tEnd) * 366;
        const py = 168 - (course.series[k] / top) * 148;
        d += (d ? ' L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
      }
      const path = node('path', { d: d, class: 'course' });
      path.style.setProperty('--shade', String(lines.length === 1 ? 1 : i / (lines.length - 1)));
      svg.appendChild(path);
    });
    const ceiling = node('text', { x: 30, y: 14, class: 'tick', 'text-anchor': 'start' });
    ceiling.textContent = Math.round(top) + ' AU';
    svg.appendChild(ceiling);
    const along = node('text', { x: 200, y: 190, class: 'tick' });
    along.textContent = 'minutes';
    svg.appendChild(along);
    wrap.appendChild(svg);
    return wrap;
  }

  /* ---------------------------------------------------------- the reading */

  /*
   * The same construct, cell by cell. The plate reads a well of millions of cells and
   * gives their average; a cytometer reads them one at a time. A flask whose average
   * is right can still be half dark cells, and this is the only view that shows it.
   */
  function cellPlot() {
    const engine = ns().engine;
    const a = assay();
    const view = reader().bench();
    const svg = node('svg', { viewBox: '0 0 460 180', class: 'assay-chart' });
    const sheet = reader().sheet();
    if (!engine || !sheet || !view) return svg;
    const ids = reader().sampleConstruct(view);
    const watched = reader().reporter(ids);
    if (!watched) return svg;
    const top = sheet.doses[sheet.doses.length - 1];
    const spread = engine.spread(ids, reader().optionsFor(reader().baseOptions(view), top), {
      count: 200, noise: 0.42, seed: 9,
    });
    const hist = a.histogram(spread.cells.map(function (cell) { return cell.final[watched.protein] || 0; }));
    if (!hist) return svg;
    const most = Math.max.apply(null, hist.bins.map(function (b) { return b.count; }).concat([1]));
    const width = 400 / hist.bins.length;
    for (let i = 0; i < hist.bins.length; i++) {
      const height = (hist.bins[i].count / most) * 140;
      svg.appendChild(node('rect', {
        x: 44 + i * width, y: 160 - height, width: Math.max(1, width - 2), height: height,
        class: 'assay-bar',
      }));
      svg.lastChild.appendChild(node('title', {})).textContent =
        hist.bins[i].count + ' cells near ' + Math.round(hist.bins[i].from) + ' AU';
    }
    svg.appendChild(node('line', { x1: 44, y1: 160, x2: 444, y2: 160, class: 'axis' }));
    const label = node('text', { x: 244, y: 176, class: 'assay-axis-label', 'text-anchor': 'middle' });
    label.textContent = 'Brightness, one cell at a time';
    svg.appendChild(label);
    const said = node('text', { x: 44, y: 14, class: 'assay-axis-label' });
    said.textContent = hist.twoHumped
      ? 'Two populations: the average is where nothing lives.'
      : 'One population, spread ' + Math.round((hist.cv || 0) * 100) + '%.';
    svg.appendChild(said);
    return svg;
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.assayPlot = {
    node: node, curve: plot, time: timePlot, cells: cellPlot,
  };
})();
