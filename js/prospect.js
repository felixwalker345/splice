/*
 * Splice: bioprospecting. Plain data and pure functions, no DOM, no dependencies.
 *
 * The oldest way of getting a new part is still the best one: go outside, scrape
 * something off a wall, and see what grows. A spot is a place on the campus worth
 * swabbing (the river mud, the compost heap, the lichen on the founder's plinth, the
 * grit bin by the gate). Swabbing one costs a little of the day and streaks a plate,
 * the plate sits in the incubator overnight, and in the morning something has grown.
 *
 * What grows is a wild strain: a real organism in a niche it really lives in. Most are
 * ordinary and pay a few coins and a line in your field notes. Seven of them carry a
 * part nobody sells (js/parts.js, `wild`), and the part is the one that organism
 * really has, doing in your cell the job it was doing in the ground.
 *
 * Nothing here knows about the screen, the world or storage; js/prospect-ui.js does
 * all that. Randomness arrives as an argument, so a test can hand over a loaded die.
 *
 * Store: splice.prospect.v1 = {
 *   v: 1,
 *   found: { strainId: timesFound },
 *   plates: [{ spot, strain, day }],   streaked, waiting for the morning
 *   swabbed: { spotId: day },          one swab a day a spot, so the campus lasts
 * }
 */
