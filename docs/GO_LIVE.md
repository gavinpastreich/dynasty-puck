# The new site goes live

For the day the owner says yes. Nothing here happens by itself. Rehearsed from start to finish in copies on December 23, 2026,
going back included. The auction room comes along as practice only; the fantasy app stays hidden.

**Good moment:** Wednesday, December 30, in the morning (Eastern), when the night's refresh has finished and no games are on. Not
on a Monday (lineups lock) and not on January 29 (trade deadline). It takes about 20 minutes, most of it waiting.
To hand it to Claude: "Follow docs/GO_LIVE.md. Yes, put the new site live."

## Before (the day before, and again right before)

1. The owner has said yes, and knows that a merged page is hard to bring back later (`docs/STAGING_REVIEW.md`).
2. In a fresh, full clone of the repository (`git clone https://github.com/gavinpastreich/dynasty-puck`, about 250 MB):

   ```
   git switch claude/happy-lamport-cxojhx && git pull
   bash tools/go_live.sh prepare                      # the live site's last fixes and data go into the preview branch
   git push origin claude/happy-lamport-cxojhx
   ```
3. On GitHub, **Actions**: "Site checks" is green for that push (about 12 minutes; start it by hand if it
   isn't in the list), and no "Nightly data refresh" is running.
4. `bash tools/go_live.sh check` ends with "Ready."
5. Open the [preview](https://gavinpastreich.github.io/dynasty-puck/staging/) once on a phone.

## The switch

```
bash tools/go_live.sh switch                          # puts it together here and checks it; nothing is live yet
git push --atomic origin main before-new-site         # this is the button
```

The second line is the only one that changes the site. `before-new-site` marks the old version, to come back to. If the push is
refused, something new reached `main` in the meantime: `prepare`, push the preview branch, `switch` again.

## The first hour

1. **Actions**: "Deploy to GitHub Pages" goes green in a minute or two.
2. Start **Nightly data refresh** by hand (Run workflow, branch `main`) unless it is already in the list. GitHub may not start
   it by itself after a change this big. It takes 10 to 15 minutes this once, because it works out every night since
   September again. Until it is done the new pages show the old night's numbers, which is fine.
3. Open the live site on a phone that has used it before. It should show the new menu within ten minutes (GitHub keeps pages that
   long), with the same team, favorites, watch list, My Page and plans.
4. After the refresh: the Dashboard's data time is new, Market Movers says "Projection update" and gives reasons for moves, and
   the run has no red step.
5. Try three old links: `#/scout`, `#/signing`, `#/season`. Then `/staging/`: it opens the live site now, until the preview branch
   has something new.

## The first night

- **Live scoreboard**: it needs nothing. A run that started before the switch finishes with the old code; the file it writes is the same.
- **The next morning**: the refresh ran twice without a red step, and its last step ("held back by the data gate") is
  green. If it held something back, the site shows the last good files, and the run says which and why.
- Look at Market Movers and the Prospect Radar: moves should look like hockey news, not like everybody jumping.

## Going back

```
bash tools/go_live.sh back                            # puts the old code together here; tonight's data stays
git push --atomic origin main claude/happy-lamport-cxojhx
```

The old site is back when "Deploy to GitHub Pages" is green, about two minutes later, and on every phone within ten. Then start
**Nightly data refresh** once, so the numbers are the old projections again.

- Push both branches, as printed. The preview branch gets a note that the live site went back. Without it, the next merge from `main`
  would delete the new version there too.
- On people's devices nothing is lost. What they saved on the new site only (notes, tags, saved views) waits there
  unseen. One exception: "win him back" marks in the offseason planner move to My plan on the new site, and the old planner
  doesn't show them.
- One small thing wrong on one page? Fix that instead. Go back when pages don't open or the numbers are wrong.
- To go live again later: the same steps, with a new mark: put `TAG=before-new-site-2` in front of `bash` in `check`,
  `switch` and `back`.

## What managers will notice

- **A new menu**: 50 pages in eight parts instead of 69. Old links, favorites and phone buttons open the right place, the search knows
  the old names, and Start Here lists what went where. A note on the Dashboard says so once, until it is tapped away.
- **A new look**, a Settings page (dark, light, text size), notes and tags on players, "What needs me today".
- **Player values move a little** (projections use ice time now): 0.4 points on average, more than 2 for 23 of 622 owned players,
  up most for Schaefer (+6.8) and Drysdale (+6.0). Playoff odds move by 3 points at most, title odds by 2. Measured on December 23.
- "Mark sold" in the old Auction War Room is gone; the auction room keeps the sales.
- Somebody on very slow internet may read "Getting the new version of the site…" for a few seconds, once.

**For the group chat** (with the picture `docs/NEW_SITE_FOR_THE_CHAT.png`; `python3 tools/guide/build_news_card.py site` makes it again from the
newest screens):

> The league site has a new look and a shorter menu: https://gavinpastreich.github.io/dynasty-puck/
> Your team, favorites, watch list and plans are still there, and old links still work. Can't find a page? Search for its old name, or
> look under Start Here. New: a list of what needs you today, notes on players, a Settings page. Player values moved a bit because the
> projections now count ice time. If something looks wrong, send me a screenshot.

## What couldn't be rehearsed

GitHub itself (its queue, whether it starts the refresh by itself, the real address), the Fantrax key (the copy kept the last good
rosters, as the site does when Fantrax says no), and real phones: the devices were Chrome with a profile the live site had
filled. `node tools/test/switch_check.js` repeats the device part.
