/*
 * Splice: settings. Volume, how things look, and the keyboard.
 *
 * Three groups, kept in one small store so the rest of the game can ask rather than
 * keep its own copy:
 *   - Sound: the sound and music switches and their volume sliders. They are the
 *     controls js/app.js already wires to js/audio.js, which owns the gain nodes;
 *     they just live on this screen now, so this file leaves them alone.
 *   - Seeing: colour-safe glows, for players who find red and green hard to tell
 *     apart, and calmer effects, which stops the shake and the bursts of pixels.
 *   - Keys: single-key shortcuts for everything on the bench, which can be turned
 *     off, because a stray key press should never cost a player their work.
 *
 * The top half is pure (no window, no document) so the tests can load it in Node.
 * mount() wires the screen once the page is up.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'splice.settings.v1';

  const DEFAULTS = Object.freeze({
    colourSafe: false,
    calm: false,
    shortcuts: true,
    /* The stations lab, while it is being built: off until it is the only lab. */
    newLab: false,
  });

  /* Keep only known keys, of the right type. Anything else falls back to the default. */
  function normalise(raw) {
    const out = Object.assign({}, DEFAULTS);
    if (!raw || typeof raw !== 'object') return out;
    for (const key of Object.keys(DEFAULTS)) {
      if (typeof raw[key] === typeof DEFAULTS[key]) out[key] = raw[key];
    }
    return out;
  }

  /*
   * The glow colours, normal and colour-safe. In the colour-safe set no two can be
   * confused under the common kinds of colour blindness: green becomes sky blue, red
   * becomes orange (blue against orange is the pair that survives every common kind),
   * yellow stays a bright lemon, cyan becomes near white, and blue becomes a dark
   * grape, which keeps its distance from the sky blue green turns into.
   */
  const GLOWS = {
    normal:     { green: 'green', red: 'coral',  yellow: 'lemon', cyan: 'cyan',  blue: 'sky'   },
    colourSafe: { green: 'sky',   red: 'orange', yellow: 'lemon', cyan: 'white', blue: 'grape' },
  };

  /*
   * Every shortcut, in the order the key guide lists them. `action` names a function
   * the app supplies; `keys` are KeyboardEvent.key values; `help` is the guide's line.
   * Single keys only fire with no modifier held and never while typing in a field.
   */
  const SHORTCUTS = [
    { action: 'run',      keys: ['r', 'R'],          label: 'R',       help: 'Run the circuit' },
    { action: 'undo',     keys: ['u', 'U'],          label: 'U',       help: 'Undo the last change' },
    { action: 'part',     keys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], label: '1 to 9',
      help: 'Add the first, second, third... part you can use, at the marker' },
    { action: 'markLeft', keys: ['['],               label: '[',       help: 'Move the marker one gap left' },
    { action: 'markRight', keys: [']'],              label: ']',       help: 'Move the marker one gap right' },
    { action: 'strip',    keys: ['c', 'C'],          label: 'C',       help: 'Jump to your construct' },
    { action: 'palette',  keys: ['p', 'P'],          label: 'P',       help: 'Jump to the parts' },
    { action: 'map',      keys: ['m', 'M'],          label: 'M',       help: 'Go to the map' },
    { action: 'labbook',  keys: ['l', 'L'],          label: 'L',       help: 'Open or close the lab book' },
    { action: 'settings', keys: [',', 'o', 'O'],     label: 'O or ,',  help: 'Open or close these settings' },
    { action: 'profile',  keys: ['y', 'Y'],          label: 'Y',       help: 'Open or close your profile: players and save files' },
  ];

  /* Keys that work on the bench without the shortcuts, listed in the guide too. */
  const BUILT_IN = [
    { label: 'Tab',                 help: 'Move between controls' },
    { label: 'Enter or Space',      help: 'Press the control in focus' },
    { label: 'Left and Right',      help: 'Move the block in focus along the construct' },
    { label: 'Shift and arrows',    help: 'Take in more blocks either side' },
    { label: 'Shift and click',     help: 'Take in every block up to the one you click' },
    { label: 'Drag a block',        help: 'Move it, or the whole stretch, to another gap' },
    { label: 'Ctrl or Cmd with C, X, V', help: 'Copy, cut and paste the blocks in hand' },
    { label: 'Ctrl or Cmd with D',  help: 'Duplicate the blocks in hand' },
    { label: 'Ctrl or Cmd with A',  help: 'Take in the whole construct' },
    { label: 'Ctrl or Cmd with Z',  help: 'Step back, and with Shift step forward' },
    { label: 'Delete or Backspace', help: 'Take out the block in focus' },
    { label: 'Escape',              help: 'Open these settings, or close whatever is open' },
  ];

  /* Which shortcut a key event is, or null. Pure: takes the fields it needs. */
  function shortcutFor(event, settings) {
    if (!settings.shortcuts) return null;
    if (event.metaKey || event.ctrlKey || event.altKey) return null;
    const tag = (event.targetTag || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return null;
    for (const s of SHORTCUTS) {
      if (s.keys.indexOf(event.key) >= 0) {
        const n = s.action === 'part' ? Number(event.key) : null;
        return { action: s.action, n: n };
      }
    }
    return null;
  }

  function load(storage) {
    try {
      const text = storage && storage.getItem(STORAGE_KEY);
      return normalise(text ? JSON.parse(text) : null);
    } catch (e) {
      return normalise(null);
    }
  }

  function save(storage, settings) {
    try {
      if (storage) storage.setItem(STORAGE_KEY, JSON.stringify(normalise(settings)));
    } catch (e) {
      /* private mode or full storage: settings last for this visit only */
    }
  }

  /* ================================================================= the screen */

  let current = normalise(null);
  let deps = null;
  let el = {};
  let open = false;
  let opener = null;

  function get() {
    return Object.assign({}, current);
  }

  /* Apply the look settings to the page: the classes, the glow colours, the art. */
  function applyLook() {
    const doc = root.document;
    const html = doc.documentElement;
    html.classList.toggle('colour-safe', current.colourSafe);
    html.classList.toggle('calm', current.calm);
    html.classList.toggle('no-shortcuts', !current.shortcuts);
    html.classList.toggle('new-lab', current.newLab);
    const pixel = root.Splice && root.Splice.pixel;
    if (pixel && pixel.setColourSafe) pixel.setColourSafe(current.colourSafe);
    if (pixel && pixel.setCalm) pixel.setCalm(current.calm);
    doc.dispatchEvent(new root.CustomEvent('splice:settings', { detail: get() }));
  }

  function set(key, value) {
    current = normalise(Object.assign({}, current, { [key]: value }));
    save(root.localStorage, current);
    applyLook();
    render();
  }

  function render() {
    if (!el.root) return;
    el.colourSafe.setAttribute('aria-pressed', String(current.colourSafe));
    el.colourSafe.querySelector('.toggle-state').textContent = current.colourSafe ? 'On' : 'Off';
    el.calm.setAttribute('aria-pressed', String(current.calm));
    el.calm.querySelector('.toggle-state').textContent = current.calm ? 'On' : 'Off';
    el.shortcuts.setAttribute('aria-pressed', String(current.shortcuts));
    el.shortcuts.querySelector('.toggle-state').textContent = current.shortcuts ? 'On' : 'Off';
    if (el.newLab) {
      el.newLab.setAttribute('aria-pressed', String(current.newLab));
      el.newLab.querySelector('.toggle-state').textContent = current.newLab ? 'On' : 'Off';
    }
    el.keys.classList.toggle('is-off', !current.shortcuts);
  }

  function renderKeys() {
    const rows = SHORTCUTS.map(function (s) { return { label: s.label, help: s.help, shortcut: true }; })
      .concat(BUILT_IN.map(function (b) { return { label: b.label, help: b.help, shortcut: false }; }));
    el.keys.textContent = '';
    for (const r of rows) {
      const dt = root.document.createElement('dt');
      const kbd = root.document.createElement('kbd');
      kbd.textContent = r.label;
      dt.appendChild(kbd);
      const dd = root.document.createElement('dd');
      dd.textContent = r.help;
      if (r.shortcut) { dt.className = 'is-shortcut'; dd.className = 'is-shortcut'; }
      el.keys.appendChild(dt);
      el.keys.appendChild(dd);
    }
  }

  function show() {
    if (open) return;
    open = true;
    opener = root.document.activeElement;
    el.root.hidden = false;
    el.button.setAttribute('aria-expanded', 'true');
    render();
    el.close.focus();
    if (deps && deps.onOpen) deps.onOpen();
  }

  function hide() {
    if (!open) return;
    open = false;
    el.root.hidden = true;
    el.button.setAttribute('aria-expanded', 'false');
    if (opener && opener.focus && root.document.contains(opener)) opener.focus();
    else el.button.focus();
  }

  function toggle() {
    if (open) hide();
    else show();
  }

  /* Keep Tab inside the dialogue while it is open. */
  function trapTab(event) {
    if (!open || event.key !== 'Tab') return;
    const items = el.dialog.querySelectorAll('button:not([disabled]), input:not([disabled]):not([hidden])');
    const list = Array.prototype.filter.call(items, function (n) { return n.offsetParent !== null; });
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && root.document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && root.document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  function onKey(event) {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      hide();
      return;
    }
    trapTab(event);
    const target = event.target;
    const hit = shortcutFor({
      key: event.key, metaKey: event.metaKey, ctrlKey: event.ctrlKey, altKey: event.altKey,
      targetTag: target && target.tagName,
    }, current);
    if (!hit) return;
    /* Inside the settings only the settings key works, so nothing changes behind it. */
    if (open && hit.action !== 'settings') return;
    /* The lab book handles its own L key, and blocks everything else while open. */
    if (hit.action === 'labbook') return;
    if (deps && deps.blocked && deps.blocked() && hit.action !== 'settings') return;
    if (hit.action === 'settings') { event.preventDefault(); toggle(); return; }
    const fn = deps && deps.actions && deps.actions[hit.action];
    if (!fn) return;
    event.preventDefault();
    fn(hit.n);
  }

  /*
   * Wire the screen. `d.actions` maps each shortcut's action name to a function;
   * `d.blocked()` says when shortcuts should hold off (the title card, the lab book).
   */
  function mount(d) {
    deps = d || {};
    const doc = root.document;
    const id = function (x) { return doc.getElementById(x); };
    el = {
      root: id('settings'), dialog: id('settings-dialog'), veil: id('settings-veil'),
      button: id('settings-open'), close: id('settings-close'),
      colourSafe: id('set-colour-safe'), calm: id('set-calm'), shortcuts: id('set-shortcuts'),
      newLab: id('set-new-lab'),
      keys: id('set-keys'),
    };
    if (!el.root) return;

    current = load(root.localStorage);
    applyLook();
    renderKeys();

    el.button.addEventListener('click', toggle);
    el.close.addEventListener('click', hide);
    el.veil.addEventListener('click', hide);
    el.colourSafe.addEventListener('click', function () { set('colourSafe', !current.colourSafe); });
    el.calm.addEventListener('click', function () { set('calm', !current.calm); });
    el.shortcuts.addEventListener('click', function () { set('shortcuts', !current.shortcuts); });
    if (el.newLab) el.newLab.addEventListener('click', function () { set('newLab', !current.newLab); });

    doc.addEventListener('keydown', onKey);
    render();

    /* Label the first nine usable parts with their number keys, as the palette redraws. */
    const palette = id('palette');
    if (palette && root.MutationObserver) {
      const stamp = function () {
        const usable = palette.querySelectorAll('.part:not([disabled])');
        palette.querySelectorAll('.part[data-key]').forEach(function (n) { n.removeAttribute('data-key'); });
        for (let i = 0; i < usable.length && i < 9; i++) usable[i].setAttribute('data-key', String(i + 1));
      };
      new root.MutationObserver(stamp).observe(palette, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
      stamp();
    }
  }

  const api = {
    STORAGE_KEY: STORAGE_KEY,
    DEFAULTS: DEFAULTS,
    GLOWS: GLOWS,
    SHORTCUTS: SHORTCUTS,
    BUILT_IN: BUILT_IN,
    normalise: normalise,
    shortcutFor: shortcutFor,
    load: load,
    save: save,
    get: get,
    set: set,
    mount: mount,
    open: show,
    close: hide,
    isOpen: function () { return open; },
  };

  root.Splice = root.Splice || {};
  root.Splice.settings = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
