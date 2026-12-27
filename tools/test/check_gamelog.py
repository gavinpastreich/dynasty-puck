"""Checks for the game logs (tools/research/game_log.py -> data/gl/*.js) against the season totals in data/league.js.

Each player's games must add up to his season line (p.ytd, the NHL's season-to-date totals through the day before the build: one date-range query, not the per-day ones): games
played, goals, assists, PIM, shots, special-teams points, hits, blocks, takeaways; goalies' games, wins and
shutouts. Players whose NHL team played after the last stored day and before the build are left out (the season
line already has that game), except that a team whose only such game is on the build's own day counts when its log
still adds up (an afternoon build often runs before puck drop). Rows must be well formed, one per day, in order.

    python tools/test/check_gamelog.py
"""
import datetime as dt
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
fails, n = [], 0


def ok(cond, msg):
    global n
    n += 1
    if not cond:
        fails.append(msg)


src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
meta = json.loads(re.search(r"DP\.meta=(\{.*?\});\n", src, re.S).group(1))
players = {p["id"]: p for p in json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))}
nhl = json.loads(re.search(r"DP\.nhl=(\{.*?\});\n", src, re.S).group(1))
day0 = dt.date.fromisoformat(meta["weeks"][0]["start"])
# the NHL game day the build ran on (Eastern, rolling over at 4 AM, as tools/scoreboard.py counts it)
sys.path.insert(0, os.path.join(ROOT, "tools"))
import scoreboard as SB  # noqa: E402
_b = dt.datetime.fromisoformat(meta["built"].replace("Z", "+00:00"))
built = SB.game_day(_b if _b.tzinfo else _b.replace(tzinfo=dt.timezone.utc))   # the build stamps UTC

files = sorted(glob.glob(os.path.join(ROOT, "data", "gl", "*.js")))
ok(len(files) >= 25, f"a game-log file for most NHL teams (got {len(files)})")
logs = {}
for f in files:
    txt = open(f, encoding="utf-8").read()
    m = re.search(r"DP\.gl\[\"([A-Z]+)\"\]=(\{.*\});\n$", txt, re.S)
    ok(m is not None, f"{os.path.basename(f)} has the DP.gl[team] form")
    if not m:
        continue
    doc = json.loads(m.group(2))
    ok(doc.get("day0") == meta["weeks"][0]["start"], f"{os.path.basename(f)}: day 0 is the season's first day")
    for fid, rows in doc["p"].items():
        ok(fid in players, f"{fid} in {os.path.basename(f)} is a player in data/league.js")
        logs[fid] = rows
last = max((r[0] for rows in logs.values() for r in rows), default=-1)
ok(last >= 0, "the logs have games")
# teams that played after the last stored day, up to the build (the build's own game day only once games could have
# started: a morning build, after the 4 AM rollover, has none of that day's games in either the logs or the season line)
from zoneinfo import ZoneInfo  # noqa: E402
_et = (_b if _b.tzinfo else _b.replace(tzinfo=dt.timezone.utc)).astimezone(ZoneInfo("America/New_York"))
upto = (built - day0).days - (1 if _et.date() == built and _et.hour < 12 else 0)
late = {t for t, rows in (nhl.get("sched") or {}).items() for r in rows if last < r[0] <= upto}
# of those, teams whose only such game is on the build's own day: an afternoon build may have run before puck drop,
# so their season line may or may not have that game yet (the schedule has no start times). They count when the log
# adds up to the season line as it stands; otherwise they are left out like the other late teams.
today = {t for t in late if all(not (last < r[0] < upto) for r in nhl["sched"][t])} if upto == (built - day0).days else set()

match = checked = 0
bad = []
for fid, rows in logs.items():
    p = players.get(fid)
    if not p:
        continue
    G = p.get("pos") == "G"
    width = 11 if G else 14
    ok(all(len(r) == width for r in rows), f"{p['n']}: rows of {width} fields")
    if G:   # the NHL's saves: at most the shots; at least the shots less the goals (a goal isn't always a shot)
        ok(all(r[7] - r[6] <= r[10] <= r[7] for r in rows), f"{p['n']}: saves between shots less goals and shots")
    days = [r[0] for r in rows]
    ok(days == sorted(set(days)), f"{p['n']}: one row per day, in order")
    ok(all(0 <= r[-1] <= 80 for r in rows), f"{p['n']}: ice time per game between 0 and 80 minutes")
    teams = {r[1] for r in rows}
    ok(all(r[1] in nhl["sched"] and r[2] in nhl["sched"] and r[1] != r[2] for r in rows), f"{p['n']}: team and opponent are NHL teams")
    ok(all(any(x[0] == r[0] and x[1] == r[2] and x[2] == r[3] for x in nhl["sched"].get(r[1], [])) for r in rows),
       f"{p['n']}: every game is on the NHL schedule (date, opponent, home/road)")
    y = p.get("ytd")
    lt = ({p.get("nt")} | teams) & late
    if not y or (lt - today):
        continue
    if G:
        got = [len(rows), sum(r[5] for r in rows), sum(r[8] for r in rows)]
        want = [y[0], y[1], y[4]]
    else:
        got = [len(rows)] + [sum(r[i] for r in rows) for i in range(4, 12)]
        want = [y[0], y[2], y[3], y[4], y[5], y[6], y[7], y[8], y[9]]
    if lt and got != want:
        continue   # played today after an afternoon build: can't tell which side has the game
    checked += 1
    if got == want:
        match += 1
    else:
        bad.append(f"{p['n']} log {got} vs season {want}")

