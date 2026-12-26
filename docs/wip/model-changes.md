# Model check, December 23

Seven questions about the numbers behind HQ, each tested on games, trades or prices the model hadn't seen. One change to the
projections, one refresh, better wording on auction prices, and the rest stays as it is. All of it is on staging only.
Ranges in brackets are 90% ranges: if one crosses "no difference", the result could be luck.

| Question | Answer | Changed? |
|---|---|---|
| Were the odds right? | Yes for weekly matchups and categories. Playoff odds were too sure (section 11) | **Yes** |
| Do this season's stats beat the preseason numbers at the right speed? | Yes, but players should be compared with players who get the same ice time | **Yes** |
| Injury returns, goalie starts, save % | Injury estimates were right on new lists; goalie settings were already the best | Injury numbers refreshed |
| Does shot quality help project goals? | Can't be tested yet: we only have 11 days of it | We now save it weekly |
| The league's own trade values | They describe trades they hadn't seen better than the model's values, probably | No |
| Auction prices | The range we show is honest: half of real prices land in it | Now said in words |
| How often does a player play, in the first days of a week? | Read wrong until December 24: values jumped on Tuesdays without a game (section 12) | **Yes** |
| How many games will he play in the next seasons? | Read from his last weeks until December 24: one missed game moved every later season (section 13) | **Yes** |

## 1. Were the odds right? (84 matchups, weeks 1-12)

**In plain words.** When HQ said 75%, the favorite won about 75% of the time. The odds HQ showed in the fall, before
December's fixes, were too sure of themselves; today's model, run on what was known at each lineup lock, is not.

| Favorite's chance | As shown at the time | Today's model at each lock |
|---|---|---|
| 50-60% | said 55, won 58 (13) | said 54, won 60 (15) |
| 60-70% | said 66, won 56 (17) | said 65, won 69 (26) |
| 70-80% | said 75, won 61 (18) | said 75, won 75 (16) |
| 80-90% | said 86, won 80 (22) | said 85, won 82 (14) |
| 90%+ | said 97, won 100 (14) | said 93, won 100 (13) |

- Error score (0 is perfect, 0.229 is what calling every game 50/50 gets): picking the team with the better record 0.204, HQ
  as shown 0.168, today's model 0.151. Against the better record, today's model is better by 0.053 (0.022 to 0.090).
- Weeks 11 and 12 came after December's settings were chosen, and they hold there too (0.160; every game 50/50: 0.250).
- Categories (1,260 calls): right on the whole. Hits, shots, assists and defense points are the ones HQ can call.
  **Penalty minutes and takeaways are close to coin flips**, whatever the page says.
- During the week (497 checks): favorites were given 80% on average and won 79%.
- Projected team totals: a fixed correction by category would not have helped. Assists, defense points and special-teams
  points ran 4-9% over the projection in weeks 1-10 and 4-10% under it in weeks 11-12.
- **Playoff odds: tested, not changed** (tested again in section 11, and changed there). The season simulation seems too sure of how good each team is. Letting teams differ
  more from their projection (the setting "Projection uncertainty" from 3.5% to 6%) lowered the error of the playoff odds
  from 0.118 to 0.112, but it helped only 5 of 14 teams and the range is -0.015 to +0.001. With one season and one playoff
  race that isn't enough. Worth checking again when the regular season ends. Until then, read a 95% in December as "very
  likely", not "done".

## 2. This season's stats against the preseason projection: one change

**In plain words.** HQ mixes the preseason projection with what a player has done, then pulls everyone a little toward the
average, because hot starts cool off. Until now "the average" was the whole NHL, so a first-liner was pulled toward third-liners.
Now he is pulled toward players at his position **with his ice time** (total and power play). Big-minute defensemen gain
most; low-minute forwards lose a little.

Used for defense points, goals, assists, shots, special-teams points and takeaways. How fast this season replaces the
preseason numbers was tested again and stays as it was. Penalty minutes, hits, blocks and Cor stay as they were too.

| Error against today's model (100 = same) | Games after the week 11 and 12 locks | Week by week from week 7 | Rest of the season, three past seasons |
|---|---|---|---|
| Defense points | 97.6 (94.9-100.6) | 98.8 (98.1-99.5) | 90-91 |
| Goals | 98.2 (97.3-99.2) | 99.2 (98.9-99.6) | 96 |
| Assists | 98.7 (97.5-100.0) | 98.5 (98.1-98.9) | 92 |
| Shots | 97.6 (96.1-99.0) | 99.0 (98.4-99.5) | 92 |
| Special-teams points | 98.7 (97.4-100.1) | 98.9 (98.4-99.4) | 92-93 |
| Takeaways | 99.0 (98.2-99.9) | 99.4 (99.1-99.7) | 96-97 |

Settings picked only from the weeks before did about as well in the first column (96.6-98.7), so this isn't the result of picking
the winner afterwards.

The weekly matchup odds got better with it as well, over the 84 matchups (log loss 0.519 to 0.511, better by 0.003 to 0.013).

