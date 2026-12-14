/*
 * Splice: the scrapbook on screen (the rules are in js/scrapbook.js).
 *
 * The camera: when something worth remembering happens, the game photographs its own
 * screen. Out in the world that is the walk-around canvas, cropped round you; at the
 * bench it is your cell under the slide, painted in the colour it glowed (the cell
 * sprite, js/cell-paint.js, with a procedural glow: rule 3). The photo is shrunk to a
 * small JPEG and written into the book with a caption in your own voice.
 *
 * The book sits on the shelf in your college room. It opens as two pages of paper with
 * taped-in photos, turns with a page sound, and the photos yellow as the days go by.
 *
 * Moments come from events other modules already fire, and a few one-liners added
 * for this: 'splice:result' (first glow, promotions), 'splice:culture', 'splice:prospect',
 * 'splice:friend', 'splice:relit', 'splice:postcard', 'splice:quest', festival days (polled),
 * 'splice:rivalry' (the glow-off), 'splice:arc' (the open day), 'splice:terrarium-bottle'
 * (a new strain bottled), 'splice:genome' (a written genome that divides) and
 * 'splice:graduated'.
 *
 * The seam, for the ending and anything else:
 *   Splice.scrapbook.memories()          oldest first: { id, kind, title, line, when, day, image }
 *   Splice.scrapbook.montage({ onDone }) the photos one by one, full screen
 *   Splice.scrapbook.open()              the book
 *   Splice.scrapbook.keep(kind, key, vars)  keep a moment by hand
 *
 * Browser only; nothing here is load-bearing for the rest of the game.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const M = S.scrapbookModel;
  if (!doc || !M) return;

  const PHOTO_W = 240;
  const PHOTO_H = 180;

  let record = M.sanitise(null);
  let lastRun = null;

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }
  function load() {
    const s = store();
    try { record = M.sanitise(s ? JSON.parse(s.getItem(M.KEY) || 'null') : null); }
    catch (e) { record = M.sanitise(null); }
  }
  function save() {
    const s = store();
    if (!s) return;
    /* A full store: let photos go, oldest first, until the words fit. */
    for (let tries = 0; tries < 40; tries += 1) {
      try { s.setItem(M.KEY, JSON.stringify(record)); return; }
      catch (e) {
        const i = record.pages.findIndex(function (p) { return p.image; });
        if (i < 0) return;
        record.pages[i] = Object.assign({}, record.pages[i], { image: null });
      }
    }
  }

  function today() {
    if (S.farm && typeof S.farm.day === 'function') {
      try { return S.farm.day() || 1; } catch (e) { /* fall through */ }
    }
    return 1;
  }

  function el(tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function sound(kind) {
    const a = S.audio;
    if (a && typeof a.fidget === 'function') a.fidget(kind);
  }
  function calm() {
    return !!(S.pixel && S.pixel.reducedMotion && S.pixel.reducedMotion());
  }
  function cssVar(name, fallback) {
    try {
      const v = globalThis.getComputedStyle(doc.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }

  /* --------------------------------------------------------------- the camera */

  function shown(node) {
    return !!(node && !node.hidden && node.offsetParent !== null && node.width > 0);
  }
  function benchOpen() {
    const cols = doc.getElementById('columns');
    return !!(cols && !cols.hidden && cols.offsetParent !== null);
  }

  /* The walk-around world, cropped to 4:3 round the middle, where the camera keeps you. */
  function worldShot(ctx) {
    const src = doc.getElementById('world-canvas');
    if (!shown(src) || benchOpen()) return false;
    const want = PHOTO_W / PHOTO_H;
    let w = src.width, h = src.height;
    if (w / h > want) w = Math.round(h * want); else h = Math.round(w / want);
    /* Pull in a little, so you are a person in a place rather than a dot. */
    w = Math.round(w * 0.72); h = Math.round(h * 0.72);
    const x = Math.round((src.width - w) / 2), y = Math.round((src.height - h) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, x, y, w, h, 0, 0, PHOTO_W, PHOTO_H);
    return true;
  }

  function colourOfRun() {
    const fallback = 'green';
    if (!lastRun || !S.creature || typeof S.creature.describe !== 'function') return fallback;
    try {
      const c = S.creature.describe(lastRun.result, lastRun.construct);
      const name = c && (c.colour || (c.look && c.look.colour));
      return name && name !== 'none' && name !== 'mixed' ? name : fallback;
    } catch (e) { return fallback; }
  }

  /* The bench: your cell on a dark slide, glowing the colour it glowed. */
  function benchShot(ctx, colourName) {
    const name = colourName === 'amber' ? 'yellow' : colourName;
    const glow = cssVar('--reporter-' + name, cssVar('--reporter-green', 'lime'));
    const dark = cssVar('--ink', 'black');
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
    const cx = PHOTO_W / 2, cy = PHOTO_H / 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, 6, cx, cy, 96);
    halo.addColorStop(0, glow);
    halo.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
    ctx.restore();
    const cell = S.cellPaint && S.cellPaint.tinted ? S.cellPaint.tinted(glow) : null;
    if (cell && cell.width) {
      const s = Math.min(150 / cell.width, 110 / cell.height);
      const w = cell.width * s, h = cell.height * s;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(cell, cx - w / 2, cy - h / 2, w, h);
    }
    /* the slide's round field, vignetted */
    const v = ctx.createRadialGradient(cx, cy, 70, cx, cy, 130);
    v.addColorStop(0, 'transparent');
    v.addColorStop(1, dark);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, PHOTO_W, PHOTO_H);
    return true;
  }

  /* A photo as a data URL, or null if the screen will not give one up. */
  function snap(prefer) {
    try {
      const c = doc.createElement('canvas');
      c.width = PHOTO_W; c.height = PHOTO_H;
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      const ok = prefer === 'bench' ? benchShot(ctx, colourOfRun()) : (worldShot(ctx) || benchShot(ctx, colourOfRun()));
      if (!ok) return null;
      for (const q of [0.72, 0.55, 0.4]) {
        const url = c.toDataURL('image/jpeg', q);
        if (url.length <= M.IMAGE_MAX) return url;
      }
      return null;
    } catch (e) {
      return null; /* a tainted canvas or no canvas at all: the words still go in */
    }
  }

  /* ------------------------------------------------------------ keeping things */

  const queue = [];
  let busy = false;

  /*
   * Keep a moment. The photo is taken a beat later, so the glow has filled and the
   * scene has settled; anything already in the book is ignored before then.
   */
  function keep(kind, key, vars, prefer) {
    const k = key || kind;
    if (!M.KINDS[kind] || M.has(record, k) || queue.some(function (q) { return q.key === k; })) return false;
    queue.push({ kind: kind, key: k, vars: vars || {}, prefer: prefer || 'world' });
    if (!busy) next();
    return true;
  }
  function next() {
    const m = queue.shift();
    if (!m) { busy = false; return; }
    busy = true;
    globalThis.setTimeout(function () {
      const out = M.add(record, { kind: m.kind, key: m.key, vars: m.vars, day: today(), at: Date.now(), image: snap(m.prefer) });
      record = out.record;
      if (out.page) { save(); toast(out.page); }
      globalThis.setTimeout(next, 900);
    }, 650);
  }

  /* A polaroid slides in at the corner and is tucked away again. */
  function toast(page) {
    sound('shutter');
    const t = el('div', 'sb-toast');
    t.setAttribute('role', 'status');
    const f = el('div', 'sb-photo');
    if (page.image) { const img = el('img'); img.src = page.image; img.alt = ''; f.appendChild(img); }
    t.appendChild(f);
    t.appendChild(el('p', 'sb-toast-text', 'Kept: ' + page.title));
    doc.body.appendChild(t);
    globalThis.setTimeout(function () { t.classList.add('is-going'); }, 2600);
    globalThis.setTimeout(function () { t.remove(); }, 3300);
  }

  /* -------------------------------------------------------------- the book */

  let book = null;
  let at = 0;

  function pageNode(page, side) {
    const n = el('div', 'sb-page sb-' + side);
    if (!page) { n.classList.add('is-blank'); return n; }
    n.style.setProperty('--age', M.ageOf(page, today()).toFixed(2));
    n.style.setProperty('--tilt', ((page.id.length * 7 + page.day * 3) % 7 - 3) * 0.6 + 'deg');
    const f = el('figure', 'sb-photo');
    if (page.image) { const img = el('img'); img.src = page.image; img.alt = page.title; f.appendChild(img); }
    else f.classList.add('is-faded');
    const cap = el('figcaption', 'sb-caption', page.caption);
    f.appendChild(cap);
    n.appendChild(f);
    n.appendChild(el('p', 'sb-when', M.whenOf(page.day)));
    return n;
  }

  function coverNode() {
    const n = el('div', 'sb-page sb-right sb-cover');
    n.appendChild(el('p', 'sb-cover-title', 'My scrapbook'));
    n.appendChild(el('p', 'sb-caption', 'Nothing yet. Go and make something glow.'));
    return n;
  }

  function spreadAt(i) {
    const s = M.spreads(record);
    return s[i] || [null, null];
  }

  function render() {
    const spread = book.querySelector('.sb-spread');
    spread.textContent = '';
    if (!record.pages.length) {
      spread.appendChild(pageNode(null, 'left'));
      spread.appendChild(coverNode());
    } else {
      const s = spreadAt(at);
      spread.appendChild(pageNode(s[0], 'left'));
      spread.appendChild(pageNode(s[1], 'right'));
    }
    const total = Math.max(1, M.spreads(record).length);
    book.querySelector('.sb-prev').disabled = at <= 0;
    book.querySelector('.sb-next').disabled = at >= total - 1;
    book.querySelector('.sb-play').hidden = record.pages.length < 3;
  }

  /*
   * Turn a page: a leaf lifts off one side with the old page on its front and the new
   * one on its back, and swings over. Underneath, the far side already shows the new
   * page, and the near side catches up when the leaf lands.
   */
  function turn(dir) {
    const total = M.spreads(record).length;
    const to = at + dir;
    if (to < 0 || to >= total || book.querySelector('.sb-leaf')) return;
    sound('page');
    const from = spreadAt(at), into = spreadAt(to);
    at = to;
    if (calm()) { render(); return; }
    const spread = book.querySelector('.sb-spread');
    const fwd = dir > 0;
    const leaf = el('div', 'sb-leaf ' + (fwd ? 'is-fwd' : 'is-back'));
    const front = pageNode(fwd ? from[1] : from[0], fwd ? 'right' : 'left');
    const back = pageNode(fwd ? into[0] : into[1], fwd ? 'left' : 'right');
    front.classList.add('sb-face'); back.classList.add('sb-face', 'sb-face-back');
    leaf.appendChild(front); leaf.appendChild(back);
    /* the far side shows the new page straight away */
    const far = spread.querySelector(fwd ? '.sb-right' : '.sb-left');
    far.replaceWith(pageNode(fwd ? into[1] : into[0], fwd ? 'right' : 'left'));
    spread.appendChild(leaf);
    leaf.addEventListener('animationend', function () { leaf.remove(); render(); }, { once: true });
    globalThis.setTimeout(function () { if (leaf.isConnected) { leaf.remove(); render(); } }, 1200);
  }

  function build() {
    const d = el('dialog', 'sb-book');
    d.setAttribute('aria-label', 'Your scrapbook');
    const spread = el('div', 'sb-spread');
    d.appendChild(spread);
    const bar = el('div', 'sb-bar');
    const prev = el('button', 'btn btn-quiet sb-prev', '‹');
    prev.setAttribute('aria-label', 'Turn back');
    prev.addEventListener('click', function () { turn(-1); });
    const play = el('button', 'btn sb-play', 'Play it through');
    play.addEventListener('click', function () { d.close(); montage({}); });
    const shut = el('button', 'btn btn-quiet sb-shut', 'Close');
    shut.addEventListener('click', function () { d.close(); });
    const nxt = el('button', 'btn btn-quiet sb-next', '›');
    nxt.setAttribute('aria-label', 'Turn over');
    nxt.addEventListener('click', function () { turn(1); });
    bar.appendChild(prev); bar.appendChild(play); bar.appendChild(shut); bar.appendChild(nxt);
    d.appendChild(bar);
    d.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); turn(1); }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); turn(-1); }
    });
    d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    doc.body.appendChild(d);
    return d;
  }

  function open() {
    load();
    if (!book) book = build();
    /* open on the newest spread: what just happened is what you came to look at */
    at = Math.max(0, M.spreads(record).length - 1);
    render();
    sound('page');
    if (typeof book.showModal === 'function') { if (!book.open) book.showModal(); }
    else book.setAttribute('open', '');
    return true;
  }

  /* ------------------------------------------------------------ the montage */

  /*
   * The photos one at a time, full screen: each drifts slowly closer while its caption
   * is written under it, then the next page turns in. Ends on a count of the days.
   * Click, Space or Escape moves on. Calls opts.onDone at the very end.
   */
  function montage(opts) {
    const o = opts || {};
    load();
    const pages = record.pages.slice();
    const veil = el('div', 'sb-montage');
    veil.setAttribute('role', 'dialog');
    veil.setAttribute('aria-label', 'Your memories');
    doc.body.appendChild(veil);
    let i = -1, timer = 0, done = false;
    const HOLD = 3200;

    function finish() {
      if (done) return;
      done = true;
      globalThis.clearTimeout(timer);
      doc.removeEventListener('keydown', onKey, true);
      veil.classList.add('is-going');
      globalThis.setTimeout(function () { veil.remove(); if (typeof o.onDone === 'function') o.onDone(); }, 600);
    }
    function end() {
      veil.textContent = '';
      const last = pages.length ? pages[pages.length - 1].day : today();
      const card = el('div', 'sb-montage-end');
      card.appendChild(el('p', 'sb-cover-title', last + (last === 1 ? ' day.' : ' days.')));
      card.appendChild(el('p', 'sb-caption', pages.length + (pages.length === 1 ? ' memory kept.' : ' memories kept.')));
      veil.appendChild(card);
      timer = globalThis.setTimeout(finish, HOLD);
    }
    function show() {
      globalThis.clearTimeout(timer);
      i += 1;
      if (i >= pages.length) { if (i === pages.length) end(); else finish(); return; }
      sound('page');
      veil.textContent = '';
      const page = pages[i];
      const f = pageNode(page, i % 2 ? 'right' : 'left');
      f.classList.add('sb-montage-page');
      if (calm()) f.classList.add('is-still');
      veil.appendChild(f);
      timer = globalThis.setTimeout(show, HOLD);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(); }
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); show(); }
    }
    veil.addEventListener('click', show);
    doc.addEventListener('keydown', onKey, true);
    show();
    return true;
  }

  /* ---------------------------------------------------------- the moments */

  function on(name, fn) {
    doc.addEventListener(name, function (ev) {
      try { fn((ev && ev.detail) || {}); } catch (e) { /* a memory is never worth a crash */ }
    });
  }

  function rankName(id) {
    const r = S.ranks;
    const list = r && (r.RANKS || r.ranks);
    const hit = Array.isArray(list) ? list.find(function (x) { return x.id === id; }) : null;
    return hit ? hit.name : id;
  }

  function friendName(id) {
    const f = S.friendship;
    try {
      const cast = f && f.characters ? f.characters() : [];
      const hit = (cast || []).find(function (c) { return c.id === id; });
      if (hit && hit.name) return hit.name;
    } catch (e) { /* fall through */ }
    return id.charAt(0).toUpperCase() + id.slice(1);
  }

  function listen() {
    on('splice:run', function (d) { lastRun = { result: d.result, construct: d.construct }; });
    on('splice:result', function (d) {
      if (d.passed && !d.sandbox && !d.custom) keep('first-glow', 'first-glow', { colour: colourOfRun() }, 'bench');
      const rooms = S.rooms;
      if (rooms && rooms.promotionFor) {
        const p = rooms.promotionFor(d.xpBefore, d.xpAfter, d.rankBefore);
        if (p) {
          const id = p.rankId || p.rank || p.id || p.rankName;
          keep('promotion', 'promotion:' + id, { rank: p.rankName || rankName(id) }, 'bench');
        }
      }
    });
    on('splice:culture', function () { keep('first-harvest'); });
    on('splice:prospect', function (d) {
      if (!d.isNew) return;
      const id = typeof d.strain === 'string' ? d.strain : (d.strain && d.strain.id);
      const list = (S.prospect && S.prospect.STRAINS) || [];
      const s = list.find(function (x) { return x.id === id; }) || {};
      keep('wild-strain', 'wild:' + (id || d.found), { strain: s.latin || s.name || 'a wild strain' });
    });
    on('splice:friend', function (d) {
      if (d.level !== 'close' || !d.id) return;
      keep('friend', 'friend:' + d.id, { name: d.name || friendName(d.id) });
    });
    on('splice:relit', function () { keep('relit'); });
    on('splice:postcard', function (d) {
      if (!d.trip) return;
      keep('postcard', 'postcard:' + d.trip, { place: d.place || d.trip }, 'bench');
    });
    on('splice:quest', function (d) {
      if (!d.id) return;
      keep('quest', 'quest:' + d.id, { quest: d.title || d.id });
    });
    on('splice:rivalry', function (d) { if (d.finale) keep('glow-off'); });
    on('splice:arc', function (d) { if (d.beat === 'finale' || d.beat === 'the-open-day') keep('open-day'); });
    on('splice:terrarium-bottle', function (d) {
      if (!d.isNew || !d.kind) return;
      keep('bottled', 'bottled:' + d.kind, { name: d.name || d.kind });
    });
    on('splice:genome', function (d) {
      if (d.outcome === 'divides') keep('genome', 'genome', { kb: d.kb });
    });
    on('splice:graduated', function () { keep('graduation'); });
    on('splice:profile', load);
  }

  /*
   * Festivals have no event of their own: they are a day on the calendar. So every few
   * seconds, if you are out on the campus on a festival day (after dark, for the
   * lantern night), that is the photo.
   */
  function outside() {
    const wv = S.worldView, W = S.world;
    if (!wv || !wv.room || !W || !W.ROOMS) return false;
    const room = W.ROOMS[wv.room()];
    return !!(room && room.outdoor && shown(doc.getElementById('world-canvas')) && !benchOpen());
  }
  function lookAround() {
    try {
      if (!outside()) return;
      const day = today();
      const sc = S.seasons && S.seasons.of ? S.seasons.of(day) : null;
      if (sc && sc.festival) {
        const f = S.seasons.festival(sc.festival) || {};
        const hour = S.worldView.hour ? S.worldView.hour() : 12;
        if (sc.festival === 'living-light') {
          if (hour >= 17 || hour < 5) keep('lantern-night', 'festival:living-light:' + sc.year);
        } else keep('festival', 'festival:' + sc.festival + ':' + sc.year, { festival: f.name || sc.festival });
      }
      const ev = S.eventsUI && S.eventsUI.current ? S.eventsUI.current() : null;
      if (ev && ev.event) keep('festival', 'event:' + ev.event.id + ':' + ev.year, { festival: ev.event.name });
    } catch (e) { /* never worth a crash */ }
  }

  load();
  listen();
  globalThis.setInterval(lookAround, 3000);
  if (S.actions && S.actions.register) S.actions.register('scrapbook-open', open);

  S.scrapbook = {
    memories: function () { return M.memories(record); },
    montage: montage,
    open: open,
    keep: function (kind, key, vars) { return keep(kind, key, vars); },
    count: function () { return record.pages.length; },
  };
})();
