/*
 * Splice: the scrapbook that keeps itself (the rules; js/scrapbook-ui.js does the
 * camera, the book and the montage).
 *
 * At the moments that matter (a first glow, a promotion, a festival, a wild strain, a
 * friend made, the old dish lit again, a postcard) the game takes a small photo of its
 * own screen and writes a line under it in the player's voice. This file decides which
 * moments count, what the caption says, and what to let go of when the book is full.
 *
 * A page: { id, kind, key, day, title, caption, line, image, at }
 *   key      one memory per key ever, so a promotion to Postdoc is kept once
 *   caption  under the photo, in the player's voice, eight words or so
 *   line     the same memory as a past-tense phrase, for the graduation speech
 *   image    a small JPEG data URL, or null once it has been let go to save room
 *
 * Plain data and pure functions; no window, no document.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.Splice = globalThis.Splice || {};
    globalThis.Splice.scrapbookModel = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.scrapbook.v1';
  const MAX_PAGES = 30;
  /* Room for the photos together, in characters of data URL (about 350 KB). */
  const IMAGE_BUDGET = 360000;
  /* One photo may not be bigger than this; the camera tries again smaller. */
  const IMAGE_MAX = 24000;

  /*
   * What counts. `keep: true` pages are never dropped to make room (they are the
   * spine of the story); the rest go oldest first. Each caption has a couple of
   * takes, picked by the memory's key so the same moment always reads the same.
   * {braces} are filled from the moment's details.
   */
  const KINDS = Object.freeze({
    'first-glow': {
      title: 'First glow', keep: true,
      captions: ['It glowed {colour}. I actually made that.', 'My first cell lit up {colour}!'],
      line: 'the day my first cell glowed {colour}',
    },
    'first-harvest': {
      title: 'First harvest',
      captions: ['First tank harvest. Smelled awful. Loved it.', 'Harvested my first culture tank!'],
      line: 'the first harvest from the tanks',
    },
    promotion: {
      title: '{rank}', keep: true,
      captions: ['Made {rank}. Ode shook my hand.', '{rank} now. Still can\'t quite believe it.'],
      line: 'the day I made {rank}',
    },
    festival: {
      title: '{festival}',
      captions: ['{festival}. The whole quad came out.', '{festival}. Stayed out far too late.'],
      line: '{festival}, with everyone out on the quad',
    },
    'lantern-night': {
      title: 'Lantern night',
      captions: ['Lantern night. Everything glowed, not just my cells.', 'Lantern night. The quad was all light.'],
      line: 'lantern night, when everything glowed',
    },
    'wild-strain': {
      title: '{strain}',
      captions: ['Swabbed something wild: {strain}.', 'Found {strain} living out there!'],
      line: 'the day I found {strain} growing wild',
    },
    friend: {
      title: '{name}', keep: true,
      captions: ['{name} and me. Proper friends now.', '{name}. One of mine, for good.'],
      line: 'the day {name} became one of mine',
    },
    relit: {
      title: 'The dish, lit', keep: true,
      captions: ['The founder\'s dish glows again. We did it.', 'Her dish is lit again. I nearly cried.'],
      line: 'the night the founder\'s dish lit again',
    },
    postcard: {
      title: '{place}',
      captions: ['Postcard from {place}. They kept my cells!', 'The bus to {place}. Worth every stop.'],
      line: 'the trip out to {place}',
    },
    quest: {
      title: '{quest}',
      captions: ['Finished {quest}. Ticked off the noticeboard.', 'Done: {quest}. Felt good.'],
      line: 'finishing {quest}',
    },
    'glow-off': {
      title: 'The glow-off', keep: true,
      captions: ['Beat Vance at the glow-off. Ha!', 'The glow-off. Vance actually clapped.'],
      line: 'the glow-off against Dr Vance',
    },
    bottled: {
      title: '{name}',
      captions: ['Bottled {name} out of the terrarium.', 'New in the record book: {name}.'],
      line: 'the morning I bottled {name}',
    },
    genome: {
      title: 'A genome that divides', keep: true,
      captions: ['Built a genome from scratch, and it divided.', '{kb} kb, every gene chosen. It lives.'],
      line: 'the day a genome I wrote divided',
    },
    graduation: {
      title: 'Graduation', keep: true,
      captions: ['Graduated. Gown, hat, the lot.', 'Graduation day. Ode was smiling.'],
      line: 'the day I graduated',
    },
    'open-day': {
      title: 'Open day', keep: true,
      captions: ['Open day. Everyone saw what we made.', 'Open day. The whole lab, glowing.'],
      line: 'the open day, when everyone came to see',
    },
  });

  function clean(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim().slice(0, 40);
  }

  function fill(template, vars) {
    return template.replace(/\{(\w+)\}/g, function (_, name) {
      const v = vars && vars[name];
      return v == null || v === '' ? 'it' : clean(v);
    });
  }

  /* A small stable hash, so a key always picks the same caption. */
  function pickOf(key, n) {
    let h = 7;
    const s = String(key);
    for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return n > 0 ? h % n : 0;
  }

  /* The words for one moment: { title, caption, line }, or null for an unknown kind. */
  function words(kind, vars, key) {
    const k = KINDS[kind];
    if (!k) return null;
    const caption = k.captions[pickOf(key || kind, k.captions.length)];
    return { title: fill(k.title, vars), caption: fill(caption, vars), line: fill(k.line, vars) };
  }

  function whenOf(day) {
    const d = Math.max(1, Math.floor(Number(day) || 1));
    return 'Day ' + d;
  }

  function isImage(v) {
    return typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= IMAGE_MAX * 2;
  }

  function sanitise(raw) {
    const out = { pages: [], seq: 0 };
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pages)) return out;
    const seen = new Set();
    for (const p of raw.pages) {
      if (!p || typeof p !== 'object' || !KINDS[p.kind] || typeof p.key !== 'string' || seen.has(p.key)) continue;
      seen.add(p.key);
      out.pages.push({
        id: typeof p.id === 'string' ? p.id : 'm' + out.pages.length,
        kind: p.kind,
        key: p.key,
        day: Math.max(1, Math.floor(Number(p.day) || 1)),
        title: clean(p.title),
        caption: String(p.caption || '').slice(0, 80),
        line: String(p.line || '').slice(0, 80),
        image: isImage(p.image) ? p.image : null,
        at: Number(p.at) || 0,
      });
    }
    out.pages = out.pages.slice(-MAX_PAGES * 2);
    out.seq = Math.max(Number(raw.seq) || 0, out.pages.length);
    return out;
  }

  function has(record, key) {
    return !!(record && record.pages.some(function (p) { return p.key === key; }));
  }

  function imageChars(record) {
    return record.pages.reduce(function (n, p) { return n + (p.image ? p.image.length : 0); }, 0);
  }

  /*
   * Make room. Over the page cap, the oldest page that is not a keeper goes. Over the
   * photo budget, the oldest photos (keepers last) are let go but their words stay:
   * the page reads as a faded one, which is how old memories go anyway.
   */
  function trim(record) {
    const pages = record.pages.slice();
    while (pages.length > MAX_PAGES) {
      let drop = pages.findIndex(function (p) { return !KINDS[p.kind].keep; });
      if (drop < 0) drop = 0;
      pages.splice(drop, 1);
    }
    const out = { pages: pages, seq: record.seq };
    let over = imageChars(out) - IMAGE_BUDGET;
    for (const pass of [false, true]) {
      for (let i = 0; i < pages.length - 1 && over > 0; i += 1) {
        const p = pages[i];
        if (!p.image || !!KINDS[p.kind].keep !== pass) continue;
        over -= p.image.length;
        pages[i] = Object.assign({}, p, { image: null });
      }
    }
    return out;
  }

  /*
   * Keep a moment. Returns { record, page } with the new page, or { record, page: null }
   * when the key is already in the book or the kind is unknown.
   */
  function add(record, moment) {
    const r = sanitise(record);
    const m = moment || {};
    const key = typeof m.key === 'string' && m.key ? m.key : m.kind;
    if (!KINDS[m.kind] || has(r, key)) return { record: r, page: null };
    const w = words(m.kind, m.vars || {}, key);
    const page = {
      id: 'm' + (r.seq + 1),
      kind: m.kind,
      key: key,
      day: Math.max(1, Math.floor(Number(m.day) || 1)),
      title: w.title,
      caption: w.caption,
      line: w.line,
      image: isImage(m.image) ? m.image : null,
      at: Number(m.at) || 0,
    };
    const next = trim({ pages: r.pages.concat([page]), seq: r.seq + 1 });
    return { record: next, page: page };
  }

  /* The memories for other modules (the graduation speech, the credits), oldest first. */
  function memories(record) {
    return sanitise(record).pages.map(function (p) {
      return { id: p.id, kind: p.kind, title: p.title, line: p.line, when: whenOf(p.day), day: p.day, image: p.image };
    });
  }

  /*
   * How old a photo looks, 0 (today) to 1 (very old): pages yellow and fade as the
   * in-game days go by. The stylesheet turns this into sepia.
   */
  function ageOf(page, today) {
    const days = Math.max(0, (Number(today) || 1) - (page ? page.day : 1));
    return Math.min(1, days / 60);
  }

  /* Pages in pairs for the open book: [[left, right], ...]; right may be null. */
  function spreads(record) {
    const pages = sanitise(record).pages;
    const out = [];
    for (let i = 0; i < pages.length; i += 2) out.push([pages[i], pages[i + 1] || null]);
    return out;
  }

  return {
    KEY, MAX_PAGES, IMAGE_BUDGET, IMAGE_MAX, KINDS,
    words, whenOf, sanitise, has, add, trim, memories, ageOf, spreads, imageChars,
  };
});
