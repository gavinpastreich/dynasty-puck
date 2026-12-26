# The new site goes live

**What to do now:** tell Claude

> Follow docs/GO_LIVE.md. Yes, put the new site live.

That one yes covers the new pages. The eight [model changes](MODEL_CHANGES.md) come along; you said yes to them on December 24. Changed your mind about one? Add "without model change 3", for example.
Two small things are yours on the day: open the site once on your own phone, and send the league the message at the end of
["What managers will notice"](#what-managers-will-notice).

Nothing here happens by itself: if Claude isn't at work on this project that morning, send the sentence then. The steps below are for Claude, or for anybody
who knows git. The auction room comes along as practice only; the fantasy app stays hidden.

**Planned: Saturday, December 26, in the morning, done by noon Central.** The World Juniors start then, and the new version has a page for them. The night's refresh has
finished by then, and lineups don't lock before Monday. (A second refresh comes late in the morning: GitHub started it between 9:40 AM and 1:50 PM Central in the week before
Christmas. It does no harm, it only means waiting: see step 4 and "GitHub refuses the push?".) If it isn't that day: Wednesday, December 30, in the morning. Not on a Monday
(lineups lock) and not on January 29 (trade deadline). Allow an hour and a quarter: 10 minutes to prepare, 20 to 25 of checks, the switch itself in seconds, then up to half an hour
until everything is through, most of that waiting.

## Before (the day before, and again right before)

1. The owner has said yes, and knows that a merged page is hard to bring back later ([STAGING_REVIEW.md](STAGING_REVIEW.md)). A model change they
   don't want is taken out on the preview branch first, with its checks: in `tools/build_data.py` 1 with `ROS_ICE = {}`, 2 with `ROS_K_NEW = (1, 120)`, 6 with `AV_PART = False` and 8 with `ROS_SOG_ATT = None`; in
   `assets/js/engine.js` 3 with `E.SHO_COUNT = false`, 4 with `E.FREE_GRAD = false`, 5 with `E.SEASON_NOISE = 0.035` and 7 with `return null;` as the first line of
   `E.nextShare` (`node tools/test/check_switches.js` tries each of the four). The sentence about it goes from Rules & Methods and from [MODEL_CHANGES.md](MODEL_CHANGES.md) too.
2. In a fresh, full clone of the repository (about 280 MB), with an account that may push to it:

   ```
   git clone https://github.com/gavinpastreich/dynasty-puck && cd dynasty-puck
   git switch claude/happy-lamport-cxojhx
   bash tools/go_live.sh prepare                      # the live site's last fixes and data go into the preview branch
   bash tools/rescore_staging.sh && git commit -qam "Histories scored with the new site's formulas"      # a few minutes
   git push origin claude/happy-lamport-cxojhx
   ```

   `prepare` stops when a document was changed on both branches (the morning report, usually). It names the file and says what to type.
