/*
 * "Why?": the full text behind a short line, in a brief pop-up box beside it
 * (Felix, 2026-12-13). Click away, press Escape or tap "Why?" again to close it.
 * Styled like the glossary's word pop-up (.term-pop).
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  let pop = null;
  let owner = null;

  function hide() {
    if (pop) pop.hidden = true;
    if (owner) owner.setAttribute('aria-expanded', 'false');
    owner = null;
  }

  function show(btn, text) {
    if (!pop) {
      pop = doc.createElement('div');
      pop.className = 'term-pop why-pop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Why');
      doc.body.appendChild(pop);
    }
    pop.textContent = text;
    pop.hidden = false;
    owner = btn;
    btn.setAttribute('aria-expanded', 'true');
    const r = btn.getBoundingClientRect();
    const w = Math.min(320, globalThis.innerWidth - 16);
    pop.style.width = w + 'px';
    pop.style.left = Math.max(8, Math.min(globalThis.innerWidth - w - 8, r.left)) + 'px';
    const h = pop.offsetHeight;
    const below = r.bottom + 6;
    pop.style.top = (below + h > globalThis.innerHeight ? Math.max(8, r.top - h - 6) : below) + 'px';
  }

  /* label: the tap's own text, "Why?" unless given (a report's "+2" uses it). */
  function button(text, label) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'why';
    btn.textContent = label || 'Why?';
    if (label) btn.setAttribute('aria-label', 'Show ' + label.replace('+', '') + ' more');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', function (event) {
      event.stopPropagation();
      if (owner === btn) hide(); else show(btn, text);
    });
    return btn;
  }

  if (doc) {
    doc.addEventListener('click', function (event) {
      if (pop && !pop.hidden && !pop.contains(event.target)) hide();
    });
    globalThis.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && pop && !pop.hidden) {
        event.stopImmediatePropagation();
        event.preventDefault();
        const back = owner;
        hide();
        if (back) back.focus();
      }
    }, true);
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.why = { button: button, hide: hide };
})();
