/*
 * Splice: exploring the campus. Plain data and pure functions, no DOM, no dependencies.
 *
 * Folded notes lie in out-of-the-way corners of the campus and the building: behind
 * the library, in the hedged garden behind the greenhouse that only one gap leads
 * into, under a corridor bench, and in the rank rooms you have not earned yet. Eight
 * of them each pass on the rumour of one of the eight secrets (js/secrets.js), so the
 * walk-around world is where you hear about them. The groundskeeper's shed in the
 * corner of the campus stays locked until you have read enough of them; inside is
 * the last note, and the reward for the lot.
 *
 * Store: splice.explore.v1 = { v: 1, found: { noteId: true }, shed: bool }.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.explore = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.explore.v1';
  const PAY = 8;              // coins for each note, the first time
  const SHED_NEEDS = 6;       // notes read before the shed opens
  const SHED_PAY = 60;        // coins in the shed's biscuit tin

  /*
   * The notes. `secret` names the secret whose rumour the note carries; the world
   * shows that rumour (secrets.secretById(id).rumour) under the note's own line.
   * x, y are tiles of `room`. The shed's note has no place on the ground.
   */
  const NOTES = Object.freeze([
    Object.freeze({ id: 'bench-slip', room: 'hall', x: 7, y: 7, secret: 'rainbow',
      title: 'A slip under the bench', text: 'Torn from a lab book, the corner of a page in green biro:' }),
    Object.freeze({ id: 'pond-card', room: null, x: 0, y: 0,   // back when the pond is rebuilt (docs/later.md)
      secret: 'nolamp',
      title: 'A card by the pond', text: 'Damp, and signed only with a drawing of a duck:' }),
    Object.freeze({ id: 'cold-label', room: 'cold-room', x: 13, y: 8, secret: 'brink',
      title: 'A label off a freezer box', text: 'Frosted over, but you can still read it:' }),
    Object.freeze({ id: 'garden-letter', room: null, x: 0, y: 0,   // back with the hidden garden
      secret: 'echo',
      title: 'A letter in the hidden garden', text: 'Somebody sat on this bench to write it, and never sent it:' }),
    Object.freeze({ id: 'library-scrap', room: null, x: 0, y: 0,   // back with the library
      secret: 'ghost',
      title: 'A scrap behind the library', text: 'Blown against the wall, folded twice:' }),
    Object.freeze({ id: 'office-memo', room: 'corner-office', x: 13, y: 9, secret: 'tower',
      title: 'A memo under the radiator', text: 'Typed, unsigned, and stamped NOT FOR THE BOARD:' }),
    Object.freeze({ id: 'roof-note', room: 'campus', x: 52, y: 2, secret: 'logo',
      title: 'A note behind the lab building', text: 'Weighted down with a stone, in capitals:' }),
    Object.freeze({ id: 'desk-doodle', room: 'teaching-room', x: 14, y: 9, secret: 'ode',
      title: 'A doodle in a desk', text: 'Mostly a drawing of a professor, with a caption:' }),
    Object.freeze({ id: 'armchair-list', room: 'main', x: 12, y: 10, secret: null,
      title: 'A list down the side of the armchair',
      text: 'Things nobody tells you: the kettle is older than the building. The pond has fish nobody put there. The groundskeeper keeps the shed key on a nail and the nail inside the shed.' }),
    Object.freeze({ id: 'shed-note', room: null, x: 0, y: 0, secret: null,
      title: "The groundskeeper's note",
      text: 'If you are reading this you found the others, which is more than the estates team ever did. The biscuits are yours. Leave the shed as you found it.' }),
  ]);
  const IDS = NOTES.map(function (n) { return n.id; });

  function empty() { return { v: 1, found: {}, shed: false }; }

  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    if (raw.found && typeof raw.found === 'object') {
      for (const id of IDS) if (raw.found[id] === true) out.found[id] = true;
    }
    out.shed = raw.shed === true;
    return out;
  }

  function noteById(id) { return NOTES.find(function (n) { return n.id === id; }) || null; }
  function count(record) { return Object.keys(sanitise(record).found).length; }
  function has(record, id) { return !!sanitise(record).found[id]; }

  /* The notes still lying in room `roomId`, unread. */
  function lyingIn(record, roomId) {
    const r = sanitise(record);
    return NOTES.filter(function (n) { return n.room === roomId && !r.found[n.id]; });
  }

  /* Pick up note `id`. Returns {record, isNew, coins, total}: coins only the first time. */
  function pickUp(record, id) {
    const r = sanitise(record);
    const note = noteById(id);
    if (!note) return { record: r, isNew: false, coins: 0, total: count(r) };
    const isNew = !r.found[id];
    r.found[id] = true;
    return { record: r, isNew: isNew, coins: isNew ? PAY : 0, total: count(r) };
  }

  /* Can the shed be opened? Notes on the ground only: the shed's own note is inside. */
  function shedOpen(record) {
    const r = sanitise(record);
    return IDS.filter(function (id) { return id !== 'shed-note' && r.found[id]; }).length >= SHED_NEEDS;
  }

  /* Open the shed: refuses while locked; pays once, and hands over the last note. */
  function openShed(record) {
    const r = sanitise(record);
    if (!shedOpen(r)) return { record: r, ok: false, coins: 0, isNew: false };
    const isNew = !r.shed;
    r.shed = true;
    r.found['shed-note'] = true;
    return { record: r, ok: true, coins: isNew ? SHED_PAY : 0, isNew: isNew };
  }

  return { KEY, PAY, SHED_NEEDS, SHED_PAY, NOTES, sanitise, noteById, count, has, lyingIn, pickUp, shedOpen, openShed };
});
