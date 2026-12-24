"""The rest-of-season blend on past seasons: does it hold over a whole season, not just the weeks played so far?

This season's backtests can only look a few weeks ahead. Here: three finished seasons, the games up to a cutoff
(mid-November, and December 21: where this season stood when this was written) as evidence, the rest of that season as
the target, and a plain projection from the three seasons before (weights 5 / 4 / 3, pulled toward the average with 40
games at his position; Fantrax's own projections of past seasons aren't available) standing in for the preseason one.
Asked of it: (1) which k (games of evidence the preseason number counts as) is best for the rest of the season, (2) does
the pull toward players with his ice time (ROS_ICE in tools/build_data.py) beat the pull toward the plain average,
(3) goalies: starts, wins and save % the same way (--goalies).

    python tools/research/ros_past.py --fetch      once: the NHL stats API's date-range reports, cached in tools/cache
    python tools/research/ros_past.py [--goalies]
"""
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data as B  # noqa: E402
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402

SEASONS = [20232024, 20242025, 20252026]
CUTS = ["11-14", "12-21"]
CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"]


def window(s, cut):
    y = s // 10000
    return f"{y}-10-01", f"{y}-{cut}"


if __name__ == "__main__" and "--fetch" in sys.argv:
    for s in SEASONS:
        for c in CUTS:
            sk, gk = SB.range_stats(*window(s, c), max_age_days=None)
            print(s, c, len(sk), "skaters", len(gk), "goalies", flush=True)
            time.sleep(3)
        for rep in SB.SK_REPORTS:
            API.stats_report("skater", rep, s)
        API.stats_report("goalie", "summary", s)
    sys.exit(0)


def lag_rows(s, sk_hist):
    """{pid: [rows of s-1, s-2, s-3]} each row [gp, PtD.., Tk, toi] or None; older seasons from raw/nhl-history"""
    out, pos = {}, {}
    y = s // 10000
    for lag in (1, 2, 3):
        sid = (y - lag) * 10000 + y - lag + 1
        f = os.path.join(ROOT, "raw", "nhl-history", f"{sid}.json")
        if os.path.exists(f):
            x = json.load(open(f, encoding="utf-8"))
            F = x["fields"]["sk"]
            for pid, r in x["sk"].items():
                r = dict(zip(F, r)); pid = int(pid)
                out.setdefault(pid, [None] * 3)[lag - 1] = [r["gp"], r["pts"], r["g"], r["a"], r["pim"], r["sog"], r["stp"], r["hit"], r["blk"], r["tk"], r["toi"]]
        else:
            for pid, by in sk_hist.items():
                h = by.get(sid)
                if h:
                    out.setdefault(pid, [None] * 3)[lag - 1] = [h["gp"], h["g"] + h["a"], h["g"], h["a"], h["pim"], h["sog"], h["stp"], h["hit"], h["blk"], h["tk"], h["toi"]]
    return out


def build(s, cut, sk_hist):
    ev, _ = SB.range_stats(*window(s, cut), max_age_days=None)
    tot = {pid: by[s] for pid, by in sk_hist.items() if s in by}
    lags = lag_rows(s, sk_hist)
    vec = lambda h: np.array([h["gp"], h["g"] + h["a"], h["g"], h["a"], h["pim"], h["sog"], h["stp"], h["hit"], h["blk"], h["tk"], h["toi"], h["pp"]], float)
    pids = [p for p in tot if tot[p]["gp"] > 0]
    isD = np.array([tot[p]["pos"] == "D" for p in pids])
    T = np.array([vec(tot[p]) for p in pids])
    Ev = np.array([vec(ev[p]) if p in ev else np.zeros(12) for p in pids])
    L = np.zeros((len(pids), 11)); w = np.array([5, 4, 3], float) / 5
    # league level of each lag season, so a change in how a stat is counted (takeaways 2024-25) doesn't look like a skill
    lv = []
    for k in range(3):
        a = np.array([l[k] for l in lags.values() if l[k]], float); lv.append(a[:, 1:].sum(0) / a[:, 0].sum())
    shG, shS = np.zeros(len(pids)), np.zeros(len(pids))
    for i, p in enumerate(pids):
        for k in range(3):
            r = lags.get(p, [None] * 3)[k]
            if r:
                r = np.array(r, float); L[i, 0] += w[k] * r[0]; L[i, 1:] += w[k] * r[1:] * lv[0] / lv[k]
                shG[i] += r[2]; shS[i] += r[5]
    pre = np.zeros((len(pids), 9)); preGP = L[:, 0]
    lgsh = np.zeros(len(pids))
    for d in (True, False):
        q = isD == d; mu = L[q, 1:10].sum(0) / L[q, 0].sum()
        pre[q] = (L[q, 1:10] + 40 * mu) / (L[q, 0:1] + 40)
        pre[q & (preGP == 0)] = 0.7 * mu          # no NHL games in three seasons: a call-up, as in the build
        lgsh[q] = L[q, 2].sum() / L[q, 5].sum()
    gp3 = np.array([sum(r[0] for r in lags.get(p, [None] * 3) if r) for p in pids], float)
    att = np.array([(ev.get(p) or {}).get("att") or 0 for p in pids], float)
    return {"gp3": gp3, "att": att, "isD": isD, "pre": pre, "gp": Ev[:, 0], "e": Ev[:, 1:10], "toi": Ev[:, 10], "pp": Ev[:, 11],
            "nsh": (shG + lgsh * B.SH_PRIOR) / (shS + B.SH_PRIOR), "y": (T - Ev), "s": s, "cut": cut}


