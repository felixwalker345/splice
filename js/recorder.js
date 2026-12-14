/*
 * Splice: the tape. A cell that writes down what it saw, and a way of reading it back.
 *
 * Everything else on this bench is watched while it happens: the meter moves, the cell
 * glows, the graph fills. Real labs do not get that. Something happens in the dish
 * overnight and nobody is there, and the only honest way to know is to have left
 * something behind that keeps its own record.
 *
 * Cells already do this. The CRISPR array is a cell's diary of what has attacked it:
 * the Cas1-Cas2 pair clips a scrap of DNA and files it at the front of the array, so
 * the newest mark is first and the order of the marks is the order of the attacks.
 * Point that pair at a signal of your own and the cell writes your story down instead
 * (Shipman et al., Science 2016; Sheth et al., "Multiplex recording of cellular events
 * over time on CRISPR biological tape", Science 2017).
 *
 * So the part is the writer, not the tape: how much Cas1-Cas2 is about sets how fast
 * marks are filed, and what drives the writer decides what gets written. Drive it from
 * a cold sensor and the tape fills while the dish is cold. Leave it always on and the
 * tape is full by the first hour and the rest of the night is lost, which is the real
 * limit of a real recorder, not a rule invented for a game.
 *
 * Plain data and pure functions. No window, no document, no clock, no random.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(parts);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.recorder = api;
  }
})(function (parts) {
  'use strict';

  /* The parts this file owns. They are not granted by a lesson: a case that needs a
     recorder puts them on the bench for it. */
  const RECORDER_PARTS = Object.freeze(['Cas1Cas2']);

  /* How the tape is read back: four hours, one column each. */
  const HOUR = 60;

  function writerPart() {
    return parts.PARTS.find(function (p) {
      return p.effect && p.effect.kind === 'record';
    }) || null;
  }

  /* Whether a build carries a writer at all. */
  function writes(construct) {
    const ids = construct || [];
    return RECORDER_PARTS.some(function (id) { return ids.indexOf(id) !== -1; });
  }

  /*
   * Read the tape off a finished run.
   *
   * Marks are filed while the writer is about, at a rate that levels off once there is
   * plenty of it, and they stop when the tape is full. Each mark remembers the minute
   * it was filed, because that is the whole point of it.
   */
  function read(run, construct) {
    const part = writerPart();
    const spec = (part && part.effect) || { slots: 12, rate: 0.22, K: 260 };
    const empty = {
      slots: spec.slots, marks: [], full: false, hours: blankHours(run),
      line: 'Nothing on the tape.',
    };
    if (!run || !run.series || !part || (construct && !writes(construct))) return empty;
    const levels = run.series[part.protein];
    const time = run.time;
    if (!levels || !time || time.length < 2) return empty;

    const marks = [];
    let filled = 0;
    for (let i = 1; i < time.length && marks.length < spec.slots; i++) {
      const dt = time[i] - time[i - 1];
      const level = Math.max(0, levels[i] || 0);
      filled += (spec.rate * level / (level + spec.K)) * dt;
      while (filled >= 1 && marks.length < spec.slots) {
        filled -= 1;
        marks.push(Math.round(time[i]));
      }
    }
    const out = {
      slots: spec.slots,
      marks: marks,
      full: marks.length >= spec.slots,
      hours: hoursOf(marks, run),
      line: '',
    };
    out.line = describe(out);
    return out;
  }

  function lastMinute(run) {
    const time = (run && run.time) || [];
    return time.length ? time[time.length - 1] : (run && run.tEnd) || 240;
  }

  function blankHours(run) {
    const out = [];
    const end = lastMinute(run);
    for (let from = 0; from < end; from += HOUR) {
      out.push({ from: from, to: Math.min(end, from + HOUR), count: 0 });
    }
    return out.length ? out : [{ from: 0, to: HOUR, count: 0 }];
  }

  /* How many marks were filed in each hour of the run. */
  function hoursOf(marks, run) {
    const out = blankHours(run);
    for (const at of marks) {
      for (const hour of out) {
        if (at >= hour.from && at < hour.to) { hour.count += 1; break; }
      }
    }
    return out;
  }

  /* How many marks were filed between two minutes. */
  function countIn(tape, from, to) {
    return tape.marks.filter(function (at) { return at >= from && at <= to; }).length;
  }

  /* ----------------------------------------------------------- reading it out */

  const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

  function nameHour(index) {
    return ORDINALS[index] || 'last';
  }

  /*
   * What the tape says, in a sentence. Twelve words at most, as every line on this
   * bench is (docs/rules.md).
   */
  function describe(tape) {
    if (!tape.marks.length) return 'Nothing on the tape.';
    const busy = tape.hours
      .map(function (hour, i) { return { i: i, count: hour.count }; })
      .filter(function (h) { return h.count > 0; });
    if (tape.full && busy.length === 1) {
      return 'Tape full in the ' + nameHour(busy[0].i) + ' hour. The rest is lost.';
    }
    const names = busy.map(function (h) { return nameHour(h.i); });
    const numbers = busy.map(function (h) { return h.i + 1; });
    const runs = numbers[numbers.length - 1] - numbers[0] + 1 === numbers.length;
    const where = names.length === 1 ? 'the ' + names[0] + ' hour'
      : names.length === 2 ? 'the ' + names[0] + ' and ' + names[1] + ' hours'
        : runs ? 'hours ' + numbers[0] + ' to ' + numbers[numbers.length - 1]
          : 'hours ' + numbers.slice(0, -1).join(', ') + ' and ' + numbers[numbers.length - 1];
    const count = tape.marks.length === 1 ? 'One mark' : tape.marks.length + ' marks';
    return count + ', ' + where + '.' + (tape.full ? ' Tape full.' : '');
  }

  return {
    RECORDER_PARTS, HOUR,
    writerPart, writes, read, countIn, hoursOf, describe,
  };
});
