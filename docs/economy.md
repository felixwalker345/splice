# The economy

Splice pays in two currencies. **Experience (XP)** measures progress: it decides your rank
and is never taken away, and lab gear is bought from the part of it you have not spent yet.
**Coins** are for fun: decorations, hats, collectable parts and Priya's hints.

This page is the intended curve. `test/economy.test.mjs` holds the game to it by walking two
model players through the campaign with the real numbers (`tools/economy-model.mjs`; run
`node tools/economy-model.mjs` to print the table). If you add a payout or a price, check it
against the curve below, and change this page and the tests together.

## The two players

- **Typical**: passes every level, takes two stars first time and goes back for the third on
  one level in three. Meets Dr Vance about twice a level and wins half the wagers. Takes one
  contract a level when the board has one. Gets most achievements, but not the grinding ones
  (Honours, Shoestring, Steady hand, Cytologist, Free hand, Quartermaster). Skips the secret
  chapter.
- **Completionist**: three stars everywhere, every achievement, more wagers and contracts,
  more creatures, dailies and bouts, and the secret chapter.

## Where the money comes from

| Source | XP | Coins |
| --- | --- | --- |
| Each star, first time | 50 | 15 |
| First pass of a level | | 12 |
| Three stars on a level | | +25 |
| Chapter finale, first pass | | +40 |
| Contract (9, spread over chapters 1-4) | 80-200 | 25-80 |
| Wager won against Dr Vance (repeatable, 30% of arrivals) | 40 (60 with the whiteboard) | half the XP |
| Achievement (28) | 25-100 | |
| New creature kind, daily puzzle, friendly bout, secret, chaos survived, gel read | | 6, 20, 18, 30-50, 8, 6+ |
| Culture tanks: first find of each variant (6 variants) | | 10-40, 120 in all |

Stars are the spine of both currencies: about half of all XP and most coins.

## The curve (cumulative, at the end of each chapter)

| Chapter | Typical XP | Typical coins | Completionist XP | Completionist coins |
| --- | --- | --- | --- | --- |
| 1 | 1,370 | 645 | 1,690 | 986 |
| 2 | 2,695 | 1,290 | 3,370 | 1,952 |
| 3 | 4,255 | 1,955 | 5,210 | 2,938 |
| 4 | 5,285 | 2,572 | 6,860 | 3,896 |
| 5 (secret) | | | 7,390 | 4,428 |

A typical level is worth roughly 230 XP and 107 coins, all told.

## Ranks

| Rank | XP | Typical player | Completionist |
| --- | --- | --- | --- |
| Postgrad | 300 | level 2 of chapter one | level 2 |
| Postdoc | 1,200 | chapter one's finale | late chapter one |
| Lecturer | 2,500 | chapter two's finale | late chapter two |
| Reader | 3,900 | chapter three's finale | mid chapter three |
| Professor | 5,200 | chapter four's finale | end of chapter three |

The rule: a quick first promotion to show the ladder exists, then one promotion per chapter,
landing with the finale. Playing everything brings each rank up to a chapter sooner, never more.
Anything that adds XP should keep a typical player inside the windows in the test.

## Lab gear (spent from XP, never lowers your rank)

Cat bed 200, faster incubator 300, camera tripod 350, cold shelf 500, notice board 600,
whiteboard 800, quiet room 1,200 (3,950 in all). One piece is affordable early in chapter
one; a typical player who buys everything finishes the set in chapter four.

## Coins and the shop

- Cheapest item (the mug, 35) costs about a third of a level: a first buy after level one.
- Ordinary items top out at 200 (Priya's retainer), under half a chapter's coins.
- Limited pieces (240-280, one in the stall every third day) are the treats.
- The whole shop is 2,805 at list price: more than a typical player has earned by the end of
  chapter four, so there is always something left to want, and less than a completionist has.
- Hints cost 20, 30, then 45 on a level, under half a level's coins; the retainer halves that
  and the plant set takes a further quarter off.

## Set bonuses

Sets reward collecting without running away. The papers set (290 coins) adds 10% to every
payout; bought at the end of chapter two it returns about 130 coins over chapters three and
four, so it is worth having but does not pay for itself. The greenery set takes 25% off hints,
the night-shift lamps add one slot to the stall, and the comforts add 5% vigour in bouts.
A new bonus should follow the same rule: worth a quarter to all of its price over the rest of
the campaign, never more.

## Days and the culture tanks

The lab keeps its own calendar (`js/days.js`): energy limits the experiments you run at the
culture tanks, sleeping starts the next day, and nothing else in the game costs energy or
waits for a day. Tanks (`js/cultures.js`) pay coins only the first time each variant is found
(hearty 10, giant/swift/radiant 15, sport 25, prismatic 40: 120 in all), and no XP, so
sleeping through a hundred days cannot move a rank or empty the shop. Repeat harvests pay in
glow-off progress instead: three runs of the kind towards its stage, and the best variant's
small vigour bonus (1-5%, never more than the comforts set).

## What changed in this pass (December 2026)

Before this, a typical player was a Lecturer at the end of chapter one and a Professor at the
end of chapter three, and a completionist was a Professor in chapter three's opening. Changes:

- Ranks moved from 150 / 500 / 1,100 / 2,400 / 4,200 to 300 / 1,200 / 2,500 / 3,900 / 5,200.
- Contracts spread over the campaign (first levels 1, 2, 3, 4, 6, 8, 11, 13, 16) rather than
  all opening by level 11, so later chapters still have jobs.
- Wagers pay 40 XP (was 70): they repeat, and luck should not outpace stars.
- Lab gear costs scaled up (1,650 to 3,950 in all) so it stays a goal past chapter one.
- The mug (25 to 35) and the rug (45 to 55), the two items that cost less than a quarter of a level.
