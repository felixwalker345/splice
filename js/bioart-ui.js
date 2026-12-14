/*
 * Splice: the easel and the gallery wall. Everything here touches the DOM, storage or
 * the clock; the painting rules and the pattern circuits are pure, in js/bioart.js.
 *
 * Two screens behind one frame on the lab wall:
 *
 *   the wall   what you have developed, what it is worth, who you gave it to, and
 *              whatever is still coming on in the incubator.
 *   the easel   a dish, a few strains, and a brush. Each strain carries a pattern
 *              circuit, so where the light lands is the circuit's decision, not yours.
 *
 * A painted dish goes into the incubator and needs two nights' sleep. The colonies and
 * the glow are drawn in code, which docs/rules.md (rule 3) allows: they are the abstract
 * sort of thing, not a prop or a person.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const bioart = ns && ns.bioart;
  const actions = ns && ns.actions;
  if (!bioart || !actions) return;

  /* How many screen pixels one dish cell takes on the easel. */
  const CELL = 13;
  const THUMB = 4;

  let record = bioart.sanitise(null);
  let dish = bioart.blank();
  let ink = 0;
  let brush = 1;
  let view = 'wall';
  let message = '';
  let giving = null;
  let ask = null;
  const el = {};
  const fields = new Map();

  /* ------------------------------------------------------------- storage */

  function store() {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  function load() {
    const s = store();
    if (!s) return;
    try {
      record = bioart.sanitise(JSON.parse(s.getItem(bioart.STORAGE_KEY) || 'null'));
    } catch (e) {
      record = bioart.sanitise(null);
    }
  }

  function save() {
    const s = store();
    if (!s) return;
    try {
      s.setItem(bioart.STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* A full or shut-off store is not worth stopping the game for. */
    }
  }

  function sound(name) {
    const audio = ns.audio;
    if (audio && typeof audio.play === 'function') audio.play(name);
  }

  function toast(title, text) {
    if (ns.lab && typeof ns.lab.toast === 'function') ns.lab.toast(title, text);
  }

  /* Every part the bench would offer right now: lesson grants, album, gifts and all. */
  function partsOwned() {
    const app = ns.app;
    if (app && typeof app.partsOwned === 'function') return app.partsOwned();
    const lessons = ns.lessons;
    const at = app && typeof app.bench === 'function' ? app.bench().lessonId : 1;
    return lessons ? lessons.unlockedThrough(at) : ['GFP'];
  }

  function colours() {
    const own = bioart.availableColours(partsOwned());
    return own.length ? own : ['green'];
  }

  function programmes() {
    return bioart.available(partsOwned());
  }

  /* --------------------------------------------------------- the drawing */

  const FALLBACK = {
    green: '#63c74d', red: '#e43b44', yellow: '#fee761', cyan: '#2ce8f5', blue: '#0099db',
  };

  function colourOf(name) {
    const doc = globalThis.document;
    if (!doc || !doc.documentElement || !globalThis.getComputedStyle) return FALLBACK[name];
    const v = globalThis.getComputedStyle(doc.documentElement).getPropertyValue('--reporter-' + name);
    return (v && v.trim()) || FALLBACK[name];
  }

  function rgba(hex, a) {
    const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
    if (!Number.isFinite(n)) return 'rgba(99,199,77,' + a + ')';
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /*
   * Draw a dish. With a field it is the developed picture: colonies, then glow. Without
   * one it is wet paint, which shows where the brush went but not what it will become.
   */
  function drawDish(canvas, dishIn, field, cell) {
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    const px = cell || CELL;
    const w = dishIn.w * px, h = dishIn.h * px;
    canvas.width = w;
    canvas.height = h;
    ctx.imageSmoothingEnabled = false;

    /* The glass and the agar under it. */
    ctx.fillStyle = '#0f0a1e';
    ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - px * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = '#1a2b26';
    ctx.fill();

    for (let y = 0; y < dishIn.h; y++) {
      for (let x = 0; x < dishIn.w; x++) {
        const i = y * dishIn.w + x;
        if (!bioart.inDish(dishIn, x, y)) continue;
        const strain = bioart.inkOf(dishIn, field ? (field.ink[i] || dishIn.cells[i]) : dishIn.cells[i]);
        const grown = field ? field.grown[i] : (dishIn.cells[i] ? 1 : 0);
        const lit = field ? field.light[i] : 0;
        if (grown > 0.12) {
          /* The colony itself: pale, the colour of the strain in it. */
          const base = strain ? colourOf(strain.colour) : '#c0cbdc';
          ctx.fillStyle = rgba(base, 0.1 + Math.min(grown, 1) * (field ? 0.22 : 0.5));
          ctx.fillRect(x * px, y * px, px, px);
        }
        if (lit > 0.06 && strain) {
          const glow = colourOf(strain.colour);
          ctx.fillStyle = rgba(glow, Math.min(1, lit));
          ctx.fillRect(x * px, y * px, px, px);
          if (lit > 0.45) {
            /* A little bloom around the brightest cells, as a plate under a lamp has. */
            ctx.fillStyle = rgba(glow, Math.min(0.3, lit * 0.22));
            ctx.fillRect(x * px - px, y * px - px, px * 3, px * 3);
          }
        }
      }
    }

    /* The rim of the glass, over the top. */
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, px * 0.4);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - px * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  function fieldFor(row) {
    if (fields.has(row.id)) return fields.get(row.id);
    const made = bioart.decode(row.art, row.inks, row.nights);
    const grown = bioart.grow(made, row.nights);
    fields.set(row.id, { dish: made, field: grown });
    return fields.get(row.id);
  }

  /* ------------------------------------------------------------ the panel */

  function node(tag, cls, text) {
    const n = globalThis.document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function button(label, cls, fn) {
    const b = node('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }

  function render() {
    const body = el.body;
    if (!body) return;
    body.textContent = '';
    if (el.title) el.title.textContent = view === 'easel' ? 'The easel' : 'The gallery wall';
    if (view === 'easel') renderEasel(body);
    else renderWall(body);
    if (message) body.append(node('p', 'bioart-note', message));
  }

  /* The one request standing today, from somebody you know. */
  function refreshAsk() {
    const seam = ns.friendship;
    const met = seam && seam.roster ? seam.roster() : [];
    const day = ns.farm && typeof ns.farm.day === 'function' ? ns.farm.day() : 1;
    ask = bioart.commissionFor(day, met.slice(0, 8), partsOwned());
    if (ask && record.paid[ask.id]) ask = null;
  }

  function renderWall(body) {
    const head = node('div', 'bioart-row');
    head.append(button('Paint a dish', 'btn', function () {
      view = 'easel';
      dish = bioart.blank();
      ink = 0;
      message = '';
      sound('press');
      render();
    }));
    if (record.pending) {
      const nights = record.pending.nights;
      head.append(node('p', 'bioart-pending', nights < 1 ? 'In the incubator. Sleep on it.' : 'One more night.'));
    }
    body.append(head);

    if (ask) {
      const want = node('p', 'bioart-ask');
      want.append(node('span', '', ask.name + ' wants '));
      const chip = node('span', 'bioart-chip');
      chip.textContent = bioart.programmeById(ask.programme).name;
      chip.style.setProperty('--chip', colourOf(ask.colour));
      want.append(chip);
      want.append(node('span', '', ' ' + ask.coins + ' coins.'));
      body.append(want);
    }

    if (!record.hung.length) {
      body.append(node('p', 'bioart-empty', 'Nothing on the wall yet.'));
      return;
    }
    const list = node('ul', 'bioart-wall');
    for (const row of record.hung.slice().reverse()) {
      const item = node('li', 'bioart-frame');
      const canvas = globalThis.document.createElement('canvas');
      canvas.className = 'bioart-thumb';
      const made = fieldFor(row);
      drawDish(canvas, made.dish, made.field, THUMB);
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', row.name);
      item.append(canvas);
      item.append(node('h3', 'bioart-name', row.name));
      const wanted = bioart.answers(row, ask);
      item.append(node('p', 'bioart-meta' + (wanted ? ' is-wanted' : ''),
        row.gifted ? 'For ' + nameOf(row.gifted) : wanted ? 'What ' + ask.name + ' asked for' : 'Day ' + row.day));
      if (!row.gifted) {
        item.append(button('Give', 'btn btn-quiet', function () {
          giving = giving === row.id ? null : row.id;
          message = '';
          render();
        }));
      }
      if (giving === row.id) item.append(giftList(row));
      list.append(item);
    }
    body.append(list);
  }

  function nameOf(id) {
    const friends = ns.friends;
    return (friends && friends.nameOf && friends.nameOf(id)) || id;
  }

  /* Who is around to be given a picture: the people you have actually met. */
  function giftList(row) {
    const box = node('div', 'bioart-gift');
    const seam = ns.friendship;
    const met = seam && seam.roster ? seam.roster() : [];
    const all = seam && seam.characters ? seam.characters() : [];
    const offer = (met.length ? met : all).slice(0, 6);
    if (!offer.length) {
      box.append(node('p', 'bioart-meta', 'Nobody to give it to yet.'));
      return box;
    }
    for (const person of offer) {
      box.append(button(person.name, 'btn btn-quiet', function () {
        give(row.id, person.id, person.name);
      }));
    }
    return box;
  }

  function give(id, who, name) {
    const step = bioart.giftTo(record, id, who, ask);
    if (!step.ok) return;
    record = step.record;
    save();
    giving = null;
    const seam = ns.friendship;
    if (seam && typeof seam.note === 'function') seam.note(who, step.paid ? 5 : 3, 'the dish you painted for them');
    let paid = step.paid;
    const wallet = ns.wallet;
    if (paid && wallet && typeof wallet.earn === 'function') paid = wallet.earn(step.paid, 'bioart:ask') || step.paid;
    if (step.paid) refreshAsk();
    message = paid ? name + ' had been hoping for that one. ' + paid + ' coins.'
      : name + ' put it straight in their pocket.';
    if (!(ns.audio && ns.audio.cue && ns.audio.cue('unlock'))) sound('success');
    render();
  }

  /* ------------------------------------------------------------- the easel */

  function renderEasel(body) {
    const top = node('div', 'bioart-row');
    top.append(button('The wall', 'btn btn-quiet', function () {
      view = 'wall';
      message = '';
      render();
    }));
    body.append(top);

    const stage = node('div', 'bioart-stage');
    const canvas = globalThis.document.createElement('canvas');
    canvas.className = 'bioart-canvas';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'The dish you are painting');
    drawDish(canvas, dish, null, CELL);
    wirePainting(canvas);
    stage.append(canvas);
    stage.append(tools());
    body.append(stage);

    const foot = node('div', 'bioart-row');
    foot.append(button('Into the incubator', 'btn', incubate));
    foot.append(button('Wipe', 'btn btn-quiet', function () {
      dish = bioart.blank();
      ink = 0;
      message = '';
      sound('press');
      render();
    }));
    body.append(foot);
  }

  function tools() {
    const box = node('div', 'bioart-tools');

    const strains = node('ul', 'bioart-strains');
    dish.inks.forEach(function (strain, index) {
      const id = index + 1;
      const item = node('li', '');
      const chip = button(bioart.programmeById(strain.programme).name, 'bioart-chip' + (ink === id ? ' is-on' : ''), function () {
        ink = id;
        message = bioart.programmeById(strain.programme).line;
        render();
      });
      chip.style.setProperty('--chip', colourOf(strain.colour));
      item.append(chip);
      strains.append(item);
    });
    if (dish.inks.length) box.append(strains);

    if (dish.inks.length < bioart.MAX_INKS) {
      box.append(node('h3', 'bioart-h', 'Add a strain'));
      const picker = node('div', 'bioart-picker');
      for (const programme of programmes()) {
        const row = node('div', 'bioart-pick-row');
        row.append(node('span', 'bioart-pick-name', programme.name));
        for (const colour of colours()) {
          const dot = button('', 'bioart-dot', function () {
            const id = bioart.addInk(dish, colour, programme.id);
            if (!id) return;
            ink = id;
            message = programme.line;
            sound('press');
            render();
          });
          dot.style.setProperty('--chip', colourOf(colour));
          dot.setAttribute('aria-label', programme.name + ', ' + colour);
          row.append(dot);
        }
        picker.append(row);
      }
      box.append(picker);
    }

    box.append(node('h3', 'bioart-h', 'Brush'));
    const brushes = node('div', 'bioart-row');
    for (const size of [0, 1, 2]) {
      brushes.append(button(['Fine', 'Round', 'Broad'][size], 'btn btn-quiet' + (brush === size ? ' is-on' : ''), function () {
        brush = size;
        render();
      }));
    }
    brushes.append(button('Scrape', 'btn btn-quiet' + (ink === 0 ? ' is-on' : ''), function () {
      ink = 0;
      message = 'Scraping it back off.';
      render();
    }));
    box.append(brushes);
    return box;
  }

  function wirePainting(canvas) {
    let down = false;
    const mark = function (event) {
      const box = canvas.getBoundingClientRect();
      const x = Math.floor((event.clientX - box.left) / (box.width / dish.w));
      const y = Math.floor((event.clientY - box.top) / (box.height / dish.h));
      if (x < 0 || y < 0 || x >= dish.w || y >= dish.h) return;
      bioart.paint(dish, x, y, ink, brush);
      drawDish(canvas, dish, null, CELL);
    };
    canvas.addEventListener('pointerdown', function (event) {
      if (!dish.inks.length) {
        message = 'Add a strain first.';
        render();
        return;
      }
      down = true;
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      mark(event);
      sound('press');
      event.preventDefault();
    });
    canvas.addEventListener('pointermove', function (event) {
      if (down) mark(event);
    });
    const up = function () { down = false; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', up);
  }

  function incubate() {
    if (!bioart.painted(dish)) {
      message = 'Paint something first.';
      return render();
    }
    const days = ns.days;
    const farm = ns.farm;
    if (days && farm && typeof farm.spend === 'function') {
      const paid = farm.spend('paint');
      if (!paid.ok) {
        message = 'Too tired. Sleep first.';
        return render();
      }
    }
    const day = farm && typeof farm.day === 'function' ? farm.day() : 1;
    const step = bioart.incubate(record, dish, day);
    if (!step.ok) {
      message = step.reason === 'busy' ? 'One dish in the incubator at a time.' : 'Paint something first.';
      return render();
    }
    record = step.record;
    save();
    dish = bioart.blank();
    ink = 0;
    view = 'wall';
    message = 'In the incubator. Two nights.';
    if (!(ns.audio && ns.audio.cue && ns.audio.cue('success'))) sound('press');
    render();
  }

  /* ------------------------------------------------------------- the night */

  function morning() {
    const step = bioart.night(record);
    record = step.record;
    save();
    if (step.done) {
      fields.delete(step.done.id);
      let paid = step.done.coins;
      const wallet = ns.wallet;
      if (paid && wallet && typeof wallet.earn === 'function') {
        paid = wallet.earn(step.done.coins, 'bioart:' + step.done.id) || step.done.coins;
      }
      toast(step.done.name, 'It developed overnight. ' + (paid ? paid + ' coins.' : 'It is on the wall.'));
      if (!(ns.audio && ns.audio.cue && ns.audio.cue('unlock'))) sound('success');
    }
    if (el.dialog && el.dialog.open) render();
  }

  /* --------------------------------------------------------------- wiring */

  function open() {
    const dialog = el.dialog;
    if (!dialog) return;
    load();
    fields.clear();
    refreshAsk();
    view = 'wall';
    message = '';
    giving = null;
    render();
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function init() {
    const doc = globalThis.document;
    if (!doc) return;
    el.dialog = doc.getElementById('bioart-dialog');
    el.body = doc.getElementById('bioart-body');
    el.title = doc.getElementById('bioart-h');
    if (el.dialog) {
      for (const close of el.dialog.querySelectorAll('[data-close]')) {
        close.addEventListener('click', function () { el.dialog.close(); });
      }
      el.dialog.addEventListener('click', function (event) {
        if (event.target === el.dialog) el.dialog.close();
      });
    }
    load();
    actions.register('bioart-open', open);
    doc.addEventListener('splice:day', morning);
    doc.addEventListener('splice:profile', function () {
      load();
      fields.clear();
      if (el.dialog && el.dialog.open) render();
    });
  }

  if (globalThis.document) {
    if (globalThis.document.readyState === 'loading') {
      globalThis.document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  ns.bioartUi = { open: open, drawDish: drawDish, record: function () { return record; } };
})();
