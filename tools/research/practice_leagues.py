"""Practice leagues: when the season simulation says 80%, does it happen 80% of the time?

Our league has one season and one playoff race, far too little to check playoff odds on. So: 14 made-up teams drafted from
real players (12 F, 6 D, 2 G each, by projected value with some teams better at it than others), a schedule, and what those
players really did week by week in 2024-25, in 2025-26 and so far this season. Many such leagues; in each, the season is
simulated from a few points in it with a compact copy of the site's weekly model (rates as past_weeks.py or asof.py make
them, availability, the spreads and shared luck of assets/js/engine.js, our 15 categories, top 8 in), and the playoff chances
are compared with who finished there.

The question behind it is E.simSeason's "projection uncertainty" (noise, 0.035): how far a team's true level can be from its
projection for the rest of the season. Too low = odds too sure. Leagues of one season share the same players, so the ranges
(leagues resampled) say less than their number suggests: read the seasons side by side too.

    python tools/research/practice_leagues.py [leagues a season, default 40] [seed]     about a minute (past_weeks.py --fetch first)

Simpler than the site: a starter with no games in a week is replaced by a free agent, nobody trades, no opponent factors.
"""
import json
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import past_weeks as P  # noqa: E402

ENG = open(os.path.join(P.ROOT, "assets", "js", "engine.js"), encoding="utf-8").read()
LOAD = np.array(json.loads(re.search(r"E\.CAT_LOAD = (\[[^\]]*\])", ENG).group(1)))[:11]
NOISE = [0, 0.035, 0.05, 0.07, 0.1]
# worth of one more of each category (wins, roughly E.W8), spread of a category's weekly total per unit of it (E.DISP), Cor's per game
WORTH = np.array([.093, .144, .092, .029, .024, .087, .027, .035, .079, .004])
DISP = np.array([1, 1, 1, 3.6, 1.2, 1, 1.75, 1.5, .9]); COR = 78.0
LOW, SV, COR_I, NT, WEEKS = 12, 13, 10, 14, 24


def past(s):
    D = P.season(s); gid = sorted({p for g in D["goalies"] for p in g}); ix = {p: i for i, p in enumerate(gid)}
    GX = np.zeros((len(gid), D["nw"], 6))
    for w, g in enumerate(D["goalies"]):
        for p, h in g.items():
            GX[ix[p], w] = [h["gp"], h["w"], h["ga"], h["sa"], h["sho"], h["toi"]]
    L, a = P.goalie_lags(s, gid)
    D["gpre"] = np.stack([(L[:, 1] + 30 * a[1]) / (L[:, 0] + 30), (L[:, 2] + 40 * a[2]) * 60 / (L[:, 5] + 40 * a[5]),
                          1 - (L[:, 2] + 40 * a[2]) / (L[:, 3] + 40 * a[3]), (L[:, 4] + 40 * a[4]) / (L[:, 0] + 40)], 1)
    D["GX"], D["gav"] = GX, np.clip(L[:, 0] / (82 * 2.4), 0, 0.8)
    keep = [w for w in range(D["nw"]) if D["ngw"][w] > 1.5][:WEEKS]     # without the breaks and the last weeks
    for k in ("X", "TN", "GX"):
        D[k] = D[k][:, keep]
    D["ngw"], D["nw"] = D["ngw"][keep], len(keep)
    return D


