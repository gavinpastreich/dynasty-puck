"""Shot quality from MoneyPuck.com -> data/mp.js (DP.mp), for the players in data/league.js.

MoneyPuck publishes season-summary CSVs for download at https://moneypuck.com/data.htm, "free to use for non-commercial
purposes" with credit to MoneyPuck.com wherever anything built on them is shown. This reads only those two listed files
(skaters.csv and goalies.csv for the current season, regular season), at most once every 12 hours (the time is in
data/mp.js), and keeps the previous file if a download fails. Pages that show these numbers say "Data: MoneyPuck.com".

Skaters, all situations unless noted (DP.mp.sk[fantrax id]):
  [GP, ixG, G, SOG, high-danger shots, high-danger goals, high-danger ixG, on-ice xG% at 5 on 5, ixG on the 5-on-4 PP,
   on-ice goals for, on-ice xG for, ice time (minutes)]
Goalies (DP.mp.gk[fantrax id]): [GP, shots on goal against, goals against, xG against, high-danger shots, high-danger goals,
   high-danger xG]
The first download of each week (Monday to Sunday) is also filed as raw/<season>/moneypuck/<Monday>.json (the same rows,
season to date). A projection test needs what shot quality said at some date and the goals scored after it, and MoneyPuck's
season file only ever shows today's totals. docs/BUILD_NOTES.md "Shot quality in the goals projection" says when there is
enough of it.

Run from the repo root after the data build: python tools/research/moneypuck.py [--force]
  python tools/research/moneypuck.py --backfill   files the weeks before the archive existed from the git history of
                                                  data/mp.js (needs a full clone; once)
"""
import csv
import datetime as dt
import io
import json
import os
import re
import subprocess
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "data", "mp.js")
UA = "Mozilla/5.0 (DynastyPuckHQ data build; github.com/gavinpastreich/dynasty-puck)"
BASE = "https://moneypuck.com/moneypuck/playerData/seasonSummary/{y}/regular/{kind}.csv"
MIN_AGE_H = 12


CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
CFG_SEASON = int(CFG["season"][:4]) * 10001 + 1       # "2026-27" -> 20262027
ARCH = os.path.join(ROOT, *CFG["rawFolder"].split("/"), "moneypuck")


def archive(d):
    """file one download (the contents of data/mp.js) under its week, unless the week has one"""
    day = dt.date.fromisoformat(d["fetched"][:10])
    path = os.path.join(ARCH, (day - dt.timedelta(days=day.weekday())).isoformat() + ".json")
    if os.path.exists(path):
        return None
    os.makedirs(ARCH, exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({k: d[k] for k in ("fetched", "season", "src", "url", "lg", "sk", "gk")}, fh, separators=(",", ":"))
    return path


def backfill():
    git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, text=True, check=True, encoding="utf-8").stdout
    for h in reversed(git("log", "--format=%H", "--", "data/mp.js").split()):     # oldest first
        m = re.search(r"DP\.mp=(\{.*\});", git("show", f"{h}:data/mp.js"), re.S)
        d = json.loads(m.group(1)) if m else None
        if d and d.get("season") == CFG_SEASON:
            p = archive(d)
            if p:
                print("filed", os.path.relpath(p, ROOT), "downloaded", d["fetched"])


def league_players():
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP.meta="):
            meta = json.loads(line[len("DP.meta="):].rstrip().rstrip(";"))
        if line.startswith("DP.players="):
            return meta, json.loads(line[len("DP.players="):].rstrip().rstrip(";"))
    raise SystemExit("data/league.js has no DP.players")


def previous():
    try:
        s = open(OUT, encoding="utf-8").read()
        return json.loads(re.search(r"DP\.mp=(\{.*\});", s, re.S).group(1))
    except (OSError, AttributeError, ValueError):
        return None


def fetch(url):
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read().decode("utf-8")
        except Exception as e:  # network error, HTTP error
            last = e
            time.sleep(3 * (i + 1))
    raise RuntimeError(f"{url}: {last}")


