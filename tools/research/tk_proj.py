"""Takeaways and Corsi projections: season weights and prior strength, backtested.

Fantrax projects every category but Tk and Cor (both 0), so build_data.py projects them: per-GP rates from the last
three NHL seasons (weights 1 / 0.8 / 0.6, takeaways from before 2024-25 scaled to today's tracking level) blended with
a role prior (an OLS fit of Tk/GP and Cor/GP on the player's other per-game categories), the prior counting as K games
(K_TK 30, K_COR 40). This checks those settings on real seasons.

  Tk: ten NHL seasons (raw/nhl-history + the nightly bulk reports). For each target season s (2019-20 on) and every
  skater with 20+ GP in s and NHL games in at least one of s-1..s-3: predicted Tk/GP from s-1..s-3 and the prior,
  scored against his real Tk/GP in s, weighted by his GP in s. The prior is fitted on season s-1 (other per-game
  categories of s-1 -> Tk/GP of s-1, by F and D) and applied to his GP-weighted per-game line over s-1..s-3: in the
  build it uses Fantrax's projection of this season, which isn't available for past seasons, so this is a slightly
  weaker prior than the real one. Takeaway tracking changed in 2024-25 (league Tk per skater-game 0.39-0.41 before,
  0.27 after): each lag season is scaled to the level of s-1, as the build scales to 2025-26, and the 2024-25 target
  (the break year itself) is reported but left out of the totals.

  Cor: only the four nightly seasons have shot attempts; that half is tools/research/cor_proj.js (node).
  Result 2026-12-12 (docs/BUILD_NOTES.md "Takeaway and Corsi projections"): takeaways kept as they are.

    python tools/research/tk_proj.py      (needs the NHL stats cache in tools/cache, or network)
"""
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
os.environ.setdefault("DP_OFFLINE", "1")
import build_data as B  # noqa: E402

FEATS = ("g", "a", "pim", "hit", "blk", "sog", "stp")   # the build's role-prior inputs (Fantrax columns 2,3,5,7,8,4,6)


def pos_of(bio, pid):
    b = bio.get(pid) or {}
    if b.get("pos") in (None, "G"):
        return None
    return "D" if b["pos"] == "D" else "F"


def feat(x):
    return [1.0] + [x[k] / x["gp"] for k in FEATS]


def wline(by, lags, wts):
    """GP-weighted per-game line of the role inputs over the lag seasons (weights wts)."""
    num, den = defaultdict(float), 0.0
    for ss, w in zip(lags, wts):
        y = by.get(ss)
        if y and y["gp"] > 0:
            for k in FEATS:
                num[k] += w * y[k]
            den += w * y["gp"]
    if not den:
        return None
    return [1.0] + [num[k] / den for k in FEATS]


def run_tk(sk_all, bio, seasons):
    lvl = {}
    for s in seasons:
        rows = [by[s] for by in sk_all.values() if s in by]
        g = sum(r["gp"] for r in rows)
        lvl[s] = sum(r["tk"] for r in rows) / g if g else 0
    print("league Tk per skater-game:", {s: round(v, 3) for s, v in sorted(lvl.items())})

    # role prior per target season, fitted on s-1
    priors = {}
    for s in seasons:
        p1 = s - 10001
        if p1 not in seasons:
            continue
        for grp in ("F", "D"):
            rows = [by[p1] for pid, by in sk_all.items() if p1 in by and by[p1]["gp"] >= 20 and pos_of(bio, pid) == grp]
            if len(rows) < 30:
                continue
            priors[(s, grp)] = B.ols([feat(x) for x in rows], [x["tk"] / x["gp"] for x in rows])

    cases = []   # (s, gp_target, tk_rate_target, [(gp_lag, tk_lag_scaled)]*3, prior)
    for pid, by in sk_all.items():
        grp = pos_of(bio, pid)
        if not grp:
            continue
        for s in seasons:
            x = by.get(s)
            if not x or x["gp"] < 20 or (s, grp) not in priors or s < 20192020:
                continue
            lags = [s - 10001 * k for k in (1, 2, 3)]
            if not any(by.get(ss, {}).get("gp") for ss in lags):
                continue
            ref = lvl[s - 10001]
            lagv = [((by[ss]["gp"], by[ss]["tk"] * (ref / lvl[ss] if lvl.get(ss) else 1.0)) if by.get(ss, {}).get("gp") else (0, 0.0)) for ss in lags]
            wl = wline(by, lags, (1, 1, 1))
            pr = max(0.0, sum(a * b for a, b in zip(wl, priors[(s, grp)])))
            cases.append((s, x["gp"], x["tk"] / x["gp"], lagv, pr))
    print(f"Tk cases: {len(cases)} player-seasons, targets {sorted({c[0] for c in cases})}")
    return cases