def this():
    import asof as A
    import asof_weeks as AW
    D = A.Data(); V = AW.Avail(D); last = (D.last - D.day0).days + 1
    wk = [(a, b) for a, b in ((D.day(w["start"]), D.day(w["end"]) + 1) for w in A.weeks()) if b <= last]
    X, GX = np.stack([D.sk[:, a:b].sum(1) for a, b in wk], 1), np.stack([D.gk[:, a:b, :6].sum(1) for a, b in wk], 1)
    TN = []
    for i, p in enumerate(D.S):
        d = np.where(D.sk[i, :, 0] > 0)[0]; t = D.team[("s", i, d[-1])] if len(d) else p.get("nt") or p.get("t")
        TN.append([sum(1 for x in V.tg.get(t, ()) if a <= x < b) for a, b in wk])
    TN = np.array(TN, float); av, ga = [], []
    for a, _ in wk:
        v = V.at(a, False); av.append(np.array([(lambda q: (q[2] * q[3] + q[4]) / (q[2] + q[5]) if q else 0)(v.get(p["nhl"])) for p in D.S]))
        v = V.at(a, True); ga.append(np.array([(lambda q: (q[2] * q[3] + q[0]) / (q[2] + q[1]) if q else 0)(v.get(p["nhl"])) for p in D.G]))
    return dict(X=X, isD=D.isD, TN=TN, GX=GX, ngw=TN[TN[:, 0] > 0].mean(0), nw=len(wk), av=av, ga=ga,
                R=[D.skater_rates(a) if a else np.nan_to_num(D.pre) for a, _ in wk], G=[D.goalie_rates(a) if a else D.preg for a, _ in wk])


def project(D, k):
    """skater rates and availability, goalie [W, GAA, SV%, SHO] and share of starts, knowing the first k weeks"""
    if "R" in D:
        return D["R"][k], D["av"][k], D["G"][k], D["ga"][k]
    X, GX = D["X"], D["GX"]; r = P.rates(D, k) if k else D["pre"]
    num, den = 2 * D["preav"], 2.0            # his share of games: the latest weeks count most, weeks out hurt don't
    for i in range(k):
        lam = 0.5 ** (k - 1 - i); g = X[:, i, 0]; up = ~((g == 0) & (D["preav"] > 0.5)); n = D["TN"][:, i]
        num, den = num + lam * np.minimum(g, n) * up, den + lam * n * up
    h = GX[:, :k].sum(1); g = h[:, 0]; p = D["gpre"].copy()
    if k:
        q = g > 0; p[:, 1] *= h[q, 2].sum() / (p[q, 1] * h[q, 5] / 60).sum(); p[:, 2] = 1 - (1 - p[:, 2]) * h[q, 2].sum() / ((1 - p[q, 2]) * h[q, 3]).sum()
    with np.errstate(all="ignore"):
        gaa, sv = np.where(h[:, 5] > 0, h[:, 2] * 60 / h[:, 5], p[:, 1]), np.where(h[:, 3] > 0, 1 - h[:, 2] / h[:, 3], p[:, 2])
    gr = (20 * p + np.stack([h[:, 1], g * gaa, g * sv, h[:, 4]], 1)) / (20 + g[:, None])
    for j, s in ((2, 0.6), (3, 0.5)):
        if k:
            mu = (gr[:, j] * g).sum() / g.sum(); gr[:, j] = mu + s * (gr[:, j] - mu)
    gn, gd = 5 * D["gav"], 5.0
    for i in range(k):
        lam = 0.9 ** (k - 1 - i); gn, gd = gn + lam * GX[:, i, 0], gd + lam * D["ngw"][i]
    return r, np.clip(num / den, 0, 1), gr, np.clip(gn / gd, 0, 0.95)


def draft(D, rng):
    r, av, g, ga = project(D, 0); v = (r * WORTH).sum(1) * av; isD = D["isD"]
    gv = ga * (g[:, 0] * 0.82 + (2.95 - g[:, 1]) * 0.135 + (g[:, 2] - 0.892) * 3.75 + 0.8)
    T, free, miss = [[[], [], []] for _ in range(NT)], [], rng.uniform(0.2, 1.8, NT)      # how well each team drafts
    for pos, (val, num, pool, nfa) in enumerate(((v, 12, np.where(~isD)[0], 60), (v, 6, np.where(isD)[0], 30), (gv, 2, np.arange(len(g)), 14))):
        c = pool[np.argsort(-val[pool])]; sd = val[c[:NT * num]].std(); left = list(c[:int(NT * num * 1.6)]); order = list(rng.permutation(NT))
        for rd in range(num):
            for t in order[::1 - 2 * (rd % 2)]:
                T[t][pos].append(left.pop(int(np.argmax(val[left] + rng.standard_normal(len(left)) * sd * miss[t]))))
        own = {i for t in T for i in t[pos]}; free.append([i for i in c if i not in own][:nfa])
    return T, free


