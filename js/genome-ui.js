/*
 * Splice: the minimal genome on screen. The rules are pure and tested in js/genome.js;
 * everything that touches the DOM, storage, the day, the wallet or the scene is here.
 *
 *   open()   the design board in the corner office, registered as 'genome-open'.
 *
 * The board is one long strip of the genome with every cluster in it, a list you cut
 * from, and a Transplant button. Transplanting builds the design in a cell and shows
 * you what happened to it: a cell that divides, a cell that grows into filaments and
 * never splits, or a plate with nothing on it.
 *
 * The first design that divides cleanly at 531 kb or below gets the scene: Professor
 * Ode, the plate, and the smallest genome anybody has made.
 *
 * Event: 'splice:genome' { outcome, kb, genes, doubling, minimal } after each build.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const genome = S.genome;
  if (!doc || !genome) return;

  let record = genome.sanitise(null);
  let dialog = null;
  let body = null;

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }
  function readKey(key) {
    const s = store();
    if (!s) return null;
    try { return JSON.parse(s.getItem(key) || 'null'); } catch (e) { return null; }
  }
  function load() {
    record = genome.sanitise(readKey(genome.KEY));
  }
  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(genome.KEY, JSON.stringify(record)); } catch (e) { /* blocked store */ }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  function toast(title, line) {
    if (S.lab && S.lab.toast) S.lab.toast(title, line);
  }
  function cue(name) {
    const audio = S.audio;
    if (!audio) return;
    if (typeof audio.cue === 'function' && audio.cue(name) !== false) return;
    if (typeof audio.play === 'function') audio.play(name === 'discover' ? 'star' : 'success');
  }

  /* --------------------------------------------------------------- the day */

  function dayRecord() { return S.days ? S.days.sanitise(readKey(S.days.STORAGE_KEY)) : null; }
  function spendDay() {
    const d = dayRecord();
    if (!d || !S.days) return { ok: true };
    const step = S.days.spend(d, genome.ACTION);
    if (!step.ok) return step;
    const s = store();
    if (s) {
      try { s.setItem(S.days.STORAGE_KEY, JSON.stringify(step.record)); } catch (e) { /* blocked */ }
    }
    return step;
  }

  function pay(coins, why) {
    if (!coins || !S.wallet || typeof S.wallet.earn !== 'function') return 0;
    return S.wallet.earn(coins, why) || coins;
  }

  /* ------------------------------------------------------------- the strip */

  /*
   * The genome as one bar, each cluster a slice as wide as its kilobases. A cut slice
   * stays in place, greyed and crossed, so you can see the hole you have made.
   */
  function strip() {
    const bar = node('div', 'genome-strip');
    for (const c of genome.CLUSTERS) {
      const slice = node('span', 'genome-slice');
      slice.style.flexGrow = String(c.kb);
      slice.dataset.group = c.group;
      slice.classList.toggle('is-cut', genome.isCut(record, c.id));
      slice.classList.toggle('is-unknown', !!c.unknown);
      slice.title = c.name + ': ' + c.kb + ' kb';
      bar.appendChild(slice);
    }
    return bar;
  }

  const CLASS_WORD = Object.freeze({
    essential: 'Essential',
    quasi: 'Needed for growth',
    spare: 'Spare',
    unscreened: 'Not screened',
  });

  function classChip(id) {
    const cls = genome.classOf(record, id);
    const chip = node('span', 'genome-chip is-' + cls, CLASS_WORD[cls] || cls);
    return chip;
  }

  /* ------------------------------------------------------------- the board */

  function row(c) {
    const cut = genome.isCut(record, c.id);
    const li = node('li', 'genome-row' + (cut ? ' is-cut' : ''));

    const head = node('div', 'genome-row-head');
    head.appendChild(node('span', 'genome-name', c.name));
    head.appendChild(node('span', 'genome-size', c.genes + ' genes · ' + c.kb + ' kb'));
    head.appendChild(classChip(c.id));
    li.appendChild(head);

    li.appendChild(node('p', 'genome-note', cut ? c.cutNote : c.note));

    const actions = node('div', 'genome-row-actions');
    if (c.unknown && genome.classOf(record, c.id) === 'unscreened') {
      const btn = node('button', 'btn btn-quiet', 'Screen it');
      btn.type = 'button';
      btn.title = 'Transposon screen: costs part of the day';
      btn.addEventListener('click', function () { doScreen(c.id); });
      actions.appendChild(btn);
    }
    const toggle = node('button', 'btn' + (cut ? ' btn-quiet' : ''), cut ? 'Put it back' : 'Cut it out');
    toggle.type = 'button';
    toggle.addEventListener('click', function () {
      const step = cut ? genome.restore(record, c.id) : genome.cut(record, c.id);
      if (!step.ok) return;
      record = step.record;
      save();
      if (S.juice && S.juice.tick) S.juice.tick();
      cue('success');
      render();
    });
    actions.appendChild(toggle);

    const why = node('button', 'btn btn-quiet', 'Why?');
    why.type = 'button';
    why.addEventListener('click', function () { toast(c.name, c.real); });
    actions.appendChild(why);

    li.appendChild(actions);
    return li;
  }

  function render() {
    if (!body) return;
    body.textContent = '';
    const d = genome.describe(record);

    const bar = node('div', 'genome-bar');
    bar.appendChild(strip());
    const readout = node('div', 'genome-readout');
    readout.appendChild(node('strong', null, d.kb + ' kb · ' + d.genes + ' genes'));
    readout.appendChild(node('span', 'genome-target', 'syn3.0: ' + d.against.kb + ' kb'));
    if (d.blind) readout.appendChild(node('span', 'genome-warn', d.blind + ' cut unscreened'));
    if (d.best) readout.appendChild(node('span', 'genome-best', 'Smallest that lived: ' + d.best.kb + ' kb'));
    /* What the trimmed strain is already doing for the bench (js/headroom.js). */
    const room = S.bench && typeof S.bench.value === 'function' ? S.bench.value() : 1;
    if (room > 1) {
      readout.appendChild(node('span', 'genome-room',
        'Your bench runs in it: ' + Math.round((room - 1) * 100) + '% more room'));
    }
    bar.appendChild(readout);
    body.appendChild(bar);

    for (const group of genome.groups()) {
      const section = node('section', 'genome-group');
      section.appendChild(node('h3', null, group));
      const list = node('ul', 'genome-list');
      for (const c of genome.CLUSTERS) if (c.group === group) list.appendChild(row(c));
      section.appendChild(list);
      body.appendChild(section);
    }

    const foot = node('div', 'genome-foot');
    const build = node('button', 'btn btn-primary', 'Transplant it');
    build.type = 'button';
    build.addEventListener('click', doBuild);
    foot.appendChild(build);
    if (d.cut) {
      const back = node('button', 'btn btn-quiet', 'Put everything back');
      back.type = 'button';
      back.addEventListener('click', function () {
        record = genome.restoreAll(record).record;
        save();
        render();
      });
      foot.appendChild(back);
    }
    foot.appendChild(node('span', 'genome-count', d.cut + ' clusters out'));
    body.appendChild(foot);
  }

  /* ------------------------------------------------------------ the screen */

  function doScreen(id) {
    const step = spendDay();
    if (!step.ok) {
      toast('Not today', step.reason === 'tired' ? 'That is the day gone. Sleep on it.' : 'Not now.');
      return;
    }
    const out = genome.screen(record, id);
    if (!out.ok) return;
    record = out.record;
    const unscreened = genome.describe(record).unscreened;
    if (!unscreened && S.app && S.app.note) S.app.note('genome-screened-all', 1);
    save();
    cue('discover');
    toast(out.cluster.name, 'Transposons say: ' + (CLASS_WORD[out.result] || out.result).toLowerCase() + '.');
    render();
  }

  /* --------------------------------------------------------- the transplant */

  /*
   * What came out of the incubator, drawn rather than described. Cells are abstract
   * enough to be code (rule 3): round ones pinching in two, a filament that never
   * did, or an empty plate.
   */
  function plate(result) {
    const canvas = doc.createElement('canvas');
    canvas.width = 340;
    canvas.height = 220;
    canvas.className = 'genome-plate';
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return canvas;

    /* A dish seen down the microscope: warm agar, a soft rim, and whatever grew. */
    ctx.fillStyle = '#efe2c4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(170, 110, 104, 104, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#d9c9a0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    function cell(x, y, w, h, pinch) {
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      ctx.fill();
      if (pinch) {
        ctx.save();
        ctx.fillStyle = '#d9c9a0';
        ctx.beginPath();
        ctx.ellipse(x, y, w * 0.13, h * 1.25, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (!result.alive) {
      /* A streak across clean agar, and nothing along it. */
      ctx.strokeStyle = 'rgba(120, 104, 74, 0.5)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(80 + i * 14, 40);
        ctx.bezierCurveTo(130 + i * 16, 80, 170 + i * 14, 130, 250 + i * 12, 180);
        ctx.stroke();
      }
    } else if (result.shape === 'blobs') {
      /* It kept growing and never cut: the filaments and sacs in syn3.0's own photographs. */
      ctx.fillStyle = '#7f9e78';
      for (let i = 0; i < 7; i += 1) cell(86 + i * 20, 96 + Math.sin(i * 0.9) * 12, 15, 13, false);
      cell(206, 56, 28, 25, false);
      cell(130, 160, 26, 22, false);
      cell(214, 158, 20, 17, false);
    } else {
      ctx.fillStyle = '#5fae7e';
      cell(130, 100, 36, 31, true);
      cell(222, 68, 23, 21, false);
      cell(236, 142, 23, 21, false);
      cell(148, 176, 18, 16, false);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(70, 58, 40, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(170, 110, 104, 104, 0, 0, Math.PI * 2);
    ctx.stroke();
    return canvas;
  }

  function doBuild() {
    const result = genome.build(record);
    const before = genome.sanitise(record);
    record = genome.file(record, result);

    let coins = 0;
    let scene = null;
    if (result.alive && result.shape === 'normal') {
      const first = !before.divided;
      if (result.minimal && !genome.sawScene(record, 'minimal')) {
        coins = 150;
        scene = 'minimal';
        record = genome.seeScene(record, 'minimal');
        if (S.app && S.app.note) S.app.note('genome-minimal', 1);
      } else if (first) {
        coins = 40;
      } else if (before.best && result.kb < before.best.kb) {
        coins = 20;
      }
    }
    const paid = pay(coins, 'genome:' + result.outcome);
    save();

    cue(result.alive ? (result.minimal ? 'discover' : 'success') : 'fail');
    if (doc.dispatchEvent) {
      doc.dispatchEvent(new globalThis.CustomEvent('splice:genome', {
        detail: {
          outcome: result.outcome, kb: result.kb, genes: result.genes,
          doubling: result.doubling, minimal: result.minimal, coins: paid,
        },
      }));
    }

    render();
    /* The box is a lab pop-up, and this board is a modal dialog on top of it. Step aside. */
    if (dialog && dialog.open) dialog.close();
    showResult(result, paid, scene);
  }

  /* The outcome box, and after a first minimal cell, the scene. */
  function showResult(result, paid, scene) {
    const lab = S.lab;
    const lines = node('div', 'genome-outcome');
    lines.appendChild(node('p', 'genome-headline', genome.headline(result)));
    const facts = node('p', 'genome-facts');
    facts.textContent = result.kb + ' kb · ' + result.genes + ' genes' +
      (result.alive ? ' · ' + result.doubling + ' min' : '');
    lines.appendChild(facts);
    if (result.alive && result.lost.length) {
      const lost = result.lost.map(function (id) {
        const cond = genome.CONDITIONS.find(function (c) { return c.id === id; });
        return cond ? cond.name.toLowerCase() : id;
      });
      lines.appendChild(node('p', 'genome-lost', 'Would not survive: ' + lost.join(', ') + '.'));
    }
    if (result.killedBy.length) {
      const c = genome.clusterById(result.killedBy[0]);
      if (c) lines.appendChild(node('p', 'genome-lost', c.cutNote));
    }
    if (paid) lines.appendChild(node('p', 'genome-paid', paid + ' coins.'));

    if (!lab || typeof lab.show !== 'function') {
      toast('The transplant', genome.headline(result));
      return;
    }
    lab.show({
      kind: 'scene',
      kicker: 'Out of the incubator',
      title: result.alive ? (result.shape === 'normal' ? 'It divides' : 'It grows') : 'Nothing grew',
      body: [plate(result), lines],
      actions: [{
        label: scene ? 'Fetch Ode' : 'Back to the board',
        primary: true,
        run: scene ? function () { playScene(); } : function () { open(); },
      }],
    });
  }

  /* The moment the whole wing is for: the first cell with the smallest genome ever made. */
  const BEATS = Object.freeze([
    'Ode holds the plate up to the window and says nothing for a while.',
    'Five hundred and thirty-one kilobases. Smaller than anything that grew before.',
    'A third of what is left, she says, nobody can explain. Including her.',
    'She writes your name on the lid and puts it in the warm room.',
  ]);

  function playScene() {
    const lab = S.lab;
    if (!lab || typeof lab.show !== 'function') return;
    cue('chapter');
    function beat(i) {
      const lines = node('div', 'scene-lines');
      lines.appendChild(node('p', 'scene-line', BEATS[i]));
      lab.show({
        kind: 'scene',
        kicker: 'The minimal cell',
        title: 'It divides',
        body: [lines],
        actions: [{
          label: i + 1 < BEATS.length ? 'Go on' : 'Keep the plate',
          primary: true,
          run: i + 1 < BEATS.length ? function () { beat(i + 1); } : function () { open(); },
        }],
      });
    }
    beat(0);
  }

  /* ---------------------------------------------------------------- mount */

  function open() {
    load();
    if (!dialog) return;
    render();
    if (!dialog.open && dialog.showModal) dialog.showModal();
  }

  function mount() {
    dialog = doc.getElementById('genome-dialog');
    body = doc.getElementById('genome-body');
    if (!dialog) return;
    dialog.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { dialog.close(); });
    });
    if (S.actions && S.actions.register) S.actions.register('genome-open', open);
    load();
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount);
  else mount();

  S.genomeUI = {
    open: open,
    render: render,
    build: doBuild,
    state: function () { return genome.sanitise(record); },
  };
}());
