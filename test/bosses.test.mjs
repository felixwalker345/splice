/*
 * Tests for the chapter finales. Run with:  node --test
 *
 * A boss is one level in three stages, and every stage here is cleared by an answer
 * that is actually built and simulated below, calm and under all three chaos events.
 * That is the point of these tests: a boss arrives with chaos on, so a stage that only
 * works on a calm day would be a stage nobody can finish.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import lessons from '../js/lessons.js';
import engine from '../js/engine.js';
import chaos from '../js/chaos.js';
import partsModule from '../js/parts.js';

const { CONSTANTS } = partsModule;

/* Run a construct, and build the context the objectives are checked against. */
function ctxFor(construct, chemicals, runs, event, crowd, boss) {
  const options = { chemicals: chemicals || {}, crowd: crowd === undefined ? 1 : crowd };
  if (event) options.events = chaos.simEvents(event);
  if (boss && boss.tEnd) options.tEnd = boss.tEnd;
  const result = engine.simulate(construct, options);
  /* A finale with a strain beside it is judged on the flask as well as on the page. */
  if (boss && boss.partner) result.flask = engine.coculture(construct, boss.partner, options);
  const validation = engine.validate(construct, {});
  return {
    result: result,
    validation: validation,
    construct: construct.slice(),
    runs: runs || [],
    onAbove: CONSTANTS.onAbove,
    offBelow: CONSTANTS.offBelow,
    parts: construct.length,
    burden: validation.burden,
    lessonPassed: false,
  };
}

function asRun(ctx) {
  return {
    construct: ctx.construct.slice(),
    chemicals: Object.assign({}, ctx.result.chemicals),
    /* How crowded the dish was, which chapter four's quorum stage is judged on. */
    crowd: ctx.result.crowd,
    signals: Object.assign({}, ctx.result.signals || {}),
    final: Object.assign({}, ctx.result.final),
    partner: ctx.result.flask ? Object.assign({}, ctx.result.flask.cells[1].final) : null,
    flaskSelf: ctx.result.flask ? Object.assign({}, ctx.result.flask.cells[0].final) : null,
  };
}

function objectiveOf(boss, id) {
  return boss.objectives.find(function (o) { return o.id === id; });
}

/*
 * Clear one stage with the answer given: a list of runs of one construct. Returns the
 * ids met. Every run uses the same event, which is the worst a player can meet.
 */
function clearStage(boss, stage, construct, chemicalRuns, event, crowds) {
  const runs = [];
  const met = Object.create(null);
  chemicalRuns.forEach(function (chemicals, k) {
    const ctx = ctxFor(construct, chemicals, runs.slice(), event, crowds ? crowds[k] : 1, boss);
    for (const id of stage.objectives) {
      if (objectiveOf(boss, id).check(ctx)) met[id] = true;
    }
    runs.push(asRun(ctx));
  });
  return met;
}