**The 20 players whose dynasty value moves most** (rest of the numbers are full-season projections; injury refresh included):

| Player | Team | Dynasty value | Wins added | Goals + assists | Shots | Minutes a game |
|---|---|---|---|---|---|---|
| Matthew Schaefer | TommyG1095 | 98.9 → 106.1 | 15.7 → 17.0 | 64 → 67 | 249 → 255 | 27.3 |
| Jamie Drysdale | South Philly Gravy | 0.7 → 6.6 | 2.4 → 4.3 | 39 → 44 | 110 → 118 | 22.5 |
| Beckett Sennecke | Worcester Gators | 41.6 → 45.8 | 7.0 → 7.8 | 68 → 74 | 194 → 206 | 20.3 |
| Artyom Levshunov | Milwaukee Musketeers | 1.6 → 5.8 | -0.3 → 0.1 | 22 → 22 | 98 → 95 | 19.5 |
| Zach Benson | Colganites | 18.3 → 22.0 | 4.8 → 6.0 | 63 → 69 | 167 → 180 | 20.7 |
| Lane Hutson | TommyG1095 | 35.7 → 39.1 | 13.6 → 14.8 | 70 → 72 | 149 → 159 | 25.3 |
| Benjamin Kindel | Beginner's Luck | 14.1 → 17.3 | 0.7 → 1.2 | 45 → 48 | 160 → 165 | 17.7 |
| Sam Rinzel | Colganites | 19.4 → 22.4 | 4.2 → 5.0 | 36 → 37 | 134 → 135 | 19.9 |
| Moritz Seider | Book Hockey HC | 25.6 → 28.7 | 14.3 → 15.8 | 53 → 56 | 175 → 181 | 25.6 |
| Owen Power | Colganites | 1.8 → 4.8 | 3.2 → 4.1 | 41 → 43 | 115 → 119 | 24.6 |
| Simon Nemec | TommyG1095 | 1.9 → 4.9 | 1.7 → 2.5 | 33 → 34 | 125 → 125 | 21.0 |
| Jake Sanderson | Cake Eaters | 12.1 → 15.0 | 7.2 → 8.6 | 48 → 51 | 141 → 148 | 23.5 |
| Emmitt Finnie | Milwaukee Musketeers | 8.3 → 11.0 | 1.6 → 2.2 | 39 → 43 | 145 → 152 | 18.3 |
| Ryan Leonard | Kalamazoo Kangaroo | 27.6 → 24.9 | 6.1 → 5.6 | 57 → 56 | 195 → 195 | 14.6 |
| Connor McDavid | Upper Darby Rats | 19.3 → 16.6 | 17.9 → 17.6 | 131 → 130 | 229 → 245 | 23.8 |
| Charlie McAvoy | Upper Darby Rats | 16.3 → 18.9 | 10.6 → 12.0 | 53 → 56 | 117 → 126 | 24.5 |
| Adam Fantilli | Bethesda Bullies | 17.9 → 20.5 | 5.7 → 6.5 | 48 → 53 | 197 → 204 | 19.7 |
| Leon Draisaitl | Kalamazoo Kangaroo | 14.0 → 11.4 | 15.2 → 14.9 | 117 → 116 | 251 → 264 | 22.4 |
| Luke Hughes | Beginner's Luck | 23.0 → 25.5 | 8.4 → 10.1 | 48 → 53 | 182 → 189 | 24.6 |
| Brandt Clarke | Cake Eaters | 16.7 → 19.2 | 7.9 → 8.9 | 41 → 44 | 148 → 150 | 20.5 |

**The 14 teams** (6,000 simulated seasons before and after; a point either way is simulation noise):

| Team | Category wins, full season | Playoffs | Title |
|---|---|---|---|
| mcianfrani | 207 → 209 | 100% → 100% | 15.9% → 18.1% |
| South Philly Gravy | 200 → 201 | 100% → 100% | 18.6% → 18.6% |
| nebsnave | 189 → 188 | 99% → 99% | 11.3% → 9.6% |
| TommyG1095 | 187 → 188 | 99% → 99% | 10.7% → 10.9% |
| Upper Darby Rats | 185 → 185 | 99% → 99% | 15.2% → 14.9% |
| Cake Eaters | 183 → 184 | 97% → 98% | 11.9% → 12.8% |
| Kalamazoo Kangaroo | 177 → 175 | 90% → 87% | 3.7% → 2.6% |
| Book Hockey HC | 171 → 171 | 79% → 79% | 7.5% → 6.9% |
| Wags8210 | 163 → 164 | 35% → 38% | 5.3% → 5.5% |
| Beginner's Luck | 143 → 144 | 1% → 1% | 0% |
| Worcester Gators | 140 → 139 | 0% | 0% |
| Milwaukee Musketeers | 136 → 135 | 0% | 0% |
| Colganites | 119 → 120 | 0% | 0% |
| Bethesda Bullies | 88 → 88 | 0% | 0% |

## 3. Games played, injuries and goalies

**In plain words.** The injury estimates were right on lists they had never seen, and the goalie settings can't be beaten.