def rates(d, j, k, s, ice, gmix=B.ROS_G_MIX):
    e = d["e"][:, j] if j != 1 else gmix * d["e"][:, 1] + (1 - gmix) * d["e"][:, 4] * d["nsh"]
    gp = d["gp"]; r = (k * d["pre"][:, j] + e) / (k + gp)
    pool = (gp > 0) & (d["isD"] if j == 0 else True)
    mu = (r[pool] * gp[pool]).sum() / gp[pool].sum()
    s0 = B.ROS_SHRINK[CATS[j]]
    if not ice:
        return mu + s * (r - mu)
    out = mu + s0 * (r - mu)
    for pos in (True, False):
        q = pool & (d["isD"] == pos)
        if q.sum() < 30:
            continue
        X = np.stack([np.ones(q.sum()), d["toi"][q] / gp[q], d["pp"][q] / gp[q]], 1)
        f = gp[q] >= 3; w = gp[q][f]
        b = X @ np.linalg.solve(X[f].T @ (X[f] * w[:, None]), X[f].T @ (w * r[q][f]))
        t = gp[q] / (gp[q] + 3)
        out[q] = t * (b + s * (r[q] - b)) + (1 - t) * out[q]
    return np.maximum(0, out)


def sse(d, j, k, s, ice, min_gp=5):
    r = rates(d, j, k, s, ice); g = d["y"][:, 0]
    q = (g >= min_gp) & (d["gp"] > 0) & (d["isD"] if j == 0 else True)
    x = np.zeros(len(r)); x[q] = (r[q] * g[q] - d["y"][q, j + 1]) ** 2 / g[q]
    return x


def main():
    sk_hist, _, _ = B.nhl_history()
    DS = [build(s, c, sk_hist) for s in SEASONS for c in CUTS]
    K = [5, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200]
    S = [.4, .5, .6, .7, .8, .85, .9, .95, 1.0]
    rng = np.random.default_rng(1)
    print(f"{len(DS)} season x cutoff sets, {sum(int(((d['gp'] > 0) & (d['y'][:, 0] >= 5)).sum()) for d in DS)} player rows; error relative to today's settings")
    print("best plain = k and pull toward the average refitted; ice = pull toward players with his ice time, k as today;")
    print("held out = fitted on the other two seasons, scored on the third; range = 90%, players resampled; build's = by season")
    for j, c in enumerate(CATS):
        k0, s0 = B.ROS_K[c], B.ROS_SHRINK[c]
        for cut in CUTS:
            dd = [d for d in DS if d["cut"] == cut]
            base = [sse(d, j, k0, s0, False) for d in dd]
            fit = lambda ds, ice, ks: min((sum(sse(d, j, k, s, ice).sum() for d in ds), k, s) for k in ks for s in S)[1:]
            out = []
            for ice, ks in ((False, K), (True, [k0]), (True, K)):   # fitted on the other seasons
                ho = [sse(d, j, *fit([x for x in dd if x is not d], ice, ks), ice) for d in dd]
                a, b = np.concatenate(ho), np.concatenate(base)
                bs = [(lambda i: a[i].sum() / b[i].sum())(rng.integers(0, len(a), len(a))) for _ in range(400)]
                out.append(f"{a.sum() / b.sum():.3f} ({np.percentile(bs, 5):.3f}-{np.percentile(bs, 95):.3f}) k{fit(dd, ice, ks)[0]} s{fit(dd, ice, ks)[1]}")
            if c in B.ROS_ICE:   # the values in the build, nothing fitted here
                a, b = np.concatenate([sse(d, j, k0, B.ROS_ICE[c], True) for d in dd]), np.concatenate(base)
                out.append(f"{a.sum() / b.sum():.3f} (" + " ".join(f"{sse(d, j, k0, B.ROS_ICE[c], True).sum() / x.sum():.3f}" for d, x in zip(dd, base)) + ")")
            print(f"  {c:4} to {cut}: best plain {out[0]} | ice, k {k0}: {out[1]} | ice, k refitted: {out[2]}" + (f" | build's {B.ROS_ICE[c]}: {out[3]}" if len(out) > 3 else ""))


