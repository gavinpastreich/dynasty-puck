"""Do a season's missed games carry into the next season? Backtest for the dynasty model's future seasons.

engine.js projectYears() scaled this season's WAR (built on this season's projected games, games already missed
included) into every future season. This checks, on ten NHL seasons, how many games an established player plays the
season after a short one. Share = games / the season's length (82; 2019-20 ~70, 2020-21 56).

    python tools/research/future_gp.py
"""
import glob
import json
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
CACHE = os.path.join(HERE, "..", "cache")


def seasons():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "raw", "nhl-history", "*.json"))):
        d = json.load(open(f))
        fi = d["fields"]["sk"]
        out[int(d["season"])] = ({int(k): v[fi.index("gp")] for k, v in d["sk"].items()},
                                 {int(k): (v[0], v[1]) for k, v in d["bios"].items()})
    for s in (20222023, 20232024, 20242025, 20252026):
        summ = json.load(open(os.path.join(CACHE, f"stats_skater_summary_{s}_2.json")))
        bios = json.load(open(os.path.join(CACHE, f"stats_skater_bios_{s}_2.json")))
        rows = summ.get("data", summ) if isinstance(summ, dict) else summ
        brows = bios.get("data", bios) if isinstance(bios, dict) else bios
        out[s] = ({r["playerId"]: r["gamesPlayed"] for r in rows},
                  {r["playerId"]: (r.get("birthDate"), r.get("positionCode")) for r in brows})
    return out


def goalie_seasons():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "raw", "nhl-history", "*.json"))):
        d = json.load(open(f))
        fi = d["fields"]["g"]
        out[int(d["season"])] = ({int(k): v[fi.index("gp")] for k, v in d["g"].items()},
                                 {int(k): (v[0], v[1]) for k, v in d["bios"].items()})
    for s in (20222023, 20232024, 20242025, 20252026):
        summ = json.load(open(os.path.join(CACHE, f"stats_goalie_summary_{s}_2.json")))
        bios = json.load(open(os.path.join(CACHE, f"stats_goalie_bios_{s}_2.json")))
        rows = summ.get("data", summ) if isinstance(summ, dict) else summ
        brows = bios.get("data", bios) if isinstance(bios, dict) else bios
        out[s] = ({r["playerId"]: r["gamesPlayed"] for r in rows},
                  {r["playerId"]: (r.get("birthDate"), "G") for r in brows})
    return out


def fit(pairs):
    n = len(pairs)
    x = [1 - a for a, _ in pairs]
    y = [b for _, b in pairs]
    mx, my = sum(x) / n, sum(y) / n
    w = -sum((xi - mx) * (yi - my) for xi, yi in zip(x, y)) / sum((xi - mx) ** 2 for xi in x)
    return my + w * mx, w, n


def main():
    run("Skaters", seasons(), 0.75, (21, 32))
    run("Goalies", goalie_seasons(), 0.45, (22, 34))
    return 0


def run(label, S, prev_min, ages):
    ys = sorted(S)
    length = {s: {20192020: 70, 20202021: 56}.get(s, 82) for s in ys}   # traded players can pass 82
    print("seasons", ys[0], "-", ys[-1], "lengths", {s: length[s] for s in ys})
    share = {s: {pid: min(1.0, gp / length[s]) for pid, gp in S[s][0].items()} for s in ys}
    dob = {}
    for s in ys:
        for pid, (d, _) in S[s][1].items():
            if d:
                dob[pid] = d
    buckets = defaultdict(list)
    pairs = []
    for i in range(1, len(ys) - 1):
        p0, t, t1 = ys[i - 1], ys[i], ys[i + 1]
        for pid, st in share[t].items():
            prev = share[p0].get(pid, 0)
            if prev < prev_min or pid not in dob:
                continue
            age = t // 10000 - int(dob[pid][:4])
            if not ages[0] <= age <= ages[1]:
                continue
            nxt = share[t1].get(pid, 0.0)
            b = "<0.50" if st < 0.5 else "0.50-0.70" if st < 0.7 else "0.70-0.85" if st < 0.85 else "0.85+"
            buckets[b].append(nxt)
            pairs.append((min(1.0, st / prev), min(1.2, nxt / prev), age, t))
    print(f"\n{label}: established ({prev_min:.0%}+ of games the season before), aged {ages[0]}-{ages[1]}: share of games, season t -> t+1")
    print(f"{'season t':>10} {'n':>5} {'t+1 mean':>9} {'t+1 median':>11} {'out of NHL':>11}")
    for b in ("<0.50", "0.50-0.70", "0.70-0.85", "0.85+"):
        v = sorted(buckets[b])
        if not v:
            continue
        print(f"{b:>10} {len(v):5d} {sum(v) / len(v):9.3f} {v[len(v) // 2]:11.3f} {sum(1 for x in v if x == 0) / len(v):11.1%}")
    # persistence: next ratio = c - w x (1 - this ratio), ratios to the season before (each player's own normal)
    c, w, n = fit([(a, b) for a, b, _, _ in pairs])
    x = [1 - a for a, _, _, _ in pairs]
    y = [b for _, b, _, _ in pairs]
    print(f"next/normal = {c:.3f} - {w:.3f} x (1 - this/normal)   (n = {n}; 1.0 would carry the whole shortfall)")
    for ww in (0.0, round(w, 2), 1.0):
        print(f"  carry {ww:4.2f}: mean squared error {sum((yi - (c - ww * xi)) ** 2 for xi, yi in zip(x, y)) / n:.4f}")
    for nm, keep in (("younger half", lambda a, t: a <= (ages[0] + ages[1]) / 2), ("older half", lambda a, t: a > (ages[0] + ages[1]) / 2),
                     ("t up to 2020-21", lambda a, t: t <= 20202021), ("t from 2021-22", lambda a, t: t >= 20212022)):
        c2, w2, n2 = fit([(a, b) for a, b, ag, t in pairs if keep(ag, t)])
        print(f"  {nm:>16}: carry {w2:.2f} (n = {n2})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
