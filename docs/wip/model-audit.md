# Second opinion on the seven model changes

December 24, 2026. Every claim in [`MODEL_CHANGES.md`](../MODEL_CHANGES.md) tested again with new code (`tools/research/audit_models.py`; the small checks behind rows 4 and the last
four were run once). Error is squared error, 100 = the old rule. In brackets: 90% range, players resampled. "Picked elsewhere" = the constants were chosen on the other seasons only.
Past seasons have no stored Fantrax projections, so a stand-in built from the three seasons before takes their place; this season uses the real ones.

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
