"""The rest-of-season projection as it would have stood on any past day, from stored files only (no network).

A library for the in-season backtests (ros_refit.py, calib_bias.py, goalie_ros.py, mp_goals.py) with a self-check:
    python tools/research/asof.py          rebuild tonight's projection and compare it with the one in data/league.js

It repeats the rate part of season_to_date() in tools/build_data.py (blend with the preseason projection, goals from
shots x normal shooting %, this season's levels, the pull toward the average) from the nightly game logs
(raw/<season>/gamelog), the counted Cor (raw/<season>/cor) and each player's preseason projection (p.pre in
data/league.js), so a setting can be tried on every past date. Settings: a dict like CFG below (today's build).
"""
import datetime as dt
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data as B  # noqa: E402  (only its settings are used)

CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk", "Cor"]
GCATS = ["W", "GAA", "SV", "SHO"]
# today's settings (tools/build_data.py)
CFG = {"k": dict(B.ROS_K), "kG": dict(B.ROS_K_G), "gmix": B.ROS_G_MIX, "sh": B.SH_PRIOR, "s": dict(B.ROS_SHRINK),
       "sG": dict(B.ROS_SHRINK_G), "level": list(B.PROJ_LEVEL), "level_k": B.PROJ_LEVEL_K, "tk_k": B.TK_ENV_K,
       "glevel_k": tuple(B.G_LEVEL_K), "ice": dict(getattr(B, "ROS_ICE", {})),
       "att": getattr(B, "ROS_SOG_ATT", None),   # [share of his real shots, attempts the position's share on net counts]
       "new": getattr(B, "ROS_K_NEW", None),   # [least share of k, NHL games in three seasons for all of it]
       # tested 2026-12-23, not used by the site (goalie_shots.py): GAA from (1 - SV%) x shots faced [games the preseason
       # shots rate counts, his team's weight, share of the change]; share of shutouts that comes from his GAA
       "gsa": None, "sho": 0}


def js(name):
    """One DP.<name>=... line of data/league.js"""
    for line in open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8"):
        if line.startswith("DP." + name + "="):
            return json.loads(line[len(name) + 4:].rstrip().rstrip(";"))


def weeks():
    return [w for w in js("meta")["weeks"] if not w.get("po")]


