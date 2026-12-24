"""Second opinion on the seven model changes (docs/MODEL_CHANGES.md): every claim tested again with code written from its
description, not from the first tests. Results: docs/wip/model-audit.md.

    python tools/research/past_weeks.py --fetch ; python tools/research/next_share.py --fetch     once (the NHL's reports of past seasons)
    python tools/research/audit_models.py rates      1 and 2: ice time, rookies' preseason number, and the two together
    python tools/research/audit_models.py shutouts   3
    python tools/research/audit_models.py season     5 (practice leagues of its own; 1-2 minutes. Then: leagues, free agents a team, trades a week, seed)
    python tools/research/audit_models.py week       6
    python tools/research/audit_models.py next       7

What it shares with the first tests: the stored files (the NHL reports in tools/cache, raw/), and the settings being judged
(1 and 2: read from tools/build_data.py; 6 and 7, AV_SK and E.GP_NEXT: written in below). No code of theirs. In every test a
season's constants are the site's, or the best on the OTHER seasons (said in each line). Ranges are 90%, players resampled (seasons where it says so). 100 = the old rule's error.
"""
import ast
import datetime as dt
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE, HIST, RAW = (os.path.join(ROOT, *p) for p in (("tools", "cache"), ("raw", "nhl-history"), ("raw", "2026-27")))
CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"]
J = {c: i for i, c in enumerate(CATS)}
# the settings under test, read from tools/build_data.py
_src = open(os.path.join(ROOT, "tools", "build_data.py"), encoding="utf-8").read()
setting = lambda name: ast.literal_eval(re.search(rf"^{name} = (\{{.*?\}}|\(.*?\))", _src, re.M)[1])
K0, S0, ICE, NEW = (setting(x) for x in ("ROS_K", "ROS_SHRINK", "ROS_ICE", "ROS_K_NEW"))
load = lambda f: json.load(open(f, encoding="utf-8"))
rep = lambda name: load(os.path.join(CACHE, name + ".json"))["data"]
sid = lambda y: y * 10000 + y + 1


