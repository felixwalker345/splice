/*
 * Splice: the outbreak on screen. All the DOM and the storage; the rules are pure and
 * tested in js/phage.js.
 *
 * Opened by the quarantine bin in the lab (#phage-open) or Splice.phageView.open().
 *
 * What it does, in order of a morning:
 *
 *   - a night passes ('splice:day' from js/farm-ui.js), and the outbreak lives it:
 *     every planted tank and every strain in the terrarium is solved against the
 *     phage as it stands, loses what it loses, and the phage answers whatever held it;
 *   - the losses are written back through the seams the tanks and the glass expose
 *     (Splice.farm.blight, Splice.terrariumView.blight), so nothing here reaches into
 *     anybody else's storage;
 *   - the board says what the phage is, what it has learned, what each vessel is
 *     doing, and what the strain on your bench would do about it.
 *
 * Two events go out on document:
 *
 *   'splice:phage'       { state, report }  after a night, and when one starts or ends
 *   'splice:fx'          { kind: 'chaos' }  the shake, when a vessel goes
 *
 * The outbreak parts (js/parts.js, `phage`) reach the drawer through
 * Splice.app.setExtraUnlocked, so the bench never shows them until there is something
 * to use them on.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const model = ns && ns.phage;
  if (!model) return;

  const KEY = model.STORAGE_KEY;
  const FIRST_DAY = 4;       /* no outbreak before the player has a lab to lose */
  const SURE_DAY = 7;        /* by this day the first one has happened, whatever the dice say */
  const CHANCE = 0.16;       /* a night's chance of one starting, once there is anything to eat */
  const QUIET_NIGHTS = 6;    /* nights of calm after one is seen off */
  const AUTOCLAVE = 18;      /* coins for a night of boiling everything in the lab */

  /*
   * The lab pitches in. One voice a night, in that person's own way of talking
   * (js/voices.js holds their longer parts): Morag boils things, Ode asks the question
   * that helps, Priya has heard something, Fae says the true and unhelpful thing.
   */
  const HELPERS = [
    { who: 'Morag', line: 'I\u2019ve autoclaved the lot. Again. Don\u2019t thank me.' },
    { who: 'Professor Ode', line: 'What is it landing on? Answer that first.' },
    { who: 'Priya', line: 'Phage hate a door that isn\u2019t there. Just saying.' },
    { who: 'Dr Fae Fife', line: 'One page of its genome is one page. It changes.' },
    { who: 'Iain', line: 'My tanks are fine. Mine are always fine.' },
    { who: 'Professor Ode', line: 'A cell that dies early saves the ones beside it.' },
  ];

  let state = model.sanitise(null);
  const el = {};

  /* --------------------------------------------------------- the plumbing */

  function read(key) {
    try {
      return JSON.parse(globalThis.localStorage.getItem(key));
    } catch (e) {
      return null;
    }
  }
  function write(key, value) {
    try {
      globalThis.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* a full or blocked store is not worth a crash */ }
  }
  function load() {
    state = model.sanitise(read(KEY));
    return state;
  }
  function save() {
    write(KEY, state);
  }
  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail }));
  }
  function toast(title, line) {
    if (ns.lab && ns.lab.toast) ns.lab.toast(title, line);
  }
  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* The strain on the bench right now, whatever screen the player is on. */
  function benchConstruct() {
    const app = ns.app;
    const bench = app && app.bench ? app.bench() : null;
    const ids = bench && bench.construct;
    return Array.isArray(ids) ? ids.filter(function (id) { return !!id; }) : [];
  }

  /* --------------------------------------------------------- what it eats */

  /*
   * Everything in the lab the phage can get at tonight. A tank runs whatever strain
   * you last treated the lab with; a strain in the terrarium runs itself.
   */
  function vessels() {
    const out = [];
    const farm = ns.farm;
    if (farm && farm.planted) {
      for (const tank of farm.planted()) {
        out.push({
          id: 'tank:' + tank.slot, slot: tank.slot, kind: 'tank',
          label: 'Tank ' + (tank.slot + 1),
          construct: state.treated.slice(), population: 1,
        });
      }
    }
    const glass = ns.terrariumView;
    if (glass && glass.residents) {
      for (const r of glass.residents()) {
        out.push({
          id: 'glass:' + r.index, index: r.index, kind: 'glass',
          label: r.name, construct: r.ids, population: r.pop,
        });
      }
    }
    return out;
  }

  /* --------------------------------------------------------------- nights */

  function startOutbreak(day) {
    state = model.start(state, day);
    save();
    emit('splice:phage', { state: model.describe(state), report: null });
    if (ns.app && ns.app.refreshUnlocked) ns.app.refreshUnlocked();
    toast('Something is eating your cells', 'Holes in the lawn. Look in the quarantine bin.');
    if (ns.audio && ns.audio.cue) ns.audio.cue('alarm');
    render();
  }

  /* Should one start tonight? Only with something to eat, and never two in a row. */
  function dueTonight(day) {
    if (state.active || day < FIRST_DAY) return false;
    if (state.day && day - state.day < QUIET_NIGHTS) return false;
    if (!vessels().length) return false;
    /* Everyone meets one. If the dice have not sent it by now, it comes anyway. */
    if (!state.won && !state.day && day >= SURE_DAY) return true;
    /* Seeded by the day, so the same night is the same night on a reload. */
    const seed = Math.sin(day * 12.9898) * 43758.5453;
    return seed - Math.floor(seed) < CHANCE;
  }

  function liveNight(day) {
    const list = vessels();
    const step = model.night(state, { vessels: list });
    if (!step.report) return;
    state = step.record;
    save();

    /* Write the losses back where they belong. */
    const glassLosses = [];
    let wiped = 0;
    step.report.vessels.forEach(function (v, i) {
      const source = list[i];
      if (!source) return;
      if (source.kind === 'tank' && ns.farm && ns.farm.blight) {
        const hit = ns.farm.blight(source.slot, v.loss);
        if (hit && hit.wiped) wiped += 1;
      }
      if (source.kind === 'glass') glassLosses.push({ index: source.index, loss: v.loss });
    });
    if (glassLosses.length && ns.terrariumView && ns.terrariumView.blight) {
      const step2 = ns.terrariumView.blight(glassLosses);
      wiped += (step2 && step2.gone ? step2.gone.length : 0);
    }

    if (wiped && ns.audio && ns.audio.cue) ns.audio.cue('alarm');
    if (wiped) emit('splice:fx', { kind: 'chaos', event: { id: 'phage' } });

    if (step.report.cleared) {
      const prize = model.prize(state);
      if (ns.wallet && ns.wallet.earn) ns.wallet.earn(prize.coins, 'seeing the phage off');
      if (ns.app && ns.app.addXp) ns.app.addXp(prize.xp, 'holding the line against the phage');
      toast('The lab is clean', 'Clear plates two mornings running. ' + prize.coins + ' coins.');
      if (ns.audio && ns.audio.cue) ns.audio.cue('victory');
    } else {
      toast('The outbreak, night ' + state.night, step.report.line);
    }
    emit('splice:phage', { state: model.describe(state), report: step.report });
    render();
  }

  function onDay(event) {
    load();
    const day = (event && event.detail && event.detail.day) || (ns.farm && ns.farm.day ? ns.farm.day() : 0);
    if (state.active) liveNight(day);
    else if (dueTonight(day)) startOutbreak(day);
  }

  /* -------------------------------------------------------------- actions */

  function takePlate() {
    if (!state.active || state.sampled) return;
    state = model.sample(state);
    save();
    if (ns.app && ns.app.refreshUnlocked) ns.app.refreshUnlocked();
    if (ns.audio && ns.audio.play) ns.audio.play('success');
    toast('You plated it', 'Three pages of its genome. The guides are in the drawer.');
    render();
  }

  function treatLab() {
    if (!state.active) return;
    const ids = benchConstruct();
    if (!ids.length) {
      toast('Nothing to treat with', 'Build a strain at the bench first.');
      return;
    }
    const spend = ns.farm && ns.farm.spend ? ns.farm.spend('tend') : { ok: true };
    if (spend && spend.ok === false) {
      toast('Too tired', 'Running a strain into every tank can wait for morning.');
      return;
    }
    state = model.treat(state, ids);
    save();
    if (ns.audio && ns.audio.play) ns.audio.play('place');
    render();
  }

  function newPage() {
    if (!state.active || !state.escaped.length) return;
    const spend = ns.farm && ns.farm.spend ? ns.farm.spend('tend') : { ok: true };
    if (spend && spend.ok === false) {
      toast('Too tired', 'Reading a genome takes a steadier hand than this.');
      return;
    }
    state = model.reacquire(state);
    save();
    if (ns.audio && ns.audio.play) ns.audio.play('success');
    render();
  }

  /* Morag's answer to everything: boil it. Real enough, and it buys a night. */
  function autoclave() {
    if (!state.active) return;
    const wallet = ns.wallet;
    if (!wallet || !wallet.spend || wallet.spend(AUTOCLAVE, 'Morag’s autoclave') === false) {
      toast('Not enough coins', 'Morag wants ' + AUTOCLAVE + ' for a night of boiling.');
      return;
    }
    state = model.sanitise(Object.assign({}, state, { titre: state.titre * 0.6 }));
    state.history = state.history.concat(['Morag boiled every flask in the place. Fewer holes.']).slice(-12);
    save();
    if (ns.audio && ns.audio.play) ns.audio.play('success');
    toast('Morag ran the autoclave', 'Everything boiled. It will be back by morning.');
    render();
  }

  /* ------------------------------------------------------------ the board */

  function severityRow(told) {
    const row = node('div', 'phage-titre');
    const bar = node('div', 'phage-bar');
    const fill = node('div', 'phage-bar-fill');
    fill.style.width = Math.max(3, Math.round(told.titre * 100)) + '%';
    fill.classList.add('is-' + told.severity.id);
    bar.appendChild(fill);
    row.appendChild(node('p', 'phage-sev', told.severity.plain + ', night ' + told.night));
    row.appendChild(bar);
    row.appendChild(node('p', 'phage-count', told.perCell + ' phage to a cell'));
    return row;
  }

  function dossier(told) {
    const box = node('div', 'phage-dossier panel-inset');
    box.appendChild(node('h3', null, told.name));
    if (!told.sampled) {
      box.appendChild(node('p', 'phage-note', 'You have not plated it. You know nothing yet.'));
      return box;
    }
    box.appendChild(node('p', 'phage-note', 'It lands on ' + told.receptor + '.'));
    if (told.blind.length) {
      box.appendChild(node('p', 'phage-note', 'Changed: ' + told.blind.join(', ') + '.'));
    }
    for (const move of told.moves) {
      box.appendChild(node('p', 'phage-move', move.plain + ' — ' + move.source));
    }
    return box;
  }

  function vesselList() {
    const box = node('div', 'phage-vessels');
    const list = vessels();
    if (!list.length) {
      box.appendChild(node('p', 'phage-note', 'Nothing growing. Nothing for it to eat.'));
      return box;
    }
    for (const v of list) {
      const read = model.readDefences(v.construct, state);
      const row = node('div', 'phage-vessel');
      row.classList.add(read.protection >= 0.75 ? 'is-held' : read.protection >= 0.3 ? 'is-thin' : 'is-open');
      row.appendChild(node('span', 'phage-vessel-name', v.label));
      row.appendChild(node('span', 'phage-vessel-hold', Math.round(read.protection * 100) + '% held'));
      const best = read.defences.slice().sort(function (a, b) { return b.stopped - a.stopped; })[0];
      const note = read.selfHarm || (best && best.note) || 'No defence in it.';
      row.appendChild(node('span', 'phage-vessel-note', note));
      box.appendChild(row);
    }
    return box;
  }

  function benchRead() {
    const box = node('div', 'phage-bench panel-inset');
    const ids = benchConstruct();
    box.appendChild(node('h3', null, 'The strain on your bench'));
    if (!ids.length) {
      box.appendChild(node('p', 'phage-note', 'Nothing on the bench to read.'));
      return box;
    }
    const read = model.readDefences(ids, state);
    box.appendChild(node('p', 'phage-hold', Math.round(read.protection * 100) + ' per cent held'));
    if (read.selfHarm) box.appendChild(node('p', 'phage-warn', read.selfHarm));
    for (const d of read.defences) {
      const def = model.defenceById(d.id);
      box.appendChild(node('p', 'phage-defence', def.plain + ': ' + d.note));
    }
    if (!read.defences.length) box.appendChild(node('p', 'phage-note', 'No defence in it at all.'));
    return box;
  }

  function buttons() {
    const row = node('div', 'phage-buttons');
    const add = function (label, fn, off) {
      const b = node('button', 'button', label);
      b.type = 'button';
      b.disabled = !!off;
      b.addEventListener('click', fn);
      row.appendChild(b);
      return b;
    };
    if (!state.sampled) add('Take a plate', takePlate);
    add('Treat the lab', treatLab);
    if (state.escaped.length) add('Write a new page', newPage);
    add('Autoclave (' + AUTOCLAVE + ')', autoclave);
    return row;
  }

  function render() {
    const body = el.body;
    if (!body) return;
    body.textContent = '';
    const told = model.describe(state);
    if (!told.active) {
      body.appendChild(node('p', 'phage-note', told.sampled || state.won
        ? 'Clean. The last one is in the freezer, labelled.'
        : 'Clean. Nothing is eating anything.'));
      if (state.won) body.appendChild(node('p', 'phage-note', 'Outbreaks held off: ' + state.won + '.'));
      return;
    }
    body.appendChild(severityRow(told));
    body.appendChild(dossier(told));
    body.appendChild(node('h3', null, 'The lab'));
    body.appendChild(vesselList());
    body.appendChild(benchRead());
    const helper = HELPERS[(state.night + (state.sampled ? 1 : 0)) % HELPERS.length];
    body.appendChild(node('p', 'phage-voice', helper.who + ': \u201c' + helper.line + '\u201d'));
    body.appendChild(buttons());
    const log = node('div', 'phage-log');
    for (const line of state.history.slice(-4)) log.appendChild(node('p', 'phage-line', line));
    body.appendChild(log);
  }

  function open() {
    load();
    render();
    if (el.dialog && !el.dialog.open) el.dialog.showModal();
  }

  function mount() {
    el.dialog = document.getElementById('phage-dialog');
    el.body = document.getElementById('phage-body');
    if (!el.dialog) return;
    el.dialog.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { el.dialog.close(); });
    });
    if (ns.actions) ns.actions.register('phage-open', open);
    load();

    /* The outbreak kit reaches the drawer only while there is a phage to use it on. */
    if (ns.app && ns.app.setExtraUnlocked) {
      ns.app.setExtraUnlocked(function () {
        if (!state.active && !state.won) return [];
        const kit = model.KIT_PARTS.slice();
        return state.sampled || state.won ? kit.concat(model.SPACER_PARTS) : kit;
      });
    }
  }

  document.addEventListener('splice:day', onDay);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  ns.phageView = {
    open: open,
    active: function () { return state.active; },
    state: function () { return model.describe(state); },
    /* For the tests and the play-through script: start one, treat the lab, live a night. */
    start: function (day) { startOutbreak(day || (ns.farm && ns.farm.day ? ns.farm.day() : 1)); },
    treat: function (ids) { state = model.treat(state, ids); save(); render(); },
    night: function (day) { if (state.active) liveNight(day || 0); },
  };
})();
