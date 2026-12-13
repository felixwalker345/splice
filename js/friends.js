/*
 * Splice: the people who come to know you.
 *
 * The lab is full of people who turn up for one reason — a job, a hint, a bout, a warm
 * incubator — and most games would leave them there. This module is the part where
 * they warm up. Every one of them keeps a count of the times you have worked together,
 * and as that count grows they tell you something about themselves, remember what you
 * built together, and eventually hand over something they have been keeping.
 *
 * Plain data and pure functions: no DOM, no storage, no clock. js/friends-ui.js keeps
 * the record and puts it on the panel, and other modules file what they see through
 * the `Splice.friendship` seam it hangs on the page.
 *
 * Ids are shared with js/clients.js, so a client and a friend are the same person.
 */
(function (factory) {
  'use strict';
  const inNode = typeof module === 'object' && module.exports;
  const api = factory(
    inNode ? require('./clients.js') : globalThis.Splice.clients,
    inNode ? require('./voices.js') : globalThis.Splice.voices
  );
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.friends = api;
  }
})(function (clients, voices) {
  'use strict';

  /*
   * The people who are not clients: the assistant, the professor, the cat, and the
   * rival, who only becomes a person you know at all once the glow-off is settled.
   */
  const PEOPLE = Object.freeze([
    Object.freeze({
      id: 'priya',
      name: 'Priya',
      role: 'second year',
      place: 'two benches down',
      how: 'Buy a hint, or take her advice.',
    }),
    Object.freeze({
      id: 'ode',
      name: 'Professor Ode',
      role: 'head of the lab',
      place: 'the corner office, door open',
      how: 'Clear levels, take promotions, and face her at the dish.',
    }),
    Object.freeze({
      id: 'pellet',
      name: 'Pellet',
      role: 'lab cat',
      place: 'the warm end of the incubator',
      how: 'Be there when she comes in. That is the whole of it.',
    }),
    Object.freeze({
      id: 'vance',
      name: 'Dr Imogen Vance',
      role: 'three years ahead of you',
      place: 'down the corridor',
      how: 'Take her wagers. Win the glow-off.',
      after: 'glow-off',
    }),
  ]);

  /* How a friendship reads, by the times you have worked together. */
  const LEVELS = Object.freeze([
    Object.freeze({ at: 0, id: 'met', name: 'met once' }),
    Object.freeze({ at: 5, id: 'warm', name: 'on good terms' }),
    Object.freeze({ at: 12, id: 'friend', name: 'a friend' }),
    Object.freeze({ at: 22, id: 'close', name: 'one of yours' }),
  ]);

  /*
   * What each of them tells you, as they warm up. One line per level above the first,
   * so a friendship is three things learned about somebody, in order.
   */
  const STORIES = Object.freeze({
    priya: Object.freeze([
      'Priya mentions she is funding the second year by selling hints to three other labs. ' +
        'Yours pays worst and she likes it best.',
      'She wanted to do marine biology. The nearest sea is forty minutes away and she has ' +
        'not been since March.',
      'She shows you a notebook of everything she has ever been asked. Your name is in it ' +
        'eleven times, with a star beside one of them.',
    ]),
    ode: Object.freeze([
      'Professor Ode says your bench was hers, twenty years ago, and the burn mark is hers too.',
      'She published the wrong result once and spent two years taking it back. She says it ' +
        'was the most useful thing she ever did.',
      'She keeps a dish on her windowsill that has not glowed since 2003. She will not throw ' +
        'it out and will not say whose it was.',
    ]),
    pellet: Object.freeze([
      'Pellet belongs to the whole building and to nobody. The security desk feeds her twice.',
      'She came in through a window in a thunderstorm four years ago and has not left.',
      'She has started waiting outside your door before you arrive. The cleaner has noticed ' +
        'and finds it funny.',
    ]),
    vance: Object.freeze([
      'Imogen admits she practised the five-block build for a week before showing you.',
      'Her supervisor retired mid-thesis. She finished it alone and nobody at her viva knew.',
      'She asks whether you would put your names on the same paper. She has already written ' +
        'the title and it is, annoyingly, good.',
    ]),
    morag: Object.freeze([
      'Morag took over the brewery from her mother, who thought the lab was a waste of money.',
      'She has a vat she will not use, because it made one perfect batch in 1998 and she is ' +
        'not risking a second opinion.',
    ]),
    agnes: Object.freeze([
      'Sister Dall has worked nights for nineteen years and says the ward is better in the dark.',
      'She keeps every drawing the children leave. The sleepy jellyfish has forty of them.',
    ]),
    iain: Object.freeze([
      'Iain can tell a borehole by the sound of it and has never once been able to prove this.',
      'He has driven the same van for eleven years and named it after a dog he had first.',
    ]),
    lorna: Object.freeze([
      'Dr Fife trained as a painter before the museum, which explains the way she looks at a dish.',
      'She has outlasted four directors and intends to outlast a fifth.',
    ]),
    coll: Object.freeze([
      'Mr Henderson nearly left teaching the year before you met him.',
      'Two of his third years now want to do this for a living and he blames you entirely.',
    ]),
    bex: Object.freeze([
      'Bex learned lighting on a ferry, rigging a disco that nobody danced at.',
      'She can tell you the exact night a show stopped being work, for every show she has done.',
    ]),
    sandy: Object.freeze([
      'Sandy was the first in the glen to let a laboratory near the feed, and took a year of ribbing.',
      'His hoppers now get visitors. He pretends this is a nuisance.',
    ]),
    eilidh: Object.freeze([
      'Eilidh has counted the same reef every spring since she was nineteen.',
      'She says your dish is the only artificial light the tank has ever liked.',
    ]),
    rab: Object.freeze([
      'Rab has been up at four every day for thirty-one years and does not consider this early.',
      'He has named a loaf after you. It is not a good loaf, but it is yours.',
    ]),
  });

  /*
   * What they give you, and when. Nothing here pays in experience or coin: a friendship
   * is worth a part nobody sells, a thing for the shelf, or being told something true.
   *
   *   part      a collectable, straight into the palette
   *   keepsake  a thing on the shelf, with a line about where it came from
   */
  const GIFTS = Object.freeze({
    priya: Object.freeze([
      Object.freeze({
        at: 'close', kind: 'part', part: 'J23113', name: 'the promoter that barely works',
        line: 'Priya hands over a promoter so weak nobody stocks it. "For when you want ' +
          'almost nothing," she says. "You will. Everyone does eventually."',
      }),
    ]),
    ode: Object.freeze([
      Object.freeze({
        at: 'friend', kind: 'keepsake', id: 'ode-plate', name: "Professor Ode's spare key",
        line: 'She gives you the spare key to the cold room, which is either trust or a ' +
          'test of whether you will put things back.',
      }),
    ]),
    pellet: Object.freeze([
      Object.freeze({
        at: 'warm', kind: 'keepsake', id: 'bottle-cap', name: 'a bottle cap, placed carefully',
        line: 'Pellet brings the bottle cap back and does not take it away again. ' +
          'This is, as far as anyone can tell, a gift.',
      }),
    ]),
    vance: Object.freeze([
      Object.freeze({
        at: 'friend', kind: 'keepsake', id: 'vance-notebook', name: "Imogen's five-block notebook",
        line: 'She leaves the notebook she practised in on your bench, open at the page ' +
          'where she got it down to five, with the date and a swear word.',
      }),
    ]),
    morag: Object.freeze([
      Object.freeze({
        at: 'warm', kind: 'keepsake', id: 'first-batch', name: 'a bottle from the first good batch',
        line: 'Morag leaves a bottle with a hand-written label: the first batch your ' +
          'alarm called right.',
      }),
    ]),
    agnes: Object.freeze([
      Object.freeze({
        at: 'warm', kind: 'keepsake', id: 'ward-drawing', name: 'a drawing of the sleepy jellyfish',
        line: 'Sister Dall sends a drawing from the ward. It is signed, in enormous letters, ' +
          'by somebody called Isla.',
      }),
    ]),
    lorna: Object.freeze([
      Object.freeze({
        at: 'warm', kind: 'keepsake', id: 'brass-label', name: 'a brass label with your name on it',
        line: 'Dr Fife brings the spare label. They made two, and she is not the sort to ' +
          'throw the second one out.',
      }),
    ]),
    bex: Object.freeze([
      Object.freeze({
        at: 'warm', kind: 'keepsake', id: 'gel-swatch', name: 'a retired lighting gel',
        line: 'Bex sends the gel your dish put out of a job, in a frame, which is theatre ' +
          'people all over.',
      }),
    ]),
  });

  /*
   * Where each of them is usually found, and enough of a look to draw them by. The
   * room ids are js/world.js's, so the walkable lab can stand them somewhere sensible;
   * `look` is a hint, not a sprite. Names for the clients come from js/clients.js, so
   * nobody is named twice in two files.
   */
  const PLACES = Object.freeze({
    priya: Object.freeze({ room: 'main', look: Object.freeze({ coat: 'white', hair: 'black, tied back', accent: '--orchid', note: 'always carrying three things' }) }),
    ode: Object.freeze({ room: 'corner-office', look: Object.freeze({ coat: 'grey cardigan', hair: 'short, silver', accent: '--steel', note: 'reading glasses pushed up' }) }),
    pellet: Object.freeze({ room: 'culture-room', look: Object.freeze({ coat: 'tabby', hair: 'all of it', accent: '--tan', note: 'a cat, knee height, asleep' }) }),
    vance: Object.freeze({ room: 'hall', look: Object.freeze({ coat: 'white, immaculate', hair: 'dark bob', accent: '--reporter-green', note: 'arms folded, leaning' }) }),
    morag: Object.freeze({ room: 'buttery', look: Object.freeze({ coat: 'brewery fleece', hair: 'red, cropped', accent: '--rust', note: 'boots, and a crate' }) }),
    agnes: Object.freeze({ room: 'hall', look: Object.freeze({ coat: 'navy uniform', hair: 'white, pinned', accent: '--sky', note: 'a cardigan over it' }) }),
    iain: Object.freeze({ room: 'campus', look: Object.freeze({ coat: 'hi-vis', hair: 'under a cap', accent: '--lemon', note: 'engine running somewhere' }) }),
    lorna: Object.freeze({ room: 'library', look: Object.freeze({ coat: 'long green coat', hair: 'grey, loose', accent: '--moss', note: 'looks at everything first' }) }),
    coll: Object.freeze({ room: 'teaching-room', look: Object.freeze({ coat: 'shirt, no tie', hair: 'brown, thinning', accent: '--sand', note: 'a box of worksheets' }) }),
    bex: Object.freeze({ room: 'campus', look: Object.freeze({ coat: 'black, pockets', hair: 'bleached', accent: '--orchid', note: 'gaffer tape on a belt loop' }) }),
    sandy: Object.freeze({ room: 'campus', look: Object.freeze({ coat: 'waxed jacket', hair: 'under a flat cap', accent: '--tan', note: 'a feed bucket' }) }),
    eilidh: Object.freeze({ room: 'culture-room', look: Object.freeze({ coat: 'wetsuit top', hair: 'salt-dried', accent: '--sky', note: 'a waterproof camera' }) }),
    rab: Object.freeze({ room: 'hall', look: Object.freeze({ coat: 'baker whites', hair: 'flour in it', accent: '--paper', note: 'awake since three' }) }),
  });

  /* What they say when there is nothing new: one per level, warmer as it goes. */
  const GREETINGS = Object.freeze({
    first: 'We have not met. I hear you are the one who does the thing with the cells.',
    met: 'Hello again.',
    warm: 'There you are.',
    friend: 'I was hoping you would be in.',
    close: 'Right, you. Sit down a minute.',
  });

  /* What a thing done together is worth, so the numbers are in one place. */
  const WORTH = Object.freeze({
    contract: 4,   /* a job delivered for them */
    hint: 1,       /* a hint bought from Priya */
    bout: 2,       /* a bout at the dish with Professor Ode */
    visit: 1,      /* an afternoon the cat spent in */
    wager: 3,      /* one of Imogen's wagers, won or lost; she respects both */
    promotion: 5,  /* a rank, handed over in person */
  });

  /* How many facts of your shared history one person keeps. */
  const MEMORY = 3;

  function personById(id) {
    return PEOPLE.find(function (p) { return p.id === id; }) || null;
  }

  /* The name of anybody in the directory, whichever file holds them. */
  function nameOf(id) {
    const person = personById(id);
    if (person) return person.name;
    const client = clients && clients.personById ? clients.personById(id) : null;
    return client ? client.name : id;
  }

  /*
   * The whole cast, for anything that has to draw or place them: id, name, where they
   * are usually found (a js/world.js room id) and a hint at how they look.
   */
  function characters() {
    return everyone().map(function (id) {
      const person = personById(id);
      const client = clients && clients.personById ? clients.personById(id) : null;
      const place = PLACES[id] || {};
      return {
        id: id,
        name: nameOf(id),
        role: (person && person.role) || (client && client.role) || '',
        from: (person && person.place) || (client && client.place) || '',
        room: place.room || 'main',
        look: place.look || null,
        client: !!client,
        style: styleOf(id),
        after: (person && person.after) || null,
      };
    });
  }

  function characterById(id) {
    return characters().find(function (c) { return c.id === id; }) || null;
  }

  function storiesOf(id) {
    return STORIES[id] || [];
  }

  function giftsOf(id) {
    return GIFTS[id] || [];
  }

  /* Everybody who can be befriended at all, clients included. */
  function everyone() {
    return Object.keys(STORIES);
  }

  /* ------------------------------------------------------------- the levels */

  function levelAt(points) {
    let out = LEVELS[0];
    for (const level of LEVELS) {
      if ((points || 0) >= level.at) out = level;
    }
    return out;
  }

  function levelIndex(id) {
    return LEVELS.findIndex(function (l) { return l.id === id; });
  }

  function nextLevel(points) {
    return LEVELS.find(function (l) { return l.at > (points || 0); }) || null;
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { people: Object.create(null) };
    if (!data || typeof data !== 'object' || !data.people) return out;
    for (const id of Object.keys(data.people)) {
      if (!STORIES[id]) continue;
      const row = data.people[id] || {};
      const facts = Array.isArray(row.facts)
        ? row.facts.filter(function (f) { return typeof f === 'string' && f; }).slice(-MEMORY)
        : [];
      const given = Object.create(null);
      if (row.given && typeof row.given === 'object') {
        for (const key of Object.keys(row.given)) {
          if (row.given[key]) given[key] = true;
        }
      }
      out.people[id] = {
        points: typeof row.points === 'number' && row.points > 0 ? Math.floor(row.points) : 0,
        facts: facts,
        given: given,
        heard: typeof row.heard === 'number' && row.heard > 0 ? Math.floor(row.heard) : 0,
        said: typeof row.said === 'number' && row.said > 0 ? Math.floor(row.said) : 0,
      };
    }
    return out;
  }

  function rowFor(record, id) {
    const r = sanitise(record);
    return r.people[id] || { points: 0, facts: [], given: Object.create(null), heard: 0, said: 0 };
  }

  /*
   * File something done together. `fact` is what you did, in a few words, kept as part
   * of the shared history: "the sugar alarm", "a hint on level nine".
   */
  function note(record, id, points, fact) {
    const next = sanitise(record);
    if (!STORIES[id]) return next;
    const row = next.people[id] || { points: 0, facts: [], given: Object.create(null), heard: 0, said: 0 };
    row.points += Math.max(0, Math.floor(points || 0));
    if (fact && row.facts[row.facts.length - 1] !== fact) {
      row.facts = row.facts.concat([fact]).slice(-MEMORY);
    }
    next.people[id] = row;
    return next;
  }

  function pointsOf(record, id) {
    return rowFor(record, id).points;
  }

  function levelOf(record, id) {
    return levelAt(pointsOf(record, id));
  }

  function factsOf(record, id) {
    return rowFor(record, id).facts.slice();
  }

  /* The lines they have told you so far: one per level above the first. */
  function storiesTold(record, id) {
    const told = levelIndex(levelOf(record, id).id);
    return storiesOf(id).slice(0, Math.max(0, told));
  }

  /* The newest line, for a panel with one line of room. */
  function latestStory(record, id) {
    const told = storiesTold(record, id);
    return told.length ? told[told.length - 1] : '';
  }

  /* Anything they are holding out that you have not taken yet. */
  function giftsDue(record, id) {
    const row = rowFor(record, id);
    const reached = levelIndex(levelAt(row.points).id);
    return giftsOf(id).filter(function (gift) {
      const key = gift.id || gift.part;
      return levelIndex(gift.at) <= reached && !row.given[key];
    });
  }

  function claim(record, id, gift) {
    const next = sanitise(record);
    const row = next.people[id] || { points: 0, facts: [], given: Object.create(null), heard: 0, said: 0 };
    row.given[gift.id || gift.part] = true;
    next.people[id] = row;
    return next;
  }

  /* ------------------------------------------------------------- talking */

  /*
   * What this person says next, for anything that puts them in front of the player:
   * the lab panel, or the walkable lab when you press E.
   *
   *   { kind: 'gift'|'story'|'greeting', line, gift, who, name }
   *
   * A gift comes first, then anything they have warmed up enough to tell you and have
   * not told you yet, then a greeting that remembers what you last did together. The
   * record does not change: call `hear` after a story and `claim` after a gift.
   */
  function speak(record, id) {
    const name = nameOf(id);
    const due = giftsDue(record, id);
    if (due.length) {
      return { kind: 'gift', who: id, name: name, line: due[0].line, gift: due[0] };
    }
    const told = storiesTold(record, id);
    const row = rowFor(record, id);
    if (told.length > row.heard) {
      return { kind: 'story', who: id, name: name, line: told[row.heard], gift: null };
    }
    return { kind: 'greeting', who: id, name: name, line: greetingFor(record, id), gift: null };
  }

  /*
   * A greeting that carries the shared history: the thing you last did together, in
   * their own words.
   */
  function greetingFor(record, id) {
    const row = rowFor(record, id);
    const level = levelAt(row.points);
    const last = row.facts[row.facts.length - 1];
    const said = row.said || 0;
    const own = voices && voices.voiceOf ? voices.voiceOf(id) : null;
    /* Nothing done together yet, so this is a first meeting rather than a greeting. */
    if (!last && !row.points) return own ? voices.firstLine(id) : GREETINGS.first;
    if (!own) {
      /* No voice written for them: the old shared greetings, so nobody goes silent. */
      const hello = GREETINGS[level.id] || GREETINGS.met;
      if (!last) return hello;
      if (level.id === 'met') return hello + ' Still ' + last + ', then.';
      return hello + ' I was just thinking about ' + last + '.';
    }
    const hello = voices.greeting(id, level.id, said);
    if (!last) return hello;
    /*
     * Past the first stage they bring up what you last did together, in their own
     * words. At `met` they are still being polite, so the greeting stands alone.
     */
    if (level.id === 'met') return hello;
    const back = voices.recall(id, last, said);
    return back ? hello + ' ' + back : hello;
  }

  /*
   * Mark a greeting as given, so the next one is a different line. The caller does
   * this after showing what `speak` returned, the same way `hear` settles a story.
   */
  function greeted(record, id) {
    const next = sanitise(record);
    if (!STORIES[id]) return next;
    const row = next.people[id]
      || { points: 0, facts: [], given: Object.create(null), heard: 0, said: 0 };
    row.said = (row.said || 0) + 1;
    next.people[id] = row;
    return next;
  }

  /* Something to say when they are only stood there, for the walkable rooms. */
  function remarkFor(record, id) {
    const row = rowFor(record, id);
    return voices && voices.remark ? voices.remark(id, row.said || 0) : '';
  }

  /* How this person talks, in a line. */
  function styleOf(id) {
    return voices && voices.styleOf ? voices.styleOf(id) : '';
  }

  /* Mark the newest story as heard, so they do not tell it twice. */
  function hear(record, id) {
    const next = sanitise(record);
    const row = next.people[id];
    if (!row) return next;
    row.heard = Math.min(storiesOf(id).length, row.heard + 1);
    next.people[id] = row;
    return next;
  }

  /* Every part a friendship has handed over, for the palette. */
  function partsGiven(record) {
    const r = sanitise(record);
    const out = [];
    for (const id of Object.keys(r.people)) {
      for (const gift of giftsOf(id)) {
        if (gift.kind === 'part' && r.people[id].given[gift.part]) out.push(gift.part);
      }
    }
    return out;
  }

  /* Every keepsake on the shelf, newest last. */
  function keepsakes(record) {
    const r = sanitise(record);
    const out = [];
    for (const id of Object.keys(r.people)) {
      for (const gift of giftsOf(id)) {
        if (gift.kind === 'keepsake' && r.people[id].given[gift.id]) {
          out.push({ who: id, gift: gift });
        }
      }
    }
    return out;
  }

  /*
   * Everybody you have met, warmest first. `names` is a lookup from id to a display
   * name, so this module does not have to hold the clients' names twice.
   */
  function roster(record, names) {
    const r = sanitise(record);
    return Object.keys(r.people).map(function (id) {
      const row = r.people[id];
      const person = personById(id);
      return {
        id: id,
        name: (names && names[id]) || (person && person.name) || id,
        person: person,
        points: row.points,
        level: levelAt(row.points),
        next: nextLevel(row.points),
        facts: row.facts.slice(),
        story: latestStory(record, id),
        due: giftsDue(record, id),
      };
    }).sort(function (a, b) { return b.points - a.points || (a.id < b.id ? -1 : 1); });
  }

  /* How many of them are a friend or better, for the achievement. */
  function friendCount(record) {
    const r = sanitise(record);
    const wanted = levelIndex('friend');
    return Object.keys(r.people).filter(function (id) {
      return levelIndex(levelAt(r.people[id].points).id) >= wanted;
    }).length;
  }

  return {
    PEOPLE: PEOPLE,
    LEVELS: LEVELS,
    STORIES: STORIES,
    GIFTS: GIFTS,
    WORTH: WORTH,
    MEMORY: MEMORY,
    PLACES: PLACES,
    GREETINGS: GREETINGS,
    personById: personById,
    nameOf: nameOf,
    characters: characters,
    characterById: characterById,
    speak: speak,
    greetingFor: greetingFor,
    greeted: greeted,
    remarkFor: remarkFor,
    styleOf: styleOf,
    hear: hear,
    storiesOf: storiesOf,
    giftsOf: giftsOf,
    everyone: everyone,
    levelAt: levelAt,
    levelIndex: levelIndex,
    nextLevel: nextLevel,
    sanitise: sanitise,
    note: note,
    pointsOf: pointsOf,
    levelOf: levelOf,
    factsOf: factsOf,
    storiesTold: storiesTold,
    latestStory: latestStory,
    giftsDue: giftsDue,
    claim: claim,
    partsGiven: partsGiven,
    keepsakes: keepsakes,
    roster: roster,
    friendCount: friendCount,
  };
});
