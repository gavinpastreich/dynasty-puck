# Second opinion on the seven model changes

December 24, 2026. Every claim in [`MODEL_CHANGES.md`](../MODEL_CHANGES.md) tested again with new code (`tools/research/audit_models.py`; the small checks behind rows 4 and the last
four were run once). Error is squared error, 100 = the old rule. In brackets: 90% range, players resampled. "Picked elsewhere" = the constants were chosen on the other seasons only.
Past seasons have no stored Fantrax projections, so a stand-in built from the three seasons before takes their place; this season uses the real ones.
Changes 9 and 10 came later: [their part](#changes-9-and-10-december-25) is at the end.

| Claim | My number | Same direction? | How sure |
|---|---|---|---|
| **1. Ice time:** 1-2% closer this season, 3-10% over the rest of three past seasons | Rest of five past seasons **95.0** (94.6-95.4), better in 5 of 5; 95.1 with constants picked elsewhere. This season: next week 99.2 (99.0-99.3), rest of the season from weeks 9-12 98.4 (97.9-99.1), our locked lineups 98.6 (97.7-99.6). No group worse: defensemen, forwards, top 75, rookies, players who missed time | Yes: **holds** | Very. The past gain is partly the weaker stand-in: expect 1-2% |
| **2. Rookies' preseason number:** under 120 NHL games 2% closer this season, 4-5% in two past ones | Under 120 games: five past seasons **95.6** (94.8-96.6), 5 of 5; this season 96.4 (94.6-98.5). No NHL games at all: 92.5 (88.2-97.8), 4 of 5. Players our teams own: 99.3 to 99.8. Together with change 1 the gains simply add up (93.4) | Yes: **holds** | Very for the group, but it hardly shows for our rosters |
| **3. Shutouts:** level 71%; the site said 61%, now says 72% | Our lineups, 1,092 pairings: level 71.2%. Five past seasons: really 68-76%, old 59-62%, new 70-74%; better in 5 of 5 and this season | Yes: **holds** | Very. Nothing was tuned |
| **4. Fringe prospects never below 0:** 44 players go to 0 | The reasoning is right (our rules let a team release a graduate). But **98** of 295 minor-contract players rise, by 0.13 on average: 45 were below 0, 53 already above it. Only 8 end at exactly 0. Nobody else moves | Yes: **holds**, the count doesn't | Sure of the count. The effect is tiny |
| **5. Playoff odds, 3.5% to 6%:** 88% said, 84% happened before, 88% now; better in six of six | Own practice leagues, five seasons, rosters changing about as much as ours do, drawn twice: 87% said, 83-85% happened before, 87-90% now. Finishes inside the middle 80%: 73-74% before, 83-84% now. Best size **5%** (picked elsewhere: 5% in 17 of 20 tries, 6% in 3). 6% scores only a hair better than 3.5%, in 2 to 4 of 5 seasons. With the first test's many trades: 6% clearly better, 5 of 5. With no moves at all: 3.5-5% best. Our own weeks 1-12 ask for 11% (6-15), 7.5% without the two furthest teams | Yes: **holds but smaller** | Fairly. 5 to 7% can't be told apart. 6% isn't too wide for our league |
| **6. Week in progress:** Tuesdays 8% closer, Wednesdays 4%, all days 2% | Without the morning's lineup, the same: Tuesdays 92.5 (90.4-94.5), 9 of 9 weeks; Wednesdays 97.3; all days 98.4. **With the lineup, as the site counts it for the week ahead:** Tuesdays 97.4 (95.9-99.1), 8 of 8; Wednesdays 99.8; all days 100.1 (99.2-101.0). Skaters who move clearly on a Tuesday: 18-21% before, 4-5% now | Yes: **holds but smaller** | Fairly: one season. The calmer Tuesdays are certain |
| **7. Later seasons' games:** 3% closer, nine of nine seasons | One season later **97.2** (96.5-98.0), 9 of 9; picked elsewhere 97.4; two and three seasons later 97.2 and 97.1. Better than a replacement: 95.7 (94.3-97.2). No NHL games: 94.0 (90.4-97.8). No gain: regulars who are hurt (99.3) and good players of 22 and under (101 as the rule stands, 111 with an age factor of mine on top) | Yes: **holds** | Quite. The past projected games are a stand-in |
| *Favorites:* given 72.9%, won 72.3% | 72.9% and 72.3%, scored with my own draws from the site's expected category totals. The difference could be 7 points down to 5 up: 14 teams, 12 weeks | Yes | Fairly |
| *Injuries:* 2.49 missed games expected, 2.44 missed | Skaters: 2.68 and 2.67 (difference -0.18 to 0.14). "Day-to-day" without a date is too gloomy: 2.0 expected, 1.5 missed | Yes | Quite. It is about 105 skaters counted on many days, not 681 cases |
| *Auction prices:* 148 contracts of 2025 the model never saw, 52% inside the range | **The model did see them:** the 2025 price level is fitted on the same 148 (`tools/research/auction_range.js`); only the range's width is new to them. That gives 59% today, not 52%. At the 2026 price level 21% fall inside, with the site's own market scaling about 30% | **No, not as worded** | Sure |
| *Trades:* neither clearly better | Their script again: closer on 14 of 28, difference -0.007 a trade (-0.048 to 0.030) | Yes | Not tested with my own code |

**What I'd change in the owner's page**

1. Row 4: "98 prospects gain a little (0.13 on average); 45 of them were below 0" instead of "44 players go from slightly below 0 to 0".
2. Row 6: add that the 8%, 4% and 2% are without the morning's lineup. With it, Tuesdays are 3% closer and the whole week is level. Sell it on the calmer Tuesdays.
3. Row 5: "better in all six" depends on how many trades the practice leagues make. Say "about 5 to 7% fits; we chose 6%".
4. Auction row: drop "which the model never saw" and the 52%. The width of the range held up on 2025; the level of next summer's prices is still a guess.
5. Row 2: add that over everybody our teams own the gain is under 1%.
6. Row 1: "about 5% over the rest of five past seasons, 1 to 2% this season".
7. Row 7: add that for good players of 22 and under the new rule isn't closer than the old one (they played 87% of the next season; nine seasons, 928 cases).
8. Injury row: "114 players, checked every day" instead of "681 new entries".
9. The favorites row is right; a range of about 6 points either way belongs next to it.

## Changes 9 and 10 (December 25)

New code again (`tools/research/audit_later.py`), written before reading the first tests (`goalie_keep.js`, `short_season.py`). Error is squared error one to six seasons ahead, later seasons
counting less, as in the dynasty value; for 9 the old rule = 100, for 10 counting nothing = 100. A season's real value is measured against that season's own replacement, 0 if below it or if
he played no NHL game. The stand-in for the site's value today goes together with the site's own 0.94 (59 goalies), with about the same spread.

**In short.** 9 holds: yes. 10 points the right way and is right for players under 28, but the proof is much thinner than the page said, and from 28 to 33 it was too kind to skaters. Because of that its fade was made shorter
the same evening: [what was changed](#what-was-changed-in-10-because-of-this). The rows on 10 below are about the first version, all of it up to 28 and nothing from 34 on.

| Claim | My number | Same direction? | How sure |
|---|---|---|---|
| **9. Goalies come back to the pack:** 20% less error over 21 seasons, as much less on unseen ones | From the end of a season (1,074 looks at 202 goalies): **79** (75-83), better in 19 of 19 seasons. From New Year, as the site stands now (nine seasons, the first test had four): **78** (72-85), 9 of 9. Constants picked on the other seasons: 79 and 76. Picked on what was known by 2015, scored after: 81. All six later seasons added up: 64 | Yes: **holds** | Very |
| *Worth 4 wins or more:* gave 3.7 three seasons later, the site said 5.8, now 4.0 | 3.9, before 6.1, now 4.1. The later seasons together: 14.0 given, 21.0 said before, 14.2 now. From New Year: 9.3, 18.1, 12.5, so if anything still a little high | Yes | Very |
| *339 goalies* | That is everybody who played a game. The first test scored 186 of them (20 games or more), mine 202 | **No, the count** | Sure |
| *Is it a handful of goalies?* | The ten it helps most make 42% of the gain (Holtby, Price and Quick first); without them 84. Only goalies still in the NHL: 78. Another stand-in, flatter or steeper: 79 to 80 (run once) | No, it is most of them | Very |
| *Same pull for young and old?* | Worth 4 or more at 24 and under: 61 (54-69), gave 17.7, before 31.8, now 21.9 (29 of them). 25 to 30: 73 (64-82). 31 and up: 84 (70-96). A pull of its own for each age group, or for starters, gains 0 to 2 points from the end of a season, 1 to 4 from New Year | Yes | Quite. No clearly better constants: the best ones score 99 to 101 of the site's from the end of a season, 93 to 102 from New Year |
| *Those just behind a replacement climb a little* | On average yes: 1.0 a season given, 0 said before, 0.9 now. But 77% of those later seasons brought nothing, and the 1.0 counts only the good ones, which a team knows afterwards. If only seasons count that looked good before they began: 0.0 next season, 0.3 to 0.6 after. At 24 and under it holds that way too: 2 to 3 wins a season from the second one on (42 looks) | Yes for the young, **on average only for the others** | Quite |
| *22 move, 13 by more than 2;* Wallstedt, Oettinger, Ullmark, Commesso; this season stays | Exactly the same, and nobody but goalies. The auction estimates move too: Kochetkov $4.5M → $3.3M for next summer | Yes | Sure |
| **10. A regular under 20 games keeps a future:** about 40% less error for 544 skaters, 22% less for 132 goalies | **308 of the 544 didn't play a game that season.** The site has no numbers for such a player, so the rule does nothing for him (Kucherov 2020-21 was one, and most of the first test's gain without Werenski). The first test also looked two seasons ahead, the dynasty value counts six. Skaters with 1 to 19 games, six seasons: **79** (60-105); two seasons: 60 (49-99). The first test's own code with those two things changed: 80. Goalies with 1 to 19 games (104): **78** (65-100) | Yes: **holds but smaller** for skaters, the same for goalies | Little. Without Werenski 98 (89-109); goalies without Price and Lehtonen 95 (85-122) |
| *All of it up to 28* | Skaters under 28: 74 (53-97). Those better than a replacement the season before: 7.4 given over the later seasons, the rule says 6.5, until now 0 (11 of them, one gone a year later). Goalies 2.9 and 2.9 (26) | Yes: **holds** | Quite for the direction, little for the size |
| *Then a smaller part, nothing from 34 on* | Skaters 28 to 33: **145** (113-299), further off than nothing at all. Better than a replacement before: 1.6 given, the rule says 4.6 (12 of them; Tarasenko and Seguin are most of it). For the next two seasons alone the rule is no worse than nothing (84); it goes on too long. Goalies 28 to 33: 75 (61-105), 1.3 given, 2.0 said. 34 and up: next to nothing given, skaters and goalies | **Not for skaters of 28 to 33** | Fairly: few cases, but the same seen after 20, 40 or 60 team games, and with the first test's code (121) |
| *Do healthy but unwanted skaters get a future they don't deserve?* | No. In and out of the lineup: 0.8 given, the rule says 0.5 (168). One stretch of nearly every game, so most likely hurt: 2.2 and 2.3 (40). No better than a replacement the season before: 0.6 and 0.3 (207) | - | Fairly: the week-by-week reports show the pattern, not the reason |
| *Nobody moves today; Boldy, Quinn Hughes, Makar with 12 games* | One moves by 0.02. 17.3, -8.0, 5.2; 23.9, -13.3, 8.9; 27.0, -14.1, 9.8: the same. With no game at all they stay at -8.0, -13.3 and -14.1 | Yes | Sure |

### What was changed in 10 because of this

All of the later seasons up to 26 on January 1, then a fifth less with every year, nothing from 31 on (`E.SHORT`, before 28 and 34). One rule for skaters and goalies: each group alone picks nearly the same ages
(26 to 30, 26 to 31). Counting nothing = 100:

| | First version | Now |
|---|---|---|
| Skaters, 1 to 19 games (235) | 79 (60-105) | **76** (58-99) |
| Goalies, 1 to 19 games (104) | 78 (65-100) | **75** (63-92) |
| Skaters 28 to 33 (86) | 145 (113-299) | 92 (79-157): 0.3 given, the rule says 0.4, before 0.8 |
| ... better than a replacement before (12) | 1.6 given, 4.6 said | 2.9 said |
| Skaters under 28 (125) | 74 (53-97) | 74 (54-97): 1.6 given, 0.9 said, both times |
| Goalies 28 to 33 (57) | 75 (61-105) | 72 (60-95): 1.3 given, 1.3 said, before 2.0 |
| Boldy, Quinn Hughes, Makar with 12 games | 5.2, 8.9, 9.8 | 5.2, 2.7, -1.5 |

- **Does it hold on cases it wasn't picked on?** Against the first version = 100. Ages picked on the other seasons: skaters 96 (90-100), goalies 97 (90-101). Picked on the goalies, scored on the skaters: 96; the other way round 96.
  Picked on one half of the seasons, scored on the other: 94 to 99, eight times out of eight. That is among fades of four years or more. With steeper ones allowed the goalies come out at 102 (92-111), and at 106 and 109 on two of
  the halves: a cliff follows single players.
- **The first test's own code**, with 1 to 19 games and six seasons: skaters 95 (88-99) of the first version's error, goalies 91 (79-101).
- 26 to 30, 26 to 32 and 27 to 31 are as good within a point or so. The gain is small. What it repairs is the part that was plainly wrong.
- **What it costs.** Skaters of 26 and 27 gave more than even their whole path (0.9 against 0.6; 44 cases), and the rule now takes a fifth of it from one who is 27.0. A good goalie of 30 can come back as well: Jonathan Quick, 30.9
  and hurt in 2016-17, gave 9.0. With his 17 games the rule still says 4.1 (4.8 before); with 10 or fewer it would have said next to nothing.
- **Today's league.** Nobody's value moves by it. Two owned goalies' later seasons do: Shesterkin, 31.0 on January 1, goes back to 0.0 (the first version said 1.8, 1.6, 1.3, 1.0), Montembeault by less than 0.05. Goalies of 31 to 33
  gave 0.4 in all six seasons (19 of them).

**What I'd do.** 9 and 10: go live as they are now. Nothing at all is plainly wrong for a hurt 25-year-old star. The gap that is left is the player who misses a whole season: he still gets nothing.

**What I'd change in the owner's page** (done on December 25)

1. Row 9: "some 200 goalies" instead of 339, and that it was better in all 19 seasons.
2. Row 9: the young goalies climb; an older backup climbs on average only, since three of four such seasons bring nothing. The auction estimates of goalies move with it.
3. Row 10: 235 skaters and 104 goalies, about 20% less error for both, and nearly all of it from three players.
4. Row 10: right for the young, too kind to skaters from 28 to 33 (changed since, see above). A player without a single game still gets nothing.

Not tested: skaters before 2016-17 (no hits, blocks and takeaways on file), the price model behind the auction estimates, and whether the past's hurt and unwanted can be told apart for certain.
