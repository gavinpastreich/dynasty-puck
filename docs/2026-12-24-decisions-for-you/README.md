# Decisions for you

*Started December 24, 2026. Last changed December 24, 2026.*

Everything that waits for you, in one place, each with what I'd do. **Two ways to answer:**

- **In the chat with Claude:** the number and a word is enough, for example "1 yes, 4 yes, 6 no".
- **Right here:** tap the pencil at the top right of this file, write behind "Your answer:", then "Commit changes". Tell Claude "I answered in the decisions folder".

No answer means nothing breaks: I keep to what is marked "until then".

**Answered so far: 1, 2 and 3** (December 24, in the chat).

| # | The decision | What I'd do | By when |
|---|---|---|---|
| ✔ 1 | Put the new site live? | **You: not yet.** Staging goes on, the live site stays | When you say so |
| ✔ 2 | Pages you want back, or gone | **You: leave them under "Where did it go?" for now** | Done |
| ✔ 3 | The seven model changes | **You: fine, all seven** | They come with the new site |
| 4 | Player cards: five small choices | See below | When you've looked at them |
| 5 | Who hosts the auction | Your PC for now | About March 2027 |
| 6 | Contract calls: in the room, or in a Google Sheet | In the room | April 2027 |
| 7 | Five auction rules only your league can set | See below | April 2027 |
| 8 | A test night for the auction | An evening in January or February | Any time |
| 9 | Five facts only you know | A word each | Any time |
| 10 | A shorter instruction file for Claude | Yes | Any time |
| 11 | Advanced stats: which ones to add | One of three now | Any time |

---

## 1. Put the new site live?