ok(checked >= 300, f"at least 300 players comparable with their season line (got {checked})")
share = match / max(1, checked)
ok(share >= 0.97, f"97%+ of players' games add up to their season line (got {share:.1%}; e.g. {bad[:3]})")
# data/streaks.js: recount every streak and quality start from the game logs, by the definitions in the docstring
spath = os.path.join(ROOT, "data", "streaks.js")
ok(os.path.exists(spath), "data/streaks.js is published")
if os.path.exists(spath):
    m = re.search(r"DP\.streaks=(\{.*\});\n$", open(spath, encoding="utf-8").read(), re.S)
    ok(m is not None, "streaks.js has the DP.streaks form")
    S = json.loads(m.group(1)) if m else {"sk": {}, "gk": {}, "lgSv": None, "teamLast": {}}
    gl = [r for fid, rows in logs.items() if players.get(fid, {}).get("pos") == "G" for r in rows]
    lg = sum(r[10] for r in gl) / max(1, sum(r[7] for r in gl))
    ok(S.get("lgSv") is not None and abs(S["lgSv"] - lg) < 1e-6, f"league save % is the logs' saves / shots ({S.get('lgSv')} vs {lg:.6f})")
    ok(0.86 < (S.get("lgSv") or 0) < 0.93, "league save % is in a believable range")
    ok(S.get("qs") == [20, 0.885, 0.85], "quality-start thresholds are Hockey-Reference's (20 shots, .885, .850)")
    relief = {fid for fid, rows in logs.items() if players.get(fid, {}).get("pos") == "G" and not any(r[4] for r in rows)}
    ok(set(S["sk"]) | set(S["gk"]) == set(logs) - relief, "a streak line for every player with a game log (goalies: with a start), and no one else")
    tl = {}
    for rows in logs.values():
        for r in rows:
            tl[r[1]] = max(tl.get(r[1], -1), r[0])
    ok(S.get("teamLast") == tl, "each NHL team's latest game day matches the logs")
    sbad = []
    for fid, rows in logs.items():
        G = players.get(fid, {}).get("pos") == "G"
        if G:
            st = [r for r in rows if r[4]]
            if not st:
                ok(fid not in S["gk"], "goalies with no starts have no quality-start line")
                continue
            def q(r):
                sv = r[10] / r[7] if r[7] else None
                return sv is not None and (sv >= lg - 1e-9 or (r[7] <= 20 and sv >= 0.885))
            ws = 0
            for r in reversed(st):
                if not r[5]:
                    break
                ws += 1
            l5 = st[-5:]
            want = [len(st), sum(map(q, st)), sum(1 for r in st if r[7] and r[10] / r[7] < 0.85), ws,
                    len(l5), sum(map(q, l5)), sum(r[7] for r in l5), sum(r[6] for r in l5), rows[-1][0], sum(r[10] for r in l5)]
            got = S["gk"].get(fid)
        else:
            pts = [r[4] + r[5] > 0 for r in rows]
            gls = [r[4] > 0 for r in rows]
            run = lambda xs: next((i for i, x in enumerate(reversed(xs)) if not x), len(xs))
            since = lambda xs: next((i for i, x in enumerate(reversed(xs)) if x), len(xs))
            ps = run(pts)
            best = cur = 0
            for x in pts:
                cur = cur + 1 if x else 0
                best = max(best, cur)
            tail = rows[len(rows) - ps:] if ps else []
            want = [len(rows), ps, sum(r[4] for r in tail), sum(r[5] for r in tail), run(gls), since(gls), since(pts), best, rows[-1][0]]
            got = S["sk"].get(fid)
        if got != want:
            sbad.append(f"{players.get(fid, {}).get('n', fid)} {got} vs {want}")
    ok(not sbad, f"every streak and quality-start count recounts the same from the logs ({len(sbad)} differ, e.g. {sbad[:3]})")
    allg = [v for v in S["gk"].values()]
    ok(all(v[1] <= v[0] and v[2] <= v[0] and v[1] + v[2] <= v[0] and v[3] <= v[0] and v[5] <= v[4] <= 5 for v in allg),
       "quality and really bad starts never overlap or exceed starts")
    # the streak test (bt): recount the point-streak and goal-drought buckets from the logs
    import math
    bt = S.get("bt") or {}
    ok(bt.get("minGp") == 10 and bt.get("scorer") == 0.2, "streak test: after 10 games; scorers = a goal in 20%+ of games")
    want_p = {tuple(b[:2]): [0, 0, 0.0, 0, 0.0] for b in bt.get("pts", [])}
    want_d = {tuple(b[:2]): [0, 0, 0.0, 0, 0.0] for b in bt.get("dry", [])}
    for fid, rows in logs.items():
        p = players.get(fid)
        if not p or p.get("pos") == "G":
            continue
        pr = p.get("pre")
        rows = sorted(rows)
        for i in range(10, len(rows)):
            prev = rows[:i]
            run = next((k for k, r in enumerate(reversed(prev)) if r[4] + r[5] == 0), i)
            dr = next((k for k, r in enumerate(reversed(prev)) if r[4] > 0), i)
            rate, grate = sum(r[4] + r[5] > 0 for r in prev) / i, sum(r[4] > 0 for r in prev) / i
            key = next(k for k in want_p if k[0] <= run <= k[1])
            w = want_p[key]
            w[0] += 1; w[1] += rows[i][4] + rows[i][5] > 0; w[2] += rate
            if pr and pr[0]:
                w[3] += 1; w[4] += 1 - math.exp(-(pr[2] + pr[3]) / pr[0])
            if grate >= 0.2:
                w = want_d[next(k for k in want_d if k[0] <= dr <= k[1])]
                w[0] += 1; w[1] += rows[i][4] > 0; w[2] += grate
                if pr and pr[0]:
                    w[3] += 1; w[4] += 1 - math.exp(-pr[2] / pr[0])
    for name, got, want in (("point streaks", bt.get("pts", []), want_p), ("goal droughts", bt.get("dry", []), want_d)):
        ok(len(got) >= 3, f"streak test: {name} buckets published")
        for b in got:
            w = want[tuple(b[:2])]
            ok(b[2] == w[0] and b[3] == w[1] and b[5] == w[3] and abs(b[4] - w[2]) < 0.02 and abs(b[6] - w[4]) < 0.02,
               f"streak test: {name} {b[:2]} recounts the same ({b[2:]} vs {[w[0], w[1], round(w[2], 2), w[3], round(w[4], 2)]})")
    qs_rate = sum(v[1] for v in allg) / max(1, sum(v[0] for v in allg))
    ok(0.35 < qs_rate < 0.7, f"league quality-start rate is believable (got {qs_rate:.0%}; Hockey-Reference seasons run about half)")
