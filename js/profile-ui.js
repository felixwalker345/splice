/*
 * Splice: the profile panel. Who is playing, how far they have got, the other players
 * on this computer, and a save file to take away or bring back.
 *
 * Self-contained on purpose: it builds its own markup, so the bench (or a lab scene
 * built around it) only has to give it somewhere to live.
 *
 *   Splice.profileUI.mount(container)  draw it inside container, always on show
 *   Splice.profileUI.open() / close()  with no container it is a dialog over the game
 *   Splice.profileUI.isOpen()
 *   Splice.profileUI.activeName()      the name of whoever is playing
 *
 * Any element with data-open-profile opens it, so a lab scene can make anything a door
 * to it (a coat hook, a locker, a name badge). The header's Profile button is one.
 * Y opens it too, unless single-key shortcuts are off (see js/settings.js).
 *
 * The bookkeeping is all in js/profiles.js. Switching player or loading a save reloads
 * the page, because every part of the game reads its own save when it starts.
 */
(function () {
  'use strict';

  const ns = (globalThis.Splice = globalThis.Splice || {});
  const model = ns.profiles;
  if (!model || typeof document === 'undefined') return;

  function storage() {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  }

  const store = storage();
  function now() { return new Date().toISOString(); }

  let root = null;      /* the outer element: a dialog shell, or the host's container */
  let body = null;      /* where the panel is drawn */
  let asDialog = true;
  let open = false;
  let opener = null;
  let pending = null;   /* a save file read and waiting for the player to say where it goes */
  let confirming = null; /* the id of a player whose Delete has been pressed once */
  let notice = '';

  /* ------------------------------------------------------------ helpers */

  function make(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function button(text, cls, onClick) {
    const b = make('button', 'btn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function starsMax() {
    const lessons = ns.lessons;
    return lessons ? lessons.LESSONS.length * lessons.STARS_PER_LESSON : null;
  }

  function summaryOf(id) {
    return model.summarise(model.dataOf(store, id), {
      ranks: ns.ranks, achievements: ns.achievements, creature: ns.creature, starsMax: starsMax(),
    });
  }

  function out(n, max) { return max ? n + ' / ' + max : String(n); }

  function portrait(sum, big) {
    const view = ns.creatureView;
    const box = make('div', 'prof-portrait' + (big ? ' is-big' : ''));
    if (!view || !view.drawPortrait) return box;
    const canvas = make('canvas');
    canvas.width = view.PORTRAIT.w;
    canvas.height = view.PORTRAIT.h;
    canvas.setAttribute('aria-hidden', 'true');
    box.appendChild(canvas);
    try {
      view.drawPortrait(canvas, sum.mascot, 0, {
        still: true,
        hat: sum.mascot ? sum.hat : null,
        ghost: !sum.mascot,
      });
    } catch (e) { /* a creature the view cannot draw: leave the water empty */ }
    if (!sum.mascot) box.appendChild(make('span', 'prof-none', 'No creature grown yet'));
    return box;
  }

  /*
   * The player's scientist, and pet, standing on a strip of lab floor. Other players'
   * looks are read from their own saved keys, so everyone on the list is recognisable.
   */
  function scientist(id, big) {
    const L = ns.look, view = ns.lookView;
    const box = make('div', 'prof-me' + (big ? ' is-big' : ''));
    if (!L || !view) return box;
    const data = id ? model.dataOf(store, id) : null;
    let look = null;
    try { look = data && data[L.KEY] ? JSON.parse(data[L.KEY]) : L.load(store); } catch (e) { look = null; }
    look = L.normalise(look);
    const c = make('canvas');
    c.width = 52; c.height = 54;
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', 'Their scientist');
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3e2731';
    ctx.fillRect(0, 0, 52, 54);
    if (view.tilesImg) for (let x = 0; x < 3; x++) ctx.drawImage(view.tilesImg, x * 24, 0, 24, 24, x * 24 - 10, 30, 24, 24);
    ctx.fillStyle = 'rgba(24,20,37,0.35)';
    ctx.fillRect(4, 51, 20, 2);
    view.draw(ctx, look, 'down', 0, 2, 5, 1, true);
    box.appendChild(c);
    return box;
  }

  function stats(sum) {
    const list = make('dl', 'prof-stats');
    const rows = [
      ['Rank', sum.rank || '-'],
      ['Experience', sum.xp + ' XP'],
      ['Stars', out(sum.stars, sum.starsMax)],
      ['Achievements', out(sum.achievements, sum.achievementsMax)],
      ['Creatures', out(sum.creatures, sum.creaturesMax)],
      ['On the shelf', String(sum.kept)],
    ];
    for (const r of rows) {
      const wrap = make('div', 'prof-stat');
      wrap.appendChild(make('dt', '', r[0]));
      wrap.appendChild(make('dd', '', r[1]));
      list.appendChild(wrap);
    }
    return list;
  }

  function when(iso) {
    if (!iso) return 'Not played yet';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return 'Last played ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function tell(text) {
    notice = text || '';
    render();
  }

  function reload() {
    globalThis.location.reload();
  }

  /* ------------------------------------------------------------ actions */

  function switchTo(id) {
    const got = model.switchTo(store, id, now());
    if (!got.ok) return tell(model.REASONS[got.reason]);
    reload();
  }

  function removePlayer(id) {
    if (confirming !== id) {
      confirming = id;
      return render();
    }
    confirming = null;
    const got = model.remove(store, id);
    tell(got.ok ? 'Deleted.' : model.REASONS[got.reason]);
  }

  function addPlayer(name) {
    const got = model.create(store, name, now());
    if (!got.ok) return tell(model.REASONS[got.reason]);
    tell(got.profile.name + ' has a bench now. Press Play to switch to them.');
  }

  function exportSave() {
    const me = model.active(store);
    const text = model.exportFile(store, me.id, now());
    const name = model.fileName(me.name, now());
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = make('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      tell('Saved as ' + name + '. Keep it somewhere safe; Load save brings it back.');
    } catch (e) {
      tell('The browser would not save the file.');
    }
  }

  function pickFile(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    if (file.size > 2000000) return tell(model.REASONS.big);
    const reader = new FileReader();
    reader.onload = function () {
      const got = model.parseFile(String(reader.result));
      if (!got.ok) {
        pending = null;
        return tell(model.REASONS[got.reason]);
      }
      pending = got;
      tell('');
    };
    reader.onerror = function () { tell(model.REASONS.unreadable); };
    reader.readAsText(file);
  }

  function loadAsNew() {
    const got = model.create(store, pending.name, now(), pending.data);
    pending = null;
    if (!got.ok) return tell(model.REASONS[got.reason]);
    switchTo(got.profile.id);
  }

  function loadOverMine() {
    const got = model.replaceActive(store, pending.data);
    pending = null;
    if (!got.ok) return tell(model.REASONS[got.reason]);
    reload();
  }

  /* ------------------------------------------------------------ drawing */

  function renderMe(me) {
    const sum = summaryOf(me.id);
    const card = make('section', 'prof-card is-me');
    card.setAttribute('aria-label', 'Playing as ' + me.name);
    const side = make('div', 'prof-side');
    side.appendChild(ns.look ? scientist(me.id, true) : portrait(sum, true));
    if (ns.creator) {
      side.appendChild(button('Change your look', 'prof-look', function () {
        close();
        ns.creator.open({});
      }));
    }
    card.appendChild(side);

    const words = make('div', 'prof-words');
    const head = make('div', 'prof-name-row');
    const label = make('label', 'prof-label', 'Playing as');
    label.htmlFor = 'prof-name';
    const name = make('input', 'prof-name');
    name.id = 'prof-name';
    name.value = me.name;
    name.maxLength = model.NAME_MAX;
    name.autocomplete = 'off';
    name.spellcheck = false;
    const commit = function () {
      const was = model.active(store).name;
      model.rename(store, me.id, name.value);
      const is = model.active(store).name;
      name.value = is;
      if (is !== was) {
        document.dispatchEvent(new CustomEvent('splice:profile', { detail: { name: is } }));
        tell('Renamed to ' + is + '.');
      }
    };
    name.addEventListener('change', commit);
    name.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); name.blur(); }
    });
    head.appendChild(label);
    head.appendChild(name);
    words.appendChild(head);
    words.appendChild(stats(sum));

    const save = make('div', 'prof-row');
    save.appendChild(button('Download save', '', exportSave));
    const fileInput = make('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.hidden = true;
    fileInput.addEventListener('change', function () { pickFile(fileInput); });
    save.appendChild(fileInput);
    save.appendChild(button('Load save', '', function () { fileInput.click(); }));
    words.appendChild(save);
    words.appendChild(make('p', 'hint-line',
      'Progress lives in this browser. Download a save now and then, so clearing it cannot lose anything.'));
    card.appendChild(words);
    return card;
  }

  function renderPending(me) {
    const box = make('section', 'prof-pending');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Load a save file');
    box.appendChild(make('p', '', 'This save belongs to ' + pending.name + '. Where should it go?'));
    const sum = model.summarise(pending.data, { ranks: ns.ranks, achievements: ns.achievements, creature: ns.creature, starsMax: starsMax() });
    box.appendChild(make('p', 'hint-line', (sum.rank || 'Undergrad') + ', ' + sum.xp + ' XP, ' + sum.stars + ' stars.'));
    const row = make('div', 'prof-row');
    const full = model.ensure(store).profiles.length >= model.MAX_PROFILES;
    const asNew = button('Add as a new player', 'btn-run', loadAsNew);
    asNew.disabled = full;
    row.appendChild(asNew);
    row.appendChild(button('Replace ' + me.name + '’s progress', '', loadOverMine));
    row.appendChild(button('Cancel', 'btn-quiet', function () { pending = null; tell(''); }));
    box.appendChild(row);
    if (full) box.appendChild(make('p', 'hint-line', model.REASONS.full));
    return box;
  }

  function renderOthers(index) {
    const wrap = make('section', 'prof-others');
    wrap.appendChild(make('h3', '', 'Other players on this computer'));
    const list = make('ul', 'prof-list');
    for (const p of index.profiles) {
      if (p.id === index.active) continue;
      const sum = summaryOf(p.id);
      const li = make('li', 'prof-card');
      li.appendChild(ns.look ? scientist(p.id, false) : portrait(sum, false));
      const words = make('div', 'prof-words');
      words.appendChild(make('p', 'prof-who', p.name));
      words.appendChild(make('p', 'hint-line',
        (sum.rank || 'Undergrad') + ' \u00b7 ' + sum.stars + ' \u2605'));
      li.title = when(p.played);
      const row = make('div', 'prof-row');
      row.appendChild(button('Play', 'is-go', function () { switchTo(p.id); }));
      row.appendChild(button(confirming === p.id ? 'Sure? Delete' : 'Delete', 'btn-quiet' + (confirming === p.id ? ' is-danger' : ''),
        function () { removePlayer(p.id); }));
      words.appendChild(row);
      li.appendChild(words);
      list.appendChild(li);
    }
    if (!list.children.length) {
      wrap.appendChild(make('p', 'hint-line', 'Nobody else yet. Add a player so someone else can have their own bench.'));
    } else {
      wrap.appendChild(list);
    }
    if (index.profiles.length < model.MAX_PROFILES) {
      const form = make('form', 'prof-row prof-add');
      const input = make('input', 'prof-name');
      input.placeholder = 'New player’s name';
      input.maxLength = model.NAME_MAX;
      input.setAttribute('aria-label', 'New player’s name');
      form.appendChild(input);
      const go = make('button', 'btn', 'Add a player');
      go.type = 'submit';
      form.appendChild(go);
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        addPlayer(input.value);
      });
      wrap.appendChild(form);
    }
    return wrap;
  }

  function render() {
    if (!body) return;
    const index = model.ensure(store, now());
    const me = index.profiles.find(function (p) { return p.id === index.active; });
    const focused = document.activeElement && body.contains(document.activeElement) ? document.activeElement.id : null;
    body.textContent = '';
    body.appendChild(renderMe(me));
    if (pending) body.appendChild(renderPending(me));
    const said = make('p', 'prof-notice');
    said.setAttribute('aria-live', 'polite');
    said.textContent = notice;
    body.appendChild(said);
    body.appendChild(renderOthers(index));
    if (focused) {
      const again = document.getElementById(focused);
      if (again) again.focus();
    }
  }

  /* ------------------------------------------------------------ the shell */

  function buildDialog() {
    const shell = make('div', 'profile');
    shell.id = 'profile';
    shell.hidden = true;
    const veil = make('div', 'labbook-veil');
    veil.addEventListener('click', close);
    const dialog = make('div', 'profile-dialog panel warm-panel');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'profile-h');
    const head = make('header', 'settings-head');
    const h = make('h2', '', 'Profile');
    h.id = 'profile-h';
    head.appendChild(h);
    head.appendChild(button('Close', 'btn-quiet', close));
    dialog.appendChild(head);
    body = make('div', 'profile-body');
    dialog.appendChild(body);
    shell.appendChild(veil);
    shell.appendChild(dialog);
    document.body.appendChild(shell);
    return shell;
  }

  function openPanel() {
    if (!asDialog) {
      render();
      return;
    }
    if (open) return;
    opener = document.activeElement;
    open = true;
    notice = '';
    pending = null;
    confirming = null;
    root.hidden = false;
    render();
    syncButtons();
    const first = root.querySelector('input, button');
    if (first) first.focus();
  }

  function close() {
    if (!asDialog || !open) return;
    open = false;
    root.hidden = true;
    syncButtons();
    if (opener && opener.focus) opener.focus();
  }

  function syncButtons() {
    document.querySelectorAll('[data-open-profile]').forEach(function (b) {
      b.setAttribute('aria-expanded', String(open));
    });
  }

  /* Draw it inside a container the host provides, or (with none) as a dialog. */
  function mount(container) {
    if (container) {
      if (root && asDialog) root.remove();
      asDialog = false;
      open = true;
      root = container;
      body = make('div', 'profile-body is-inline');
      container.textContent = '';
      container.appendChild(body);
    } else if (!root) {
      asDialog = true;
      root = buildDialog();
    }
    render();
  }

  /* ------------------------------------------------------------ title card and keys */

  /* "Playing as Felix" on the title card, with a way to change who that is. */
  function stampTitle() {
    const card = document.querySelector('.title-card');
    if (!card) return;
    let line = document.getElementById('title-player');
    if (!line) {
      line = make('p', 'title-player');
      line.id = 'title-player';
      const start = document.getElementById('title-start');
      card.insertBefore(line, start || null);
    }
    line.textContent = '';
    line.appendChild(document.createTextNode('Playing as ' + model.active(store).name + ' '));
    const change = make('button', 'btn btn-quiet title-switch', 'Change');
    change.type = 'button';
    change.setAttribute('data-open-profile', '');
    line.appendChild(change);
  }

  /* Escape closes it. Y opens it, through the shortcuts in js/settings.js. */
  function onKey(e) {
    if (e.key === 'Escape' && open && asDialog) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  function init() {
    if (!store) return; /* no storage, no profiles: the game still plays */
    model.ensure(store, now());
    mount(null);
    stampTitle();
    document.addEventListener('click', function (e) {
      const t = e.target && e.target.closest ? e.target.closest('[data-open-profile]') : null;
      if (!t) return;
      e.preventDefault();
      /* The title card's own Change button should not also start the game. */
      e.stopPropagation();
      if (open && asDialog) close();
      else openPanel();
    }, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('splice:profile', stampTitle);
    /* The coat hook in the walkable lab opens it by name (js/actions.js). */
    if (ns.actions) {
      ns.actions.register('profile-open', function () {
        if (open && asDialog) close();
        else openPanel();
      });
    }
  }

  ns.profileUI = {
    mount: mount,
    open: openPanel,
    close: close,
    isOpen: function () { return open && asDialog; },
    activeName: function () { return store ? model.active(store).name : null; },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
