/*
 * Splice: the noticeboard, where a job is more than one ask.
 *
 * A contract is a single thing somebody wants, judged on a run. A quest is what that
 * turns into when the person wanting it has a problem rather than an order: go and see
 * them, build the thing, run it until it is convincing, take it back, build the other
 * half. The steps are in order, each one small, with a line of story on either side.
 *
 * Nothing here pays experience or coin. The build steps are the contracts that already
 * exist and already pay; what a quest adds is the shape of the work, a keepsake at the
 * end, and the people getting to know you while it happens.
 *
 * Plain data and pure functions: no DOM, no storage, no clock. js/quests-ui.js keeps
 * the record and watches the game for the things these steps are waiting on.
 *
 * A step is one of:
 *   { kind: 'see',      who }                 talk to somebody
 *   { kind: 'contract', contract }            deliver a job from the board
 *   { kind: 'runs',     count }               take that many runs of one construct
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const api = factory(inNode ? require('./contracts.js') : globalThis.Splice.contracts);
  if (inNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.quests = api;
  }
})(function (contracts) {
  'use strict';

  const QUESTS = Object.freeze([
    Object.freeze({
      id: 'vat-four',
      who: 'morag',
      title: 'Vat four, start to finish',
      after: 4,
      hook: 'Morag has a vat she cannot read and a night shift who have stopped guessing. ' +
        'She would rather show you than write it down.',
      steps: Object.freeze([
        Object.freeze({
          kind: 'see', who: 'morag',
          brief: 'Hear her out. She is on the loading side of the brewery, by the crates.',
          done: 'She walks you round the vat twice and says "that one" four times.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'brewery-sugar',
          brief: 'Build the sugar alarm she is asking for.',
          done: 'It goes on vat four the same week.',
        }),
        Object.freeze({
          kind: 'runs', count: 3,
          brief: 'Run it three times on one build. She will not take a cell that has been ' +
            'lucky once.',
          done: 'Three runs, same cell, same answer. That is what she wanted to see.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'brewery-finish',
          brief: 'Go back for the other half: the light that says the beer is done.',
          done: 'The night shift now knows when to stop.',
        }),
      ]),
      end: 'Morag puts both dishes on the shelf above the vat, side by side, and the ' +
        'brewery stops calling it the science thing.',
      keepsake: Object.freeze({
        id: 'vat-tap', name: 'the old brass tap off vat four',
        line: 'They replaced it the month after. Morag kept the tap and gave it to you.',
      }),
    }),
    Object.freeze({
      id: 'night-ward',
      who: 'agnes',
      title: 'The light that stays on',
      after: 5,
      hook: 'Sister Dall writes about a ward that is frightening in the dark and a budget ' +
        'that will not stretch to rewiring it.',
      steps: Object.freeze([
        Object.freeze({
          kind: 'see', who: 'agnes',
          brief: 'Find her on the corridor and let her tell you about the little room.',
          done: 'She describes the room twice, the second time more slowly.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'ward-nightlight',
          brief: 'Build the night light: soft, red, never bright enough to wake anybody.',
          done: 'The children name it the sleepy jellyfish inside a fortnight.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'ward-dimmer',
          brief: 'Then the dimmer one, for the room beside the desk.',
          done: 'The little room stops being the frightening one.',
        }),
        Object.freeze({
          kind: 'see', who: 'agnes',
          brief: 'Go back and tell her it is done. She will want to know how it works.',
          done: 'She listens to the whole explanation and asks two good questions.',
        }),
      ]),
      end: 'Sister Dall puts your name on the ward noticeboard, under a drawing, between ' +
        'the fire drill and the rota.',
      keepsake: Object.freeze({
        id: 'ward-badge', name: 'a ward badge with your name spelled wrong',
        line: 'They made you one anyway. Nobody is going to correct it now.',
      }),
    }),
    Object.freeze({
      id: 'borehole-round',
      who: 'iain',
      title: 'The borehole round',
      after: 8,
      hook: 'Iain has nine boreholes, one van and a problem he can only describe while ' +
        'driving between them.',
      steps: Object.freeze([
        Object.freeze({
          kind: 'see', who: 'iain',
          brief: 'Catch him before he leaves. The engine will be running.',
          done: 'He explains the round, the rain, and why a dark dish is no use at all.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'water-arsenic',
          brief: 'Build the sniffer: dark in clean water, bright when there is something in it.',
          done: 'Six boreholes by the end of the month.',
        }),
        Object.freeze({
          kind: 'runs', count: 4,
          brief: 'Four runs on one build. The van is not a clean room and he knows it.',
          done: 'Four runs, one cell, and it holds.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'water-pair',
          brief: 'Add the steady blue, so he can tell a clean borehole from a dead dish.',
          done: 'He can read a borehole from the van now, in the rain.',
        }),
      ]),
      end: 'Iain starts referring to the lab as "us" on the phone to the water board, ' +
        'which is the highest honour available.',
      keepsake: Object.freeze({
        id: 'borehole-map', name: "Iain's marked-up borehole map",
        line: 'Nine crosses, two coffee rings and a note beside number four that says ' +
          '"ask the lab first".',
      }),
    }),
    Object.freeze({
      id: 'third-years',
      who: 'coll',
      title: 'Settling it for the third years',
      after: 6,
      hook: 'Mr Henderson has a class that will believe a demonstration and nothing else.',
      steps: Object.freeze([
        Object.freeze({
          kind: 'see', who: 'coll',
          brief: 'Hear what they are arguing about this term.',
          done: 'It is switches, and it is loud.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'school-switch',
          brief: 'Build the switch: plainly off, plainly on, nothing to argue about.',
          done: 'It beats the volcano in a vote.',
        }),
        Object.freeze({
          kind: 'contract', contract: 'school-notgate',
          brief: 'Now the one that goes dark when you add something, because half of ' +
            'them say that is impossible.',
          done: 'The half that said it was impossible go quiet, then ask how.',
        }),
        Object.freeze({
          kind: 'see', who: 'coll',
          brief: 'He has something to tell you about two of them.',
          done: 'Two of his third years want to do this for a living, and he blames you.',
        }),
      ]),
      end: 'Harris Academy puts a standing order in for one demonstration a term, and ' +
        'the school secretary already has your name.',
      keepsake: Object.freeze({
        id: 'class-card', name: 'a thank-you card signed by a whole class',
        line: 'Thirty-one signatures, two of them twice, one of them a drawing of a cell ' +
          'wearing sunglasses.',
      }),
    }),
  ]);

  function questById(id) {
    return QUESTS.find(function (q) { return q.id === id; }) || null;
  }

  /* The quests a player who has reached `level` can see, unfinished ones first. */
  function board(level, record) {
    const r = sanitise(record);
    return QUESTS.filter(function (q) {
      return q.after <= (level || 1);
    }).sort(function (a, b) {
      const ad = r.done[a.id] ? 1 : 0;
      const bd = r.done[b.id] ? 1 : 0;
      return ad - bd || a.after - b.after;
    });
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { step: Object.create(null), done: Object.create(null), runs: 0, runKey: '' };
    if (!data || typeof data !== 'object') return out;
    if (data.step && typeof data.step === 'object') {
      for (const id of Object.keys(data.step)) {
        const quest = questById(id);
        if (!quest) continue;
        const n = Math.floor(data.step[id]);
        if (n > 0) out.step[id] = Math.min(quest.steps.length, n);
      }
    }
    if (data.done && typeof data.done === 'object') {
      for (const id of Object.keys(data.done)) {
        if (data.done[id] && questById(id)) out.done[id] = true;
      }
    }
    if (typeof data.runs === 'number' && data.runs > 0) out.runs = Math.floor(data.runs);
    if (typeof data.runKey === 'string') out.runKey = data.runKey;
    return out;
  }

  /* How many steps of a quest are behind you. */
  function stepsDone(record, quest) {
    const r = sanitise(record);
    if (r.done[quest.id]) return quest.steps.length;
    return r.step[quest.id] || 0;
  }

  /* The step a quest is waiting on, or null when it is finished. */
  function stepOf(record, quest) {
    const at = stepsDone(record, quest);
    return at < quest.steps.length ? quest.steps[at] : null;
  }

  function isDone(record, quest) {
    return !!sanitise(record).done[quest.id];
  }

  /*
   * Something happened. `event` is one of:
   *   { kind: 'see', who }
   *   { kind: 'contract', contract }
   *   { kind: 'run', construct }      one run, of this construct
   *
   * Returns { record, moved: [{quest, step}], finished: [quest] }. Only the step a
   * quest is actually waiting on can be met, so the order of a quest is real.
   */
  function advance(record, event) {
    let next = sanitise(record);
    const moved = [];
    const finished = [];
    const ev = event || {};

    /* Runs are counted per construct, because "three runs" means three of the same. */
    if (ev.kind === 'run') {
      const key = (ev.construct || []).join('+');
      next.runs = key && key === next.runKey ? next.runs + 1 : 1;
      next.runKey = key;
    }

    for (const quest of QUESTS) {
      if (next.done[quest.id]) continue;
      const step = stepOf(next, quest);
      if (!step || !meets(step, ev, next)) continue;
      const at = stepsDone(next, quest) + 1;
      next.step[quest.id] = at;
      moved.push({ quest: quest, step: step });
      if (at >= quest.steps.length) {
        next.done[quest.id] = true;
        finished.push(quest);
      }
      /* Counting starts again, so one long sitting does not clear two run steps. */
      if (step.kind === 'runs') next.runs = 0;
    }
    return { record: next, moved: moved, finished: finished };
  }

  function meets(step, ev, record) {
    switch (step.kind) {
      case 'see':
        return ev.kind === 'see' && ev.who === step.who;
      case 'contract':
        return ev.kind === 'contract' && ev.contract === step.contract;
      case 'runs':
        return ev.kind === 'run' && record.runs >= step.count;
      default:
        return false;
    }
  }

  /* What a step is waiting on, in a sentence, for the board. */
  function waitingOn(step, names) {
    if (!step) return '';
    switch (step.kind) {
      case 'see':
        return 'Talk to ' + ((names && names[step.who]) || step.who) + '.';
      case 'contract': {
        const c = contracts && contracts.contractById ? contracts.contractById(step.contract) : null;
        return 'Deliver: ' + (c ? c.title : step.contract) + '.';
      }
      case 'runs':
        return step.count + ' runs of one build.';
      default:
        return '';
    }
  }

  /* How far along, for a progress line. */
  function progress(record, quest) {
    return { at: stepsDone(record, quest), of: quest.steps.length };
  }

  /* Every keepsake the noticeboard has handed over. */
  function keepsakes(record) {
    const r = sanitise(record);
    return QUESTS.filter(function (q) { return r.done[q.id]; })
      .map(function (q) { return { who: q.who, quest: q.id, gift: q.keepsake }; });
  }

  function doneCount(record) {
    return Object.keys(sanitise(record).done).length;
  }

  return {
    QUESTS: QUESTS,
    questById: questById,
    board: board,
    sanitise: sanitise,
    stepsDone: stepsDone,
    stepOf: stepOf,
    isDone: isDone,
    advance: advance,
    waitingOn: waitingOn,
    progress: progress,
    keepsakes: keepsakes,
    doneCount: doneCount,
  };
});
