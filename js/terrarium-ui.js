/*
 * Splice: the terrarium on screen. All the DOM and storage; the rules are pure and
 * tested in js/terrarium.js.
 *
 * Opened by the terrarium prop (#terrarium-open) or Splice.terrariumView.open(). The
 * glass keeps living while you watch it: one terrarium hour a beat. Nothing happens
 * while the lid is shut, so being away costs nothing, same as the culture tanks.
 *
 * One event goes out on document:
 *
 *   'splice:terrarium'  { state, day, crowd, glow, signals, residents }  after each hour
 *
 * The cells, the glow and the mist are drawn by code, which docs/rules.md rule 3 allows:
 * they are abstract. The glass itself is CSS and the room's own art.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const model = ns && ns.terrarium;
  const creature = ns && ns.creature;
  if (!model || !creature) return;

  const BEAT = 1200; /* milliseconds an hour takes while you are watching */
  const CELLS = 90; /* most cells drawn for a strain that fills the glass */

  const COLOURS = {
    GFP: '#63c74d', sfGFP: '#63c74d', RFP: '#e43b44', BFP: '#0099db',
    blue: '#0099db', red: '#e43b44', green: '#63c74d',
  };
  const DARK = '#c0cbdc';
  const WATER = '#193c3e';
  const MIST = '#2ce8f5';

  let glass = model.sanitise(null);
  let last = null; /* the readings from the hour just lived */
  let watching = false;
  let timer = 0;
  let frame = 0;
  const bottledKinds = new Set();
  let raf = 0;
  const el = {};

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }

  function load() {
    const s = store();
    if (!s) { glass = model.sanitise(null); return; }
    try {
      glass = model.sanitise(JSON.parse(s.getItem(model.STORAGE_KEY) || 'null'));
    } catch (e) {
      glass = model.sanitise(null);
    }
  }

  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(model.STORAGE_KEY, JSON.stringify(glass)); } catch (e) { /* full: lasts until reload */ }
  }

  /* The strains you have to hand: cassettes you saved at the bench. */
  function cassettes() {
    const s = store();
    if (!s) return [];
    try {
      const data = JSON.parse(s.getItem('splice.cassettes.v1') || 'null');
      const list = data && Array.isArray(data.cassettes) ? data.cassettes : [];
      return list.filter(function (c) { return c && Array.isArray(c.ids) && c.ids.length; });
    } catch (e) {
      return [];
    }
  }

  /* ---------------------------------------------------------------- looks */

  /* The model says what a strain is made of; this only looks it up. */
  function colourOf(read) {
    const name = read && (read.stain || read.colour);
    if (name && COLOURS[name]) return COLOURS[name];
    /* A strain that makes no light but leaks a signal shows as the mist it makes. */
    if (read && read.leaks && Object.keys(read.leaks).length) return MIST;
    return DARK;
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /* A steady wobble per cell, so the glass is never still and never random. */
  function wobble(seed, t, span) {
    return Math.sin(t * (0.4 + (seed % 7) * 0.09) + seed) * span;
  }

  /*
   * Where a strain lives in the glass. Strains that hear a signal somebody else leaks
   * drift towards the strain that leaks it, so a conversation shows up as the two
   * bands leaning into each other. That is read off the circuits, not placed by hand.
   */
  function bands(readings) {
    const n = Math.max(1, readings.length);
    return readings.map(function (r, i) {
      const home = (i + 0.5) / n;
      let pull = 0, heard = 0;
      const mine = model.profile(r.ids);
      readings.forEach(function (other, j) {
        if (j === i) return;
        for (const signal of Object.keys(other.leaks || {})) {
          if (mine.listens.indexOf(signal) >= 0 && (other.leaks[signal] || 0) > 0) {
            pull += (j + 0.5) / n;
            heard += 1;
          }
        }
      });
      const at = heard ? home + 0.45 * (pull / heard - home) : home;
      return { at: at, width: 0.9 / n, heard: heard > 0 };
    });
  }

  /* ----------------------------------------------------------- the drawing */

  function draw() {
    const canvas = el.canvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    const read = model.describe(glass, last);
    const t = frame / 30;
    const night = read.night;

    /* Water, dim at night, duller as the sugar goes. */
    const fed = Math.min(1, read.sugar / model.C.ks / 2);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, night ? '#10212b' : '#1e4a4a');
    g.addColorStop(1, night ? '#0b1420' : WATER);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    /* Sunlight through the glass, leaning with the hour. */
    if (!night) {
      const lean = ((glass.hour % model.HOURS) - 12) / 12;
      ctx.fillStyle = 'rgba(254,231,97,0.07)';
      for (let i = 0; i < 3; i++) {
        const x = w * (0.2 + i * 0.3) + lean * 40;
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 26, 0); ctx.lineTo(x + 26 + lean * 50, h); ctx.lineTo(x + lean * 50, h);
        ctx.fill();
      }
    }

    /* The signal in the water, as a mist that thickens with it. */
    let signal = 0;
    for (const name of Object.keys(read.signals)) signal += read.signals[name] || 0;
    if (signal > 0.01) {
      ctx.fillStyle = rgba(MIST, Math.min(0.16, signal * 0.12));
      ctx.fillRect(0, 0, w, h);
    }

    /* The floor: agar, with sugar grains settled on it. */
    ctx.fillStyle = night ? '#241c2b' : '#3a2f33';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = rgba('#fee761', 0.1 + 0.4 * fed);
    for (let i = 0; i < 40; i++) {
      const x = ((i * 97) % w);
      ctx.fillRect(x, h - 20 + ((i * 13) % 14), 2, 2);
    }

    /* The cells. Each strain is a colony cloud in its own band of the glass. */
    const list = last && last.length ? last : glass.residents.map(function (r) { return model.reading(r, glass); });
    const lanes = bands(list);
    list.forEach(function (r, i) {
      const colour = colourOf(r);
      const lit = r.glow > 100;
      const bright = Math.min(1, r.glow / 900);
      const share = Math.min(1, r.pop / model.C.cap);
      const count = Math.round(16 + 220 * share);
      const lane = lanes[i];
      const cx = lane.at * w;
      const cy = h * 0.52;
      const spread = lane.width * w * (0.5 + 0.9 * share);
      const tall = (h - 70) * (0.4 + 0.6 * share);

      if (lit) {
        const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, spread * 1.6);
        halo.addColorStop(0, rgba(colour, (night ? 0.5 : 0.26) * bright));
        halo.addColorStop(1, rgba(colour, 0));
        ctx.fillStyle = halo;
        ctx.fillRect(cx - spread * 1.8, 0, spread * 3.6, h);
      }

      for (let c = 0; c < count; c++) {
        const seed = c * 7 + i * 131;
        /* A steady scatter around the colony's middle, breathing with the hour. */
        const a = (seed % 360) * (Math.PI / 180) + t * 0.05;
        const far = ((seed * 31) % 100) / 100;
        const x = cx + Math.cos(a) * spread * far + wobble(seed, t, 3);
        const y = cy + Math.sin(a) * tall * 0.5 * far + wobble(seed + 3, t * 0.7, 3);
        const size = r.burden > 25 ? 4 : 3;
        ctx.fillStyle = lit ? rgba(colour, 0.6 + 0.4 * bright) : rgba(colour, night ? 0.4 : 0.72);
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
        if (lit && night && c % 4 === 0) {
          ctx.fillStyle = rgba('#ffffff', 0.3 * bright);
          ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        }
      }
    });

    /* Bubbles, so the glass is alive even when nothing has settled yet. */
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 9; i++) {
      const x = ((i * 61) % w) + wobble(i, t, 3);
      const y = h - ((t * 14 + i * 40) % h);
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
  }

  function tickFrame() {
    frame += 1;
    draw();
    raf = globalThis.requestAnimationFrame ? globalThis.requestAnimationFrame(tickFrame) : 0;
  }

  /* ------------------------------------------------------------- the panel */

  /* The glass keeps its own time: which day it is in there, and roughly when. */
  function clockLine(read) {
    const hour = read.hour % model.HOURS;
    const when = hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
    return 'Day ' + read.day + ' · ' + when;
  }

  function button(text, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn ' + (cls || 'btn-quiet');
    b.textContent = text;
    return b;
  }

  function render() {
    const body = el.body;
    if (!body) return;
    const read = model.describe(glass, last);
    body.textContent = '';

    const stage = document.createElement('div');
    stage.className = 'terra-stage' + (read.night ? ' is-night' : '');
    const canvas = document.createElement('canvas');
    canvas.width = 520;
    canvas.height = 300;
    canvas.className = 'terra-glass';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', read.headline);
    stage.appendChild(canvas);
    el.canvas = canvas;

    const line = document.createElement('p');
    line.className = 'terra-line';
    line.textContent = read.headline;
    const clock = document.createElement('span');
    clock.className = 'terra-clock';
    clock.textContent = clockLine(read);
    line.appendChild(clock);
    stage.appendChild(line);
    body.appendChild(stage);

    /* What is in the glass. */
    const who = document.createElement('ul');
    who.className = 'terra-who';
    if (!read.residents.length) {
      const li = document.createElement('li');
      li.className = 'terra-empty';
      li.textContent = 'Add a strain to start it off.';
      who.appendChild(li);
    }
    read.residents.forEach(function (r, i) {
      const li = document.createElement('li');
      const dot = document.createElement('span');
      dot.className = 'terra-dot';
      dot.style.background = colourOf(r);
      dot.style.color = colourOf(r);
      const name = document.createElement('strong');
      name.textContent = r.name;
      const how = document.createElement('span');
      how.className = 'terra-how';
      how.textContent = r.how;
      const bar = document.createElement('span');
      bar.className = 'terra-bar';
      const fill = document.createElement('span');
      fill.style.width = Math.round(100 * Math.min(1, r.pop / model.C.cap)) + '%';
      fill.style.background = dot.style.background;
      bar.appendChild(fill);
      const out = button(r.ready ? 'Bottle it' : 'Take out', r.ready ? 'btn-primary' : 'btn-quiet');
      out.className += ' terra-out';
      out.addEventListener('click', function () {
        if (r.ready) bottleOne(i);
        else {
          glass = model.remove(glass, i);
          last = null;
          save();
          render();
        }
      });
      li.append(dot, name, how, bar, out);
      who.appendChild(li);
    });
    body.appendChild(who);

    if (read.best.days || read.best.together > 1) {
      const best = document.createElement('p');
      best.className = 'terra-best';
      best.textContent = 'Best: ' + read.best.together + ' strains, day ' + read.best.days + '.';
      body.appendChild(best);
    }

    /* The controls. */
    const bar = document.createElement('div');
    bar.className = 'terra-controls';

    const picker = document.createElement('select');
    picker.className = 'terra-pick';
    picker.setAttribute('aria-label', 'A strain to add');
    const saved = cassettes();
    if (!saved.length) {
      const opt = document.createElement('option');
      opt.textContent = 'No cassettes saved yet';
      opt.value = '';
      picker.appendChild(opt);
      picker.disabled = true;
    } else {
      saved.forEach(function (c, i) {
        const opt = document.createElement('option');
        opt.value = String(i);
        opt.textContent = c.name || 'Cassette ' + (i + 1);
        picker.appendChild(opt);
      });
    }

    const add = button('Add', 'btn-primary');
    add.disabled = picker.disabled || glass.residents.length >= model.LIMIT;
    add.addEventListener('click', function () {
      const pick = saved[Number(picker.value)];
      if (!pick) return;
      const step = model.introduce(glass, { name: pick.name || 'A strain', ids: pick.ids });
      glass = step.glass;
      last = null;
      save();
      render();
      if (ns.audio && ns.audio.play) ns.audio.play('place');
    });

    const feed = button('Feed');
    feed.addEventListener('click', function () {
      glass = model.feed(glass);
      save();
      render();
      if (ns.audio && ns.audio.play) ns.audio.play('place');
    });

    const watch = button(watching ? 'Pause' : 'Watch', watching ? 'btn-quiet' : 'btn-primary');
    watch.addEventListener('click', function () {
      watching = !watching;
      if (watching) start(); else stop();
      render();
    });

    const skip = button('Skip a day');
    skip.addEventListener('click', function () {
      hours(model.HOURS);
      render();
    });

    bar.append(picker, add, feed, watch, skip);
    body.appendChild(bar);

    /* Anything a resident listens for can be poured in, and the lamp left on. */
    const listens = new Set();
    for (const r of glass.residents) {
      for (const name of model.profile(r.ids).listens) listens.add(name);
    }
    if (listens.size || glass.residents.length) {
      const dials = document.createElement('div');
      dials.className = 'terra-dials';
      for (const name of listens) {
        const inducer = ns.parts && ns.parts.INDUCERS[name];
        if (!inducer || inducer.kind === 'activator' && inducer.needs === 'LuxR') continue;
        const label = document.createElement('label');
        label.className = 'terra-dial';
        const text = document.createElement('span');
        text.textContent = inducer.plain;
        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = String(inducer.max || 1);
        slider.step = String(inducer.step || 0.05);
        slider.value = String(glass.chemicals[name] || 0);
        slider.addEventListener('input', function () {
          glass = model.pour(glass, name, Number(slider.value));
          save();
        });
        label.append(text, slider);
        dials.appendChild(label);
      }
      const warmth = document.createElement('label');
      warmth.className = 'terra-dial';
      const degrees = document.createElement('span');
      const sky = model.weather(glass);
      degrees.textContent = Math.round(sky.temperature) + '°';
      const dial = document.createElement('input');
      dial.type = 'range';
      dial.min = '18';
      dial.max = '42';
      dial.step = '1';
      dial.value = String(glass.environment.temperature);
      dial.setAttribute('aria-label', 'Warmth');
      dial.addEventListener('input', function () {
        glass = model.setWeather(glass, 'temperature', Number(dial.value));
        last = null;
        degrees.textContent = Math.round(model.weather(glass).temperature) + '°';
        save();
      });
      warmth.append(degrees, dial);
      dials.appendChild(warmth);

      const lamp = button(glass.environment.light ? 'Lamp off' : 'Lamp on');
      lamp.addEventListener('click', function () {
        glass = model.setWeather(glass, 'light', glass.environment.light ? 0 : 1);
        last = null;
        save();
        render();
      });
      dials.appendChild(lamp);
      body.appendChild(dials);
    }

    draw();
  }

  /* ------------------------------------------------------------ the clock */

  function hours(n) {
    const out = model.run(glass, n);
    glass = out.glass;
    last = out.readings;
    save();
    const read = model.describe(glass, last);
    const line = el.body && el.body.querySelector('.terra-line');
    if (line && line.firstChild) {
      line.firstChild.textContent = read.headline;
      const clock = line.querySelector('.terra-clock');
      if (clock) clock.textContent = clockLine(read);
    }
    tell(read);
    return read;
  }

  /* The glass's records, as they stood when this screen last looked. */
  let marked = null;

  function tell(read) {
    const best = read.best || {};
    if (marked && (best.together > marked.together || best.crowd > marked.crowd + 0.05)) {
      if (ns.audio && ns.audio.cue) ns.audio.cue('discover');
    }
    marked = { together: best.together || 0, crowd: best.crowd || 0 };
    document.dispatchEvent(new CustomEvent('splice:terrarium', {
      detail: {
        state: read.state, day: read.day, crowd: read.crowd, glow: read.glow,
        signals: read.signals, residents: read.residents,
      },
    }));
    const app = ns.app;
    if (app && typeof app.note === 'function') {
      const holding = read.residents.filter(function (r) { return r.pop > 0.15; });
      if (holding.length >= 2) app.note('terrarium-together', holding.length);
      const chorus = read.residents.some(function (r) { return r.glow > 300; });
      if (chorus && Object.keys(read.signals).length) app.note('terrarium-chorus', 1);
    }
  }

  /*
   * Bottle a strain that has held its own for a day. It counts towards its kind the
   * same way a harvested culture does (js/evolution.js), and pays coins the first
   * time that kind comes out of the glass, never again (docs/economy.md).
   */
  function bottleOne(index) {
    const out = model.bottle(glass, index);
    if (!out.ok) return;
    glass = out.glass;
    last = null;
    save();

    let grew = null;
    const evolution = ns.evolution;
    if (evolution) {
      let grown = evolution.sanitise(readKey(evolution.STORAGE_KEY));
      for (let i = 0; i < out.uses; i++) {
        grew = evolution.record(grown, out.kind);
        grown = grew.record;
      }
      writeKey(evolution.STORAGE_KEY, grown);
    }

    let paid = 0;
    if (out.coins && ns.wallet && typeof ns.wallet.earn === 'function') {
      paid = ns.wallet.earn(out.coins, 'terrarium:' + out.kind) || out.coins;
    }

    const app = ns.app;
    if (app && typeof app.note === 'function') {
      bottledKinds.add(out.kind);
      app.note('terrarium-bottled', bottledKinds.size);
    }
    if (ns.lab && ns.lab.toast) {
      ns.lab.toast('Bottled', out.name + (paid ? ', and ' + paid + ' coins.' : '.'));
    }
    /* A first of its kind is a discovery; a repeat is just a good morning's work. */
    if (!(ns.audio && ns.audio.cue && ns.audio.cue(out.isNew ? 'discover' : 'success'))) {
      if (ns.audio && ns.audio.play) ns.audio.play('place');
    }
    document.dispatchEvent(new CustomEvent('splice:terrarium-bottle', {
      detail: { kind: out.kind, name: out.name, isNew: out.isNew, coins: paid, uses: out.uses },
    }));
    render();
  }

  function readKey(key) {
    const s = store();
    if (!s) return null;
    try { return JSON.parse(s.getItem(key) || 'null'); } catch (e) { return null; }
  }

  function writeKey(key, value) {
    const s = store();
    if (!s) return;
    try { s.setItem(key, JSON.stringify(value)); } catch (e) { /* full: lasts until reload */ }
  }

  function start() {
    stop();
    timer = globalThis.setInterval(function () {
      hours(1);
      renderQuiet();
    }, BEAT);
    if (!raf) tickFrame();
  }

  function stop() {
    if (timer) globalThis.clearInterval(timer);
    timer = 0;
  }

  /* Redraw the readings without rebuilding the controls under the player's hand. */
  function renderQuiet() {
    const read = model.describe(glass, last);
    const line = el.body && el.body.querySelector('.terra-line');
    if (line) {
      line.firstChild.textContent = read.headline;
      const clock = line.querySelector('.terra-clock');
      if (clock) clock.textContent = clockLine(read);
    }
    const rows = el.body ? el.body.querySelectorAll('.terra-who li') : [];
    read.residents.forEach(function (r, i) {
      const row = rows[i];
      if (!row) return;
      const how = row.querySelector('.terra-how');
      if (how) how.textContent = r.how;
      const fill = row.querySelector('.terra-bar span');
      if (fill) fill.style.width = Math.round(100 * Math.min(1, r.pop / model.C.cap)) + '%';
    });
    if (rows.length !== read.residents.length) render();
  }

  /* -------------------------------------------------------------- opening */

  function open() {
    load();
    last = null;
    const dialog = el.dialog;
    if (!dialog) return;
    render();
    if (!dialog.open && dialog.showModal) dialog.showModal();
    if (!raf) tickFrame();
  }

  function close() {
    watching = false;
    stop();
    if (raf && globalThis.cancelAnimationFrame) globalThis.cancelAnimationFrame(raf);
    raf = 0;
  }

  function mount() {
    el.dialog = document.getElementById('terrarium-dialog');
    el.body = document.getElementById('terrarium-body');
    if (!el.dialog) return;
    el.dialog.addEventListener('close', close);
    el.dialog.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { el.dialog.close(); });
    });
    const actions = ns.actions;
    if (actions) actions.register('terrarium-open', open);
    load();
  }

  /*
   * The glass lives through the in-game night. Sleeping in the lab (js/farm-ui.js)
   * moves the cultures on a night; the terrarium gets the same night, whether or not
   * anybody is watching. It is the only time it moves with the lid shut.
   */
  document.addEventListener('splice:day', function () {
    const open = el.dialog && el.dialog.open;
    if (!open) load();
    if (!glass.residents.length) return;
    const was = model.describe(glass, null);
    const read = hours(model.HOURS);
    if (open) render();
    if (ns.lab && ns.lab.toast && read.state !== was.state) {
      ns.lab.toast('The terrarium', read.headline);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  ns.terrariumView = {
    open: open,
    /* Who lives in the glass, for the outbreak to work out what the phage can eat. */
    residents: function () {
      load();
      return glass.residents.map(function (r, i) {
        return { index: i, name: r.name, ids: r.ids.slice(), pop: r.pop };
      });
    },
    /* A night of the outbreak in the glass (js/phage.js). Returns the strains lost. */
    blight: function (losses) {
      load();
      const step = model.blight(glass, losses);
      glass = step.glass;
      save();
      if (el.dialog && el.dialog.open) render();
      return step;
    },
    state: function () { return model.describe(glass, last); },
    hours: hours,
  };
})();
