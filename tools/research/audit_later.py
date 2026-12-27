"""Second opinion on model changes 9 and 10 (docs/MODEL_CHANGES.md; E.G_KEEP and E.SHORT in assets/js/engine.js): tested again with code
written from their description, not from the first tests (goalie_keep.js, short_season.py). Results: docs/wip/model-audit.md.

    python tools/research/audit_later.py league     both switched off one by one in today's league, and stars with 12 games (each takes a few seconds)
    python tools/research/audit_later.py goalies    9: the later seasons of every goalie with 20 games or more, 2006-07 on, seen from the end
                                                    of a season and from New Year (nine seasons)
    python tools/research/audit_later.py short      10: what regulars gave after a season of under 20 games

Needs the NHL's season reports 2005-06 on (goalie summary and bios; skater summary, realtime and bios from 2022-23, before that raw/nhl-history) and its
week-by-week goalie and skater summaries in tools/cache (tools/nhl_api.py: stats_report, range_report).
The settings, the aging curves and the category weights are read from the engine, so it judges what the site does today. The value of a real season
is E.warOf's sum against that season's own replacement (goalies ranked 29-42; forwards 169-196; defensemen 85-112), all seasons stretched to 84 games,
0 if below it or if he played no NHL game. Error is squared error over one to six seasons ahead, weighted by the site's discount; 100 = the old rule
(9) or counting nothing (10). Ranges are 90%, players resampled. Skaters without Corsi (it weighs next to nothing in the value).
"""
import datetime as dt
import glob
import json
import os
import subprocess
import sys
from itertools import product

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CACHE, HIST = os.path.join(ROOT, "tools", "cache"), os.path.join(ROOT, "raw", "nhl-history")
load = lambda f: json.load(open(f, encoding="utf-8"))
rep = lambda name: load(os.path.join(CACHE, name + ".json"))["data"]
sid = lambda y: y * 10000 + y + 1
JS = r"""
require('./tools/test/load.js')(['data/league.js', 'data/prospects.js', 'assets/js/engine.js']);
const E = DP.E, off = process.argv[1] || ''; if (off.includes('9')) E.G_KEEP.share = 1; if (off.includes('10')) E.SHORT = null;
E.init(); const S = E.SHORT, own = [].concat(...E.teams.map((t) => E.rosters[t])), out = {
  W: E.W8, ggp: E.lg.avgTeamGGP, sat: E.lg.avgTeamSA, age: E.AGE, disc: E.DISCOUNT, keep: E.G_KEEP, short: S, dec: E.G_DECLINE, next: E.GP_NEXT, prod: E.AGE_PROD.S, carry: E.GP_CARRY,
  own: own.map((p) => ({ id: p.id, n: p.n, G: p.G, DV: p.DV, WAR: p.WAR, y0: p.yWar[0] })), nhl: E.P.filter((p) => p.G && p.nhl).map((p) => [p.nhl, p.WAR, p.projGP]), what: [] };
// a star with g games this season: his season's line cut to them, his availability as it is (the build leaves injuries out of it)
const cut = (p, g) => { const q = JSON.parse(JSON.stringify(Object.assign({}, p, { _pros: null }))), k = g / p.p26[0], y = q.ytd && Math.min(1, g / q.ytd[0]); q.p26 = p.p26.map((x, i) => (i ? x * k : g)); if (y) q.ytd = q.ytd.map((x) => x * y); return E.revalue(q); };
if (!off) for (const n of ['Matt Boldy', 'Quinn Hughes', 'Cale Makar', 'Connor McDavid', 'Zach Werenski']) { const p = E.P.find((x) => x.n === n), b = cut(p, 12), z = cut(p, 0); E.SHORT = null; const a = cut(p, 12); E.SHORT = S; out.what.push([n, p.DV, a, b, z]); }
console.log(JSON.stringify(out));
"""


