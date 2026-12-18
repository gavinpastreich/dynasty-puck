"""NHL EDGE puck- and player-tracking numbers -> data/edge.js (DP.edge), for every player in data/league.js with NHL
games this season.

The NHL's public API (the same api-web.nhle.com the rest of the build reads) has an EDGE summary for each player and
season: skating speed, shot speed, distance skated, time in each zone, shots and goals by location (high-danger =
the slot and the crease), and for goalies save % by location and the goals their team scores for them. Every number
comes with the NHL's own league average and percentile (among NHL players at the position). One request per player,
at most once every MIN_AGE_H hours (the time is in data/edge.js); a player whose request fails keeps his previous row.

Skaters (DP.edge.sk[fantrax id]):
  [GP at fetch, top skating speed mph, its percentile, bursts over 20 mph, pct, hardest shot mph, pct,
   offensive-zone time share at even strength, pct, high-danger shots on goal, pct, high-danger goals, pct,
   distance skated (miles, season), pct]
Goalies (DP.edge.gk[fantrax id]):
  [GP at fetch, high-danger save %, pct, high-danger shots faced (saves + goals), goal support per game, pct,
   share of starts at .900 or better, pct, all-shots save %, pct]
League averages in DP.edge.lg (the NHL's, same order where they exist).
Information only: no model reads it.

Run from the repo root after the data build: python tools/research/nhl_edge.py [--force]
"""
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "data", "edge.js")
UA = "Mozilla/5.0 (DynastyPuckHQ data build; github.com/gavinpastreich/dynasty-puck)"
URL = "https://api-web.nhle.com/v1/edge/{kind}-detail/{nid}/{season}/2"
MIN_AGE_H = 20
PAUSE = 0.08


def league_players():
    meta = None
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP.meta="):
            meta = json.loads(line[len("DP.meta="):].rstrip().rstrip(";"))
        if line.startswith("DP.players="):
            return meta, json.loads(line[len("DP.players="):].rstrip().rstrip(";"))
    raise SystemExit("data/league.js has no DP.players")


def previous():
    try:
        s = open(OUT, encoding="utf-8").read()
        return json.loads(re.search(r"DP\.edge=(\{.*\});", s, re.S).group(1))
    except (OSError, AttributeError, ValueError):
        return None


def fetch(url):
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # network error, HTTP error, bad JSON
            last = e
            time.sleep(2 * (i + 1))
    raise RuntimeError(f"{url}: {last}")


def r3(x):
    return None if x is None else round(float(x), 3)


def r1(x):
    return None if x is None else round(float(x), 1)


def g(d, *path):
    for k in path:
        if not isinstance(d, dict):
            return None
        d = d.get(k)
    return d


def loc(rows, code):
    for r in rows or []:
        if r.get("locationCode") == code:
            return r
    return {}


def skater_row(d, gp):
    hd = loc(d.get("sogSummary"), "high")
    zt = d.get("zoneTimeDetails") or {}
    row = [gp,
           r1(g(d, "skatingSpeed", "speedMax", "imperial")), r3(g(d, "skatingSpeed", "speedMax", "percentile")),
           g(d, "skatingSpeed", "burstsOver20", "value"), r3(g(d, "skatingSpeed", "burstsOver20", "percentile")),
           r1(g(d, "topShotSpeed", "imperial")), r3(g(d, "topShotSpeed", "percentile")),
           r3(zt.get("offensiveZoneEvPctg")), r3(zt.get("offensiveZoneEvPercentile")),
           hd.get("shots"), r3(hd.get("shotsPercentile")), hd.get("goals"), r3(hd.get("goalsPercentile")),
           r1(g(d, "totalDistanceSkated", "imperial")), r3(g(d, "totalDistanceSkated", "percentile"))]
    lg = [None, r1(g(d, "skatingSpeed", "speedMax", "leagueAvg", "imperial")), None,
          r1(g(d, "skatingSpeed", "burstsOver20", "leagueAvg", "value")), None,
          r1(g(d, "topShotSpeed", "leagueAvg", "imperial")), None, r3(zt.get("offensiveZoneEvLeagueAvg")), None,
          r1(hd.get("shotsLeagueAvg")), None, r1(hd.get("goalsLeagueAvg")), None,
          r1(g(d, "totalDistanceSkated", "leagueAvg", "imperial")), None]
    return row, lg