(function (factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    const ns = (globalThis.Splice = globalThis.Splice || {});
    ns.prospect = api;
  }
})(function () {
  'use strict';

  const KEY = 'splice.prospect.v1';
  const ACTION = 'swab';        // what it costs, in js/days.js COSTS
  const PLATES = 4;             // plates in the incubator at once

  /*
   * The strains.
   *
   *   name    what you write on the plate
   *   latin   what it turns out to be, once you have looked
   *   niche   where this kind of thing lives, in one clause
   *   note    the field note: what you saw, and what it means
   *   parts   the wild parts it carries, if any, and chemicals it brings with them
   *   coins   paid the first time; a repeat find pays a quarter of it, rounded down
   */
  const STRAINS = Object.freeze([
    Object.freeze({
      id: 'fischeri', name: 'The glowing one', latin: 'Aliivibrio fischeri',
      niche: 'salt water, and the light organs of squid',
      rarity: 'rare', coins: 60,
      parts: Object.freeze(['luxCDABE']), chemicals: Object.freeze([]),
      note: 'Left on the bench overnight, the plate was readable in the dark. Not fluorescence: ' +
        'there was no lamp. These make their own light and spend real energy doing it, and in the ' +
        'sea they only bother once there are enough of them to be worth seeing.',
    }),
    Object.freeze({
      id: 'bradyrhizobium', name: 'The bean-root one', latin: 'Bradyrhizobium japonicum',
      niche: 'the nodules on bean and clover roots',
      rarity: 'uncommon', coins: 45,
      parts: Object.freeze(['ROSE']), chemicals: Object.freeze([]),
      note: 'Out of a nodule the size of a peppercorn. It carries a thermometer made of RNA: a ' +
        'message folded shut over its own landing pad, which warmth melts open. No protein in it ' +
        'at all. The cell knows the weather because the fold knows the weather.',
    }),
    Object.freeze({
      id: 'pseudomonas', name: 'The pipe one', latin: 'Pseudomonas sp.',
      niche: 'wet metal, old plumbing and contaminated ground',
      rarity: 'uncommon', coins: 50,
      parts: Object.freeze(['ArsR', 'pArs']), chemicals: Object.freeze(['arsenite']),
      note: 'Scraped out of a pipe that predates the building. It lives where the ground is ' +
        'poisoned and carries a switch that feels arsenic: a blocker that falls off its promoter ' +
        'the instant arsenic touches it. Edinburgh students built the first arsenic test out of ' +
        'this in 2006.',
    }),
    Object.freeze({
      id: 'deinococcus', name: 'The stubborn one', latin: 'Deinococcus sp.',
      niche: 'dry stone, dust, and places that get more radiation than they should',
      rarity: 'rare', coins: 65,
      parts: Object.freeze(['pRecA']), chemicals: Object.freeze(['mitomycin']),
      note: 'Pink, and almost impossible to kill. Break its chromosome into pieces and it puts ' +
        'the pieces back. The repair promoter comes with it: your own cell already makes the ' +
        'blocker that holds it shut, so for once the switch starts off without you doing anything.',
    }),
    Object.freeze({
      id: 'halomonas', name: 'The salt one', latin: 'Halomonas sp.',
      niche: 'brine, road salt and estuary mud',
      rarity: 'uncommon', coins: 40,
      parts: Object.freeze(['proU']), chemicals: Object.freeze(['salt']),
      note: 'Grew on a plate so salty nothing else would touch it. It reads salt the way you ' +
        'read thirst: not the salt itself, but how hard it is having to work to keep its water.',
    }),
    Object.freeze({
      id: 'pantoea', name: 'The carrot-top one', latin: 'Pantoea ananatis',
      niche: 'leaves, fruit skins and the surfaces of growing things',
      rarity: 'common', coins: 35,
      parts: Object.freeze(['crtEBI']), chemicals: Object.freeze([]),
      note: 'Orange colonies, the colour of the carrots it came off. Three enzymes in a row turn ' +
        'something the cell already has into a carotenoid, which is the same pigment, more or ' +
        'less, that makes the carrot orange in the first place.',
    }),
    Object.freeze({
      id: 'subtilis', name: 'The dust one', latin: 'Bacillus subtilis',
      niche: 'soil, dust and the surface of almost everything outdoors',
      rarity: 'common', coins: 30,
      parts: Object.freeze(['pVeg']), chemicals: Object.freeze([]),
      note: 'The commonest thing in the world, and it brought the one always-on starter nobody ' +
        'ever measured against the others. It runs because it has always run. When the going gets ' +
        'hard this one builds a spore around itself and waits, sometimes for years.',
    }),

    /* The ordinary finds: no part, but they fill the notes and say where you are. */
    Object.freeze({
      id: 'micrococcus', name: 'The yellow one', latin: 'Micrococcus luteus',
      niche: 'skin, dust and door handles',
      rarity: 'common', coins: 12, parts: Object.freeze([]), chemicals: Object.freeze([]),
      note: 'Butter-yellow, in neat round colonies. Harmless, and everywhere a hand has been. ' +
        'Mostly it tells you that the swab worked.',
    }),
    Object.freeze({
      id: 'serratia', name: 'The red one', latin: 'Serratia marcescens',
      niche: 'damp bread, drains and anywhere left wet',
      rarity: 'common', coins: 15, parts: Object.freeze([]), chemicals: Object.freeze([]),
      note: 'Blood-red, and it only makes the pigment below about thirty degrees, which is why ' +
        'the warm plate came up plain and the one on the windowsill did not. Churches in the ' +
        'middle ages took it for a miracle and the bread for flesh.',
    }),
    Object.freeze({
      id: 'nostoc', name: 'The jelly one', latin: 'Nostoc sp.',
      niche: 'wet gravel and pond edges, in sheets of green jelly',
      rarity: 'common', coins: 18, parts: Object.freeze([]), chemicals: Object.freeze([]),
      note: 'Green slime off the pond edge, called star-jelly once, because people found it after ' +
        'rain and decided it had fallen. It fixes nitrogen out of the air in cells kept aside for ' +
        'the job, which is a division of labour in something with no body to divide.',
    }),
    Object.freeze({
      id: 'lactobacillus', name: 'The sour one', latin: 'Lactobacillus sp.',
      niche: 'spilled beer, milk, and the bottom of a buttery crate',
      rarity: 'common', coins: 14, parts: Object.freeze([]), chemicals: Object.freeze([]),
      note: 'It smells of the inside of a cellar and turns sugar into acid, which keeps everything ' +
        'else out. Half the food you like is something this did on purpose.',
    }),
    Object.freeze({
      id: 'nothing', name: 'Nothing at all', latin: null,
      niche: null, rarity: 'common', coins: 0, parts: Object.freeze([]), chemicals: Object.freeze([]),
      note: 'Clear agar. Either nothing was living there or nothing living there will grow on ' +
        'what you offered it, which is true of most of the things that live anywhere.',
    }),
  ]);

  const byId = STRAINS.reduce(function (acc, s) { acc[s.id] = s; return acc; }, Object.create(null));
  const IDS = STRAINS.map(function (s) { return s.id; });

  /*
   * The spots.
   *
   * `room` and the tiles place the prop in the walkable world (js/world.js). `pool`
   * weights what grows: weights are relative, and a spot's own pool is the whole of
   * what it can give, so where you swab is the only thing you really control.
   * `night` marks a spot that is only worth swabbing after dark.
   */
  const SPOTS = Object.freeze([
    Object.freeze({
      id: 'river-mud', room: 'campus', x: 24, y: 32,
      name: 'The river mud', verb: 'Swab the river mud',
      line: 'Cold, grey, and it smells of the sea at the turn of the tide.',
      pool: Object.freeze([['fischeri', 2], ['halomonas', 3], ['nostoc', 4], ['serratia', 3], ['nothing', 2]]),
    }),
    Object.freeze({
      id: 'boathouse-timbers', room: 'campus', x: 50, y: 32,
      name: 'The boathouse timbers', verb: 'Swab the wet timbers',
      line: 'Green below the waterline, and slimy where the punts rub.',
      pool: Object.freeze([['fischeri', 4], ['halomonas', 2], ['nostoc', 3], ['nothing', 3]]),
    }),
    Object.freeze({
      id: 'compost-heap', room: 'campus', x: 66, y: 14,
      name: 'The compost heap', verb: 'Swab the compost',
      line: 'Steam comes off it on a cold morning. Something in there is working.',
      pool: Object.freeze([['bradyrhizobium', 4], ['subtilis', 3], ['micrococcus', 2], ['nothing', 2]]),
    }),
    Object.freeze({
      id: 'allotment-soil', room: 'campus', x: 65, y: 14,
      name: 'The allotment beds', verb: 'Swab the carrot tops',
      line: 'Soil under the nails, and whoever weeded last left the fork in.',
      pool: Object.freeze([['pantoea', 4], ['bradyrhizobium', 3], ['subtilis', 3], ['nothing', 2]]),
    }),
    Object.freeze({
      id: 'statue-lichen', room: 'campus', x: 33, y: 15,
      name: "The founder's lichen", verb: 'Scrape the lichen',
      line: 'Grey-green rosettes on the north face of the plinth, where the sun never gets.',
      pool: Object.freeze([['subtilis', 4], ['deinococcus', 2], ['micrococcus', 3], ['nothing', 3]]),
    }),
    Object.freeze({
      id: 'glow-stones', room: 'campus', x: 6, y: 22, night: true,
      name: 'The Glow Stones', verb: 'Swab the moss in the dark',
      line: 'The moss really is faintly green tonight, and you are not the first to notice.',
      pool: Object.freeze([['deinococcus', 5], ['nostoc', 3], ['subtilis', 2], ['nothing', 2]]),
    }),
    Object.freeze({
      id: 'old-pump', room: 'campus', x: 7, y: 17,
      name: 'The old pump', verb: 'Swab inside the spout',
      line: 'Cast iron, condemned in 1954, and still wet somewhere inside.',
      pool: Object.freeze([['pseudomonas', 4], ['serratia', 3], ['micrococcus', 2], ['nothing', 3]]),
    }),
    Object.freeze({
      id: 'grit-bin', room: 'campus', x: 17, y: 29,
      name: 'The grit bin', verb: 'Swab the brine',
      line: 'Salt caked round the lid, and an inch of grey water at the bottom.',
      pool: Object.freeze([['halomonas', 5], ['micrococcus', 2], ['nothing', 4]]),
    }),
    Object.freeze({
      id: 'kettle-scale', room: 'main', x: 13, y: 4,
      name: 'The kettle', verb: 'Scrape the limescale',
      line: 'Older than the building, and furred inside like a cave.',
      pool: Object.freeze([['subtilis', 3], ['micrococcus', 3], ['serratia', 2], ['nothing', 5]]),
    }),
    Object.freeze({
      id: 'buttery-crate', room: 'buttery', x: 3, y: 6,
      name: 'The buttery crates', verb: 'Swab the bottom crate',
      line: 'Sticky, and nobody has moved it since before you came up.',
      pool: Object.freeze([['lactobacillus', 5], ['serratia', 3], ['micrococcus', 2], ['nothing', 2]]),
    }),
    Object.freeze({
      id: 'chapel-damp', room: 'chapel', x: 3, y: 5,
      name: 'The chapel wall', verb: 'Swab the damp patch',
      line: 'A tide-mark of damp a foot up the stone, under four hundred years of candle smoke.',
      pool: Object.freeze([['deinococcus', 2], ['subtilis', 4], ['nostoc', 2], ['nothing', 4]]),
    }),
  ]);

  const spotsById = SPOTS.reduce(function (acc, s) { acc[s.id] = s; return acc; }, Object.create(null));

  function empty() { return { v: 1, found: Object.create(null), plates: [], swabbed: Object.create(null) }; }

  function whole(n, lo, hi) {
    const v = Math.floor(Number(n));
    if (!isFinite(v) || v < lo) return lo;
    return hi !== undefined && v > hi ? hi : v;
  }

  function sanitise(raw) {
    const out = empty();
    if (!raw || typeof raw !== 'object') return out;
    if (raw.found && typeof raw.found === 'object') {
      for (const id of IDS) {
        const n = whole(raw.found[id], 0);
        if (n > 0) out.found[id] = n;
      }
    }
    if (Array.isArray(raw.plates)) {
      for (const plate of raw.plates.slice(0, PLATES)) {
        if (!plate || !spotsById[plate.spot] || !byId[plate.strain]) continue;
        out.plates.push({ spot: plate.spot, strain: plate.strain, day: whole(plate.day, 1) });
      }
    }
    if (raw.swabbed && typeof raw.swabbed === 'object') {
      for (const id of Object.keys(spotsById)) {
        const day = whole(raw.swabbed[id], 0);
        if (day > 0) out.swabbed[id] = day;
      }
    }
    return out;
  }

  function strainById(id) { return byId[id] || null; }
  function spotById(id) { return spotsById[id] || null; }
  function spotsIn(roomId) { return SPOTS.filter(function (s) { return s.room === roomId; }); }
  function found(record, id) { return sanitise(record).found[id] > 0; }
  function count(record) { return Object.keys(sanitise(record).found).length; }

  /* Which strain comes up, from a spot's own weights. random() is 0 to 1. */
  function draw(pool, random) {
    let total = 0;
    for (const entry of pool) total += entry[1];
    let roll = (typeof random === 'function' ? random() : 0) * total;
    for (const entry of pool) {
      roll -= entry[1];
      if (roll < 0) return entry[0];
    }
    return pool[pool.length - 1][0];
  }

  /*
   * Why a spot cannot be swabbed now: 'done' (already today), 'day' (it wants the
   * dark), 'full' (no room in the incubator), or null when it can.
   */
  function refusal(record, spotId, day, world) {
    const r = sanitise(record);
    const spot = spotsById[spotId];
    if (!spot) return 'unknown';
    if (r.swabbed[spotId] === whole(day, 1)) return 'done';
    if (spot.night && !(world && world.night)) return 'day';
    if (r.plates.length >= PLATES) return 'full';
    return null;
  }

  function canSwab(record, spotId, day, world) {
    return refusal(record, spotId, day, world) === null;
  }

  /*
   * Streak a plate from a spot. What grew is decided now and kept on the plate, so a
   * reload cannot be used to try again for something better.
   */
  function swab(record, spotId, day, random, world) {
    const r = sanitise(record);
    const why = refusal(r, spotId, day, world);
    if (why) return { record: r, ok: false, reason: why };
    const today = whole(day, 1);
    r.swabbed[spotId] = today;
    r.plates.push({ spot: spotId, strain: draw(spotsById[spotId].pool, random), day: today });
    return { record: r, ok: true, reason: null, waiting: r.plates.length };
  }

  /*
   * Morning. Every plate streaked before today has grown. Returns what came up, each
   * with the coins it pays and the parts it hands over, newest plate last.
   */
  function grow(record, day) {
    const r = sanitise(record);
    const today = whole(day, 1);
    const grown = [];
    const waiting = [];
    for (const plate of r.plates) {
      if (plate.day >= today) { waiting.push(plate); continue; }
      const strain = byId[plate.strain];
      const isNew = !r.found[plate.strain];
      r.found[plate.strain] = (r.found[plate.strain] || 0) + 1;
      grown.push({
        spot: plate.spot,
        strain: plate.strain,
        isNew: isNew,
        coins: isNew ? strain.coins : Math.floor(strain.coins / 4),
        parts: isNew ? strain.parts.slice() : [],
        chemicals: isNew ? strain.chemicals.slice() : [],
      });
    }
    r.plates = waiting;
    return { record: r, grown: grown };
  }

  /* The wild parts and chemicals on your shelf, for the bench to unlock. */
  function partsFound(record) {
    const r = sanitise(record);
    const out = [];
    for (const id of Object.keys(r.found)) for (const part of byId[id].parts) out.push(part);
    return out;
  }
  function chemicalsFound(record) {
    const r = sanitise(record);
    const out = [];
    for (const id of Object.keys(r.found)) for (const chem of byId[id].chemicals) out.push(chem);
    return out;
  }

  /*
   * Tip-offs. Each of these people knows one place on the campus better than you do,
   * because of what they do all day: the brewer knows what lives in a crate, the
   * borehole inspector knows what lives in old pipes, the night sister is the only one
   * who is ever out by the Glow Stones. They name the place and never the organism, so
   * the find is still yours. Keyed by the ids in js/friends.js.
   */
  const TIPS = Object.freeze({
    sandy: Object.freeze({ spot: 'compost-heap',
      line: 'If you want something that works for a living, try the heap at the allotments. ' +
        'Put your hand in it in February and tell me nothing is happening in there.' }),
    morag: Object.freeze({ spot: 'buttery-crate',
      line: 'Whatever is in the bottom crate at the buttery has been winning for years. ' +
        'I would not drink it. I would absolutely culture it.' }),
    iain: Object.freeze({ spot: 'old-pump',
      line: 'That pump in the fellows’ garden was condemned in ’54 and the lead is still in it. ' +
        'Things live in there that have made their peace with the lead.' }),
    eilidh: Object.freeze({ spot: 'boathouse-timbers',
      line: 'Go down to the boathouse and feel below the waterline. Anything that came up the river ' +
        'from the sea is holding on there, and some of what comes out of the sea is worth seeing in the dark.' }),
    agnes: Object.freeze({ spot: 'glow-stones',
      line: 'I walk past the Glow Stones at two in the morning and the moss is not as dark as moss should be. ' +
        'Take a swab out there some night, and take it seriously.' }),
    lorna: Object.freeze({ spot: 'statue-lichen',
      line: 'Nobody has cleaned the founder’s plinth since the founder. The north face is a hundred ' +
        'years of lichen, and whatever lives dry and bright on stone lives in it.' }),
    priya: Object.freeze({ spot: 'allotment-soil',
      line: 'I pulled a carrot up at the allotments and the colonies on it were orange. ' +
        'Same colour as the carrot. I have been thinking about that all week.' }),
    rab: Object.freeze({ spot: 'river-mud',
      line: 'Bread taught me this: the dull place is where the interesting things are. ' +
        'The river mud at low water is the dullest place on this campus.' }),
  });

  /*
   * What this person would tell you today, or null when they have nothing you need:
   * the tip is only offered while their spot can still give you a part you lack.
   */
  function tipFrom(record, personId) {
    const tip = TIPS[personId];
    if (!tip) return null;
    const r = sanitise(record);
    const spot = spotsById[tip.spot];
    const worth = spot.pool.some(function (entry) {
      const strain = byId[entry[0]];
      return strain.parts.length && !r.found[strain.id];
    });
    return worth ? { spot: spot, line: tip.line } : null;
  }

  /* The strains that carry a part, for the field notes and for a tip-off. */
  function carriers() { return STRAINS.filter(function (s) { return s.parts.length > 0; }); }

  /*
   * Where to send somebody who has not found a strain yet: the spot whose pool gives
   * it the best chance. This is what an NPC's tip-off is, and the hint is the place,
   * never the organism, so the find is still yours.
   */
  function bestSpotFor(strainId) {
    let best = null;
    let bestShare = 0;
    for (const spot of SPOTS) {
      let total = 0;
      let mine = 0;
      for (const entry of spot.pool) {
        total += entry[1];
        if (entry[0] === strainId) mine = entry[1];
      }
      const share = total ? mine / total : 0;
      if (share > bestShare) { bestShare = share; best = spot; }
    }
    return best;
  }

  /* What is still out there, for a tip-off: the carried strains not yet found. */
  function missing(record) {
    const r = sanitise(record);
    return carriers().filter(function (s) { return !r.found[s.id]; });
  }

  return {
    KEY, ACTION, PLATES, STRAINS, SPOTS, TIPS,
    sanitise, strainById, spotById, spotsIn, found, count,
    draw, refusal, canSwab, swab, grow,
    partsFound, chemicalsFound, carriers, bestSpotFor, missing, tipFrom,
  };
});
