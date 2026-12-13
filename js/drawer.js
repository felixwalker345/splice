/*
 * The parts drawer, browsed by role (Felix, 2026-12-13).
 *
 * Each tab is one job a part does in a gene, and opens with that job's big idea
 * before any single part. Only roles you own a part in get a tab, and only the open
 * tab's parts are in the page, so the number keys 1-9 always mean what you can see.
 * After each change the drawer opens on the role the construct needs next (a Start
 * wants a Volume, a Volume wants a Make...), and a click on a tab still wins until
 * the construct moves on. Picking a part lights its place in Start-Volume-Make-Stop.
 *
 * app.js builds the part buttons and hands them over; this file only lays them out.
 */
(function () {
  'use strict';

  const ROLES = Object.freeze([
    { id: 'start', label: 'Start', theme: 'Where the cell begins reading.', glyph: 'promoter' },
    { id: 'volume', label: 'Volume', theme: 'How much it makes from each read.', glyph: 'rbs' },
    { id: 'make', label: 'Make', theme: 'What the cell builds once it reads this far.', glyph: 'cds' },
    { id: 'stop', label: 'Stop', theme: 'Where the reading ends.', glyph: 'terminator' },
    { id: 'switch', label: 'Switch', theme: 'A start that waits for a signal.', glyph: 'promoter' },
    { id: 'extra', label: 'Extras', theme: 'Small pieces that change how DNA behaves.', glyph: 'site' },
  ]);

  /* Where each role sits on the four-step rail. Switches start a gene; extras sit nowhere. */
  const RAIL = Object.freeze({ start: 0, switch: 0, volume: 1, make: 2, stop: 3 });
  const RAIL_LABELS = ['Start', 'Volume', 'Make', 'Stop'];
  const NEXT = Object.freeze({ start: 'volume', switch: 'volume', volume: 'make', make: 'stop', stop: 'start' });

  function roleOf(part) {
    if (!part) return null;
    switch (part.type) {
      case 'promoter':
        return part.regulation && part.regulation.kind !== 'constitutive' ? 'switch' : 'start';
      case 'rbs': case 'tune': return 'volume';
      case 'cds': case 'guide': case 'tag': return 'make';
      case 'terminator': return 'stop';
      default: return 'extra';
    }
  }

  /* The role wanted after the block before the marker: a fresh gene wants a Start. */
  function nextRole(before) {
    const role = roleOf(before);
    return role ? (NEXT[role] || 'start') : 'start';
  }

  /*
   * Late levels put seven Always-on promoters or six Switch, needs ... promoters in
   * one tab, and the tiles read as a wall of the same words with the difference
   * clipped off the bottom. So a name is split: the family ("Always-on") becomes a
   * heading over the group, and the tile keeps only what tells it from its siblings.
   *
   * A name splits at its first comma or colon. A family of one keeps its whole name,
   * because a heading over a single tile says nothing. Lab names (J23119) have no
   * family, so switching to lab words simply leaves the names alone.
   */
  function familyOf(name) {
    const cut = String(name || '').search(/[,:]/);
    if (cut <= 0) return null;
    const head = name.slice(0, cut).trim();
    const tail = name.slice(cut + 1).trim();
    return head && tail ? { head: head, tail: tail } : null;
  }

  function groupNames(names) {
    const order = [];
    const counts = new Map();
    for (const name of names) {
      const split = familyOf(name);
      const head = split ? split.head : null;
      if (!counts.has(head)) { counts.set(head, 0); order.push(head); }
      counts.set(head, counts.get(head) + 1);
    }
    return names.map(function (name) {
      const split = familyOf(name);
      const head = split ? split.head : null;
      if (!split || counts.get(head) < 2) return { head: null, label: name };
      /* "Volume, strong" under a Volume heading reads as "Strong". */
      return { head: head, label: split.tail.charAt(0).toUpperCase() + split.tail.slice(1) };
    });
  }

  let open = null;      // the tab showing
  let followKey = null; // the construct state the drawer last followed
  let shownLevel = null;
  let holdNew = false;  // stay on the new parts until the player picks something

  /*
   * items: [{ part, button }] for every part in hand, in drawer order.
   * opts: { before: the part before the marker, key: a string that changes with the
   *         construct or the marker, glyph(type): an svg element }
   * Returns the element cassettes (or anything else) can be added under.
   */
  function layout(host, items, opts) {
    const doc = host.ownerDocument;
    const make = function (tag, cls, text) {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    };

    const byRole = new Map();
    for (const item of items) {
      const role = roleOf(item.part);
      if (!byRole.has(role)) byRole.set(role, []);
      byRole.get(role).push(item);
    }
    const shown = ROLES.filter(function (r) { return byRole.has(r.id); });

    /* A new level opens on its new parts, if it has any; after that, follow the build. */
    const fresh = items.find(function (item) { return item.button.classList.contains('is-new'); });
    for (const item of items) item.button.addEventListener('pointerdown', function () { holdNew = false; });
    if (opts.level !== shownLevel) {
      shownLevel = opts.level;
      followKey = opts.key;
      open = fresh ? roleOf(fresh.part) : nextRole(opts.before);
      holdNew = !!fresh;      // a level's starting construct loading in must not pull it away
    } else if (opts.key !== followKey) {
      followKey = opts.key;
      const want = nextRole(opts.before);
      if (!holdNew && byRole.has(want)) open = want;
    }
    if (!byRole.has(open)) open = shown.length ? shown[0].id : null;

    const tabs = make('div', 'drawer-tabs');
    tabs.setAttribute('role', 'tablist');
    /* Six tabs across a 220 px column leave icons too small to read, so past three
       they wrap onto a second row and each tab is wide enough to carry its word. */
    tabs.style.setProperty('--tabs', String(Math.min(shown.length || 1, 3)));
    for (const role of shown) {
      const tab = make('button', 'drawer-tab');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(role.id === open));
      tab.dataset.role = role.id;
      if (opts.glyph) tab.appendChild(opts.glyph(role.glyph));
      tab.appendChild(make('span', 'drawer-tab-label', role.label));
      tab.title = role.label;
      if (byRole.get(role.id).some(function (item) { return item.button.classList.contains('is-new'); })) {
        tab.classList.add('has-new');
      }
      tab.addEventListener('click', function () {
        open = role.id;
        holdNew = false;
        if (opts.redraw) opts.redraw();
      });
      tabs.appendChild(tab);
    }

    const current = ROLES.find(function (r) { return r.id === open; });
    const theme = make('div', 'drawer-theme');
    if (current) {
      theme.dataset.role = current.id;
      theme.appendChild(make('b', null, current.label));
      theme.appendChild(make('span', null, current.theme));
    }

    const body = make('div', 'drawer-body');
    const here = byRole.get(open) || [];
    const names = here.map(function (item) {
      const big = item.button.querySelector('.name-big');
      return (big && big.textContent) || item.name || item.part.plain;
    });
    const groups = groupNames(names);
    let grid = null;
    let heading = undefined;
    here.forEach(function (item, i) {
      const group = groups[i];
      const big = item.button.querySelector('.name-big');
      if (big) big.textContent = group.label;
      if (group.head !== heading) {
        heading = group.head;
        const box = make('div', 'part-group');
        if (group.head) box.appendChild(make('h3', null, group.head));
        grid = make('div', 'drawer-grid');
        box.appendChild(grid);
        body.appendChild(box);
      }
      grid.appendChild(item.button);
    });

    const card = make('div', 'drawer-card');
    const rail = make('div', 'drawer-rail');
    RAIL_LABELS.forEach(function (label) { rail.appendChild(make('span', null, label)); });
    const line = make('p', 'drawer-line');
    card.appendChild(rail);
    card.appendChild(line);
    const show = function (part) {
      const at = part ? RAIL[roleOf(part)] : RAIL[open];
      rail.querySelectorAll('span').forEach(function (s, i) { s.classList.toggle('is-on', i === at); });
      line.textContent = '';
      if (part) {
        line.appendChild(make('b', null, part.name + '. '));
        line.appendChild(doc.createTextNode(part.desc));
      } else {
        line.textContent = 'Pick a part to see where it goes.';
      }
    };
    for (const item of items) {
      const part = { name: item.name || item.part.plain, desc: item.part.desc, type: item.part.type,
        regulation: item.part.regulation };
      item.button.addEventListener('mouseenter', function () { show(part); });
      item.button.addEventListener('focus', function () { show(part); });
    }
    show(null);

    host.appendChild(tabs);
    host.appendChild(theme);
    host.appendChild(body);
    host.appendChild(card);

    /* Each glyph sits on its own DNA baseline; in the tabs, centre each on its own
       shape so the icons line up along one row. */
    tabs.querySelectorAll('svg').forEach(function (svg) {
      if (!svg.getBBox) return;
      try {
        const bb = svg.getBBox();
        if (bb.width && bb.height) {
          const pad = 3;
          svg.setAttribute('viewBox', [bb.x - pad, bb.y - pad, bb.width + 2 * pad, bb.height + 2 * pad].join(' '));
        }
      } catch (e) { /* not laid out (hidden drawer): keep the shared frame */ }
    });
    return body;
  }

  const api = { ROLES: ROLES, roleOf: roleOf, nextRole: nextRole, layout: layout, groupNames: groupNames,
    open: function () { return open; } };
  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.drawer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