def score(cases, wts, K, skip=(20242025,), by_season=False):
    se, wsum, per = 0.0, 0.0, defaultdict(lambda: [0.0, 0.0])
    for s, gp, y, lagv, pr in cases:
        num = sum(w * t for w, (g, t) in zip(wts, lagv))
        den = sum(w * g for w, (g, t) in zip(wts, lagv))
        pred = (num + K * pr) / (den + K)
        e = gp * (pred - y) ** 2
        per[s][0] += e
        per[s][1] += gp
        if s in skip:
            continue
        se += e
        wsum += gp
    if by_season:
        return {s: (v[0] / v[1]) ** 0.5 for s, v in sorted(per.items())}
    return (se / wsum) ** 0.5


def base_rmse(cases, skip=(20242025,)):
    """Reference: last season's rate alone (players with 0 GP last season use the prior)."""
    se = w = 0.0
    se0 = 0.0
    for s, gp, y, lagv, pr in cases:
        if s in skip:
            continue
        g, t = lagv[0]
        pred = t / g if g else pr
        se += gp * (pred - y) ** 2
        se0 += gp * (pr - y) ** 2
        w += gp
    return (se / w) ** 0.5, (se0 / w) ** 0.5


def grid(cases, label):
    cur = score(cases, (1, 0.8, 0.6), 30.0 if label == "Tk" else 40.0)
    last, prior = base_rmse(cases)
    print(f"{label}: RMSE per game, current (1/0.8/0.6, K {30 if label == 'Tk' else 40}) {cur:.4f}; "
          f"last season alone {last:.4f}; role prior alone {prior:.4f}")
    best = None
    for w2 in (0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0):
        for w3 in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8):
            if w3 > w2:
                continue
            for K in (5, 10, 15, 20, 30, 40, 60, 80, 120, 160):
                r = score(cases, (1, w2, w3), float(K))
                if best is None or r < best[0]:
                    best = (r, w2, w3, K)
    r, w2, w3, K = best
    print(f"{label}: best 1/{w2}/{w3}, K {K}: {r:.4f} ({100 * (1 - r / cur):.1f}% lower than current)")
    for K in (10, 20, 30, 40, 60, 80, 120):
        print(f"   K {K:>3}: current weights {score(cases, (1, 0.8, 0.6), float(K)):.4f}, best weights {score(cases, (1, w2, w3), float(K)):.4f}")
    print("   by season (current / best):",
          {s: (round(a, 4), round(b, 4)) for (s, a), b in zip(score(cases, (1, 0.8, 0.6), 30.0 if label == 'Tk' else 40.0, by_season=True).items(),
                                                               score(cases, (1, w2, w3), float(K), by_season=True).values())})
    return best


def main():
    sk, gk, bios = B.nhl_history()
    sk_all, _, bio, seasons = B.merged_history(sk, gk, bios)
    cases = run_tk(sk_all, bio, seasons)
    grid(cases, "Tk")


if __name__ == "__main__":
    main()
