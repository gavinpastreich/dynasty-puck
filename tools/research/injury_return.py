"""How many of his team's games does a player on tonight's injury list still miss? Backtest of the nightly injury lists
(tools/research/injuries.json, Daily Faceoff team pages, committed by the refresh since 2026-09-26) against the NHL game
logs (raw/<season>/gamelog/<date>.json: every player who played that day).

Each night's list is one sample per listed player: the number of his team's games from that date on until his next
NHL game. Players not back by the last stored game day are censored, so the averages are Kaplan-Meier restricted means
(up to CAP team games). Groups: the list's expected return ("Season", "Months", "Week-to-week", "Day-to-day") or, with
none given, its status (IR, OUT, DTD).

    python tools/research/injury_return.py           (needs the git history of injuries.json: a full clone)
    python tools/research/injury_return.py --write   (the return curves the data build uses: injury_return.json)
"""
import glob
import json
import os
import subprocess
import sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"))
REL = "tools/research/injuries.json"
CAP = 40


def group(status, ret):
    ret = (ret or "").strip()
    if ret in ("Season", "Months", "Week-to-week", "Day-to-day"):
        return ret
    if ret in ("In camp", "Not in camp", "Misses opener"):
        return None
    s = (status or "").upper()
    return {"IR": "IR (no estimate)", "LTIR": "IR (no estimate)", "OUT": "OUT (no estimate)", "DTD": "DTD (no estimate)"}.get(s)


