/*
 * Splice: lab ranks, and the cosmetics they unlock. Plain data and pure functions,
 * no DOM, no dependencies.
 *
 * Experience used to buy four flat titles and nothing else. A rank now says where you
 * are in a lab: an undergraduate at a borrowed bench, then a postgraduate with a bench
 * of their own, and on to a professor whose name is on the door. Each promotion hands
 * over something you can see, because a title nobody can point at is not a reward.
 *
 * Three kinds of thing are unlocked, and they are deliberately different:
 *
 *   bench   dressing on your own bench, drawn by js/app.js and css/splice.css
 *   hat     something the creature wears, drawn by js/creature-view.js when it is
 *           loaded. Hats are data here and nothing more, so the creature code owns
 *           how one looks and this file never reaches into it.
 *   room    a room of the lab. What is in it, what it is worth and what the professor
 *           says when she hands over the key live in js/rooms.js, keyed by the id
 *           here, so this file stays the one list of what a promotion gives.
 *
 * Nothing here is ever taken away: a rank reached is a rank held, and the cosmetics
 * with it stay unlocked even if experience is later spent on nothing at all.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.ranks = api;
  }
})(function () {
  'use strict';

  /*
   * The ranks. `at` is the experience that earns the promotion.
   *
   * The thresholds are set against what the game can actually pay out: eighteen levels
   * and finales at three stars is 2,700, and the achievements are worth several hundred
   * more. Professor is meant to be the end of a long road rather than a participation
   * line, so it asks for more than every star, but it is reachable without perfect
   * play. A test keeps that true as levels are added.
   */
  const RANKS = Object.freeze([
    Object.freeze({
      id: 'undergrad',
      name: 'Undergrad',
      at: 0,
      blurb: 'A borrowed bench in the corner, and nobody watching too closely.',
      unlocks: Object.freeze([]),
    }),
    Object.freeze({
      id: 'postgrad',
      name: 'Postgrad',
      at: 450,
      blurb: 'The bench is yours now, and it has your name on it.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'room',
          id: 'own-bench',
          name: 'Your own bench',
          desc: 'A bench at the window with your name on it, and a shelf above it for ten more constructs.',
        }),
      ]),
    }),
    Object.freeze({
      id: 'postdoc',
      name: 'Postdoc',
      at: 1200,
      blurb: 'Other benches have started asking you questions.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'hat',
          id: 'goggles',
          name: 'Goggles',
          desc: 'Safety goggles, pushed up. Your creatures wear them too.',
        }),
        Object.freeze({
          kind: 'room',
          id: 'cold-room',
          name: 'The cold room',
          desc: 'A walk-in at four degrees, with racks for sixteen more cassettes than the drawer takes.',
        }),
      ]),
    }),
    Object.freeze({
      id: 'lecturer',
      name: 'Lecturer',
      at: 2500,
      blurb: 'You teach the thing you were being taught five levels ago.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'bench',
          id: 'lamp',
          name: 'A bench lamp',
          desc: 'A warm lamp over the construct, so the bench is lit rather than loomed over.',
        }),
        Object.freeze({
          kind: 'room',
          id: 'teaching-room',
          name: 'The teaching room',
          desc: 'A long bench, six stools, and a lectern that keeps every briefing you have been given.',
        }),
      ]),
    }),
    Object.freeze({
      id: 'reader',
      name: 'Reader',
      at: 3900,
      blurb: 'Your circuits turn up in other people’s write-ups.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'hat',
          id: 'mortarboard',
          name: 'A mortarboard',
          desc: 'Worn at an angle, as they always are.',
        }),
        Object.freeze({
          kind: 'room',
          id: 'culture-room',
          name: 'The culture room',
          desc: 'Lit tanks down the whole wall, with your last creature growing in one of them.',
        }),
      ]),
    }),
    Object.freeze({
      id: 'professor',
      name: 'Professor',
      at: 5500,
      blurb: 'The lab is named after what you did at that borrowed bench.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'bench',
          id: 'plaque',
          name: 'A brass plaque',
          desc: 'Screwed to the bench. It outlasts everything else in the room.',
        }),
        Object.freeze({
          kind: 'hat',
          id: 'laurel',
          name: 'A laurel',
          desc: 'Faintly ridiculous on a cell, which is the point.',
        }),
        Object.freeze({
          kind: 'room',
          id: 'corner-office',
          name: 'The corner office',
          desc: 'A desk, two windows, your name on the door, and the whole climb on the wall behind it.',
        }),
      ]),
    }),
    /*
     * Past Professor. The main campaign ends at Professor, but chapters six and seven
     * kept paying XP into a full bar, so two more ranks give the late game something
     * to climb. They open no room: the honour is the hat and the scene. Each is an
     * appointment as well as a sum: `after` names the finale that must be passed too,
     * so the rank lands with chapter six's and seven's finales for everybody, and a
     * player who banked the XP early still has those two to chase.
     */
    Object.freeze({
      id: 'head-of-department',
      name: 'Head of Department',
      at: 6400,
      after: 105,
      blurb: 'The whole corridor is yours to argue for, and so is its budget.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'hat',
          id: 'hard-hat',
          name: 'A hard hat',
          desc: 'From the site meeting about the new wing. Nobody asked for it back.',
        }),
      ]),
    }),
    Object.freeze({
      id: 'dean',
      name: 'Dean',
      at: 7200,
      after: 106,
      blurb: 'Every lab in the building, and a gown for the days that need one.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'hat',
          id: 'tam',
          name: 'A velvet tam',
          desc: 'Soft, round and gold-tasselled, the kind worn to hand out degrees.',
        }),
      ]),
    }),
    /*
     * The last of them, and the only one the building does not hand over: it arrives
     * by post, after the dye house's invoice has been paid and somebody outside has
     * noticed the work. `after` holds it to chapter eight's finale.
     */
    Object.freeze({
      id: 'vice-chancellor',
      name: 'Vice-Chancellor',
      at: 7900,
      after: 107,
      blurb: 'The whole university, and the chain to prove it, which is heavier than it looks.',
      unlocks: Object.freeze([
        Object.freeze({
          kind: 'hat',
          id: 'chain',
          name: 'A chain of office',
          desc: 'Gilt links and a seal, worn twice a year and polished rather more often.',
        }),
      ]),
    }),
  ]);
  /* Every cosmetic, by id, whichever rank hands it over. */
  const COSMETICS = Object.freeze(RANKS.reduce(function (out, rank) {
    for (const item of rank.unlocks) {
      out[item.id] = Object.freeze(Object.assign({ rank: rank.id, at: rank.at }, item));
    }
    return out;
  }, Object.create(null)));

  /*
   * Which levels are passed, for the ranks with an `after`. js/app.js hands its own
   * check over at start; with none set (the tests, a page without the game) the XP
   * alone decides, as it always did.
   */
  let passedHook = null;
  function setPassed(fn) { passedHook = typeof fn === 'function' ? fn : null; }
  function earned(rank, have) {
    if (have < rank.at) return false;
    if (!rank.after || !passedHook) return true;
    try { return !!passedHook(rank.after); } catch (e) { return false; }
  }

  function clampXp(xp) {
    const v = Number(xp);
    return isFinite(v) && v > 0 ? v : 0;
  }

  /*
   * The rank a given amount of experience has reached, and how far it is to the next.
   * The shape matches what the old four-title ladder returned, so the header bar needs
   * no special case: index, name, at, next, fraction, toNext. `waiting` is the finale
   * the next rank is held for, once its XP is banked; null otherwise.
   */
  function rankFor(xp) {
    const have = clampXp(xp);
    let index = 0;
    for (let i = 1; i < RANKS.length && earned(RANKS[i], have); i++) index = i;
    const current = RANKS[index];
    const next = RANKS[index + 1] || null;
    const span = next ? next.at - current.at : 0;
    const into = have - current.at;
    return {
      index: index,
      id: current.id,
      name: current.name,
      blurb: current.blurb,
      at: current.at,
      next: next,
      fraction: next ? Math.max(0, Math.min(1, into / span)) : 1,
      toNext: next ? Math.max(0, next.at - have) : 0,
      waiting: next && next.after && have >= next.at ? next.after : null,
    };
  }

  function rankById(id) {
    return RANKS.find(function (r) { return r.id === id; }) || null;
  }

  /* Every cosmetic unlocked at this much experience, in the order they are handed over. */
  function unlockedCosmetics(xp) {
    const out = [];
    const reached = rankFor(xp).index;
    for (let i = 0; i <= reached; i++) {
      for (const item of RANKS[i].unlocks) out.push(COSMETICS[item.id]);
    }
    return out;
  }

  /*
   * The one line that says what the next promotion needs: XP, or a finale once the XP
   * is banked. `titleOf(id)` names a level; the map, the header and the tower share it.
   */
  function nextLine(rank, titleOf) {
    if (!rank.next) return 'The top of the ladder.';
    if (rank.waiting) {
      const title = typeof titleOf === 'function' ? titleOf(rank.waiting) : null;
      return 'Pass ' + (title || 'the finale') + ' to become ' + rank.next.name + '.';
    }
    return rank.toNext + ' XP to ' + rank.next.name + '.';
  }

  function cosmeticsOfKind(xp, kind) {
    return unlockedCosmetics(xp).filter(function (item) { return item.kind === kind; });
  }

  function hasCosmetic(xp, id) {
    return unlockedCosmetics(xp).some(function (item) { return item.id === id; });
  }

  /*
   * The hat a creature wears at this much experience: the last one unlocked, or null.
   * js/creature-view.js reads this, so a hat needs no state of its own anywhere.
   */
  function hatFor(xp) {
    const hats = cosmeticsOfKind(xp, 'hat');
    return hats.length ? hats[hats.length - 1] : null;
  }

  /* What the next promotion hands over, for the line that says why it is worth it. */
  function nextUnlocks(xp) {
    const rank = rankFor(xp);
    return rank.next ? rank.next.unlocks.slice() : [];
  }

  return {
    RANKS: RANKS,
    COSMETICS: COSMETICS,
    rankFor: rankFor,
    rankById: rankById,
    unlockedCosmetics: unlockedCosmetics,
    cosmeticsOfKind: cosmeticsOfKind,
    hasCosmetic: hasCosmetic,
    hatFor: hatFor,
    nextUnlocks: nextUnlocks,
    nextLine: nextLine,
    setPassed: setPassed,
  };
});
