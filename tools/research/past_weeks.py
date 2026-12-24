"""Past seasons week by week, for the backtests that need more than this season (young_k.py, practice_leagues.py), and
every goalie game of five of them (goalie_shots.py). The numbers come from the NHL stats API through tools/nhl_api.py.

    python tools/research/past_weeks.py --fetch     once, about an hour, one request at a time, cached in tools/cache

season(s) stands in for our league's data in a past season: what each skater did each week, his NHL team's games that
week, and a plain projection from the three seasons before (weights 5 / 4 / 3, pulled toward the average at his position
with 40 games; 70% of the average for a player with no NHL games) where the site has Fantrax's preseason projection,
which isn't kept for past seasons.
"""
import datetime as dt
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, HERE)
import build_data as B  # noqa: E402
import nhl_api as API  # noqa: E402
import ros_past as RP  # noqa: E402
import scoreboard as SB  # noqa: E402

CACHE = os.path.join(ROOT, "tools", "cache")
CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]
WEEKLY = {20212022: ("2021-10-11", "2022-05-01"), 20222023: ("2022-10-10", "2023-04-16"), 20232024: ("2023-10-09", "2024-04-21"),
          20242025: ("2024-10-07", "2025-04-20"), 20252026: ("2025-10-06", "2026-04-19")}   # Mondays to Sundays
GOALIE_GAMES = [20212022, 20222023, 20232024, 20242025, 20252026]
K = np.array([B.ROS_K[c] for c in CATS], float)
SHR = np.array([B.ROS_SHRINK[c] for c in CATS], float)


def weeks(s):
    a, end = (dt.date.fromisoformat(x) for x in WEEKLY[s])
    while a < end:
        yield a.isoformat(), (a + dt.timedelta(6)).isoformat()
        a += dt.timedelta(7)


def fetch():
    one = API._fetch
    API._fetch = lambda url, retries=3: (time.sleep(0.35), one(url, retries))[1]

    class Serial(API.ThreadPoolExecutor):
        def __init__(self, max_workers=1):
            super().__init__(max_workers=1)
    API.ThreadPoolExecutor = Serial
    for s in GOALIE_GAMES:
        u = f"{API.STATS}/goalie/summary?isAggregate=false&isGame=true&cayenneExp={API.season_exp(s)}"
        d = API.get_paged(u, f"goaliegames_{s}", None, sort=("gameId", "playerId"), uniq=("gameId", "playerId"))
        print(s, len(d["data"]), "goalie games", len(API.team_games(s, "summary")), "team games", flush=True)
    for s in WEEKLY:
        API.stats_report("skater", "summary", s)
        for a, b in weeks(s):
            print(s, a, len(SB.range_stats(a, b, max_age_days=None)[0]), "skaters", flush=True)


def cached(name):
    return json.load(open(os.path.join(CACHE, name + ".json"), encoding="utf-8"))["data"]


