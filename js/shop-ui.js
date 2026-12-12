/*
 * Splice: the purse, the shop, the lab you decorate, and Priya at the next bench.
 *
 * Everything here touches the DOM or storage. The rules it draws are pure and tested
 * in js/coins.js and js/assistant.js, and it follows the game through the hook seam on
 * Splice.app rather than reaching into its state, the same way js/challenge-ui.js does.
 *
 * It keeps its own two storage keys, so a purse written by a later version of the game
 * cannot break a save, and neither can the reverse.
 *
 * Other modules are welcome to pay out: Splice.wallet.earn(amount, reason) adds coins
 * and says so in the run's messages, and 'splice:coins' goes out on document after any
 * change, with { balance, delta, reason }.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  const coins = ns.coins;
  const assistant = ns.assistant;
  const parts = ns.parts;
  const lessons = ns.lessons;
  const audio = ns.audio;
  if (!app || !coins || !assistant) return;

  const { CONSTANTS, getPart } = parts;
  const SANDBOX_ID = 0;

  /* ------------------------------------------------------------------ state */

  let purse = coins.sanitise(null);
  let priya = assistant.sanitise(null);
  let shopTab = 'today';
  let stall = null; /* the stall of the day, rebuilt whenever the purse changes */
  let saidTimer = null;

  /* Priya is a person as well as a price list: js/friends-ui.js keeps that side of it. */
  function tellFriends(who, fact) {
    const seam = globalThis.Splice && globalThis.Splice.friendship;
    const worth = globalThis.Splice && globalThis.Splice.friends;
    if (!seam || typeof seam.note !== 'function') return;
    try {
      seam.note(who, (worth && worth.WORTH && worth.WORTH.hint) || 1, fact);
    } catch (e) {
      /* A friendship is never worth breaking a sale over. */
    }
  }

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
      purse = coins.sanitise(JSON.parse(s.getItem(coins.STORAGE_KEY) || 'null'));
    } catch (e) {
      purse = coins.sanitise(null);
    }
    try {
      priya = assistant.sanitise(JSON.parse(s.getItem(assistant.STORAGE_KEY) || 'null'));
    } catch (e) {
      priya = assistant.sanitise(null);
    }
  }

  function save() {
    const s = store();
    if (!s) return;
    try {
      s.setItem(coins.STORAGE_KEY, JSON.stringify(coins.serialise(purse)));
      s.setItem(assistant.STORAGE_KEY, JSON.stringify(priya));
    } catch (e) {
      /* Storage can be full or switched off. Play carries on, it just does not stick. */
    }
  }

  function announce(delta, reason) {
    document.dispatchEvent(new CustomEvent('splice:coins', {
      detail: { balance: purse.coins, delta: delta || 0, reason: reason || null },
    }));
  }

  /* ---------------------------------------------------------------- palette */

  const FALLBACK = {
    ink: '#181425', panel: '#262b44', slate: '#3a4466', steel: '#5a6988',
    mist: '#8b9bb4', paper: '#c0cbdc', gold: '#feae34', lemon: '#fee761',
    green: '#63c74d', moss: '#3e8948', pine: '#265c42', coral: '#f6757a',
    cyan: '#2ce8f5', rust: '#be4a2f', clay: '#d77643', tan: '#e4a672',
    umber: '#733e39', plum: '#3e2731', orchid: '#b55088', white: '#ffffff',
  };

  function readPalette() {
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
    const out = [0, 1, 2].map(function (i) { return Math.round(p[i] + (q[i] - p[i]) * t); });
    return 'rgb(' + out.join(',') + ')';
  }

  function calm() {
    if (globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    return !!(document.documentElement.classList.contains('calm'));
  }

  /* ------------------------------------------------------------- the lab art

   One small canvas, drawn in art pixels and scaled up by the stylesheet: the corner of
   the lab, with whatever is up in each slot. A lamp lights the bench, so the room gets
   visibly warmer as it is furnished rather than simply busier.
  */
  const LAB = { w: 150, h: 84 };

  function px(ctx, colour, list) {
    ctx.fillStyle = colour;
    for (const r of list) ctx.fillRect(r[0], r[1], r[2], r[3] === undefined ? 1 : r[3]);
  }

  /*
   * Light falling from a lamp: a cone of dithered pixels that thins as it drops, so
   * the glow reads as light in a room rather than as three stacked rectangles. The
   * dither is the same ordered 4 by 4 pattern the rest of the game's pixel art uses.
   */
  function pour(ctx, colour, cx, top, halfTop, depth, strength) {
    ctx.fillStyle = colour;
    for (let y = 0; y < depth; y++) {
      const t = y / depth;
      const half = Math.round(halfTop + t * halfTop * 1.6);
      /* A bright core with a wider, fainter edge: two bands, both fading downwards. */
      ctx.globalAlpha = strength * (1 - t) * 0.5;
      ctx.fillRect(cx - half, top + y, half * 2 + 1, 1);
      ctx.globalAlpha = strength * (1 - t);
      const core = Math.max(1, Math.round(half * 0.45));
      ctx.fillRect(cx - core, top + y, core * 2 + 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  /* Every decoration draws itself here, in the same art pixel grid. */
  const ART = {
    'poster-palette': function (ctx, pal) {
      px(ctx, pal.paper, [[18, 10, 30, 22]]);
      px(ctx, pal.slate, [[18, 10, 30, 1], [18, 31, 30, 1], [18, 10, 1, 22], [47, 10, 1, 22]]);
      for (let i = 0; i < 5; i++) {
        const h = 3 + i * 3;
        px(ctx, i % 2 ? pal.moss : pal.green, [[21 + i * 5, 29 - h, 3, h]]);
      }
    },
    'poster-cell': function (ctx, pal) {
      px(ctx, pal.panel, [[16, 8, 34, 26]]);
      px(ctx, pal.steel, [[16, 8, 34, 1], [16, 33, 34, 1], [16, 8, 1, 26], [49, 8, 1, 26]]);
      /* A cell, two rings and a squiggle of DNA. */
      px(ctx, mix(pal.pine, pal.cyan, 0.4), [[24, 14, 18, 14]]);
      px(ctx, pal.cyan, [[26, 16, 14, 1], [26, 25, 14, 1], [26, 16, 1, 10], [39, 16, 1, 10]]);
      px(ctx, pal.lemon, [[29, 19, 2, 2], [34, 21, 2, 2]]);
    },
    'poster-creature': function (ctx, pal) {
      px(ctx, pal.tan, [[17, 8, 32, 27]]);
      px(ctx, pal.umber, [[17, 8, 32, 1], [17, 34, 32, 1], [17, 8, 1, 27], [48, 8, 1, 27]]);
      px(ctx, mix(pal.green, pal.lemon, 0.3), [[26, 17, 14, 8]]);
      px(ctx, pal.ink, [[30, 19, 2, 2], [35, 19, 2, 2]]);
      px(ctx, pal.moss, [[22, 20, 4, 1], [21, 19, 1, 3]]);
      px(ctx, pal.umber, [[24, 29, 18, 1]]);
    },
    'plant-spider': function (ctx, pal) {
      px(ctx, pal.clay, [[100, 58, 12, 10]]);
      px(ctx, pal.rust, [[100, 58, 12, 1], [100, 67, 12, 1]]);
      for (const [x, y, w] of [[98, 52, 4], [103, 48, 4], [109, 52, 4], [96, 56, 3], [112, 56, 3]]) {
        px(ctx, pal.moss, [[x, y, w, 1]]);
        px(ctx, pal.green, [[x + 1, y + 1, Math.max(1, w - 1), 1], [x + w - 1, y + 2, 1, 4]]);
      }
      px(ctx, pal.green, [[105, 50, 2, 9]]);
    },
    'plant-cactus': function (ctx, pal) {
      px(ctx, pal.clay, [[101, 60, 10, 8]]);
      px(ctx, pal.rust, [[101, 60, 10, 1], [101, 67, 10, 1]]);
      px(ctx, pal.pine, [[104, 44, 4, 16]]);
      px(ctx, pal.moss, [[105, 44, 2, 16], [100, 50, 4, 2], [108, 47, 4, 2]]);
      px(ctx, pal.moss, [[100, 46, 2, 5], [110, 43, 2, 5]]);
      px(ctx, pal.lemon, [[104, 42, 1], [107, 42, 1]]);
      px(ctx, pal.coral, [[105, 41, 2, 2]]);
    },
    mug: function (ctx, pal) {
      px(ctx, pal.paper, [[103, 60, 9, 8]]);
      px(ctx, pal.mist, [[103, 60, 9, 1], [103, 67, 9, 1], [112, 62, 2, 1], [114, 62, 1, 4], [112, 65, 2, 1]]);
      px(ctx, pal.coral, [[104, 63, 7, 2]]);
      px(ctx, pal.ink, [[105, 66, 5, 1]]);
    },
    'trophy-wall': function (ctx, pal) {
      px(ctx, mix(pal.umber, pal.ink, 0.3), [[8, 40, 26, 34]]);
      px(ctx, mix(pal.cyan, pal.panel, 0.65), [[10, 42, 22, 30]]);
      px(ctx, pal.umber, [[10, 52, 22, 1], [10, 62, 22, 1]]);
      px(ctx, pal.gold, [[14, 46, 3, 3], [20, 46, 3, 3], [26, 46, 3, 3]]);
      px(ctx, pal.lemon, [[15, 47, 1], [21, 47, 1], [27, 47, 1]]);
      px(ctx, pal.green, [[14, 56, 4, 4], [22, 56, 4, 4]]);
      px(ctx, pal.orchid, [[16, 66, 5, 4], [24, 66, 4, 4]]);
      px(ctx, pal.white, [[10, 42, 1, 30]]);
    },
    rug: function (ctx, pal) {
      px(ctx, mix(pal.plum, pal.orchid, 0.4), [[40, 66, 62, 12]]);
      px(ctx, pal.orchid, [[40, 66, 62, 1], [40, 77, 62, 1]]);
      for (let i = 0; i < 6; i++) px(ctx, pal.tan, [[46 + i * 10, 70, 4, 4]]);
    },
    'lamp-desk': function (ctx, pal, glow) {
      px(ctx, pal.steel, [[70, 0, 2, 10]]);
      px(ctx, pal.slate, [[62, 10, 18, 3]]);
      px(ctx, pal.mist, [[64, 13, 14, 1]]);
      px(ctx, pal.lemon, [[66, 14, 10, 1]]);
      if (glow) pour(ctx, pal.gold, 71, 15, 15, 46, 0.1);
    },
    'lamp-neon': function (ctx, pal, glow) {
      px(ctx, pal.steel, [[56, 0, 2, 7], [86, 0, 2, 7]]);
      px(ctx, pal.slate, [[54, 7, 36, 4]]);
      px(ctx, pal.cyan, [[56, 11, 32, 2]]);
      px(ctx, pal.white, [[58, 11, 28, 1]]);
      if (glow) pour(ctx, pal.cyan, 72, 13, 22, 44, 0.09);
    },

    /* The limited pieces, and the stool that finishes the comforts set. */
    'photo-ode': function (ctx, pal) {
      px(ctx, pal.gold, [[20, 11, 26, 20]]);
      px(ctx, mix(pal.umber, pal.ink, 0.4), [[22, 13, 22, 16]]);
      px(ctx, mix(pal.paper, pal.umber, 0.35), [[23, 14, 20, 14]]);
      /* The professor, mid-sentence, holding a plate. */
      px(ctx, pal.mist, [[30, 16, 5, 4]]);
      px(ctx, pal.tan, [[31, 17, 3, 3]]);
      px(ctx, pal.paper, [[28, 20, 9, 8]]);
      px(ctx, pal.slate, [[28, 20, 9, 1]]);
      px(ctx, pal.green, [[38, 22, 4, 4]]);
      px(ctx, pal.moss, [[39, 23, 2, 2]]);
      px(ctx, pal.lemon, [[24, 27, 14, 1]]);
      px(ctx, pal.white, [[20, 11, 26, 1], [20, 11, 1, 20]]);
    },
    meteorite: function (ctx, pal) {
      px(ctx, pal.ink, [[99, 64, 14, 4]]);
      px(ctx, pal.steel, [[100, 63, 12, 1]]);
      px(ctx, mix(pal.plum, pal.ink, 0.4), [[101, 54, 10, 10]]);
      px(ctx, pal.plum, [[102, 55, 8, 8]]);
      px(ctx, mix(pal.orchid, pal.plum, 0.5), [[103, 56, 3, 3], [107, 59, 2, 2]]);
      px(ctx, pal.cyan, [[104, 57, 1], [108, 60, 1], [106, 61, 1]]);
      px(ctx, pal.white, [[102, 55, 1]]);
    },
    'lamp-lava': function (ctx, pal, glow) {
      px(ctx, pal.steel, [[70, 0, 2, 5]]);
      px(ctx, pal.slate, [[65, 5, 12, 2]]);
      px(ctx, mix(pal.rust, pal.ink, 0.3), [[66, 7, 10, 10]]);
      px(ctx, pal.rust, [[67, 8, 8, 8]]);
      px(ctx, pal.clay, [[68, 9, 3, 3], [72, 12, 2, 3]]);
      px(ctx, pal.lemon, [[69, 10, 1], [73, 13, 1]]);
      px(ctx, pal.mist, [[66, 7, 1, 10]]);
      if (glow) pour(ctx, pal.clay, 71, 17, 13, 44, 0.11);
    },
    stool: function (ctx, pal) {
      px(ctx, mix(pal.umber, pal.ink, 0.2), [[24, 70, 14, 2]]);
      px(ctx, pal.umber, [[24, 68, 14, 2]]);
      px(ctx, pal.tan, [[25, 68, 12, 1]]);
      px(ctx, pal.clay, [[26, 70, 2, 7], [34, 70, 2, 7], [30, 70, 2, 7]]);
      px(ctx, pal.tan, [[26, 74, 10, 1]]);
    },
  };

  function drawLab(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pal = readPalette();
    const lamp = coins.placedIn(purse, 'ceiling');
    const lit = !!lamp;
    ctx.clearRect(0, 0, LAB.w, LAB.h);

    /* The room: wall, skirting, floor. Warmer when a lamp is on. */
    const wall = lit ? mix(pal.slate, pal.gold, 0.12) : pal.slate;
    const floor = lit ? mix(pal.panel, pal.gold, 0.1) : pal.panel;
    px(ctx, wall, [[0, 0, LAB.w, 62]]);
    px(ctx, mix(pal.slate, pal.ink, 0.5), [[0, 62, LAB.w, 2]]);
    px(ctx, floor, [[0, 64, LAB.w, LAB.h - 64]]);
    /* Floor boards, so the corner reads as a room rather than a block of colour. */
    for (let x = 6; x < LAB.w; x += 18) px(ctx, mix(floor, pal.ink, 0.35), [[x, 64, 1, LAB.h - 64]]);
    /* The bench itself, always there: it is the one thing you did not have to buy. */
    px(ctx, mix(pal.umber, pal.ink, 0.25), [[92, 68, 50, 3]]);
    px(ctx, pal.umber, [[94, 56, 48, 12]]);
    px(ctx, mix(pal.tan, pal.umber, 0.5), [[94, 56, 48, 2]]);

    for (const slot of ['floor', 'wall', 'bench', 'ceiling']) {
      const item = coins.placedIn(purse, slot);
      if (item && ART[item.id]) ART[item.id](ctx, pal, true);
    }
    if (!Object.keys(purse.placed).length) {
      /* A bare lab says so in the panel's text rather than here, so this stays quiet. */
      px(ctx, mix(pal.slate, pal.ink, 0.3), [[20, 20, 24, 2], [20, 26, 16, 2]]);
    }
  }

  /* -------------------------------------------------------- the lab panel */

  const el = {};

  function makeCanvas(w, h, className, label) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.className = className;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    return canvas;
  }

  function mountLab(panel) {
    panel.textContent = '';
    const head = document.createElement('div');
    head.className = 'lab-head';
    const h2 = document.createElement('h2');
    h2.textContent = 'Your corner of the lab';
    const openShop = document.createElement('button');
    openShop.type = 'button';
    openShop.className = 'btn btn-quiet';
    openShop.textContent = 'Shop';
    openShop.addEventListener('click', function () { openShopDialog('lab'); });
    head.append(h2, openShop);

    const art = makeCanvas(LAB.w, LAB.h, 'lab-art', 'Your corner of the lab.');
    const note = document.createElement('p');
    note.className = 'hint-line lab-note';

    const trophies = document.createElement('div');
    trophies.className = 'trophy-case';
    trophies.hidden = true;

    panel.append(head, art, note, trophies);
    el.labArt = art;
    el.labNote = note;
    el.trophies = trophies;
    renderLab();
  }

  function renderLab() {
    if (!el.labArt) return;
    drawLab(el.labArt);
    const up = Object.keys(purse.placed).length;
    const stock = coins.itemsOfKind('decoration').length;
    el.labNote.textContent = up
      ? up + ' of ' + stock + ' things you own are up. Change them in the shop.'
      : 'Bare walls, bare bench. The shop sells posters, plants and a lamp.';
    renderTrophies();
  }

  /* The trophy cabinet: what the game already knows you have done, in a glass case. */
  function renderTrophies() {
    const host = el.trophies;
    if (!host) return;
    const owned = coins.owns(purse, 'trophy-wall');
    host.hidden = !owned;
    if (!owned) return;
    host.textContent = '';
    const h3 = document.createElement('h3');
    h3.textContent = 'Trophy cabinet';
    const list = document.createElement('dl');
    list.className = 'trophy-list';
    for (const row of trophyRows()) {
      const dt = document.createElement('dt');
      dt.textContent = row.name;
      const dd = document.createElement('dd');
      dd.textContent = row.value;
      list.append(dt, dd);
    }
    host.append(h3, list);
  }

  function trophyRows() {
    const rows = [];
    const stars = typeof app.stars === 'function' ? app.stars() : null;
    if (stars && lessons) {
      rows.push({
        name: 'Stars',
        value: lessons.totalStars(stars) + ' of ' + (lessons.LESSONS.length * lessons.STARS_PER_LESSON),
      });
    }
    if (typeof app.achievementCount === 'function') {
      const got = app.achievementCount();
      if (got) rows.push({ name: 'Achievements', value: got.held + ' of ' + got.total });
    }
    const view = ns.creatureView;
    const creature = ns.creature;
    if (view && creature && typeof view.bestiary === 'function') {
      try {
        const p = creature.progress(view.bestiary());
        rows.push({ name: 'Creatures found', value: p.found + ' of ' + p.total });
      } catch (e) { /* the bestiary is cosmetic here */ }
    }
    rows.push({ name: 'Coins earned, all told', value: String(purse.earned) });
    if (priya.paid) rows.push({ name: 'Paid to Priya', value: String(priya.paid) });
    return rows;
  }

  /* --------------------------------------------------------------- the hats

   The shop's hats are drawn here and registered with the creature view, which owns how
   a hat is worn. Registering them all means the art lives in one place; only the ones
   bought can be put on, which the shop sees to.
  */
  function registerHats() {
    const view = ns.creatureView;
    if (!view || typeof view.registerHat !== 'function') return;
    const rows = function (ctx, a, colour, list) {
      ctx.fillStyle = colour;
      for (const r of list) ctx.fillRect(a.x + r[0], a.y + r[1], r[2], r[3] === undefined ? 1 : r[3]);
    };
    view.registerHat('sou-wester', {
      name: 'Sou’wester',
      draw: function (ctx, a, pal) {
        rows(ctx, a, pal.gold, [[-5, -6, 10, 4], [-7, -2, 14, 2], [-8, -1, 16]]);
        rows(ctx, a, pal.lemon, [[-4, -5, 8]]);
        rows(ctx, a, mix(pal.gold, pal.ink, 0.4), [[-8, 0, 16]]);
      },
    });
    view.registerHat('flower', {
      name: 'Single flower',
      draw: function (ctx, a, pal) {
        rows(ctx, a, pal.moss, [[3, -1, 1, 3], [4, -3, 1, 3]]);
        rows(ctx, a, pal.coral, [[3, -6, 4, 4]]);
        rows(ctx, a, pal.lemon, [[4, -5, 2, 2]]);
      },
    });
    view.registerHat('crown', {
      name: 'Paper crown',
      draw: function (ctx, a, pal) {
        rows(ctx, a, pal.gold, [[-5, -3, 10, 3]]);
        rows(ctx, a, pal.gold, [[-5, -6, 2, 3], [-1, -7, 2, 4], [3, -6, 2, 3]]);
        rows(ctx, a, pal.lemon, [[-5, -3, 10]]);
        rows(ctx, a, pal.coral, [[-1, -8, 2]]);
      },
    });
    view.registerHat('goggles', {
      name: 'Tiny goggles',
      draw: function (ctx, a, pal) {
        rows(ctx, a, mix(pal.steel, pal.ink, 0.3), [[-6, -2, 12, 2]]);
        rows(ctx, a, pal.cyan, [[-5, -4, 4, 3], [1, -4, 4, 3]]);
        rows(ctx, a, pal.white, [[-5, -4, 2], [1, -4, 2]]);
        rows(ctx, a, pal.mist, [[-1, -3, 2]]);
      },
    });
  }

  function wearableHats() {
    const view = ns.creatureView;
    if (!view || typeof view.hats !== 'function') return [];
    const owned = coins.boughtHats(purse);
    return view.hats().filter(function (h) { return owned.indexOf(h.id) !== -1; });
  }

  /* --------------------------------------------------------------- the shop */

  function openShopDialog(tab) {
    if (tab) shopTab = tab;
    renderShop();
    el.shop.hidden = false;
    el['shop-open'].setAttribute('aria-expanded', 'true');
    if (audio) audio.play('press');
    const close = el['shop-close'];
    if (close) close.focus();
  }

  function closeShopDialog() {
    el.shop.hidden = true;
    el['shop-open'].setAttribute('aria-expanded', 'false');
  }

  /* ------------------------------------------------------------ the stall

   What is out on the stall today. It is worked out from the date and the purse, so a
   thing bought drops off it, and the lamps set puts one more thing on.
  */
  function today() {
    const daily = ns.daily;
    const date = new Date();
    return daily && typeof daily.dateKey === 'function'
      ? daily.dateKey(date)
      : date.getFullYear() + '-' +
        String(date.getMonth() + 1).padStart(2, '0') + '-' +
        String(date.getDate()).padStart(2, '0');
  }

  function refreshStall() {
    stall = coins.stallFor(today(), boosted());
    return stall;
  }

  function prettyToday() {
    const daily = ns.daily;
    const key = stall ? stall.key : today();
    return daily && typeof daily.prettyDate === 'function' ? daily.prettyDate(key) : key;
  }

  const TABS = Object.freeze([
    { id: 'today', name: 'Today' },
    { id: 'lab', name: 'The lab' },
    { id: 'hat', name: 'Hats' },
    { id: 'part', name: 'Parts' },
    { id: 'service', name: 'Priya' },
  ]);

  function renderShop() {
    if (!el['shop-tabs']) return;
    el['shop-purse'].textContent = coins.pretty(purse.coins) + ' in hand';
    el['shop-tabs'].textContent = '';
    for (const tab of TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg' + (tab.id === shopTab ? ' is-on' : '');
      b.setAttribute('aria-pressed', tab.id === shopTab ? 'true' : 'false');
      b.textContent = tab.name;
      b.addEventListener('click', function () {
        shopTab = tab.id;
        renderShop();
      });
      el['shop-tabs'].appendChild(b);
    }

    const list = el['shop-list'];
    list.textContent = '';
    if (!stall || stall.key !== today()) refreshStall();

    if (shopTab === 'today') {
      renderStall(list);
      return;
    }
    const kinds = shopTab === 'lab' ? ['decoration'] : [shopTab];
    for (const kind of kinds) {
      for (const item of coins.itemsOfKind(kind)) {
        /* Limited pieces live on the stall, and are not ordinary stock. */
        if (item.limited && !coins.owns(purse, item.id)) continue;
        list.appendChild(shopRow(item));
      }
    }
    if (shopTab === 'hat') list.appendChild(hatRow());
    if (shopTab === 'lab') renderSets(list);
  }

  /* Today's stall: a few things at a quarter off, and whatever limited piece is in. */
  function renderStall(list) {
    const head = document.createElement('li');
    head.className = 'shop-note';
    head.textContent = 'The stall, ' + prettyToday() + '. A quarter off what is out, ' +
      'and it all changes at midnight.';
    list.appendChild(head);

    if (stall.rare) {
      list.appendChild(shopRow(stall.rare.item, { rare: true }));
    }
    for (const deal of stall.deals) list.appendChild(shopRow(deal.item, { deal: true }));
    if (!stall.deals.length && !stall.rare) {
      const empty = document.createElement('li');
      empty.className = 'shop-note';
      empty.textContent = 'Nothing out today that you do not already own. ' +
        'Come back tomorrow; something always turns up.';
      list.appendChild(empty);
    }

    const foot = document.createElement('li');
    foot.className = 'shop-note';
    const nights = coins.setProgress(purse, 'nightshift');
    foot.textContent = nights && nights.complete
      ? 'The lamps are on, so the stall stays open a little longer: one extra thing out.'
      : 'Finish the lamps set and the stall puts one more thing out each day.';
    list.appendChild(foot);
  }

  /* The sets, and what finishing one is worth. */
  function renderSets(list) {
    const head = document.createElement('li');
    head.className = 'shop-note';
    head.textContent = 'Sets. Finish one and it is worth something beyond the look of it.';
    list.appendChild(head);
    for (const row of coins.setsFor(purse)) {
      const li = document.createElement('li');
      li.className = 'shop-row shop-set' + (row.complete ? ' is-owned' : '');
      const main = document.createElement('div');
      const name = document.createElement('p');
      name.className = 'shop-name';
      name.textContent = row.set.name + ', ' + row.held + ' of ' + row.total;
      const note = document.createElement('p');
      note.className = 'shop-desc';
      note.textContent = row.set.note;
      main.append(name, note);
      if (!row.complete) {
        const missing = document.createElement('p');
        missing.className = 'shop-where';
        missing.textContent = 'Still wanted: ' + row.missing.map(function (id) {
          const spec = coins.item(id);
          return spec ? spec.name : id;
        }).join(', ') + '.';
        main.appendChild(missing);
      }
      const side = document.createElement('div');
      side.className = 'shop-side';
      const mark = document.createElement('p');
      mark.className = row.complete ? 'shop-price' : 'shop-short';
      mark.textContent = row.complete ? 'Complete' : row.missing.length + ' to go';
      side.appendChild(mark);
      li.append(main, side);
      list.appendChild(li);
    }
  }

  function shopRow(item, options) {
    const marks = options || {};
    const li = document.createElement('li');
    li.className = 'shop-row';
    const owned = coins.owns(purse, item.id);
    if (owned) li.classList.add('is-owned');
    if (marks.rare) li.classList.add('is-rare');
    else if (marks.deal) li.classList.add('is-deal');

    const main = document.createElement('div');
    const name = document.createElement('p');
    name.className = 'shop-name';
    name.textContent = item.name;
    if (marks.rare || marks.deal) {
      const flag = document.createElement('span');
      flag.className = 'shop-flag';
      flag.textContent = marks.rare ? 'In today only' : 'A quarter off';
      name.appendChild(flag);
    }
    const desc = document.createElement('p');
    desc.className = 'shop-desc';
    desc.textContent = item.desc;
    main.append(name, desc);
    if (item.kind === 'decoration') {
      const where = document.createElement('p');
      where.className = 'shop-where';
      const slot = coins.SLOTS.find(function (s) { return s.id === item.slot; });
      where.textContent = slot ? slot.name + '. ' + slot.note : '';
      main.appendChild(where);
    }
    if (item.kind === 'part') {
      const part = getPart(item.part);
      if (part) {
        const lab = document.createElement('p');
        lab.className = 'shop-where';
        lab.textContent = part.lab + '. ' + part.desc;
        main.appendChild(lab);
      }
    }

    const side = document.createElement('div');
    side.className = 'shop-side';
    const paying = coins.priceFor(purse, item, stall);
    const price = document.createElement('p');
    price.className = 'shop-price';
    price.textContent = owned ? 'Yours' : coins.pretty(paying);
    side.appendChild(price);
    if (!owned && paying < item.price) {
      const was = document.createElement('p');
      was.className = 'shop-was';
      was.textContent = 'was ' + coins.pretty(item.price);
      side.appendChild(was);
    }

    /* A limited piece off the stall is not for sale at all, and says so plainly. */
    const held = !owned && coins.isLimited(item.id) && !coins.onSale(item.id, stall);
    if (!owned && held) {
      const shut = document.createElement('p');
      shut.className = 'shop-short';
      shut.textContent = 'Not out today.';
      side.appendChild(shut);
    } else if (!owned) {
      const buy = document.createElement('button');
      buy.type = 'button';
      buy.className = 'btn';
      buy.textContent = 'Buy';
      buy.disabled = !coins.canAfford(purse, item.id, stall);
      buy.addEventListener('click', function () { buyItem(item.id); });
      side.appendChild(buy);
      if (buy.disabled) {
        const short = document.createElement('p');
        short.className = 'shop-short';
        short.textContent = (item.price - purse.coins) + ' short';
        side.appendChild(short);
      }
    } else if (item.kind === 'decoration') {
      const up = purse.placed[item.slot] === item.id;
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn';
      toggle.textContent = up ? 'Take it down' : 'Put it up';
      toggle.addEventListener('click', function () {
        purse = up ? coins.clear(purse, item.slot) : coins.place(purse, item.id);
        save();
        renderShop();
        renderLab();
        announce(0, 'placed');
      });
      side.appendChild(toggle);
    }
    li.append(main, side);
    return li;
  }

  /* Which hat the creature is wearing, under the hats for sale. */
  function hatRow() {
    const li = document.createElement('li');
    li.className = 'shop-row shop-wearing';
    const main = document.createElement('div');
    const name = document.createElement('p');
    name.className = 'shop-name';
    name.textContent = 'What it is wearing';
    const mine = wearableHats();
    const desc = document.createElement('p');
    desc.className = 'shop-desc';
    desc.textContent = mine.length
      ? 'Your creature wears one at a time. Ranks hand out hats too, and those count here.'
      : 'Buy a hat and it goes on from here. Lab ranks give some away as well.';
    main.append(name, desc);
    const side = document.createElement('div');
    side.className = 'shop-side shop-hats';
    const view = ns.creatureView;
    for (const hat of mine) {
      const b = document.createElement('button');
      b.type = 'button';
      const on = view && typeof view.hat === 'function' && view.hat() === hat.id;
      b.className = 'btn' + (on ? ' is-on' : '');
      b.textContent = on ? hat.name + ', on' : hat.name;
      b.addEventListener('click', function () {
        if (view && typeof view.setHat === 'function') view.setHat(on ? null : hat.id);
        renderShop();
      });
      side.appendChild(b);
    }
    li.append(main, side);
    return li;
  }

  function buyItem(id) {
    const done = coins.buy(purse, id, stall);
    if (!done.ok) {
      say(done.reason === 'poor' ? 'Not enough coins yet.'
        : done.reason === 'not-today' ? 'That one is only out when it is on the stall.'
        : 'You have that already.');
      renderShop();
      return;
    }
    purse = done.record;
    save();
    refreshStall();
    const item = done.item;
    if (item.kind === 'part' && typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
    if (item.kind === 'hat') {
      const view = ns.creatureView;
      if (view && typeof view.setHat === 'function') view.setHat(item.hat);
    }
    renderShop();
    renderLab();
    renderPurse();
    renderAssistant();
    announce(-done.paid, 'bought:' + item.id);
    if (audio) audio.play('success');
    let said = item.name + ' bought.';
    if (done.saved > 0) said += ' Saved ' + coins.pretty(done.saved) + ' on the stall.';
    if (done.finished && done.finished.length) {
      said += ' ' + done.finished[0].name + ' is complete: ' + done.finished[0].note;
    }
    say(said);
    if (ns.app && typeof ns.app.note === 'function') app.note('coins-spent', purse.spent);
  }

  function say(text) {
    const said = el['shop-said'];
    if (!said) return;
    said.textContent = text;
    if (saidTimer) globalThis.clearTimeout(saidTimer);
    saidTimer = globalThis.setTimeout(function () { said.textContent = ''; }, 4000);
  }

  /* ----------------------------------------------------------- the purse */

  function renderPurse() {
    if (el.purse) el.purse.textContent = String(purse.coins);
    if (el['purse-wrap']) {
      el['purse-wrap'].setAttribute('aria-label', coins.pretty(purse.coins));
      if (!calm()) {
        el['purse-wrap'].classList.remove('is-paid');
        void el['purse-wrap'].offsetWidth;
        el['purse-wrap'].classList.add('is-paid');
      }
    }
  }

  /* How much the last payout was lifted by a finished set, for the run message. */
  let lastLift = 0;

  /*
   * The purse as the price and bonus rules should see it: with whatever the campus
   * adds (js/grants.js, bought with grant funding) riding along, never saved.
   */
  function boosted() {
    const g = globalThis.Splice && globalThis.Splice.grantsUI;
    const campus = g && typeof g.bonuses === 'function' ? g.bonuses() : null;
    return campus ? Object.assign({}, purse, { campus: campus }) : purse;
  }

  /*
   * Pay out. Other modules call this through Splice.wallet.earn, and it is also what
   * the run hook uses, so there is one way in and one event out.
   */
  function earn(amount, reason) {
    const asked = Math.max(0, Math.floor(amount) || 0);
    if (!asked) return 0;
    /* A finished poster wall is worth a little on every payout. */
    const lift = coins.bonusFor(boosted(), 'coins');
    const n = lift > 0 ? Math.round(asked * (1 + lift)) : asked;
    lastLift = n - asked;
    purse = coins.earn(purse, n);
    save();
    renderPurse();
    renderShop();
    renderAssistant();
    announce(n, reason || null);
    return n;
  }

  /* ------------------------------------------------------------ Priya */

  function mountAssistant(panel) {
    panel.textContent = '';
    const h3 = document.createElement('h3');
    h3.textContent = assistant.NAME + ', at the next bench';
    const says = document.createElement('p');
    says.className = 'assistant-says';
    const row = document.createElement('div');
    row.className = 'challenge-row assistant-row';
    const hint = document.createElement('button');
    hint.type = 'button';
    hint.className = 'btn';
    hint.addEventListener('click', buyHint);
    const read = document.createElement('button');
    read.type = 'button';
    read.className = 'btn btn-quiet';
    read.addEventListener('click', buyRead);
    row.append(hint, read);
    const bought = document.createElement('ul');
    bought.className = 'assistant-hints';

    panel.append(h3, says, row, bought);
    el.assistantSays = says;
    el.assistantHint = hint;
    el.assistantRead = read;
    el.assistantBought = bought;
    renderAssistant();
  }

  /* Hints bought on this level, kept on screen until the level changes. */
  let shown = [];

  function renderAssistant() {
    if (!el.assistantHint) return;
    const level = app.level();
    const sandbox = !level || level.id === SANDBOX_ID;
    const discount = coins.hintDiscount(boosted());
    const boughtHere = level ? assistant.boughtOn(priya, level.id) : 0;
    const left = assistant.leftFor(level, boughtHere);
    const price = assistant.priceFor(boughtHere, discount);

    if (sandbox) {
      el.assistantSays.textContent = assistant.SANDBOX;
    } else if (!left) {
      el.assistantSays.textContent = assistant.EXHAUSTED;
    } else {
      el.assistantSays.textContent = assistant.greeting(level ? level.id : 1)[
        boughtHere > 0 ? 1 : 0
      ];
    }

    el.assistantHint.hidden = sandbox || !left;
    el.assistantHint.textContent = 'Buy a hint, ' + price + (price === 1 ? ' coin' : ' coins');
    el.assistantHint.disabled = purse.coins < price;
    el.assistantHint.title = left > 1 ? left + ' hints left on this level' : 'Her last hint here';

    const readCost = assistant.readPrice(discount);
    el.assistantRead.hidden = sandbox;
    el.assistantRead.textContent = 'Read the bench, ' + readCost + (readCost === 1 ? ' coin' : ' coins');
    el.assistantRead.disabled = purse.coins < readCost;

    el.assistantBought.textContent = '';
    for (const line of shown) {
      const li = document.createElement('li');
      li.textContent = line;
      el.assistantBought.appendChild(li);
    }
  }

  function buyHint() {
    const level = app.level();
    if (!level || level.id === SANDBOX_ID) return;
    const boughtHere = assistant.boughtOn(priya, level.id);
    const text = assistant.hintFor(level, boughtHere);
    if (!text) return;
    const price = assistant.priceFor(boughtHere, coins.hintDiscount(boosted()));
    const paid = coins.spend(purse, price);
    if (!paid.ok) return;
    purse = paid.record;
    priya = assistant.recordHint(priya, level.id, price);
    tellFriends('priya', 'a hint on level ' + level.id);
    save();
    shown = shown.concat([text]);
    renderPurse();
    renderAssistant();
    renderShop();
    announce(-price, 'hint');
    if (audio) audio.play('press');
  }

  function buyRead() {
    const level = app.level();
    if (!level || level.id === SANDBOX_ID) return;
    const price = assistant.readPrice(coins.hintDiscount(boosted()));
    const paid = coins.spend(purse, price);
    if (!paid.ok) return;
    const bench = app.bench ? app.bench() : null;
    const lines = assistant.readOut({
      construct: bench ? bench.construct : [],
      validation: bench ? bench.validation : null,
      result: bench ? bench.result : null,
      onAbove: CONSTANTS.onAbove,
      offBelow: CONSTANTS.offBelow,
    });
    purse = paid.record;
    priya = assistant.recordRead(priya, price);
    tellFriends('priya', 'a read of the bench');
    save();
    shown = shown.concat(lines);
    renderPurse();
    renderAssistant();
    renderShop();
    announce(-price, 'read');
    if (audio) audio.play('press');
  }

  /* ---------------------------------------------------------- the hooks */

  function onLevel() {
    shown = [];
    renderAssistant();
  }

  function onRun(payload) {
    const level = payload.level;
    const lines = [];
    if (!level || level.id === SANDBOX_ID || level.custom) return lines;
    const boss = !!(lessons && typeof lessons.isBoss === 'function' && lessons.isBoss(level));
    const outcome = payload.outcome || {};
    /*
     * Whether this level had been passed before the run: the outcome says what is true
     * after it, so a first pass is one where the pass is new. starsHeld carries the
     * level's best, and starsGained how much of that this run put there.
     */
    const wasPassed = !!outcome.passed &&
      !((outcome.starsGained || 0) > 0 && (outcome.starsHeld || 0) === (outcome.starsGained || 0));
    const pay = coins.payForRun(outcome, {
      wasPassed: wasPassed,
      boss: boss,
      starsPerLevel: lessons ? lessons.STARS_PER_LESSON : 3,
    });
    const total = coins.totalOf(pay);
    if (!total) return lines;
    earn(total, 'run');
    for (const line of pay) {
      lines.push({ kind: 'good', mark: '◈', text: line.text + ' ' + line.amount + ' coins.' });
    }
    if (lastLift > 0) {
      lines.push({
        kind: 'good',
        mark: '◈',
        text: 'The posters earn their keep: ' + lastLift + ' coins more.',
      });
    }
    return lines;
  }

  /* A creature type nobody has grown before is worth a few coins. */
  function onCreature(event) {
    const detail = event.detail || {};
    if (!detail.isNew) return;
    earn(coins.PAY.creature, 'creature');
  }

  /* --------------------------------------------------------------- wiring */

  function grab() {
    for (const id of [
      'purse', 'purse-wrap', 'shop', 'shop-open', 'shop-close', 'shop-veil', 'shop-tabs',
      'shop-list', 'shop-purse', 'shop-said', 'corner-panel', 'assistant',
    ]) {
      el[id] = document.getElementById(id);
    }
  }

  function init() {
    grab();
    if (!el.shop || !el['corner-panel']) return;
    load();
    registerHats();

    el['shop-open'].addEventListener('click', function () {
      if (el.shop.hidden) openShopDialog();
      else closeShopDialog();
    });
    el['shop-close'].addEventListener('click', closeShopDialog);
    el['shop-veil'].addEventListener('click', closeShopDialog);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !el.shop.hidden) {
        closeShopDialog();
        event.preventDefault();
      }
    });

    refreshStall();
    mountLab(el['corner-panel']);
    if (el.assistant) mountAssistant(el.assistant);
    renderPurse();

    app.on('level', onLevel);
    app.on('run', onRun);
    document.addEventListener('splice:creature', onCreature);
    /* A campus piece can widen the stall or cut Priya's prices: show it at once. */
    document.addEventListener('splice:grants', function () {
      refreshStall();
      renderShop();
      renderAssistant();
    });
    document.addEventListener('splice:settings', function () {
      renderLab();
      renderPurse();
    });
    document.addEventListener('splice:hat', function () { renderShop(); });

    /* Redraw the lab when the window is resized, since the canvas is scaled by CSS. */
    globalThis.addEventListener('resize', renderLab);

    ns.wallet = {
      balance: function () { return purse.coins; },
      earn: earn,
      spend: function (amount, reason) {
        const paid = coins.spend(purse, amount);
        if (!paid.ok) return false;
        purse = paid.record;
        save();
        renderPurse();
        renderShop();
        renderAssistant();
        announce(-paid.paid, reason || null);
        return true;
      },
      owns: function (id) { return coins.owns(purse, id); },
      /* What a finished set is worth, by kind: coins, hints, stall, vigour. */
      bonus: function (kind) { return coins.bonusFor(boosted(), kind); },
      /* Today's stall, for anything that wants to show what is out. */
      stall: function () {
        if (!stall || stall.key !== today()) refreshStall();
        return stall;
      },
      open: openShopDialog,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
