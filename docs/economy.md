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
| Contract (16, spread over chapters 1-4; 7 of them second and third jobs from a client you have already delivered for) | 55-120 | 18-58 |
| Wager won against Dr Vance (6 in all, one-off, due at levels 2, 5, 8, 11, 14 and the glow-off at 16) | 70-300 (1.5x with the whiteboard) | half the XP |
| Achievement (31) | 25-100 | |
| New creature kind, daily puzzle, friendly bout, secret, chaos survived, gel read | | 6, 20, 18, 30-50, 8, 6+ |
| Culture tanks: first find of each variant (6 variants) | | 10-40, 120 in all |
| Bench work in a rank room (js/benchwork.js): first good result of the in-game day, per room job (5 jobs) | | 12 each, at most 60 a day |
| Characterising a sealed tube (js/unknowns.js): once each, 7 tubes, from level 6 to level 18 | 30-60 | 20-40, 196 in all |

Stars are the spine of both currencies: about half of all XP and most coins.

## The curve (cumulative, at the end of each chapter)

| Chapter | Typical XP | Typical coins | Completionist XP | Completionist coins |
| --- | --- | --- | --- | --- |
| 1 | 1,245 | 608 | 1,466 | 899 |
| 2 | 2,505 | 1,234 | 3,061 | 1,835 |
| 3 | 4,350 | 1,949 | 5,511 | 2,967 |
| 4 | 5,685 | 2,671 | 7,371 | 3,923 |
| 5 (secret) | | | 7,896 | 4,415 |
| 6 | 6,535 | 3,210 | 9,621 | 5,275 |
| 7 | 7,285 | 3,707 | 11,196 | 6,053 |

A typical level is worth roughly 230 XP and 110 coins, all told.

## Ranks

| Rank | XP | Typical player | Completionist |
| --- | --- | --- | --- |
| Postgrad | 450 | level 2 of chapter one | level 2 |
| Postdoc | 1,200 | chapter one's finale | late chapter one |
| Lecturer | 2,500 | chapter two's finale | late chapter two |
| Reader | 3,900 | chapter three's finale | mid chapter three |
| Professor | 5,500 | chapter four's finale | end of chapter three |
| Head of Department | 6,400 and pass The hand-over (105) | chapter six's finale | chapter six's finale |
| Dean | 7,200 and pass Nobody works alone (106) | chapter seven's finale | chapter seven's finale |

The rule: a quick first promotion to show the ladder exists, then one promotion per chapter,
landing with the finale. Playing everything brings each rank up to a chapter sooner, never more.
The two ranks past Professor (added December 2026, once chapters six and seven existed) are
appointments: each needs its XP *and* its chapter's finale passed (`after` in js/ranks.js).
XP alone used to hand a completionist both in chapter four, leaving chapters six and seven
with nothing to climb. Now everyone is promoted on those finales; once the XP is banked,
the header, the map and the tower stair say "Pass The hand-over to become Head of
Department", which is the late game's goal. A rank waiting for its finale shows nothing
of it (no hat) until then.
Anything that adds XP should keep a typical player inside the windows in the test.

## Lab gear (spent from XP, never lowers your rank)

Cat bed 200, faster incubator 300, cold shelf 500, notice board 600, whiteboard 800,
quiet room 1,200 (3,600 in all; the camera tripod went with photo mode). One piece is affordable early in chapter
one; a typical player who buys everything finishes the set in chapter four.

## Coins and the shop