# ---- a correction the NHL makes later than the days read again anyway: noticed, its day read again, and only as many as needed
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
import contextlib, io, shutil, tempfile  # noqa: E402,E401
import game_log as GL  # noqa: E402
real, GL.RAW = GL.RAW, tempfile.mkdtemp()
try:
    for f in os.listdir(real):
        shutil.copy(os.path.join(real, f), GL.RAW)
    P, good = list(players.values()), GL.behind(list(players.values()))
    days = sorted(f[:-5] for f in os.listdir(GL.RAW))
    today, asked = dt.date.fromisoformat(days[-1]) + dt.timedelta(days=1), []
    file = lambda k: json.load(open(os.path.join(GL.RAW, k + ".json"), encoding="utf-8"))
    truth = {k: file(k) for k in days}
    GL.day_rows = lambda k: (asked.append(k), (truth[k]["s"], truth[k]["g"]))[1]
    P = [p for p in P if str(p.get("nhl")) not in good]   # (one that is off today, as the two Folignos on 2026-12-27, is the next refresh's)
    late = [k for k in days if (today - dt.date.fromisoformat(k)).days > GL.REFETCH]
    ids = {str(p["nhl"]) for p in P if p.get("nhl") and p["pos"] != "G" and p.get("ytd") and p["ytd"][0] == sum(str(p["nhl"]) in truth[k]["s"] for k in days)}
    key = late[-3]
    one, two = [i for i in truth[key]["s"] if i in ids and truth[key]["s"][i][8] > 0][:2]
    bad_day = file(key)
    bad_day["s"][one][8] -= 1
    bad_day["s"][two][8] += 1
    json.dump(bad_day, open(os.path.join(GL.RAW, key + ".json"), "w", encoding="utf-8"))
    ok(GL.behind(P) == {one, two}, f"late correction: the two players it moved a hit between are noticed ({GL.behind(P)})")
    with contextlib.redirect_stdout(io.StringIO()):
        ok(GL.mend(P, today, set()) == 0 and not asked, "late correction: one that came in while this run was reading waits for the next build")
        GL.mend(P, today, {one, two})
    ok(file(key) == truth[key] and not GL.behind(P), "late correction: the day is as the NHL has it now")
    ok(asked and asked[-1] == key and len(asked) <= 3, f"late correction: the newest days first, and no further than needed ({asked})")
    asked.clear()
    ok(GL.mend(P, today, {one, two}) == 0 and not asked, "late correction: nothing is read again when everybody adds up")
    short = [dict(p, ytd=[p["ytd"][0] + 1] + p["ytd"][1:]) if str(p.get("nhl")) == one else p for p in P]
    ok(not GL.behind(short), "late correction: a season line with a game more is a night the logs don't have yet, not a correction")
finally:
    shutil.rmtree(GL.RAW)
    GL.RAW = real
for msg in fails:
    print("FAIL", msg)
print(f"{n - len(fails)}/{n} checks passed ({match}/{checked} players add up exactly)")
for msg in bad[:5]:
    print("  differs:", msg)
sys.exit(1 if fails else 0)