def lists_by_date():
    out = {}
    revs = subprocess.run(["git", "log", "--format=%H", "--", REL], cwd=ROOT, capture_output=True, text=True, check=True).stdout.split()
    for h in revs:                       # newest first: keep the last list of each day
        try:
            d = json.loads(subprocess.run(["git", "show", f"{h}:{REL}"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
        except (subprocess.CalledProcessError, json.JSONDecodeError):
            continue
        day = d.get("updated")
        if day and day not in out:
            out[day] = d.get("items", [])
    return out


def name_ids(with_pre=False):
    js = ("global.window=global;global.DP={};require(process.argv[1]);const P=DP.players||[];"
          "console.log(JSON.stringify(P.filter(p=>p.nhl).map(p=>[p.n,p.nhl,(p.pre||p.p26||[0])[0]||0])))")
    rows = json.loads(subprocess.run(["node", "-e", js, os.path.join(ROOT, "data", "league.js")], capture_output=True, text=True, check=True).stdout)
    ids = {n.lower(): pid for n, pid, _ in rows}
    return (ids, {pid: g for _, pid, g in rows}) if with_pre else ids


def km_mean(samples, cap):
    """samples: (missed, censored). Kaplan-Meier restricted mean of 'games missed' up to cap, and the share back within k."""
    ev = defaultdict(int)
    cen = defaultdict(int)
    for m, c in samples:
        m = min(m, cap)
        (cen if c or m >= cap else ev)[m] += 1
    at_risk, surv, mean, prev_t, back = len(samples), 1.0, 0.0, 0, {}
    for t in sorted(set(ev) | set(cen)):
        mean += surv * (t - prev_t)
        prev_t = t
        if ev[t]:
            surv *= 1 - ev[t] / at_risk
        at_risk -= ev[t] + cen[t]
        for k in (1, 3, 8, 20):
            if t < k:
                back[k] = 1 - surv
    mean += surv * (cap - prev_t)
    return mean, back


def km_surv(samples, cap):
    """Kaplan-Meier curve: surv[j] = share still out for his team's game j + 1 (j = 0 .. cap - 1). Past the last
    follow-up the curve stays at its last value."""
    ev = defaultdict(int)
    cen = defaultdict(int)
    for m, c in samples:
        m = min(m, cap)
        (cen if c or m >= cap else ev)[m] += 1
    at_risk, surv, out = len(samples), 1.0, []
    for t in range(cap):
        if ev[t] and at_risk:
            surv *= 1 - ev[t] / at_risk
        at_risk -= ev[t] + cen[t]
        out.append(surv)
    return out


def missed_in(curve, n):
    """Expected games missed out of his team's next n games: the area under the curve up to n."""
    n = max(0, int(round(n)))
    return sum(curve[:n]) + (curve[-1] * (n - len(curve)) if n > len(curve) else 0)


_CACHE = {}


def samples(min_pre=0, until="9999"):
    """{group: [(team games missed, censored)]} from every nightly list, the day of each sample, and the unmatched names.
    min_pre: only players whose preseason projection was at least this many games (0 = everyone). until: use only lists
    and game logs before this date (what was known then)."""
    files = sorted(f for f in glob.glob(os.path.join(RAW, "gamelog", "*.json")) if os.path.basename(f)[:10] < until)
    played, team_days = defaultdict(set), defaultdict(set)
    for f in files:
        day = os.path.basename(f)[:10]
        d = json.load(open(f, encoding="utf-8"))
        for kind in ("s", "g"):
            for pid, row in (d.get(kind) or {}).items():
                played[int(pid)].add(day)
                team_days[row[0]].add(day)
    last = os.path.basename(files[-1])[:10]
    team_days = {t: sorted(v) for t, v in team_days.items()}
    if "ids" not in _CACHE:
        _CACHE["ids"], _CACHE["lists"] = name_ids(with_pre=True), lists_by_date()
    ids, pre = _CACHE["ids"]
    by, by_day, miss_name = defaultdict(list), defaultdict(list), set()
    for day, items in sorted(_CACHE["lists"].items()):
        if day > last:
            continue
        for it in items:
            g = group(it.get("status"), it.get("ret"))
            if not g:
                continue
            pid = ids.get((it.get("name") or "").lower())
            t = it.get("team")
            if not pid or t not in team_days:
                miss_name.add(it.get("name"))
                continue
            if pre.get(pid, 0) < min_pre:
                continue
            ahead = [x for x in team_days[t] if x >= day]
            back = min((x for x in played[pid] if x >= day), default=None)
            if back is None:
                by[g].append((len(ahead), True))
            else:
                by[g].append((sum(1 for x in ahead if x < back), False))
            by_day[g].append(day)
    return by, by_day, miss_name, last


OUT = os.path.join(HERE, "injury_return.json")
MIN_PRE, MIN_RISK = 40, 50


def build_curves(min_pre=MIN_PRE, cap=84, min_risk=MIN_RISK):
    """Return curves for the data build: players projected for 40+ games before the season (the ones a rest-of-season
    number matters for; fringe players who heal and go to the AHL never 'come back' in the NHL logs). Each curve is
    kept while at least min_risk nights are still being followed; past that the last ten games' return rate carries on."""
    by, _, miss, last = samples(min_pre)
    out = {}
    for g, v in by.items():
        c = km_surv(v, cap)
        if g == "Season":
            out[g] = [1.0] * cap
            continue
        risk = [sum(1 for m, _ in v if m >= j) for j in range(cap)]
        T = max([j for j in range(cap) if risk[j] >= min_risk] or [0])
        if T < cap - 1 and T >= 10 and c[T - 10] > 0:
            h = 1 - (c[T] / c[T - 10]) ** 0.1
            c = c[:T + 1] + [c[T] * (1 - h) ** (j - T) for j in range(T + 1, cap)]
        out[g] = [round(x, 4) for x in c]
    return out, by, last


def write_curves():
    curves, by, last = build_curves()
    L = lists_by_date()
    doc = {"_": "tools/research/injury_return.py --write: share of listed players still out for each of his team's next "
                "84 games, by the list's expected return (or status). Read by tools/build_data.py (rest-of-season games).",
           "lists": [min(L), max(L)], "games_to": last, "min_pre": MIN_PRE, "nights": {g: len(v) for g, v in by.items()},
           "curves": curves}
    json.dump(doc, open(OUT, "w", encoding="utf-8"), separators=(",", ":"))
    print(f"wrote {os.path.relpath(OUT, ROOT)}")
    for g, c in curves.items():
        print(f"  {g:<20} expected games missed of the next 10 / 30 / 54: "
              f"{missed_in(c, 10):4.1f} / {missed_in(c, 30):4.1f} / {missed_in(c, 54):4.1f}")


def main():
    if "--write" in sys.argv:
        write_curves()
        return 0
    by, by_day, miss_name, last = samples()
    L = lists_by_date()
    print(f"{len(L)} nightly lists ({min(L)} to {max(L)}), game logs to {last}; {len(miss_name)} names not matched")
    print(f"\n{'listed as':<20} {'nights':>6} {'still out':>9} {'mean missed':>12} {'back in 1':>9} {'in 3':>6} {'in 8':>6} {'in 20':>6}")
    res = {}
    for g in ("Day-to-day", "DTD (no estimate)", "Week-to-week", "OUT (no estimate)", "IR (no estimate)", "Months", "Season"):
        s = by.get(g) or []
        if not s:
            continue
        m, b = km_mean(s, CAP)
        res[g] = round(m, 1)
        print(f"{g:<20} {len(s):6d} {sum(1 for _, c in s if c):9d} {m:12.1f} {b.get(1, 0):9.0%} {b.get(3, 0):6.0%} {b.get(8, 0):6.0%} {b.get(20, 0):6.0%}")
    print(f"\nmean team games still missed (restricted to {CAP}):", json.dumps(res))
    # stability: the same means from the lists before / from mid-November (the later half is censored sooner)
    for lo, hi, nm in (("", "2026-11-15", "lists to Nov 14"), ("2026-11-15", "9999", "lists from Nov 15")):
        row = {}
        for g in res:
            s2 = [x for x, d in zip(by[g], by_day[g]) if lo <= d < hi]
            if len(s2) >= 30:
                row[g] = round(km_mean(s2, min(CAP, 20))[0], 1)
        print(f"  {nm} (restricted to 20):", json.dumps(row))
    return 0


if __name__ == "__main__":
    sys.exit(main())