def happened(D, T, free, rng):
    X, GX, nw = D["X"], D["GX"], D["nw"]; Y, gg = np.full((NT, nw, 15), np.nan), np.zeros((NT, nw))
    fa = [[[i for i in f if Z[i, w, 0] > 0] for w in range(nw)] for f, Z in zip(free, (X, X, GX))]
    for t in range(NT):
        for w in range(nw):
            s, g = np.zeros(11), np.zeros(6)
            for pos in (0, 1):
                for i in T[t][pos]:
                    s += X[fa[pos][w][rng.integers(len(fa[pos][w]))] if X[i, w, 0] == 0 and fa[pos][w] else i, w, :11]
            for i in T[t][2]:
                g += GX[fa[2][w][rng.integers(len(fa[2][w]))] if GX[i, w, 0] == 0 and fa[2][w] and rng.random() < 0.5 else i, w]
            Y[t, w, :3], Y[t, w, 3], Y[t, w, 4:11], Y[t, w, 11], Y[t, w, 14], gg[t, w] = s[1:4], 2 * s[2] + s[3], s[4:11], g[1], g[4], g[0]
            if g[5] > 0:
                Y[t, w, LOW], Y[t, w, SV] = g[2] * 60 / g[5], 1 - g[2] / max(1, g[3])
    return Y, gg


def expected(D, T, k):
    r, av, g, ga = project(D, k); nw = D["nw"]; mu, va, share = np.zeros((NT, nw, 15)), np.zeros((NT, nw, 15)), np.zeros((NT, 2))
    I = [*range(3), *range(4, 11)]
    for t in range(NT):
        i = np.array(T[t][0] + T[t][1]); x, a = r[i], av[i]; spread = np.concatenate([DISP * x[:, :9], np.full((len(i), 1), COR)], 1)
        for w in range(k, nw):
            n = D["TN"][i, w]; mu[t, w, I] = (n * a) @ x; va[t, w, I] = (n * a) @ spread + (n * a * (1 - a)) @ (x * x)
        j = T[t][2]; share[t] = ga[j]; q = ga[j] / max(0.01, ga[j].sum()); mu[t, :, 11:15] = q @ g[j]
    return mu, va, share


def won(a, b, ga, gb):
    """category points of a: more is better but for GAA; under two goalie games loses GAA and SV%"""
    s = np.sign(np.nan_to_num(a, nan=-99) - np.nan_to_num(b, nan=-99)); s[..., LOW] *= -1; x, y = ga < 2, gb < 2
    for c in (LOW, SV):
        s[..., c] = np.where(x & y, 0, np.where(x, -1, np.where(y, 1, s[..., c])))
    return (s > 0).sum(-1) + (s == 0).sum(-1) / 2


def simulate(D, mu, va, share, k, Y, gg, sched, rng, N=200):
    nw = D["nw"]; base, end = np.zeros(NT), np.zeros(NT)
    for w in range(nw):
        for a, b in sched[w]:
            p = won(Y[a, w], Y[b, w], gg[a, w], gg[b, w]); end[a] += p; end[b] += 15 - p
        if w == k - 1:
            base = end.copy()
    lvl = rng.standard_normal((N, NT))[:, :, None]; e = rng.standard_normal((N, NT, nw, 15))
    z = LOAD * rng.standard_normal((N, NT, nw, 1)) + np.sqrt(1 - LOAD ** 2) * e[..., :11]; n = np.round(D["ngw"]).astype(int)
    g = sum(rng.binomial(n[None, None], np.clip(share[None, :, None, q], 0, 1), (N, NT, nw)) for q in (0, 1)); g1 = np.maximum(g, 1)
    out = []
    for nz in NOISE:
        v = np.zeros((N, NT, nw, 15)); s = nz * lvl
        v[..., :11] = np.round(mu[None, :, :, :11] * (1 + s[..., None]) + np.sqrt(va[None, :, :, :11]) * z)
        v[..., COR_I] = np.round(mu[None, :, :, COR_I] + 40 * s + np.sqrt(va[None, :, :, COR_I]) * z[..., COR_I]); v[..., 3] = 2 * np.maximum(0, v[..., 1]) + np.maximum(0, v[..., 2])
        for c, var in ((11, 0.25), (14, 0.05)):
            v[..., c] = np.maximum(0, np.round(mu[None, :, :, c] * g + np.sqrt(g * var) * e[..., c]))
        v[..., LOW] = np.maximum(0, mu[None, :, :, LOW] * (1 - s / 2) + np.sqrt(3.9 / g1) * e[..., LOW])
        v[..., SV] = np.minimum(1, mu[None, :, :, SV] + 0.004 * s + np.sqrt(0.0043 / g1) * e[..., SV])
        tot = np.repeat(base[None], N, 0)
        for w in range(k, nw):
            for a, b in sched[w]:
                p = won(v[:, a, w], v[:, b, w], g[:, a, w], g[:, b, w]); tot[:, a] += p; tot[:, b] += 15 - p
        top = (-(tot + rng.random(tot.shape) * 1e-3)).argsort(1).argsort(1) < 8; out.append((top.mean(0), tot.mean(0), tot.std(0)))
    return out, (-(end + rng.random(NT) * 1e-3)).argsort().argsort() < 8, end