def goalie_row(d, gp):
    st = d.get("stats") or {}
    hd, al = loc(d.get("shotLocationSummary"), "high"), loc(d.get("shotLocationSummary"), "all")
    hds = (hd.get("saves") or 0) + (hd.get("goalsAgainst") or 0)
    row = [gp, r3(hd.get("savePctg")), r3(hd.get("savePctgPercentile")), hds,
           round(g(st, "goalSupportAvg", "value"), 2) if g(st, "goalSupportAvg", "value") is not None else None,
           r3(g(st, "goalSupportAvg", "percentile")),
           r3(g(st, "gamesAbove900", "value")), r3(g(st, "gamesAbove900", "percentile")),
           r3(al.get("savePctg")), r3(al.get("savePctgPercentile"))]
    lg = [None, r3(hd.get("savePctgLeagueAvg")), None, None, (round(float(g(st, "goalSupportAvg", "leagueAvg")), 2) if g(st, "goalSupportAvg", "leagueAvg") is not None else None), None,
          r3(g(st, "gamesAbove900", "leagueAvg")), None, r3(al.get("savePctgLeagueAvg")), None]
    return row, lg


def main():
    prev = previous()
    if prev and "--force" not in sys.argv:
        age = (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(prev["fetched"])).total_seconds() / 3600
        if age < MIN_AGE_H:
            print(f"NHL EDGE: fetched {age:.1f} h ago; keeping data/edge.js (refetch after {MIN_AGE_H} h or with --force)")
            return
    meta, players = league_players()
    season = str(meta["seasonId"])
    old = prev if prev and prev.get("season") == season else {"sk": {}, "gk": {}}
    todo = [p for p in players if p.get("nhl") and p.get("ytd") and p["ytd"][0] > 0]
    sk, gk, lg, fails = {}, {}, {}, 0
    for i, p in enumerate(todo):
        goalie = p.get("pos") == "G"
        try:
            d = fetch(URL.format(kind="goalie" if goalie else "skater", nid=p["nhl"], season=season))
            row, la = (goalie_row if goalie else skater_row)(d, p["ytd"][0])
            (gk if goalie else sk)[p["id"]] = row
            key = "G" if goalie else ("D" if p.get("pos") == "D" else "F")
            if key not in lg and any(v is not None for v in la):
                lg[key] = la   # the NHL's league averages are the same on every player's page (by position group)
        except Exception as e:  # keep yesterday's row for this player
            fails += 1
            keep = ((old.get("gk") if goalie else old.get("sk")) or {}).get(p["id"])
            if keep:
                (gk if goalie else sk)[p["id"]] = keep
            if fails <= 5:
                print(f"  {p.get('n')}: {e}")
        time.sleep(PAUSE)
        if (i + 1) % 200 == 0:
            print(f"  {i + 1} of {len(todo)}")
    if len(sk) + len(gk) < 0.5 * len(todo):
        raise SystemExit(f"NHL EDGE: only {len(sk) + len(gk)} of {len(todo)} players; keeping the previous file")
    out = {"fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "season": season,
           "src": "NHL EDGE", "url": "https://edge.nhl.com", "lg": lg, "sk": sk, "gk": gk}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("/* generated by tools/research/nhl_edge.py from the NHL's public EDGE stats (api-web.nhle.com) - do not edit */\n")
        fh.write("window.DP=window.DP||{};DP.edge=" + json.dumps(out, separators=(",", ":")) + ";\n")
    print(f"NHL EDGE: {len(sk)} skaters and {len(gk)} goalies ({fails} failed requests) -> data/edge.js, {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    main()
