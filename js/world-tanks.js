/*
 * Splice: what is growing in each culture tank, drawn inside the SpriteCook tank's glass.
 *
 * Felix (2026-12-13): "the cell tanks should change depending on what cell is in them".
 * A culture is a creature kind from js/creature.js (colour, freckles, how it swims) and,
 * once it has had some care, the variant js/cultures.js says it is leaning towards. So:
 *
 *   - the water takes the culture's glow colour, faint at planting, stronger as it grows;
 *   - the cells are little rods in that colour; freckled kinds carry dark specks;
 *   - Darters dart in straight runs, Paddlers wiggle along, Drifters hang and sink slowly;
 *   - giant cells are bigger, swift ones faster, radiant ones pulse, a sport has one odd
 *     cell of another colour, and a prismatic culture cycles through every colour;
 *   - amber kinds glow amber, mixed kinds come in stripes of two colours, dark kinds are pale.
 *
 * The cells, glow and bubbles are procedural, the abstract things docs/rules.md (rule 3)
 * lets code draw; the tank itself is the SpriteCook sprite under them.
 */
(function () {
  'use strict';
  const S = (globalThis.Splice = globalThis.Splice || {});

  const GLOW = { green: '#63c74d', red: '#e43b44', yellow: '#fee761', cyan: '#2ce8f5', blue: '#0099db',
    amber: '#feae34', mixed: '#b55088', none: '#c0cbdc' };
  const RAINBOW = ['#e43b44', '#feae34', '#fee761', '#63c74d', '#2ce8f5', '#0099db', '#b55088'];
  const INK = '#181425', WATER = '#193c3e', FOAM = '#2ce8f5', WHITE = '#ffffff', LEMON = '#fee761';
  // how each kind swims: speed across the glass, how far it wiggles, and whether it sinks
  const SWIM = {
    darter: { speed: 5.5, wiggle: 0.3, sink: 0 },
    paddler: { speed: 2.2, wiggle: 1.2, sink: 0 },
    drifter: { speed: 0.5, wiggle: 0.5, sink: 1 },
  };

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  /* Read a kind id ('green-freckled-darter') into its three parts. */
  function kindOf(id) {
    const p = String(id || '').split('-');
    return { colour: GLOW[p[0]] ? p[0] : 'none', freckled: p[1] === 'freckled', swim: SWIM[p[2]] ? p[2] : 'paddler' };
  }

  /*
   * Draw one tank's water and culture. `g` is the glass in room pixels {x, y, w, h};
   * `px` is one sheet pixel in room pixels (so the dots land on the art's grid);
   * `tank` is the stored tank or null; `shut` means the tank is not open yet.
   */
  function draw(ctx, g, t, tank, shut, seed, px) {
    const C = S.cultures;
    const snap = function (v) { return Math.round(v / px) * px; };
    ctx.fillStyle = shut ? INK : rgba(WATER, 0.7);
    ctx.fillRect(g.x, g.y, g.w, g.h);
    if (shut) {
      ctx.fillStyle = '#3a4466';
      for (let i = 0; i < 3; i++) ctx.fillRect(g.x + 1 + i * 4, g.y + g.h - 3, 2, px * 2);
      return;
    }
    const kind = tank ? kindOf(tank.kind) : null;
    const growth = tank ? Math.max(0, tank.growth || 0) : 0;
    const ready = !!(tank && C && C.stateOf(tank) === 'ready');
    const v = tank && growth > 0 && C && C.variantOf ? (C.variantOf(tank) || {}).id : null;
    const prism = v === 'prismatic';
    const colourAt = function (i) {
      if (!kind) return GLOW.none;
      if (prism) return RAINBOW[Math.floor(t * 2 + i) % RAINBOW.length];
      if (kind.colour === 'mixed') return i % 2 ? GLOW.cyan : GLOW.red;
      return GLOW[kind.colour];
    };

    // the water takes the culture's colour, more of it as the culture grows
    if (kind) {
      const pulse = v === 'radiant' ? 0.08 * (1 + Math.sin(t * 3)) : 0;
      ctx.fillStyle = rgba(colourAt(0), (kind.colour === 'none' ? 0.08 : 0.16) + growth * 0.07 + (ready ? 0.08 : 0) + pulse);
      ctx.fillRect(g.x, g.y, g.w, g.h);
    }
    // deeper water at the bottom, light at the surface, a glint down the glass
    ctx.fillStyle = rgba(INK, 0.3); ctx.fillRect(g.x, g.y + g.h * 0.6, g.w, g.h * 0.4);
    ctx.fillStyle = rgba(FOAM, 0.35); ctx.fillRect(g.x, g.y + 2, g.w, px * 2);
    ctx.fillStyle = rgba(WHITE, 0.45);
    for (let i = 0; i < 6; i++) ctx.fillRect(g.x + 2 + Math.floor(i / 2) * px, g.y + 3 + i * px * 2, px, px * 2);

    // bubbles: a still tank bubbles slowly, a busy one quickly
    ctx.fillStyle = rgba(FOAM, 0.7);
    const fizz = 6 + growth * 3 + (v === 'swift' ? 6 : 0);
    for (let i = 0; i < 3; i++) {
      const by = g.y + g.h - ((t * fizz + i * 7 + seed * 5) % g.h);
      ctx.fillRect(g.x + 2 + i * 3 + Math.round(Math.sin(t * 2 + i)), snap(by), px * 2, px * 2);
    }
    if (!kind) return;

    // the cells
    const swim = SWIM[kind.swim];
    const speed = swim.speed * (v === 'swift' ? 1.8 : 1);
    const big = v === 'giant' ? 1.6 : 1;
    const n = Math.min(9, 2 + growth * 2 + (ready ? 2 : 0));
    const len = Math.max(px * 2, snap(2.4 * big)), thick = Math.max(px * 2, snap(1.4 * big));
    for (let i = 0; i < n; i++) {
      const lane = (i * 0.37 + seed * 0.21) % 1;
      // each cell crosses the tank and back; darters in a straight run, paddlers with a wiggle
      const run = (t * speed + i * 3.1 + seed) % (2 * (g.w - len));
      const goingRight = run < g.w - len;
      const along = goingRight ? run : 2 * (g.w - len) - run;
      let y = g.y + 3 + lane * (g.h - 6) + Math.sin(t * speed * 1.3 + i) * swim.wiggle;
      if (swim.sink) y = g.y + 3 + ((lane * (g.h - 6) + t * 0.6 + i) % (g.h - 6));
      const x = g.x + along, c = colourAt(i);
      const odd = v === 'sport' && i === 0;
      ctx.fillStyle = rgba(odd ? GLOW.blue : c, 0.35);                     // its glow
      ctx.fillRect(snap(x - px), snap(y - px), len + px * 2, thick + px * 2);
      ctx.fillStyle = odd ? LEMON : c;                                      // the rod
      ctx.fillRect(snap(x), snap(y), len, thick);
      ctx.fillStyle = WHITE;                                                // a highlight
      ctx.fillRect(snap(goingRight ? x + len - px * 2 : x + px), snap(y), px, px);
      if (kind.freckled) {
        ctx.fillStyle = INK;
        ctx.fillRect(snap(x + len / 2), snap(y + thick - px), px, px);
      }
    }
    // the season's strains each show what the open window let in
    if (v === 'frost') {                                                     // ice crystals on the glass
      ctx.fillStyle = rgba(WHITE, 0.7);
      for (let i = 0; i < 5; i++) ctx.fillRect(g.x + ((i * 7 + seed) % (g.w - 2)), g.y + 2 + ((i * 5) % 4) * px, px, px);
    } else if (v === 'leafmould') {                                          // a leaf sinking, being eaten
      ctx.fillStyle = '#b86f50';
      const ly = g.y + 3 + ((t * 1.5 + seed) % (g.h - 6));
      ctx.fillRect(snap(g.x + g.w * 0.6), snap(ly), px * 3, px * 2);
    } else if (v === 'petrichor') {                                          // a fine branching thread, like Streptomyces
      ctx.fillStyle = rgba('#e8b796', 0.8);
      for (let i = 0; i < 6; i++) ctx.fillRect(g.x + 2 + i * 2, g.y + g.h - 3 - (i % 3) * px * 2, px * 2, px);
    } else if (v === 'thermo') {                                             // the water shimmers with heat
      ctx.fillStyle = rgba('#feae34', 0.12 + 0.08 * Math.sin(t * 4 + seed));
      ctx.fillRect(g.x, g.y, g.w, g.h);
    }
    // a ready culture sparkles at the surface
    if (ready) {
      ctx.fillStyle = LEMON;
      for (let i = 0; i < 3; i++) {
        if (Math.sin(t * 3 + i * 2.1) < 0.4) continue;
        ctx.fillRect(g.x + 2 + i * 3, g.y + 3 + (i % 2) * 5, px * 2, px * 2);
      }
    }
  }

  const api = { draw: draw, kindOf: kindOf };
  S.worldTanks = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})();
