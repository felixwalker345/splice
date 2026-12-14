/*
 * The seasons and festivals on screen (js/seasons.js, js/festivals.js).
 *
 *   Splice.seasons.now()            today's season, from the HUD day (js/days.js via farm-ui)
 *   Splice.seasons.lanternColours() the colours of the midwinter lanterns, yours first
 *   'splice:season' on document     { season, festival } each time a sleep turns the day
 *   Splice.festivalsUI.talk(npc)    a festival keeper on their day: runs the festival, true
 *   Splice.festivalsUI.aside(npc)   a remark about the season or the festival, once each
 *
 * A card greets each new season and each festival morning the first time you step out
 * onto the campus. Everything is told in the pop-up boxes of js/lab.js.
 */
(function () {
  'use strict';
  const root = globalThis;
  const ns = (root.Splice = root.Splice || {});
  const doc = root.document;
  const F = ns.festivals, Sn = ns.seasons;
  if (!F || !Sn || !doc) return;

  function storage() { try { return root.localStorage || null; } catch (e) { return null; } }
  function read(key) {
    try { const raw = storage() && storage().getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function record() { return F.sanitise(read(F.STORAGE_KEY)); }
  function save(rec) { try { if (storage()) storage().setItem(F.STORAGE_KEY, JSON.stringify(rec)); } catch (e) { /* private mode */ } }

  function today() {
    const st = ns.farm && ns.farm.state ? ns.farm.state() : null;
    return st && st.day ? st.day : null;
  }
  Sn.now = function () { const d = today(); return d ? Sn.of(d) : null; };

  /* Your glowing colours, as lantern hexes: the one you hung first, then the rest. */
  Sn.lanternColours = function () {
    const found = F.glowingColours(read('splice.bestiary.v1'));
    const mine = record().lantern;
    const list = mine ? [mine].concat(found.filter(function (c) { return c !== mine; })) : found;
    return list.map(function (c) { return F.LANTERN_HEX[c]; });
  };

  let lastDay = null;
  doc.addEventListener('splice:day', function () {
    const d = today();
    if (d === lastDay) return;
    lastDay = d;
    const s = Sn.of(d || 1);
    doc.dispatchEvent(new root.CustomEvent('splice:season', { detail: { season: s.id, festival: s.festival } }));
  });

  /* ---- boxes ---- */
  function p(text, cls) {
    const el = doc.createElement('p');
    el.className = 'notice-line' + (cls ? ' ' + cls : '');
    el.textContent = text;
    return el;
  }
  function show(spec) { if (ns.lab && ns.lab.show) ns.lab.show(spec); }
  function pay(festival, year, coins) {
    const step = F.join(record(), festival, year, coins);
    if (!step.ok) return 0;
    save(step.record);
    const paid = coins > 0 && ns.wallet && ns.wallet.earn ? ns.wallet.earn(coins, 'festival:' + festival) || coins : 0;
    if (ns.audio) { if (!(ns.audio.cue && ns.audio.cue('success')) && ns.audio.play) ns.audio.play('success'); }
    doc.dispatchEvent(new root.CustomEvent('splice:fx', { detail: { kind: 'festival', festival: festival } }));
    return paid;
  }
  function coinsLine(n) { return n ? p('+' + n + ' coins', 'world-gift') : null; }
  function bodyOf(nodes) { return nodes.filter(Boolean); }

  /* A run of questions, one box each; `done(right)` at the end. */
  function quiz(kicker, title, questions, done) {
    let right = 0;
    function ask(i) {
      if (i >= questions.length) { done(right); return; }
      const q = questions[i];
      show({ kicker: kicker, title: title + ' ' + (i + 1) + '/' + questions.length,
        body: bodyOf([q.asker ? p(q.asker + ' asks:', 'world-said') : null, p(q.q)]),
        actions: q.answers.map(function (a, k) {
          return { label: a, primary: false, run: function () {
            const ok = k === q.right;
            if (ok) right++;
            if (ns.audio && ns.audio.play) ns.audio.play(ok ? 'success' : 'error');
            show({ kicker: kicker, title: ok ? 'Right' : 'Not quite',
              body: [p(ok ? 'Nods all round.' : 'The answer: ' + q.answers[q.right] + '.')],
              actions: [{ label: 'Next', primary: true, run: function () { ask(i + 1); } }] });
          } };
        }) });
    }
    ask(0);
  }

  const RUN = {
    'open-day': function (s, who) {
      const L = F.KEEPER_LINES['open-day'];
      show({ kicker: 'Open Day', title: who, body: [p(L.hello, 'world-said')],
        actions: [{ label: 'Take questions', primary: true, run: function () {
          quiz('Open Day', 'Question', F.openDayQuestions(s.year), function (right) {
            const paid = pay('open-day', s.year, F.openDayPay(right));
            show({ kicker: 'Open Day', title: right + ' of 3 answered', body: bodyOf([p(L.after, 'world-said'), coinsLine(paid)]), kind: 'info' });
          });
        } }, { label: 'Not now' }] });
    },
    'living-light': function (s, who) {
      const L = F.KEEPER_LINES['living-light'];
      const colours = F.glowingColours(read('splice.bestiary.v1'));
      function hang(colour) {
        const rec = record();
        rec.lantern = colour || null;
        save(rec);
        const paid = pay('living-light', s.year, F.livingLightPay(colours));
        show({ kicker: 'Festival of Living Light', title: colour ? 'Your ' + colour + ' lantern is up' : 'A candle lantern', body: bodyOf([p(L.after, 'world-said'), coinsLine(paid)]) });
      }
      if (!colours.length) {
        show({ kicker: 'Festival of Living Light', title: who, body: [p(L.none, 'world-said')],
          actions: [{ label: 'Hang it', primary: true, run: function () { hang(null); } }] });
        return;
      }
      show({ kicker: 'Festival of Living Light', title: who, body: [p(L.hello, 'world-said')],
        actions: colours.slice(0, 4).map(function (c, i) {
          return { label: c[0].toUpperCase() + c.slice(1), primary: i === 0, run: function () { hang(c); } };
        }) });
    },
    'science-fair': function (s, who) {
      const L = F.KEEPER_LINES['science-fair'];
      const book = read('splice.bestiary.v1') || {};
      const kinds = ns.creature && ns.creature.TYPES ? ns.creature.TYPES.filter(function (t) { return book[t.id]; }).length : Object.keys(book).length;
      const cult = read('splice.cultures.v1');
      const variants = cult && cult.album ? Object.keys(cult.album).length : 0;
      const score = F.fairScore(kinds, variants);
      const ribbon = F.ribbonFor(score);
      show({ kicker: 'Science Fair', title: who, body: [p(L.hello, 'world-said'), p(kinds + ' kinds found, ' + variants + ' culture variants.')],
        actions: [{ label: 'Show them', primary: true, run: function () {
          const paid = pay('science-fair', s.year, ribbon.coins);
          show({ kicker: 'Science Fair', title: 'You win ' + ribbon.name, body: bodyOf([p(ribbon.line, 'world-said'), coinsLine(paid)]) });
        } }, { label: 'Not now' }] });
    },
    'conference': function (s, who) {
      const L = F.KEEPER_LINES.conference;
      show({ kicker: 'Summer Conference', title: who, body: [p(L.hello, 'world-said')],
        actions: [{ label: 'Give the talk', primary: true, run: function () {
          show({ kicker: 'Summer Conference', title: 'Your talk', body: [p(L.talk)],
            actions: [{ label: 'Take questions', primary: true, run: function () {
              quiz('Dr Vance asks', 'Question', F.conferenceQuestions(s.year), function (right) {
                const paid = pay('conference', s.year, F.conferencePay(right));
                show({ kicker: 'Summer Conference', title: 'Questions over',
                  body: bodyOf([p(F.VANCE_VERDICT[right], 'world-said'), p(L.after), coinsLine(paid)]) });
              });
            } }] });
        } }, { label: 'Not now' }] });
    },
  };

  function nameOf(npc) {
    const c = ns.friendship && ns.friendship.characterById ? ns.friendship.characterById(npc) : null;
    return (c && c.name) || npc;
  }

  /* A keeper on their festival day runs it, instead of their usual chat. */
  function talk(npc) {
    const s = Sn.now();
    if (!s || !s.festival) return false;
    const f = Sn.festival(s.festival);
    if (!f || f.keeper !== npc || !RUN[f.id]) return false;
    if (F.joined(record(), f.id, s.year)) {
      show({ kicker: f.name, title: nameOf(npc), body: [p(F.KEEPER_LINES[f.id].again, 'world-said')] });
      return true;
    }
    RUN[f.id](s, nameOf(npc));
    return true;
  }

  /* Something about the season, once per person per season (or per festival). */
  function aside(npc) {
    const d = today();
    if (!d) return null;
    const s = Sn.of(d), tomorrow = Sn.of(d + 1);
    const r = F.remark(npc, s.id, s.festival, tomorrow.festival);
    if (!r) return null;
    const rec = record();
    if (F.heardIt(rec, r.key, s.year)) return null;
    save(F.hear(rec, r.key, s.year));
    return p(r.line, 'world-said world-season');
  }

  /* ---- the morning card: a new season, or a festival day, when you step outside ---- */
  function arrive() {
    const world = doc.getElementById('world');
    if (!world || world.hidden || !ns.worldView || ns.worldView.room() !== 'campus') return;
    if (doc.querySelector('.notice-veil')) return;
    const d = today();
    if (!d) return;
    const s = Sn.of(d), rec = record();
    if (s.festival && !F.joined(rec, s.festival, s.year) && !F.heardIt(rec, 'card-' + s.festival, s.year)) {
      const f = Sn.festival(s.festival), where = F.WHERE[f.id];
      save(F.hear(F.hear(rec, 'card-' + f.id, s.year), 'card-' + s.id, s.year));   // one card is enough for one morning
      show({ kicker: s.name + ' ' + s.dayOf, title: f.name, body: [p(f.blurb), p('Find ' + nameOf(f.keeper) + ' in ' + where.place + '.')] });
      return;
    }
    const key = 'card-' + s.id;
    if (d === 1 || F.heardIt(rec, key, s.year)) return;   // the very first morning has enough going on
    save(F.hear(rec, key, s.year));
    const season = Sn.season(s.id);
    show({ kicker: season.term, title: season.name, body: [p(season.science)] });
  }

  ns.festivalsUI = { talk: talk, aside: aside, arrive: arrive };
  setInterval(arrive, 1000);
})();
