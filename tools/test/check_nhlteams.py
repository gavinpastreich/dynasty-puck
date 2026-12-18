"""Checks data/nhlteams.js (tools/research/nhl_teams.py): the NHL standings and team stats behind the NHL Standings page.

    python tools/test/check_nhlteams.py

Every club once; records that add up (W + L + OTL = GP, points = 2W + OTL, home + road = the season, the last 10 is
10 games); the league's wins match its losses; division and wild-card places that make sense; rates in range; games
played consistent with the NHL schedule in data/league.js.
"""
import datetime as dt
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
n, fails = 0, []


def ok(cond, msg):
    global n
    n += 1
    if not cond:
        fails.append(msg)


def load(path, var):
    txt = open(os.path.join(ROOT, path), encoding="utf-8").read()
    m = re.search(r"DP\." + var + r"=(\{.*\});\n", txt, re.S)
    return json.loads(m.group(1)) if m else None


N = load("data/nhlteams.js", "nhlteams")
ok(N is not None, "data/nhlteams.js has the DP.nhlteams form")
if N:
    lg = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    sched = json.loads(re.search(r"DP\.nhl=(\{.*?\});\n", lg, re.S).group(1))["sched"]
    meta = json.loads(re.search(r"DP\.meta=(\{.*?\});\n", lg, re.S).group(1))
    day0 = dt.date.fromisoformat(meta["weeks"][0]["start"])
    T = N["t"]
    ok(set(T) == set(sched), f"the 32 clubs match the NHL schedule's ({sorted(set(T) ^ set(sched))})")
    ok(len(T) == 32, f"32 clubs (got {len(T)})")
    ok(bool(re.match(r"\d{4}-\d{2}-\d{2}$", N.get("asOf") or "")), "an as-of date")
    asof = (dt.date.fromisoformat(N["asOf"]) - day0).days if N.get("asOf") else 0
    for a, t in T.items():
        ok(t["w"] + t["l"] + t["otl"] == t["gp"], f"{a}: W + L + OTL = GP")
        ok(t["pts"] == 2 * t["w"] + t["otl"], f"{a}: points = 2W + OTL")
        ok(t["gp"] == 0 or abs(t["ppct"] - t["pts"] / (2 * t["gp"])) < 1e-3, f"{a}: P% = points / (2 GP)")
        ok(sum(t["home"]) + sum(t["road"]) == t["gp"] and [h + r for h, r in zip(t["home"], t["road"])] == [t["w"], t["l"], t["otl"]],
           f"{a}: home + road = the season")
        ok(sum(t["l10"]) == min(10, t["gp"]), f"{a}: the last 10 is {min(10, t['gp'])} games")
        ok(t["gf"] >= 0 and t["ga"] >= 0 and t["rw"] <= t["row"] <= t["w"], f"{a}: goals and regulation wins in order")
        ok(re.match(r"^(W|L|OT)\d+$", t["stk"] or "") is not None or t["gp"] == 0, f"{a}: streak like W3 / L2 / OT1 (got {t['stk']})")
        for k in ("pp", "pk", "fo", "sat"):
            ok(0 < t[k] < 1, f"{a}: {k} is a share")
        ok(15 < t["sfg"] < 45 and 15 < t["sag"] < 45, f"{a}: shots per game in range")
        ok(abs(t["sgp"] - t["gp"]) <= 1 and abs(t["rgp"] - t["gp"]) <= 1, f"{a}: the stats reports cover the same games (within a night)")
        ok(t["hit"] > 0 and t["blk"] > 0 and t["tk"] > 0, f"{a}: hits, blocks and takeaways")
        before = sum(1 for r in sched[a] if r[0] < asof)
        through = sum(1 for r in sched[a] if r[0] <= asof)
        ok(before - 1 <= t["gp"] <= through, f"{a}: {t['gp']} GP fits the schedule ({before}-{through} games by {N['asOf']})")
    W = sum(t["w"] for t in T.values())
    ok(W == sum(t["l"] + t["otl"] for t in T.values()), "every game has one winner and one loser")
    ok(sum(t["gf"] for t in T.values()) == sum(t["ga"] for t in T.values()), "league goals for = goals against")
    divs = {}
    for a, t in T.items():
        divs.setdefault(t["div"], []).append(t)
    ok(len(divs) == 4 and all(len(v) == 8 for v in divs.values()), "4 divisions of 8")
    for d, ts in divs.items():
        ok(sorted(t["divSeq"] for t in ts) == list(range(1, 9)), f"{d}: places 1-8")
        ok(all((t["wc"] == 0) == (t["divSeq"] <= 3) for t in ts), f"{d}: the top 3 hold no wild-card place")
    for cf in ("E", "W"):
        wc = sorted(t["wc"] for t in T.values() if t["conf"] == cf and t["wc"])
        ok(wc == list(range(1, 11)), f"{cf}: wild-card places 1-10")
# the stats API's accepted query shapes (since 2026-12-17 anything else is "Unsupported request (...)")
import urllib.parse  # noqa: E402
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import nhl_api as API  # noqa: E402
uq = urllib.parse.unquote
ok(uq(API.season_exp(20262027)) == "gameTypeId=2 and seasonId<=20262027 and seasonId>=20262027", "stats API: season filter in nhl.com's order")
ok(uq(API.date_exp("2026-12-14", "2026-12-16")) == 'gameDate<="2026-12-16 23:59:59" and gameDate>="2026-12-14" and gameTypeId=2', "stats API: date filter in nhl.com's order")
src = "".join(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", f), encoding="utf-8").read()
              for f in ("nhl_api.py", "build_data.py", "scoreboard.py", "research/game_log.py", "research/nhl_teams.py"))
ok("?limit=-1" not in src and "&limit=-1" not in src and not re.search(r'cayenneExp=\{?[^}&"]*seasonId=', src) and not re.search(r"quote\(f?['\"]gameDate>=", src),
   "stats API: no old-style queries left (limit=-1, seasonId=, gameDate>= first)")

for msg in fails:
    print("FAIL", msg)
print(f"{n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
