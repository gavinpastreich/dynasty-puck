"""How many of his team's games does a player play NEXT season, asked in the middle of this one? Backtest for the later
seasons of the dynasty values (E.futureWar in assets/js/engine.js).

The value model used to take his normal season from the availability built for the next few weeks (weeks back weigh half each,
AV_SK in tools/build_data.py), so one missed game moved all seven seasons. Here: past NHL seasons, cut after about 20, 36
and 55 team games. From what was known then (his games week by week, his seasons before, his age), which rule comes closest
to his share of the games of the next season (0 if he left the NHL)?

    python tools/research/next_share.py --fetch     once, about 40 minutes, one request at a time, cached in tools/cache
    python tools/research/next_share.py [G]         G = goalies

Two things past seasons don't have. Fantrax's projected games: a stand-in from the three seasons before (fitted on this
season's projections, 14 games off on average). Injury lists: a week without a single game of a player who had played
most of his team's games counts as a week out hurt, a missed game or two doesn't. For goalies no such guess (a backup's
week off looks the same), so their injuries count as games not played, and the old rule can't show what its injury list adds.
"""
import datetime as dt
import json
import os
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, HERE)
import nhl_api as API  # noqa: E402

CACHE = os.path.join(ROOT, "tools", "cache")
START = {20162017: "2016-10-10", 20172018: "2017-10-02", 20182019: "2018-10-01", 20192020: "2019-09-30", 20202021: "2021-01-11",
         20212022: "2021-10-11", 20222023: "2022-10-10", 20232024: "2023-10-09", 20242025: "2024-10-07"}      # the first Monday
WEEKS = 18
LEN = {20192020: 70, 20202021: 56}
CUTS = (20, 36, 55)


def fetch():
    one = API._fetch
    API._fetch = lambda url, retries=3: (time.sleep(0.4), one(url, retries))[1]

    class Serial(API.ThreadPoolExecutor):
        def __init__(self, max_workers=1):
            super().__init__(max_workers=1)
    API.ThreadPoolExecutor = Serial
    for s in (20132014, 20142015, 20152016, 20222023, 20232024, 20242025, 20252026):
        for k in ("skater", "goalie"):
            API.stats_report(k, "summary", s)
    for s in START:
        print(s, len(API.team_games(s, "summary")), "team games", flush=True)
        for a, b in weeks(s):
            print(s, a, [len(API.range_report(k, "summary", a, b, max_age_days=None)) for k in ("skater", "goalie")], flush=True)


def weeks(s):
    a = dt.date.fromisoformat(START[s])
    return [((a + dt.timedelta(7 * w)).isoformat(), (a + dt.timedelta(7 * w + 6)).isoformat()) for w in range(17 if s == 20202021 else WEEKS)]


def cached(name):
    return json.load(open(os.path.join(CACHE, name + ".json"), encoding="utf-8"))["data"]


def prev(s, k=1):
    y = s // 10000 - k
    return y * 10000 + y + 1


_T = {}


def totals(s, kind):
    """{pid: (games, points, last team)} of a season, and {pid: (birth date, position)}"""
    if (s, kind) in _T:
        return _T[s, kind]
    f = os.path.join(ROOT, "raw", "nhl-history", f"{s}.json"); K = "g" if kind == "G" else "sk"
    if os.path.exists(f):
        x = json.load(open(f, encoding="utf-8")); F = x["fields"][K]; i, j, t = F.index("gp"), F.index("w" if kind == "G" else "pts"), F.index("team")
        out = {int(p): (r[i], r[j] or 0, (r[t] or "").split(",")[-1].strip()) for p, r in x[K].items()}, {int(p): (b[0], b[1]) for p, b in x["bios"].items()}
    else:
        k = "goalie" if kind == "G" else "skater"; b = os.path.join(CACHE, f"stats_{k}_bios_{s}_2.json")
        out = ({r["playerId"]: (r["gamesPlayed"], r.get("wins" if kind == "G" else "points") or 0, (r.get("teamAbbrevs") or "").split(",")[-1].strip()) for r in cached(f"stats_{k}_summary_{s}_2")},
               {r["playerId"]: (r.get("birthDate"), r.get("positionCode") or "G") for r in cached(f"stats_{k}_bios_{s}_2")} if os.path.exists(b) else {})
    _T[s, kind] = out
    return out


