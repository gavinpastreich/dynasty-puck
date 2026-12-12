"""Arena scorer bias: do some rinks record more hits, blocks, takeaways or shots than others?

Hits, blocked shots, takeaways and giveaways are counted by each arena's off-ice officials, so the same player can get
more of them at home if his rink counts generously. The weekly projections already scale each game by the opponent
(opponent_factors in build_data); this checks whether the arena matters too.

Model per stat, per team-game: x = league rate x f[team] (what the team records) x a[opponent] (what opponents record
against it) x v[arena] (the home team's rink, both teams' counts), fitted by alternating means (each factor = observed /
expected over its games, normalized to average 1). NHL per-game team reports (nhl_api.team_games, realtime).

  1. Stability: v fitted on odd and on even game ids of a season (correlation), and season to season.
  2. Prediction: fit on the first half of a season (games before the median date) plus the season before as a prior
     (each factor = (sum of game ratios + K x prior) / (games + K), prior = 1 + W x (last season - 1), like
     OPP_FACTORS), predict every team-game in the second half; error with and without the arena term.
  3. Home ice (home_ice()): the league's home / road ratio per season, and the second-half error with a home factor
     measured on the seasons before. HOME_ONLY=1 runs only this part.
Results and what was done with them: docs/BUILD_NOTES.md "Home ice and arena counting".

    python tools/research/venue_factors.py      (from the repo root; per-game reports are cached in tools/cache)
"""
import os
import sys
from collections import defaultdict

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402

SEASONS = [20212022, 20222023, 20232024, 20242025, 20252026, 20262027]
STATS = {"Hit": "hits", "Blk": "blockedShots", "Tk": "takeaways", "Gv": "giveaways", "SOG": "shots", "Miss": "missedShots"}


def games(season):
    rt = API.team_games(season, "realtime")
    sm = {(r["gameId"], r["teamId"]): r for r in API.team_games(season, "summary")}
    by = defaultdict(list)
    for r in rt:
        by[r["gameId"]].append(r)
    out = []
    for gid, two in sorted(by.items()):
        if len(two) != 2:
            continue
        a, b = two
        if {a["homeRoad"], b["homeRoad"]} != {"H", "R"}:
            continue
        h, r = (a, b) if a["homeRoad"] == "H" else (b, a)
        H, R = r["opponentTeamAbbrev"], h["opponentTeamAbbrev"]
        sh, sr = sm.get((gid, h["teamId"])), sm.get((gid, r["teamId"]))
        if not sh or not sr:
            continue
        xh = {k: h[v] for k, v in STATS.items()}
        xr = {k: r[v] for k, v in STATS.items()}
        xh["G"], xr["G"] = sh["goalsFor"], sr["goalsFor"]
        xh["W"], xr["W"] = sh["wins"], sr["wins"]
        out.append({"id": gid, "date": h["gameDate"], "home": H, "road": R, "x": {H: xh, R: xr}})
    return out


def obs(gl, k):
    """(team, opponent, arena, value) for both teams of each game."""
    return [(t, o, g["home"], g["x"][t][k]) for g in gl for t, o in ((g["home"], g["road"]), (g["road"], g["home"]))]


def fit(rows, venue=True, prior=None, K=0, iters=30):
    """Alternating means; returns lg, f, a, v (dicts of factors, mean 1). prior: (f, a, v) dicts to shrink toward."""
    lg = sum(r[3] for r in rows) / len(rows)
    teams = sorted({r[0] for r in rows} | {r[1] for r in rows})
    f = {t: 1.0 for t in teams}; a = dict(f); v = dict(f)
    pf, pa, pv = prior or ({}, {}, {})
    for _ in range(iters):
        for which, idx, cur, pr in (("f", 0, f, pf), ("a", 1, a, pa), ("v", 2, v, pv)):
            if which == "v" and not venue:
                continue
            num, den, n = defaultdict(float), defaultdict(float), defaultdict(int)
            for r in rows:
                e = lg * f[r[0]] * a[r[1]] * (v[r[2]] if venue else 1.0)
                key = r[idx]
                e /= cur[key]
                num[key] += r[3]; den[key] += e; n[key] += 1
            for t in teams:
                if den[t]:
                    p = pr.get(t, 1.0)
                    # (sum of game ratios + K x prior) / (games + K), game ratio = observed / expected without this factor
                    cur[t] = (num[t] / den[t] * n[t] + K * p) / (n[t] + K)
            m = sum(cur.values()) / len(cur)
            for t in cur:
                cur[t] /= m
    return lg, f, a, v