- **Injuries.** On the 681 entries on the nightly lists since December 11 (114 players), HQ expected 2.49 missed games each
  over the days played since; they missed 2.44. Only the "day-to-day, no date given" group came back sooner than expected
  (1.3 missed, 1.9 expected). The numbers were refreshed with 11 more days, as we do every few weeks. The one that moves:
  players listed as out for "months" now lose about 21 of the next 54 games instead of 17, because we have followed them longer.
  Newer numbers aren't clearly better than older ones on the new lists (from 4% better to 2% worse, depending on the age).
- **Goalie starts.** 34 other settings tested, and none beat today's over all locks. Goalies expected to play 40-55% of their team's
  games played 48%; those over 70% played a little less than expected (70% against 74%).
- **Goalie save %, wins, GAA and shutouts.** Refitted settings were no better on later weeks or on three past seasons
  (every range includes "no difference"). Save % is mostly luck: giving every goalie the average is only 1% worse this season (2-7% in the three before).

## 4. Goals and shot quality: not testable yet

HQ has kept MoneyPuck's shot-quality numbers only since December 12, and the site they come from shows only today's totals. A
fair test needs numbers from November and goals scored after. So HQ now saves one copy a week
(`raw/2026-27/moneypuck/`, three weeks in it already). **Earliest useful test: early February**, with eight weeks saved and
games after them. Data: MoneyPuck.com.

## 5. The league's own trade values: kept

**In plain words.** One set of values in the Trade Machine is fitted to this league's own trades: cap space counts for nothing,
picks count four times the model's value, this season counts double. No trade has been made since it was last fitted on all 28, so
there is nothing to refit. What was missing was a test on trades it hadn't seen.

- Leaving one trade out at a time, the league's values made the left-out trade look more even than the model's values did
  (0.105 against 0.135; difference -0.030, range -0.074 to +0.014; closer on 18 of 28). Probably real, not proven. **With model change 7 in (section 13)** neither is clearly better: 0.113 against 0.121,
  range of the difference -0.048 to +0.030, closer on 14 and further off on 13. So every trade page opens on the model.
- Fitted only on trades before this season, it was closer on all four trades made since.
- The pick number is loose: anywhere from 2 to 8 times fits nearly as well. Cap space counting for nothing is fairly firm.
- **Tested, not used:** letting this season count up to four times, and later years without a discount, was a little better
  still (0.095 against 0.105, range of the difference -0.020 to -0.001). The best setting just runs to the edge of whatever is
  allowed, on 28 trades, and it makes the trade pages slower on a phone. Look again after the trade deadline.

## 6. Auction prices: the range is honest, and now it's explained

**In plain words.** An auction estimate is a rough guide. At the 2026 auction half the players went for 0.6 to 1.2 times their
estimate, and 1 in 5 for less than half or about double. A $5M estimate means a 50-50 chance of $3M to $6M.

- The model misses by $1.04M on average on the 2026 auction (62 players); guessing the average price misses by $1.29M.
- **The 2025 auction tests the width of the range, not the price level** (corrected on December 24 after the second look in [`model-audit.md`](model-audit.md):
  the level was fitted on the same 148 contracts, and with today's engine 59% land inside, at 2026's level 21%). The range itself was never fitted to it: 148 contracts, priced with only the stats known
  then. Half of them (52%) landed inside the range, as they should.
- By price it isn't perfect. Under $5M the 2025 prices landed inside 29% of the time (too narrow), over $10M 84% (wider than
  it needs to be). A range that grows more slowly with the price fixed that inside one auction but came out too narrow
  when carried from the 2026 auction to the 2025 one, so the range stays.
- Now said in words on the Auction War Room, the auction room's Market page, the Cap page and Rules. The auction room's Nominate
  box shows the range for the player you're about to put up.

# Second round, December 23

Same rules: a change goes in only when it is better on games it wasn't fitted to. **Three changes came out of it** (7, 9 and 10). Ranges in
brackets are 90% ranges; in the tables 100 = today's error, under 100 = better.

**Not tried again**, because an earlier test already said no: refitting how fast each category moves off the preseason number;
a fixed correction by category; back-to-backs for skaters, teams and goalie starts; home ice and arena counting; opponent
effects on takeaways, penalty minutes and goalie starts; power-play role; recent form and recent ice time; tracking data; aging by
category; other goalie-start settings (35 of them); wider or narrower mid-week odds. Shot quality still can't be tested before
February.

## 7. Players with little NHL history: their preseason number now counts for less

**In plain words.** The preseason projection of a 10-year veteran is worth a lot. A rookie's is closer to a guess, yet HQ let both
count the same. Now a skater with fewer than 120 NHL games over the last three seasons moves faster toward what he is actually doing:
with no NHL games his preseason number counts for a quarter of the usual weight, with 60 for a bit over half, from 120 on for
all of it. Goalies stay as they were.

