/*
 * Splice: the microscope slide. Everything that draws the minigame or touches storage
 * lives here; the rules are pure in js/microscope.js and tested on their own.
 *
 * After a run that makes something, the cell panel offers Microscope. It stains the
 * cell, zooms in on one corner of the slide at a time, and asks for one protein per
 * round: tap every speck of it and leave the rest alone. Clutter is ribosomes and
 * loose mRNA, which a careless tap catches.
 *
 * It follows the game through the hook seam on Splice.app, keeps its own record under
 * its own key, and tells the achievements what it saw through app.note.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const model = ns && ns.microscope;
  const audio = ns && ns.audio;
  if (!app || !model || !globalThis.document) return;

  const STORAGE_KEY = 'splice.microscope.v1';
  /* The slide is drawn at this many art pixels, then scaled up by CSS. */
  const ART = { w: 180, h: 180 };
  /* How much of the grid one field of view shows: half of it each way, so four fields. */
  const WINDOW = 0.5;

  /* ------------------------------------------------------------- the record */

  let record = { tagged: 0, slides: 0, best: 0 };

  function loadRecord() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === 'object') {
        record = {
          tagged: Number(data.tagged) || 0,
          slides: Number(data.slides) || 0,
          best: Number(data.best) || 0,
        };
      }
    } catch (e) {
      /* An unreadable record is simply a fresh one. */
    }
  }

  function saveRecord() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Storage can be full or switched off. The slide still plays. */
    }
  }

  function note(id, value) {
    if (typeof app.note === 'function') app.note(id, value);
  }

  /* ------------------------------------------------------------- the colours */

  const FALLBACK = {
    ink: '#181425', panel: '#262b44', slate: '#3a4466', steel: '#5a6988',
    mist: '#8b9bb4', paper: '#c0cbdc', white: '#ffffff', gold: '#feae34',
    orchid: '#b55088', magenta: '#ff0044', abyss: '#193c3e',
    'reporter-green': '#63c74d', 'reporter-red': '#f6757a',
    'reporter-yellow': '#fee761', 'reporter-cyan': '#2ce8f5',
  };

  function palette() {
    const out = Object.assign({}, FALLBACK);
    if (!globalThis.getComputedStyle) return out;
    const style = globalThis.getComputedStyle(document.documentElement);
    for (const key of Object.keys(FALLBACK)) {
      const v = style.getPropertyValue('--' + key).trim();
      if (/^#[0-9a-f]{6}$/i.test(v)) out[key] = v.toLowerCase();
    }
    return out;
  }

  /* A speck's colour: a reporter's own glow, or the colour of the stain on it. */
  function colourOf(pal, token) {
    if (token === 'green') return pal['reporter-green'];
    if (token === 'red') return pal['reporter-red'];
    if (token === 'yellow') return pal['reporter-yellow'];
    if (token === 'cyan') return pal['reporter-cyan'];
    if (token === 'violet') return pal.orchid;
    if (token === 'magenta') return pal.magenta;
    if (token === 'silver') return pal.paper;
    return pal.steel;
  }

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mix(a, b, t) {
    const p = rgb(a);
    const q = rgb(b);
    const k = Math.max(0, Math.min(1, t));
    return '#' + p
      .map(function (v, i) { return Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0'); })
      .join('');
  }

  function calm() {
    return document.documentElement.classList.contains('calm');
  }

  /* ---------------------------------------------------------------- the dom */

  let host = null; /* the dialogue */
  let canvas = null;
  let ctx = null;
  let headline = null;
  let keyList = null;
  let fieldLabel = null;
  let tally = null;
  let openButton = null;

  /* ---------------------------------------------------------------- the slide */

  let slide = null;
  let frame = null;
  /* The last run on the bench, kept from the 'run' hook: what the slide is made from. */
  let last = null;

  /*
   * A slide in play:
   *   view     the field from the model
   *   round    which round, an index into view.rounds
   *   quadrant which quarter of the grid is on screen, 0 to 3
   *   tags     spot id -> true, the specks already tagged
   *   misses   spot id -> frames left to flash, for the ones tapped in error
   *   wrong    how many wrong taps on the slide so far
   *   done     true once the last round is finished
   */
  function begin(run, construct, chemicals) {
    const view = model.field(run, { construct: construct, chemicals: chemicals });
    slide = {
      view: view,
      round: 0,
      quadrant: 0,
      tags: Object.create(null),
      misses: Object.create(null),
      wrong: 0,
      found: 0,
      total: view.rounds.reduce(function (sum, protein) {
        return sum + model.target(view, protein).length;
      }, 0),
      done: view.rounds.length === 0,
      shake: 0,
    };
    renderAll();
  }

  function currentProtein() {
    return slide && !slide.done ? slide.view.rounds[slide.round] : null;
  }

  function naming() {
    return (app.naming && app.naming()) === 'lab' ? 'lab' : 'plain';
  }

  function roundProgress() {
    const protein = currentProtein();
    if (!protein) return { found: 0, total: 0 };
    const spots = model.target(slide.view, protein);
    const found = spots.filter(function (s) { return slide.tags[s.id]; }).length;
    return { found: found, total: spots.length };
  }

  /* ------------------------------------------------------------- the drawing */

  /* Where the field of view starts, in unit coordinates. */
  function windowOrigin() {
    const q = slide.quadrant;
    return { x: (q % 2) * WINDOW, y: Math.floor(q / 2) * WINDOW };
  }

  /* A spot's place on the canvas, or null when it is outside the field of view. */
  function placeOf(spot) {
    const o = windowOrigin();
    const fx = (spot.x - o.x) / WINDOW;
    const fy = (spot.y - o.y) / WINDOW;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
    return { x: fx * ART.w, y: fy * ART.h };
  }

  /* A round speck: a bright core, a dimmer skirt, and a soft halo. Squares only. */
  function speck(pal, spot, place, colour, lit) {
    /* Clutter is small and dim; a stained protein is bigger and lit from within. */
    const r = spot.clutter ? 2 : Math.round(3 + spot.size * 2);
    const core = mix(colour, pal.white, lit ? 0.6 : 0.3);
    const skirt = colour;
    const cx = Math.round(place.x);
    const cy = Math.round(place.y);

    if (!spot.clutter && !calm()) {
      /* Two steps of halo, so the speck looks like it is glowing into the fluid. */
      ctx.fillStyle = mix(colour, pal.ink, 0.86);
      disc(cx, cy, r + 3);
      ctx.fillStyle = mix(colour, pal.ink, 0.66);
      disc(cx, cy, r + 1);
    }
    ctx.fillStyle = skirt;
    if (spot.shape === 'rod') rod(cx, cy, r, spot.spin);
    else disc(cx, cy, r);
    ctx.fillStyle = core;
    if (spot.shape === 'rod') rod(cx, cy, r - 2, spot.spin);
    else disc(cx, cy, Math.max(1, r - 2));
  }

  /* A filled circle of art pixels, drawn row by row so the edge stays blocky. */
  function disc(cx, cy, r) {
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
      if (w <= 0 && r > 1) continue;
      ctx.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
    }
  }

  /* A short rod, lying one of two ways so the slide does not look stamped out. */
  function rod(cx, cy, r, spin) {
    const long = Math.max(2, r + 1);
    const thick = Math.max(1, Math.round(r / 2));
    if (spin < 0.5) ctx.fillRect(cx - long, cy - thick, long * 2 + 1, thick * 2 + 1);
    else ctx.fillRect(cx - thick, cy - long, thick * 2 + 1, long * 2 + 1);
  }

  /* The ring drawn round a speck that has been tagged. */
  function ring(pal, place, colour) {
    const r = 7;
    const cx = Math.round(place.x);
    const cy = Math.round(place.y);
    ctx.fillStyle = colour;
    for (let i = -r; i <= r; i += 1) {
      const edge = Math.abs(i) === r;
      const w = Math.floor(Math.sqrt(Math.max(0, r * r - i * i)));
      if (edge) {
        ctx.fillRect(cx - w, cy + i, w * 2 + 1, 1);
      } else {
        ctx.fillRect(cx - w, cy + i, 1, 1);
        ctx.fillRect(cx + w, cy + i, 1, 1);
      }
    }
  }

  function draw(now) {
    if (!slide || !ctx) return;
    const pal = palette();

    /* The field: dark fluid, with a faint drift of granules so it is never flat. */
    ctx.fillStyle = mix(pal.ink, pal.abyss, 0.5);
    ctx.fillRect(0, 0, ART.w, ART.h);
    const grain = mix(pal.ink, pal.slate, 0.5);
    ctx.fillStyle = grain;
    const drift = calm() ? 0 : Math.floor(now / 120);
    for (let i = 0; i < 70; i++) {
      const x = (i * 53 + drift) % ART.w;
      const y = (i * 97 + Math.floor(drift / 3)) % ART.h;
      ctx.fillRect(x, y, 1, 1);
    }

    /* The cell wall, a soft arc across the corner, so the zoom reads as inside. */
    ctx.fillStyle = mix(pal.panel, pal.ink, 0.3);
    for (let x = 0; x < ART.w; x++) {
      const y = Math.round(6 + 4 * Math.sin((x / ART.w) * Math.PI * 1.2 + slide.quadrant));
      ctx.fillRect(x, y, 1, 2);
    }

    const protein = currentProtein();
    for (const spot of slide.view.spots) {
      const place = placeOf(spot);
      if (!place) continue;
      const colour = spot.clutter ? pal.steel : colourOf(pal, spot.colour);
      const tagged = !!slide.tags[spot.id];
      speck(pal, spot, place, colour, tagged);
      if (tagged) ring(pal, place, mix(colour, pal.white, 0.6));
      if (slide.misses[spot.id]) {
        ring(pal, place, pal.magenta);
        slide.misses[spot.id] -= 1;
        if (slide.misses[spot.id] <= 0) delete slide.misses[spot.id];
      }
    }

    /* The eyepiece: corners darkened, so the slide sits in a lens rather than a box. */
    ctx.fillStyle = pal.ink;
    for (let i = 0; i < 14; i++) {
      const w = 14 - i;
      ctx.fillRect(0, i, w, 1);
      ctx.fillRect(ART.w - w, i, w, 1);
      ctx.fillRect(0, ART.h - 1 - i, w, 1);
      ctx.fillRect(ART.w - w, ART.h - 1 - i, w, 1);
    }

    if (protein) frame = globalThis.requestAnimationFrame(draw);
    else frame = null;
  }

  function startDrawing() {
    if (frame === null) frame = globalThis.requestAnimationFrame(draw);
  }

  /* ------------------------------------------------------------ the chrome */

  function renderAll() {
    if (!host || !slide) return;
    const protein = currentProtein();
    const said = protein ? model.describe(slide.view, protein, naming()) : null;

    if (said) {
      const progress = roundProgress();
      headline.textContent = 'Find: ' + said.name;
      tally.textContent = progress.found + ' of ' + progress.total + ' tagged' +
        (slide.wrong ? ', ' + slide.wrong + ' in error' : '');
    } else {
      const result = model.score({ found: slide.found, total: slide.total, wrong: slide.wrong });
      headline.textContent = result.stars === 3
        ? 'A clean slide.'
        : result.stars === 2 ? 'Well read.' : result.stars === 1 ? 'Passable.' : 'Have another look.';
      tally.textContent = slide.found + ' of ' + slide.total + ' tagged' +
        (slide.wrong ? ', ' + slide.wrong + ' in error' : '') +
        '. ' + '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars);
    }

    fieldLabel.textContent = 'Field ' + (slide.quadrant + 1) + ' of 4';

    /* The stain key: every protein on this slide, and how to tell it apart. */
    keyList.textContent = '';
    for (const species of slide.view.species) {
      const li = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'micro-swatch micro-' + species.colour +
        (species.shape === 'rod' ? ' is-rod' : '');
      swatch.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      const line = model.describe(slide.view, species.protein, naming());
      text.textContent = line.text;
      if (protein === species.protein) li.classList.add('is-target');
      li.append(swatch, text);
      keyList.append(li);
    }

    startDrawing();
  }

  /* -------------------------------------------------------------- playing */

  function tapAt(px, py) {
    if (!slide || slide.done) return;
    const protein = currentProtein();
    let hit = null;
    let best = Infinity;
    for (const spot of slide.view.spots) {
      const place = placeOf(spot);
      if (!place) continue;
      const d = Math.hypot(place.x - px, place.y - py);
      if (d < 9 && d < best) {
        best = d;
        hit = spot;
      }
    }
    if (!hit || slide.tags[hit.id]) return;

    const what = model.tap(hit, protein);
    if (what === 'correct') {
      slide.tags[hit.id] = true;
      slide.found += 1;
      record.tagged += 1;
      saveRecord();
      note('proteins-tagged', record.tagged);
      if (audio) audio.play('click');
      const progress = roundProgress();
      if (progress.found >= progress.total) nextRound();
    } else {
      slide.wrong += 1;
      slide.misses[hit.id] = 24;
      if (audio) audio.play('error');
      fx('shake');
    }
    renderAll();
  }

  function nextRound() {
    if (slide.round + 1 < slide.view.rounds.length) {
      slide.round += 1;
      /* A fresh round starts back at the first field, so nothing is missed by accident. */
      slide.quadrant = 0;
      if (audio) audio.play('success');
      return;
    }
    slide.done = true;
    finish();
  }

  function finish() {
    const result = model.score({ found: slide.found, total: slide.total, wrong: slide.wrong });
    record.slides += 1;
    if (result.stars > record.best) record.best = result.stars;
    saveRecord();
    note('proteins-tagged', record.tagged);
    if (result.stars === 3) note('microscope-sweep');
    if (audio && !audio.cue('star')) audio.play('success');
    fx('burst');
  }

  function fx(kind) {
    try {
      document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: kind } }));
    } catch (e) {
      /* Effects are decoration: a page without CustomEvent simply goes without. */
    }
  }

  function turn(by) {
    if (!slide) return;
    slide.quadrant = (slide.quadrant + by + 4) % 4;
    renderAll();
  }

  /* ----------------------------------------------------------- open and shut */

  function openSlide() {
    if (!last || !model.readable(last.result)) return;
    begin(last.result, last.construct, last.chemicals);
    if (typeof host.showModal === 'function') host.showModal();
    else host.setAttribute('open', 'open');
    if (audio) audio.play('open');
  }

  function closeSlide() {
    if (frame !== null) {
      globalThis.cancelAnimationFrame(frame);
      frame = null;
    }
    slide = null;
    if (typeof host.close === 'function') host.close();
    else host.removeAttribute('open');
  }

  /* -------------------------------------------------------------- the build */

  function build() {
    host = document.getElementById('microscope');
    openButton = document.getElementById('microscope-open');
    if (!host || !openButton) return false;
    canvas = document.getElementById('microscope-slide');
    headline = document.getElementById('microscope-headline');
    tally = document.getElementById('microscope-tally');
    keyList = document.getElementById('microscope-key');
    fieldLabel = document.getElementById('microscope-field');
    if (!canvas || !headline) return false;

    canvas.width = ART.w;
    canvas.height = ART.h;
    ctx = canvas.getContext('2d');
    if (ctx) ctx.imageSmoothingEnabled = false;

    canvas.addEventListener('click', function (event) {
      const box = canvas.getBoundingClientRect();
      tapAt(
        ((event.clientX - box.left) / box.width) * ART.w,
        ((event.clientY - box.top) / box.height) * ART.h
      );
    });

    openButton.addEventListener('click', openSlide);
    const prev = document.getElementById('microscope-prev');
    const next = document.getElementById('microscope-next');
    const shut = document.getElementById('microscope-close');
    if (prev) prev.addEventListener('click', function () { turn(-1); });
    if (next) next.addEventListener('click', function () { turn(1); });
    if (shut) shut.addEventListener('click', closeSlide);
    host.addEventListener('cancel', function () { closeSlide(); });
    host.addEventListener('keydown', function (event) {
      if (event.key === '[') turn(-1);
      if (event.key === ']') turn(1);
    });
    return true;
  }

  /* Offer the microscope only when the last run put something there to see. */
  function refreshOffer() {
    if (!openButton) return;
    const can = !!(last && model.readable(last.result));
    openButton.disabled = !can;
    openButton.title = can
      ? 'Stain the cell and tag the proteins'
      : 'Run a circuit that makes something first';
  }

  loadRecord();
  if (!build()) return;
  refreshOffer();
  /* The walkable lab's microscope prop: the slide when there is one, else one line why not. */
  if (ns.actions) ns.actions.register('scope-open', function () {
    if (last && model.readable(last.result)) { openSlide(); return; }
    if (ns.lab && ns.lab.toast) ns.lab.toast('The microscope', 'Nothing on the slide. Run a circuit that makes something first.');
  });
  app.on('run', function (payload) {
    last = payload && payload.result
      ? { result: payload.result, construct: payload.construct, chemicals: payload.chemicals }
      : null;
    refreshOffer();
    return null;
  });
  /* A new level clears the slide: the run it was made from is no longer on the bench. */
  app.on('level', function () {
    last = null;
    if (slide) closeSlide();
    refreshOffer();
  });
})();