3. Wait 20 to 25 minutes for the checks. Then the newest commit in
   [the preview branch's list](https://github.com/gavinpastreich/dynasty-puck/commits/claude/happy-lamport-cxojhx) must have a **green tick**. A red
   cross: something failed, click it to see what. Look at that mark, not at the Actions page: the "Site checks" run there is always
   green, also when a check failed. No mark at all: nothing but documents came in. Then the mark of the newest commit further down that has one counts.
   From a terminal: `gh api repos/gavinpastreich/dynasty-puck/commits/$(git rev-parse HEAD)/status --jq '.state, .total_count'` says `success` and `9` when all have
   answered (12 when something of the auction room changed).
4. In [Actions](https://github.com/gavinpastreich/dynasty-puck/actions), no "Nightly data refresh" is running, its second part ("Does something need a look?") included: that one may save
   a small file a minute after the data, and then it's `prepare` and scoring once more.
5. `bash tools/go_live.sh check` ends with "Ready."
6. Open the [preview](https://gavinpastreich.github.io/dynasty-puck/staging/) once on a phone.

## The switch

```
bash tools/go_live.sh switch                          # puts it together here and checks it; nothing is live yet
git push --atomic origin main before-new-site         # this is the button
```

The second line is the only one that changes the site. `before-new-site` marks the old version, to come back to.

**GitHub refuses the push?** Something new reached `main` in the meantime, usually the night's data. Nothing has changed on the site. Throw the two local
copies away with this line, then do the last three lines of step 2 again (all three: the new data has to be scored again) and `switch`. (Not `git pull`, which git itself
suggests there: it stops half way, with conflicts in five data files.)

```
git fetch && git switch --detach origin/claude/happy-lamport-cxojhx && git branch -D main claude/happy-lamport-cxojhx
```

**It refuses only the mark** (some places may push branches and no tags)? The message names both every time, because they go together: what counts is the bracket behind `main -> main`.
`(fetch first)` or `(non-fast-forward)` is the case above. `(atomic push failure)` means that `main` itself was fine and the reason stands behind `before-new-site`. Then nothing has changed either, and
`git push origin main` alone is the button: the way back finds the old version without the mark. Not sure which it is? Try that line: GitHub refuses it as well when something new reached `main`.

## The first hour

(Step 3 needs a real phone, so it's the owner's. The rest is Claude's.)

1. **Actions**: "Deploy to GitHub Pages" goes green in a minute or two. If a refresh is running just then, it waits for that one first, up to 13 minutes. That
   can be the very one this push starts (step 2): then the new site comes with it.
2. **Nightly data refresh** should be in the list too: GitHub starts it by itself, because the settings changed (and after any push of more than 1,000 commits; this one has more than 3,000).
   Not there after five minutes? Start it by hand (its page, **Run workflow**, branch `main`). Both at once do no harm: the second changes nothing. It takes
   5 to 13 minutes, as every night. Until it is done the new pages show the old night's numbers, which is fine.
3. Open the live site on a phone that has used it before. It should show the new menu within ten minutes (GitHub keeps pages that
   long), with the same team, favorites, watchlist, My Page and plans.
   Still the old one? Then it was left open: that page goes on working as the old site and doesn't change by itself. Close it (on a phone, swipe the app or the tab away) and open
   it again, or reload the page.
4. After the refresh: the Dashboard's data time is new, the run has no red step, and Trade Values → What moved gives reasons for moves. Its note, "Dec 26: projection update", with players and
   their old and new value, is there from the switch on, but only with the four changes to the formulas: "What is new (4)" folded under it becomes "What is new (8)" with the refresh.
5. Try three old links: [Opponent Scouting](https://gavinpastreich.github.io/dynasty-puck/#/scout),
   [Signing Sim](https://gavinpastreich.github.io/dynasty-puck/#/signing), [Season Sim](https://gavinpastreich.github.io/dynasty-puck/#/season). Then
   [the preview](https://gavinpastreich.github.io/dynasty-puck/staging/): it opens the live site now, until the preview branch has something new.
6. When the refresh is through, both its parts (they write to `main` as well), the auction's set-up files, the documents people use and GitHub's checks are
   told that the live site is the place now:

   ```
   git switch main && git pull
   bash tools/go_live.sh after                        # one commit, here; it says what it changed
   git push origin main
   ```

   It stops if anything people use still names the preview. A line "look yourself: …" means that a sentence it wanted to change reads differently by now: put
   that one right by hand. Push refused? The last two lines again (`after` fetches what is new itself; a `git pull` would stop there). A second time it finds nothing to do. It leaves `CLAUDE.md` alone, and what
   tells the story of the preview (work logs, plans, answered decisions). Later that day the preview branch gets it too, before the next work
   there: `bash tools/go_live.sh prepare` and the lines it prints. (Not in the same minutes: both pushes start all the checks, and GitHub runs 20 jobs at a time.)

## The first night

- **Live scoreboard**: it needs nothing. A run that started before the switch finishes with the code it started with; the scores it writes are the same, the World Juniors' included
  (`main` has had that part since December 25).
- **The next day**: the refresh ran early in the morning and again by early afternoon (Central), and the second job of each run, "Does something need a look?", is green. A yellow note on a run says what the
  data gate held back and why; the site then shows the last good files, and the next night usually puts it right.
- Look at Trade Values → What moved and Prospects → Stock watch: moves should look like hockey news, not like everybody jumping.

## A week later

- `CLAUDE.md`, the instructions Claude reads first, comes along in its shorter version (your yes of December 24). Nothing to do.
- Was step 6 of the first hour done? `bash tools/go_live.sh after` answers "Nothing points at the preview any more that shouldn't."
- The commissioner's PDF ([AUCTION_FOR_THE_COMMISSIONER.pdf](AUCTION_FOR_THE_COMMISSIONER.pdf)) and the copy that goes with the message have had the live site's address since December 25: nothing to do. Do its
  links or its QR code say `/staging/` after all (the preview's older copy was kept in a `prepare`)? `python3 tools/guide/build_auction_commissioner.py` makes it again, in about 6 minutes.
- The paper on the draft room ([DRAFT_FOR_THE_COMMISSIONER.pdf](DRAFT_FOR_THE_COMMISSIONER.pdf)) opens the test version, the only place with that room until it goes live. Once it's on the live site: `bash tools/go_live.sh after`, then
  `python3 tools/guide/build_draft_commissioner.py` (3 minutes).

## Going back

One small thing wrong on one page? Fix that instead. Go back when pages don't open or the numbers are wrong. Tell Claude "Go back, docs/GO_LIVE.md",
or in the same folder (or a fresh clone):

```
git switch main && git pull
bash tools/go_live.sh back                            # puts the old code together here; tonight's data stays
git push --atomic origin main claude/happy-lamport-cxojhx
```

The old site is back when "Deploy to GitHub Pages" is green, about two minutes later, and on every phone within ten. A
**Nightly data refresh** starts by itself with it (not in the list after five minutes? Start it by hand), so that the numbers are the old projections again. That one takes a few minutes longer than usual: it works out
every night since September again.

- Push both branches, as printed. The preview branch gets a note that the live site went back. Without it, the next merge from `main`
  would delete the new version there too. If GitHub refuses the push, use the line under "The switch", then these three again.
- A fix made straight on the live site since the switch, and no `prepare` after it? Then neither version would have it. `back` names it and prints the line that
  brings it to the preview. Settings changed in `config/league.json` since the switch go back as well: put them in again by hand.
- `back` also undoes what `after` changed: the documents name the preview again, because that is where the new version is then.
- On people's devices nothing is lost. What they saved on the new site only (notes, tags, saved views) waits there
  unseen. One exception: "win him back" marks in the offseason planner move to My plan on the new site, and the old planner
  doesn't show them.
- To go live again later: the same steps from the top, with a new mark. Put `TAG=before-new-site-2` in front of `bash` in `check`,
  `switch` and `back`, and push that name instead of `before-new-site`.

## What managers will notice

- **A new menu**: 31 pages in eight parts instead of 69 (Mock Draft joins them after our playoffs). Old links, favorites and phone buttons open the right place, the search knows
  the old names, and Start Here lists what went where. A note on the Dashboard says so, until it is tapped away or three days have passed.
- **A new look**, a Settings page (90 color schemes, dark, light, text size), a card in the club's colors on a tap on a name (with eleven other looks and one of one's own), notes and tags on players, "What needs me today".
- **Player values move a little** ([eight changes to the model](MODEL_CHANGES.md): ice time, rookies, shutouts, prospects nobody would keep, the season odds, a week just begun, one missed game, shot attempts):
  0.6 points on average, more than 2 for 40 of 622 owned players, with the first seven together ([MODEL_CHANGES.md](MODEL_CHANGES.md) has what each does alone; the eighth
  moves Brock Faber down by 3 and nobody else we own by more than 1.4). The preview shows them all. Up most: Stian Solberg (+13), Michael Brandsegg-Nygard (+12),
  Anton Silayev (+10), Zayne Parekh (+9), Connor Bedard and Matthew Schaefer (+8 each). Down most: Porter Martone (-9), Simon Edvinsson (-5), Nathan MacKinnon, Jesper Wallstedt, Anton Frondell and
  Jake Oettinger (-4 each). Measured on December 24, both versions built from the same night's data.
- **Playoff and title odds are a little less sure**, above all the fifth change to the model: on the same night's data and with the first seven, Wags8210's playoff odds go from 34% to 46%, Kalamazoo
  Kangaroo's from 90% to 84%, everybody else's by 4 points at most. Title odds move by 2.5 points at most (Wags8210 4.5% to 6.9%).
- **A note on What moved**: from the switch on it says "projection update" with the date, whom it moved most, whom on one's own roster, and in a fold what is new (four changes, all eight from the first refresh on). That
  night's step is left out of everybody's change: it isn't hockey news. The note stands for as long as that night is among the days compared (up to 30). Prospects → Stock watch has it too, and the watchlist says
  that the projections were updated since a player was starred. On a Wednesday to Friday the night before still has the old version's Tuesday jump in it (change six: players whose team hadn't played in the new
  week yet), so their 7- and 30-day changes are off a little, by less than a point, until those nights are out of the window. Saturday to Monday there is next to none.
- "Mark sold" in the old Auction War Room is gone; the auction room keeps the sales.
- Somebody on very slow internet may read "Getting the new version of the site…" for a few seconds, once.

- **No auction room, yet**: it isn't in the menu, the search or the news of the live site until the league is told. A link to it opens it. To show it to everybody: tell Claude "show
  everybody the auction room", or set `auctionRoom` in `config/league.json` to `"menu"`.

**What to send:** three messages to copy, for the league, the commissioner and the friend with Claude: [docs/2026-12-26-messages-for-saturday](2026-12-26-messages-for-saturday/README.md).
With the league's go the guide ([`Dynasty-Puck-HQ-Guide.pdf`](../assets/Dynasty-Puck-HQ-Guide.pdf)) and, if you like, the picture `docs/NEW_SITE_FOR_THE_CHAT.png`
(`python3 tools/guide/build_news_card.py site` makes it again from the newest screens).

## What was rehearsed, and what couldn't be

On December 23, 2026, and again on December 24 with the shorter menu, all of it in copies of the repository: the switch, a push refused at each of the two pushes, the way back, and going live a
second time. Once more on December 25, with that day's code and these steps word for word, the refreshes after it (that day, Sunday, and Monday, when lineups lock), `after`, the way back with its own
refresh, and going live a second time. And that day again, with that morning's last changes: each of the three pushes refused once, a document changed on both sides, commands
given twice or too early, a phone that had used the old site (open, closed, offline, on a slow line, and back to the old version), and 236 old links of every kind. Here `prepare`, `check`, `switch`, `after` and `back` took seconds each, scoring the histories 2 to 4 minutes. `node tools/test/switch_check.js` repeats the part on people's devices. On December 25 once more with both sites as they are published, behind a
copy of GitHub Pages with its ten minutes: the old site left open, one and two tabs, reloads after 1, 9 and 11 minutes, the minutes before the first refresh, somebody who had tried the preview, 242 addresses
the old site gives out, back, and forward again. And a last time that afternoon with December 26 on the
clock, from a full clone: a night's data before it, a second one between `switch` and the push, a GitHub that takes no tags, `after`, back from a fresh clone without the mark, and live again
with `TAG=before-new-site-2`; then the straight way through once more with that afternoon's code. Every line of these steps took 5 seconds or less, scoring the histories 2:40 to 3:25 minutes, and the refresh after going back 3:30 minutes more than usual. Not rehearsed: GitHub itself (its queue, whether it starts the
refresh by itself as its documentation says, the real address), the Fantrax key (the copy kept the last good rosters, as the site does when Fantrax says no), and real
phones: the devices were Chrome with a profile the live site had filled.