| Error against today's model | Everyone | Players under 120 games |
|---|---|---|
| This season, setting picked on weeks 2-8, scored on every game after the locks of weeks 9-12 | 99.3 (98.8-99.7) | 97.7 (96.5-98.9) |
| The same, only the week after each lock | 99.5 (99.2-99.7) | |
| Players in the league's own locked lineups, next week | 99.8 (99.6-99.9) | 98.3 (97.0-99.3) |
| 2024-25, first 13 weeks, rest of the season | 98.6 (97.7-99.5) | 96.4 (93.4-99.4) |
| 2025-26, the same | 98.5 (97.7-99.3) | 94.9 (92.4-97.3) |

- Hits gain most (95.2), then blocks (98.8) and shots (99.0); defense points and takeaways are a hair worse (100.6 and 100.7).
- Settings around it do about as well, so it isn't a lucky pick. Halving the weight for veterans too is 3% worse for them: their
  preseason numbers are good.
- The two past seasons use a stand-in for the preseason projection (the three seasons before), since the real ones aren't kept.
- Weekly matchup odds barely move: over all 1,092 pairings of locked lineups the error goes from 0.5255 to 0.5242
  (-0.0040 to +0.0009).

**Players it moves most** (full-season projections, December 23 data):

| Player | Team | NHL games before this season | Dynasty value | Goals + assists | Shots | Hits |
|---|---|---|---|---|---|---|
| Porter Martone | South Philly Gravy | 9 | 28.5 → 20.1 | 50 → 43 | 153 → 134 | 149 → 146 |
| Michael Brandsegg-Nygard | mcianfrani | 14 | 20.2 → 27.4 | 27 → 31 | 121 → 124 | 306 → 328 |
| Cole Hutson | Wags8210 | 14 | 71.6 → 78.1 | 54 → 56 | 183 → 186 | 90 → 90 |
| Anton Frondell | Upper Darby Rats | 12 | 16.5 → 12.1 | 47 → 45 | 171 → 159 | 58 → 60 |
| Victor Eklund | Cake Eaters | 1 | 13.5 → 10.6 | 49 → 39 | 104 → 97 | 185 → 201 |
| Easton Cowan | Milwaukee Musketeers | 66 | 5.8 → 8.1 | 42 → 43 | 133 → 135 | 113 → 116 |
| Matthew Schaefer | TommyG1095 | 82 | 108.3 → 110.5 | 68 → 69 | 260 → 264 | 48 → 49 |
| Beckett Sennecke | Worcester Gators | 82 | 44.7 → 45.7 | 73 → 74 | 208 → 210 | 72 → 70 |
| Connor McDavid | Upper Darby Rats | 225 | 16.6 → 16.7 | 130 → 130 | 245 → 245 | 58 → 58 |

Martone was projected for 0.97 points a game and has 0.39 after 36. Fifteen owned skaters move by more than 1; no team's playoff
chance moves by more than a point. Script: `tools/research/young_k.py`.

## 8. Tested and left alone

**In plain words.** The weekly odds and the playoff odds hold up when they're checked on far more cases than our own 84 matchups. A few
other ideas helped in past seasons or on paper, but not clearly here.

| Question | What we checked it on | Result | Changed? |
|---|---|---|---|
| Are the weekly odds right? | Every pairing of the 14 locked lineups, weeks 1-12: 1,092 instead of 84 | Favorites were given 72.9% and won 72.3% | No |
| Is any category too sure or too unsure? | The same, 15 categories | None clearly. Assists looked too unsure on the 84 matchups; that was the luck of the schedule | No |
| When HQ says 80% for the playoffs, is it 80%? | 120 practice leagues, below | Yes: said 88%, happened 87% | No |
| A goalie's GAA from his save % and the shots he and his team face | Five past seasons, and this one | Better in the past, not in our lineups, below | No, look again in February |
| Half of a goalie's shutouts from his GAA | The same | Next two weeks 99.0 (98.8-99.3) in past seasons, 98.4 (95.7-100.4) this season | No, goes with the GAA question |
| A goalie's wins pulled toward his team's record | The same | 99.1 (98.5-99.7) in past seasons, 100.5 (98.4-102.4) this season: Fantrax's preseason wins already know the team | No |
| Do goals against swing less than HQ assumes? | Random pairs of two starters a side, six seasons | GAA odds are a touch too unsure (error 0.6804, best 0.6796) | No, too small |
| Do players under 27 keep improving during the season, and older ones fade? | Half a percent a year on every rate, this season and two past ones | 99.5 (99.2-99.7) this season, 99.1 (98.6-99.5) in 2024-25, 99.9 (99.5-100.4) in 2025-26 | No, not the same every year |
| Are players worse right after an injury? | 167 returns after 3 or more missed games this season | Full ice time from the first game (100%, 98-101) and as many shots (103%); goals 87%, but 71-105 | No |
| The aging curves at both ends (18-22, 33 and older) | Ten seasons, 6,476 pairs of seasons | Within the noise at every age | No |

**Playoff odds.** Our league has had one playoff race, so we built practice leagues: 14 teams drafted from real players, a schedule,
and what those players really did each week in 2024-25, in 2025-26 and so far this season. 40 leagues a season, playoff odds at
three or four points in each, 6,160 in all.

