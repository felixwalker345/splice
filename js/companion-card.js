/*
 * Splice: your companion's card, opened by pressing E on it (js/companion-view.js).
 *
 * Its portrait (the workbench cell in its colour), its name, which you can change by
 * typing over it, how far it is from its next stage, and the keepsake shelf: one small
 * pixel token per keepsake, dim until earned, named when you point at it. The tokens
 * are procedural marks (rule 3), drawn from the little bitmaps below.
 *
 *   Splice.companionCard.open(rec, felt, colourHex, rename(name) -> rec) -> true
 */
(function () {
  'use strict';
  const S = (globalThis.Splice = globalThis.Splice || {});
  const TOKENS = {
    born: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
    heat: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
    cold: ['.#.#.#.', '..###..', '#.###.#', '###.###', '#.###.#', '..###..', '.#.#.#.'],
    light: ['...#...', '.#.#.#.', '..###..', '###.###', '..###..', '.#.#.#.', '...#...'],
    clock: ['.#####.', '#..#..#', '#..#..#', '#..##.#', '#.....#', '#.....#', '.#####.'],
    freckles: ['.#####.', '##.####', '#####.#', '#.#####', '####.##', '##.####', '.#####.'],
    motor: ['.###...', '#####..', '.###.#.', '.....#.', '....#..', '...#...', '..#....'],
    calling: ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
    rod: ['.......', '.#####.', '#######', '#######', '.#####.', '.......', '.......'],
    pair: ['.##.##.', '#######', '#######', '.##.##.', '.......', '.......', '.......'],
    colony: ['.##.##.', '#######', '.##.##.', '.......', '.##.##.', '#######', '.##.##.'],
  };
  const HEX = { born: '#fee761', heat: '#feae34', cold: '#2ce8f5', light: '#fee761', clock: '#c0cbdc', freckles: '#b55088',
    motor: '#63c74d', calling: '#0099db', rod: '#63c74d', pair: '#3e8948', colony: '#feae34' };
  let el = null, renameFn = null;

  function token(id, got) {
    const cv = document.createElement('canvas');
    cv.width = 7; cv.height = 7;
    cv.className = 'buddy-token' + (got ? ' got' : '');
    const g = cv.getContext('2d');
    g.fillStyle = got ? HEX[id] : '#3a4466';
    (TOKENS[id] || []).forEach(function (row, j) {
      for (let i = 0; i < row.length; i++) if (row[i] === '#') g.fillRect(i, j, 1, 1);
    });
    return cv;
  }

  function build() {
    el = document.createElement('dialog');
    el.className = 'prop-dialog panel buddy-card';
    el.setAttribute('aria-labelledby', 'buddy-name');
    el.innerHTML = '<header class="prop-dialog-head"><img class="buddy-portrait" alt="">' +
      '<div><input id="buddy-name" class="buddy-name" maxlength="12" spellcheck="false" aria-label="Its name">' +
      '<p class="buddy-stage"></p></div>' +
      '<button type="button" class="btn btn-quiet" data-close>Close</button></header>' +
      '<ul class="buddy-shelf" aria-label="Keepsakes"></ul><p class="buddy-caption" aria-live="polite"></p>';
    document.body.appendChild(el);
    el.querySelector('[data-close]').addEventListener('click', function () { el.close(); });
    const input = el.querySelector('.buddy-name');
    function commit() {
      if (!renameFn) return;
      const rec = renameFn(input.value);
      input.value = rec.name;
      if (S.audio && S.audio.play) S.audio.play('place');
    }
    input.addEventListener('change', commit);
    input.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); commit(); input.blur(); } });
  }

  function open(rec, felt, colour, rename) {
    if (typeof document === 'undefined' || !S.companion) return false;
    if (!el) build();
    if (typeof el.showModal !== 'function') return false;
    const C = S.companion;
    renameFn = rename;
    el.querySelector('.buddy-name').value = rec.name;
    el.querySelector('.buddy-stage').textContent = C.stageLine(rec);
    const img = el.querySelector('.buddy-portrait');
    const url = S.cellPaint && S.cellPaint.tintedUrl ? S.cellPaint.tintedUrl(colour) : null;
    if (url) { img.src = url; img.hidden = false; } else img.hidden = true;
    img.style.setProperty('--buddy-glow', colour);
    const shelf = el.querySelector('.buddy-shelf'), caption = el.querySelector('.buddy-caption');
    shelf.textContent = '';
    const shelfItems = C.shelf(rec);
    const got = shelfItems.filter(function (k) { return k.got; }).length;
    caption.textContent = got + ' of ' + shelfItems.length + ' keepsakes.';
    for (const k of shelfItems) {
      const li = document.createElement('li');
      li.tabIndex = 0;
      li.title = k.got ? k.name : 'Not yet found';
      li.appendChild(token(k.id, k.got));
      const say = function () { caption.textContent = k.got ? k.name : 'Not yet found.'; };
      li.addEventListener('mouseenter', say);
      li.addEventListener('focus', say);
      shelf.appendChild(li);
    }
    if (!el.open) el.showModal();
    return true;
  }

  S.companionCard = { open: open, TOKENS: TOKENS };
})();