def engine(off=""):
    return json.loads(subprocess.run(["node", "-e", JS, "--", off], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip().split("\n")[-1])


E = engine()
W, D, AGE = E["W"], E["disc"], {s: ([int(a) for a in t], list(t.values())) for s, t in E["age"].items()}
KEEP, SHORT, FULL, GAMES = E["keep"], E["short"], 84, {2012: 48, 2019: 70, 2020: 56}
G_ = lambda y: GAMES.get(y, 82)
curve = lambda s, a: np.interp(np.clip(a, 18, 40), *AGE[s])
aged = lambda dob, y, m=9, d=16: (dt.date(y, m, d) - dt.date.fromisoformat(dob)).days / 365.25


def err(real, f, k):
    """squared error, the seasons ahead weighted by the discount"""
    q = n = 0
    for j in range(1, 7):
        m = k == j
        if m.any():
            q += D ** j * ((f[m] - real[m]) ** 2).mean(); n += D ** j
    return q / n


def ranged(pid, real, f0, f1, k, n=800, seed=1):
    """100 x err(f1) / err(f0), and its 90% range over players"""
    rng = np.random.default_rng(seed); u, ix = np.unique(pid, return_inverse=True); a = [np.zeros((len(u), 7)) for _ in range(3)]
    for t, v in zip(a, ((f0 - real) ** 2, (f1 - real) ** 2, np.ones(len(real)))):
        np.add.at(t, (ix, k.astype(int)), v)
    w, out = D ** np.arange(1, 7), []
    for _ in range(n):
        b = np.bincount(rng.integers(0, len(u), len(u)), minlength=len(u)); e0, e1, c = ((b @ t)[1:] for t in a); m = c > 0
        out.append((e1[m] / c[m] * w[m]).sum() / max(1e-9, (e0[m] / c[m] * w[m]).sum()))
    lo, hi = np.percentile(out, [5, 95]); return f"{100 * err(real, f1, k) / err(real, f0, k):.0f} ({100 * lo:.0f}-{f'{100 * hi:.0f}' if hi < 10 else 'no limit'})"


# ------------------------------------------------------------------------------------------------ goalies
def totals(rows):
    o = {}
    for r in rows:      # games, wins, goals against, shots against, shutouts, minutes
        o.setdefault(r["playerId"], np.zeros(6))[:] += [r["gamesPlayed"], r["wins"] or 0, r["goalsAgainst"] or 0, r["shotsAgainst"] or 0, r["shutouts"] or 0, (r["timeOnIce"] or 0) / 60]
    return o


def worth(l, r):
    """a goalie's line (games, wins a game, GAA, SV%, shutouts a game) in wins above the replacement r (games, wins, GAA, SV%, shutouts)"""
    gp, w, gaa, sv, so = l; sa = gp * gaa / max(.02, 1 - sv)
    return (w * gp - r[1]) * W["W"] + (so * gp - r[4]) * W["SHO"] + (r[2] - gaa) * gp / E["ggp"] * W["GAA"] + (sv - r[3]) * sa / E["sat"] * W["SV"]


def replacement(lines):
    a = np.array([(l[0], l[0] * l[1], l[0] * l[2], l[0] * l[2] / max(.02, 1 - l[3]), l[0] * l[4]) for l in lines]); big = a[a[:, 0] >= 20].sum(0); zero = (0, 0, big[2] / big[0], 1 - big[2] / big[3], 0)
    m = a[sorted(range(len(lines)), key=lambda i: -worth(lines[i], zero))[28:42]].mean(0); return m[0], m[1], m[2] / m[0], 1 - m[2] / m[3], m[4]


class Goalies:
    def __init__(self):
        self.T, self.dob, self.name, self.real = {}, {}, {}, {}
        for y in range(2005, 2026):
            self.T[y] = totals(rep(f"stats_goalie_summary_{sid(y)}_2")); f = FULL / G_(y)
            for r in rep(f"stats_goalie_bios_{sid(y)}_2"):
                self.dob[r["playerId"]], self.name[r["playerId"]] = r["birthDate"], r["goalieFullName"]
            l = {p: (x[0] * f, x[1] / x[0], x[2] * 60 / x[5] if x[5] else 3., 1 - x[2] / x[3] if x[3] else .9, x[4] / x[0]) for p, x in self.T[y].items() if x[0]}
            r = replacement(list(l.values())); self.real[y] = {p: worth(x, r) for p, x in l.items()}
        self.mid = {}
        for y in range(2016, 2026):     # what he had done by New Year (March 9 in the season that began in January)
            fs, cut = [], "2021-03-09" if y == 2020 else f"{y}-12-31"
            for f in glob.glob(os.path.join(CACHE, "range_goalie_summary_*.json")):
                a, b = os.path.basename(f)[21:-5].split("_")
                if (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days == 6 and f"{y}-09" <= a and b <= cut:
                    fs.append(f)
            rows = [r for f in fs for r in load(f)["data"]]; self.mid[y] = totals(rows), sum(r["gamesStarted"] for r in rows) / (30 if y == 2016 else 31 if y < 2021 else 32)

    def level(self, y):
        x = sum(self.T[y].values()); return x[1] / x[0], x[2] * 60 / x[5], 1 - x[2] / x[3], x[4] / x[0]

    def before(self, y):
        """a stand-in for the preseason projection: the last season counts 5, the ones before 3 and 2, and 20 games of a slightly weaker than average goalie"""
        ws = [(y - k, w) for k, w in ((1, 5), (2, 3), (3, 2)) if y - k in self.T]; o = {}; L = self.level(y - 1)
        for p in {p for q, _ in ws for p in self.T[q]}:
            x, share = np.zeros(6), 0
            for q, w in ws:
                if p in self.T[q]:
                    z, l = self.T[q][p].copy(), self.level(q); share += w * z[0] / G_(q); z[2] *= L[1] / l[1]; z[4] *= L[3] / l[3]; x += w / 5 * z
            n = 20; o[p] = (min(62 / 82, 1.05 * share / sum(w for _, w in ws)) * FULL, (x[1] + n * .9 * L[0]) / (x[0] + n), (x[2] * 60 / x[5] * x[0] + n * 1.02 * L[1]) / (x[0] + n),
                            1 - (x[2] + n * 29 * (1.002 - L[2])) / (x[3] + n * 29), (x[4] + n * L[3]) / (x[0] + n))
        return o

    def seen(self, y, season, T, G):
        """{goalie: his line for season y as the build would have it, T of G team games in}: the preseason number counts as 20 games, SV% and shutouts are
        pulled to the average (0.6, 0.5), the games are those so far and his availability over the rest"""
        P, o = self.before(y) if y > 2005 else {}, {}
        for p in set(season) | set(P):
            b, x = P.get(p, (0, .4, 3.1, .895, .05)), season.get(p, np.zeros(6)); g = x[0]; av = min(1, (20 * min(1, b[0] / FULL) + g) / (20 + T)); gp = (g + av * (G - T)) * FULL / G
            if gp > 0:
                s = (x[1] / g, x[2] * 60 / x[5], 1 - x[2] / x[3] if x[3] else b[3], x[4] / g) if g and x[5] else b[1:]; m = g if x[5] else 0
                o[p] = [gp, *((20 * u + m * v) / (20 + m) for u, v in zip(b[1:], s)), max(av, min(1, b[0] / FULL))]
        w = sum(v[0] for v in o.values())
        for i, s in ((3, .6), (4, .5)):
            mu = sum(v[i] * v[0] for v in o.values()) / w
            for v in o.values():
                v[i] = mu + s * (v[i] - mu)
        return o

    def looks(self, view):
        """rows: goalie, season, age, value now, value the later seasons start from, projected games, seasons ahead, real value then (nan: gone)"""
        R = []
        for y in range(2006 if view == "end" else 2016, 2025):
            V = self.seen(y, self.T[y], G_(y), G_(y)) if view == "end" else self.seen(y, *self.mid[y], G_(y)); r = replacement([v[:5] for v in V.values()])
            for p, v in V.items():
                if v[0] >= 20:
                    later = v[0] + (1 - E["carry"]["G"]) * max(0, FULL * v[5] - v[0])
                    R += [(p, y, aged(self.dob[p], y), worth(v[:5], r), worth([later, *v[1:5]], r), v[0], k, self.real[y + k].get(p, np.nan)) for k in range(1, 7) if y + k <= 2025]
        return np.array(R)


def later(base, a, k, to, share, dec=None):
    r = np.minimum(1.8, curve("G", a + k) / np.maximum(.2, curve("G", a))); dec = E["dec"] if dec is None else dec
    return np.maximum(0, (to + share * (base - to)) * np.where(r < 1, np.maximum(0, 1 + dec * (r - 1)), r))


def goalies():
    S = Goalies(); start = {}
    for y in range(2006, 2026):      # what a team knew before that season
        V = S.seen(y, {}, 0, G_(y)); r = replacement([v[:5] for v in V.values()]); start[y] = {p: worth(v[:5], r) for p, v in V.items()}
    # does the stand-in look like the site's own number? this season, tonight
    rows = rep("stats_goalie_summary_20262027_2"); S.T[2026] = totals(rows); V = S.seen(2026, S.T[2026], sum(r["gamesStarted"] for r in rows) / 32, 84); r = replacement([v[:5] for v in V.values()])
    a = np.array([(w, worth(V[int(p)][:5], r)) for p, w, g in E["nhl"] if g >= 20 and int(p) in V and V[int(p)][0] >= 20])
    print(f"this season, {len(a)} goalies: the site's value and the stand-in's go together {np.corrcoef(a.T)[0, 1]:.2f}, spread {a[:, 0].std():.1f} and {a[:, 1].std():.1f}, worth 4 or more {(a[:, 0] >= 4).sum()} and {(a[:, 1] >= 4).sum()}")
    for view in ("end", "mid"):
        R = S.looks(view); pid, yr, age, now, base, gp, k, raw = R.T; real = np.maximum(0, np.nan_to_num(raw)); f = lambda to, s, dec=None: later(base, age, k, to, s, dec)
        old, new = f(0, 1), f(KEEP["to"], KEEP["share"]); e0 = err(real, old, k); n = lambda m: len(set(zip(pid[m], yr[m]))); score = lambda g, m=slice(None): 100 * err(real[m], g[m], k[m]) / err(real[m], old[m], k[m])
        print(f"\n== seen from the {'end of a season' if view == 'end' else 'middle of a season (New Year)'}: {n(k > 0)} looks at {len(set(pid))} goalies, {int(yr.min())} to {int(yr.max())}. Error {e0:.2f} -> {err(real, new, k):.2f}: {ranged(pid, real, old, new, k)}")
        years = np.unique(yr); print("  better in", sum(score(new, yr == y) < 100 for y in years), "of", len(years), "seasons, by goalie:", int(sum(abs(new - real)[pid == p].sum() < abs(old - real)[pid == p].sum() for p in set(pid))), f"of {len(set(pid))} closer; mean miss {abs(old - real).mean():.2f} -> {abs(new - real).mean():.2f}")
        grid = {g: f(*g) for g in product(np.arange(0, 5.01, .25), np.arange(0, 1.01, .05).round(2))}; best = lambda m: min(grid, key=lambda g: err(real[m], grid[g][m], k[m])); h = np.zeros(len(R)); picks = []
        for y in years:
            g = best(yr != y); picks.append(g); h[yr == y] = grid[g][yr == y]
        g = best(k > 0); print(f"  best constants {g[0]:g} and {g[1]:g}: {score(grid[g]):.0f}; picked on the other seasons {score(h):.0f} (to {min(p[0] for p in picks):g}-{max(p[0] for p in picks):g}, share {min(p[1] for p in picks):g}-{max(p[1] for p in picks):g}); the best against the site's own {ranged(pid, real, new, grid[g], k)}")
        for cut in (2013, 2015) if view == "end" else (2020,):
            g = best(yr + k <= cut); m = yr >= cut; print(f"  picked on what was known by {cut} ({g[0]:g} and {g[1]:g}), scored on the seasons from then: {score(grid[g], m):.0f}, the site's {score(new, m):.0f}")
        print("  by seasons ahead: " + ", ".join(f"+{j} {score(new, k == j):.0f} (best {best(k == j)[0]:g} and {best(k == j)[1]:g})" for j in range(1, 7)))
        here = ~np.isnan(raw); print(f"  only goalies still in the NHL then: {score(new, here):.0f}. The best constants of each group (the site's own in brackets): " + ", ".join(
            f"{lab} {best(m)[0]:g} and {best(m)[1]:g}: {score(grid[best(m)], m):.0f} ({score(new, m):.0f})" for lab, m in (("24 and under", age < 24.7), ("25 to 30", (age >= 24.7) & (age < 31)), ("31 and up", age >= 31), ("45 games or more", gp >= 45), ("20 to 44 games", gp < 45))))
        gain = D ** k * ((old - real) ** 2 - (new - real) ** 2) / np.array([max(1, (k == j).sum()) for j in range(7)])[k.astype(int)]; by = {p: gain[pid == p].sum() for p in set(pid)}; top = sorted(by, key=lambda p: -by[p])
        print(f"  the ten goalies it helps most make {100 * sum(by[p] for p in top[:10]) / sum(by.values()):.0f}% of the gain (first {', '.join(S.name[p] for p in top[:3])}); without them {score(new, ~np.isin(pid, top[:10])):.0f}")
        # with hindsight a poor season counts 0. A team has to decide before it: only seasons that looked better than a replacement's then count, down to -3
        use = np.array([max(-3, 0 if np.isnan(v) else v) if start[int(y + j)].get(p, -9) > 0 else 0 for p, y, j, v in zip(pid, yr, k, raw)])
        print(f"  if only seasons count that looked good before they began: {ranged(pid, use, old, new, k)}")
        print("  worth now               looks  error        one to six seasons later: real / that looked good before / old rule / new rule                          nothing")
        young = age < 24.7
        for lab, m in (("4 wins or more", now >= 4), ("  24 and under", (now >= 4) & young), ("  25 to 30", (now >= 4) & ~young & (age < 31)), ("  31 and up", (now >= 4) & (age >= 31)), ("8 or more", now >= 8), ("0 to 4", (now >= 0) & (now < 4)),
                       ("under a replacement", now < 0), ("-1 to 1.5, 24 and under", (now > -1) & (now < 1.5) & young), ("-1 to 1.5, 25 and up", (now > -1) & (now < 1.5) & ~young)):
            print(f"  {lab:24s}{n(m):4d}  {ranged(pid[m], real[m], old[m], new[m], k[m], 300):12s} " + "  ".join("/".join(f"{v[m & (k == j)].mean():.1f}" for v in (real, use, old, new)) for j in range(1, 7) if (m & (k == j)).any()) + f"   {100 * (real[m] == 0).mean():.0f}%")
        # the whole horizon in one number, for the looks that have all six seasons
        m = yr <= 2019; key = list(zip(pid[m], yr[m])); ix = {q: i for i, q in enumerate(dict.fromkeys(key))}; i = np.array([ix[q] for q in key]); tot = [np.bincount(i, (D ** k * v)[m]) for v in (real, old, new)]; w = np.bincount(i, now[m]) / 6; y_ = np.bincount(i, age[m]) / 6 < 24.7
        print(f"  all six seasons added up, discounted ({len(ix)} looks): error {100 * ((tot[2] - tot[0]) ** 2).mean() / ((tot[1] - tot[0]) ** 2).mean():.0f}; " + ", ".join(f"{lab} real {tot[0][q].mean():.1f}, old {tot[1][q].mean():.1f}, new {tot[2][q].mean():.1f} ({q.sum()})" for lab, q in (
            ("4 or more", w >= 4), ("those of 24 and under", (w >= 4) & y_), ("0 to 4", (w >= 0) & (w < 4)), ("under a replacement", w < 0), ("-1 to 1.5 at 24 and under", (w > -1) & (w < 1.5) & y_))))
        print("  decline x1, x1.5, x2.5 instead of x2, each with its best constants: " + ", ".join(f"{min(score(f(*g, d)) for g in product(np.arange(2, 4.01, .25), np.arange(.2, .61, .05))):.0f}" for d in (1, 1.5, 2.5)))


# ------------------------------------------------------------------------------------------------ under 20 games
CATS = ["PtD", "G", "A", "PIM", "SOG", "STP", "Hit", "Blk", "Tk"]
V9 = np.array([W[c] for c in CATS]) + np.array([0, 2 * W["GA2"], W["GA2"]] + [0] * 6)
K9, S9 = np.array([25, 10, 40, 150, 15, 30, 20, 45, 20.]), np.array([.85, .9, .85, .8, .85, .9, 1, .85, .75])    # ROS_K, ROS_SHRINK (tools/build_data.py)
part_left = lambda aj, g, full, none: (lambda f, t: f + (1 - f) * t)(np.clip((none - aj) / (none - full), 0, 1), np.clip((g - SHORT["join"]) / (SHORT["gp"] - SHORT["join"]), 0, 1))


class Skaters:
    def __init__(self):
        self.T, self.dob, self.pos, self.name, self.rep, self.real, self.mu = {}, {}, {}, {}, {}, {}, {}
        for y in range(2016, 2026):
            f = os.path.join(HIST, f"{sid(y)}.json")
            if os.path.exists(f):
                x = load(f); a, b = ({k: i for i, k in enumerate(x["fields"][q])} for q in ("sk", "bios")); bio = {int(p): (r[b["dob"]], r[b["pos"]], r[b["name"]]) for p, r in x["bios"].items()}
                self.T[y] = {int(p): np.array([r[a[k]] or 0 for k in ("gp", "pts", "g", "a", "pim", "sog", "stp", "hit", "blk", "tk")], float) for p, r in x["sk"].items()}
            else:
                a, b = ({r["playerId"]: r for r in rep(f"stats_skater_{q}_{sid(y)}_2")} for q in ("summary", "realtime")); bio = {r["playerId"]: (r["birthDate"], r["positionCode"], r["skaterFullName"]) for r in rep(f"stats_skater_bios_{sid(y)}_2")}
                self.T[y] = {p: np.array([r["gamesPlayed"], r["points"], r["goals"], r["assists"], r["penaltyMinutes"], r["shots"], r["ppPoints"] + r["shPoints"], b[p]["hits"], b[p]["blockedShots"], b[p]["takeaways"]], float) for p, r in a.items()}
            for p, (d, q, nm) in bio.items():
                self.dob[p], self.pos[p], self.name[p] = d, "D" if q == "D" else "F", nm
            self.T[y] = {p: x for p, x in self.T[y].items() if p in self.pos}
            for p, x in self.T[y].items():
                x[1] *= self.pos[p] == "D"
            self.rep[y], self.mu[y] = {}, {}
            for s, a in (("F", 168), ("D", 84)):
                q = [x for p, x in self.T[y].items() if self.pos[p] == s]; self.rep[y][s] = np.mean(sorted(q, key=lambda x: -(x[1:] @ V9))[a:a + 28], 0) * FULL / G_(y); t = sum(q); self.mu[y][s] = t[1:] / t[0]
            self.real[y] = {p: (x[1:] * FULL / G_(y) - self.rep[y][self.pos[p]][1:]) @ V9 for p, x in self.T[y].items()}

    def before(self, y):
        """the stand-in for the preseason projection: seasons 6, 3, 1 and 15 games of the average at his position; his share of the games"""
        ws, o = [(y - k, w) for k, w in ((1, 6), (2, 3), (3, 1)) if y - k in self.T], {}; lev = {q: sum(self.T[q].values()) for q, _ in ws}; lev = {q: v[1:] / v[0] for q, v in lev.items()}
        for p in self.T[y - 1]:
            n, t, sh = 0, np.zeros(9), 0
            for q, w in ws:
                if p in self.T[q]:
                    x = self.T[q][p]; n += w / 6 * x[0]; t += w / 6 * x[1:] * lev[y - 1] / lev[q]; sh += w * x[0] / G_(q)
            o[p] = min(.96, 1.04 * sh / sum(w for _, w in ws)), (t + 15 * self.mu[y - 1][self.pos[p]]) / (n + 15)
        return o

    def looks(self, zero, T=40):
        """regulars of one season with under 20 games in the next, seen after T team games. zero: only those without any game; else only those with some.
        rows: player, season, age on Jan 1, games, value the season before, seasons ahead, real value then, the site's whole path, gone (1)"""
        R, N = [], E["next"]
        for y in range(2017, 2025):
            P = self.before(y)
            for p, x0 in self.T[y - 1].items():
                x = self.T[y].get(p, np.zeros(10)); g = x[0] * FULL / G_(y)
                if x0[0] * FULL / G_(y - 1) < SHORT["was"]["S"] or g >= SHORT["gp"] or (g == 0) != zero:
                    continue
                s, (a0, b) = self.pos[p], P[p]; r = (K9 * b + x[1:]) / (K9 + x[0]); r = self.mu[y][s] + S9 * (r - self.mu[y][s]); rp = self.rep[y][s]; spot = FULL * N["spot"]
                val = lambda own, fill: (own * r + fill * rp[1:] / rp[0] - rp[1:]) @ V9; a = max(N["least"], a0)
                if val(spot, 0) > val(0, spot):
                    a = max(a, min(N["regular"], g / T))
                own = FULL * (N["now"] * a0 + (1 - N["now"]) * (N["k"] * a + g) / (N["k"] + T)); base = val(own, max(0, spot - own)); th = E["prod"] * (rp[1:] @ V9) * min(1, own / spot); age = aged(self.dob[p], y); m0 = max(.2, curve(s, age))
                R += [(p, y, aged(self.dob[p], y + 1, 1, 1), g, max(0, self.real[y - 1][p]), k, max(0, self.real[y + k].get(p, 0)), max(0, (base + th) * min(1.8, curve(s, age + k) / m0) - th), p not in self.T[y + k]) for k in range(1, 7) if y + k <= 2025]
        return np.array(R, float)


def stretch(S, R):
    """share of his team's games he played between his first and his last week of the short season (nan: the weekly reports miss too much of it)"""
    o = {}
    for y in sorted(set(R[:, 1])):
        y = int(y); fs = {}
        for f in glob.glob(os.path.join(CACHE, "range_skater_summary_*.json")):
            a, b = os.path.basename(f)[21:-5].split("_")
            if (dt.date.fromisoformat(b) - dt.date.fromisoformat(a)).days == 6 and f"{y}-09" <= a <= f"{y + 1}-06":
                fs[a] = f
        X, T = {}, []
        for i, a in enumerate(sorted(fs)):
            d = load(fs[a])["data"]; T.append(sum(r["gamesPlayed"] for r in d) / 18 / (31 if y < 2021 else 32))
            for r in d:
                X.setdefault(r["playerId"], np.zeros(len(fs)))[i] = r["gamesPlayed"]
        for p in set(R[R[:, 1] == y][:, 0]):
            x = X.get(int(p))
            if x is not None and x.sum() >= .7 * S.T[y][int(p)][0]:
                i = np.nonzero(x)[0]; o[p, y] = x[i[0]:i[-1] + 1].sum() / sum(T[i[0]:i[-1] + 1])
    return np.array([o.get((r[0], r[1]), np.nan) for r in R])


def tell(name, R, rows, extra=()):
    pid, yr, aj, g, was, k, real, whole, gone = R.T; rule = whole * part_left(aj, g, SHORT["full"], SHORT["none"]) if not extra else extra[0]; none = 0 * rule; n = lambda m: len(set(zip(pid[m], yr[m])))
    print(f"\n== {name}: {n(k > 0)} cases, {len(set(pid))} players. Nothing = 100 (error {err(real, none, k):.2f}), the whole path {100 * err(real, whole, k) / err(real, none, k):.0f}, the rule {ranged(pid, real, none, rule, k)}; one and two seasons ahead only {ranged(pid[k < 3], real[k < 3], none[k < 3], rule[k < 3], k[k < 3])}")
    gain = D ** k * (real ** 2 - (rule - real) ** 2) / np.array([max(1, (k == j).sum()) for j in range(7)])[k.astype(int)]; by = {p: gain[pid == p].sum() for p in set(pid)}; top = sorted(by, key=lambda p: -by[p])[:2]
    for t in (top[:1], top):
        m = ~np.isin(pid, t); print(f"  without {' and '.join(rows[p] for p in t)}: {ranged(pid[m], real[m], none[m], rule[m], k[m])}")
    for lab, m in (("under 28", aj < 28), ("28 to 30", (aj >= 28) & (aj < 31)), ("31 to 33", (aj >= 31) & (aj < 34)), ("28 to 33", (aj >= 28) & (aj < 34)), ("34 and up", aj >= 34), ("better than a replacement the season before, under 28", (was > 0) & (aj < 28)), ("... 28 to 33", (was > 0) & (aj >= 28) & (aj < 34)), ("no better the season before", was == 0)) + tuple(extra[1:]):
        if n(m):
            q = lambda v: sum(D ** j * v[m & (k == j)].mean() for j in range(1, 7) if (m & (k == j)).any()); e = err(real[m], none[m], k[m])
            print(f"  {lab:54s}{n(m):4d}  gone the season after {100 * gone[m & (k == 1)].mean():3.0f}%  all six seasons: real {q(real):.1f}, rule {q(rule):.1f}   error " + (ranged(pid[m], real[m], none[m], rule[m], k[m], 300) if e > .02 else "-"))
    return rule


def fades(R):
    k, real, now = R[:, 5], R[:, 6], R[:, 7] * part_left(R[:, 2], R[:, 3], SHORT["full"], SHORT["none"])
    print("  other ages for the fade (all of it up to / nothing from), nothing = 100, in brackets against the rule as it is: " + ", ".join(
        f"{a}/{b} {100 * err(real, f, k) / err(real, 0 * k, k):.0f} [{ranged(R[:, 0], real, now, f, k, 400)}]" for a, b in ((28, 34), (28, 30), (27, 31), (26, 32), (26, 31), (26, 30), (30, 36)) for f in [R[:, 7] * part_left(R[:, 2], R[:, 3], a, b)]))


def choose(P):
    """which ages the fade should run over, picked on some cases and scored on others: one rule for skaters and goalies (P: their rows), each counting the same.
    Scores: 100 = the first rule (all of it up to 28, nothing from 34)"""
    grid = [(a, b) for a in range(22, 34) for b in range(a + 1, 40)]; F = {n: {c: R[:, 7] * part_left(R[:, 2], R[:, 3], *c) for c in grid} for n, R in P.items()}; none = {n: err(R[:, 6], 0 * R[:, 6], R[:, 5]) for n, R in P.items()}
    e = lambda n, c, m: err(P[n][m, 6], F[n][c][m], P[n][m, 5]); pick = lambda cand, m: min(cand, key=lambda c: sum(e(n, c, m[n]) / none[n] for n in m)); to = lambda c: f"{c[0]}/{c[1]}"
    every = {n: np.ones(len(R), bool) for n, R in P.items()}; cut = {"skaters": 2021, "goalies": 2016}
    for lab, cand in (("any fade", grid), ("a fade over four years or more (a steep one makes one birthday cost a lot)", [c for c in grid if c[1] - c[0] >= 4])):
        print(f"\n== the ages of the fade, {lab}. Best {to(pick(cand, every))}; for the skaters alone {to(pick(cand, {'skaters': every['skaters']}))}, for the goalies alone {to(pick(cand, {'goalies': every['goalies']}))}")
        for n, R in P.items():
            h, got = np.zeros(len(R)), []; other = next(q for q in P if q != n); c = pick(cand, {other: every[other]})
            for y in np.unique(R[:, 1]):
                g = pick(cand, {q: P[q][:, 1] != y for q in P}); got.append(to(g)); m = R[:, 1] == y; h[m] = F[n][g][m]
            print(f"  {n}: picked on the other seasons {ranged(R[:, 0], R[:, 6], F[n][28, 34], h, R[:, 5], 400)}, the picks {', '.join(f'{g} x{got.count(g)}' for g in sorted(set(got)))}; picked on the {other} ({to(c)}) {100 * e(n, c, every[n]) / e(n, (28, 34), every[n]):.0f}")
        half = []
        for lab, f in (("odd seasons", lambda n: P[n][:, 1] % 2 == 1), ("even", lambda n: P[n][:, 1] % 2 == 0), ("the earlier half", lambda n: P[n][:, 1] < cut[n]), ("the later", lambda n: P[n][:, 1] >= cut[n])):
            m = {n: f(n) for n in P}; g = pick(cand, m); half.append(f"{lab} {to(g)}: " + " and ".join(f"{100 * e(n, g, ~m[n]) / e(n, (28, 34), ~m[n]):.0f}" for n in P))
        print("  picked on one half, scored on the other (skaters and goalies): " + "; ".join(half))


def short():
    S = Skaters(); R = S.looks(False); d = stretch(S, R); aj, g, k = R[:, 2], R[:, 3], R[:, 5]; rule = R[:, 7] * part_left(aj, g, SHORT["full"], SHORT["none"])
    tell("skaters with 1 to 19 games", R, S.name, (rule, ("played nearly all games of one stretch (hurt, most likely)", d >= .75), ("in and out of the lineup", d < .75)))
    fades(R)
    for T in (20, 60, 82):
        q = S.looks(False, T); f = q[:, 7] * part_left(q[:, 2], q[:, 3], SHORT["full"], SHORT["none"]); m = (q[:, 2] >= 28) & (q[:, 2] < 34); print(f"  seen after {T} team games instead of 40: {ranged(q[:, 0], q[:, 6], 0 * f, f, q[:, 5])}; 28 to 33 {ranged(q[m, 0], q[m, 6], 0 * f[m], f[m], q[m, 5])}")
    Z = S.looks(True); tell("skaters without a single game (the site has no numbers for them, so the rule does nothing)", Z, S.name)
    print("  the best of them the season before: " + ", ".join(f"{S.name[p]} {y}" for p, y in sorted({(int(r[0]), int(r[1])) for r in Z if r[4] > 7})))
    B = Goalies(); R = {True: [], False: []}
    for y in range(2006, 2025):
        P, V = B.before(y), B.seen(y, B.T[y], G_(y), G_(y)); r = replacement([v[:5] for v in V.values()]); f = FULL / G_(y)
        for p, x in B.T[y - 1].items():
            g = B.T[y].get(p, np.zeros(6))[0] * f
            if x[0] * FULL / G_(y - 1) >= SHORT["was"]["G"] and g < SHORT["gp"]:
                q = V[p][1:5] if p in V else P[p][1:]; full = max(20, P[p][0]); t = np.clip((g - SHORT["join"]) / (SHORT["gp"] - SHORT["join"]), 0, 1); a = aged(B.dob[p], y)
                base = t * worth([max(.1, g + (1 - E["carry"]["G"]) * max(0, full - g)), *q], r) + (1 - t) * worth([full, *q], r)
                R[g == 0] += [(p, y, aged(B.dob[p], y + 1, 1, 1), g, max(0, B.real[y - 1].get(p, 0)), j, max(0, B.real[y + j].get(p, 0)), float(later(base, a, j, KEEP["to"], KEEP["share"])), p not in B.T[y + j]) for j in range(1, 7) if y + j <= 2025]
    tell("goalies with 1 to 19 games (the path with change 9 in it)", np.array(R[False], float), B.name); fades(np.array(R[False], float)); tell("goalies with 0 to 19", np.array(R[False] + R[True], float), B.name)
    choose({"skaters": S.looks(False), "goalies": np.array(R[False], float)})


def league():
    now = {p["id"]: p for p in E["own"]}; rank = lambda o: {i: n + 1 for n, i in enumerate(sorted(o, key=lambda i: -o[i]["DV"]))}
    for off in ("9", "10"):
        was = {p["id"]: p for p in engine(off)["own"]}; a, b = rank(was), rank(now); d = {i: now[i]["DV"] - was[i]["DV"] for i in now}; m = sorted((i for i in d if abs(d[i]) > .005), key=lambda i: -abs(d[i]))
        print(f"\nchange {off}: {len(m)} of {len(now)} owned players move, {sum(abs(x) > 1 for x in d.values())} by more than 1, {sum(abs(x) > 2 for x in d.values())} by more than 2; goalies {sum(now[i]['G'] for i in m)}; this season's value the same for everybody: {all(abs(now[i]['WAR'] - was[i]['WAR']) < 1e-9 for i in now)}")
        for i in m:
            print(f"  {now[i]['n']:22s}{was[i]['DV']:6.1f} ({a[i]}) -> {now[i]['DV']:.1f} ({b[i]})")
    print("\nwith 12 games this season (today, without change 10, with it; with no game at all):")
    for n, *v in E["what"]:
        print(f"  {n:16s}" + "  ".join(f"{x:.1f}" for x in v))


if __name__ == "__main__":
    {"league": league, "goalies": goalies, "short": short}[sys.argv[1] if len(sys.argv) > 1 else "league"]()
