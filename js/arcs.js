/*
 * Splice: the cast's own stories. Plain data and pure functions, no DOM, no storage.
 *
 * js/friends.js lets people warm up and tell you three true things. This is what they
 * are in the middle of while you know them: Priya saving for the sea, Professor Ode's
 * letter she never sent, the cat nobody knows the birthday of, Imogen Vance learning to
 * say sorry. Each arc is a few heart moments that happen somewhere at some hour, a
 * choice near the end that is really yours, and a payoff a day or two later that
 * changes the world a little: someone stands somewhere new, says new things, leaves
 * you something.
 *
 * A beat is { id, at, where: { room, from, to, x, y, face }, hint, lines, also, needs }:
 *   at      the friendship level it waits for (js/friends.js LEVELS ids)
 *   where   the person stands at x,y in that room between those hours (wrapping
 *           midnight when from > to) while the beat is due; talk to them there
 *   hint    what they say at home while it is due somewhere else
 *   also    { flag: [lines] } added when a world flag is true (relit, companion...)
 *   needs   a world flag that must be true first (glow-off)
 * The last beat carries `choice`: { ask, options: [{ id, label, lines, later, farewell,
 * after, room, away, keepsake }] }:
 *   later    { days, lines }: what happens next, told when you talk to them after
 *   away     days they are gone (off at the reef) before `later` can be told
 *   room     where they live after it, { room, x, y, face, from, to } or null
 *   after    what they say now when there is nothing new (remarks)
 *   farewell the line they say on graduation day
 *
 * The clients' shorter stories live in js/arcs-clients.js and join these.
 *
 * Lines are one per tap and no line is over twelve words (rule 10; a test counts).
 *
 * Store: splice.arcs.v1 = { v: 1, seen: { beatId: true }, chose: { who: optionId },
 *   choseDay: { who: day }, told: { who: true }, chats: { who: day }, keep: [ids] }
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const api = factory(inNode ? require('./arcs-clients.js') : globalThis.Splice.arcsClients);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.arcs = api;
  }
})(function (clients) {
  'use strict';

  const KEY = 'splice.arcs.v1';
  const LEVELS = ['met', 'warm', 'friend', 'close'];
  const WORDS = 12;
  /* A chat on a new day is worth this much to a friendship; a heart moment, this. */
  const CHAT = 1;
  const HEART = 2;

  const ARCS = Object.freeze(Object.assign({
    priya: {
      title: 'The jar marked SEA',
      beats: [
        {
          id: 'priya-jar', at: 'warm',
          where: { room: 'main', from: 17, to: 23, x: 5, y: 8, face: 'right' },
          hint: "Come by after six? I'm here late. Always am, sorry.",
          lines: [
            'Priya is tipping coins into a jam jar. It says SEA.',
            '"It\'s not for anything. Well. It\'s for the sea."',
            '"Half of every hint goes in. Don\'t tell my landlord."',
            '"March was the last time I saw it. I counted. Sad."',
          ],
        },
        {
          id: 'priya-timetable', at: 'friend',
          where: { room: 'campus', from: 6, to: 11, x: 31, y: 30, face: 'right' },
          hint: "If you're up early, I'm at the bus stop. Don't ask.",
          lines: [
            'Priya is at the bus stop, reading the coast timetable.',
            '"I\'m not getting on it. I just like knowing it goes."',
            '"Marine biology, that was the plan. Then rent was the plan."',
            '"You\'re easy to say things to. That\'s annoying, actually."',
          ],
          also: { trip: ['"You\'ve been on that bus. Is it nice? Don\'t tell me."'] },
        },
        {
          id: 'priya-full', at: 'close',
          where: { room: 'main', from: 17, to: 23, x: 5, y: 8, face: 'right' },
          hint: "Evening, by my bench. I need a second opinion. Yours.",
          lines: [
            'The jar is full. Priya has tipped it out across your bench.',
            '"Eilidh\'s reef survey needs a pair of hands. One week."',
            '"Or my brother\'s school trip. He\'s never seen the sea either."',
            '"Tell me what to do. No. Tell me what you\'d do."',
          ],
          choice: {
            ask: 'What should Priya spend the jar on?',
            options: [
              {
                id: 'reef', label: 'Go to the reef',
                lines: [
                  '"Right. Right! I\'m going. I\'m actually going."',
                  'Two coins roll under the incubator. She leaves them there.',
                ],
                away: 2,
                later: { days: 2, lines: [
                  'Priya is back, sunburnt on one side only.',
                  '"Two hundred and twelve limpets. I named about forty."',
                  'She puts a piece of sea glass by your microscope.',
                ] },
                keepsake: { id: 'sea-glass', name: 'a piece of sea glass' },
                after: [
                  "Did I mention the limpets? I'm going to mention the limpets.",
                  "Eilidh's sent photos. Mostly of me falling in.",
                ],
                farewell: '"Marine masters. It\'s your fault. Write to me, properly."',
              },
              {
                id: 'brother', label: 'Send her brother',
                lines: [
                  '"Yeah. He\'d lose his mind. Okay. Okay!"',
                  'She finds an empty jar, writes SEA on it, pushes it over.',
                  '"Half each this time. You\'re in it now."',
                ],
                later: { days: 2, lines: [
                  'Priya hands you a drawing, folded very small.',
                  'A boy, a wave twice his size, and a glowing cell.',
                  '"He says the cell is you. I didn\'t correct him."',
                ] },
                keepsake: { id: 'brother-drawing', name: 'a drawing of a wave' },
                after: [
                  'Put something in the jar. A button counts. Buttons count.',
                  'He wants to know if the cell is still glowing. Is it?',
                ],
                farewell: '"The jar\'s half full. We\'re going together. Don\'t argue."',
              },
            ],
          },
        },
      ],
      open: '"I still haven\'t been to the sea. Next year. Probably."',
    },

    ode: {
      title: 'The letter to N.',
      beats: [
        {
          id: 'ode-window', at: 'warm',
          where: { room: 'tower', from: 17, to: 23, x: 11, y: 7, face: 'left' },
          hint: 'Come up in the evening. The light is kinder then.',
          lines: [
            'Professor Ode is at the window, holding the dark dish.',
            '"You think I keep it because it is precious. Do you?"',
            '"I keep it to remember being wrong. Loudly. In print."',
            '"Wrong is fine. Wrong and silent is the one I mind."',
          ],
        },
        {
          id: 'ode-register', at: 'friend',
          where: { room: 'library', from: 12, to: 17, x: 10, y: 5, face: 'down' },
          hint: 'Afternoons I am in the library. Hiding from forms, mostly.',
          lines: [
            'Ode has the old lab register open. Your name is in it.',
            'Beside it, in her hand: promising. Underlined once.',
            '"I have written that word twice in thirty years."',
            '"The other was the best scientist I ever let go."',
          ],
        },
        {
          id: 'ode-letter', at: 'close',
          where: { room: 'chapel', from: 21, to: 5, x: 9, y: 4, face: 'down' },
          hint: 'If you cannot sleep, the chapel is open. So am I.',
          lines: [
            'The chapel is cold. Ode holds an envelope, old and soft.',
            'It is addressed to N. The stamp is from 2003.',
            '"I wrote it the week they closed her bench."',
            '"Too proud to post it. Too old to walk it over?"',
          ],
          also: { relit: ['"You know who N is. You found her before I did."'] },
          choice: {
            ask: 'What should Professor Ode do with the letter?',
            options: [
              {
                id: 'post', label: 'Post it tonight',
                lines: [
                  '"Tonight. Before I edit it." She laughs. You have never heard that.',
                ],
                later: { days: 1, lines: [
                  'A reply lies open on Ode\'s desk. Two lines, in pencil.',
                  '"She says I took my time. She says come for tea."',
                  '"I am sixty-one and nervous. Is that allowed?"',
                ] },
                after: [
                  'Two letters in twenty years. I may write a third.',
                  'Pencil. She always wrote in pencil. Easier to take back.',
                ],
                farewell: '"Write to me. In pencil, if you like. I will answer."',
              },
              {
                id: 'walk', label: 'Walk it over with her',
                lines: [
                  '"With you. Yes. I can manage it with you."',
                  'You walk her to the edge of the lawns. She goes alone.',
                ],
                later: { days: 1, lines: [
                  'Ode is back at her window. Something is different. She is smiling.',
                  '"We had tea. The tea was terrible. I am going back."',
                ] },
                room: { room: 'campus', from: 16, to: 20, x: 6, y: 15, face: 'left' },
                after: [
                  'Dusk, by the shed. Bring biscuits. The tea needs help.',
                  'She still will not let me carry the tray.',
                ],
                farewell: '"Tuesdays I am at the shed. You know the way."',
              },
            ],
          },
        },
      ],
      open: '"The dish is still on the sill. So is the question."',
    },

    pellet: {
      title: 'Nobody knows her birthday',
      beats: [
        {
          id: 'pellet-storm', at: 'warm',
          where: { room: 'culture-room', from: 20, to: 5, x: 5, y: 6, face: 'up' },
          hint: 'Pellet keeps looking at the window. Maybe after dark.',
          lines: [
            'Pellet is on the sill, watching the dark glass, very still.',
            'She came in through this window. A storm, four years ago.',
            'She lets you sit beside her. Beside, not near. It matters.',
          ],
        },
        {
          id: 'pellet-lodge', at: 'friend',
          where: { room: 'lodge', from: 6, to: 12, x: 6, y: 7, face: 'down' },
          hint: 'Pellet is not here. The porters feed her in the mornings.',
          lines: [
            'Pellet is on the lodge counter, being fed. Again.',
            'The porter says she is slowing down. Thirteen, maybe.',
            '"Nobody knows her birthday. Seems wrong, a cat like that."',
          ],
          also: { companion: ['She sniffs your companion\'s flask, then allows it to exist.'] },
        },
        {
          id: 'pellet-card', at: 'close',
          lines: [
            'Pellet is asleep on your lab coat. Not near it. On it.',
            'The porters have sent up a card: "Pick her a birthday."',
          ],
          choice: {
            ask: 'Which day is Pellet\'s birthday?',
            options: [
              {
                id: 'storm', label: 'The night she came in',
                lines: [
                  'You write it down: the night of the storm.',
                  'Pellet opens one eye. It may be approval.',
                ],
                later: { days: 1, lines: [
                  'The porters made a cake. It is mostly sardine.',
                  'Pellet eats the sardine part, then sleeps by your bench.',
                ] },
                room: { room: 'main', x: 10, y: 9, face: 'left' },
                after: [
                  'Pellet is asleep by your bench. This is her bench now.',
                  'Pellet tolerates a birthday hat for nearly four seconds.',
                ],
                farewell: 'Pellet sits on your gown and will not be moved.',
              },
              {
                id: 'today', label: 'Today, every year',
                lines: [
                  'You write: today. Whatever day you are reading this.',
                  '"Every day\'s her birthday, then," says the porter. "Typical."',
                ],
                later: { days: 1, lines: [
                  'Pellet arrives at your bench at eleven sharp, expecting cake.',
                  'She has decided the cake is yours to provide. Daily.',
                ] },
                room: { room: 'main', x: 10, y: 9, face: 'left' },
                after: [
                  'Pellet is waiting. It is, after all, her birthday.',
                  'Pellet has brought you a crisp. Unopened. Generous.',
                ],
                farewell: 'Pellet has a birthday again. She came to yours.',
              },
            ],
          },
        },
      ],
      open: 'Pellet watches from the window, as she watches everything.',
    },

    vance: {
      title: 'Nobody signed for her',
      beats: [
        {
          id: 'vance-late', at: 'warm', needs: 'glow-off',
          where: { room: 'hall', from: 21, to: 4, x: 24, y: 6, face: 'left' },
          hint: 'I am here late. Obviously. Somebody has to be.',
          lines: [
            'Imogen is alone in the corridor, re-running a plate at midnight.',
            '"Don\'t. I know what it looks like."',
            '"My supervisor retired in my second year. No goodbye."',
            '"So I win things. Nobody leaves a winner out."',
          ],
        },
        {
          id: 'vance-door', at: 'friend', needs: 'glow-off',
          where: { room: 'main', from: 12, to: 17, x: 3, y: 8, face: 'right' },
          hint: 'Afternoon. Your lab. I need to not do something alone.',
          lines: [
            'Imogen stands in the doorway, watching Priya. Not coming in.',
            '"I called her the hint shop. Last year. In front of people."',
            '"She laughed. She should not have had to."',
            '"I don\'t know how to do sorry. I only know winning."',
          ],
        },
        {
          id: 'vance-form', at: 'close', needs: 'glow-off',
          where: { room: 'hall', from: 17, to: 21, x: 24, y: 6, face: 'left' },
          hint: 'Find me this evening. It is a form. Do not laugh.',
          lines: [
            'Imogen has an application. Lecturer, starting in the autumn.',
            '"It needs a reference. Mine retired, remember."',
            '"And I still owe Priya. I can\'t face both."',
          ],
          choice: {
            ask: 'What should Imogen do first?',
            options: [
              {
                id: 'sorry', label: 'Say sorry to Priya',
                lines: [
                  '"Fine. Now. Before I get clever about it."',
                  'Priya listens. Then hands Imogen the worst pipette in the lab.',
                  '"That\'s forgiveness, in here," Priya says.',
                ],
                later: { days: 1, lines: [
                  'Imogen has moved her things to the bench beside Priya\'s.',
                  '"She is insufferable. I am learning a great deal."',
                ] },
                room: { room: 'main', x: 3, y: 8, face: 'right' },
                after: [
                  'Priya and I disagree about everything. It is very productive.',
                  'I let her win an argument. Do not tell anyone.',
                ],
                farewell: '"Our paper has your name third. Earn second."',
              },
              {
                id: 'reference', label: 'Write her reference',
                lines: [
                  'Imogen stares. "You. The person I spent a year trying to beat?"',
                  '"...Yes. All right. Spell my name properly."',
                ],
                later: { days: 2, lines: [
                  'Imogen has a lanyard. Lecturer. She keeps touching it.',
                  '"They read yours out at the interview. I did not cry."',
                ] },
                room: { room: 'teaching-room', x: 7, y: 6, face: 'down' },
                after: [
                  'My first years are terrible. I adore them. Tell nobody.',
                  'I still owe Priya. I am getting there. Slowly.',
                ],
                farewell: '"Dr Vance, lecturer. You wrote the first line of that."',
              },
            ],
          },
        },
      ],
      open: '"Next year I will be better at this. Probably."',
    },
  }, clients || {}));

  /* ------------------------------------------------------------ the store */

  function obj() { return Object.create(null); }
  function day(n) { const v = Math.floor(Number(n)); return Number.isFinite(v) && v >= 0 ? v : 0; }

  function beatById(id) {
    for (const who of Object.keys(ARCS)) {
      const b = ARCS[who].beats.find(function (x) { return x.id === id; });
      if (b) return b;
    }
    return null;
  }
  function choiceOf(who) {
    const arc = ARCS[who];
    if (!arc) return null;
    const last = arc.beats[arc.beats.length - 1];
    return last && last.choice ? last.choice : null;
  }
  function optionOf(who, id) {
    const c = choiceOf(who);
    return c ? c.options.find(function (o) { return o.id === id; }) || null : null;
  }

  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const out = { v: 1, seen: obj(), chose: obj(), choseDay: obj(), told: obj(), chats: obj(), keep: [] };
    if (d.seen && typeof d.seen === 'object') {
      for (const id of Object.keys(d.seen)) if (d.seen[id] && beatById(id)) out.seen[id] = true;
    }
    if (d.chose && typeof d.chose === 'object') {
      for (const who of Object.keys(d.chose)) {
        if (optionOf(who, d.chose[who])) {
          out.chose[who] = d.chose[who];
          out.choseDay[who] = day(d.choseDay && d.choseDay[who]);
          if (d.told && d.told[who]) out.told[who] = true;
        }
      }
    }
    if (d.chats && typeof d.chats === 'object') {
      for (const who of Object.keys(d.chats)) out.chats[who] = day(d.chats[who]);
    }
    if (Array.isArray(d.keep)) out.keep = d.keep.filter(function (k) { return typeof k === 'string'; }).slice(0, 64);
    return out;
  }

  /* --------------------------------------------------------- what is due */

  function levelIndex(level) { return Math.max(0, LEVELS.indexOf(level)); }

  /* Is the hour inside [from, to)? A window can wrap midnight (21 to 5). */
  function within(where, hour) {
    if (!where || where.from == null || where.to == null) return true;
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    return where.from <= where.to ? h >= where.from && h < where.to : h >= where.from || h < where.to;
  }

  /*
   * The next heart moment for `who`, or null. `world` = { level, flags }: the
   * friendship level id they have reached with you and the world flags that are true.
   */
  function nextBeat(record, who, world) {
    const arc = ARCS[who];
    if (!arc) return null;
    const r = sanitise(record);
    if (r.chose[who]) return null;
    const w = world || {};
    const flags = w.flags || {};
    for (const b of arc.beats) {
      if (r.seen[b.id]) continue;
      if (levelIndex(b.at) > levelIndex(w.level)) return null;
      if (b.needs && !flags[b.needs]) return null;
      return b;
    }
    return null;
  }

  /*
   * Where `who` stands right now, or undefined for "wherever they usually are" and null
   * for "not on campus". `world` adds { hour, day } to the above.
   */
  function whereIs(record, who, world) {
    const r = sanitise(record);
    const w = world || {};
    const chose = r.chose[who];
    if (chose) {
      const opt = optionOf(who, chose);
      if (opt.away && day(w.day) < r.choseDay[who] + opt.away) return null;
      if (opt.room && r.told[who] && within(opt.room, w.hour)) return opt.room;
      return undefined;
    }
    const b = nextBeat(r, who, w);
    /* a `where` with no spot only says when to find them at home */
    if (b && b.where && b.where.x != null && within(b.where, w.hour)) return b.where;
    return undefined;
  }

  /*
   * What talking to `who` here and now opens, if anything:
   *   { kind: 'beat', beat, lines }   a heart moment (lines include any `also`)
   *   { kind: 'later', lines, option } what happened after your choice
   *   { kind: 'hint', line }          it is due, but somewhere else or later
   */
  function offer(record, who, world) {
    const r = sanitise(record);
    const w = world || {};
    const chose = r.chose[who];
    if (chose) {
      const opt = optionOf(who, chose);
      if (r.told[who] || !opt.later) return null;
      if (opt.away && day(w.day) < r.choseDay[who] + opt.away) return null;
      if (day(w.day) < r.choseDay[who] + (opt.later.days || 0)) return null;
      return { kind: 'later', lines: opt.later.lines.slice(), option: opt };
    }
    const b = nextBeat(r, who, w);
    if (!b) return null;
    const here = !b.where || (b.where.room === w.room && within(b.where, w.hour));
    if (!here) return b.hint ? { kind: 'hint', line: b.hint } : null;
    let lines = b.lines.slice();
    const flags = w.flags || {};
    for (const f of Object.keys(b.also || {})) if (flags[f]) lines = lines.concat(b.also[f]);
    return { kind: 'beat', beat: b, lines: lines };
  }

  function see(record, beatId) {
    const r = sanitise(record);
    if (beatById(beatId)) r.seen[beatId] = true;
    return r;
  }

  function choose(record, who, optionId, today) {
    const r = sanitise(record);
    const opt = optionOf(who, optionId);
    if (!opt || r.chose[who]) return r;
    r.chose[who] = optionId;
    r.choseDay[who] = day(today);
    if (!opt.later) r.told[who] = true;
    return r;
  }

  /* After the `later` lines are read: the payoff lands, and any keepsake with it. */
  function settle(record, who) {
    const r = sanitise(record);
    const opt = r.chose[who] ? optionOf(who, r.chose[who]) : null;
    if (!opt) return r;
    r.told[who] = true;
    if (opt.keepsake && r.keep.indexOf(opt.keepsake.id) < 0) r.keep.push(opt.keepsake.id);
    return r;
  }

  /* One chat a day counts towards a friendship. Returns { record, fresh }. */
  function chat(record, who, today) {
    const r = sanitise(record);
    const d = day(today);
    if (r.chats[who] === d && who in r.chats) return { record: r, fresh: false };
    r.chats[who] = d;
    return { record: r, fresh: true };
  }

  /* ----------------------------------------------------- after it is over */

  function ended(record, who) {
    const r = sanitise(record);
    if (!r.chose[who] || !r.told[who]) return null;
    const opt = optionOf(who, r.chose[who]);
    return { choice: opt.id, label: opt.label, line: opt.farewell };
  }

  /* What they say on graduation day: where the arc ended, or where it got to. */
  function farewell(record, who) {
    const end = ended(record, who);
    if (end) return end.line;
    const r = sanitise(record);
    const arc = ARCS[who];
    if (!arc) return null;
    const started = arc.beats.some(function (b) { return r.seen[b.id]; }) || !!r.chose[who];
    return started ? arc.open : null;
  }

  /* What they say now when there is nothing new, once the arc has paid off. */
  function remarks(record, who) {
    const r = sanitise(record);
    if (!r.told[who] || !r.chose[who]) return [];
    return optionOf(who, r.chose[who]).after.slice();
  }

  function keepsakes(record) {
    const r = sanitise(record);
    const out = [];
    for (const who of Object.keys(ARCS)) {
      const c = choiceOf(who);
      for (const o of c ? c.options : []) {
        if (o.keepsake && r.keep.indexOf(o.keepsake.id) >= 0) out.push({ who: who, id: o.keepsake.id, name: o.keepsake.name });
      }
    }
    return out;
  }

  /* How far along each arc is, for a journal or a test. */
  function progress(record) {
    const r = sanitise(record);
    return Object.keys(ARCS).map(function (who) {
      const beats = ARCS[who].beats;
      return { who: who, title: ARCS[who].title, seen: beats.filter(function (b) { return r.seen[b.id]; }).length,
        beats: beats.length, chose: r.chose[who] || null, done: !!(r.chose[who] && r.told[who]) };
    });
  }

  function cast() { return Object.keys(ARCS); }

  function wordCount(line) { return String(line).trim().split(/\s+/).filter(Boolean).length; }

  return {
    KEY, ARCS, LEVELS, WORDS, CHAT, HEART,
    sanitise, within, nextBeat, whereIs, offer, see, choose, settle, chat,
    ended, farewell, remarks, keepsakes, progress, cast, beatById, optionOf, wordCount,
  };
});
