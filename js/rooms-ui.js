/*
 * Splice: the rooms of the lab, on screen.
 *
 * js/rooms.js says which rank opens which room, what is in it and what Professor Ode
 * says when she hands over the key. This file draws all that: the corridor door on the
 * wall, the rooms behind it (open ones you can walk into, later ones shown locked with
 * the rank that opens them), and the promotion scene itself, beat by beat.
 *
 * Nothing here is load-bearing for the game: if a module it leans on is missing, the
 * door simply does less. Browser only.
 */
(function (root) {
  'use strict';

  const doc = root.document;
  if (!doc) return;

  const Splice = (root.Splice = root.Splice || {});

  function mod(name) { return Splice[name] || null; }

  function el(tag, cls, text) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function button(label, cls, run) {
    const b = el('button', cls || 'btn btn-quiet', label);
    b.type = 'button';
    b.addEventListener('click', run);
    return b;
  }

  function xp() {
    const app = mod('app');
    return app && typeof app.xp === 'function' ? app.xp() : 0;
  }

  function perks() {
    const rooms = mod('rooms');
    return rooms ? rooms.perksFor(xp()) : {};
  }

  /* A room's picture, painted from the drawing js/lab.js owns. */
  function art(name, label) {
    const lab = mod('lab');
    const canvas = el('canvas', 'room-art');
    canvas.width = 48;
    canvas.height = 30;
    if (label) canvas.setAttribute('aria-label', label);
    else canvas.setAttribute('aria-hidden', 'true');
    if (lab && lab.PROPS && lab.PROPS[name] && typeof lab.paint === 'function') {
      try {
        lab.paint(canvas, lab.PROPS[name]());
      } catch (e) {
        /* A picture is never worth breaking the room over. */
      }
    }
    return canvas;
  }

  /* ------------------------------------------------------- what is in a room */

  function stored(key) {
    try {
      return root.localStorage ? root.localStorage.getItem(key) : null;
    } catch (e) {
      return null;
    }
  }

  /* How full the shelf is, and how much room this rank has earned it. */
  function shelfInside(host) {
    const shelf = mod('shelf');
    if (!shelf) return;
    const held = shelf.parse(stored(shelf.STORAGE_KEY)).length;
    const limit = shelf.LIMIT + (perks().keepSlots || 0);
    host.appendChild(el('p', 'room-count', held + ' of ' + limit + ' kept constructs on it.'));
    host.appendChild(el('p', 'hint-line',
      'The corner bench held ' + shelf.LIMIT + '. The oldest still falls off the end.'));
  }

  function cassetteInside(host) {
    const editor = mod('editor');
    if (!editor) return;
    const held = editor.readCassettes(stored(editor.STORAGE_KEY)).length;
    const limit = editor.CASSETTE_LIMIT + (perks().cassetteSlots || 0);
    host.appendChild(el('p', 'room-count', held + ' of ' + limit + ' cassettes in the boxes.'));
    host.appendChild(el('p', 'hint-line',
      'The drawer on the bench took ' + editor.CASSETTE_LIMIT + '. These keep for years.'));
  }

  /* The highest level the player has been to, so the lectern holds the right pages. */
  function reached() {
    const app = mod('app');
    let top = 1;
    if (app && typeof app.level === 'function') {
      const level = app.level();
      if (level && typeof level.id === 'number') top = Math.max(top, level.id);
    }
    if (app && typeof app.stars === 'function') {
      for (const id of Object.keys(app.stars())) top = Math.max(top, Number(id) || 0);
    }
    return top;
  }

  /* Every briefing you have been given, to read again. */
  function lecternInside(host) {
    const story = mod('story');
    if (!story || typeof story.briefingsThrough !== 'function') return;
    const list = story.briefingsThrough(reached());
    if (!list.length) {
      host.appendChild(el('p', 'hint-line', 'Nothing has been explained to you yet.'));
      return;
    }
    const ul = el('ul', 'room-briefings');
    for (const brief of list) {
      const li = el('li');
      li.appendChild(el('span', 'room-brief-title', brief.title));
      li.appendChild(el('span', 'room-brief-text', brief.text));
      if (brief.lab && typeof Splice.openLabBook === 'function') {
        li.appendChild(button('Read more', 'btn btn-quiet btn-small', function () {
          Splice.openLabBook(brief.lab);
        }));
      }
      ul.appendChild(li);
    }
    host.appendChild(ul);
  }

  /* A tank with your last creature growing in it. */
  function cultureInside(host) {
    const view = mod('creatureView');
    const app = mod('app');
    if (!view || typeof view.mountDish !== 'function') {
      host.appendChild(el('p', 'hint-line', 'The tanks are turning. Nothing is in them yet.'));
      return;
    }
    const bench = app && typeof app.bench === 'function' ? app.bench() : null;
    const wrap = el('div', 'room-dish');
    host.appendChild(wrap);
    try {
      view.mountDish(wrap, bench ? { construct: bench.construct, chemicals: bench.chemicals } : {});
    } catch (e) {
      wrap.appendChild(el('p', 'hint-line', 'That tank is being cleaned.'));
    }
  }

  /* The climb, on the office wall: every rank, and the scene that handed it over. */
  function archiveInside(host) {
    const ranks = mod('ranks');
    const rooms = mod('rooms');
    if (!ranks) return;
    const have = xp();
    const ul = el('ul', 'room-archive');
    for (const rank of ranks.RANKS) {
      const held = have >= rank.at;
      const li = el('li', held ? 'archive-row is-held' : 'archive-row');
      li.appendChild(el('span', 'archive-rank', rank.name));
      li.appendChild(el('span', 'archive-at', rank.at + ' XP'));
      li.appendChild(el('span', 'archive-blurb', rank.blurb));
      if (held && rooms && rooms.sceneFor(rank.id)) {
        li.appendChild(button('The scene again', 'btn btn-quiet btn-small', function () {
          playScene(rank.id);
        }));
      }
      ul.appendChild(li);
    }
    host.appendChild(ul);
  }

  const INSIDE = {
    'own-bench': shelfInside,
    'cold-room': cassetteInside,
    'teaching-room': lecternInside,
    'culture-room': cultureInside,
    'corner-office': archiveInside,
  };

  /* ------------------------------------------------------------- the wall */

  function dialog() { return doc.getElementById('rooms-dialog'); }
  function body() { return doc.getElementById('rooms-body'); }

  function renderWall() {
    const rooms = mod('rooms');
    const host = body();
    if (!rooms || !host) return;
    host.textContent = '';

    const have = xp();
    const next = rooms.nextRoom(have);
    const lead = el('p', 'hint-line', next
      ? next.toGo + ' XP to ' + next.room.name.toLowerCase() + '.'
      : 'Every door in the corridor is yours.');
    host.appendChild(lead);

    const list = el('ul', 'rooms-list');
    for (const row of rooms.roomsFor(have)) {
      const room = row.room;
      const li = el('li', row.open ? 'room-card is-open' : 'room-card');
      li.appendChild(art(room.art, room.name));
      const text = el('div', 'room-text');
      text.appendChild(el('h4', 'room-name', room.name));
      text.appendChild(el('p', 'room-blurb', room.blurb));
      if (row.open) {
        const holds = el('ul', 'room-holds');
        for (const line of room.holds) holds.appendChild(el('li', null, line));
        text.appendChild(holds);
        text.appendChild(button('Look inside', 'btn', function () { renderInside(room.id); }));
      } else {
        text.appendChild(el('p', 'room-locked',
          'Locked. ' + room.rankName + ', at ' + room.at + ' XP.'));
      }
      li.appendChild(text);
      li.setAttribute('aria-label', room.name + '. ' +
        (row.open ? 'Yours. ' : 'Locked until ' + room.rankName + '. ') + room.blurb);
      list.appendChild(li);
    }
    host.appendChild(list);
  }

  function renderInside(id) {
    const rooms = mod('rooms');
    const host = body();
    if (!rooms || !host) return;
    const room = rooms.roomById(id);
    if (!room) return;
    host.textContent = '';
    host.appendChild(button('← All the rooms', 'btn btn-quiet', renderWall));
    const head = el('div', 'room-inside-head');
    head.appendChild(art(room.art, room.name));
    const text = el('div', 'room-text');
    text.appendChild(el('h4', 'room-name', room.name));
    text.appendChild(el('p', 'room-blurb', room.blurb));
    const holds = el('ul', 'room-holds');
    for (const line of room.holds) holds.appendChild(el('li', null, line));
    text.appendChild(holds);
    head.appendChild(text);
    host.appendChild(head);
    const inside = el('div', 'room-inside');
    host.appendChild(inside);
    const fill = INSIDE[room.id];
    if (fill) fill(inside);
  }

  function openWall(id) {
    const d = dialog();
    if (!d) return;
    if (id) renderInside(id);
    else renderWall();
    if (typeof d.showModal === 'function' && !d.open) d.showModal();
  }

  /* ------------------------------------------------------- the promotion scene */

  /*
   * A scene is the professor's lines, one at a time, and then the door. It uses the
   * lab's own pop-up box, so it looks like every other thing that interrupts you.
   */
  function playScene(rankId) {
    const rooms = mod('rooms');
    const lab = mod('lab');
    if (!rooms || !lab || typeof lab.show !== 'function') return;
    const scene = rooms.sceneFor(rankId);
    if (!scene) return;
    const audio = mod('audio');
    if (audio && typeof audio.cue === 'function' && !audio.cue('unlock')) audio.play('success');

    function beat(i) {
      const line = scene.beats[i];
      const lines = el('div', 'scene-lines');
      lines.appendChild(el('p', 'scene-line', line));
      const actions = [];
      if (i + 1 < scene.beats.length) {
        actions.push({ label: 'Go on', primary: true, run: function () { beat(i + 1); } });
      } else {
        actions.push({
          label: 'Look inside',
          primary: true,
          run: function () { openWall(scene.room.id); },
        });
        actions.push({ label: 'Later' });
      }
      lab.show({
        kind: 'scene',
        kicker: 'Promoted to ' + scene.rankName,
        title: scene.room.name,
        body: [art(scene.room.art, scene.room.name), lines],
        actions: actions,
      });
    }

    beat(0);
  }

  /*
   * A run that promotes you plays its scene. The lab's pop-up box queues anything
   * raised while another box is up, so the scene waits its turn behind the result
   * card on its own.
   */
  doc.addEventListener('splice:result', function (event) {
    const rooms = mod('rooms');
    const detail = event.detail || {};
    if (!rooms) return;
    const promotion = rooms.promotionFor(detail.xpBefore, detail.xpAfter);
    if (!promotion) return;
    /* The professor hands it over herself, which is a thing you did together. */
    const seam = globalThis.Splice && globalThis.Splice.friendship;
    const friends = globalThis.Splice && globalThis.Splice.friends;
    if (seam && typeof seam.note === 'function') {
      try {
        seam.note('ode', (friends && friends.WORTH && friends.WORTH.promotion) || 5,
          'the day you made ' + promotion.rankName);
      } catch (e) {
        /* The scene matters more than the bookkeeping. */
      }
    }
    playScene(promotion.rank);
  });

  /* ------------------------------------------------------------------ start */

  function init() {
    const open = doc.getElementById('rooms-open');
    const d = dialog();
    if (open && d) {
      open.addEventListener('click', function () { openWall(); });
      for (const close of d.querySelectorAll('[data-close]')) {
        close.addEventListener('click', function () { d.close(); });
      }
      d.addEventListener('click', function (event) { if (event.target === d) d.close(); });
    }
    /* The door shows the next rank, so a glance at the wall says what is coming. */
    syncLabel();
    doc.addEventListener('splice:run', syncLabel);
    doc.addEventListener('splice:award', syncLabel);
  }

  function syncLabel() {
    const rooms = mod('rooms');
    const label = doc.getElementById('rooms-prop-label');
    if (!rooms || !label) return;
    const open = rooms.openRooms(xp()).length;
    label.textContent = 'Rooms ' + open + '/' + rooms.ROOMS.length;
  }

  Splice.roomsUI = {
    open: openWall,
    scene: playScene,
    refresh: function () { if (dialog() && dialog().open) renderWall(); },
  };

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof globalThis !== 'undefined' ? globalThis : this);
