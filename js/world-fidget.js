/*
 * Decor that answers back (Felix, 2026-12-13: "plant leaves rustling when you interact, tick
 * tock of a clock, etc etc"). Face a plant, a clock, a chair, a bin... and press E: it moves
 * and makes a small sound (rule 11). Nothing else changes; it's for the joy of poking things.
 *
 * Only props with no other use fidget, so a real action always wins. Motion is a transform of
 * the prop's own sprite (sway, squash, wobble, tilt, spin) plus a few abstract specks (leaves,
 * dust, steam, ripples, a glint), never new art.
 *
 *   KINDS        art name pattern -> { motion, sound, specks, label }
 *   kindOf(art)  the kind for a sprite, or null
 *   timeSaid(h)  "Twenty past two": what the clock tells you
 *   create(...)  { ahead, poke, begin, end, draw }, used by js/world-view.js
 */
(function (root) {
  'use strict';
  const S = (root.Splice = root.Splice || {});

  /* First match wins: put the narrower patterns first. */
  const KINDS = [
    [/appletree/, { motion: 'sway', sound: 'rustle', specks: 'apple', label: 'Shake the apple tree' }],
    [/oak|willow|tree/, { motion: 'sway', sound: 'rustle', specks: 'leaves', label: 'Rustle the leaves' }],
    [/plant|cactus|spider|hedge/, { motion: 'sway', sound: 'rustle', specks: 'leaves', label: 'Rustle the leaves' }],
    [/clock/, { motion: 'tick', sound: 'tick', specks: null, label: 'Listen to the clock', says: 'time' }],
    [/armchair|sofa|pew|campusbench|stool|refectory/, { motion: 'squash', sound: 'creak', specks: 'dust', label: 'Sit a moment' }],
    [/rug/, { motion: 'flap', sound: 'thud', specks: 'dust', label: 'Shake out the rug' }],
    [/bin/, { motion: 'rattle', sound: 'clank', specks: null, label: 'Rattle the bin' }],
    [/books|shelf|bookcase|catalogue|readingtable/, { motion: 'wobble', sound: 'thud', specks: 'dust', label: 'Straighten the books' }],
    [/keyrack/, { motion: 'rattle', sound: 'jingle', specks: 'glint', label: 'Jingle the keys' }],
    [/portrait|frames|poster|founder|photo/, { motion: 'tilt', sound: 'tap', specks: null, label: 'Straighten the picture' }],
    [/globe|orrery/, { motion: 'spin', sound: 'whirr', specks: null, label: 'Give it a spin' }],
    [/pond/, { motion: null, sound: 'plop', specks: 'ripple', label: 'Toss a pebble' }],
    [/chalkboard/, { motion: 'rattle', sound: 'squeak', specks: 'chalk', label: 'Doodle on the board' }],
    [/lamp-lava|meteorite/, { motion: null, sound: 'hum', specks: 'glow', label: 'Watch it glow' }],
    [/trophy/, { motion: 'tilt', sound: 'ting', specks: 'glint', label: 'Polish the trophies' }],
    [/mug/, { motion: 'rattle', sound: 'steam', specks: 'steam', label: 'Blow on the tea' }],
    [/wardrobe|freezer/, { motion: 'rattle', sound: 'creak', specks: null, label: 'Rattle the door' }],
    [/desk|table/, { motion: 'rattle', sound: 'knock', specks: null, label: 'Knock on wood' }],
    [/signpost|gown/, { motion: 'tilt', sound: 'creak', specks: null, label: 'Give it a nudge' }],
  ];
  const DURATION = { sway: 1.4, tick: 2, squash: 0.6, flap: 0.7, rattle: 0.5, wobble: 0.7, tilt: 1.2, spin: 1.1 };

  function kindOf(art) {
    if (!art || /^door|^lab-window|lamppost|^deco-lamp-desk|^deco-lamp-neon/.test(art)) return null;
    for (const k of KINDS) if (k[0].test(art)) return k[1];
    return null;
  }

  const NUMS = ['twelve', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];
  /* What a clock face says, to the nearest five minutes, the way people say it. */
  function timeSaid(hour) {
    let h = Math.floor(hour), m = Math.round((hour - h) * 12) * 5;
    if (m === 60) { m = 0; h += 1; }
    const next = NUMS[(h + 1) % 12], here = NUMS[h % 12];
    const cap = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };
    if (m === 0) return cap(here) + " o'clock";
    if (m === 30) return 'Half past ' + here;
    if (m === 15) return 'Quarter past ' + here;
    if (m === 45) return 'Quarter to ' + next;
    if (m < 30) return cap(m === 5 ? 'five' : m === 10 ? 'ten' : m === 20 ? 'twenty' : 'twenty-five') + ' past ' + here;
    const to = 60 - m;
    return cap(to === 5 ? 'five' : to === 10 ? 'ten' : to === 20 ? 'twenty' : 'twenty-five') + ' to ' + next;
  }

  function create(opts) {
    const W = opts.world, AS = opts.scale || 1, TILE = W.TILE;
    const px = 1 / AS;
    const snap = function (v) { return Math.round(v * AS) / AS; };
    const moving = {};        // prop id -> { kind, t0 }
    let specks = [];

    /* The prop you're facing that has nothing else to do but fidget. */
    function ahead(room, state) {
      const p = W.lookPoint(state);
      const tx = Math.floor(p.x / TILE), ty = Math.floor(p.y / TILE);
      let best = null;
      for (const prop of room.props) {
        if (prop.use || prop.npc || prop.grey || prop.decal || prop.gap) continue;
        const kind = kindOf(prop.art || prop.id);
        if (!kind) continue;
        const inX = tx >= prop.x && tx < prop.x + prop.w;
        if (prop.wall) {
          if (state.facing === 'up' && inX && ty < (room.wallRows || prop.y + prop.h) + 2) best = best || prop;
          continue;
        }
        if (inX && ty >= prop.y && ty < prop.y + prop.h) { best = prop; break; }
      }
      if (!best) return null;
      const kind = kindOf(best.art || best.id);
      return { id: 'fidget:' + best.id, use: 'fidget', label: kind.label, prop: best, kind: kind,
        art: best.art || best.id, x: best.x, y: best.y, w: best.w, h: best.h, wall: best.wall };   // where the E badge sits
    }

    /* Press E on it: start its motion, its sound and its specks. Returns a line to say, if any. */
    function poke(thing, now, s, hour) {
      const k = thing.kind, prop = thing.prop;
      if (k.motion && s) moving[prop.id] = { kind: k, t0: now };
      if (S.audio && S.audio.fidget) S.audio.fidget(k.sound);
      if (s) spawn(k.specks, s, now);
      if (k.says === 'time') return { title: 'Tick, tock', text: timeSaid(hour) + '.' };
      return null;
    }

    function spawn(what, s, now) {
      const w = s.a[2], h = s.a[3], cx = s.x + w / 2;
      const add = function (o) { specks.push(Object.assign({ t0: now, life: 1.2 }, o)); };
      if (what === 'leaves' || what === 'apple') {
        for (let i = 0; i < 5; i++) add({ type: 'leaf', x: s.x + w * (0.2 + Math.random() * 0.6), y: s.y + h * (0.15 + Math.random() * 0.3), vx: (Math.random() - 0.5) * 10, vy: 8 + Math.random() * 8, life: 1.4 + Math.random() * 0.6, c: Math.random() < 0.5 ? '#5ac54f' : '#99e65f' });
        if (what === 'apple' && Math.random() < 0.6) add({ type: 'apple', x: s.x + w * (0.3 + Math.random() * 0.4), y: s.y + h * 0.35, floor: s.y + h - 2, vy: 0, life: 2.4 });
      } else if (what === 'dust') {
        for (let i = 0; i < 7; i++) add({ type: 'dust', x: s.x + Math.random() * w, y: s.y + h * (0.4 + Math.random() * 0.5), vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 6, life: 0.9 + Math.random() * 0.5 });
      } else if (what === 'ripple') {
        for (let i = 0; i < 3; i++) add({ type: 'ring', x: s.x + w * (0.35 + Math.random() * 0.3), y: s.y + h * (0.4 + Math.random() * 0.2), delay: i * 0.25, life: 1.3 });
      } else if (what === 'steam') {
        for (let i = 0; i < 5; i++) add({ type: 'steam', x: cx + (Math.random() - 0.5) * 3, y: s.y + 2, delay: i * 0.15, life: 1.4 });
      } else if (what === 'glint') {
        for (let i = 0; i < 3; i++) add({ type: 'glint', x: s.x + w * (0.2 + Math.random() * 0.6), y: s.y + h * (0.2 + Math.random() * 0.5), delay: i * 0.2, life: 0.6 });
      } else if (what === 'glow') {
        add({ type: 'glow', x: cx, y: s.y + h / 2, r: Math.max(w, h) * 0.9, life: 1.6 });
      } else if (what === 'chalk') {
        for (let i = 0; i < 6; i++) add({ type: 'dust', x: s.x + w * (0.3 + Math.random() * 0.4), y: s.y + h * 0.7, vx: (Math.random() - 0.5) * 4, vy: 3 + Math.random() * 3, life: 0.8, c: '#ffffff' });
      }
    }

    /*
     * Around drawing a prop: shift the sprite by its motion. Returns true when it pushed a
     * transform, so world-view calls end() after.
     */
    function begin(ctx, prop, s, now) {
      const m = moving[prop.id];
      if (!m || !s) return false;
      const k = m.kind.motion, dur = DURATION[k] || 1, e = (now - m.t0) / dur;
      if (e >= 1) { delete moving[prop.id]; return false; }
      const fall = 1 - e;                                  // it settles back to rest
      const w = s.a[2], h = s.a[3], bx = s.x + w / 2, by = s.y + h, top = s.y;
      ctx.save();
      if (k === 'sway') {
        const skew = Math.sin(e * Math.PI * 5) * 0.09 * fall;
        ctx.translate(0, by); ctx.transform(1, 0, -skew, 1, 0, 0); ctx.translate(0, -by);
      } else if (k === 'squash' || k === 'flap') {
        const q = Math.sin(e * Math.PI * (k === 'flap' ? 4 : 3)) * (k === 'flap' ? 0.14 : 0.1) * fall;
        ctx.translate(bx, by); ctx.scale(1 + q * 0.6, 1 - q); ctx.translate(-bx, -by);
      } else if (k === 'rattle' || k === 'wobble') {
        const amp = k === 'rattle' ? 1 : 1.5, sp = k === 'rattle' ? 40 : 18;
        ctx.translate(snap(Math.sin(e * sp) * amp * fall), 0);
      } else if (k === 'tilt') {
        const a = Math.sin(e * Math.PI * 4) * 0.08 * fall;
        ctx.translate(bx, top); ctx.rotate(a); ctx.translate(-bx, -top);
      } else if (k === 'spin') {
        const c = Math.cos(e * Math.PI * 6 * (1 - e * 0.4));
        ctx.translate(bx, 0); ctx.scale(Math.max(0.15, Math.abs(c)) * (c < 0 ? -1 : 1), 1); ctx.translate(-bx, 0);
      } else if (k === 'tick') {
        // a tiny nudge on each tick, four times
        const beat = Math.floor(e * 4), on = (e * 4) % 1 < 0.15;
        ctx.translate(on ? (beat % 2 ? px : -px) : 0, 0);
      }
      return true;
    }
    function end(ctx) { ctx.restore(); }

    function draw(ctx, now, dt) {
      specks = specks.filter(function (p) { return now - p.t0 < p.life + (p.delay || 0); });
      for (const p of specks) {
        const age = now - p.t0 - (p.delay || 0);
        if (age < 0) continue;
        const k = age / p.life, fade = 1 - k;
        if (p.type === 'leaf') {
          p.x += (p.vx + Math.sin(age * 6) * 8) * dt; p.y += p.vy * dt;
          ctx.globalAlpha = Math.min(1, fade * 2); ctx.fillStyle = p.c;
          ctx.fillRect(snap(p.x), snap(p.y), 2 * px, px);
        } else if (p.type === 'apple') {
          if (p.y < p.floor) { p.vy += 160 * dt; p.y = Math.min(p.floor, p.y + p.vy * dt); }
          ctx.globalAlpha = Math.min(1, fade * 3);
          ctx.fillStyle = '#e43b44'; ctx.fillRect(snap(p.x), snap(p.y), 3 * px, 3 * px);
          ctx.fillStyle = '#f77622'; ctx.fillRect(snap(p.x), snap(p.y), px, px);
          ctx.fillStyle = '#3e2731'; ctx.fillRect(snap(p.x + px), snap(p.y - px), px, px);
        } else if (p.type === 'dust') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          ctx.globalAlpha = fade * 0.7; ctx.fillStyle = p.c || '#e8dcc0';
          ctx.fillRect(snap(p.x), snap(p.y), px, px);
        } else if (p.type === 'ring') {
          const r = 2 + k * 11;
          ctx.globalAlpha = fade * 0.8; ctx.fillStyle = '#c8ecdf';
          for (let i = 0; i < 18; i++) {
            const a = i / 18 * Math.PI * 2;
            ctx.fillRect(snap(p.x + Math.cos(a) * r), snap(p.y + Math.sin(a) * r * 0.5), px, px);
          }
        } else if (p.type === 'steam') {
          ctx.globalAlpha = fade * 0.5; ctx.fillStyle = '#ffffff';
          ctx.fillRect(snap(p.x + Math.sin(age * 5 + p.t0) * 1.5), snap(p.y - age * 9), px, 2 * px);
        } else if (p.type === 'glint') {
          const a = Math.sin(k * Math.PI);
          ctx.globalAlpha = a; ctx.fillStyle = '#ffffff';
          ctx.fillRect(snap(p.x), snap(p.y - px), px, 3 * px);
          ctx.fillRect(snap(p.x - px), snap(p.y), 3 * px, px);
        } else if (p.type === 'glow') {
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
          g.addColorStop(0, 'rgba(255,170,220,' + (0.35 * Math.sin(k * Math.PI)).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(255,170,220,0)');
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
          ctx.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }

    return { ahead: ahead, poke: poke, begin: begin, end: end, draw: draw };
  }

  S.worldFidget = { KINDS: KINDS, kindOf: kindOf, timeSaid: timeSaid, create: create };
  if (typeof module === 'object' && module.exports) module.exports = S.worldFidget;
})(typeof window !== 'undefined' ? window : globalThis);
