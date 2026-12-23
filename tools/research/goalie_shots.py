"""Goalies: does the team in front of him say more than his own few games? Tested 2026-12-23, not used by the site.

  GAA       (1 - SV%) x shots faced per 60, the shots from his preseason number, his games and his team's
  shutouts  half from his GAA (the chance of a zero at that average, at the league's level)
  wins      pulled toward his team's record

Each against the site's rest-of-season rates (preseason number = 20 games, tools/build_data.py), on five past seasons
(every goalie game; the preseason number is the three seasons before, past_weeks.py --fetch) and on this season with the
site's own preseason numbers. Squared error over his next 14 days or the rest of the season, goalies resampled (90%).
Last: the GAA category between two random pairs of starting goalies, next 7 days, log loss, weeks resampled.

    python tools/research/goalie_shots.py
"""
import datetime as dt
import os
import sys
from math import erf

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asof as A  # noqa: E402
import json  # noqa: E402
import past_weeks as P  # noqa: E402

rng = np.random.default_rng(7)
Phi = np.vectorize(lambda z: 0.5 * (1 + erf(z / 2 ** 0.5)))


def past(s):
    """goalie x day and team x day [GP, W, GA, SA, SHO, minutes], his team by day, his preseason [W, GAA, SV%, SHO]"""
    G = P.cached(f"goaliegames_{s}"); day = lambda r: dt.date.fromisoformat(r["gameDate"][:10])
    d0 = min(map(day, G)); n = (max(map(day, G)) - d0).days + 1
    pid = sorted({r["playerId"] for r in G}); pi = {p: i for i, p in enumerate(pid)}
    ti = {t: i for i, t in enumerate(sorted({r["teamAbbrev"] for r in G}))}
    X, T, tm, seen = np.zeros((len(pid), n, 6)), np.zeros((len(ti), n, 6)), np.full((len(pid), n), -1), set()
    for r in G:
        i, t, d = pi[r["playerId"]], ti[r["teamAbbrev"]], (day(r) - d0).days
        v = np.array([1, r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"], r["timeOnIce"] / 60], float)
        X[i, d] += v; tm[i, d] = t; v[0] = (t, r["gameId"]) not in seen; T[t, d] += v; seen.add((t, r["gameId"]))
    L, a = P.goalie_lags(s, pid)
    pre = np.stack([(L[:, 1] + 30 * a[1]) / (L[:, 0] + 30), (L[:, 2] + 40 * a[2]) * 60 / (L[:, 5] + 40 * a[5]),
                    1 - (L[:, 2] + 40 * a[2]) / (L[:, 3] + 40 * a[3]), (L[:, 4] + 40 * a[4]) / (L[:, 0] + 40)], 1)
    return dict(X=X, T=T, tm=tm, pre=pre, n=n)


def this():
    D = A.Data(); n = (D.last - D.day0).days + 1; ti = {t: i for i, t in enumerate(sorted(set(D.team.values())))}
    T, gl = np.zeros((len(ti), n, 6)), os.path.join(A.B.RAW, "gamelog")
    for f in sorted(os.listdir(gl)):
        seen = set()
        for r in json.load(open(os.path.join(gl, f), encoding="utf-8"))["g"].values():
            T[ti[r[0]], D.day(f[:10])] += [r[0] not in seen, r[4], r[5], r[6], r[7], r[8]]; seen.add(r[0])
    X = D.gk[:, :, :6].copy(); tm = np.full(X.shape[:2], -1); on = X[:, :, 0].sum(1) > 0
    for (k, i, d), t in D.team.items():
        if k == "g":
            tm[i, d] = ti[t]
    return dict(X=X[on], T=T, tm=tm[on], pre=D.preg[on], n=n)


def models(D, cut):
    h = D["X"][:, :cut].sum(1); gp, mn = h[:, 0], h[:, 5]; tt = D["T"][:, :cut].sum(1); q = gp > 0
    pre = D["pre"].copy(); pre[:, 1] *= h[q, 2].sum() / (pre[q, 1] * mn[q] / 60).sum()
    pre[:, 2] = 1 - (1 - pre[:, 2]) * h[q, 2].sum() / ((1 - pre[q, 2]) * h[q, 3]).sum()
    with np.errstate(all="ignore"):
        gaa = np.where(mn > 0, h[:, 2] * 60 / mn, pre[:, 1]); sv = np.where(h[:, 3] > 0, 1 - h[:, 2] / h[:, 3], pre[:, 2])
    r = (20 * pre + np.stack([h[:, 1], gp * gaa, gp * sv, h[:, 4]], 1)) / (20 + gp[:, None])
    for j, s in ((2, 0.6), (3, 0.5)):
        mu = (r[q, j] * gp[q]).sum() / gp[q].sum(); r[:, j] = mu + s * (r[:, j] - mu)
    tm = np.zeros(len(gp), int)
    for i, x in enumerate(D["tm"]):
        d = np.where(x >= 0)[0]; b = d[d < cut]; tm[i] = x[b[-1] if len(b) else d[0]]
    t = tt[tm]; shots = lambda K, w: (K * pre[:, 1] / (1 - pre[:, 2]) + h[:, 3] + w * t[:, 3]) / (K + (mn + w * t[:, 5]) / 60)
    v = {("GAA", "site"): r[:, 1]}
    for nm, K, w in (("own shots", 20, 0), ("shots, team too", 20, 1)):
        v["GAA", nm] = (1 - r[:, 2]) * shots(K, w)
    v["GAA", "half of that"] = (r[:, 1] + v["GAA", "shots, team too"]) / 2
    z = np.exp(-v["GAA", "shots, team too"]); z *= h[:, 4].sum() / (z * gp).sum()
    v["SHO", "site"], v["SHO", "half from GAA"] = r[:, 3], (r[:, 3] + z) / 2
    u = h[q, 1].sum() / gp[q].sum() / 0.5
    v["W", "site"], v["W", "team, 40 games"] = r[:, 0], (40 * r[:, 0] + u * t[:, 1]) / (40 + t[:, 0])
    return h, v


def errors(D, cuts, hz):
    out = {}
    for cut in cuts:
        h0, v = models(D, cut); h = D["X"][:, cut:cut + hz].sum(1)
        ok = (h[:, 0] >= (3 if hz > 50 else 1)) & (h[:, 5] > 0) & (h0[:, 0] > 0)
        for (c, nm), r in v.items():
            y, g = (h[:, 2], h[:, 5] / 60) if c == "GAA" else (h[:, 4 if c == "SHO" else 1], h[:, 0])
            e = np.zeros(len(r)); e[ok] = (y[ok] - r[ok] * g[ok]) ** 2 / g[ok]; out[c, nm] = out.get((c, nm), 0) + e
    return out


def ratio(a, b, n=1500):
    q = b > 0; a, b = a[q], b[q]; bs = [(lambda i: a[i].sum() / b[i].sum())(rng.integers(0, len(a), len(a))) for _ in range(n)]
    return "%.3f (%.3f-%.3f)" % (a.sum() / b.sum(), *np.percentile(bs, [5, 95]))


def pairs(D, cuts, reps=40):
    """[weeks x {name: log loss}] of the GAA category, two goalies against two, everybody who started 35% of the games"""
    out = []
    for cut in cuts:
        h0, v = models(D, cut); h = D["X"][:, cut:cut + 7].sum(1)
        reg = np.where((h0[:, 0] >= 0.35 * D["T"][:, :cut, 0].sum(1).mean()) & (h[:, 5] > 50))[0]
        if len(reg) < 8:
            continue
        I = np.array([p[i:i + 4] for p in (rng.permutation(reg) for _ in range(reps)) for i in range(0, len(p) - 3, 4)])
        I = I[(h[I[:, :2], 0].sum(1) >= 2) & (h[I[:, 2:], 0].sum(1) >= 2)]; w = h[I, 5] / 60; ga = h[I, 2]
        side = lambda x, s: (x[:, 2 * s:2 * s + 2]).sum(1); a, b = side(ga, 0) / side(w, 0), side(ga, 1) / side(w, 1)
        y = (a < b) + 0.5 * (a == b); sd = np.sqrt(3.2 / side(w, 0) + 3.2 / side(w, 1)); o = {}
        for (c, nm), r in v.items():
            if c == "GAA":
                p = np.clip(Phi((side(r[I] * w, 1) / side(w, 1) - side(r[I] * w, 0) / side(w, 0)) / sd), 0.005, 0.995)
                o[nm] = -(y * np.log(p) + (1 - y) * np.log(1 - p)).mean()
        out.append(o)
    return out


if __name__ == "__main__":
    DS, TH = [past(s) for s in P.GOALIE_GAMES], this()
    for lab, hz, cp, ct in (("next 14 days", 14, lambda D: range(21, D["n"] - 20, 7), range(21, TH["n"] - 14, 7)),
                            ("rest of the season", 400, lambda D: (28, 42, 60, 75, 100, 130), range(21, TH["n"] - 28, 7))):
        R, t = [errors(D, cp(D), hz) for D in DS], errors(TH, ct, hz); print(lab)
        for k in R[0]:
            if k[1] != "site":
                f = lambda key: np.concatenate([r[key] for r in R]); s = (k[0], "site")
                print("  %-4s%-16s five past seasons %s, lower in %d of 5 | this season %s" % (
                    *k, ratio(f(k), f(s)), sum(r[k].sum() < r[s].sum() for r in R), ratio(t[k], t[s])))
    a, b = [w for D in DS for w in pairs(D, range(21, D["n"] - 7, 7))], pairs(TH, range(14, TH["n"] - 7, 7))
    print("GAA category, two starters against two, log loss (site: past %.4f, this season %.4f)" % tuple(np.mean([w["site"] for w in x]) for x in (a, b)))
    for nm in list(a[0])[1:]:
        o = []
        for x in (a, b):
            d = np.array([w[nm] - w["site"] for w in x]); bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(2000)]
            o.append("%+.4f (%+.4f to %+.4f)" % (d.mean(), *np.percentile(bs, [5, 95])))
        print("  %-16s past %s | this season %s" % (nm, *o))
