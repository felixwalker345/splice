/*
 * Splice: photo mode, the part of it that is only words and numbers. Plain functions;
 * nothing here touches the DOM or storage. The picture itself is drawn in js/lab-ui.js,
 * which owns the canvas.
 *
 * A photograph of the bench carries a caption plate: what the creature is, which level
 * it was grown on, what it settled at, and the date. The plate is worked out here so
 * it can be tested without a canvas.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.photo = api;
  }
})(function () {
  'use strict';

  /* The print. Four times the creature portrait's width, with room for the plate. */
  const SIZE = Object.freeze({ w: 480, h: 300, scale: 4 });

  /* The frames. The plain one is always there; the rest come with the tripod. */
  const FRAMES = Object.freeze([
    Object.freeze({ id: 'plain', name: 'No frame', border: 0, needsTripod: false }),
    Object.freeze({ id: 'card', name: 'Index card', border: 10, needsTripod: true }),
    Object.freeze({ id: 'slide', name: 'Microscope slide', border: 14, needsTripod: true }),
    Object.freeze({ id: 'polaroid', name: 'Instant print', border: 12, needsTripod: true }),
  ]);

  function framesFor(hasTripod) {
    return FRAMES.filter(function (f) { return !f.needsTripod || hasTripod; });
  }

  function frameById(id, hasTripod) {
    const open = framesFor(hasTripod);
    return open.find(function (f) { return f.id === id; }) || open[0];
  }

  function round(v) {
    return Math.round(Number(v) || 0);
  }

  /*
   * The caption plate.
   *
   * info is { creature, levelTitle, levelEyebrow, final, construct, date, rank }:
   * creature as js/creature.js describes it, final the run's protein levels, date a
   * Date. Returns { title, subtitle, lines }, all plain strings.
   */
  function caption(info) {
    const i = info || {};
    const creature = i.creature || null;
    const title = creature && creature.name ? creature.name : 'An empty dish';
    const where = [i.levelEyebrow, i.levelTitle].filter(Boolean).join(', ');
    const subtitle = where || 'The free bench';

    const lines = [];
    const final = i.final || {};
    const glows = Object.keys(final)
      .filter(function (name) { return ['GFP', 'RFP', 'YFP', 'CFP'].indexOf(name) !== -1; })
      .sort(function (a, b) { return final[b] - final[a]; })
      .map(function (name) { return name + ' ' + round(final[name]) + ' AU'; });
    if (glows.length) lines.push(glows.join(' · '));
    if (creature && typeof creature.tails === 'number') {
      lines.push(creature.tails + (creature.tails === 1 ? ' tail' : ' tails') +
        ', ' + Math.round((creature.swim || 0) * 100) + '% swim');
    }
    if (Array.isArray(i.construct) && i.construct.length) {
      lines.push(i.construct.length + (i.construct.length === 1 ? ' block' : ' blocks'));
    }
    if (i.rank) lines.push('Grown by a ' + String(i.rank).toLowerCase());
    lines.push(stamp(i.date));
    return { title: title, subtitle: subtitle, lines: lines };
  }

  const MONTHS = Object.freeze([
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ]);

  /* A date the way a lab book writes one: 11 December 2026. */
  function stamp(date) {
    const d = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  /* A file name a person can find again: splice-glowing-darter-2026-12-11.png */
  function filename(info) {
    const i = info || {};
    const creature = i.creature || null;
    const d = i.date instanceof Date && !isNaN(i.date.getTime()) ? i.date : new Date();
    const pad = function (n) { return (n < 10 ? '0' : '') + n; };
    const slug = String((creature && creature.name) || 'empty dish')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'dish';
    return 'splice-' + slug + '-' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + '.png';
  }

  /* The line offered for sharing alongside the picture. */
  function shareText(info) {
    const c = caption(info);
    return c.title + ' — ' + c.subtitle + '. ' + c.lines.slice(0, 2).join('. ') + '. Grown in Splice.';
  }

  return {
    SIZE: SIZE,
    FRAMES: FRAMES,
    framesFor: framesFor,
    frameById: frameById,
    caption: caption,
    stamp: stamp,
    filename: filename,
    shareText: shareText,
  };
});
