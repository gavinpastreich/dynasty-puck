"""This season's stats against the preseason projection, category by category: refit on earlier weeks, test on later ones.

For every weekly lineup lock so far the rest-of-season rates are rebuilt from what was known that night
(tools/research/asof.py) and compared with the games after it. Loss per player = (rate x games - actual)^2 / games.
Two tests that never look at the weeks used for the fit:
  split    fitted on the locks of weeks 4-9 (games to the end of week 10), scored on the locks of weeks 11-12
  rolling  for each week from 7 on: fitted on everything before it, scored on that week alone, all weeks added up
Candidates: k and the pull toward the average refitted; the pull toward players with the same ice time (ROS_ICE).

    python tools/research/ros_refit.py            (the stored files only, no network, about a minute)
"""
import copy
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import asof as A  # noqa: E402

C = A.CATS
PLAIN = copy.deepcopy(A.CFG); PLAIN["ice"] = {}        # the pull toward the plain average (ROS_SHRINK, before 2026-12-23)
ICE = dict(getattr(A.B, "ROS_ICE", {})) or {"PtD": .7, "G": .7, "A": .7, "SOG": .8, "STP": .7, "Tk": .7}
D = A.Data()
CUT = {w["n"]: (D.day(w["start"]), D.day(w["end"]) + 1) for w in A.weeks()}
LAST = D.sk.shape[1]
FID = {p["id"]: i for i, p in enumerate(D.S)}
ACT = {}
for n in CUT:
    f = os.path.join(A.B.RAW, "weekly", f"week_{n:02d}.json")
    if os.path.exists(f):
        ACT[n] = np.zeros(len(D.S), bool)
        for v in json.load(open(f, encoding="utf-8"))["teams"].values():
            for k in v["active"]:
                if k in FID:
                    ACT[n][FID[k]] = True
_R = {}


def rates(n, key, cfg):
    if (n, key) not in _R:
        _R[(n, key)] = D.skater_rates(CUT[n][0], cfg)
    return _R[(n, key)]


def err(n, end, r, j, own=False, mg=2):
    """per player loss of rates r at week n's lock over the games before day `end`"""
    y = D.tot(CUT[n][0], end); g = y[:, 0]
    q = (g >= mg) & (D.isD if j == 0 else True) & (ACT[n] if own else True)
    x = np.zeros(len(g)); x[q] = (r[q, j] * g[q] - y[q, j + 1]) ** 2 / g[q]
    return x


def cfg_of(**kw):
    c = copy.deepcopy(PLAIN)
    for k, v in kw.items():
        c[k] = v
    return c


KS, SS = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200], [.5, .6, .7, .8, .85, .9, 1.0]
same = lambda v: {c: v for c in C}
GRID = {}
for s in SS:
    for k in KS:
        GRID[("plain", k, s)] = cfg_of(k=same(k), s=same(s))
        GRID[("ice", k, s)] = cfg_of(k=same(k), ice=same(s))
    GRID[("plain", 0, s)] = cfg_of(s=same(s))
    GRID[("ice", 0, s)] = cfg_of(ice=same(s))


def total(ns, end, key, j, own=False):
    cfg = PLAIN if key == "now" else cfg_of(ice=ICE) if key == "new" else GRID[key]
    return sum(err(n, min(end or CUT[n][1], LAST), rates(n, key, cfg), j, own) for n in ns)


def best(kind, ns, end, j, free):
    """the lowest-loss setting on locks ns with games to day `end`; free: k too, else k as the build has it"""
    keys = [k for k in GRID if k[0] == kind and (k[1] > 0) == free]
    return min(keys, key=lambda k: total(ns, end, k, j).sum())


rng = np.random.default_rng(2)


def ratio(a, b):
    bs = [(lambda i: a[i].sum() / b[i].sum())(rng.integers(0, len(a), len(a))) for _ in range(1000)]
    return f"{a.sum() / b.sum():.3f} ({np.percentile(bs, 5):.3f}-{np.percentile(bs, 95):.3f})"


def main():
    print(f"games to {D.last}; error relative to the plain pull with the build's k (1 = the same; range = 90%, players resampled)")
    print(f"ROS_ICE tested: {ICE}")
    lab = lambda k: (f"k{k[1]} " if k[1] else "") + f"s{k[2]}"
    print("\nsplit: fitted on locks 4-9 with games to the end of week 10, scored on locks 11-12 with every game after them")
    for own in (False, True):
        print("  every skater with 2+ games" if not own else "  only skaters in a locked lineup")
        for j, c in enumerate(C):
            tr, te = range(4, 10), [11, 12]
            b0 = total(te, LAST, "now", j, own); out = []
            for kind, free in (("plain", True), ("ice", False), ("ice", True)):
                k = best(kind, tr, CUT[10][1], j, free)
                out.append(f"{kind} {lab(k):9} {ratio(total(te, LAST, k, j, own), b0)}")
            if c in ICE:
                out.append(f"ROS_ICE s{ICE[c]} {ratio(total(te, LAST, 'new', j, own), b0)}")
            print(f"    {c:4} " + " | ".join(out))
    print("\nrolling: each week from 7 on, fitted on the weeks before it (k as the build)")
    for own in (False, True):
        print("  every skater with 2+ games" if not own else "  only skaters in a locked lineup")
        for j, c in enumerate(C):
            a = {k: np.zeros(len(D.S)) for k in ("plain", "ice", "new", "now")}
            for w in range(7, max(ACT) + 1):
                if CUT[w][1] > LAST:
                    continue
                for kind in ("plain", "ice"):
                    a[kind] += total([w], None, best(kind, range(3, w - 1), CUT[w][0], j, False), j, own)
                a["now"] += total([w], None, "now", j, own); a["new"] += total([w], None, "new", j, own)
            print(f"    {c:4} plain refit {ratio(a['plain'], a['now'])} | ice {ratio(a['ice'], a['now'])}" + (f" | ROS_ICE {ratio(a['new'], a['now'])}" if c in ICE else ""))
    print("\nreal / projected per game over the locks of weeks 3 on, skaters in a locked lineup: plain -> ROS_ICE")
    for j, c in enumerate(C):
        o = []
        for key, cfg in (("now", PLAIN), ("new", cfg_of(ice=ICE))):
            u = v = 0
            for w in range(3, max(ACT) + 1):
                if CUT[w][1] > LAST:
                    continue
                y = D.tot(*CUT[w]); q = ACT[w] & (D.isD if j == 0 else True)
                u += y[q, j + 1].sum(); v += (rates(w, key, cfg)[q, j] * y[q, 0]).sum()
            o.append(u / v)
        print(f"    {c:4} {o[0]:.3f} -> {o[1]:.3f}")


if __name__ == "__main__":
    main()