def share(s, p, kind):
    return min(1.0, totals(s, kind)[0].get(p, (0,))[0] / LEN.get(s, 82))


REPL = {True: 0.30, False: 0.42}      # points a game of a replacement defenseman / forward in a 14-team league


def rate(s, p, gp, pts, d, kind):
    """his points a game as known at the cut: this season's, with 20 games at last season's rate (under 20 games then: 0.8 of
    a replacement's)"""
    if kind == "G":
        return 0.0
    g1, p1 = totals(prev(s), kind)[0].get(p, (0, 0))[:2]
    return (pts + 20 * (p1 / g1 if g1 >= 20 else 0.8 * REPL[d])) / (gp + 20)


def samples(kind="S"):
    """one row per player and cut: dict of arrays"""
    dob, rows, k = {}, [], "goalie" if kind == "G" else "skater"
    for s in [*START, 20252026]:
        dob.update({p: b for p, b in totals(s, kind)[1].items() if b[0]})
    for s in START:
        ws = weeks(s); tg = cached(f"teamgames_summary_{s}_2"); full, name = {}, {}
        for r in tg:
            w = next((i for i, (a, b) in enumerate(ws) if a <= r["gameDate"][:10] <= b), None)
            name.setdefault(r["teamFullName"], np.zeros(len(ws)))
            if w is not None:
                name[r["teamFullName"]][w] += 1
            full.setdefault(r["teamFullName"], []).append(r["gameId"])
        avg = np.mean(list(name.values()), 0); gp, pt = {}, {}
        for w, (a, b) in enumerate(ws):
            for r in cached(f"range_{k}_summary_{a}_{b}"):
                gp.setdefault(r["playerId"], np.zeros(len(ws)))[w] = r["gamesPlayed"]
                pt.setdefault(r["playerId"], np.zeros(len(ws)))[w] = r.get("points") or 0
        ab = team_names(s, name)
        tot = totals(s, kind)[0]
        for cut in CUTS:
            c = int(np.argmin(abs(np.cumsum(avg) - cut * LEN.get(s, 82) / 82))) + 1
            for p, g in gp.items():
                if g[:c].sum() == 0 or p not in dob:
                    continue
                tn = name.get(ab.get(tot.get(p, (0, 0, ""))[2]), avg)[:c]
                a = s // 10000 + (1 if cut > 36 else 0) - int(dob[p][0][:4]) + (0.0 if cut > 36 else 0.99) - (int(dob[p][0][5:7]) - 1) / 12
                rows.append(dict(s=s, cut=cut, p=p, D=dob[p][1] == "D", age=a, g=np.minimum(g[:c], np.maximum(tn, g[:c] > 0)), t=np.maximum(tn, g[:c] > 0),
                                 lag=[share(prev(s, i), p, kind) for i in (1, 2, 3)], pg=rate(s, p, g[:c].sum(), pt[p][:c].sum(), dob[p][1] == "D", kind),
                                 y=share(prev(s, -1), p, kind), rest=share(s, p, kind)))
    return rows


def team_names(s, name):
    """{team code: full name}: the code of the season lines matched to the team whose games its players share"""
    f = os.path.join(CACHE, f"goaliegames_{s}.json")
    if os.path.exists(f):
        full = {(r["gameId"], r["homeRoad"]): r["teamFullName"] for r in cached(f"teamgames_summary_{s}_2")}
        return {r["teamAbbrevs"] if "teamAbbrevs" in r else r["teamAbbrev"]: full.get((r["gameId"], r["homeRoad"][0])) for r in cached(f"goaliegames_{s}")}
    return {c: n for c, n in CODES.items() if n in name}


