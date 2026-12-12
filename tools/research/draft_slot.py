"""Backtest of the prospect model's draft-slot prior (E.pNHL, E.slotPriorPts in assets/js/engine.js) on real drafts.

Every pick of the 2005-2016 NHL drafts (records.nhl.com draft list, which carries NHL player ids) against what the
player did in the NHL through 2025-26 (NHL stats API season summaries, paged through get_paged()):

  * how often a pick became an NHL regular (career GP >= 200 skaters / 100 goalies), by the model's slot bands,
    next to E.pNHL;
  * peak scoring of those who did: points per 82 at peak ages (forwards 24-28, defensemen 25-29), every season
    scaled to today's league scoring rate, next to E.slotPriorPts;
  * the end-to-end number the dynasty value uses: expected peak WAR per pick (busts count as 0), realized
    = WAR from the same points->WAR line the engine fits (E.ptsWar) on each peak-age season, next to
    pNHL x expWarFromPts(prior).

Usage: python tools/research/draft_slot.py [--json out.json]
Needs the network the first time (cached under tools/cache/ after that).
"""
import json
import math
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import nhl_api as API  # noqa: E402

YEARS = range(2005, int(os.environ.get("DRAFT_LAST", 2016)) + 1)
SEASONS = [y * 10000 + y + 1 for y in range(2005, 2026)]
REF = [20232024, 20242025, 20252026]           # today's scoring level
GAMES = {20122013: 48, 20192020: 70, 20202021: 56}
BANDS = [(1, 1), (2, 3), (4, 5), (6, 10), (11, 20), (21, 32), (33, 64), (65, 96), (97, 128), (129, 999)]
PEAK = {"F": (24, 28), "D": (25, 29)}
# the engine's prior (kept in step with assets/js/engine.js by hand; printed next to the realized rates) and the one
# it replaced on 2026-12-12 (heuristic public draft-success rates, defensemen = forwards x 0.6, one spread of 0.38)
def pnhl(ov):
    return 0.97 if ov <= 3 else 0.88 if ov <= 10 else 0.70 if ov <= 20 else 0.48 if ov <= 32 else 0.36 if ov <= 64 else 0.22 if ov <= 96 else 0.17 if ov <= 128 else 0.11
def prior_pts(ov, slot):
    if slot == "D":
        return 41 if ov <= 10 else 32 if ov <= 32 else 28 if ov <= 64 else 25 if ov <= 128 else 23
    return 95 if ov <= 1 else 70 if ov <= 3 else 62 if ov <= 5 else 55 if ov <= 10 else 49 if ov <= 20 else 44 if ov <= 32 else 38 if ov <= 64 else 36
def sig0(ov):
    return 0.30 if ov <= 3 else 0.40 if ov <= 5 else 0.48
PROS_GP = 0.92
def old_pnhl(ov):
    return 0.95 if ov <= 3 else 0.85 if ov <= 10 else 0.72 if ov <= 20 else 0.58 if ov <= 32 else 0.35 if ov <= 64 else 0.22 if ov <= 96 else 0.15 if ov <= 128 else 0.10
def old_prior_pts(ov, slot):
    f = 90 if ov <= 1 else 80 if ov <= 3 else 72 if ov <= 5 else 62 if ov <= 10 else 52 if ov <= 20 else 45 if ov <= 32 else 38 if ov <= 64 else 33
    return f * 0.6 if slot == "D" else f
FIT = {"F": (-11.96, 0.2489), "D": (-12.22, 0.3861)}   # E.ptsWar on 2026-12-12 (WAR per 82 = a + b x pts per 82)
QZ = [-3, -2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3]
QW = [math.exp(-z * z / 2) for z in QZ]
def exp_war(slot, m, sig=0.38):
    a, b = FIT[slot]
    return sum(w * max(0, a + b * m * math.exp(sig * z - sig * sig / 2)) for z, w in zip(QZ, QW)) / sum(QW)


def draft(year):
    url = "https://records.nhl.com/site/api/draft?cayenneExp=" + urllib.parse.quote(f"draftYear={year}") + "&limit=500"
    d = API.get(url, f"records_draft_{year}")
    return (d or {}).get("data", [])


