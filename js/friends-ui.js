/*
 * Splice: friendships, and the seam everything else files its news through.
 *
 * js/friends.js holds the rules; this keeps the record under its own key and hangs
 * `Splice.friendship` on the page so any other module can say what it just saw. There
 * is no list of friends: you see how well you know someone by talking to them.
 *
 *   Splice.friendship.note('morag', 4, 'the sugar alarm');   // worked together
 *   Splice.friendship.speak('priya');                        // what she says next
 *   Splice.friendship.characters();                          // the cast, with rooms
 *
 * The walkable lab uses characters() to place people and speak() for the line in the
 * speech box, then hear()/claim() to settle what was said. Nothing here draws anybody:
 * looks are hints, and the rooms own the pixels.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const friends = ns && ns.friends;
  const clients = ns && ns.clients;
  if (!app || !friends) return;

  const STORAGE_KEY = 'splice.friends.v1';

  let record = friends.sanitise(null);

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      record = friends.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = friends.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Storage can be full or switched off; play carries on. */
    }
  }

  function names() {
    const out = Object.create(null);
    for (const c of friends.characters()) out[c.id] = c.name;
    return out;
  }

  /* ----------------------------------------------------------- the seam */

  function note(id, points, fact) {
    if (!friends.storiesOf(id).length) return false;
    const before = friends.levelOf(record, id).id;
    record = friends.note(record, id, points, fact);
    save();
    const after = friends.levelOf(record, id).id;
    if (after !== before) {
      if (typeof app.note === 'function') app.note('friends-made', friends.friendCount(record));
      document.dispatchEvent(new CustomEvent('splice:friend', { detail: { id: id, level: after, before: before } }));
    }
    return after !== before;
  }

  function claim(id, gift) {
    record = friends.claim(record, id, gift);
    save();
    if (gift.kind === 'part' && typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
    document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
    return gift;
  }

  function speak(id) {
    const said = friends.speak(record, id);
    /* A greeting is spent once it has been read, so the next one is a different line. */
    if (said && said.kind === 'greeting') {
      record = friends.greeted(record, id);
      save();
    }
    /* Talking to somebody is a thing that happened; the noticeboard listens. */
    document.dispatchEvent(new CustomEvent('splice:spoke', {
      detail: { who: id, kind: said.kind, name: said.name },
    }));
    return said;
  }

  function hear(id) {
    record = friends.hear(record, id);
    save();
  }

  function init() {
    load();
    app.setExtraUnlocked(function () { return friends.partsGiven(record); });
    app.refreshUnlocked();

    ns.friendship = {
      note: note,
      speak: speak,
      remark: function (id) { return friends.remarkFor(record, id); },
      styleOf: friends.styleOf,
      hear: hear,
      claim: claim,
      characters: friends.characters,
      characterById: friends.characterById,
      levelOf: function (id) { return friends.levelOf(record, id); },
      factsOf: function (id) { return friends.factsOf(record, id); },
      keepsakes: function () { return friends.keepsakes(record); },
      roster: function () { return friends.roster(record, names()); },
    };

    document.addEventListener('splice:profile', load);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