CODES = {"ANA": "Anaheim Ducks", "ARI": "Arizona Coyotes", "BOS": "Boston Bruins", "BUF": "Buffalo Sabres", "CGY": "Calgary Flames", "CAR": "Carolina Hurricanes",
         "CHI": "Chicago Blackhawks", "COL": "Colorado Avalanche", "CBJ": "Columbus Blue Jackets", "DAL": "Dallas Stars", "DET": "Detroit Red Wings",
         "EDM": "Edmonton Oilers", "FLA": "Florida Panthers", "LAK": "Los Angeles Kings", "MIN": "Minnesota Wild", "MTL": "Montréal Canadiens",
         "NSH": "Nashville Predators", "NJD": "New Jersey Devils", "NYI": "New York Islanders", "NYR": "New York Rangers", "OTT": "Ottawa Senators",
         "PHI": "Philadelphia Flyers", "PIT": "Pittsburgh Penguins", "SJS": "San Jose Sharks", "STL": "St. Louis Blues", "TBL": "Tampa Bay Lightning",
         "TOR": "Toronto Maple Leafs", "VAN": "Vancouver Canucks", "VGK": "Vegas Golden Knights", "WSH": "Washington Capitals", "WPG": "Winnipeg Jets"}



def spot_next(rows):
    """next season's first weeks: (his games + the games of the weeks he missed whole) / his team's games; nan if he was gone"""
    seen = {}
    for s in sorted({r["s"] for r in rows}):
        n = prev(s, -1)
        if n not in START:
            continue
        g, name = {}, {}
        ws = weeks(n)
        for r in cached(f"teamgames_summary_{n}_2"):
            w = next((i for i, (a, b) in enumerate(ws) if a <= r["gameDate"][:10] <= b), None)
            if w is not None:
                name.setdefault(r["teamFullName"], np.zeros(len(ws)))[w] += 1
        ab, tot, avg = team_names(n, name), totals(n, "S")[0], np.mean(list(name.values()), 0)
        for w, (a, b) in enumerate(ws):
            for r in cached(f"range_skater_summary_{a}_{b}"):
                g.setdefault(r["playerId"], np.zeros(len(ws)))[w] = r["gamesPlayed"]
        for p, v in g.items():
            t = np.maximum(name.get(ab.get(tot.get(p, (0, 0, ""))[2]), avg), v > 0)
            if v.sum() >= 5:
                seen[s, p] = (v.sum() + t[v == 0].sum()) / t.sum()
    return np.minimum(1.0, [seen.get((r["s"], r["p"]), np.nan) for r in rows])


