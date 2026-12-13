/*
 * Splice: secrets, easter eggs and the drawer nobody mentions. Plain data and pure
 * functions, no DOM, no storage.
 *
 * None of this is on a list of things to do. A secret is found by building something
 * the lessons never asked for, or by poking at the lab until it pokes back, and each
 * one hands over something: coins, a hat, or one of the three parts no shop sells.
 *
 * Three of the secrets pay a part. Hold all three and the bottom drawer of the old
 * cabinet comes open, which is where the chapter nobody tells you about lives.
 *
 * A rumour is the one line shown before a secret is found. It is meant to be enough
 * to try something and not enough to be a walkthrough, so none of them names a part.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.secrets = api;
  }
})(function () {
  'use strict';

  const STORAGE_KEY = 'splice.secrets.v1';

  /* The parts a secret can pay. Nothing else grants these. */
  const HIDDEN_PARTS = Object.freeze(['J23100', 'eforRed', 'DAS']);

  /* The hat a secret can pay. js/secrets-ui.js draws it. */
  const HIDDEN_HAT = 'paper-crown';

  /* How bright a reporter must be to count as lit, and how dim to count as dark. */
  const LIT = 100;
  const DARK = 20;

  const REPORTERS = Object.freeze(['GFP', 'RFP', 'YFP', 'CFP', 'BFP', 'sfGFP', 'mCherry']);

  /*
   * The colours those reporters show in, so a rainbow counts colours rather than
   * genes: two greens in one cell is one colour, not two.
   */
  const COLOUR_OF = Object.freeze({
    GFP: 'green', sfGFP: 'green', RFP: 'red', mCherry: 'red',
    YFP: 'yellow', CFP: 'cyan', BFP: 'blue',
  });

  function litColours(final) {
    const out = new Set();
    if (!final) return out;
    for (const name of REPORTERS) {
      if ((final[name] || 0) >= LIT) out.add(COLOUR_OF[name]);
    }
    return out;
  }

  function nothingLit(final) {
    if (!final) return false;
    return REPORTERS.every(function (name) { return (final[name] || 0) < DARK; });
  }

  /*
   * The secrets themselves. `find` is given a view of one run and says whether that
   * run found it; a secret with no `find` is a deed rather than a build, and
   * js/secrets-ui.js reports it by id through found().
   *
   * Every build secret is written so that it cannot be stumbled into by passing a
   * lesson: each asks for something no objective in the game asks for.
   */
  const SECRETS = Object.freeze([
    Object.freeze({
      id: 'rainbow',
      name: 'The whole rainbow',
      rumour: 'Somebody once had four colours lit in one cell. Nobody believed them.',
      told: 'Four colours at once, in one cell, and every one of them bright.',
      prize: Object.freeze({ kind: 'part', id: 'J23100' }),
      find: function (view) {
        return litColours(view.final).size >= 4;
      },
    }),
    Object.freeze({
      id: 'nolamp',
      name: 'Everything but shine',
      rumour: 'A colony on the far bench swims, stains and calls out. It has never once lit up.',
      told: 'A cell that swims, stains and calls out, with the lamp off the whole time.',
      prize: Object.freeze({ kind: 'part', id: 'eforRed' }),
      find: function (view) {
        const what = view.outcomes;
        if (!what) return false;
        const swims = (what.swim || 0) > 0.25 || (what.motor || 0) > 0.25;
        const stains = !!what.stain && what.stain.strength >= 0.5;
        const calls = (what.signals && what.signals.AHL ? what.signals.AHL : 0) > 0.2;
        return swims && stains && calls && nothingLit(view.final);
      },
    }),
    Object.freeze({
      id: 'brink',
      name: 'Still here',
      rumour: 'There is a note in the safety folder about a plate that should not have survived.',
      told: 'Twice the lethal dose of the poison in one cell, and the antidote holding all of it off.',
      prize: Object.freeze({ kind: 'part', id: 'DAS' }),
      find: function (view) {
        const what = view.outcomes;
        if (!what || !what.poison || what.alive === false || what.poison.dead) return false;
        const lethal = what.poison.lethal || 0;
        if (!lethal) return false;
        return (what.poison.level || 0) >= lethal * 2 && (what.poison.antidote || 0) > 0;
      },
    }),
    Object.freeze({
      id: 'echo',
      name: 'Talking to itself',
      rumour: 'What happens if a cell shouts and nobody else is in the room?',
      told: 'A cell that makes the crowd signal and listens for it in the same breath.',
      prize: Object.freeze({ kind: 'coins', amount: 30 }),
      find: function (view) {
        const ids = view.construct || [];
        return ids.indexOf('luxI') !== -1 && ids.indexOf('pLux') !== -1;
      },
    }),
    Object.freeze({
      id: 'ghost',
      name: 'A working nothing',
      rumour: 'The tidiest construct in the building does absolutely nothing, on purpose.',
      told: 'A construct with no mistakes in it that makes nothing whatsoever.',
      prize: Object.freeze({ kind: 'coins', amount: 30 }),
      find: function (view) {
        if (!view.final || !view.validation) return false;
        if (view.validation.errors && view.validation.errors.length) return false;
        if ((view.construct || []).length < 4) return false;
        if (!nothingLit(view.final)) return false;
        const what = view.outcomes;
        if (!what) return false;
        if (what.effects && what.effects.length) return false;
        return (view.burden || 0) < 0.05;
      },
    }),
    Object.freeze({
      id: 'tower',
      name: 'Flat out',
      rumour: 'Somebody asked the cell for more than it had, and it did it anyway.',
      told: 'A load of ten on one cell, and it was still standing at the end.',
      prize: Object.freeze({ kind: 'coins', amount: 40 }),
      find: function (view) {
        if (!view.outcomes || view.outcomes.alive === false) return false;
        return (view.burden || 0) >= 10;
      },
    }),
    Object.freeze({
      id: 'logo',
      name: 'The sign comes loose',
      rumour: 'The sign over the door has been hanging crooked for years. Nobody has touched it.',
      told: 'You straightened the sign. It fell off. There was a hat behind it.',
      prize: Object.freeze({ kind: 'hat', id: HIDDEN_HAT }),
    }),
    Object.freeze({
      id: 'ode',
      name: 'The name on the door',
      rumour: 'The professor says most people never bother to learn how her name is spelled.',
      told: 'You typed her name at the map. She has pretended not to notice.',
      prize: Object.freeze({ kind: 'coins', amount: 50 }),
    }),
  ]);

  const BY_ID = Object.freeze(SECRETS.reduce(function (acc, s) {
    acc[s.id] = s;
    return acc;
  }, Object.create(null)));

  function secretById(id) {
    return BY_ID[id] || null;
  }

  /* ------------------------------------------------------------ the record */

  function sanitise(record) {
    const held = record && typeof record === 'object' ? record : {};
    const out = { v: 1, found: Object.create(null), opened: false };
    const found = held.found && typeof held.found === 'object' ? held.found : {};
    for (const secret of SECRETS) {
      if (found[secret.id]) out.found[secret.id] = true;
    }
    out.opened = !!held.opened;
    return out;
  }

  function has(record, id) {
    return !!sanitise(record).found[id];
  }

  function foundCount(record) {
    return Object.keys(sanitise(record).found).length;
  }

  /*
   * Mark a secret found. Returns a new record and what it paid, or ok false when the
   * id is not a secret or was already found, so nothing is ever paid twice.
   */
  function record(held, id) {
    const now = sanitise(held);
    const secret = secretById(id);
    if (!secret) return { record: now, ok: false, reason: 'unknown' };
    if (now.found[id]) return { record: now, ok: false, reason: 'known' };
    const next = sanitise(now);
    next.found[id] = true;
    const opens = !next.opened && chapterOpen(next);
    if (opens) next.opened = true;
    return {
      record: next,
      ok: true,
      secret: secret,
      prize: secret.prize || null,
      opensChapter: opens,
    };
  }

  /*
   * The secrets a run has just found: everything whose rule the run meets and that
   * the record does not already hold. A run can find more than one at a time, which
   * is the right answer for a construct that is several odd things at once.
   */
  function checkRun(held, view) {
    const now = sanitise(held);
    const out = [];
    if (!view) return out;
    for (const secret of SECRETS) {
      if (!secret.find || now.found[secret.id]) continue;
      let hit = false;
      try {
        hit = !!secret.find(view);
      } catch (e) {
        hit = false;
      }
      if (hit) out.push(secret.id);
    }
    return out;
  }

  /* The secret parts found so far, for the bench. */
  function partsFound(held) {
    const now = sanitise(held);
    return SECRETS.filter(function (s) {
      return s.prize && s.prize.kind === 'part' && now.found[s.id];
    }).map(function (s) { return s.prize.id; });
  }

  function hatFound(held) {
    return has(held, 'logo') ? HIDDEN_HAT : null;
  }

  /*
   * The hidden chapter opens on holding all three secret parts, rather than on a
   * count, so the thing that opens it is the thing it is about.
   */
  function chapterOpen(held) {
    const got = partsFound(held);
    return HIDDEN_PARTS.every(function (id) { return got.indexOf(id) !== -1; });
  }

  /* What the drawer shows: every secret, found or not, in a fixed order. */
  function board(held) {
    const now = sanitise(held);
    return SECRETS.map(function (secret) {
      const got = !!now.found[secret.id];
      return {
        id: secret.id,
        found: got,
        name: got ? secret.name : null,
        line: got ? secret.told : secret.rumour,
        prize: got ? secret.prize || null : null,
      };
    });
  }

  function serialise(record) {
    return JSON.stringify(sanitise(record));
  }

  /*
   * The buttery's gossip: one rumour a day about a secret still to find, preferring one
   * you have not already read on a note (js/explore.js). Null once every secret is found.
   */
  function gossip(record, heard, day) {
    const now = sanitise(record);
    const told = new Set(heard || []);
    const left = SECRETS.filter(function (s) { return !now.found[s.id]; });
    if (!left.length) return null;
    const fresh = left.filter(function (s) { return !told.has(s.id); });
    const pool = fresh.length ? fresh : left;
    return pool[Math.abs(Math.floor(day || 0)) % pool.length];
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    SECRETS: SECRETS,
    gossip: gossip,
    HIDDEN_PARTS: HIDDEN_PARTS,
    HIDDEN_HAT: HIDDEN_HAT,
    LIT: LIT,
    DARK: DARK,
    secretById: secretById,
    sanitise: sanitise,
    has: has,
    foundCount: foundCount,
    record: record,
    checkRun: checkRun,
    partsFound: partsFound,
    hatFound: hatFound,
    chapterOpen: chapterOpen,
    board: board,
    serialise: serialise,
  };
});
