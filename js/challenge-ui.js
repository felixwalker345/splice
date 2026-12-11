/*
 * Splice: the challenge panel. Chaos mode, speedruns, personal bests, and the parts
 * album. Everything that touches the DOM or storage for those lives here; the rules
 * live in js/chaos.js and js/challenges.js, which are pure and tested.
 *
 * It follows the game through the small hook seam app.js offers on Splice.app, and
 * keeps its own record under its own storage key, so it never edits the main save.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns.app;
  const engine = ns.engine;
  const parts = ns.parts;
  const lessons = ns.lessons;
  const chaos = ns.chaos;
  const challenges = ns.challenges;
  const audio = ns.audio;
  if (!app || !chaos || !challenges) return;

  const { CONSTANTS, getPart } = parts;
  const STORAGE_KEY = 'splice.challenges.v1';
  const SANDBOX_ID = 0; /* the free build: never scored, so it never records anything */

  /* ------------------------------------------------------------------ state */

  let record = challenges.sanitise(null);
  let attempt = null; /* the attempt at the level in play */
  let timed = false; /* true while a speedrun is on the clock */
  let ticker = null;
  let pending = null; /* the chaos event set for the run in progress, and its calm twin */
  let bannerTimers = [];

  function load() {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      record = challenges.sanitise(raw ? JSON.parse(raw) : null);
    } catch (e) {
      record = challenges.sanitise(null);
    }
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Storage can be full or switched off. Play carries on, it just does not stick. */
    }
  }

  function now() {
    return globalThis.performance ? globalThis.performance.now() : Date.now();
  }

  function reducedMotion() {
    return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function scored(level) {
    return !!level && level.id !== SANDBOX_ID;
  }

  /* ---------------------------------------------------------------- the dom */

  const el = {};
  function grab() {
    for (const id of [
      'challenges', 'chaos-toggle', 'chaos-survived', 'speedrun', 'speedrun-time',
      'bests', 'album-open', 'album-count', 'album', 'album-grid', 'album-close',
      'album-rules', 'cell-panel',
    ]) {
      el[id] = document.getElementById(id);
    }
  }

  function render() {
    renderChaos();
    renderSpeedrun();
    renderBests();
    renderAlbumCount();
  }

  function renderChaos() {
    const on = record.chaosOn;
    el['chaos-toggle'].setAttribute('aria-pressed', on ? 'true' : 'false');
    el['chaos-toggle'].classList.toggle('is-on', on);
    el['chaos-toggle'].textContent = on ? 'Chaos on' : 'Chaos off';

    const host = el['chaos-survived'];
    host.textContent = '';
    for (const event of chaos.EVENTS) {
      const li = document.createElement('li');
      const done = !!record.survived[event.id];
      li.className = done ? 'is-earned' : '';
      li.title = event.desc;
      const mark = document.createElement('span');
      mark.className = 'chaos-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = event.mark;
      const name = document.createElement('span');
      name.textContent = event.name;
      li.appendChild(mark);
      li.appendChild(name);
      li.setAttribute('aria-label', event.name + (done ? ', survived' : ', not survived yet') + '. ' + event.desc);
      host.appendChild(li);
    }
  }

  function renderSpeedrun() {
    const level = app.level();
    el.speedrun.disabled = !scored(level);
    el.speedrun.textContent = timed ? 'Restart speedrun' : 'Start speedrun';
    el['speedrun-time'].classList.toggle('is-live', timed);
    if (timed && attempt) {
      el['speedrun-time'].textContent = challenges.formatTime(now() - attempt.startedAt);
    } else if (attempt && attempt.cleared && typeof attempt.cleared.ms === 'number') {
      el['speedrun-time'].textContent = challenges.formatTime(attempt.cleared.ms);
    } else {
      el['speedrun-time'].textContent = '0:00.0';
    }
  }

  function renderBests() {
    const level = app.level();
    const best = (level && record.bests[level.id]) || {};
    const host = el.bests;
    host.textContent = '';
    if (!scored(level)) {
      const p = document.createElement('p');
      p.className = 'hint-line';
      p.textContent = 'The free build keeps no records.';
      host.appendChild(p);
      return;
    }
    const rows = [
      ['Fastest clear', typeof best.ms === 'number' ? challenges.formatTime(best.ms) : 'not yet'],
      ['Fewest blocks', typeof best.parts === 'number' ? String(best.parts) : 'not yet'],
    ];
    for (const row of rows) {
      const dt = document.createElement('dt');
      dt.textContent = row[0];
      const dd = document.createElement('dd');
      dd.textContent = row[1];
      host.appendChild(dt);
      host.appendChild(dd);
    }
  }

  function renderAlbumCount() {
    const have = challenges.COLLECTABLES.filter(function (id) { return record.album[id]; }).length;
    el['album-count'].textContent = have + ' of ' + challenges.COLLECTABLES.length;
  }

  function renderAlbum() {
    const host = el['album-grid'];
    host.textContent = '';
    for (const id of challenges.COLLECTABLES) {
      const part = getPart(id);
      const owned = !!record.album[id];
      const card = document.createElement('li');
      card.className = 'album-card album-' + part.type + (owned ? ' is-owned' : '');
      if (owned && part.colour) card.dataset.colour = part.colour;

      const rarity = document.createElement('span');
      rarity.className = 'album-rarity';
      rarity.textContent = part.rarity;
      const name = document.createElement('span');
      name.className = 'album-name';
      name.textContent = owned ? part.plain : '? ? ?';
      const lab = document.createElement('span');
      lab.className = 'album-lab';
      lab.textContent = owned ? part.lab : 'not found yet';
      const desc = document.createElement('span');
      desc.className = 'album-desc';
      desc.textContent = owned ? part.desc : 'A ' + kindOf(part) + ' still out there.';

      card.appendChild(rarity);
      card.appendChild(name);
      card.appendChild(lab);
      card.appendChild(desc);
      card.setAttribute(
        'aria-label',
        owned ? part.plain + ', ' + part.lab + ', ' + part.rarity + '. ' + part.desc
              : 'Not found yet, a ' + part.rarity + ' ' + kindOf(part) + '.'
      );
      host.appendChild(card);
    }
    el['album-rules'].textContent =
      challenges.DROP_RULES.threeStars + ' ' + challenges.DROP_RULES.chaos;
  }

  function kindOf(part) {
    return { promoter: 'starter', rbs: 'Start here block', cds: 'recipe', terminator: 'stopper' }[part.type];
  }

  /* -------------------------------------------------------------- attempts */

  function startAttempt(isTimed) {
    const level = app.level();
    attempt = challenges.newAttempt(level ? level.id : null, now());
    setTimed(isTimed && scored(level));
  }

  function setTimed(on) {
    timed = on;
    if (ticker !== null) {
      globalThis.clearInterval(ticker);
      ticker = null;
    }
    if (timed) {
      ticker = globalThis.setInterval(renderSpeedrun, 100);
    }
    renderSpeedrun();
  }

  /* ------------------------------------------------------------------ chaos */

  /*
   * Asked by app.js just before every run. With chaos on, a level in play, and a calm
   * run that has something glowing to lose, pick a surprise and hand its events over.
   */
  function simOptions(req) {
    pending = null;
    if (!record.chaosOn || !scored(req.level)) return null;
    const calm = engine.simulate(req.construct, { chemicals: req.chemicals });
    if (!chaos.litReporters(calm, CONSTANTS.onAbove).length) return null;
    const event = chaos.pick(Math.random);
    pending = { event: event, calm: calm };
    return { events: chaos.simEvents(event) };
  }

  /* The event's banner over the cell, timed to the animation's clock. */
  function showBanner(event) {
    for (const t of bannerTimers) globalThis.clearTimeout(t);
    bannerTimers = [];
    let banner = document.getElementById('chaos-banner');
    if (!banner) {
      banner = document.createElement('p');
      banner.id = 'chaos-banner';
      banner.className = 'chaos-banner';
      banner.setAttribute('aria-hidden', 'true');
      el['cell-panel'].appendChild(banner);
    }
    banner.textContent = event.mark + ' ' + event.warn;
    banner.dataset.event = event.id;
    banner.classList.remove('is-live');
    const total = app.animationMs();
    if (!total) return; /* reduced motion: the message line says it all */
    const at = (event.from / CONSTANTS.tEnd) * total;
    const until = (event.to / CONSTANTS.tEnd) * total;
    bannerTimers.push(globalThis.setTimeout(function () {
      banner.classList.add('is-live');
      el['cell-panel'].classList.add('is-chaos');
      /* A jolt as it strikes, and a 'splice:fx' event so sound can join in. */
      if (ns.pixel && typeof ns.pixel.shake === 'function' && !reducedMotion()) {
        ns.pixel.shake(document.getElementById('app'), 2);
      }
      document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'chaos', event: event.id } }));
    }, at));
    bannerTimers.push(globalThis.setTimeout(function () {
      banner.classList.remove('is-live');
      el['cell-panel'].classList.remove('is-chaos');
    }, until));
  }

  function chaosLines(payload) {
    const lines = [];
    if (!pending || !payload.result) {
      pending = null;
      return lines;
    }
    const event = pending.event;
    const verdict = chaos.judge(pending.calm, payload.result, CONSTANTS.onAbove);
    pending = null;
    showBanner(event);

    lines.push({
      kind: 'warning',
      mark: event.mark,
      text: event.warn + ' ' + event.desc + ' It struck at ' + event.from + ' minutes.',
    });
    const summary = verdict.lit.map(function (name) {
      const l = verdict.levels[name];
      return name + ' fell to ' + Math.round(l.low) + ' AU and ended at ' + Math.round(l.chaos) +
        ' AU, against ' + Math.round(l.calm) + ' AU on a calm day';
    }).join('; ');
    if (verdict.survived) {
      const first = !record.survived[event.id];
      record.survived[event.id] = true;
      lines.push({
        kind: 'good',
        mark: '✓',
        text: 'Your circuit survived the ' + event.name.toLowerCase() + '. ' + summary + '.' +
          (first ? ' First time through this one.' : ''),
      });
      if (first && chaos.allSurvived(record.survived) && !record.drops.chaos) {
        const found = giveDrop('chaos');
        if (found) lines.push(found);
      }
    } else {
      lines.push({
        kind: 'error',
        mark: '✗',
        text: 'The ' + event.name.toLowerCase() + ' put the lights out. ' + summary +
          '. A stronger starter or Start here block leaves more to spare.',
      });
    }
    save();
    renderChaos();
    return lines;
  }

  /* ------------------------------------------------------------------ album */

  /* Hand over the next collectable for a source, once per source. Returns a line. */
  function giveDrop(source) {
    if (record.drops[source]) return null;
    const id = challenges.drop(record.album, Math.random);
    if (!id) return null;
    record.album[id] = true;
    record.drops[source] = id;
    save();
    app.refreshUnlocked();
    renderAlbumCount();
    el['album-open'].classList.add('is-new');
    const part = getPart(id);
    return {
      kind: 'good',
      mark: '❖',
      text: 'Rare part found: ' + part.plain + ' (' + part.lab + '), ' + part.rarity +
        '. It is in your palette now, and in your parts album.',
    };
  }

  /* ------------------------------------------------------------- run hook */

  function onRun(payload) {
    const lines = chaosLines(payload);
    const level = payload.level;
    if (!scored(level) || !payload.result) return lines;

    if (!attempt || attempt.levelId !== level.id) startAttempt(false);
    const step = challenges.recordRun(attempt, level, payload.ctx);
    if (step.justCleared) {
      const clear = { parts: attempt.cleared.parts };
      if (timed) {
        clear.ms = now() - attempt.startedAt;
        attempt.cleared.ms = clear.ms;
      }
      const wasTimed = timed;
      setTimed(false);
      const best = challenges.recordBest(record.bests, level.id, clear);
      record.bests = best.bests;
      save();
      if (wasTimed) {
        lines.push({
          kind: 'good',
          mark: '⏱',
          text: 'Speedrun clear in ' + challenges.formatTime(clear.ms) + '.' +
            (best.newTime && !best.firstTime ? ' A new personal best!' : best.firstTime ? ' Your first timed clear.' : ''),
        });
      }
      if (best.newParts && !best.firstParts) {
        lines.push({
          kind: 'good',
          mark: '▣',
          text: 'Fewest blocks: a clear with only ' + clear.parts + ' blocks, your best yet here.',
        });
      }
      renderBests();
    }

    if (challenges.reachedThree(payload.outcome, lessons.STARS_PER_LESSON)) {
      const found = giveDrop('level:' + level.id);
      if (found) lines.push(found);
    }
    return lines;
  }

  /* ------------------------------------------------------------------- wire */

  function wire() {
    el['chaos-toggle'].addEventListener('click', function () {
      record.chaosOn = !record.chaosOn;
      save();
      if (audio) audio.play('press');
      renderChaos();
    });

    el.speedrun.addEventListener('click', function () {
      if (!scored(app.level())) return;
      if (audio) audio.play('press');
      app.restartLevel();
      startAttempt(true);
    });

    el['album-open'].addEventListener('click', function () {
      el['album-open'].classList.remove('is-new');
      renderAlbum();
      if (typeof el.album.showModal === 'function') el.album.showModal();
      else el.album.setAttribute('open', '');
    });
    el['album-close'].addEventListener('click', function () {
      if (typeof el.album.close === 'function') el.album.close();
      else el.album.removeAttribute('open');
    });

    app.on('run', onRun);
    app.on('level', function () {
      startAttempt(false);
      renderBests();
    });
    app.setSimOptions(simOptions);
    app.setExtraUnlocked(function () {
      return challenges.COLLECTABLES.filter(function (id) { return record.album[id]; });
    });
  }

  function init() {
    grab();
    if (!el.challenges) return;
    load();
    wire();
    startAttempt(false);
    app.refreshUnlocked();
    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
