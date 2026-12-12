/*
 * Splice: secrets on screen. Everything here touches the DOM or storage; the rules
 * are pure and tested in js/secrets.js.
 *
 * Three jobs. It watches each run for the odd things a secret asks for and pays what
 * is owed. It keeps the two easter eggs that are not builds at all: the crooked sign
 * over the door, and the professor's name typed at the map. And it draws the bottom
 * drawer, which lists the rumours you have not chased and what you did about the ones
 * you have.
 *
 * The drawer itself stays off the wall until the first secret is found, so a player
 * who has found nothing is not told there is anything to find.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  const secrets = ns.secrets;
  const engine = ns.engine;
  const audio = ns.audio;
  if (!app || !secrets || !engine) return;

  let held = secrets.sanitise(null);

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
      held = secrets.sanitise(JSON.parse(s.getItem(secrets.STORAGE_KEY) || 'null'));
    } catch (e) {
      held = secrets.sanitise(null);
    }
  }

  function save() {
    const s = store();
    if (!s) return;
    try {
      s.setItem(secrets.STORAGE_KEY, secrets.serialise(held));
    } catch (e) {
      /* Storage can be full or switched off. What was found still counts today. */
    }
  }

  /* ----------------------------------------------------------- the prizes */

  /* The hat behind the sign: a paper crown, the kind that comes out of a cracker. */
  function registerHat() {
    const view = ns.creatureView;
    if (!view || typeof view.registerHat !== 'function') return;
    view.registerHat(secrets.HIDDEN_HAT, {
      name: 'Paper crown',
      draw: function (ctx, a, pal) {
        ctx.fillStyle = pal.gold;
        for (const r of [[-5, -3, 10, 2], [-5, -6, 2, 3], [-1, -7, 2, 4], [3, -6, 2, 3]]) {
          ctx.fillRect(a.x + r[0], a.y + r[1], r[2], r[3]);
        }
        ctx.fillStyle = pal.lemon;
        ctx.fillRect(a.x - 5, a.y - 3, 10, 1);
        ctx.fillStyle = pal.coral;
        ctx.fillRect(a.x - 1, a.y - 7, 2, 1);
      },
    });
  }

  function pay(prize) {
    if (!prize) return null;
    if (prize.kind === 'coins') {
      const wallet = ns.wallet;
      if (wallet && typeof wallet.earn === 'function') {
        wallet.earn(prize.amount, 'secret');
        return prize.amount + ' coins for it.';
      }
      return null;
    }
    if (prize.kind === 'part') {
      if (typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
      const part = ns.parts && typeof ns.parts.getPart === 'function' ? ns.parts.getPart(prize.id) : null;
      const name = part ? (app.naming && app.naming() === 'lab' ? part.lab : part.plain) : prize.id;
      return name + ' is on the bench now, and nowhere else.';
    }
    if (prize.kind === 'hat') {
      const view = ns.creatureView;
      if (view && typeof view.setHat === 'function') view.setHat(prize.id);
      return 'Your creature is wearing it.';
    }
    return null;
  }

  /*
   * Mark a secret found, pay it, and give back the lines for the run's messages. The
   * same path is used by a build and by an easter egg, so nothing can be paid twice.
   */
  function found(id) {
    const done = secrets.record(held, id);
    if (!done.ok) return [];
    held = done.record;
    save();
    showDrawerProp();
    render();
    const lines = [{ kind: 'good', mark: '✦', text: 'Found: ' + done.secret.name + '. ' + done.secret.told }];
    const paid = pay(done.prize);
    if (paid) lines.push({ kind: 'good', mark: '✦', text: paid });
    if (done.opensChapter) {
      lines.push({
        kind: 'good',
        mark: '✦',
        text: 'All three of them. The bottom drawer of the cabinet comes open, and there is a chapter in it.',
      });
      if (typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
      if (typeof app.refreshMap === 'function') app.refreshMap();
    }
    if (audio && typeof audio.cue === 'function' && !audio.cue('unlock')) audio.play('success');
    document.dispatchEvent(new CustomEvent('splice:secret', {
      detail: { id: id, name: done.secret.name, opensChapter: !!done.opensChapter },
    }));
    return lines;
  }

  /* ------------------------------------------------------------- each run */

  function onRun(payload) {
    const level = payload.level;
    const result = payload.result;
    const construct = payload.construct || [];
    if (!result || !construct.length) return [];
    /* The sandbox counts: half of these are found by messing about, which is the idea. */
    let view = null;
    try {
      view = {
        construct: construct.slice(),
        chemicals: payload.chemicals || {},
        final: result.final,
        validation: payload.validation || engine.validate(construct, payload.chemicals || {}),
        outcomes: engine.outcomes(result, construct),
        burden: engine.burdenOf(engine.parse(construct).units),
        level: level,
      };
    } catch (e) {
      return [];
    }
    const lines = [];
    for (const id of secrets.checkRun(held, view)) {
      for (const line of found(id)) lines.push(line);
    }
    return lines;
  }

  /* --------------------------------------------------- the two easter eggs */

  /* The sign over the door. Seven goes at straightening it and it comes off. */
  function watchSign() {
    const sign = document.querySelector('.wordmark');
    if (!sign) return;
    let presses = 0;
    let last = 0;
    sign.addEventListener('click', function () {
      const now = Date.now();
      presses = now - last > 2000 ? 1 : presses + 1;
      last = now;
      sign.classList.remove('is-crooked');
      /* A nudge each time, so something is plainly happening. */
      void sign.offsetWidth;
      sign.classList.add('is-crooked');
      if (presses >= 7) {
        presses = 0;
        sign.classList.remove('is-crooked');
        announce(found('logo'));
      }
    });
  }

  /*
   * The professor's name, typed at the map. Only on the map, so it cannot collide
   * with the single-key shortcuts on the bench, and only when nothing is being typed
   * into a field.
   */
  function watchName() {
    const want = 'ode';
    let typed = '';
    document.addEventListener('keydown', function (event) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const node = document.activeElement;
      if (node && (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA' || node.isContentEditable)) return;
      const map = document.getElementById('map');
      if (!map || map.hidden) { typed = ''; return; }
      const key = (event.key || '').toLowerCase();
      if (key.length !== 1) return;
      typed = (typed + key).slice(-want.length);
      if (typed === want) {
        typed = '';
        announce(found('ode'));
      }
    });
  }

  /* An easter egg has no run to hang its lines on, so it says its piece in the drawer. */
  function announce(lines) {
    if (!lines.length) return;
    openDrawer();
    const body = document.getElementById('drawer-body');
    if (!body) return;
    const said = document.createElement('p');
    said.className = 'drawer-said';
    said.textContent = lines.map(function (l) { return l.text; }).join(' ');
    body.insertBefore(said, body.firstChild);
  }

  /* --------------------------------------------------------- the drawer */

  function showDrawerProp() {
    const prop = document.getElementById('drawer-open');
    if (prop) prop.hidden = secrets.foundCount(held) === 0;
  }

  function openDrawer() {
    const box = document.getElementById('drawer-dialog');
    if (!box) return;
    render();
    if (typeof box.showModal === 'function' && !box.open) box.showModal();
  }

  function render() {
    const body = document.getElementById('drawer-body');
    if (!body) return;
    body.textContent = '';

    const head = document.createElement('p');
    head.className = 'drawer-note';
    const total = secrets.SECRETS.length;
    const got = secrets.foundCount(held);
    head.textContent = got + ' of ' + total + ' found. ' + (secrets.chapterOpen(held)
      ? 'The drawer is open, and the chapter in it is on the map.'
      : 'Three of them are parts. All three and the drawer comes open properly.');
    body.appendChild(head);

    const list = document.createElement('ul');
    list.className = 'drawer-list';
    for (const row of secrets.board(held)) {
      const li = document.createElement('li');
      li.className = 'drawer-row' + (row.found ? ' is-found' : '');
      const name = document.createElement('p');
      name.className = 'drawer-name';
      name.textContent = row.found ? row.name : 'Not found yet';
      const line = document.createElement('p');
      line.className = 'drawer-line';
      line.textContent = row.line;
      li.append(name, line);
      if (row.prize) {
        const prize = document.createElement('p');
        prize.className = 'drawer-prize';
        prize.textContent = row.prize.kind === 'coins'
          ? 'Paid ' + row.prize.amount + ' coins.'
          : row.prize.kind === 'hat'
            ? 'There was a hat in it.'
            : 'A part nobody sells.';
        li.appendChild(prize);
      }
      list.appendChild(li);
    }
    body.appendChild(list);
  }

  /* --------------------------------------------------------------- wiring */

  function init() {
    load();
    registerHat();
    showDrawerProp();

    /* The found parts join the bench, and the drawer's chapter joins the map. */
    app.setExtraUnlocked(function () { return secrets.partsFound(held); });
    if (typeof app.setChapterGate === 'function') {
      app.setChapterGate(function (chapter) {
        return !!chapter && chapter.secret && secrets.chapterOpen(held);
      });
    }
    app.on('run', onRun);

    const open = document.getElementById('drawer-open');
    if (open) open.addEventListener('click', openDrawer);
    const box = document.getElementById('drawer-dialog');
    if (box) {
      for (const shut of box.querySelectorAll('[data-close]')) {
        shut.addEventListener('click', function () { box.close(); });
      }
    }

    watchSign();
    watchName();
    render();

    ns.secretsUi = {
      found: function (id) { return found(id); },
      has: function (id) { return secrets.has(held, id); },
      count: function () { return secrets.foundCount(held); },
      open: openDrawer,
      chapterOpen: function () { return secrets.chapterOpen(held); },
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
