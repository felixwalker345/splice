/*
 * Splice: the cast's own stories, on screen.
 *
 * js/arcs.js holds the arcs; this keeps the record (splice.arcs.v1), reads what the
 * world knows (the day, whether the glow-off is settled, whether the old light was
 * relit), plays a heart moment one line per tap, and puts the choice in front of you.
 *
 * The walkable lab asks three things (js/world-view.js):
 *   Splice.arcsUi.whereIs(id, hour)       where they stand now, if not at home
 *   Splice.arcsUi.heart(id, room, hour)   a moment ready here: play it instead of a hello
 *   Splice.arcsUi.aside(id, room, hour)   one more line after a hello, or null
 *
 * It also hangs Splice.friendship.farewell(id) for graduation day, and fires
 * 'splice:arc' { who, beat, choice } when a moment is seen or a choice made.
 */
(function () {
  'use strict';

  const S = globalThis.Splice;
  const A = S && S.arcs;
  if (!A || typeof document === 'undefined') return;
  const doc = document;

  let record = A.sanitise(null);

  function store() { try { return globalThis.localStorage; } catch (e) { return null; } }
  function read(key) {
    try { const raw = store() && store().getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function load() { record = A.sanitise(read(A.KEY)); }
  function save() { try { store().setItem(A.KEY, JSON.stringify(record)); } catch (e) { /* play carries on */ } }

  /* ------------------------------------------------------- what the world knows */

  function today() {
    const d = read('splice.days.v1');
    return S.days ? S.days.sanitise(d).day : (d && d.day) || 1;
  }
  function flags() {
    const f = {};
    try {
      const lab = read('splice.lab.v1');
      f['glow-off'] = !!(S.rivalry && lab && S.rivalry.standing(lab.rivalry).finale);
    } catch (e) { /* not yet */ }
    try { f.relit = !!(S.mysteryUi && S.mysteryUi.progress().relit); } catch (e) { /* no mystery */ }
    const pet = read('splice.companion.v1');
    f.companion = !!(pet && pet.name);
    const trips = read('splice.trips.v1');
    f.trip = !!(trips && trips.done && Object.keys(trips.done).length);
    return f;
  }
  function level(id) {
    const F = S.friendship;
    try { return F && F.levelOf ? F.levelOf(id).id : 'met'; } catch (e) { return 'met'; }
  }
  function world(id, room, hour) {
    return { level: level(id), flags: flags(), room: room, hour: hour, day: today() };
  }
  function nameOf(id) {
    const c = S.friendship && S.friendship.characterById ? S.friendship.characterById(id) : null;
    return (c && c.name) || id;
  }

  /* ------------------------------------------------------------ the scene */

  function para(text) {
    const p = doc.createElement('p');
    p.className = 'notice-line world-said';
    p.textContent = text;
    return p;
  }
  function sound(name) { if (S.audio && S.audio.play) S.audio.play(name); }
  function tell(detail) { doc.dispatchEvent(new CustomEvent('splice:arc', { detail: detail })); }

  /*
   * Lines one per tap; then `end` runs, or the choice is asked on the last line.
   * The kicker carries the arc's title so you know this is not small talk.
   */
  function play(id, lines, choice, end) {
    const lab = S.lab;
    if (!lab || !lab.show) return;
    const kicker = A.ARCS[id].title;
    const title = nameOf(id);
    let i = 0;
    function step() {
      const last = i === lines.length - 1;
      const line = lines[i];
      let actions;
      if (!last) {
        actions = [{ label: 'Go on', primary: true, run: function () { i++; step(); } }];
      } else if (choice) {
        actions = choice.options.map(function (o, n) {
          return { label: o.label, primary: n === 0, run: function () { end(o); } };
        });
      } else {
        actions = [{ label: 'Stay a while', primary: true, run: function () { end(null); } }];
      }
      lab.show({ kicker: kicker, title: title, body: [para(line)], actions: actions, kind: 'info' });
    }
    sound('open');
    step();
  }

  function heartFelt(id, fact) {
    const F = S.friendship;
    if (F && F.note) F.note(id, A.HEART, fact);
  }

  function playBeat(id, beat, lines) {
    const fact = A.ARCS[id].title.charAt(0).toLowerCase() + A.ARCS[id].title.slice(1);
    play(id, lines, beat.choice || null, function (option) {
      record = A.see(record, beat.id);
      if (option) record = A.choose(record, id, option.id, today());
      save();
      heartFelt(id, fact);
      tell({ who: id, beat: beat.id, choice: option ? option.id : null });
      if (!option) return;
      if (!(S.audio && S.audio.cue && S.audio.cue('unlock'))) sound('success');
      play(id, option.lines, null, function () { /* the payoff comes later */ });
    });
  }

  function playLater(id, offer) {
    play(id, offer.lines, null, function () {
      record = A.settle(record, id);
      save();
      tell({ who: id, beat: 'later', choice: offer.option.id });
      doc.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
      const k = offer.option.keepsake;
      if (k && S.lab && S.lab.toast) S.lab.toast('Kept', k.name.charAt(0).toUpperCase() + k.name.slice(1) + '.');
    });
  }

  /* ------------------------------------------------------------ the seam */

  /* A chat on a new day counts for something, whatever is said. */
  function chatted(id) {
    const got = A.chat(record, id, today());
    record = got.record;
    if (!got.fresh) return false;
    save();
    const F = S.friendship;
    if (F && F.note) F.note(id, A.CHAT, null);
    return true;
  }

  /* Is a moment ready here? Returns a function that plays it, or null. */
  function heart(id, room, hour) {
    const o = A.offer(record, id, world(id, room, hour));
    if (!o || o.kind === 'hint') return null;
    return o.kind === 'later'
      ? function () { playLater(id, o); }
      : function () { playBeat(id, o.beat, o.lines); };
  }

  /* One line more after a hello: where to find them, or what they say now it is over. */
  function aside(id, room, hour) {
    const w = world(id, room, hour);
    const o = A.offer(record, id, w);
    if (o && o.kind === 'hint') return o.line;
    const after = A.remarks(record, id);
    return after.length ? after[w.day % after.length] : null;
  }

  function whereIs(id, hour) {
    return A.whereIs(record, id, world(id, null, hour));
  }

  function init() {
    load();
    S.arcsUi = {
      heart: heart, aside: aside, whereIs: whereIs, chatted: chatted,
      progress: function () { return A.progress(record); },
      keepsakes: function () { return A.keepsakes(record); },
      ended: function (id) { return A.ended(record, id); },
    };
    if (S.friendship) S.friendship.farewell = function (id) { return A.farewell(record, id); };
    doc.addEventListener('splice:profile', load);
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
