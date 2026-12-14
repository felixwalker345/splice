/*
 * Splice: the music answers what happens in the world.
 *
 * Browser glue between the game's events and js/audio.js, so no screen has to know
 * about music. When you talk to someone their own motif plays (js/music-places.js
 * writes them), and when you find a creature kind for the first time the music
 * gives a small 'discover' sting. Everything goes through Splice.audio.cue, which
 * stays silent when the music is off.
 */
(function () {
  'use strict';
  const doc = globalThis.document;
  if (!doc) return;
  const QUIET = 20000; /* the same person's motif once in this many ms, so chatter does not nag */
  const heard = Object.create(null);

  function audio() { return (globalThis.Splice || {}).audio; }

  doc.addEventListener('splice:spoke', function (ev) {
    const who = ev.detail && ev.detail.who;
    const a = audio();
    if (!who || !a || !a.voice) return;
    const now = Date.now();
    if (heard[who] && now - heard[who] < QUIET) return;
    heard[who] = now;
    a.voice(who);
  });

  doc.addEventListener('splice:creature', function (ev) {
    const a = audio();
    if (ev.detail && ev.detail.isNew && a && a.cue) a.cue('discover');
  });
})();
