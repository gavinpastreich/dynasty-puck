"""Goalie wins against the opponent: does the opponent's strength predict a team's wins beyond its own win rate?

The weekly model scales a goalie's shots and goals against by the opponent (opponent_factors in build_data, "for"
factors) and leaves wins alone. This checks a wins factor built the same way as the others: the "against" factor of
team O = the win share its opponents get against it per game over 0.5, shrunk as (sum of game ratios + K x prior) /
(games + K) with prior = 1 + W x (last season's factor - 1).

Test, per season: fit on the first half (games before the median date) plus the season before as the prior, predict
every second-half game for each side. Base = the team's own first-half win share (shrunk toward .5 with K2 games), as a
goalie's win rate carries his team. With the opponent: base x factor(opponent) / the average factor of the team's
opponents over the season (the engine divides by each team's season average). Brier score and log loss on wins.

    python tools/research/opp_wins.py      (from the repo root; per-game reports are cached in tools/cache)
    python tools/research/opp_wins.py --weeks out.json   the factor as it stood at each fantasy week's lock this season
        ({week n: {team: {"W": factor}}}, K 20, W 0.5), for tools/research/calib_weeks.js --opp out.json
"""
import json
import math
import os
import subprocess
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import venue_factors as V  # noqa: E402

SEASONS = [20212022, 20222023, 20232024, 20242025, 20252026, 20262027]


def against(gl):
    """team -> [games, sum of opponents' wins against it]"""
    a = defaultdict(lambda: [0, 0.0])
    for g in gl:
        for t, o in ((g["home"], g["road"]), (g["road"], g["home"])):
            a[t][0] += 1
            a[t][1] += g["x"][o]["W"]
    return a


def weeks(out, K=20, W=0.5):
    root = os.path.abspath(os.path.join(HERE, "..", ".."))
    js = ("const load=require('%s/tools/test/load.js');load(['data/league.js','data/prospects.js','assets/js/engine.js']);"
          "const E=DP.E;E.init();console.log(JSON.stringify(E.weeks.map((w,i)=>E.lockTime(i).toISOString())))") % root
    locks = json.loads(subprocess.run(["node", "-e", js], cwd=root, capture_output=True, text=True, check=True).stdout)
    cur, prev = V.games(SEASONS[-1]), V.games(SEASONS[-2])
    pa = against(prev)
    res = {}
    for i, lk in enumerate(locks):
        # games finished before the lock: the day before the lock's date in New York time, to be safe
        day = (lk[:10])
        gl = [g for g in cur if g["date"] < day]
        if not gl and i > 0:
            break
        fa = against(gl)
        fac = {}
        for t in pa:
            prior = 1 + W * (pa[t][1] / pa[t][0] / 0.5 - 1)
            n, sw = fa[t] if t in fa else (0, 0.0)
            fac[t] = {"W": round((sw / 0.5 + K * prior) / (n + K), 4)}
        res[i + 1] = fac
    json.dump(res, open(out, "w"))
    print(f"wrote {out}: weeks {min(res)}-{max(res)}; week {max(res)} spread SD "
          f"{(sum((v['W'] - 1) ** 2 for v in res[max(res)].values()) / len(res[max(res)])) ** 0.5:.3f}")


def main():
    if "--weeks" in sys.argv:
        return weeks(sys.argv[sys.argv.index("--weeks") + 1])
    G = {s: V.games(s) for s in SEASONS}
    print("games:", {s: len(g) for s, g in G.items()})
    for s in SEASONS[1:]:
        gl, pl = G[s], G[s - 10001]
        dates = sorted(g["date"] for g in gl)
        cut = dates[len(dates) // 2]
        first, second = [g for g in gl if g["date"] < cut], [g for g in gl if g["date"] >= cut]
        pa, fa = against(pl), against(first)
        own = defaultdict(lambda: [0, 0.0])
        for g in first:
            for t in (g["home"], g["road"]):
                own[t][0] += 1
                own[t][1] += g["x"][t]["W"]
        # every team's opponents over the whole season (the schedule is known in advance)
        opps = defaultdict(list)
        for g in gl:
            opps[g["home"]].append(g["road"])
            opps[g["road"]].append(g["home"])
        res = {}
        for K2 in (10, 20):
            for K in (0, 10, 20, 40, 80, 1e9):
                for W in (0.5, 1.0):
                    if K == 1e9 and W == 1.0:
                        continue
                    fac = {}
                    for t in own:
                        prior = 1 + W * ((pa[t][1] / pa[t][0] / 0.5) - 1 if pa[t][0] else 0)
                        n, sw = fa[t]
                        fac[t] = (sw / 0.5 + K * prior) / (n + K) if K < 1e9 else 1.0
                    avg = {t: sum(fac[o] for o in opps[t]) / len(opps[t]) for t in own}
                    br = ll = 0.0
                    m = 0
                    for g in second:
                        for t, o in ((g["home"], g["road"]), (g["road"], g["home"])):
                            base = (own[t][1] + 0.5 * K2) / (own[t][0] + K2)
                            p = min(0.95, max(0.05, base * fac[o] / avg[t]))
                            y = g["x"][t]["W"]
                            br += (p - y) ** 2
                            ll -= math.log(p if y else 1 - p)
                            m += 1
                    res[(K2, K, W)] = (br / m, ll / m)
        for K2 in (10, 20):
            b0 = res[(K2, 1e9, 0.5)]
            best = min(((v[0], k) for k, v in res.items() if k[0] == K2 and k[1] < 1e9))
            print(f"  {s} (2nd half {len(second)} games), own win share K2 {K2}: no opponent Brier {b0[0]:.4f} log loss {b0[1]:.4f}; "
                  f"best opponent factor K {best[1][1]} W {best[1][2]}: Brier {res[best[1]][0]:.4f} ({res[best[1]][0] / b0[0]:.4f}), "
                  f"log loss {res[best[1]][1]:.4f}; K 20 W 0.5: {res[(K2, 20, 0.5)][0] / b0[0]:.4f}, K 40 W 0.5: {res[(K2, 40, 0.5)][0] / b0[0]:.4f}")


if __name__ == "__main__":
    main()
