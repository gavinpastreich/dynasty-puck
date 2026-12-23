"""Today's projection rules as they would have stood at each week's lineup lock, for tools/research/calib_weeks.js --asof.

The nights before December 12 were built with older rules (other blend weights, no pull toward the average, no opponent
factors, an older availability). To judge today's model on every finished week, this rebuilds its inputs from what was
known the night before each lock (tools/research/asof.py: game logs, preseason projections):
  rates  per-game rates {nhl id: [10 skater categories] or [W, GAA, SV%, SHO]}
  av     availability evidence {nhl id: [games played, team games, weight of the preseason share, that share]}
         (weekly weights as AV_SK / AV_G in the build; the lineup term is added in calib_weeks.js from that night's lines)
  al     long-run share {nhl id: share} (day-to-day weeks left out too)
  opp    opponent factors {NHL team: {SOG, Hit, Blk, G, SF, GF, W}}; last season's part is worked back out of tonight's
         published factors (data/league.js) and this season's games

    python tools/research/asof_weeks.py out.json [--cfg '{"k":{"PtD":40}}']     --cfg: settings laid over asof.CFG
"""
import copy
import datetime as dt
import json
import os
import sys
from collections import defaultdict

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import asof as A  # noqa: E402
B = A.B


def team_games(D):
    """{day: [(team, opp, {shots, hits, blocks, goals, win}), ...]} one row per team per game day, from the game logs"""
    gl, out = os.path.join(B.RAW, "gamelog"), {}
    for f in sorted(os.listdir(gl)):
        x = json.load(open(os.path.join(gl, f), encoding="utf-8"))
        t = defaultdict(lambda: [0, 0, 0, 0, 0, ""])
        for r in x["s"].values():
            q = t[r[0]]; q[0] += r[6]; q[1] += r[8]; q[2] += r[9]; q[3] += r[3]; q[5] = r[1]
        for r in x["g"].values():
            t[r[0]][4] += r[4]; t[r[0]][3] += 0
        out[D.day(f[:10])] = {k: v for k, v in t.items()}
    return out


IX = {"shots": 0, "hits": 1, "blockedShots": 2, "goals": 3, "wins": 4}


def opp_raw(TG, cut):
    n, f, a, tot = defaultdict(int), defaultdict(lambda: np.zeros(5)), defaultdict(lambda: np.zeros(5)), np.zeros(5)
    for d, ts in TG.items():
        if d >= cut:
            continue
        for t, v in ts.items():
            o = ts.get(v[5])
            if not o:
                continue
            n[t] += 1; f[t] += np.array(v[:5], float); a[t] += np.array(o[:5], float); tot += np.array(v[:5], float)
    return n, f, a, tot / max(1, sum(n.values()))


def opp_factors(TG, cut, prior):
    n, f, a, lg = opp_raw(TG, cut)
    out = {}
    for t in prior:
        out[t] = {}
        for k, (side, stat, K, W) in B.OPP_FACTORS.items():
            s = (a if side == "against" else f)[t][IX[stat]] / lg[IX[stat]] if n[t] and lg[IX[stat]] else 0.0
            out[t][k] = round(float((s + K * prior[t][k]) / (n[t] + K)), 4)
    return out


def opp_prior(TG, cut, pub):
    """last season's part of the published factors: prior = (factor x (n + K) - this season's sum of ratios) / K"""
    n, f, a, lg = opp_raw(TG, cut)
    return {t: {k: ((pub[t][k] * (n[t] + K)) - (a if side == "against" else f)[t][IX[stat]] / lg[IX[stat]]) / K
                for k, (side, stat, K, W) in B.OPP_FACTORS.items()} for t in pub}


