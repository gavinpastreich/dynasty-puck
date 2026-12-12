"""Weekly matchup calibration: how the category model's spreads compare with what happened.
   python tools/research/calib_weeks.py calib_weeks.json        (from tools/research/calib_weeks.js)
For each counting category: z = (actual A-B difference - model mean difference) / model sd; a well-calibrated model has
mean ~0 and variance ~1. Per team-week residuals give the correlation between categories (the sim draws them
independently). Then: matchup log loss and Brier for the current sim and for variance multipliers / a shared factor,
week by week out of sample (leave one week out)."""
import json, math, random, sys
from statistics import mean, pstdev

D = json.load(open(sys.argv[1] if len(sys.argv) > 1 else "calib_weeks.json"))
C, R = D["cats"], D["rows"]
MIN = D["minGP"]
NC = len(C)
COUNT = [i for i, c in enumerate(C) if not c["ratio"] and c["grp"] != "G"]   # skater counting cats
print(f"{len(R)} matchups, weeks {min(r['n'] for r in R)}-{max(r['n'] for r in R)}")

def z_stats(side):
    print(f"\n== {side} lineups: z = (actual diff - model diff) / model sd ==")
    print(f"{'cat':5} {'n':>3} {'mean z':>7} {'var z':>6} {'var a':>6} {'var b':>6}")
    out = {}
    for c in range(NC):
        zs, za = [], []
        for r in R:
            A, B = r["A"][side], r["B"][side]
            xa, xb = r["va_"][c], r["vb_"][c]
            if xa is None or xb is None or A["mu"][c] is None or B["mu"][c] is None: continue
            if C[c]["grp"] == "G" and (A["ggp"] < MIN or B["ggp"] < MIN): continue
            sd = math.sqrt(max(1e-9, A["va"][c] + B["va"][c]))
            zs.append(((xa - xb) - (A["mu"][c] - B["mu"][c])) / sd)
            za.append((xa - A["mu"][c]) / math.sqrt(max(1e-9, A["va"][c])))
            za.append((xb - B["mu"][c]) / math.sqrt(max(1e-9, B["va"][c])))
        if not zs: continue
        v = pstdev(zs) ** 2 + mean(zs) ** 2
        out[c] = v
        print(f"{C[c]['l']:5} {len(zs):3d} {mean(zs):7.2f} {v:6.2f} {pstdev(za)**2 + mean(za)**2:6.2f} {mean(za):6.2f}")
    return out

def team_resid(side):
    """per team-week standardized residuals, skater counting cats"""
    res = []
    for r in R:
        for X, act in ((r["A"][side], r["va_"]), (r["B"][side], r["vb_"])):
            res.append([(act[c] - X["mu"][c]) / math.sqrt(max(1e-9, X["va"][c])) for c in COUNT])
    return res

def corr(res):
    k = len(res[0]); m = [mean(x[i] for x in res) for i in range(k)]; s = [pstdev([x[i] for x in res]) for i in range(k)]
    M = [[mean((x[i] - m[i]) * (x[j] - m[j]) for x in res) / (s[i] * s[j]) for j in range(k)] for i in range(k)]
    return M

def phi(x): return 0.5 * (1 + math.erf(x / math.sqrt(2)))

