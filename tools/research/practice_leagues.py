"""Practice leagues: when the season simulation says 80%, does it happen 80% of the time?

Our league has one season and one playoff race, far too little to check playoff odds on. So: 14 made-up teams drafted from
real players (12 F, 6 D, 2 G each, by projected value with some teams better at it than others), a schedule, and what those
players really did week by week in five past seasons and so far this season. Many such leagues; in each, the season is
simulated from a few points in it with a compact copy of the site's weekly model (rates as past_weeks.py or asof.py make
them, availability, the spreads and shared luck of assets/js/engine.js, our 15 categories, top 8 in), and the chances
are compared with what happened: who finishes ahead of whom, who makes the top 8, who wins each later week.

The question behind it is E.SEASON_NOISE: how far a team's level over the rest of the season can be from today's projection.
Too low = odds too sure. Leagues of one season share the same players, so the seasons are the sample: ranges resample them.

    python tools/research/practice_leagues.py [leagues a season, default 20] [seed] [swaps a week, default 3.5] [out.pkl] [seasons]
    python tools/research/practice_leagues.py --report out.pkl            the first takes about 10 minutes (past_weeks.py --fetch first)

Swaps: rosters change. About 3.5 swaps of two players a week move the teams' expected points as much as the real moves of our
league did in weeks 1 to 12 (season_sure.py, 1.: 0.41 points a week two weeks ahead, 0.61 five weeks ahead, 0.64 eight weeks ahead;
practice 0.38, 0.59, 0.71). It was set on that, not on the odds. Without any (0) the teams of week 1 are the teams of week 24.
Simpler than the site: a starter with no games in a week is replaced by a free agent, and there are no opponent factors.
"""
import json
import os
import pickle
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import past_weeks as P  # noqa: E402

ENG = open(os.path.join(P.ROOT, "assets", "js", "engine.js"), encoding="utf-8").read()
LOAD = np.array(json.loads(re.search(r"E\.CAT_LOAD = (\[[^\]]*\])", ENG).group(1)))[:11]
NOISE = [0, 0.035, 0.05, 0.06, 0.07, 0.085, 0.1, 0.12]
# worth of one more of each category (wins, roughly E.W8), spread of a category's weekly total per unit of it (E.DISP), Cor's per game
WORTH = np.array([.093, .144, .092, .029, .024, .087, .027, .035, .079, .004])
DISP = np.array([1, 1, 1, 3.6, 1.2, 1, 1.75, 1.5, .9]); COR = 78.0
LOW, SV, COR_I, NT, WEEKS = 12, 13, 10, 14, 24
DEADLINE = 18                   # the trade deadline falls in week 18
A_, B_ = np.triu_indices(NT, 1)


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


def moves(D, T, rng, n):
    """the rosters of each week: before every week after the first, about n swaps of two players at the same position between
    two teams, whatever they are worth (a trade that helps one side now and the other later), until the trade deadline"""
    out = [T]
    for w in range(1, D["nw"]):
        T = [[list(p) for p in t] for t in T]
        for _ in range(rng.poisson(n) if w < DEADLINE else 0):
            a, b = rng.choice(NT, 2, replace=False); p = rng.choice(3, p=(.6, .3, .1)); i, j = rng.integers(0, len(T[a][p]), 2)
            T[a][p][i], T[b][p][j] = T[b][p][j], T[a][p][i]
        out.append(T)
    return out


def happened(D, RO, free, rng):
    X, GX, nw = D["X"], D["GX"], D["nw"]; Y, gg = np.full((NT, nw, 15), np.nan), np.zeros((NT, nw))
    fa = [[[i for i in f if Z[i, w, 0] > 0] for w in range(nw)] for f, Z in zip(free, (X, X, GX))]
    for t in range(NT):
        for w in range(nw):
            s, g, T = np.zeros(11), np.zeros(6), RO[w]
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


