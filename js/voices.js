/*
 * Splice: how each of them talks.
 *
 * Thirteen people shared five greetings between them, so the brewer and the night
 * sister and the cat all said "Hello again" in the same flat voice. This module gives
 * each of them a voice of their own: a way of speaking, a first meeting, a pool of
 * greetings for every stage of knowing you, a couple of ways of remembering what you
 * last did together, and some idle remarks for when they are just stood there.
 *
 * `%s` in a recall line is the thing you last did together, filed by js/friends.js.
 *
 * Plain data and pure functions. No DOM, no storage, no clock, and no randomness: a
 * line is picked by a count the caller keeps, so the same visit always reads the same
 * and nobody repeats themselves until they have been through everything they have.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.voices = api;
  }
})(function () {
  'use strict';

  /* The stages of knowing somebody, in the order js/friends.js hands them over. */
  const STAGES = Object.freeze(['met', 'warm', 'friend', 'close']);

  const VOICES = Object.freeze({
    /* Two benches down, three cups in, halfway through a sentence she started yesterday. */
    priya: Object.freeze({
      style: 'quick, parenthetical, corrects herself mid-sentence',
      first: Object.freeze("Oh — hi. You're the new bench. Sorry, that's a horrible way to say it. I'm Priya."),
      met: Object.freeze([
        "Hiya. Don't let me talk at you, I've had three coffees.",
        "Right, you. No, nothing, I just said that out loud.",
        "Hello. Ignore the smell, that's mine, it's fine.",
      ]),
      warm: Object.freeze([
        "There you are. I was going to ask you something and now it's gone.",
        "Hiya. Shove up, I'm using your pipettes, you weren't here.",
        "Oh good. I've been arguing with myself about terminators all morning.",
      ]),
      friend: Object.freeze([
        "Finally. I've been saving something up and it's gone stale.",
        "You're in! Right. Two things, and the second one is better.",
        "Hiya. I told the second years about you, I hope that's all right.",
      ]),
      close: Object.freeze([
        "Sit. I've made you one, it's gone cold, drink it anyway.",
        "Oh thank god. Everyone else in here is so serious.",
        "You. Come and look at this, it's either brilliant or I've mislabelled a tube.",
      ]),
      recall: Object.freeze([
        "I'm still thinking about %s, actually.",
        "Did you ever sort %s out? No? Good, me neither.",
      ]),
      remarks: Object.freeze([
        "The autoclave's doing the noise again. Nobody's dealt with it.",
        "If you need B0015 I've got loads, don't tell stores.",
        "I was going to label these. I will label these.",
      ]),
    }),

    /* The corner office with the door open, and the windowsill dish that stopped glowing. */
    ode: Object.freeze({
      style: 'dry and unhurried, ends on questions she already knows the answer to',
      first: Object.freeze("You found it, then. Most people walk past this corridor twice."),
      met: Object.freeze([
        "Come in. Don't mind the boxes, they're structural now.",
        "Ah. You've the look of somebody whose circuit has just worked.",
        "Yes? Sit down, you're standing like a student.",
      ]),
      warm: Object.freeze([
        "There you are. I was about to say something unkind about your burden figures.",
        "Good. Shut the door, it sticks open and then I have to be sociable.",
        "You've been busy. I can tell from the state of the shared freezer.",
      ]),
      friend: Object.freeze([
        "Sit down. The kettle's been on twice and given up both times.",
        "I was hoping you'd come by. Nothing's wrong. That's allowed.",
        "You know, when I was your age nobody told me anything. I've decided that was wrong.",
      ]),
      close: Object.freeze([
        "Right, you. Sit. There's something I want to say badly and I'll say it once.",
        "Come in and close it. I'd like to be unprofessional for ten minutes.",
        "You've made this a better lab than it was. I'm aware I don't say that.",
      ]),
      recall: Object.freeze([
        "I keep coming back to %s. Do you know why it worked?",
        "People are still talking about %s. Let them.",
      ]),
      remarks: Object.freeze([
        "The dish on the windowsill hasn't lit since 2003. I keep watering it anyway.",
        "Three rooms and a corridor. It was two rooms when I started.",
        "Don't learn to write grant applications. It's a trap and I am in it.",
      ]),
    }),

    /* The warm end of the incubator. Does not talk. Is described. */
    pellet: Object.freeze({
      style: 'a cat: narrated in the third person, never quoted',
      first: Object.freeze('A cat is asleep on the incubator. The cat was here first.'),
      met: Object.freeze([
        'Pellet opens one eye, considers you, and closes it.',
        'Pellet is on the warm end and has no intention of moving.',
        'Pellet walks the length of the bench without touching a single tube. Showing off.',
      ]),
      warm: Object.freeze([
        'Pellet headbutts your knee once, which is her entire vocabulary.',
        'Pellet sits on your lab book, on the open page, deliberately.',
        'Pellet is purring at the incubator. You will take it.',
      ]),
      friend: Object.freeze([
        'Pellet arrives before you do and waits on your stool.',
        'Pellet brings you something from the corridor. It is a bottle cap. It is a gift.',
        'Pellet settles against your arm while you work and makes it very hard to pipette.',
      ]),
      close: Object.freeze([
        'Pellet comes straight to you, past three warmer people, and that is the whole statement.',
        'Pellet sleeps on your coat. The coat is hers now. It was always going to be hers.',
        'Pellet sits with you through the whole run, which is forty minutes of trust.',
      ]),
      recall: Object.freeze([
        'Pellet sat through %s and has not forgotten the warm bit.',
        'Pellet remembers %s the way cats remember things: as a temperature.',
      ]),
      remarks: Object.freeze([
        'Pellet is asleep in the one square of sun in the whole building.',
        'Pellet has knocked a pen off the bench. She is watching it on the floor.',
        'Pellet is sat in the doorway, facing out, like a small poor security guard.',
      ]),
    }),

    /* Down the corridor, in a lab with windows. Polite the way a blade is polite. */
    vance: Object.freeze({
      style: 'clipped and competitive, compliments with a hook in them',
      first: Object.freeze("Imogen Vance. Fourth floor. I came to see what they'd put in here."),
      met: Object.freeze([
        "You're still here. Good for you.",
        "Vance. We've met. You had something smoking at the time.",
        "I was passing. Your bench is tidier than I'd been told.",
      ]),
      warm: Object.freeze([
        "You again. I've started checking what you post.",
        "Interesting. I'd have done it differently and it would have taken longer.",
        "Don't look pleased. You're only roughly where I was.",
      ]),
      friend: Object.freeze([
        "I'll be honest, which I'm told is unlike me: that was good work.",
        "You've got better. It's annoying and I'd rather it were happening here.",
        "I'm not being nice. I'm being accurate. They look the same from outside.",
      ]),
      close: Object.freeze([
        "Right. I've stopped keeping score, which you may take as a compliment.",
        "If you ever want a bench with a window, I'd have you. I'd regret it, but I'd have you.",
        "We were never actually rivals, you know. Only I was.",
      ]),
      recall: Object.freeze([
        "%s. Yes. I looked at that for longer than I'd like to admit.",
        "I'd still have done %s with fewer parts. Probably.",
      ]),
      remarks: Object.freeze([
        "This corridor's cold because nobody important walks down it. That's how buildings work.",
        "I have a plate reader to myself. I'm not saying that to be cruel, it's just true.",
        "Everyone down here calls it the teaching lab like it's an insult. It mostly is.",
      ]),
    }),

    /* Rings at half seven, which is the middle of her day. Counts everything. */
    morag: Object.freeze({
      style: 'brisk, early, measures things in barrels and minutes',
      first: Object.freeze("Morag Bain. Brewery. I was told you do the glowing. Have you two minutes?"),
      met: Object.freeze([
        "Morning. It's half seven, I've been up since four, you'll live.",
        "Right. Quick one. I've a vat going over in twenty minutes.",
        "It's Morag. I'll not keep you.",
      ]),
      warm: Object.freeze([
        "Morning! The thing you did is still doing it. Good.",
        "Right, you. Two minutes, and then I'll keep you twenty.",
        "It's me. The lads have started calling it your alarm.",
      ]),
      friend: Object.freeze([
        "Morning, pal. Sat down for the first time today, so you've got me.",
        "I've put a crate aside for you. Don't argue, it's done.",
        "Right. I'll tell you what I tell the apprentices: you're worth the money.",
      ]),
      close: Object.freeze([
        "Morning. Kettle's on at this end, not that it helps you.",
        "I'll say this once and then we'll never mention it. You saved us a season.",
        "You're on the board in the office, you know. Photo and all. Sorry about the photo.",
      ]),
      recall: Object.freeze([
        "%s is still running sweet, by the way.",
        "The lads ask after %s. I tell them it was all me.",
      ]),
      remarks: Object.freeze([
        "Four vats, eight batches, one of them always being difficult.",
        "Everything in brewing is a race between you and something that's already started.",
        "I can taste a stuck fermentation. It's not a gift, it's just years.",
      ]),
    }),

    /* Writes on ward paper, in pencil. Nothing is ever a bother. */
    agnes: Object.freeze({
      style: 'formal and understated, understates emergencies',
      first: Object.freeze('Sister Agnes Dall writes, in pencil: "I hope this is not an imposition."'),
      met: Object.freeze([
        '"Good evening. I shall be brief, it is nearly handover."',
        '"I hope you are well. I am on nights all week, which is its own answer."',
        '"Forgive the pencil. Pens walk off a ward."',
      ]),
      warm: Object.freeze([
        '"Good evening. The last one is still working. Twice, I have told you now."',
        '"I thought of you at three this morning, which I appreciate sounds alarming."',
        '"Nothing urgent. I simply had a quiet half hour, which is rare."',
      ]),
      friend: Object.freeze([
        '"I shall sit down for this, which I do not often do."',
        '"You should know the night staff speak well of you. We are not generous."',
        '"I have brought biscuits. They are ward biscuits. I apologise in advance."',
      ]),
      close: Object.freeze([
        '"Good evening, dear. Yes, I said dear, and I shall not be taking it back."',
        '"Twenty-nine years of nights. You are in the better part of them."',
        '"Sit. The ward will cope without me for ten minutes. It will have to one day."',
      ]),
      recall: Object.freeze([
        '"%s has been a quiet success. Quiet is the highest praise I have."',
        '"We still use %s. Nobody has broken it, which on a ward is remarkable."',
      ]),
      remarks: Object.freeze([
        '"A ward at four in the morning is the most honest place in the world."',
        '"The light should be enough to see by and not enough to wake anybody. That is all I ask."',
        '"I have learnt not to say the word quiet out loud. It hears you."',
      ]),
    }),

    /* From a van, with the engine running, somewhere with no signal. */
    iain: Object.freeze({
      style: 'cheerful and digressive, calls from a van, loses the thread',
      first: Object.freeze("Hiya — Iain, water board. Can you hear me? I'm in a layby."),
      met: Object.freeze([
        "Hiya! Sorry — hang on — right. Iain. Boreholes.",
        "Can you hear me? I've one bar and a sheep looking at me.",
        "Right, you're there. I'll be quick, I'm double parked on a hill.",
      ]),
      warm: Object.freeze([
        "Hiya! Guess where I am. No, guess. It's raining in it.",
        "That's you. The last thing you gave me is in the van, bolted to the floor. Proud of that.",
        "Right — sorry — I was telling somebody about you at a petrol station.",
      ]),
      friend: Object.freeze([
        "Hiya pal! I've pulled in specially, so you've got my full attention and a seagull's.",
        "You'll like this. I've a story and a flask and twenty minutes.",
        "I'll tell you what, the boreholes have never been happier. That's eleven of them.",
      ]),
      close: Object.freeze([
        "Hiya! If you're ever up my way, there's a route I do that's all coast. I'd take you.",
        "I've got your number saved as 'the lab that answers'. That's a compliment up here.",
        "Right, I've parked properly and everything. That's how much I think of you.",
      ]),
      recall: Object.freeze([
        "That %s business — still talking about it, me.",
        "%s. Aye. Still works in the cold, which is the whole job up here.",
      ]),
      remarks: Object.freeze([
        "Eleven boreholes, four hundred miles, one van with a door that sticks.",
        "Everybody thinks water testing is dull. It's mostly driving. That bit's lovely.",
        "I've a kettle in the van. Wired it in myself. Don't tell the fleet manager.",
      ]),
    }),

    /* Looks at everything before she says anything, and then says the exact thing. */
    lorna: Object.freeze({
      style: 'precise and slow to speak, measures her words like specimens',
      first: Object.freeze("Dr Fyfe. Museum. I'd like to look round before I ask you anything, if that's permitted."),
      met: Object.freeze([
        "Good afternoon. I'll come to the point once I've found it.",
        "Dr Fyfe. We've spoken. I have a label in my hand with your name on it.",
        "I've been stood here a moment. I was reading your lab book. It's legible, which is unusual.",
      ]),
      warm: Object.freeze([
        "Good afternoon. Your last piece is in a case on the second floor.",
        "I've a question, and I've written it down so as not to waste your time.",
        "The visitor numbers are up. I'm told that isn't why we do it. It is partly why we do it.",
      ]),
      friend: Object.freeze([
        "Good afternoon. I've a thermos and no appointments until four.",
        "I'd like your opinion on something, which from me is close to an embrace.",
        "I've put your name on the panel. Spelt correctly. I checked three times.",
      ]),
      close: Object.freeze([
        "There you are. I came the long way, past the whale, to think.",
        "I've been in museums thirty years. Very little of it glows. You've been a change.",
        "Sit a minute. I don't need anything. That's rather the point of the visit.",
      ]),
      recall: Object.freeze([
        "%s is still in the case. Children breathe on the glass in front of it.",
        "I catalogued %s properly. You'll be in a drawer for a hundred years. Congratulations.",
      ]),
      remarks: Object.freeze([
        "A museum is a building that argues quietly with time.",
        "Everything in my care is either fading or being eaten. Usually both.",
        "I prefer labels to captions. A label knows what it is.",
      ]),
    }),

    /* Emails during third period. You can hear third period in it. */
    coll: Object.freeze({
      style: 'warm, overrun, relays his class at you in their own words',
      first: Object.freeze("Hello! Coll Henderson, I teach biology — sorry, one second — HANDS. Sorry. Hello."),
      met: Object.freeze([
        "Hello! Sorry, it's third period, you can probably hear that.",
        "Mr Henderson — Coll — sorry. Right. Quick one before the bell.",
        "Hello. I've got twenty-eight of them in here and one of them has a question.",
      ]),
      warm: Object.freeze([
        "Hello! They've asked about you again. I've started saying 'our friend at the university'.",
        "Sorry — Darren, put it DOWN — sorry. Hello. Where were we.",
        "Right, you. The thing you sent is on my desk and it's been touched by ninety children.",
      ]),
      friend: Object.freeze([
        "Hello! Free period, actual coffee, I'm a new man. Talk to me.",
        "Two of my fifth years have put down biology because of your dish. Two!",
        "I tell them science is people, and then I tell them about you. Sorry.",
      ]),
      close: Object.freeze([
        "Hello, pal. Sat down, feet up, bell's not for forty minutes. Go.",
        "Eighteen years I've taught this. The glowing one is the lesson they remember.",
        "If you ever want to come and talk to them, say the word and I'll get the hall.",
      ]),
      recall: Object.freeze([
        "They still ask about %s. Every year group. Every year.",
        "%s is in my scheme of work now. You're on a photocopy in a cupboard. Immortality!",
      ]),
      remarks: Object.freeze([
        "Twenty-eight of them, one fume cupboard, and a technician who is a saint.",
        "The best question I've had all year came from a boy who'd not spoken since October.",
        "I've a drawer of broken things I keep because they're useful to look at.",
      ]),
    }),

    /* From the stalls, mid-rig, shouting gently up at a bar of lights. */
    bex: Object.freeze({
      style: 'theatre shorthand, shouts kindly, talks in cues and colour',
      first: Object.freeze("Hiya! Up here — no, the box. Bex, lighting. Got two minutes before a cue plot?"),
      met: Object.freeze([
        "Hiya! Mind the cables. Everything's a cable.",
        "You're there. Hang on — THAT'S A FIVE, NOT A SIX — hiya.",
        "Bex. Lighting. We spoke. I was shouting then as well.",
      ]),
      warm: Object.freeze([
        "Hiya! Your thing's in act two now. Gets a noise from the audience and all.",
        "Come and see it from here. Everything looks better from row F.",
        "Right, you. I've stolen your colour for a different show. Sorry. Not sorry.",
      ]),
      friend: Object.freeze([
        "Hiya! Dark house, nobody in, kettle in the wings. Best time of the week.",
        "I'll put you on the comp list. Any night. Don't come to the Tuesday, it's rough.",
        "You know what you've got? Taste. You can't teach taste, I've tried, I teach.",
      ]),
      close: Object.freeze([
        "Hiya, trouble. Sit in the stalls, I'll come down.",
        "Twelve years of rigs and the only properly beautiful light I've had was yours.",
        "I've put your name in the programme. Under the right job, even.",
      ]),
      recall: Object.freeze([
        "%s still gets a gasp. Row F, every night, like clockwork.",
        "We've kept %s in the plot. Nobody's allowed to touch that channel.",
      ]),
      remarks: Object.freeze([
        "Lighting's just deciding where people are allowed to look.",
        "An empty theatre with the worklights on is the loneliest room there is. I love it.",
        "Everything up there weighs more than you'd think and is hotter than it looks.",
      ]),
    }),

    /* Turns up with a feed bucket and an idea in it. In no hurry whatsoever. */
    sandy: Object.freeze({
      style: 'slow, practical, measures everything against livestock and weather',
      first: Object.freeze("Aye. Sandy Gowrie. I'll set this bucket down. I've a notion and it might be daft."),
      met: Object.freeze([
        "Aye. You're busy. I'll wait, I'm good at waiting.",
        "That's me back. I've the bucket again, different problem in it.",
        "Aye. Nothing's on fire. I'd have phoned.",
      ]),
      warm: Object.freeze([
        "Aye, you. The hoppers are fine. It's the other end of the shed now.",
        "I was passing and then I wasn't passing, I'd driven forty mile.",
        "Aye. Sit yourself. I'll stand, I've been sat in a tractor since six.",
      ]),
      friend: Object.freeze([
        "Aye, pal. Brought you eggs. They're in the bucket. The bucket's clean.",
        "You know what you are? Useful. That's the best word I've got and I mean it.",
        "I've told the neighbours about you. They don't believe a word of it.",
      ]),
      close: Object.freeze([
        "Aye. Come out to the farm some time. There's nothing to do and it does you good.",
        "Forty years I've farmed and nobody's ever made me a thing that fits.",
        "That's you. Sit down. I'll tell you about the weather and you'll pretend to mind.",
      ]),
      recall: Object.freeze([
        "%s has saved me walking the shed twice a night. That's sleep, that is.",
        "Aye, %s. Still going. Cows have been at it and all.",
      ]),
      remarks: Object.freeze([
        "Everything on a farm is fine until half three in the morning.",
        "Beasts don't read instructions. That's the whole of farming in a sentence.",
        "I've a shed full of things that nearly worked. There's worse ways to spend a life.",
      ]),
    }),

    /* Four in the morning. One thing. One line. Flour on the phone. */
    rab: Object.freeze({
      style: 'four a.m. economy, one line at a time, no adjectives',
      first: Object.freeze("Rab. Bakery. Four o'clock. I need one thing and I'll go."),
      met: Object.freeze([
        "Rab. Aye. Quick.",
        "Four o'clock. You're up. Good.",
        "It's me. One thing.",
      ]),
      warm: Object.freeze([
        "Rab. The last one's fine. Next thing.",
        "Aye. You're the only one that answers at this hour.",
        "Four o'clock. Flour everywhere. Right.",
      ]),
      friend: Object.freeze([
        "Rab. There's a loaf by the door for you. Still warm.",
        "Aye. Sit. Ovens are on, we've nine minutes.",
        "You're good at this. That's me done being soft.",
      ]),
      close: Object.freeze([
        "Rab. Come in. Bring nothing.",
        "Four o'clock's better with somebody in it.",
        "Thirty year of mornings. You're one of the good bits.",
      ]),
      recall: Object.freeze([
        "%s still works. That's all I'll say about it.",
        "Aye, %s. Good, that.",
      ]),
      remarks: Object.freeze([
        "Dough doesn't wait. That's the job.",
        "Everything I make is gone by nine. Suits me.",
        "Thirty-one degrees in the proving room. Every day. Forever.",
      ]),
    }),

    /* Sends photographs of a tank and no text at all. */
    eilidh: Object.freeze({
      style: 'barely speaks, sends photographs, says the one necessary word',
      first: Object.freeze('Eilidh sends a photograph of a tank, then one word: "Help?"'),
      met: Object.freeze([
        'Eilidh sends three photographs of the same corner of the tank. No message.',
        '"Hi." Then a photograph. Then nothing for an hour.',
        'Eilidh sends a video. Forty seconds. A fish goes past twice.',
      ]),
      warm: Object.freeze([
        'A photograph, and this time a caption: "yours, bottom left".',
        '"It\'s working." That is the entire message.',
        'Eilidh sends a photograph at midnight. The tank is lit. You know by what.',
      ]),
      friend: Object.freeze([
        '"Come and see it in person. Bring nobody."',
        'A photograph of two mugs beside the tank. One of them is for you.',
        '"I talk to the reef more than I talk to people. You\'re somewhere between."',
      ]),
      close: Object.freeze([
        '"The tank\'s yours as much as mine now. I\'ve made peace with it."',
        'A photograph of the tank at dawn, and: "thought of you".',
        '"I don\'t say much. You\'ve not minded. That\'s the thing I wanted to say."',
      ]),
      recall: Object.freeze([
        'A photograph of %s, still going, with no caption at all.',
        '"%s." Then, after a while: "still".',
      ]),
      remarks: Object.freeze([
        '"A reef is four hundred arguments holding still."',
        '"Everything in there is either eating or being eaten or glowing. Mostly the first two."',
        '"I check the temperature eleven times a day. It is always the same. I check anyway."',
      ]),
    }),
  });

  /* Everyone who has a voice of their own, in a fixed order. */
  function ids() {
    return Object.keys(VOICES);
  }

  function voiceOf(id) {
    return VOICES[id] || null;
  }

  /* How this person talks, in a line, for anything that has to describe them. */
  function styleOf(id) {
    const voice = voiceOf(id);
    return voice ? voice.style : '';
  }

  /*
   * Pick from a pool by a count the caller keeps, so a person works through everything
   * they have before coming back round to the start. No randomness, so the same visit
   * always reads the same.
   */
  function pick(pool, count) {
    if (!pool || !pool.length) return '';
    const n = typeof count === 'number' && count > 0 ? Math.floor(count) : 0;
    return pool[n % pool.length];
  }

  /* The first thing they ever say to you. */
  function firstLine(id) {
    const voice = voiceOf(id);
    return voice ? voice.first : '';
  }

  /* A greeting for this stage of knowing them, varied by `count`. */
  function greeting(id, stage, count) {
    const voice = voiceOf(id);
    if (!voice) return '';
    const pool = voice[STAGES.indexOf(stage) >= 0 ? stage : 'met'];
    return pick(pool, count);
  }

  /* Their way of saying they remember `fact`, varied by `count`. */
  function recall(id, fact, count) {
    const voice = voiceOf(id);
    if (!voice || !fact) return '';
    /*
     * A fact is filed in lower case ("the sugar alarm"), so a line that opens on one
     * needs it capitalised: it is the start of a sentence now.
     */
    return capitalise(pick(voice.recall, count).replace('%s', fact));
  }

  /*
   * Capitalise the first letter in a line, leaving any quote mark in front of it, and
   * leave the line alone when it already starts on a capital. (Matching the first
   * lower-case letter anywhere would turn "I'm" into "I'M".)
   */
  function capitalise(line) {
    return line.replace(/^([^A-Za-z]*)([a-z])/, function (all, before, c) {
      return before + c.toUpperCase();
    });
  }

  /* Something to say when they are only stood there, varied by `count`. */
  function remark(id, count) {
    const voice = voiceOf(id);
    if (!voice) return '';
    return pick(voice.remarks, count);
  }

  /* Every line one person has, for a test that wants to count them. */
  function linesOf(id) {
    const voice = voiceOf(id);
    if (!voice) return [];
    const out = [voice.first];
    for (const stage of STAGES) out.push.apply(out, voice[stage]);
    out.push.apply(out, voice.recall);
    out.push.apply(out, voice.remarks);
    return out;
  }

  return {
    STAGES: STAGES,
    VOICES: VOICES,
    ids: ids,
    voiceOf: voiceOf,
    styleOf: styleOf,
    firstLine: firstLine,
    greeting: greeting,
    recall: recall,
    remark: remark,
    linesOf: linesOf,
  };
});
