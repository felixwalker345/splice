/*
 * Splice: the rooms of the lab, and the promotion scenes that hand them over.
 *
 * A rank used to pay out a hat and a lamp. That is a title with a sticker on it. What
 * a promotion should buy is space: an undergraduate works at a borrowed bench in the
 * corner, and a professor has a cold room, a teaching bench, a wall of cultures and a
 * door with their name on it. So every rank above the first opens a room, the room is
 * drawn on the wall whether it is yours yet or not, and each one holds something you
 * can use rather than only look at.
 *
 * Which rank opens which room lives in js/ranks.js, as a `room` unlock, so the rank
 * ladder stays the single list of what a promotion gives. This file holds what is
 * inside each room, what it is worth, and what Professor Ode says when she hands over
 * the key.
 *
 * Plain data and pure functions. No DOM, no storage, and the only dependency is
 * js/ranks.js.
 */
(function (factory) {
  'use strict';
  const api = factory(
    typeof require === 'function' ? require('./ranks.js') : globalThis.Splice.ranks
  );
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.rooms = api;
  }
})(function (ranks) {
  'use strict';

  /*
   * What each room holds. `perk` is read by whoever owns the thing it changes:
   *
   *   keepSlots       extra constructs the shelf will hold
   *   cassetteSlots   extra cassettes the drawer will hold
   *   lectern         every briefing you have been given, re-readable on the wall
   *   culture         a living dish of your last creature, growing in the room
   *   archive         the ranks you have held and the scenes that handed them over
   *
   * `holds` is what you see when you walk in, and `art` names the drawing js/lab.js
   * paints for the room.
   */
  const DETAIL = Object.freeze({
    'own-bench': Object.freeze({
      art: 'room-bench',
      perk: Object.freeze({ keepSlots: 10 }),
      holds: Object.freeze([
        'A bench at the window, with the light on your side of it for once.',
        'A shelf of your own above it: room for ten more constructs than the corner had.',
      ]),
    }),
    'cold-room': Object.freeze({
      art: 'room-cold',
      perk: Object.freeze({ cassetteSlots: 16 }),
      holds: Object.freeze([
        'A walk-in at four degrees, humming, with a coat on the hook outside it.',
        'Boxes on the racks for sixteen more cassettes than the drawer could take.',
      ]),
    }),
    'teaching-room': Object.freeze({
      art: 'room-teach',
      perk: Object.freeze({ lectern: true }),
      holds: Object.freeze([
        'Six stools, a long bench, and somebody else making your old mistakes.',
        'A lectern that keeps every briefing you have ever been given, to read again.',
      ]),
    }),
    'culture-room': Object.freeze({
      art: 'room-culture',
      perk: Object.freeze({ culture: true }),
      holds: Object.freeze([
        'Tanks along the whole wall, lit from behind, turning slowly.',
        'Your last creature growing in one of them, at its own pace, in the dark.',
      ]),
    }),
    'corner-office': Object.freeze({
      art: 'room-office',
      perk: Object.freeze({ archive: true }),
      holds: Object.freeze([
        'A desk, a window on two sides, and your name on the door in cut vinyl.',
        'The whole climb on the wall behind it: every rank, and every promotion.',
      ]),
    }),
  });

  /*
   * The promotion scenes. Three or four beats, the professor talking, and then the
   * door. She is the same Professor Ode who runs the lab and tops the glow-off ladder,
   * and she is never sentimental for longer than one line.
   */
  const WHO = 'Professor Ode';

  const SCENES = Object.freeze({
    postgrad: Object.freeze([
      'Professor Ode finds you at the borrowed bench, reading your own notes back.',
      '"That circuit on Tuesday. Was that yours, or was that luck wearing your coat?"',
      '"Both, then. Luck gets bored of people who keep turning up."',
      'She puts a key on the bench, face down, and taps it twice.',
    ]),
    postdoc: Object.freeze([
      'She is waiting by the cold room with two cups of something undrinkable.',
      '"You have started keeping things. Labelled. In order. I noticed."',
      '"A bench is where you work. A cold room is where you admit you intend to carry on."',
      'The door seals behind her with a sound like a held breath.',
    ]),
    lecturer: Object.freeze([
      'The corridor has a timetable on it now, and your name is in two of the boxes.',
      '"They will ask you things you answered for yourself eight levels ago."',
      '"Answer them slowly. You will find out what you actually know."',
      'She hands you a marker with the lid already lost.',
    ]),
    reader: Object.freeze([
      'Somebody in another building has built your toggle switch and said so in print.',
      '"You are being read. It is a strange feeling and it does not improve."',
      '"Grow things where people can see them. Let the wall do the arguing."',
      'The tanks come on one at a time down the length of the room.',
    ]),
    professor: Object.freeze([
      'The vinyl letters are already on the door, which means the decision was not today.',
      '"I borrowed that corner bench to someone, years ago, and they never gave it back."',
      '"Neither did you. Good. Keep the key."',
      'She leaves, and the lab is quiet, and it is yours.',
    ]),
    'head-of-department': Object.freeze([
      'Professor Ode leans on the corner office door with a folder of budgets under her arm.',
      '"I have run this corridor for twenty years. I would like to grow tomatoes."',
      '"The forms are dreadful. You will be good at them, which is worse."',
      'She leaves the folder, and a hard hat on top of it.',
    ]),
    dean: Object.freeze([
      'The open-day banners are still up when Professor Ode finds you in the hall.',
      '"The faculty voted. I told them you would say no, so naturally they insisted."',
      '"Keep a bench. Deans who stop building forget what the building is for."',
      'She sets a velvet tam on the nearest lab coat and does not explain.',
    ]),
  });

  /* Every room, in the order the ranks hand them over. */
  const ROOMS = Object.freeze((ranks.RANKS || []).reduce(function (out, rank) {
    for (const item of rank.unlocks || []) {
      if (item.kind !== 'room') continue;
      const detail = DETAIL[item.id] || {};
      out.push(Object.freeze({
        id: item.id,
        name: item.name,
        blurb: item.desc,
        rank: rank.id,
        rankName: rank.name,
        at: rank.at,
        art: detail.art || null,
        holds: detail.holds || Object.freeze([]),
        perk: detail.perk || Object.freeze({}),
        beats: SCENES[rank.id] || Object.freeze([]),
      }));
    }
    return out;
  }, []));

  const BY_ID = Object.freeze(ROOMS.reduce(function (out, room) {
    out[room.id] = room;
    return out;
  }, Object.create(null)));

  function clampXp(xp) {
    const v = Number(xp);
    return isFinite(v) && v > 0 ? v : 0;
  }

  function roomById(id) {
    return BY_ID[id] || null;
  }

  /* The room a rank opens, if it opens one. */
  function roomOfRank(rankId) {
    return ROOMS.find(function (room) { return room.rank === rankId; }) || null;
  }

  /* Every room, each marked open or not, for the corridor doors. */
  function roomsFor(xp) {
    const have = clampXp(xp);
    return ROOMS.map(function (room) {
      return { room: room, open: have >= room.at };
    });
  }

  function openRooms(xp) {
    return roomsFor(xp).filter(function (r) { return r.open; }).map(function (r) { return r.room; });
  }

  /*
   * Everything the rooms you hold are worth, in one object. Later rooms add to earlier
   * ones rather than replacing them, so a number here only ever grows.
   */
  function perksFor(xp) {
    const merged = { keepSlots: 0, cassetteSlots: 0, lectern: false, culture: false, archive: false };
    for (const room of openRooms(xp)) {
      const perk = room.perk || {};
      for (const key of Object.keys(perk)) {
        if (typeof perk[key] === 'number') merged[key] = (merged[key] || 0) + perk[key];
        else merged[key] = merged[key] || perk[key];
      }
    }
    return merged;
  }

  /*
   * The scene for a promotion: who speaks, what they say, and the room it hands over.
   * Takes a rank id or a room id, so a caller with either can ask.
   */
  function sceneFor(id) {
    const room = roomById(id) || roomOfRank(id);
    if (!room) {
      /* The ranks past Professor open no room, but Ode still hands them over. */
      const rank = ranks.rankById(id);
      if (!rank || !SCENES[id]) return null;
      return { who: WHO, rank: rank.id, rankName: rank.name, room: null, beats: SCENES[id].slice() };
    }
    return {
      who: WHO,
      rank: room.rank,
      rankName: room.rankName,
      room: room,
      beats: room.beats.slice(),
    };
  }

  /*
   * The promotion a run has earned, if any: the rank crossed and its scene. Pure, so
   * the tests and the browser agree on when a scene plays.
   */
  function promotionFor(xpBefore, xpAfter, rankBefore) {
    /* A finale can promote with no XP crossed (the rank waited for it), so a caller that
     * knows the rank before the run passes its index. */
    const before = typeof rankBefore === 'number' ? { index: rankBefore } : ranks.rankFor(clampXp(xpBefore));
    const after = ranks.rankFor(clampXp(xpAfter));
    if (!before || !after || after.index <= before.index) return null;
    return sceneFor(after.id);
  }

  return {
    WHO: WHO,
    ROOMS: ROOMS,
    SCENES: SCENES,
    roomById: roomById,
    roomOfRank: roomOfRank,
    roomsFor: roomsFor,
    openRooms: openRooms,
    perksFor: perksFor,
    sceneFor: sceneFor,
    promotionFor: promotionFor,
  };
});
