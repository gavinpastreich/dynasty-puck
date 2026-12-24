"""Goalie wins and his team's share of the shot attempts: the test to run again in February.

A goalie's wins are projected from his preseason number and his wins so far. His team's share of the shot attempts at 5 on 5
(SAT%) says how much of the game it has the puck, and over nine past seasons it made the wins that followed 3% closer. This season
can't tell yet, so the projection leaves it out (PAST below, docs/BUILD_NOTES.md "His team's share of the shot attempts").

    python tools/research/goalie_share.py            this season, from stored files only (a few seconds):
        raw/<season>/teamshots/share.json (every team's share as it stood each morning, filed nightly by nhl_teams.py),
        the game logs and the preseason projections (asof.py)
    python tools/research/goalie_share.py --past     works PAST out again (NHL reports, cached in tools/cache)

This season: at a cutoff every second Monday the projection as it stood then, moved by PAST's weight x (his team's share - the
average), against the goalie's games since. Loss per goalie = games x (rate - actual)^2 with the level taken out; a ratio under 1
means the share helps. "All together" adds a goalie's cutoffs up; ranges are 90%, goalies resampled.
THE RULE, set on December 24, 2026, with the games to December 22 seen (wins 0.994, 0.927-1.065) and the rest not: it goes into the projection of wins (and of goals against) when
"all together" is under 1 with its whole range, and at least three of four cutoffs are under 1. Else it stays out.
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import asof as A  # noqa: E402
B = A.B

# wins per game / goals against per 60 for each 1.00 of share, on top of the projection: nine seasons, 526 goalie-seasons
# (games to December 21 -> the rest). Error 0.967 (0.939-0.995) and 0.985 (0.966-1.004) in the season left out.
PAST = {"W": 0.837, "GAA": -2.058}
MIN_GP = 4        # games before and after a cutoff
RNG = np.random.default_rng(1)


def level(x, w):
    return x - (w * x).sum() / w.sum()


def rng(a, b):
    k = [RNG.integers(0, len(a), len(a)) for _ in range(2000)]
    lo, hi = np.percentile([a[i].sum() / b[i].sum() for i in k], [5, 95])
    return f"{a.sum() / b.sum():.3f} ({lo:.3f}-{hi:.3f})", hi


def this_season():
    f = os.path.join(B.RAW, "teamshots", "share.json")
    if not os.path.exists(f):
        sys.exit("no shot shares on file yet: python tools/research/nhl_teams.py files them")
    S = json.load(open(f, encoding="utf-8"))
    D = A.Data(); end = D.gk.shape[1]; days = sorted(S["days"])
    ends = {"W": [], "GAA": []}
    tot = {c: np.zeros((2, len(D.G))) for c in ends}
    print(f"games {D.day0} to {D.last}")
    for cut in range(28, end - 14, 14):
        now = [d for d in days if D.day(d) < cut][-1]
        share = dict(zip(S["teams"], S["days"][now]["sat"]))
        ev, af, r = D.tot(0, cut, True), D.tot(cut, end, True), D.goalie_rates(cut)
        team = [next((D.team[("g", i, d)] for d in range(cut - 1, -1, -1) if ("g", i, d) in D.team), None) for i in range(len(D.G))]
        q = np.array([ev[i, 0] >= MIN_GP and af[i, 0] >= MIN_GP and share.get(team[i]) is not None for i in range(len(D.G))])
        s, out = np.array([share[team[i]] for i in np.where(q)[0]]), []
        for c, y, w, j in (("W", af[q, 1] / af[q, 0], af[q, 0], 0), ("GAA", af[q, 2] * 60 / af[q, 5], af[q, 5] / 60, 1)):
            miss, d = level(y, w) - level(r[q, j], w), PAST[c] * level(s, w)
            e0, e1 = w * miss ** 2, w * (miss - d) ** 2
            tot[c][0, q] += e0; tot[c][1, q] += e1; ends[c].append(e1.sum() / e0.sum())
            out.append(f"{c} {rng(e1, e0)[0]}")
        print(f"  games to {now}, {int(q.sum())} goalies: " + ", ".join(out))
    for c in ends:
        q = tot[c][0] > 0; t, hi = rng(tot[c][1, q], tot[c][0, q]); under = sum(x < 1 for x in ends[c])
        yes = hi < 1 and under >= 0.75 * len(ends[c])
        print(f"  {c} all together: {t}, under 1 at {under} of {len(ends[c])} cutoffs -> {'it goes in' if yes else 'it stays out'}")


def past():
    import ros_past as P
    API, SB = P.API, P.SB
    V = lambda h: np.array([h["gp"], h["w"], h["ga"], h["sa"], h["sho"], h["toi"]], float)
    sid = lambda y: y * 10001 + 1

    def full(y):
        f = os.path.join(B.ROOT, "raw", "nhl-history", f"{sid(y)}.json")
        if os.path.exists(f):
            x = json.load(open(f, encoding="utf-8")); return {int(p): V(dict(zip(x["fields"]["g"], r))) for p, r in x["g"].items()}
        return {p: V(h) for p, h in SB.goalie_rows(API.stats_report("goalie", "summary", sid(y))).items()}
    import nhl_teams as NT
    rows, last = [], B.SEASON_ID // 10000
    Y = [y for y in range(last - 10, last) if y != 2020]     # (2020-21 began in January)
    H = {y: full(y) for y in range(min(Y) - 3, last)}
    for y in Y:
        ev = SB.goalie_rows(API.range_report("goalie", "summary", f"{y}-10-01", f"{y}-12-21", max_age_days=None))
        share = NT.game_shares(API.team_games(sid(y), "realtime"), f"{y}-12-21")
        team = {p: (h.get("team") or "").strip() for p, h in SB.goalie_rows(API.stats_report("goalie", "summary", sid(y))).items()}
        lag = {}
        for k, w in ((1, 1), (2, .8), (3, .6)):
            for p, v in H[y - k].items():
                lag.setdefault(p, []).append(w * v)
        lg = sum(sum(v) for v in lag.values())
        for p, h in ev.items():
            e = V(h); rest = H[y].get(p, e) - e
            if e[0] < 5 or rest[0] < 5 or team.get(p) not in share:      # (one team all season)
                continue
            L = sum(lag.get(p, [])) + np.zeros(6)
            pre = [(L[1] + 30 * lg[1] / lg[0]) / (L[0] + 30), (L[2] + 40 * lg[2] / lg[0]) * 60 / (L[5] + 40 * lg[5] / lg[0])]
            r = [(20 * a + e[0] * b) / (20 + e[0]) for a, b in zip(pre, (e[1] / e[0], e[2] * 60 / e[5]))]
            rows.append([y, share[team[p]][1], r[0], rest[1] / rest[0], rest[0], r[1], rest[2] * 60 / rest[5], rest[5] / 60])
    R = np.array(rows, float); s = R[:, 0]
    print(f"{len(R)} goalie-seasons, {len(set(s))} seasons, games to December 21 against the rest")
    for c, k in (("W", 2), ("GAA", 5)):
        r, y, w = R[:, k], R[:, k + 1], R[:, k + 2]; x = np.zeros(len(R)); m = np.zeros(len(R))
        for t in set(s):
            q = s == t; x[q] = level(R[q, 1], w[q]); m[q] = level(y[q], w[q]) - level(r[q], w[q])
        fit = lambda q: (w[q] * x[q] * m[q]).sum() / (w[q] * x[q] ** 2).sum()
        e0, e1 = w * m ** 2, np.zeros(len(R))
        for t in set(s):
            q = s == t; e1[q] = w[q] * (m[q] - fit(~q) * x[q]) ** 2
        print(f"  {c}: {fit(s > 0):+.3f} for each 1.00 of share; the season left out {rng(e1, e0)[0]}, better in {sum(e1[s == t].sum() < e0[s == t].sum() for t in set(s))} of {len(set(s))}")


if __name__ == "__main__":
    past() if "--past" in sys.argv else this_season()