/* The answers below are the ones the hints point at, and only parts the boss grants. */
const ANSWERS = {
  101: [
    { construct: ['J23119', 'B0034', 'GFP', 'B0015'], chemicals: [{}] },
    { construct: ['J23119', 'B0034', 'GFP', 'B0034', 'RFP', 'B0015'], chemicals: [{}] },
    {
      construct: ['J23117', 'B0031', 'TetR', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
      chemicals: [{}, { aTc: 0.5 }],
    },
  ],
  102: [
    {
      construct: ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'GFP', 'B0015'],
      chemicals: [{}, { IPTG: 0.5 }, { arabinose: 0.5 }],
    },
    {
      construct: ['pLac', 'B0034', 'GFP', 'B0015', 'pBAD', 'B0034', 'RFP', 'B0015'],
      chemicals: [{ IPTG: 0.5 }, { arabinose: 0.5 }],
    },
    {
      construct: ['J23119', 'B0034', 'GFP', 'B0015'],
      chemicals: [{}],
    },
  ],
  103: [
    {
      construct: ['pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015'],
      chemicals: [{}, { IPTG: 0.5 }],
    },
    {
      construct: [
        'pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'GFP', 'B0015',
        'pTet', 'B0031', 'LacI', 'LVA', 'B0015', 'pLac', 'B0034', 'RFP', 'B0015',
      ],
      chemicals: [{}, { IPTG: 0.5 }],
    },
    {
      construct: ['J23119', 'B0034', 'GFP', 'B0015', 'J23117', 'B0034', 'RFP', 'B0015'],
      chemicals: [{}],
    },
  ],
  /*
   * Chapter four is judged on what the cell does, so two of its stages need the same
   * construct run under different conditions: nearly alone and packed for the quorum
   * stage, fed and starved for the licence. Two copies of the reporter on the quorum
   * switch are what carries it through a heat shock and still leaves it dark alone.
   */
  104: [
    {
      construct: ['J23119', 'B0034', 'motA', 'B0015', 'J23119', 'B0034', 'amilCP', 'B0015'],
      chemicals: [{}],
    },
    {
      construct: [
        'J23119', 'B0034', 'luxI', 'B0015', 'J23119', 'B0031', 'LuxR', 'B0015',
        'pLux', 'B0034', 'GFP', 'B0034', 'GFP', 'B0015',
      ],
      chemicals: [{}, {}],
      crowds: [0.05, 2],
    },
    {
      construct: [
        'pLac', 'B0031', 'TetR', 'LVA', 'B0015', 'pTet', 'B0034', 'ccdB', 'B0015',
        'J23119', 'B0034', 'GFP', 'B0015',
      ],
      chemicals: [{ IPTG: 0.5 }, {}],
    },
  ],
  /*
   * Chapter six hands the strain over. The guide names the always-on family, which
   * includes the starter driving the scissors themselves, and that is fine: what
   * matters is that the marker goes quiet. The cutter sits on the weak landing pad so
   * that a sugar rush cannot retire the strain by accident.
   */
  105: [
    {
      construct: [
        'J23119', 'B0034', 'GFP', 'B0015',
        'pLac', 'gAnderson', 'B0015',
        'J23119', 'B0034', 'dCas9', 'B0015',
      ],
      chemicals: [{}, { IPTG: 1 }],
    },
    {
      construct: [
        'J23119', 'B0034', 'GFP', 'B0015',
        'J23119', 'B0034', 'RFP', 'B0015',
        'J23119', 'B0034', 'BFP', 'B0015',
      ],
      chemicals: [{}],
    },
    {
      construct: [
        'attB', 'J23119', 'B0034', 'GFP', 'B0015', 'attP',
        'pLac', 'B0032', 'Bxb1', 'B0015',
      ],
      chemicals: [{}, { IPTG: 1 }],
    },
  ],
  /*
   * Chapter seven is judged in the flask. The reference strain hears the crowd signal,
   * glows red at it and answers on the second channel, so one partner serves all three
   * stages: the first ignores it, the second makes it glow, the third hears it back.
   * The tight blocker sits on the weak starter and the weak landing pad throughout,
   * because anything stronger leaves its own switch shut for good.
   */
  106: [
    {
      construct: ['J23117', 'B0031', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'GFP', 'B0015'],
      chemicals: [{}, { DAPG: 1 }, { IPTG: 1, aTc: 1, arabinose: 1 }],
    },
    {
      construct: ['J23117', 'B0031', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'luxI', 'B0015'],
      chemicals: [{ DAPG: 1 }, {}],
    },
    {
      construct: [
        'J23117', 'B0031', 'PhlF', 'B0015', 'pPhlF', 'B0034', 'luxI', 'B0015',
        'J23119', 'B0034', 'RhlR', 'B0015', 'pRhl', 'B0034', 'GFP', 'B0015',
      ],
      chemicals: [{ DAPG: 1 }, {}],
    },
  ],
  /*
   * Chapter eight. The chain itself first, then the same chain tuned at the fork so
   * the batch comes out clean, then all of it again under one shared stopper so it
   * fits the dye house's budget.
   */
  107: [
    {
      construct: [
        'J23119', 'B0034', 'vioA', 'B0015', 'J23119', 'B0034', 'vioB', 'B0015',
        'J23119', 'B0034', 'vioE', 'B0015', 'J23119', 'B0034', 'vioD', 'B0015',
        'J23119', 'B0034', 'vioC', 'B0015',
      ],
      chemicals: [{ tryptophan: 2 }],
    },
    {
      construct: [
        'J23119', 'B0034', 'vioA', 'B0015', 'J23119', 'B0034', 'vioB', 'B0015',
        'J23119', 'B0034', 'vioE', 'B0015', 'J23119', 'B0034', 'vioD', 'B0015',
        'J23119', 'B0032', 'vioC', 'B0015',
      ],
      chemicals: [{ tryptophan: 2 }],
    },
    {
      construct: [
        'J23119', 'B0034', 'vioA', 'J23119', 'B0034', 'vioB', 'J23119', 'B0034', 'vioE',
        'J23119', 'B0034', 'vioD', 'J23119', 'B0032', 'vioC', 'B0015',
      ],
      chemicals: [{ tryptophan: 2 }],
    },
  ],
  /*
   * Chapter nine is judged on the cell as well as on the circuit, so its stages are
   * the same two colours in two different dishes: broth at 37 for the colours and the
   * doubling time, and then minimal salts, where there is far less room to carry
   * anything. The food dial rides in the chemicals map, as every condition does.
   */
  108: [
    {
      construct: ['J23106', 'B0034', 'GFP', 'B0015', 'J23106', 'B0034', 'RFP', 'B0015'],
      chemicals: [{}],
    },
    {
      construct: ['J23106', 'B0034', 'GFP', 'B0015', 'J23106', 'B0034', 'RFP', 'B0015'],
      chemicals: [{}],
    },
    {
      construct: ['J23119', 'B0034', 'GFP', 'B0015'],
      chemicals: [{ food: 0.1 }],
    },
  ],
};