def home_ice(G):
    """Home/road: league ratio of home to road counts per season, and whether a home factor measured on the seasons
    before (pooled) improves second-half predictions on top of team x opponent (W 0.5, K 20, like the build)."""
    print("\n== Home ice: home / road ratio of what each side records, by season")
    keys = ["SOG", "Hit", "Blk", "Tk", "G", "W"]
    ratio = {}
    for s, gl in G.items():
        ratio[s] = {k: sum(g["x"][g["home"]][k] for g in gl) / max(1, sum(g["x"][g["road"]][k] for g in gl)) for k in keys}
        print(f"  {s}: " + "  ".join(f"{k} {ratio[s][k]:.3f}" for k in keys) + f"  (home win share {ratio[s]['W'] / (1 + ratio[s]['W']):.3f})")
    for k in keys:
        out = []
        for s in SEASONS[1:]:
            gl, pl = G.get(s), G.get(s - 10001)
            before = [x for x in SEASONS if x < s and x in G and x >= 20222023]
            if not gl or not pl or not before:
                continue
            num = sum(sum(g["x"][g["home"]][k] for g in G[x]) for x in before)
            den = sum(sum(g["x"][g["road"]][k] for g in G[x]) for x in before)
            rr = num / den
            d = (rr - 1) / (rr + 1)       # home x (1 + d), road x (1 - d): ratio rr, average 1
            dates = sorted(g["date"] for g in gl)
            cut = dates[len(dates) // 2]
            first, second = [g for g in gl if g["date"] < cut], [g for g in gl if g["date"] >= cut]
            plg, pf, pa, _ = fit(obs(pl, k), venue=False)
            prior = ({t: 1 + 0.5 * (x - 1) for t, x in pf.items()}, {t: 1 + 0.5 * (x - 1) for t, x in pa.items()}, {})
            lg, f, a, _ = fit(obs(first, k), venue=False, prior=prior, K=20)
            e0 = e1 = 0.0
            n = 0
            for g in second:
                for t, o, hm in ((g["home"], g["road"], 1), (g["road"], g["home"], 0)):
                    base = lg * f[t] * a[o]
                    y = g["x"][t][k]
                    e0 += (y - base) ** 2
                    e1 += (y - base * (1 + d if hm else 1 - d)) ** 2
                    n += 1
            out.append(f"{s} {e1 / e0:.4f} (d {d:+.3f})")
        print(f"  {k}: second-half error with / without home ice: " + ", ".join(out))


def main():
    G = {}
    for s in SEASONS:
        try:
            G[s] = games(s)
        except Exception as e:
            print("skip", s, e)
    print("games:", {s: len(g) for s, g in G.items()})
    home_ice(G)
    if os.environ.get("HOME_ONLY"):
        return
    for k in STATS:
        print(f"\n== {k}")
        vs = {}
        for s, gl in G.items():
            if len(gl) < 300:
                continue
            rows = obs(gl, k)
            lg, f, a, v = fit(rows)
            vs[s] = v
            odd = fit(obs([g for g in gl if g["id"] % 2], k))[3]
            even = fit(obs([g for g in gl if not g["id"] % 2], k))[3]
            ts = sorted(set(odd) & set(even))
            c = np.corrcoef([odd[t] for t in ts], [even[t] for t in ts])[0, 1]
            sd = np.std([v[t] for t in v])
            sdf = np.std([f[t] for t in f])
            top = sorted(v.items(), key=lambda kv: -kv[1])
            print(f"  {s}: league {lg:.2f}/team-game; arena SD {sd:.3f} (team's own SD {sdf:.3f}); odd/even games r {c:+.2f}; "
                  f"high {top[0][0]} {top[0][1]:.2f}, {top[1][0]} {top[1][1]:.2f}; low {top[-1][0]} {top[-1][1]:.2f}, {top[-2][0]} {top[-2][1]:.2f}")
        ss = sorted(vs)
        for s0, s1 in zip(ss, ss[1:]):
            ts = sorted(set(vs[s0]) & set(vs[s1]))
            print(f"  arena factor {s0} vs {s1}: r {np.corrcoef([vs[s0][t] for t in ts], [vs[s1][t] for t in ts])[0, 1]:+.2f}")
        # prediction: first half (+ last season as prior) -> second half
        for s in SEASONS[1:]:
            gl, pl = G.get(s), G.get(s - 10001)
            if not gl or not pl or len(gl) < 300:
                continue
            dates = sorted(g["date"] for g in gl)
            cut = dates[len(dates) // 2]
            first, second = [g for g in gl if g["date"] < cut], [g for g in gl if g["date"] >= cut]
            test = obs(second, k)
            res = {}
            for venue in (False, True):
                plg, pf, pa, pv = fit(obs(pl, k), venue=venue)
                for W in (0.5, 1.0):
                    prior = ({t: 1 + W * (x - 1) for t, x in pf.items()}, {t: 1 + W * (x - 1) for t, x in pa.items()},
                             {t: 1 + W * (x - 1) for t, x in pv.items()})
                    for K in (10, 20, 40):
                        lg, f, a, v = fit(obs(first, k), venue=venue, prior=prior, K=K)
                        err = sum((r[3] - lg * f[r[0]] * a[r[1]] * (v[r[2]] if venue else 1.0)) ** 2 for r in test) / len(test)
                        res[(venue, W, K)] = err
            flat = sum((r[3] - sum(x[3] for x in obs(first, k)) / (2 * len(first))) ** 2 for r in test) / len(test)
            b0 = min((e, key) for key, e in res.items() if not key[0])
            b1 = min((e, key) for key, e in res.items() if key[0])
            print(f"  {s} 2nd half from 1st half + last season: no factors {flat:.2f}; team x opponent {b0[0]:.2f} "
                  f"(W {b0[1][1]}, K {b0[1][2]}); + arena {b1[0]:.2f} (W {b1[1][1]}, K {b1[1][2]}): {b1[0] / b0[0]:.3f}; "
                  f"same settings W 1 K 20: {res[(True, 1.0, 20)] / res[(False, 1.0, 20)]:.3f}")


if __name__ == "__main__":
    main()
