/*
 * Splice: the puzzle board in the common room. The rules are in js/workshop.js; this
 * draws the board (today's puzzle, your own, ones friends sent), the maker's form,
 * hands a puzzle to the bench as a custom level, and keeps the records.
 *
 * A puzzle you make cannot be shared until you have solved it yourself: solving it
 * proves it can be done, and your block count becomes the best to beat.
 *
 * It reaches app.js only through the hook seam, as the problem board and the bench-off
 * do. Nothing is sent anywhere: a share code is the whole puzzle.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const W = S.workshop;
  const app = S.app;
  if (!doc || !W || !app) return;

  const KEY = 'splice.workshop.v1';
  const OPENS_AFTER = 3;
  let record = W.emptyRecord();
  let current = null; /* { puzzle, as, key } for the puzzle on the bench */
  let editing = null; /* { puzzle, oldId } while the maker's form is open */
  const el = Object.create(null);

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(KEY);
      record = W.sanitiseRecord(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = W.emptyRecord();
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(record));
    } catch (e) { /* a blocked store is not worth a crash */ }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  function button(label, run, quiet) {
    const b = node('button', 'btn' + (quiet ? ' btn-quiet' : ''), label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  function toast(title, line) {
    if (S.lab && S.lab.toast) S.lab.toast(title, line);
  }

  function passed() {
    const stars = typeof app.stars === 'function' ? app.stars() : {};
    return Object.keys(stars).filter(function (id) { return stars[id] > 0; }).length;
  }

  function playerName() {
    try {
      const me = S.profiles && S.profiles.active(globalThis.localStorage);
      return (me && me.name) || '';
    } catch (e) {
      return '';
    }
  }

  function typeName(type) {
    const label = S.parts.TYPE_LABELS[type];
    return (label && (label.plain || label.lab)) || type;
  }

  function partName(id) {
    const p = S.parts && S.parts.getPart(id);
    return (p && (p.plain || p.id)) || id;
  }

  function today() { return W.dateKey(new Date()); }

  /* ------------------------------------------------------------ playing */

  function play(puzzle, as, key) {
    close();
    current = { puzzle: puzzle, as: as, key: key || null };
    /* The walkable lab sits over the bench, so step out of the room first. */
    if (S.worldView && S.worldView.leave) S.worldView.leave();
    if (S.actions) S.actions.run('to-bench');
    app.enterCustom(W.levelFor(puzzle, as));
  }

  function bestLine(puzzle, as) {
    const mine = as === 'daily' ? record.daily[today()] : record.best[W.idOf(puzzle)];
    const who = as === 'mine' ? 'Yours' : as === 'daily' ? 'Par' : (puzzle.author || 'Their') + "'s best";
    let text = puzzle.best ? who + ': ' + puzzle.best + ' blocks' : 'Not proven yet';
    if (mine && as !== 'mine') text += ' · you: ' + mine;
    return text;
  }

  /* ------------------------------------------------------------ the board */

  function card(puzzle, as, actions) {
    const item = node('li', 'workshop-card' + (as === 'daily' ? ' is-daily' : ''));
    item.appendChild(node('h4', null, puzzle.title));
    item.appendChild(node('p', 'hint-line', W.briefOf(puzzle)));
    item.appendChild(node('p', 'workshop-best', bestLine(puzzle, as)));
    const row = node('div', 'workshop-actions');
    for (const a of actions) row.appendChild(a);
    item.appendChild(row);
    return item;
  }

  function section(title, list) {
    const box = node('section', 'workshop-section');
    box.appendChild(node('h3', null, title));
    if (list) box.appendChild(list);
    return box;
  }

  function copyCode(puzzle) {
    const loc = globalThis.location;
    const text = W.linkFor(puzzle, loc ? loc.href : '');
    const clip = globalThis.navigator && globalThis.navigator.clipboard;
    if (el.code) { el.code.value = W.encode(puzzle); el.code.hidden = false; el.code.select(); }
    if (clip && clip.writeText) {
      clip.writeText(text).then(function () { toast('Puzzle code copied', 'Send it to a friend.'); }, function () {});
    }
  }

  function renderBoard() {
    const host = el.body;
    host.textContent = '';
    if (passed() < OPENS_AFTER) {
      host.appendChild(node('p', 'hint-line', 'Pass a few levels, then make puzzles here.'));
      return;
    }

    const daily = W.dailyFor(today());
    const dayList = node('ul', 'workshop-list');
    dayList.appendChild(card(daily.puzzle, 'daily', [button('Play', function () { play(daily.puzzle, 'daily', daily.key); })]));
    host.appendChild(section('Puzzle of the day', dayList));

    const make = node('div', 'workshop-templates');
    for (const t of W.TEMPLATES) {
      const b = button(t.name, function () { openEditor(W.fresh(t.id, owned()), null); });
      b.title = t.blurb;
      make.appendChild(b);
    }
    host.appendChild(section('Make one', make));

    const mine = node('ul', 'workshop-list');
    for (const p of record.mine) {
      const acts = [button(p.best ? 'Play' : 'Prove it', function () { play(p, p.best ? 'mine' : 'test'); })];
      if (p.best) acts.push(button('Copy code', function () { copyCode(p); }));
      acts.push(button('Edit', function () { openEditor(Object.assign({}, p), W.idOf(p)); }, true));
      acts.push(button('Bin', function () {
        record.mine = record.mine.filter(function (q) { return q !== p; });
        save();
        renderBoard();
      }, true));
      mine.appendChild(card(p, 'mine', acts));
    }
    if (!record.mine.length) mine.appendChild(node('li', 'hint-line', 'Nothing yet. Pick a kind above.'));
    host.appendChild(section('Yours', mine));
    el.code = node('input', 'workshop-code');
    el.code.readOnly = true;
    el.code.hidden = true;
    el.code.setAttribute('aria-label', 'Puzzle code');
    host.appendChild(el.code);

    const got = node('ul', 'workshop-list');
    const paste = node('form', 'workshop-paste');
    const field = node('input');
    field.placeholder = 'Paste a PZL- code';
    field.setAttribute('aria-label', 'Puzzle code from a friend');
    paste.appendChild(field);
    paste.appendChild(button('Add', function () { addCode(field.value); }));
    paste.addEventListener('submit', function (e) { e.preventDefault(); addCode(field.value); });
    for (const p of record.got) {
      got.appendChild(card(p, 'theirs', [
        button('Play', function () { play(p, 'theirs'); }),
        button('Bin', function () {
          record.got = record.got.filter(function (q) { return q !== p; });
          save();
          renderBoard();
        }, true),
      ]));
    }
    const box = section('From friends', null);
    box.appendChild(paste);
    box.appendChild(got);
    host.appendChild(box);
  }

  const REFUSAL = {
    none: 'No puzzle code in that.',
    check: 'That code is cut short or mistyped.',
    broken: 'That code does not read as a puzzle.',
    unknown: 'It needs a part this game does not have.',
  };

  function addCode(text) {
    const got = W.decode(String(text || ''));
    if (!got.ok) { toast('Puzzle not added', REFUSAL[got.error] || REFUSAL.broken); return false; }
    const out = W.receive(record, got.puzzle);
    record = out.record;
    save();
    if (el.dialog && el.dialog.open) render();
    toast(out.mine ? 'That one is yours' : 'Puzzle added', out.mine ? 'It is already on your board.' : 'It is on the common-room board.');
    return true;
  }

  /* ------------------------------------------------------------ the maker */

  function owned() {
    const have = new Set(typeof app.partsOwned === 'function' ? app.partsOwned() : []);
    return Array.from(have).filter(function (id) {
      const p = S.parts && S.parts.getPart(id);
      return p && !p.own && p.type !== 'backbone';
    });
  }

  function openEditor(puzzle, oldId) {
    editing = { puzzle: puzzle, oldId: oldId };
    render();
  }

  function select(label, value, options, onChange) {
    const wrap = node('label', 'workshop-field');
    wrap.appendChild(node('span', null, label));
    const s = node('select');
    for (const o of options) {
      const opt = node('option', null, o[1]);
      opt.value = o[0];
      if (String(o[0]) === String(value)) opt.selected = true;
      s.appendChild(opt);
    }
    s.addEventListener('change', function () { onChange(s.value); });
    wrap.appendChild(s);
    return wrap;
  }

  function number(label, value, onChange) {
    const wrap = node('label', 'workshop-field');
    wrap.appendChild(node('span', null, label));
    const n = node('input');
    n.type = 'number';
    n.value = value;
    n.addEventListener('change', function () { onChange(Number(n.value)); });
    wrap.appendChild(n);
    return wrap;
  }

  function colours() { return W.COLOURS.map(function (c) { return [c, c]; }); }

  function update(change) {
    const p = editing.puzzle;
    const next = W.sanitise(Object.assign({}, p, change, {
      params: Object.assign({}, p.params, change.params || {}), best: null,
    }));
    if (next) editing.puzzle = next;
    renderEditor();
  }

  function paramFields(p) {
    const set = function (k, num) {
      return function (v) { const params = {}; params[k] = num ? Number(v) : v; update({ params: params }); };
    };
    const out = [];
    const t = p.template;
    if (t === 'pair') {
      out.push(select('First', p.params.a, colours(), set('a')));
      out.push(select('Second', p.params.b, colours(), set('b')));
      return out;
    }
    out.push(select('Colour', p.params.colour, colours(), set('colour')));
    if (t === 'band') {
      out.push(number('From AU', p.params.lo, set('lo', true)));
      out.push(number('To AU', p.params.hi, set('hi', true)));
    } else if (t === 'lean') {
      out.push(number('Past AU', p.params.lo, set('lo', true)));
      out.push(number('Most blocks', p.params.blocks, set('blocks', true)));
    } else if (t === 'switch') {
      out.push(select('Chemical', p.params.chemical, W.CHEMICALS.map(function (c) {
        return [c, (S.parts.INDUCERS[c] && S.parts.INDUCERS[c].plain) || c];
      }), set('chemical')));
    } else if (t === 'sense') {
      out.push(select('Feels', p.params.sense, [['light', 'light'], ['temperature', 'warmth']], set('sense')));
      out.push(select('On when', p.params.when, [['low', p.params.sense === 'light' ? 'dark' : 'cold'], ['high', p.params.sense === 'light' ? 'lit' : 'warm']], set('when')));
    }
    return out;
  }

  function renderEditor() {
    const host = el.body;
    const p = editing.puzzle;
    host.textContent = '';
    const form = node('div', 'workshop-editor');

    const name = node('label', 'workshop-field');
    name.appendChild(node('span', null, 'Name'));
    const title = node('input');
    title.value = p.title;
    title.maxLength = 28;
    title.addEventListener('change', function () { update({ title: title.value }); });
    name.appendChild(title);
    form.appendChild(name);

    const fields = node('div', 'workshop-fields');
    for (const f of paramFields(p)) fields.appendChild(f);
    form.appendChild(fields);
    form.appendChild(node('p', 'workshop-brief', W.briefOf(p)));

    const snags = W.snags(p);
    for (const s of snags) form.appendChild(node('p', 'workshop-snag', '⚠ ' + s));

    const row = node('div', 'workshop-actions');
    const test = button('Test it', function () {
      const puzzle = Object.assign({}, editing.puzzle, { author: playerName() });
      const clean = W.sanitise(puzzle);
      record = W.keep(record, clean, editing.oldId);
      save();
      editing = null;
      play(clean, 'test');
    });
    test.disabled = snags.length > 0;
    row.appendChild(test);
    row.appendChild(button('Back', function () { editing = null; render(); }, true));
    form.appendChild(row);
    form.appendChild(node('p', 'hint-line', 'Solve it once to share it.'));

    form.appendChild(node('h4', null, 'The drawer the solver gets: ' + p.parts.length + ' parts'));
    const drawer = node('div', 'workshop-drawer');
    const pool = owned();
    for (const id of p.parts) if (pool.indexOf(id) === -1) pool.push(id);
    const byType = Object.create(null);
    for (const id of pool) {
      const part = S.parts.getPart(id);
      const type = (part && part.type) || 'other';
      (byType[type] = byType[type] || []).push(id);
    }
    for (const type of S.parts.TYPE_ORDER.concat(['other'])) {
      if (!byType[type]) continue;
      const group = node('div', 'workshop-group');
      group.appendChild(node('span', 'workshop-group-name', typeName(type) + ':'));
      const chips = node('div', 'workshop-chips');
      for (const id of byType[type]) {
        const on = p.parts.indexOf(id) !== -1;
        const chip = button(partName(id), function () {
          update({ parts: on ? p.parts.filter(function (x) { return x !== id; }) : p.parts.concat([id]) });
        }, !on);
        chip.classList.add('workshop-chip');
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        chips.appendChild(chip);
      }
      group.appendChild(chips);
      drawer.appendChild(group);
    }
    form.appendChild(drawer);
    host.appendChild(form);
  }

  function render() {
    if (!el.body) return;
    if (editing) renderEditor();
    else renderBoard();
  }

  /* ------------------------------------------------------------ the run */

  function onRun(payload) {
    const level = payload.level;
    if (!level || !level.workshop || !current || W.idOf(current.puzzle) !== level.workshop) return null;
    const all = level.objectives.every(function (o) { return o.check(payload.ctx); });
    if (!all) return null;
    const blocks = payload.construct.length;
    const p = current.puzzle;
    const id = W.idOf(p);

    if (current.as === 'test' || current.as === 'mine') {
      const had = record.mine.find(function (q) { return W.idOf(q) === id; });
      const proven = !(had && had.best);
      const better = !proven && blocks < had.best;
      if (proven || better) {
        const next = Object.assign({}, had || p, { best: blocks });
        record = W.keep(record, next, id);
        current.puzzle = next;
        save();
      }
      if (proven && S.audio && S.audio.cue) S.audio.cue('unlock');
      return [{
        kind: 'good', mark: '✓', lead: true,
        text: proven ? 'Proven in ' + blocks + ' blocks. Copy its code on the board.'
          : better ? 'New best: ' + blocks + ' blocks.' : 'Solved again.',
      }];
    }

    if (current.as === 'daily') {
      const was = record.daily[current.key] || null;
      if (!was || blocks < was) { record.daily[current.key] = blocks; save(); }
      const lines = [{
        kind: 'good', mark: '✓', lead: true,
        text: blocks <= p.best ? 'Daily solved, at par or under: ' + blocks + ' blocks.' : 'Daily solved in ' + blocks + '. Par is ' + p.best + '.',
      }];
      if (!was) {
        const paid = S.wallet && S.coins && S.wallet.earn ? S.wallet.earn(Math.round(S.coins.PAY.daily / 2), 'workshop') : 0;
        if (paid) lines.push({ kind: 'good', mark: '◈', text: paid + ' coins.' });
      }
      return lines;
    }

    const out = W.post(record, id, blocks, p.best);
    record = out.record;
    save();
    const who = p.author || 'their maker';
    let text = 'Solved in ' + blocks + ' blocks.';
    if (out.beatTheirs) text = 'You beat ' + who + ': ' + blocks + ' blocks to ' + p.best + '!';
    else if (out.matchTheirs) text = 'You matched ' + who + "'s best: " + blocks + ' blocks.';
    else if (out.improved) text = 'New best: ' + blocks + '. To beat: ' + p.best + '.';
    else if (out.first) text += ' To beat: ' + p.best + '.';
    if (out.beatTheirs && S.audio && S.audio.cue) S.audio.cue('victory');
    return [{ kind: 'good', mark: out.beatTheirs ? '★' : '✓', lead: true, text: text }];
  }

  /* ------------------------------------------------------------ wiring */

  function open() {
    if (!el.dialog) return;
    load();
    editing = null;
    render();
    if (el.dialog.open) return;
    if (typeof el.dialog.showModal === 'function') el.dialog.showModal();
    else el.dialog.setAttribute('open', '');
  }

  function close() {
    if (el.dialog && el.dialog.open && typeof el.dialog.close === 'function') el.dialog.close();
  }

  /* A link ending #puzzle=<code> adds the puzzle to the board. */
  function fromLink() {
    const loc = globalThis.location;
    if (!loc || !/(?:^|[#&])puzzle=/.test(loc.hash || '')) return;
    load();
    addCode(loc.hash);
    const h = globalThis.history;
    if (h && h.replaceState) h.replaceState(null, '', loc.pathname + loc.search);
  }

  function init() {
    el.dialog = doc.getElementById('workshop-dialog');
    el.body = doc.getElementById('workshop-body');
    if (!el.dialog) return;
    load();
    if (S.actions) S.actions.register('workshop-open', open);
    for (const btn of el.dialog.querySelectorAll('[data-close]')) btn.addEventListener('click', close);
    app.on('run', onRun);
    fromLink();
    globalThis.addEventListener('hashchange', fromLink);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();

  S.workshopUI = {
    open: open, render: render, onRun: onRun, addCode: addCode,
    recordOf: function () { return record; },
  };
})();