def main():
    picks = []
    for y in YEARS:
        rows = draft(y)
        if not rows:
            sys.exit(f"no draft list for {y}")
        picks += rows
    sk = {s: API.stats_report("skater", "summary", s) for s in SEASONS}
    gl = {s: API.stats_report("goalie", "summary", s) for s in SEASONS}
    # league scoring rate by season (skater points per skater game), relative to today's
    rate = {s: sum(r["points"] for r in rows) / max(1, sum(r["gamesPlayed"] for r in rows)) for s, rows in sk.items()}
    ref = sum(rate[s] for s in REF) / len(REF)
    era = {s: ref / rate[s] for s in SEASONS}
    by = {}
    for s, rows in sk.items():
        for r in rows:
            by.setdefault(r["playerId"], {})[s] = r
    gby = {}
    for s, rows in gl.items():
        for r in rows:
            gby.setdefault(r["playerId"], {})[s] = r
    out = []
    for p in picks:
        pos = p["position"]
        slot = "G" if pos == "G" else "D" if pos == "D" else "F"
        pid, ov, born = p["playerId"], p["overallPickNumber"], p.get("birthDate") or ""
        seasons = (gby if slot == "G" else by).get(pid, {})
        cgp = sum(r["gamesPlayed"] for r in seasons.values())
        rec = {"year": p["draftYear"], "ov": ov, "slot": slot, "name": p.get("playerName"), "cgp": cgp}
        if slot != "G" and born:
            by_yr = int(born[:4]) + (1 if born[5:] > "09-15" else 0)   # hockey age on Sep 15 of the season
            lo, hi = PEAK[slot]
            gp = pts = war = 0.0
            for age in range(lo, hi + 1):
                s = (by_yr + age) * 10000 + by_yr + age + 1
                r = seasons.get(s)
                if s > SEASONS[-1]:
                    continue
                if not r:
                    continue
                g = r["gamesPlayed"]
                p82 = r["points"] / g * 82 * era[s] if g else 0
                share = g / GAMES.get(s, 82)
                a, b = FIT[slot]
                war += max(0.0, a + b * p82) * share
                gp += g
                pts += r["points"] * era[s]
            n_seasons = sum(1 for age in range(lo, hi + 1) if (by_yr + age) * 10000 + by_yr + age + 1 <= SEASONS[-1])
            rec["peak_gp"] = gp
            rec["peak82"] = pts / gp * 82 if gp else 0
            rec["peak_war"] = war / n_seasons if n_seasons else 0
            rec["peak_war82"] = 0
            if gp >= 82:   # per-82 rate version (what the model's peak means before games): his peak-age rate
                a, b = FIT[slot]
                rec["peak_war82"] = max(0.0, a + b * rec["peak82"])
        out.append(rec)

    def band_of(ov):
        for lo, hi in BANDS:
            if lo <= ov <= hi:
                return (lo, hi)

    print(f"{len(out)} picks, {YEARS[0]}-{YEARS[-1]} drafts; scoring scaled to {REF[0]//10000}-{REF[-1] % 10000} "
          f"({ref:.3f} pts per skater game; 2005-06 x{era[20052006]:.2f}, 2014-15 x{era[20142015]:.2f})")
    print("\nNHL regular (skaters >= 200 GP, goalies >= 100 GP) by slot, vs E.pNHL")
    print(f"{'picks':>9} {'n':>4} {'reg%':>6} {'F':>6} {'D':>6} {'G':>6} {'>=82GP':>7} {'>=400':>6} {'model':>6}")
    table = []
    for lo, hi in BANDS:
        rows = [r for r in out if lo <= r["ov"] <= hi]
        reg = lambda r: r["cgp"] >= (100 if r["slot"] == "G" else 200)
        share = lambda rs, f: (sum(1 for r in rs if f(r)) / len(rs)) if rs else float("nan")
        sk_rows = [r for r in rows if r["slot"] != "G"]
        row = {"lo": lo, "hi": hi, "n": len(rows), "reg": share(rows, reg), "regSk": share(sk_rows, reg),
               "F": share([r for r in rows if r["slot"] == "F"], reg), "D": share([r for r in rows if r["slot"] == "D"], reg),
               "G": share([r for r in rows if r["slot"] == "G"], reg), "gp82": share(sk_rows, lambda r: r["cgp"] >= 82),
               "gp400": share(sk_rows, lambda r: r["cgp"] >= 400), "model": pnhl(hi)}
        table.append(row)
        print(f"{lo:>4}-{hi:<4} {len(rows):>4} {row['reg']:>6.0%} {row['F']:>6.0%} {row['D']:>6.0%} {row['G']:>6.0%} "
              f"{row['gp82']:>7.0%} {row['gp400']:>6.0%} {row['model']:>6.0%}")

    print("\nPeak-age scoring of skaters who became regulars (pts per 82, today's scoring), vs E.slotPriorPts")
    print(f"{'picks':>9} {'F n':>4} {'F mean':>7} {'F med':>6} {'F sd(log)':>9} {'model':>6} | {'D n':>4} {'D mean':>7} {'D med':>6} {'model':>6}")
    for row in table:
        lo, hi = row["lo"], row["hi"]
        for slot in ("F", "D"):
            rs = [r for r in out if lo <= r["ov"] <= hi and r["slot"] == slot and r["cgp"] >= 200 and r.get("peak_gp", 0) >= 82]
            v = sorted(r["peak82"] for r in rs)
            row[slot + "n"] = len(v)
            row[slot + "mean"] = sum(v) / len(v) if v else float("nan")
            row[slot + "med"] = v[len(v) // 2] if v else float("nan")
            lg = [math.log(x) for x in v if x > 0]
            mu = sum(lg) / len(lg) if lg else 0
            row[slot + "sdlog"] = (sum((x - mu) ** 2 for x in lg) / max(1, len(lg) - 1)) ** 0.5 if lg else float("nan")
            row[slot + "model"] = prior_pts(hi if hi < 999 else 129, slot)
        print(f"{lo:>4}-{hi:<4} {row['Fn']:>4} {row['Fmean']:>7.1f} {row['Fmed']:>6.1f} {row['Fsdlog']:>9.2f} {row['Fmodel']:>6.0f} | "
              f"{row['Dn']:>4} {row['Dmean']:>7.1f} {row['Dmed']:>6.1f} {row['Dmodel']:>6.0f}")

    print("\nExpected peak WAR per pick (busts = 0): realized at peak ages (with games played; r82 = per 82 games) vs the")
    print("model's pNHL x games share x E[WAR | regular], now and before 2026-12-12")
    print(f"{'picks':>9} {'F real':>7} {'F r82':>6} {'F model':>8} {'F old':>6} | {'D real':>7} {'D r82':>6} {'D model':>8} {'D old':>6}")
    se = [0.0, 0.0]
    for row in table:
        lo, hi = row["lo"], row["hi"]
        line = f"{lo:>4}-{hi:<4}"
        for slot in ("F", "D"):
            rs = [r for r in out if lo <= r["ov"] <= hi and r["slot"] == slot and "peak_war" in r]
            real = sum(r["peak_war"] for r in rs) / len(rs) if rs else float("nan")
            r82 = sum(r["peak_war82"] for r in rs) / len(rs) if rs else float("nan")
            ov = hi if hi < 999 else 129
            model = pnhl(ov) * PROS_GP * exp_war(slot, prior_pts(ov, slot), sig0(ov))
            old = old_pnhl(ov) * exp_war(slot, old_prior_pts(ov, slot))
            se[0] += len(rs) * (model - real) ** 2
            se[1] += len(rs) * (old - real) ** 2
            row[slot + "real"], row[slot + "r82"], row[slot + "mwar"], row[slot + "old"] = real, r82, model, old
            line += f" {real:>7.2f} {r82:>6.2f} {model:>8.2f} {old:>6.2f} |"
        print(line.rstrip(" |"))
    print(f"picks-weighted squared error over the bands: model {se[0]:.0f}, before {se[1]:.0f}")
    if "--json" in sys.argv:
        with open(sys.argv[sys.argv.index("--json") + 1], "w") as f:
            json.dump({"bands": table, "era": era, "picks": out}, f)


if __name__ == "__main__":
    main()