def goalie_lag(s, k):
    """{pid: [GP, W, GA, SA, SHO, minutes]} of the season k before s"""
    y = s // 10000 - k; sid = y * 10000 + y + 1
    f = os.path.join(ROOT, "raw", "nhl-history", f"{sid}.json")
    if os.path.exists(f):
        x = json.load(open(f, encoding="utf-8")); F = x["fields"]["g"]
        return {int(p): [dict(zip(F, r))[c] or 0 for c in ("gp", "w", "ga", "sa", "sho", "toi")] for p, r in x["g"].items()}
    return {r["playerId"]: [r["gamesPlayed"], r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"], r["timeOnIce"] / 60]
            for r in cached(f"stats_goalie_summary_{sid}_2")}


def goalie_lags(s, pid):
    """last three seasons of each goalie in pid, weights 1 / .8 / .6, and the league's"""
    L, lg = np.zeros((len(pid), 6)), np.zeros(6); ix = {p: i for i, p in enumerate(pid)}
    for k, w in ((1, 1.0), (2, 0.8), (3, 0.6)):
        for p, v in goalie_lag(s, k).items():
            v = np.array(v, float); lg += w * v
            if p in ix:
                L[ix[p]] += w * v
    return L, lg / lg[0]


def season(s):
    ws = list(weeks(s)); rows = [SB.range_stats(a, b, max_age_days=None) for a, b in ws]
    pid = sorted({p for r in rows for p in r[0]}); ix = {p: i for i, p in enumerate(pid)}
    X = np.zeros((len(pid), len(ws), 13)); isD = np.zeros(len(pid), bool)      # GP, CATS, minutes, power-play minutes
    cm = (1.045, 0.103, -0.07, -0.027)       # Cor from shot attempts (the build's model, rounded)
    for w, (r, _) in enumerate(rows):
        for p, h in r.items():
            i = ix[p]; d = isD[i] = h["pos"] == "D"
            cor = cm[0] * (h["sat"] or 0) + cm[1] * h["pp"] + cm[2] * h["shtoi"] + cm[3] * h["gp"]
            X[i, w] = [h["gp"], (h["g"] + h["a"]) * d, h["g"], h["a"], h["pim"], h["sog"], h["stp"], h["hit"], h["blk"], h["tk"], cor, h["toi"], h["pp"]]
    # NHL team games a week, by the last team in his season line
    tg = cached(f"teamgames_summary_{s}_2"); full, name = {}, {}
    for r in tg:
        full[(r["gameId"], r["homeRoad"])] = r["teamFullName"]
        w = next((k for k, (a, b) in enumerate(ws) if a <= r["gameDate"][:10] <= b), None)
        if w is not None:
            name.setdefault(r["teamFullName"], np.zeros(len(ws)))[w] += 1
    ab = {r["teamAbbrev"]: full.get((r["gameId"], r["homeRoad"][0])) for r in cached(f"goaliegames_{s}")}
    last = {r["playerId"]: (r.get("teamAbbrevs") or "").split(",")[-1].strip() for r in cached(f"stats_skater_summary_{s}_2")}
    avg = np.mean(list(name.values()), 0)
    TN = np.array([name.get(ab.get(last.get(p)), avg) for p in pid])
    # the stand-in projection
    lags = RP.lag_rows(s, B.nhl_history()[0]); L = np.zeros((len(pid), 11)); shG, shS, gp3 = np.zeros((3, len(pid)))
    lv = [(lambda a: a[:, 1:].sum(0) / a[:, 0].sum())(np.array([r[k] for r in lags.values() if r[k]], float)) for k in range(3)]
    for i, p in enumerate(pid):
        for k, w in enumerate((1, 0.8, 0.6)):
            r = lags.get(p, [None] * 3)[k]
            if r:
                r = np.array(r, float); L[i, 0] += w * r[0]; L[i, 1:] += w * r[1:] * lv[0] / lv[k]
                shG[i] += r[2]; shS[i] += r[5]; gp3[i] += r[0]
    pre, lgsh = np.zeros((len(pid), 10)), np.zeros(len(pid))
    for d in (True, False):
        q = isD == d; mu = L[q, 1:10].sum(0) / L[q, 0].sum()
        pre[q, :9] = (L[q, 1:10] + 40 * mu) / (L[q, :1] + 40); pre[q & (L[:, 0] == 0), :9] = 0.7 * mu
        lgsh[q] = L[q, 2].sum() / L[q, 5].sum()
    pre[~isD, 0] = 0
    return dict(s=s, X=X, isD=isD, TN=TN, pre=pre, gp3=gp3, nsh=(shG + lgsh * B.SH_PRIOR) / (shS + B.SH_PRIOR),
                preav=np.clip(L[:, 0] / (82 * 2.4), 0, 1) * 0.9 + 0.05, ngw=avg, nw=len(ws), goalies=[r[1] for r in rows])


def rates(D, k, share=None):
    """the site's rest-of-season rates after k weeks (without the ice-time pull); share: of ROS_K each player's preseason
    number counts for"""
    h = D["X"][:, :k].sum(1); gp = h[:, 0]; q = gp > 0; e = h[:, 1:11].copy()
    e[:, 1] = B.ROS_G_MIX * h[:, 2] + (1 - B.ROS_G_MIX) * h[:, 5] * D["nsh"]
    kk = K * (1 if share is None else share[:, None])
    lev = np.array([e[q, j].sum() / max(1e-9, (D["pre"][q, j] * gp[q]).sum()) for j in range(10)])
    r = (kk * D["pre"] * lev + e) / (kk + gp[:, None])
    for j in range(10):
        pool = q & (D["isD"] if j == 0 else True); mu = (r[pool, j] * gp[pool]).sum() / gp[pool].sum()
        r[:, j] = mu + SHR[j] * (r[:, j] - mu)
    return r


if __name__ == "__main__" and "--fetch" in sys.argv:
    fetch()
