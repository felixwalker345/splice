/*
 * Splice: the gel bench. Everything that draws the puzzle or touches storage lives
 * here; the arithmetic is pure in js/gel.js and tested on its own.
 *
 * Somebody leaves a plasmid on the bench with no label. You cut it, run the pieces
 * down the gel, and work out from where the bands land which of the plasmids on the
 * bench it was. The lengths are all on the card beside the tank, so the puzzle is
 * addition and a steady eye, not memory.
 *
 * It keeps its own record under splice.gel.v1, pays out through Splice.wallet when
 * there is one, and tells the achievements what it saw through Splice.app.note.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const model = ns && ns.gel;
  const parts = ns && ns.parts;
  const audio = ns && ns.audio;
  if (!app || !model || !globalThis.document) return;

  const STORAGE_KEY = 'splice.gel.v1';
  /* The tank, in art pixels. Blown up by CSS, so every pixel stays square. */
  const ART = { w: 150, h: 210 };
  const WELL_TOP = 18; /* where the wells sit */
  const RUN = 176; /* how far down the gel a band can travel */
  const LANES = 2;

  /* What a solved puzzle pays, before the run bonus. */
  const PAY = 6;
  const STREAK_BONUS = 2;

  /* ------------------------------------------------------------- the record */

  let record = { number: 1, solved: 0, streak: 0, best: 0 };

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === 'object') {
        record = {
          number: Math.max(1, Number(data.number) || 1),
          solved: Math.max(0, Number(data.solved) || 0),
          streak: Math.max(0, Number(data.streak) || 0),
          best: Math.max(0, Number(data.best) || 0),
        };
      }
    } catch (e) {
      /* An unreadable record is a fresh one. The bench still works. */
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Storage can be full or switched off. */
    }
  }

  function note(id, value) {
    if (typeof app.note === 'function') app.note(id, value);
  }

  function pay(amount, reason) {
    const wallet = ns.wallet;
    if (wallet && typeof wallet.earn === 'function') wallet.earn(amount, reason);
  }

  function naming() {
    return (app.naming && app.naming()) === 'lab' ? 'lab' : 'plain';
  }

  /* ------------------------------------------------------------- the colours */

  const FALLBACK = {
    ink: '#181425', panel: '#262b44', slate: '#3a4466', steel: '#5a6988',
    mist: '#8b9bb4', paper: '#c0cbdc', white: '#ffffff', navy: '#124e89',
    abyss: '#193c3e', pine: '#265c42', moss: '#3e8948', gold: '#feae34',
    lemon: '#fee761', orange: '#f77622', sky: '#0099db',
    'reporter-green': '#63c74d',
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

  const el = {};
  let puzzle = null;
  let answered = null; /* the index picked, once the lane has been called */

  function grab() {
    for (const id of [
      'gel', 'gel-open', 'gel-canvas', 'gel-labels', 'gel-choices', 'gel-said',
      'gel-lengths', 'gel-close', 'gel-next', 'gel-head', 'gel-record',
    ]) {
      el[id] = document.getElementById(id);
    }
    return !!(el.gel && el['gel-open'] && el['gel-canvas']);
  }

  /* ------------------------------------------------------------- the drawing */

  /* Where a band of this length sits on the canvas, in art pixels from the top. */
  function yFor(bp) {
    return Math.round(WELL_TOP + model.migration(bp) * RUN);
  }

  function laneX(lane) {
    const width = 46;
    const gap = 18;
    const total = LANES * width + (LANES - 1) * gap;
    return Math.round((ART.w - total) / 2 + lane * (width + gap));
  }

  function band(ctx, pal, lane, bp, colour, bright) {
    const x = laneX(lane);
    const y = yFor(bp);
    const w = 46;
    /* A band is a fuzzy line: brightest in the middle, fading above and below. */
    if (!calm()) {
      ctx.fillStyle = mix(colour, pal.ink, 0.78);
      ctx.fillRect(x - 1, y - 2, w + 2, 6);
    }
    ctx.fillStyle = mix(colour, pal.ink, 0.35);
    ctx.fillRect(x, y - 1, w, 4);
    ctx.fillStyle = bright ? mix(colour, pal.white, 0.5) : colour;
    ctx.fillRect(x, y, w, 2);
  }

  function draw() {
    const canvas = el['gel-canvas'];
    const ctx = canvas && canvas.getContext('2d');
    if (!ctx || !puzzle) return;
    const pal = palette();
    ctx.imageSmoothingEnabled = false;

    /* the tank: buffer over a dark gel, with a lit surface */
    ctx.fillStyle = mix(pal.ink, pal.navy, 0.25);
    ctx.fillRect(0, 0, ART.w, ART.h);
    ctx.fillStyle = mix(pal.abyss, pal.ink, 0.35);
    ctx.fillRect(4, 8, ART.w - 8, ART.h - 14);
    ctx.fillStyle = mix(pal.abyss, pal.sky, 0.18);
    ctx.fillRect(4, 8, ART.w - 8, 2);
    /* a faint speckle in the agarose, so the gel is not a flat block */
    ctx.fillStyle = mix(pal.abyss, pal.pine, 0.4);
    for (let i = 0; i < 120; i++) {
      ctx.fillRect((i * 37) % (ART.w - 10) + 5, (i * 61) % (ART.h - 20) + 10, 1, 1);
    }

    for (let lane = 0; lane < LANES; lane++) {
      /* the well each lane was loaded into */
      ctx.fillStyle = pal.ink;
      ctx.fillRect(laneX(lane) - 1, WELL_TOP - 7, 48, 5);
      ctx.fillStyle = mix(pal.ink, pal.slate, 0.5);
      ctx.fillRect(laneX(lane), WELL_TOP - 6, 46, 3);
    }

    /* lane 0: the ladder, in its own colour so it never reads as a sample */
    for (const rung of puzzle.ladder) band(ctx, pal, 0, rung, pal.gold, false);
    /* lane 1: the plasmid you were handed */
    for (const bp of puzzle.bands) band(ctx, pal, 1, bp, pal['reporter-green'], true);

    renderLabels();
  }

  /* The ladder's numbers, placed down the side of the tank by the same migration. */
  function renderLabels() {
    const host = el['gel-labels'];
    if (!host || !puzzle) return;
    host.textContent = '';
    for (const rung of puzzle.ladder) {
      const tag = document.createElement('span');
      tag.className = 'gel-rung';
      tag.style.top = ((yFor(rung) / ART.h) * 100) + '%';
      tag.textContent = rung >= 1000 ? (rung / 1000) + ' kb' : rung + ' bp';
      host.append(tag);
    }
  }

  /* --------------------------------------------------------------- the bench */

  function begin(number) {
    puzzle = model.puzzleFor(number, record.solved);
    answered = null;
    renderAll();
  }

  function renderAll() {
    if (!puzzle) return;
    el['gel-head'].textContent = 'Plasmid ' + puzzle.number + ': ' + puzzle.difficulty.name;
    el['gel-record'].textContent = record.solved + ' read' +
      (record.streak > 1 ? ', ' + record.streak + ' in a row' : '') +
      (record.best > 1 ? ' (best ' + record.best + ')' : '');
    renderChoices();
    renderLengths();
    draw();
    el['gel-next'].hidden = answered === null;
  }

  function renderChoices() {
    const host = el['gel-choices'];
    host.textContent = '';
    puzzle.choices.forEach(function (choice, index) {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn gel-choice';
      const said = model.describe(choice, naming());
      const title = document.createElement('span');
      title.className = 'gel-choice-name';
      title.textContent = 'Plasmid ' + String.fromCharCode(65 + index);
      const blocks = document.createElement('span');
      blocks.className = 'gel-choice-blocks';
      blocks.textContent = said.names.join(' → ');
      button.append(title, blocks);

      if (answered !== null) {
        button.disabled = true;
        const right = index === puzzle.answerAt;
        if (right) button.classList.add('is-right');
        if (index === answered && !right) button.classList.add('is-wrong');
        /* Once the lane is called, every plasmid shows the bands it would have given. */
        const bands = document.createElement('span');
        bands.className = 'gel-choice-bands';
        bands.textContent = said.bands.map(function (bp) { return bp + ' bp'; }).join(', ');
        button.append(bands);
      } else {
        button.addEventListener('click', function () { answer(index); });
      }
      li.append(button);
      host.append(li);
    });
  }

  /* The card beside the tank: how long every part in play is. */
  function renderLengths() {
    const host = el['gel-lengths'];
    host.textContent = '';
    const seen = [];
    for (const choice of puzzle.choices) {
      for (const id of choice) if (seen.indexOf(id) < 0) seen.push(id);
    }
    seen.sort(function (a, b) { return model.lengthOf(b) - model.lengthOf(a); });
    for (const id of seen) {
      const part = parts.getPart(id);
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = naming() === 'lab' ? part.lab : part.plain;
      const bp = document.createElement('span');
      bp.className = 'gel-bp';
      bp.textContent = model.lengthOf(id) + ' bp';
      li.append(name, bp);
      host.append(li);
    }
    const backbone = document.createElement('li');
    backbone.className = 'is-backbone';
    const what = document.createElement('span');
    what.textContent = 'The plasmid it is carried in';
    const bp = document.createElement('span');
    bp.className = 'gel-bp';
    bp.textContent = model.BACKBONE + ' bp';
    backbone.append(what, bp);
    host.append(backbone);
  }

  function answer(index) {
    if (!puzzle || answered !== null) return;
    answered = index;
    const right = model.check(puzzle, index);

    if (right) {
      record.solved += 1;
      record.streak += 1;
      if (record.streak > record.best) record.best = record.streak;
      const reward = PAY + Math.min(6, (record.streak - 1) * STREAK_BONUS);
      pay(reward, 'reading the gel');
      note('gels-read', record.solved);
      if (record.streak >= 5) note('gel-streak');
      if (audio && !audio.cue('star')) audio.play('success');
      say('That is the one. ' + reward + ' coins.');
      burst();
    } else {
      record.streak = 0;
      if (audio) audio.play('error');
      say('Not that one. The bands belong to plasmid ' +
        String.fromCharCode(65 + puzzle.answerAt) + '.');
    }
    record.number = puzzle.number + 1;
    save();
    renderAll();
  }

  function say(text) {
    if (el['gel-said']) el['gel-said'].textContent = text;
  }

  function burst() {
    try {
      document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
    } catch (e) {
      /* Decoration only. */
    }
  }

  /* ----------------------------------------------------------- open and shut */

  function open() {
    begin(record.number);
    say('Which plasmid gave these bands?');
    if (typeof el.gel.showModal === 'function') el.gel.showModal();
    else el.gel.setAttribute('open', 'open');
    if (audio) audio.play('open');
  }

  function close() {
    puzzle = null;
    if (typeof el.gel.close === 'function') el.gel.close();
    else el.gel.removeAttribute('open');
  }

  /* -------------------------------------------------------------- the build */

  load();
  if (!grab()) return;
  el['gel-canvas'].width = ART.w;
  el['gel-canvas'].height = ART.h;
  el['gel-open'].addEventListener('click', open);
  el['gel-close'].addEventListener('click', close);
  el['gel-next'].addEventListener('click', function () {
    begin(record.number);
    say('Which plasmid gave these bands?');
  });
  el.gel.addEventListener('cancel', function () { close(); });
  document.addEventListener('splice:settings', function () { if (puzzle) draw(); });
})();