def goalies():
    """W per game, GAA, SV% and shutouts for the rest of the season, and the share of his team's games he plays"""
    _, g_hist, _ = B.nhl_history()
    V = lambda h: np.array([h["gp"], h["w"], h["ga"], h["sa"], h["sho"], h["toi"]], float)
    DD = []
    for s in SEASONS:
        y = s // 10000; lag = {}
        for k, w in ((1, 5), (2, 4), (3, 3)):
            sid = (y - k) * 10000 + y - k + 1; f = os.path.join(ROOT, "raw", "nhl-history", f"{sid}.json")
            if os.path.exists(f):
                x = json.load(open(f, encoding="utf-8")); F = x["fields"]["g"]
                rows = {int(p): V(dict(zip(F, r))) for p, r in x["g"].items()}
            else:
                rows = {p: V(by[sid]) for p, by in g_hist.items() if sid in by}
            for p, v in rows.items():
                lag.setdefault(p, []).append((w / 5, v))
        lg = sum(w * v for l in lag.values() for w, v in l)
        for c in CUTS:
            _, ev = SB.range_stats(*window(s, c), max_age_days=None)
            pid = [p for p, by in g_hist.items() if s in by and by[s]["gp"]]
            T, E = np.array([V(g_hist[p][s]) for p in pid]), np.array([V(ev[p]) if p in ev else np.zeros(6) for p in pid])
            L = np.array([sum((w * v for w, v in lag.get(p, [])), np.zeros(6)) for p in pid])
            pre = np.stack([(L[:, 1] + 30 * lg[1] / lg[0]) / (L[:, 0] + 30), (L[:, 2] + 40 * lg[2] / lg[0]) * 60 / (L[:, 5] + 40 * lg[5] / lg[0]),
                            1 - (L[:, 2] + 40 * lg[2] / lg[0]) / (L[:, 3] + 40 * lg[3] / lg[0]), (L[:, 4] + 40 * lg[4] / lg[0]) / (L[:, 0] + 40)], 1)
            DD.append((s, c, pre, E, np.maximum(0, T - E)))

    def err(d, j, k, s_):
        _, _, pre, e, y = d
        gp, q = e[:, 0], (e[:, 0] > 0) & (y[:, 0] >= 5)
        lv = [1, e[q, 2].sum() / (pre[q, 1] * e[q, 5] / 60).sum(), e[q, 2].sum() / ((1 - pre[q, 2]) * e[q, 3]).sum(), 1]
        with np.errstate(all="ignore"):
            now = [e[:, 1] / gp, e[:, 2] * 60 / e[:, 5], 1 - e[:, 2] / e[:, 3], e[:, 4] / gp][j]
        b = 1 - (1 - pre[:, 2]) * lv[2] if j == 2 else pre[:, j] * lv[j]
        r = np.where(gp > 0, (k * b + gp * np.nan_to_num(now)) / (k + gp), b); mu = (r[gp > 0] * gp[gp > 0]).sum() / gp.sum(); r = mu + s_ * (r - mu)
        x = np.zeros(len(r)); w = [y[:, 0], y[:, 5] / 60, y[:, 3], y[:, 0]][j][q]; act = [y[:, 1], y[:, 2], y[:, 2], y[:, 4]][j][q]
        x[q] = (act - (1 - r[q] if j == 2 else r[q]) * w) ** 2 / w
        return x
    KS, SS, rng = [5, 10, 20, 30, 40, 60, 100, 200], [0, .2, .4, .5, .6, .8, 1.0], np.random.default_rng(3)
    for j, c in enumerate(["W", "GAA", "SV", "SHO"]):
        now = (B.ROS_K_G[c], B.ROS_SHRINK_G.get(c, 1.0))
        for cut in CUTS:
            dd = [d for d in DD if d[1] == cut]
            fit = lambda ds: min(((k, s) for k in KS for s in SS), key=lambda a: sum(err(d, j, *a).sum() for d in ds))
            a, b = np.concatenate([err(d, j, *fit([x for x in dd if x is not d])) for d in dd]), np.concatenate([err(d, j, *now) for d in dd])
            z = np.concatenate([err(d, j, now[0], 0) for d in dd]); p = np.concatenate([err(d, j, 1e6, now[1]) for d in dd])
            bs = [(lambda i: a[i].sum() / b[i].sum())(rng.integers(0, len(a), len(a))) for _ in range(1500)]
            f = fit(dd)
            print(f"  {c:4} to {cut} ({(b > 0).sum()} goalie-seasons), now k {now[0]} s {now[1]}: refitted, held-out season {a.sum() / b.sum():.3f} ({np.percentile(bs, 5):.3f}-{np.percentile(bs, 95):.3f}) k{f[0]} s{f[1]}"
                  f"; past seasons alone {p.sum() / b.sum():.3f}; everyone at the average {z.sum() / b.sum():.3f}")


if __name__ == "__main__":
    goalies() if "--goalies" in sys.argv else main()
