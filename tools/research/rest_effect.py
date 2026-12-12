"""Back-to-backs: does a team produce less (or allow more) in the second game of a back-to-back?

The weekly model counts each NHL team's games in a fantasy week (E.wg) and its back-to-backs (E.b2b, used for nothing
but display); every game counts the same. This measures, per category, a team's output in the second game of a
back-to-back (it played the day before) against its other games, with team and opponent strength taken out: every
team-game's expected count = the team's season rate x the opponent's "against" factor (alternating means, the same
shape as the opponent factors in tools/build_data.py), and the effect = sum(actual) / sum(expected) over the games in
each group. Also the opponent's back-to-back (does a rested team do more against a tired one?) and, as a check, home
ice. Team per-game reports from the NHL stats API (tools/cache, the same files the build uses).

    python tools/research/rest_effect.py
"""
import os
import sys
from collections import defaultdict
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import nhl_api as API  # noqa: E402

SEASONS = [20212022, 20222023, 20232024, 20242025, 20252026, 20262027]
KEYS = ["shots", "goals", "hits", "blockedShots", "takeaways", "wins"]


def games(season):
    rt = API.team_games(season, "realtime")
    sm = {(r["gameId"], r["teamId"]): r for r in API.team_games(season, "summary")}
    out = []
    for r in rt:
        s = sm.get((r["gameId"], r["teamId"]))
        if not s:
            continue
        tm = s.get("teamAbbrev") or s.get("teamFullName")
        out.append({"gid": r["gameId"], "date": r["gameDate"], "team": r["teamFullName"], "tid": r["teamId"],
                    "opp": r["opponentTeamAbbrev"], "home": r["homeRoad"] == "H",
                    "shots": r["shots"], "goals": s.get("goalsFor") or 0, "hits": r["hits"],
                    "blockedShots": r["blockedShots"], "takeaways": r["takeaways"],
                    "wins": s.get("wins") or 0})
    # map team id -> abbrev via the opponent fields of the other row in each game
    by = defaultdict(list)
    for g in out:
        by[g["gid"]].append(g)
    ab = {}
    for gid, gl in by.items():
        if len(gl) == 2:
            ab[gl[0]["tid"]] = gl[1]["opp"]
            ab[gl[1]["tid"]] = gl[0]["opp"]
    for g in out:
        g["team"] = ab.get(g["tid"], g["team"])
    # rest: days since the team's previous game
    last = {}
    for g in sorted(out, key=lambda x: (x["date"], x["gid"])):
        d = date.fromisoformat(g["date"])
        g["b2b"] = g["team"] in last and (d - last[g["team"]]).days == 1
        last[g["team"]] = d
    ob = {(g["gid"], g["team"]): g["b2b"] for g in out}
    for g in out:
        g["opp_b2b"] = ob.get((g["gid"], g["opp"]), False)
    return out


def expected(G, k, it=20):
    """team rate x opponent factor, alternating means"""
    f = defaultdict(lambda: 1.0)
    a = defaultdict(lambda: 1.0)
    for _ in range(it):
        num, den = defaultdict(float), defaultdict(float)
        for g in G:
            num[g["team"]] += g[k]
            den[g["team"]] += a[g["opp"]]
        f = {t: num[t] / den[t] for t in num}
        num, den = defaultdict(float), defaultdict(float)
        for g in G:
            num[g["opp"]] += g[k]
            den[g["opp"]] += f[g["team"]]
        a = {t: num[t] / den[t] for t in num}
        m = sum(a.values()) / len(a)
        a = {t: v / m for t, v in a.items()}
    return {id(g): f[g["team"]] * a[g["opp"]] for g in G}


def ratio(G, ex, k, sel):
    A = sum(g[k] for g in G if sel(g))
    E = sum(ex[id(g)] for g in G if sel(g))
    return A / E if E else float("nan"), sum(1 for g in G if sel(g))


