/*
 * Splice: share codes. Plain data and pure functions; nothing here touches the DOM.
 *
 * A build is a list of part ids, so a share code is that list written out with a
 * check on the end:
 *
 *   SPL-pLac.B0034.GFP.B0015-4K
 *
 * It needs no server: the code is the build. A friend pastes it on their bench, or
 * opens the game from a link ending #build=<code>, and the parts land on their own
 * clipboard, ready to lay down. The two letters at the end catch a code that was
 * mistyped or cut short, so a broken one is refused rather than half-pasted.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.sharecode = api;
  }
})(function () {
  'use strict';

  const PREFIX = 'SPL-';
  /* Longer than any bench a level allows, short enough to paste into a chat. */
  const MAX_PARTS = 60;
  const FIND = /SPL-([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)-([0-9A-Z]{2})/;
  /* A part the player registered travels whole: FW001_pLac_180 is FW001, pLac at 1.80x. */
  const OWN = /^([A-Z]{1,3}\d{3})_([A-Za-z0-9]+)_(\d{1,4})$/;
  const HASH = /(?:^|[#&])build=([^&]+)/;

  /* Two base-36 characters from the body: enough to catch a slip of the finger. */
  function check(body) {
    let h = 7;
    for (let i = 0; i < body.length; i++) h = (h * 31 + body.charCodeAt(i)) % 1296;
    const s = h.toString(36).toUpperCase();
    return s.length < 2 ? '0' + s : s;
  }

  /*
   * A build as a code. Returns '' for an empty build or one too long to share.
   * `own(id)` returns { parent, gain } for a part the player made, so the code carries
   * the part itself and a friend who never found it can still build with it.
   */
  function encode(ids, own) {
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_PARTS) return '';
    for (const id of ids) if (typeof id !== 'string' || !/^[A-Za-z0-9]+$/.test(id)) return '';
    const body = ids.map(function (id) {
      const made = typeof own === 'function' ? own(id) : null;
      if (!made || !/^[A-Za-z0-9]+$/.test(made.parent || '')) return id;
      return id + '_' + made.parent + '_' + Math.round((made.gain || 1) * 100);
    }).join('.');
    return PREFIX + body + '-' + check(body);
  }

  /*
   * A code back to a build. `text` can be the bare code, a link carrying one, or a
   * chat message with one in it. `known(id)` says whether this copy of the game has
   * that part, so a code from a newer game is refused by name rather than guessed at.
   *
   * Returns { ok: true, parts } or { ok: false, error, unknown? }, error one of
   * 'none' (no code in the text), 'check' (mistyped or cut), 'long', 'unknown'.
   */
  function decode(text, known) {
    if (typeof text !== 'string') return { ok: false, error: 'none' };
    let found = text.match(FIND);
    if (!found) {
      const hash = text.match(HASH);
      if (hash) {
        let inner = hash[1];
        try { inner = decodeURIComponent(inner); } catch (e) { /* keep it raw */ }
        found = inner.match(FIND);
      }
    }
    if (!found) return { ok: false, error: 'none' };
    const body = found[1];
    if (check(body) !== found[2]) return { ok: false, error: 'check' };
    const tokens = body.split('.');
    if (tokens.length > MAX_PARTS) return { ok: false, error: 'long' };
    const parts = [];
    const own = [];
    const needs = [];
    for (const token of tokens) {
      if (token.indexOf('_') === -1) {
        parts.push(token);
        needs.push(token);
        continue;
      }
      const m = token.match(OWN);
      if (!m) return { ok: false, error: 'check' };
      parts.push(m[1]);
      needs.push(m[2]);
      if (!own.some(function (o) { return o.id === m[1]; })) {
        own.push({ id: m[1], parent: m[2], gain: parseInt(m[3], 10) / 100 });
      }
    }
    if (typeof known === 'function') {
      const unknown = needs.filter(function (id, i) {
        /* A made part this game already holds counts as known under its own id too. */
        return !known(id) && !known(parts[i]);
      });
      if (unknown.length) return { ok: false, error: 'unknown', unknown: unknown };
    }
    return { ok: true, parts: parts, own: own };
  }

  /* A link that opens the game with the build waiting, or the bare code off the web. */
  function link(code, location) {
    if (!code) return '';
    const loc = location || null;
    if (!loc || !/^https?:$/.test(loc.protocol || '')) return code;
    return loc.origin + loc.pathname + '#build=' + code;
  }

  /* The code in a page address's hash, or ''. */
  function fromHash(hash) {
    if (typeof hash !== 'string') return '';
    const m = hash.match(HASH);
    if (!m) return '';
    let inner = m[1];
    try { inner = decodeURIComponent(inner); } catch (e) { /* keep it raw */ }
    const found = inner.match(FIND);
    return found ? found[0] : '';
  }

  /* Plain words for a refused code, short enough for the part note. */
  function refusal(result) {
    if (!result || result.ok) return '';
    if (result.error === 'check') return 'That code has a slip in it. Copy it again?';
    if (result.error === 'long') return 'That build is too long for one bench.';
    if (result.error === 'unknown') return 'That code needs a part this game has not got.';
    return '';
  }

  return {
    PREFIX: PREFIX,
    MAX_PARTS: MAX_PARTS,
    check: check,
    encode: encode,
    decode: decode,
    link: link,
    fromHash: fromHash,
    refusal: refusal,
  };
});
