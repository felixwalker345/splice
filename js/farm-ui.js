/*
 * Splice: the culture tanks and the day, on screen. Everything here touches the DOM or
 * storage; the rules are pure and tested in js/days.js and js/cultures.js.
 *
 * Opened by the Tanks prop (#cultures-open) or Splice.farm.open(). Sleeping is the
 * button inside the panel, the hidden #bed-sleep button (which the walkable lab's bed
 * presses), or Splice.farm.sleep(). Two events go out on document:
 *
 *   'splice:day'      { day, energy, cap, rested, grew, ready }  after a night's sleep
 *   'splice:culture'  { kind, variant, isNew, coins, uses }      after a harvest
 *
 * A harvest also counts towards its kind's glow-off stage (js/evolution.js storage), and
 * js/battle-ui.js reloads on 'splice:culture' so its copy is never stale.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const days = ns && ns.days;
  const cultures = ns && ns.cultures;
  const creature = ns && ns.creature;
  if (!days || !cultures || !creature) return;

  let today = days.sanitise(null);
  let tanks = cultures.sanitise(null);
  let message = '';
  let focus = null;
  const el = {};

  /* -------------------------------------------------------------- storage */

  function store() {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function read(key) {
    const s = store();
    if (!s) return null;
    try {
      return JSON.parse(s.getItem(key) || 'null');
    } catch (e) {
      return null;
    }
  }

  function write(key, value) {
    const s = store();
    if (!s) return;
    try {
      s.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* Full or switched off: the day carries on until reload. */
    }
  }

  function load() {
    today = days.sanitise(read(days.STORAGE_KEY));
    tanks = cultures.sanitise(read(cultures.STORAGE_KEY));
  }

  function save() {
    write(days.STORAGE_KEY, today);
    write(cultures.STORAGE_KEY, tanks);
  }

  /* -------------------------------------------------------------- readings */

  function localDate() {
    const d = new Date();
    const two = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function book() {
    const view = ns.creatureView;
    try {
      return (view && typeof view.bestiary === 'function' && view.bestiary()) || {};
    } catch (e) {
      return {};
    }
  }

  /* The open slots: the lab's, the culture room's at that rank, the greenhouse's once funded. */
  function openTanks() {
    const rooms = ns.rooms;
    const app = ns.app;
    const perks = rooms && typeof rooms.perksFor === 'function' && app && typeof app.xp === 'function'
      ? rooms.perksFor(app.xp()) : null;
    const g = ns.grantsUI;
    return cultures.openSlots(perks, !!(g && g.owns && g.owns('greenhouse')));
  }
  /* How many more nights of care, counting the warm beds' double step. */
  function nightsLeft(slot, tank) {
    const step = cultures.isWarm(slot) ? 2 : 1;
    const n = Math.ceil((cultures.GROW_NIGHTS - tank.growth) / step);
    return n === 1 ? 'One more night' : n + ' more nights';
  }
  function tankName(slot) {
    return cultures.isWarm(slot) ? 'Warm tank ' + (slot - cultures.GREENHOUSE_FIRST + 1) : 'Tank ' + (slot + 1);
  }

  function nameOf(kind) {
    const entry = book()[kind];
    return entry && entry.creature ? entry.creature.name : kind.replace(/-/g, ' ');
  }

  function treatment(id) {
    for (const t of cultures.TREATMENTS) if (t.id === id) return t;
    return null;
  }

  function sound(name) {
    const audio = ns.audio;
    if (audio && typeof audio.play === 'function') audio.play(name);
  }

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail }));
  }

  /* -------------------------------------------------------------- actions */

  function plant(slot, kind) {
    const known = Object.keys(book());
    const paid = days.spend(today, 'plant');
    if (!paid.ok) {
      message = 'Too tired to plant. Sleep, and the tanks will be here in the morning.';
      return render();
    }
    const step = cultures.plant(tanks, slot, kind, today.day, { open: openTanks(), known: known });
    if (!step.ok) return render();
    today = paid.record;
    tanks = step.record;
    message = nameOf(kind) + ' is in ' + tankName(slot).toLowerCase() + '. Planting counts as today’s care.';
    sound('press');
    save();
    render();
  }

  function tend(slot, id) {
    const paid = days.spend(today, 'tend');
    if (!paid.ok) {
      message = 'Out of energy for today. Sleep whenever you like: nothing in the tanks will spoil.';
      return render();
    }
    const step = cultures.tend(tanks, slot, id);
    if (!step.ok) return render();
    today = paid.record;
    tanks = step.record;
    message = treatment(id).name + ' for ' + tankName(slot).toLowerCase() + '. ' + treatment(id).note;
    sound('press');
    save();
    render();
  }

  function addUses(kind, n) {
    const evolution = ns.evolution;
    if (!evolution) return null;
    let grown = evolution.sanitise(read(evolution.STORAGE_KEY));
    let step = null;
    for (let i = 0; i < n; i++) {
      step = evolution.record(grown, kind);
      grown = step.record;
    }
    write(evolution.STORAGE_KEY, grown);
    return step;
  }

  function harvest(slot) {
    const step = cultures.harvest(tanks, slot, today.day);
    if (!step.ok) return render();
    tanks = step.record;
    save();
    let paid = 0;
    const wallet = ns.wallet;
    if (step.coins && wallet && typeof wallet.earn === 'function') {
      paid = wallet.earn(step.coins, 'culture:' + step.variant.id) || step.coins;
    }
    const grew = addUses(step.kind, step.uses);
    message = 'A ' + step.variant.name.toLowerCase() + ' ' + nameOf(step.kind) + '!' +
      (step.isNewVariant ? ' A new variant for the album' + (paid ? ', and ' + paid + ' coins' : '') + '.' : '') +
      (grew && grew.grew ? ' It is ' + grew.stage.title + ' in the glow-off now.' : '');
    if (!(ns.audio && ns.audio.cue && ns.audio.cue(step.isNewVariant ? 'unlock' : 'success'))) sound('success');
    emit('splice:culture', {
      kind: step.kind,
      variant: step.variant.id,
      isNew: step.isNewVariant,
      coins: paid,
      uses: step.uses,
    });
    render();
  }

  /* Go to bed. Always allowed, from anywhere: the panel, the bed, or Splice.farm.sleep(). */
  function sleep() {
    const slept = days.sleep(today, localDate());
    const night = cultures.night(tanks);
    today = slept.record;
    tanks = night.record;
    save();
    const ready = night.ready.length;
    message = 'Day ' + today.day + '. ' +
      (slept.rested ? 'You slept like a log: ' + today.energy + ' energy this morning. ' : '') +
      (night.grew.length ? night.grew.length + (night.grew.length === 1 ? ' culture grew' : ' cultures grew') + ' overnight. ' : '') +
      (ready ? ready + (ready === 1 ? ' is' : ' are') + ' ready to harvest.' : '');
    sound('press');
    emit('splice:day', {
      day: today.day,
      energy: today.energy,
      cap: today.cap,
      rested: slept.rested,
      grew: night.grew,
      ready: night.ready,
    });
    render();
    return { day: today.day, rested: slept.rested, ready: ready, grew: night.grew.length };
  }

  /* -------------------------------------------------------------- the dom */

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function button(label, cls, onClick, disabled, title) {
    const b = node('button', 'btn ' + (cls || ''), label);
    b.type = 'button';
    b.disabled = !!disabled;
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  function portrait(kind, sparkle) {
    const c = node('canvas', 'cultures-portrait');
    c.width = 120;
    c.height = 56;
    c.setAttribute('aria-hidden', 'true');
    const view = ns.creatureView;
    const entry = book()[kind];
    if (view && typeof view.drawPortrait === 'function') {
      view.drawPortrait(c, entry ? entry.creature : null, 0, { still: true });
    }
    if (sparkle) {
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--lemon') || 'white';
        for (const [x, y] of [[10, 8], [104, 12], [18, 44], [98, 46], [60, 4]]) {
          ctx.fillRect(x, y, 2, 2);
          ctx.fillRect(x - 2, y, 1, 2);
          ctx.fillRect(x + 3, y, 1, 2);
        }
      }
    }
    return c;
  }

  function pips(n, of, cls) {
    const row = node('span', cls);
    for (let i = 0; i < of; i++) row.appendChild(node('span', 'cultures-pip' + (i < n ? ' is-on' : '')));
    return row;
  }

  function renderDay() {
    const head = node('div', 'cultures-day');
    const phase = days.phaseOf(today);
    head.appendChild(node('strong', 'cultures-day-name', 'Day ' + today.day + ' · ' + phase.name));
    const bar = pips(today.energy, today.cap, 'cultures-energy');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'Energy ' + today.energy + ' of ' + today.cap);
    head.appendChild(node('span', 'cultures-energy-label', 'Energy ' + today.energy + '/' + today.cap));
    head.appendChild(bar);
    head.appendChild(button('Go to bed', 'cultures-sleep', sleep, false,
      'Sleep and start the next day. Tanks that had care today grow overnight.'));
    return head;
  }

  function renderEmpty(slot, known) {
    const card = node('div', 'cultures-tank is-empty');
    card.appendChild(node('h3', '', tankName(slot)));
    if (!known.length) {
      card.appendChild(node('p', 'cultures-note', 'Grow a creature at the bench first, then plant it here.'));
      return card;
    }
    const pick = node('select', 'cultures-pick');
    pick.setAttribute('aria-label', 'Creature to plant in ' + tankName(slot).toLowerCase());
    for (const kind of known) {
      const opt = node('option', '', nameOf(kind));
      opt.value = kind;
      pick.appendChild(opt);
    }
    card.appendChild(pick);
    card.appendChild(button('Plant (' + days.COSTS.plant + ' energy)', 'cultures-plant',
      function () { plant(slot, pick.value); }, !days.canAfford(today, 'plant')));
    return card;
  }

  function renderGrowing(slot, tank) {
    const card = node('div', 'cultures-tank');
    card.appendChild(node('h3', '', tankName(slot) + ': ' + nameOf(tank.kind)));
    card.appendChild(portrait(tank.kind, false));
    const grow = node('p', 'cultures-note');
    grow.append(pips(tank.growth, cultures.GROW_NIGHTS, 'cultures-growth'),
      document.createTextNode(' ' + nightsLeft(slot, tank) +
        (tank.tended ? ', cared for today.' : ', waiting for care.')));
    card.appendChild(grow);
    const lean = cultures.variantOf(tank);
    const known = tanks.album[lean.id];
    card.appendChild(node('p', 'cultures-note', 'Leaning: ' + (known ? lean.name : 'something you have not seen yet')));
    const row = node('div', 'cultures-treatments');
    for (const t of cultures.TREATMENTS) {
      const done = tank.today.indexOf(t.id) >= 0;
      const b = button(t.name, done ? 'is-done' : '', function () { tend(slot, t.id); },
        !cultures.canTend(tanks, slot, t.id) || !days.canAfford(today, 'tend'),
        t.note + ' (' + days.COSTS.tend + ' energy)');
      b.setAttribute('aria-pressed', done ? 'true' : 'false');
      row.appendChild(b);
    }
    card.appendChild(row);
    return card;
  }

  function renderReady(slot, tank) {
    const v = cultures.variantOf(tank);
    const card = node('div', 'cultures-tank is-ready');
    card.appendChild(node('h3', '', tankName(slot) + ': ready'));
    card.appendChild(portrait(tank.kind, true));
    card.appendChild(node('p', 'cultures-note', 'A ' + v.rarity + ' culture of ' + nameOf(tank.kind) + '.'));
    card.appendChild(button('Harvest', 'cultures-harvest', function () { harvest(slot); }));
    return card;
  }

  /* The album folds shut: one line until you open it. */
  function renderAlbum() {
    const wrap = node('details', 'cultures-album');
    const p = cultures.progress(tanks);
    wrap.appendChild(node('summary', '', 'Variants found: ' + p.found + ' of ' + p.total));
    const list = node('ul', 'cultures-variants');
    for (const v of cultures.VARIANTS) {
      const a = tanks.album[v.id];
      const li = node('li', a ? 'is-found' : '');
      li.appendChild(node('strong', '', a ? v.name : '???'));
      li.appendChild(node('span', 'cultures-rarity', ' ' + v.rarity));
      li.appendChild(node('span', 'cultures-recipe', a
        ? ' · ' + Object.keys(a.kinds).length + (Object.keys(a.kinds).length === 1 ? ' kind ' : ' kinds ') + '· ' + v.recipe
        : ' · ' + (v.rarity === 'common' ? v.recipe : 'Not found yet.')));
      list.appendChild(li);
    }
    wrap.appendChild(list);
    return wrap;
  }


  function render() {
    const body = el.body;
    if (!body) return;
    body.textContent = '';
    body.appendChild(renderDay());
    if (message) body.appendChild(node('p', 'cultures-message', message));
    const grid = node('div', 'cultures-grid');
    const known = creature.TYPES.map(function (t) { return t.id; }).filter(function (id) { return book()[id]; });
    const open = openTanks();
    const one = focus !== null && open.indexOf(focus) >= 0;
    if (el.title) el.title.textContent = one ? (cultures.isWarm(focus) ? 'A warm tank' : 'A culture tank') : 'The culture tanks';
    for (const i of one ? [focus] : open) {
      const t = tanks.tanks[i];
      const state = cultures.stateOf(t);
      grid.appendChild(state === 'empty' ? renderEmpty(i, known) : state === 'ready' ? renderReady(i, t) : renderGrowing(i, t));
    }
    if (one && cultures.isWarm(focus)) {
      grid.appendChild(node('p', 'cultures-note', 'Under warm glass: ready in two nights, not three.'));
    }
    if (!one && open.indexOf(cultures.GREENHOUSE_FIRST - 1) < 0) {
      grid.appendChild(node('p', 'cultures-note cultures-more',
        cultures.ROOM_TANKS + ' more tanks come with the culture room, when your rank opens it.'));
    }
    body.appendChild(grid);
    body.appendChild(renderAlbum());
  }

  /* With a slot, the panel shows that one tank (the world's tanks pass theirs). */
  function open(slot) {
    const dialog = el.dialog;
    if (!dialog) return;
    focus = typeof slot === 'number' ? slot : null;
    load();
    message = '';
    render();
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function init() {
    el.dialog = document.getElementById('cultures-dialog');
    el.body = document.getElementById('cultures-body');
    el.title = document.getElementById('cultures-h');
    load();
    const actions = globalThis.Splice.actions;
    actions.register('cultures-open', open);
    /* The armchair: sleep, then one toast with the morning news. */
    actions.register('bed-sleep', function () {
      const n = sleep();
      const lab = ns.lab;
      const news = n.ready ? n.ready + ' ready to harvest in the tanks.'
        : n.grew ? n.grew + (n.grew === 1 ? ' culture' : ' cultures') + ' grew overnight.'
        : 'A quiet night. The tanks are still.';
      if (lab && lab.toast) lab.toast('Day ' + n.day, news);
      else open();
      message = '';
    });
    if (el.dialog) {
      for (const close of el.dialog.querySelectorAll('[data-close]')) {
        close.addEventListener('click', function () { el.dialog.close(); });
      }
      el.dialog.addEventListener('click', function (event) {
        if (event.target === el.dialog) el.dialog.close();
      });
    }
    /* A profile switch swaps the storage underneath: read it again. */
    document.addEventListener('splice:profile', function () { load(); render(); });
  }

  ns.farm = {
    open: open,
    sleep: sleep,
    /* Spend energy on something another panel owns, such as a dish set to develop. */
    spend: function (action) {
      const step = days.spend(today, action);
      if (!step.ok) return step;
      today = step.record;
      save();
      render();
      return step;
    },
    day: function () { return today.day; },
    /* The planted tanks, for the outbreak to count what the phage has to eat. */
    planted: function () {
      const out = [];
      tanks.tanks.forEach(function (t, i) { if (t) out.push({ slot: i, kind: t.kind, growth: t.growth }); });
      return out;
    },
    /* A night of the outbreak in one tank (js/phage.js). Returns what it cost. */
    blight: function (slot, loss) {
      const step = cultures.blight(tanks, slot, loss);
      tanks = step.record;
      save();
      render();
      return step;
    },
    state: function () {
      return { day: today.day, energy: today.energy, cap: today.cap, ready: cultures.readyCount(tanks, openTanks()) };
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