class Data:
    """Arrays over players x game days. sk[i, d] = [GP, PtD, G, A, PIM, SOG, STP, Hit, Blk, Tk, Cor, TOI, PP TOI];
    gk[i, d] = [GP, W, GA, SA, SHO, minutes, starts]."""

    def __init__(self):
        meta = js("meta")
        self.meta, self.day0 = meta, dt.date.fromisoformat(meta["weeks"][0]["start"])
        P = [p for p in js("players") if p.get("nhl")]
        self.S = [p for p in P if p["pos"] != "G"]
        self.G = [p for p in P if p["pos"] == "G"]
        self.isD = np.array([p["pos"] == "D" for p in self.S])
        si, gi = {str(p["nhl"]): i for i, p in enumerate(self.S)}, {str(p["nhl"]): i for i, p in enumerate(self.G)}
        gl = os.path.join(B.RAW, "gamelog")
        days = sorted(f[:10] for f in os.listdir(gl) if f.endswith(".json"))
        self.last = dt.date.fromisoformat(days[-1])
        n = (self.last - self.day0).days + 1
        self.sk = np.zeros((len(self.S), n, 13))
        self.gk = np.zeros((len(self.G), n, 7))
        self.at = np.zeros((len(self.S), n))            # all shot attempts; days without them (filed before 2026-12-24): attOk False
        self.attOk = np.ones(n, bool)
        self.team = {}                                  # (player row, day) -> team that night
        cm = meta["corModel"]
        # season totals of every NHL skater a day, for the takeaway level
        self.lgday = np.zeros((n, 2))
        # NHL team x day: games, wins, goals against, shots against, minutes (all its goalies)
        tn = {}; self.tm = np.zeros((40, n, 5))
        for ds in days:
            d = (dt.date.fromisoformat(ds) - self.day0).days
            x = json.load(open(os.path.join(gl, ds + ".json"), encoding="utf-8"))
            cf = os.path.join(B.RAW, "cor", ds + ".json")
            cor = {}
            if os.path.exists(cf):
                for g in json.load(open(cf, encoding="utf-8")).values():
                    for pid, v in g["pl"].items():
                        cor[pid] = cor.get(pid, 0) + v
            self.attOk[d] = all(len(r) > 15 for r in x["s"].values())
            for pid, r in x["s"].items():
                self.lgday[d] += [1, r[10]]
                i = si.get(pid)
                if i is None:
                    continue
                c = cor[pid] if pid in cor else cm[0] * r[11] + cm[1] * r[12] + cm[2] * r[13] + cm[3]
                self.sk[i, d] = [1, r[3] + r[4] if self.isD[i] else 0, r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], c, r[14], r[12]]
                self.at[i, d] = r[15] if len(r) > 15 else 0
                self.team[("s", i, d)] = r[0]
            for t in {r[0] for r in x["g"].values()}:
                self.tm[tn.setdefault(t, len(tn)), d, 0] = 1
            for pid, r in x["g"].items():
                self.tm[tn[r[0]], d, 1:] += [r[4], r[5], r[6], r[8]]
                i = gi.get(pid)
                if i is None or not r[8]:
                    continue
                self.gk[i, d] = [1, r[4], r[5], r[6], r[7], r[8], r[3]]
                self.team[("g", i, d)] = r[0]
        self.tn = tn
        # preseason per-game rates (0 = none) and games
        self.preGP = np.array([(p.get("pre") or p["p26"])[0] or 0 for p in self.S], float)
        pre = np.array([[x or 0 for x in (p.get("pre") or p["p26"])[1:11]] for p in self.S], float)
        with np.errstate(all="ignore"):
            self.pre = np.where(self.preGP[:, None] > 0, pre / self.preGP[:, None], np.nan)
        self.pre[~self.isD, 0] = 0
        self.preS = np.array([[x or 0 for x in (p.get("pre") or p["p26"])[1:11]] for p in self.S], float)
        # call-ups with no preseason projection: 70% of an average projected regular at the position
        for d in (True, False):
            r = (self.isD == d) & (self.preGP >= 40)
            self.pre[(self.isD == d) & ~(self.preGP > 0)] = 0.7 * self.pre[r].mean(0)
        self.pre[~self.isD, 0] = 0
        gp = np.array([(p.get("pre") or p["p26"])[0] or 0 for p in self.G], float)
        self.preGPg = gp
        self.preg = np.tile([0.4, 3.1, 0.895, 0.05], (len(self.G), 1))
        for i, p in enumerate(self.G):
            v = p.get("pre") or p["p26"]
            if gp[i]:
                self.preg[i] = [v[1] / gp[i], v[2], v[3] if v[3] <= 1 else v[3] / 1000, v[4] / gp[i]]
        # normal shooting %: goals and shots over the last three seasons, last season's rate by position
        last = B.SEASON_ID - 10001
        lg = {True: [0, 0], False: [0, 0]}
        self.shG, self.shS, self.gp3 = np.zeros(len(self.S)), np.zeros(len(self.S)), np.zeros(len(self.S))
        for i, p in enumerate(self.S):
            for h in p.get("h") or []:
                if h[0] >= B.SEASON_ID - 30003:
                    self.shG[i] += h[2]; self.shS[i] += h[5]; self.gp3[i] += h[1]
                if h[0] == last:
                    lg[self.isD[i]][0] += h[2]; lg[self.isD[i]][1] += h[5]
        self.lgsh = np.where(self.isD, lg[True][0] / lg[True][1], lg[False][0] / lg[False][1])
        self.ref_tk = js("league")["ros"]["tk"].get(str(last)) or 0.2562

    def day(self, iso):
        return (dt.date.fromisoformat(iso) - self.day0).days

    def norm_sh(self, K=None):
        K = CFG["sh"] if K is None else K
        return (self.shG + self.lgsh * K) / (self.shS + K)

    def tot(self, lo, hi, goalie=False):
        """totals over days lo..hi-1"""
        return (self.gk if goalie else self.sk)[:, max(0, lo):hi].sum(1)

    def skater_rates(self, cut, cfg=CFG, ev=None, att=None):
        """Rest-of-season per-game rates (players x CATS) with games through day cut-1, as season_to_date() makes them.
        ev: other totals than the ones on file (att: their shot attempts; without them shots alone count)"""
        h = self.tot(0, cut) if ev is None else ev
        gp = h[:, 0]
        mult = np.ones(10)
        proj = (gp > 0) & (self.preGP > 0)
        for c in cfg["level"]:
            j = CATS.index(c)
            den = (self.pre[proj, j] * gp[proj]).sum(); num = h[proj, j + 1].sum()
            avg = den / gp[proj].sum()
            mult[j] = (num + cfg["level_k"] * avg) / (den + cfg["level_k"] * avg)
        cur = self.lgday[:cut].sum(0)
        mult[8] = (cur[1] + cfg["tk_k"] * self.ref_tk) / (cur[0] + cfg["tk_k"]) / self.ref_tk
        base = self.pre * mult
        e = h[:, 1:11].copy()
        e[:, 1] = cfg["gmix"] * h[:, 2] + (1 - cfg["gmix"]) * h[:, 5] * self.norm_sh(cfg["sh"])
        if ev is None and self.attOk[:cut].all():
            att = self.at[:, :cut].sum(1)
        if cfg.get("att") and att is not None:   # shots and all shot attempts (ROS_SOG_ATT)
            m, K = cfg["att"]
            for d in (True, False):
                q = (self.isD == d) & (h[:, 5] > 0)
                if att[q].sum():
                    share = h[q, 5].sum() / att[q].sum()
                    w = (self.isD == d) & (att >= h[:, 5])
                    e[w, 4] = m * h[w, 5] + (1 - m) * att[w] * (h[w, 5] + K * share) / (att[w] + K)
        k = np.array([cfg["k"][c] for c in CATS], float)
        if cfg.get("new"):      # little NHL history: the preseason number counts for less (ROS_K_NEW)
            k = k * np.clip(cfg["new"][0] + (1 - cfg["new"][0]) * self.gp3 / cfg["new"][1], 0, 1)[:, None]
        r = (k * base + e) / (k + gp[:, None])
        for j, c in enumerate(CATS):
            pool = (gp > 0) & (self.isD if c == "PtD" else True)
            mu = (r[pool, j] * gp[pool]).sum() / gp[pool].sum()
            x = r[:, j].copy()
            r[:, j] = mu + cfg["s"].get(c, 1.0) * (x - mu)
            if c in cfg["ice"]:      # toward what players at his position with his ice time do (ROS_ICE)
                m, w = self.ice_mean(x, h, c == "PtD")
                q = w > 0
                r[q, j] = np.maximum(0, w[q] * (m[q] + cfg["ice"][c] * (x[q] - m[q])) + (1 - w[q]) * r[q, j])
        r[~self.isD, 0] = 0
        return r

    def ice_mean(self, x, h, d_only=False):
        """Each player's expected rate from his ice time per game, all and power play (a line per position, fitted on the
        blended rates x of everyone with 3+ games, weighted by games), and its weight gp / (gp + 3) against the plain pull"""
        gp, out, w_ = h[:, 0], np.zeros(len(x)), np.zeros(len(x))
        for d in ((True,) if d_only else (True, False)):
            q = (gp > 0) & (self.isD == d)
            X = np.stack([np.ones(q.sum()), h[q, 11] / gp[q], h[q, 12] / gp[q]], 1)
            f = gp[q] >= 3
            if f.sum() < 30:
                continue
            w = gp[q][f]
            b = np.linalg.solve(X[f].T @ (X[f] * w[:, None]), X[f].T @ (w * x[q][f]))
            out[q], w_[q] = X @ b, gp[q] / (gp[q] + 3)
        return out, w_

    def goalie_rates(self, cut, cfg=CFG, ev=None):
        """[W per game, GAA, SV%, SHO per game] with games through day cut-1"""
        h = self.tot(0, cut, True) if ev is None else ev
        gp, w, ga, sa, sho, mn = h[:, 0], h[:, 1], h[:, 2], h[:, 3], h[:, 4], h[:, 5]
        q = (gp > 0) & (self.preGPg > 0) & (sa > 0)
        b = self.preg.copy()
        ga_sv, ga_gaa = ((1 - b[q, 2]) * sa[q]).sum(), (b[q, 1] * mn[q] / 60).sum()
        a_s = cfg["glevel_k"][0] * ga_sv / sa[q].sum(); a_g = cfg["glevel_k"][1] / 60 * ga_gaa / (mn[q].sum() / 60)
        g_sv, g_gaa = (ga[q].sum() + a_s) / (ga_sv + a_s), (ga[q].sum() + a_g) / (ga_gaa + a_g)
        b[:, 1] *= g_gaa; b[:, 2] = 1 - (1 - b[:, 2]) * g_sv
        with np.errstate(all="ignore"):
            gaa = np.where(mn > 0, ga * 60 / mn, b[:, 1]); sv = np.where(sa > 0, 1 - ga / sa, b[:, 2])
        k = cfg["kG"]
        r = np.stack([(k["W"] * b[:, 0] + w) / (k["W"] + gp), (k["GAA"] * b[:, 1] + gp * gaa) / (k["GAA"] + gp),
                      (k["SV"] * b[:, 2] + gp * sv) / (k["SV"] + gp), (k["SHO"] * b[:, 3] + sho) / (k["SHO"] + gp)], 1)
        pool = gp > 0
        for j, c in enumerate(GCATS):
            mu = (r[pool, j] * gp[pool]).sum() / gp[pool].sum()
            r[:, j] = mu + cfg["sG"].get(c, 1.0) * (r[:, j] - mu)
        t = self.goalie_team(cut)
        tt = self.tm[:, :cut].sum(1); lg = tt.sum(0)
        if cfg.get("gsa") and lg[0]:   # GAA from his save % and the shots he and his team face
            Kp, wt, sh = cfg["gsa"]
            sa0 = b[:, 1] / (1 - b[:, 2])
            r[:, 1] += sh * ((1 - r[:, 2]) * (Kp * sa0 + sa + wt * tt[t, 3]) / (Kp + mn / 60 + wt * tt[t, 4] / 60) - r[:, 1])
        if cfg.get("sho") and sho.sum():   # shutouts: part from his GAA (a Poisson zero, at the league's level)
            z = np.exp(-r[:, 1]); z *= sho.sum() / (z * gp).sum()
            r[:, 3] += cfg["sho"] * (z - r[:, 3])
        return r

    def goalie_team(self, cut):
        """row in tm of the team he last played for before day cut (nobody yet: tonight's)"""
        out = np.zeros(len(self.G), int)
        for i, p in enumerate(self.G):
            d = np.where(self.gk[i, :cut, 0] > 0)[0]
            out[i] = self.tn.get(self.team[("g", i, d[-1])] if len(d) else p.get("nt") or p.get("t"), len(self.tn))
        return out


