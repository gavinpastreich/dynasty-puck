"""A regular who plays 1 to 19 games in a season: what does he give in the six seasons after? Backtest for
E.SHORT in assets/js/engine.js (his later seasons used to count for nothing: Igor Shesterkin, 5 games, 0.0 a season for good).

Ten NHL seasons (raw/nhl-history + the nightly bulk reports, 2016-17 to 2025-26), skaters with half the games or more in one season and
1 to 19 of 82 in the next. Goalies: node tools/research/goalie_keep.js --short. The second tester's own code for both: audit_later.py short.
Until the evening of 2026-12-25 it also counted the 308 of 544 skaters who didn't play a single game (the site has no rates for them, so the rule does nothing), and
looked one and two seasons ahead only. Then it printed: nothing 1.00, the whole path 0.74, the rule of that day (all of it up to 28, nothing from 34) 0.55, x0.55
of nothing's (0.41 to 1.03). With 1 to 19 games and six seasons ahead that rule comes to x0.80, and skaters of 28 to 33 got too much (docs/wip/model-audit.md).
  real   his value above a replacement (age_war.py's) times his share of the games, 0 if below or if he was gone
  model  the normal later path (E.laterGames, E.ageWar) from his level in the one or two seasons before, asked after 40 team games
  rule   that path times a share that goes by age: all of it up to `full`, nothing from `none` on, and from `join` games on it grows into the whole path
Past seasons have no injury lists: the hurt, the retired and the ones nobody wanted are all in here.

    python tools/research/short_season.py        (needs the NHL stats cache in tools/cache, or network)
    python tools/research/short_season.py --few  under 60 games: how the rule meets the whole path at 20 games (E.SHORT.join), and whether
                                                 skaters of 34 and up with 20 to 41 games should lose later seasons as well (no)
"""
import os
import re
import sys

import numpy as np

import age_war as A

B = A.B
LEN = {20192020: 70, 20202021: 56}
ROOT = A.ROOT


