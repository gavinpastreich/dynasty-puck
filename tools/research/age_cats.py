"""Does each category age on its own curve? Backtest for the dynasty model's future seasons.

engine.js ages a skater's whole line with one curve (E.ageMult by position; E.ageWar ages part of the production,
theta 0.3). The Aging Curves page shows that our categories don't all move alike: hits and PIM fall off earlier than
points, blocks hold up. This checks whether giving each category its own strength on the same curve predicts an
established skater's value 1-3 seasons ahead better, on ten NHL seasons (raw/nhl-history + the nightly bulk reports).

  Same setup as age_war.py: value per 82 games = E.W8 x per-game totals (Cor left out), replacement per season and
  position, base = Marcel line (5/4/3) of players with 60+ GP in s, age on Dec 31 of s, target = value above
  replacement in s+k (20+ GP), 0 if he played no NHL games, 1-19 GP left out.

  one curve (today):  pred = P x r - R - (1 - theta) x R x (r - 1),  P = production, r = m(a+k) / m(a)
  by category:        pred = sum_c W_c x_c x r_c - R - (1 - theta) x R x (r - 1),
                      r_c = 1 + kappa_c x (r - 1), kappa split into growth (r > 1) and decline (r < 1)

  kappa_c is fitted on one half of the seasons (base season before / from 2021-22) and scored on the other.

    python tools/research/age_cats.py        (needs the NHL stats cache in tools/cache, or network)
"""
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import age_war as AW  # noqa: E402

B = AW.B
CATS = AW.CATS
THETA = 0.3
KGRID = [i / 4 for i in range(0, 13)]   # 0 .. 3


