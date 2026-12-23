"""Were the odds right? Every finished week of this season: the site's matchup and category chances against what happened.

    python tools/research/asof_weeks.py asof.json
    node tools/research/calib_weeks.js cw.json --score --inj --asof asof.json      today's model at every past lock
    python tools/research/odds_check.py cw.json [--split 10]                       (no network)

Prints, for the site's calls as made (raw/<season>/values/history.json "asCalled") and for today's model re-scored on the
same nights: log loss and Brier score against two plain baselines (every matchup 50/50; the team with the better season
record so far, how much better fitted on the other weeks), reliability by bucket, the calibration slope (1 = right, under
1 = too sure of the favorite), the 15 categories' chances the same way, and each category's projected weekly team
totals against the real ones (is any of them off by a steady factor?). --split n: weeks up to n against the later ones.
Ranges are 90% intervals from resampling whole weeks (matchups in one week share the league's scoring that week).
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import asof as A  # noqa: E402

D = json.load(open(next(a for a in sys.argv[1:] if a.endswith(".json"))))
C, R = D["cats"], D["rows"]
SPLIT = int(sys.argv[sys.argv.index("--split") + 1]) if "--split" in sys.argv else 10
WK = sorted({r["n"] for r in R})
rng = np.random.default_rng(5)
NB = 2000
BOOT = [rng.choice(WK, len(WK)) for _ in range(NB)]
clip = lambda p: np.clip(p, 0.005, 0.995)


def boot(per, f):
    """90% range of f(rows) over week resamples; per = {week: array of rows}"""
    v = [f(np.concatenate([per[w] for w in b if len(per[w])])) for b in BOOT]
    return np.percentile(v, 5), np.percentile(v, 95)


def ll(x): p = clip(x[:, 0]); return float(-(x[:, 1] * np.log(p) + (1 - x[:, 1]) * np.log(1 - p)).mean())
def brier(x): return float(((x[:, 0] - x[:, 1]) ** 2).mean())


def slope(x):
    z = np.log(clip(x[:, 0]) / (1 - clip(x[:, 0]))); b = 1.0
    for _ in range(40):
        q = 1 / (1 + np.exp(-b * z)); h = (q * (1 - q) * z * z).sum()
        if h < 1e-9:
            break
        b += ((x[:, 1] - q) * z).sum() / h
    return float(b)


def per_week(rows): return {w: np.array([r[1:] for r in rows if r[0] == w], float).reshape(-1, 2) for w in WK}


def report(name, rows, base=None):
    x = np.array([r[1:] for r in rows], float); pw = per_week(rows)
    s = slope(x); lo, hi = boot(pw, slope)
    print(f"{name:34} n {len(x):4d}  log loss {ll(x):.4f}  Brier {brier(x):.4f}  slope {s:.2f} ({lo:.2f}-{hi:.2f})", end="")
    if base is not None:
        db = {w: np.array([[a[1], a[2], b[1]] for a, b in zip([r for r in rows if r[0] == w], [r for r in base if r[0] == w])], float).reshape(-1, 3) for w in WK}
        f = lambda m: float(((m[:, 0] - m[:, 1]) ** 2 - (m[:, 2] - m[:, 1]) ** 2).mean())
        l2, h2 = boot(db, f)
        print(f"  Brier vs baseline {f(np.concatenate(list(db.values()))):+.4f} ({l2:+.4f} to {h2:+.4f})", end="")
    print()


def bins(rows, edges):
    out = []
    for lo, hi in zip(edges, edges[1:]):
        x = [(max(p, 1 - p), y if p >= 0.5 else 1 - y) for _, p, y in rows if lo <= max(p, 1 - p) < hi]
        if x:
            out.append(f"{lo:.0%}-{min(1, hi):.0%}: {len(x)} said {np.mean([a for a, _ in x]):.0%} won {np.mean([b for _, b in x]):.0%}")
    print("    " + " | ".join(out))


# ---- matchups
y = lambda r: 1.0 if r["sa"]["W"] > r["sb"]["W"] else 0.0 if r["sa"]["W"] < r["sb"]["W"] else 0.5
now_opt = [(r["n"], r["p"], y(r)) for r in R]
now_set = [(r["n"], r["q"], y(r)) for r in R]
H = json.load(open(os.path.join(A.B.RAW, "values", "history.json"), encoding="utf-8"))["asCalled"]
called = []
for r in R:
    c = next(c for c in H[str(r["n"])]["g"] if {c[0], c[1]} == {r["a"], r["b"]})
    p = c[2] + c[3] / 2
    called.append((r["n"], p if c[0] == r["a"] else 1 - p, y(r)))
half = [(r["n"], 0.5, y(r)) for r in R]
# the better record so far: category win share before the week; the slope of a logistic fitted on the other weeks
rec, dif = {}, []
for n in WK:
    for r in (r for r in R if r["n"] == n):
        s = {t: (rec[t][0] + 7.5 * 2) / (rec[t][1] + 15 * 2) if t in rec else 0.5 for t in (r["a"], r["b"])}   # two average weeks added
        dif.append((n, s[r["a"]] - s[r["b"]], y(r)))
    for r in (r for r in R if r["n"] == n):
        for t, q in ((r["a"], r["sa"]), (r["b"], r["sb"])):
            v = rec.setdefault(t, [0, 0]); v[0] += q["W"] + q["T"] / 2; v[1] += 15
def fit1(x):
    b = 0.0
    for _ in range(50):
        q = 1 / (1 + np.exp(-b * x[:, 0])); b += ((x[:, 1] - q) * x[:, 0]).sum() / ((q * (1 - q) * x[:, 0] ** 2).sum() + 1e-6)
    return b
stand = []
for n in WK:
    b = fit1(np.array([d[1:] for d in dif if d[0] != n], float))
    stand += [(n, 1 / (1 + math.exp(-b * d)), v) for m, d, v in dif if m == n]

print(f"== Matchup win chances, weeks {WK[0]}-{WK[-1]}, {len(R)} matchups (a tie = half a win) ==")
E = [0.5, 0.6, 0.7, 0.8, 0.9, 1.01]
report("every matchup 50/50", half)
report("better record so far", stand)
for nm, x in (("the site's calls as made", called), ("today's model, suggested lineups", now_opt), ("today's model, lineups as locked", now_set)):
    report(nm, x, stand); bins(x, E)
for lab, sel in ((f"weeks 1-{SPLIT}", lambda n: n <= SPLIT), (f"weeks {SPLIT + 1}+", lambda n: n > SPLIT)):
    print(f"  {lab}: " + "; ".join(f"{nm} log loss {ll(np.array([r[1:] for r in x if sel(r[0])], float)):.3f} Brier {brier(np.array([r[1:] for r in x if sel(r[0])], float)):.3f}"
                                  for nm, x in (("50/50", half), ("record", stand), ("as made", called), ("today", now_opt), ("locked", now_set))))

# ---- categories
for side, lab in (("opt", "suggested lineups"), ("act", "lineups as locked")):
    rows, by = [], {}
    for r in R:
        for c in range(len(C)):
            if r["r"][c] is None or r["r"][c] == -2:
                continue
            p = r["pc"][side][c][0] + r["pc"][side][c][1] / 2
            t = (r["n"], p, 1.0 if r["r"][c] == 1 else 0.0 if r["r"][c] == -1 else 0.5)
            rows.append(t); by.setdefault(c, []).append(t)
    print(f"\n== Category chances, {lab} ==")
    report("all categories", rows, [(n, 0.5, v) for n, _, v in rows]); bins(rows, E)
    for c in range(len(C)):
        report("  " + C[c]["l"], by[c], [(n, 0.5, v) for n, _, v in by[c]])

# ---- projected weekly team totals against the real ones, lineups as locked
print("\n== Weekly team totals, lineups as locked: real / projected (1.00 = right on average) ==")
def ratio_rows(c, per_game):
    out = {w: [] for w in WK}
    for r in R:
        for s, v in (("A", r["va_"]), ("B", r["vb_"])):
            m, X = r[s]["act"]["mu"][c], r[s]
            if v[c] is None or m is None:
                continue
            gp = (X["gp"][1] if C[c]["grp"] == "G" else X["gp"][0], X["act"]["ggp"] if C[c]["grp"] == "G" else X["act"]["sgp"])
            k = gp[1] / gp[0] if per_game and gp[0] else 1.0
            out[r["n"]].append((v[c] * k if not C[c]["ratio"] else v[c], m))
    return {w: np.array(v, float).reshape(-1, 2) for w, v in out.items()}
f = lambda x: float(x[:, 0].sum() / x[:, 1].sum())
g = {w: np.array([(r[s]["gp"][0], r[s]["act"]["sgp"]) for r in R if r["n"] == w for s in "AB"], float) for w in WK}
print(f"  skater games    {f(np.concatenate(list(g.values()))):.3f} ({boot(g, f)[0]:.3f}-{boot(g, f)[1]:.3f})")
g = {w: np.array([(r[s]["gp"][1], r[s]["act"]["ggp"]) for r in R if r["n"] == w for s in "AB"], float) for w in WK}
print(f"  goalie games    {f(np.concatenate(list(g.values()))):.3f} ({boot(g, f)[0]:.3f}-{boot(g, f)[1]:.3f})")
print(f"  {'':6} {'total':>22} {'per game played':>22}   weeks 1-{SPLIT} / later, per game   (Cor: real minus projected per team-week)")
for c in range(len(C)):
    if C[c]["k"] == "Cor":
        x = ratio_rows(c, False); q = lambda m: float((m[:, 0] - m[:, 1]).mean()); lo, hi = boot(x, q)
        print(f"  {C[c]['l']:6} {q(np.concatenate(list(x.values()))):+7.1f} ({lo:+.1f} to {hi:+.1f})")
        continue
    t, p = ratio_rows(c, False), ratio_rows(c, True)
    a, b = boot(t, f), boot(p, f)
    e, l = [np.concatenate([p[w] for w in WK if (w <= SPLIT) == k]) for k in (True, False)]
    print(f"  {C[c]['l']:6} {f(np.concatenate(list(t.values()))):6.3f} ({a[0]:.3f}-{a[1]:.3f})  {f(np.concatenate(list(p.values()))):6.3f} ({b[0]:.3f}-{b[1]:.3f})   {f(e):.3f} / {f(l) if len(l) else float('nan'):.3f}")
