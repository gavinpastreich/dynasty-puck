# New decisions, December 24, 2026

**Short on time? [What to look at first](../2026-12-25-what-to-look-at-first.md), seven points, about 45 minutes.**

*Only what is new since your answers on December 24. The ones you already answered are in [decisions for you](../2026-12-24-decisions-for-you), and I go on numbering from there.*

**Answered on the evening of December 24, except 12 and the new 16.** Your answers stand under each number, with what I made of them. To add something: in the chat, or right here with the pencil at the top right, then "Commit changes".

| # | The decision | Where it stands | When |
|---|---|---|---|
| **12** | Put the new site live on Saturday? | **Open:** you want to test first. Nothing goes live without your yes | Your yes on Friday, or by 10:30 AM Central on Saturday, December 26 |
| **13** | Which look for the player card? | **B**, with the photo, cleaned up | Done on staging, and since then a new one from B, F and your own card. [Twelve designs to mark up](../2026-12-24-player-cards), and pieces for your own. One small question at its end |
| **14** | Five small things on the trade pages | **a, b and e: yes.** c and d: you're not sure, so they stay as they are | a, b, e done on staging |
| **15** | Which auction room? | **None of the 13 as they are:** pieces to put a room together yourself | [On staging, ready for you](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms). Send me a screenshot |
| **16** | Managers' names in two league files on GitHub: swap them for team names? | **Open**, small. I'd say yes | Any time |

---

## 12. Put the new site live on Saturday?

Staging is here: **https://gavinpastreich.github.io/dynasty-puck/staging/**

New since you last looked, about 15 minutes to go through:

1. **Colors.** [Settings, "Color scheme"](https://gavinpastreich.github.io/dynasty-puck/staging/#/settings?at=set-scheme): 90 to pick from, with your NHL club's among them, and four that are easier to tell apart, for color-blind eyes.
2. **The menu your way.** "Change this menu", at the bottom of the menu.
3. **[World Juniors](https://gavinpastreich.github.io/dynasty-puck/staging/#/wjc).** Prospects, then World Juniors: your prospects and their next game, everybody else's by team, the draft eligibles with their rank, and the drafted players nobody in our league has.
4. **Player cards.** Tap any name in [Players](https://gavinpastreich.github.io/dynasty-puck/staging/#/players); at the bottom of the card, "Another look for this card".
5. **Trades.** Build one in the [Trade Machine](https://gavinpastreich.github.io/dynasty-puck/staging/#/trade) and see whether it reads well from top to bottom. Then look at the ideas in the [Trade Finder](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder).

- **To say yes:** tell Claude "Follow docs/GO_LIVE.md. Yes, put the new site live." It takes about an hour, so say it on Friday, or by 10:30 AM Central on Saturday. If Claude isn't at work that morning, nothing happens until you send it.
- **Your part that day:** open the site once on your own phone, and send the league the message Claude gives you.
- **Why before noon:** the World Juniors start at 1 PM Eastern, noon Central. The live site already has the rosters and the schedule; the new page only comes with the new site.
- **If you say no, or nothing:** the live site stays as it is, and nothing breaks. The next good day is Wednesday, December 30.
- **If you change your mind later:** going back to the old site is one command, and I've rehearsed it.

**Your answer:** you'll test it later; this stays here as the reminder. The live site doesn't change until you say yes.

---

## 13. Which look for the player card?

This is the card that opens when you tap a name. You picked **B**; your answer and what came of it are below.

<details><summary>What I asked: the five first drafts, with pictures</summary>

Same player, same numbers, five looks. The pictures are the drafts of that day; the cards have changed since.

**You can try all of them:** on [staging](https://gavinpastreich.github.io/dynasty-puck/staging/#/players), tap any player, scroll to the bottom of his card and open **"Another look for this card"**. In that list, A is "Classic", B "Hockey card", C "Strengths first", D "Straight answers", E "Stat sheet", and my pick is "Hockey card with bars". Everybody can choose their own; the question is only which one people see who never choose.

![Five looks for a skater's card](card-looks-skater.png)

![The same five for a goalie, in the light version](card-looks-goalie.png)

| | What it's good at | What it gives up |
|---|---|---|
| **A. As it is now** | You know it | A lot of boxes; nothing stands out |
| **B. Hockey card** | Looks like hockey: his club's colors, a big name, two big numbers | The colored top takes some room |
| **C. Strengths first** | You see in a second what he helps with | No season stat line, only the bars |
| **D. Straight answers** | Four questions, four answers. Easiest for somebody new | Fewest numbers |
| **E. Stat sheet** | The most numbers, in tables you know from hockey sites | The longest of the five, and it reads like a spreadsheet |

**What I'd do:** B, with the bars from C in place of the row of season numbers.

</details>

**Your answer:** B, "assuming the picture of the player will also be there". The lines and how the information fits need cleaning up, and you weren't sure whether clubs have colors. Later: you want possible cards here on GitHub, to work on them.

**What I did with it:**

- **[Player cards: every design, to mark up](../2026-12-24-player-cards).** Twelve of them, first the new one from the best of B, F and your own card, with a line for your notes under each picture. The same page on staging puts them side by side with any player, and lets you [build your own](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-cards) from 27 pieces. One question is open at the end of it: should everybody start with L, the new one, or with something you build?
- B is the card everybody sees first on staging now, with the photo, fewer lines and the numbers in one grid. Whoever liked another look can still pick it.
- The colors on the card are the player's NHL club's.
- The 14 teams of our league have colors too, but the site picked them. Now there is a page to choose: [Team colors](https://gavinpastreich.github.io/dynasty-puck/staging/#/team-colors). Under "Ask the league, and put the answers together" it has a message for the group chat, and a place to paste everybody's answers.

---

## 14. Five small things on the trade pages

**a, b and e are on staging since your yes.** c and d stay as they are until you have an opinion.

- **a. One button "Trade" on a player**, instead of "Trade for", "Trade away" and "Trade finder" in different places. It would open the right page by itself. **Your answer:** yes. On staging.
- **b. "How this league values things" folded shut** in the Trade Machine on a computer too, as it is on a phone. It's good to read once, not at every trade. **Your answer:** "sure". On staging.
- **c. "Impact by team" folded shut** too. "In short" at the top already says the result. **Your answer:** unsure. Stays open, as it was.
- **d. Keep the name "Worth to the team"** for the number that says what a deal does for a team, given its roster and whether it's playing for this season. **Your answer:** unsure. The name stays.
- **e. In the Trade Finder, hide the deals that are worse for both teams** behind "Show the rest". When I asked, that was 4 of 19. **Your answer:** "I guess so". On staging, together with what you wrote about trades, below.

<details><summary>The two pages as they were when I asked</summary>

![The Trade Machine, before your answers](trade-machine.png)

![The Trade Finder, before your answers](trade-finder.png)

</details>

**What you wrote about trades,** and what the [Trade Finder](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder) does now:

- *Different things should count, and why a deal could work.* Every idea says what speaks for it and what stands in the way, for both teams.
- *A young player under team control isn't for sale.* He isn't blocked, but he comes last in the list of your players, and the page about him starts with "Probably not a thing" and the reason. The same goes for a player somebody paid a lot for: what was sent for him counts, and it would take at least that to get him.
- *One player, one suitor.* Under ["Trade away"](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder?mode=give) a player now has every team that could want him: why, what they could send, and what stands in the way.
- *Somebody you want.* Under ["Acquire"](https://gavinpastreich.github.io/dynasty-puck/staging/#/finder?mode=get) the page now says whether his team might let him go, and what he would do for you, each with reasons for and against.

---

## 15. Which auction room?

**Since your answer, first this: [Build your room](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms)** (on a laptop; in the menu under Auction room). The steps are [further down](#build-your-room-step-by-step).

**The 13 rooms: https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms?all=1**

It's one practice auction in 13 different rooms: a draft room like a fantasy football draft, a plain list, one player at a time, a board for the TV, a group chat, one for the commissioner, and more. Real players and our teams, but practice money, and the computer plays the others. None of them shows what a player is projected to cost.

Each room has five quick things to do (it times how long you need) and three questions. "Copy my answers" puts them into a message for the group chat.

**The real auction room has your layout now, too:** nominations on the left, six players across in the middle with the least time left first, any team's roster and money on the right, and chat and activity in their own strip at the bottom. No estimated prices anywhere. To see it, open the [practice auction](https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-setup?practice=1) on your laptop and press "Start a practice auction". It's a working room; the 13 above are there to find out what other people would like.

**To send around:**

- **The commissioner and the league:** the link to the 13 rooms, or [this page](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_ROOMS_TO_TRY.md), which says what each room is for and what to do.
- **Your friend with Claude:** [this brief](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_REVIEW_BRIEF.md). It tells their Claude where the code is and what we'd like a second opinion on. The repository is public, so the link is enough.

When the answers come back, paste them all at the bottom of the page with the 13 rooms, under "Everybody's answers", and you get one table. Or paste them to me.

**What I'd do:** the draft room on a laptop and "What needs me" on a phone. But I built them, so what the others trip over counts more than my pick. Only programs have clicked through them so far, no people.

**Your answer:** you're not sure the 13 rooms are what you were after. You want the parts as puzzle pieces that can be put together in different formats, first by you, then by others, and a screenshot should tell me what you built.

**What I did with it:** [Build your room](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms).

### Build your room, step by step

On a laptop, about ten minutes:

1. The page opens with a room already in it. Change that one, take a format at the top (one big part and a side, three columns, and so on), or press "Start empty".
2. Drag pieces from the left into the room. There are 18, each with a number: players up, bid box, rosters, everybody's money, chat... Drag their edges to make them bigger or smaller. Some have a menu for how they look, for example cards or a list.
3. "Try it" takes the building tools away and lets you play: a sample auction runs in your room. "Keep building" brings the tools back.
4. **"Use it in the auction room"**, at the bottom, opens the real auction room in your layout, with a practice auction against the computer. It opens a few minutes in, with more than 30 players up. Milwaukee has two open spots there: once you've won two players, "Start a new one" beside "Roster full" gives you another auction. The "Room menu" there has "Change my layout" to come back and move things; then press "Use it in the auction room" again. If the room says it was paused while you were away, press "Go on". It's your layout on your device; nobody else's room changes.
5. Is something missing? Take piece 18, "Something else", and give it a name, or write it into the box at the bottom right.
6. **Send me a screenshot,** taken while you're building, not in "Try it": the line at the bottom says your layout in words, so one picture is enough. "Copy it all" gives you a link that opens the same room, for the commissioner or anybody else.

It keeps what you built on that device. Once you're happy with it, I'd make it the room everybody starts with. If this way of putting things together works for you, the same can be done for other pages: the player card already has it.

---

## 16. Managers' names in two league files

The repository is public, so anybody can read what's in it. Before Saturday I had everything searched for private details. No password, key or e-mail address of a manager is in it, but two of the league's own draft sheets (the first minors draft from 2025 and the rookie draft from 2026, in `raw/2026-27/league`) have the managers' real names next to their picks. They've been there since the site began. The website itself never shows them.

- **a. Swap the names for the team names in both files.** Nothing on the site changes. The old versions stay in the project's history, where hardly anybody looks. *My suggestion.*
- **b. Leave them.** Fine too, if nobody in the league minds.

**Your answer:**
