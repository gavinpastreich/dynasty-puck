"""How big is the season simulation's lasting error in a team's strength (`noise` in E.simSeason), and which size gives the
best odds? Our own weeks: every lineup lock so far against every later finished week.

    python tools/research/asof_weeks.py asof.json
    DRAWS=<folder> node tools/research/calib_weeks.js cw.json --season --inj --asof asof.json
    python tools/research/season_sure.py <folder>
"""
import json
import os
import sys

import numpy as np

D = sys.argv[1]; J = json.load(open(os.path.join(D, "draws.json"))); T, S, ND, LAST = J["teams"], J["spreads"], J["nd"], J["last"]
NT = len(T); ix = {t: i for i, t in enumerate(T)}; LOCKS = J["locks"]; rng = np.random.default_rng(1)
got = np.full((LAST + 1, NT), np.nan); opp = np.zeros((LAST + 1, NT), int)
for w, g in J["got"].items():
    for t, (o, p) in g.items():
        got[int(w), ix[t]], opp[int(w), ix[t]] = p, ix[o]
X = np.full((LAST + 1, LAST + 1, LAST + 1, NT), np.nan)      # [rosters of lock][everything else as of lock][week][team]
for j, k, w, i, e in J["rev"]:
    X[j, k, w, i] = e
sims = {k: np.fromfile(os.path.join(D, f"lock{k}.bin"), np.uint8).reshape(len(S), ND, LAST - k + 1, NT) / 2 for k in LOCKS}
pct = lambda a, q=(5, 95): np.percentile(a, q)

# ---- 1. what is learned between a lock and the week itself: the later lock's expectation against the earlier one's
print("1. how far a week's expected category points move between a lock and the week's own lock, by weeks ahead (root mean square, points a week)")
print("   ahead  all   rosters  the rest   (teams x weeks)")
for h in range(1, LAST):
    q = [(k, k + h) for k in LOCKS if k + h in LOCKS]
    a = np.array([X[w, w, w] - X[k, k, w] for k, w in q]); r = np.array([X[w, w, w] - X[k, w, w] for k, w in q]); b = a - r
    print(f"   {h:3d}  {np.sqrt((a ** 2).mean()):5.2f}  {np.sqrt((r ** 2).mean()):5.2f}  {np.sqrt((b ** 2).mean()):5.2f}   ({a.size})")


def lasting(M):
    """M[week][team]: variance of the team's level over the weeks, without what a single week adds"""
    n = len(M); m = M.mean(0); within = ((M - m) ** 2).sum(0) / (n - 1)
    return (m ** 2).mean() - within.mean() / n, within.mean()


print("   the part that lasts (a team's average move over all later weeks), by lock: all / rosters only")
for k in LOCKS[:-3]:
    W = [w for w in LOCKS if w > k]
    a, r = (lasting(np.array([X[w, w, w] - X[j, k2, w] for w in W])) for j, k2 in ((k, k),)), lasting(np.array([X[w, w, w] - X[k, w, w] for w in W]))
    a = next(a); print(f"   lock {k:2d}, {len(W)} later weeks: {np.sqrt(max(0, a[0])):.2f} / {np.sqrt(max(0, r[0])):.2f}")

# ---- 2. likelihood of what happened, all teams and weeks together: luck of a week + a lasting push per team
print("2. likelihood of the results (every matchup of the later weeks at once; luck as the simulation draws it, times a free factor)")


def mats(k, ahead=None):
    ws = range(k, LAST + 1); a = [(w, i, opp[w, i]) for w in ws for i in range(NT) if i < opp[w, i]]
    y = np.array([got[w, i] - sims[k][0][:, w - k, i].mean() for w, i, _ in a]); luck = np.array([sims[k][0][:, w - k, i].var() for w, i, _ in a])
    B = np.zeros((len(a), NT))
    for r, (w, i, o) in enumerate(a):
        B[r, i], B[r, o] = 1, -1
    return y, luck, B, np.array([w - k for w, _, _ in a]), a


# points a week per unit of a team's own eps (against a fixed opponent), from the draws: var with noise - var without = 2 c^2 s^2
C = {}
for k in LOCKS:
    v = (sims[k][S.index(0.1)].var(0) - sims[k][0].var(0)).mean(); C[k] = np.sqrt(v / 2) / 0.1
c = np.mean(list(C.values())); print(f"   1% of a team's strength = {c / 100:.3f} category points a week")


def ll(k, s, lam=1.0, shape=None, sel=None):
    y, luck, B, h, a = MA[k]
    G = B if shape is None else B * shape(h)[:, None]
    V = np.diag(luck * lam) + (s * c) ** 2 * G @ G.T
    if sel is not None:
        y, V = y[sel], V[np.ix_(sel, sel)]
    return -0.5 * (np.linalg.slogdet(V)[1] + y @ np.linalg.solve(V, y))


MA = {k: mats(k) for k in LOCKS}
LAM, G2 = np.arange(0.7, 2.01, 0.1), np.arange(0, 0.2001, 0.005)
print("   size of a week's luck against the simulation's, and of the lasting part; 90% with the luck unknown (locks overlap: lock 1 has every week)")
for k in LOCKS[:9]:
    y, luck = MA[k][:2]; M = np.array([[ll(k, s, l) for s in G2] for l in LAM]); i, j = np.unravel_index(M.argmax(), M.shape); p = np.exp(M - M.max()).sum(0); cdf = p.cumsum() / p.sum(); m = M.max(0)
    print(f"   from lock {k:2d}: {len(y):2d} matchups, luck^2 x{LAM[i]:.1f}, noise {G2[j]:.3f} ({G2[(cdf > .05).argmax()]:.3f}-{G2[(cdf > .95).argmax()]:.3f}); log likelihood against 0.035: "
          + ", ".join(f"{s} {np.interp(s, G2, m) - np.interp(.035, G2, m):+.2f}" for s in (0, .05, .06, .07, .1)))
a = MA[1][4]
print("   without one team, from lock 1: " + ", ".join(f"{G2[np.array([[ll(1, s, l, sel=np.array([j for j, x in enumerate(a) if t not in x[1:]])) for s in G2] for l in LAM[::2]]).max(0).argmax()]:.3f}" for t in range(NT)))

# ---- 3. the odds themselves
print("3. the odds, scored (all locks; differences from 0.035, below 0 = better; 90% ranges, teams resampled)")
tot = lambda M: M.sum(-2)
eps_ = 1 / (2 * ND)
clip = lambda p: np.clip(p, 0.0025, 0.9975)
logl = lambda p, y: -(y * np.log(clip(p)) + (1 - y) * np.log(1 - clip(p))); brier = lambda p, y: (p - y) ** 2
A, Bt = np.triu_indices(NT, 1)
base = {k: np.nan_to_num(got[1:k]).sum(0) if k > 1 else np.zeros(NT) for k in LOCKS}


def p_pairs(M, b):          # chance that team a ends with more category points than team b, a level pair counts half
    q = M.sum(1) + b; d = q[:, A] - q[:, Bt]; return (d > 0).mean(0) + (d == 0).mean(0) / 2


def p_wins(M, k):
    out = []
    for w in range(k, LAST + 1):
        for i in range(NT):
            if i < opp[w, i]:
                v = M[:, w - k, i]; out.append(((v > 7.5).mean() + (v == 7.5).mean() / 2, (got[w, i] > 7.5) + (got[w, i] == 7.5) / 2, w, i, opp[w, i]))
    return np.array(out)


def p_top(M, b):
    q = M.sum(1) + b + np.random.default_rng(3).random((len(M), NT)) * 1e-3; return ((-q).argsort(1).argsort(1) < J["spots"]).mean(0)


end = got[1:].sum(0); inn = (-(end)).argsort().argsort() < J["spots"]
sec = {"who finishes ahead (91 pairs a lock)": [], "who does better over the later weeks only": [], "weekly wins of later weeks": [], "a top-8 place": []}
for k in LOCKS:
    for si, s in enumerate(S):
        M = sims[k][si]
        if k < LAST - 1:
            y = np.sign(end[A] - end[Bt]) / 2 + .5; sec["who finishes ahead (91 pairs a lock)"] += [(k, si, i, j, p, q) for i, j, p, q in zip(A, Bt, p_pairs(M, base[k]), y)]
            r = end - base[k]; y = np.sign(r[A] - r[Bt]) / 2 + .5; sec["who does better over the later weeks only"] += [(k, si, i, j, p, q) for i, j, p, q in zip(A, Bt, p_pairs(M, 0 * base[k]), y)]
            sec["a top-8 place"] += [(k, si, i, i, p, q) for i, p, q in zip(range(NT), p_top(M, base[k]), inn)]
        sec["weekly wins of later weeks"] += [(k, si, i, o, p, q) for p, q, w, i, o in p_wins(M, k)]
for name, R in sec.items():
    R = np.array(R, float); i0 = S.index(0.035); print("   " + name)
    get = lambda si, f: (lambda q: f(q[:, 4], q[:, 5]))(R[R[:, 1] == si])
    I = R[R[:, 1] == i0][:, 2:4].astype(int); wt = []
    for _ in range(2000):
        n = np.bincount(rng.integers(0, NT, NT), minlength=NT); wt.append(n[I[:, 0]] * (n[I[:, 1]] if (I[:, 0] != I[:, 1]).any() else 1))
    wt = np.array(wt, float); wt /= wt.sum(1, keepdims=True)
    for si, s in enumerate(S):
        o = []
        for f in (logl, brier):
            v, d = get(si, f), get(si, f) - get(i0, f); bs = wt @ d; o.append(f"{v.mean():.4f} {d.mean():+.4f} ({pct(bs)[0]:+.4f} to {pct(bs)[1]:+.4f})")
        print(f"     noise {s:<5}  log loss {o[0]}   Brier {o[1]}")
    for k0, k1 in ((1, 4), (5, 8), (9, 12)):
        q = [[f(R[(R[:, 1] == si) & (R[:, 0] >= k0) & (R[:, 0] <= k1)][:, 4], R[(R[:, 1] == si) & (R[:, 0] >= k0) & (R[:, 0] <= k1)][:, 5]).mean() for si in range(len(S))] for f in (logl,)]
        print(f"       locks {k0}-{k1}: log loss " + ", ".join(f"{s} {v:.4f}" for s, v in zip(S, q[0])))
