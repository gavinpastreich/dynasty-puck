# New on staging, December 26, 2026

*This came to the test version after the new site went live. None of it is on the live site, and nothing breaks if it waits. About ten minutes to look through; I go on numbering from the [last list](../2026-12-24-new-decisions).*

Staging: **https://gavinpastreich.github.io/dynasty-puck/staging/**

**The shortest answer:** "yes to 17 to 22" in the chat, or only the numbers you want. You can also write under "Your notes:" with the pencil at the top right, then "Commit changes".

| # | What | What I need | What I'd do |
|---|---|---|---|
| **17** | Goalies' later seasons come back toward an average starter | Yes or no | Yes: the test is clear |
| **18** | A regular who is hurt early keeps a future | Yes or no | Yes, but the proof is thinner |
| **19** | A draft room for our minor league draft | Have a look; the commissioner has the last word | Show it to the commissioner in the spring |
| **20** | A badge for each team | Do you want the league to design them? | Send the survey when the chat is quiet |
| **21** | Two tours of the auction room, a card as a picture, and smaller things | Yes, or name what you don't want | Yes |
| **22** | Tonight's listed goalie counts before he is confirmed | Yes or no | Yes: it was right 47 of 48 times |

---

## 17. Goalies' later seasons

The site took a goalie's big season and carried it on for years. Over 21 NHL seasons the best goalies fell back: those worth 4 wins or more gave 3.7 three seasons later. The site said 5.8, with this change it says 4.0. This season's numbers stay the same.

**What you'd notice:** 22 goalies on our rosters move, 13 of them by more than 2. Jesper Wallstedt goes from 38.2 to 23.3 (from 5th in the league to 18th), Jake Oettinger from 17.0 to 6.1. Some young goalies gain.

**Your notes:**

## 18. A regular who is hurt early

Under 20 games in a season, the site gave a veteran nothing for all the years after. With this change he keeps his later seasons up to age 26, then a fifth less with every year, and nothing from 31 on.

**What you'd notice:** nothing today, nobody on our rosters is in that spot. It counts for the next star who gets hurt in October. The proof is thin: three players make most of the gain in the test. The numbers behind both changes are rows 9 and 10 in [MODEL_CHANGES.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/MODEL_CHANGES.md).

**Your notes:**

## 19. The draft room

