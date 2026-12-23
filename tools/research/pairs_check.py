"""Weekly odds on every pairing, not only the seven matchups a week that were played.

84 matchups say little about a small change in the model. But each week all 14 locked lineups have a real line, so any two
of them can be compared: 91 pairings a week, about 1,100 by Christmas, each with a result by our 15 categories. They share
teams and weeks, so the ranges resample whole teams and whole weeks (90%).

    python tools/research/asof_weeks.py asof.json                                   (today's rates at each lock; --cfg for others)
    node tools/research/calib_weeks.js now.json --inj --asof asof.json              (the engine's means and spreads of each lineup)
    python tools/research/pairs_check.py now.json [new.json ...] [--opt] [--cats]   each other file against the first

--curve: shutouts as a rounded bell curve, as they were until 2026-12-23. --opt: the lineups the site suggests against what the locked lineup did (default: the locked lineups). --cats: by category.
The draw is E.simWeek's (assets/js/engine.js): the loadings, rounding and goalie rules are read from there.
"""
import json
import os
import re
import sys

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = open(os.path.join(ROOT, "assets", "js", "engine.js"), encoding="utf-8").read()
LOAD = np.array(json.loads(re.search(r"E\.CAT_LOAD = (\[[^\]]*\])", src).group(1)))[:11]
N = 4000
GMIN = [12, 13]                    # GAA and SV% (goalieMinCats)
LOW = 12
COUNT = "--curve" not in sys.argv


def read(f, side="act"):
    x = json.load(open(f, encoding="utf-8"))
    T = []
    for r in x["rows"]:
        for s, v, t in (("A", "va_", r["a"]), ("B", "vb_", r["b"])):
            d = r[s][side]
            fl = lambda q: np.array([np.nan if z is None else z for z in q], float)
            T.append((r["n"], t, fl(d["mu"]), fl(d["va"]), d["gpmf"], d["ggp"], fl(r[v]), r[s]["gp"][1]))
    return [c["l"] for c in x["cats"]], sorted(T, key=lambda q: (q[0], q[1])), x["minGP"]


def draw(T, rng):
    """N weeks of every lineup, as E.simWeek draws them: team x N x 15, and the goalie games"""
    out, gg = np.zeros((len(T), N, 15), np.float32), np.zeros((len(T), N), np.int8)
    for i, (_, _, mu, va, pm, ggp, _, _) in enumerate(T):
        f, e = rng.standard_normal((N, 1)), rng.standard_normal((N, 15))
        z = LOAD * f + np.sqrt(1 - LOAD ** 2) * e[:, :11]
        v = np.round(mu[:11] + np.sqrt(va[:11]) * z)
        v[:, :10] = np.maximum(0, v[:, :10]); v[:, 3] = 2 * v[:, 1] + v[:, 2]
        g = np.minimum((rng.random((N, 1)) > np.cumsum(pm)).sum(1), len(pm) - 1); sc = g / ggp if ggp > 0 else g * 0.0
        o = out[i]; o[:, :11] = v; gg[i] = g
        o[:, 11] = np.where(g > 0, np.maximum(0, np.round(mu[11] * sc + np.sqrt(va[11] * sc) * e[:, 11])), 0)
        if COUNT:    # shutouts are counted (E.shoDraw): binomial in the starts drawn
            o[:, 14] = rng.binomial(g, min(0.95, mu[14] / ggp) if ggp > 0 else 0)
        else:
            o[:, 14] = np.where(g > 0, np.maximum(0, np.round(mu[14] * sc + np.sqrt(va[14] * sc) * e[:, 14])), 0)
        if ggp > 0:
            o[:, 12] = np.maximum(0, mu[12] + np.sqrt(va[12]) * e[:, 12]); o[:, 13] = np.minimum(1, mu[13] + np.sqrt(va[13]) * e[:, 13])
    return out, gg


