/*
 * Splice: the jobs you can do in the trench. Pure functions only.
 *
 * js/noise.js counts molecules in one cell. This file is what the player is asked to
 * do with that: four jobs, each a brief, a watch of so many minutes, and a mark that
 * reads the finished population rather than one average. The jobs are in the order a
 * single-cell biologist meets the ideas:
 *
 *   1. Sisters differ at all.
 *   2. The same brightness can be made loudly or quietly, and the quiet way is quieter
 *      for a reason you can point at (Ozbudak et al. 2002, see js/noise.js).
 *   3. A switch with memory does not average out: the family splits in two and both
 *      halves stay put (Gardner, Cantor & Collins 2000, "Construction of a genetic
 *      toggle switch in Escherichia coli", Nature 403:339).
 *   4. A split population is insurance. The minority state pays for itself in slower
 *      growth and is repaid when the dish turns nasty (Balaban et al. 2004).
 *
 * No DOM and no storage here; js/trench-ui.js has both.
 */
(function (factory) {
  'use strict';
  const noise =
    typeof module === 'object' && module.exports ? require('./noise.js') : globalThis.Splice.noise;
  const parts =
    typeof module === 'object' && module.exports ? require('./parts.js') : globalThis.Splice.parts;
  const api = factory(noise, parts);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.trench = api;
  }
})(function (noise, parts) {
  'use strict';

  const K = parts.CONSTANTS;

  /* --------------------------------------------------------------- the jobs */

  const JOBS = Object.freeze([
    {
      id: 'sisters',
      title: 'Two of a kind',
      after: 11,
      brief: 'Put anything that glows in the trench. Watch two sisters disagree.',
      /* Twelve words or fewer, like every other screen. See docs/rules.md rule 10. */
      goal: 'Glow, and let the family spread out',
      note:
        'Same DNA, same food, same channel. The scatter you are looking at is made '
        + 'inside the cells: messages arrive in bursts, and division shares them out '
        + 'with a coin.',
      watch: 240,
      channels: 8,
      marks: [
        { id: 'bright', says: 'The family averages over 300 AU' },
        { id: 'spread', says: 'They are not all the same' },
      ],
      judge: function (run) {
        const r = noise.readOut(run, null);
        return {
          bright: r.mean >= K.onAbove,
          spread: r.cv >= 0.08,
          lines: ['Average ' + Math.round(r.mean) + ' AU, spread ' + pct(r.cv)],
        };
      },
      answer: Object.freeze(['J23106', 'B0034', 'GFP', 'B0015']),
    },
    {
      id: 'quiet',
      title: 'Quiet it down',
      after: 14,
      brief: 'The same brightness, half the scatter. Only the parts change.',
      goal: 'Hold 250-350 AU with a spread under a fifth',
      note:
        'Protein arrives in parcels, one parcel per message, and the landing pad sets '
        + 'how big a parcel is. Make the same light with more messages and smaller '
        + 'parcels and the scatter falls. Turning it up with the starter is quiet; '
        + 'turning it up with the volume is loud.',
      watch: 300,
      channels: 12,
      marks: [
        { id: 'band', says: 'Between 250 and 350 AU' },
        { id: 'tight', says: 'Spread under 20 per cent' },
      ],
      judge: function (run) {
        const r = noise.readOut(run, null);
        return {
          band: r.mean >= 250 && r.mean <= 350,
          tight: r.cv <= 0.2,
          lines: ['Average ' + Math.round(r.mean) + ' AU, spread ' + pct(r.cv)],
        };
      },
      answer: Object.freeze(['J23119', 'B0032', 'GFP', 'B0015']),
    },
    {
      id: 'split',
      title: 'Both minds at once',
      after: 15,
      brief: 'One strain, two states, and a daughter keeps her mother’s.',
      goal: 'Split the family, and let it stay split',
      note:
        'A latch has no average. Each cell falls one way or the other as it starts up, '
        + 'and then holds: the side that won shuts the other down, and both daughters '
        + 'inherit the decision. Balance the two sides and the dish splits in two.',
      watch: 360,
      channels: 16,
      marks: [
        { id: 'both', says: 'A quarter of the family each way' },
        { id: 'held', says: 'Daughters keep their mother’s state' },
      ],
      judge: function (run) {
        const sides = twoColours(run);
        const held = noise.inheritance(run);
        return {
          both: sides.green >= 0.25 && sides.red >= 0.25,
          held: held.of >= 10 && held.share >= 0.8,
          lines: [
            'Green ' + pct(sides.green) + ', red ' + pct(sides.red),
            'Daughters agreeing with their mother: ' + pct(held.share),
          ],
        };
      },
      answer: Object.freeze([
        'pTet', 'B0034', 'cI', 'AAV', 'B0034', 'RFP', 'B0015',
        'pLam', 'B0032', 'TetR', 'AAV', 'B0034', 'GFP', 'B0015',
      ]),
    },
    {
      id: 'persist',
      title: 'The few that live',
      after: 20,
      brief: 'The poison comes at two hours. Some of you must already be ready.',
      goal: 'A few hold the antidote, and the dish survives',
      note:
        'Nothing in the dish can see the poison coming, so no switch can answer it. The '
        + 'only strain that lives is one already split: most cells running fast with no '
        + 'antidote, a few sitting on one. Holding it costs growth, which is why not all '
        + 'of them should. Put a colour on the same stretch and you can see who is ready.',
      watch: 300,
      channels: 16,
      challenge: Object.freeze({ at: 120, protein: 'CcdA', needs: 120, says: 'The poison goes in' }),
      /* Holding the antidote is expensive: a protected cell divides half as often. */
      cost: Object.freeze({ protein: 'CcdA', full: 300, slow: 0.5 }),
      marks: [
        { id: 'few', says: 'A few were holding it, not most' },
        { id: 'alive', says: 'Some cells came through' },
        { id: 'grew', says: 'The dish still grew before the dose' },
      ],
      judge: function (run) {
        const at = (run.challenge || {}).at || 0;
        const report = run.doseReport || { ready: 0, of: 0, share: 0 };
        const before = run.births.filter(function (b) { return b.at < at; });
        const after = run.births.filter(function (b) { return b.at >= at; });
        return {
          /* Not everybody: a dish where every cell is holding one has paid too much. */
          few: report.share >= 0.05 && report.share <= 0.45,
          /* The dish carries on: a line that lived through it is still dividing. */
          alive: after.length >= run.lanes.length,
          grew: before.length >= run.lanes.length * 3,
          lines: [
            'Ready when it landed: ' + report.ready + ' of ' + report.of,
            'Divisions before ' + before.length + ', after ' + after.length,
          ],
        };
      },
      answer: Object.freeze([
        'pTet', 'B0031', 'cI', 'AAV', 'B0034', 'ccdA', 'B0034', 'GFP', 'B0015',
        'pLam', 'B0034', 'TetR', 'AAV', 'B0015',
      ]),
    },
  ]);

  function pct(share) {
    return Math.round(share * 100) + '%';
  }

  /*
   * How the family divides between two colours. A cell counts for a side only if it is
   * plainly one and plainly not the other, which is what a latch should give you.
   */
  function twoColours(run) {
    const green = noise.readOut(run, 'GFP');
    const red = noise.readOut(run, 'RFP');
    let g = 0;
    let r = 0;
    for (let i = 0; i < green.values.length; i++) {
      const isG = green.values[i] >= K.onAbove && red.values[i] <= K.offBelow;
      const isR = red.values[i] >= K.onAbove && green.values[i] <= K.offBelow;
      if (isG) g += 1;
      if (isR) r += 1;
    }
    const n = Math.max(1, green.values.length);
    return { green: g / n, red: r / n, n: green.values.length };
  }

  function jobById(id) {
    return JOBS.find(function (job) { return job.id === id; }) || null;
  }

  function jobsFor(cleared) {
    const through = Math.max(0, cleared || 0);
    return JOBS.filter(function (job) { return through >= job.after; });
  }

  /* ------------------------------------------------------------ playing one

   Setting a job going and marking it are kept apart on purpose: the screen wants to
   step the run a frame at a time, and a test wants the answer in one call.
  */

  function begin(job, ids, options) {
    const opts = options || {};
    return noise.start(ids, {
      channels: opts.channels || job.channels,
      minutes: job.watch,
      seed: opts.seed === undefined ? 7 : opts.seed,
      keep: opts.keep || 4,
      challenge: job.challenge || null,
      cost: job.cost || null,
      chemicals: job.chemicals || null,
      sample: opts.sample || 10,
    });
  }

  /*
   * Mark a finished run. Every job's own judge answers its marks; this adds the two
   * things every job is measured on, so the screen has something to show even on a
   * build that fails.
   */
  function mark(job, run) {
    const judged = job.judge(run) || {};
    const met = job.marks.map(function (m) {
      return { id: m.id, says: m.says, met: !!judged[m.id] };
    });
    const r = noise.readOut(run, null);
    return {
      job: job.id,
      marks: met,
      passed: met.every(function (m) { return m.met; }),
      mean: r.mean,
      cv: r.cv,
      cells: r.n,
      births: run.births.length,
      lines: judged.lines || [],
    };
  }

  /* The whole job, run to the end, for a test or a hint. */
  function play(job, ids, options) {
    const run = begin(job, ids, options);
    noise.advance(run, run.minutes);
    return { run: run, result: mark(job, run) };
  }

  /* ------------------------------------------------------------- the record

   What the trench remembers between visits: which jobs are done, and with how many
   blocks. Kept here so the rules and the storage shape are tested together.
  */

  const STORAGE_KEY = 'splice.trench.v1';

  function sanitise(data) {
    const out = { cleared: Object.create(null) };
    const from = data && typeof data === 'object' ? data.cleared : null;
    if (from && typeof from === 'object') {
      for (const job of JOBS) {
        const entry = from[job.id];
        if (!entry || typeof entry !== 'object') continue;
        out.cleared[job.id] = { blocks: Math.max(0, Math.round(entry.blocks || 0)) };
      }
    }
    return out;
  }

  function clearedCount(record) {
    return record && record.cleared ? Object.keys(record.cleared).length : 0;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    sanitise: sanitise,
    clearedCount: clearedCount,
    JOBS: JOBS,
    jobById: jobById,
    jobsFor: jobsFor,
    twoColours: twoColours,
    begin: begin,
    mark: mark,
    play: play,
  };
});
