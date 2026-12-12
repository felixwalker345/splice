/*
 * Splice: the glow-off, on screen. Everything here touches the DOM or storage; the
 * rules are pure and tested in js/battle.js and js/evolution.js.
 *
 * Two things are going on in this panel. One is the bout: your creature, grown by the
 * last run, against a bench down the corridor, with every move it has coming from
 * something its circuit genuinely does. The other is the roster: kinds of creature you
 * have grown often enough to have a title, which is what evolution amounts to here.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  const battle = ns.battle;
  const evolution = ns.evolution;
  const creature = ns.creature;
  const engine = ns.engine;
  const coins = ns.coins;
  const audio = ns.audio;
  if (!app || !battle || !evolution || !creature || !engine) return;

  /* --------------------------------------------------------------- state */

  let record = battle.sanitise(null);
  let grown = evolution.sanitise(null);
  let mine = null; /* { creature, stats, kind, run } from the last run */
  let playing = null; /* the bout being played out, round by round */
  let timer = null;
  let chosen = null; /* the rival the player has picked, by id */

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
      record = battle.sanitise(JSON.parse(s.getItem(battle.STORAGE_KEY) || 'null'));
    } catch (e) {
      record = battle.sanitise(null);
    }
    try {
      grown = evolution.sanitise(JSON.parse(s.getItem(evolution.STORAGE_KEY) || 'null'));
    } catch (e) {
      grown = evolution.sanitise(null);
    }
  }

  function save() {
    const s = store();
    if (!s) return;
    try {
      s.setItem(battle.STORAGE_KEY, JSON.stringify(record));
      s.setItem(evolution.STORAGE_KEY, JSON.stringify(grown));
    } catch (e) {
      /* Storage can be full or switched off. The bout still happens. */
    }
  }

  function calm() {
    if (globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    return !!document.documentElement.classList.contains('calm');
  }

  /* ------------------------------------------------------- your creature */

  /*
   * Work out what the last run grew, and what it brings to a bout. Called on every
   * run, so the panel is always about the circuit on the bench rather than a snapshot
   * from an hour ago.
   */
  function takeRun(detail) {
    const result = detail && detail.result;
    const construct = (detail && detail.construct) || [];
    if (!result || !construct.length) return;
    const c = creature.describe(result, construct);
    const kind = creature.typeOf(c);
    const outcomes = engine.outcomes(result, construct);
    const step = evolution.record(grown, kind);
    grown = step.record;
    save();
    mine = {
      creature: c,
      kind: kind,
      construct: construct.slice(),
      result: result,
      outcomes: outcomes,
      stage: step.stage,
      uses: step.uses,
      grew: step.grew,
      stats: battle.statsFor({
        construct: construct.slice(),
        result: result,
        outcomes: outcomes,
        bonus: step.stage.bonus + comfortsBonus() + cultureBonus(kind),
      }),
    };
    render();
    return step;
  }

  /*
   * A finished comforts set (trophy wall, rug, stool) makes the lab a nicer place to
   * grow in, and lifts vigour a little. The wallet is optional, so it is asked gently.
   */
  function comfortsBonus() {
    const wallet = globalThis.Splice && globalThis.Splice.wallet;
    if (!wallet || typeof wallet.bonus !== 'function') return 0;
    return wallet.bonus('vigour') || 0;
  }

  /*
   * A kind harvested from the culture tanks (js/cultures.js) brings its best variant's
   * small vigour bonus. Read from storage each run, so a fresh harvest counts at once.
   */
  function cultureBonus(kind) {
    const cultures = globalThis.Splice && globalThis.Splice.cultures;
    const s = store();
    if (!cultures || !s) return 0;
    try {
      return cultures.boutBonus(JSON.parse(s.getItem(cultures.STORAGE_KEY) || 'null'), kind);
    } catch (e) {
      return 0;
    }
  }

  /* What your creature is called, with its stage in front of it. */
  function myName() {
    if (!mine) return 'your creature';
    return evolution.titleFor(grown, mine.kind, mine.creature.name);
  }

  /* --------------------------------------------------------------- the dom */

  const el = {};

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function node(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function portrait(c, label, shadow) {
    const view = ns.creatureView;
    const canvas = document.createElement('canvas');
    canvas.width = (view && view.PORTRAIT ? view.PORTRAIT.w : 120);
    canvas.height = (view && view.PORTRAIT ? view.PORTRAIT.h : 56);
    canvas.className = 'battle-portrait';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    if (view && typeof view.drawPortrait === 'function') {
      try {
        view.drawPortrait(canvas, c, 0, { still: true, hat: null });
        if (shadow && c) silhouette(canvas, view);
      } catch (e) {
        /* A portrait is never worth breaking the panel over. */
      }
    }
    return canvas;
  }

  /*
   * Turn a drawn creature into its shadow: every pixel the creature changed from the
   * empty water is painted in the darkest ink, so only its outline gives it away.
   */
  function silhouette(canvas, view) {
    const ctx = canvas.getContext('2d');
    const water = document.createElement('canvas');
    water.width = canvas.width;
    water.height = canvas.height;
    view.drawPortrait(water, null, 0, { still: true, hat: null });
    const a = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const b = water.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(ink) || [0, '00', '00', '00'];
    const rgb = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    const d = a.data;
    const w = canvas.width;
    const h = canvas.height;
    const mask = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      mask[p] = (d[i] !== b[i] || d[i + 1] !== b[i + 1] || d[i + 2] !== b[i + 2]) ? 1 : 0;
    }
    /* A lit rim one pixel wide, so the shape reads against the dark water. */
    const rim = getComputedStyle(document.documentElement).getPropertyValue('--steel').trim();
    const r = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(rim) || [0, '5a', '69', '88'];
    const edge = [parseInt(r[1], 16), parseInt(r[2], 16), parseInt(r[3], 16)];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (!mask[p]) continue;
        const out = x === 0 || y === 0 || x === w - 1 || y === h - 1 ||
          !mask[p - 1] || !mask[p + 1] || !mask[p - w] || !mask[p + w];
        const c = out ? edge : rgb;
        d[p * 4] = c[0]; d[p * 4 + 1] = c[1]; d[p * 4 + 2] = c[2];
      }
    }
    ctx.putImageData(a, 0, 0);
  }

  /*
   * What a rival's own circuit grows, worked out once, the same way the player's
   * creature is: so each rival has a face in the corridor and on the dish.
   */
  const rivalLooks = Object.create(null);
  function rivalCreature(rival) {
    if (!(rival.id in rivalLooks)) {
      let look = null;
      try {
        const ids = rival.construct.slice();
        const result = engine.simulate(ids, { chemicals: Object.assign({}, rival.chemicals) });
        look = creature.describe(result, ids);
      } catch (e) {
        look = null;
      }
      rivalLooks[rival.id] = look;
    }
    return rivalLooks[rival.id];
  }

  /* A bar: what a creature has, as a line the length of the thing it measures. */
  function meter(name, value, note) {
    const row = node('div', 'battle-meter');
    row.append(node('span', 'battle-meter-name', name));
    const bar = node('span', 'battle-meter-bar');
    const fill = node('span', 'battle-meter-fill');
    fill.style.width = Math.round(Math.max(0, Math.min(1, value)) * 100) + '%';
    bar.appendChild(fill);
    row.append(bar, node('span', 'battle-meter-note', note));
    return row;
  }

  function statBlock(stats) {
    const box = node('div', 'battle-stats');
    box.append(meter('Vigour', 1, String(stats.vigour)));
    const rows = [
      ['Glow', stats.glow, 'its reporters'],
      ['Dash', stats.dash, 'motor protein'],
      ['Stain', stats.stain, 'pigment'],
      ['Venom', stats.venom, 'poison it carries'],
      ['Guard', stats.guard, 'antidote'],
      ['Call', stats.call, 'the crowd signal'],
    ].filter(function (row) { return row[1] > 0.02; });
    for (const [name, value, note] of rows) box.append(meter(name, value, note));
    if (rows.length <= 1) {
      box.append(node('p', 'hint-line', 'All it can do is shine. A motor, a pigment, ' +
        'a poison or the crowd signal would each give it something else to try.'));
    }
    return box;
  }

  function moveList(stats) {
    const list = node('ul', 'battle-moves');
    for (const move of stats.moves) {
      const li = node('li');
      li.append(node('span', 'battle-move-name', move.name));
      li.append(node('span', 'battle-move-from', ' from ' + move.from));
      list.appendChild(li);
    }
    return list;
  }

  /* ------------------------------------------------------------- the bout */

  function startBout(rival) {
    if (!mine) return;
    const theirStats = battle.rivalStats(rival);
    const out = battle.fight(
      { name: myName(), stats: mine.stats },
      { name: rival.name, stats: theirStats },
      { yourConstruct: mine.construct, rivalConstruct: rival.construct.slice() }
    );
    playing = {
      rival: rival,
      theirStats: theirStats,
      out: out,
      shown: calm() ? out.rounds.length : 0,
      done: calm(),
      paid: 0,
      firstWin: false,
    };
    if (playing.done) finishBout();
    else step();
    render();
  }

  function step() {
    if (timer) globalThis.clearTimeout(timer);
    timer = globalThis.setTimeout(function () {
      if (!playing) return;
      playing.shown += 1;
      if (playing.shown >= playing.out.rounds.length) {
        playing.done = true;
        finishBout();
      } else {
        step();
      }
      render();
    }, 800);
  }

  /* The bout is over: write it down, and pay for a rival beaten for the first time. */
  function finishBout() {
    if (!playing || playing.settled) return;
    playing.settled = true;
    const was = !!record.beaten[playing.rival.id];
    record = battle.recordBout(record, playing.rival.id, playing.out);
    save();
    if (playing.out.winner === 'you' && !was) {
      playing.firstWin = true;
      const wallet = ns.wallet;
      if (wallet && coins && typeof wallet.earn === 'function') {
        playing.paid = wallet.earn(coins.PAY.battle, 'battle:' + playing.rival.id);
      }
    }
    if (typeof app.note === 'function') app.note('battles-won', record.won);
    /* A bout with the professor is time spent together, win or lose. */
    if (playing.rival.id === 'professor') {
      const seam = globalThis.Splice && globalThis.Splice.friendship;
      const friends = globalThis.Splice && globalThis.Splice.friends;
      if (seam && typeof seam.note === 'function') {
        try {
          seam.note('ode', (friends && friends.WORTH && friends.WORTH.bout) || 2,
            'a bout at the dish');
        } catch (e) {
          /* Never at the cost of the bout. */
        }
      }
    }
    if (audio) audio.play(playing.out.winner === 'you' ? 'success' : 'press');
  }

  /* --------------------------------------------------------------- render */

  function render() {
    const body = el['battle-body'];
    if (!body) return;
    clear(body);

    if (!mine) {
      body.append(node('p', 'hint-line',
        'Run a circuit first. Whatever it grows is what takes the dish.'));
      return;
    }

    /* Your corner. */
    const you = node('section', 'battle-corner');
    const head = node('div', 'battle-corner-head');
    head.append(portrait(mine.creature, 'Your creature, ' + mine.creature.name + '.'));
    const about = node('div');
    about.append(node('h3', null, myName()));
    const stage = evolution.stageFor(evolution.usesOf(grown, mine.kind));
    const next = evolution.nextFor(evolution.usesOf(grown, mine.kind));
    about.append(node('p', 'battle-stage',
      'Stage ' + stage.level + ', ' + stage.title + '. ' + stage.note +
      ' Grown ' + mine.uses + (mine.uses === 1 ? ' time' : ' times') + '.'));
    about.append(node('p', 'hint-line', next
      ? next.toGo + ' more of this kind to reach ' + next.stage.title + '.'
      : 'Nothing older than this one.'));
    head.appendChild(about);
    you.appendChild(head);
    you.appendChild(statBlock(mine.stats));
    you.appendChild(moveList(mine.stats));
    body.appendChild(you);

    /* The corridor. */
    const ladder = node('section', 'battle-ladder');
    ladder.append(node('h3', null, 'Down the corridor'));
    const list = node('ul', 'battle-rivals');
    for (const row of battle.openRivals(record.beaten)) {
      list.appendChild(rivalRow(row));
    }
    ladder.appendChild(list);
    ladder.append(node('p', 'hint-line',
      record.fought
        ? record.won + ' of ' + record.fought + ' bouts won.'
        : 'Nothing is hurt in a glow-off. It is two dishes and an audience.'));
    body.appendChild(ladder);

    if (playing) {
      const bout = boutBlock();
      body.appendChild(bout);
      /* Keep the bout in view: it is below the ladder, and it is the thing happening. */
      if (bout.scrollIntoView) {
        try {
          bout.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
        } catch (e) {
          bout.scrollIntoView(false);
        }
      }
    }
  }

  function rivalRow(row) {
    const li = node('li', 'battle-rival' + (row.beaten ? ' is-beaten' : '') + (row.open ? '' : ' is-shut'));
    /* A rival not reached yet is only a shape on a dark dish. */
    li.appendChild(portrait(rivalCreature(row.rival),
      row.open ? row.rival.name + "'s creature." : 'A rival not met yet.', !row.open));
    const about = node('div');
    about.append(node('p', 'battle-rival-name', row.rival.name));
    about.append(node('p', 'battle-rival-who', row.rival.who));
    about.append(node('p', 'battle-rival-blurb', row.open ? row.rival.blurb : 'Not until the bench before this one has been seen off.'));
    const side = node('div', 'battle-rival-side');
    if (row.beaten) side.append(node('p', 'battle-beaten', 'Beaten'));
    if (row.open) {
      const go = node('button', row.beaten ? 'btn' : 'btn btn-run', row.beaten ? 'Again' : 'Take them on');
      go.type = 'button';
      go.disabled = !mine || (playing && !playing.done);
      go.addEventListener('click', function () {
        chosen = row.rival.id;
        startBout(row.rival);
      });
      side.appendChild(go);
    }
    li.append(about, side);
    return li;
  }

  function boutBlock() {
    const box = node('section', 'battle-bout');
    const rival = playing.rival;
    box.append(node('h3', null, myName() + ' against ' + rival.name));

    /* The two dishes, face to face. */
    const stage = node('div', 'battle-faceoff');
    const left = node('div', 'battle-side is-you');
    left.append(portrait(mine.creature, 'Your creature.'), node('span', 'battle-side-name', myName()));
    const right = node('div', 'battle-side is-rival');
    right.append(portrait(rivalCreature(rival), rival.name + "'s creature."), node('span', 'battle-side-name', rival.name));
    stage.append(left, node('span', 'battle-vs', 'vs'), right);
    box.appendChild(stage);

    const bars = node('div', 'battle-bars');
    const rounds = playing.out.rounds.slice(0, Math.max(1, playing.shown || 1));
    const last = rounds[rounds.length - 1];
    bars.appendChild(hpBar(myName(), last.you, playing.out.you.max, 'you'));
    bars.appendChild(hpBar(rival.name, last.rival, playing.out.rival.max, 'rival'));
    box.appendChild(bars);

    const log = node('ol', 'battle-log');
    for (const row of rounds) {
      const li = node('li', 'battle-line is-' + row.side, row.text);
      log.appendChild(li);
    }
    box.appendChild(log);

    if (playing.done) {
      const won = playing.out.winner === 'you';
      const draw = playing.out.winner === 'draw';
      const verdict = node('p', 'battle-verdict' + (won ? ' is-won' : ''),
        draw
          ? 'A draw. The corridor argues about it for a week.'
          : won
            ? myName() + ' takes it, ' + playing.out.why + '.'
            : rival.name + ' takes it, ' + playing.out.why + '.');
      box.appendChild(verdict);
      if (playing.paid) {
        box.append(node('p', 'battle-paid', 'First win over ' + rival.name + ': ' +
          playing.paid + ' coins.'));
      } else if (won) {
        box.append(node('p', 'hint-line', 'Beaten before, so there is no purse this time.'));
      } else {
        box.append(node('p', 'hint-line',
          'Change the circuit and come back. A motor, a pigment or the crowd signal ' +
          'each give your creature something new to do in here.'));
      }
    }
    return box;
  }

  function hpBar(name, hp, max, which) {
    const row = node('div', 'battle-hp is-' + which);
    row.append(node('span', 'battle-hp-name', name));
    const bar = node('span', 'battle-hp-bar');
    const fill = node('span', 'battle-hp-fill');
    fill.style.width = Math.round((Math.max(0, hp) / Math.max(1, max)) * 100) + '%';
    bar.appendChild(fill);
    row.append(bar, node('span', 'battle-hp-text', Math.max(0, hp) + ' / ' + max));
    return row;
  }

  /* --------------------------------------------------------------- wiring */

  function show() {
    const dialog = el['battle-dialog'];
    if (!dialog) return;
    render();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function init() {
    el['battle-dialog'] = document.getElementById('battle-dialog');
    el['battle-body'] = document.getElementById('battle-body');
    el['battle-open'] = document.getElementById('battle-open');
    if (!el['battle-dialog'] || !el['battle-open']) return;
    load();

    el['battle-open'].addEventListener('click', show);
    /* A harvest adds runs to a kind's stage in storage: take the new count. */
    document.addEventListener('splice:culture', load);
    for (const close of el['battle-dialog'].querySelectorAll('[data-close]')) {
      close.addEventListener('click', function () {
        if (timer) globalThis.clearTimeout(timer);
        if (playing && !playing.done) {
          /* Closing part way through still settles the bout: it did happen. */
          playing.shown = playing.out.rounds.length;
          playing.done = true;
          finishBout();
        }
        const dialog = el['battle-dialog'];
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      });
    }

    document.addEventListener('splice:run', function (event) {
      const step = takeRun(event.detail);
      if (step && step.grew && mine) {
        /* A creature coming of age is worth saying out loud, once. */
        document.dispatchEvent(new CustomEvent('splice:evolved', {
          detail: { kind: mine.kind, stage: step.stage, uses: step.uses, name: myName() },
        }));
      }
    });

    /* A line in the run's messages when a kind grows up, so it is not missed. */
    app.on('run', function () {
      if (!mine || !mine.grew) return [];
      const stage = mine.stage;
      mine.grew = false;
      return [{
        kind: 'good',
        mark: '◆',
        text: myName() + ' has grown: stage ' + stage.level + ', ' + stage.title +
          '. It will last longer in a glow-off.',
      }];
    });

    ns.battleUi = {
      open: show,
      record: function () { return battle.sanitise(record); },
      grown: function () { return evolution.sanitise(grown); },
      mine: function () { return mine; },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