def sim(A, B, n, mult, shared, rng, gshared=0.0):
    """matchup W/T/L by simulation: per category variance x mult[c]; a shared normal factor per team (fraction `shared`
    of each skater counting category's variance) so a team's counting stats move together; goalie cats as the engine"""
    win = tie = 0
    cA = [sum(A["gpmf"][:i + 1]) for i in range(len(A["gpmf"]))]; cB = [sum(B["gpmf"][:i + 1]) for i in range(len(B["gpmf"]))]
    def draw(X, cd):
        u = rng.random(); g = 0
        while g < len(cd) - 1 and u > cd[g]: g += 1
        f = rng.gauss(0, 1); fg = rng.gauss(0, 1)
        v = [0.0] * NC
        for c in range(NC):
            mu, va = X["mu"][c], X["va"][c] * mult[c]
            if mu is None: v[c] = None; continue
            if c in COUNT:
                sh = shared
                v[c] = mu + math.sqrt(va * sh) * f + math.sqrt(va * (1 - sh)) * rng.gauss(0, 1)
            else:
                sc = g / X["ggp"] if X["ggp"] > 0 else 0
                if c in (11, 14): v[c] = mu * sc + math.sqrt(va * max(sc, 0)) * (math.sqrt(gshared) * fg + math.sqrt(1 - gshared) * rng.gauss(0, 1)) if g else 0
                else: v[c] = mu + math.sqrt(va) * (math.sqrt(gshared) * fg + math.sqrt(1 - gshared) * rng.gauss(0, 1)) if g else None
            if v[c] is not None and C[c]["k"] not in ("GAA", "SV", "Cor"): v[c] = max(0, round(v[c]))
        return v, g
    for _ in range(n):
        (x, ga), (y, gb) = draw(A, cA), draw(B, cB)
        wa = wb = 0; fa, fb = ga < MIN, gb < MIN
        for c in range(NC):
            if C[c]["grp"] == "G" and (fa or fb):
                if not (fa and fb): wb += fa; wa += fb
                continue
            if x[c] is None or y[c] is None or x[c] == y[c]: continue
            if (x[c] < y[c]) if C[c]["low"] else (x[c] > y[c]): wa += 1
            else: wb += 1
        win += wa > wb; tie += wa == wb
    return win / n, tie / n

def score(side, mult, shared, n=1500, gshared=0.0):
    rng = random.Random(7); ll = br = 0
    for r in R:
        w, t = sim(r["A"][side], r["B"][side], n, mult, shared, rng, gshared)
        p = min(0.995, max(0.005, w + t / 2))
        y = 1 if r["sa"]["W"] > r["sb"]["W"] else 0 if r["sa"]["W"] < r["sb"]["W"] else 0.5
        ll -= y * math.log(p) + (1 - y) * math.log(1 - p); br += (p - y) ** 2
    return ll / len(R), br / len(R)

if __name__ == "__main__":
    for side in ("act", "opt"):
        z_stats(side)
    res = team_resid("act")
    M = corr(res)
    print("\n== correlation of team-week residuals (locked lineups), skater counting cats ==")
    print("      " + " ".join(f"{C[c]['l']:>5}" for c in COUNT))
    for i, c in enumerate(COUNT): print(f"{C[c]['l']:5} " + " ".join(f"{M[i][j]:5.2f}" for j in range(len(COUNT))))
    off = [M[i][j] for i in range(len(COUNT)) for j in range(len(COUNT)) if i < j]
    print("mean off-diagonal correlation", round(mean(off), 3))


# ---------------------------------------------------------------- fitted fixes, scored week by week out of sample
import numpy as np

def fit(rows, side="act", shrink=20):
    """variance multipliers per category (var of the diff z, shrunk toward 1 with `shrink` pseudo-matchups) and one-factor
    loadings for the skater counting cats (principal-axis factoring of the team-week residual correlations)"""
    mult = [1.0] * NC
    for c in range(NC):
        zs = []
        for r in rows:
            A, B = r["A"][side], r["B"][side]
            if r["va_"][c] is None or r["vb_"][c] is None or A["mu"][c] is None or B["mu"][c] is None: continue
            if C[c]["grp"] == "G" and (A["ggp"] < MIN or B["ggp"] < MIN): continue
            zs.append(((r["va_"][c] - r["vb_"][c]) - (A["mu"][c] - B["mu"][c])) / math.sqrt(max(1e-9, A["va"][c] + B["va"][c])))
        if zs: mult[c] = (sum(z * z for z in zs) + shrink) / (len(zs) + shrink)
    # residuals after removing each team-week's mean bias (both teams share a league-wide scoring level)
    res = []
    for r in rows:
        for X, act in ((r["A"][side], r["va_"]), (r["B"][side], r["vb_"])):
            res.append([(act[c] - X["mu"][c]) / math.sqrt(max(1e-9, X["va"][c] * mult[c])) for c in COUNT])
    Rm = np.corrcoef(np.array(res).T)
    h = np.max(np.abs(Rm - np.eye(len(COUNT))), axis=1)
    for _ in range(50):
        Rr = Rm.copy(); np.fill_diagonal(Rr, h)
        w, V = np.linalg.eigh(Rr); lam = V[:, -1] * math.sqrt(max(w[-1], 0))
        if lam.sum() < 0: lam = -lam
        h = np.clip(lam ** 2, 0, 0.95)
    lam = np.clip(lam, 0, 0.95)
    return mult, {c: float(lam[i]) for i, c in enumerate(COUNT)}