def main():
    C = A.engine_consts(); W, AGE = C["W"], C["AGE"]
    js = open(os.path.join(ROOT, "assets", "js", "engine.js"), encoding="utf-8").read()
    join, full, none = map(int, re.search(r"E\.SHORT = \{.*?join: (\d+).*?full: (\d+), none: (\d+)", js).groups())
    sk, _, bio, seasons = B.merged_history(*B.nhl_history())
    pos = lambda p: None if not (bio.get(p) or {}).get("dob") or bio[p].get("pos") in (None, "G") else "D" if bio[p]["pos"] == "D" else "F"
    val = lambda x, q: A.GAMES * sum(W[k] * v for k, v in A.line(x, q).items())
    share = lambda p, s: min(1.0, sk[p].get(s, {"gp": 0})["gp"] / LEN.get(s, 82))
    rep = {}
    for s in seasons:
        for q in "FD":
            pool = sorted((by[s] for p, by in sk.items() if s in by and by[s]["gp"] >= 20 and pos(p) == q), key=lambda x: -val(x, q) * x["gp"])
            rep[s, q] = np.mean([val(x, q) for x in pool[A.N_START[q]:A.N_START[q] + A.N_REPL]])
    rows = []   # player, season, age, seasons ahead, real, model, share of the games, games this season
    for p, by in sk.items():
        q = pos(p)
        for i in range(1, len(seasons) - 1) if q else ():
            s, was, c = seasons[i], share(p, seasons[i - 1]), share(p, seasons[i])
            if was < 0.5 or c >= 20 / 82 or not c:
                continue
            two = [(w, by[seasons[j]], seasons[j]) for w, j in ((5, i - 1), (4, i - 2)) if j >= 0 and by.get(seasons[j], {"gp": 0})["gp"] >= 10]
            level = sum(w * x["gp"] * (val(x, q) - rep[t, q]) for w, x, t in two) / sum(w * x["gp"] for w, x, t in two)
            age, was2 = B.age_on(bio[p]["dob"], f"{s // 10000}-12-31"), share(p, seasons[i - 2]) if i > 1 else was
            pre = max(0.3, 0.15 + 0.652 * was + 0.156 * was2)              # the stand-in for his preseason share (next_share.py)
            own = 0.2 * max(pre, 0.5) + 0.8 * (40 * pre + min(c * 82, 40)) / 80; part = own / 0.95
            th = 0.3 * (14.7 if q == "F" else 15.5) * part                 # E.AGE_PROD x the replacement's season
            for k in range(1, 7):
                if i + k < len(seasons):
                    t = seasons[i + k]; x, h = by.get(t), share(p, t); r = min(1.8, A.age_mult(AGE[q], age - 0.3 + k) / A.age_mult(AGE[q], age - 0.3))
                    rows.append((p, s, age, k, max(0.0, val(x, q) - rep[t, q]) * h if x and x["gp"] >= 10 else 0.0, max(0.0, (level * own + th) * r - th), h, c * 82))
    D = np.array(rows, dtype=float); pid, yr, age, k, y, m, h, g = D.T; grow = np.clip((g - join) / (20 - join), 0, 1)
    fade = lambda a, b: (lambda f: f + (1 - f) * grow)(np.clip((b - age) / (b - a), 0, 1))
    def err(f, i=slice(None)):     # each season ahead the mean of its cases, weighted by the discount
        d, j = ((f * m)[i] - y[i]) ** 2, k[i]; q = [(0.85 ** n, d[j == n].mean()) for n in range(1, 7) if (j == n).any()]
        return float(sum(a * b for a, b in q) / sum(a for a, _ in q))
    print(f"{int((k == 1).sum())} skaters; the rule: whole path to {full}, nothing from {none}\n")
    print("age        n   gone next season   real +1  +2  +4   whole path +1  +2  +4   with the rule +1  +2  +4")
    for a, b in ((18, 26), (26, 28), (28, 31), (31, 34), (34, 60)):
        c = [(age >= a) & (age < b) & (k == j) for j in (1, 2, 4)]; f = fade(full, none) * m
        print(f"{a}-{b - 1}  {c[0].sum():4d}   {(h[c[0]] == 0).mean():16.2f}   " + "   ".join("  ".join(f"{v[i].mean():6.2f}" for i in c) for v in (y, m, f)))
    zero, one = np.zeros(len(D)), np.ones(len(D))
    print(f"\nsquared error: nothing {err(zero):.2f}, whole path {err(one):.2f}, half of it {err(one / 2):.2f}, the rule {err(fade(full, none)):.2f}")
    print("  other ages, error against nothing: " + ", ".join(f"{a}/{b} x{err(fade(a, b)) / err(zero):.3f}" for a, b in ((28, 34), (28, 30), (27, 31), (26, 32), (26, 31), (26, 30))))
    grid = [(a, b) for a in range(24, 35) for b in range(a + 4, 40)]; year = (yr // 10000).astype(int)
    for nm, tr in (("odd seasons", year % 2 == 1), ("even seasons", year % 2 == 0), ("before 2021", year < 2021), ("from 2021", year >= 2021)):
        a = min(grid, key=lambda g: err(fade(*g), tr)); te = ~tr
        print(f"  fitted on {nm} {a}: on the others {err(fade(*a), te):.2f}, the rule {err(fade(full, none), te):.2f}, nothing {err(zero, te):.2f}, whole path {err(one, te):.2f}")
    ids = np.unique(pid); ix = {p: np.where(pid == p)[0] for p in ids}; rng = np.random.default_rng(3); q = []
    for _ in range(1500):
        i = np.concatenate([ix[p] for p in rng.choice(ids, len(ids))]); q.append((err(fade(full, none), i) / err(zero, i), err(fade(full, none), i) / err(one, i)))
    q = np.percentile(q, (5, 95), axis=0)
    print(f"  the rule against nothing x{err(fade(full, none)) / err(zero):.2f} ({q[0][0]:.2f} to {q[1][0]:.2f} over players), against the whole path x{err(fade(full, none)) / err(one):.2f} ({q[0][1]:.2f} to {q[1][1]:.2f})")


def few():
    """Every skater of a season with his level over up to three seasons (5/4/3 by games) and the model's own later path, whatever he played."""
    C = A.engine_consts(); W, AGE = C["W"], C["AGE"]
    js = open(os.path.join(ROOT, "assets", "js", "engine.js"), encoding="utf-8").read(); full, none = map(int, re.search(r"E\.SHORT = \{.*?full: (\d+), none: (\d+)", js).groups())
    sk, _, bio, seasons = B.merged_history(*B.nhl_history())
    pos = lambda p: None if not (bio.get(p) or {}).get("dob") or bio[p].get("pos") in (None, "G") else "D" if bio[p]["pos"] == "D" else "F"
    val = lambda x, q: A.GAMES * sum(W[k] * v for k, v in A.line(x, q).items())
    share = lambda p, s: min(1.0, sk[p].get(s, {"gp": 0})["gp"] / LEN.get(s, 82))
    rep = {}
    for s in seasons:
        for q in "FD":
            pool = sorted((by[s] for p, by in sk.items() if s in by and by[s]["gp"] >= 20 and pos(p) == q), key=lambda x: -val(x, q) * x["gp"])
            rep[s, q] = np.mean([val(x, q) for x in pool[A.N_START[q]:A.N_START[q] + A.N_REPL]])
    rows = []   # player, season, age, seasons ahead, real, model, games of 82, share the season before
    for p, by in sk.items():
        q = pos(p)
        for i in range(1, len(seasons) - 1) if q else ():
            s, was, c = seasons[i], share(p, seasons[i - 1]), share(p, seasons[i]); was2 = share(p, seasons[i - 2]) if i > 1 else was
            three = [(w, by[seasons[j]], seasons[j]) for w, j in ((5, i), (4, i - 1), (3, i - 2)) if j >= 0 and by.get(seasons[j], {"gp": 0})["gp"] >= 10]
            if c >= 60 / 82 or not c or not three:
                continue
            level = sum(w * x["gp"] * (val(x, q) - rep[t, q]) for w, x, t in three) / sum(w * x["gp"] for w, x, t in three)
            age, a0 = B.age_on(bio[p]["dob"], f"{s // 10000}-12-31"), min(1.0, max(0.3, 0.15 + 0.652 * was + 0.156 * was2))
            own = min(1.0, 0.2 * c + 0.8 * (40 * max(a0, min(0.9, c) if level > 0 else 0) + 41 * c) / 81); part = min(1.0, own / 0.95); own = min(own, 0.95)
            th = 0.3 * (14.7 if q == "F" else 15.5) * part
            for k in range(1, 7):
                if i + k < len(seasons):
                    t = seasons[i + k]; x, h = by.get(t), share(p, t); r = min(1.8, A.age_mult(AGE[q], age - 0.3 + k) / max(0.2, A.age_mult(AGE[q], age - 0.3)))
                    rows.append((p, s // 10000, age, k, max(0.0, val(x, q) - rep[t, q]) * h if x and x["gp"] >= 10 else 0.0, max(0.0, (level * own + th) * r - th), c * 82, was))
    pid, yr, age, k, y, m, g, was = np.array(rows, dtype=float).T
    clip, w, one = lambda x: np.clip(x, 0, 1), 0.85 ** k, np.ones(len(y)); reg = was >= 0.5; old = clip((none - age) / (none - full)); ramp = lambda a, b: clip((g - a) / (b - a))
    sse = lambda f, i: float((w[i] * ((f * m)[i] - y[i]) ** 2).sum()); err = lambda f, i: sse(f, i) / w[i].sum(); count = lambda i: int((i & (k == 1)).sum())

    def boot(f, f0, j):
        ids = np.unique(pid[j]); ix = {p: np.where(j & (pid == p))[0] for p in ids}; rng = np.random.default_rng(1)
        q = [(lambda i: sse(f, i) / max(1e-9, sse(f0, i)))(np.concatenate([ix[p] for p in rng.choice(ids, len(ids))])) for _ in range(1000)]
        return f"x{sse(f, j) / sse(f0, j):.2f} ({np.percentile(q, 5):.2f} to {np.percentile(q, 95):.2f})"
    print("under 20 games, squared error: a hard edge at 20, the rule growing into the whole path from `join` games to 20, the whole path")
    for nm, i, f in (("regulars", reg & (g < 20), old), ("the others", ~reg & (g < 20), 0 * one)):
        print(f"  {nm} ({count(i)}): edge {err(f, i):.3f}, " + ", ".join(f"from {a} {err(f + (1 - f) * ramp(a, 20), i):.3f}" for a in (0, 5, 10, 15)) + f", whole {err(one, i):.3f}; from 10 against the edge {boot(f + (1 - f) * ramp(10, 20), f, i)}")
    M = reg & (g >= 20) & (g < 42) & (age >= 34); cut = lambda a, b: 1 - (age >= a) * (1 - ramp(20, b)); best = pid[M][np.argmax(y[M])]
    print(f"\nregulars of 34 and up with 20 to 41 games ({count(M)}, {len(np.unique(pid[M & (m > 0.5) & (k == 1)]))} with a model value over 0.5): real {y[M].mean():.2f}, model {m[M].mean():.2f}")
    for nm, i in (("all", M), ("without the best of them", M & (pid != best)), ("34+, 20 to 59 games", reg & (g >= 20) & (age >= 34))):
        print(f"  {nm}: whole path {err(one, i):.2f}, nothing {err(0 * one, i):.2f}, " + ", ".join(f"growing from 20 to {b} games {err(cut(34, b), i):.2f}" for b in (35, 41, 45, 50)))
    print(f"  growing from 20 to 41 against the whole path, 34+ with 20 to 59 games: {boot(cut(34, 41), one, reg & (g >= 20) & (age >= 34))}")
    J = reg & (g >= 20) & (age >= 28); grid = [(a, b) for a in range(30, 37) for b in (25, 30, 35, 41, 50, 60)]
    for nm, tr in (("odd seasons", yr % 2 == 1), ("even seasons", yr % 2 == 0), ("before 2021", yr < 2021), ("from 2021", yr >= 2021)):
        a = min(grid, key=lambda q: sse(cut(*q), J & tr)); print(f"  fitted on {nm} (from age {a[0]}, up to {a[1]} games), on the others x{sse(cut(*a), J & ~tr) / sse(one, J & ~tr):.2f} of the whole path's error")


if __name__ == "__main__":
    few() if "--few" in sys.argv else main()