def main():
    C = AW.engine_consts()
    W = C["W"]
    sk, gk, bios = B.nhl_history()
    sk_all, _, bio, seasons = B.merged_history(sk, gk, bios)

    def pos_of(pid):
        b = bio.get(pid) or {}
        if b.get("pos") in (None, "G") or not b.get("dob"):
            return None
        return "D" if b["pos"] == "D" else "F"

    def val(ln):
        return AW.GAMES * sum(W[k] * ln[k] for k in CATS)

    R = {}
    for s in seasons:
        for pos in ("F", "D"):
            pool = [(pid, by[s]) for pid, by in sk_all.items() if s in by and by[s]["gp"] >= 20 and pos_of(pid) == pos]
            pool.sort(key=lambda t: -val(AW.line(t[1], pos)) * t[1]["gp"] / AW.GAMES)
            rp = pool[AW.N_START[pos]:AW.N_START[pos] + AW.N_REPL]
            R[(s, pos)] = sum(val(AW.line(x, pos)) for _, x in rp) / max(1, len(rp))

    rows = []   # dict per pair
    for pid, by in sk_all.items():
        pos = pos_of(pid)
        if not pos:
            continue
        for s in seasons:
            x = by.get(s)
            if not x or x["gp"] < 60 or (s - 20002) not in seasons:
                continue
            num, den = defaultdict(float), 0.0
            for wt, ss in ((5, s), (4, s - 10001), (3, s - 20002)):
                y = by.get(ss)
                if y and y["gp"] > 0:
                    for k, v in AW.line(y, pos).items():
                        num[k] += wt * y["gp"] * v
                    den += wt * y["gp"]
            base = {k: num[k] / den for k in CATS}
            age = B.age_on(bio[pid]["dob"], f"{s // 10000}-12-31")
            m0 = AW.age_mult(C["AGE"][pos], age)
            for k in (1, 2, 3):
                t = s + 10001 * k
                if t not in seasons:
                    continue
                z = by.get(t)
                if z and 0 < z["gp"] < 20:
                    continue
                surv = bool(z and z["gp"] >= 20)
                tgt = max(0.0, val(AW.line(z, pos)) - R[(t, pos)]) if surv else 0.0
                r = min(1.8, AW.age_mult(C["AGE"][pos], age + k) / max(0.2, m0))
                rows.append({"k": k, "pos": pos, "age": age, "base": base, "R": R[(s, pos)], "r": r, "tgt": tgt, "s": s,
                             "next": AW.line(z, pos) if surv else None, "pid": pid})
    print(f"{len(rows)} player-season pairs; survivors {sum(1 for r in rows if r['next'])}")

    wk = {1: 0.85, 2: 0.85 ** 2, 3: 0.85 ** 3}

    def pred(r, kg, kd):
        rr = r["r"]
        P = 0.0
        for c in CATS:
            kap = (kg if rr > 1 else kd).get(c, 1.0)
            P += W[c] * r["base"][c] * (1 + kap * (rr - 1))
        return max(0.0, AW.GAMES * P - r["R"] - (1 - THETA) * r["R"] * (rr - 1))

    def loss(sub, kg, kd):
        tot = 0.0
        for k, w in wk.items():
            g = [r for r in sub if r["k"] == k]
            tot += w * sum((pred(r, kg, kd) - r["tgt"]) ** 2 for r in g) / max(1, len(g))
        return tot / sum(wk.values())

    one = {c: 1.0 for c in CATS}
    halves = [("early (base < 2021-22)", lambda r: r["s"] < 20212022), ("late (base >= 2021-22)", lambda r: r["s"] >= 20212022)]

    # 1) per-category rates of the survivors: how strongly does each category follow the curve? (no value weights)
    print("\nPer-category fit on the survivors' per-game rates (kappa = strength of the curve; 1 = today):")
    for pos in ("F", "D"):
        for name, f in halves:
            sub = [r for r in rows if r["next"] and r["pos"] == pos and f(r)]
            out = []
            for c in CATS:
                if pos == "F" and c == "PtD":
                    continue
                best = {}
                for side in ("g", "d"):
                    g = [r for r in sub if (r["r"] > 1) == (side == "g") and r["r"] != 1]
                    sc = []
                    for kap in KGRID:
                        e = sum((r["base"][c] * (1 + kap * (r["r"] - 1)) - r["next"][c]) ** 2 for r in g)
                        sc.append((e, kap))
                    best[side] = min(sc)[1]
                out.append(f"{c} {best['g']:.2f}/{best['d']:.2f}")
            print(f"  {pos} {name:24s} growth/decline: " + "  ".join(out))

    # 2) value test: fit kappa_c (growth, decline) on one half by coordinate descent on the value loss, score on the other
    def fit(sub):
        kg, kd = dict(one), dict(one)
        for _ in range(3):
            for c in CATS:
                for d in (kg, kd):
                    best = None
                    for kap in KGRID:
                        d[c] = kap
                        L = loss(sub, kg, kd)
                        if best is None or L < best[0]:
                            best = (L, kap)
                    d[c] = best[1]
        return kg, kd

    print("\nValue 1-3 seasons ahead (weights 0.85^k), held out:")
    fits = []
    for i, (name, f) in enumerate(halves):
        train = [r for r in rows if f(r)]
        test = [r for r in rows if not f(r)]
        kg, kd = fit(train)
        fits.append((kg, kd))
        print(f"  fit on {name}: growth " + " ".join(f"{c}:{kg[c]:.2f}" for c in CATS))
        print(f"  {'':{len(name) + 8}s}decline " + " ".join(f"{c}:{kd[c]:.2f}" for c in CATS))
        print(f"    train {loss(train, one, one):.3f} -> {loss(train, kg, kd):.3f}   test (other half) {loss(test, one, one):.3f} -> {loss(test, kg, kd):.3f}")
    # decline-only: categories fitted for decline, growth kept at today's curve
    print("\nDecline only (growth kept at 1):")
    for name, f in halves:
        train = [r for r in rows if f(r)]
        test = [r for r in rows if not f(r)]
        kd = dict(one)
        for _ in range(3):
            for c in CATS:
                best = None
                for kap in KGRID:
                    kd[c] = kap
                    L = loss(train, one, kd)
                    if best is None or L < best[0]:
                        best = (L, kap)
                kd[c] = best[1]
        print(f"  fit on {name}: " + " ".join(f"{c}:{kd[c]:.2f}" for c in CATS) +
              f"   test {loss(test, one, one):.3f} -> {loss(test, one, kd):.3f}")
    # by age band, on the pooled fit (average of the two halves' kappas), for calibration
    kg = {c: (fits[0][0][c] + fits[1][0][c]) / 2 for c in CATS}
    kd = {c: (fits[0][1][c] + fits[1][1][c]) / 2 for c in CATS}
    print("\nAverage of the two fits, by age band (all seasons):")
    for name, f in (("<= 23", lambda r: r["age"] < 24), ("24-29", lambda r: 24 <= r["age"] < 30), ("30+", lambda r: r["age"] >= 30)):
        for k in (1, 3):
            g = [r for r in rows if f(r) and r["k"] == k]
            print(f"  k{k} {name:6s} n={len(g):4d} actual {sum(r['tgt'] for r in g) / len(g):5.2f}  today {sum(pred(r, one, one) for r in g) / len(g):5.2f}"
                  f"  by category {sum(pred(r, kg, kd) for r in g) / len(g):5.2f}   mse {sum((pred(r, one, one) - r['tgt']) ** 2 for r in g) / len(g):6.2f}"
                  f" -> {sum((pred(r, kg, kd) - r['tgt']) ** 2 for r in g) / len(g):6.2f}")


if __name__ == "__main__":
    main()
