"""Future seasons: age the WAR, or age the production? Backtest for the dynasty model's age curve.

engine.js projectYears() multiplies this season's WAR (value above replacement) by E.ageMult(age + y) / E.ageMult(age).
WAR = production - replacement, so aging the WAR scales the replacement part too: a young player just under
replacement stays under it however much he improves, and a veteran's decline is only his surplus shrinking. Aging the
production instead (production x the ratio - replacement) adds replacement x (ratio - 1). This checks which predicts
an established skater's value 1-3 seasons ahead, on ten NHL seasons (raw/nhl-history + the nightly bulk reports).

  value per 82 games = sum of the league's category weights (E.W8) x per-game totals (Cor left out: no shot
  attempts in the older seasons), replacement = the average per-game line of the players ranked just past the
  starters by season totals (F 169-196, D 85-112, as E.repl), each season its own.
  base = his per-game line over seasons s, s-1, s-2 (GP-weighted, Marcel weights 5/4/3), established players only
  (60+ GP in s), age on Dec 31 of season s.
  target = his value above replacement in s+k (20+ GP), 0 if he played no NHL games that season (left the league);
  1-19 GP are left out (injured or a cup of coffee). Scored on max(0, .) like the dynasty value.

  form(theta, kappa): ratio = 1 + kappa x (m(a+k)/m(a) - 1); pred = (WAR + theta x R) x ratio - theta x R.
  theta 0 = today's (age the WAR), theta 1 = age the production.

    python tools/research/age_war.py        (needs the NHL stats cache in tools/cache, or network)
"""
import json
import os
import subprocess
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "tools"))
os.environ.setdefault("DP_OFFLINE", "1")
import build_data as B  # noqa: E402

