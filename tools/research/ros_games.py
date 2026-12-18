"""Availability for the rest of the season (not just next week). Backtest on this season's weekly NHL games.

The build's availability (AV_SK: k 2, weeks back weigh 0.5 each) was tuned to predict NEXT week's games. The
rest-of-season projection multiplied it by every game left, so a few missed games now (day-to-day) cut a whole season.
Here: at each cut week c, each player's availability from weeks <= c (prior = preseason projected GP / 84 with weight k,
week i back weighted lam^i, injured weeks left out) predicts his share of team games over weeks c+1 .. the last stored
week. Players on the injury list on the cut night are left out (their absence is tools/research/injury_return.py's).
Error = squared (predicted - actual) games over the future weeks, summed.

    python tools/research/ros_games.py
"""
import datetime as dt
import glob
import json
import os
import re
import subprocess
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
RAW = os.path.join(ROOT, "raw", "2026-27")
NG = 84


def load():
    W = json.load(open(os.path.join(RAW, "avail", "weeks.json")))
    weeks = sorted(((int(k), v) for k, v in W.items()), key=lambda x: x[0])
    inj = json.load(open(os.path.join(RAW, "avail", "injury_days.json")))
    team_days = defaultdict(set)
    for f in glob.glob(os.path.join(RAW, "gamelog", "*.json")):
        d = json.load(open(f))
        day = os.path.basename(f)[:10]
        for kind in ("s", "g"):
            for row in (d.get(kind) or {}).values():
                team_days[row[0]].add(day)
    js = ("global.window=global;global.DP={};require(process.argv[1]);"
          "console.log(JSON.stringify((DP.players||[]).filter(p=>p.nhl).map(p=>[p.n,p.nhl,p.nt||p.t,(p.pre||p.p26||[0])[0],p.pos])))")
    P = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "data", "league.js")], capture_output=True, text=True, check=True).stdout)
    return weeks, inj, team_days, P


