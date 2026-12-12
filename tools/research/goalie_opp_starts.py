"""Goalie starts against the opponent: do NHL teams save their No. 1 goalie for strong opponents?

The weekly model gives a goalie a share of his team's games (p.av) whoever the opponent is; his wins per start now scale
with the opponent (the "W" factor, docs/BUILD_NOTES.md "Goalie wins against the opponent"). If coaches start the backup
more against weak teams, a No. 1's expected starts in a week would also depend on the opponents.

Every regular-season game since 2022-23 (NHL stats API, goalie summary per game, cached in tools/cache): for each
team game with at least 10 team games before it, the team's No. 1 is the goalie with the most starts in its last 20
games. Base: P(No. 1 starts) = his share of those 20 starts, shrunk (2 starts of weight at the team's season-to-date
No. 1 share). Then a logistic fit adds the opponent's strength (its win share in its games so far, with 20 games of
weight at .5) and back-to-back (second game on consecutive days) and home ice. Fit on three seasons, scored on the
fourth (and this season), log loss and Brier vs the base with only back-to-back.

    python tools/research/goalie_opp_starts.py
"""
import math
import os
import sys
import urllib.parse
from collections import defaultdict
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import nhl_api as API  # noqa: E402

SEASONS = [20222023, 20232024, 20242025, 20252026, 20262027]


def goalie_games(season):
    exp = urllib.parse.quote(f"seasonId={season} and gameTypeId=2")
    url = f"{API.STATS}/goalie/summary?isAggregate=false&isGame=true&cayenneExp={exp}"
    d = API.get_paged(url, f"goaliegames_summary_{season}_2", max_age_days=None if season < 20262027 else 0.25,
                      sort=("gameId", "playerId"), uniq=("gameId", "playerId"))
    return (d or {}).get("data", [])


def rows(season):
    """team game rows in date order: (team, gameId, date, opponent, home, starter id, team won)"""
    g = goalie_games(season)
    st = {}
    won = defaultdict(int)
    for r in g:
        k = (r["teamAbbrev"], r["gameId"])
        if r.get("wins"):
            won[k] = 1
        if r.get("gamesStarted"):
            st[k] = (r["gameDate"], r["opponentTeamAbbrev"], r["homeRoad"] == "H", r["playerId"])
    out = [(t, gid, d, o, h, pid, won[(t, gid)]) for (t, gid), (d, o, h, pid) in st.items()]
    out.sort(key=lambda x: (x[2], x[1]))
    return out


def features_seq(season, K_OPP=20, N=20):
    """same as features() but the opponent's record is updated game by game in date order"""
    R = rows(season)
    by_game = defaultdict(list)
    for r in R:
        by_game[(r[2], r[1])].append(r)
    hist = defaultdict(list)
    rec = defaultdict(lambda: [0, 0])
    X = []
    for key in sorted(by_game):
        grp = by_game[key]
        for t, gid, d, o, h, pid, w in grp:
            H = hist[t]
            if len(H) >= 10:
                last = [s for _, s in H[-N:]]
                cnt = defaultdict(int)
                for s in last:
                    cnt[s] += 1
                no1 = max(cnt, key=lambda s: (cnt[s], -last[::-1].index(s)))
                allc = sum(1 for _, s in H if s == no1)
                share = (cnt[no1] + 2 * allc / len(H)) / (len(last) + 2)
                og, ow = rec[o]
                opp = (ow + K_OPP * 0.5) / (og + K_OPP)
                b2b = (date.fromisoformat(d) - date.fromisoformat(H[-1][0])).days == 1
                X.append((share, opp, b2b, h, 1 if pid == no1 else 0, t, o))
        for t, gid, d, o, h, pid, w in grp:
            hist[t].append((d, pid))
            rec[t][0] += 1
            rec[t][1] += w
    return X


def lg(p):
    p = min(1 - 1e-6, max(1e-6, p))
    return math.log(p / (1 - p))


