/*
 * Splice: the first day. Plain data and pure functions, no DOM.
 *
 * Lesson one is a script rather than a level: it opens one drawer at a time, one
 * station at a time, and it has nobody read a paragraph. This file holds the beats,
 * what each one uncovers, the two voices, the note by the rail that ticks itself, and
 * the nudge that escalates if someone is standing still not knowing what to do.
 *
 * There is no fail state here. The only wrong things possible are a piece in backwards,
 * which the shapes refuse (js/stations.js), and carrying a tube to the wrong station,
 * where Mirren says so.
 *
 * The beats, and every line anyone says, are fixed by
 * docs/superpowers/specs/2026-12-13-stations-lab-design.md.
 *
 * Never touches window, document or storage: the view saves what save() returns.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.firstday = api;
  }
})(function () {
  'use strict';

  const NUDGE_AFTER = 20;      /* seconds of standing still before Mirren helps */
  const TOLD_AFTER = 2;        /* nudges before she just tells you */

  /*
   * The note pinned beside the rail. Each line ticks itself the moment it comes true,
   * in order, and a ticked line never unticks.
   */
  const NOTE = Object.freeze({
    title: 'Make it glow.',
    lines: Object.freeze([
      'A start and something to make',
      'Somewhere for it to stop',
      'A cell that glows',
    ]),
  });

  /*
   * The beats. `opens` is cumulative by construction: each beat lists everything open
   * at that point, so a beat can never take something away.
   */
  const BEATS = Object.freeze([
    {
      id: 'arrive',
      opens: { drawers: ['start'], stations: ['bench'] },
      ticks: 0,
      lines: [
        { who: 'mirren', lines: ['Right. Ode wants something glowing by this afternoon. She said it’s easy.', 'She says that a lot.'] },
      ],
      nudges: [
        'The drawer’s open, if you want a look.',
        'Take the piece out of the open drawer and put it on the rail.',
      ],
    },
    {
      id: 'starter',
      opens: { drawers: ['start', 'make'], stations: ['bench'] },
      ticks: 0,
      lines: [
        { who: 'mirren', lines: ['That’s a promoter. It’s the bit that says start here.'] },
        { who: 'mirren', lines: ['Nothing happens yet. It’s a starting line with no race.'] },
      ],
      nudges: [
        'Another drawer just opened.',
        'Put the green-dotted piece on the rail, after the starter.',
      ],
    },
    {
      id: 'gene',
      opens: { drawers: ['start', 'make', 'stop'], stations: ['bench'] },
      ticks: 1,
      lines: [
        { who: 'mirren', lines: ['And that one’s the instructions. For glowing, apparently.'] },
        { who: 'mirren', lines: ['Hang on, does it need a full stop?'] },
      ],
      nudges: [
        'She might have a point about the full stop.',
        'There’s a stop piece in the third drawer. Put it on the end.',
      ],
    },
    {
      id: 'stop',
      opens: { drawers: ['start', 'make', 'stop'], stations: ['bench', 'incubator'] },
      ticks: 2,
      lines: [
        { who: 'mirren', lines: ['Oh — it only goes one way round.', 'That makes sense, actually. You can’t read instructions before you get to them.'] },
      ],
      nudges: [
        'The warm box has just come on.',
        'Pick the rail up and take the tube to the warm box.',
      ],
    },
    {
      id: 'sealed',
      opens: { drawers: ['start', 'make', 'stop'], stations: ['bench', 'incubator'] },
      ticks: 2,
      lines: [],
      nudges: [
        'It won’t do much in your hand.',
        'Put the tube in the warm box and shut the door.',
      ],
    },
    {
      id: 'incubated',
      opens: { drawers: ['start', 'make', 'stop'], stations: ['bench', 'incubator', 'scope'] },
      ticks: 2,
      lines: [],
      nudges: [
        'The microscope lamp is on.',
        'Carry the sample over to the microscope and look down it.',
      ],
    },
    {
      id: 'glowed',
      opens: { drawers: ['start', 'make', 'stop'], stations: ['bench', 'conditions', 'incubator', 'scope'] },
      ticks: 3,
      lines: [
        { who: 'mirren', lines: ['It’s working.', 'That’s actually really pretty.'] },
        { who: 'ode', lines: ['Mm. Bright enough.'] },
        { who: 'ode', lines: ['Mirren, show them where the dials are.', 'And someone open a window, it’s like a greenhouse in here.'] },
      ],
      nudges: [],
    },
  ]);

  const ORDER = BEATS.map(function (b) { return b.id; });
  const LAST = ORDER[ORDER.length - 1];

  /* What each event moves us on to, given where we are. */
  const NEXT = Object.freeze({
    arrive: { 'placed:start': 'starter' },
    starter: { 'placed:make': 'gene' },
    gene: { 'placed:stop': 'stop' },
    stop: { sealed: 'sealed' },
    sealed: { incubated: 'incubated' },
    incubated: { glowed: 'glowed' },
  });

  function beatOf(id) {
    return BEATS[Math.max(0, ORDER.indexOf(id))];
  }

  /* ------------------------------------------------------------------- state */

  function clean(saved) {
    const at = saved && ORDER.includes(saved.beat) ? saved.beat : ORDER[0];
    const ticks = saved && Number.isFinite(saved.ticks) ? saved.ticks : 0;
    const nudges = saved && Number.isFinite(saved.nudges) ? saved.nudges : 0;
    return {
      beat: at,
      ticks: Math.max(0, Math.min(NOTE.lines.length, Math.floor(ticks))),
      nudges: Math.max(0, Math.floor(nudges)),
    };
  }

  function start(saved) {
    const state = clean(saved);
    /* A restored beat implies at least the ticks that beat had earned. */
    state.ticks = Math.max(state.ticks, beatOf(state.beat).ticks);
    return state;
  }

  function save(state) {
    const s = clean(state);
    return { beat: s.beat, ticks: s.ticks, nudges: s.nudges };
  }

  function goTo(state, beatId) {
    const s = clean(state);
    if (!ORDER.includes(beatId)) return s;
    return { beat: beatId, ticks: Math.max(s.ticks, beatOf(beatId).ticks), nudges: 0 };
  }

  function keyOf(event) {
    if (!event || !event.kind) return '';
    return event.role ? event.kind + ':' + event.role : event.kind;
  }

  function advance(state, event) {
    const s = clean(state);
    const to = (NEXT[s.beat] || {})[keyOf(event)];
    if (!to) return s;
    return goTo(s, to);
  }

  function visible(state) {
    const s = clean(state);
    const beat = beatOf(s.beat);
    return {
      beat: beat.id,
      drawers: beat.opens.drawers.slice(),
      stations: beat.opens.stations.slice(),
      lines: (beat.lines || []).map(function (l) { return { who: l.who, lines: l.lines.slice() }; }),
      note: {
        title: NOTE.title,
        lines: NOTE.lines.slice(),
        ticked: s.ticks,
      },
    };
  }

  function done(state) {
    return clean(state).beat === LAST;
  }

  /* ------------------------------------------------------------------- nudges */

  /*
   * Standing still for a while gets a hint; a third time and she tells you outright.
   * The view counts the nudges it has shown with nudged().
   */
  function nudge(state, idleSeconds) {
    const s = clean(state);
    if (!(idleSeconds >= NUDGE_AFTER)) return null;
    const lines = beatOf(s.beat).nudges || [];
    if (lines.length === 0) return null;
    const at = s.nudges >= TOLD_AFTER ? lines.length - 1 : 0;
    return lines[at];
  }

  function nudged(state) {
    const s = clean(state);
    return { beat: s.beat, ticks: s.ticks, nudges: s.nudges + 1 };
  }

  return {
    BEATS, NOTE, ORDER, NUDGE_AFTER, TOLD_AFTER,
    start, save, advance, goTo, visible, done, nudge, nudged,
  };
});
