/*
 * Splice: registering your own part.
 *
 * From postdoc up, a lucky mutation (js/mutations.js) that has been through a whole run
 * on the bench can be registered. This measures it properly first, the same build with
 * and without the change, and offers it in a box: register it and it gets a code with
 * the player's initials (js/registry.js) and a card in the Collection's parts album.
 *
 * Touches no app.js state: it follows runs through Splice.app.on('run'), reads the lab's
 * own record for live mutations, and adds its cards to the Splice.collection seam.
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  if (!doc) return;

  const LAB_KEY = 'splice.lab.v1';
  /* Postdoc is the third rank: registering is a grown-up's job. */
  const FROM_RANK = 2;

  /* How many run reports each live mutation has been seen in, this visit. */
  const seen = Object.create(null);
  const asked = Object.create(null);

  function ns() {
    return globalThis.Splice || {};
  }

  function store() {
    return globalThis.localStorage;
  }

  function readList() {
    const reg = ns().registry;
    try {
      return reg.read(store().getItem(reg.STORAGE_KEY));
    } catch (e) {
      return [];
    }
  }

  function saveList(list) {
    const reg = ns().registry;
    try {
      store().setItem(reg.STORAGE_KEY, reg.write(list));
    } catch (e) {
      /* A full or blocked store loses the card, never the game. */
    }
  }

  function liveMutations() {
    try {
      const data = JSON.parse(store().getItem(LAB_KEY) || 'null');
      const m = ns().mutations;
      return m ? m.sanitise(data && data.mutations).live : [];
    } catch (e) {
      return [];
    }
  }

  function nameOf(id) {
    const parts = ns().parts;
    const app = ns().app;
    const part = parts && parts.getPart(id);
    if (!part) return id;
    return app && app.naming && app.naming() === 'lab' ? part.lab : part.plain;
  }

  function rankHigh() {
    const ranks = ns().ranks;
    const app = ns().app;
    if (!ranks || !app || !app.xp) return true;
    return ranks.rankFor(app.xp()).index >= FROM_RANK;
  }

  function playerName() {
    const profiles = ns().profiles;
    try {
      const me = profiles && profiles.active(store());
      return (me && me.name) || '';
    } catch (e) {
      return '';
    }
  }

  /* The first reporter the build makes, which is what the readings strip watches too. */
  function reporterIn(construct) {
    const parts = ns().parts;
    for (const id of construct) {
      const part = parts.getPart(id);
      if (part && part.reporter) return part.protein;
    }
    return null;
  }

  /*
   * Measure the find: the same build, same dish, with and without this one change.
   * Returns { plain, tuned } in AU, or null when there is no reporter to read.
   */
  function characterise(construct, mutation, factor) {
    const engine = ns().engine;
    const app = ns().app;
    const protein = reporterIn(construct);
    if (!engine || !protein) return null;
    const bench = (app && app.bench && app.bench()) || {};
    const lesson = (app && app.level && app.level()) || {};
    const base = {
      chemicals: Object.assign({}, bench.chemicals),
      environment: Object.assign({}, bench.environment),
    };
    if (typeof lesson.tEnd === 'number') base.tEnd = lesson.tEnd;
    const tunedOpts = Object.assign({}, base, { mutations: {} });
    tunedOpts.mutations[mutation.index] = factor;
    try {
      const plain = engine.simulate(construct, base).final[protein] || 0;
      const tuned = engine.simulate(construct, tunedOpts).final[protein] || 0;
      return { plain: plain, tuned: tuned };
    } catch (e) {
      return null;
    }
  }

  function offer(construct, mutation, kind, reading) {
    const reg = ns().registry;
    const lab = ns().lab;
    const app = ns().app;
    const audio = ns().audio;
    if (!lab || !lab.show) return;
    const part = ns().parts.getPart(mutation.partId);
    const by = playerName();
    const code = reg.nextCode(readList(), by);
    const line = doc.createElement('p');
    line.className = 'register-line';
    line.textContent = nameOf(mutation.partId) + ': ' + Math.round(reading.tuned) + ' AU. Plain: ' +
      Math.round(reading.plain) + ' AU.';
    const wait = (app && app.animationMs ? app.animationMs() : 0) + 500;
    globalThis.setTimeout(function () {
      lab.show({
        kind: 'result',
        kicker: 'A lucky letter, measured',
        title: 'Register it as ' + code + '?',
        body: [line],
        actions: [
          {
            label: 'Register it',
            primary: true,
            run: function () {
              const out = reg.register(readList(), {
                parent: mutation.partId, type: part ? part.type : '', kind: kind.id,
                factor: kind.factor, plain: reading.plain, tuned: reading.tuned,
                by: by, at: new Date().toISOString().slice(0, 10),
              });
              if (!out.entry) return;
              saveList(out.list);
              refresh();
              if (audio && !(audio.cue && audio.cue('unlock')) && audio.play) audio.play('success');
              doc.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'unlock', event: 'registered' } }));
              doc.dispatchEvent(new CustomEvent('splice:collection', { detail: { registered: out.entry.code } }));
              lab.toast('Registered ' + out.entry.code, 'It is in your parts drawer now.');
            },
          },
          { label: 'Not now' },
        ],
      });
    }, wait);
  }

  function onRun(payload) {
    const reg = ns().registry;
    const m = ns().mutations;
    if (!reg || !m || !payload || !payload.result || !payload.construct) return;
    const live = liveMutations();
    const now = Object.create(null);
    for (const mut of live) {
      const kind = m.kindById(mut.kind);
      if (!kind || !kind.good) continue;
      const key = mut.index + ':' + mut.partId + ':' + mut.kind;
      now[key] = (seen[key] || 0) + 1;
      /* Seen twice: it was there for the whole of this run, so this run measured it. */
      if (now[key] < 2 || asked[key] || !rankHigh()) continue;
      if (reg.has(readList(), mut.partId, mut.kind)) continue;
      const reading = characterise(payload.construct, mut, kind.factor);
      if (!reading || reading.tuned < reading.plain * 1.05) continue;
      asked[key] = true;
      offer(payload.construct, mut, kind, reading);
      break;
    }
    for (const key of Object.keys(seen)) delete seen[key];
    Object.assign(seen, now);
  }

  /* The Collection's parts album: the shop's rare parts, then the player's own. */
  function wireAlbum() {
    const reg = ns().registry;
    const root = ns();
    const before = root.collection && typeof root.collection.parts === 'function'
      ? root.collection.parts : null;
    root.collection = Object.assign({}, root.collection, {
      parts: function () {
        const base = before ? before() : [];
        return base.concat(readList().map(function (e) { return reg.card(e, nameOf); }));
      },
    });
  }

  /* ------------------------------------------------- the parts themselves */

  /*
   * Put every registered part on the bench: built from its parent and handed to
   * parts.addOwn, and unlocked everywhere. Done as this script loads, before the game
   * restores a saved bench, so a construct holding one is not filtered away.
   */
  function install() {
    const reg = ns().registry;
    const parts = ns().parts;
    if (!reg || !parts || !parts.addOwn) return;
    for (const e of readList()) {
      if (!parts.getPart(reg.idOf(e))) parts.addOwn(reg.partFor(e, parts.getPart(e.parent)));
    }
  }

  function ownIds() {
    const reg = ns().registry;
    const parts = ns().parts;
    return readList().map(reg.idOf).filter(function (id) { return !!parts.getPart(id); });
  }

  function refresh() {
    install();
    const app = ns().app;
    if (app && app.refreshUnlocked) app.refreshUnlocked();
  }

  /* For js/share-ui.js: what a made part is, so a share code can carry it. */
  function ownOf(id) {
    const parts = ns().parts;
    const part = parts && parts.getPart(id);
    return part && part.own ? { parent: part.parent, gain: part.gain } : null;
  }

  /* For js/share-ui.js: keep a friend's made parts. Returns { theirId: ourId }, or null. */
  function adopt(defs) {
    const reg = ns().registry;
    const parts = ns().parts;
    const map = {};
    let list = readList();
    for (const def of defs || []) {
      if (!parts.getPart(def.parent)) return null;
      const out = reg.adopt(list, def);
      if (!out.id) return null;
      list = out.list;
      map[def.id] = out.id;
    }
    saveList(list);
    refresh();
    return map;
  }

  function boot() {
    const app = ns().app;
    if (!ns().registry || !app || !app.on) return;
    app.on('run', onRun);
    wireAlbum();
  }

  if (ns().registry && ns().app && ns().app.setExtraUnlocked) {
    install();
    ns().app.setExtraUnlocked(ownIds);
    /*
     * claim(find): register a part somebody else's panel has earned, on the same shelf
     * and under the same numbering as a lucky mutation. The shaker (js/lineage-ui.js)
     * uses it for a part bred by rounds of mutagenesis and selection. find is
     * registry.register's own shape; returns the entry, or null if the shelf refused it.
     */
    ns().registryUI = {
      ownOf: ownOf,
      adopt: adopt,
      claim: function (find) {
        const reg = ns().registry;
        if (!reg || !find) return null;
        const out = reg.register(readList(), find);
        if (!out.entry) return null;
        saveList(out.list);
        refresh();
        return out.entry;
      },
    };
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
