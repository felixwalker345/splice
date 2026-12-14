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
  const FIND = /SPL-([A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*)-([0-9A-Z]{2})/;
  const HASH = /(?:^|[#&])build=([^&]+)/;

  /* Two base-36 characters from the body: enough to catch a slip of the finger. */
  function check(body) {
    let h = 7;
    for (let i = 0; i < body.length; i++) h = (h * 31 + body.charCodeAt(i)) % 1296;
    const s = h.toString(36).toUpperCase();
    return s.length < 2 ? '0' + s : s;
  }

  /* A build as a code. Returns '' for an empty build or one too long to share. */
  function encode(ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length > MAX_PARTS) return '';
    for (const id of ids) if (typeof id !== 'string' || !/^[A-Za-z0-9]+$/.test(id)) return '';
    const body = ids.join('.');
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
    const parts = body.split('.');
    if (parts.length > MAX_PARTS) return { ok: false, error: 'long' };
    if (typeof known === 'function') {
      const unknown = parts.filter(function (id) { return !known(id); });
      if (unknown.length) return { ok: false, error: 'unknown', unknown: unknown };
    }
    return { ok: true, parts: parts };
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