def main():
    D = Data()
    cut = (D.last - D.day0).days + 1
    r = D.skater_rates(cut)
    print(f"{len(D.S)} skaters, {len(D.G)} goalies, games {D.day0} to {D.last}")
    ok = np.array([bool(p.get("ytd")) and p["p26"][0] > 0 for p in D.S])
    pub = np.array([[p["p26"][c] / p["p26"][0] if p["p26"][0] else 0 for c in range(1, 11)] for p in D.S])
    print("rebuilt - published per-game rate, players with games: mean |diff| / mean rate")
    for j, c in enumerate(CATS):
        q = ok & (D.isD if c == "PtD" else True)
        print(f"  {c:4} {np.abs(r[q, j] - pub[q, j]).mean():.4f} / {np.abs(pub[q, j]).mean():.4f}  worst {np.abs(r[q, j] - pub[q, j]).max():.3f}")
    g = D.goalie_rates(cut)
    okg = np.array([bool(p.get("ytd")) and p["p26"][0] > 0 for p in D.G])
    pg = np.array([[p["p26"][1] / p["p26"][0], p["p26"][2], p["p26"][3], p["p26"][4] / p["p26"][0]] if p["p26"][0] else [0] * 4 for p in D.G])
    for j, c in enumerate(GCATS):
        print(f"  {c:4} {np.abs(g[okg, j] - pg[okg, j]).mean():.4f} / {np.abs(pg[okg, j]).mean():.4f}  worst {np.abs(g[okg, j] - pg[okg, j]).max():.3f}")


if __name__ == "__main__":
    main()