def sim2(A, B, n, mult, lam, rng):
    win = tie = 0
    cA = np.cumsum(A["gpmf"]); cB = np.cumsum(B["gpmf"])
    def draw(X, cd):
        u = rng.random(); g = int(np.searchsorted(cd, u)); g = min(g, len(cd) - 1)
        f = rng.gauss(0, 1); v = [0.0] * NC
        for c in range(NC):
            mu = X["mu"][c]
            if mu is None: v[c] = None; continue
            sd = math.sqrt(X["va"][c] * mult[c])
            if c == 3: continue
            if c in COUNT:
                l = lam.get(c, 0.0)
                v[c] = mu + sd * (l * f + math.sqrt(1 - l * l) * rng.gauss(0, 1))
            else:
                sc = g / X["ggp"] if X["ggp"] > 0 else 0
                if not g: v[c] = 0 if c in (11, 14) else None; continue
                v[c] = mu * sc + math.sqrt(X["va"][c] * mult[c] * sc) * rng.gauss(0, 1) if c in (11, 14) else mu + sd * rng.gauss(0, 1)
            if C[c]["k"] not in ("GAA", "SV", "Cor"): v[c] = max(0, round(v[c]))
        v[3] = 2 * v[1] + v[2]
        return v, g
    for _ in range(n):
        (x, ga), (y, gb) = draw(A, cA), draw(B, cB)
        wa = wb = 0; fa, fb = ga < MIN, gb < MIN
        for c in range(NC):
            if C[c]["grp"] == "G" and (fa or fb):
                if not (fa and fb): wb += fa; wa += fb
                continue
            if x[c] is None or y[c] is None or x[c] == y[c]: continue
            if (x[c] < y[c]) if C[c]["low"] else (x[c] > y[c]): wa += 1
            else: wb += 1
        win += wa > wb; tie += wa == wb
    return win / n, tie / n

def evaluate(side="act", mode="lowo", n=1500):
    weeks = sorted(set(r["n"] for r in R)); rng = random.Random(11)
    out = {"base": [0, 0], "mult": [0, 0], "mult+factor": [0, 0]}
    calib = {k: [] for k in out}
    for wk in weeks:
        train = [r for r in R if r["n"] != wk] if mode == "lowo" else R
        mult, lam = fit(train, side)
        for r in (x for x in R if x["n"] == wk):
            y = 1 if r["sa"]["W"] > r["sb"]["W"] else 0 if r["sa"]["W"] < r["sb"]["W"] else 0.5
            for k, (m, l) in {"base": ([1.0] * NC, {}), "mult": (mult, {}), "mult+factor": (mult, lam)}.items():
                w, t = sim2(r["A"][side], r["B"][side], n, m, l, rng)
                p = min(0.995, max(0.005, w + t / 2))
                out[k][0] -= y * math.log(p) + (1 - y) * math.log(1 - p); out[k][1] += (p - y) ** 2
                calib[k].append((max(p, 1 - p), y if p >= 0.5 else 1 - y))
    for k in out:
        cs = calib[k]; exp = sum(c[0] for c in cs); act = sum(c[1] for c in cs)
        print(f"{side} {k:12} log loss {out[k][0] / len(R):.4f}  Brier {out[k][1] / len(R):.4f}  favorites: expected {exp:.1f} won {act:.1f} of {len(cs)}")
    m, l = fit(R, side)
    print("multipliers (all weeks):", {C[c]["l"]: round(m[c], 2) for c in range(NC)})
    print("loadings (all weeks):", {C[c]["l"]: round(v, 2) for c, v in l.items()})

if __name__ == "__main__" and "--fit" in sys.argv:
    evaluate("act"); evaluate("opt")