def beats(a, b, ga, gb, mn):
    """+1 / 0 / -1 by category; a and b end in 15 categories"""
    s = np.sign(a - b); s[..., LOW] *= -1
    fa, fb = ga < mn, gb < mn
    for c in GMIN:
        s[..., c] = np.where(fa & fb, 0, np.where(fa, -1, np.where(fb, 1, s[..., c])))
    return s


def score(T, mn, seed=5):
    v, g = draw(T, np.random.default_rng(seed))
    wk = np.array([t[0] for t in T]); P, p, y, pc, yc = [], [], [], [], []
    real = np.nan_to_num(np.array([t[6] for t in T])); rg = np.array([t[7] for t in T])
    for w in sorted(set(wk)):
        ix = np.where(wk == w)[0]
        for k, i in enumerate(ix):
            for j in ix[k + 1:]:
                s = beats(v[i], v[j], g[i], g[j], mn); m = np.sign(s.sum(1))
                r = beats(np.round(real[i], 6), np.round(real[j], 6), rg[i], rg[j], mn)
                P.append((i, j)); p.append((m > 0).mean() + (m == 0).mean() / 2); y.append((np.sign(r.sum()) + 1) / 2)
                pc.append((s > 0).mean(0) + (s == 0).mean(0) / 2); yc.append((r + 1) / 2)
    return np.array(P), np.array(p), np.array(y), np.array(pc), np.array(yc)


def ll(p, y):
    p = np.clip(p, .005, .995)
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def weights(T, P, n=600):
    """n resamplings of teams and weeks -> weight of each pairing"""
    rng = np.random.default_rng(3)
    te = sorted({t[1] for t in T}); wk = sorted({t[0] for t in T})
    a, b, w = (np.array(q) for q in zip(*[(te.index(T[i][1]), te.index(T[j][1]), wk.index(T[i][0])) for i, j in P]))
    c = np.stack([np.bincount(rng.integers(0, len(te), len(te)), minlength=len(te)) for _ in range(n)])
    d = np.stack([np.bincount(rng.integers(0, len(wk), len(wk)), minlength=len(wk)) for _ in range(n)])
    return c[:, a] * c[:, b] * d[:, w]


def main():
    files = [a for a in sys.argv[1:] if not a.startswith("--")]
    side = "opt" if "--opt" in sys.argv else "act"
    base = None
    for f in files:
        cats, T, mn = read(f, side); P, p, y, pc, yc = score(T, mn)
        L, Lc = ll(p, y), ll(pc, yc)
        W = base[3] if base else weights(T, P)
        rg = lambda d: "(%+.4f to %+.4f)" % tuple(np.percentile((W * d).sum(1) / W.sum(1), [5, 95]))
        fav = np.maximum(p, 1 - p); won = np.where(p >= .5, y, 1 - y)
        print(f"{os.path.basename(f)}: {len(P)} pairings, {len(set(t[0] for t in T))} weeks | matchup log loss {L.mean():.4f}, Brier {((p - y) ** 2).mean():.4f}, favorites said {fav.mean():.1%} won {won.mean():.1%} | categories {Lc.mean():.4f}"
              + (f" | against {os.path.basename(files[0])}: matchup {(L - base[0]).mean():+.4f} {rg(L - base[0])}, categories {(Lc - base[1]).mean():+.4f} {rg((Lc - base[1]).mean(1))}" if base else ""))
        if not base:
            print("  said / won: " + ", ".join(f"{lo:.0%}-{lo + .1:.0%}: {fav[q].mean():.0%} / {won[q].mean():.0%} ({q.sum()})" for lo in (.5, .6, .7, .8, .9) for q in [(fav >= lo) & (fav < lo + .1 + (lo > .85))] if q.any()))
        if "--cats" in sys.argv:
            print("  " + " | ".join(f"{c} {Lc[:, k].mean():.4f}" + (f" {(Lc - base[1])[:, k].mean():+.4f} {rg((Lc - base[1])[:, k])}" if base else "") for k, c in enumerate(cats)))
        base = base or (L, Lc, p, W)


if __name__ == "__main__":
    main()