class Avail:
    """availability() in tools/build_data.py for any past night, from raw/<season>/avail and the game logs"""

    def __init__(self, D):
        self.D = D
        W = json.load(open(os.path.join(B.AV_DIR, "weeks.json"), encoding="utf-8"))
        self.wk = [(w["n"], D.day(w["start"]), D.day(w["end"]) + 1) for w in A.weeks()]
        inj = json.load(open(os.path.join(B.AV_DIR, "injury_days.json"), encoding="utf-8"))
        P = {p["id"]: dict(p, kind="G" if p["pos"] == "G" else "S") for p in D.S + D.G}
        find = B.dfo_matcher(P)
        self.hurt, self.dtd = defaultdict(lambda: defaultdict(set)), defaultdict(lambda: defaultdict(set))
        self.listed = defaultdict(dict)        # day -> {nhl id: status}
        who = {}
        for day, items in inj.items():
            d = D.day(day)
            w = next((n for n, s, e in self.wk if s <= d < e), None)
            for it in items:
                key = (it[1], it[0], it[3] if len(it) > 3 else "")
                if key not in who:
                    p = find(it[1], it[0], key[2] or None)
                    who[key] = p["nhl"] if p else None
                if who[key]:
                    self.listed[d][who[key]] = it[2]
                    if w:
                        if B._inj_out(it[2]):
                            self.hurt[who[key]][w].add(d)
                        elif B._inj_dtd(it[2]):
                            self.dtd[who[key]][w].add(d)
        self.tg = defaultdict(set)              # team -> game days
        for (kind, i, d), t in D.team.items():
            self.tg[t].add(d)
        self.TW = {t: {n: sum(1 for d in ds if s <= d < e) for n, s, e in self.wk} for t, ds in self.tg.items()}

    def at(self, cut, goalie, P=None):
        """{nhl id: [num, den, k, a0, num without day-to-day weeks, den, team]} with games before day cut"""
        D, out = self.D, {}
        P = P or (B.AV_G if goalie else B.AV_SK)
        X, L, pre = (D.gk, D.G, D.preGPg) if goalie else (D.sk, D.S, D.preGP)
        wks = [w for w in self.wk if w[1] < cut]
        for i, p in enumerate(L):
            nid, team = p["nhl"], p.get("nt") or p.get("t")
            if team not in self.TW:
                continue
            num = den = n2 = d2 = 0.0
            for j, (n, s, e) in enumerate(wks):
                e = min(e, cut)
                ds = [d for d in range(s, e) if X[i, d, 0]] if s < X.shape[1] else []
                ts = {D.team[("g" if goalie else "s", i, d)] for d in ds}
                t = ts.pop() if len(ts) == 1 else team
                tgm = sum(1 for d in self.tg[t] if s <= d < e)
                if not tgm:
                    continue
                g = min(len(ds), tgm)
                if g < tgm and any(x < cut for x in self.hurt[nid].get(n, ())):
                    continue
                wt = P["lam"] ** (len(wks) - 1 - j)
                num += wt * g; den += wt * tgm
                if goalie or not (g < tgm and any(x < cut for x in self.dtd[nid].get(n, ()))):
                    n2 += wt * g; d2 += wt * tgm
            a0 = min(1.0, pre[i] / B.NHL_GAMES)
            out[nid] = [num, den, P["k"], a0, n2, d2, team]
        return out


def over(cfg, x):
    """settings x laid over cfg (nested dicts merge)"""
    c = copy.deepcopy(cfg)
    for k, v in (x or {}).items():
        c[k] = {**c[k], **v} if isinstance(v, dict) and isinstance(c.get(k), dict) else v
    return c


def main():
    out = next((a for a in sys.argv[1:] if not a.startswith("--") and not a.startswith("{")), "asof_weeks.json")
    cfg = A.CFG
    if "--cfg" in sys.argv:
        cfg = over(cfg, json.loads(sys.argv[sys.argv.index("--cfg") + 1]))
    D = A.Data()
    TG = team_games(D)
    pub = A.js("nhl")["opp"]["t"]
    prior = opp_prior(TG, (D.last - D.day0).days + 1, {t: {k: v[k] for k in B.OPP_FACTORS} for t, v in pub.items()})
    AV = Avail(D)
    res = {}
    for n, s, e in AV.wk:
        if s > (D.last - D.day0).days + 1:
            break
        r = {"rates": {}, "av": {}, "al": {}, "opp": opp_factors(TG, s, prior)}
        if s > 0:
            R, G = D.skater_rates(s, cfg), D.goalie_rates(s, cfg)
        else:   # before the first game: the preseason projection
            R, G = D.pre, D.preg
        for i, p in enumerate(D.S):
            r["rates"][p["nhl"]] = [round(float(x), 5) for x in R[i]]
        for i, p in enumerate(D.G):
            r["rates"][p["nhl"]] = [round(float(x), 5) for x in G[i]]
        for gl in (False, True):
            for nid, v in AV.at(s, gl).items():
                r["av"][nid] = [round(x, 4) for x in v[:4]]
                r["al"][nid] = round((v[2] * v[3] + v[4]) / (v[2] + v[5]), 4)
        res[n] = r
    json.dump(res, open(out, "w"))
    print(f"weeks {min(res)}-{max(res)} -> {out}")
    # check: tonight's availability and opponent factors against the published ones
    cut = (D.last - D.day0).days + 1
    a = AV.at(cut, False)
    df = [abs((v[2] * v[3] + v[0] + (1 if (p.get("dep") or {}).get("ln") else 0)) / (v[2] + v[1] + 1) - p["av"]) for p in D.S
          for v in [a.get(p["nhl"])] if v and p.get("av") is not None and p.get("gm") and not p.get("inj")]
    a = AV.at(cut, True)
    dg = [abs((v[2] * v[3] + v[0]) / (v[2] + v[1]) - p["av"]) for p in D.G for v in [a.get(p["nhl"])] if v and p.get("av") is not None and p.get("gm")]
    print(f"check against the published availability (owned, healthy): skaters mean |diff| {np.mean(df):.4f} (n {len(df)}, worst {max(df):.3f}), goalies {np.mean(dg):.4f} (n {len(dg)}, worst {max(dg):.3f})")


if __name__ == "__main__":
    main()
