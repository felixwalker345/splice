/*
 * Splice: your companion cell. Plain data and pure functions, no DOM.
 *
 * Your first glowing run leaves one cell behind, and it follows you round the campus in
 * a drop of broth. It is built from your circuits: it glows the colour your last run
 * glowed, it picks up the senses your circuits used (heat, cold, light), it keeps time if
 * a circuit of yours ever rang like a clock, and it wears freckles if you made a blocker.
 * Runs, passes and new rooms feed it; fed enough, it grows (cell, rod, pair, colony) and
 * leaves a keepsake at each step. What it feels comes from where it is: the cold room
 * makes a cold-sensing cell shine and shiver, night makes it sleepy, and a folded note
 * nearby makes it curious.
 *
 * Store: splice.companion.v1 = { v, name, fed, colour, senses{}, clock, freckles,
 *   motor, calling, rooms{}, keepsakes[] }.
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.Splice = globalThis.Splice || {}).companion = api;
})(function () {
  'use strict';

  const KEY = 'splice.companion.v1';
  const NAMES = ['Pip', 'Blip', 'Mote', 'Fizz', 'Nib', 'Wisp', 'Dot', 'Glim', 'Bean', 'Sprig', 'Tad', 'Fleck'];
  // fed is counted in meals: a glowing run is one, a passed level one more, a new room one
  const STAGES = Object.freeze([
    Object.freeze({ id: 'cell', name: 'cell', at: 0, cells: 1, size: 1 }),
    Object.freeze({ id: 'rod', name: 'rod', at: 6, cells: 1, size: 1.35 }),
    Object.freeze({ id: 'pair', name: 'pair', at: 16, cells: 2, size: 1.35 }),
    Object.freeze({ id: 'colony', name: 'colony', at: 32, cells: 4, size: 1.2 }),
  ]);
  const COLOURS = ['green', 'red', 'yellow', 'cyan', 'blue', 'amber', 'mixed'];
  // what each sense keepsake is called (three words at most, so a toast stays short)
  const KEEPSAKES = Object.freeze({
    born: 'First glow',
    heat: 'Warm stone',
    cold: 'Frost shard',
    light: 'Sun drop',
    clock: 'Tiny clock',
    freckles: 'Freckle bead',
    motor: 'Spare flagellum',
    calling: 'Echo shell',
    rod: 'Long shadow',
    pair: 'Twin ribbon',
    colony: 'Colony crown',
  });
  // how warm each room is, in degrees; outside is set by the hour
  const WARMTH = Object.freeze({ 'cold-room': 4, greenhouse: 31, 'culture-room': 37, buttery: 26, dininghall: 23 });

  function blank() {
    return { v: 1, name: null, fed: 0, colour: 'none', colours: [], senses: {}, clock: false,
      freckles: 0, motor: false, calling: false, rooms: {}, keepsakes: [] };
  }

  /* Anything read from storage, made safe. A record with no name has not hatched yet. */
  function sanitise(raw) {
    const out = blank();
    if (!raw || typeof raw !== 'object') return out;
    if (typeof raw.name === 'string' && raw.name) out.name = raw.name.slice(0, 12);
    out.fed = Math.max(0, Math.min(9999, Math.floor(Number(raw.fed) || 0)));
    if (COLOURS.indexOf(raw.colour) >= 0) out.colour = raw.colour;
    if (Array.isArray(raw.colours)) out.colours = raw.colours.filter(function (c) { return COLOURS.indexOf(c) >= 0; }).slice(0, 2);
    for (const s of ['heat', 'cold', 'light']) if (raw.senses && raw.senses[s]) out.senses[s] = raw.senses[s] === 'down' ? 'down' : 'up';
    out.clock = !!raw.clock;
    out.freckles = Math.max(0, Math.min(6, Math.floor(Number(raw.freckles) || 0)));
    out.motor = !!raw.motor;
    out.calling = !!raw.calling;
    if (raw.rooms && typeof raw.rooms === 'object') for (const r of Object.keys(raw.rooms)) out.rooms[r] = true;
    if (Array.isArray(raw.keepsakes)) out.keepsakes = raw.keepsakes.filter(function (k) { return KEEPSAKES[k]; });
    return out;
  }

  /* A new name: letters, spaces, hyphens and apostrophes, 1-12 of them. Anything else keeps the old one. */
  function rename(rec, name) {
    const out = sanitise(rec);
    const clean = String(name || '').replace(/[^A-Za-z\u00C0-\u017F' -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim();
    if (hatched(out) && clean) out.name = clean;
    return out;
  }

  /* The shelf: every keepsake in a fixed order, with whether you have it yet. */
  function shelf(rec) {
    return Object.keys(KEEPSAKES).map(function (id) { return { id: id, name: KEEPSAKES[id], got: rec.keepsakes.indexOf(id) >= 0 }; });
  }

  /* One line under its name: what it is now and how far to the next stage. */
  function stageLine(rec) {
    const st = stageOf(rec), i = STAGES.indexOf(st), left = toNext(rec);
    const now = cap(st.name);
    return left ? now + '. ' + left + (left === 1 ? ' meal' : ' meals') + ' to ' + STAGES[i + 1].name + '.' : now + '. Fully grown.';
  }

  function hatched(rec) { return !!(rec && rec.name); }

  function stageOf(rec) {
    let s = STAGES[0];
    for (const st of STAGES) if (rec.fed >= st.at) s = st;
    return s;
  }
  /* Meals still to go before the next stage, or 0 once it is a colony. */
  function toNext(rec) {
    const i = STAGES.indexOf(stageOf(rec));
    return i < STAGES.length - 1 ? STAGES[i + 1].at - rec.fed : 0;
  }

  function seedName(seed) {
    let h = 7;
    for (const ch of String(seed || 'cell')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return NAMES[h % NAMES.length];
  }

  /* How many times a series swung by half again and back: a ring that keeps time swings. */
  function swings(line) {
    if (!Array.isArray(line) || !line.length) return 0;
    let count = 0, rising = true, mark = line[0];
    for (const v of line) {
      if (rising) {
        if (v > mark) mark = v;
        else if (v * 1.5 <= mark && mark > 1) { count++; rising = false; mark = v; }
      } else if (v < mark) mark = v;
      else if (v >= mark * 1.5) { rising = true; mark = v; }
    }
    return count;
  }

  /*
   * What a run teaches it. `run` is { creature, construct, series, passed, parts }, where
   * creature is js/creature.js's describe() and part(id) looks a part up (js/parts.js
   * getPart), so the senses come from the switches actually used.
   */
  function traitsOf(run) {
    const c = run.creature || {};
    const senses = {};
    const part = typeof run.part === 'function' ? run.part : function () { return null; };
    for (const id of run.construct || []) {
      const found = part(id);
      const reg = found && found.regulation;
      if (reg && reg.kind === 'sensed') {
        const s = reg.sense === 'temperature' ? (reg.direction === 'up' ? 'heat' : 'cold') : reg.sense === 'light' ? 'light' : null;
        if (s) senses[s] = 'up';
      }
    }
    let clock = false;
    for (const name of Object.keys(run.series || {})) if (swings(run.series[name]) >= 2) clock = true;
    return { colour: COLOURS.indexOf(c.colour) >= 0 ? c.colour : 'none', colours: (c.colours || []).slice(0, 2),
      senses: senses, clock: clock, freckles: c.freckles || 0, motor: (c.motor || 0) > 0.2, calling: (c.calling || 0) > 0.005 };
  }

  function give(out, id, got) {
    if (out.keepsakes.indexOf(id) < 0) { out.keepsakes.push(id); got.push(id); }
  }

  /*
   * Feed it a run. Returns { rec, hatched, grew, learnt[], keepsakes[] }: what changed,
   * so the view can say one short thing about the biggest of them. A dark run feeds it
   * nothing and teaches it nothing; a cell is only born from a glowing one.
   */
  function feed(rec, run) {
    const out = sanitise(rec);
    const t = traitsOf(run || {});
    const res = { rec: out, hatched: false, grew: null, learnt: [], keepsakes: [] };
    if (t.colour === 'none' || (run && run.creature && run.creature.alive === false)) return res;
    const before = stageOf(out);
    if (!hatched(out)) {
      out.name = seedName((run.construct || []).join('+'));
      res.hatched = true;
      give(out, 'born', res.keepsakes);
    }
    out.colour = t.colour;
    out.colours = t.colours;
    for (const s of Object.keys(t.senses)) if (!out.senses[s]) { out.senses[s] = 'up'; res.learnt.push(s); give(out, s, res.keepsakes); }
    if (t.clock && !out.clock) { out.clock = true; res.learnt.push('clock'); give(out, 'clock', res.keepsakes); }
    if (t.freckles > out.freckles) { if (!out.freckles) { res.learnt.push('freckles'); give(out, 'freckles', res.keepsakes); } out.freckles = t.freckles; }
    if (t.motor && !out.motor) { out.motor = true; res.learnt.push('motor'); give(out, 'motor', res.keepsakes); }
    if (t.calling && !out.calling) { out.calling = true; res.learnt.push('calling'); give(out, 'calling', res.keepsakes); }
    out.fed += run.passed ? 2 : 1;
    const after = stageOf(out);
    if (after !== before) { res.grew = after.id; give(out, after.id, res.keepsakes); }
    return res;
  }

  /* The first time it sees a room it is a meal of its own: new places are food for a cell. */
  function visit(rec, roomId) {
    const out = sanitise(rec);
    const res = { rec: out, fresh: false, grew: null, keepsakes: [] };
    if (!hatched(out) || !roomId || out.rooms[roomId]) return res;
    const before = stageOf(out);
    out.rooms[roomId] = true;
    out.fed += 1;
    res.fresh = true;
    const after = stageOf(out);
    if (after !== before) { res.grew = after.id; give(out, after.id, res.keepsakes); }
    return res;
  }

  /* Degrees where it is: rooms have their own warmth, outside follows the hour. */
  function warmthAt(place) {
    if (WARMTH[place.room] !== undefined) return WARMTH[place.room];
    if (place.outdoor) return (place.raining ? -3 : 0) + (place.night > 0.5 ? 6 : 14);
    return 21;
  }
  /* Light where it is, 0 dark to 1 full sun. Indoors the lamps give a little. */
  function lightAt(place) {
    const day = 1 - Math.max(0, Math.min(1, place.night || 0));
    return place.outdoor ? day * (place.raining ? 0.6 : 1) : 0.25 + 0.35 * day;
  }

  function step01(x, at, width) { return 1 / (1 + Math.exp(-(x - at) / width)); }

  /*
   * How it feels and how bright it is in a place. place = { room, outdoor, night (0-1),
   * raining, hour, near: 'note'|'friend'|'rival'|null, petted (seconds since, or null),
   * festival (an id from js/seasons.js when one is on, else null) }.
   * Its switches answer the place as the parts do: heat above 30 degrees, cold below 10,
   * light past a third of the sun. With no switch it simply glows.
   */
  function sense(rec, place) {
    const p = place || {};
    const warm = warmthAt(p), light = lightAt(p);
    const answers = [];
    if (rec.senses.heat) answers.push(step01(warm, 30, 1.5));
    if (rec.senses.cold) answers.push(1 - step01(warm, 10, 1.5));
    if (rec.senses.light) answers.push(step01(light, 0.35, 0.07));
    // on a festival night every cell on campus shines, whatever its switches say
    const glow = p.festival ? 1 : answers.length ? 0.15 + 0.85 * Math.max.apply(null, answers) : 0.8;
    const sleepy = p.hour !== undefined && (p.hour >= 23 || p.hour < 6);
    let mood = 'content', emote = null;
    if (p.festival) { mood = 'festive'; emote = 'spark'; }
    else if (p.near === 'note') { mood = 'curious'; emote = 'spark'; }
    else if (p.petted !== null && p.petted !== undefined && p.petted < 2.5) { mood = 'happy'; emote = 'heart'; }
    else if (p.near === 'rival') { mood = 'wary'; emote = 'grr'; }
    else if (p.near === 'friend') { mood = 'happy'; emote = 'heart'; }
    else if (warm < 10) { mood = 'chilly'; emote = rec.senses.cold ? 'spark' : 'cold'; }
    else if (warm > 29) { mood = 'cosy'; emote = rec.senses.heat ? 'spark' : null; }
    else if (sleepy) { mood = 'sleepy'; emote = 'zzz'; }
    return { glow: glow, warmth: warm, light: light, mood: mood, emote: emote, shiver: warm < 10 };
  }

  /* One line for when you press E on it: name and stage, then its mood, 12 words at most. */
  const MOODS = Object.freeze({
    content: 'Bobbing along happily.', festive: 'Shining for the festival!', curious: 'Something is hidden nearby!', happy: 'Glowing at you.',
    wary: 'Keeps behind you.', chilly: 'Shivering. Cold here.', cosy: 'Basking in the warmth.', sleepy: 'Half asleep.',
  });
  const SENSE_WORDS = { heat: 'feels heat', cold: 'feels cold', light: 'feels light' };
  function card(rec, felt) {
    const st = stageOf(rec);
    const bits = Object.keys(rec.senses).map(function (s) { return SENSE_WORDS[s]; });
    if (rec.clock) bits.push('keeps time');
    const text = MOODS[felt ? felt.mood : 'content'] + (bits.length ? ' ' + cap(bits.slice(0, 2).join(', ')) + '.' : '');
    return { title: rec.name + ', your ' + st.name, text: text };
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* The one thing worth saying after a feed, or null. Learning beats growing beats hatching. */
  const LEARNT = Object.freeze({
    heat: 'It learnt to feel heat.', cold: 'It learnt to feel cold.', light: 'It learnt to feel light.',
    clock: 'It pulses now, like your clock.', freckles: 'It grew freckles.', motor: 'It zips about now.',
    calling: 'It calls out to other cells.',
  });
  function news(rec, res) {
    if (!res) return null;
    if (res.hatched) return { title: 'A cell from your first glow', text: 'Meet ' + rec.name + '. It follows you.' };
    if (res.grew) return { title: rec.name + ', your cell, grew!', text: 'Now a ' + res.grew + '. Keepsake: ' + KEEPSAKES[res.grew] + '.' };
    if (res.learnt && res.learnt.length) return { title: rec.name + ' changed', text: LEARNT[res.learnt[0]] };
    return null;
  }

  return { KEY: KEY, NAMES: NAMES, STAGES: STAGES, KEEPSAKES: KEEPSAKES, WARMTH: WARMTH,
    blank: blank, sanitise: sanitise, hatched: hatched, stageOf: stageOf, toNext: toNext, swings: swings,
    traitsOf: traitsOf, feed: feed, visit: visit, warmthAt: warmthAt, lightAt: lightAt, sense: sense,
    card: card, news: news, seedName: seedName, rename: rename, shelf: shelf, stageLine: stageLine };
});
