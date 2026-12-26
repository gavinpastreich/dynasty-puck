# The auction room, for the league's commissioner

**Do this now:** open [`AUCTION_FOR_THE_COMMISSIONER.pdf`](AUCTION_FOR_THE_COMMISSIONER.pdf), download it, and send it to your league's commissioner with the message below.
They need nothing else: no account, no password, and nothing to start on your side.

## The message to paste

(Sending it on Saturday, December 26, or after? [This message](2026-12-26-messages-for-saturday/2-for-the-commissioner.md) is newer and says what would help most. One of the two is enough.)

> I've been working on an auction room for our league, for next summer's free agents, in place of CouchManagers. It knows our contracts, the cap and hometown discounts, and
> you'd run it. Could you try it? It takes about fifteen minutes. The PDF takes you through it step by step, on your phone or a laptop. It's only practice against the computer: nothing in
> it touches Fantrax or the real league. The last two pages are rule questions, with three that only you and the league can answer. No hurry, there's time until April.
> For those, tick the boxes and send me a photo, or just reply with the numbers.
> If something is odd, a photo of the screen and three words are enough.

Rather look than read? [Show the commissioner around](https://gavinpastreich.github.io/dynasty-puck/#/auction-admin?show=1) goes over the commissioner's tools in nine short steps, on a practice auction. It isn't in the PDF yet: the next one that is built names it at the top of page 3.

## What's in it

| Page | |
|---|---|
| 1 | What it is, and what it works out by itself |
| 2, 3 | Try it alone: first as a manager, then with the commissioner's tools |
| 4 | What to look at, the other ways the room could look ("Build your room" and its examples), how a test evening with a few managers goes, what hasn't been tried yet |
| 5 | The three questions only your league can answer, and four you answered on December 24, 2026, in case the league sees one differently |
| 6 | Fifteen more, with the answer the room has now, some small ones that need no answer, and what happens if it breaks |

The questions are the ones in [`AUCTION_DECISIONS.md`](AUCTION_DECISIONS.md), numbered from 1 here; its second column says which is which. The answers come back as a photo of
pages 5 and 6 or as numbers. Send Claude the photo, or the numbers with "from the PDF" in front: "from the PDF, 1: the 2027 tab, 3: no drops".

Do they want to try it with managers next? That part is yours to start: [`AUCTION_TEST_NIGHT.md`](AUCTION_TEST_NIGHT.md).

## Making the PDF again

After a change to the auction room or its rules, ask Claude to run this, or do it yourself:

`python3 tools/guide/build_auction_commissioner.py`

It does every step of pages 2 and 3 on a phone-size screen, takes the pictures on the way, and stops if a step no longer works as written. The words are in
`tools/guide/auction_commissioner.html`; the clocks, prices and dates come from the room's own settings. To try the steps at both sizes on the published test site, without making a PDF:
`node tools/guide/shoot_commissioner.js /tmp/shots --url=https://gavinpastreich.github.io/dynasty-puck/staging/`

It also stops, and writes no PDF, when a page's text or picture runs into its last line or a picture is missing (`tools/guide/pdf.js`, the same for every guide).

"Does it count right?" on page 1 has its numbers from `node tools/test/check_auction_referee.js --count 200 --seed 20261224` (317 auctions, 123,795 moves, trades included, every one agreed; run on December 24, 2026 at commit c6c97f84. Auctions added to the check since then change the count a little). Run it again after a
change to the auction's rules, and put the new numbers in `auction_commissioner.html`.
