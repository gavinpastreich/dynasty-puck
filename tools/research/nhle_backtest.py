"""Backtest of the prospect model's scoring evidence (E.nhleBlend: NHL-equivalency factors, age multipliers, the prior's
weight E.NHLE_K) on real drafts.

Step 1 (this script): every skater picked in the 2005-2016 drafts, with his season-by-season league lines from his
NHL.com player page (api-web.nhle.com/v1/player/<id>/landing, seasonTotals, regular season) and what he did in the NHL
(tools/research/draft_slot.py's per-pick results: peak points per 82 at peak ages, peak WAR, career GP).
Writes tools/research/nhle_backtest.json.gz (not committed: rebuild it from the cache).

Step 2: node tools/research/nhle_backtest.js runs the real engine's E.prospect on each pick as of the end of his first
season after the draft (and the next one), and compares the predicted peak with the realized one.

Usage: python tools/research/draft_slot.py --json /tmp/draft_slot.json
       python tools/research/nhle_backtest.py /tmp/draft_slot.json
       node tools/research/nhle_backtest.js
Goalies: python tools/research/nhle_backtest.py /tmp/draft_slot.json --goalies goalie_picks.json, then
       node tools/research/goalie_odds.js from the folder holding goalie_picks.json.
"""
import gzip
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import nhl_api as API  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    src = json.load(open(sys.argv[1]))
    goalies = "--goalies" in sys.argv
    picks = [p for p in src["picks"] if (p["slot"] == "G") == goalies]
    ids = {}
    # draft_slot.py's per-pick rows have no id: re-read the draft lists (cached) for the ids
    for y in sorted({p["year"] for p in picks}):
        import urllib.parse
        url = "https://records.nhl.com/site/api/draft?cayenneExp=" + urllib.parse.quote(f"draftYear={y}") + "&limit=500"
        for r in (API.get(url, f"records_draft_{y}") or {}).get("data", []):
            ids[(y, r["overallPickNumber"])] = r["playerId"]
    jobs = [(f"{API.WEB}/player/{ids[(p['year'], p['ov'])]}/landing", f"landing_hist_{ids[(p['year'], p['ov'])]}", None) for p in picks]
    pages = API.get_many(jobs, workers=6)
    out, miss = [], 0
    for p, d in zip(picks, pages):
        if not d:
            miss += 1
            continue
        car = []
        for s in d.get("seasonTotals", []):
            if s.get("gameTypeId") != 2:
                continue
            team = (s.get("teamName") or {}).get("default", "")
            if goalies:   # the build's goalie line: [season, lg, team, gp, w, gaa, sv%, so]
                car.append([s["season"], s.get("leagueAbbrev"), team, s.get("gamesPlayed", 0), s.get("wins") or 0,
                            round(s.get("goalsAgainstAvg") or 0, 2), round(s.get("savePctg") or 0, 3), s.get("shutouts") or 0])
            else:
                car.append([s["season"], s.get("leagueAbbrev"), team, s.get("gamesPlayed", 0), s.get("goals") or 0,
                            s.get("assists") or 0, s.get("points") or 0, s.get("pim") or 0])
        q = dict(p)
        q["id"] = ids[(p["year"], p["ov"])]
        q["dob"] = d.get("birthDate")
        q["car"] = car
        out.append(q)
    if goalies:
        with open(sys.argv[sys.argv.index("--goalies") + 1], "w") as f:
            json.dump(out, f)
    else:
        with gzip.open(os.path.join(HERE, "nhle_backtest.json.gz"), "wt") as f:
            json.dump(out, f)
    print(f"{len(out)} {'goalies' if goalies else 'skaters'} with player pages ({miss} missing)")


if __name__ == "__main__":
    main()
