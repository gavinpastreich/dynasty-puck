"""All shot attempts, not only the shots on goal, as evidence for a skater's shots (ROS_SOG_ATT in tools/build_data.py).

The projection's evidence for shots is m x his shots so far + (1 - m) x all his attempts so far (blocked and wide ones
too) x his normal share on net: his own share, pulled toward his position's with K attempts. m = 1 is shots alone, the
rule until December 24, 2026. Loss per player = (rate x games - shots)^2 / games, over the games after the cutoff,
as a share of the loss with shots alone; ranges are 90%, players resampled. Two tests:
  this season    the site's own projection rebuilt at four dates (asof.py, stored files only), scored on every game since
  whole seasons  2022-23 to 2025-26 (the NHL has no attempts before that), games to December 21 against the rest of the
                 season, a plain projection from the seasons before standing in for the preseason one (ros_past.py);
                 "refitted" is chosen on the other three seasons and scored on the fourth

    python tools/research/shot_attempts.py [--past]      (--past: the whole seasons; date-range reports, cached in tools/cache)

The check on weekly matchups is pairs_check.py: asof_weeks.py --cfg '{"att":null}' against asof_weeks.py.
"""
import copy
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import asof as A  # noqa: E402
B = A.B

NOW = tuple(B.ROS_SOG_ATT or (0.5, 200))
TRY = [NOW, (0.3, 200), (0.7, 200), (0, 200)]
RNG = np.random.default_rng(1)


def ratio(a, b):
    k = [RNG.integers(0, len(a), len(a)) for _ in range(1000)]
    lo, hi = np.percentile([a[i].sum() / b[i].sum() for i in k], [5, 95])
    return f"{a.sum() / b.sum():.3f} ({lo:.3f}-{hi:.3f})"


def this_season():
    D = A.Data(); j = A.CATS.index("SOG"); end = D.sk.shape[1]
    if not D.attOk.all():
        print(f"{int((~D.attOk).sum())} days on file have no attempts yet (game_log.py adds them, a few a night): not tested"); return
    for cut in range(28, end - 20, 14):
        ev, aft = D.tot(0, cut), D.tot(cut, end)
        q = (ev[:, 0] >= 5) & (aft[:, 0] >= 8); g = aft[q, 0]

        def err(att, k=None):
            c = copy.deepcopy(A.CFG); c["att"] = att
            if k:
                c["k"]["SOG"] = k
            return (aft[q, 5] - D.skater_rates(cut, c)[q, j] * g) ** 2 / g
        b = err(None)
        print(f"  games to day {cut} ({(D.day0 + A.dt.timedelta(days=cut - 1)).isoformat()}), {int(q.sum())} skaters: "
              + ", ".join(f"m {m} K {K}: {ratio(err((m, K)), b)}" for m, K in TRY) + f", m 0 and k 8: {ratio(err((0, 200), 8), b)}")


def whole_seasons():
    import ros_past as P
    hist, _, _ = B.nhl_history()
    S = [s for s in sorted({s for by in hist.values() for s in by}) if 20222023 <= s < B.SEASON_ID]
    DS = [P.build(s, "12-21", hist) for s in S]

    def err(d, m, K, k):
        gp, sog, att = np.maximum(d["gp"], 1e-9), d["e"][:, 4], d["att"]
        e = sog.copy()
        if m < 1:
            for pos in (True, False):
                q = (d["isD"] == pos) & (att >= sog) & (sog > 0); w = (d["isD"] == pos) & (att >= sog)
                e[w] = m * sog[w] + (1 - m) * att[w] * (sog[w] + K * sog[q].sum() / att[q].sum()) / (att[w] + K)
        x = dict(d, e=d["e"].copy(), gp=d["gp"], pre=d["pre"].copy()); x["e"][:, 4] = e
        kf = np.clip(B.ROS_K_NEW[0] + (1 - B.ROS_K_NEW[0]) * d["gp3"] / B.ROS_K_NEW[1], 0, 1)
        r = P.rates(x, 4, k * kf, B.ROS_ICE["SOG"], True); g = d["y"][:, 0]
        q = (gp >= 10) & (g >= 10)
        return (r[q] * g[q] - d["y"][q, 5]) ** 2 / g[q]
    k0 = B.ROS_K["SOG"]; b = [err(d, 1, 200, k0) for d in DS]
    print(f"whole seasons, {sum(map(len, b))} skater-seasons, {len(S)} seasons")
    for m, K in TRY:
        e = [err(d, m, K, k0) for d in DS]
        print(f"  m {m} K {K}: {ratio(np.concatenate(e), np.concatenate(b))}; by season " + " ".join(f"{x.sum() / y.sum():.3f}" for x, y in zip(e, b)))
    grid = [(m, K, k) for m in (0, .3, .5, .7) for K in (100, 200, 400) for k in (6, 8, 10, 15, 20)]
    T = [[err(d, *g).sum() for d in DS] for g in grid]; ho = []
    for i, d in enumerate(DS):
        g = grid[min(range(len(grid)), key=lambda z: sum(T[z][j] for j in range(len(DS)) if j != i))]
        ho.append(err(d, *g)); print(f"  {S[i]}: refitted on the others m {g[0]} K {g[1]} k {g[2]}")
    print(f"  refitted, held-out season: {ratio(np.concatenate(ho), np.concatenate(b))}")


if __name__ == "__main__":
    this_season()
    if "--past" in sys.argv:
        whole_seasons()
