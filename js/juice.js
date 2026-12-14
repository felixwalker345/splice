/*
 * Game feel for the core loop (rule 11: every action answers). Anticipation, impact
 * and payoff for the moments that matter: a part snapping in, Run, the cell lighting
 * up, the level-passed box and its stars, a promotion, a harvest, coins coming in.
 *
 * It only listens. Everything it reacts to is already an event on the document:
 *   'splice:fx'      { kind: 'snap' | 'success' | ... }   from app.js's juice()
 *   'splice:run'     the Run button has been pressed and the run scored
 *   'splice:box'     { kind, kicker, box, veil }           from js/lab.js's pop-up boxes
 *   'splice:culture' { coins, isNew }                      a harvest (js/farm-ui.js)
 *   'splice:coins'   { delta }                             the purse changed (js/shop-ui.js)
 *
 * Everything drawn here is abstract (rule 3): pixel particles, flashes, rings and
 * light rays. No sprites. Calmer effects and reduced motion turn the motion off
 * (Splice.pixel.reducedMotion); the sounds stay, since they carry the news too.
 */
(function (root) {
  'use strict';

  const doc = root.document;
  if (!doc) return;
  const ns = function () { return root.Splice || {}; };

  function calm() {
    const pixel = ns().pixel;
    return !pixel || typeof pixel.reducedMotion !== 'function' || pixel.reducedMotion();
  }
  function sound(name) {
    const audio = ns().audio;
    if (audio && typeof audio.play === 'function') audio.play(name);
  }
  function burst(x, y, opts) {
    const pixel = ns().pixel;
    if (pixel && pixel.fx && !calm()) pixel.fx.burst(x, y, opts);
  }
  function shake(strength) {
    const pixel = ns().pixel;
    if (pixel && typeof pixel.shake === 'function') pixel.shake(doc.getElementById('app'), strength);
  }
  function later(ms, fn) { return root.setTimeout(fn, ms); }
  function centre(rect) { return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; }

  /* Restart a CSS animation class on an element (the class does the motion). */
  function pulse(node, cls, ms) {
    if (!node || calm()) return;
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
    later(ms || 600, function () { node.classList.remove(cls); });
  }

  /* One full-screen layer for flashes and rings, above the game, under nothing clickable. */
  let layer = null;
  function overlay() {
    if (layer && layer.isConnected) return layer;
    layer = doc.createElement('div');
    layer.className = 'juice-layer';
    layer.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(layer);
    return layer;
  }
  function spawn(cls, style, ms) {
    const node = doc.createElement('div');
    node.className = cls;
    Object.assign(node.style, style || {});
    overlay().appendChild(node);
    later(ms || 900, function () { node.remove(); });
    return node;
  }

  /* Colours come from the palette's reporter variables, so colour-safe glows still apply. */
  const REPORTER_VAR = {
    green: '--reporter-green', red: '--reporter-red', yellow: '--reporter-yellow',
    cyan: '--reporter-cyan', blue: '--reporter-blue', warm: '--gold',
  };
  function colourOf(ramp) { return 'var(' + (REPORTER_VAR[ramp] || '--gold') + ')'; }

  /* ------------------------------------------------------------ snapping a part in

     Snaps in quick succession build a little combo: the dust gets bigger and the
     strand's rail answers with a glint running along it. */
  let combo = 0;
  let lastSnap = 0;
  function onSnap() {
    const now = Date.now();
    combo = now - lastSnap < 1600 ? combo + 1 : 0;
    lastSnap = now;
    const strip = doc.getElementById('strip');
    const block = strip && strip.querySelector('.block.is-new');
    if (block) {
      pulse(block, 'juice-thunk', 320);
      const r = block.getBoundingClientRect();
      /* dust kicked out sideways along the rail as it lands */
      burst(r.left + 4, r.bottom - 6, { ramp: 'stone', count: 5 + combo, speed: 1.1, up: 0.3, gravity: 0.09, life: 420 });
      burst(r.right - 4, r.bottom - 6, { ramp: 'stone', count: 5 + combo, speed: 1.1, up: 0.3, gravity: 0.09, life: 420 });
    }
    if (combo >= 2 && strip) pulse(strip, 'juice-glint', 700);
  }

  /* ------------------------------------------------------------------ pressing Run

     Anticipation: the button sinks, the scope draws a breath, then a ring rolls out
     of the cell as the polymerase sets off. */
  function onRun(detail) {
    const run = doc.getElementById('run');
    pulse(run, 'juice-press', 260);
    const v = detail && detail.validation;
    if (v && v.errors && v.errors.length) return; /* app.js answers errors itself */
    sound('charge');
    const panel = doc.getElementById('cell-panel');
    pulse(panel, 'juice-inhale', 420);
    const cut = doc.getElementById('cutaway');
    if (cut && !calm()) {
      const c = centre(cut.getBoundingClientRect());
      later(160, function () {
        spawn('juice-ring juice-ring-soft', { left: c.x + 'px', top: c.y + 'px' }, 700);
      });
    }
  }

  /* ------------------------------------------------------------ the cell lights up

     Impact: a held frame (hit-pause) as the light arrives, a flash in the
     reporter's colour, a shockwave ring, and a bloom that settles on the cell. */
  function onSuccess(detail) {
    const cut = doc.getElementById('cutaway');
    if (!cut || calm()) return;
    const c = centre(cut.getBoundingClientRect());
    const colour = colourOf(detail.ramp);
    const panel = doc.getElementById('cell-panel');
    pulse(panel, 'juice-hitpause', 140);
    spawn('juice-flash', { background: colour }, 360);
    later(90, function () {
      spawn('juice-ring', { left: c.x + 'px', top: c.y + 'px', borderColor: colour }, 800);
      later(120, function () {
        spawn('juice-ring juice-ring-late', { left: c.x + 'px', top: c.y + 'px', borderColor: colour }, 900);
      });
      pulse(cut, 'juice-bloom', 1300);
    });
    /* then the light pays out: sparks fly up to the experience bar */
    later(650, function () {
      const bar = doc.getElementById('xp-bar');
      if (!bar || !bar.getBoundingClientRect().width) return;
      let first = true;
      fly(c, bar, 'juice-spark', 5, function (target, to) {
        pulse(target, 'juice-bump', 260);
        burst(to.x, to.y, { ramp: 'cyan', count: 5, speed: 0.8, life: 340 });
        if (first) { first = false; sound('coin'); }
      });
    });
  }

  /* ------------------------------------------------------- the level-passed box

     Payoff: light rays turn behind the box, then each earned star lands with its own
     note a step higher, a shower of gold and a jolt; the third star lands hardest.
     The stars' stamp timing lives in css/lab.css (.notice-star animation-delay). */
  const STAR_LAND_MS = 250; /* the stamp hits about 70% of the way through its 0.36s */

  function onResultBox(box, veil) {
    const stars = box.querySelectorAll('.notice-star');
    let earned = 0;
    if (!calm()) {
      const rays = doc.createElement('div');
      rays.className = 'juice-rays';
      rays.setAttribute('aria-hidden', 'true');
      veil.insertBefore(rays, box);
    }
    stars.forEach(function (star) {
      const isEarned = star.classList.contains('is-earned');
      if (isEarned) earned += 1;
      const delay = parseFloat(star.style.animationDelay || '0') * 1000 + STAR_LAND_MS;
      const which = earned;
      later(delay, function () {
        if (!star.isConnected) return;
        if (!isEarned) { sound('miss'); pulse(star, 'juice-dud', 300); return; }
        sound('star' + Math.min(3, which));
        const p = centre(star.getBoundingClientRect());
        burst(p.x, p.y, { ramp: 'warm', count: 18 + which * 10, speed: 1.6 + which * 0.4, up: 0.8, life: 900, big: 0.4 });
        if (!calm()) spawn('juice-ring juice-ring-star', { left: p.x + 'px', top: p.y + 'px' }, 600);
        shake(which >= 3 ? 2 : 1);
        if (which >= 3) {
          pulse(box, 'juice-gleam', 900);
          later(120, function () { burst(p.x, p.y - 20, { ramp: 'warm', count: 70, speed: 2.8, up: 1.4, life: 1400, big: 0.5 }); });
        }
      });
    });
  }

  /* A promotion: a fanfare, a gold flash and confetti from both sides of the screen. */
  function onPromotionBox(box, veil) {
    sound('flare');
    if (calm()) return;
    const rays = doc.createElement('div');
    rays.className = 'juice-rays juice-rays-gold';
    rays.setAttribute('aria-hidden', 'true');
    veil.insertBefore(rays, box);
    spawn('juice-flash', { background: 'var(--gold)' }, 420);
    shake(3);
    const w = root.innerWidth, h = root.innerHeight;
    for (let k = 0; k < 4; k++) {
      later(k * 140, function () {
        burst(w * 0.08, h * 0.9, { ramp: k % 2 ? 'cyan' : 'warm', count: 40, speed: 3, up: 2.6, life: 1600, big: 0.5 });
        burst(w * 0.92, h * 0.9, { ramp: k % 2 ? 'warm' : 'green', count: 40, speed: 3, up: 2.6, life: 1600, big: 0.5 });
      });
    }
    const kicker = box.querySelector('.notice-kicker');
    if (kicker) pulse(kicker, 'juice-banner', 1200);
  }

  function onBox(detail) {
    if (!detail || !detail.box) return;
    if (detail.kind === 'result') onResultBox(detail.box, detail.veil);
    else if (detail.kind === 'scene' && /^Promoted/.test(detail.kicker || '') && !promotedSeen.has(detail.kicker)) {
      /* only the scene's first beat gets the fanfare; "Go on" reopens the same kicker */
      promotedSeen.add(detail.kicker);
      later(4000, function () { promotedSeen.delete(detail.kicker); });
      onPromotionBox(detail.box, detail.veil);
    }
  }
  const promotedSeen = new Set();

  /* ------------------------------------------------------- coins and harvests

     Coins fly from whatever was just clicked (a Harvest button, a contract) to the
     purse, which bumps as each one lands. With nothing clicked, the purse just bumps. */
  let lastPress = null;
  doc.addEventListener('pointerdown', function (event) {
    const target = event.target && event.target.closest ? event.target.closest('button, [role="button"]') : null;
    if (target) lastPress = { rect: target.getBoundingClientRect(), at: Date.now() };
  }, true);

  function purse() {
    const wrap = doc.getElementById('purse-wrap');
    if (!wrap) return null;
    const r = wrap.getBoundingClientRect();
    return r.width ? wrap : null;
  }

  /* Send `n` little pixel tokens arcing from a point to an element; `land` runs per arrival. */
  function fly(from, target, cls, n, land) {
    if (!target) return;
    const to = centre(target.getBoundingClientRect());
    const count = Math.max(1, Math.min(8, n));
    for (let k = 0; k < count; k++) {
      later(k * 70, function () {
        if (calm()) return;
        const token = spawn(cls, { left: from.x + 'px', top: from.y + 'px' }, 900);
        const dx = to.x - from.x, dy = to.y - from.y;
        const lift = -60 - Math.random() * 50;
        const wob = (Math.random() - 0.5) * 60;
        token.animate([
          { transform: 'translate(0, 0) scale(1)' },
          { transform: 'translate(' + (dx * 0.4 + wob) + 'px, ' + (dy * 0.4 + lift) + 'px) scale(1.3)', offset: 0.45 },
          { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(0.7)' },
        ], { duration: 620, easing: 'steps(12, end)', fill: 'forwards' });
        later(620, function () { token.remove(); land(target, to); });
      });
    }
  }
  function flyCoins(from, n) { fly(from, purse(), 'juice-coin', n, landCoin); }

  function landCoin(target, to) {
    sound('coin');
    pulse(target, 'juice-bump', 260);
    burst(to.x, to.y, { ramp: 'warm', count: 6, speed: 0.9, life: 380 });
  }

  function onCoins(detail) {
    if (!detail || !(detail.delta > 0)) return;
    const target = purse();
    if (!target) return;
    const fresh = lastPress && Date.now() - lastPress.at < 900;
    if (fresh && !calm()) {
      flyCoins(centre(lastPress.rect), Math.ceil(detail.delta / 5));
    } else {
      pulse(target, 'juice-bump', 260);
      if (!calm()) {
        const r = target.getBoundingClientRect();
        const tag = spawn('juice-plus', { left: (r.left + r.width / 2) + 'px', top: (r.bottom + 4) + 'px' }, 1100);
        tag.textContent = '+' + detail.delta;
      }
    }
  }

  function onCulture(detail) {
    const from = lastPress && Date.now() - lastPress.at < 900
      ? centre(lastPress.rect)
      : { x: root.innerWidth / 2, y: root.innerHeight / 2 };
    const ramp = detail && detail.isNew ? 'warm' : 'green';
    burst(from.x, from.y, { ramp: ramp, count: detail && detail.isNew ? 60 : 30, speed: 2, up: 1.2, life: 1000, big: 0.4 });
    if (detail && detail.isNew) {
      sound('star3');
      shake(2);
      if (!calm()) spawn('juice-ring', { left: from.x + 'px', top: from.y + 'px', borderColor: 'var(--gold)' }, 800);
    }
  }

  /* ------------------------------------------------------------------- wiring */

  doc.addEventListener('splice:fx', function (event) {
    const d = event.detail || {};
    if (d.kind === 'snap') onSnap();
    if (d.kind === 'success') onSuccess(d);
  });
  doc.addEventListener('splice:run', function (event) { onRun(event.detail); });
  doc.addEventListener('splice:box', function (event) { onBox(event.detail); });
  doc.addEventListener('splice:coins', function (event) { onCoins(event.detail); });
  doc.addEventListener('splice:culture', function (event) { onCulture(event.detail); });

  root.Splice = root.Splice || {};
  root.Splice.juice = { flyCoins: flyCoins, overlay: overlay };
})(typeof globalThis !== 'undefined' ? globalThis : this);
