"""A regular who plays under 20 games in a season: what does he give the season after, and the one after that? Backtest for
E.SHORT in assets/js/engine.js (his later seasons used to count for nothing: Igor Shesterkin, 5 games, 0.0 a season for good).

Ten NHL seasons (raw/nhl-history + the nightly bulk reports, 2016-17 to 2025-26), skaters with half the games or more in one season and
under 20 of 82 in the next. Goalies: node tools/research/goalie_keep.js --short.
  real   his value above a replacement (age_war.py's) times his share of the games, 0 if below or if he was gone
  model  the normal later path (E.laterGames, E.ageWar) from his level in the one or two seasons before, asked after 40 team games
  rule   that path times a share that goes by age: all of it up to `full`, nothing from `none` on
Past seasons have no injury lists: the hurt, the retired and the ones nobody wanted are all in here.

    python tools/research/short_season.py        (needs the NHL stats cache in tools/cache, or network)
"""
import os
import re

import numpy as np

import age_war as A

B = A.B
LEN = {20192020: 70, 20202021: 56}
ROOT = A.ROOT


def main():
    C = A.engine_consts(); W, AGE = C["W"], C["AGE"]
    js = open(os.path.join(ROOT, "assets", "js", "engine.js"), encoding="utf-8").read()
    full, none = map(int, re.search(r"E\.SHORT = \{.*?full: (\d+), none: (\d+)", js).groups())
    sk, _, bio, seasons = B.merged_history(*B.nhl_history())
    pos = lambda p: None if not (bio.get(p) or {}).get("dob") or bio[p].get("pos") in (None, "G") else "D" if bio[p]["pos"] == "D" else "F"
    val = lambda x, q: A.GAMES * sum(W[k] * v for k, v in A.line(x, q).items())
    share = lambda p, s: min(1.0, sk[p].get(s, {"gp": 0})["gp"] / LEN.get(s, 82))
    rep = {}
    for s in seasons:
        for q in "FD":
            pool = sorted((by[s] for p, by in sk.items() if s in by and by[s]["gp"] >= 20 and pos(p) == q), key=lambda x: -val(x, q) * x["gp"])
            rep[s, q] = np.mean([val(x, q) for x in pool[A.N_START[q]:A.N_START[q] + A.N_REPL]])
    rows = []   # player, season, age, seasons ahead, real, model, share of the games
    for p, by in sk.items():
        q = pos(p)
        for i in range(1, len(seasons) - 1) if q else ():
            s, was, c = seasons[i], share(p, seasons[i - 1]), share(p, seasons[i])
            if was < 0.5 or c >= 20 / 82:
                continue
            two = [(w, by[seasons[j]], seasons[j]) for w, j in ((5, i - 1), (4, i - 2)) if j >= 0 and by.get(seasons[j], {"gp": 0})["gp"] >= 10]
            level = sum(w * x["gp"] * (val(x, q) - rep[t, q]) for w, x, t in two) / sum(w * x["gp"] for w, x, t in two)
            age, was2 = B.age_on(bio[p]["dob"], f"{s // 10000}-12-31"), share(p, seasons[i - 2]) if i > 1 else was
            pre = max(0.3, 0.15 + 0.652 * was + 0.156 * was2)              # the stand-in for his preseason share (next_share.py)
            own = 0.2 * max(pre, 0.5) + 0.8 * (40 * pre + min(c * 82, 40)) / 80; part = own / 0.95
            th = 0.3 * (14.7 if q == "F" else 15.5) * part                 # E.AGE_PROD x the replacement's season
            for k in (1, 2):
                if i + k < len(seasons):
                    t = seasons[i + k]; x, h = by.get(t), share(p, t); r = min(1.8, A.age_mult(AGE[q], age - 0.3 + k) / A.age_mult(AGE[q], age - 0.3))
                    rows.append((p, s, age, k, max(0.0, val(x, q) - rep[t, q]) * h if x and x["gp"] >= 10 else 0.0, max(0.0, (level * own + th) * r - th), h))
    D = np.array(rows, dtype=float); pid, yr, age, k, y, m, h = D.T
    fade = lambda a, b: np.clip((b - age) / (b - a), 0, 1) if b > a else (age < b) * 1.0
    w = 0.85 ** k; err = lambda f, i=slice(None): float((w[i] * ((f * m)[i] - y[i]) ** 2).sum() / w[i].sum())
    print(f"{int((k == 1).sum())} skaters; the rule: whole path to {full}, nothing from {none}\n")
    print("age        n   gone next season   games +1  +2   real +1  +2   whole path +1  +2   with the rule +1  +2")
    for a, b in ((18, 26), (26, 30), (30, 34), (34, 60)):
        g = [(age >= a) & (age < b) & (k == j) for j in (1, 2)]; f = fade(full, none) * m
        print(f"{a}-{b - 1}  {g[0].sum():4d}   {(h[g[0]] == 0).mean():16.2f}   " + "   ".join("  ".join(f"{v[i].mean():6.2f}" for i in g) for v in (h, y, m, f)))
    zero, one = np.zeros(len(D)), np.ones(len(D))
    print(f"\nsquared error: nothing {err(zero):.2f}, whole path {err(one):.2f}, half of it {err(one / 2):.2f}, the rule {err(fade(full, none)):.2f}")
    grid = [(a, b) for a in range(24, 35) for b in range(a, 40)]; year = (yr // 10000).astype(int)
    for nm, tr in (("odd seasons", year % 2 == 1), ("even seasons", year % 2 == 0), ("before 2021", year < 2021), ("from 2021", year >= 2021)):
        a = min(grid, key=lambda g: err(fade(*g), tr)); te = ~tr
        print(f"  fitted on {nm} {a}: on the others {err(fade(*a), te):.2f}, the rule {err(fade(full, none), te):.2f}, nothing {err(zero, te):.2f}, whole path {err(one, te):.2f}")
    ids = np.unique(pid); ix = {p: np.where(pid == p)[0] for p in ids}; rng = np.random.default_rng(3); q = []
    for _ in range(1500):
        i = np.concatenate([ix[p] for p in rng.choice(ids, len(ids))]); q.append((err(fade(full, none), i) / err(zero, i), err(fade(full, none), i) / err(one, i)))
    q = np.percentile(q, (5, 95), axis=0)
    print(f"  the rule against nothing x{err(fade(full, none)) / err(zero):.2f} ({q[0][0]:.2f} to {q[1][0]:.2f} over players), against the whole path x{err(fade(full, none)) / err(one):.2f} ({q[0][1]:.2f} to {q[1][1]:.2f})")


if __name__ == "__main__":
    main()
