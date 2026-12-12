/*
 * Splice: the lab panel. Visitors, the contracts board, mutations, the gear shop and
 * photo mode. Everything here touches the DOM or storage; the rules all live in the
 * pure modules it leans on:
 *
 *   js/contracts.js   the board and its judging
 *   js/mutations.js   drift in a construct left too long in the incubator
 *   js/upgrades.js    gear bought with experience
 *   js/visitors.js    Pellet the cat, and Dr Vance's wagers
 *   js/photo.js       the caption plate on a photograph
 *
 * It follows the game through the hook seam on Splice.app and keeps its own record
 * under its own key, so the main save is never touched. Coins, if another module has
 * brought a wallet to the page, are paid through it; with no wallet the rewards are
 * simply experience and parts.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice;
  const app = ns && ns.app;
  const parts = ns && ns.parts;
  const contracts = ns && ns.contracts;
  const mutations = ns && ns.mutations;
  const upgrades = ns && ns.upgrades;
  const visitors = ns && ns.visitors;
  const photo = ns && ns.photo;
  const audio = ns && ns.audio;
  if (!app || !parts || !contracts || !mutations || !upgrades || !visitors || !photo) return;

  const { CONSTANTS, getPart } = parts;
  const STORAGE_KEY = 'splice.lab.v1';
  const SANDBOX_ID = 0;

  /* ------------------------------------------------------------------ state */

  let record = blank();
  let visit = { cat: null, rival: null, runsHere: 0, settled: false, catSaid: false };
  let lastCreature = null;
  let lastRun = null;

  function blank() {
    return {
      contracts: contracts.sanitise(null),
      mutations: mutations.sanitise(null),
      upgrades: upgrades.sanitise(null),
      visitors: visitors.sanitise(null),
      frame: 'plain',
    };
  }

  function load() {
    let data = null;
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      data = raw ? JSON.parse(raw) : null;
    } catch (e) {
      data = null;
    }
    record = {
      contracts: contracts.sanitise(data && data.contracts),
      mutations: mutations.sanitise(data && data.mutations),
      upgrades: upgrades.sanitise(data && data.upgrades),
      visitors: visitors.sanitise(data && data.visitors),
      frame: (data && typeof data.frame === 'string') ? data.frame : 'plain',
    };
  }

  function save() {
    try {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    } catch (e) {
      /* Storage can be full or switched off. Play carries on, it just does not stick. */
    }
  }

  function gear() {
    return upgrades.effects(record.upgrades);
  }

  function note(id, value) {
    if (typeof app.note === 'function') app.note(id, value);
  }

  /* Coins, if some other module has put a wallet on the page. */
  function payCoins(amount, reason) {
    const wallet = globalThis.Splice && globalThis.Splice.wallet;
    if (!amount || !wallet || typeof wallet.earn !== 'function') return false;
    try {
      wallet.earn(amount, reason);
      return true;
    } catch (e) {
      return false;
    }
  }

  function scored(level) {
    return !!level && level.id !== SANDBOX_ID && !level.custom;
  }

  function plainName(id) {
    const part = getPart(id);
    return part ? part.plain : id;
  }

  /* ------------------------------------------------------------------- dom */

  const el = {};
  function grab() {
    for (const id of [
      'lab-panel', 'lab-visitors', 'lab-board', 'lab-board-note', 'lab-drift',
      'lab-gear-open', 'lab-gear', 'lab-gear-list', 'lab-gear-close', 'lab-gear-purse',
      'photo-open', 'photo', 'photo-canvas', 'photo-close', 'photo-save', 'photo-copy',
      'photo-frames', 'photo-said', 'lab-xp',
    ]) {
      el[id] = document.getElementById(id);
    }
  }

  function render() {
    renderVisitors();
    renderBoard();
    renderDrift();
    renderPurse();
  }

  function li(className, text) {
    const node = document.createElement('li');
    node.className = className;
    node.textContent = text;
    return node;
  }

  function renderVisitors() {
    const host = el['lab-visitors'];
    if (!host) return;
    host.textContent = '';
    if (visit.cat) host.appendChild(li('visitor visitor-cat', '🐈 ' + visit.cat));
    if (visit.rival) {
      const node = document.createElement('li');
      node.className = 'visitor visitor-rival' + (visit.settled ? ' is-settled' : '');
      const who = document.createElement('span');
      who.className = 'visitor-who';
      who.textContent = 'Dr Imogen Vance';
      const said = document.createElement('span');
      said.className = 'visitor-said';
      said.textContent = '“' + visit.rival.taunt + '”';
      const ask = document.createElement('span');
      ask.className = 'visitor-ask';
      ask.textContent = visit.rival.ask + ' Worth ' +
        visitors.payout(visit.rival, gear()) + ' XP.';
      node.appendChild(who);
      node.appendChild(said);
      node.appendChild(ask);
      host.appendChild(node);
    }
    if (!visit.cat && !visit.rival) {
      host.appendChild(li('visitor visitor-none hint-line', 'Nobody about. The corridor is quiet.'));
    }
  }

  function renderBoard() {
    const host = el['lab-board'];
    if (!host) return;
    host.textContent = '';
    const level = app.level();
    const reach = level && typeof level.id === 'number' && !level.custom ? level.id : 1;
    const board = contracts.boardFor(Math.max(reach, highestSeen()), record.contracts.done, gear().boardSize);
    if (!board.length) {
      host.appendChild(li('hint-line', contracts.remaining(record.contracts.done)
        ? 'Nothing pinned up yet. Clear another level and the clients will find you.'
        : 'Every job on the books delivered. The board is bare and the lab is famous.'));
    }
    const ctx = runContext();
    for (const c of board) {
      const node = document.createElement('li');
      node.className = 'contract';
      const head = document.createElement('p');
      head.className = 'contract-head';
      head.textContent = c.title;
      const client = document.createElement('p');
      client.className = 'contract-client';
      client.textContent = c.client;
      const brief = document.createElement('p');
      brief.className = 'contract-brief';
      brief.textContent = c.brief;
      const ask = document.createElement('p');
      ask.className = 'contract-ask';
      ask.textContent = 'Wants: ' + contracts.askText(c, CONSTANTS.offBelow);
      const pays = document.createElement('p');
      pays.className = 'contract-pays';
      pays.textContent = 'Pays ' + c.reward.xp + ' XP' +
        (c.reward.part ? ', and a rare part' : '') + '.';
      node.appendChild(head);
      node.appendChild(client);
      node.appendChild(brief);
      node.appendChild(ask);
      node.appendChild(pays);
      if (ctx) {
        const verdict = contracts.judge(c, ctx);
        const state = document.createElement('p');
        state.className = 'contract-state' + (verdict.met ? ' is-met' : '');
        state.textContent = verdict.met ? 'Terms met. Run it once more to deliver.' : verdict.reason;
        node.appendChild(state);
      }
      host.appendChild(node);
    }
    if (el['lab-board-note']) {
      const left = contracts.remaining(record.contracts.done);
      el['lab-board-note'].textContent = Object.keys(record.contracts.done).length +
        ' delivered, ' + left + ' still out there.';
    }
  }

  /* The highest level the player has reached, so the board does not shrink on a revisit. */
  function highestSeen() {
    let best = 1;
    const lessons = ns.lessons;
    if (!lessons) return best;
    try {
      for (const chapter of lessons.CHAPTERS) {
        for (const id of chapter.levels) {
          if (typeof id === 'number' && id > best && passed(id)) best = id + 1;
        }
      }
    } catch (e) {
      return best;
    }
    return best;
  }

  function passed(id) {
    /* The campaign's own save is the authority; read it rather than keep a copy. */
    try {
      const raw = globalThis.localStorage.getItem('splice.progress.v1');
      const data = raw ? JSON.parse(raw) : null;
      return !!(data && data.stars && data.stars[id]);
    } catch (e) {
      return false;
    }
  }

  function renderDrift() {
    const host = el['lab-drift'];
    if (!host) return;
    host.textContent = '';
    const live = mutations.sanitise(record.mutations).live;
    if (!live.length) {
      const to = mutations.runsToDrift(record.mutations, currentConstruct(), mutations.SETTLE_RUNS + gear().settleBonus);
      host.appendChild(li('hint-line', to > 0
        ? 'The cells are steady. ' + to + (to === 1 ? ' more run' : ' more runs') + ' on this exact construct before they could drift.'
        : 'These cells are old. Anything could happen on the next run.'));
      return;
    }
    for (const m of live) {
      const kind = mutations.kindById(m.kind);
      const node = li('mutation' + (kind.good ? ' is-good' : ''), mutations.describe(m, plainName));
      node.appendChild(document.createElement('br'));
      const how = document.createElement('span');
      how.className = 'mutation-how';
      how.textContent = kind.good
        ? 'Keep it and use it, or rebuild that block to be rid of it.'
        : 'Rebuild that block to fix it, or find a use for it.';
      node.appendChild(how);
      host.appendChild(node);
    }
  }

  function renderPurse() {
    const left = upgrades.available(record.upgrades, app.xp());
    if (el['lab-xp']) {
      el['lab-xp'].textContent = left + ' XP to spend, ' + upgrades.ownedCount(record.upgrades) +
        ' of ' + upgrades.UPGRADES.length + ' pieces of gear in.';
    }
    if (el['lab-gear-purse']) {
      el['lab-gear-purse'].textContent = left + ' XP to spend. Experience is never taken away: ' +
        'your rank still counts everything you have earned.';
    }
  }

  function currentConstruct() {
    return lastRun ? lastRun.construct : [];
  }

  function runContext() {
    if (!lastRun) return null;
    return lastRun.ctx;
  }

  /* ----------------------------------------------------------- the gear shop */

  function renderGear() {
    const host = el['lab-gear-list'];
    if (!host) return;
    host.textContent = '';
    const xp = app.xp();
    for (const u of upgrades.UPGRADES) {
      const offer = upgrades.offer(record.upgrades, xp, u);
      const node = document.createElement('li');
      node.className = 'gear-card' + (offer.owned ? ' is-owned' : offer.can ? ' is-open' : '');
      const mark = document.createElement('span');
      mark.className = 'gear-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = u.mark;
      const name = document.createElement('span');
      name.className = 'gear-name';
      name.textContent = u.name;
      const cost = document.createElement('span');
      cost.className = 'gear-cost';
      cost.textContent = offer.owned ? 'In the lab' : u.cost + ' XP';
      const blurb = document.createElement('span');
      blurb.className = 'gear-blurb';
      blurb.textContent = u.blurb;
      node.appendChild(mark);
      node.appendChild(name);
      node.appendChild(cost);
      node.appendChild(blurb);
      if (!offer.owned) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn' + (offer.can ? ' btn-run' : '');
        button.textContent = offer.can ? 'Buy it' : offer.why;
        button.disabled = !offer.can;
        button.addEventListener('click', function () { buy(u); });
        node.appendChild(button);
      }
      host.appendChild(node);
    }
    renderPurse();
  }

  function buy(upgrade) {
    const out = upgrades.buy(record.upgrades, app.xp(), upgrade);
    if (!out.bought) return;
    record.upgrades = out.record;
    save();
    applyGear();
    note('upgrades-bought', upgrades.ownedCount(record.upgrades));
    if (audio) audio.cue ? (audio.cue('unlock') || audio.play('success')) : audio.play('success');
    renderGear();
    render();
    app.addXp(0);
    document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'unlock' } }));
    message('good', upgrade.mark, upgrade.name + ' is in the lab. ' + upgrade.blurb);
  }

  /* Whatever the gear changes about the game, set now. */
  function applyGear() {
    const e = gear();
    if (typeof app.setAnimationScale === 'function') app.setAnimationScale(e.animationScale);
    const panel = document.getElementById('app');
    if (panel) {
      for (const u of upgrades.UPGRADES) {
        panel.classList.toggle('has-' + u.id, upgrades.owns(record.upgrades, u.id));
      }
    }
  }

  /* A line in the run's messages, or on its own when no run is in play. */
  let queued = [];
  function message(kind, mark, text) {
    queued.push({ kind: kind, mark: mark, text: text });
  }

  /* ------------------------------------------------------------- photo mode */

  function photoInfo() {
    const level = app.level();
    return {
      creature: lastCreature,
      levelEyebrow: level && !level.custom
        ? (level.eyebrow || (typeof level.id === 'number' && level.id ? 'Level ' + level.id : null))
        : (level && level.eyebrow) || null,
      levelTitle: level ? level.title : null,
      final: (lastRun && lastRun.result && lastRun.result.final) || {},
      construct: currentConstruct(),
      rank: ns.ranks ? ns.ranks.rankFor(app.xp()).name : null,
      date: new Date(),
    };
  }

  function frameNow() {
    return photo.frameById(record.frame, gear().photoFrames);
  }

  function renderFrames() {
    const host = el['photo-frames'];
    if (!host) return;
    host.textContent = '';
    const open = photo.framesFor(gear().photoFrames);
    for (const f of open) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-quiet frame-pick' + (f.id === frameNow().id ? ' is-on' : '');
      button.textContent = f.name;
      button.setAttribute('aria-pressed', f.id === frameNow().id ? 'true' : 'false');
      button.addEventListener('click', function () {
        record.frame = f.id;
        save();
        renderFrames();
        drawPhoto();
      });
      host.appendChild(button);
    }
    if (!gear().photoFrames) {
      const note = document.createElement('p');
      note.className = 'hint-line';
      note.textContent = 'The camera tripod, in the lab gear, brings the printed frames.';
      host.appendChild(note);
    }
  }

  const PALETTE = {
    ink: '#181425', panel: '#262b44', slate: '#3a4466', paper: '#c0cbdc',
    sand: '#ead4aa', mist: '#8b9bb4', gold: '#feae34',
  };

  function cssColour(name, fallback) {
    if (!globalThis.getComputedStyle) return fallback;
    const v = globalThis.getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : fallback;
  }

  function drawPhoto() {
    const canvas = el['photo-canvas'];
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const info = photoInfo();
    const plate = photo.caption(info);
    const frame = frameNow();
    const w = canvas.width;
    const h = canvas.height;
    const b = frame.border;

    ctx.imageSmoothingEnabled = false;
    /* The mount: paper for a printed frame, the lab's own dark panel without one. */
    ctx.fillStyle = b ? cssColour('sand', PALETTE.sand) : cssColour('ink', PALETTE.ink);
    ctx.fillRect(0, 0, w, h);

    /* Room under the picture for three lines of plate, and the mount's own border. */
    const inner = { x: b, y: b, w: w - b * 2, h: h - b * 2 - 68 };
    ctx.fillStyle = cssColour('ink', PALETTE.ink);
    ctx.fillRect(inner.x, inner.y, inner.w, inner.h);

    /* The creature, drawn by its own module and blown up to fill the print. */
    const view = ns.creatureView;
    if (view && typeof view.drawPortrait === 'function') {
      const shot = document.createElement('canvas');
      shot.width = view.PORTRAIT.w;
      shot.height = view.PORTRAIT.h;
      try {
        view.drawPortrait(shot, lastCreature, 0, { still: true });
        const scale = Math.min(inner.w / shot.width, inner.h / shot.height);
        const dw = Math.round(shot.width * scale);
        const dh = Math.round(shot.height * scale);
        ctx.drawImage(shot, 0, 0, shot.width, shot.height,
          inner.x + Math.round((inner.w - dw) / 2), inner.y + Math.round((inner.h - dh) / 2), dw, dh);
      } catch (e) {
        /* No portrait: the plate alone still makes a photograph. */
      }
    }

    /* The construct along the bottom of the picture, one bar a block. */
    const ids = currentConstruct();
    if (ids.length) {
      const barH = 7;
      const gap = 2;
      const total = inner.w - 16;
      const each = Math.max(4, Math.floor((total - gap * (ids.length - 1)) / ids.length));
      let x = inner.x + 8;
      const y = inner.y + inner.h - barH - 6;
      for (const id of ids) {
        const part = getPart(id);
        const type = part ? part.type : 'rbs';
        ctx.fillStyle = cssColour(type === 'cds' ? 'cds' : type, PALETTE.mist);
        ctx.fillRect(x, y, each, barH);
        x += each + gap;
      }
    }

    /* The caption plate. */
    const textTop = inner.y + inner.h + 8;
    ctx.textBaseline = 'top';
    ctx.fillStyle = b ? cssColour('plum', PALETTE.ink) : cssColour('sand', PALETTE.sand);
    ctx.font = '15px "Pixelify Sans", monospace';
    ctx.fillText(plate.title, inner.x + 2, textTop);
    ctx.font = '9px Silkscreen, monospace';
    ctx.fillStyle = b ? cssColour('umber', PALETTE.slate) : cssColour('mist', PALETTE.mist);
    ctx.fillText(plate.subtitle, inner.x + 2, textTop + 19);
    /* The facts, over as many lines as they need, rather than cut off at the edge. */
    let line = '';
    let row = 0;
    const flush = function () {
      if (!line) return;
      ctx.fillText(line, inner.x + 2, textTop + 31 + row * 11);
      row += 1;
      line = '';
    };
    for (const bit of plate.lines) {
      const joined = line ? line + '  ·  ' + bit : bit;
      if (ctx.measureText(joined).width > inner.w - 6 && line) flush();
      line = line ? (ctx.measureText(joined).width > inner.w - 6 ? bit : joined) : bit;
      if (row >= 2) { line = ''; break; }
    }
    flush();
  }

  function savePhoto() {
    const canvas = el['photo-canvas'];
    if (!canvas) return;
    const said = el['photo-said'];
    let url = null;
    try {
      url = canvas.toDataURL('image/png');
    } catch (e) {
      if (said) said.textContent = 'This browser will not let the picture be saved from here.';
      return;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = photo.filename(photoInfo());
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (said) said.textContent = 'Saved as ' + a.download + '.';
  }

  function copyPhotoText() {
    const text = photo.shareText(photoInfo());
    const said = el['photo-said'];
    const done = function (ok) {
      if (said) said.textContent = ok ? 'Caption copied: ' + text : text;
    };
    if (globalThis.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else {
      done(false);
    }
  }

  function openPhoto() {
    renderFrames();
    drawPhoto();
    if (el['photo-said']) el['photo-said'].textContent = '';
    show(el.photo);
  }

  function show(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function hide(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  /* --------------------------------------------------------------- the hooks */

  /* Mutations are handed to the simulator as factors on the blocks they landed on. */
  function simOptions(req) {
    if (!scored(req.level)) return null;
    const factors = mutations.factors(record.mutations);
    return Object.keys(factors).length ? { mutations: factors } : null;
  }

  function onLevel(payload) {
    const level = payload && payload.level;
    visit = { cat: null, rival: null, runsHere: 0, settled: false, catSaid: false };
    if (scored(level)) {
      const arrived = visitors.arrivals(level.id, record.visitors, Math.random, gear());
      visit.cat = arrived.cat;
      visit.rival = arrived.rival;
      if (arrived.cat) {
        record.visitors = visitors.noteCat(record.visitors);
        save();
        note('cat-visits', record.visitors.catVisits);
      }
      if (arrived.rival) {
        record.visitors.lastWagerLevel = level.id;
        save();
      }
    }
    render();
  }

  function onRun(payload) {
    const lines = [];
    const level = payload.level;
    lastRun = {
      result: payload.result,
      construct: payload.construct,
      ctx: payload.ctx,
    };
    visit.runsHere += 1;

    /* Drift first, because it is the thing that changed the run that just happened. */
    if (scored(level) && payload.result) {
      const g = gear();
      const out = mutations.afterRun(record.mutations, payload.construct, parts, Math.random, {
        chance: mutations.CHANCE * g.mutationChance,
        settle: mutations.SETTLE_RUNS + g.settleBonus,
      });
      const fixedBefore = mutations.sanitise(record.mutations).live.length;
      record.mutations = out.record;
      save();
      if (out.appeared) {
        const kind = mutations.kindById(out.appeared.kind);
        lines.push({
          kind: kind.good ? 'good' : 'warning',
          mark: '⌁',
          text: 'A mutation. ' + mutations.describe(out.appeared, plainName) +
            ' It will stay until you rebuild that block, and it is in every run until you do.',
        });
        document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'chaos', event: 'mutation' } }));
      } else if (fixedBefore && !record.mutations.live.length) {
        lines.push({ kind: 'good', mark: '✓', text: 'That block is new, so the mutation is gone with it.' });
      }
      if (payload.outcome && payload.outcome.passed && mutations.allGood(record.mutations)) {
        note('mutation-exploited');
      }
    }

    /* Contracts: judged on the runs of one construct, so a switch job needs both runs. */
    if (payload.ctx && scored(level)) {
      const done = contracts.boardFor(Math.max(level.id, highestSeen()), record.contracts.done, gear().boardSize);
      for (const c of done) {
        const verdict = contracts.judge(c, payload.ctx);
        if (!verdict.met) continue;
        const out = contracts.complete(record.contracts, c);
        record.contracts = out.record;
        save();
        note('contracts-done', Object.keys(record.contracts.done).length);
        app.refreshUnlocked();
        const paid = payCoins(out.coins, 'contract: ' + c.title);
        lines.push({
          kind: 'good',
          mark: '✇',
          text: 'Contract delivered: ' + c.title + ' for ' + c.client + '. ' + c.thanks +
            (out.part ? ' They have sent you a ' + plainName(out.part) + ', which is in your palette now.' : '') +
            (paid ? ' Paid in coin as well.' : ''),
        });
        app.addXp(c.reward.xp, 'contract for ' + c.client);
      }
    }

    /* The rival's wager, settled on the run that meets it or plainly misses it. */
    if (visit.rival && !visit.settled && scored(level)) {
      const ctx = Object.assign({}, payload.ctx, {
        passed: !!(payload.outcome && payload.outcome.passed),
        runsHere: visit.runsHere,
      });
      if (visitors.judge(visit.rival, ctx)) {
        visit.settled = true;
        record.visitors = visitors.settle(record.visitors, visit.rival, true, level.id);
        save();
        note('wagers-won', visitors.wagersWon(record.visitors));
        const pay = visitors.payout(visit.rival, gear());
        lines.push({
          kind: 'good',
          mark: '♘',
          text: 'Wager won. ' + visit.rival.won + ' She pays up: ' + pay + ' XP.',
        });
        app.addXp(pay, "a wager against Dr Vance");
        payCoins(Math.round(pay / 2), 'wager won');
      } else if (visitors.lost(visit.rival, ctx)) {
        visit.settled = true;
        record.visitors = visitors.settle(record.visitors, visit.rival, false, level.id);
        save();
        lines.push({ kind: 'warning', mark: '♞', text: 'Wager lost. ' + visit.rival.lost });
      }
    }

    /* The cat, who has no stake in any of it, and says her piece once a visit. */
    if (visit.cat && !visit.catSaid && payload.result && Math.random() < 0.6) {
      visit.catSaid = true;
      lines.push({ kind: 'good', mark: '🐈', text: visitors.catRunLine(Math.random) });
    }

    render();
    const out = lines.concat(queued);
    queued = [];
    return out;
  }

  /* --------------------------------------------------------------- the wire */

  function wire() {
    app.on('level', onLevel);
    app.on('run', onRun);
    app.setSimOptions(simOptions);
    app.setExtraUnlocked(function () { return contracts.partsOwned(record.contracts); });

    if (el['lab-gear-open']) {
      el['lab-gear-open'].addEventListener('click', function () {
        renderGear();
        show(el['lab-gear']);
      });
    }
    if (el['lab-gear-close']) {
      el['lab-gear-close'].addEventListener('click', function () { hide(el['lab-gear']); });
    }
    if (el['photo-open']) el['photo-open'].addEventListener('click', openPhoto);
    if (el['photo-close']) el['photo-close'].addEventListener('click', function () { hide(el.photo); });
    if (el['photo-save']) el['photo-save'].addEventListener('click', savePhoto);
    if (el['photo-copy']) el['photo-copy'].addEventListener('click', copyPhotoText);

    /* The creature panel says what it grew; photo mode frames whatever that was. */
    document.addEventListener('splice:creature', function (ev) {
      lastCreature = (ev.detail && ev.detail.creature) || null;
    });
    document.addEventListener('splice:settings', function () { drawPhoto(); });
  }

  function init() {
    grab();
    if (!el['lab-panel']) return;
    load();
    applyGear();
    wire();
    app.refreshUnlocked();
    /*
     * app.js has already arrived at a level by the time this runs, so the visitors for
     * it are worked out here rather than waiting for the next one.
     */
    onLevel({ level: app.level() });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
