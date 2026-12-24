# The new site goes live

**What to do now:** tell Claude

> Follow docs/GO_LIVE.md. Yes, put the new site live.

That one yes covers the new pages and the seven [model changes](3-model-changes.pdf). Want one of the seven left out? Add "without model change 3", for example.
Two small things are yours on the day: open the site once on your own phone, and send the league the message at the end of
["What managers will notice"](#what-managers-will-notice).

Nothing here happens by itself: if Claude isn't at work on this project that morning, send the sentence then. The steps below are for Claude, or for anybody
who knows git. The auction room comes along as practice only; the fantasy app stays hidden.

**Good moment:** a day without NHL games. **December 24 and 25 are the best two for weeks**: the night's refresh then runs once on the new site before the first
games on Saturday the 26th, and lineups don't lock before Monday. After that: Wednesday, December 30, in the morning (Eastern), when the night's refresh has
finished and no games are on. Not on a Monday (lineups lock) and not on January 29 (trade deadline). Allow an hour: about 15 minutes of checks before the switch,
20 minutes for it, most of that waiting.

## Before (the day before, and again right before)

1. The owner has said yes, and knows that a merged page is hard to bring back later ([STAGING_REVIEW.md](1-whats-changing-START-HERE.md)). A model change they
   don't want is taken out on the preview branch first, with its checks: in `tools/build_data.py` 1 with `ROS_ICE = {}`, 2 with `ROS_K_NEW = (1, 120)` and 6 with `AV_PART = False`; in
   `assets/js/engine.js` 3 with `E.SHO_COUNT = false`, 4 with `E.FREE_GRAD = false`, 5 with `E.SEASON_NOISE = 0.035` and 7 with `return null;` as the first line of
   `E.nextShare` (`node tools/test/check_switches.js` tries each of the four). The sentence about it goes from Rules & Methods and from [MODEL_CHANGES.md](3-model-changes.pdf) too.
2. In a fresh, full clone of the repository (about 250 MB), with an account that may push to it:

   ```
   git clone https://github.com/gavinpastreich/dynasty-puck && cd dynasty-puck
   git switch claude/happy-lamport-cxojhx
   bash tools/go_live.sh prepare                      # the live site's last fixes and data go into the preview branch
   bash tools/rescore_staging.sh && git commit -qam "Histories scored with the new site's formulas"      # a few minutes
   git push origin claude/happy-lamport-cxojhx
   ```
3. Wait about 15 minutes for the checks. Then the newest commit in
   [the preview branch's list](https://github.com/gavinpastreich/dynasty-puck/commits/claude/happy-lamport-cxojhx) must have a **green tick**. A red
   cross: something failed, click it to see what. Look at that mark, not at the Actions page: the "Site checks" run there is always
   green, also when a check failed. No mark at all: nothing but data came in, and the mark of the commit below it counts.
4. In [Actions](https://github.com/gavinpastreich/dynasty-puck/actions), no "Nightly data refresh" is running.
5. `bash tools/go_live.sh check` ends with "Ready."
6. Open the [preview](https://gavinpastreich.github.io/dynasty-puck/staging/) once on a phone.

## The switch

```
bash tools/go_live.sh switch                          # puts it together here and checks it; nothing is live yet
git push --atomic origin main before-new-site         # this is the button
```

The second line is the only one that changes the site. `before-new-site` marks the old version, to come back to.

**GitHub refuses the push?** Something new reached `main` in the meantime, usually the night's data. Nothing has changed on the site. Throw the two local
copies away with this line, then do the last three lines of step 2 again (all three: the new data has to be scored again) and `switch`:

```
git fetch && git switch --detach origin/claude/happy-lamport-cxojhx && git branch -D main claude/happy-lamport-cxojhx
```

## The first hour

(Step 3 needs a real phone, so it's the owner's. The rest is Claude's.)

1. **Actions**: "Deploy to GitHub Pages" goes green in a minute or two.
2. Start **Nightly data refresh** by hand (its page, **Run workflow**, branch `main`) unless it is already in the list. GitHub may not start
   it by itself after a change this big. It takes 10 to 15 minutes this once, because it works out every night since
   September again. Until it is done the new pages show the old night's numbers, which is fine.
3. Open the live site on a phone that has used it before. It should show the new menu within ten minutes (GitHub keeps pages that
   long), with the same team, favorites, watchlist, My Page and plans.
4. After the refresh: the Dashboard's data time is new, Trade Values → What moved has a note that starts with "Projection update" and gives reasons
   for moves, and the run has no red step.
5. Try three old links: [Opponent Scouting](https://gavinpastreich.github.io/dynasty-puck/#/scout),
   [Signing Sim](https://gavinpastreich.github.io/dynasty-puck/#/signing), [Season Sim](https://gavinpastreich.github.io/dynasty-puck/#/season). Then
   [the preview](https://gavinpastreich.github.io/dynasty-puck/staging/): it opens the live site now, until the preview branch has something new.

## The first night

- **Live scoreboard**: it needs nothing. A run that started before the switch finishes with the old code; the file it writes is the same.
- **The next morning**: the refresh ran twice, and the second job of each run, "Does something need a look?", is green. A yellow note on a run says what the
  data gate held back and why; the site then shows the last good files, and the next night usually puts it right.
- Look at Trade Values → What moved and Prospects → Stock watch: moves should look like hockey news, not like everybody jumping.

## A week later

- `CLAUDE.md`, the instructions Claude reads first, still describes the rebuild and names pages and checks that have changed. A shorter one lies
  ready ([`docs/wip/CLAUDE_MD_PROPOSAL.md`](https://github.com/gavinpastreich/dynasty-puck/blob/claude/happy-lamport-cxojhx/docs/wip/CLAUDE_MD_PROPOSAL.md)): the ground rules and league facts word for word, only the middle is new. It's your file, so tell Claude "Use the
  new CLAUDE.md" if you want it.
- The auction server's set-up files (`tools/auction-server/deploy`, `test-night.js`) still name the preview branch and its address. Both go on working. Before
  the real auction Claude points them at `main` and the live address: "Point the auction set-up at the live site".

## Going back

One small thing wrong on one page? Fix that instead. Go back when pages don't open or the numbers are wrong. Tell Claude "Go back, docs/GO_LIVE.md",
or in the same folder (or a fresh clone):

```
git switch main && git pull
bash tools/go_live.sh back                            # puts the old code together here; tonight's data stays
git push --atomic origin main claude/happy-lamport-cxojhx
```

The old site is back when "Deploy to GitHub Pages" is green, about two minutes later, and on every phone within ten. Then start
**Nightly data refresh** once, so the numbers are the old projections again.

- Push both branches, as printed. The preview branch gets a note that the live site went back. Without it, the next merge from `main`
  would delete the new version there too. If GitHub refuses the push, use the line under "The switch", then these three again.
- On people's devices nothing is lost. What they saved on the new site only (notes, tags, saved views) waits there
  unseen. One exception: "win him back" marks in the offseason planner move to My plan on the new site, and the old planner
  doesn't show them.
- To go live again later: the same steps from the top, with a new mark. Put `TAG=before-new-site-2` in front of `bash` in `check`,
  `switch` and `back`, and push that name instead of `before-new-site`.

## What managers will notice

- **A new menu**: 30 pages in eight parts instead of 69 (29 until our playoffs are over, then Mock Draft comes in). Old links, favorites and phone buttons open the right place, the search knows
  the old names, and Start Here lists what went where. A note on the Dashboard says so, until it is tapped away or three days have passed.
- **A new look**, a Settings page (dark, light, text size), notes and tags on players, "What needs me today".
- **Player values move a little** ([seven changes to the model](3-model-changes.pdf): ice time, rookies, shutouts, prospects nobody would keep, the season odds, a week just begun, one missed game):
  0.6 points on average, more than 2 for 40 of 622 owned players, with all seven together ([MODEL_CHANGES.md](3-model-changes.pdf) has what each does alone). The preview shows
  four of the seven. The ice time, the rookies and the week just begun are worked out in the nightly build, so they come with the first refresh. Up most: Stian Solberg (+13), Michael Brandsegg-Nygard (+12),
  Anton Silayev (+10), Zayne Parekh (+9), Connor Bedard and Matthew Schaefer (+8 each). Down most: Porter Martone (-9), Simon Edvinsson (-5), Nathan MacKinnon, Jesper Wallstedt, Anton Frondell and
  Jake Oettinger (-4 each). Measured on December 24, both versions built from the same night's data.
- **Playoff and title odds are a little less sure**, above all the fifth change to the model: on the same night's data and with all seven, Wags8210's playoff odds go from 34% to 46%, Kalamazoo
  Kangaroo's from 90% to 84%, everybody else's by 4 points at most. Title odds move by 2.5 points at most (Wags8210 4.5% to 6.9%).
- **A note on What moved**: on the night the new version goes live it says "Projection update" and leaves that night's step out of everybody's change. It isn't
  hockey news. On a Wednesday to Friday the night before still has the old version's Tuesday jump in it (change six: players whose team hadn't played in the new
  week yet), so their 7- and 30-day changes are off a little, by less than a point, until those nights are out of the window. Saturday to Monday there is next to none.
- "Mark sold" in the old Auction War Room is gone; the auction room keeps the sales.
- Somebody on very slow internet may read "Getting the new version of the site…" for a few seconds, once.

**For the group chat:** send the guide ([`Dynasty-Puck-HQ-Guide.pdf`](5-guide-for-the-league.pdf), by what somebody wants to do) and, if you like, the picture
`docs/NEW_SITE_FOR_THE_CHAT.png` with these words. (`python3 tools/guide/build_news_card.py site` makes the picture again from the newest screens.)

> The league site has a new look and a shorter menu: https://gavinpastreich.github.io/dynasty-puck/
> Your team, favorites, watchlist and plans are still there, and old links still work. Can't find a page? Search for its old name, or
> look under Start Here. New: a list of what needs you today, the cheapest way to make cap space, who to call up from the minors, what your picks are worth, notes on players. Player values moved a bit, goalies and
> rookies most, because the projections got better. If something looks wrong, send me a screenshot.

## What was rehearsed, and what couldn't be

On December 23, 2026, and again on December 24 with the shorter menu, all of it in copies of the repository: the switch, a push refused at each of the two pushes, the way back, and going live a
second time. `node tools/test/switch_check.js` repeats the part on people's devices. Not rehearsed: GitHub itself (its queue, whether it starts the
refresh by itself, the real address), the Fantrax key (the copy kept the last good rosters, as the site does when Fantrax says no), and real
phones: the devices were Chrome with a profile the live site had filled.
