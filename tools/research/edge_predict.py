"""Does NHL EDGE tracking predict next season beyond what a skater's past scoring already says?

Data: tools/research/edge_hist.json.gz (edge_history.py: every skater with 20+ GP, 2021-22 to 2025-26) and the NHL
season totals (raw/nhl-history + the nightly bulk reports, B.merged_history). Two questions, each fitted on one half
and scored on the other (players split by id parity, then seasons split early/late; both directions):

A. Normal shooting %. The build's norm (build_data.norm_sh, used by the rest-of-season goals blend and Buy Low /
   Sell High) is goals / shots over his last three seasons, pulled toward last season's league rate for his position
   with SH_PRIOR = 120 shots. Alternative: pull toward the shooting % his shot locations imply instead (EDGE high-danger,
   mid and long shots on goal x that season's league goal rate per location, fitted by least squares), part way
   (lambda) and with its own weight (K). Target: goals in season t given his shots in t, i.e. error of
   shots_t x norm vs goals_t, over players with 20+ shots in t and EDGE rows in the seasons before.

B. Next-season per-game scoring. Base model (linear, by F/D, GP-weighted): the stat's Marcel rate (seasons t-1..t-3,
   weights 5/4/3 x GP), age, age^2. Then the same with EDGE features from t-1 added: offensive-zone share at even
   strength, high-danger shots per game, bursts over 20 mph per game, top speed, hardest shot, miles per game; and a
   variant with each one alone. Targets: goals, assists, points, shots per game and the fantasy value per 82 games
   (the league's category weights E.W8, Cor left out as in age_war.py). Players with 40+ GP in t-1 and 20+ in t.

    python tools/research/edge_predict.py      (from the repo root; needs the NHL stats cache or network)
"""
import gzip
import json
import os
import sys
from collections import defaultdict

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, HERE)
os.environ.setdefault("DP_OFFLINE", "1")
import build_data as B  # noqa: E402
import age_war as AW  # noqa: E402

GP_, SPD, B20, B22, SHOT, OZ, NZ, HD, HDG, MID, LNG, DIST, ALL, ALLG, MIDG, LNGG = range(16)
TARGETS = [20222023, 20232024, 20242025, 20252026]


def prev(s, k=1):
    return s - 10001 * k