[Try it](https://gavinpastreich.github.io/dynasty-puck/staging/#/draft-room): pick your team, press "Start a practice draft", and 13 computer teams draft against you, in today's order with its traded picks. No time limit, as you said, unless you set one. For the real draft every team signs in with a password, like in the auction.

<img src="draft-room.png" alt="The draft room: You're on the clock, pick 1.08, the players with a Pick button each, your queue on the right" width="820">

Two things came in on Saturday morning:

- **Compare** puts two or three players side by side: age, size, club, rankings, this season and last. From the list, your queue or a player's card.
- **Offer a trade**: press a pick on the board, or "Offer a trade", tick what each side gives, send it. Only that team sees it, and it can say yes, no, or change the offer and send it back. After a yes the commissioner enters it with one press. It covers this draft's picks; players and later picks still go through Fantrax. In a practice draft the computer always says no.

<img src="draft-room-compare.png" alt="Three players side by side, with a Pick button for each" width="820">

**For the commissioner there is [a paper of four pages](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/DRAFT_FOR_THE_COMMISSIONER.pdf)** with pictures: five minutes to try it alone, what a manager and the commissioner do, a list to try with two or three others, and the ten questions the league has to answer. "Download raw file" at the top right gives you the PDF to send.

It can run on the same home computer as the auction, beside it, with the passwords the teams have already: [the steps](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/DRAFT_AT_HOME.md). The program passed on a Windows PC and a Mac that GitHub lends; nobody has set it up at home yet. And it needs ten answers from the league: [the questions](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/wip/DRAFT_ROOM.md#questions-for-the-league). On the live site it would stay out of the menu until the league is told, like the auction room.

**Your notes:**

## 20. Team badges

[Design one](https://gavinpastreich.github.io/dynasty-puck/staging/#/team-colors): twelve to start from, "Surprise me", or your own shape, pattern, colors, letters and drawing. "Copy my answer" gives a line for the group chat; I put the fourteen lines into one file, and every page shows the badges. Until then nothing changes.

<img src="team-badges.png" alt="Twelve ready-made badges for a team" width="430">

**Your notes:**

## 21. The smaller things

- **The auction room explains itself.** [Start the tour](https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-room?show=1): ten steps in a practice auction whose clocks wait for you. You bid, get outbid, set a max and put a player up as you go. If somebody tests only one thing, this is the one to send.
- **The commissioner gets a tour too.** [Start it](https://gavinpastreich.github.io/dynasty-puck/staging/#/auction-admin?show=1): nine steps through the tools for running the auction. Pausing, giving a player more time and taking back a wrong bid are tried on the spot, in practice.
- **The auction by phone alone.** Three days of a slow auction were played on phones, and what made people stumble is fixed: a tapped alert opens that player's card, a saved max says whether you lead, and the commissioner's box for more time starts with the time a player has left. New: a magnifying glass finds a player among those who are up, and a tap on a heading under Teams & cap sorts the teams, by money left or open spots.
- **Five careful reads of the code** took out more than forty faults, each with a check so that it can't come back. The worst: a double click on a high bid answered its own "Are you sure?", and a bid window left open in one tab could bid for the team that signed in on another.
- **A commissioner's whole auction night** was played by a tester who had never seen the room, from the set-up to the list for Fantrax. No sale and no price went wrong, and the thirteen places where they got stuck are fixed.
- **Three more tools for the commissioner:** taking a rude message off the chat, entering a max bid for a manager who phones in, and, after the end, putting a player back up for bids in one step.
- **The real auction can run on your own computer:** one program, and [every step from the first install to next summer](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/AUCTION_AT_HOME.md). While your internet is gone nobody is sold, and with a copy in a shared folder somebody else can go on if the computer breaks. On a Windows PC that GitHub lends the plug was pulled three times in the middle of bids, and no bid was lost. Setting it up at home takes about an hour, best tried in spring.
- **A player's card as a picture** for the chat: "Save as a picture", at the bottom of any card.
- **Who to drop first** counts what a young player on a bad deal may still become. Salaries stand to the cent they were signed for: $10.85M no longer reads $10.8M.
- **"Your team's colors"** on [Make it yours](https://gavinpastreich.github.io/dynasty-puck/staging/#/yours), in one tap.
- **Small repairs:** a tab left open reads the rosters again, a page stays where you were reading when new games come in, and the smallest phones with the largest text fit everywhere.

<img src="auction-tour.png" alt="The auction room's tour on a phone: Bid with one tap" width="260"> <img src="card-as-a-picture.png" alt="A player's card as a picture" width="240">

**Your notes:**

## 22. Tonight's starting goalie

*(Came on Saturday morning.)* Daily Faceoff names a starter for every club and marks him "Confirmed", "Likely" or not at all. The live odds only listened to "Confirmed" and until then went by how often a goalie usually starts.

I counted the nine game nights on file since December 12. "Likely" was right for 47 of 48 clubs, even for backups who rarely play. A name without a mark was right 101 of 141 times. So with this change "Likely" counts as 95% of a start and an unmarked name as 70%.

**What you'd notice:** only on game days, in a week's win odds and in the goalie minimum ("about 1.0 more projected"). This morning no matchup would have moved by more than 3 points. No player's value changes. It's row 11 in [MODEL_CHANGES.md](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/MODEL_CHANGES.md).

**Your notes:**

---

**Still with you, no hurry:** a screenshot of the auction room you put together in ["Build your room"](https://gavinpastreich.github.io/dynasty-puck/staging/#/try-rooms). It becomes the room everybody starts with.