/* ---------------------------------------------------------------- shape */

/* The teaching chapters. A secret chapter is a drawer of oddities, not a term's work, so it has no finale. */
/* A chapter still being written has no finale yet, and says so on itself. */
const TAUGHT = lessons.CHAPTERS.filter((c) => !c.secret && !c.building);

test('each taught chapter ends in a boss, and the boss is not one of its levels', () => {
  for (const chapter of TAUGHT) {
    const boss = lessons.bossOf(chapter.id);
    assert.ok(boss, 'chapter ' + chapter.id + ' has a finale');
    assert.ok(lessons.isBoss(boss));
    assert.equal(chapter.levels.indexOf(boss.id), -1, 'the finale is not a level of its own chapter');
    assert.equal(lessons.chapterOf(boss.id), null, 'and no chapter lists it among its levels');
  }
});

test('a boss has three stages, and every stage names objectives the boss has', () => {
  for (const chapter of TAUGHT) {
    const boss = lessons.bossOf(chapter.id);
    assert.equal(boss.stages.length, 3);
    const ids = boss.objectives.map(function (o) { return o.id; });
    const named = [];
    for (const stage of boss.stages) {
      assert.ok(stage.title.length > 3, 'a stage is named');
      assert.ok(stage.brief.length > 20, 'a stage says what it wants');
      for (const id of stage.objectives) {
        assert.ok(ids.includes(id), id + ' is an objective of ' + boss.id);
        named.push(id);
      }
    }
    assert.deepEqual(named.slice().sort(), ids.slice().sort(), 'every objective sits in a stage');
  }
});

test('a boss grants only what its own chapter taught', () => {
  const one = lessons.bossOf(1);
  assert.equal(one.grantsThrough, 1 * 5);
  assert.deepEqual(
    lessons.unlockedThrough(one.grantsThrough),
    lessons.unlockedThrough(5),
    'the chapter one finale is held to chapter one'
  );
  assert.equal(lessons.bossOf(2).grantsThrough, 10);
  assert.equal(lessons.bossOf(3).grantsThrough, 15);
});

test('a boss walks in with chaos on', () => {
  for (const chapter of TAUGHT) {
    assert.equal(lessons.bossOf(chapter.id).chaos, true);
  }
});

/* ------------------------------------------------------- the stage model */

test('the stage is the first whose objectives are not all met', () => {
  const boss = lessons.bossOf(1);
  assert.equal(lessons.stageOf(boss, {}), 0);
  assert.equal(lessons.stageOf(boss, { bright: true }), 1);
  assert.equal(lessons.stageOf(boss, { bright: true, both: true }), 2);
  /* Everything met leaves it on the last stage, which is where the pass happens. */
  assert.equal(lessons.stageOf(boss, { bright: true, both: true, dark: true, lit: true }), 2);
  /* A later stage met early does not skip the one before it. */
  assert.equal(lessons.stageOf(boss, { both: true }), 0);
});

/* --------------------------------------------- the answers, calm and not */

for (const chapter of TAUGHT) {
  const boss = lessons.bossOf(chapter.id);
  const answers = ANSWERS[boss.id];

  test('the chapter ' + chapter.id + ' finale can be cleared on a calm day', () => {
    boss.stages.forEach(function (stage, i) {
      const answer = answers[i];
      const met = clearStage(boss, stage, answer.construct, answer.chemicals, null, answer.crowds);
      for (const id of stage.objectives) {
        assert.ok(met[id], 'stage ' + (i + 1) + ' of ' + boss.id + ' meets ' + id);
      }
    });
  });

  for (const event of chaos.EVENTS) {
    test('the chapter ' + chapter.id + ' finale survives the ' + event.name.toLowerCase(), () => {
      boss.stages.forEach(function (stage, i) {
        const answer = answers[i];
        const met = clearStage(boss, stage, answer.construct, answer.chemicals, event, answer.crowds);
        for (const id of stage.objectives) {
          assert.ok(
            met[id],
            'stage ' + (i + 1) + ' of ' + boss.id + ' still meets ' + id + ' under ' + event.id
          );
        }
      });
    });
  }

  test('the chapter ' + chapter.id + ' finale uses only parts it grants', () => {
    const granted = lessons.unlockedThrough(boss.grantsThrough);
    for (const answer of answers) {
      for (const id of answer.construct) {
        assert.ok(granted.includes(id), id + ' is granted by the time of boss ' + boss.id);
      }
    }
  });

  test('the chapter ' + chapter.id + ' finale can be three starred', () => {
    const last = answers[answers.length - 1];
    const ctx = ctxFor(last.construct, last.chemicals[last.chemicals.length - 1], [], null);
    ctx.lessonPassed = true;
    const stars = lessons.starsFor(boss, ctx);
    for (const star of stars) {
      assert.ok(star.met, boss.id + ' takes the ' + star.id + ' star on its own answer');
    }
  });
}
