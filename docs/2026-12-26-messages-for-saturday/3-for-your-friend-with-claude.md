# 3. For your friend with Claude

*Send the first box, and either the second (for their Claude) or the third (to do it themselves). Both is best: Claude finds what's wrong in the code, a person finds what's confusing.*

**First:**

```text
I've been building an auction room for my fantasy hockey league: 14 teams, a salary cap, up to 42 players up at once, each for 24 hours. It has to hold up for real next summer, so I'd like somebody to look for problems now. You can paste the next message into your Claude, or try it yourself with the one after it. Whatever you find, send it to me as it is. I'm not bringing it up with the league yet.
```

**To paste into their Claude:**

```text
A friend built an auction room for a 14-team fantasy hockey league, and wants a second opinion before real people use it next summer. Read this brief first. It says where everything is and what would help most:
https://github.com/gavinpastreich/dynasty-puck/blob/main/docs/AUCTION_REVIEW_BRIEF.md

Ground rules: read the public repository and run it on my computer only. Don't change it, don't open issues or pull requests, and run nothing in tools/ except the auction server and the auction tests the brief names. Some tests need Python or Playwright: ask me before you install anything.

In this order:
1. Money. Can a team end up over its cap, with an open spot it can't fill, or with the wrong contract length?
2. The clock. Can a player close early, late or twice? What if the server stops in the last minute and comes back?
3. Many people at once: 14 teams, 42 players, everybody bidding. What gets slow or wrong first? The brief has the command for a room with 42 players up
4. Getting in. What can somebody do with a link or a password they shouldn't have?
5. Then use it like a manager would, on a phone-size and a laptop-size screen. Where do you hesitate?

Prove what you report: the steps, what happened, what should have happened, the file and line. Say how sure you are and what you didn't look at. Finish with one message I can send back: the findings, worst first, in plain words, and the three things you'd do first.
```

**To do it themselves, about 20 minutes:**

```text
Practice auction, on your phone or laptop: https://gavinpastreich.github.io/dynasty-puck/#/auction-setup?practice=1
It's you against the computer, with real players and made-up money. Play as any team. You can't do anything wrong.

Try to: win a player, get outbid and win him back, find out who has the most money left, put a player up yourself, and find your roster for next season.

Then tell me:
1. What did you look for and not find?
2. Was there a moment when you didn't know if your bid counted?
3. Did a number ever look wrong?
4. What would annoy you after three days of this?
5. What would you take out?

If you feel like building: https://gavinpastreich.github.io/dynasty-puck/#/try-rooms puts the room together from pieces, best on a laptop. Send me a screenshot of yours.
```