def fit(X, use):
    """logistic: logit p = a*logit(share) + b0 + b1*(opp-.5)*10 + b2*b2b + b3*home (only the terms in use), Newton"""
    def f(x):
        z = [lg(x[0]), 1.0]
        if "opp" in use:
            z.append((x[1] - 0.5) * 10)
        if "b2b" in use:
            z.append(1.0 if x[2] else 0.0)
        if "home" in use:
            z.append(1.0 if x[3] else 0.0)
        return z
    Z = [f(x) for x in X]
    k = len(Z[0])
    b = [1.0] + [0.0] * (k - 1)
    for _ in range(30):
        g = [0.0] * k
        Hm = [[0.0] * k for _ in range(k)]
        for z, x in zip(Z, X):
            s = sum(bi * zi for bi, zi in zip(b, z))
            p = 1 / (1 + math.exp(-s))
            for i in range(k):
                g[i] += (x[4] - p) * z[i]
                for j in range(k):
                    Hm[i][j] += p * (1 - p) * z[i] * z[j]
        # solve Hm d = g
        A = [row[:] + [gi] for row, gi in zip(Hm, g)]
        for i in range(k):
            piv = max(range(i, k), key=lambda r: abs(A[r][i]))
            A[i], A[piv] = A[piv], A[i]
            for r in range(k):
                if r != i:
                    m = A[r][i] / A[i][i]
                    for c in range(i, k + 1):
                        A[r][c] -= m * A[i][c]
        d = [A[i][k] / A[i][i] for i in range(k)]
        b = [bi + di for bi, di in zip(b, d)]
        if max(abs(x) for x in d) < 1e-8:
            break
    se = [math.sqrt(max(0, _inv_diag(Hm, i))) for i in range(k)]
    return b, se, f


def _inv_diag(H, i):
    k = len(H)
    A = [row[:] + [1.0 if r == i else 0.0] for r, row in enumerate(H)]
    for c in range(k):
        piv = max(range(c, k), key=lambda r: abs(A[r][c]))
        A[c], A[piv] = A[piv], A[c]
        for r in range(k):
            if r != c:
                m = A[r][c] / A[c][c]
                for cc in range(c, k + 1):
                    A[r][cc] -= m * A[c][cc]
    return A[i][k] / A[i][i]


def score(X, b, f):
    ll = br = 0.0
    for x in X:
        p = 1 / (1 + math.exp(-sum(bi * zi for bi, zi in zip(b, f(x)))))
        p = min(1 - 1e-9, max(1e-9, p))
        ll -= math.log(p) if x[4] else math.log(1 - p)
        br += (p - x[4]) ** 2
    return ll / len(X), br / len(X)


def main():
    D = {s: features_seq(s) for s in SEASONS}
    for s in SEASONS:
        X = D[s]
        n1 = sum(x[4] for x in X)
        lo = [x for x in X if x[1] < 0.45]
        hi = [x for x in X if x[1] > 0.55]
        print(f"{s}: {len(X)} team games, No. 1 started {n1 / len(X):.3f}; vs weak opponents (win share < .45) "
              f"{sum(x[4] for x in lo) / max(1, len(lo)):.3f} (n {len(lo)}), vs strong (> .55) "
              f"{sum(x[4] for x in hi) / max(1, len(hi)):.3f} (n {len(hi)}); mean share {sum(x[0] for x in X) / len(X):.3f}")
    print()
    for use in (("b2b",), ("b2b", "opp"), ("b2b", "opp", "home")):
        b, se, f = fit([x for s in SEASONS for x in D[s]], use)
        print("all seasons", "+".join(use), "coef", [f"{v:.3f}±{e:.3f}" for v, e in zip(b, se)])
    print()
    for test in SEASONS:
        tr = [x for s in SEASONS if s != test for x in D[s]]
        base = fit(tr, ("b2b",))
        full = fit(tr, ("b2b", "opp"))
        l0, b0 = score(D[test], base[0], base[2])
        l1, b1 = score(D[test], full[0], full[2])
        hm = fit(tr, ("b2b", "home"))
        l2, b2 = score(D[test], hm[0], hm[2])
        print(f"held out {test}: base log loss {l0:.4f} Brier {b0:.4f}; + opponent {l1:.4f} {b1:.4f} "
              f"({l1 / l0:.4f}, {b1 / b0:.4f}); opponent coef (per .1 of win share) {full[0][2]:.3f}; "
              f"+ home instead {l2 / l0:.4f}, {b2 / b0:.4f} (coef {hm[0][3]:.3f})")


if __name__ == "__main__":
    main()