def simulate(D, mu, va, share, k, Y, gg, sched, rng, N=400):
    nw = D["nw"]; PT = np.zeros((NT, nw))         # the category points each team got each week
    for w in range(nw):
        for a, b in sched[w]:
            PT[a, w] = p = won(Y[a, w], Y[b, w], gg[a, w], gg[b, w]); PT[b, w] = 15 - p
    base, end = PT[:, :k].sum(1), PT.sum(1)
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
        P = np.zeros((N, NT, nw))
        for w in range(k, nw):
            for a, b in sched[w]:
                P[:, a, w] = p = won(v[:, a, w], v[:, b, w], g[:, a, w], g[:, b, w]); P[:, b, w] = 15 - p
        rest = P.sum(2); tot = base + rest; top = (-(tot + rng.random(tot.shape) * 1e-3)).argsort(1).argsort(1) < 8
        d, dr = tot[:, A_] - tot[:, B_], rest[:, A_] - rest[:, B_]; f = lambda d: (d > 0).mean(0) + (d == 0).mean(0) / 2
        ga_ = [(w, a) for w in range(k, nw) for a, b in sched[w]]; wk = np.array([f(P[:, a, w] - 7.5) for w, a in ga_])
        out.append(dict(top=top.mean(0), mean=tot.mean(0), sd=tot.std(0), pair=f(d), rest=f(dr), week=wk))
    r, s2 = end - base, lambda d: (np.sign(d) + 1) / 2
    y = dict(top=(-(end + rng.random(NT) * 1e-3)).argsort().argsort() < 8, end=end, pair=s2(end[A_] - end[B_]), rest=s2(r[A_] - r[B_]), week=s2(np.array([PT[a, w] for w, a in ga_]) - 7.5))
    return out, y


