/*
 * Splice: making your scientist. Name, skin, hair, hair colour, coat and pet, with a
 * live preview of them turning on the spot. Opens on the first Start for a new player,
 * and again from the profile (Change your look) or the coat hook.
 *
 *   Splice.creator.needed()        true when this player has never chosen a look
 *   Splice.creator.open({first, then})   show it; then() runs after Into the lab
 *
 * The look is saved with js/look.js; the name goes through js/profiles.js. Both
 * announce themselves ('splice:look', 'splice:profile') so the room and the nameplate
 * redraw straight away.
 */
(function () {
  'use strict';
  const root = globalThis;
  const doc = root.document;
  const S = (root.Splice = root.Splice || {});
  if (!doc || !S.look) return;
  const L = S.look;

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  const store = storage();

  let dialog = null, preview = null, pctx = null, nameInput = null, groups = {};
  let look = null, then = null, anim = 0, raf = 0, first = false;

  function make(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  /* ------------------------------------------------------------ the preview */

  const TURN = ['down', 'right', 'up', 'left'];
  /* Where in assets/world/ground-main.png the preview's floor is cut from (bare boards). */
  const FLOOR = { x: 24, y: 150 };
  function drawPreview(t) {
    if (!pctx || !S.lookView || !S.worldArt) return;
    /* The lab's own floorboards, at the world pixel: the scientist stands where they will walk. */
    const floor = S.lookView.floorImg;
    pctx.imageSmoothingEnabled = false;
    pctx.fillStyle = '#3e2731';
    pctx.fillRect(0, 0, preview.width, preview.height);
    if (floor) pctx.drawImage(floor, FLOOR.x, FLOOR.y, preview.width, preview.height, 0, 0, preview.width, preview.height);
    pctx.save();
    pctx.translate(24, 21);   // the old 96 by 84 stage, centred
    const dir = TURN[Math.floor(t / 1.6) % 4];
    const frame = Math.floor(t / 0.14) % 4;
    pctx.fillStyle = 'rgba(24,20,37,0.4)';
    pctx.fillRect(25, 70, 22, 3); pctx.fillRect(27, 69, 18, 5);
    S.lookView.draw(pctx, look, dir, frame, 24, 24, 1, false);
    const pr = L.petRow(look);
    if (pr >= 0 && S.lookView.drawnPet(pctx, L.normalise(look).pet, 64, 72)) {
      pctx.fillStyle = 'rgba(24,20,37,0.4)';
      pctx.fillRect(56, 70, 16, 3);
    } else if (pr >= 0) {
      S.lookView.pets(function (img) {
        pctx.fillStyle = 'rgba(24,20,37,0.4)';
        pctx.fillRect(56, 70, 16, 3);
        pctx.save();
        pctx.translate(24, 21);
        pctx.drawImage(img, (frame % 2) * 24, (pr + ['down', 'left', 'right', 'up'].indexOf(dir)) * 24, 24, 24, 52, 48, 24, 24);
        pctx.restore();
      });
    }
    pctx.restore();
  }

  function loop(ms) {
    if (!dialog || !dialog.open) { raf = 0; return; }
    const calm = doc.documentElement.classList.contains('calm');
    drawPreview(calm ? 0.2 : ms / 1000);
    raf = root.requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------ the choices */

  function iconCanvas(drawFn) {
    const c = make('canvas', 'creator-icon');
    c.width = 24; c.height = 24;
    c.setAttribute('aria-hidden', 'true');
    drawFn(c.getContext('2d'));
    return c;
  }

  function choice(key, item, inner) {
    const b = make('button', 'creator-pick');
    b.type = 'button';
    b.dataset.key = key; b.dataset.id = item.id;
    b.title = item.name;
    b.setAttribute('aria-label', item.name);
    if (inner) b.appendChild(inner);
    b.addEventListener('click', function () { set(key, item.id); });
    return b;
  }

  function swatch(key, item) {
    const s = make('span', 'creator-swatch');
    const i = key === 'hairColour' ? 1 : 0;     // hair is mostly its middle tones
    s.style.background = item.ramp[i];
    s.style.boxShadow = 'inset -4px -4px 0 ' + item.ramp[i + 1];
    return choice(key, item, s);
  }

  function row(label, key, items, build) {
    const g = make('div', 'creator-row');
    g.setAttribute('role', 'group');
    const h = make('span', 'creator-label', label);
    h.id = 'creator-' + key;
    g.setAttribute('aria-labelledby', h.id);
    const list = make('div', 'creator-picks');
    for (const item of items) list.appendChild(build(key, item));
    g.appendChild(h); g.appendChild(list);
    groups[key] = list;
    return g;
  }

  function refreshIcons() {
    // hair icons follow the chosen skin and hair colour
    for (const b of groups.hair.children) {
      const c = b.querySelector('canvas');
      const l = Object.assign({}, look, { hair: b.dataset.id });
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 24, 24);
      S.lookView.draw(ctx, l, 'down', 0, 0, 1, 1, false);
    }
  }

  function sync() {
    for (const key of Object.keys(groups)) {
      for (const b of groups[key].children) b.setAttribute('aria-pressed', String(b.dataset.id === look[key]));
    }
    refreshIcons();
  }

  function set(key, id) {
    look = L.normalise(Object.assign({}, look, { [key]: id }));
    sync();
    if (S.audio && S.audio.play) S.audio.play('press');
  }

  /* ------------------------------------------------------------ the dialog */

  function build() {
    dialog = make('dialog', 'creator warm-panel');
    dialog.setAttribute('aria-labelledby', 'creator-h');
    const head = make('div', 'creator-head');
    const h = make('h2', 'creator-title', 'Your scientist');
    h.id = 'creator-h';
    head.appendChild(h);
    head.appendChild(make('p', 'creator-sub', 'Who walks into the lab? You can change any of this later from the coat hook.'));
    dialog.appendChild(head);

    const body = make('div', 'creator-body');
    const stage = make('div', 'creator-stage');
    preview = make('canvas', 'creator-preview');
    /* 144 by 126 art px shown at 288 by 252: two CSS px an art pixel, the world pixel. */
    preview.width = 144; preview.height = 126;
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', 'Your scientist, turning on the spot');
    pctx = preview.getContext('2d');
    stage.appendChild(preview);
    const dice = make('button', 'btn btn-quiet creator-dice', 'Surprise me');
    dice.type = 'button';
    dice.addEventListener('click', function () { look = L.normalise(L.random()); sync(); });
    stage.appendChild(dice);
    body.appendChild(stage);

    const form = make('div', 'creator-form');
    const nameRow = make('div', 'creator-row');
    const nl = make('label', 'creator-label', 'Name');
    nl.htmlFor = 'creator-name';
    nameInput = make('input', 'creator-name');
    nameInput.id = 'creator-name';
    nameInput.autocomplete = 'off'; nameInput.spellcheck = false;
    nameInput.maxLength = (S.profiles && S.profiles.NAME_MAX) || 24;
    nameRow.appendChild(nl); nameRow.appendChild(nameInput);
    form.appendChild(nameRow);
    form.appendChild(row('Skin', 'skin', L.SKINS, swatch));
    form.appendChild(row('Hair', 'hair', L.HAIRS, function (key, item) {
      return choice(key, item, iconCanvas(function () {}));
    }));
    form.appendChild(row('Hair colour', 'hairColour', L.HAIR_COLOURS, swatch));
    form.appendChild(row('Coat', 'coat', L.COATS, swatch));
    form.appendChild(row('Pet', 'pet', L.PETS, function (key, item) {
      const wrap = make('span', 'creator-pet');
      if (item.id !== 'none') {
        const c = iconCanvas(function (ctx) {
          if (S.lookView.drawnPet(ctx, item.id, 12, 24, 24)) return;
          S.lookView.pets(function (img) {
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, 48, L.petRow({ pet: item.id }) * 24, 24, 24, 0, 0, 24, 24);
          });
        });
        wrap.appendChild(c);
      }
      wrap.appendChild(make('span', 'creator-pet-name', item.name));
      return choice(key, item, wrap);
    }));
    body.appendChild(form);
    dialog.appendChild(body);

    const foot = make('div', 'creator-foot');
    const go = make('button', 'btn btn-run creator-go', 'Into the lab');
    go.type = 'button';
    go.addEventListener('click', finish);
    foot.appendChild(go);
    dialog.appendChild(foot);
    dialog.addEventListener('cancel', function (e) {
      if (first) e.preventDefault();       // a new player has to pick, even if only Into the lab
    });
    dialog.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target === nameInput) { e.preventDefault(); go.focus(); }
    });
    doc.body.appendChild(dialog);
  }

  function finish() {
    L.save(store, look);
    const profiles = S.profiles;
    if (profiles && store) {
      const me = profiles.active(store);
      if (me && nameInput.value.trim() && nameInput.value.trim() !== me.name) {
        profiles.rename(store, me.id, nameInput.value);
        doc.dispatchEvent(new CustomEvent('splice:profile', { detail: { name: profiles.active(store).name } }));
      }
    }
    doc.dispatchEvent(new CustomEvent('splice:look', { detail: { look: look } }));
    dialog.close();
    const next = then; then = null;
    if (next) next();
  }

  function needed() { return !L.load(store); }

  function open(opts) {
    const o = opts || {};
    if (!dialog) build();
    first = !!o.first;
    then = o.then || null;
    look = L.load(store) || L.normalise(L.DEFAULT);
    const me = S.profiles && store ? S.profiles.active(store) : null;
    nameInput.value = me ? me.name : '';
    sync();
    /* A save from before the creator existed: say why it is here, not "who walks in". */
    const stars = S.app && S.app.stars ? S.app.stars() : {};
    const returning = first && Object.keys(stars).some(function (id) { return stars[id] > 0; });
    const sub = dialog.querySelector('.creator-sub');
    if (sub) {
      sub.textContent = returning
        ? 'New: choose how you look. Change it any time at the coat hook.'
        : 'Who walks into the lab? You can change any of this later from the coat hook.';
    }
    if (!dialog.open) dialog.showModal();
    nameInput.focus();
    nameInput.select();
    if (!raf) raf = root.requestAnimationFrame(loop);
  }

  // the floor under the preview: a patch of the lab's own floorboards
  if (S.worldArt && S.worldArt.sheets['ground-main']) {
    const t = new root.Image();
    t.onload = function () { if (S.lookView) S.lookView.floorImg = t; };
    t.src = S.worldArt.sheets['ground-main'];
  }

  S.creator = { open: open, needed: needed, current: function () { return L.load(store) || L.normalise(L.DEFAULT); } };
})();