def main():
    weeks, inj, team_days, P = load()
    wk_days = {n: (v["s"], v["e"]) for n, v in weeks}
    tg = {t: {n: sum(1 for d in ds if s <= d <= e) for n, (s, e) in wk_days.items()} for t, ds in team_days.items()}
    # injury statuses per (name, week): 'out' (IR/OUT) or 'dtd'
    stat = defaultdict(dict)
    for day, items in inj.items():
        wn = next((n for n, (s, e) in wk_days.items() if s <= day <= e), None)
        for nm, team, st, *_ in items:     # a 4th field (F/D/G) since 2026-12-18
            k = "out" if re.search(r"\b(IR|LTIR|OUT|Injured)\b", st or "", re.I) else "dtd" if re.search(r"DTD|day", st or "", re.I) else None
            if k and wn:
                prev = stat[nm.lower()].get(wn)
                stat[nm.lower()][wn] = "out" if "out" in (prev, k) else k
    on_list = {d: {it[0].lower() for it in items} for d, items in inj.items()}
    gp = {n: v["gp"] for n, v in weeks}
    order = [n for n, _ in weeks]
    last = order[-1]

    def avail(p, c, k, lam, skip_dtd):
        name, nid, team, pre, pos = p
        a0 = min(1.0, (pre or 0) / NG)
        num = den = 0.0
        hw = stat.get(name.lower(), {})
        for i, w in enumerate([w for w in order if w <= c]):
            row = gp[w].get(str(nid))
            g = row[0] if row else 0
            tt = row[1] if row and row[1] and "," not in row[1] and row[1] in tg else team
            t_games = tg.get(tt, {}).get(w, 0)
            if not t_games:
                continue
            s = hw.get(w)
            if g < t_games and (s == "out" or (skip_dtd and s == "dtd")):
                continue
            wt = lam ** (c - w)
            num += wt * min(g, t_games)
            den += wt * t_games
        return (k * a0 + num) / (k + den) if k + den else a0

    def samples(c):
        cut_day = wk_days[c][1]
        out = []
        for p in P:
            name, nid, team, pre, pos = p
            if pos == "G" or team not in tg:
                continue
            if any(name.lower() in on_list.get(d, ()) for d in (cut_day,)):
                continue
            played_before = sum((gp[w].get(str(nid)) or [0])[0] for w in order if w <= c)
            if not played_before:
                continue
            fut_t = sum(tg[team].get(w, 0) for w in order if w > c)
            fut_g = sum(min((gp[w].get(str(nid)) or [0])[0], tg[team].get(w, 0)) for w in order if w > c)
            if fut_t:
                out.append((p, fut_t, fut_g))
        return out

    cuts = [c for c in order if 3 <= c <= last - 2]
    S = {c: samples(c) for c in cuts}
    print(f"weeks {order[0]}-{last}; cuts {cuts}; samples per cut {[len(S[c]) for c in cuts]}")
    res = []
    for skip_dtd in (False, True):
        for k in (1, 2, 4, 8, 16, 32):
            for lam in (0.5, 0.7, 0.85, 1.0):
                err = n = 0.0
                for c in cuts:
                    for p, ft, fg in S[c]:
                        a = avail(p, c, k, lam, skip_dtd)
                        err += (a * ft - fg) ** 2
                        n += 1
                res.append((err / n, k, lam, skip_dtd))
    res.sort()
    cur = next(r for r in res if r[1] == 2 and r[2] == 0.5 and not r[3])
    print(f"current (k 2, lam 0.5, DTD weeks counted): mean squared error {cur[0]:.2f} games^2")
    for r in res[:8]:
        print(f"  k {r[1]:>2}, lam {r[2]:.2f}, DTD weeks {'left out' if r[3] else 'counted '}: {r[0]:.2f}")

    # players ON the list on the cut night: availability x games left (current) vs availability x (games left - the
    # games his listing still misses on average, injury_return.py), with and without DTD weeks in the availability
    sys.path.insert(0, HERE)
    import injury_return as IR
    lists = IR.lists_by_date()
    missed = {"Day-to-day": 4.5, "DTD (no estimate)": 6.8, "Week-to-week": 13.8, "OUT (no estimate)": 13.3,
              "IR (no estimate)": 18.9, "Months": 24.1}
    byname = {p[0].lower(): p for p in P}
    curves, past = {}, {}
    curves["all"] = {g: IR.km_surv(v, 84) for g, v in IR.samples(0)[0].items()}
    curves["reg"] = IR.build_curves()[0]          # what the data build uses (injury_return.json)
    rows = []
    for c in cuts:
        cut_day = wk_days[c][1]
        items = lists.get(cut_day) or []
        for it in items:
            g = IR.group(it.get("status"), it.get("ret"))
            p = byname.get((it.get("name") or "").lower())
            if not g or not p or p[4] == "G" or p[2] not in tg:
                continue
            team = p[2]
            fut_t = sum(tg[team].get(w, 0) for w in order if w > c)
            fut_g = sum(min((gp[w].get(str(p[1])) or [0])[0], tg[team].get(w, 0)) for w in order if w > c)
            if not fut_t:
                continue
            m = fut_t if g == "Season" else missed.get(g, 0)
            pre_g = tg[team].get(c, 0) and int(cut_day in team_days[team])
            if cut_day not in past:      # curves from what was known on the cut night only
                by = IR.samples(40, until=cut_day)[0]
                past[cut_day] = {gg: IR.km_surv(v, 84) for gg, v in by.items()}
            cvs = dict(curves, past=past[cut_day])
            mw = {k: (IR.missed_in(cv[g], pre_g + fut_t) - IR.missed_in(cv[g], pre_g)) if g in cv else m
                  for k, cv in cvs.items()}
            rows.append((g, fut_t, fut_g, avail(p, c, 2, 0.5, False), avail(p, c, 2, 0.5, True), m, mw, p[3] or 0))
    print(f"\nOn the list at a cut: {len(rows)} player-cuts")
    tot = defaultdict(lambda: [0, 0.0, 0.0, 0.0, 0.0, 0.0])
    for g, ft, fg, a, a2, m, mw, pr in rows:
        for key in (g, "all"):
            t = tot[key]
            t[0] += 1
            t[1] += (a * ft - fg) ** 2
            t[2] += (a * max(0, ft - m) - fg) ** 2
            t[3] += (a2 * max(0, ft - m) - fg) ** 2
            t[4] += a * ft - fg
            t[5] += a2 * max(0, ft - m) - fg
    print(f"{'listed as':<20} {'n':>4} {'now':>8} {'minus absence':>14} {'+ DTD weeks out':>16} {'bias now':>9} {'bias new':>9}")
    for key, t in sorted(tot.items(), key=lambda x: -x[1][0]):
        n = t[0]
        print(f"{key:<20} {n:4d} {t[1] / n:8.1f} {t[2] / n:14.1f} {t[3] / n:16.1f} {t[4] / n:9.2f} {t[5] / n:9.2f}")

    # how much of the listing's mean absence to take off (the availability already carries some of it)
    print("\nshare of the mean absence taken off (DTD weeks left out of the availability):")
    for sc in [x / 10 for x in range(0, 13)]:
        e = sum((a2 * max(0, ft - sc * m) - fg) ** 2 for g, ft, fg, a, a2, m, mw, pr in rows) / len(rows)
        b = sum(a2 * max(0, ft - sc * m) - fg for g, ft, fg, a, a2, m, mw, pr in rows) / len(rows)
        e1 = sum((a * max(0, ft - sc * m) - fg) ** 2 for g, ft, fg, a, a2, m, mw, pr in rows) / len(rows)
        print(f"  {sc:.1f}: mean squared error {e:5.1f}, bias {b:+.2f}   (DTD weeks counted: {e1:5.1f})")
    print("\nby listing, half the mean absence off (DTD weeks left out): now -> new")
    for key in sorted({r[0] for r in rows}, key=lambda k: -sum(r[0] == k for r in rows)):
        rr = [r for r in rows if r[0] == key]
        e0 = sum((a * ft - fg) ** 2 for g, ft, fg, a, a2, m, mw, pr in rr) / len(rr)
        e5 = sum((a2 * max(0, ft - 0.5 * m) - fg) ** 2 for g, ft, fg, a, a2, m, mw, pr in rr) / len(rr)
        best = min((sum((a2 * max(0, ft - sc / 10 * m) - fg) ** 2 for g, ft, fg, a, a2, m, mw, pr in rr), sc / 10)
                   for sc in range(0, 16))
        print(f"  {key:<20} n {len(rr):3d}: {e0:5.1f} -> {e5:5.1f}   (best share alone {best[1]:.1f})")

    print("\nexpected games missed in the window from the injury list's return curve (tools/research/injury_return.py):")
    for nm, sub in (("everyone", rows), ("preseason projection 40+ games", [r for r in rows if r[7] >= 40])):
        n = len(sub)
        print(f"  {nm} (n {n}):")
        for lab, f in (("availability x games left (before)", lambda r: r[3] * r[1]),
                       ("half the mean absence off", lambda r: r[4] * max(0, r[1] - 0.5 * r[5])),
                       ("return curve, all listed players", lambda r: r[4] * (r[1] - r[6]["all"])),
                       ("return curve the build uses (40+ games)", lambda r: r[4] * (r[1] - r[6]["reg"])),
                       ("return curve 40+, DTD weeks counted", lambda r: r[3] * (r[1] - r[6]["reg"])),
                       ("return curve 40+, lists before the cut only", lambda r: r[4] * (r[1] - r[6]["past"]))):
            e = sum((f(r) - r[2]) ** 2 for r in sub) / n
            b = sum(f(r) - r[2] for r in sub) / n
            print(f"    {lab:<40} mean squared error {e:5.1f}, bias {b:+.2f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
