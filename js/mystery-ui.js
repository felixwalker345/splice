/*
 * Splice: the Glenbrae mystery on the screen.
 *
 * js/mystery.js holds the finds, the fragments and the answer; this puts them in the
 * world. Finds lie about the campus and the building the way the folded notes do
 * (js/explore.js), but some of them are only there after dark, or on the lantern night,
 * or once the storyline has opened the drawer. Reading one opens a letter view, which is
 * the one place in the game allowed more than twelve words: it is a thing you hold, not
 * a screen that shouts.
 *
 * The casebook (the desk in your college room) is where the three strands are laid out.
 * The cast each hold one memory, asked for in their talk box once there is something to
 * ask about. With everything in, Professor Ode hears the answer; after that, a run that
 * rebuilds the founder's flask lights the dish on her windowsill.
 *
 * Nothing here is required to finish the game. It is for the player who looks.
 */
(function () {
  'use strict';

  const S = globalThis.Splice;
  const M = S && S.mystery;
  if (!M) return;

  const doc = globalThis.document;
  let record = M.sanitise(null);

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(M.KEY);
      record = M.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = M.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(M.KEY, JSON.stringify(record));
    } catch (e) {
      /* The find is read either way; it may only be read again on another machine. */
    }
  }

  /* ------------------------------------------------------- the world, now */

  function beatTold(id) {
    const st = S.storyline;
    if (!st || !st.told) return false;
    return st.told().some(function (b) { return b.id === id; });
  }

  /* The three hidden parts: holding all of them is what opens the bottom drawer. */
  function drawerOpen() {
    const sec = S.secretsUi;
    return !!(sec && typeof sec.chapterOpen === 'function' && sec.chapterOpen());
  }

  function shedOpen() {
    const X = S.explore;
    if (!X) return false;
    try {
      const raw = globalThis.localStorage.getItem(X.KEY);
      return X.sanitise(raw ? JSON.parse(raw) : null).shed === true;
    } catch (e) {
      return false;
    }
  }

  /*
   * Has the player swabbed the Glow Stones with the bioprospecting kit? Their plate is
   * the mystery's evidence, grown by somebody who did not know what they had.
   */
  function swabbedStones() {
    const P = S.prospect;
    if (!P) return false;
    try {
      const raw = globalThis.localStorage.getItem(P.KEY);
      const rec = P.sanitise(raw ? JSON.parse(raw) : null);
      return (rec.swabbed && rec.swabbed['glow-stones'] > 0) === true;
    } catch (e) {
      return false;
    }
  }

  /* The lantern night: the seasons thread's festival where there is one, else midwinter. */
  function lanternNight() {
    const seasons = S.seasons;
    if (seasons && seasons.now) {
      try { return seasons.now().festival === M.FESTIVAL; } catch (e) { /* fall through */ }
    }
    return false;
  }

  function worldNow(night) {
    return {
      night: !!night,
      lamplight: lanternNight(),
      drawer: drawerOpen(),
      shed: shedOpen(),
      beat: beatTold,
    };
  }

  /* --------------------------------------------------------- the letter view */

  function veil(cls, label) {
    const v = doc.createElement('div');
    v.className = cls;
    v.setAttribute('role', 'dialog');
    v.setAttribute('aria-label', label);
    v.tabIndex = -1;
    return v;
  }

  function closes(v, after) {
    function shut(e) {
      if (e && e.type === 'keydown') {
        if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ' && e.key !== 'e' && e.key !== 'E') return;
        e.preventDefault();
        e.stopPropagation();
      }
      v.remove();
      doc.removeEventListener('keydown', shut, true);
      if (S.audio && S.audio.play) S.audio.play('press');
      if (after) after();
    }
    v.addEventListener('click', shut);
    doc.addEventListener('keydown', shut, true);
  }

  /* One find, as a piece of paper: its title, where it came from, and what it says. */
  function letter(find, extra, after) {
    if (!doc) return;
    /* Only one piece of paper at a time: a new one replaces what is open. */
    const open = doc.querySelector('.mystery-letter');
    if (open) open.remove();
    const v = veil('mystery-letter', find.title);
    const sheet = doc.createElement('div');
    sheet.className = 'mystery-sheet is-' + find.kind;
    const h = doc.createElement('h2');
    h.textContent = find.title;
    const from = doc.createElement('p');
    from.className = 'mystery-from';
    from.textContent = find.from;
    sheet.append(h, from);
    for (const line of find.lines) {
      const p = doc.createElement('p');
      p.className = 'mystery-said';
      p.textContent = line;
      sheet.appendChild(p);
    }
    if (extra) {
      const p = doc.createElement('p');
      p.className = 'mystery-note';
      p.textContent = extra;
      sheet.appendChild(p);
    }
    const foot = doc.createElement('p');
    foot.className = 'mystery-foot';
    foot.textContent = 'Click, or press E, to fold it away';
    sheet.appendChild(foot);
    v.appendChild(sheet);
    doc.body.appendChild(v);
    v.focus({ preventScroll: true });
    if (S.audio && S.audio.play) S.audio.play('open');
    closes(v, after);
  }

  /*
   * Sound, where the music thread has given us some: a sting for a find, and a
   * character's own motif under a scene. Falls back to the old effects.
   */
  function sting(name, fallback) {
    const a = S.audio;
    if (!a) return;
    if (a.cue && a.cue(name)) return;
    if (a.play) a.play(fallback);
  }
  function motif(who) {
    const a = S.audio;
    if (a && a.voice) a.voice(who);
  }

  /* A scene (the answer, the relit dish): the same paper, in somebody's voice. */
  function scene(beat, after) {
    letter({ title: beat.title, from: beat.who, kind: 'scene', lines: beat.lines }, null, after);
  }

  /* ----------------------------------------------------------- the casebook */

  function casebook() {
    if (!doc) return;
    const open = doc.querySelector('.mystery-letter');
    if (open) open.remove();
    const v = veil('mystery-letter', 'The casebook');
    const sheet = doc.createElement('div');
    sheet.className = 'mystery-sheet is-book';
    const h = doc.createElement('h2');
    h.textContent = 'The casebook';
    sheet.appendChild(h);
    const p = M.progress(record);
    const sub = doc.createElement('p');
    sub.className = 'mystery-from';
    sub.textContent = p.read + ' of ' + p.finds + ' found, ' + p.heard + ' of ' + p.fragments + ' asked';
    sheet.appendChild(sub);
    for (const strand of M.strands(record)) {
      const head = doc.createElement('h3');
      head.textContent = strand.name + '  (' + strand.read.length + '/' + strand.of + ')';
      sheet.appendChild(head);
      const note = doc.createElement('p');
      note.className = 'mystery-note';
      note.textContent = strand.note;
      sheet.appendChild(note);
      for (const find of strand.read) {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'mystery-entry';
        b.textContent = find.title;
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          v.remove();
          letter(find, null, casebook);
        });
        sheet.appendChild(b);
      }
    }
    for (const frag of M.FRAGMENTS) {
      if (!M.hasHeard(record, frag.who)) continue;
      const said = doc.createElement('p');
      said.className = 'mystery-said';
      const name = S.friendship && S.friendship.characterById ? S.friendship.characterById(frag.who) : null;
      said.textContent = (name ? name.name : frag.who) + ': "' + frag.line + '"';
      sheet.appendChild(said);
    }
    if (swabbedStones()) {
      const plate = doc.createElement('p');
      plate.className = 'mystery-note';
      plate.textContent = M.hasRead(record, 'rubbing') ? M.STONE_PLATE.answered : M.STONE_PLATE.asking;
      sheet.appendChild(plate);
    }
    const hint = M.hint(record, worldNow(isNight()));
    if (hint) {
      const hp = doc.createElement('p');
      hp.className = 'mystery-foot';
      hp.textContent = hint;
      sheet.appendChild(hp);
    }
    v.appendChild(sheet);
    doc.body.appendChild(v);
    v.focus({ preventScroll: true });
    if (S.audio && S.audio.play) S.audio.play('open');
    closes(v);
  }

  function isNight() {
    const L = S.worldLight;
    const W = S.world;
    if (!L || !W || !W.hourAt) return false;
    try {
      return L.nightAmount(W.hourAt(Date.now() / 1000)) >= 0.5;
    } catch (e) {
      return false;
    }
  }

  /* ------------------------------------------------------------- the seam */

  /*
   * What the walkable world asks for. `night` comes from the world view, which already
   * knows the hour it is drawing.
   */
  const api = {
    /* Finds lying unread in a room right now, as plain rows for the world to place. */
    lyingIn: function (roomId, night) {
      return M.lyingIn(record, roomId, worldNow(night));
    },
    /* Read one: pays a few coins the first time, and says how far along it is. */
    read: function (id, after) {
      const find = M.findById(id);
      if (!find) return false;
      const got = M.read(record, id);
      record = got.record;
      save();
      if (got.coins && S.wallet && S.wallet.earn) S.wallet.earn(got.coins, 'mystery');
      const p = M.progress(record);
      const tail = 'Find ' + p.read + ' of ' + p.finds +
        (got.coins ? '. ' + got.coins + ' coins for the find.' : '.') +
        (p.read === 1 ? ' The desk in your room keeps them.' : '');
      sting('discover', 'success');
      letter(find, tail, after);
      return true;
    },
    /* Is this person worth asking, and what do they say when asked? */
    willSpeak: function (who) { return M.willSpeak(record, who); },
    ask: function (who) {
      const frag = M.fragmentOf(who);
      if (!frag || !M.willSpeak(record, who)) return null;
      record = M.hear(record, who);
      save();
      motif(who);
      sting('discover', 'star');
      return frag.line;
    },
    /* Has the whole of it, and has not put it to her yet. */
    ready: function () { return M.solved(record) && !M.progress(record).put; },
    putToOde: function (after) {
      if (!api.ready()) return false;
      record = M.put(record);
      save();
      motif('ode');
      scene(M.THEORY, after);
      return true;
    },
    /* The dish on the windowsill: dark, sent to the shed, waiting on a rebuild, or lit. */
    dish: function () {
      const p = M.progress(record);
      if (p.relit) return 'lit';
      if (p.knocked) return 'waiting';
      if (p.put) return 'shed';
      return 'dark';
    },
    /* The knock on the groundskeeper's door, once she has been named. */
    knockDue: function () {
      const p = M.progress(record);
      return p.put && !p.knocked;
    },
    knock: function (after) {
      if (!api.knockDue()) return false;
      record = M.knock(record);
      save();
      motif('sandy');
      scene(M.SHED, after);
      return true;
    },
    /* What the Glow Stones are doing tonight. */
    stones: function (night) {
      if (!lanternNight()) return null;
      if (!night) return 'Lanterns go out here tonight. Come back after dark.';
      return M.hasRead(record, 'rubbing')
        ? 'The film on the stones is lit, the way it has been every winter.'
        : 'Under the lanterns the moss is lit, and it is not moss.';
    },
    /*
     * The way in. Everybody presses E on the founder sooner or later, so that is where
     * the mystery taps them on the shoulder — once, and only before they have found
     * anything themselves.
     */
    statueLine: function () {
      return M.progress(record).read === 0
        ? 'Somebody has been at the back of the plinth with a chisel. The cut only reads after dark.'
        : null;
    },
    casebook: casebook,
    progress: function () { return M.progress(record); },
    hint: function (night) { return M.hint(record, worldNow(night)); },
  };

  S.mysteryUi = api;

  /* A run that rebuilds the founder's flask, once the answer has been put to her. */
  function onRun(ev) {
    const d = ev && ev.detail;
    if (!d || !api.dish || api.dish() !== 'waiting') return;
    const view = {
      construct: Array.isArray(d.construct) ? d.construct.slice() : [],
      final: (d.result && (d.result.final || d.result.levels)) || {},
      chemicals: d.chemicals || {},
    };
    if (!M.rebuilt(view)) return;
    record = M.relight(record);
    save();
    doc.dispatchEvent(new globalThis.CustomEvent('splice:relit', { detail: {} }));
    scene(M.RELIT);
  }

  function init() {
    load();
    doc.addEventListener('splice:profile', load);
    doc.addEventListener('splice:run', onRun);
  }

  if (!doc) return;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
