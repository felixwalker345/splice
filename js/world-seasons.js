/*
 * The seasons on the campus, drawn (js/seasons.js says which season and what weather).
 * Everything here is abstract: a colour wash, specks on the ground, things drifting in
 * the air, and light. No sprite is drawn (docs/rules.md, rule 3).
 *
 *   ground  over the tiles, under the props: leaf litter, frost and snow, spring flowers
 *   air     over the props, under the light: the season's wash, falling leaves, snow,
 *           blossom petals, thistledown, morning mist
 *   glow    over the light: festival light (lanterns at midwinter, confetti by day,
 *           fireworks over the summer conference), snow glinting under the lamps
 *
 * The scene comes from js/world-view.js: { room, t, dt, w, h, view, calm, night, season,
 * weather, festival, lanterns }. Pure helpers (lanternSpots, groundSpecks) are exported
 * for the tests.
 */
(function (root) {
  'use strict';
  const S = (root.Splice = root.Splice || {});
  const TILE = 16;

  function hash(x, y) { return ((x * 73856093) ^ (y * 19349663)) >>> 0; }

  /* Where the midwinter lanterns hang: every so often along the paths, in room px. */
  function lanternSpots(tiles) {
    const out = [];
    for (let y = 0; y < tiles.length; y++) {
      for (let x = 0; x < tiles[y].length; x++) {
        if (tiles[y][x] !== '=') continue;
        if (hash(x, y) % 4 !== 0) continue;
        out.push({ x: x * TILE + 8, y: y * TILE + 4, seed: hash(y, x) % 997 });
      }
    }
    return out;
  }

  /* Specks on the ground for a season: [{ x, y, c }] in room px, never on water. */
  function groundSpecks(tiles, kind, colours) {
    const out = [];
    if (!kind) return out;
    const per = kind === 'litter' ? 5 : 3;
    for (let y = 0; y < tiles.length; y++) {
      for (let x = 0; x < tiles[y].length; x++) {
        const ch = tiles[y][x];
        if (ch === 'r' || ch === '~') continue;
        if (kind === 'flowers' && ch === '=') continue;
        for (let k = 0; k < per; k++) {
          const h = hash(x * 7 + k, y * 13 + k * 3);
          if (kind === 'flowers' && h % 2) continue;
          out.push({ x: x * TILE + (h % 16), y: y * TILE + ((h >>> 5) % 16), c: colours[(h >>> 9) % colours.length] });
        }
      }
    }
    return out;
  }

  function create(opts) {
    const AS = (opts && opts.scale) || 1;
    const px = 1 / AS;
    const snap = function (v) { return Math.round(v * AS) / AS; };
    let bits = [], lastRoom = '', lastSeason = '', specks = [], lamps = [], sparks = [], nextBurst = 2, rockets = [];

    function reset(sc) {
      lastRoom = sc.room.id; lastSeason = sc.season;
      bits = []; sparks = []; rockets = [];
      const look = S.seasons && S.seasons.LOOK ? S.seasons.LOOK[sc.season] : null;
      specks = sc.room.outdoor && look ? groundSpecks(sc.room.tiles, look.ground, look.colours) : [];
      lamps = sc.room.outdoor ? lanternSpots(sc.room.tiles) : [];
    }

    function lookOf(sc) { return S.seasons && S.seasons.LOOK ? S.seasons.LOOK[sc.season] : null; }

    /* ---- ground ---- */
    function ground(ctx, sc) {
      const look = lookOf(sc);
      if (!look || !sc.room.outdoor) return;
      const tiles = sc.room.tiles;
      if (look.ground === 'frost') {
        // a white cover on everything but the water; heavier while it snows
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = sc.weather === 'snow' ? 0.5 : 0.3;
        for (let y = 0; y < tiles.length; y++) {
          let x0 = -1;
          for (let x = 0; x <= tiles[y].length; x++) {
            const dry = x < tiles[y].length && tiles[y][x] !== 'r' && tiles[y][x] !== '~';
            if (dry && x0 < 0) x0 = x;
            if (!dry && x0 >= 0) { ctx.fillRect(x0 * TILE, y * TILE, (x - x0) * TILE, TILE); x0 = -1; }
          }
        }
      }
      ctx.globalAlpha = look.ground === 'frost' ? 0.7 : 0.85;
      for (const s of specks) {
        ctx.fillStyle = s.c;
        const big = look.ground === 'flowers';
        ctx.fillRect(snap(s.x), snap(s.y), px * (big || look.ground === 'litter' ? 2 : 1), px * (big ? 2 : 1));
      }
      ctx.globalAlpha = 1;
    }

    /* ---- air ---- */
    function spawn(sc, kind, colours) {
      const v = sc.view;
      return { x: v.x + Math.random() * (v.w + 40) - 20, y: v.y - 6 - Math.random() * v.h * 0.2,
        p: Math.random() * 7, s: 0.6 + Math.random() * 0.8, c: colours[Math.floor(Math.random() * colours.length)], kind: kind };
    }
    function air(ctx, sc) {
      const look = lookOf(sc);
      if (!look) return;
      const t = sc.t, dt = sc.calm ? 0 : sc.dt, v = sc.view;
      if (sc.room.outdoor) {
        // the season's wash over the whole campus
        ctx.save();
        ctx.globalCompositeOperation = look.op;
        ctx.fillStyle = 'rgba(' + look.tint.slice(0, 3).join(',') + ',' + look.tint[3] + ')';
        ctx.fillRect(v.x - 2, v.y - 2, v.w + 4, v.h + 4);
        ctx.restore();
      }
      if (!sc.room.outdoor) return;
      // what drifts: snow when it snows, a few flakes in any winter hour, or the season's own
      let kind = look.air, want = 0;
      if (sc.weather === 'snow') { kind = 'snow'; want = sc.calm ? 50 : 170; }
      else if (sc.weather === 'rain') want = 0;
      else want = kind === 'leaves' ? 26 : kind === 'flurry' ? 18 : kind === 'petals' ? 22 : 12;
      if (sc.calm) want = Math.min(want, 30);
      const colours = kind === 'snow' || kind === 'flurry' ? ['#ffffff', '#ffffff', '#c0cbdc'] : look.colours;
      while (bits.length < want) { const b = spawn(sc, kind, colours); b.y = v.y + Math.random() * v.h; bits.push(b); }
      if (bits.length > want) bits.length = want;
      const wind = 6 + 4 * Math.sin(t * 0.11);
      for (const b of bits) {
        if (b.kind === 'leaves') { b.y += dt * 9 * b.s; b.x += dt * (wind + 6 * Math.sin(t * 1.3 + b.p)); }
        else if (b.kind === 'petals') { b.y += dt * 6 * b.s; b.x += dt * (wind * 1.2 + 4 * Math.sin(t * 1.7 + b.p)); }
        else if (b.kind === 'down') { b.y += dt * (1.5 * Math.sin(t * 0.6 + b.p) - 0.3); b.x += dt * (wind * 0.8); }
        else { b.y += dt * 14 * b.s; b.x += dt * (wind * 0.4 + 3 * Math.sin(t * 0.8 + b.p)); }
        if (b.y > v.y + v.h + 4 || b.x > v.x + v.w + 24 || b.y < v.y - 30) Object.assign(b, spawn(sc, b.kind, colours));
        ctx.fillStyle = b.c;
        ctx.globalAlpha = b.kind === 'down' ? 0.7 : 0.9;
        if (b.kind === 'leaves' || b.kind === 'petals') {
          // a leaf tumbles: wide, then edge-on
          const w = Math.abs(Math.sin(t * 3 + b.p)) > 0.4 ? 2 : 1;
          ctx.fillRect(snap(b.x), snap(b.y), px * w, px * (3 - w));
        } else if (b.kind === 'snow' && b.s > 0.9) {
          ctx.fillRect(snap(b.x), snap(b.y), px * 2, px * 2);
        } else {
          ctx.fillRect(snap(b.x), snap(b.y), px, px);
        }
      }
      ctx.globalAlpha = 1;
      if (sc.weather === 'mist') {
        // low banks of mist drifting along, thinning as the morning goes
        for (let i = 0; i < 4; i++) {
          const y = v.y + v.h * (0.2 + i * 0.22) + 6 * Math.sin(t * 0.2 + i);
          const x = v.x + ((t * (4 + i) + i * 90) % (v.w + 160)) - 80;
          const g = ctx.createRadialGradient(x, y, 0, x, y, 90);
          g.addColorStop(0, 'rgba(255,255,255,0.28)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x - 90, y - 90, 180, 180);
        }
        ctx.fillStyle = 'rgba(192,203,220,0.14)';
        ctx.fillRect(v.x - 2, v.y - 2, v.w + 4, v.h + 4);
      }
    }

    /* ---- festival light ---- */
    function blob(ctx, x, y, r, rgb, a) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function rgbOf(hex) {
      const n = parseInt(hex.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(',');
    }
    function lanterns(ctx, sc) {
      const colours = sc.lanterns && sc.lanterns.length ? sc.lanterns : ['#63c74d', '#2ce8f5', '#fee761'];
      const lit = Math.max(0.35, sc.night);
      ctx.globalCompositeOperation = 'lighter';
      lamps.forEach(function (l, i) {
        const c = colours[i % colours.length];
        const bob = sc.calm ? 0 : Math.sin(sc.t * 1.2 + l.seed) * 1.5;
        const breathe = sc.calm ? 1 : 0.8 + 0.2 * Math.sin(sc.t * 2 + l.seed);
        blob(ctx, l.x, l.y + bob, 30, rgbOf(c), 0.45 * lit * breathe);
        ctx.fillStyle = '#3e2731';
        ctx.fillRect(snap(l.x), snap(l.y + bob - 7), px, 5);
        ctx.fillStyle = c;
        ctx.fillRect(snap(l.x - 2), snap(l.y + bob - 2), 4, 4);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.8 * breathe;
        ctx.fillRect(snap(l.x - 1), snap(l.y + bob - 1), 2, 2);
        ctx.globalAlpha = 1;
      });
      // spores of light rising off the quad
      if (sc.calm) return;
      while (sparks.length < 30) {
        sparks.push({ x: sc.view.x + Math.random() * sc.view.w, y: sc.view.y + sc.view.h + Math.random() * 20,
          v: 5 + Math.random() * 6, p: Math.random() * 6, c: colours[Math.floor(Math.random() * colours.length)] });
      }
      for (const s of sparks) {
        s.y -= sc.dt * s.v; s.x += Math.sin(sc.t + s.p) * sc.dt * 4;
        if (s.y < sc.view.y - 6) { s.y = sc.view.y + sc.view.h + 4; s.x = sc.view.x + Math.random() * sc.view.w; }
        blob(ctx, s.x, s.y, 4, rgbOf(s.c), 0.5 * lit);
        ctx.fillStyle = s.c;
        ctx.fillRect(snap(s.x), snap(s.y), px, px);
      }
    }
    const CONFETTI = ['#e43b44', '#feae34', '#fee761', '#63c74d', '#0099db', '#b55088'];
    function confetti(ctx, sc) {
      if (sc.calm) return;
      nextBurst -= sc.dt;
      if (nextBurst <= 0) {
        nextBurst = 2.5 + Math.random() * 3;
        const x = sc.view.x + sc.view.w * (0.2 + Math.random() * 0.6), y = sc.view.y + sc.view.h * (0.2 + Math.random() * 0.4);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 40;
          rockets.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, age: 0, life: 2 + Math.random(),
            c: CONFETTI[i % CONFETTI.length], p: Math.random() * 6, fw: false });
        }
      }
      fly(ctx, sc, 30);
    }
    function fireworks(ctx, sc) {
      if (sc.calm || sc.night < 0.45) return;
      nextBurst -= sc.dt;
      if (nextBurst <= 0) {
        nextBurst = 1.6 + Math.random() * 2.4;
        const x = sc.view.x + sc.view.w * (0.15 + Math.random() * 0.7), y = sc.view.y + sc.view.h * (0.12 + Math.random() * 0.3);
        const c = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2, sp = 34 + Math.random() * 10;
          rockets.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 1.4 + Math.random() * 0.5, c: c, p: 0, fw: true });
        }
      }
      fly(ctx, sc, 18);
    }
    function fly(ctx, sc, gravity) {
      const dt = sc.dt;
      rockets = rockets.filter(function (r) { return r.age < r.life; });
      for (const r of rockets) {
        r.age += dt;
        r.vx *= 1 - dt * 1.6; r.vy = r.vy * (1 - dt * 1.6) + gravity * dt;
        r.x += r.vx * dt; r.y += r.vy * dt;
        const k = 1 - r.age / r.life;
        if (r.fw) blob(ctx, r.x, r.y, 5, rgbOf(r.c), 0.4 * k);
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.fillStyle = r.c;
        const flip = !r.fw && Math.sin(sc.t * 8 + r.p) > 0;
        ctx.fillRect(snap(r.x), snap(r.y), px * (flip ? 2 : 1), px * (flip ? 1 : 2));
      }
      ctx.globalAlpha = 1;
    }
    function glow(ctx, sc) {
      if (!sc.room.outdoor) return;
      const f = sc.festival;
      if (f === 'living-light') lanterns(ctx, sc);
      else if ((f === 'open-day' || f === 'science-fair') && sc.night < 0.5) confetti(ctx, sc);
      else if (f === 'conference') fireworks(ctx, sc);
      // snow on the ground glints after dark
      if (sc.season === 'winter' && sc.night > 0.4 && !sc.calm) {
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 12; i++) {
          const ph = (sc.t * 0.7 + i * 0.29) % 1;
          if (ph > 0.25) continue;
          const k = Math.floor(sc.t * 0.7 + i * 0.29);
          const x = sc.view.x + ((i * 131 + k * 71) % Math.max(1, Math.floor(sc.view.w)));
          const y = sc.view.y + ((i * 89 + k * 43) % Math.max(1, Math.floor(sc.view.h)));
          ctx.globalAlpha = 1 - ph * 4;
          ctx.fillRect(snap(x), snap(y), px, px);
        }
        ctx.globalAlpha = 1;
      }
    }

    function draw(phase, ctx, sc) {
      if (!sc || !sc.season) return;
      if (sc.room.id !== lastRoom || sc.season !== lastSeason) reset(sc);
      ctx.save();
      if (phase === 'ground') ground(ctx, sc);
      else if (phase === 'air') air(ctx, sc);
      else if (phase === 'glow') glow(ctx, sc);
      ctx.restore();
    }

    return { draw: draw };
  }

  const api = { create: create, lanternSpots: lanternSpots, groundSpecks: groundSpecks };
  S.worldSeasons = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
