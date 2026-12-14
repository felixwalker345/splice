/*
 * Splice: the storyline.
 *
 * The game already had colour: a line for each chapter, a line for each level, a scene
 * when you are promoted. What it had no spine for was why any of it matters. This is
 * the spine. The teaching lab in the corner of the building is under review, the
 * department has four terms to decide whether to keep it, and everything the player
 * already does — levels, bosses, grant reviews, the argument with Dr Vance — is the
 * evidence either way. Four terms buy a reprieve and a condition at boss 104: the rest
 * of the building has to need this room too. The last two chapters are that condition
 * being met, and it ends on the open day, in front of the people deciding.
 *
 * Nothing here is a mechanic. No beat gates a level, pays anything, or has to be read
 * to play; js/arc-ui.js shows each one once, at a moment the game was going to reach
 * anyway, and keeps a note of which have been told.
 *
 * A beat is:
 *   { id, at: { kind, key }, title, who, lines }
 *
 * `at.kind` is what has to happen: 'start', 'chapter', 'boss', 'term' (a grant
 * review), 'glow-off', 'finale' or 'epilogue'. `at.key` picks which one.
 *
 * Plain data and pure functions: no DOM, no storage, no dependencies.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.arc = api;
  }
})(function () {
  'use strict';

  /* What the whole thing is about, in one line, for anywhere that needs it short. */
  const PREMISE = 'The teaching lab is under review. Four terms, and then the ' +
    'department decides whether it keeps it.';

  const BEATS = Object.freeze([
    Object.freeze({
      id: 'first-day',
      at: Object.freeze({ kind: 'start' }),
      title: 'First day',
      who: 'Professor Ode',
      lines: Object.freeze([
        'Professor Ode watches your dish glow for a moment longer than she needs to.',
        'The teaching lab is three rooms and a corridor at the back of a building that ' +
          'has better rooms in it.',
        '"That bench is yours, then. The drawer sticks. The incubator is older than you are."',
        '"There is a review at the end of next year, and the building is deciding which ' +
          'labs it keeps. I am telling you now so that nobody tells you later."',
        '"Keep building things that work, and we will worry about the rest of it in order."',
      ]),
    }),
    Object.freeze({
      id: 'first-review',
      at: Object.freeze({ kind: 'term', key: 1 }),
      title: 'The first review',
      who: 'The council',
      lines: Object.freeze([
        'Two people from the department sit on the stools with their coats on and ask ' +
          'what the lab is for.',
        'Professor Ode answers in whole sentences, which is how you know she minds.',
        'They write the number down, thank everybody, and are gone before the kettle boils.',
        '"That is the first of four," she says. "They will be back in the spring, and by ' +
          'then they will want to be shown rather than told."',
      ]),
    }),
    Object.freeze({
      id: 'the-memo',
      at: Object.freeze({ kind: 'boss', key: 101 }),
      title: 'The memo',
      who: 'Professor Ode',
      lines: Object.freeze([
        'A single sheet goes up on the corridor board, in the font that departments use ' +
          'when nobody wants to sign anything.',
        'Teaching laboratory, east corridor: under consideration.',
        'Somebody has written "ouch" on it in pencil. Professor Ode leaves the pencil mark.',
        '"Under consideration," she says, "is what they call a thing while they look for ' +
          'a reason to keep it. Give them one."',
      ]),
    }),
    Object.freeze({
      id: 'word-gets-round',
      at: Object.freeze({ kind: 'chapter', key: 2 }),
      title: 'Word gets round',
      who: 'Priya',
      lines: Object.freeze([
        'Priya arrives with three requests on the back of an envelope and somebody ' +
          'else’s dish.',
        '"The brewery one is real. The ward one is real. The third one I made up to see ' +
          'if you would notice."',
        '"A lab that everybody uses does not get closed quietly. It gets closed loudly, ' +
          'and people complain. That is better. Take the work."',
      ]),
    }),
    Object.freeze({
      id: 'the-offer',
      at: Object.freeze({ kind: 'boss', key: 102 }),
      title: 'An offer across the court',
      who: 'Dr Imogen Vance',
      lines: Object.freeze([
        'Imogen comes in without knocking and stands at the end of the bench for a while.',
        '"They have offered my lab this corridor. Not me. My lab. In the spring, if the ' +
          'review goes the way they expect."',
        '"I said the bench was already in use. They wrote that down as though it were a ' +
          'complication."',
        'She looks at your dish for longer than she means to, and leaves without the taunt.',
      ]),
    }),
    Object.freeze({
      id: 'cold-room-night',
      at: Object.freeze({ kind: 'chapter', key: 3 }),
      title: 'The night the cold room failed',
      who: 'Professor Ode',
      lines: Object.freeze([
        'The cold room gives out at some point after eleven and nobody finds it until seven.',
        'Two shelves of stocks are gone, including the ones the ward was waiting on.',
        'Professor Ode writes the losses on the whiteboard in her immaculate hand and ' +
          'does not say anything for an hour.',
        'At nine, Imogen wheels a rack across the court, with her own name taped over ' +
          'and yours written underneath.',
        '"Do not read anything into it," she says, reading plenty into it herself.',
      ]),
    }),
    Object.freeze({
      id: 'a-date-is-set',
      at: Object.freeze({ kind: 'boss', key: 103 }),
      title: 'A date is set',
      who: 'The council',
      lines: Object.freeze([
        'The decision has a date on it now, and the date has an open day attached to it.',
        'The department will walk the corridors with the people who sign things, and ' +
          'every lab gets a bench and twenty minutes.',
        '"Twenty minutes," says Professor Ode, "is four runs and one question. Decide ' +
          'now what the question will be."',
      ]),
    }),
    Object.freeze({
      id: 'the-deal',
      at: Object.freeze({ kind: 'chapter', key: 4 }),
      title: 'The deal she will not take',
      who: 'Professor Ode',
      lines: Object.freeze([
        'They offer her a way out: fold the lab into the big group upstairs, keep her ' +
          'title, keep her salary, lose the teaching rooms.',
        'She is in the corner office for forty minutes and comes out looking ordinary, ' +
          'which from her is alarming.',
        '"The teaching rooms are the point," she says. "Everybody in this building ' +
          'learned here, including the ones upstairs deciding."',
        '"So we show them something only this lab would have bothered to build."',
      ]),
    }),
    Object.freeze({
      id: 'the-spring-review',
      at: Object.freeze({ kind: 'term', key: 4 }),
      title: 'The spring review',
      who: 'The council',
      lines: Object.freeze([
        'The same two coats, the same stools, a thicker folder.',
        'They ask to see a run rather than a plan, and watch the whole four hours of it ' +
          'compressed into a minute on your bench.',
        'One of them asks a question that is actually about the biology. Professor Ode ' +
          'lets you answer it.',
        'On the way out the other one says, to nobody: "The open day, then."',
      ]),
    }),
    Object.freeze({
      id: 'the-glow-off',
      at: Object.freeze({ kind: 'glow-off' }),
      title: 'After the glow-off',
      who: 'Dr Imogen Vance',
      lines: Object.freeze([
        'Whatever the dish said, the argument is over, and both of you know it.',
        '"I am down for the open day," Imogen says, to the window rather than to you. ' +
          '"Twenty minutes each. Yours is better. Use mine as well."',
        '"If they close this corridor I lose the only person in the building who makes ' +
          'me work. I have no intention of being that lonely."',
      ]),
    }),
    Object.freeze({
      id: 'a-year-to-prove-it',
      at: Object.freeze({ kind: 'boss', key: 104 }),
      title: 'A year to prove it',
      who: 'Professor Ode',
      lines: Object.freeze([
        'The decision comes back in the afternoon post, and it is not a decision.',
        'Teaching laboratory, east corridor: retained under review, one further year.',
        'Priya reads it twice and says the second reading is worse than the first.',
        '"They have given us a year and a condition," says Professor Ode. "The condition ' +
          'is that the rest of the building needs this room, not only us."',
        '"So we stop building things for ourselves. The open day is where this ends, and ' +
          'it is no longer in the spring."',
      ]),
    }),
    Object.freeze({
      id: 'the-bottom-drawer',
      at: Object.freeze({ kind: 'chapter', key: 5 }),
      title: 'Whoever wrote these',
      who: 'Professor Ode',
      lines: Object.freeze([
        'The bottom drawer comes open on the third pull, which is two more than it has ' +
          'given anybody in years.',
        'Three cards inside, in pencil, in a hand that is enjoying itself: a boast, a ' +
          'complaint, and one line nobody signed.',
        'Professor Ode reads all three without picking them up, and puts the drawer ' +
          'back to how it was.',
        '"That handwriting was on this bench before yours," she says, and does not say ' +
          'whose it is.',
        '"Nothing in there is on any course. Do them in your own time, and do not ' +
          'tell the review."',
      ]),
    }),
    Object.freeze({
      id: 'anything-at-all',
      at: Object.freeze({ kind: 'chapter', key: 6 }),
      title: 'Anything at all',
      who: 'Dr Fae Fife',
      lines: Object.freeze([
        'Dr Fife stands in the doorway for a while before she asks anything, which is ' +
          'her way of asking something.',
        '"Every lab in this building has a strain it cannot touch. Including mine."',
        '"What I want is not another marker. It is a tool that works on a strain nobody ' +
          'designed for it. Cut, swap, count, and hold a number."',
        'She puts a card on the bench with four jobs on it, in a hand like a museum label.',
        '"If this room can do that, the building cannot afford to lose it. That is the ' +
          'whole of my argument, and I intend to make it loudly."',
      ]),
    }),
    Object.freeze({
      id: 'the-hand-over',
      at: Object.freeze({ kind: 'boss', key: 105 }),
      title: 'Out of your hands',
      who: 'Dr Fae Fife',
      lines: Object.freeze([
        'The form is signed in three places and the strain goes into a padded box with ' +
          'a label on it that is not your handwriting.',
        '"It will be on the second floor by Friday, in a case, with your name under it, ' +
          'spelt correctly."',
        'Professor Ode watches the box leave the room and says nothing for a moment.',
        '"That is the first thing built on that bench that will outlast the bench," she ' +
          'says. "Do you see why I will not fold the teaching rooms into the group upstairs?"',
      ]),
    }),
    Object.freeze({
      id: 'a-flask-full-of-neighbours',
      at: Object.freeze({ kind: 'chapter', key: 7 }),
      title: 'A flask full of neighbours',
      who: 'Dr Imogen Vance',
      lines: Object.freeze([
        'Imogen arrives with a flask she has not been asked to bring, and sets it down ' +
          'in the middle of your bench.',
        '"My strain and your strain. One flask. Before you say anything: it is not a ' +
          'favour, it is an experiment, and I have already had the argument with myself."',
        '"They are deciding whether a room full of people who share things is worth ' +
          'keeping. So share something, in front of them, with me."',
        '"Do not answer my post by accident. I will hear about it for years."',
      ]),
    }),
    Object.freeze({
      id: 'nobody-works-alone',
      at: Object.freeze({ kind: 'boss', key: 106 }),
      title: 'Nobody works alone',
      who: 'The lab',
      lines: Object.freeze([
        'The flask does the thing neither strain can do on its own, and does it twice ' +
          'more while everybody watches to be sure.',
        'Priya writes the time on the board. Imogen does not say well done, and stays ' +
          'two hours longer than she needs to, which is the same thing.',
        'Pellet sits on the open day plan until it is moved, then sits on it again.',
        'On the windowsill of the corner office there is a dish that has not glowed ' +
          'since 2003, and Professor Ode has started looking at it.',
        '"Twenty minutes, next Thursday," she says. "We have four runs and one question. ' +
          'I know what the question is now."',
      ]),
    }),
    /*
     * Chapter eight. The money question, which nobody in the building has asked out
     * loud yet: a glow proves a circuit, and a jar of dye pays for a lab.
     */
    Object.freeze({
      id: 'the-dye-house',
      at: Object.freeze({ kind: 'chapter', key: 8 }),
      title: 'The dye house',
      who: 'Professor Ode',
      lines: Object.freeze([
        'There is a letter on the bench, on paper thick enough to be from somebody with ' +
          'money, and it has been opened and read twice.',
        '"A dye house on the far side of the river. They want purple, by the jar, and ' +
          'they are not interested in anything that glows."',
        '"Which is the first honest question anybody has asked this lab. Not can you ' +
          'build it. Can you make enough of it, pure enough, cheaply enough."',
        '"Five enzymes in a row, and the cell does the chemistry. You will find it does ' +
          'not care what you meant: it makes whatever the chain lets it make."',
      ]),
    }),
    Object.freeze({
      id: 'by-the-jar',
      at: Object.freeze({ kind: 'boss', key: 107 }),
      title: 'By the jar',
      who: 'The lab',
      lines: Object.freeze([
        'The batch comes out of the incubator the colour of a bruise, and nobody says ' +
          'anything for a moment because it is genuinely beautiful.',
        'Priya holds it up to the strip light. Imogen asks what the purity came in at, twice, ' +
          'and writes it down the second time.',
        'The dye house pays by the jar and asks for four more, which is the first money ' +
          'this lab has been offered that nobody had to apply for.',
        'Professor Ode puts the invoice in the drawer with the review papers, face up.',
      ]),
    }),
    /*
     * Chapter nine. The lab has proved it can build anything; this is the chapter
     * where somebody finally asks what the building costs the thing being built in.
     */
    Object.freeze({
      id: 'what-it-costs',
      at: Object.freeze({ kind: 'chapter', key: 9 }),
      title: 'What it costs',
      who: 'Professor Ode',
      lines: Object.freeze([
        'She has the dye house invoice in one hand and a culture flask in the other, and ' +
          'she puts the flask down first.',
        '"Four jars. And a culture that took nine hours to make them when it should have ' +
          'taken five. Nobody at the dye house will ever see that, and it is the whole ' +
          'of the difference between a trick and a process."',
        '"Everything you have built has been made out of the cell. Not in it. Out of it. ' +
          'The same protein it would have spent on the ribosomes that build your gene."',
        '"So from today you weigh the culture as well as reading the meter. A circuit ' +
          'that works in a cell too slow to use is not a working circuit."',
      ]),
    }),
    Object.freeze({
      id: 'weighed-and-paid',
      at: Object.freeze({ kind: 'boss', key: 108 }),
      title: 'Weighed and paid',
      who: 'The lab',
      lines: Object.freeze([
        'Three colours, a culture doubling as fast as an empty one has any right to, and a ' +
          'flask that filled on soup nobody would drink.',
        'Imogen weighs it twice and gets the same answer, which annoys her.',
        'Priya pins the growth curve on the board next to the purity figure, and the two ' +
          'of them look like a lab that knows what it is doing.',
        'Professor Ode says nothing about it at all, and leaves the flask on the bench ' +
          'where the open day visitors will walk past it.',
      ]),
    }),
    Object.freeze({
      id: 'the-open-day',
      at: Object.freeze({ kind: 'finale' }),
      title: 'The open day',
      who: 'The corridor',
      lines: Object.freeze([
        'They come down the east corridor at twenty past eleven, eight of them, already ' +
          'tired of being impressed.',
        'You run it. It does what you asked it to do, in front of people who were waiting ' +
          'to be told why that is hard.',
        'Then Professor Ode brings the dish from the windowsill and sets it on the bench, ' +
          'and the lab goes quiet in a way the corridor notices.',
        '"This was built in this room, by somebody who learned here, and it stopped ' +
          'glowing the year we lost the funding to keep it going."',
        'You had rebuilt it on Tuesday. It lights, and holds, and the room full of people ' +
          'who sign things has nothing at all to say.',
      ]),
    }),
    Object.freeze({
      id: 'kept',
      at: Object.freeze({ kind: 'epilogue' }),
      title: 'Kept',
      who: 'Professor Ode',
      lines: Object.freeze([
        'The decision arrives as one line in an email, which is how the big ones always ' +
          'arrive: teaching laboratory, east corridor, retained.',
        'The drawer still sticks. The incubator is still older than you are.',
        'Professor Ode puts a key on the bench, face down, and taps it twice, exactly as ' +
          'she did on your first day.',
        '"Somebody will be standing where you are standing in a few years, being told ' +
          'the drawer sticks."',
        '"Make sure there is still a lab to tell them about."',
      ]),
    }),
  ]);

  function beatById(id) {
    return BEATS.find(function (b) { return b.id === id; }) || null;
  }

  /* The beat waiting on a thing that has just happened, or null. */
  function beatAt(kind, key) {
    return BEATS.find(function (b) {
      if (b.at.kind !== kind) return false;
      return b.at.key === undefined || b.at.key === key;
    }) || null;
  }

  /* ------------------------------------------------------------- the record */

  function sanitise(data) {
    const out = { told: Object.create(null), order: [], terms: 0 };
    if (!data || typeof data !== 'object') return out;
    const list = Array.isArray(data.order) ? data.order : Object.keys(data.told || {});
    for (const id of list) {
      if (beatById(id) && !out.told[id]) {
        out.told[id] = true;
        out.order.push(id);
      }
    }
    if (typeof data.terms === 'number' && data.terms > 0) out.terms = Math.floor(data.terms);
    return out;
  }

  /* Count a grant review, because the terms are the clock the review runs on. */
  function noteTerm(record) {
    const next = sanitise(record);
    next.terms += 1;
    return next;
  }

  function isTold(record, id) {
    return !!sanitise(record).told[id];
  }

  function tell(record, id) {
    const next = sanitise(record);
    if (!beatById(id) || next.told[id]) return next;
    next.told[id] = true;
    next.order.push(id);
    return next;
  }

  /*
   * The beat to show for something that has just happened, or null when there is none
   * or it has been told already.
   */
  function due(record, kind, key) {
    const beat = beatAt(kind, key);
    if (!beat || isTold(record, beat.id)) return null;
    return beat;
  }

  /* The story so far, in the order it was told. */
  function told(record) {
    const r = sanitise(record);
    return r.order.map(beatById).filter(Boolean);
  }

  function progress(record) {
    return { told: told(record).length, of: BEATS.length };
  }

  return {
    PREMISE: PREMISE,
    BEATS: BEATS,
    beatById: beatById,
    beatAt: beatAt,
    sanitise: sanitise,
    isTold: isTold,
    tell: tell,
    noteTerm: noteTerm,
    due: due,
    told: told,
    progress: progress,
  };
});