def schedule(nw, rng):
    out = []
    while len(out) < nw:
        o = rng.permutation(NT)
        for d in range(NT - 1):
            r = [o[0], *np.roll(o[1:], d)]; out.append([(r[i], r[NT - 1 - i]) for i in range(NT // 2)])
    return out[:nw]


def learned(D, RO, sched, ks=None):
    """how far a team's expected category points in a week move between a lock and that week's own lock, by weeks ahead:
    [(ahead, all, only because of the rosters)], to compare with our league (season_sure.py, 1.)"""
    def pts(k, T, w):            # expected category points in week w, everything known at lock k
        mu, va, sh = expected(D, T, k); g = np.maximum(D["ngw"][w] * sh.sum(1), 0.3); out = np.zeros(NT); m, V = mu[:, w].copy(), va[:, w].copy()
        m[:, 3] = 2 * m[:, 1] + m[:, 2]; V[:, 3] = 4 * V[:, 1] + V[:, 2]; m[:, 11] *= g; m[:, 14] *= g; V[:, 11] = g * .25; V[:, 14] = g * .05; V[:, LOW] = 3.9 / g; V[:, SV] = .0043 / g
        z = (m[:, None] - m[None]) / np.sqrt(V[:, None] + V[None] + 1e-9); z[..., LOW] *= -1; p = 1 / (1 + np.exp(-1.7 * z)); p = p.sum(-1)
        for a, b in sched[w]:
            out[a], out[b] = p[a, b], p[b, a]
        return out
    q = []
    for k in ks or range(0, D["nw"], 2):
        for w in (range(k + 1, 12) if ks else range(k + 2, D["nw"], 3)):
            new = pts(w, RO[w], w); q.append((w - k, ((new - pts(k, RO[k], w)) ** 2).mean(), ((new - pts(w, RO[k], w)) ** 2).mean()))
    return q


def main():
    leagues = int(sys.argv[1]) if len(sys.argv) > 1 else 20; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1; swaps = float(sys.argv[3]) if len(sys.argv) > 3 else 3.5
    file = sys.argv[4] if len(sys.argv) > 4 else os.path.join(P.CACHE, "practice.pkl")
    seasons = [str(s) for s in P.WEEKLY] + ["this season"]; rows, mv = [], []; only = sys.argv[5].split(",") if len(sys.argv) > 5 else seasons
    for si, name in enumerate(seasons):
        if name not in only:
            continue
        D = past(int(name)) if name.isdigit() else this(); rng = np.random.default_rng(seed)
        locks = [k for k in ((0, 2, 4, 8, 12, 16, 20) if name.isdigit() else (1, 3, 6, 9)) if k < D["nw"]]
        for lg in range(leagues):
            T, free = draft(D, rng); RO = moves(D, T, rng, swaps); Y, gg = happened(D, RO, free, rng); sc = schedule(D["nw"], rng)
            if lg < 6:
                mv += learned(D, RO, sc)
            for k in locks:
                rows.append((si, lg, k, D["nw"] - k, simulate(D, *expected(D, RO[k], k), k, Y, gg, sc, rng)))
        with open(file, "wb") as f:      # (after every season)
            pickle.dump(dict(seasons=seasons[:si + 1], noise=NOISE, rows=rows, moved=mv), f)
        print(name, "done", flush=True)
    report(file)


def report(file):
    q = pickle.load(open(file, "rb")); NZ, rows = q["noise"], q["rows"]; i0 = NZ.index(0.035); rng = np.random.default_rng(0)
    si, K = np.array([r[0] for r in rows]), np.array([r[2] for r in rows]); S = sorted(set(si)); m = np.array(q["moved"])
    print(f"{len(rows)} seasons simulated from a lock, {', '.join(q['seasons'])}")
    print("a team's expected points move, points a week (all / rosters only): " + ", ".join(
        "%d-%d weeks ahead %.2f / %.2f" % (h, h + 2, *np.sqrt(m[(m[:, 0] >= h) & (m[:, 0] < h + 3)][:, 1:].mean(0))) for h in range(2, 24, 3)))
    # the size that explains the spread of the finishes: (error^2 - luck^2) / what 0.1 adds to the simulation's spread
    e = np.array([(((y["end"] - o[0]["mean"]) ** 2).mean(), (o[0]["sd"] ** 2).mean(), ((o[NZ.index(0.1)]["sd"] ** 2).mean() - (o[0]["sd"] ** 2).mean()) / 0.01) for *_, (o, y) in rows])
    est = lambda a: np.sign(a[0] - a[1]) * np.sqrt(abs(a[0] - a[1]) / a[2])
    print("size that explains the finishes, by weeks played: " + ", ".join("%d: %.3f" % (k, est(e[K == k].mean(0))) for k in sorted(set(K))))
    clip = lambda p: np.clip(p, 0.0025, 0.9975); fs = (("log loss", lambda p, y: -(y * np.log(clip(p)) + (1 - y) * np.log(1 - clip(p)))), ("Brier", lambda p, y: (p - y) ** 2))
    for nm, lab in (("pair", "who finishes ahead of whom"), ("rest", "who does better from here on"), ("week", "each later week's matchups"), ("top", "a top-8 place")):
        L = np.array([[[f(o[i][nm], y[nm]).mean() for _, f in fs] for i in range(len(NZ))] for *_, (o, y) in rows]); print(lab)
        for j, (fn, _) in enumerate(fs):
            M = np.array([L[si == s, :, j].mean(0) for s in S]); d = M - M[:, [i0]]; lo, hi = np.percentile([d[rng.integers(0, len(d), len(d))].mean(0) for _ in range(3000)], [5, 95], axis=0)
            print(f"  {fn:8s} against 0.035 (90%, seasons resampled): " + ", ".join("%s %+.4f (%+.4f to %+.4f)" % (NZ[i], d[:, i].mean(), lo[i], hi[i]) for i in range(len(NZ)) if i != i0))
        # held out: the size is chosen on the other seasons, one for all or one for each number of weeks played
        one, each, ch = [], [], []
        for s in S:
            tr, te = si != s, si == s; b = L[tr][:, :, 0].mean(0).argmin(); ch.append(NZ[b]); one.append((L[te][:, b] - L[te][:, i0]).mean(0)); z = []
            for k in sorted(set(K[te])):
                kk = min(set(K[tr]), key=lambda x: abs(x - k)); bk = L[tr & (K == kk)][:, :, 0].mean(0).argmin(); z.append((L[te & (K == k)][:, bk] - L[te & (K == k)][:, i0]).mean(0))
            each.append(np.mean(z, 0))
        for lab2, v in ((f"one size {ch}", one), ("a size for each number of weeks played", each)):
            v = np.array(v); print(f"  held-out season, {lab2}: log loss {v[:, 0].mean():+.4f}, Brier {v[:, 1].mean():+.4f}, better in {(v[:, 0] < 0).sum()} of {len(S)}")


if __name__ == "__main__":
    report(sys.argv[2]) if sys.argv[1:2] == ["--report"] else main()