CATS = ["PtD", "G", "A", "GA2", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"]
N_START = {"F": 14 * 12, "D": 14 * 6}
N_REPL = 28
GAMES = 82.0
BASE = os.environ.get("AGE_WAR_BASE", "marcel")   # "last": season s alone (no age bias from older seasons in the base)


def engine_consts():
    js = ("const load=require('%s/tools/test/load.js');load(['data/league.js','data/prospects.js','assets/js/engine.js']);"
          "const E=DP.E;E.init();console.log(JSON.stringify({W:E.W8,AGE:E.AGE}))") % ROOT
    out = subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def age_mult(t, age):
    a = max(18.0, min(40.0, age))
    lo = int(a)
    hi = min(40, lo + 1)
    f = a - lo
    return t[str(lo)] * (1 - f) + t[str(hi)] * f


def line(x, pos):
    """Per-game category line from a season row."""
    gp = x["gp"]
    return {"PtD": x["pts"] / gp if pos == "D" else 0.0, "G": x["g"] / gp, "A": x["a"] / gp,
            "GA2": (2 * x["g"] + x["a"]) / gp, "PIM": x["pim"] / gp, "SOG": x["sog"] / gp, "STP": x["stp"] / gp,
            "Hit": x["hit"] / gp, "Blk": x["blk"] / gp, "Tk": x["tk"] / gp}


def main():
    C = engine_consts()
    W = C["W"]
    sk, gk, bios = B.nhl_history()
    sk_all, _, bio, seasons = B.merged_history(sk, gk, bios)

    def pos_of(pid):
        b = bio.get(pid) or {}
        if b.get("pos") in (None, "G") or not b.get("dob"):
            return None
        return "D" if b["pos"] == "D" else "F"

    def val(ln):
        return GAMES * sum(W[k] * ln[k] for k in CATS)

    # replacement value per season and position
    R = {}
    for s in seasons:
        for pos in ("F", "D"):
            pool = [(pid, by[s]) for pid, by in sk_all.items() if s in by and by[s]["gp"] >= 20 and pos_of(pid) == pos]
            pool.sort(key=lambda t: -val(line(t[1], pos)) * t[1]["gp"] / GAMES)
            rp = pool[N_START[pos]:N_START[pos] + N_REPL]
            R[(s, pos)] = sum(val(line(x, pos)) for _, x in rp) / max(1, len(rp))
    print("replacement value per 82 games:", {f"{s}{p}": round(v, 1) for (s, p), v in sorted(R.items())})

    rows = []   # (k, pos, age, war_base, R_s, m_ratio, target)
    for pid, by in sk_all.items():
        pos = pos_of(pid)
        if not pos:
            continue
        for s in seasons:
            x = by.get(s)
            if not x or x["gp"] < 60 or (s - 20002) not in seasons:
                continue
            num, den = defaultdict(float), 0.0
            for wt, ss in (((5, s), (4, s - 10001), (3, s - 20002)) if BASE == "marcel" else ((1, s),)):
                y = by.get(ss)
                if y and y["gp"] > 0:
                    for k, v in line(y, pos).items():
                        num[k] += wt * y["gp"] * v
                    den += wt * y["gp"]
            base = {k: num[k] / den for k in CATS}
            war = val(base) - R[(s, pos)]
            age = B.age_on(bio[pid]["dob"], f"{s // 10000}-12-31")
            m0 = age_mult(C["AGE"][pos], age)
            for k in (1, 2, 3):
                t = s + 10001 * k
                if t not in seasons:
                    continue
                z = by.get(t)
                if z and 0 < z["gp"] < 20:
                    continue
                tgt = max(0.0, val(line(z, pos)) - R[(t, pos)]) if z and z["gp"] >= 20 else 0.0
                rows.append((k, pos, age, war, R[(s, pos)], age_mult(C["AGE"][pos], age + k) / max(0.2, m0), tgt, s, pid))
    print(f"{len(rows)} player-season pairs (k=1: {sum(r[0] == 1 for r in rows)}, 2: {sum(r[0] == 2 for r in rows)}, "
          f"3: {sum(r[0] == 3 for r in rows)}), dropouts {sum(r[6] == 0 for r in rows)}")

    def pred(r, theta, kappa):
        ratio = 1 + kappa * (min(1.8, r[5]) - 1)
        return max(0.0, (r[3] + theta * r[4]) * ratio - theta * r[4])

    def mse(sub, theta, kappa):
        return sum((pred(r, theta, kappa) - r[6]) ** 2 for r in sub) / max(1, len(sub))

    groups = [("all", lambda r: True), ("age <= 23", lambda r: r[2] < 24), ("24-29", lambda r: 24 <= r[2] < 30),
              ("30+", lambda r: r[2] >= 30), ("F", lambda r: r[1] == "F"), ("D", lambda r: r[1] == "D"),
              ("WAR < 2 now", lambda r: r[3] < 2)]
    thetas = [0, 0.25, 0.5, 0.75, 1.0]
    # one theta for all horizons (today's curve), the horizons weighted as the dynasty value weighs them (0.85^k)
    fine = [i / 20 for i in range(0, 21)]
    wk = {1: 0.85, 2: 0.85 ** 2, 3: 0.85 ** 3}
    by_k = {k: [r for r in rows if r[0] == k] for k in (1, 2, 3)}
    comb = [(sum(wk[k] * mse(by_k[k], t, 1) for k in wk) / sum(wk.values()), t) for t in fine]
    print("\ncombined (k 1-3, weights 0.85^k), kappa 1: " + "  ".join(f"{t:.2f}:{m:.3f}" for m, t in comb))
    tb = min(comb)[1]
    print(f"best theta {tb}; relative to today: " + ", ".join(
        f"k{k} {mse(by_k[k], tb, 1) / mse(by_k[k], 0, 1):.3f}" for k in (1, 2, 3)))
    for k in (1, 2, 3):
        for name, f in groups[1:4] + [("WAR < 2, <= 23", lambda r: r[3] < 2 and r[2] < 24)]:
            g = [r for r in by_k[k] if f(r)]
            if g:
                print(f"  k{k} {name:15s} n={len(g):4d} actual {sum(r[6] for r in g) / len(g):5.2f}  today {sum(pred(r, 0, 1) for r in g) / len(g):5.2f}"
                      f"  theta {tb}: {sum(pred(r, tb, 1) for r in g) / len(g):5.2f}   mse {mse(g, 0, 1):6.2f} -> {mse(g, tb, 1):6.2f}")
    # split halves (seasons before / from 2021-22) as a stability check
    for name, f in (("base season < 2021-22", lambda r: r[7] < 20212022), ("base season >= 2021-22", lambda r: r[7] >= 20212022)):
        sub = [r for r in rows if f(r)]
        cs = [(sum(wk[k] * mse([r for r in sub if r[0] == k], t, 1) for k in wk) / sum(wk.values()), t) for t in fine]
        print(f"  {name}: n={len(sub)}, best theta {min(cs)[1]}")
    for k in (1, 2, 3):
        sub = [r for r in rows if r[0] == k]
        print(f"\n== {k} season(s) ahead ({len(sub)} pairs): mean squared error, kappa 1 (today's curve), by theta")
        for name, f in groups:
            g = [r for r in sub if f(r)]
            print(f"  {name:12s} n={len(g):5d}  " + "  ".join(f"th{t:.2f} {mse(g, t, 1):6.2f}" for t in thetas)
                  + f"   flat (no aging) {mse(g, 0, 0):6.2f}")
        best = min(((mse(sub, t, kp), t, kp) for t in thetas for kp in (0, 0.25, 0.5, 0.75, 1, 1.25, 1.5)))
        print(f"  best over theta x kappa: mse {best[0]:.2f} at theta {best[1]}, kappa {best[2]}")
        # calibration by age band: mean target vs mean prediction
        for name, f in groups[1:4]:
            g = [r for r in sub if f(r)]
            if g:
                print(f"  {name:12s} actual {sum(r[6] for r in g) / len(g):5.2f}  today {sum(pred(r, 0, 1) for r in g) / len(g):5.2f}"
                      f"  production {sum(pred(r, 1, 1) for r in g) / len(g):5.2f}  no aging {sum(pred(r, 0, 0) for r in g) / len(g):5.2f}")


if __name__ == "__main__":
    main()
