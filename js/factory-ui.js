/*
 * Splice: the pathway panel. What the factory in the cell actually did.
 *
 * A glow is read off a meter. A pathway cannot be: the only way to see what a row of
 * enzymes did is to look at what the cell filled up with, where the flow went, and
 * what came out at the end. So after each run this draws the chain the enzymes joined
 * up, with the pool in front of each step, the flow through it, and the jars at the
 * end with their share of the batch.
 *
 * It draws nothing when the construct has no enzyme in it, which is every level
 * before chapter eight.
 *
 * Reads: the 'splice:run' event, engine.outcomes().factory, Splice.metabolism.
 * Writes: #pathway in index.html, and nothing else.
 */
(function () {
  'use strict';

  const S = globalThis.Splice || (globalThis.Splice = {});
  const metabolism = S.metabolism;
  const METABOLITES = S.parts.METABOLITES;

  /* The palette colour a product is shown in. Names are the ones in parts.js. */
  const SWATCH = Object.freeze({
    purple: 'var(--grape)',
    violet: 'var(--orchid)',
    green: 'var(--moss)',
    blue: 'var(--navy)',
    red: 'var(--red)',
    orange: 'var(--orange)',
  });

  function host() {
    return document.getElementById('pathway');
  }

  function add(parent, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  /* How full a pool is drawn, against the line it poisons at or a sensible ceiling. */
  function fullness(id, pool) {
    const limit = METABOLITES[id].toxicAbove || 200;
    const share = pool / limit;
    return Math.max(0, Math.min(1, share));
  }

  /*
   * One step of the chain: the molecule, how much of it the cell is holding, and the
   * arrow out of it. A molecule over its line is marked; so is one with nothing to
   * take it on, which is how a missing enzyme shows itself.
   */
  function drawNode(list, batch, id, index) {
    const m = METABOLITES[id];
    const pool = batch.pools[id] || 0;
    const item = add(list, 'li', 'path-step');
    if (m.product) item.classList.add('is-product');

    const toxic = batch.toxic.find(function (t) { return t.id === id; });
    const blocked = batch.blocked.find(function (b) { return b.id === id; });
    if (toxic) item.classList.add('is-toxic');
    else if (blocked) item.classList.add('is-blocked');

    /* The jar: empty glass, filled from the bottom in the molecule's own colour. */
    const dot = add(item, 'span', 'path-dot');
    dot.setAttribute('aria-hidden', 'true');
    const fill = add(dot, 'span', 'path-fill');
    fill.style.height = Math.round(fullness(id, pool) * 100) + '%';
    fill.style.background = m.colour ? SWATCH[m.colour] || 'var(--mist)' : 'var(--steel)';

    add(item, 'span', 'path-name', m.plain);
    const held = add(item, 'span', 'path-held', Math.round(pool) + ' AU');
    held.title = m.lab + ': ' + Math.round(pool) + ' AU in the cell' +
      (m.toxicAbove ? ', and it does harm over ' + m.toxicAbove : '');

    /* The step out of this molecule, as thick as the flow through it. */
    const out = batch.flow.filter(function (step) { return step.from === id && step.carried > 0.01; });
    if (out.length) {
      const busiest = out.reduce(function (a, b) { return b.carried > a.carried ? b : a; });
      const arrow = add(item, 'span', 'path-arrow');
      arrow.setAttribute('aria-hidden', 'true');
      const thick = Math.max(2, Math.min(10, Math.round(busiest.rate * 6) + 2));
      arrow.style.setProperty('--thick', thick + 'px');
      if (busiest.spontaneous) arrow.classList.add('is-spontaneous');
      arrow.title = busiest.spontaneous
        ? 'This step happens on its own'
        : busiest.protein + ': ' + busiest.rate.toFixed(2) + ' AU a minute';
      if (out.length > 1) item.classList.add('is-fork');
    }
    item.style.setProperty('--step', String(index));
    return item;
  }

  /* The jars at the end: what is for sale, biggest first, with its share. */
  function drawProducts(parent, batch) {
    const list = add(parent, 'ul', 'path-jars');
    for (const product of batch.products) {
      const item = add(list, 'li', 'path-jar');
      const swatch = add(item, 'span', 'path-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      swatch.style.background = SWATCH[product.colour] || 'var(--mist)';
      add(item, 'span', 'path-jar-name', product.plain);
      add(item, 'span', 'path-jar-share', Math.round(product.share * 100) + '%');
      item.title = Math.round(product.made) + ' AU of ' + product.plain.toLowerCase() +
        ', ' + Math.round(product.share * 100) + '% of the batch';
    }
    return list;
  }

  /* One line under it: the batch in the fewest words that say anything. */
  function summary(batch) {
    if (!batch.main) {
      if (batch.blocked.length) return batch.blocked[0].plain + ' is piling up.';
      return 'Nothing came out of it yet.';
    }
    return Math.round(batch.main.made) + ' AU ' + batch.main.plain.toLowerCase() +
      ', ' + Math.round(batch.purity * 100) + '% pure.';
  }

  function render(batch) {
    const panel = host();
    if (!panel) return;
    panel.textContent = '';
    if (!batch || !batch.ran) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;

    /* The heading carries the answer with it, so the one line that matters is in
       view whether or not the chain below it has been scrolled. */
    const head = add(panel, 'div', 'path-top');
    add(head, 'h2', 'path-head', 'What came out');
    const line = add(head, 'p', 'path-line', summary(batch));
    line.setAttribute('role', 'status');
    if (batch.throttle < 0.95) {
      add(head, 'p', 'path-warn',
        'Poisoned: working at ' + Math.round(batch.throttle * 100) + '%.');
    }

    const chain = metabolism.chainOf(batch.flow);
    const list = add(panel, 'ol', 'path-chain');
    chain.forEach(function (id, i) { drawNode(list, batch, id, i); });

    if (batch.products.length) drawProducts(panel, batch);
  }

  /* What the last run made, from the run itself. */
  function batchOf(detail) {
    if (!detail || !detail.result) return null;
    const what = S.engine.outcomes(detail.result, detail.construct);
    return what.factory;
  }

  document.addEventListener('splice:run', function (event) {
    render(batchOf(event.detail));
  });

  /* A new level wipes it: the panel is about one run, and it is cleared before the
     first run of the next level rather than left showing the last one's batch. */
  document.addEventListener('splice:briefings', function () { render(null); });

  S.factoryUI = { render: render, batchOf: batchOf, summary: summary, SWATCH: SWATCH };
})();
