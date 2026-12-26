"""Goalies: starts and save % for the rest of the season, this season's games against the preseason numbers.

This season (tools/research/asof.py rebuilds the projection as of each week's lineup lock from the game logs):
  games   his share of his team's games from the lock on (next two weeks, and to the last game stored), over the blend's
          settings: k = games the preseason share counts as, lam = weight of each earlier week against the next one, and
          whether weeks more than ten back count (AV_G, AV_WEEKS in tools/build_data.py)
  rates   W per game, GAA, SV% and shutouts over the games after the lock: k = games the preseason number counts as,
          s = share of his gap from the average he keeps (ROS_K_G, ROS_SHRINK_G)
Goalies on the injury list (IR/OUT) at the lock are left out. fitted = chosen on the earlier locks, scored on later ones.
Past seasons for the rates: python tools/research/ros_past.py --goalies

    python tools/research/goalie_ros.py
"""
import copy
import itertools
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asof as A  # noqa: E402
import asof_weeks as W  # noqa: E402
B = A.B

D = A.Data(); V = W.Avail(D)
LAST = (D.last - D.day0).days + 1
WK = [(n, s, e) for n, s, e in V.wk if s < LAST]
LOCKS = [w for w in WK if 4 <= w[0] <= 12]
rng = np.random.default_rng(2)


def ci(a, b, n=1500):
    bs = [(lambda i: a[i].sum() / b[i].sum())(rng.integers(0, len(a), len(a))) for _ in range(n)]
    return f"{a.sum() / b.sum():.3f} ({np.percentile(bs, 5):.3f}-{np.percentile(bs, 95):.3f})"


def healthy(cut):
    days = [d for d in V.listed if d <= cut]
    return {n for n, st in (V.listed[max(days)] if days else {}).items() if B._inj_out(st)}


def share_err(lock, hz, k, lam, window):
    """squared error in games per goalie: predicted share x team games against his games, days cut..end"""
    n, cut, _ = lock
    end = min(LAST, cut + hz) if hz else LAST
    key = (n, lam, window)
    if key not in SH:
        keep = V.wk
        if window:
            V.wk = [w for w in keep if n - window <= w[0] < n]
        SH[key] = V.at(cut, True, {"k": 1, "lam": lam})
        V.wk = keep
    out, hurt = np.zeros(len(D.G)), healthy(cut)
    for i, p in enumerate(D.G):
        v = SH[key].get(p["nhl"])
        if not v or p["nhl"] in hurt or (v[3] == 0 and not D.gk[i, :cut, 0].any()):
            continue
        g = D.gk[i, cut:end, 0].sum()
        ts = [D.team[("g", i, d)] for d in range(cut, end) if D.gk[i, d, 0]]
        tm = max(set(ts), key=ts.count) if ts else v[6]
        tgm = sum(1 for d in V.tg[tm] if cut <= d < end)
        out[i] = ((k * v[3] + v[0]) / (k + v[1]) * tgm - g) ** 2
        BIAS.setdefault((k, lam, window, hz, n), []).append(((k * v[3] + v[0]) / (k + v[1]), g, tgm))
    return out