| HQ's "projection uncertainty" | Said 11%, 50%, 71%, 88%: what happened | Error | Finishes inside the middle 80% |
|---|---|---|---|
| 0 (none) | 17%, 53%, 65%, 82% | 0.325 | 68% |
| **3.5% (today)** | **11%, 52%, 67%, 87%** | **0.317** | **76%** |
| 5% | 8%, 52%, 69%, 91% | 0.318 | 81% |
| 7% | 6%, 51%, 71%, 94% | 0.326 | 87% |

**Replaced by section 11:** these practice teams kept the same players all season, which ours don't. From this table alone, somewhere from 3.5% to 5% is right. The practice
leagues use a simpler copy of the model (no trades, no opponent effects), and leagues of one season share the same players, so three
seasons are closer to three tests than to 120.

**GAA from shots.** Save % is mostly the goalie, shots faced are mostly the team. Building GAA from the two cut the error over a
goalie's next two weeks in all five past seasons (97.9, 97.4-98.4) and probably this one (98.4, 96.3-100.5). But on the goalies our teams
actually started it did nothing (100.4, 98.6-102.4), and the GAA category over all 1,092 pairings got slightly worse (0.0055, -0.0053 to
+0.0180). So it stays out. It is the best idea to test again: by February there will be about twice as many games.

Scripts, all in `tools/research`: `pairs_check.py` (every pairing), `practice_leagues.py`, `goalie_shots.py`; `past_weeks.py --fetch` gets the past
seasons from the NHL once. The goals-against, age, injury and aging-curve rows were one-off checks without a script of their own.

## 9. Shutouts are counted now: level far more often than HQ said

**In plain words.** A team has 0 shutouts in most weeks, 1 in some and 2 rarely, so the shutout category usually ends level. HQ worked
the odds out with a smooth curve that is meant for big numbers, and said level too rarely. Now it counts: the chances of 0, 1, 2 and so on
for each team, from its goalies' starts. Wins, defense points and special-teams points were tried the same way and came out the
same as with the curve, so they keep it.

| Shutouts | How often level: really | HQ before | HQ now | Error before | Error now | Difference |
|---|---|---|---|---|---|---|
| Every pairing of this season's locked lineups (1,092) | 71% | 61% | 72% | 0.809 | 0.784 | -0.025 (-0.087 to +0.033) |
| Our 84 matchups | 68% | 54% | 64% | 0.875 | 0.839 | -0.037 (-0.071 to 0.000) |
| Random pairs of two starters a side, five past seasons | 67-76% | 57-64% | 67-75% | 0.825 | 0.795 | -0.030 (-0.039 to -0.020), better in all five |
| During the week (497 checks on our 84 matchups) | 69% | 64% | 64% | 0.577 | 0.576 | -0.001 (-0.011 to +0.009) |

| Other low counts, all 1,092 pairings | Error before | Error counted | Changed? |
|---|---|---|---|
| Wins (level 23.4% of the time; both ways say 22.8%) | 1.0048 | 1.0044 | No |
| Defense points, special-teams points, goals, assists, takeaways, penalty minutes, blocks | | within 0.0002 | No |

- The past seasons are what decides it: our own weeks are too few to prove it alone, and they point the same way.
- **The chance to win a matchup is as good as before**: over every pairing 0.5242 before and 0.5243 now, on our 84 matchups 0.5184
  and 0.5186, during the week 0.3827 and 0.3828. What changes is the shutout category's own odds, its tie share, and expected categories.
- Every page takes these odds from the same place, so the weekly preview, the live scoreboard, the season simulation, Try a lineup,
  the scouting page and the sandbox agree. The "Next week's ranges" card shows shutouts as whole numbers from the same counts.
- **Goalies are worth a bit less.** One more shutout brings half a category win if you were level and half if you were one behind: 0.42 on
  average. The curve said 0.66, more than the half a win it can ever bring.
- Just as fast: about 13 millionths of a second for one matchup's odds, before and now.

| Goalie | Season value in category wins | Dynasty value |
|---|---|---|
| Jake Oettinger | 13.2 → 12.0 | 19.9 → 16.9 |
| Jacob Fowler | 3.6 → 3.2 | 19.0 → 16.7 |
| Jesper Wallstedt | 9.2 → 8.9 | 39.8 → 38.2 |
| Logan Thompson | 9.0 → 8.3 | 9.0 → 8.1 |
| Linus Ullmark | 9.4 → 9.1 | 8.1 → 7.6 |
| Connor Hellebuyck | 8.0 → 7.7 | -2.6 → -3.3 |

The order of the goalies hardly changes, no skater's season value does, and no team's lineup for next week does. Two skaters move
because a dollar of cap buys a hair less now, which tips one close call each: the model re-signs them for one more year (Logan Cooley
+2.3, Adam Fantilli +2.0).

