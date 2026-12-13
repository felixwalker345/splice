/*
 * Splice: the map. The chapter tabs, the level cards, each chapter's finale and the
 * rank panel beside them.
 *
 * Moved out of js/app.js, unchanged. app.js owns the game's state and the rules for
 * what is open; it hands them over in `c` each time the map is drawn, and the map
 * hands back a level to enter through c.enterLevel.
 */
(function () {
  'use strict';

  /* The chapter the map is showing; null picks the chapter of the level in play. */
  let mapChapter = null;

  /*
   * Draw the map. c: state, el, lessons, story, ranks, audio, and the rules
   * bossOpen, levelOpen, chapterShown, inCustom, sandboxOpen, enterLevel.
   */
  function render(c) {
    const state = c.state, el = c.el, lessons = c.lessons, story = c.story;
    const ranks = c.ranks, audio = c.audio;
    const bossOpen = c.bossOpen, levelOpen = c.levelOpen, chapterShown = c.chapterShown;
    const inCustom = c.inCustom, sandboxOpen = c.sandboxOpen, enterLevel = c.enterLevel;

    /* A row of three stars, filled to the count held. */
    function starRow(count) {
      const wrap = document.createElement('span');
      wrap.className = 'node-stars';
      for (let i = 0; i < lessons.STARS_PER_LESSON; i++) {
        const star = document.createElement('span');
        star.className = i < count ? 'node-star is-earned' : 'node-star';
        star.setAttribute('aria-hidden', 'true');
        star.textContent = i < count ? '★' : '☆';
        wrap.appendChild(star);
      }
      wrap.setAttribute('aria-label', count + ' of ' + lessons.STARS_PER_LESSON + ' stars');
      return wrap;
    }

    /* The rank panel on the map: where you are, and what the next promotion hands over. */
    function renderRankPanel() {
      const rank = ranks.rankFor(state.xp);
      el['rank-name'].textContent = rank.name;
      el['rank-blurb'].textContent = rank.blurb;
      el['rank-next'].textContent = ranks.nextLine(rank, function (id) { return lessons.LESSON_TITLES[id]; });

      const host = el['rank-cosmetics'];
      host.textContent = '';
      for (const rankStep of ranks.RANKS) {
        for (const item of rankStep.unlocks) {
          const held = ranks.hasCosmetic(state.xp, item.id);
          const li = document.createElement('li');
          li.className = held ? 'cosmetic is-held' : 'cosmetic';
          const mark = document.createElement('span');
          mark.className = 'cosmetic-mark';
          mark.setAttribute('aria-hidden', 'true');
          mark.textContent = item.kind === 'hat' ? '\u25D4' : item.kind === 'room' ? '\u25EB' : '\u25A3';
          const body = document.createElement('span');
          const name = document.createElement('span');
          name.className = 'cosmetic-name';
          name.textContent = item.name + (held ? '' : ', at ' + rankStep.name);
          const desc = document.createElement('span');
          desc.className = 'cosmetic-desc';
          desc.textContent = item.desc;
          body.appendChild(name);
          body.appendChild(desc);
          li.appendChild(mark);
          li.appendChild(body);
          li.setAttribute(
            'aria-label',
            item.name + ', ' + (held ? 'unlocked' : 'unlocks at ' + rankStep.name) + '. ' + item.desc
          );
          host.appendChild(li);
        }
      }
    }

    /* A chapter's finale, on the map. */
    function bossNode(chapter, boss) {
      const isOpen = bossOpen(chapter);
      const held = state.stars[boss.id] || 0;
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'node node-boss';
      if (!isOpen) node.classList.add('is-locked');
      if (held >= lessons.STARS_PER_LESSON) node.classList.add('is-full');
      if (boss.id === state.lessonId && state.screen === 'build' && !inCustom()) {
        node.classList.add('is-here');
      }
      node.disabled = !isOpen;

      const number = document.createElement('span');
      number.className = 'node-number';
      number.textContent = 'Finale';
      const title = document.createElement('span');
      title.className = 'node-title';
      title.textContent = boss.title;
      const goal = document.createElement('span');
      goal.className = 'node-goal';
      goal.textContent = isOpen
        ? boss.goal + ' Three stages, and chaos on.'
        : 'Pass every level in this chapter to open the finale.';

      node.appendChild(number);
      node.appendChild(title);
      node.appendChild(goal);
      node.appendChild(starRow(held));
      node.setAttribute(
        'aria-label',
        'Chapter ' + chapter.id + ' finale, ' + boss.title + ', ' + held + ' of ' +
          lessons.STARS_PER_LESSON + ' stars' + (isOpen ? '' : ', locked')
      );
      node.addEventListener('click', function () {
        audio.play('press');
        enterLevel(boss.id);
      });
      return node;
    }

    function draw() {
      renderRankPanel();
      const total = lessons.totalStars(state.stars);
      /* The first-week opening only while it is still true; after that the stars say it. */
      el['opening'].textContent = story.OPENING.lines.join(' ');
      el['opening'].hidden = total > 0;
      const most = lessons.LESSONS.length * lessons.STARS_PER_LESSON;
      el['map-total'].textContent = total + ' of ' + most + ' stars.';

      const host = el.chapters;
      host.textContent = '';

      /*
       * One chapter at a time. Every chapter's card at once was a wall: five boards of
       * levels, most of them locked. Now a row of tabs names the chapters, and the board
       * below shows the one picked: by default the chapter of the level in play.
       */
      const shownChapters = lessons.CHAPTERS.filter(chapterShown);
      const here = shownChapters.find(function (c) {
        return c.levels.indexOf(state.lessonId) >= 0 || c.boss === state.lessonId;
      }) || shownChapters[0];
      if (!shownChapters.some(function (c) { return c.id === mapChapter; })) mapChapter = here ? here.id : null;
      const tabs = document.createElement('div');
      tabs.className = 'chapter-tabs';
      tabs.setAttribute('role', 'tablist');
      tabs.setAttribute('aria-label', 'Chapters');
      for (const chapter of lessons.CHAPTERS) {
        /* A hidden chapter keeps its place, so the numbers run on without a gap. */
        if (!chapterShown(chapter)) {
          const shut = document.createElement('button');
          shut.type = 'button';
          shut.className = 'chapter-tab is-locked is-hidden-chapter';
          shut.disabled = true;
          shut.textContent = 'Chapter ' + chapter.id + ' \u00b7 ?';
          shut.title = 'Not on any list. Not yet.';
          tabs.appendChild(shut);
          continue;
        }
        const open = lessons.chapterOpen(chapter, state.stars);
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'chapter-tab' + (open ? '' : ' is-locked') + (chapter.id === mapChapter ? ' is-on' : '');
        tab.setAttribute('role', 'tab');
        tab.setAttribute('aria-selected', chapter.id === mapChapter ? 'true' : 'false');
        const ids = chapter.levels.concat(chapter.boss ? [chapter.boss] : []);
        const got = ids.reduce(function (n, id) { return n + (state.stars[id] || 0); }, 0);
        tab.textContent = 'Chapter ' + chapter.id + (open ? ' \u00b7 ' + got + '/' + ids.length * lessons.STARS_PER_LESSON + ' \u2605' : ' \u00b7 locked');
        tab.title = chapter.title;
        tab.addEventListener('click', function () {
          mapChapter = chapter.id;
          audio.play('press');
          render(c);
          const again = host.querySelector('.chapter-tab.is-on');
          if (again) again.focus();
        });
        tabs.appendChild(tab);
      }
      host.appendChild(tabs);

      for (const chapter of shownChapters) {
        if (chapter.id !== mapChapter) continue;
        const open = lessons.chapterOpen(chapter, state.stars);
        const section = document.createElement('section');
        section.className = open ? 'panel chapter' : 'panel chapter is-locked';

        const head = document.createElement('h3');
        head.textContent = 'Chapter ' + chapter.id + '. ' + chapter.title;
        const tale = document.createElement('p');
        tale.className = 'chapter-story';
        /* One short line (rule 10); the chapter's full set-up sits behind "Why?". */
        const full = ((story.chapterStory(chapter.id) || '') + (open ? ' ' + chapter.blurb : '')).trim();
        const said = globalThis.Splice.words.chapterLine(chapter.id, full);
        tale.textContent = said.line;
        if (said.detail) tale.appendChild(globalThis.Splice.why.button(said.detail));
        const blurb = document.createElement('p');
        blurb.className = 'chapter-blurb';
        const afterBoss = chapter.after && !(state.stars[chapter.after] > 0) ? lessons.lessonById(chapter.after) : null;
        blurb.textContent = open ? '' : afterBoss
          ? 'Opens after ' + afterBoss.title + ', the chapter ' + afterBoss.chapter + ' finale.'
          : 'Locked. ' + chapter.starsNeeded + ' stars opens this chapter, and you have ' +
            lessons.totalStars(state.stars) + '.';
        section.appendChild(head);
        if (open && tale.textContent) section.appendChild(tale);
        if (!open) section.appendChild(blurb);

        const list = document.createElement('div');
        list.className = 'nodes';

        for (const id of chapter.levels) {
          const lesson = lessons.lessonById(id);
          if (!lesson) continue;
          const isOpen = levelOpen(id);
          const held = state.stars[id] || 0;

          const node = document.createElement('button');
          node.type = 'button';
          node.className = 'node';
          if (!isOpen) node.classList.add('is-locked');
          if (held >= lessons.STARS_PER_LESSON) node.classList.add('is-full');
          if (id === state.lessonId && state.screen === 'build' && !inCustom()) node.classList.add('is-here');
          node.disabled = !isOpen;

          const number = document.createElement('span');
          number.className = 'node-number';
          number.textContent = String(id);
          const title = document.createElement('span');
          title.className = 'node-title';
          title.textContent = lesson.title;
          const goal = document.createElement('span');
          goal.className = 'node-goal';
          goal.textContent = isOpen
            ? lesson.goal
            : open
              ? 'Pass the level before it to open this.'
              : chapter.after && !(state.stars[chapter.after] > 0)
                ? 'Opens after the chapter ' + (chapter.id - 1) + ' finale.'
                : 'Chapter ' + chapter.id + ' opens at ' + chapter.starsNeeded + ' stars.';

          node.appendChild(number);
          node.appendChild(title);
          node.appendChild(goal);
          node.appendChild(starRow(held));
          node.setAttribute(
            'aria-label',
            'Level ' + id + ', ' + lesson.title + ', ' + held + ' of ' +
              lessons.STARS_PER_LESSON + ' stars' + (isOpen ? '' : ', locked')
          );
          node.addEventListener('click', function () {
            audio.play('press');
            enterLevel(id);
          });
          list.appendChild(node);
        }

        /* The boss sits under its chapter's levels, wider, and opens last. */
        const boss = lessons.bossOf(chapter.id);
        if (boss) list.appendChild(bossNode(chapter, boss));

        section.appendChild(list);
        host.appendChild(section);
      }

      const open = sandboxOpen();
      el['sandbox-state'].textContent = open
        ? 'Free build. Every part, nothing marked.'
        : 'Opens after chapter one.';
      el['enter-sandbox'].disabled = !open;
    }

    draw();
  }

  globalThis.Splice = globalThis.Splice || {};
  globalThis.Splice.mapView = { render: render };
})();