SH, BIAS = {}, {}
GRID = list(itertools.product([2, 5, 10, 20, 40], [0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 1.0]))
now = (B.AV_G["k"], B.AV_G["lam"], 0)
print(f"{len(D.G)} goalies, games to {D.last}. Error relative to the build's k {now[0]}, lam {now[1]} (range = 90%, goalies resampled)")
for lab, hz in (("next two weeks", 14), ("to the last game stored", 0)):
    tot = lambda ls, c: sum(share_err(l, hz, *c) for l in ls)
    tr, te = [l for l in LOCKS if l[0] <= 8], [l for l in LOCKS if l[0] >= 10]
    best = min(GRID, key=lambda c: tot(LOCKS, (*c, 0)).sum()); b1 = min(GRID, key=lambda c: tot(tr, (*c, 0)).sum())
    print(f"games, {lab}: best on every lock k {best[0]} lam {best[1]} {ci(tot(LOCKS, (*best, 0)), tot(LOCKS, now))}; "
          f"fitted on locks 4-8 (k {b1[0]} lam {b1[1]}), scored on 10-12: {ci(tot(te, (*b1, 0)), tot(te, now))}")
    for w in (4, 6, 8, 10):
        ls = [l for l in LOCKS if l[0] > w + 1]
        print(f"    only the last {w} weeks count (locks {ls[0][0]}-12): {ci(tot(ls, (now[0], now[1], w)), tot(ls, now))}")
    print(f"    preseason share alone {ci(tot(LOCKS, (1e6, 1.0, 0)), tot(LOCKS, now))}; share so far alone {ci(tot(LOCKS, (0.01, 1.0, 0)), tot(LOCKS, now))}")
    q = np.array(sum((BIAS[(*now, hz, l[0])] for l in LOCKS), []), float)
    print("    expected share of the team's games -> what he played: " + ", ".join(
        f"{lo:.0%}-{hi:.0%}: {(q[m, 0] * q[m, 2]).sum() / q[m, 2].sum():.0%} -> {q[m, 1].sum() / q[m, 2].sum():.0%} ({m.sum()})"
        for lo, hi in ((0, .1), (.1, .25), (.25, .4), (.4, .55), (.55, .7), (.7, 1.01)) for m in [(q[:, 0] >= lo) & (q[:, 0] < hi)] if m.any()))

RC = {}


def rate_err(lock, j, k, s):
    n, cut, _ = lock
    if (n, j, k, s) not in RC:
        cfg = copy.deepcopy(A.CFG); c = A.GCATS[j]; cfg["kG"][c] = k; cfg["sG"][c] = s
        r = D.goalie_rates(cut, cfg)[:, j]; h = D.tot(cut, LAST, True)
        gp, ok = h[:, 0], (h[:, 0] >= 3) & (D.tot(0, cut, True)[:, 0] > 0)
        x = np.zeros(len(r))
        if c == "W":
            x[ok] = (h[ok, 1] - r[ok] * gp[ok]) ** 2 / gp[ok]
        elif c == "SHO":
            x[ok] = (h[ok, 4] - r[ok] * gp[ok]) ** 2 / gp[ok]
        elif c == "GAA":
            x[ok] = (h[ok, 2] - r[ok] * h[ok, 5] / 60) ** 2 / (h[ok, 5] / 60)
        else:
            x[ok] = (h[ok, 2] - (1 - r[ok]) * h[ok, 3]) ** 2 / h[ok, 3]
        RC[(n, j, k, s)] = x
    return RC[(n, j, k, s)]


KS, SS = [5, 10, 20, 30, 40, 60, 100, 200], [0.0, 0.2, 0.4, 0.5, 0.6, 0.8, 1.0]
R1 = [l for l in LOCKS if l[0] <= 11]
for j, c in enumerate(A.GCATS):
    nk, ns = B.ROS_K_G[c], A.CFG["sG"].get(c, 1.0)
    tot = lambda ls, a: sum(rate_err(l, j, *a) for l in ls)
    G = list(itertools.product(KS, SS)); base = tot(R1, (nk, ns))
    best = min(G, key=lambda a: tot(R1, a).sum())
    tr, te = [l for l in R1 if l[0] <= 7], [l for l in R1 if l[0] >= 9]
    # fitted on locks 4-7 but only with the games before week 9
    global_last = LAST; LAST = next(s for n, s, e in WK if n == 9); RC.clear()
    b1 = min(G, key=lambda a: tot(tr, a).sum()); LAST = global_last; RC.clear()
    print(f"{c:4} now k {nk} s {ns}: best k {best[0]} s {best[1]} {ci(tot(R1, best), tot(R1, (nk, ns)))}; fitted on weeks 4-8 (k {b1[0]} s {b1[1]}), scored on locks 9-11: "
          f"{ci(tot(te, b1), tot(te, (nk, ns)))}; preseason alone {ci(tot(R1, (1e6, ns)), tot(R1, (nk, ns)))}; everyone at the average {ci(tot(R1, (nk, 0.0)), tot(R1, (nk, ns)))}")
