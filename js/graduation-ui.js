/*
 * Splice: graduation day on the screen.
 *
 * js/graduation.js holds the plan; this stages it in the walk-around world, through the
 * small stage seam in js/world-view.js (Splice.worldView.stage). It starts by itself the
 * first time the "Kept" epilogue (js/arc.js) is closed, and again whenever the player asks
 * for it from the story box.
 *
 *   gown    dusk on the campus; the player at the bridge, in a black gown and the
 *           mortarboard off the gown stand
 *   walk    up the axis, slowly. Everyone befriended lines the way, warmest nearest the
 *           door; each says one thing as you pass. Jars of glowing strains light ahead.
 *   speech  Professor Ode on the hall step (js/arc-ui.js's talk box)
 *   cheer   hats in the air, the lanterns let go into the sky
 *   montage the scrapbook's photographs, when js/scrapbook.js is there
 *   credits a slow drift round the campus at night while the theme plays through
 *   after   back at the bench, gown off, and the lab is yours
 *
 * Everything drawn here is light and particles; the people are the drawn cast.
 */
(function () {
  'use strict';

  const S = globalThis.Splice;
  const G = S && S.graduation;
  if (!G || typeof document === 'undefined') return;
  const doc = document;

  const KEY = 'splice.graduation.v1';
  const HEX = {
    green: '#63c74d', cyan: '#2ce8f5', yellow: '#fee761', red: '#e43b44', orchid: '#b55088',
    gold: '#feae34', ink: '#181425', panel: '#262b44', white: '#ffffff', paper: '#c0cbdc',
  };

  function storage() { try { return globalThis.localStorage; } catch (e) { return null; } }
  function load() {
    try { const raw = storage() && storage().getItem(KEY); return G.sanitise(raw ? JSON.parse(raw) : null); }
    catch (e) { return G.sanitise(null); }
  }
  function save(rec) { try { if (storage()) storage().setItem(KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ } }

  function calm() { return doc.documentElement.classList.contains('calm'); }

  /* ------------------------------------------------------------ the facts */

  function readJSON(key) {
    try { const raw = storage() && storage().getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function drawn(id) {
    const A = S.worldArt;
    return !!(A && A.atlas && A.atlas['npc-' + id]);
  }
  function facts() {
    const F = S.friendship, app = S.app;
    const roster = F && F.roster ? F.roster() : [];
    const guests = G.guests(roster, drawn);
    const stars = app && app.stars ? Object.values(app.stars()).reduce(function (a, b) { return a + (b || 0); }, 0) : 0;
    const xp = app && app.xp ? app.xp() : 0;
    const rank = S.ranks && S.ranks.rankFor ? S.ranks.rankFor(xp) : null;
    const wv = S.worldView;
    const buddy = wv && wv.companion ? wv.companion() : null;
    const crec = buddy && buddy.hatched && buddy.hatched() && buddy.record ? buddy.record() : null;
    let rivalry = null;
    const lab = readJSON('splice.lab.v1');
    if (S.rivalry && lab && lab.rivalry) rivalry = S.rivalry.standing(lab.rivalry).finale;
    const mu = S.mysteryUi;
    const sb = S.scrapbook;
    return {
      name: S.profileUI && S.profileUI.activeName ? S.profileUI.activeName() : '',
      stars: stars,
      rank: rank && rank.name ? rank.name : '',
      friends: guests,
      roster: guests,
      companion: crec && crec.name ? crec.name : null,
      memories: sb && sb.memories ? sb.memories() : [],
      rivalry: rivalry,
      dish: !!(mu && mu.dish && mu.dish() === 'lit'),
      mystery: !!(mu && mu.progress && mu.progress().put),
    };
  }

  /* ------------------------------------------------------------ the overlay */

  let el = null;
  function overlay() {
    if (el) return el;
    const root = doc.createElement('div');
    root.className = 'grad';
    root.hidden = true;
    root.innerHTML =
      '<div class="grad-bar grad-top"></div><div class="grad-bar grad-bottom"></div>' +
      '<div class="grad-title"><p class="grad-kicker">Glenbrae Institute of Living Light</p><h2>Graduation</h2></div>' +
      '<p class="grad-caption" aria-live="polite"></p>' +
      '<div class="grad-roll"><div class="grad-roll-inner"></div></div>' +
      '<div class="grad-veil"></div>' +
      '<button type="button" class="btn btn-quiet grad-skip">Skip &#9656;</button>';
    doc.body.appendChild(root);
    el = {
      root: root,
      title: root.querySelector('.grad-title'),
      caption: root.querySelector('.grad-caption'),
      roll: root.querySelector('.grad-roll'),
      inner: root.querySelector('.grad-roll-inner'),
      veil: root.querySelector('.grad-veil'),
      skip: root.querySelector('.grad-skip'),
    };
    el.skip.addEventListener('click', function () { skip(); });
    return el;
  }

  let captionTimer = 0;
  const captions = [];
  function say(line) {
    captions.push(line);
    if (!captionTimer) nextCaption();
  }
  function nextCaption() {
    const o = overlay();
    const line = captions.shift();
    if (!line) { captionTimer = 0; o.caption.classList.remove('is-on'); return; }
    o.caption.textContent = line;
    o.caption.classList.add('is-on');
    captionTimer = globalThis.setTimeout(nextCaption, calm() ? 2400 : 3000);
  }
  function clearCaptions() {
    captions.length = 0;
    globalThis.clearTimeout(captionTimer);
    captionTimer = 0;
    if (el) el.caption.classList.remove('is-on');
  }

  function veil(on, then) {
    const o = overlay();
    o.veil.classList.toggle('is-on', on);
    if (then) globalThis.setTimeout(then, calm() ? 50 : 1100);
  }

  /* ------------------------------------------------------------ the scene */

  let run = null;      // the ceremony in progress
  let hat = null;      // the mortarboard, cropped from the gown stand (assets/world/spritecook)
  function hatImage() {
    if (!hat) { hat = new globalThis.Image(); hat.src = 'assets/world/spritecook/mortarboard.png'; }
    return hat;
  }

  /* Hats and sparks: plain particles, light and squares. */
  function burst(x, y, n, kind) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n - 0.5) * 1.6 + Math.sin(i * 12.9898) * 0.3;
      const v = 60 + ((i * 37) % 50);
      run.bits.push({ x: x, y: y, vx: Math.cos(a) * v * 0.5, vy: Math.sin(a) * v, kind: kind, t: 0,
        spin: (i % 2 ? 1 : -1) * (2 + i % 3), glow: G.GLOWS[i % G.GLOWS.length] });
    }
  }

  function move(player, dt, t) {
    if (!run) return player;
    run.t += dt;
    const p = Object.assign({}, player);
    if (run.phase === 'walk') {
      if (run.t > run.wait) run.dist += G.WALK_SPEED * dt;
      const at = G.along(run.dist);
      p.x = at.x; p.y = at.y; p.facing = at.facing;
      p.moving = run.t > run.wait && !at.done;
      p.clock = (p.clock || 0) + (p.moving ? dt * 0.55 : 0);
      p.frame = p.moving ? Math.floor(p.clock / 0.16) % 4 : 0;
      for (const g of run.passing) {
        if (!g.said && p.y < g.y + 16) { g.said = true; say(g.line); }
      }
      if (at.done && !run.arrived) {
        run.arrived = true;
        globalThis.setTimeout(speech, calm() ? 200 : 1600);
      }
    } else {
      p.moving = false; p.frame = 0;
      if (run.phase !== 'credits') p.facing = 'up';
    }
    return p;
  }

  function floor(t, api) {
    if (!run) return [];
    const out = [];
    const people = run.guests.concat([{ id: 'ode', x: G.ODE[0], y: G.ODE[1] }]);
    for (const g of people) {
      const bob = run.phase === 'cheer' && g.id !== 'ode' ? Math.abs(Math.sin(t * 7 + g.x)) * 3 : 0;
      out.push({ y: g.y, draw: function () { api.person(g.id, g.x, g.y - bob); } });
    }
    const me = api.player();
    if (run.phase !== 'cheer' || run.hatOn) {
      out.push({ y: me.y + 0.01, draw: function () { drawHat(api, me.x, me.y, t, me.facing); } });
    }
    return out;
  }

  function drawHat(api, x, y, t, facing) {
    const img = hatImage();
    if (!img.complete || !img.naturalWidth) return;
    const ctx = api.ctx;
    if (!ctx) return;
    const k = 0.5 / api.scale;                       // art px to room px, at half the stand's size
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    const bob = run.phase === 'walk' && api.player().moving ? (Math.floor(t * 5) % 2) : 0;
    const flip = facing === 'left';
    ctx.save();
    ctx.translate(Math.round(x * api.scale) / api.scale, 0);
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, -w * 0.45, y - 27 - bob, w, h);
    ctx.restore();
  }

  function glowAt(ctx, x, y, r, colour, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colour);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = a;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function glow(ctx, t, api) {
    if (!run) return;
    run.ctx = ctx;
    const me = api.player();
    const dt = run.lastGlow ? Math.min(0.1, t - run.lastGlow) : 0;
    run.lastGlow = t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    /* the lanterns: lit a few steps ahead of you, and once lit they stay lit */
    for (const l of run.lanterns) {
      if (!l.lit && (run.phase !== 'walk' || me.y < l.y + 70)) { l.lit = t; }
      if (!l.lit) continue;
      const age = Math.min(1, (t - l.lit) / 0.8);
      if (l.rising) { l.vy -= 6 * dt; l.y += l.vy * dt; l.x += Math.sin(t + l.seed) * 4 * dt; }
      const flick = 0.85 + Math.sin(t * 3 + l.seed) * 0.08 + Math.sin(t * 7.3 + l.seed * 2) * 0.05;
      const bob = Math.sin(t * 1.6 + l.seed) * 1.5;
      glowAt(ctx, l.x, l.y - 6 + bob, 34, HEX[l.glow], 0.5 * age * flick);
      glowAt(ctx, l.x, l.y - 6 + bob, 9, HEX[l.glow], 0.8 * age * flick);
      glowAt(ctx, l.x, l.y - 6 + bob, 4, HEX.white, 0.9 * age * flick);
    }
    /* your companion cell, bright in its drop of broth */
    const c = api.companion();
    if (c) glowAt(ctx, c.x, c.y - 10, 18 + Math.sin(t * 2.4) * 3, HEX.green, 0.45);
    /* Ode's windowsill dish, if it was relit: in her hands on the step */
    if (run.facts.dish) glowAt(ctx, G.ODE[0] + 6, G.ODE[1] - 12, 14 + Math.sin(t * 1.3) * 2, HEX.green, 0.4);
    /* sparks and hats */
    for (const b of run.bits) {
      b.t += dt;
      b.vy += (b.kind === 'hat' ? 70 : 12) * dt;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'spark') glowAt(ctx, b.x, b.y, 5, HEX[b.glow], Math.max(0, 0.8 - b.t * 0.35));
    }
    ctx.restore();
    /* the hats are drawn plainly, over the light */
    const img = hatImage();
    if (img.complete && img.naturalWidth) {
      const k = 0.4 / api.scale, w = img.naturalWidth * k, h = img.naturalHeight * k;
      for (const b of run.bits) {
        if (b.kind !== 'hat' || b.t > 3) continue;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.round(b.t * b.spin * 4) / 4);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        ctx.restore();
      }
    }
    run.bits = run.bits.filter(function (b) { return b.t < 4; });
  }

  /* ------------------------------------------------------------ the music */

  let musicWasPlaying = false;
  function play(part) {
    const A = S.audio;
    if (!A || !A.playScore || !A.composer) return 0;
    if (A.isMusicOn && !A.isMusicOn()) return 0;
    const spec = G.score(A.composer, part);
    return spec ? A.playScore(spec, { hush: true }) : 0;
  }
  function hush() { if (S.audio && S.audio.stopScore) S.audio.stopScore(); }

  /* ------------------------------------------------------------ the phases */

  function start() {
    const wv = S.worldView, L = S.lookView;
    if (run || !wv || !wv.stage || !wv.place) return false;
    const o = overlay();
    for (const d of doc.querySelectorAll('dialog[open]')) { try { d.close(); } catch (e) { d.removeAttribute('open'); } }
    const f = facts();
    run = {
      phase: 'walk', t: 0, wait: calm() ? 0.5 : 3.2, dist: 0, arrived: false,
      facts: f, guests: f.roster,
      passing: [], bits: [],
      lanterns: G.lanterns().map(function (l, i) { return Object.assign({}, l, { lit: 0, seed: i * 1.7, vy: 0 }); }),
      hatOn: true, ctx: null,
    };
    const farewell = S.friendship && S.friendship.farewell ? S.friendship.farewell : null;
    const lines = G.passing(run.guests, farewell);
    for (const g of run.guests) {
      const said = lines.find(function (l) { return l.id === g.id; });
      if (said) run.passing.push({ y: g.y, line: said.line, said: false });
    }
    o.root.hidden = false;
    doc.documentElement.classList.add('graduating');
    o.title.classList.add('is-on');
    globalThis.setTimeout(function () { if (o.title) o.title.classList.remove('is-on'); }, calm() ? 1500 : 3400);
    if (wv.back) wv.back();
    const r0 = G.ROUTE[0];
    wv.place('campus', r0[0], r0[1], 'up');
    wv.stage({ cast: true, hour: 20.1, move: move, floor: floor, glow: glow, camera: null });
    if (L && L.sheet && wv.look) L.sheet(wv.look(), function (sheet) { if (sheet && run) wv.costume(sheet); }, { gown: true });
    musicWasPlaying = true;
    play('walk');
    return true;
  }

  function speech() {
    if (!run) return;
    run.phase = 'speech';
    clearCaptions();
    const box = doc.getElementById('arc-scene');
    const st = S.storyline;
    const scene = G.speech(run.facts);
    if (!box || !st || !st.say || !st.say(scene)) { cheer(); return; }
    box.addEventListener('close', function () { if (run && run.phase === 'speech') cheer(); }, { once: true });
  }

  function cheer() {
    if (!run) return;
    run.phase = 'cheer';
    run.t = 0;
    run.hatOn = false;
    clearCaptions();
    if (S.audio && S.audio.cue) S.audio.cue('victory');
    const me = S.worldView.player();
    burst(me.x, me.y - 26, 1, 'hat');
    for (const g of run.guests) if (g.id !== 'pellet') burst(g.x, g.y - 24, 1, 'hat');
    burst(me.x, me.y - 20, 18, 'spark');
    /* and the lanterns are let go, one after another, into the dark */
    run.lanterns.forEach(function (l, i) {
      globalThis.setTimeout(function () { if (run) { l.rising = true; l.vy = -8; } }, calm() ? 0 : 300 + i * 90);
    });
    say('The hats go up. Somebody shouts your name. The lanterns are let go into the dark.');
    globalThis.setTimeout(function () { if (run && run.phase === 'cheer') veil(true, montage); }, calm() ? 1500 : 6500);
  }

  function montage() {
    if (!run) return;
    run.phase = 'montage';
    const sb = S.scrapbook;
    if (sb && sb.montage && run.facts.memories.length) {
      try { sb.montage({ onDone: credits }); return; } catch (e) { /* fall through to the credits */ }
    }
    credits();
  }

  function credits() {
    if (!run || run.phase === 'credits') return;
    run.phase = 'credits';
    run.t = 0;
    const o = overlay();
    const cards = G.credits(run.facts);
    o.inner.textContent = '';
    for (const c of cards) {
      const card = doc.createElement('section');
      card.className = 'grad-card' + (c.big ? ' is-big' : '');
      if (c.head) {
        const h = doc.createElement('h3');
        h.textContent = c.head;
        card.appendChild(h);
      }
      for (const line of c.lines) {
        const p = doc.createElement('p');
        p.textContent = line;
        card.appendChild(p);
      }
      o.inner.appendChild(card);
    }
    const length = play('credits') || 84;
    const dur = Math.max(30, length - 6);
    const wv = S.worldView;
    /* lanterns hang over the whole quad for the credits, drifting */
    run.lanterns.forEach(function (l, i) {
      l.rising = false; l.vy = 0;
      l.x = 120 + ((i * 197) % 900); l.y = 120 + ((i * 131) % 420); l.lit = 1;
    });
    const t0 = performance.now() / 1000;
    wv.stage({ cast: true, hour: 22, move: move, floor: floor, glow: glow,
      camera: function () { return G.tourAt((performance.now() / 1000 - t0) / dur); } });
    o.roll.classList.add('is-on');
    o.inner.style.animationDuration = dur + 's';
    o.inner.classList.remove('is-rolling');
    void o.inner.offsetWidth;
    o.inner.classList.add('is-rolling');
    veil(false);
    run.endTimer = globalThis.setTimeout(function () { veil(true, after); }, dur * 1000);
  }

  function after() {
    if (!run) return;
    globalThis.clearTimeout(run.endTimer);
    hush();
    clearCaptions();
    const o = overlay();
    o.roll.classList.remove('is-on');
    o.inner.classList.remove('is-rolling');
    const wv = S.worldView;
    wv.stage(null);
    wv.place('main', 192, 180, 'down');
    run = null;
    save(G.graduate(load()));
    doc.documentElement.classList.remove('graduating');
    veil(false, function () {
      o.root.hidden = true;
      if (S.storyline && S.storyline.say) S.storyline.say(G.AFTER);
      doc.dispatchEvent(new CustomEvent('splice:graduated'));
      refreshReplay();
    });
  }

  /* Skip: from the walk or the speech, to the credits; from the credits, home. */
  function skip() {
    if (!run) return;
    if (run.phase === 'credits') { veil(true, after); return; }
    if (run.phase === 'walk' || run.phase === 'speech' || run.phase === 'cheer') {
      clearCaptions();
      const box = doc.getElementById('arc-scene');
      run.phase = 'skipping';
      if (box && box.open) { try { box.close(); } catch (e) { /* closed */ } }
      hush();
      veil(true, credits);
    }
  }

  /* ------------------------------------------------------------ the trigger */

  function keptTold() {
    const st = S.storyline;
    return !!(st && st.told && st.told().some(function (b) { return b.id === 'kept'; }));
  }

  /* The story box offers the ceremony again once it has happened. */
  function refreshReplay() {
    const box = doc.getElementById('arc-scene');
    if (!box) return;
    let btn = doc.getElementById('arc-graduation');
    if (!btn) {
      const foot = box.querySelector('.arc-foot');
      if (!foot) return;
      btn = doc.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-quiet';
      btn.id = 'arc-graduation';
      btn.textContent = 'Graduation again';
      btn.addEventListener('click', function () { start(); });
      foot.insertBefore(btn, foot.firstChild);
    }
    btn.hidden = !load().graduated;
  }

  function init() {
    overlay();
    refreshReplay();
    const box = doc.getElementById('arc-scene');
    /* the first time "Kept" is closed, the ceremony follows */
    if (box) {
      box.addEventListener('close', function () {
        if (run || load().graduated || !keptTold()) return;
        const title = doc.getElementById('arc-title');
        if (title && title.textContent !== 'Kept') return;
        globalThis.setTimeout(start, calm() ? 100 : 900);
      });
    }
    /* Escape skips ahead; caught first, so the world's own keys do not take it */
    globalThis.addEventListener('keydown', function (ev) {
      if (run && ev.key === 'Escape' && !(box && box.open)) { ev.preventDefault(); ev.stopPropagation(); skip(); }
    }, true);
    doc.addEventListener('splice:profile', refreshReplay);
    S.graduationUi = { start: start, skip: skip, running: function () { return run ? run.phase : null; }, facts: facts };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