Scripts: `tools/research/shutouts.py` (past seasons), `tools/research/pairs_check.py` (`--curve` = the old way); `ENGINE=<an older engine.js>`
in front of `calib_weeks.js` or `calib_days.js` scores that version. The other categories were a one-off check without a script of its own.

## 10. A graduate nobody would keep is worth 0, not less

**In plain words.** HQ signs every prospect who graduates to a two-year, $1.5M entry-level contract. 44 fringe prospects came out slightly
below zero for it (the lowest Maxim Shabanov, -0.44), though a team can simply release them. Now their value stops at 0. The contract
itself stays in the projected cap space, because that is what teams here really do.

**What our teams did in 2026** (the contract sheet): 17 prospects had graduated; 16 were signed, 14 of them for two years, and one
was released (Colton Dach). By HQ's projections of late September, ten of the 17 were not worth the $1.5M. Nine of those ten were signed anyway:

| | Not worth it in September | Worth it now |
|---|---|---|
| Signed | Finnie, Hryckowian, Kapanen, Korchinski, Minten, Öhgren, Savoie, Silovs, Sourdif | Finnie (+$4.3M), Minten (+$1.7M); the other seven still not (together -$2.9M) |
| Released | Dach | Dach (+$3.4M) |

So signing them wasn't a mistake: the two that worked out paid for the other seven, and the one released would have paid too. A
model that released all ten would have been wrong about what nine of the ten teams did.

- **Value:** an MNR player's seasons after he graduates never add up to less than 0. 44 players go to 0, everyone else stays.
- **Cap space:** unchanged. 15 of the 45 prospects graduating this season aren't worth $1.5M by today's projections; their contracts are
  $22.5M of the league's commitments for next summer, against $372M of space (6%). If teams release one in 17 again, that is two or three players, about $4M.
- The planner, Cap Space, the player's page and the War Room show the same two-year contract as before; the planner still lets you
  release him. The Cap page calls these players "Borderline", not "Sign ELC".
- One summer and 17 players is little. Look again after next summer.

## 11. The playoff and title odds were too sure

**In plain words.** The season simulation plays the rest of the season many times. In each one every team is a bit better or worse than
its projection, for the whole season: trades and pickups still to come, long injuries, players who surprise. HQ let that be about 3.5%.
It is 6% now. Teams near the line move toward 50%, the favorites for the title give a little back. The odds of a single matchup don't change.

**Why it was missed in section 8.** The practice teams there kept the same players all season. Ours don't: over eight weeks, moves alone
change what a team can expect by about 0.6 categories a week. With moves of that size in the practice leagues (set on our rosters, not on the odds), 6%
came out best whichever season was left out, and it then beat 3.5% on who finishes ahead of whom in all six left-out seasons.

| Odds of a playoff spot, six seasons of practice leagues (10,920 chances) | Said 12, 30, 50, 70, 88, 99%: what happened | Finishes inside the middle 80% |
|---|---|---|
| 3.5% (before) | 19, 34, 50, 68, 84, 97% | 72% |
| **6% (now)** | **15, 29, 48, 71, 88, 98%** | **82%** |

On our own 12 weeks, which had no part in the choice, 6% was better too: the error in who finishes ahead of whom went from 0.157 to
0.151 (better by 0.001 to 0.012), a place in the top 8 after week 12 from 0.142 to 0.135 (0.018 better to 0.002 worse: 14 teams are few).

**The 14 teams** (20,000 simulated seasons before and after, %):

| | Playoffs | Title |
|---|---|---|
| mcianfrani | 100.0 → 100.0 | 16.5 → 15.9 |
| South Philly Gravy | 99.9 → 99.6 | 18.6 → 17.5 |
| nebsnave | 99.6 → 98.6 | 10.4 → 10.7 |
| TommyG1095 | 98.6 → 96.9 | 10.6 → 10.8 |
| Upper Darby Rats | 98.4 → 96.5 | 15.2 → 14.8 |
| Cake Eaters | 97.5 → 95.2 | 12.5 → 12.3 |
| Kalamazoo Kangaroo | 90.1 → 86.8 | 3.3 → 3.7 |
| Book Hockey HC | 80.2 → 77.5 | 8.4 → 8.0 |
| Wags8210 | 33.9 → 41.7 | 4.5 → 6.1 |
| Beginner's Luck | 1.4 → 4.3 | 0.0 → 0.1 |
| Worcester Gators | 0.4 → 1.8 | 0.0 → 0.1 |
| Milwaukee Musketeers | 0.1 → 1.0 | 0.0 → 0.0 |
| Colganites | 0.0 → 0.0 | 0.0 → 0.0 |
| Bethesda Bullies | 0.0 → 0.0 | 0.0 → 0.0 |

- One size for the whole season is as good as one that shrinks with the weeks left.
- Our own weeks alone would ask for even more (10%), but two teams make most of that. Look again when the regular season is over.
- Scripts: `tools/research/practice_leagues.py`, `tools/research/season_sure.py`. Numbers: `docs/BUILD_NOTES.md`, "How sure the season odds are".

## 12. A week that has just begun counted as a whole one