def history(y):
    """{pid: [gp, PtD, G, A, PIM, SOG, STP, Hit, Blk, Tk, minutes]} of the season that began in y (points for everybody in PtD)"""
    f = os.path.join(HIST, f"{sid(y)}.json")
    if os.path.exists(f):
        x = load(f); F = {k: i for i, k in enumerate(x["fields"]["sk"])}
        return {int(p): [r[F[k]] or 0 for k in ("gp", "pts", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk", "toi")] for p, r in x["sk"].items()}
    a, b = ({r["playerId"]: r for r in rep(f"stats_skater_{k}_{sid(y)}_2")} for k in ("summary", "realtime"))
    return {p: [r["gamesPlayed"], r["points"], r["goals"], r["assists"], r["penaltyMinutes"], r["shots"], r["ppPoints"] + r["shPoints"], b[p]["hits"], b[p]["blockedShots"],
                b[p]["takeaways"], r["gamesPlayed"] * (r["timeOnIcePerGame"] or 0) / 60] for p, r in a.items()}


def past(y, cor=False):
    """a past season: X[player, week] = [gp, the nine categories, minutes, power-play minutes, shot attempts for - against (cor)], and
    what was known before it"""
    fs = {}
    for f in glob.glob(os.path.join(CACHE, "range_skater_realtime_*.json")):
        a, b = os.path.basename(f)[22:-5].split("_")
        if (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days == 6 and f"{y}-09" <= a <= f"{y + 1}-06":
            fs[a] = b
    W = sorted(fs); pid, pos, rows = {}, [], []
    for w, a in enumerate(W):
        R = [{r["playerId"]: r for r in rep(f"range_skater_{k}_{a}_{fs[a]}")} for k in ("summary", "realtime", "timeonice") + (("summaryshooting",) if cor else ())]
        for p, r in R[0].items():
            if p not in pid:
                pid[p] = len(pid); pos.append(r["positionCode"] == "D")
            q, t = R[1][p], R[2][p]
            rows.append((pid[p], w, [r["gamesPlayed"], r["points"] if r["positionCode"] == "D" else 0, r["goals"], r["assists"], r["penaltyMinutes"], r["shots"],
                                     r["ppPoints"] + r["shPoints"], q["hits"], q["blockedShots"], q["takeaways"], t["timeOnIce"] / 60, (t["ppTimeOnIce"] or 0) / 60, (R[3].get(p, {}).get("satTotal") or 0) if cor else 0]))
    X = np.zeros((len(pid), len(W), 13))
    for i, w, v in rows:
        X[i, w] = v
    isD = np.array(pos); H = [history(y - k) for k in (1, 2, 3)]
    L = np.zeros((3, len(pid), 11))
    for k, h in enumerate(H):
        lev = np.array(list(h.values()), float); lev = lev[:, 1:].sum(0) / lev[:, 0].sum()
        if not k:
            lev0 = lev
        for p, i in pid.items():
            if p in h:
                L[k, i] = h[p]; L[k, i, 1:] *= lev0 / lev      # the league counts some things more in some years
    # a plain projection: the last season counts 6, the one before 3, then 1, and 30 games of the average at his position
    # (of the players of the last season, so nothing of this one). Never in the NHL: three quarters of it
    z = (np.array([1, .5, 1 / 6])[:, None, None] * L).sum(0); pre = np.zeros((len(pid), 9)); nsh = np.zeros(len(pid))
    d1 = np.array([p in H[0] and H[0][p][0] > 0 for p in pid])
    for d in (True, False):
        q = isD == d; mu = L[0][q & d1][:, 1:10].sum(0) / L[0][q & d1][:, 0].sum()
        pre[q] = (z[q, 1:10] + 30 * mu) / (z[q, :1] + 30); pre[q & (z[:, 0] == 0)] = .75 * mu
        g, s = L[:, :, 2].sum(0)[q], L[:, :, 5].sum(0)[q]
        nsh[q] = (g + 300 * mu[1] / mu[4]) / (s + 300)
    pre[~isD, 0] = 0
    return dict(name=f"{y}-{(y + 1) % 100}", X=X, isD=isD, pre=pre, nsh=nsh, gp3=L[:, :, 0].sum(0), pid=list(pid), W=[(a, fs[a]) for a in W])


def sched(y, W):
    """{NHL team: its games in each of the weeks W}, {code: team}, {pid: code of his last team that season}, the average team's games a week"""
    by, code, TW = {}, {}, {}
    for r in rep(f"teamgames_summary_{sid(y)}_2"):
        by.setdefault(r["gameId"], []).append(r); w = next((i for i, (a, b) in enumerate(W) if a <= r["gameDate"][:10] <= b), None)
        if w is not None:
            TW.setdefault(r["teamFullName"], np.zeros(len(W)))[w] += 1
    for v in by.values():
        if len(v) == 2:
            code[v[0]["opponentTeamAbbrev"]] = v[1]["teamFullName"]; code[v[1]["opponentTeamAbbrev"]] = v[0]["teamFullName"]
    f = os.path.join(HIST, f"{sid(y)}.json"); last = {int(p): r[-1] for p, r in load(f)["sk"].items()} if os.path.exists(f) else {r["playerId"]: r["teamAbbrevs"] for r in rep(f"stats_skater_summary_{sid(y)}_2")}
    return TW, code, {p: (t or "").split(",")[-1].strip() for p, t in last.items()}, np.mean(list(TW.values()), 0)


def now():
    """this season, day by day, from the nightly game logs; the preseason projection is Fantrax's own (p.pre)"""
    P = league("players"); S = [p for p in P if p.get("nhl") and p["pos"] != "G"]; ix = {str(p["nhl"]): i for i, p in enumerate(S)}
    days = sorted(os.path.basename(f)[:10] for f in glob.glob(os.path.join(RAW, "gamelog", "*.json"))); d0 = dt.date.fromisoformat(days[0])
    n = (dt.date.fromisoformat(days[-1]) - d0).days + 1; X = np.zeros((len(S), n, 12)); isD = np.array([p["pos"] == "D" for p in S])
    for ds in days:
        for p, r in load(os.path.join(RAW, "gamelog", ds + ".json"))["s"].items():
            if p in ix:
                i = ix[p]; X[i, (dt.date.fromisoformat(ds) - d0).days] = [1, (r[3] + r[4]) * isD[i], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[14], r[12]]
    v = [p.get("pre") or p["p26"] for p in S]; gp = np.array([a[0] or 0 for a in v], float); v = np.array([[x or 0 for x in a[1:10]] for a in v], float)
    pre = v / np.maximum(gp, 1e-9)[:, None]
    for d in (True, False):
        pre[(isD == d) & (gp == 0)] = .7 * pre[(isD == d) & (gp >= 40)].mean(0)
    pre[~isD, 0] = 0; h = np.zeros((len(S), 3)); lg = {True: [0, 0], False: [0, 0]}
    for i, p in enumerate(S):
        for r in p.get("h") or []:
            if r[0] >= 20232024 and r[0] < 20262027:
                h[i] += [r[1], r[2], r[5]]; lg[isD[i]][0] += r[2]; lg[isD[i]][1] += r[5]
    base = np.where(isD, lg[True][0] / lg[True][1], lg[False][0] / lg[False][1])
    return dict(name="2026-27", X=X, isD=isD, pre=pre, nsh=(h[:, 1] + 300 * base) / (h[:, 2] + 300), gp3=h[:, 0], pid=[p["id"] for p in S], d0=d0, nhl=[p["nhl"] for p in S], P=S, pgp=gp)


def league(name):
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP." + name + "="):
            return json.loads(line[len(name) + 4:].rstrip().rstrip(";"))


# ------------------------------------------------------------------------------------------------ 1 and 2: the rates
def project(D, k, ice=None, new=None, cats=CATS):
    """Rates from here with the first k weeks (days) known: the preseason rate counts as K0 games (new: fewer for a player with
    little NHL history), then a pull toward the average (ice: toward the players at his position with his ice time)."""
    h = D["X"][:, :k].sum(1); gp = h[:, 0]; on = gp > 0; out = np.zeros((len(gp), 9)); w = np.ones(len(gp))
    if new:
        w = np.minimum(1, new[0] + (1 - new[0]) * D["gp3"] / new[1])
    for c in cats:
        j = J[c]; e = h[:, j + 1] if c != "G" else .3 * h[:, 2] + .7 * h[:, 5] * D["nsh"]; base = D["pre"][:, j]
        if c in ("SOG", "Blk", "Tk"):      # the projections' level against what has been counted so far
            m = base[on] @ gp[on]; a = 500 * m / gp[on].sum(); base = base * (h[on, j + 1].sum() + a) / (m + a)
        r = (K0[c] * w * base + e) / (K0[c] * w + gp); f = on & D["isD"] if c == "PtD" else on
        mu = r[f] @ gp[f] / gp[f].sum(); x = mu + S0[c] * (r - mu); s = (ice or {}).get(c)
        if s is not None:
            for d in ((True,) if c == "PtD" else (True, False)):
                g = on & (D["isD"] == d); A = np.stack([np.ones(g.sum()), h[g, 10] / gp[g], h[g, 11] / gp[g]], 1); v = gp[g] * (gp[g] >= 3)
                line = A @ np.linalg.solve(A.T @ (A * v[:, None]), A.T @ (v * r[g])); t = gp[g] / (gp[g] + 3)
                x[g] = np.maximum(0, t * (line + s * (r[g] - line)) + (1 - t) * x[g])
        out[:, j] = x
    out[~D["isD"], 0] = 0
    return out


def miss2(D, k, end, r, least=1):
    """squared error of each player and category over the games after the cut, per game (0 where he didn't play)"""
    y = D["X"][:, k:end].sum(1); g = y[:, 0]; q = (g >= least) & (D["X"][:, :k, 0].sum(1) > 0); e = np.zeros((len(g), 9))
    e[q] = (r[q] * g[q, None] - y[q, 1:10]) ** 2 / g[q, None]
    return e


def ratio(a, b, cl=None, n=1000, seed=0):
    """100 x error of a / error of b, the categories weighing the same, and its 90% range over players"""
    c = b.sum(0) > 0; a, b = a[:, c], b[:, c]; f = lambda A, B: 100 * np.mean(A / B, -1); rng = np.random.default_rng(seed)
    q = b.sum(1) > 0; a, b = a[q], b[q]; W = rng.multinomial(len(a), np.ones(len(a)) / len(a), n).astype(float)
    return (f(a.sum(0), b.sum(0)), *np.percentile(f(W @ a, W @ b), [5, 95]))


show = lambda t: "%6.1f (%5.1f to %5.1f)" % t


def groups(D, k, r):
    """who is who at the cut, from what was known then"""
    h = D["X"][:, :k].sum(1); gp = h[:, 0]; on = gp > 0; pts = r[:, 1] + r[:, 2] + np.where(D["isD"], r[:, 0], 0); isD = D["isD"]; val = np.zeros(len(gp))
    for j in range(9):
        val += (r[:, j] - r[on, j].mean()) / r[on, j].std() * (1 if j else .5)
    tm = np.sort(gp)[-60:].mean(); own = np.zeros(len(gp), bool); top = own.copy()
    for d, n, m in ((True, 84, 25), (False, 168, 50)):
        q = np.where(on & (isD == d) & (gp >= .3 * tm))[0]; q = q[np.argsort(-val[q])]; own[q[:n]] = True; top[q[:m]] = True
    toi = h[:, 10] / np.maximum(1, gp); g3 = D["gp3"]; hi = toi > np.where(isD, 21, 17.5); lo = toi < np.where(isD, 17, 12.5)
    return {"everyone": on, "252 a league like ours would own": own, "top 75 of them": top, "defensemen": on & isD, "forwards": on & ~isD, "no NHL games in 3 years": on & (g3 == 0),
            "1 to 119": on & (g3 > 0) & (g3 < 120), "120 or more": on & (g3 >= 120), "big minutes": on & hi, "small minutes": on & lo, "missed 30% or more so far": on & (gp < .7 * tm) & (gp >= 3) & (g3 >= 120)}


def rates():
    ys = [2021, 2022, 2023, 2024, 2025]; DS = [past(y) for y in ys]; C = [6, 8, 10, 11, 13]      # cuts: weeks played (mid-November to early January)
    I = {"ice": dict(ice=ICE), "new": dict(new=NEW), "both": dict(ice=ICE, new=NEW)}
    print("PAST SEASONS: games up to the cut (after weeks 6, 8, 10, 11 and 13) against the rest of the season; 100 = the rule before")
    E, G = {}, {}
    for D in DS:
        for k in C:
            b = project(D, k); G[D["name"], k] = groups(D, k, b); E[D["name"], k, "old"] = miss2(D, k, None, b)
            for n, a in I.items():
                E[D["name"], k, n] = miss2(D, k, None, project(D, k, **a))
    for n in I:
        print(f"\n[{n}] by season, all nine categories: " + ", ".join(D["name"] + show(ratio(sum(E[D["name"], k, n] for k in C), sum(E[D["name"], k, "old"] for k in C), n=300)) for D in DS))
        print("  by category: " + ", ".join(f"{c} " + "/".join("%.0f" % (100 * sum(E[D["name"], k, n][:, j].sum() for k in C) / sum(E[D["name"], k, "old"][:, j].sum() for k in C)) for D in DS) for c, j in J.items()))
        for g in G[DS[0]["name"], C[0]]:
            f = lambda m: np.concatenate([sum(E[D["name"], k, m] * G[D["name"], k][g][:, None] for k in C) for D in DS])
            one = [ratio(sum(E[D["name"], k, n] * G[D["name"], k][g][:, None] for k in C), sum(E[D["name"], k, "old"] * G[D["name"], k][g][:, None] for k in C), n=2)[0] for D in DS]
            print(f"   {g:<34}{show(ratio(f(n), f('old')))}   seasons better {sum(x < 100 for x in one)} of {len(one)}: " + " ".join("%.1f" % x for x in one))
    # constants from the other seasons only
    print("\nconstants picked on the other four seasons, judged on the fifth:")
    grid = [.4, .5, .6, .7, .8, .9, 1.]
    Q = {(D["name"], s): sum(miss2(D, k, None, project(D, k, ice={c: s for c in CATS})) for k in C) for D in DS for s in grid}
    old = {D["name"]: sum(E[D["name"], k, "old"] for k in C) for D in DS}
    for c, j in J.items():
        a, picks = [], []
        for D in DS:
            s = min(grid, key=lambda s: sum(Q[o["name"], s][:, j].sum() / old[o["name"]][:, j].sum() for o in DS if o is not D)); picks.append(s); a.append(Q[D["name"], s][:, [j]])
        print(f"  ice time, {c:<4} {show(ratio(np.concatenate(a), np.concatenate([old[D['name']][:, [j]] for D in DS])))}  picked {picks}" + ("" if c in ICE else "   (not in the change)"))
    g2 = [(1., 120)] + [(a, b) for a in (.1, .25, .5, .75) for b in (40, 80, 120, 160, 240)]
    Q = {(D["name"], s): sum(miss2(D, k, None, project(D, k, new=s)) for k in C) for D in DS for s in g2}; a, picks = [], []
    sc = lambda D, s: (Q[D["name"], s].sum(0) / old[D["name"]].sum(0)).mean()
    for D in DS:
        s = min(g2, key=lambda s: sum(sc(o, s) for o in DS if o is not D)); picks.append(s); a.append(Q[D["name"], s])
    print("  rookies " + show(ratio(np.concatenate(a), np.concatenate([old[D["name"]] for D in DS]))), "picked", picks)

    print("\nTHIS SEASON: Fantrax's own projections; each weekly lineup lock against all games after it")
    D = now(); wk = [(w["n"], (dt.date.fromisoformat(w["start"]) - D["d0"]).days) for w in league("meta")["weeks"] if not w.get("po")]; last = D["X"].shape[1]
    wk = [(n, a) for n, a in wk if 14 <= a < last - 1]; ends = dict((n, a + 7) for n, a in wk)
    act = {n: set(k for v in load(os.path.join(RAW, "weekly", f"week_{n:02d}.json"))["teams"].values() for k in v["active"]) for n, _ in wk if os.path.exists(os.path.join(RAW, "weekly", f"week_{n:02d}.json"))}
    for lab, wks, end in (("locks of weeks 3-12, the week after each", [x for x in wk if x[0] <= 12], "week"), ("locks of weeks 3-8, every game after", [x for x in wk if x[0] <= 8], None), ("locks of weeks 9-12, every game after", [x for x in wk if 9 <= x[0] <= 12], None)):
        print(" " + lab); O, g = {}, {}
        for n, k in wks:
            b = project(D, k); g[n] = groups(D, k, b); g[n] = {"in the league's lineups": np.array([p in act.get(n, ()) for p in D["pid"]]), **g[n]}
            for m, a in {"old": {}, **I}.items():
                O[n, m] = miss2(D, k, ends[n] if end else None, project(D, k, **a))
        for m in I:
            print(f"   [{m}] by category: " + ", ".join(f"{c} %.1f" % (100 * sum(O[n, m][:, j].sum() for n, _ in wks) / sum(O[n, "old"][:, j].sum() for n, _ in wks)) for c, j in J.items()))
            for q in ("everyone", "in the league's lineups", "top 75 of them", "defensemen", "forwards", "no NHL games in 3 years", "1 to 119", "120 or more", "big minutes", "small minutes", "missed 30% or more so far"):
                f = lambda z: sum(O[n, z] * g[n][q][:, None] for n, _ in wks)
                print(f"      {q:<34}{show(ratio(f(m), f('old')))}")


# ------------------------------------------------------------------------------------------------ 3: shutouts
def ph(z):
    from math import erf
    return .5 * (1 + erf(z / 2 ** .5))


def three(ma, va, mb, vb):
    """win, level, loss from two bell curves rounded to whole numbers (the way before)"""
    s = max(1e-9, va + vb) ** .5; w, l = 1 - ph((.5 - ma + mb) / s), ph((-.5 - ma + mb) / s)
    return np.array([w, max(0, 1 - w - l), l])


def poisbin(ps):
    p = np.ones(1)
    for x in ps:
        p = np.convolve(p, [1 - x, x])
    return p


def exact(p, q):
    n = max(len(p), len(q)); M = np.outer(np.pad(p, (0, n - len(p))), np.pad(q, (0, n - len(q))))
    return np.array([np.tril(M, -1).sum(), np.trace(M), np.triu(M, 1).sum()])


def shutouts():
    """Two goalies a side, drawn from the regulars; their starts next week are guessed from before (as on the site), not known."""
    rng = np.random.default_rng(11); names, D, B = [], {"SHO": [], "W": []}, {"SHO": [], "W": []}
    print("season    category pairs  level: really / curve / counted    log loss curve -> counted   ranked prob. score")
    src = [(f"{y}-{(y + 1) % 100}", y) for y in range(2021, 2026)] + [("2026-27", None)]
    for name, y in src:
        if y:
            R = [(r["gameDate"], r["playerId"], r["teamAbbrev"], r["gamesStarted"], r["wins"], r["shutouts"]) for r in rep(f"goaliegames_{sid(y)}")]
            old = {}
            for k in (1, 2, 3):
                f = os.path.join(HIST, f"{sid(y - k)}.json")
                if os.path.exists(f):
                    x = load(f); F = x["fields"]["g"]; h = {int(p): (r[F.index("gp")], r[F.index("w")], r[F.index("sho")] or 0) for p, r in x["g"].items()}
                else:
                    h = {r["playerId"]: (r["gamesPlayed"], r["wins"], r["shutouts"]) for r in rep(f"stats_goalie_summary_{sid(y - k)}_2")}
                for p, v in h.items():
                    old[p] = old.get(p, np.zeros(3)) + np.array(v, float)
        else:
            R = [(os.path.basename(f)[:10], int(p), r[0], r[3], r[4], r[7]) for f in sorted(glob.glob(os.path.join(RAW, "gamelog", "*.json"))) for p, r in load(f)["g"].items()]
            old = {p["nhl"]: np.array([sum(h[1] for h in p.get("h") or [] if h[0] < 20262027), sum(h[2] for h in p.get("h") or [] if h[0] < 20262027), sum(h[5] for h in p.get("h") or [] if h[0] < 20262027)], float)
                   for p in league("players") if p["pos"] == "G" and p.get("nhl")}
        lg = sum(old.values()); d0 = min(r[0] for r in R); d0 = dt.date.fromisoformat(d0); d0 -= dt.timedelta(d0.weekday())
        day = lambda r: (dt.date.fromisoformat(r[0]) - d0).days
        G = {}; TG = {}                                     # goalie -> [week][starts, wins, shutouts]; team -> its games a week
        nw = max(day(r) for r in R) // 7 + 1; team = {}
        for r in R:
            w = day(r) // 7; g = G.setdefault(r[1], np.zeros((nw, 3)))
            if r[3]:
                g[w] += [1, r[4], r[5]]; TG.setdefault(r[2], np.zeros(nw))[w] += 1
            team.setdefault(r[1], {})[w] = r[2]
        acc = {"SHO": [], "W": []}
        for w in range(4, nw - 1):
            C = []
            for p, g in G.items():
                t = [team[p][x] for x in sorted(team[p]) if x < w]
                if not t or TG[t[-1]][w] == 0:
                    continue
                n = TG[t[-1]]; h = g[:w].sum(0); o = old.get(p, np.zeros(3)); lam = .9 ** np.arange(w)[::-1]
                a = (5 * min(.75, o[0] / 246) + lam @ g[:w, 0]) / (5 + lam @ n[:w])
                if a >= .35:
                    C.append((p, min(.95, a), int(n[w]), (60 * lg[2] / lg[0] + .5 * o[2] + h[2]) / (60 + .5 * o[0] + h[0]), (25 * lg[1] / lg[0] + .5 * o[1] + h[1]) / (25 + .5 * o[0] + h[0])))
            for _ in range(12):
                q = rng.permutation(len(C))
                for i in range(0, len(q) - 3, 4):
                    z = [C[x] for x in q[i:i + 4]]
                    for cat, c in (("SHO", 3), ("W", 4)):
                        m = [x[1] * x[2] * x[c] for x in z]; v = [x[1] * x[2] * x[c] * (1 - x[c]) + x[2] * x[1] * (1 - x[1]) * x[c] ** 2 for x in z]
                        pm = [poisbin([x[1] * x[c]] * x[2]) for x in z]; got = [G[x[0]][w, {"SHO": 2, "W": 1}[cat]] for x in z]
                        A, Bb = got[0] + got[1], got[2] + got[3]; k = 0 if A > Bb else 1 if A == Bb else 2
                        P = [three(m[0] + m[1], v[0] + v[1], m[2] + m[3], v[2] + v[3]), exact(np.convolve(pm[0], pm[1]), np.convolve(pm[2], pm[3]))]
                        o = np.eye(3)[k]
                        acc[cat].append([w, k == 1, P[0][1], P[1][1], *(-np.log(max(1e-4, x[k])) for x in P), *(((np.cumsum(x) - np.cumsum(o)) ** 2).sum() / 2 for x in P), sum(m) > .28, abs(A - Bb) == 1 and 1 or 0])
        names.append(name)
        for cat in acc:
            a = np.array(acc[cat], float); u = np.unique(a[:, 0]); wk = np.array([a[a[:, 0] == x, 1:].mean(0) for x in u]); D[cat].append(wk)
            m = a.mean(0); print(f"{name}   {cat:<4} {len(a):6d}    {100 * m[1]:.1f}% / {100 * m[2]:.1f}% / {100 * m[3]:.1f}%          {m[4]:.4f} -> {m[5]:.4f}         {m[6]:.4f} -> {m[7]:.4f}")
            if cat == "SHO":
                hi = a[:, 8] > 0; print("            goalies with many shutouts expected: level %.1f%% / %.1f%% / %.1f%%; with few: %.1f%% / %.1f%% / %.1f%%" % (*(100 * a[hi, 1:4].mean(0)), *(100 * a[~hi, 1:4].mean(0))))
    for cat in D:
        d = [x[:, 4] - x[:, 3] for x in D[cat][:5]]; bs = [np.mean([rng.choice(d[i], len(d[i])).mean() for i in rng.integers(0, 5, 5)]) for _ in range(2000)]
        print(f"{cat}: log loss, five past seasons {np.mean([x.mean() for x in d]):+.4f} ({np.percentile(bs, 5):+.4f} to {np.percentile(bs, 95):+.4f}, seasons and weeks resampled); by season " + " ".join("%+.4f" % x.mean() for x in d) + f"; this season {np.mean(D[cat][5][:, 4] - D[cat][5][:, 3]):+.4f}")
    # our own league: what the locked lineups really did
    S = []
    for f in sorted(glob.glob(os.path.join(RAW, "weekly", "week_*.json"))):
        x = load(f)
        if x.get("final"):
            s = np.array([t["tot"]["SHO"] for t in x["teams"].values()]); d = s[:, None] - s[None]; iu = np.triu_indices(len(s), 1); S.append(((d[iu] == 0).mean(), .5 * ((d == 0).sum() - len(s) + (d == -1).sum()) / (len(s) * (len(s) - 1)), len(iu[0]), s))
    S0 = np.concatenate([s[3] for s in S])
    print(f"our locked lineups, {len(S)} weeks, {sum(s[2] for s in S)} pairings: level {100 * np.mean([s[0] for s in S]):.1f}%, one more shutout is worth {np.mean([s[1] for s in S]):.3f} categories; team-weeks with 0, 1, 2, 3+ shutouts: " + ", ".join("%.0f%%" % (100 * x) for x in ((S0 == 0).mean(), (S0 == 1).mean(), (S0 == 2).mean(), (S0 > 2).mean())))

# ------------------------------------------------------------------------------------------------ 6: a week that has just begun
def norm(s):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if c.isalnum())


def week():
    """Every morning from October 20 to December 16: how many of the next 7 days' games does each healthy player play?"""
    P = league("players"); byn = {}
    for i, p in enumerate(P):
        if p.get("nhl"):
            byn.setdefault(norm(p["n"]), []).append(i)
    nhl = {str(p["nhl"]): i for i, p in enumerate(P) if p.get("nhl")}; days = sorted(os.path.basename(f)[:10] for f in glob.glob(os.path.join(RAW, "gamelog", "*.json")))
    WK = [w for w in league("meta")["weeks"] if not w.get("po")]; d0 = dt.date.fromisoformat(WK[0]["start"]); D = lambda s: (dt.date.fromisoformat(s) - d0).days
    n = D(days[-1]) + 1; G = np.zeros((len(P), n)); T = {}; tm = [{} for _ in P]
    for ds in days:
        x = load(os.path.join(RAW, "gamelog", ds + ".json"))
        for p, r in [*x["s"].items(), *((p, r) for p, r in x["g"].items() if r[3])]:      # goalies: starts
            T.setdefault(r[0], np.zeros(n))[D(ds)] = 1
            if p in nhl:
                G[nhl[p], D(ds)] = 1; tm[nhl[p]][D(ds)] = r[0]
    wk = np.array([next((i for i, w in enumerate(WK) if D(w["start"]) <= d <= D(w["end"])), -1) for d in range(n)]); nW = wk.max() + 1; first = [np.where(wk == w)[0][0] for w in range(nW)]
    inj = load(os.path.join(RAW, "avail", "injury_days.json")); out, dtd = np.zeros((len(P), n), bool), np.zeros((len(P), n), bool)
    for ds, items in inj.items():
        if 0 <= D(ds) < n:
            for it in items:
                c = byn.get(norm(it[0]), []); c = c if len(c) < 2 else [i for i in c if it[1] in (P[i].get("nt"), P[i].get("t"))]
                for i in c[:1]:
                    (out if it[2] in ("IR", "OUT") else dtd)[i, D(ds)] = True
    # the lineups of each morning, rolled back from the last chart
    log = load(os.path.join(RAW, "depth", "log.json")); on = {norm(x) for t in log["last"]["teams"].values() for k, v in t.items() if k[0] in "fd" and k[1:].isdigit() for x in v}
    ev = {}
    for e in log["events"]:
        if e["k"] == "line":
            ev.setdefault(D(e["d"]), []).append(e)
    line = np.zeros((len(P), n), bool); ids = {}
    for i, p in enumerate(P):
        ids.setdefault(norm(p["n"]), i)
    for d in range(max([n - 1, *ev]), -1, -1):      # events of day d: the chart of that day; the morning of d knows it
        if d < n:
            for x in on:
                if x in ids:
                    line[ids[x], d] = True
        for e in ev.get(d, []):
            (on.add if e["from"] else on.discard)(norm(e["n"]))
    isG = np.array([p["pos"] == "G" for p in P]); a0 = np.array([min(1, ((p.get("pre") or p.get("p26") or [0])[0] or 0) / 84) for p in P])
    own = np.array([bool(p.get("gm")) for p in P]); g3 = np.array([sum(h[1] for h in p.get("h") or []) for p in P]); R = []
    for d in range(D("2026-10-20"), D("2026-12-16") + 1):
        w = wk[d - 1]            # on a Monday morning the new week has no night behind it: not in yet, as on the site
        for i, p in enumerate(P):
            seen = [x for x in tm[i] if x < d]
            if not seen or out[i, d] or dtd[i, d]:
                continue
            t = T[tm[i][max(seen)]]; nxt = t[d:d + 7].sum()
            if not nxt:
                continue
            lam, k = (.9, 5) if isG[i] else (.5, 2); q = np.zeros((2, 2)); age = [0., 0.]
            for v in range(w, -1, -1):
                b = first[v + 1] if v + 1 < nW else n; e = min(b, d); g, m, full = G[i, first[v]:e].sum(), t[first[v]:e].sum(), t[first[v]:b].sum()
                for z in (0, 1):
                    if m and not (out[i, first[v]:e].any() and g < m):
                        q[z] += lam ** age[z] * np.array([min(g, m), m])
                age[0] += 1; age[1] += m / full if full else 0
            f = [(k * a0[i] + q[z, 0]) / (k + q[z, 1]) for z in (0, 1)]; h = [(k * a0[i] + q[z, 0] + line[i, d]) / (k + q[z, 1] + 1) for z in (0, 1)]
            season = G[i, :d].sum() / max(1, t[:d].sum())
            R.append((i, d, (d0 + dt.timedelta(d)).weekday(), nxt, G[i, d:d + 7].sum(), *f, *h, G[i, first[w]:d].sum() > 0, t[first[w]:d].sum(), season, wk[d]))
    R = np.array(R, float); np.save(os.path.join(CACHE, "audit_week.npy"), R)
    i, wd, w = R[:, 0].astype(int), R[:, 2], R[:, 12]; e = {n_: (R[:, c] * R[:, 3] - R[:, 4]) ** 2 for n_, c in (("old", 5), ("new", 6), ("old + lineup", 7), ("new + lineup", 8))}; g = isG[i]; rng = np.random.default_rng(1)

    def ln(lab, z, a="new", b="old"):
        if z.sum() < 50:
            return
        u, ix = np.unique(i[z], return_inverse=True); v, iw = np.unique(w[z], return_inverse=True); A, B_ = (np.zeros((len(u), len(v))) for _ in "ab"); np.add.at(A, (ix, iw), e[a][z]); np.add.at(B_, (ix, iw), e[b][z])
        bs = []
        for _ in range(600):
            x, y = np.bincount(rng.integers(0, len(u), len(u)), minlength=len(u)), np.bincount(rng.integers(0, len(v), len(v)), minlength=len(v)); bs.append(100 * (x @ A @ y) / (x @ B_ @ y))
        print(f"  {lab:<62} n {int(z.sum()):6d}  {e[b][z].mean():.3f} -> {e[a][z].mean():.3f}  " + show((100 * A.sum() / B_.sum(), *np.percentile(bs, [5, 95]))) + "  weeks better %d of %d" % ((A.sum(0) < B_.sum(0)).sum(), len(v)))
    print("squared error of the next 7 days' games (players and weeks resampled)")
    for k, nm in enumerate(("Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays")):
        ln("skaters, " + nm, ~g & (wd == k))
    ln("skaters, all days", ~g); ln("  in the league's teams", ~g & own[i]); ln("  under 60 NHL games before", ~g & (g3[i] < 60)); ln("  played under 70% of the season so far", ~g & (R[:, 11] < .7)); ln("  defensemen", ~g & np.array([p["pos"] == "D" for p in P])[i])
    ln("skaters, Tuesday and Wednesday, team hasn't played this week", ~g & (wd <= 2) & (wd > 0) & (R[:, 10] == 0)); ln("skaters, Tuesday and Wednesday, team has", ~g & (wd <= 2) & (wd > 0) & (R[:, 10] > 0))
    ln("goalies, all days", g); ln("goalies, Tuesdays", g & (wd == 1))
    print(" with the lineup of the morning counted, as the site does (charts from October 25):"); z = ~g & (R[:, 1] >= D("2026-10-26"))
    for k, nm in enumerate(("Tuesdays", "Wednesdays", "Thursdays")):
        ln(nm + ", the same days without the lineup", z & (wd == k + 1)); ln(nm + ", with it", z & (wd == k + 1), "new + lineup", "old + lineup")
    ln("all days, without the lineup", z); ln("all days, with it", z, "new + lineup", "old + lineup"); ln("  in the league's teams", z & own[i], "new + lineup", "old + lineup"); ln("  under 60 NHL games before", z & (g3[i] < 60), "new + lineup", "old + lineup")
    m = {(int(a), int(b)): r for a, b, r in zip(R[:, 0], R[:, 1], R)}
    for z, c in (("old", 5), ("new", 6), ("old, with the lineup", 7), ("new, with the lineup", 8)):
        ch = np.array([abs(m[a, b][c] - m[a, b - 1][c]) > .05 for a, b in m if m[a, b][2] == 1 and (a, b - 1) in m and not isG[a]]); print(f"  skaters whose share moved by over 0.05 on a Tuesday, {z}: {100 * ch.mean():.0f}%")

# ------------------------------------------------------------------------------------------------ 7: the games of later seasons
def gp_of(y, kind="skater"):
    """{pid: games} of the season that began in y"""
    f = os.path.join(HIST, f"{sid(y)}.json"); k = "g" if kind == "goalie" else "sk"
    if os.path.exists(f):
        x = load(f); i = x["fields"][k].index("gp"); return {int(p): r[i] for p, r in x[k].items()}
    return {r["playerId"]: r["gamesPlayed"] for r in rep(f"stats_{kind}_summary_{sid(y)}_2")}


def next_season(ahead=(1, 2, 3)):
    """At three points of nine past seasons: which rule comes closest to the share of the games a skater plays one, two and three
    seasons later (0 if he is gone)?"""
    LEN = {2019: 70, 2020: 56}; GP = {y: gp_of(y) for y in range(2013, 2026)}; born, posD = {}, {}
    for y in range(2016, 2026):
        f = os.path.join(HIST, f"{sid(y)}.json")
        for p, b in (((int(p), v[0]) for p, v in load(f)["bios"].items()) if os.path.exists(f) else ((r["playerId"], r["birthDate"]) for r in rep(f"stats_skater_bios_{sid(y)}_2"))):
            born[p] = b
    sh = lambda y, p: min(1, GP[y].get(p, 0) / LEN.get(y, 82))
    # a stand-in for Fantrax's projected games: what its 2026-27 projections made of the three seasons before and the age
    A, b_ = [], []
    for p in league("players"):
        v = p.get("pre") or p.get("p26")
        if p["pos"] != "G" and p.get("nhl") and v and v[0] and p.get("dob") and sh(2025, p["nhl"]) + sh(2024, p["nhl"]) > 0:
            A.append([1, *(sh(y, p["nhl"]) for y in (2025, 2024, 2023)), max(0, 2026.8 - float(p["dob"][:4]) - 30)]); b_.append(v[0] / 84)
    fx = np.linalg.lstsq(np.array(A), np.array(b_), rcond=None)[0]; print(f"stand-in for the projected share, fitted on {len(A)} of this season's projections:", np.round(fx, 3), "typical miss %.0f games" % (82 * np.std(np.array(A) @ fx - b_)))
    rows, WK1 = [], {}
    for y in range(2016, 2025):
        fs = sorted((os.path.basename(f)[21:-5].split("_") for f in glob.glob(os.path.join(CACHE, "range_skater_summary_*.json"))), key=str)
        W = [(a, b) for a, b in fs if f"{y}-09-20" <= a <= f"{y + 1}-05-15" and (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days == 6][:18]
        TW, code, last, avg = sched(y, W)
        X = {}
        for w, (a, b) in enumerate(W):
            for r in rep(f"range_skater_summary_{a}_{b}"):
                X.setdefault(r["playerId"], np.zeros((len(W), 3)))[w] = [r["gamesPlayed"], r["points"], r["shots"]]; posD[r["playerId"]] = r["positionCode"] == "D"
        for p, x in X.items():
            if x[:, 0].sum() >= 5:
                WK1[p, y] = x[:, 0], np.maximum(TW.get(code.get(last.get(p)), avg), x[:, 0])
        for cut in (20, 36, 55):
            c = int(np.argmin(abs(np.cumsum(avg) - cut * LEN.get(y, 82) / 82))) + 1; C = []
            for p, x in X.items():
                g = x[:c, 0]
                if g.sum() == 0 or p not in born:
                    continue
                t = TW.get(code.get(last.get(p)), avg)[:c]; t = np.maximum(t, g); G, T = g.sum(), t.sum()
                C.append([p, y, cut, G, T, (x[:c, 1].sum() + .12 * x[:c, 2].sum() + 8 * (.45 if not posD[p] else .33)) / (G + 8), posD[p], y + (.9 if cut < 50 else 1.1) - float(born[p][:4]) - float(born[p][5:7]) / 12, *(sh(y - k, p) for k in (1, 2, 3)),
                          *((sh(y + k, p) if y + k <= 2025 else np.nan) for k in (1, 2, 3)), g, t])
            v = np.array([r[5] for r in C]); d = np.array([r[6] for r in C]); share = np.array([r[3] / r[4] for r in C]); lim = {q: np.sort((v * share)[d == q])[-m] / .85 for q, m in ((True, 90), (False, 175))}
            rows += [[*r, r[5] > lim[r[6]]] for r in C]
    N = len(rows); col = lambda k: np.array([r[k] for r in rows], float); pid, ys, cut, G, T, val, isD, age, l1, l2, l3, n1, n2, n3 = (col(k) for k in range(14)); prod = np.array([r[16] for r in rows]); L = np.array([LEN.get(int(y), 82) for y in ys])
    lag = np.stack([l1, l2, l3], 1); new = lag.max(1) == 0; pre = np.clip(np.concatenate([np.ones((N, 1)), lag, np.maximum(0, age - 30)[:, None]], 1) @ fx, .02, 1); pre[new] = .1

    def recent(skip):         # what the site called his availability: weeks back count half each, two games' worth of the preseason share
        o = np.zeros(N)
        for i, r in enumerate(rows):
            g, t = r[14], r[15]; w = .5 ** np.arange(len(g))[::-1]
            if skip and (g > 0).any() and g.sum() / t[g > 0].sum() > .5:      # a whole week without a game: hurt, left out
                a = np.argmax(g > 0); w = w * ~((g == 0) & (np.arange(len(g)) > a))
            o[i] = (2 * pre[i] + w @ g) / (2 + w @ t)
        return o

    AV = {True: recent(True), False: recent(False)}
    def before(av):
        proj = np.clip((G + av * np.maximum(0, L - T)) / L, 0, 1); full = np.maximum(av, pre); return np.where(full > proj, proj + .41 * (full - proj), proj), proj
    def after(av, now=.2, K=40, reg=.9, least=.3):
        a0 = np.maximum(np.maximum(least, pre), np.where(prod, np.minimum(reg, G / T), 0)); return now * av + (1 - now) * (K * a0 + G) / (K + T)
    US = np.unique(ys); ag = np.digitize(age, [21, 23, 25, 28, 31, 34, 37]); ids, ix = np.unique(pid, return_inverse=True); rng = np.random.default_rng(2)

    def aged(p, y, z):        # the age curve comes on top of either rule: a factor by age, from the other seasons
        o = np.zeros(N)
        for s in US:
            tr = z & (ys != s); f = np.array([y[tr & (ag == a)].sum() / max(1e-9, p[tr & (ag == a)].sum()) for a in range(8)]); o[ys == s] = np.minimum(1, p * f[ag])[ys == s]
        return o

    def ln(lab, e, b, z):
        if z.sum() < 60:
            return
        x, w = (np.bincount(ix[z], q[z], len(ids)) for q in (e, b)); bs = [100 * (x @ m) / (w @ m) for m in (np.bincount(rng.integers(0, len(ids), len(ids)), minlength=len(ids)) for _ in range(500))]
        s = [e[z & (ys == u)].sum() < b[z & (ys == u)].sum() for u in US if (z & (ys == u)).any()]
        print(f"  {lab:<58} n {int(z.sum()):6d}  typical miss {82 * np.sqrt(b[z].mean()):4.1f} -> {82 * np.sqrt(e[z].mean()):4.1f} games  " + show((100 * e[z].sum() / b[z].sum(), *np.percentile(bs, [5, 95]))) + f"  seasons {sum(s)} of {len(s)}")
    for h, y in zip(ahead, (n1, n2, n3)):
        for skip in ((True, False) if h == 1 else (True,)):
            av = AV[skip]; old, proj = before(av); z = (proj >= 20 / 84) & ~np.isnan(y); nw = after(av); e, b = (aged(nw, y, z) - y) ** 2, (aged(old, y, z) - y) ** 2
            print(f"\n{h} season(s) later, " + ("whole weeks without a game taken as an injury (left out of the old rule's recent weeks)" if skip else "no guess about injuries") + f": {len(set(pid[z]))} skaters")
            ln("everybody", e, b, z); ln("  without the age factor", (nw - y) ** 2, (old - y) ** 2, z)
            if h > 1:
                ln("  better than a replacement", e, b, z & prod); continue
            for lab, q in (("better than a replacement (whose value it moves)", prod), ("top 60 of them", val >= np.sort(val)[-int(60 * 27)]), ("defensemen", isD == 1), ("forwards", isD == 0), ("no NHL games before", new), ("under 60 NHL games before", lag.sum(1) * 82 < 60),
                           ("missed 30% or more so far", G / T < .7), ("missed 30% or more, a regular before", (G / T < .7) & (l1 > .7)), ("missed 10 to 30%", (G / T >= .7) & (G / T < .9)), ("played every game", G >= T - .5), ("33 and older", age >= 33), ("22 and younger", age < 23), ("22 and younger, better than a replacement", (age < 23) & prod), ("22 and younger, better than a replacement, newcomers", (age < 23) & prod & new), ("22 and younger, better than a replacement, NHL games before", (age < 23) & prod & ~new), ("played every game, better than a replacement", (G >= T - .5) & prod), ("regulars before, hurt, better than a replacement", (G / T < .7) & (l1 > .7) & prod), ("after 20 games", cut == 20), ("after 36", cut == 36), ("after 55", cut == 55)):
                ln("  " + lab, e, b, z & q)
                if any(x in lab for x in ("NHL", "missed 30", "22", "replacement", "top 60")):
                    q = z & q; print("       without the age factor " + "%.1f" % (100 * ((nw - y) ** 2)[q].sum() / ((old - y) ** 2)[q].sum()) + f"; played {y[q].mean():.2f} of the next season; before said {aged(old, y, z)[q].mean():.2f}, now {aged(nw, y, z)[q].mean():.2f} (as they are: {old[q].mean():.2f}, {nw[q].mean():.2f})")
            q = z & prod & (lag.sum(1) * 82 < 41); print(f"  newcomers better than a replacement: n {q.sum()}, played {y[q].mean():.2f}; now {nw[q].mean():.2f}, before {old[q].mean():.2f} | those who aren't: n {(z & ~prod & (lag.sum(1) * 82 < 41)).sum()}, played {y[z & ~prod & (lag.sum(1) * 82 < 41)].mean():.2f}")
            # the spot: his own games and the weeks he misses whole, which go to a replacement (the site: 95% whoever he is)
            sp = np.full(N, np.nan); has = {}
            for i, r in enumerate(rows):
                if (r[0], r[1] + 1) in WK1:
                    has[i] = WK1[r[0], r[1] + 1]
            for i, (g, t) in has.items():
                sp[i] = (g.sum() + t[g == 0].sum()) / t.sum()
            print("  next season's spot (18 weeks; players with 5 games or more): " + ", ".join("%s %.3f" % (lab, sp[z & q & ~np.isnan(sp)].mean()) for lab, q in (("everybody", G > 0), ("better than a replacement", prod), ("he missed 10-30% so far", (G / T >= .7) & (G / T < .9)), ("he played every game", G >= T - .5), ("missed 30% or more", G / T < .7))))
            # constants from the other eight seasons
            E = {(a, K, r, l): (aged(after(av, a, K, r, l), y, z) - y) ** 2 for a in (0, .1, .2, .35, .5, 1) for K in (10, 20, 40, 80) for r, l in ((0, 0), (.9, .3), (.7, .3), (.9, .1), (.9, .5))}; o, c = np.zeros(N), []
            for s in US:
                k = min(E, key=lambda k: E[k][z & (ys != s)].mean()); c.append(k); o[ys == s] = E[k][ys == s]
            ln("constants picked on the other eight seasons", o, b, z); print("       picked:", sorted(set(c), key=c.count)[::-1])
            ln("  this season's games so far alone (no recent weeks)", (aged(after(av, 0), y, z) - y) ** 2, e, z); print("       (that line is against the new rule)")

# ------------------------------------------------------------------------------------------------ 5: how sure the season odds are
NT, LOW, SVP = 14, 12, 13
SKC = [0, 1, 2, 4, 5, 6, 7, 8, 9]       # where the nine categories sit among the 15 (3 = 2G+A, 10 = Cor, 11-14 = W, GAA, SV%, SHO)


def from_engine():
    import re
    s = open(os.path.join(ROOT, "assets", "js", "engine.js"), encoding="utf-8").read(); d = re.search(r"E\.DISP = \{([^}]*)\}", s).group(1)
    return np.array(json.loads(re.search(r"E\.CAT_LOAD = (\[[^\]]*\])", s).group(1))[:11]), np.array([float(re.search(c + r": ([\d.]+)", d).group(1)) for c in CATS]), float(re.search(r"E\.COR_VAR = (\d+)", s).group(1))


def goalies_of(D, y):
    pid = {}; X = []
    for r in rep(f"goaliegames_{sid(y)}"):
        w = next((i for i, (a, b) in enumerate(D["W"]) if a <= r["gameDate"][:10] <= b), None)
        if w is not None and r["gamesStarted"]:
            X.append((pid.setdefault(r["playerId"], len(pid)), w, [1, r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"], r["timeOnIce"] / 60]))
    G = np.zeros((len(pid), len(D["W"]), 6)); L = np.zeros((len(pid), 6)); tot = np.zeros(6)
    for p, w, v in X:
        G[p, w] += v
    for k, m in ((1, 1), (2, .5), (3, .25)):
        f = os.path.join(HIST, f"{sid(y - k)}.json")
        if os.path.exists(f):
            x = load(f); F = x["fields"]["g"]; h = {int(p): [r[F.index(c)] or 0 for c in ("gp", "w", "ga", "sa", "sho", "toi")] for p, r in x["g"].items()}
        else:
            h = {r["playerId"]: [r["gamesPlayed"], r["wins"], r["goalsAgainst"], r["shotsAgainst"], r["shutouts"], r["timeOnIce"] / 60] for r in rep(f"stats_goalie_summary_{sid(y - k)}_2")}
        for p, v in h.items():
            tot += np.array(v, float)
            if p in pid:
                L[pid[p]] += m * np.array(v, float)
    return G, L, tot / tot[0]


def known(D, k):
    """skaters' rates (nine categories, Cor) and share of games, goalies' [W, GAA, SV%, SHO] a start and share of starts, after k weeks"""
    X, T, G = D["X"], D["T"], D["G"]; r = project(D, k, ice=ICE, new=NEW) if k else D["pre"]; h = X[:, :k].sum(1); cor = .8 * (h[:, 12] + 50 * D["cor0"]) / (50 + h[:, 0])
    w = .5 ** np.arange(k)[::-1]; up = ~((X[:, :k, 0] == 0) & (D["share0"][:, None] > .5)); a = (2 * D["share0"] + (np.minimum(X[:, :k, 0], T[:, :k]) * up) @ w) / (2 + (T[:, :k] * up) @ w)
    g = G[:, :k].sum(1); L, m = D["GL"], D["Gm"]; n = L[:, 0] + g[:, 0]; pre = lambda j, d, K: (L[:, j] + g[:, j] + K * m[j] / m[d]) / (L[:, d] + g[:, d] + K)
    lam = .9 ** np.arange(k)[::-1]; s = (5 * np.minimum(.75, L[:, 0] / 110) + G[:, :k, 0] @ lam) / (5 + D["avg"][:k] @ lam)
    return np.concatenate([r, cor[:, None]], 1), np.clip(a, 0, 1), np.stack([pre(1, 0, 40), pre(2, 5, 2400) * 60, 1 - pre(2, 3, 1500), pre(4, 0, 100)], 1), np.clip(s, 0, .95)


def worth(R):
    r, a, g, s = R; z = np.array([1 / 4, 1 / 5, 1 / 7, 1 / 12, 1 / 20, 1 / 4, 1 / 18, 1 / 14, 1 / 8, 1 / 45]) * .4; return (r @ z) * a, s * (g[:, 0] * .8 + (3 - g[:, 1]) * .15 + (g[:, 2] - .89) * 6 + 1)


def one_league(D, rng, churn, trades):
    """draft, then the rosters of every week: each team now and then drops its weakest skater for a free agent, a few trades, and goalies"""
    v, gv = worth(known(D, 0)); isD = D["isD"]; skill = rng.uniform(.2, 1.6, NT); T = [[[], [], []] for _ in range(NT)]; pools = (np.where(~isD)[0], np.where(isD)[0], np.arange(len(gv)))
    for pos, n in enumerate((12, 6, 2)):
        x = gv if pos == 2 else v; c = list(pools[pos][np.argsort(-x[pools[pos]])][:int(NT * n * 1.5)]); sd = x[c[:NT * n]].std(); o = rng.permutation(NT)
        for rd in range(n):
            for t in o[::1 - 2 * (rd % 2)]:
                T[t][pos].append(c.pop(int(np.argmax(x[c] + skill[t] * sd * rng.standard_normal(len(c))))))
    out = [T]
    for w in range(1, len(D["W"])):
        T = [[list(p) for p in t] for t in T]; v, gv = worth(known(D, w)); has = {(p, i) for t in T for p in range(3) for i in t[p]}
        for t in rng.permutation(NT):
            for _ in range(rng.poisson(churn)):
                pos = 2 if rng.random() < .1 else int(rng.random() < .33); x = gv if pos == 2 else v; sd = x[[i for u in T for i in u[pos]]].std()
                q = [i for i in pools[pos] if (pos, i) not in has]; q = np.array(q)[np.argsort(-x[q])[:25]]
                b = q[np.argmax(x[q] + .5 * sd * rng.standard_normal(len(q)))]; j = int(np.argmin(x[T[t][pos]] + .5 * sd * rng.standard_normal(len(T[t][pos])))); has.discard((pos, T[t][pos][j])); has.add((pos, b)); T[t][pos][j] = b
        if w < 17:
            for _ in range(rng.poisson(trades)):
                a, b = rng.choice(NT, 2, replace=False); pos = rng.choice(3, p=(.6, .3, .1)); i, j = rng.integers(0, len(T[a][pos]), 2); T[a][pos][i], T[b][pos][j] = T[b][pos][j], T[a][pos][i]
        out.append(T)
    return out


def really(D, RO, rng):
    X, G = D["X"], D["G"]; nw = len(D["W"]); Y, gg = np.zeros((NT, nw, 15)), np.zeros((NT, nw))
    for w in range(nw):
        has = {(int(pos == 1), i) for t in RO[w] for pos in (0, 1) for i in t[pos]}; free = [[i for i in np.where((D["isD"] == bool(d)) & (X[:, w, 0] > 0) & (D["val0"] > D["fa"][d]))[0] if (d, i) not in has] for d in (0, 1)]
        for t in range(NT):
            s, g = np.zeros(13), np.zeros(6)
            for pos in (0, 1):
                for i in RO[w][t][pos]:
                    s += X[rng.choice(free[pos]) if X[i, w, 0] == 0 and free[pos] and rng.random() < .75 else i, w]
            for i in RO[w][t][2]:
                g += G[i, w]
            y = Y[t, w]; y[SKC] = s[1:10]; y[3] = 2 * s[2] + s[3]; y[10] = s[12]; y[11], y[14] = g[1], g[4]; y[12] = g[2] * 60 / g[5] if g[5] else 99; y[13] = 1 - g[2] / g[3] if g[3] else -1; gg[t, w] = g[0]
    return Y, gg


def points(a, b, ga, gb):
    s = np.sign(a - b); s[..., LOW] *= -1; x, y = ga < 2, gb < 2
    for c in (LOW, SVP):
        s[..., c] = np.where(x, -1, np.where(y, 1, s[..., c]))
    return (s > 0).sum(-1) + .5 * (s == 0).sum(-1)


def hoped(D, R, T, pairs, w, eng):
    """category points each team can expect in week w: rosters T, players as R knows them (bell curves, category by category)"""
    r, a, g, s = R; DISP, COR = eng; m, v = np.zeros((NT, 15)), np.zeros((NT, 15)); S9 = np.append(DISP, 0); ix = SKC + [10]
    for t in range(NT):
        i = np.array(T[t][0] + T[t][1]); n = D["T"][i, w]; na = n * a[i]; x = r[i]; m[t, ix] = na @ x; v[t, ix] = na @ (x * S9 + np.eye(10)[9] * COR) + (na * (1 - a[i])) @ (x * x)
        j = T[t][2]; q = max(.3, s[j].sum() * D["avg"][w]); h = s[j] @ g[j] / max(.05, s[j].sum()); m[t, 11:] = h[0] * q, -h[1], h[2], h[3] * q; v[t, 11:] = .25 * q, 3.9 / q, .0043 / q, h[3] * q
    m[:, 3] = 2 * m[:, 1] + m[:, 2]; v[:, 3] = 4 * v[:, 1] + v[:, 2]; z = (m[:, None] - m[None]) / np.sqrt(v[:, None] + v[None] + 1e-9); p = 1 / (1 + np.exp(-1.7 * z)); o = np.zeros(NT)
    for x, y in pairs:
        o[x], o[y] = p[x, y].sum(), p[y, x].sum()
    return o


def season(leagues=12, churn=.6, trades=.7, seed=1, N=250):
    LOAD, DISP, COR = from_engine(); NZ = [0, .02, .035, .05, .06, .07, .085, .1, .13]; show_ = [0, 2, 4, 6, 8]; ys = [2021, 2022, 2023, 2024, 2025]; rng = np.random.default_rng(seed); mv = []; luck = []; res = []
    print(f"{leagues} leagues of 14 a season, {churn} free agents a team and {trades} trades a week in all")
    for y in ys:
        D = past(y, True); TW, code, last, avg = sched(y, D["W"]); T = np.array([TW.get(code.get(last.get(p, "")), avg) for p in D["pid"]]); keep = np.where(avg > 1.5)[0][:23]
        D.update(T=np.maximum(T, D["X"][:, :, 0])); D["G"], D["GL"], D["Gm"] = goalies_of(D, y); D["avg"] = avg; lt = D["gp3"]; h1 = history(y - 1); D["share0"] = np.clip(.15 + .7 * np.array([h1.get(p, [0])[0] for p in D["pid"]]) / 82 + .1 * np.minimum(1, lt / 246), 0, .97); D["cor0"] = np.zeros(len(lt))
        for k in ("X", "T", "G"):
            D[k] = D[k][:, keep]
        D["W"] = [D["W"][i] for i in keep]; D["avg"] = avg[keep]; nw = len(keep); D["val0"] = worth(known(D, 0))[0]; D["fa"] = [np.sort(D["val0"][D["isD"] == bool(d)])[-n] for d, n in ((0, 260), (1, 130))]
        for lg in range(leagues):
            RO = one_league(D, rng, churn, trades); Y, gg = really(D, RO, rng); o = rng.permutation(NT); M = []
            while len(M) < nw:
                for d in range(NT - 1):
                    q = [o[0], *np.roll(o[1:], d)]; M.append([(q[i], q[NT - 1 - i]) for i in range(7)])
            A, B = np.array([[a for a, _ in m] for m in M[:nw]]), np.array([[b for _, b in m] for m in M[:nw]]); wi = np.arange(nw)[:, None]; P = np.zeros((NT, nw)); p = points(Y[A, wi], Y[B, wi], gg[A, wi], gg[B, wi]); P[A, wi] = p
            pb = points(Y[B, wi], Y[A, wi], gg[B, wi], gg[A, wi]); P[B, wi] = pb; end = P.sum(1) + rng.random(NT) * 1e-3; top = (-end).argsort().argsort() < 8
            if lg < 5:
                KN = [known(D, k) for k in range(12)]; own = [hoped(D, KN[w], RO[w], M[w], w, (DISP, COR)) for w in range(12)]
                for h in (2, 5, 8):
                    mv += [(h, ((own[k + h] - hoped(D, KN[k], RO[k], M[k + h], k + h, (DISP, COR))) ** 2).mean(), ((own[k + h] - hoped(D, KN[k + h], RO[k], M[k + h], k + h, (DISP, COR))) ** 2).mean()) for k in range(1, 12 - h)]
            for k in (1, 4, 8, 12, 16, 20):
                r, a, g, s = known(D, k); mu, va, sh, gr = np.zeros((NT, nw, 15)), np.ones((NT, nw, 15)), np.zeros((NT, 2)), np.zeros((NT, 4)); S9 = np.concatenate([DISP * np.ones((1, 9)), np.zeros((1, 1))], 1)
                for t in range(NT):
                    i = np.array(RO[k][t][0] + RO[k][t][1]); n = D["T"][i]; na = n * a[i][:, None]; x = r[i]; m = na.T @ x; v = na.T @ (x * S9 + np.eye(10)[9] * COR) + (na * (1 - a[i][:, None])).T @ (x * x)
                    mu[t][:, SKC + [10]] = m; va[t][:, SKC + [10]] = v; j = RO[k][t][2]; sh[t] = s[j]; gr[t] = s[j] @ g[j] / max(.05, s[j].sum())
                ks = np.arange(k, nw); f = rng.standard_normal((N, NT, len(ks), 1)); e = rng.standard_normal((N, NT, len(ks), 15)); z = LOAD * f + np.sqrt(1 - LOAD ** 2) * e[..., :11]; push = rng.standard_normal((N, NT, 1)); U = rng.random((N, NT, len(ks)))
                gq = sum(rng.binomial(np.round(D["avg"][ks]).astype(int), sh[:, q][None, :, None], (N, NT, len(ks))) for q in (0, 1)); g1 = np.maximum(1, gq); so = rng.binomial(gq, gr[None, :, None, 3]); wn = np.round(gq * gr[None, :, None, 0] + np.sqrt(gq * .25) * e[..., 11])
                ea, eb, ew = A[ks], B[ks], np.arange(len(ks))[:, None]; got = P[:, :k].sum(1); R = []
                for nz in NZ:
                    s_ = nz * push; V = np.empty((N, NT, len(ks), 15)); V[..., :11] = np.round(mu[None][:, :, ks, :11] * (1 + s_[..., None]) + np.sqrt(va[None][:, :, ks, :11]) * z); V[..., :10] = np.maximum(0, V[..., :10])
                    V[..., 10] = np.round(mu[None][:, :, ks, 10] + 40 * s_ + np.sqrt(va[None][:, :, ks, 10]) * z[..., 10]); V[..., 3] = 2 * V[..., 1] + V[..., 2]; V[..., 11] = np.maximum(0, wn); V[..., 14] = so
                    V[..., 12] = np.maximum(0, gr[None, :, None, 1] * (1 - s_ / 2) + np.sqrt(3.9 / g1) * e[..., 12]); V[..., 13] = np.minimum(1, gr[None, :, None, 2] + .004 * s_ + np.sqrt(.0043 / g1) * e[..., 13])
                    pa = points(V[:, ea, ew], V[:, eb, ew], gq[:, ea, ew], gq[:, eb, ew]); pb = points(V[:, eb, ew], V[:, ea, ew], gq[:, eb, ew], gq[:, ea, ew])
                    C = np.zeros((N, NT, len(ks))); C[:, ea, ew] = pa; C[:, eb, ew] = pb; tot = got + C.sum(2) + U[:, :, 0] * 1e-3
                    if nz == 0:
                        luck.append((((P[:, ks[:2]] - C[:, :, :2].mean(0)) ** 2).mean(), C[:, :, :2].var(0).mean()))
                    R.append(((-tot).argsort(1).argsort(1) < 8).mean(0)); d = (tot[:, :, None] > tot[:, None]).mean(0)[np.triu_indices(NT, 1)]; lo, hi = np.percentile(tot, [10, 90], axis=0)
                    res.append((y, lg, k, nz, d, (end[:, None] > end[None])[np.triu_indices(NT, 1)], R[-1], top, (end >= lo) & (end <= hi), end - tot.mean(0), tot.std(0)))
        print(f"  {y}-{(y + 1) % 100} done", flush=True)
    Z = {nz: [r for r in res if r[3] == nz] for nz in NZ}; c = lambda p: np.clip(p, .004, .996); LL = lambda p, o: -(o * np.log(c(p)) + (1 - o) * np.log(1 - c(p)))
    print("\nspread | playoff spot, favored or not: said -> happened | finishes inside the middle 80% | log loss: playoff spot, who finishes ahead of whom")
    for nz in NZ:
        p, o = (np.concatenate([r[j] for r in Z[nz]]) for j in (6, 7)); q = np.maximum(p, 1 - p); w = np.where(p >= .5, o, ~o); b = [(.5, .6), (.6, .7), (.7, .8), (.8, .93), (.93, .985), (.985, 1.01)]
        print(f"  {nz:<5} | " + ", ".join("%.0f -> %.0f" % (100 * q[z].mean(), 100 * w[z].mean()) for lo, hi in b for z in [(q >= lo) & (q < hi)]) + f" | {100 * np.mean([r[8].mean() for r in Z[nz]]):.0f}% | {LL(p, o).mean():.4f}, {np.mean([LL(r[4], r[5]).mean() for r in Z[nz]]):.4f}")
    L = {j: np.array([[np.mean([LL(r[j], r[j + 1]).mean() for r in Z[nz] if r[0] == y]) for nz in NZ] for y in ys]) for j in (4, 6)}; i0, i1 = NZ.index(.035), NZ.index(.06)
    for j, lab in ((6, "playoff spot"), (4, "who finishes ahead of whom")):
        d = L[j][:, i1] - L[j][:, i0]; bs = [d[rng.integers(0, 5, 5)].mean() for _ in range(2000)]; best = [NZ[int(np.delete(L[j], i, 0).mean(0).argmin())] for i in range(5)]; held = [L[j][i, NZ.index(b)] - L[j][i, i0] for i, b in enumerate(best)]
        print(f"{lab}: 0.06 against 0.035 {d.mean():+.4f} ({np.percentile(bs, 5):+.4f} to {np.percentile(bs, 95):+.4f}), better in {(d < 0).sum()} of 5; best size on the other four seasons {best}, on the fifth {np.mean(held):+.4f}, better in {sum(h < 0 for h in held)}; best of all in each season {[NZ[i] for i in L[j].argmin(1)]}")
    q = np.array(mv); print("how far a team's expected points in a week move, all / by the rosters alone: " + ", ".join("%d weeks ahead %.2f / %.2f" % (h, *np.sqrt(q[q[:, 0] == h][:, 1:].mean(0))) for h in (2, 5, 8)) + "; luck of a week, really against simulated (variance): x%.2f" % (lambda a: a[0] / a[1])(np.array(luck).mean(0)))
    print("by weeks already played: best size for who finishes ahead of whom, and finishes inside the middle 80% at 0.035 and 0.06")
    for k in (1, 4, 8, 12, 16, 20):
        m = [np.mean([LL(r[4], r[5]).mean() for r in Z[nz] if r[2] == k]) for nz in NZ]; print(f"  {k:2d}: {NZ[int(np.argmin(m))]}   " + ", ".join("%.0f%%" % (100 * np.mean([r[8].mean() for r in Z[nz] if r[2] == k])) for nz in (.035, .06)))
    print("the size that makes the finishes as spread as they were (error^2 = luck^2 + the push's): " + ", ".join("%s %.3f" % (y, (lambda a, b, d: np.sign(a - b) * (abs(a - b) / d) ** .5 * .1)(*(np.mean([(r[9] ** 2).mean() for r in Z[0] if r[0] == y]), np.mean([(r[10] ** 2).mean() for r in Z[0] if r[0] == y]), np.mean([(r[10] ** 2).mean() for r in Z[.1] if r[0] == y]) - np.mean([(r[10] ** 2).mean() for r in Z[0] if r[0] == y])))) for y in ys))

if __name__ == "__main__":
    if sys.argv[1:2] == ["season"]:      # leagues a season, free agents a team and week, trades a week, seed
        season(*(f(x) for f, x in zip((int, float, float, int), sys.argv[2:])))
        sys.exit(0)
    for a in sys.argv[1:]:
        globals()[{"next": "next_season"}.get(a, a)]()