def main(kind):
    R = samples(kind)
    col = lambda k: np.array([r[k] for r in R])
    s, cut, pid, age, D, lag, y, pg = (col(k) for k in ("s", "cut", "p", "age", "D", "lag", "y", "pg"))
    L = np.array([LEN.get(x, 82) for x in s]); G = np.array([r["g"].sum() for r in R]); T = np.array([r["t"].sum() for r in R])
    new = lag.max(1) == 0
    # the stand-in for Fantrax's projected share (skaters: fitted on this season's 937 projections)
    pre = np.clip(.15 + lag @ [.652, .098, .058], 0, 1) if kind == "S" else np.clip(.05 + lag @ [.55, .2, .1], 0, .8)
    pre[new] = .1 if kind == "S" else .05

    def recent(k, lam):                       # availability() in tools/build_data.py, whole weeks out left out
        out = np.zeros(len(R))
        for i, r in enumerate(R):
            g, t = r["g"], r["t"]; w = lam ** np.arange(len(g))[::-1]; keep = t > 0
            if kind == "S" and (g > 0).any() and g.sum() / t[g > 0].sum() > .5:
                keep &= ~((g == 0) & (np.arange(len(g)) > (np.argmax(g > 0) if pre[i] < .4 else -1)))
            out[i] = (k * pre[i] + (w * g * keep).sum()) / (k + (w * t * keep).sum())
        return out

    av = recent(2, .5) if kind == "S" else recent(5, .9)
    proj = np.clip((G + av * np.maximum(0, L - T)) / L, 0, 1)             # this season's games as projected at the cut
    full = np.maximum(av, pre); carry = .59 if kind == "S" else .81       # E.futureWar before 2026-12-24
    now = np.where(full > proj, proj + (1 - carry) * (full - proj), proj)
    rr = np.where(D, REPL[True], REPL[False]); prod = pg >= rr; q = proj >= 20 / 84
    steady = lambda K, pr: (K * pr + G) / (K + T)
    # the preseason share, but at least lo; for a producer (more points a game than a replacement) at least his share of
    # this season so far, up to hi
    prior = lambda hi, lo: np.maximum(pre, np.where(prod, np.clip(G / T, lo, max(hi, lo)), lo))
    rules = {"before": now, "season to date": np.clip(G / T, 0, 1), "last season": np.where(new, pre, lag[:, 0])}
    rules.update({f"season + {K} games at the preseason share": steady(K, pre) for K in (20, 40)})
    grid = {(w, K, hi, lo): w * av + (1 - w) * steady(K, prior(hi, lo)) for w in (0, .1, .2, .3, .5) for K in (20, 40, 60) for hi, lo in ((0, 0), (.3, .3), (.7, .3), (.9, .3))}
    fin = (.2, 40, .9, .3) if kind == "S" else (.2, 40, 0, 0)

    US, ag = np.unique(s), np.digitize(age, [22, 24, 27, 30, 33, 36])

    def aged(p):                              # the later seasons go through an age curve: a factor by age, from the other seasons
        A = np.array([[p[q & (s == x) & (ag == a)].sum() for a in range(7)] for x in US]); B = np.array([[y[q & (s == x) & (ag == a)].sum() for a in range(7)] for x in US])
        f = (B.sum(0) - B) / np.maximum(1e-9, A.sum(0) - A)
        return np.minimum(1, p * f[np.searchsorted(US, s), ag])

    ids, ix = np.unique(pid, return_inverse=True); rng = np.random.default_rng(0)
    boot = np.array([np.bincount(rng.integers(0, len(ids), len(ids)), minlength=len(ids)) for _ in range(1000)]).astype(float)

    def ci(e, b, z):                          # squared error against b's, 90% interval over players
        n, d = np.bincount(ix[z], (e - b)[z], len(ids)), np.bincount(ix[z], b[z], len(ids)); r = 100 * (boot @ n) / np.maximum(1e-9, boot @ d)
        return "%+5.1f%% (%+.1f to %+.1f)" % (100 * n.sum() / d.sum(), *np.percentile(r, [5, 95]))

    def held(E, base, z):                     # the rule picked on the other seasons, judged on this one
        o, c = np.zeros(len(y)), []
        for x in US:
            b = min(E, key=lambda k: E[k][z & (s != x)].mean()); c.append(b); o[s == x] = E[b][s == x]
        return f"{ci(o, base, z)}, picked {sorted(set(c), key=c.count)[::-1]}"

    miss = np.array([r["t"][-2:].sum() - r["g"][-2:].sum() for r in R])
    Z = {"all": q, "about game 36": q & (cut == 36), "producers": q & prod, "under a season of NHL": q & (lag.sum(1) < 1), "regulars last season": q & (lag[:, 0] > .6),
         "missed 1-2 of the last two weeks": q & (G / T > .88) & (miss >= 1) & (miss <= 2), "hurt earlier, back": q & (G / T < .75) & (av > .85) & (pre >= .6)}
    Z = {k: z for k, z in Z.items() if z.sum() > 100}
    err = lambda p: (aged(p) - y) ** 2
    print(f"{len(US)} seasons, {q.sum()} player-cuts of {len(set(pid[q]))} players\n\n1. Share of the NEXT season's games: typical error in games of 82, squared error against the rule before 2026-12-24 (before)")
    for nm, p in [*rules.items(), (f"recent {fin[0]}, {fin[1]} games, least {fin[2]}/{fin[3]}", grid[fin])]:
        print(f"  {nm:<44} {82 * np.sqrt(err(p)[q].mean()):5.2f}  {ci(err(p), err(now), q)}")
    for k, z in Z.items():
        print(f"     {k:<34} n {z.sum():5d}  {ci(err(grid[fin]), err(now), z)}")
    print("  by season: " + ", ".join("%+.1f%%" % (100 * (err(grid[fin])[q & (s == x)].sum() / err(now)[q & (s == x)].sum() - 1)) for x in US))
    print("  held out, whole grid: " + held({k: err(p) for k, p in grid.items()}, err(now), q))
    if kind == "S":
        flat = .2 * av + .8 * steady(40, np.maximum(pre, np.where(prod, .9, .3)))
        few = q & prod & (lag.sum(1) < .5)
        for nm, z in (("all", q), ("producers with under half a season of NHL before", few), ("of them, in under half the games so far", few & (G / T < .5))):
            print(f"  a flat 0.9 for producers instead, {nm} (n {z.sum()}): {ci(err(flat), err(grid[fin]), z)}; next season {y[z].mean():.2f}, new rule {aged(grid[fin])[z].mean():.2f}, flat {aged(flat)[z].mean():.2f}, before {aged(now)[z].mean():.2f}")
    if kind == "G":
        return
    print("\n2. Under half a season of NHL in three years: by points a game against a replacement's")
    for a, b in ((0, .6), (.6, 1), (1, 1.4), (1.4, 9)):
        z = q & (lag.sum(1) < .5) & (pg / rr >= a) & (pg / rr < b)
        print(f"  {a}-{b}: n {z.sum():4d}, this season {np.mean((G / T)[z]):.2f}, next {y[z].mean():.2f}; error with a prior of " + ", ".join(f"{f}: {82 * np.sqrt(err(.2 * av + .8 * steady(40, np.maximum(pre, f)))[z].mean()):.1f}" for f in (.1, .3, .5, .7, .9)))
    sp = spot_next(R); told = np.maximum(full, now); z = q & ~np.isnan(sp)
    print(f"\n3. Games out of his roster spot next season (his own + the weeks he misses whole), n {z.sum()}: {sp[z].mean():.3f}, producers {sp[z & prod].mean():.3f}, others {sp[z & ~prod].mean():.3f}")
    print(f"  typical error: his normal season (before) {np.sqrt(((told - sp)[z] ** 2).mean()):.3f}, 0.95 for everybody {np.sqrt(((.95 - sp)[z] ** 2).mean()):.3f}")
    print("\n4. Value of the spot next season in points (his games x his rate + weeks missed whole x a replacement's), producers")
    for f in (1, .8, 1.2):
        r = rr * f; g = q & (pg >= r); val = lambda o, t: o * (pg - r) + np.maximum(o, t) * r
        true = val(y, np.where(np.isnan(sp), .95, sp)); e0 = (val(aged(now), told) - true) ** 2; e1 = (val(aged(now), .95) - true) ** 2
        E = {k: (val(aged(p), .95) - true) ** 2 for k, p in grid.items()}
        print(f"  replacement x {f}: 0.95 alone {ci(e1, e0, g)}; with the new share {ci(E[fin], e0, g)}; the new share on top {ci(E[fin], e1, g)}")
        print(f"     without recent weeks, against the new share {ci(E[(0,) + fin[1:]], E[fin], g)}; held out {held(E, e0, g)}")


if __name__ == "__main__":
    if "--fetch" in sys.argv:
        fetch()
    else:
        main("G" if "G" in sys.argv[1:] else "S")
