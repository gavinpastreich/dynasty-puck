"""Injured players week by week: the weekly model's on/off rule vs the injury list's return curve. Backtest.

The weekly model (E.injuredOut in assets/js/engine.js) treats a player on tonight's injury list as out for whole lineup
weeks and then fully back: IR/OUT with no estimate 1 week (the week being set), week-to-week 2, months 8, season all;
day-to-day never out. tools/research/injury_return.py has, for each listing, the share of players still out at each of
their team's next games. Here: on the night before each week w (3 .. last), every skater on the list (projected for 40+
games before the season) gets a prediction of his games in week w and w + 1:
  rule:  0 if the rule has him out that week, else availability x team games
  curve: availability x the sum over his team's games that week of the share back by then
  long-run: the same with the long-run availability (day-to-day weeks left out too, as the season projection)
Availability = the build's p.av from the weeks before (k 2, lam 0.5, injured weeks left out). Target = his NHL games
that week. Also: the curve built only from lists before each night (what was known then).

    python tools/research/injury_weeks.py           (full clone: needs the git history of injuries.json)
    python tools/research/injury_weeks.py --al-out al.json   the long-run share as of each lock (calib_weeks.js --al)
"""
import os
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import injury_return as IR  # noqa: E402
import ros_games as RG  # noqa: E402

RULE_WEEKS = {"Season": 99, "Months": 8, "Week-to-week": 2, "IR (no estimate)": 1, "OUT (no estimate)": 1}


def main():
    weeks, inj, team_days, P = RG.load()
    wk_days = {n: (v["s"], v["e"]) for n, v in weeks}
    order = [n for n, _ in weeks]
    gp = {n: v["gp"] for n, v in weeks}
    tdays = {t: sorted(ds) for t, ds in team_days.items()}
    tg = {t: {n: sum(1 for d in ds if s <= d <= e) for n, (s, e) in wk_days.items()} for t, ds in team_days.items()}
    hurt, dtd = defaultdict(set), defaultdict(set)
    for day, items in inj.items():
        wn = next((n for n, (s, e) in wk_days.items() if s <= day <= e), None)
        for nm, team, st in items:
            grp = IR.group(st, "")
            if wn and grp in ("IR (no estimate)", "OUT (no estimate)"):
                hurt[nm.lower()].add(wn)
            elif wn and (grp == "DTD (no estimate)" or "game-time" in (st or "").lower()):
                dtd[nm.lower()].add(wn)

    def avail(p, c, skip_dtd=False):
        name, nid, team, pre, pos = p
        a0 = min(1.0, (pre or 0) / RG.NG)
        num = den = 0.0
        for w in [w for w in order if w <= c]:
            row = gp[w].get(str(nid))
            g = row[0] if row else 0
            tt = row[1] if row and row[1] and "," not in row[1] and row[1] in tg else team
            t_games = tg.get(tt, {}).get(w, 0)
            if not t_games or (w in hurt.get(name.lower(), ()) and g < t_games):
                continue
            if skip_dtd and w in dtd.get(name.lower(), ()) and g < t_games:
                continue
            wt = 0.5 ** (c - w)
            num += wt * min(g, t_games)
            den += wt * t_games
        return (2 * a0 + num) / (2 + den) if 2 + den else a0

    if "--al-out" in sys.argv:   # long-run shares as of each lock, for tools/research/calib_weeks.js --al
        import json
        f = sys.argv[sys.argv.index("--al-out") + 1]
        json.dump({w: {str(p[1]): round(avail(p, w - 1, True), 4) for p in P if p[4] != "G"} for w in order}, open(f, "w"))
        print(f"long-run shares for weeks {order[0]}-{order[-1]} -> {f}")
        return

    lists = IR.lists_by_date()
    cur = IR.build_curves()[0]
    byname = {p[0].lower(): p for p in P}
    past = {}
    rows = []
    for w in order:
        if w < 3:
            continue
        night = wk_days[w - 1][1]            # the night before week w: lineups for week w are being set
        if night not in past:
            by = IR.samples(IR.MIN_PRE, until=night)[0]
            past[night] = {g: IR.km_surv(v, 84) for g, v in by.items()}
        for it in lists.get(night) or []:
            g = IR.group(it.get("status"), it.get("ret"))
            p = byname.get((it.get("name") or "").lower())
            if not g or not p or p[4] == "G" or p[2] not in tg or (p[3] or 0) < IR.MIN_PRE:
                continue
            team, a, a2 = p[2], avail(p, w - 1), avail(p, w - 1, True)
            ahead = [d for d in tdays[team] if d >= night]
            for off in (0, 1):
                wk = w + off
                if wk not in wk_days:
                    continue
                s, e = wk_days[wk]
                idx = [j for j, d in enumerate(ahead) if s <= d <= e]
                n_games = len(idx)
                if not n_games:
                    continue
                actual = min((gp[wk].get(str(p[1])) or [0])[0], n_games)
                rule = 0.0 if off < RULE_WEEKS.get(g, 0) else a * n_games
                back = lambda cv: sum(1 - (cv[j] if j < len(cv) else cv[-1]) for j in idx)
                c_now = a * back(cur[g]) if g in cur else a * n_games
                c_past = a * back(past[night][g]) if g in past[night] else c_now
                c_long = a2 * back(cur[g]) if g in cur else a2 * n_games
                rows.append((g, off, actual, rule, c_now, c_past, a * n_games, c_long))
    print(f"{len(rows)} player-weeks (skaters on the list the night before a week, weeks 3-{order[-1]})")
    print(f"{'':<20} {'week':>4} {'n':>4} {'rule':>9} {'curve':>9} {'past lists':>9} {'no injury':>9} {'long-run':>9}   (mean squared error, games^2, and bias)")
    for off in (0, 1):
        for key in ["all"] + sorted({r[0] for r in rows}):
            rr = [r for r in rows if r[1] == off and (key == "all" or r[0] == key)]
            if len(rr) < 10:
                continue
            n = len(rr)
            mse = [sum((r[i] - r[2]) ** 2 for r in rr) / n for i in (3, 4, 5, 6, 7)]
            bias = [sum(r[i] - r[2] for r in rr) / n for i in (3, 4, 5, 6, 7)]
            print(f"{key:<20} {'+' + str(off):>4} {n:4d} " + " ".join(f"{m:5.2f}{b:+.1f}".rjust(9) for m, b in zip(mse, bias)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
