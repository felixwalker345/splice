/*
 * Splice: the editing layer. Plain data and pure functions, no DOM.
 *
 * Everything the bench can do to a construct lives here as a function from one list
 * of part ids to another: take a stretch out, put a stretch in, shift a stretch along,
 * step back and step forward again. app.js owns the pointers, the keys and the paint;
 * this file owns what the edit means, so each operation can be tested on its own.
 *
 * It also holds cassettes: a stretch of blocks saved under a name, to be dropped in
 * whole later. A cassette is nothing but its parts and its name, stored under its own
 * key away from the progress payload, exactly as the shelf is.
 *
 * Depends on js/parts.js and js/engine.js, and never touches window or document.
 */
(function (factory) {
  'use strict';
  const isNode = typeof module === 'object' && module.exports;
  const parts = isNode ? require('./parts.js') : globalThis.Splice.parts;
  const engine = isNode ? require('./engine.js') : globalThis.Splice.engine;
  const api = factory(parts, engine);
  if (isNode) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.editor = api;
  }
})(function (parts, engine) {
  'use strict';

  const { getPart } = parts;

  const STORAGE_KEY = 'splice.cassettes.v1';
  const CASSETTE_LIMIT = 24; /* the oldest fall off the end */
  /*
   * The cold room (a rank's room, see js/rooms.js) adds cassette slots, so the live
   * limit can be higher. Storage holds up to this ceiling whatever rank is loaded, and
   * only adding enforces what has been earned.
   */
  const CASSETTE_CEILING = 64;
  const NAME_LIMIT = 40;
  const PARTS_LIMIT = 24; /* a cassette longer than this is not a cassette */
  const HISTORY_LIMIT = 60;

  /* ============================================================= selection */

  /*
   * A selection is an anchor and a head, both indices into the construct, in the
   * order the player made them. A range is the same thing sorted and clamped, which
   * is what every operation wants. Null means nothing is selected.
   */
  function range(selection, length) {
    if (!selection || length <= 0) return null;
    const a = Number(selection.anchor);
    const b = Number(selection.head);
    if (!isFinite(a) || !isFinite(b)) return null;
    const from = Math.max(0, Math.min(length - 1, Math.min(a, b)));
    const to = Math.max(0, Math.min(length - 1, Math.max(a, b)));
    return { from: from, to: to };
  }

  function rangeSize(selection, length) {
    const r = range(selection, length);
    return r ? r.to - r.from + 1 : 0;
  }

  /* Pull the anchor and head back inside a construct that has since got shorter. */
  function clampSelection(selection, length) {
    const r = range(selection, length);
    if (!r) return null;
    const forwards = !selection || Number(selection.head) >= Number(selection.anchor);
    return forwards
      ? { anchor: r.from, head: r.to }
      : { anchor: r.to, head: r.from };
  }

  /* ============================================================ operations */

  function slice(ids, from, to) {
    return ids.slice(from, to + 1);
  }

  /* A new list with the stretch from..to taken out. */
  function removeRange(ids, from, to) {
    const next = ids.slice();
    next.splice(from, to - from + 1);
    return next;
  }

  /* A new list with chunk put in at index, clamped to the ends. */
  function insertMany(ids, index, chunk) {
    const at = Math.max(0, Math.min(ids.length, index === null || index === undefined ? ids.length : index));
    const next = ids.slice();
    next.splice.apply(next, [at, 0].concat(chunk.slice()));
    return next;
  }

  /*
   * Swap a part in for the block the player clicked, if both do the same job (two
   * starters, two Volumes). Returns the new list, or null when a swap does not fit,
   * so the caller falls back to adding the part at the marker.
   */
  function swapIn(ids, picked, id, typeOf) {
    if (picked === null || picked === undefined || picked < 0 || picked >= ids.length) return null;
    if (ids[picked] === id || typeOf(ids[picked]) !== typeOf(id)) return null;
    const next = ids.slice();
    next[picked] = id;
    return next;
  }

  /*
   * Copy the stretch and lay the copy down right after it, so a player who wants a
   * second transcription unit gets one without rebuilding it block by block. The new
   * range is reported back, because the copy is what should now be selected.
   */
  function duplicateRange(ids, from, to) {
    const chunk = slice(ids, from, to);
    return {
      ids: insertMany(ids, to + 1, chunk),
      from: to + 1,
      to: to + chunk.length,
    };
  }

  /*
   * Move the stretch to a gap. Gaps are numbered as the strip numbers them: gap g
   * sits in front of block g, so gap 0 is the start and gap ids.length is the end.
   * A gap inside the stretch itself means no move, since there is nowhere to go.
   */
  function moveRange(ids, from, to, gap) {
    const size = to - from + 1;
    const target = Math.max(0, Math.min(ids.length, gap));
    if (target >= from && target <= to + 1) return { ids: ids.slice(), from: from, to: to };
    const chunk = slice(ids, from, to);
    const without = removeRange(ids, from, to);
    const at = target > to ? target - size : target;
    return { ids: insertMany(without, at, chunk), from: at, to: at + size - 1 };
  }

  /* One step left or right, which is the keyboard's way of saying moveRange. */
  function nudgeRange(ids, from, to, delta) {
    const gap = delta < 0 ? from - 1 : to + 2;
    if (gap < 0 || gap > ids.length) return null;
    return moveRange(ids, from, to, gap);
  }

  /* The gap nearest a point along the strip, given where each block sits. */
  function nearestGap(centres, x) {
    let best = 0;
    let bestGap = 0;
    for (let i = 0; i <= centres.length; i++) {
      const edge = i === 0
        ? centres[0] - 40
        : i === centres.length
          ? centres[centres.length - 1] + 40
          : (centres[i - 1] + centres[i]) / 2;
      const d = Math.abs(x - edge);
      if (i === 0 || d < best) {
        best = d;
        bestGap = i;
      }
    }
    return bestGap;
  }

  /* =============================================================== history */

  /*
   * Two stacks and nothing else. An edit pushes the construct as it was onto the past
   * and throws the future away; stepping back moves one across to the future, and
   * stepping forward moves it back. The lists are copied in and out, so no caller can
   * reach into the history and change what it holds.
   */
  function createHistory(limit) {
    return { past: [], future: [], limit: limit || HISTORY_LIMIT };
  }

  function record(history, ids) {
    history.past.push(ids.slice());
    if (history.past.length > history.limit) history.past.shift();
    history.future.length = 0;
    return history;
  }

  function canUndo(history) {
    return history.past.length > 0;
  }

  function canRedo(history) {
    return history.future.length > 0;
  }

  /* Step back. Returns the construct to show, or null when there is nothing behind. */
  function undo(history, current) {
    if (!canUndo(history)) return null;
    history.future.push(current.slice());
    if (history.future.length > history.limit) history.future.shift();
    return history.past.pop();
  }

  /* Step forward again, undoing the undo. */
  function redo(history, current) {
    if (!canRedo(history)) return null;
    history.past.push(current.slice());
    if (history.past.length > history.limit) history.past.shift();
    return history.future.pop();
  }

  /* ============================================================= cassettes */

  let counter = 0;
  function nextId(now) {
    counter += 1;
    return 'cas-' + now + '-' + counter;
  }

  function cleanName(name) {
    if (typeof name !== 'string') return '';
    return name.replace(/\s+/g, ' ').trim().slice(0, NAME_LIMIT);
  }

  /*
   * A cassette entry. Only ids the parts library knows are kept, and a cassette with
   * no parts is not made at all, so a bad entry can never reach the palette.
   */
  function createCassette(fields) {
    const f = fields || {};
    const now = typeof f.at === 'number' ? f.at : Date.now();
    const kept = (Array.isArray(f.parts) ? f.parts : [])
      .filter(function (id) { return !!getPart(id); })
      .slice(0, PARTS_LIMIT);
    if (!kept.length) return null;
    return {
      id: typeof f.id === 'string' && f.id ? f.id : nextId(now),
      name: cleanName(f.name) || suggestName(kept),
      parts: kept,
      at: now,
    };
  }

  function cassetteLimitOr(limit) {
    const v = Math.floor(Number(limit));
    return isFinite(v) && v > CASSETTE_LIMIT ? Math.min(v, CASSETTE_CEILING) : CASSETTE_LIMIT;
  }

  function addCassette(list, entry, limit) {
    const rest = (list || []).filter(function (e) { return e.id !== entry.id; });
    return [entry].concat(rest).slice(0, cassetteLimitOr(limit));
  }

  function removeCassette(list, id) {
    return (list || []).filter(function (e) { return e.id !== id; });
  }

  /* Read a stored list back, dropping anything that no longer makes sense. */
  function readCassettes(raw) {
    let parsed = null;
    try {
      parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (err) {
      return [];
    }
    const list = parsed && Array.isArray(parsed.cassettes) ? parsed.cassettes : [];
    const out = [];
    for (const entry of list) {
      const made = createCassette(entry);
      if (made) out.push(made);
    }
    return out.slice(0, CASSETTE_CEILING);
  }

  function writeCassettes(list) {
    return JSON.stringify({ version: 1, cassettes: list || [] });
  }

  /*
   * A name for a stretch nobody has named: the promoter and the proteins it makes,
   * which is how a player would describe it out loud.
   */
  function suggestName(ids, naming) {
    const want = naming === 'lab' ? 'lab' : 'plain';
    const blocks = ids.map(getPart).filter(Boolean);
    const promoter = blocks.find(function (p) { return p.type === 'promoter'; });
    const proteins = [];
    for (const p of blocks) {
      if (p.type === 'cds' && proteins.indexOf(p[want]) === -1) proteins.push(p[want]);
    }
    if (promoter && proteins.length) return (promoter[want] + ' → ' + proteins.join(' + ')).slice(0, NAME_LIMIT);
    if (proteins.length) return proteins.join(' + ').slice(0, NAME_LIMIT);
    if (promoter) return String(promoter[want]).slice(0, NAME_LIMIT);
    return ids.length === 1 ? String((blocks[0] || {})[want] || 'Cassette') : ids.length + ' blocks';
  }

  /* A cassette can be dropped in only when the bench holds every part in it. */
  function missingFrom(entry, unlocked) {
    const has = unlocked && typeof unlocked.has === 'function'
      ? function (id) { return unlocked.has(id); }
      : function (id) { return (unlocked || []).indexOf(id) !== -1; };
    const out = [];
    for (const id of entry.parts) {
      if (!has(id) && out.indexOf(id) === -1) out.push(id);
    }
    return out;
  }

  /* =============================================================== inspect */

  function nameOf(part, naming) {
    return naming === 'lab' ? part.lab : part.plain;
  }

  /*
   * What the model makes of one block: the stretch it belongs to, the job it does in
   * that stretch, and anything the checker has to say about it. All of it comes from
   * engine.parse and engine.validate, so the panel can never drift from the maths.
   */
  function inspect(ids, index, options) {
    const opts = options || {};
    const naming = opts.naming === 'lab' ? 'lab' : 'plain';
    const part = ids[index] ? getPart(ids[index]) : null;
    if (!part) return null;

    const tree = engine.parse(ids);
    const validation = engine.validate(ids, { naming: naming });
    const lines = [];
    let unitNumber = null;

    const owning = tree.units.find(function (unit) {
      return blocksOf(unit).indexOf(index) !== -1;
    });
    if (owning) unitNumber = owning.index + 1;

    if (!owning) {
      lines.push('In no stretch. Nothing before a promoter is read.');
    } else if (part.type === 'promoter') {
      lines.push('Starts stretch ' + unitNumber + '.');
      lines.push(describePromoter(part, naming));
    } else {
      lines.push('In stretch ' + unitNumber + ', started by ' + nameOf(owning.promoter, naming) + '.');
    }

    if (part.type === 'rbs') {
      lines.push('Sets how fast the gene after it is read: ' + part.strength.toFixed(2) + ' against the standard.');
    }

    if (part.type === 'cds') {
      const gene = owning && owning.genes.find(function (g) { return g.cdsIndex === index; });
      if (gene) {
        lines.push('Makes ' + gene.protein + '.');
        const drivers = (gene.sources || []).map(function (source) {
          const driver = tree.units[source.unit];
          const share = source.fraction >= 0.995
            ? 'in full'
            : Math.round(source.fraction * 100) + '% of the way';
          return nameOf(driver.promoter, naming) + ' ' + share;
        });
        if (drivers.length > 1) lines.push('Driven by ' + drivers.join(', and ') + '.');
        if (gene.tag) {
          lines.push('Tagged: half gone every ' + gene.tag.halfLife + ' minutes.');
        } else {
          lines.push('Untagged, so it only thins out as the cell grows.');
        }
        const job = describeEffect(part.effect);
        if (job) lines.push(job);
      }
    }

    if (part.type === 'terminator') {
      const past = Math.round(part.readthrough * 100);
      lines.push(past > 0
        ? 'Holds the reading back, though ' + past + '% gets past.'
        : 'Holds the reading back completely.');
    }

    if (part.type === 'guide') {
      const names = [].concat(part.target || []);
      lines.push(names.length === 1
        ? 'Sends the blunt scissors to ' + names[0] + ' and parks them there.'
        : 'Sends the blunt scissors to all ' + names.length + ' of the always-on starters.');
      lines.push('Needs no Volume block: it is RNA, and is never translated.');
    }

    if (part.type === 'cds' && part.half) {
      lines.push('Half of ' + part.half.of + '. On its own it does nothing at all.');
      lines.push('Make the other half too, and the two fold together into the whole.');
    }

    if (part.type === 'srna') {
      const names = [].concat(part.target || []);
      lines.push(part.opens
        ? 'Opens ' + names.join(', ') + ', which makes nothing until this is about.'
        : 'Covers ' + names.join(', ') + ', so no ribosome can land on those messages.');
      lines.push('Needs no Volume block: it is RNA, and is never translated.');
    }

    if (part.type === 'tune') {
      lines.push('Turns the starter in front of it down to ' +
        Math.round(part.factor * 100) + '% and leaves every other starter alone.');
      lines.push('Goes straight after a starter, before the Volume block.');
    }

    if (part.type === 'site') {
      lines.push('A place the cutter can take hold. Needs a second site of the same family to pair with.');
      lines.push('Everything between the pair goes when the cutter runs, and it does not come back.');
    }

    if (part.type === 'tag') {
      lines.push('Shortens the life of the protein in front of it to ' + part.halfLife + ' minutes.');
    }

    const notes = [];
    for (const item of validation.errors) {
      if ((item.indices || []).indexOf(index) !== -1) notes.push({ kind: 'error', text: item.message });
    }
    for (const item of validation.warnings) {
      if ((item.indices || []).indexOf(index) !== -1) notes.push({ kind: 'warning', text: item.message });
    }

    return {
      index: index,
      part: part,
      title: nameOf(part, naming),
      other: naming === 'lab' ? part.plain : part.lab,
      unit: unitNumber,
      lines: lines,
      notes: notes,
    };
  }

  /* What a gene does with its protein, beyond being something to measure. */
  function describeEffect(effect) {
    if (!effect) return '';
    if (effect.kind === 'motility') return 'Drives the cell\u2019s motor, so it swims rather than drifts.';
    if (effect.kind === 'tumble') {
      return effect.direction === 'less'
        ? 'Keeps the cell running in a straight line instead of stopping to re-aim.'
        : 'Makes the cell stop and tumble into a new heading, over and over.';
    }
    if (effect.kind === 'pigment') return 'Stains the colony ' + effect.colour + ', with no lamp needed.';
    if (effect.kind === 'scent') return 'Leaves the flask smelling of ' + effect.scent + ', with no lamp needed.';
    if (effect.kind === 'lumen') return 'Makes its own light, so the colony shines in the dark with no lamp.';
    if (effect.kind === 'signal') return 'Makes ' + effect.signal + ', a call the cells around it can hear.';
    if (effect.kind === 'toxin') return 'Poisons the cell. Past ' + effect.lethal + ' AU it does not survive.';
    if (effect.kind === 'antidote') return 'Holds ' + effect.against + ' off, AU for AU.';
    return '';
  }

  function describePromoter(part, naming) {
    const reg = part.regulation || {};
    if (reg.kind === 'sensed') {
      return reg.direction === 'down'
        ? 'Opens as the dish goes the other way: it reads ' + reg.sense + ' falling.'
        : 'Reads the ' + reg.sense + ' the dish is in, and opens as it climbs.';
    }
    if (reg.kind === 'repressed') return 'Held shut by ' + reg.blocker + ' until something pulls it off.';
    if (reg.kind === 'activated') {
      return reg.inducer === 'AHL'
        ? 'Shut until the call builds up around the cell, then it opens.'
        : 'Needs its signal before it reads anything.';
    }
    return 'Reads whatever follows all the time.';
  }

  /* Every index that belongs to a stretch, promoter and stoppers included. */
  function blocksOf(unit) {
    const out = [unit.promoterIndex];
    for (const gene of unit.genes) {
      out.push(gene.rbsIndex, gene.cdsIndex);
      if (gene.tag) out.push(gene.cdsIndex + 1);
    }
    for (const block of unit.danglingRbs) out.push(block.index);
    for (const block of unit.genesWithoutRbs) out.push(block.index);
    for (const block of unit.strayTags) out.push(block.index);
    if (unit.terminator) out.push(unit.terminator.index);
    return out;
  }

  return {
    STORAGE_KEY: STORAGE_KEY,
    CASSETTE_LIMIT: CASSETTE_LIMIT,
    CASSETTE_CEILING: CASSETTE_CEILING,
    cassetteLimitOr: cassetteLimitOr,
    NAME_LIMIT: NAME_LIMIT,
    PARTS_LIMIT: PARTS_LIMIT,
    HISTORY_LIMIT: HISTORY_LIMIT,
    range: range,
    swapIn: swapIn,
    rangeSize: rangeSize,
    clampSelection: clampSelection,
    slice: slice,
    removeRange: removeRange,
    insertMany: insertMany,
    duplicateRange: duplicateRange,
    moveRange: moveRange,
    nudgeRange: nudgeRange,
    nearestGap: nearestGap,
    createHistory: createHistory,
    record: record,
    canUndo: canUndo,
    canRedo: canRedo,
    undo: undo,
    redo: redo,
    createCassette: createCassette,
    addCassette: addCassette,
    removeCassette: removeCassette,
    readCassettes: readCassettes,
    writeCassettes: writeCassettes,
    suggestName: suggestName,
    missingFrom: missingFrom,
    inspect: inspect,
    describeEffect: describeEffect,
    blocksOf: blocksOf,
  };
});
