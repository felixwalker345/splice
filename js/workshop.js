/*
 * Splice: the level workshop. Players make their own puzzles, prove each one can be
 * solved by solving it, and swap them as share codes. Plain data and pure functions;
 * nothing here touches the DOM, and nothing is sent anywhere: the code is the puzzle.
 *
 * A puzzle is a template, a few numbers, and the drawer the solver gets:
 *
 *   { title, template, params, parts, chemicals, best, author }
 *
 * The template turns the numbers into goals of the shapes js/problems.js already judges,
 * so a player's puzzle is played and judged exactly like a problem on the board.
 * `best` is the fewest blocks the maker solved it in: the "can you beat my best?" mark.
 *
 * The daily puzzle is made from the same templates, seeded by the date, and built
 * backwards from an answer the engine has run, so it can always be solved.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const deps = isNode
    ? { parts: require('./parts.js'), engine: require('./engine.js'), problems: require('./problems.js') }
    : { parts: globalThis.Splice.parts, engine: globalThis.Splice.engine, problems: globalThis.Splice.problems };
  const api = factory(deps.parts, deps.engine, deps.problems);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.workshop = api;
  }
})(function (parts, engine, problems) {
  'use strict';

  const { INDUCERS, ENVIRONMENT } = parts;
  const COLOURS = Object.freeze(['green', 'red', 'blue', 'yellow', 'cyan']);
  /* The chemicals a maker can put in a dish: the ones the campaign hands out. */
  const CHEMICALS = Object.freeze(Object.keys(INDUCERS).filter(function (id) { return !INDUCERS[id].wild; }));
  const SENSES = Object.freeze({
    light: Object.freeze({ high: 1, low: 0, on: { high: 'under the lamp', low: 'in the dark' } }),
    temperature: Object.freeze({ high: 37, low: ENVIRONMENT.temperature.min, on: { high: 'when warm', low: 'when cold' } }),
  });
  const MAX_PARTS = 40;
  const MAX_TITLE = 28;
  const MAX_BLOCKS = 30;

  /* ----------------------------------------------------------- templates */

  /* Each template: what it asks, in plain words, and the numbers a maker can turn. */
  const TEMPLATES = Object.freeze([
    { id: 'band', name: 'Hit a band', blurb: 'One colour, inside a band.',
      params: { colour: 'green', lo: 200, hi: 400 } },
    { id: 'switch', name: 'A switch', blurb: 'On with a chemical, off without.',
      params: { colour: 'green', chemical: 'IPTG' } },
    { id: 'pair', name: 'Two colours', blurb: 'Two colours glowing at once.',
      params: { a: 'green', b: 'red' } },
    { id: 'lean', name: 'Lean and bright', blurb: 'Bright, in few blocks.',
      params: { colour: 'green', lo: 300, blocks: 5 } },
    { id: 'sense', name: 'Day or night', blurb: 'On in one world, off in the other.',
      params: { colour: 'green', sense: 'light', when: 'low' } },
  ].map(function (t) { return Object.freeze(Object.assign(t, { params: Object.freeze(t.params) })); }));

  function templateById(id) {
    return TEMPLATES.find(function (t) { return t.id === id; }) || null;
  }

  function cap(word) { return word.charAt(0).toUpperCase() + word.slice(1); }
  function chemName(id) { return (INDUCERS[id] && INDUCERS[id].plain) || id; }

  /* The goals a puzzle sets, as problem goal specs. */
  function goalsFor(puzzle) {
    const p = puzzle.params;
    if (puzzle.template === 'band') {
      return [{ kind: 'reading', id: 'band', text: cap(p.colour) + ' ' + p.lo + ' to ' + p.hi + ' AU', colour: p.colour, want: 'band', lo: p.lo, hi: p.hi }];
    }
    if (puzzle.template === 'switch') {
      const dose = {};
      dose[p.chemical] = INDUCERS[p.chemical].onValue;
      return [
        { kind: 'reading', id: 'with', text: 'With ' + chemName(p.chemical) + ': ' + p.colour + ' on', colour: p.colour, want: 'on', chemicals: dose },
        { kind: 'reading', id: 'without', text: 'Without: ' + p.colour + ' off', colour: p.colour, want: 'off' },
      ];
    }
    if (puzzle.template === 'pair') {
      return [
        { kind: 'reading', id: 'first', text: cap(p.a) + ' on', colour: p.a, want: 'on' },
        { kind: 'reading', id: 'second', text: cap(p.b) + ' on', colour: p.b, want: 'on' },
      ];
    }
    if (puzzle.template === 'lean') {
      return [
        { kind: 'reading', id: 'bright', text: cap(p.colour) + ' past ' + p.lo + ' AU', colour: p.colour, want: 'band', lo: p.lo },
        { kind: 'budget', id: 'few', text: p.blocks + ' blocks at most', blocks: p.blocks },
      ];
    }
    /* sense: on in one world, off in the other */
    const s = SENSES[p.sense];
    const other = p.when === 'high' ? 'low' : 'high';
    const at = function (which) { const e = {}; e[p.sense] = s[which]; return e; };
    return [
      { kind: 'reading', id: 'on-here', text: cap(p.colour) + ' on ' + s.on[p.when], colour: p.colour, want: 'on', environment: at(p.when) },
      { kind: 'reading', id: 'off-there', text: 'Off ' + s.on[other], colour: p.colour, want: 'off', environment: at(other) },
    ];
  }

  /* One short line for the board and the goal strip, inside the 12-word budget. */
  function briefOf(puzzle) {
    const p = puzzle.params;
    switch (puzzle.template) {
      case 'band': return cap(p.colour) + ' between ' + p.lo + ' and ' + p.hi + ' AU.';
      case 'switch': return cap(p.colour) + ' on with ' + chemName(p.chemical) + ', off without.';
      case 'pair': return cap(p.a) + ' and ' + p.b + ', both at once.';
      case 'lean': return cap(p.colour) + ' past ' + p.lo + ' AU, in ' + p.blocks + ' blocks.';
      default: {
        const s = SENSES[p.sense];
        return cap(p.colour) + ' ' + s.on[p.when] + ', off ' + s.on[p.when === 'high' ? 'low' : 'high'] + '.';
      }
    }
  }

  /* --------------------------------------------------------- tidy-up */

  function int(v, lo, hi, dflt) {
    const n = Math.round(Number(v));
    return isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
  }
  function pick(v, list, dflt) { return list.indexOf(v) !== -1 ? v : dflt; }

  function cleanTitle(text) {
    const t = String(text || '').replace(/[^A-Za-z0-9 ,.!?'&-]/g, '').replace(/\s+/g, ' ').trim();
    return t.slice(0, MAX_TITLE).trim();
  }

  function cleanParams(template, raw) {
    const d = templateById(template).params;
    const r = raw && typeof raw === 'object' ? raw : {};
    if (template === 'band') {
      const lo = int(r.lo, 0, 2000, d.lo);
      return { colour: pick(r.colour, COLOURS, d.colour), lo: lo, hi: Math.max(lo + 10, int(r.hi, 0, 3000, d.hi)) };
    }
    if (template === 'switch') return { colour: pick(r.colour, COLOURS, d.colour), chemical: pick(r.chemical, CHEMICALS, d.chemical) };
    if (template === 'pair') {
      const a = pick(r.a, COLOURS, d.a);
      let b = pick(r.b, COLOURS, d.b);
      if (b === a) b = COLOURS.find(function (c) { return c !== a; });
      return { a: a, b: b };
    }
    if (template === 'lean') return { colour: pick(r.colour, COLOURS, d.colour), lo: int(r.lo, 10, 2000, d.lo), blocks: int(r.blocks, 2, MAX_BLOCKS, d.blocks) };
    return { colour: pick(r.colour, COLOURS, d.colour), sense: pick(r.sense, Object.keys(SENSES), d.sense), when: pick(r.when, ['high', 'low'], d.when) };
  }

  /*
   * A puzzle made safe: anything from a share code or an old save passes through here.
   * `known(id)` says whether this copy of the game has a part. Returns null when the
   * puzzle cannot be read at all.
   */
  function sanitise(raw, known) {
    if (!raw || typeof raw !== 'object' || !templateById(raw.template)) return null;
    const has = typeof known === 'function' ? known : function (id) { return !!parts.getPart(id); };
    const seen = new Set();
    const drawer = (Array.isArray(raw.parts) ? raw.parts : []).filter(function (id) {
      if (typeof id !== 'string' || seen.has(id) || !has(id)) return false;
      seen.add(id);
      return true;
    }).slice(0, MAX_PARTS);
    const params = cleanParams(raw.template, raw.params);
    const chems = new Set((Array.isArray(raw.chemicals) ? raw.chemicals : []).filter(function (c) { return CHEMICALS.indexOf(c) !== -1; }));
    if (raw.template === 'switch') chems.add(params.chemical);
    const best = Math.floor(raw.best);
    return {
      title: cleanTitle(raw.title) || templateById(raw.template).name,
      template: raw.template,
      params: params,
      parts: drawer,
      chemicals: Array.from(chems),
      best: best > 0 && best <= 99 ? best : null,
      author: String(raw.author || '').replace(/[^A-Za-z ]/g, '').slice(0, 16).trim(),
    };
  }

  /* A fresh puzzle from a template, with a starter drawer picked from what you own. */
  function fresh(templateId, owned) {
    const t = templateById(templateId) || TEMPLATES[0];
    const have = new Set(owned || []);
    const drawer = STARTER.filter(function (id) { return have.has(id); });
    return sanitise({ template: t.id, title: t.name, params: t.params, parts: drawer }, function (id) { return !!parts.getPart(id); });
  }

  const STARTER = Object.freeze(['J23119', 'J23106', 'J23117', 'pLac', 'pBAD', 'B0034', 'B0032', 'B0031', 'GFP', 'RFP', 'BFP', 'B0015', 'B0010']);

  /* ---------------------------------------------------------- playing */

  /* The id two copies of one puzzle share, whoever made it and whatever their best. */
  function idOf(puzzle) {
    const core = JSON.stringify([puzzle.template, puzzle.params, puzzle.parts, puzzle.chemicals, puzzle.title]);
    return 'w' + check(core) + check(core.split('').reverse().join(''));
  }

  function asProblem(puzzle) {
    return {
      id: idOf(puzzle), title: puzzle.title, brief: briefOf(puzzle),
      bench: puzzle.parts.slice(), chemicals: puzzle.chemicals.slice(), goals: goalsFor(puzzle),
    };
  }

  /* The level the bench plays. `as` says whose it is: 'test', 'mine', 'theirs', 'daily'. */
  function levelFor(puzzle, as, extra) {
    const base = problems.levelFor(asProblem(puzzle));
    return Object.freeze(Object.assign({}, base, {
      id: 'workshop-' + idOf(puzzle), problem: null, workshop: idOf(puzzle), workshopAs: as || 'theirs',
      eyebrow: as === 'daily' ? 'Puzzle of the day' : as === 'test' ? 'Testing' : 'Puzzle',
    }, extra || {}));
  }

  /* Judge a build against a puzzle without playing it (tests, the daily check). */
  function judge(puzzle, ids) {
    return problems.judge(asProblem(puzzle), ids);
  }

  /* ------------------------------------------------------- the lint */

  function promotersFor(chem) {
    const c = INDUCERS[chem];
    return parts.PARTS.filter(function (part) {
      const r = part.type === 'promoter' && part.regulation;
      if (!r) return false;
      if (c.kind === 'derepressor') return r.kind === 'repressed' && r.blocker === c.blocker;
      return (r.kind === 'activated' || r.kind === 'coactivated') && r.inducer === chem;
    }).map(function (p) { return p.id; });
  }

  /*
   * Plain-word snags a maker can fix before testing: the drawer cannot possibly do
   * what the goals ask. Proof still comes from solving it; this just saves a dead end.
   */
  function snags(puzzle) {
    const out = [];
    const drawer = puzzle.parts.map(parts.getPart).filter(Boolean);
    const types = new Set(drawer.map(function (p) { return p.type; }));
    if (!types.has('promoter')) out.push('Add a starter: nothing would switch on.');
    if (!types.has('rbs')) out.push('Add a volume block, or nothing gets made.');
    const p = puzzle.params;
    const want = puzzle.template === 'pair' ? [p.a, p.b] : [p.colour];
    for (const colour of want) {
      if (!drawer.some(function (d) { return d.type === 'cds' && d.reporter && d.colour === colour; })) {
        out.push('Nothing in the drawer glows ' + colour + '.');
      }
    }
    if (puzzle.template === 'switch') {
      const fits = promotersFor(p.chemical);
      if (!fits.some(function (id) { return puzzle.parts.indexOf(id) !== -1; })) {
        out.push('No starter in the drawer feels ' + chemName(p.chemical) + '.');
      }
    }
    if (puzzle.template === 'sense') {
      const sensed = drawer.some(function (d) { return d.regulation && d.regulation.kind === 'sensed' && d.regulation.sense === p.sense; });
      if (!sensed) out.push('No starter in the drawer feels the ' + (p.sense === 'light' ? 'light' : 'warmth') + '.');
    }
    return out;
  }

  /* ---------------------------------------------------- share codes */

  const PREFIX = 'PZL-';
  const FIND = /PZL-([A-Za-z0-9_~]+)-([0-9A-Z]{2})(?![A-Za-z0-9_~])/;
  const HASH = /(?:^|[#&])puzzle=([^&]+)/;
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_~';

  function check(body) {
    let h = 7;
    for (let i = 0; i < body.length; i++) h = (h * 31 + body.charCodeAt(i)) % 1296;
    const s = h.toString(36).toUpperCase();
    return s.length < 2 ? '0' + s : s;
  }

  /* ASCII text to url-safe letters, six bits a letter (no '-', so the check stays apart). */
  function pack(text) {
    let out = '';
    for (let i = 0; i < text.length; i += 3) {
      const a = text.charCodeAt(i), b = text.charCodeAt(i + 1), c = text.charCodeAt(i + 2);
      const n = (a << 16) | ((b || 0) << 8) | (c || 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < text.length) out += B64[(n >> 6) & 63];
      if (i + 2 < text.length) out += B64[n & 63];
    }
    return out;
  }

  function unpack(code) {
    let out = '';
    for (let i = 0; i < code.length; i += 4) {
      const q = code.slice(i, i + 4);
      let n = 0;
      for (let j = 0; j < 4; j++) {
        const v = j < q.length ? B64.indexOf(q[j]) : 0;
        if (v < 0) return null;
        n = (n << 6) | v;
      }
      out += String.fromCharCode((n >> 16) & 255);
      if (q.length > 2) out += String.fromCharCode((n >> 8) & 255);
      if (q.length > 3) out += String.fromCharCode(n & 255);
    }
    return out;
  }

  /* A puzzle as a code. Only a proven puzzle (one with a best) is worth sharing. */
  function encode(puzzle) {
    if (!puzzle || !puzzle.best) return '';
    const t = templateById(puzzle.template);
    const values = Object.keys(t.params).map(function (k) { return puzzle.params[k]; });
    const fields = ['1', puzzle.title, puzzle.template, values.join(','), puzzle.parts.join(','), puzzle.chemicals.join(','), String(puzzle.best), puzzle.author || ''];
    const body = pack(fields.join('|'));
    return PREFIX + body + '-' + check(body);
  }

  /*
   * Text back to a puzzle: a bare code, a link ending #puzzle=<code>, or a chat message
   * with one in it. Returns { ok, puzzle } or { ok: false, error } with error 'none',
   * 'check' (mistyped or cut short), 'broken' or 'unknown' (a part this game lacks).
   */
  function decode(text, known) {
    if (typeof text !== 'string') return { ok: false, error: 'none' };
    let found = text.match(FIND);
    if (!found) {
      const hash = text.match(HASH);
      if (hash) {
        let inner = hash[1];
        try { inner = decodeURIComponent(inner); } catch (e) { /* keep it raw */ }
        found = inner.match(FIND);
      }
    }
    if (!found) return { ok: false, error: 'none' };
    if (check(found[1]) !== found[2]) return { ok: false, error: 'check' };
    const fields = (unpack(found[1]) || '').split('|');
    const t = templateById(fields[2]);
    if (fields[0] !== '1' || fields.length !== 8 || !t) return { ok: false, error: 'broken' };
    const has = typeof known === 'function' ? known : function (id) { return !!parts.getPart(id); };
    const list = function (text) { return text ? text.split(',') : []; };
    const ids = list(fields[4]);
    if (ids.some(function (id) { return !has(id); })) return { ok: false, error: 'unknown' };
    const values = list(fields[3]);
    const params = {};
    Object.keys(t.params).forEach(function (k, i) {
      params[k] = typeof t.params[k] === 'number' ? Number(values[i]) : values[i];
    });
    const puzzle = sanitise({
      title: fields[1], template: t.id, params: params, parts: ids, chemicals: list(fields[5]), best: Number(fields[6]), author: fields[7],
    }, has);
    if (!puzzle || !puzzle.best) return { ok: false, error: 'broken' };
    return { ok: true, puzzle: puzzle };
  }

  function linkFor(puzzle, base) {
    const code = encode(puzzle);
    return code ? String(base || '').replace(/#.*$/, '') + '#puzzle=' + code : '';
  }

  /* --------------------------------------------------- daily puzzle */

  function dateKey(date) {
    const d = date || new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mm + '-' + dd;
  }

  function rng(seedText) {
    let s = 2166136261;
    for (let i = 0; i < seedText.length; i++) s = Math.imul(s ^ seedText.charCodeAt(i), 16777619) >>> 0;
    return function () {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function choose(random, list) { return list[Math.floor(random() * list.length)]; }

  const DAILY_DRAWER = Object.freeze([
    'J23119', 'J23106', 'J23117', 'J23110', 'J23116', 'pLac', 'pBAD', 'pTet', 'pHeat', 'pCold', 'pDawn',
    'B0034', 'B0032', 'B0031', 'B0033', 'GFP', 'RFP', 'BFP', 'YFP', 'LacI', 'TetR', 'LVA', 'B0015', 'B0010',
  ]);
  const GLOW = Object.freeze({ green: 'GFP', red: 'RFP', blue: 'BFP', yellow: 'YFP' });
  const DAILY_SWITCHES = Object.freeze([
    { chemical: 'IPTG', starter: 'pLac' },
    { chemical: 'arabinose', starter: 'pBAD' },
  ]);
  const DAILY_SENSES = Object.freeze([
    { sense: 'light', when: 'high', starter: 'pDawn' },
    { sense: 'temperature', when: 'high', starter: 'pHeat' },
    { sense: 'temperature', when: 'low', starter: 'pCold' },
  ]);

  function readingOf(ids, colour) {
    return problems.lightsOf(engine.simulate(ids, {}))[colour] || 0;
  }
  function roundTo(v, step) { return Math.round(v / step) * step; }

  /*
   * Today's puzzle, and the answer it was built from. Every kind is made from an
   * answer first and its numbers read off that answer's run, so it can be solved.
   */
  function dailyFor(key) {
    const random = rng('workshop:' + key);
    const kind = choose(random, ['band', 'switch', 'pair', 'lean', 'sense']);
    const colour = choose(random, Object.keys(GLOW));
    const unit = function (starter, rbs, c) { return [starter, rbs, GLOW[c], 'B0015']; };
    let params, answer;
    if (kind === 'switch') {
      const sw = choose(random, DAILY_SWITCHES);
      params = { colour: colour, chemical: sw.chemical };
      answer = unit(sw.starter, 'B0034', colour);
    } else if (kind === 'sense') {
      const s = choose(random, DAILY_SENSES);
      params = { colour: colour, sense: s.sense, when: s.when };
      answer = unit(s.starter, 'B0034', colour);
    } else if (kind === 'pair') {
      const b = choose(random, Object.keys(GLOW).filter(function (c) { return c !== colour; }));
      params = { a: colour, b: b };
      answer = unit('J23119', 'B0034', colour).concat(unit('J23119', 'B0034', b));
    } else {
      /* A starter and volume that light the dish properly, so the band is worth hitting. */
      do {
        answer = unit(choose(random, ['J23119', 'J23106', 'J23117', 'J23110', 'J23116']), choose(random, ['B0034', 'B0032', 'B0031']), colour);
      } while (readingOf(answer, colour) < 120);
      const v = readingOf(answer, colour);
      params = kind === 'lean'
        ? { colour: colour, lo: Math.max(10, roundTo(v * 0.85, 10)), blocks: answer.length }
        : { colour: colour, lo: Math.max(0, roundTo(v * 0.8, 10)), hi: roundTo(v * 1.2, 10) + 10 };
    }
    let puzzle = sanitise({
      title: 'Daily ' + key.slice(5), template: kind, params: params, parts: DAILY_DRAWER,
      chemicals: kind === 'switch' ? [params.chemical] : [], best: answer.length, author: '',
    });
    if (!judge(puzzle, answer).solved) {
      /* A model change broke this kind for today: fall back to a plain two-colour job. */
      answer = unit('J23119', 'B0034', 'green').concat(unit('J23119', 'B0034', 'red'));
      puzzle = sanitise({ title: 'Daily ' + key.slice(5), template: 'pair', params: { a: 'green', b: 'red' }, parts: DAILY_DRAWER, best: answer.length });
    }
    return { key: key, puzzle: puzzle, answer: answer };
  }

  /* --------------------------------------------------------- records */

  const MAX_MINE = 12;
  const MAX_GOT = 20;

  function emptyRecord() {
    return { v: 1, mine: [], got: [], best: Object.create(null), daily: Object.create(null) };
  }

  function sanitiseRecord(data) {
    const out = emptyRecord();
    if (!data || typeof data !== 'object') return out;
    const list = function (arr, max) {
      return (Array.isArray(arr) ? arr : []).map(function (p) { return sanitise(p); }).filter(Boolean).slice(0, max);
    };
    out.mine = list(data.mine, MAX_MINE);
    out.got = list(data.got, MAX_GOT);
    for (const key of ['best', 'daily']) {
      const src = data[key] && typeof data[key] === 'object' ? data[key] : {};
      for (const k of Object.keys(src)) {
        const n = Math.floor(src[k]);
        if (n > 0 && n <= 99 && /^[A-Za-z0-9-]{1,16}$/.test(k)) out[key][k] = n;
      }
    }
    return out;
  }

  /* Keep a received puzzle; the same puzzle twice keeps the better maker's best. */
  function receive(record, puzzle) {
    const id = idOf(puzzle);
    const mineToo = record.mine.find(function (p) { return idOf(p) === id; });
    if (mineToo) return { record: record, added: false, mine: true };
    const at = record.got.findIndex(function (p) { return idOf(p) === id; });
    const got = record.got.slice();
    if (at === -1) got.unshift(puzzle);
    else if (puzzle.best < got[at].best) got[at] = puzzle;
    return { record: Object.assign({}, record, { got: got.slice(0, MAX_GOT) }), added: at === -1, mine: false };
  }

  /* Save a draft or a proven puzzle of your own, newest first. */
  function keep(record, puzzle, oldId) {
    const id = idOf(puzzle);
    const mine = record.mine.filter(function (p) { const k = idOf(p); return k !== id && k !== oldId; });
    mine.unshift(puzzle);
    return Object.assign({}, record, { mine: mine.slice(0, MAX_MINE) });
  }

  /*
   * A solve of `blocks` blocks: what it beats. Returns the new record and
   * { first, beatYours, beatTheirs }.
   */
  function post(record, puzzleId, blocks, theirs) {
    const was = record.best[puzzleId] || null;
    const best = Object.assign(Object.create(null), record.best);
    const kept = !was || blocks < was;
    if (kept) best[puzzleId] = blocks;
    return {
      record: Object.assign({}, record, { best: best }),
      first: !was, improved: !!was && blocks < was, was: was,
      beatTheirs: !!theirs && blocks < theirs && (!was || was >= theirs),
      matchTheirs: !!theirs && blocks === theirs && (!was || was > theirs),
    };
  }

  return {
    TEMPLATES, COLOURS, CHEMICALS, SENSES, STARTER, DAILY_DRAWER,
    templateById, goalsFor, briefOf, sanitise, fresh, idOf, asProblem, levelFor, judge,
    snags, promotersFor, encode, decode, linkFor, dateKey, dailyFor,
    emptyRecord, sanitiseRecord, receive, keep, post,
  };
});