**In plain words.** How often a player plays is read from the last ten weeks. For skaters each week counts half as much as the one after it (goalies 0.9).
On a Tuesday the new week moved all the others back a place, also for the teams that hadn't played in it yet, so half of what HQ knew about their
players was gone for a day or two and came back with their first game. Now a week moves the older ones back only by the share of its games the team
has played. A finished week weighs what it always did.

| The next 7 days' games of every healthy skater, asked every morning from October 20 to December 16 | Before | Now |
|---|---|---|
| Error on Tuesdays (games squared) | 0.549 | 0.504 (8% lower) |
| Wednesdays | 0.523 | 0.504 (4% lower) |
| Thursdays | 0.513 | 0.505 (2% lower) |
| Friday to Monday | 0.520 | 0.520 |
| All days | 0.524 | 0.513 (2% lower; goalies 0.1%) |
| Skaters whose share moved by more than 0.05 on a Tuesday | 20% | 3% |

**Who it moves** (December 24, evidence through December 22: 26 teams one game into week 13, five not started, one with two; built twice from the same night's data):
Stian Solberg 10.5 → 14.9, Victor Eklund 10.6 → 14.4, T.J. Hughes 0.4 → 2.4, Owen Power 4.7 → 2.8, Michael Brandsegg-Nygard 25.9 → 27.6, Dmitri Simashev
4.9 → 6.5, Cole Hutson 78.1 → 79.2. Jake Sanderson moves by 1.0, everybody else by less; no team's playoff odds by more
than 1 point. Power's games barely change: the others gain a little on him, and that tips HQ's call on keeping him in 2028-29 the other way. From Saturday to Monday hardly
anybody moves (1 skater in 100 or fewer by more than 0.05 in how often he plays; on a Tuesday 17).

To leave it out: `AV_PART = False` in `tools/build_data.py`. Checks: `tools/test/check_avail.py`, and `check_why.js` for the note on What moved.

**The night it goes live** What moved books the step from the night before to the projections. Saturday to Monday that step is close to nothing; on a Wednesday
to Friday the night before still has the old model's jump in it, and the 7- and 30-day changes of those players are off by that much until the night has left the window. With model change 7 in (section 13), which
takes little from the last weeks, that is less than a point (December 24, built with and without this change).

## 13. One missed game moved every later season

**In plain words.** A dynasty value adds up seven seasons. How many games a skater plays in the six later ones was read from his last few weeks, so one night
off cost him about 5 games in each of them, and came back a week later. Now it is 20% the last weeks and 80% his whole season so far, counted together with 40 games
at his preseason share. The weeks he misses go to a replacement, so his spot gives 95% of the games whoever he is.

| 19,182 looks at 1,575 skaters of nine past seasons (2016-17 to 2024-25), after about 20, 36 and 55 games | Before | Now |
|---|---|---|
| Next season's games, typical error (0 games if he left the NHL) | 24.3 | 24.0 (squared error 2.8% lower, range 2.0 to 3.6) |
| The rule picked on eight seasons, judged on the ninth | | 2.8% lower (2.2 to 3.5) |
| Seasons in which it was better | | 9 of 9 |
| Players who had missed one or two games lately | | 4.0% lower (1.4 to 6.5) |
| Games out of his roster spot, his own and the weeks filled (error as a share of the season) | 0.157 | 0.071 |
| Value of the spot in points, for players better than a replacement | | squared error 21% lower (18 to 24) |

**Newcomers.** Victor Eklund's preseason number was one game. Newcomers who outscored a replacement played 72 to 94% of the next season's games, the others 40 to 49%, so
a newcomer who does well is now taken at his own share of the season so far.

**What the test can't say.** Nobody kept the injury lists of past seasons. A week without a game stands in for a week out hurt, which makes the old rule look a little worse than it was.

**Who it moves** (December 24, this change alone): Victor Eklund 15.0 → 25.5, Bedard -10.9 → -2.5, Silayev 2.3 → 8.7, Rantanen -2.5 → 3.1, Faber 11.2 → 6.4, Bonk 3.1 → 7.8,
Solberg 9.0 → 13.7, Brandsegg-Nygard 19.5 → 23.6, Sennecke 41.5 → 37.9, Kindel 14.9 → 11.7. 25 of 622 owned players move by more than 2; prospects who aren't in the NHL and goalies don't move.
Nights with a jump of more than 25%, December 13 to 24: 24 before, 7 now.

**Left as it was:** goalies (level, and their injuries can't be rebuilt), and the games left this season: skaters without a preseason number who had played nearly every game went on to play 81% this season
(16 players) and 74% in the past (157), where the site says 70 to 74%.

To leave it out: `return null;` as the first line of `E.nextShare` in `assets/js/engine.js`, then `bash tools/rescore_staging.sh`. Every value and every season odd is then the
one from before the change (compared on December 24), the Rules page says the old rule, and `check_trade.js` tests it. Script: `tools/research/next_share.py`. Notes: `docs/BUILD_NOTES.md`, "Later seasons: one missed game is one missed game".

## 14. Every try counts for shots, not only the ones on goal

**In plain words.** Whether a shot gets blocked, misses or reaches the goalie is partly luck. How often he shoots isn't. So a skater's shots are now projected from both: half from his shots so far,
half from all his tries so far times his share on net (his own this season, pulled toward the one for his position with 200 tries). The preseason number counts as before.

| Squared error of the shots that followed, against shots alone | Skaters | Half and half (now) | Tries only |
|---|---|---|---|
| This season, the site's own projection of October 26, games since | 577 | 0.959 (0.942 to 0.975) | 0.948 (0.917 to 0.982) |
| ... of November 9 | 569 | 0.970 (0.955 to 0.986) | 0.963 (0.934 to 0.994) |
| ... of November 23 | 548 | 0.985 (0.973 to 0.997) | 0.984 (0.961 to 1.008) |
| Four whole seasons (2022-23 to 2025-26), games to December 21 against the rest | 2,525 | 0.964 (0.956 to 0.971), 4 of 4 | 0.951 (0.937 to 0.964), 4 of 4 |

The past seasons alone would go further (tries only, the preseason number for 8 games: 0.939), but there a plain projection stands in for Fantrax's; on this season's real one that is no surer than
before (0.966, 0.981, 0.997, the last two ranges across 1). Half and half is better everywhere and never far off.

**Our matchups:** 1,092 pairings of the locked lineups, matchup log loss 0.5243 → 0.5241 (-0.0007 to +0.0004), shots category 0.5538 → 0.5492 (-0.0106 to +0.0011). So: no harm, and a little better where it should be.

**Who it moves** (December 24, on top of the seven above it): 0.05 points of dynasty value on average, three of 622 owned players by more than 1, all three because the next contract is a close call:
Faber 9.5 → 6.9, Martone 19.6 → 18.4, Simashev 6.2 → 4.9. Shots a game: half of the skaters by less than 0.03, 19 of 20 by less than 0.08; Ovechkin 1.97 → 2.06, Faber 2.22 → 2.12.

**Not checked by the second tester**, who had finished. To leave it out: `ROS_SOG_ATT = None` in `tools/build_data.py`. On a night the NHL's list comes without the tries it leaves itself out, and the build report says so.
Scripts: `tools/research/shot_attempts.py --past`, `tools/research/pairs_check.py`. Notes: `docs/BUILD_NOTES.md`, "All shot attempts in the shots projection".

## All seven together

The live site's build and formulas against this branch's, both from the night of December 24 (rebuilt here, the live one gives the published values to the last digit). 622 owned players: 0.58 on
average, 85 by more than 1, 40 by more than 2, 10 by more than 5. Up: Solberg 9.0 → 21.8, Brandsegg-Nygard 19.4 → 31.8, Silayev 2.3 → 12.6, Parekh 8.4 → 17.1, Bedard -11.0 → -2.8, Schaefer 101.6 → 109.6.
Down: Martone 28.4 → 19.7, Edvinsson 5.8 → 0.8, MacKinnon 6.0 → 1.6, Wallstedt 39.8 → 35.9, Frondell 15.6 → 11.7, Oettinger 19.9 → 16.3. The first six alone, the same way: 0.47 on average, 33 by more than 2.

| Odds, 40,000 seasons each | Playoffs | Title |
|---|---|---|
| mcianfrani | 100.0 → 100.0 | 16.5 → 18.5 |
| South Philly Gravy | 99.9 → 99.6 | 18.3 → 18.5 |
| nebsnave | 99.5 → 98.4 | 10.6 → 8.8 |
| TommyG1095 | 98.7 → 97.2 | 10.8 → 11.4 |
| Upper Darby Rats | 98.4 → 96.6 | 15.2 → 14.2 |
| Cake Eaters | 97.6 → 95.6 | 12.6 → 11.3 |
| Kalamazoo Kangaroo | 90.1 → 83.6 | 3.3 → 2.7 |
| Book Hockey HC | 79.9 → 76.0 | 8.2 → 7.3 |
| Wags8210 | 34.2 → 45.6 | 4.5 → 6.9 |
| Beginner's Luck | 1.3 → 4.8 | 0.0 → 0.1 |
| Worcester Gators | 0.5 → 1.8 | 0.0 → 0.1 |
| Milwaukee Musketeers | 0.2 → 0.8 | 0.0 → 0.0 |
| Colganites, Bethesda Bullies | 0.0 → 0.0 | 0.0 → 0.0 |

## When this goes live

1. Merge, then let the nightly build run: it redoes the projections, the season simulation, Market Movers and the Prospect
   Radar by itself. By hand: `tools/build_data.py`, `tools/presim.js`, `tools/value_history.js` (about 3 minutes, it re-scores
   every night), `tools/prospect_radar.js`.
2. Nothing by hand for Market Movers: `tools/model_breaks.js` sees the first build with the change, keeps its date in
   `raw/<season>/values/model_breaks.json` and books the step to the projections, not to the players. All steps: `docs/GO_LIVE.md`.