- Cheapest item (the mug, 35) costs about a third of a level: a first buy after level one.
- Ordinary items top out at 200 (Priya's retainer), under half a chapter's coins.
- Limited pieces (240-280, one in the stall every third day) are the treats.
- The whole shop is 2,805 at list price: more than a typical player has earned by the end of
  chapter four, so there is always something left to want, and less than a completionist has.
- Hints cost 20, 30, then 45 on a level, under half a level's coins; the retainer halves that
  and the plant set takes a further quarter off.

## The late shop (chapters six and seven)

Three decorations are sold only to the ranks past Professor (`rank` on the item in
js/coins.js), hidden from the shop and the stall until you hold the rank: the brass
orrery (400) and the last head in oils (380) for a Head of Department, the gown and tam
(380) for a Dean, 1,160 in all. (They were 320 and 300 until December 2026, when chapters
three and six each gained a level: the extra stars paid a typical player enough to clear
the whole shop, and the last piece is meant to be still wanted at the end.) A typical player has about 400 coins left over when
promoted at chapter six's finale and earns about 500 more in chapter seven, so they buy
one piece at each finale and still want the last; a completionist has the lot. Each costs
at most three quarters of a late chapter's coins. Grant funding still runs ahead of the
campus list after chapter four (about £85k unspent by the end); a late campus piece is
the next sink if one is wanted.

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
(hearty 10, giant/swift/radiant 15, sport 25, prismatic 40: 120 in all; the four seasonal
strains from the open window pay nothing, they are for the album and the science fair), and no XP, so
sleeping through a hundred days cannot move a rank or empty the shop. Repeat harvests pay in
glow-off progress instead: three runs of the kind towards its stage, and the best variant's
small vigour bonus (1-5%, never more than the comforts set).

## The design board (js/genome.js)

Trimming the genome in the corner office pays once, not repeatedly: 40 coins for the first
design that divides, 20 for each design smaller than your previous best, and 150 the first
time one divides at syn3.0's 531 kb or below, which is the end of that line of work. Each
transposon screen costs a point of the day's energy, so the five unknown clusters are five
days of work if you insist on certainty, and a gamble if you do not. Nothing there pays XP.

## What changed in this pass (December 2026)

Before this, a typical player was a Lecturer at the end of chapter one and a Professor at the
end of chapter three, and a completionist was a Professor in chapter three's opening. Changes:

- Ranks moved from 150 / 500 / 1,100 / 2,400 / 4,200 to 300 / 1,200 / 2,500 / 3,900 / 5,200.
- Postgrad moved from 300 to 450: level one's own badges took a new player past 300, so
  they were promoted before they had done a second thing.
- Contracts spread over the campaign (first levels 1, 2, 3, 4, 6, 8, 11, 13, 16) rather than
  all opening by level 11, so later chapters still have jobs.
- Wagers pay 40 XP (was 70): they repeat, and luck should not outpace stars.
- Lab gear costs scaled up (1,650 to 3,950 in all) so it stays a goal past chapter one.
- The mug (25 to 35) and the rug (45 to 55), the two items that cost less than a quarter of a level.

## The clients and the rivalry pass (December 2026)

Seven second and third jobs were added to the board, and Dr Vance's wagers became six
one-off acts ending in the glow-off. Both are story rather than income, so the curve was
held where it was:

- Contract payouts were spread across sixteen jobs instead of nine, 55-120 XP and 18-58
  coins, rather than raising what the campaign pays in all. A job that follows another
  pays a little more than the first one did, and three of them pay a collectable part.
- Dr Vance's acts pay 70, 90, 110, 130 and 170, and the glow-off pays 300. They do not
  repeat, so the old 30%-of-arrivals faucet is gone; a typical player wins about half of
  them, which is close to what the old repeatable wagers paid over a campaign.
- A typical player is still a Professor inside chapter four (3.83), and a completionist
  no earlier than chapter three. Professor moved from 5,200 to 5,500 XP in December 2026,
  when chapter three gained a sixth level (Only in the middle): the extra stars brought the
  promotion forward into chapter three, and the rule is one promotion per chapter, landing
  with the finale.
- Friendships (js/friends.js) pay nothing at all: a collectable part nobody sells, a
  keepsake for the shelf, and being told something true. They are deliberately outside
  the curve.

## Grant season (December 2026)

Every three campaign levels passed (two terms a chapter: Michaelmas, Lent, Easter, then
year two) the lab is reviewed. `js/grants.js` marks the term out of 100: stars taken (60,
up to 9), achievements (15, up to 3), a contract delivered (10) and new creatures (15, up
to 3). The grade is Outstanding (85+), Excellent (70+), Strong (50+) or Promising; nobody
fails. The council pays **funding**: £10k plus £1k for every 5 marks, so £10k-£30k a term.

Funding is a third purse on purpose. It pays no XP and no coins, and it buys only the
campus list (kettle 22, library 36, market licence 44, fountain 51, greenhouse 58,
observatory 86, dye works 45; £342k in all, raised from £195k once chapters six and seven paid terms
too, so the last piece is chapter seven's to buy). The curve had no slack left after the clients pass, and
in-game days and growing cultures are next in line for an income, so grant season takes
none of it. The three campus perks use bonus kinds the shop already reads and stay small:
the kettle adds 3% vigour, the library 15% off hints, the market licence one stall slot.

| | Typical | Completionist |
| --- | --- | --- |
| A term | Excellent, 72-82, £24k-£26k | Outstanding, 90-100, £28k-£30k |
| Funding by the end of chapter two | about £102k (four pieces) | about £118k |
| Funding by the end of chapter four | about £202k (four pieces) | about £234k |
| Funding by the end of chapter seven | about £370k (the whole campus, £28k over) | about £483k |

The test holds a typical term to Strong or Excellent, keeps Outstanding for the
completionist, lets the first review buy something and the campus finish only in chapter
four, and caps coins, hints, stall and vigour bonuses from sets and campus together. Any
campus piece that adds coins or XP has to make room in the curve first.
