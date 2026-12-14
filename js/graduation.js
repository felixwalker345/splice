/*
 * Splice: graduation day, and the credits.
 *
 * The story ends on "Kept" (js/arc.js): the lab survives the review. This is what comes
 * after, the thing the whole game has been quietly walking towards. One evening at dusk
 * the player walks the campus's one formal line, from the bridge through the gate and
 * across the quad to the dining hall door, in a gown. Everyone they befriended is standing
 * along the way, the closest nearest the door. Jars of the lantern-night strains light the
 * path a step ahead. Professor Ode, on the hall step, says a few words that could only be
 * about this player. Then the credits, as a slow drift round the campus, and the music
 * finally plays the title theme all the way through. Then the lab, which is theirs now.
 *
 * This file is the plan: who stands where, what Ode says, what the credits say and the
 * score under it all. Plain data and pure functions; no DOM, no storage, no randomness,
 * so the same save always gets the same ceremony. js/graduation-ui.js stages it.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.graduation = api;
  }
})(function () {
  'use strict';

  const TILE = 16;

  /* ------------------------------------------------------------- the walk */

  /*
   * The route, in campus room px (js/world.js): the axis runs on columns 31-32, so its
   * middle is x 512. Up off the bridge, under the arch, onto the lawn, round the west side
   * of the founder's statue (she stands on the axis), and to the hall door's step.
   */
  const AXIS_X = 32 * TILE;
  const ROUTE = Object.freeze([
    Object.freeze([AXIS_X, 568]),
    Object.freeze([AXIS_X, 330]),
    Object.freeze([AXIS_X - 26, 300]),
    Object.freeze([AXIS_X - 34, 262]),
    Object.freeze([AXIS_X - 36, 236]),
    Object.freeze([AXIS_X - 34, 220]),
  ]);
  /*
   * Professor Ode on the hall step, facing down the axis. The founder's statue stands
   * between the lawn and the door, so the walker stops at her shoulder, not behind her.
   */
  const ODE = Object.freeze([AXIS_X - 12, 200]);
  /* Slow: a ceremony, not a commute (the world walks at 64 px a second). */
  const WALK_SPEED = 13;

  /*
   * Where the guests stand, best spot first: in pairs either side of the lawn from the hall
   * outwards, then on the gate street. The first pair is beside the door.
   */
  const SPOTS = Object.freeze([
    [AXIS_X - 80, 214], [AXIS_X + 46, 222],
    [AXIS_X - 98, 246], [AXIS_X + 58, 252],
    [AXIS_X - 104, 278], [AXIS_X + 62, 282],
    [AXIS_X - 82, 306], [AXIS_X + 46, 308],
    [AXIS_X - 40, 470], [AXIS_X + 40, 468],
    [AXIS_X - 44, 506], [AXIS_X + 44, 508],
    [AXIS_X - 40, 540], [AXIS_X + 40, 542],
  ].map(Object.freeze));

  /* The lantern-night strains, one colour per fluorescent protein the game knows. */
  const GLOWS = Object.freeze(['green', 'cyan', 'yellow', 'red', 'orchid']);
  /* Jars either side of the path, every 30 px from the bridge to the step. */
  function lanterns() {
    const out = [];
    let i = 0;
    for (let y = 556; y >= 236; y -= 30) {
      if (y > 340 && y < 450) continue;    // under the arch: it has its own lamps
      const off = y < 320 ? 22 : 16;
      out.push({ x: AXIS_X - off - (y < 320 && y > 230 ? 30 : 0), y: y, glow: GLOWS[i % GLOWS.length] });
      out.push({ x: AXIS_X + off, y: y + 4, glow: GLOWS[(i + 2) % GLOWS.length] });
      i += 1;
    }
    return out;
  }

  /* The length of the route in px, for timing. */
  function routeLength() {
    let d = 0;
    for (let i = 1; i < ROUTE.length; i++) d += Math.hypot(ROUTE[i][0] - ROUTE[i - 1][0], ROUTE[i][1] - ROUTE[i - 1][1]);
    return d;
  }

  /*
   * Where the walker is after `dist` px of the route: { x, y, facing, done }.
   */
  function along(dist) {
    let left = Math.max(0, dist);
    for (let i = 1; i < ROUTE.length; i++) {
      const a = ROUTE[i - 1], b = ROUTE[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (left <= len) {
        const k = len ? left / len : 1;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const facing = Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
        return { x: a[0] + dx * k, y: a[1] + dy * k, facing: facing, done: false };
      }
      left -= len;
    }
    const end = ROUTE[ROUTE.length - 1];
    return { x: end[0], y: end[1], facing: 'up', done: true };
  }

  /* ------------------------------------------------------------ the guests */

  /* How a friendship reads, nearest first (js/friends.js LEVELS ids). */
  const NEARNESS = Object.freeze(['close', 'friend', 'warm', 'met']);

  /*
   * Who comes, and where they stand. `roster` is js/friends.js roster(): everybody met,
   * warmest first, { id, name, points, level: { id } }. `drawn` says whether a person has
   * a drawing to stand in (the clients do not, yet). Ode is not a guest: she is on the
   * step. The warmest get the spots nearest the door.
   */
  function guests(roster, drawn) {
    const list = (Array.isArray(roster) ? roster : []).filter(function (r) {
      return r && r.id && r.id !== 'ode' && (!drawn || drawn(r.id));
    }).slice().sort(function (a, b) {
      return (b.points || 0) - (a.points || 0) || (a.id < b.id ? -1 : 1);
    });
    return list.slice(0, SPOTS.length).map(function (r, i) {
      const level = (r.level && r.level.id) || 'met';
      return { id: r.id, name: r.name || r.id, level: level, x: SPOTS[i][0], y: SPOTS[i][1] };
    });
  }

  /*
   * What a guest does as you pass, when their own story has no graduation line of its own
   * (js/arcs.js gives one through Splice.friendship.farewell). By how close you became;
   * the n-th person at a level gets that level's n-th line, so nobody repeats anybody.
   */
  const PASSING = Object.freeze({
    close: Object.freeze([
      '%s catches your hand as you pass and is the last to let go.',
      '%s has very clearly been crying, and will deny it until the end of time.',
      '%s mouths "told you" and grins like they planned all of it.',
      '%s straightens your hood without asking, the way they fixed your clips on the bench.',
    ]),
    friend: Object.freeze([
      '%s raises a paper cup from the buttery, as a toast.',
      '%s claps louder than anybody near them and does not care who looks.',
      '%s says your name once, quietly, as if checking it still fits.',
      '%s holds up a hand for you to slap on the way past.',
    ]),
    warm: Object.freeze([
      '%s nods, the way people do at the end of a good term.',
      '%s waves from the back.',
      '%s has brought a lantern of their own, slightly the wrong colour.',
    ]),
    met: Object.freeze([
      '%s is not completely sure where they know you from, and claps anyway.',
      '%s came for the free sherry, and stays for you.',
    ]),
  });
  const PELLET = 'Pellet sits in the middle of the path, then gets up and walks beside you to the door.';

  function passingLine(guest, nth) {
    if (guest.id === 'pellet') return PELLET;
    const pool = PASSING[guest.level] || PASSING.met;
    return pool[nth % pool.length].replace('%s', guest.name);
  }

  /* One line per guest, in walking order (furthest from the door first). */
  function passing(list, farewell) {
    const seen = {};
    return list.slice().reverse().map(function (g) {
      const own = typeof farewell === 'function' ? farewell(g.id) : null;
      if (own) return { id: g.id, name: g.name, line: own, own: true };
      const n = seen[g.level] || 0;
      if (g.id !== 'pellet') seen[g.level] = n + 1;
      return { id: g.id, name: g.name, line: passingLine(g, n), own: false };
    });
  }

  /* ------------------------------------------------------------ the speech */

  function first(name) {
    const n = String(name || '').trim();
    return n ? n.split(/\s+/)[0] : '';
  }

  function listNames(names) {
    if (names.length <= 1) return names.join('');
    return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  }

  /* Lowercase a memory's first letter so it reads inside a sentence. */
  function inline(line) {
    const s = String(line || '').trim().replace(/[.!]+$/, '');
    return s ? s.charAt(0).toLowerCase() + s.slice(1) : '';
  }

  /*
   * Ode's speech, from what this player actually did. `facts`:
   *   name        the player's name (profile)
   *   stars       stars earned on the chapter board
   *   rank        the rank's name (js/ranks.js)
   *   friends     the guests, warmest first ({ name, level })
   *   companion   the companion cell's name, or null
   *   memories    js/scrapbook.js memories(): { title, line }, oldest first
   *   rivalry     'won', 'lost' or null: the glow-off
   *   dish        true if the windowsill dish was relit
   *   mystery     true if the Glenbrae mystery was put to her
   * Returns { title, who, lines }, in the shape of a js/arc.js beat.
   */
  function speech(facts) {
    const f = facts || {};
    const name = String(f.name || '').trim() || 'our student';
    const lines = [];
    lines.push('Professor Ode does not use the lectern. She stands on the hall step with the door ' +
      'open behind her, and the whole quad goes quiet without being asked.');
    lines.push('"I was asked to keep this short. I am asked that every year, and every year I ' +
      'disappoint somebody."');
    lines.push('"' + name + ' arrived to a corner bench with nothing on it but a box, which I moved ' +
      'to the floor. The drawer stuck. It still sticks."');

    /* What they did, in their own scrapbook's words where there are any. */
    const mem = (Array.isArray(f.memories) ? f.memories : []).filter(function (m) { return m && m.line; });
    const picked = [];
    if (mem.length) {
      picked.push(mem[0]);
      if (mem.length > 2) picked.push(mem[Math.floor(mem.length / 2)]);
      if (mem.length > 1) picked.push(mem[mem.length - 1]);
    }
    if (picked.length) {
      lines.push('"I remember ' + inline(picked[0].line) + '. I wrote it down, which I do not do."');
      if (picked.length === 3) lines.push('"I remember ' + inline(picked[1].line) + ', and ' +
        inline(picked[2].line) + '."');
      else if (picked.length === 2) lines.push('"And I remember ' + inline(picked[1].line) + '."');
    }

    if (f.stars > 0) {
      lines.push('"' + f.stars + ' stars on the chapter board. I counted them twice, because the ' +
        'first time I did not believe it."');
    }
    if (f.rivalry === 'won') {
      lines.push('"You beat Imogen Vance at the glow-off, in public, and then carried her kit back ' +
        'to her lab. She has asked me not to mention the second part. I am mentioning it."');
    } else if (f.rivalry === 'lost') {
      lines.push('"You lost the glow-off to Imogen Vance and came in the next morning anyway. That ' +
        'is rarer than winning, and it is worth more."');
    }
    if (f.dish) {
      lines.push('"There was a dish on my windowsill that had not glowed since 2003. It glows now. ' +
        'I have stopped pretending I do not look at it."');
    }
    if (f.mystery) {
      lines.push('"You found out who built this place, and why it glows. I had been waiting twenty ' +
        'years for somebody to ask the right question."');
    }

    const friends = (Array.isArray(f.friends) ? f.friends : []).filter(function (g) {
      return g && g.name && g.id !== 'pellet' && (g.level === 'close' || g.level === 'friend');
    }).slice(0, 3).map(function (g) { return first(g.name) === 'Dr' || first(g.name) === 'Professor' ? g.name : first(g.name); });
    if (friends.length) {
      lines.push('"' + listNames(friends) + (friends.length === 1 ? ' is' : ' are') +
        ' standing out here in the cold for you. Nobody asked them to. That is what a lab is: ' +
        'the people who turn up."');
    } else {
      lines.push('"The cat came. The cat does not come to these."');
    }
    if (f.companion) {
      lines.push('"And the small bright thing at your shoulder, which I am told is called ' +
        f.companion + ', has not stopped glowing since the gate. Neither, I notice, have you."');
    }
    lines.push('"The department asked me what a teaching lab is for. I did not have a good answer ' +
      'at the time. I have one now. It is standing in front of me in a borrowed gown."');
    lines.push('"' + name + ', of the east corridor teaching lab' + (f.rank ? ', ' + f.rank : '') +
      '. Graduated. Go on, then."');
    return { id: 'graduation', title: 'Graduation', who: 'Professor Ode', lines: lines };
  }

  /* ------------------------------------------------------------ the credits */

  /*
   * The credits, card by card: { head, lines }. Felix's name comes first and alone. The
   * cast follows in the order the player grew close to them, and the player is in it.
   * Every outside source here is one CREDITS.md already names.
   */
  function credits(facts) {
    const f = facts || {};
    const cards = [];
    cards.push({ head: 'Made by', lines: ['Felix Walker'], big: true });
    const cast = ['You, as ' + (String(f.name || '').trim() || 'yourself')];
    cast.push('Professor Ode, as herself');
    for (const g of (Array.isArray(f.friends) ? f.friends : [])) if (g && g.name && g.id !== 'ode') cast.push(g.name);
    cards.push({ head: 'Starring', lines: cast });
    if (f.companion) cards.push({ head: 'And introducing', lines: [f.companion + ', a single cell'] });
    cards.push({ head: 'Game design, story and direction', lines: ['Felix Walker'] });
    cards.push({ head: 'Code', lines: ['Written with Claude, by Anthropic', 'for Felix Walker'] });
    cards.push({ head: 'Sprites', lines: ['Generated with SpriteCook', 'and every one chosen by Felix Walker'] });
    cards.push({ head: 'Part glyphs', lines: ['SBOL Visual, by the SBOL developers', 'CC BY 4.0'] });
    cards.push({ head: 'Promoter strengths', lines: ['The iGEM Registry of Standard Biological Parts', 'measured by Chris Anderson and Berkeley iGEM, 2006'] });
    cards.push({ head: 'Palette', lines: ['Endesga 32, by Endesga'] });
    cards.push({ head: 'Type', lines: ['Jersey 10, by Sarah Cadigan-Fried', 'Tiny5, by Gissio'] });
    cards.push({ head: 'Music and sound', lines: ['Written in code, note by note', 'played live by your browser'] });
    cards.push({ head: 'With thanks to', lines: ['Escherichia coli, every one of them',
      'the green fluorescent protein, for the light', 'and everybody who was ever told the drawer sticks'] });
    cards.push({ head: '', lines: ['Thank you for playing.'], big: true });
    return cards;
  }

  /* ------------------------------------------------------------ the music */

  /*
   * Two scores, for js/audio.js playScore: { notes, drums, steps, stepLen }. Notes are
   * { voice, midi, t, len, vel } in sixteenths. `composer` is Splice.audio.composer, for
   * the theme and its chords, so the ending plays the same tune the title does.
   *
   *   walk     slow pads and a bass, and halfway along the walk the theme's first notes
   *            creep in, quietly, an octave up: you can tell what it is going to be
   *   credits  the theme all the way through, three times, each time with more under it:
   *            alone over the pad; with the arpeggio, bass and a harmony; then with drums,
   *            the whole band, ending on the home chord held long
   */
  function triad(key, deg, octave) {
    const out = [];
    for (const k of [0, 2, 4]) out.push(degree(key, deg + k, octave));
    return out;
  }
  function degree(key, d, octave) {
    const s = key.scale;
    const i = ((d % 7) + 7) % 7;
    return key.root + s[i] + 12 * (Math.floor(d / 7) + (octave || 0));
  }

  function score(composer, part) {
    const C = composer || {};
    const theme = C.THEME, chords = C.THEME_CHORDS || [0, 3, 6, 4, 0, 6, 4, 0];
    const key = C.TITLE_KEY;
    if (!theme || !key) return null;
    const notes = [], drums = [];
    const bar = 16;
    let at = 0;
    function themeBar(b, vel, octave) {
      for (const n of theme[b % 8]) notes.push({ voice: 'lead', midi: degree(key, n[2], octave), t: at + n[0], len: n[1], vel: vel });
    }
    function padBar(b, vel) {
      for (const m of triad(key, chords[b % 8], 0)) notes.push({ voice: 'pad', midi: m, t: at, len: bar, vel: vel });
    }
    function bassBar(b, vel, pulse) {
      const root = degree(key, chords[b % 8], -1);
      if (!pulse) { notes.push({ voice: 'bass', midi: root, t: at, len: bar, vel: vel }); return; }
      for (let s = 0; s < bar; s += 4) notes.push({ voice: 'bass', midi: s === 8 ? root + 7 : root, t: at + s, len: 3, vel: vel });
    }
    function arpBar(b, vel) {
      const tones = triad(key, chords[b % 8], 1);
      for (let s = 0; s < bar; s += 2) notes.push({ voice: 'arp', midi: tones[[0, 1, 2, 1][(s / 2) % 4]], t: at + s, len: 2, vel: vel });
    }
    function harmBar(b, vel) {
      for (const n of theme[b % 8]) if (n[1] >= 2) notes.push({ voice: 'harm', midi: degree(key, n[2] - 2, 1), t: at + n[0], len: n[1], vel: vel });
    }

    if (part === 'walk') {
      for (let b = 0; b < 12; b++) {
        padBar(b, b < 2 ? 0.25 + b * 0.1 : 0.45);
        bassBar(b, 0.5, false);
        /* from bar five, the opening of each theme bar, alone and high */
        if (b >= 4) {
          const n = theme[(b - 4) % 8][0];
          notes.push({ voice: 'lead', midi: degree(key, n[2], 2), t: at + n[0], len: Math.min(8, n[1] + 2), vel: 0.25 + (b - 4) * 0.03 });
        }
        if (b >= 8) arpBar(b, 0.18);
        at += bar;
      }
      return { notes: notes, drums: drums, steps: at, stepLen: 60 / 66 / 4, bpm: 66 };
    }

    /* credits */
    for (let pass = 0; pass < 3; pass++) {
      for (let b = 0; b < 8; b++) {
        padBar(b, pass === 2 ? 0.45 : 0.55);
        themeBar(b, [0.55, 0.75, 0.9][pass], 1);
        if (pass >= 1) { arpBar(b, pass === 1 ? 0.3 : 0.4); bassBar(b, 0.7, true); harmBar(b, 0.55); }
        else bassBar(b, 0.5, false);
        if (pass === 2) {
          drums.push({ kind: 'kick', t: at, vel: 0.9 }, { kind: 'kick', t: at + 8, vel: 0.7 });
          drums.push({ kind: 'snare', t: at + 4, vel: 0.6 }, { kind: 'snare', t: at + 12, vel: 0.7 });
          for (let s = 0; s < bar; s += 2) drums.push({ kind: 'hat', t: at + s, vel: 0.3 });
        }
        at += bar;
      }
    }
    /* the home chord, held */
    for (const m of triad(key, 0, 0)) notes.push({ voice: 'pad', midi: m, t: at, len: bar * 2, vel: 0.55 });
    notes.push({ voice: 'lead', midi: degree(key, 7, 1), t: at, len: bar * 2, vel: 0.8 });
    notes.push({ voice: 'bass', midi: degree(key, 0, -1), t: at, len: bar * 2, vel: 0.7 });
    drums.push({ kind: 'kick', t: at, vel: 1 });
    at += bar * 2;
    return { notes: notes, drums: drums, steps: at, stepLen: 60 / 76 / 4, bpm: 76 };
  }

  /* ------------------------------------------------------------ the record */

  /* Whether this player has graduated, and how many times they have watched it. */
  function sanitise(data) {
    const out = { graduated: false, watched: 0 };
    if (!data || typeof data !== 'object') return out;
    out.graduated = data.graduated === true;
    if (typeof data.watched === 'number' && data.watched > 0) out.watched = Math.floor(data.watched);
    return out;
  }
  function graduate(record) {
    const r = sanitise(record);
    r.graduated = true;
    r.watched += 1;
    return r;
  }

  /* The campus tour the credits drift along: camera centres in room px, slowest first. */
  const TOUR = Object.freeze([
    [512, 240], [700, 230], [930, 180], [930, 330], [760, 470], [600, 540],
    [420, 540], [200, 470], [100, 300], [160, 140], [380, 120], [512, 200],
  ].map(Object.freeze));

  /* The camera on the tour after `k` of the way (0..1), eased between stops. */
  function tourAt(k) {
    const n = TOUR.length - 1;
    const p = Math.max(0, Math.min(1, k)) * n;
    const i = Math.min(n - 1, Math.floor(p)), f = p - i;
    const e = f * f * (3 - 2 * f);
    return { x: TOUR[i][0] + (TOUR[i + 1][0] - TOUR[i][0]) * e, y: TOUR[i][1] + (TOUR[i + 1][1] - TOUR[i][1]) * e };
  }

  /* The last word: back at the bench, and everything carries on. */
  const AFTER = Object.freeze({
    title: 'The lab is yours now',
    who: 'The east corridor',
    lines: Object.freeze([
      'The gown goes back on its stand. The drawer still sticks.',
      'On the bench, face down, there is a key, and a note in Professor Ode\'s handwriting: ' +
        '"For whoever comes next. Show them where everything is."',
      'The campus is still out there, and everybody on it. The seasons still turn, strains still ' +
        'come in on the bus, and the board still has jobs on it.',
      'Stay as long as you like.',
    ]),
  });

  return {
    TILE: TILE,
    ROUTE: ROUTE,
    ODE: ODE,
    SPOTS: SPOTS,
    WALK_SPEED: WALK_SPEED,
    GLOWS: GLOWS,
    PASSING: PASSING,
    TOUR: TOUR,
    AFTER: AFTER,
    lanterns: lanterns,
    routeLength: routeLength,
    along: along,
    guests: guests,
    passing: passing,
    speech: speech,
    credits: credits,
    score: score,
    tourAt: tourAt,
    sanitise: sanitise,
    graduate: graduate,
    NEARNESS: NEARNESS,
  };
});
