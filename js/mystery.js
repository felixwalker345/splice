/*
 * Splice: the Glenbrae mystery. Plain data and pure functions, no DOM, no storage.
 *
 * The game already hints at three things it never explains. Dr Isobel Glenbrae founded
 * an institute of "living light" in 1911 and stands in the middle of the quad holding a
 * flask. Professor Ode keeps a dish on her windowsill that has not glowed since 2003 and
 * will not say whose it was. The bottom drawer of the cabinet has three cards in pencil
 * in a hand that is enjoying itself, and nobody will say whose that is either.
 *
 * They are one story, and this is it, told in the things people leave lying about: a
 * memorial brass, the back of a plinth, a thesis with two pages cut out of it, a
 * pigeonhole nobody has cleared. Each find is a letter you read rather than a line you
 * are told, so the long writing lives in the casebook and the screens stay quiet.
 *
 * A find is:
 *   { id, strand, room, x, y, kind, title, from, lines, gate }
 *
 * `gate` is what has to be true before it is lying there to be found:
 *   night   true: only while it is dark (js/world-light.js nightAmount >= 0.5)
 *   lamplight true: only on the Living Light lantern night, after dark
 *   finds   ids of finds already read
 *   beat    a storyline beat (js/arc.js) already told
 *   drawer  true: the bottom drawer is open (three hidden parts held)
 *   shed    true: the groundskeeper's shed has been opened (js/explore.js)
 *
 * Six of the cast each hold one fragment of it in their heads, asked for rather than
 * found. Hold every find and every fragment and the answer is there to be put to
 * Professor Ode, which is what THEORY is for.
 *
 * Store: splice.mystery.v1 = { v: 1, read: { findId: true }, heard: { who: true },
 *                              put: bool, relit: bool }.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.mystery = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.mystery.v1';
  const PAY = 12;               // coins for each find, the first time
  const FESTIVAL = 'living-light';   // the midwinter lantern night (js/seasons.js)

  const STRANDS = Object.freeze([
    Object.freeze({ id: 'founder', name: 'The founder', note: 'Isobel Glenbrae, and a flask that glowed in 1911.' }),
    Object.freeze({ id: 'dish', name: 'The dish', note: 'A dish on a windowsill, dark since 2003.' }),
    Object.freeze({ id: 'pencil', name: 'The pencil hand', note: 'Three cards in a drawer, in a hand nobody names.' }),
  ]);

  /*
   * The finds. Written to be read in any order: each says one true thing and leaves the
   * join to the next one. Nothing here names the answer, including the last of them.
   */
  const FINDS = Object.freeze([
    /* ---- the founder ---- */
    Object.freeze({
      id: 'brass', strand: 'founder', room: 'chapel', x: 4, y: 7, kind: 'brass',
      title: 'A brass in the floor', from: 'The chapel, worn smooth',
      gate: null,
      lines: Object.freeze([
        'ISOBEL GLENBRAE  1868 - 1944',
        'She brought the light ashore and asked it, politely, to stay.',
        'Somebody has rubbed the last line with a thumb so often it is brighter than the rest.',
      ]),
    }),
    Object.freeze({
      id: 'plinth', strand: 'founder', room: 'campus', x: 33, y: 16, kind: 'inscription',
      title: 'The back of the plinth', from: 'Cut small, where nobody stands',
      gate: Object.freeze({ night: true }),
      lines: Object.freeze([
        'In daylight the back of the plinth is a grey slab. The lamp finds the letters.',
        '"LUX GREGIS" — the light of the crowd.',
        'Underneath, in a later hand and a worse chisel: she knew it was the crowd. She did not know why.',
      ]),
    }),
    Object.freeze({
      id: 'collecting-card', strand: 'founder', room: 'library', x: 3, y: 4, kind: 'card',
      title: 'A collecting card', from: 'Dr I. Glenbrae, August 1909',
      gate: null,
      lines: Object.freeze([
        'Station 14, two miles off the point, in a creel of small squid. Each squid carries a pocket of',
        'seawater under its belly and the pocket is full of light. Scraped a pocket into a flask of broth.',
        'By morning the broth is lit. By the next morning, poured thin into six flasks, it is not.',
        'Same broth. Same animals. Light will not be divided.',
        'A later hand, in pencil: SHE WROTE THIS IN 1909 AND NOBODY LISTENED FOR SIXTY YEARS.',
      ]),
    }),
    Object.freeze({
      id: 'motto', strand: 'founder', room: 'campus', x: 30, y: 28, kind: 'inscription',
      title: 'Under the arch', from: 'The college gate, after dark',
      gate: Object.freeze({ night: true, finds: Object.freeze(['plinth']) }),
      lines: Object.freeze([
        'The motto over the gate is painted over. At night the paint goes transparent and the old cut shows.',
        'NEMO SOLUS LUCET. Nobody shines alone.',
        'The college took it off the letterhead in 1951 for sounding like a complaint.',
      ]),
    }),
    /* ---- the dish ---- */
    Object.freeze({
      id: 'ledger', strand: 'dish', room: 'corner-office', x: 4, y: 9, kind: 'ledger',
      title: 'A page out of a ledger', from: 'Teaching lab stores, 2003',
      gate: Object.freeze({ beat: 'the-bottom-drawer' }),
      lines: Object.freeze([
        'Ruled columns, and one line gone over twice in biro:',
        'AMPICILLIN — not reordered. Awaiting decision on the grant.',
        'Then nineteen weeks of plates with no drug on them, in somebody else’s handwriting, and a note:',
        '"Kept them going on plain agar. They look fine."',
      ]),
    }),
    Object.freeze({
      id: 'freezer-box', strand: 'dish', room: 'cold-room', x: 3, y: 8, kind: 'label',
      title: 'A box on the bottom shelf', from: 'Frost, and a lid that has not been lifted',
      gate: Object.freeze({ finds: Object.freeze(['ledger']) }),
      lines: Object.freeze([
        'LIVING LIGHT — rebuild 4 — N.C. — do not thaw without me',
        'Inside: nine vials, eight of them empty and one of them not.',
        'A strip of tape across the lid, written along it the way people write when they mean to come back:',
        '"If it is dark it is not dead. It is lonely. Grow it thick."',
      ]),
    }),
    Object.freeze({
      id: 'thesis', strand: 'dish', room: 'library', x: 12, y: 4, kind: 'book',
      title: 'A thesis with two pages out', from: 'Shelf 19, out of order',
      gate: Object.freeze({ finds: Object.freeze(['freezer-box']) }),
      lines: Object.freeze([
        'Bound in the college red. The spine says only: CARRICK, 2003.',
        'The contents page promises a chapter called "Light as a quorum". The chapter is two cut edges.',
        'The acknowledgements are intact. The first line is: for Prof. Ode, who let me use the good incubator.',
        'The last line is: submitted, in the end, without the funding to finish it.',
      ]),
    }),
    /* ---- the pencil hand ---- */
    Object.freeze({
      id: 'fourth-card', strand: 'pencil', room: 'main', x: 4, y: 9, kind: 'card',
      title: 'A fourth card', from: 'Behind the other three, face down',
      gate: Object.freeze({ drawer: true }),
      lines: Object.freeze([
        'Pencil, the same hand, pressed harder:',
        '"Whoever finds these: the three above are jokes. This one is the job.',
        'Make the cell shout, make it listen to the shouting, and only then let it light.',
        'Do not let them tell you it failed. It did not fail. It was poured thin and then it was left."',
      ]),
    }),
    Object.freeze({
      id: 'pigeonhole', strand: 'pencil', room: 'lodge', x: 12, y: 4, kind: 'post',
      title: 'A pigeonhole nobody cleared', from: "The porters' lodge, bottom row",
      gate: Object.freeze({ finds: Object.freeze(['fourth-card']) }),
      lines: Object.freeze([
        'The label is typed: N. CARRICK. Under it, in biro: LEFT — NO FORWARDING.',
        'Twenty-two years of post. A conference invitation. Two reminders about a library book.',
        'One letter, unopened, in a hand you have seen on a whiteboard in an immaculate line.',
        'The porter watches you weigh it and says: "She never left, you know. She just stopped coming upstairs."',
      ]),
    }),
    Object.freeze({
      id: 'shed-photo', strand: 'pencil', room: null, x: 0, y: 0, kind: 'photograph',
      title: 'A photograph in the shed', from: 'Pinned inside the door, sun-bleached',
      gate: Object.freeze({ shed: true }),
      lines: Object.freeze([
        'Four people outside the east corridor, squinting. 2003 is written on the white border.',
        'Professor Ode, twenty years younger and not yet professor, holding a dish up to the camera.',
        'Beside her, laughing at the dish rather than the lens, somebody in a waxed jacket.',
        'The same waxed jacket is on the nail under the photograph.',
      ]),
    }),
    Object.freeze({
      id: 'rubbing', strand: 'pencil', room: 'campus', x: 4, y: 25, kind: 'rubbing',
      title: 'The Glow Stones, lit', from: 'A rubbing taken on the lantern night',
      gate: Object.freeze({ lamplight: true, finds: Object.freeze(['shed-photo']) }),
      lines: Object.freeze([
        'On Living Light, when the whole college walks out here with lanterns, the moss is unmistakable.',
        'It is not moss. Under the hand lens it is a film, thick as felt, and the green is coming from it.',
        'Scratched into the stone where the film is thickest, small, with a trowel:',
        'REBUILD 5. GROWN THICK. KEPT OUTSIDE. — N.C.',
        'It has been out here, in a crowd, glowing once a year, since the year the grant was lost.',
      ]),
    }),
  ]);

  const IDS = FINDS.map(function (f) { return f.id; });

  /*
   * What six of the cast know, and will say once asked. Each is one memory, not a
   * summary: nobody in the building has the whole of it, which is why it was lost.
   */
  const FRAGMENTS = Object.freeze([
    Object.freeze({ who: 'lorna', strand: 'founder', line: 'Glenbrae’s own papers are in a box I am not allowed to catalogue, because the box is not a book.' }),
    Object.freeze({ who: 'agnes', strand: 'founder', line: 'My grandmother scrubbed that chapel. She said the brass was warm, and meant it as a compliment.' }),
    Object.freeze({ who: 'coll', strand: 'dish', line: 'The year the grant went, we stopped buying the drug that kept the plasmid in. Nobody wrote that down as a loss.' }),
    Object.freeze({ who: 'iain', strand: 'dish', line: 'I drove a freezer box to the coast in 2003 and brought it back full. Never did find out what was in it.' }),
    Object.freeze({ who: 'sandy', strand: 'pencil', line: 'I keep the stones clear of leaves. That is the whole of the job and I would thank you not to improve it.' }),
    Object.freeze({ who: 'ode', strand: 'pencil', line: 'I water a dead dish every Friday. You may think that is sentiment. It is a hypothesis I have not tested.' }),
  ]);

  const WHO = FRAGMENTS.map(function (f) { return f.who; });

  /*
   * The answer, put to Professor Ode once everything is in. Two halves, and they have to
   * be the same sentence: the science of why the dish is dark, and who has been keeping
   * it alive outside all along.
   */
  const THEORY = Object.freeze({
    id: 'the-light-of-the-crowd',
    title: 'The light of the crowd',
    who: 'Professor Ode',
    lines: Object.freeze([
      'You put it to her in the corner office, with the dish between you, in the order you found it.',
      'That the light was never one cell’s to make: each one calls out a signal, each one listens for it, ' +
        'and none of them lights until the signal says the flask is crowded.',
      'That Glenbrae saw that in 1909, wrote "light will not be divided", and had no word for it.',
      'That the dish is dark for two plain reasons, and neither of them is death: it was kept thin, so it ' +
        'never reached a crowd, and it was kept off the drug, so most of the cells quietly dropped the plasmid.',
      '"Nell said that at the time," says Professor Ode. "To this room. In those words."',
      '"And I wrote it up as a failed rebuild, because the grant was gone and the paperwork wanted a reason."',
      'She takes a long time over the next part.',
      '"She took the groundskeeper’s job because it came with the grounds. I have walked past her for ' +
        'twenty-two years. Go and knock on the shed, and do not be clever about it."',
    ]),
  });

  /*
   * The knock on the shed. Ode sends you; Sandy has had twenty-two years to decide what
   * she would say and has not settled on anything.
   */
  const SHED = Object.freeze({
    id: 'the-knock',
    title: 'The groundskeeper',
    who: 'Sandy',
    lines: Object.freeze([
      'The shed smells of creosote and, faintly, of a lab. She does not seem surprised.',
      '"Nell Carrick. It is on the thesis, so you had it before you knocked."',
      '"I did not storm out. The money went, the rebuild was written up as a failure, and the only ' +
        'job in this college that came with the grounds was this one."',
      'She nods at the stones through the window. "I put a smear of it on those the week I left. ' +
        'Thick, outside, left alone. It has glowed every winter since, and nobody has once asked why."',
      '"I was never wrong. I was only poor, and tired, and twenty-six."',
      'She takes a long breath and says the rest to the kettle.',
      '"Bring me a plate of it grown properly and I will carry it up those stairs myself."',
    ]),
  });

  /* The last beat of it: the dish, rebuilt on selection and grown thick, on the sill. */
  const RELIT = Object.freeze({
    id: 'the-dish-relit',
    title: 'Rebuild six',
    who: 'The corner office',
    lines: Object.freeze([
      'It takes a working quorum circuit, kept on the drug, and a culture grown until it is cloudy.',
      'Sandy carries the flask up herself, in the waxed jacket, and will not let anybody else pour it.',
      'The dish takes four hours and then does the thing it has not done since 2003, all at once, the way ' +
        'a crowd does anything.',
      'Professor Ode writes the date on the lid in her immaculate hand. Underneath, in pencil, Sandy writes: ' +
        'REBUILD 6. GROWN THICK. KEPT INSIDE.',
      '"Twenty-two years," says Sandy. "And it was waiting on a word I already knew."',
    ]),
  });

  /*
   * Rebuild six, checked on a run. The founder's flask is a cell that makes its own
   * crowd signal (luxI), hears it (LuxR), and keeps its light behind the switch that
   * only opens when both are in (pLux) — with nothing poured in by hand, because a
   * crowd nobody added is the whole of the point. `view` is one run:
   * { construct: [partId], final: { GFP: n }, chemicals: { AHL: n } }.
   */
  const LIT = 100;
  const REPORTERS = Object.freeze(['GFP', 'RFP', 'YFP', 'CFP', 'BFP', 'sfGFP', 'mCherry']);

  function rebuilt(view) {
    if (!view || !Array.isArray(view.construct)) return false;
    const has = function (id) { return view.construct.indexOf(id) !== -1; };
    if (!has('luxI') || !has('LuxR') || !has('pLux')) return false;
    if (((view.chemicals || {}).AHL || 0) > 0) return false;      // poured in, not grown
    const final = view.final || {};
    return REPORTERS.some(function (name) { return (final[name] || 0) >= LIT; });
  }

  /*
   * What the open day gains if the dish was relit before it (js/arc-ui.js adds these to
   * the finale, and only then). The storyline always had Professor Ode carry the dish to
   * the bench; this is the version where the room knows whose it was.
   */
  const OPEN_DAY_TAIL = Object.freeze([
    'At the back, by the door, in a waxed jacket she has not taken off, is the groundskeeper.',
    'Professor Ode says the name out loud, to a corridor full of people who sign things: ' +
      'rebuilt by Nell Carrick, 2003, and finished in this room this week.',
    'Nobody writes that down. Everybody hears it.',
  ]);

  /*
   * The plate the bioprospecting kit grows off the Glow Stones (js/prospect.js) comes up
   * "brighter than it has any right to be" and is never explained there. These are the
   * two things the casebook says about it: a question before the rubbing is found, and
   * the answer after. Nothing is gated on it; it is a second way in.
   */
  const STONE_PLATE = Object.freeze({
    asking: 'Your plate off the Glow Stones came up brighter than it has any right to be.',
    answered: 'The plate off the stones is rebuild five. It has been growing out there since 2003.',
  });

  /* ------------------------------------------------------------- the record */

  function empty() { return { v: 1, read: {}, heard: {}, put: false, knocked: false, relit: false }; }

  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    if (raw.read && typeof raw.read === 'object') {
      for (const id of IDS) if (raw.read[id] === true) out.read[id] = true;
    }
    if (raw.heard && typeof raw.heard === 'object') {
      for (const who of WHO) if (raw.heard[who] === true) out.heard[who] = true;
    }
    out.put = raw.put === true;
    out.knocked = raw.knocked === true && out.put;
    out.relit = raw.relit === true && out.knocked;
    return out;
  }

  function findById(id) { return FINDS.find(function (f) { return f.id === id; }) || null; }
  function fragmentOf(who) { return FRAGMENTS.find(function (f) { return f.who === who; }) || null; }
  function hasRead(record, id) { return !!sanitise(record).read[id]; }
  function hasHeard(record, who) { return !!sanitise(record).heard[who]; }
  function readCount(record) { return Object.keys(sanitise(record).read).length; }
  function heardCount(record) { return Object.keys(sanitise(record).heard).length; }

  /*
   * Is find `f` lying there, given the world as it stands? `world` is
   * { night, lamplight, drawer, shed, beat(id) } and anything missing counts as false.
   */
  function open(record, f, world) {
    const w = world || {};
    const g = f.gate;
    if (!g) return true;
    if (g.night && !w.night) return false;
    if (g.lamplight && !(w.night && w.lamplight)) return false;
    if (g.drawer && !w.drawer) return false;
    if (g.shed && !w.shed) return false;
    if (g.beat && !(typeof w.beat === 'function' && w.beat(g.beat))) return false;
    if (g.finds) {
      const r = sanitise(record);
      for (const id of g.finds) if (!r.read[id]) return false;
    }
    return true;
  }

  /* The finds lying unread in room `roomId` right now. */
  function lyingIn(record, roomId, world) {
    const r = sanitise(record);
    return FINDS.filter(function (f) {
      return f.room === roomId && !r.read[f.id] && open(r, f, world);
    });
  }

  /* Read one. Returns { record, isNew, coins, total }: coins only the first time. */
  function read(record, id) {
    const r = sanitise(record);
    if (!findById(id)) return { record: r, isNew: false, coins: 0, total: readCount(r) };
    const isNew = !r.read[id];
    r.read[id] = true;
    return { record: r, isNew: isNew, coins: isNew ? PAY : 0, total: readCount(r) };
  }

  /* Hear what one of the cast knows. */
  function hear(record, who) {
    const r = sanitise(record);
    if (!fragmentOf(who) || r.heard[who]) return r;
    r.heard[who] = true;
    return r;
  }

  /*
   * Is somebody worth asking? Only once there is something to ask them about: a person
   * says their piece when at least one find on their own strand has been read.
   */
  function willSpeak(record, who) {
    const frag = fragmentOf(who);
    if (!frag) return false;
    const r = sanitise(record);
    if (r.heard[who]) return false;
    return FINDS.some(function (f) { return f.strand === frag.strand && r.read[f.id]; });
  }

  /* Everything in: the answer can be put to Professor Ode. */
  function solved(record) {
    const r = sanitise(record);
    return readCount(r) === FINDS.length && heardCount(r) === FRAGMENTS.length;
  }

  function put(record) {
    const r = sanitise(record);
    if (!solved(r)) return r;
    r.put = true;
    return r;
  }

  /* Knock on the shed door, once Professor Ode has sent you to it. */
  function knock(record) {
    const r = sanitise(record);
    if (!r.put) return r;
    r.knocked = true;
    return r;
  }

  function relight(record) {
    const r = sanitise(record);
    if (!r.knocked) return r;
    r.relit = true;
    return r;
  }

  /* Where it stands, for the casebook and for anything that wants one line of it. */
  function progress(record) {
    const r = sanitise(record);
    return {
      read: readCount(r), finds: FINDS.length,
      heard: heardCount(r), fragments: FRAGMENTS.length,
      solved: solved(r), put: r.put, knocked: r.knocked, relit: r.relit,
    };
  }

  /* The strands, each with what has been read on it, for the casebook's spine. */
  function strands(record) {
    const r = sanitise(record);
    return STRANDS.map(function (s) {
      const mine = FINDS.filter(function (f) { return f.strand === s.id; });
      return Object.assign({}, s, {
        read: mine.filter(function (f) { return r.read[f.id]; }),
        of: mine.length,
      });
    });
  }

  /*
   * One line of nudge, and never a walkthrough: it names where to be or who to ask, not
   * what to do. Null once everything is in and the answer has been put.
   */
  function hint(record, world) {
    const r = sanitise(record);
    if (r.relit) return null;
    if (r.knocked) return 'Rebuild it: a crowd that calls, listens, and only then lights.';
    if (r.put) return 'She sent you to the shed. Knock on it.';
    if (solved(r)) return 'You have the whole of it. Professor Ode is in the corner office.';
    const asking = WHO.filter(function (who) { return willSpeak(r, who); });
    if (asking.length) return 'Somebody in this college is waiting to be asked about it.';
    const waiting = FINDS.filter(function (f) { return !r.read[f.id] && open(r, f, world); });
    if (waiting.length) return 'There is something you have not picked up yet.';
    const dark = FINDS.filter(function (f) { return !r.read[f.id] && f.gate && (f.gate.night || f.gate.lamplight); });
    if (dark.length) return 'Some of it only shows up after dark.';
    return 'The rest of it is behind work you have not done yet.';
  }

  return {
    KEY, PAY, FESTIVAL, STRANDS, FINDS, FRAGMENTS, THEORY, SHED, RELIT, OPEN_DAY_TAIL, STONE_PLATE,
    rebuilt, sanitise, findById, fragmentOf, hasRead, hasHeard, readCount, heardCount,
    open, lyingIn, read, hear, willSpeak, solved, put, knock, relight, progress, strands, hint,
  };
});
