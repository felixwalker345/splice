/*
 * Splice: the four festivals of the campus year, and what everyone says about the
 * weather. Plain data and pure functions, no DOM, no storage, no clock, no randomness.
 * js/seasons.js says which day is which; js/festivals-ui.js puts them on screen.
 *
 *   Open Day                  autumn 4   Priya shows visitors round. They ask questions.
 *   Festival of Living Light  winter 4   Midwinter. Bex hangs lanterns lit by the colours
 *                                        you have grown, and the quad glows all night.
 *   Science Fair              spring 5   Coll's class judges everything you have found.
 *   Summer Conference         summer 4   Professor Ode chairs. Dr Vance asks the questions.
 *
 * Each pays once a year, the first time you join in on the day. Nothing is lost by
 * missing one: there is another next year, four weeks of play away.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.festivals = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.festivals.v1';

  /* Where each keeper stands, for the morning card (room ids from js/world.js). */
  const WHERE = Object.freeze({
    'open-day': Object.freeze({ room: 'main', place: 'the lab' }),
    'living-light': Object.freeze({ room: 'dininghall', place: 'the dining hall' }),
    'science-fair': Object.freeze({ room: 'common-room', place: 'the common room' }),
    'conference': Object.freeze({ room: 'tower', place: 'the tower' }),
  });

  /* ------------------------------------------------------------ questions */

  /* Open Day: visitors' questions. The first answer is right; the UI turns the order. */
  const VISITOR_QUESTIONS = Object.freeze([
    { asker: 'A girl with a clipboard', q: 'What does a promoter do?',
      a: ['Marks where the cell starts reading a gene', 'Stops the reading', 'Makes the protein glow'] },
    { asker: 'A dad in a cagoule', q: 'And the RBS, what is that for?',
      a: ['It is where the ribosome lands to make protein', 'It copies the DNA', 'It is a spare stop sign'] },
    { asker: 'A boy holding a leaflet upside down', q: 'Why put a terminator at the end?',
      a: ['So the reading stops before the next gene', 'To kill the cell', 'To make it brighter'] },
    { asker: 'A gran with a camera', q: 'Where did the glowing protein first come from?',
      a: ['A jellyfish', 'A firefly', 'A glow-worm'] },
    { asker: 'A sixth-former, very serious', q: 'How fast can E. coli divide in warm broth?',
      a: ['About every twenty minutes', 'Every twenty hours', 'Once a week'] },
    { asker: 'Twins, talking over each other', q: 'What does a repressor do?',
      a: ['Sits on a promoter and blocks it', 'Copies the DNA', 'Feeds the cell'] },
    { asker: 'A man who used to be a chemist', q: 'So what does IPTG do to LacI?',
      a: ['Pulls it off its promoter', 'Makes more of it', 'Turns it green'] },
    { asker: 'A small child, very loudly', q: 'WHAT IS A PLASMID',
      a: ['A little ring of DNA, apart from the main one', 'A kind of cell wall', 'A glowing protein'] },
  ]);

  /* The Summer Conference: Dr Vance, from the second row. */
  const VANCE_QUESTIONS = Object.freeze([
    { q: 'Adding your second gene made the first one dimmer. Why?',
      a: ['Burden. They share the same ribosomes and energy', 'The genes cancel each other out', 'The light is split in two'] },
    { q: 'Your repressilator keeps ticking. What actually drives it?',
      a: ['Three repressors blocking each other in a ring', 'A clock gene in the host', 'The lamp in the incubator'] },
    { q: 'Why bother with a degradation tag?',
      a: ['So the protein clears quickly and the signal can fall', 'It makes the protein brighter', 'It stops the gene being read'] },
    { q: 'Your two strains talk with AHL. What is that called?',
      a: ['Quorum sensing', 'Conjugation', 'Osmosis'] },
    { q: 'You chose a weaker promoter on purpose. Defend it.',
      a: ['Less burden, and a gentler level the cell can carry', 'Weaker promoters glow more', 'It reads the gene backwards'] },
    { q: 'A toggle switch remembers. How, exactly?',
      a: ['Two repressors, each holding the other off', 'It writes into the chromosome', 'The cell goes to sleep'] },
  ]);

  function pick(bank, year, n) {
    const out = [];
    const start = ((year * n) % bank.length + bank.length) % bank.length;
    for (let i = 0; i < n; i++) out.push(bank[(start + i) % bank.length]);
    return out;
  }
  /* The answers in a turned order, so the right one is not always first. `right` is its place. */
  function shuffled(question, salt) {
    const k = ((salt % 3) + 3) % 3;
    const order = [0, 1, 2].map(function (i) { return (i + k) % 3; });
    return { q: question.q, asker: question.asker || null, answers: order.map(function (i) { return question.a[i]; }), right: order.indexOf(0) };
  }
  function openDayQuestions(year) {
    return pick(VISITOR_QUESTIONS, year, 3).map(function (q, i) { return shuffled(q, year + i * 2); });
  }
  function conferenceQuestions(year) {
    return pick(VANCE_QUESTIONS, year, 2).map(function (q, i) { return shuffled(q, year * 2 + i + 1); });
  }

  /* ------------------------------------------------------------- rewards */

  function whole(n) { const v = Math.floor(Number(n)); return Number.isFinite(v) && v > 0 ? v : 0; }

  function openDayPay(right) {
    const r = Math.min(3, whole(right));
    return r * 5 + (r === 3 ? 5 : 0);
  }
  function conferencePay(right) {
    const r = Math.min(2, whole(right));
    return r * 10 + (r === 2 ? 10 : 0);
  }

  /* The glowing colours a bestiary holds (no 'none', and 'mixed' is not one colour). */
  const LANTERN_HEX = Object.freeze({ green: '#63c74d', red: '#e43b44', yellow: '#fee761', cyan: '#2ce8f5', blue: '#0099db', amber: '#feae34' });
  function glowingColours(book) {
    const seen = [];
    for (const id of Object.keys(book || {})) {
      const c = id.split('-')[0];
      if (LANTERN_HEX[c] && seen.indexOf(c) < 0) seen.push(c);
    }
    return Object.keys(LANTERN_HEX).filter(function (c) { return seen.indexOf(c) >= 0; });
  }
  function livingLightPay(colours) {
    return 10 + 3 * Math.min(6, (colours || []).length);
  }

  /* Coll's class marks the fair: every kind you have found, and each culture variant twice. */
  const RIBBONS = Object.freeze([
    Object.freeze({ id: 'gold', at: 16, name: 'a gold rosette', coins: 35,
      line: '"Gold. Unanimous. Jayden wants to know if you are a wizard. I have told him no. Are you?"' }),
    Object.freeze({ id: 'silver', at: 8, name: 'a silver ribbon', coins: 20,
      line: '"Silver. Amira argued hard for gold. She was overruled by a boy who only likes red."' }),
    Object.freeze({ id: 'bronze', at: 3, name: 'a bronze ribbon', coins: 10,
      line: '"Bronze, and a note: MORE COLOURS PLEASE. That is the whole note."' }),
    Object.freeze({ id: 'commended', at: 0, name: 'a "highly commended" sticker', coins: 5,
      line: '"Highly commended. They loved that you came. Bring more next spring."' }),
  ]);
  function fairScore(kinds, variants) { return whole(kinds) + 2 * whole(variants); }
  function ribbonFor(score) {
    for (const r of RIBBONS) if (whole(score) >= r.at) return r;
    return RIBBONS[RIBBONS.length - 1];
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const d = data && typeof data === 'object' ? data : {};
    const done = {}, heard = {};
    for (const k of Object.keys(d.done || {})) if (/^[a-z-]+:\d+$/.test(k)) done[k] = whole(d.done[k]);
    for (const k of Object.keys(d.heard || {})) if (typeof k === 'string' && k.length < 60) heard[k] = true;
    return { done: done, heard: heard, lantern: LANTERN_HEX[d.lantern] ? d.lantern : null };
  }
  function keyOf(festival, year) { return festival + ':' + whole(year); }
  function joined(record, festival, year) { return Object.prototype.hasOwnProperty.call(sanitise(record).done, keyOf(festival, year)); }
  /* Mark a festival joined for a year, with what it paid. Refuses a second time. */
  function join(record, festival, year, coins) {
    const now = sanitise(record);
    if (joined(now, festival, year)) return { record: now, ok: false, coins: 0 };
    now.done[keyOf(festival, year)] = whole(coins);
    return { record: now, ok: true, coins: whole(coins) };
  }
  /* Forget what was heard in years before this one, so the record stays small. */
  function hear(record, key, year) {
    const now = sanitise(record);
    for (const k of Object.keys(now.heard)) {
      const y = Number(k.split('@')[1]);
      if (Number.isFinite(y) && y < year) delete now.heard[k];
    }
    now.heard[key + '@' + whole(year)] = true;
    return now;
  }
  function heardIt(record, key, year) { return !!sanitise(record).heard[key + '@' + whole(year)]; }

  /* ------------------------------------------------------------- what people say */

  /* One remark per person per season, in their own voice (js/voices.js styles). */
  const SEASON_LINES = Object.freeze({
    priya: {
      autumn: 'New term, new freshers, new everything (I have lost my pipette tips already, all of them).',
      winter: 'The cold room is warmer than the corridor now. I may just live in there.',
      spring: 'Everything is growing at once. The plates, the hedges, my backlog. Mostly my backlog.',
      summer: 'Long Vac. The lab is empty and I can finally use the good centrifuge (do not tell anyone).',
    },
    ode: {
      autumn: 'Michaelmas. The leaves come down and the grant deadlines come up. Which do you think I notice?',
      winter: 'Dark by four. A good season for thinking. Have you thought about why cold slows everything down?',
      spring: 'Trinity term. Exams for them, blossom for us. Do you suppose the trees know which is which?',
      summer: 'Light until ten. One could get a great deal done. One could also sit by the river. Which will you do?',
    },
    pellet: {
      autumn: 'Pellet is chasing a leaf. Pellet has caught the leaf. Pellet is now disappointed in the leaf.',
      winter: 'Pellet has found the one warm pipe in the building and will not be moving until March.',
      spring: 'Pellet watches the blossom fall with the stillness of a professional.',
      summer: 'Pellet is a long flat cat in a square of sun. Pellet does not take questions.',
    },
    vance: {
      autumn: 'Michaelmas. I have three papers out by Christmas. You? No pressure.',
      winter: 'Psychrophiles grow at four degrees. Slowly. Remind you of anyone?',
      spring: 'Science fair season. I judged it once. I was asked not to again. They called me thorough.',
      summer: 'Conference season. Have your answers ready. I will have my questions.',
    },
    morag: {
      autumn: 'Barley harvest is in. Forty barrels of it. The yeast are in a very good mood.',
      winter: 'Fermenters run slow in this cold. Twelve days, not eight. You cannot hurry a yeast.',
      spring: 'First wheat beer of the year goes on Thursday. Cloudy as a March sky.',
      summer: 'Summer ale. Light, quick, gone by teatime. Much like the students.',
    },
    agnes: {
      autumn: 'The fallen leaves have blocked the chapel drain. A minor inconvenience. The vestry is a pond.',
      winter: 'The heating has failed again. The choir are singing in their coats. It sounds rather fine.',
      spring: 'Daffodils in the churchyard. I count them each year. Four hundred and six. Up eleven.',
      summer: 'The chapel is the only cool room in college. Word has got about. I have had to put out chairs.',
    },
    iain: {
      autumn: 'Leaves on the line, leaves on the road, leaves in the van. Where was I going? Oh, here.',
      winter: 'Gritted the bridge myself this morning. Slid the last bit. Still counts.',
      spring: 'Lambs on the hill road! Had to stop the van for twenty minutes. Best traffic jam all year.',
      summer: 'Ice cream run to the boathouse. Do you want one? I have already eaten yours. Sorry.',
    },
    lorna: {
      autumn: 'Leaf litter is a library. Fungi and bacteria, reading cellulose, page by page.',
      winter: 'Under the snow the soil is still awake. Slower. Never asleep.',
      spring: 'That smell after rain. Geosmin. Streptomyces, waking up in the soil. Breathe in.',
      summer: 'Hot springs hold bacteria that boil an egg and thrive. Thermus. We owe it PCR.',
    },
    coll: {
      autumn: 'My class say autumn is "when the trees take their coats off". I have not corrected them.',
      winter: 'Snow day. Half my class came in anyway to see if the bacteria were cold. Were they?',
      spring: 'Science fair prep. Hamza has grown something in a yoghurt pot. I am afraid to ask.',
      summer: 'Sports day. Then the summer off. Then, apparently, I will miss them. We will see.',
    },
    bex: {
      autumn: 'Amber gels on every lamp. Autumn is basically one long sunset cue.',
      winter: 'Midwinter is my opening night. Lanterns, the lot. Places, please!',
      spring: 'Spring wash: pale green, a bit of pink. Everyone looks ten years younger. Even Rab.',
      summer: 'Outdoor theatre season. Rain cover, midges, glory. Mostly midges.',
    },
    sandy: {
      autumn: 'Muck spreading. The soil eats the leaves and the straw, given time. Same as a cow, really.',
      winter: 'Frost on the trough. Broke it with my boot. The ewes were not grateful.',
      spring: 'Lambing. Two nights awake. You get used to it, the way you get used to rain.',
      summer: 'Hay is in if the weather holds. The weather never holds.',
    },
    eilidh: {
      autumn: 'Swell.',
      winter: 'Cold water. Sends a photograph of a seal, looking smug.',
      spring: 'Plankton bloom. Green.',
      summer: 'Sends a photograph of the sea glowing blue at night. Dinoflagellates.',
    },
    rab: {
      autumn: 'Rye. Heavy. Good.',
      winter: 'Dough rises slow. Warm cupboard.',
      spring: 'Hot cross buns. Three hundred.',
      summer: 'Up at three. Light at four. Easier.',
    },
  });

  /* On the day before, and on the day, anyone might mention it. */
  const FESTIVAL_TALK = Object.freeze({
    'open-day': { eve: 'Open Day tomorrow. Priya is rehearsing her tour in the corridor.',
      day: "It's Open Day. Visitors everywhere. Priya's in the lab, being asked things." },
    'living-light': { eve: 'Tomorrow is midwinter. Bex is up a ladder in the dining hall.',
      day: 'Festival of Living Light tonight. Find Bex in the dining hall and hang a lantern.' },
    'science-fair': { eve: "Science fair tomorrow. Coll's class have been told to wash their hands.",
      day: "Science fair today. Coll's class are judging, in the common room." },
    'conference': { eve: 'The Summer Conference is tomorrow. Dr Vance has been sharpening questions.',
      day: 'Conference day. Professor Ode is chairing up in the tower.' },
  });

  /* What a keeper says to start their festival, and how it ends. */
  const KEEPER_LINES = Object.freeze({
    'open-day': { hello: "Oh good, you're here (I've done the tour six times, I'm on autopilot). Can you take some questions?",
      after: 'You were brilliant. Three of them want to study here now. One of them wants to study Pellet.',
      again: 'Tours are done for this year (my voice is done too). Thank you!' },
    'living-light': { hello: 'House lights down! Every lantern on the quad is lit by something we grew. Pick your colour.',
      none: "You've nothing glowing yet? Have a candle one this year. Next midwinter, bring me colour.",
      after: 'Go out and look at the quad. That glow is yours. Nobody shines alone: it is carved over the arch.',
      again: 'Your lantern is up. Go and stand under it. That is an order.' },
    'science-fair': { hello: 'The class have been waiting all morning. They want to see everything you have found.',
      again: "They're still talking about your entry. Hamza has drawn it. It has teeth now." },
    'conference': { hello: 'Your session. Twenty minutes, then questions. Dr Vance is in the second row. Ready?',
      talk: 'You talk about what you grew, and why it glows. The room is quiet in the good way.',
      after: 'A good session. Imogen asked her questions. You answered them. That is all a conference is.',
      again: 'Your talk is given. Go and sit by the river. That is also part of a conference.' },
  });

  /* Dr Vance's verdict on your answers, 0-2 right. */
  const VANCE_VERDICT = Object.freeze([
    '"Interesting. We should talk. At length. Over a whiteboard."',
    '"Half right. Which is more than most of the room managed."',
    '"...Fine. Good. That was good." She writes something down and underlines it twice.',
  ]);

  /* A remark for this person today: a festival word on its eve or day, else the season's line. */
  function remark(npc, season, festivalToday, festivalTomorrow) {
    if (festivalToday && FESTIVAL_TALK[festivalToday]) return { key: 'fest-' + festivalToday + '-' + npc, line: FESTIVAL_TALK[festivalToday].day };
    if (festivalTomorrow && FESTIVAL_TALK[festivalTomorrow]) return { key: 'eve-' + festivalTomorrow + '-' + npc, line: FESTIVAL_TALK[festivalTomorrow].eve };
    const own = SEASON_LINES[npc];
    if (own && own[season]) return { key: 'season-' + season + '-' + npc, line: own[season] };
    return null;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    WHERE: WHERE,
    VISITOR_QUESTIONS: VISITOR_QUESTIONS,
    VANCE_QUESTIONS: VANCE_QUESTIONS,
    LANTERN_HEX: LANTERN_HEX,
    RIBBONS: RIBBONS,
    SEASON_LINES: SEASON_LINES,
    FESTIVAL_TALK: FESTIVAL_TALK,
    KEEPER_LINES: KEEPER_LINES,
    VANCE_VERDICT: VANCE_VERDICT,
    openDayQuestions: openDayQuestions,
    conferenceQuestions: conferenceQuestions,
    openDayPay: openDayPay,
    conferencePay: conferencePay,
    glowingColours: glowingColours,
    livingLightPay: livingLightPay,
    fairScore: fairScore,
    ribbonFor: ribbonFor,
    sanitise: sanitise,
    joined: joined,
    join: join,
    hear: hear,
    heardIt: heardIt,
    remark: remark,
  };
});