def schedule(nw, rng):
    out = []
    while len(out) < nw:
        o = rng.permutation(NT)
        for d in range(NT - 1):
            r = [o[0], *np.roll(o[1:], d)]; out.append([(r[i], r[NT - 1 - i]) for i in range(NT // 2)])
    return out[:nw]


def main():
    leagues = int(sys.argv[1]) if len(sys.argv) > 1 else 40; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1; rows = []
    seasons = [str(s) for s in P.WEEKLY] + ["this season"]
    for si, name in enumerate(seasons):
        D = past(int(name)) if name.isdigit() else this(); rng = np.random.default_rng(seed)
        locks = [k for k in ((4, 8, 12, 18) if name.isdigit() else (3, 6, 9)) if k < D["nw"]]
        for lg in range(leagues):
            T, free = draft(D, rng); Y, gg = happened(D, T, free, rng); sc = schedule(D["nw"], rng)
            for k in locks:
                o, inn, end = simulate(D, *expected(D, T, k), k, Y, gg, sc, rng)
                rows += [[si, si * 1000 + lg, k, inn[t], end[t], *(x[j][t] for x in o for j in range(3))] for t in range(NT)]
    A = np.array(rows, float); y = A[:, 3]; rng = np.random.default_rng(0); B = [0, .05, .2, .4, .6, .8, .95, 1.01]
    clip = lambda i: np.clip(A[:, 5 + 3 * i], 0.0025, 0.9975); loss = lambda p: -(y * np.log(p) + (1 - y) * np.log(1 - p)); L0 = loss(clip(1))
    print(f"{leagues} leagues a season ({', '.join(seasons)}), {len(A)} playoff chances; differences from 0.035, below 0 = better (90% range)")
    for i, nz in enumerate(NOISE):
        p, d = clip(i), loss(clip(i)) - L0; m = np.array([d[A[:, 1] == g].mean() for g in np.unique(A[:, 1])])
        bs = [m[rng.integers(0, len(m), len(m))].mean() for _ in range(2000)]; r = (A[:, 4] - A[:, 6 + 3 * i]) / A[:, 7 + 3 * i]
        print("noise %.3f  log loss %.4f  %+.4f (%+.4f to %+.4f), by season %s" % (nz, loss(p).mean(), d.mean(), *np.percentile(bs, [5, 95]), " ".join("%+.4f" % d[A[:, 0] == s].mean() for s in range(len(seasons)))))
        print("    said / happened: " + ", ".join("%.0f / %.0f%% (%d)" % (100 * p[q].mean(), 100 * y[q].mean(), q.sum()) for lo, hi in zip(B, B[1:]) for q in [(p >= lo) & (p < hi)] if q.any()))
        print("    finish inside the simulation's middle 80%%: %.0f%%" % (100 * (abs(r) < 1.2816).mean()))


if __name__ == "__main__":
    main()
