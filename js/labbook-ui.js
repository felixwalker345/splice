/*
 * Splice: the lab book screen and the tap-a-word glossary.
 *
 * Moved out of js/app.js, unchanged. The book is the reference over the top of the
 * game: it never changes the construct or the lesson, so opening it costs nothing.
 * Pages unlock with the lessons, and a locked page still shows its title and which
 * lesson will open it. Other code reaches it through globalThis.Splice.openLabBook(id).
 *
 * app.js owns the game's state. It calls mount(c) once, with c: state, el, labbook,
 * lessons, audio, and the functions save, syncMusic and profileOpen. mount hands back
 * open, close, updatePip, renderContents and showPage.
 */
(function () {
  'use strict';

  function mount(c) {
    const state = c.state, el = c.el, labbook = c.labbook, lessons = c.lessons;
    const audio = c.audio, save = c.save, syncMusic = c.syncMusic, profileOpen = c.profileOpen;

    /* Pages unlocked at the lesson in play that the player has not read yet. */
    function unreadPages() {
      return labbook.PAGES.filter(function (page) {
        return page.unlockedIn <= state.lessonId && !state.seenPages[page.id];
      });
    }

    function updateLabBookPip() {
      const unread = unreadPages().length;
      el['labbook-pip'].hidden = unread === 0;
      el['labbook-open'].title = unread
        ? unread + (unread === 1 ? ' new page' : ' new pages') + ' in the lab book (L)'
        : 'Open the lab book (L)';
    }

    function labBookEntry(page, unlocked) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'labbook-entry';
      const name = labbook.title(page, state.naming);

      if (!unlocked) {
        button.classList.add('is-locked');
        button.disabled = true;
        const title = lessons.LESSON_TITLES[page.unlockedIn];
        button.innerHTML = '';
        button.appendChild(document.createTextNode(name + ' '));
        const lock = document.createElement('span');
        lock.className = 'labbook-lock';
        lock.textContent = '(lesson ' + page.unlockedIn + (title ? ', ' + title : '') + ')';
        button.appendChild(lock);
        return button;
      }

      button.textContent = name;
      if (!state.seenPages[page.id]) button.classList.add('is-new');
      if (state.labbookPage === page.id) {
        button.classList.add('is-open');
        button.setAttribute('aria-current', 'true');
        /* Keep the open page in view, since a See also link can jump across sections. */
        openEntry = button;
      }
      button.addEventListener('click', function () {
        showLabBookPage(page.id);
      });
      return button;
    }

    let openEntry = null;

    function renderLabBookContents() {
      const host = el['labbook-contents'];
      host.innerHTML = '';
      openEntry = null;
      for (const section of labbook.contents(state.lessonId)) {
        const heading = document.createElement('p');
        heading.className = 'labbook-section';
        heading.textContent = section.title;
        host.appendChild(heading);
        for (const entry of section.pages) {
          host.appendChild(labBookEntry(entry.page, entry.unlocked));
        }
      }
      if (openEntry && openEntry.scrollIntoView) {
        openEntry.scrollIntoView({ block: 'nearest' });
      }

      const counts = labbook.counts(state.lessonId);
      el['labbook-count'].textContent =
        counts.unlocked + ' of ' + counts.total + ' pages open. The rest arrive with the lessons.';
    }

    function paragraphs(host, texts) {
      for (const text of texts || []) {
        const p = document.createElement('p');
        p.textContent = text;
        host.appendChild(p);
      }
    }

    /* Render one page, mark it read, and refresh the contents so the flags keep up. */
    function showLabBookPage(id) {
      const page = labbook.getPage(id);
      const host = el['labbook-page'];
      host.innerHTML = '';

      if (!page) {
        const p = document.createElement('p');
        p.className = 'labbook-blocked';
        p.textContent = 'There is no page for that yet.';
        host.appendChild(p);
        return;
      }

      state.labbookPage = page.id;

      const heading = document.createElement('h3');
      heading.textContent = labbook.title(page, state.naming);
      host.appendChild(heading);

      const other = labbook.otherTitle(page, state.naming);
      if (other) {
        const line = document.createElement('p');
        line.className = 'labbook-other';
        line.textContent = state.naming === 'lab' ? 'In plain words: ' + other
                                                  : 'In lab words: ' + other;
        host.appendChild(line);
      }

      if (!labbook.isUnlocked(page.id, state.lessonId)) {
        const p = document.createElement('p');
        p.className = 'labbook-blocked';
        const title = lessons.LESSON_TITLES[page.unlockedIn];
        p.textContent = 'This page opens at lesson ' + page.unlockedIn +
          (title ? ', ' + title : '') + '.';
        host.appendChild(p);
        renderLabBookContents();
        return;
      }

      const summary = document.createElement('p');
      summary.className = 'labbook-summary';
      summary.textContent = page.summary;
      host.appendChild(summary);

      paragraphs(host, page.body);

      if (page.inSplice && page.inSplice.length) {
        const h = document.createElement('h4');
        h.textContent = 'In Splice';
        host.appendChild(h);
        paragraphs(host, page.inSplice);
      }

      const related = (page.related || [])
        .map(function (rid) { return labbook.getPage(rid); })
        .filter(function (other) {
          return other && other.id !== page.id && labbook.isUnlocked(other.id, state.lessonId);
        });
      if (related.length) {
        const h = document.createElement('h4');
        h.textContent = 'See also';
        host.appendChild(h);
        const row = document.createElement('div');
        row.className = 'labbook-related';
        for (const other of related) {
          const link = document.createElement('button');
          link.type = 'button';
          link.className = 'labbook-link';
          link.textContent = labbook.title(other, state.naming);
          link.addEventListener('click', function () { showLabBookPage(other.id); });
          row.appendChild(link);
        }
        host.appendChild(row);
      }

      if (!state.seenPages[page.id]) {
        state.seenPages[page.id] = true;
        save();
      }
      renderLabBookContents();
      updateLabBookPip();
      host.scrollTop = 0;
    }

    /* What the book should open on: the page asked for, else the last one read. */
    function openLabBook(id) {
      const wanted = labbook.getPage(id);
      const fallback = labbook.getPage(state.labbookPage) ||
        labbook.pagesInOrder().filter(function (page) {
          return labbook.isUnlocked(page.id, state.lessonId);
        })[0];
      const page = wanted || fallback;

      state.labbookOpen = true;
      el.labbook.hidden = false;
      syncMusic();
      el['labbook-open'].setAttribute('aria-expanded', 'true');
      renderLabBookContents();
      if (page) showLabBookPage(page.id);
      el['labbook-page'].focus();
      audio.play('press');
    }

    function closeLabBook() {
      if (!state.labbookOpen) return;
      state.labbookOpen = false;
      el.labbook.hidden = true;
      syncMusic();
      el['labbook-open'].setAttribute('aria-expanded', 'false');
      updateLabBookPip();
      el['labbook-open'].focus();
    }

    /* =============================================================== glossary

     Any lab word in the game's text can be tapped for its meaning. The words and the
     meanings are the lab book's (labbook.markTerms and labbook.define), so a definition
     is written once, on its page. Text is marked as it lands in the places the game
     explains things, watched with one MutationObserver; a container with the class
     no-glossary is left alone. A tap shows the page's one-line summary in a small box,
     with a way into the full page.
    */

    const GLOSSARY_SEL = '#objectives, #messages, #hint-text, #inspector, #lesson-intro, ' +
      '#lesson-goal, #cutaway-note, #briefing-list, #story, .tut-text, .glossary';
    const GLOSSARY_SKIP = 'button, a, input, textarea, select, option, .term, .no-glossary, svg, canvas';
    let glossaryObserver = null;
    let termPop = null;

    /* Mark the glossary words in one container, the first time each appears. */
    function glossify(root) {
      if (!root || !root.isConnected || root.closest('.no-glossary')) return;
      const seen = new Set();
      root.querySelectorAll('.term').forEach(function (t) { seen.add(t.dataset.term); });
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode: function (node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (parent && parent.closest(GLOSSARY_SKIP)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const node of nodes) {
        const pieces = labbook.markTerms(node.nodeValue, seen);
        if (!pieces.some(function (p) { return p.id; })) continue;
        const frag = document.createDocumentFragment();
        for (const piece of pieces) {
          if (!piece.id) {
            frag.appendChild(document.createTextNode(piece.text));
            continue;
          }
          const term = document.createElement('span');
          term.className = 'term';
          term.dataset.term = piece.id;
          term.setAttribute('role', 'button');
          term.setAttribute('tabindex', '0');
          term.textContent = piece.text;
          frag.appendChild(term);
        }
        node.parentNode.replaceChild(frag, node);
      }
    }

    /* Mark every container in a batch of changes, without the observer seeing its own. */
    function glossifyAll(roots) {
      if (glossaryObserver) glossaryObserver.disconnect();
      for (const root of roots) glossify(root);
      if (glossaryObserver) {
        glossaryObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
      }
    }

    function hideTerm() {
      if (termPop) termPop.hidden = true;
    }

    function showTerm(node) {
      const meaning = labbook.define(node.dataset.term, state.naming);
      if (!meaning) return;
      if (!termPop) {
        termPop = document.createElement('div');
        termPop.className = 'term-pop';
        termPop.setAttribute('role', 'dialog');
        termPop.setAttribute('aria-label', 'Meaning');
        document.body.appendChild(termPop);
      }
      termPop.textContent = '';
      const title = document.createElement('strong');
      title.className = 'term-pop-title';
      title.textContent = meaning.title;
      const line = document.createElement('p');
      line.className = 'term-pop-line';
      line.textContent = meaning.summary;
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn btn-quiet term-pop-more';
      more.textContent = 'Open in the lab book';
      more.addEventListener('click', function () {
        hideTerm();
        openLabBook(meaning.id);
      });
      termPop.appendChild(title);
      termPop.appendChild(line);
      termPop.appendChild(more);
      termPop.hidden = false;
      /* Under the word, kept on screen. */
      const r = node.getBoundingClientRect();
      const w = Math.min(320, globalThis.innerWidth - 16);
      termPop.style.width = w + 'px';
      termPop.style.left = Math.max(8, Math.min(globalThis.innerWidth - w - 8, r.left)) + 'px';
      const below = r.bottom + 6;
      const h = termPop.offsetHeight;
      termPop.style.top = (below + h > globalThis.innerHeight ? Math.max(8, r.top - h - 6) : below) + 'px';
      more.focus({ preventScroll: true });
    }

    function wireGlossary() {
      if (typeof globalThis.MutationObserver !== 'function') return;
      glossaryObserver = new globalThis.MutationObserver(function (mutations) {
        const roots = new Set();
        for (const m of mutations) {
          const at = m.target.nodeType === 1 ? m.target : m.target.parentElement;
          const root = at && at.closest(GLOSSARY_SEL);
          if (root) roots.add(root);
          /* A container added whole, such as a new coach bubble, carries its own text. */
          for (const added of m.addedNodes || []) {
            if (added.nodeType !== 1) continue;
            if (added.matches(GLOSSARY_SEL)) roots.add(added);
            added.querySelectorAll(GLOSSARY_SEL).forEach(function (n) { roots.add(n); });
          }
        }
        if (roots.size) glossifyAll(roots);
      });
      glossifyAll(document.querySelectorAll(GLOSSARY_SEL));
      document.addEventListener('click', function (event) {
        const term = event.target.closest && event.target.closest('.term');
        if (term) {
          event.stopPropagation();
          showTerm(term);
          return;
        }
        if (termPop && !termPop.hidden && !termPop.contains(event.target)) hideTerm();
      }, true);
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && termPop && !termPop.hidden) {
          hideTerm();
          return;
        }
        const term = event.target.closest && event.target.closest('.term');
        if (term && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          showTerm(term);
        }
      });
    }

    function wireLabBook() {
      el['labbook-open'].addEventListener('click', function () {
        if (state.labbookOpen) closeLabBook();
        else openLabBook(null);
      });
      el['labbook-close'].addEventListener('click', closeLabBook);
      el['labbook-veil'].addEventListener('click', closeLabBook);

      /*
       * Escape closes it, and L opens it from anywhere that is not a text field or a
       * slider, so a player can look something up without reaching for the mouse.
       */
      globalThis.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && state.labbookOpen) {
          event.preventDefault();
          closeLabBook();
          return;
        }
        if (event.key !== 'l' && event.key !== 'L') return;
        if (profileOpen()) return;
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        /* Single-key shortcuts can be turned off in the settings. */
        const prefs = globalThis.Splice.settings;
        if (prefs && (!prefs.get().shortcuts || prefs.isOpen())) return;
        const tag = document.activeElement ? document.activeElement.tagName : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        event.preventDefault();
        if (state.labbookOpen) closeLabBook();
        else openLabBook(null);
      });

      /* The hook other parts of the game link through. */
      globalThis.Splice.openLabBook = openLabBook;
    }

    wireLabBook();
    wireGlossary();

    return {
      open: openLabBook,
      close: closeLabBook,
      updatePip: updateLabBookPip,
      renderContents: renderLabBookContents,
      showPage: showLabBookPage,
    };
  }

  const ns = (globalThis.Splice = globalThis.Splice || {});
  ns.labbookView = { mount: mount };
})();
