/*
 * Splice: the shaker. All the DOM and the storage; the rules are pure and tested in
 * js/lineage.js.
 *
 * Opened by the shaking incubator in the lab (#passage-open) or Splice.shaker.open().
 *
 * A strain goes on the shaker and is carried forward, a passage a night, the way a
 * strain is carried forward in a real lab: a hundredfold dilution into fresh broth
 * every morning, which is six and a half doublings. The board shows what fraction of
 * each flask is still doing the job, what it has lost and on what day, and lets you
 *
 *   change the medium       - drop the antibiotic and the ring itself starts walking out
 *   switch to the turbidostat - thirty generations a day instead of six, selection without pause
 *   add a mutagen           - break everything faster, which is only ever useful on purpose
 *   screen twelve colonies  - find one that still works and start again from it
 *   take it to the bench    - run the aged strain, and watch the circuit not work
 *
 * The last one is the point of the whole thing. An aged strain is handed to the bench
 * as engine.simulate's own `mutations` option through Splice.app.setSimOptions, so
 * nothing is faked: the dish does what a flask of those cells would do.
 *
 * Two events go out on document:
 *
 *   'splice:passage'  { strains, report }   after a night, and after any change
 *   'splice:fx'       { kind: 'chaos' }     when a strain falls past half
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const model = ns && ns.lineage;
  if (!model) return;

  const KEY = model.STORAGE_KEY;
  const SHELF = 4;           /* flasks the shaker holds */
  const PUSH_DAYS = 7;       /* a week at a time, when you do not want to sleep through it */
  const ACTION = 'passage';  /* what pushing a week on costs, in js/days.js COSTS */

  /* The lab, on the subject of things that stop working. */
  const VOICES = [
    { who: 'Dr Fae Fife', line: 'It worked in the paper. The paper was one week old.' },
    { who: 'Professor Ode', line: 'Ask what the broken cell gets. That is the whole answer.' },
    { who: 'Morag', line: 'Two of the same part. I could have told you that.' },
    { who: 'Priya', line: 'Freeze a vial on day one. Nobody ever does.' },
    { who: 'Iain', line: 'Mine has run three months. I use different stops.' },
    { who: 'Professor Ode', line: 'Evolution is not a bug in your circuit. It is a tax.' },
  ];

  let state = model.sanitise(null);
  let chosen = 0;            /* which flask the bench is running, -1 for the fresh build */
  let screening = null;      /* a screen in progress: { index, colonies } */
  const el = {};

  /* --------------------------------------------------------------- plumbing */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }

  function load() {
    const s = store();
    let raw = null;
    try { raw = s ? JSON.parse(s.getItem(KEY) || 'null') : null; } catch (e) { raw = null; }
    state = model.sanitise(raw);
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(KEY, JSON.stringify(state)); } catch (e) { /* a full disk is not our business */ }
  }

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }

  function emit(name, detail) {
    document.dispatchEvent(new globalThis.CustomEvent(name, { detail: detail }));
  }

  function day() {
    return ns.farm && typeof ns.farm.day === 'function' ? ns.farm.day() : 0;
  }

  function naming() {
    return ns.app && typeof ns.app.naming === 'function' ? ns.app.naming() : 'plain';
  }

  function nameOf(id) {
    const p = ns.parts && ns.parts.getPart(id);
    if (!p) return id;
    return naming() === 'lab' ? (p.lab || p.id) : (p.plain || p.lab || p.id);
  }

  /* Whether this player's own strain has had its jumping genes trimmed out. */
  function isFree() {
    const genome = ns.genome;
    if (!genome || typeof genome.sanitise !== 'function') return false;
    let raw = null;
    try {
      const s = store();
      raw = s ? JSON.parse(s.getItem(genome.KEY) || 'null') : null;
    } catch (e) { return false; }
    const record = genome.sanitise(raw);
    if (!record.divided) return false;
    const best = record.best;
    const cut = best && Array.isArray(best.cut) ? best.cut : record.cut;
    return Array.isArray(cut) && cut.indexOf('mobile') >= 0;
  }

  /* The options a strain is being grown under, for the model. */
  function conditions(strain) {
    return {
      antibiotic: strain.antibiotic,
      mutagen: strain.mutagen,
      isFree: isFree(),
      seed: strain.seed,
    };
  }

  function passageOf(strain) {
    return model.passage(strain.ids, Object.assign(conditions(strain), {
      generations: strain.generations,
    }));
  }

  /* --------------------------------------------------------- putting one on */

  function benchIds() {
    const bench = ns.app && typeof ns.app.bench === 'function' ? ns.app.bench() : null;
    const ids = bench && Array.isArray(bench.construct) ? bench.construct.filter(Boolean) : [];
    return ids;
  }

  function put() {
    const ids = benchIds();
    if (ids.length < 2) return say('Build something first. The shaker takes what is on the bench.');
    if (state.strains.length >= SHELF) return say('The shaker is full. Take one off first.');
    state.strains.push({
      name: 'Flask ' + (state.strains.length + 1),
      ids: ids.slice(),
      generations: 0,
      antibiotic: true,
      turbidostat: false,
      mutagen: 1,
      born: day(),
      seed: 7 + state.strains.length * 13 + (day() % 97),
    });
    save();
    render();
    emit('splice:passage', { strains: state.strains.length });
  }

  function take(i) {
    state.strains.splice(i, 1);
    if (chosen >= state.strains.length) chosen = -1;
    save();
    render();
  }

  let message = '';

  function say(text) {
    message = text;
    render();
  }

  /* ------------------------------------------------------------ the nights */

  /*
   * A night. Every flask on the shaker goes forward one passage, or a turbidostat's
   * worth, and anything that fell past half overnight is said out loud.
   */
  function onDay() {
    if (!state.strains.length) return;
    const fell = [];
    for (const strain of state.strains) {
      const before = passageOf(strain).working;
      strain.generations += strain.turbidostat
        ? model.TURBIDOSTAT_GENS
        : Math.round(model.GENS_PER_DAY);
      const after = passageOf(strain).working;
      if (before > 0.5 && after <= 0.5) fell.push(strain.name);
    }
    state.passaged += 1;
    save();
    if (fell.length) {
      emit('splice:fx', { kind: 'chaos' });
      message = fell.join(' and ') + ': half of it has stopped doing the job.';
    }
    render();
    emit('splice:passage', { strains: state.strains.length, fell: fell });
  }

  /* A week at once, for a player who does not want to sleep through a month. */
  function push(i) {
    const strain = state.strains[i];
    if (!strain) return;
    if (ns.farm && typeof ns.farm.spend === 'function') {
      const step = ns.farm.spend(ACTION);
      if (step && step.ok === false) return say('Not enough of the day left for that.');
    }
    strain.generations += Math.round(
      PUSH_DAYS * (strain.turbidostat ? model.TURBIDOSTAT_GENS : model.GENS_PER_DAY)
    );
    save();
    render();
    emit('splice:passage', { strains: state.strains.length });
  }

  /* ------------------------------------------------------------ the screen */

  function screen(i) {
    const strain = state.strains[i];
    if (!strain) return;
    screening = {
      index: i,
      colonies: model.colonies(strain.ids, Object.assign(conditions(strain), {
        generations: strain.generations,
      }), 12),
    };
    render();
  }

  /*
   * Picking a colony that still works and starting again from it. The clock goes back
   * to nothing, because that is what re-isolating a clone does: one cell, grown up.
   * Picking a broken one keeps the damage, and says so.
   */
  function pick(n) {
    if (!screening) return;
    const strain = state.strains[screening.index];
    const colony = screening.colonies[n];
    if (!strain || !colony) { screening = null; render(); return; }
    if (colony.cell === 'fine') {
      strain.generations = 0;
      strain.seed = (strain.seed * 31 + n * 17 + 5) % 100000 || 7;
      message = strain.name + ' started again from one colony. Day one, and the clock with it.';
    } else {
      message = 'That one is broken too. ' + (colony.lost ? 'No ring in it at all.' : 'Look again.');
    }
    screening = null;
    save();
    render();
  }

  /* --------------------------------------------------------- the bench seam */

  function benchMutations() {
    if (chosen < 0 || !state.strains[chosen]) return null;
    const strain = state.strains[chosen];
    const run = passageOf(strain);
    if (run.lost) {
      /* No ring at all: nothing is transcribed, so every block is switched off. */
      const all = {};
      for (let i = 0; i < strain.ids.length; i++) all[i] = 0;
      return { mutations: all, strain: strain, run: run };
    }
    if (!Object.keys(run.mutations).length) return { mutations: null, strain: strain, run: run };
    return { mutations: run.mutations, strain: strain, run: run };
  }

  function simOptions(req) {
    const at = benchMutations();
    if (!at) return null;
    /* Only when the bench is building the very strain that is on the shaker. */
    const ids = (req && req.construct) || [];
    if (ids.join('|') !== at.strain.ids.join('|')) return null;
    return at.mutations ? { mutations: at.mutations } : null;
  }

  function runLine(e) {
    const at = benchMutations();
    if (!at) return null;
    const ids = (e && e.construct) || [];
    if (ids.join('|') !== at.strain.ids.join('|')) return null;
    const days = Math.round(at.strain.generations / model.GENS_PER_DAY);
    const working = Math.round(at.run.working * 100);
    return [{
      kind: 'warning',
      mark: '~',
      code: 'passage',
      lead: true,
      text: at.strain.name + ', day ' + days + '. ' + working + '% of that flask is still ' +
        'doing the job' +
        (at.run.lost
          ? ', and the cell drawn out of it has no ring in it at all.'
          : (Object.keys(at.mutations || {}).length
            ? ', and this is one of the ones that is not.'
            : ', and this is one of the ones that is.')),
    }];
  }

  /* ------------------------------------------------- directed evolution */

  /*
   * The other direction. Everything above is evolution happening to you; this is
   * evolution pointed at something. Raise the mutation rate on one part, let only the
   * cells that do more of what you want through, and repeat: the population walks
   * uphill, in smaller and smaller steps as the easy improvements are used up.
   *
   * The winner is registered on the same shelf as a lucky mutation (js/registry.js),
   * which carries it as `gain` - a factor the engine already applies. So a bred part
   * is a real part, in the drawer, under its own code.
   */
  const ROUNDS = 4;
  const BATCH = 24;
  const MUTAGEN = 60;

  function breedable() {
    const out = [];
    const seen = {};
    for (const id of benchIds()) {
      const p = ns.parts && ns.parts.getPart(id);
      if (!p || seen[id]) continue;
      if (p.type !== 'promoter' && p.type !== 'rbs') continue;
      if (p.own) continue;          /* a bred part is not bred again */
      seen[id] = true;
      out.push(p);
    }
    return out;
  }

  function breed(id) {
    const reg = ns.registryUI;
    if (!reg || typeof reg.claim !== 'function') return say('Nowhere to keep it yet.');
    if (ns.farm && typeof ns.farm.spend === 'function') {
      const step = ns.farm.spend(ACTION);
      if (step && step.ok === false) return say('Not enough of the day left for that.');
    }
    const run = model.evolve({
      rounds: ROUNDS, batch: BATCH, mutagen: MUTAGEN,
      seed: (state.evolved + 1) * 7919 + day(),
    });
    state.evolved += 1;
    save();
    if (run.gain < 1.05) {
      return say('Four rounds, ninety-six colonies, nothing better than what you started with.');
    }
    const entry = reg.claim({
      parent: id,
      type: (ns.parts.getPart(id) || {}).type,
      kind: 'bred',
      factor: run.gain,
      by: '',
      at: 'the shaker',
    });
    if (!entry) return say('The shelf is full, or that one is already on it.');
    say(entry.code + ': ' + nameOf(id) + ', ' + run.gain.toFixed(1) + '\u00d7 as strong, in ' +
      ROUNDS + ' rounds. It is in the drawer.');
  }

  function breedView() {
    const list = breedable();
    const wrap = node('div', 'passage-fresh');
    wrap.appendChild(node('h3', null, 'Breed a better part'));
    if (!list.length) {
      wrap.appendChild(node('p', 'passage-read',
        'Put a starter or a volume block on the bench and one of them can be bred.'));
      return wrap;
    }
    wrap.appendChild(node('p', 'passage-read',
      'Mutagen, then only the brightest through, four times over.'));
    const row = node('div', 'passage-row');
    for (const p of list.slice(0, 4)) {
      row.appendChild(button(nameOf(p.id), function () { breed(p.id); }));
    }
    wrap.appendChild(row);
    return wrap;
  }

  /* ----------------------------------------------------------------- drawing */

  function bar(fraction, cls) {
    const wrap = node('div', 'passage-bar');
    const fill = node('div', 'passage-bar-fill' + (cls ? ' ' + cls : ''));
    fill.style.width = Math.max(0, Math.min(100, Math.round(fraction * 100))) + '%';
    wrap.appendChild(fill);
    return wrap;
  }

  function toggle(label, on, fn) {
    const b = node('button', 'passage-toggle' + (on ? ' is-on' : ''), label);
    b.type = 'button';
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.addEventListener('click', fn);
    return b;
  }

  function button(label, fn, off) {
    const b = node('button', 'button', label);
    b.type = 'button';
    b.disabled = !!off;
    b.addEventListener('click', fn);
    return b;
  }

  function flaskCard(strain, i) {
    const run = passageOf(strain);
    const survey = model.survey(strain.ids, conditions(strain));
    const days = Math.round(strain.generations / model.GENS_PER_DAY);
    const card = node('div', 'passage-flask' + (chosen === i ? ' is-chosen' : ''));

    const head = node('div', 'passage-flask-head');
    head.appendChild(node('strong', null, strain.name));
    head.appendChild(node('span', 'passage-age',
      days + ' day' + (days === 1 ? '' : 's') + ', ' + strain.generations + ' generations'));
    card.appendChild(head);

    const level = run.working;
    card.appendChild(bar(level, level > 0.8 ? '' : level > 0.4 ? 'is-going' : 'is-gone'));
    card.appendChild(node('p', 'passage-read',
      Math.round(level * 100) + '% still doing the job · ' + survey.grade));

    /* What it has lost, most recent first, two lines at most. */
    const log = run.log.filter(function (e) { return e.kind !== 'fell'; }).slice(-2);
    for (const entry of log) {
      card.appendChild(node('p', 'passage-lost', 'Day ' + entry.day + ': ' + entry.text));
    }
    if (!log.length) card.appendChild(node('p', 'passage-lost', 'Nothing lost yet.'));

    const row = node('div', 'passage-row');
    row.appendChild(toggle(strain.antibiotic ? 'With the drug' : 'No drug', strain.antibiotic,
      function () { strain.antibiotic = !strain.antibiotic; save(); render(); }));
    row.appendChild(toggle(strain.turbidostat ? 'Turbidostat' : 'Shaker', strain.turbidostat,
      function () { strain.turbidostat = !strain.turbidostat; save(); render(); }));
    row.appendChild(toggle(strain.mutagen > 1 ? 'Mutagen on' : 'Mutagen off', strain.mutagen > 1,
      function () { strain.mutagen = strain.mutagen > 1 ? 1 : 60; save(); render(); }));
    card.appendChild(row);

    const acts = node('div', 'passage-row');
    acts.appendChild(button('A week on', function () { push(i); }));
    acts.appendChild(button('Screen twelve', function () { screen(i); }));
    acts.appendChild(button(chosen === i ? 'On the bench' : 'To the bench', function () {
      chosen = chosen === i ? -1 : i;
      render();
      if (ns.app && ns.app.refreshUnlocked) ns.app.refreshUnlocked();
    }));
    acts.appendChild(button('Bin it', function () { take(i); }));
    card.appendChild(acts);
    return card;
  }

  function screenView() {
    const wrap = node('div', 'passage-screen');
    const strain = state.strains[screening.index];
    wrap.appendChild(node('h3', null, 'Twelve colonies off ' + strain.name));
    wrap.appendChild(node('p', 'passage-read',
      'One of these is a fresh start. Pick the one that still glows.'));
    const plate = node('div', 'passage-plate');
    screening.colonies.forEach(function (colony, n) {
      const dot = node('button', 'passage-colony is-' + (colony.cell === 'fine' ? 'fine' : 'broken'));
      dot.type = 'button';
      dot.textContent = String(n + 1);
      dot.title = colony.cell === 'fine' ? 'Still working' : 'Broken: ' + colony.cell;
      dot.addEventListener('click', function () { pick(n); });
      plate.appendChild(dot);
    });
    wrap.appendChild(plate);
    wrap.appendChild(button('Leave the plate', function () { screening = null; render(); }));
    return wrap;
  }

  function freshView() {
    const ids = benchIds();
    const wrap = node('div', 'passage-fresh');
    if (ids.length < 2) {
      wrap.appendChild(node('p', 'passage-read', 'Nothing on the bench to carry forward.'));
      return wrap;
    }
    const survey = model.survey(ids, { antibiotic: true, isFree: isFree() });
    wrap.appendChild(node('h3', null, 'On the bench now'));
    wrap.appendChild(node('p', 'passage-read',
      survey.grade + ' · half of it gone by day ' +
      (survey.days === null ? 'never' : survey.days) +
      ' · costs the cell ' + Math.round(survey.cost * 100) + '% of its growth'));
    for (const line of survey.advice.slice(0, 2)) {
      wrap.appendChild(node('p', 'passage-advice', line));
    }
    wrap.appendChild(button('Put it on the shaker', put, state.strains.length >= SHELF));
    return wrap;
  }

  function render() {
    const body = el.body;
    if (!body) return;
    body.textContent = '';
    if (screening) {
      body.appendChild(screenView());
      return;
    }
    body.appendChild(freshView());
    if (state.strains.length) {
      body.appendChild(node('h3', null, 'On the shaker'));
      state.strains.forEach(function (strain, i) {
        body.appendChild(flaskCard(strain, i));
      });
    }
    body.appendChild(breedView());
    if (message) body.appendChild(node('p', 'passage-message', message));
    const voice = VOICES[(state.passaged + state.strains.length) % VOICES.length];
    body.appendChild(node('p', 'passage-voice', voice.who + ': “' + voice.line + '”'));
  }

  function open() {
    load();
    screening = null;
    message = '';
    render();
    if (el.dialog && !el.dialog.open) el.dialog.showModal();
  }

  function mount() {
    el.dialog = document.getElementById('passage-dialog');
    el.body = document.getElementById('passage-body');
    if (!el.dialog) return;
    el.dialog.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { el.dialog.close(); });
    });
    if (ns.actions) ns.actions.register('passage-open', open);
    load();
    if (ns.app && ns.app.setSimOptions) ns.app.setSimOptions(simOptions);
    if (ns.app && typeof ns.app.on === 'function') ns.app.on('run', runLine);
  }

  document.addEventListener('splice:day', onDay);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  /* For the tests and the play-through script. */
  ns.shaker = {
    open: open,
    put: put,
    strains: function () { return state.strains.slice(); },
    push: push,
    night: onDay,
    screen: screen,
    pick: pick,
    leave: function () { screening = null; render(); },
    bench: function (i) { chosen = typeof i === 'number' ? i : -1; render(); },
    chosen: function () { return chosen; },
    breed: breed,
    breedable: function () { return breedable().map(function (p) { return p.id; }); },
    aged: function () { const at = benchMutations(); return at ? { mutations: at.mutations, working: at.run.working } : null; },
    report: function () {
      return state.strains.map(function (s) {
        const run = passageOf(s);
        return { name: s.name, days: Math.round(s.generations / model.GENS_PER_DAY), working: run.working };
      });
    },
  };
})();