def main():
    print("ratio = actual / expected (team rate x opponent factor); own b2b = second game of a back-to-back")
    tot = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    past = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
    for s in SEASONS:
        G = games(s)
        if not G:
            continue
        line = [f"{s} ({len(G)} team games, {sum(g['b2b'] for g in G)} on a b2b):"]
        for k in KEYS:
            if all(g[k] == 0 for g in G):
                continue
            ex = expected(G, k)
            own, n1 = ratio(G, ex, k, lambda g: g["b2b"] and not g["opp_b2b"])
            rest, n0 = ratio(G, ex, k, lambda g: not g["b2b"] and not g["opp_b2b"])
            opp, n2 = ratio(G, ex, k, lambda g: g["opp_b2b"] and not g["b2b"])
            line.append(f"{k} own {own / rest:.3f} opp {opp / rest:.3f}")
            for t in (tot[k],) + ((past[k],) if s < SEASONS[-1] else ()):
                t[0] += sum(g[k] for g in G if g["b2b"] and not g["opp_b2b"])
                t[1] += sum(ex[id(g)] for g in G if g["b2b"] and not g["opp_b2b"]) * rest
                t[2] += sum(g[k] for g in G if g["opp_b2b"] and not g["b2b"])
                t[3] += sum(ex[id(g)] for g in G if g["opp_b2b"] and not g["b2b"]) * rest
        print("  " + "; ".join(line))
    print("all seasons, relative to games where neither team is on a back-to-back:")
    for k, t in tot.items():
        print(f"  {k}: own b2b {t[0] / t[1]:.3f}, opponent on a b2b {t[2] / t[3]:.3f}")
    print(f"seasons before {SEASONS[-1]} only (what a test on this season may use):")
    for k, t in past.items():
        print(f"  {k}: own b2b {t[0] / t[1]:.3f}, opponent on a b2b {t[2] / t[3]:.3f}")


def heldout():
    """per-game Poisson deviance (team rate x opponent factor, both from the season itself) with and without the
    back-to-back factors, the factors fitted on the other seasons"""
    import math
    D = {s: games(s) for s in SEASONS}
    EX = {s: {k: expected(D[s], k) for k in KEYS} for s in SEASONS}

    def fit(ss, k):
        t = [0.0, 0.0, 0.0, 0.0]
        for s in ss:
            G, ex = D[s], EX[s][k]
            rest, _ = ratio(G, ex, k, lambda g: not g["b2b"] and not g["opp_b2b"])
            t[0] += sum(g[k] for g in G if g["b2b"] and not g["opp_b2b"])
            t[1] += sum(ex[id(g)] for g in G if g["b2b"] and not g["opp_b2b"]) * rest
            t[2] += sum(g[k] for g in G if g["opp_b2b"] and not g["b2b"])
            t[3] += sum(ex[id(g)] for g in G if g["opp_b2b"] and not g["b2b"]) * rest
        return t[0] / t[1], t[2] / t[3]

    def dev(y, mu):
        return 2 * ((y * math.log(y / mu) if y > 0 else 0) - (y - mu))
    print("held out, per-game Poisson deviance with the back-to-back factors / without:")
    for k in ("shots", "goals", "blockedShots", "takeaways"):
        out = []
        for s in SEASONS:
            own, opp = fit([x for x in SEASONS if x != s], k)
            G, ex = D[s], EX[s][k]
            raw = [ex[id(g)] * (own if g["b2b"] else 1) * (opp if g["opp_b2b"] else 1) for g in G]
            sc = sum(ex[id(g)] for g in G) / sum(raw)   # keep the season total (as the engine does)
            d0 = sum(dev(g[k], ex[id(g)]) for g in G)
            d1 = sum(dev(g[k], r * sc) for g, r in zip(G, raw))
            out.append(f"{s % 10000 - 1}-{s % 100:02d} {d1 / d0:.4f}")
        print(f"  {k}: " + ", ".join(out))


if __name__ == "__main__":
    if "--heldout" in sys.argv:
        heldout()
        sys.exit()
    main()