def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def main():
    prev = previous()
    if prev and "--force" not in sys.argv:
        age = (dt.datetime.now(dt.timezone.utc) - dt.datetime.fromisoformat(prev["fetched"])).total_seconds() / 3600
        if age < MIN_AGE_H:
            print(f"MoneyPuck: fetched {age:.1f} h ago; keeping data/mp.js (refetch after {MIN_AGE_H} h or with --force)")
            return
    meta, players = league_players()
    year = int(meta["seasonId"]) // 10000
    by_nhl = {p["nhl"]: p for p in players if p.get("nhl")}
    sk_rows = list(csv.DictReader(io.StringIO(fetch(BASE.format(y=year, kind="skaters")))))
    gk_rows = list(csv.DictReader(io.StringIO(fetch(BASE.format(y=year, kind="goalies")))))
    if len(sk_rows) < 500 or "I_F_xGoals" not in sk_rows[0] or len(gk_rows) < 50 or "xGoals" not in gk_rows[0]:
        raise SystemExit(f"MoneyPuck: unexpected files ({len(sk_rows)} skater rows, {len(gk_rows)} goalie rows); keeping the previous file")
    by_sit = {}
    for r in sk_rows:
        by_sit.setdefault(int(r["playerId"]), {})[r["situation"]] = r
    sk, lg = {}, {"F": [0.0] * 4, "D": [0.0] * 4}
    for nid, sits in by_sit.items():
        a = sits.get("all")
        if not a:
            continue
        gp = int(f(a["games_played"]))
        ev, pp = sits.get("5on5") or {}, sits.get("5on4") or {}
        row = [gp, round(f(a["I_F_xGoals"]), 2), int(f(a["I_F_goals"])), int(f(a["I_F_shotsOnGoal"])),
               int(f(a["I_F_highDangerShots"])), int(f(a["I_F_highDangerGoals"])), round(f(a["I_F_highDangerxGoals"]), 2),
               round(f(ev.get("onIce_xGoalsPercentage")), 3), round(f(pp.get("I_F_xGoals")), 2),
               int(f(a["OnIce_F_goals"])), round(f(a["OnIce_F_xGoals"]), 2), round(f(a["icetime"]) / 60, 1)]
        grp = "D" if a["position"] == "D" else "F"
        if gp >= 10:   # league totals by position: goals, ixG, high-danger shots, games
            for i, v in enumerate((row[2], row[1], row[4], gp)):
                lg[grp][i] += v
        p = by_nhl.get(nid)
        if p and p.get("pos") != "G" and gp:
            sk[p["id"]] = row
    gk, glg = {}, [0.0] * 4
    for r in gk_rows:
        if r["situation"] != "all":
            continue
        nid = int(r["playerId"])
        gp = int(f(r["games_played"]))
        row = [gp, int(f(r["ongoal"])), int(f(r["goals"])), round(f(r["xGoals"]), 2), int(f(r["highDangerShots"])),
               int(f(r["highDangerGoals"])), round(f(r["highDangerxGoals"]), 2)]
        for i, v in enumerate((row[1], row[2], row[3], gp)):
            glg[i] += v
        p = by_nhl.get(nid)
        if p and p.get("pos") == "G" and gp:
            gk[p["id"]] = row
    out = {"fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "season": meta["seasonId"],
           "src": "MoneyPuck.com", "url": "https://moneypuck.com/data.htm",
           "lg": {"F": [round(v, 1) for v in lg["F"]], "D": [round(v, 1) for v in lg["D"]], "G": [round(v, 1) for v in glg]},
           "sk": sk, "gk": gk}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as fh:
        fh.write("/* generated by tools/research/moneypuck.py from MoneyPuck.com's public season summaries (non-commercial use, credited) - do not edit */\n")
        fh.write("window.DP=window.DP||{};DP.mp=" + json.dumps(out, separators=(",", ":")) + ";\n")
    archive(out)
    print(f"MoneyPuck: {len(sk)} skaters and {len(gk)} goalies on league.js (of {len(by_sit)} / {sum(1 for r in gk_rows if r['situation'] == 'all')}) -> data/mp.js, {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__":
    backfill() if "--backfill" in sys.argv else main()
