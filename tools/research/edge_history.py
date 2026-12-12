"""NHL EDGE history for the projection backtest: every skater with 20+ GP in a season 2021-22 to 2025-26.

Fetches /v1/edge/skater-detail/{id}/{season}/2 (the same public summary nhl_edge.py reads nightly) once per
player-season and keeps a compact row in tools/research/edge_hist.json.gz (resumable: rows already there are skipped):
  {"<season>": {"<nhl id>": [gp, top speed, bursts 20+, bursts 22+, hardest shot, OZ share EV, NZ share EV?, HD SOG,
                              HD goals, mid SOG, long SOG, distance mi, all SOG, all goals, mid goals, long goals]}}
  (the location split covers about 80% of a player's shots; the rest have no location in EDGE)
Run from the repo root (needs the NHL history cache or network): python tools/research/edge_history.py
Then: python tools/research/edge_predict.py
"""
import gzip
import json
import os
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
os.environ.setdefault("DP_OFFLINE", "1")
import build_data as B  # noqa: E402

OUT = os.path.join(HERE, "edge_hist.json.gz")
UA = "Mozilla/5.0 (DynastyPuckHQ research; github.com/gavinpastreich/dynasty-puck)"
URL = "https://api-web.nhle.com/v1/edge/skater-detail/{nid}/{season}/2"
SEASONS = [20212022, 20222023, 20232024, 20242025, 20252026]


def fetch(url):
    last = None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            last = e
        except Exception as e:
            last = e
        time.sleep(2 * (i + 1))
    raise RuntimeError(f"{url}: {last}")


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


def row(d, gp):
    zt = d.get("zoneTimeDetails") or {}
    S = d.get("sogSummary")
    hd, mid, lng, al = loc(S, "high"), loc(S, "mid"), loc(S, "long"), loc(S, "all")
    return [gp, g(d, "skatingSpeed", "speedMax", "imperial"), g(d, "skatingSpeed", "burstsOver20", "value"),
            g(d, "skatingSpeed", "burstsOver22", "value"), g(d, "topShotSpeed", "imperial"),
            zt.get("offensiveZoneEvPctg"), zt.get("neutralZoneEvPctg"), hd.get("shots"), hd.get("goals"),
            mid.get("shots"), lng.get("shots"), g(d, "totalDistanceSkated", "imperial"), al.get("shots"), al.get("goals"), mid.get("goals"), lng.get("goals")]


def main():
    sk, gk, bios = B.nhl_history()
    sk_all, _, bio, seasons = B.merged_history(sk, gk, bios)
    try:
        data = json.load(gzip.open(OUT, "rt"))
    except (OSError, ValueError):
        data = {}
    todo = []
    for s in SEASONS:
        have = data.setdefault(str(s), {})
        for pid, by in sk_all.items():
            x = by.get(s)
            if not x or x["gp"] < 20 or (bio.get(pid) or {}).get("pos") in (None, "G"):
                continue
            old = have.get(str(pid), 0)
            if old == 0 or (old and len(old) < 16):
                todo.append((s, pid, x["gp"]))
    print(f"{len(todo)} player-seasons to fetch")
    n = 0
    for s, pid, gp in todo:
        try:
            d = fetch(URL.format(nid=pid, season=s))
            data[str(s)][str(pid)] = row(d, gp) if d else None
        except Exception as e:
            print("  skip", s, pid, e)
        n += 1
        time.sleep(0.06)
        if n % 250 == 0:
            json.dump(data, gzip.open(OUT, "wt"), separators=(",", ":"))
            print(f"  {n} of {len(todo)}")
    json.dump(data, gzip.open(OUT, "wt"), separators=(",", ":"))
    print("done:", {s: sum(1 for v in d.values() if v) for s, d in data.items()})


if __name__ == "__main__":
    main()
