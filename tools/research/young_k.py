"""How much should the preseason number count for a player with little NHL history? (ROS_K_NEW in tools/build_data.py)

The rest-of-season rates count the preseason projection as k games of evidence, the same k for a rookie and a veteran.
A rookie's projection is closer to a guess. Tested: k x (a + (1 - a) x his NHL games over the last three seasons / G),
all of k from G games on. Squared error per game, each of the ten skater categories weighing the same, against today's
rule; 90% ranges with players resampled.

    python tools/research/young_k.py            this season (asof.py: the site's projection as of each lineup lock)
    python tools/research/young_k.py --past     and 2024-25 and 2025-26 (past_weeks.py --fetch first)
"""
import copy
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asof as A  # noqa: E402

rng = np.random.default_rng(3)
GRID = [None] + [[a, g] for a in (0.1, 0.25, 0.5) for g in (60, 120, 160, 200)]
PICK = [0.25, 120]


def ci(a, b, n=2000):
    sb = b.sum(0); f = lambda i: (a[i].sum(0) / sb).mean() / (b[i].sum(0) / sb).mean()
    bs = [f(rng.integers(0, len(a), len(a))) for _ in range(n)]
    return "%.3f (%.3f-%.3f)" % (f(np.arange(len(a))), *np.percentile(bs, [5, 95]))


def this_season():
    D = A.Data(); cut = {w["n"]: (D.day(w["start"]), D.day(w["end"]) + 1) for w in A.weeks()}
    last = (D.last - D.day0).days + 1; done = [n for n in cut if cut[n][1] <= last and n > 1]; few = D.gp3 < 120
    R = {}
    for i, s in enumerate(GRID):
        c = copy.deepcopy(A.CFG); c["new"] = s
        for n in done:
            R[i, n] = D.skater_rates(cut[n][0], c)

    def err(i, n, end):
        y = D.tot(cut[n][0], end); g = y[:, 0]; q = g >= 1; x = np.zeros((len(g), 10))
        x[q] = (R[i, n][q] * g[q, None] - y[q, 1:11]) ** 2 / g[q, None]; x[~D.isD, 0] = 0
        return x
    S = lambda i, ns, end: sum(err(i, n, end or cut[n][1]) for n in ns)
    a, b = [n for n in done if n <= 7], [n for n in done if n >= 9]
    print(f"{int((few & (D.tot(0, last)[:, 0] > 0)).sum())} skaters with games this season had under 120 NHL games in three seasons")
    print(f"setting | locks {a[0]}-{a[-1]}, games to the end of week 8 | locks {b[0]}-{b[-1]}, every game after | the next week only | under 120 games only")
    for i, s in enumerate(GRID):
        if i:
            print(s, "|", "%.4f" % (S(i, a, cut[8][1]).sum(0) / S(0, a, cut[8][1]).sum(0)).mean(), "|", ci(S(i, b, last), S(0, b, last)), "|",
                  ci(S(i, b, None), S(0, b, None)), "|", ci(S(i, b, last)[few], S(0, b, last)[few]))
    p = GRID.index(PICK); x = y = 0
    print("by category:", ", ".join("%s %.3f" % z for z in zip(A.CATS, S(p, b, last).sum(0) / S(0, b, last).sum(0))))
    for n in done[2:]:       # the setting that did best on what was known at each lock, scored on the week after it
        k = min(range(len(GRID)), key=lambda i: sum((err(i, m, cut[n][0]).sum(0) / err(0, m, cut[n][0]).sum(0)).mean() for m in done if m < n))
        x = x + err(k, n, cut[n][1]); y = y + err(0, n, cut[n][1])
    print("setting chosen again at every lock, next week:", ci(x, y))
    ids = {q["id"]: i for i, q in enumerate(D.S)}; x = y = 0
    for n in done[2:]:
        m = np.zeros((len(D.S), 1)); f = os.path.join(A.B.RAW, "weekly", f"week_{n:02d}.json")
        m[[ids[k] for v in json.load(open(f, encoding="utf-8"))["teams"].values() for k in v["active"] if k in ids]] = 1
        x = x + err(p, n, cut[n][1]) * m; y = y + err(0, n, cut[n][1]) * m
    print("only players in the league's locked lineups, next week:", ci(x, y), "| of them under 120 games:", ci(x[few], y[few]))


def past():
    import past_weeks as P
    for s in P.WEEKLY:
        D = P.season(s); X, g3 = D["X"], D["gp3"]
        for nm, sel in (("everyone", g3 >= 0), ("1-119 games", (g3 > 0) & (g3 < 120)), ("120+", g3 >= 120)):
            o = []
            for lab, f in ((str(PICK), np.clip(PICK[0] + (1 - PICK[0]) * g3 / PICK[1], 0, 1)), ("half k for everyone", np.full(len(g3), 0.5))):
                a = b = 0
                for k in range(4, 14):
                    y = X[:, k:].sum(1); g = y[:, 0]; q = (g >= 1) & (X[:, :k, 0].sum(1) > 0) & sel
                    e = lambda r: np.where(q[:, None], (r * g[:, None] - y[:, 1:11]) ** 2 / np.maximum(g, 1)[:, None], 0)[:, :9]
                    a, b = a + e(P.rates(D, k, f)), b + e(P.rates(D, k))
                o.append(f"{lab} {ci(a, b, 500)}")
            print(s, nm, int((sel & (X[:, :, 0].sum(1) > 0)).sum()), "|", " | ".join(o))


if __name__ == "__main__":
    this_season()
    if "--past" in sys.argv:
        past()
