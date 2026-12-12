/*
 * Splice: the lab panel. Visitors, the contracts board, mutations, the gear shop and
 * and the gear shop. Everything here touches the DOM or storage; the rules all live in the
 * pure modules it leans on:
 *
 *   js/contracts.js   the board and its judging
 *   js/mutations.js   drift in a construct left too long in the incubator
 *   js/upgrades.js    gear bought with experience
 *   js/visitors.js    Pellet the cat
 *   js/rivalry.js     Dr Vance's wagers, in order, up to the glow-off
 *   js/clients.js     the people who send the work, and how well they know you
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
  const rivalry = ns && ns.rivalry;
  const clients = ns && ns.clients;
  const audio = ns && ns.audio;
  if (!app || !parts || !contracts || !mutations || !upgrades || !visitors) return;

  const { CONSTANTS, getPart } = parts;
  const STORAGE_KEY = 'splice.lab.v1';
  const SANDBOX_ID = 0;

  /* ------------------------------------------------------------------ state */

  let record = blank();
  let visit = { cat: null, rival: null, runsHere: 0, settled: false, catSaid: false };
  let lastRun = null;

  function blank() {
    return {
      contracts: contracts.sanitise(null),
      mutations: mutations.sanitise(null),
      upgrades: upgrades.sanitise(null),
      visitors: visitors.sanitise(null),
      rivalry: rivalry ? rivalry.sanitise(null) : null,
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
      rivalry: rivalry ? rivalry.sanitise(data && data.rivalry) : null,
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

  /* The friendship seam, if js/friends-ui.js is on the page. */
  function befriend(who, points, fact) {
    const seam = globalThis.Splice && globalThis.Splice.friendship;
    if (!who || !seam || typeof seam.note !== 'function') return false;
    try {
      return seam.note(who, points, fact);
    } catch (e) {
      return false;
    }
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

  /* What a thing done together is worth, from js/friends.js where it is on the page. */
  function friendWorth(kind) {
    const f = globalThis.Splice && globalThis.Splice.friends;
    return (f && f.WORTH && f.WORTH[kind]) || 1;
  }

  function scored(level) {
    return !!level && level.id !== SANDBOX_ID && !level.custom;
  }

  function boardOpen() {
    const onb = globalThis.Splice && globalThis.Splice.onboarding;
    if (!onb || typeof onb.isOpen !== 'function' || !app.stars) return true;
    return onb.isOpen('board-open', app.stars());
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
      'lab-xp',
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
      host.appendChild(rivalNode());
    }
    if (!visit.cat && !visit.rival) {
      host.appendChild(li('visitor visitor-none hint-line', 'Nobody about. The corridor is quiet.'));
    }
  }

  /*
   * Dr Vance, mid-argument. The act she has brought, what it asks, where the tally
   * stands, and for the glow-off her own entry's score to beat.
   */
  function rivalNode() {
    const act = visit.rival;
    const node = document.createElement('li');
    node.className = 'visitor visitor-rival' + (visit.settled ? ' is-settled' : '') +
      (act.finale ? ' is-finale' : '');
    const who = document.createElement('span');
    who.className = 'visitor-who';
    who.textContent = 'Dr Imogen Vance — ' + act.title;
    const said = document.createElement('span');
    said.className = 'visitor-said';
    said.textContent = '“' + act.taunt + '”';
    const ask = document.createElement('span');
    ask.className = 'visitor-ask';
    ask.textContent = act.ask + ' Worth ' + rivalry.payout(act, gear()) + ' XP.';
    node.appendChild(who);
    node.appendChild(said);
    node.appendChild(ask);

    /* The terms, ticked off against the run on the bench. */
    const ctx = rivalContext();
    if (ctx) {
      const terms = document.createElement('span');
      terms.className = 'visitor-terms';
      terms.textContent = rivalry.termState(act, ctx).map(function (t) {
        return (t.met ? '✓ ' : '· ') + t.text;
      }).join('   ');
      node.appendChild(terms);
      if (act.finale) {
        const score = document.createElement('span');
        score.className = 'visitor-terms';
        score.textContent = 'Her entry scores ' + rivalry.herScore() +
          '. Your bench: ' + rivalry.scoreOf(ctx) + '.';
        node.appendChild(score);
      }
    }

    const tally = document.createElement('span');
    tally.className = 'visitor-tally hint-line';
    tally.textContent = rivalry.standing(record.rivalry).line;
    node.appendChild(tally);
    return node;
  }

  /* The last run, in the shape the rivalry judges against. */
  function rivalContext() {
    if (!lastRun || !lastRun.ctx) return null;
    return Object.assign({}, lastRun.ctx, {
      passed: !!lastRun.passed,
      runsHere: visit.runsHere,
    });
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
      const intro = clients ? clients.introduce(c, contracts.CONTRACTS, record.contracts.done) : null;
      client.textContent = intro ? intro.who + ' — ' + intro.regard.name : c.client;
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
      if (intro && intro.recall) {
        const recall = document.createElement('p');
        recall.className = 'contract-recall';
        recall.textContent = intro.recall;
        node.appendChild(recall);
      }
      if (intro) {
        const said = document.createElement('p');
        said.className = 'contract-said';
        said.textContent = intro.greeting;
        node.appendChild(said);
      }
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

  /* The most jobs delivered for any one person, for the repeat-client achievement. */
  function bestClient() {
    let best = 0;
    for (const row of clients.roster(contracts.CONTRACTS, record.contracts.done)) {
      if (row.delivered > best) best = row.delivered;
    }
    return best;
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
        button.className = 'btn' + (offer.can ? ' is-ready' : '');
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
      if (arrived.cat) {
        record.visitors = visitors.noteCat(record.visitors);
        save();
        note('cat-visits', record.visitors.catVisits);
        befriend('pellet', friendWorth('visit'), 'an afternoon on the incubator');
      }
      /*
       * She does not roll dice. The act she is due comes when the campaign has got
       * that far, and she brings one at a time, in order, up to the glow-off.
       */
      if (rivalry) {
        visit.rival = rivalry.due(record.rivalry, level.id, Math.max(level.id, highestSeen()));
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
      passed: !!(payload.outcome && payload.outcome.passed),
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
    /* Not before the board itself opens, or the first level pays for a job nobody saw. */
    if (payload.ctx && scored(level) && boardOpen()) {
      const done = contracts.boardFor(Math.max(level.id, highestSeen()), record.contracts.done, gear().boardSize);
      for (const c of done) {
        const verdict = contracts.judge(c, payload.ctx);
        if (!verdict.met) continue;
        const out = contracts.complete(record.contracts, c);
        record.contracts = out.record;
        save();
        note('contracts-done', Object.keys(record.contracts.done).length);
        befriend(c.who, friendWorth('contract'), c.title.toLowerCase());
        document.dispatchEvent(new CustomEvent('splice:contract', {
          detail: { contract: c.id, who: c.who, title: c.title },
        }));
        if (clients) note('client-regular', bestClient());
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

    /* Dr Vance's wager, settled on the run that meets it or plainly misses it. */
    if (visit.rival && !visit.settled && scored(level) && rivalry) {
      const ctx = Object.assign({}, payload.ctx, {
        passed: !!(payload.outcome && payload.outcome.passed),
        runsHere: visit.runsHere,
      });
      const act = visit.rival;
      if (act.finale) {
        const score = rivalry.scoreOf(ctx);
        record.rivalry = rivalry.noteScore(record.rivalry, score);
        save();
      }
      if (rivalry.judge(act, ctx)) {
        visit.settled = true;
        record.rivalry = rivalry.settle(record.rivalry, act, true, level.id);
        save();
        note('wagers-won', rivalry.actsWon(record.rivalry));
        if (act.finale) note('rivalry-finale');
        const pay = rivalry.payout(act, gear());
        lines.push({
          kind: 'good',
          mark: act.finale ? '★' : '♘',
          text: (act.finale ? 'The glow-off is yours. ' : 'Wager won. ') + act.won +
            ' She pays up: ' + pay + ' XP.',
        });
        befriend('vance', friendWorth('wager'), act.title.toLowerCase());
        document.dispatchEvent(new CustomEvent('splice:rivalry', {
          detail: { act: act.id, finale: !!act.finale, won: true },
        }));
        app.addXp(pay, act.finale ? 'the glow-off' : 'a wager against Dr Vance');
        payCoins(Math.round(pay / 2), act.finale ? 'the glow-off' : 'wager won');
        if (act.finale) {
          document.dispatchEvent(new CustomEvent('splice:fx', { detail: { kind: 'burst' } }));
        }
      } else if (rivalry.lostNow(act, ctx)) {
        visit.settled = true;
        record.rivalry = rivalry.settle(record.rivalry, act, false, level.id);
        save();
        befriend('vance', friendWorth('wager'), act.title.toLowerCase());
        document.dispatchEvent(new CustomEvent('splice:rivalry', {
          detail: { act: act.id, finale: !!act.finale, won: false },
        }));
        lines.push({ kind: 'warning', mark: '♞', text: 'Wager lost. ' + act.lost });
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
