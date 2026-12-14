/*
 * Splice: the room's HUD. A small strip in the walk-around view showing coins, the day
 * and energy, so they are not hidden inside menus. Reads only: Splice.wallet (shop-ui)
 * and Splice.farm.state() (farm-ui). Updates on 'splice:coins' and 'splice:day', and
 * checks once a second while the room is showing, since planting and tending spend
 * energy without an event. Icons are CSS (css/world-hud.css); no sprites are drawn here.
 */
(function () {
  'use strict';

  const ns = globalThis.Splice || {};
  const doc = globalThis.document;
  if (!doc) return;

  let el = null;
  let last = '';

  function read() {
    const wallet = ns.wallet;
    const farm = ns.farm;
    const s = farm && farm.state ? farm.state() : null;
    return {
      coins: wallet && wallet.balance ? wallet.balance() : null,
      day: s ? s.day : null,
      energy: s ? s.energy : null,
      cap: s ? s.cap : null,
    };
  }

  function build() {
    const world = doc.getElementById('world');
    if (!world) return null;
    const hud = doc.createElement('div');
    hud.className = 'world-hud';
    hud.id = 'world-hud';
    hud.setAttribute('role', 'status');
    hud.innerHTML =
      '<span class="hud-item hud-coins"><i class="hud-coin" aria-hidden="true"></i><b data-hud="coins"></b></span>' +
      '<span class="hud-item hud-day"><b data-hud="day"></b></span>' +
      '<span class="hud-item hud-energy"><i class="hud-bolt" aria-hidden="true"></i><span class="hud-pips" data-hud="pips"></span></span>';
    world.appendChild(hud);
    return hud;
  }

  function bump(node) {
    node.classList.remove('is-bumped');
    void node.offsetWidth; /* restart the animation */
    node.classList.add('is-bumped');
  }

  function render() {
    if (!el) return;
    const v = read();
    const key = [v.coins, v.day, v.energy, v.cap].join('|');
    if (key === last) return;
    const prev = last ? last.split('|') : null;
    last = key;

    const coins = el.querySelector('[data-hud="coins"]');
    const day = el.querySelector('[data-hud="day"]');
    const pips = el.querySelector('[data-hud="pips"]');
    coins.parentNode.hidden = v.coins === null;
    day.parentNode.hidden = v.day === null;
    pips.parentNode.hidden = v.energy === null;

    if (v.coins !== null) coins.textContent = String(v.coins);
    if (v.day !== null) {
      // the season and its day (js/seasons.js), with the festival ahead in the tooltip
      const Sn = ns.seasons, se = Sn && Sn.of ? Sn.of(v.day) : null;
      day.textContent = se ? se.name + ' ' + se.dayOf : 'Day ' + v.day;
      day.parentNode.dataset.season = se ? se.id : '';
      day.parentNode.classList.toggle('is-festival', !!(se && se.festival));
      const next = se && Sn.nextFestival ? Sn.nextFestival(v.day) : null;
      day.parentNode.title = 'Day ' + v.day + (se ? '. ' + se.term : '') +
        (next ? (next.in ? '. ' + next.name + ' in ' + next.in + (next.in === 1 ? ' day' : ' days') : '. ' + next.name + ' today') : '');
    }
    if (v.energy !== null) {
      pips.textContent = '';
      for (let i = 0; i < v.cap; i += 1) {
        const p = doc.createElement('i');
        p.className = 'hud-pip' + (i < v.energy ? ' is-full' : '');
        pips.appendChild(p);
      }
      pips.parentNode.title = 'Energy ' + v.energy + ' of ' + v.cap;
    }
    el.setAttribute('aria-label',
      (v.coins !== null ? v.coins + ' coins. ' : '') +
      (v.day !== null ? 'Day ' + v.day + '. ' : '') +
      (v.energy !== null ? 'Energy ' + v.energy + ' of ' + v.cap + '.' : ''));

    if (prev) {
      if (prev[0] !== String(v.coins)) bump(coins.parentNode);
      if (prev[1] !== String(v.day)) bump(day.parentNode);
      if (prev[2] !== String(v.energy)) bump(pips.parentNode);
    }
  }

  function init() {
    el = build();
    if (!el) return;
    render();
    doc.addEventListener('splice:coins', render);
    doc.addEventListener('splice:day', render);
    doc.addEventListener('splice:culture', render);
    doc.addEventListener('splice:profile', function () { last = ''; render(); });
    const world = doc.getElementById('world');
    setInterval(function () { if (!world.hidden) render(); }, 1000);
  }

  ns.worldHud = { render: render };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})();