The version on [staging](https://gavinpastreich.github.io/dynasty-puck/staging/) replaces the live one. It looks the same on a phone and a laptop, so check it on whichever you like.

Good days for it are the quiet ones without a lineup lock: Wednesday, December 30, for example. Old links and favorites keep working, and one step brings the old site back.
**One date to know:** the trade deadline is January 29. If the new site isn't live by mid-January, I'll bring the few fixes the live site needs for deadline night over to it by themselves.

What changes, in pictures: [Before and after](../2026-12-24-new-site-and-auction). *Until then: the live site stays as it is, and new things go to staging only.*

**Your answer (December 24):** don't push to live yet.

When you're ready, say "Follow docs/GO_LIVE.md. Yes, put the new site live."

## 2. Pages you want back, or gone

The menu went from 69 pages to 30. These are nowhere any more: Leaderboards, NHL Standings, NHL Team Stacks, Punt Planner, Market Check, "Mark sold" in the War Room, how active each GM is,
the draft-race extras, the Awards list, and two smaller cards. The first five come back quickly if you name them.

Two more could go: **My Page** (it only repeats other pages, and shows only for whoever built one) and **the badges** in League History (pure fun).
**I'd bring none back and keep these two.**

**Your answer (December 24):** keep them in "Where did it go?" for now. So none comes back, and that list stays in the menu.

## 3. The seven model changes

They come with the new site. All were tested on games or seasons they hadn't seen (one is plain sense), then checked again with separate code. 40 of our 622 players move by more than 2 points:
Solberg, Brandsegg-Nygard and Silayev up, Martone and Edvinsson down. **I'd take all seven.** To leave one out, say its number: "without model change 3".

**Your answer (December 24):** updating the models is fine. All seven are on staging and go live together with the new site.

## 4. Player cards

You wanted to go over these together. This is what they look like on a phone today (photos of the players show on the real site; the picture machine can't load them).

**The panel, when you tap a name:**

![The panel for a skater of your own and for another team's goalie](player-panel.png)

**The full page:**

![The top of the full page, and the numbers below it](player-page.png)

| | The question | What I'd do |
|---|---|---|
| 4a | The panel has nine buttons. Too many? | Keep the four big ones (Full page, Compare, Watch, Trade) and put the rest behind one "More" button |
| 4b | "Down 1.0 in 9 days: -1.8 from the rest of the league..." Is that worth a place in the panel? | Only when the value moved by 3 or more. The full page always has it |
| 4c | Which value first, dynasty or this season? | Dynasty first: it's a dynasty league. The full page has them the other way round now, and I'd make it match |
| 4d | The full page starts with five boxes. "Career NHL GP" only matters for a prospect who may graduate | Show that box only for players on a minors contract, so four are left |
| 4e | What's missing? Something you look up elsewhere for every player? | Your call. Advanced stats have their own number, 11 |

**Your answers:** 4a: &nbsp; 4b: &nbsp; 4c: &nbsp; 4d: &nbsp; 4e:

## 5. Who hosts the auction

Nothing gets built for this now. We act as if it runs on your own PC. Someone with a computer that is always on, or a small rented server, would be safer for an auction that lasts a week.
The options, with prices, are in the [hosting PDF](../2026-12-24-new-site-and-auction) you can pass around. **I'd decide by about March 2027.**

**Your answer (or who might do it):**

## 6. Contract calls: in the room, or in a Google Sheet

Before the auction each team says what happens with its expiring ELCs and RFAs. **I'd do it in the auction room:** it shows the price of every length and updates each team's cap as it chooses.
With a shared sheet, you'd paste its rows into the room and it fills in the calls. Both work today.

**Your answer:**

## 7. Five auction rules only your league can set

Everything else has a default that works ([all 23, with my suggestions](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_DECISIONS.md)). These are taste or precedent, so it's you or the league's commissioner:

| | The question | Until then |
|---|---|---|
| 7a | What does it cost to keep an RFA from the 2025 auction? The site uses last summer's formula, as you chose in September. The contract sheet's 2027 tab is $0.5M to $1M higher: Edvinsson for 2 years is $6.9M there, $6.4M here | Last summer's formula |
| 7b | A player won in a later auction, still under 27 when that deal ends: can his team keep him, or does he go back to the auction? | Back to the auction, like the 2026 ones in your sheet |
| 7c | A bid that puts a team over a **later** season's cap | Allowed, with a warning |
| 7d | A team drops a player in the summer, then wins him in the auction. Does it get the hometown discount? | Yes, and it still pays his dead cap |
| 7e | A team quits halfway through the auction | Nothing by itself: the commissioner sets its open spots to 0, or gives its players back one by one |

**Your answers:** 7a: &nbsp; 7b: &nbsp; 7c: &nbsp; 7d: &nbsp; 7e:

## 8. A test night for the auction

It was tested by scripts and by up to 15 automated browsers, never by people. Two or three of you are enough: the computer plays the other teams, and nothing in it is real.
**I'd pick an evening in January or February, and you try it alone once before.** Tell Claude the evening and how many come, and the invitation gets written for you.

**Your answer:**

## 9. Five facts only you know

| | The question | Until then |
|---|---|---|
| 9a | **Three IR slots per team** in Fantrax? No team has had more than three players there since September, but Fantrax doesn't say | Three |
| 9b | **Jet Greaves:** the sheet marks him RFA when his ELC ends in 2028, but he'll be 27 by then, and that makes him a free agent under the rule. Which counts? | As the sheet has him |
| 9c | **Colby Barlow** (Wags8210) is on BID at $0 in Fantrax, and on a minors contract in the sheet. Which is right? | The site follows Fantrax, and lists it under Commissioner Checks |
| 9d | Does your league's **Commissioner menu in Fantrax have an import** ("Import Rosters", a salary upload)? If so, which columns does it ask for? It would save typing about 50 contracts after the auction | Typed in by hand from a list |
| 9e | **Draft day:** is there a time limit per pick, and what happens when it runs out? Nothing the site has says so | Left out |

**Your answers:** 9a: &nbsp; 9b: &nbsp; 9c: &nbsp; 9d: &nbsp; 9e:

## 10. A shorter instruction file for Claude

The file every Claude session reads first (CLAUDE.md) has grown very long. A version with the same rules in fewer words is ready. It changes nothing on the site; later sessions just start faster.
**I'd switch: say "Use the new CLAUDE.md".**

**Your answer:**

## 11. Advanced stats: which ones to add

About 50 advanced numbers were tried against our 15 categories: does a projection get better with it? Most don't help, or help less than what the site already uses
(expected goals, high-danger chances, skating speed, linemates and ice time are on it now). MoneyPuck has no API; it gives away spreadsheet files, and the site reads two of them every night.
Lines and pairs are in a third one. The whole list with the test results: [advanced-stats.md](advanced-stats.md).

| | What | What the test says | What I'd do |
|---|---|---|---|
| 11a | **All shot attempts** (also wide and blocked) in the shots on goal projection | The one clear win: the miss gets 6% smaller over four past seasons, 1.5 to 3% this season. No new number on the page | Add it |
| 11b | **How his line is doing**, one line on the player page: "McDavid, Draisaitl and Podkolzin: 446 minutes together, 32 goals on 23.5 expected" | Good to look at, says little about what comes next | Add it if you'd read it |
| 11c | **How much of the shots his NHL team takes**, for goalie wins | 3% smaller over nine seasons, nothing sure this season | Test it again in February |

**Your answers:** 11a: &nbsp; 11b: &nbsp; 11c:
