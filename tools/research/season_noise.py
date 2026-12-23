"""How wrong is the season simulation's picture of a team, from one lineup lock to the weeks after it?

    python tools/research/asof_weeks.py asof.json
    NSD=2 node tools/research/calib_weeks.js cw.json --season --inj --asof asof.json
    python tools/research/season_noise.py cw.json

For every lock so far the file has each team's expected category points in every later finished week (that night's
rosters, today's model, best lineups) and what it got. A week's luck averages out over many weeks; a wrong idea of how
strong a team is does not, and neither do the trades, pickups and injuries still to come. So the variance of the summed
error over h weeks is fitted as a x h + b x h^2: a = one week's luck, sqrt(b) = the lasting error in a team's level, in
category points a week. E.simSeason draws the lasting part with `noise` (each season a team's totals are scaled by
1 + noise x normal); the last lines turn b into that setting. Ranges: 90%, teams resampled.
"""
import json
import sys

import numpy as np

F = [r for r in json.load(open(sys.argv[1]))["ahead"]]
T = sorted({r[2] for r in F}); ti = {t: i for i, t in enumerate(T)}
last = max(r[1] for r in F)
E = np.full((last + 1, last + 1, len(T)), np.nan)          # error[lock][week][team]
for k, w, t, ex, ac in F:
    E[k, w, ti[t]] = ac - ex
print(f"{len(T)} teams, locks 1-{last}")
rows = []                                                   # (h, team, lock, summed error over the h weeks from lock k)
for k in range(1, last + 1):
    for h in range(1, last - k + 2):
        s = E[k, k:k + h].sum(0)
        if not np.isnan(s).any():
            rows += [(h, i, k, s[i]) for i in range(len(T))]
R = np.array(rows)
print("weeks ahead  root mean square error of a team's category points (locks)")
for h in range(1, last + 1):
    x = R[R[:, 0] == h]
    print(f"  {h:2d}  {np.sqrt((x[:, 3] ** 2).mean()):5.1f}  ({len(set(x[:, 2]))})")


def fit(teams):
    """least squares of the mean squared summed error on h and h^2, each horizon weighted by its number of separate
    windows (about last / h) over its size"""
    a = np.zeros((2, 2)); b = np.zeros(2)
    for h in range(1, last + 1):
        x = np.concatenate([R[(R[:, 0] == h) & (R[:, 1] == i)][:, 3] for i in teams]) ** 2
        w = (last / h) / h ** 2
        X = np.array([h, h * h], float)
        a += w * np.outer(X, X); b += w * X * x.mean()
    return np.linalg.solve(a, b)


a, b = fit(range(len(T)))
rng = np.random.default_rng(4)
bs = np.array([fit(rng.integers(0, len(T), len(T))) for _ in range(500)])
lo, hi = np.percentile(bs[:, 1], [5, 95])
sq = lambda v: np.sqrt(max(0, v))
print(f"one week's luck: {sq(a):.2f} points; lasting error in a team's level: {sq(b):.2f} points a week (90% {sq(lo):.2f}-{sq(hi):.2f})")
# noise -> lasting points a week, from simulated full seasons with and without it (14 teams, 24 weeks): about 0.0119 points
# per 0.001 of noise (0.035: 0.43, 0.07: 0.82, 0.10: 1.12)
NOISE = {0.0: 0.0, 0.035: 0.43, 0.05: 0.60, 0.06: 0.71, 0.07: 0.82, 0.085: 0.97, 0.1: 1.12}
print("as the simulation's noise setting: " + ", ".join(f"{lab} {np.interp(sq(v), list(NOISE.values()), list(NOISE)):.3f}" for lab, v in (("best", b), ("90% low", lo), ("high", hi))))


def nll(x, h, v1, b2):
    v = v1 * h + b2 * h * h
    return 0.5 * (np.log(v) + x * x / v)


def score(sel, v1, b2):
    q = R[sel]
    return np.array([nll(q[q[:, 1] == i][:, 3], q[q[:, 1] == i][:, 0], v1, b2).mean() for i in sorted(set(q[:, 1]))])


# held out: does a bigger setting describe what teams did better, on teams or weeks not used to choose it?
long = R[:, 0] >= 3
print("held out, minus log likelihood of the error over 3+ weeks (lower is better), 0.035 / fitted elsewhere:")
d0, d1, ch = [], [], []
for _ in range(200):
    p = rng.permutation(len(T)); tr, te = p[:len(T) // 2], p[len(T) // 2:]
    a1, b1 = fit(tr); b1 = max(b1, 1e-6); s_ = long & np.isin(R[:, 1], te)
    d0.append(score(s_, a, 0.43 ** 2).mean()); d1.append(score(s_, a, b1).mean()); ch.append(sq(b1))
print(f"  half the teams for the other half (200 splits): {np.mean(d0):.3f} / {np.mean(d1):.3f}, better in {np.mean(np.array(d1) < np.array(d0)):.0%}; fitted {np.percentile(ch, 5):.2f}-{np.percentile(ch, 95):.2f}")
end = R[:, 2] + R[:, 0] - 1
keep, R_all, last_all = R, R, last
for m in (6, 7, 8, 9):
    R, last = R_all[end[: len(R_all)] <= m], m
    a1, b1 = fit(range(len(T)))
    R, last = R_all, last_all
    sel = long & (R[:, 2] > m - 2) & (end > m)
    if not sel.any():
        continue
    x0, x1 = score(sel, a1, 0.43 ** 2), score(sel, a1, max(b1, 1e-6))
    d = x1 - x0
    print(f"  weeks 1-{m} for later weeks: chosen {sq(b1):.2f} points a week; {x0.mean():.3f} / {x1.mean():.3f}; every setting on them: "
          + ", ".join(f"{k} {score(sel, a1, v * v).mean():.3f}" for k, v in NOISE.items()))
print("  all locks, every setting: " + ", ".join(f"{k} {score(long, a, v * v).mean():.3f}" for k, v in NOISE.items()))
z = {k: score(long, a, v * v) for k, v in NOISE.items()}
for k in (0.06, 0.07):
    d = z[k] - z[0.035]; bb = [rng.choice(d, len(d)).mean() for _ in range(4000)]
    print(f"  {k} against 0.035 by team: {d.mean():+.3f} ({np.percentile(bb, 5):+.3f} to {np.percentile(bb, 95):+.3f}), better for {(d < 0).sum()} of {len(d)} teams")