def main():
    edge = {int(s): {int(p): r for p, r in d.items() if r and len(r) >= 16} for s, d in json.load(gzip.open(os.path.join(HERE, "edge_hist.json.gz"), "rt")).items()}
    print("EDGE rows:", {s: len(d) for s, d in sorted(edge.items())})
    sk, gk, bios = B.nhl_history()
    sk_all, _, bio, seasons = B.merged_history(sk, gk, bios)

    def pos_of(pid):
        b = bio.get(pid) or {}
        if b.get("pos") in (None, "G") or not b.get("dob"):
            return None
        return "D" if b["pos"] == "D" else "F"

    # ---------------------------------------------------------------- A. normal shooting %
    # league goals per shot by location, each season (high-danger, mid, long, and the shots EDGE gives no location)
    def locs(r):
        o = max(0, (r[ALL] or 0) - (r[HD] or 0) - (r[MID] or 0) - (r[LNG] or 0))
        og = max(0, (r[ALLG] or 0) - (r[HDG] or 0) - (r[MIDG] or 0) - (r[LNGG] or 0))
        return [r[HD] or 0, r[MID] or 0, r[LNG] or 0, o], [r[HDG] or 0, r[MIDG] or 0, r[LNGG] or 0, og]

    loc_rate = {}
    for s, d in edge.items():
        sh, gl = np.zeros(4), np.zeros(4)
        for r in d.values():
            a, b = locs(r)
            sh += a
            gl += b
        loc_rate[s] = gl / np.maximum(1, sh)
        print(f"  {s}: goals per shot on goal by location: HD {loc_rate[s][0]:.3f}, mid {loc_rate[s][1]:.3f}, long "
              f"{loc_rate[s][2]:.3f}, no location {loc_rate[s][3]:.3f}; shares of shots "
              + "/".join(f"{v:.2f}" for v in sh / sh.sum()))
    lg_sh = {}
    for s in seasons:
        for d in (True, False):
            rows = [by[s] for pid, by in sk_all.items() if s in by and (pos_of(pid) == "D") == d and pos_of(pid)]
            lg_sh[(s, d)] = sum(r["g"] for r in rows) / max(1, sum(r["sog"] for r in rows))
    # league mean of the location-implied rate per season and position, so lambda only moves players off the league rate
    lg_x = {}
    for s, d in edge.items():
        for isd in (True, False):
            num = den = 0.0
            for pid, r in d.items():
                if (pos_of(pid) == "D") == isd and pos_of(pid) and r[ALL]:
                    num += float(np.dot(loc_rate[s], locs(r)[0]))
                    den += r[ALL]
            lg_x[(s, isd)] = num / den if den else 0
    A = []   # (pid, t, isd, G_prior, S_prior, xG_loc_prior, S_loc_prior, g_t, sog_t)
    for pid, by in sk_all.items():
        pos = pos_of(pid)
        if not pos:
            continue
        isd = pos == "D"
        for t in TARGETS:
            z = by.get(t)
            if not z or z["sog"] < 20 or z["gp"] < 20:
                continue
            Gp = sum(by[ss]["g"] for ss in (prev(t), prev(t, 2), prev(t, 3)) if ss in by)
            Sp = sum(by[ss]["sog"] for ss in (prev(t), prev(t, 2), prev(t, 3)) if ss in by)
            xg = xs = 0.0
            for ss in (prev(t), prev(t, 2), prev(t, 3)):
                r = edge.get(ss, {}).get(pid)
                if r and r[ALL]:
                    # location-implied goals, scaled to the league level of season t-1 (the norm's base)
                    xg += float(np.dot(loc_rate[ss], locs(r)[0])) / lg_x[(ss, isd)] * lg_sh[(prev(t), isd)]
                    xs += r[ALL]
            if xs < 20:
                continue
            A.append((pid, t, isd, Gp, Sp, xg, xs, z["g"], z["sog"]))
    print(f"\nA. shooting %: {len(A)} player-seasons with 20+ shots and EDGE shot locations before")

    def norm(r, K, lam):
        pid, t, isd, Gp, Sp, xg, xs, g, sog = r
        lg = lg_sh[(prev(t), isd)]
        prior = lg + lam * (xg / xs - lg)
        return (Gp + prior * K) / (Sp + K)

    def err(rows, K, lam):
        return sum((r[7] - r[8] * norm(r, K, lam)) ** 2 for r in rows) / max(1, len(rows))

    Ks = [40, 60, 80, 100, 120, 160, 200, 250, 300, 400, 500, 700, 1000, 1500]
    lams = [0, 0.25, 0.5, 0.75, 1.0, 1.25]
    splits = [("players (id parity)", lambda r: r[0] % 2 == 0), ("seasons (22-23, 23-24 | 24-25, 25-26)", lambda r: r[1] <= 20232024)]
    for name, f in splits:
        h = [[r for r in A if f(r)], [r for r in A if not f(r)]]
        for i in (0, 1):
            fit, test = h[i], h[1 - i]
            k0 = min(Ks, key=lambda K: err(fit, K, 0))
            best = min(((err(fit, K, lam), K, lam) for K in Ks for lam in lams))
            e_now, e_k0, e_new = err(test, 120, 0), err(test, k0, 0), err(test, best[1], best[2])
            print(f"  {name}, fit half {i + 1} (n {len(fit)}) -> test (n {len(test)}): today (K 120) {e_now:.3f}; "
                  f"league prior K {k0} {e_k0:.3f}; EDGE prior K {best[1]} lambda {best[2]} {e_new:.3f} "
                  f"({e_new / e_now:.3f} of today, {e_new / e_k0:.3f} of tuned)")
    KK = (60, 120, 200, 300, 400, 600, 800, 1000, 1500)
    print(f"  all rows, goal error by K {KK}:")
    for lam in lams:
        print(f"    lambda {lam}: " + ", ".join(f"{err(A, K, lam):.3f}" for K in KK))
    for name, f in splits:
        for half in (True, False):
            sub = [r for r in A if f(r) == half]
            print(f"    {name} half {'1' if half else '2'}, lambda 0, relative to K 120: " + ", ".join(f"{K} {err(sub, K, 0) / err(sub, 120, 0):.3f}" for K in KK))

    # ---------------------------------------------------------------- B. next-season scoring
    C = AW.engine_consts()
    W = C["W"]

    def val(ln):
        return AW.GAMES * sum(W[k] * ln[k] for k in AW.CATS)

    stats = {"G": lambda x, pos: x["g"] / x["gp"], "A": lambda x, pos: x["a"] / x["gp"],
             "Pts": lambda x, pos: x["pts"] / x["gp"], "SOG": lambda x, pos: x["sog"] / x["gp"],
             "Value/82": lambda x, pos: val(AW.line(x, pos))}
    feats = ["OZ share", "HD SOG/GP", "bursts/GP", "top speed", "hardest shot", "miles/GP"]
    Brows = []
    for pid, by in sk_all.items():
        pos = pos_of(pid)
        if not pos:
            continue
        for t in TARGETS:
            z, x1 = by.get(t), by.get(prev(t))
            r = edge.get(prev(t), {}).get(pid)
            if not z or not x1 or z["gp"] < 20 or x1["gp"] < 40 or not r or r[GP_] < 20:
                continue
            if any(r[i] is None for i in (SPD, B20, SHOT, OZ, HD, DIST)):
                continue
            gp1 = r[GP_]
            f = [r[OZ], r[HD] / gp1, r[B20] / gp1, r[SPD], r[SHOT], r[DIST] / gp1]
            base = {}
            for name, fn in list(stats.items()) + [("TOI", lambda x, pos: x["toi"] / x["gp"] if x.get("toi") else None)]:
                num = den = 0.0
                for wt, ss in ((5, prev(t)), (4, prev(t, 2)), (3, prev(t, 3))):
                    y = by.get(ss)
                    if y and y["gp"] > 0:
                        v = fn(y, pos)
                        if v is None:
                            continue
                        num += wt * y["gp"] * v
                        den += wt * y["gp"]
                base[name] = num / den if den else 0
            age = B.age_on(bio[pid]["dob"], f"{prev(t) // 10000}-12-31")
            Brows.append({"pid": pid, "t": t, "pos": pos, "age": age, "w": z["gp"], "f": f, "base": base,
                          "y": {k: fn(z, pos) for k, fn in stats.items()}})
    print(f"\nB. next-season scoring: {len(Brows)} player-seasons (F {sum(r['pos'] == 'F' for r in Brows)}, "
          f"D {sum(r['pos'] == 'D' for r in Brows)})")

    def design(rows, stat, extra, toi=False):
        X = [[1.0, r["base"][stat], r["age"] - 27, (r["age"] - 27) ** 2] + ([r["base"]["TOI"]] if toi else [])
             + [r["f"][i] for i in extra] for r in rows]
        return np.array(X, float)

    def fit_eval(fit, test, stat, extra, toi=False):
        Xf, Xt = design(fit, stat, extra, toi), design(test, stat, extra, toi)
        yf = np.array([r["y"][stat] for r in fit]); yt = np.array([r["y"][stat] for r in test])
        wf = np.sqrt([r["w"] for r in fit]); wt = np.array([r["w"] for r in test], float)
        mu, sd = Xf[:, 1:].mean(0), Xf[:, 1:].std(0) + 1e-12
        Xf[:, 1:] = (Xf[:, 1:] - mu) / sd
        Xt[:, 1:] = (Xt[:, 1:] - mu) / sd
        b = np.linalg.lstsq(Xf * wf[:, None], yf * wf, rcond=None)[0]
        return float(np.sum(wt * (Xt @ b - yt) ** 2) / wt.sum()), b

    allx = list(range(len(feats)))
    bsplits = [("players", lambda r: r["pid"] % 2 == 0), ("seasons", lambda r: r["t"] <= 20232024)]
    summary = defaultdict(list)
    for pos in ("F", "D"):
        rows = [r for r in Brows if r["pos"] == pos]
        print(f"\n  {pos} (n {len(rows)}): held-out error with EDGE / without (below 1 = EDGE helps), both halves of each split")
        for stat in stats:
            line = []
            for sname, f in bsplits:
                h = [[r for r in rows if f(r)], [r for r in rows if not f(r)]]
                for i in (0, 1):
                    e0, _ = fit_eval(h[i], h[1 - i], stat, [])
                    e1, b = fit_eval(h[i], h[1 - i], stat, allx)
                    et0, _ = fit_eval(h[i], h[1 - i], stat, [], toi=True)
                    et1, _ = fit_eval(h[i], h[1 - i], stat, allx, toi=True)
                    one = [fit_eval(h[i], h[1 - i], stat, [j])[0] / e0 for j in allx]
                    summary[(pos, stat)].append((e1 / e0, et1 / et0, one))
                    line.append(f"{sname}{i + 1} {e1 / e0:.3f} (with TOI {et1 / et0:.3f})")
            print(f"    {stat:9s} " + "  ".join(line))
        for stat in stats:
            ones = np.array([s[2] for s in summary[(pos, stat)]])
            print(f"    {stat:9s} one at a time (mean of 4, worst): " + "  ".join(
                f"{feats[j]} {ones[:, j].mean():.3f}/{ones[:, j].max():.3f}" for j in allx))
    # coefficients on all rows, for the record (standardized features, per-game units of the stat)
    for pos in ("F", "D"):
        rows = [r for r in Brows if r["pos"] == pos]
        for stat in ("G", "Pts", "Value/82"):
            _, b = fit_eval(rows, rows, stat, allx)
            print(f"  {pos} {stat:9s} coefficients (per 1 SD): marcel {b[1]:+.4f}, age {b[2]:+.4f}, age^2 {b[3]:+.4f}, "
                  + ", ".join(f"{feats[j]} {b[4 + j]:+.4f}" for j in allx))
    # by age: does speed say anything about the veterans' decline? (value per 82, residual of the base model)
    for pos in ("F", "D"):
        rows = [r for r in Brows if r["pos"] == pos]
        _, b = fit_eval(rows, rows, "Value/82", [])
        X = design(rows, "Value/82", [])
        mu, sd = X[:, 1:].mean(0), X[:, 1:].std(0) + 1e-12
        X[:, 1:] = (X[:, 1:] - mu) / sd
        res = np.array([r["y"]["Value/82"] for r in rows]) - X @ b
        for lo, hi in ((18, 26), (26, 30), (30, 45)):
            idx = [k for k, r in enumerate(rows) if lo <= r["age"] < hi]
            if len(idx) < 30:
                continue
            for j, nm in ((3, "top speed"), (2, "bursts/GP")):
                v = np.array([rows[k]["f"][j] for k in idx])
                c = np.corrcoef(v, res[idx])[0, 1]
                print(f"  {pos} age {lo}-{hi - 1}: n {len(idx)}, correlation of {nm} with next-season value left over "
                      f"after the base model {c:+.3f}")


if __name__ == "__main__":
    main()
