/*
 * Splice: bioprospecting on screen. The rules are pure and tested in js/prospect.js;
 * everything that touches the DOM, storage, the day or the bench lives here.
 *
 *   swab(spotId)   a swab spot in the walkable world, pressed with E. Costs a little
 *                  of the day (js/days.js 'swab') and streaks a plate.
 *   open()         the field notes: every strain you have cultured, what it carries,
 *                  and what you wrote down about it. Registered as 'field-open'.
 *
 * The plates grow overnight. farm-ui fires 'splice:day' when you sleep, and that is
 * when the morning's finds are handed over: coins into the wallet, wild parts and
 * their chemicals onto the bench through the app's hook seam, and one box to read.
 *
 * Event: 'splice:prospect' { strain, isNew, parts, found, total } once a strain grows.
 */
(function () {
  'use strict';

  const doc = globalThis.document;
  const S = (globalThis.Splice = globalThis.Splice || {});
  const prospect = S.prospect;
  const app = S.app;
  if (!doc || !prospect || !app) return;

  let record = prospect.sanitise(null);
  let dialog = null;

  /* -------------------------------------------------------------- storage */

  function store() {
    try { return globalThis.localStorage || null; } catch (e) { return null; }
  }
  function load() {
    const s = store();
    if (!s) { record = prospect.sanitise(null); return; }
    try { record = prospect.sanitise(JSON.parse(s.getItem(prospect.KEY) || 'null')); }
    catch (e) { record = prospect.sanitise(null); }
  }
  function save() {
    const s = store();
    if (!s) return;
    try { s.setItem(prospect.KEY, JSON.stringify(record)); } catch (e) { /* blocked store */ }
  }
  function readKey(key) {
    const s = store();
    if (!s) return null;
    try { return JSON.parse(s.getItem(key) || 'null'); } catch (e) { return null; }
  }

  function node(tag, cls, text) {
    const out = doc.createElement(tag);
    if (cls) out.className = cls;
    if (text !== undefined) out.textContent = text;
    return out;
  }

  /* --------------------------------------------------------------- the day */

  function dayRecord() { return S.days ? S.days.sanitise(readKey(S.days.STORAGE_KEY)) : null; }
  function today() { const d = dayRecord(); return d ? d.day : 1; }
  function night() {
    const hour = S.worldView && S.worldView.hour ? S.worldView.hour() : null;
    if (hour === null || !S.worldLight) return false;
    return S.worldLight.nightAmount(hour) >= 0.5;
  }
  function spendDay() {
    const d = dayRecord();
    if (!d || !S.days) return { ok: true };
    const step = S.days.spend(d, prospect.ACTION);
    if (!step.ok) return step;
    const s = store();
    if (s) {
      try { s.setItem(S.days.STORAGE_KEY, JSON.stringify(step.record)); } catch (e) { /* blocked */ }
    }
    return step;
  }

  function toast(title, line) {
    if (S.lab && S.lab.toast) S.lab.toast(title, line);
  }

  /* ------------------------------------------------------------- swabbing */

  const REFUSALS = {
    done: 'You have had a swab off here today. Give it a night.',
    day: 'Nothing to see by daylight. Come back after dark.',
    full: 'Every plate in the incubator is full. Sleep, and read them in the morning.',
    unknown: 'Nothing here worth a swab.',
  };

  /* Press E on a spot. Returns true when a plate was streaked. */
  function swab(spotId) {
    load();
    const spot = prospect.spotById(spotId);
    if (!spot) return false;
    const why = prospect.refusal(record, spotId, today(), { night: night() });
    if (why) {
      toast(spot.name, REFUSALS[why] || REFUSALS.unknown);
      if (S.audio && S.audio.play) S.audio.play('error');
      return false;
    }
    const paid = spendDay();
    if (!paid.ok) {
      toast('Too tired', 'Swabbing is work. Sleep first.');
      return false;
    }
    const step = prospect.swab(record, spotId, today(), Math.random, { night: night() });
    if (!step.ok) return false;
    record = step.record;
    save();
    if (S.audio && S.audio.play) S.audio.play('success');
    toast(spot.name, spot.line + ' Streaked, and in the incubator till morning.');
    return true;
  }

  /* ------------------------------------------------------- morning plates */

  function reward(got) {
    let coins = 0;
    for (const find of got) coins += find.coins;
    if (coins && S.wallet && S.wallet.earn) S.wallet.earn(coins, 'prospect');
    if (got.some(function (f) { return f.parts.length || f.chemicals.length; })) {
      if (typeof app.refreshUnlocked === 'function') app.refreshUnlocked();
    }
    return coins;
  }

  /* The box you read over breakfast: one paragraph a plate. */
  function showMorning(got, coins) {
    const body = [];
    for (const find of got) {
      const strain = prospect.strainById(find.strain);
      const spot = prospect.spotById(find.spot);
      const head = node('p', 'notice-line', (spot ? spot.name + ': ' : '') +
        strain.name + (strain.latin ? ', ' + strain.latin : '') +
        (strain.latin && /\.$/.test(strain.latin) ? '' : '.'));
      if (find.isNew) head.className = 'notice-line world-gift';
      body.push(head);
      if (find.isNew) body.push(node('p', 'hint-line', strain.note));
      if (find.spot === 'glow-stones' && strain.id !== 'nothing') {
        body.push(node('p', 'hint-line',
          'The plate is brighter than it has any right to be. Nothing in your notes explains that.'));
      }
      for (const id of find.parts) {
        const part = S.parts && S.parts.getPart ? S.parts.getPart(id) : null;
        body.push(node('p', 'notice-line world-gift',
          'It carries ' + (part ? part.lab : id) + '. It is in your drawer.'));
      }
    }
    if (coins) body.push(node('p', 'hint-line', coins + ' coins for the finds.'));
    body.push(node('p', 'hint-line',
      'Your field notes hang in the corridor: ' + prospect.count(record) + ' of ' +
      prospect.STRAINS.length + ' kinds so far.'));
    if (S.lab && S.lab.show) {
      S.lab.show({
        kicker: 'Overnight',
        title: got.length === 1 ? 'A plate grew' : got.length + ' plates grew',
        body: body,
        kind: 'info',
        actions: [{ label: 'Field notes', run: open }, { label: 'Later', primary: true }],
      });
    }
  }

  /* Sleeping is what grows a plate, so the day event is where the finds land. */
  function morning(day) {
    load();
    const step = prospect.grow(record, day || today());
    if (!step.grown.length) return;
    record = step.record;
    save();
    const coins = reward(step.grown);
    /* A short sting for a kind nobody has cultured before (js/audio.js). */
    if (step.grown.some(function (f) { return f.isNew; }) && S.audio && S.audio.cue) {
      if (S.audio.cue('discover') === false && S.audio.play) S.audio.play('success');
    }
    for (const find of step.grown) {
      doc.dispatchEvent(new globalThis.CustomEvent('splice:prospect', {
        detail: {
          strain: find.strain, isNew: find.isNew, parts: find.parts.slice(),
          found: prospect.count(record), total: prospect.STRAINS.length,
        },
      }));
    }
    showMorning(step.grown, coins);
  }

  /* --------------------------------------------------------- tip-offs */

  /* Does this person know somewhere you have not had the good out of yet? */
  function tipFor(npcId) {
    load();
    return prospect.tipFrom(record, npcId);
  }

  /* Show it: their line, and the place, which is as far as a tip-off ever goes. */
  function tell(npcId) {
    const tip = tipFor(npcId);
    if (!tip || !S.lab || !S.lab.show) return;
    const who = S.friendship && S.friendship.characterById ? S.friendship.characterById(npcId) : null;
    const name = who ? who.name : '';
    S.lab.show({
      kicker: 'A tip-off',
      title: name || 'Where to look',
      body: [node('p', 'notice-line world-said', tip.line),
        node('p', 'hint-line', tip.spot.name + '. ' + tip.spot.line)],
      kind: 'info',
    });
  }

  /* ----------------------------------------------------------- field notes */

  function card(strain) {
    const got = prospect.found(record, strain.id);
    const item = node('li', 'field-card' + (got ? ' is-found' : ''));
    item.appendChild(node('p', 'field-name', got ? strain.name : '?'));
    item.appendChild(node('p', 'field-latin', got ? (strain.latin || 'nothing grew') : 'not yet cultured'));
    if (got) {
      if (strain.niche) item.appendChild(node('p', 'field-niche', 'Lives in ' + strain.niche + '.'));
      item.appendChild(node('p', 'hint-line', strain.note));
      if (strain.parts.length) {
        const names = strain.parts.map(function (id) {
          const part = S.parts && S.parts.getPart ? S.parts.getPart(id) : null;
          return part ? part.lab : id;
        });
        item.appendChild(node('p', 'field-carries', 'Carries ' + names.join(' and ') + '.'));
      }
      const times = prospect.sanitise(record).found[strain.id];
      if (times > 1) item.appendChild(node('p', 'field-times', 'Cultured ' + times + ' times.'));
    }
    return item;
  }

  function render() {
    if (!dialog) return;
    const body = dialog.querySelector('.field-body');
    if (!body) return;
    body.textContent = '';
    const waiting = prospect.sanitise(record).plates.length;
    body.appendChild(node('p', 'field-head',
      'Collected off the campus, the way Glenbrae started the place.'));
    body.appendChild(node('p', 'hint-line', waiting
      ? waiting + (waiting === 1 ? ' plate is' : ' plates are') + ' still growing. Sleep to read them.'
      : 'Nothing in the incubator. Swab something.'));
    const list = node('ul', 'field-list');
    const got = prospect.STRAINS.filter(function (s) { return prospect.found(record, s.id); });
    for (const strain of got) list.appendChild(card(strain));
    body.appendChild(list);
    const left = prospect.STRAINS.length - got.length;
    if (left) {
      body.appendChild(node('p', 'hint-line field-left',
        left + (left === 1 ? ' kind is' : ' kinds are') + ' still out there somewhere.'));
    }
    const more = node('button', 'btn btn-quiet', 'Why go outside at all?');
    more.type = 'button';
    more.addEventListener('click', function () {
      if (S.openLabBook) S.openLabBook('bioprospecting');
    });
    body.appendChild(more);
    const count = dialog.querySelector('.field-count');
    if (count) count.textContent = prospect.count(record) + ' of ' + prospect.STRAINS.length;
  }

  function build() {
    if (dialog && dialog.isConnected) return dialog;
    dialog = doc.getElementById('field-dialog');
    if (!dialog) return null;
    const close = dialog.querySelector('.prop-dialog-close');
    if (close) close.addEventListener('click', function () { dialog.close(); });
    return dialog;
  }

  function open() {
    load();
    if (!build()) return;
    render();
    if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
    if (S.audio && S.audio.play) S.audio.play('press');
  }

  /* ------------------------------------------------------------- wiring up */

  load();
  app.setExtraUnlocked(function () { return prospect.partsFound(record); });
  app.setExtraChemicals(function () { return prospect.chemicalsFound(record); });
  if (S.actions) {
    S.actions.register('field-open', open);
    S.actions.register('swab', open);
  }
  doc.addEventListener('splice:day', function (event) {
    morning(event && event.detail ? event.detail.day : null);
  });

  /* The bench is only there to refresh once the page has been built. */
  function ready() { app.refreshUnlocked(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ready);
  else ready();

  S.prospectUI = {
    swab: swab,
    open: open,
    tipFor: tipFor,
    tell: tell,
    morning: morning,
    state: function () { return prospect.sanitise(record); },
  };
})();
