"""Checks for the game logs (tools/research/game_log.py -> data/gl/*.js) against the season totals in data/league.js.

Each player's games must add up to his season line (p.ytd, from the NHL's season report, a different query): games
played, goals, assists, PIM, shots, special-teams points, hits, blocks, takeaways; goalies' games, wins and
shutouts. Players whose NHL team played after the last stored day and before the build are left out (the season
line already has that game). Rows must be well formed, one per day, in order.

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
# teams that played after the last stored day, up to the build
late = {t for t, rows in (nhl.get("sched") or {}).items() for r in rows if last < r[0] <= (built - day0).days}

match = checked = 0
bad = []
for fid, rows in logs.items():
    p = players.get(fid)
    if not p:
        continue
    G = p.get("pos") == "G"
    width = 10 if G else 14
    ok(all(len(r) == width for r in rows), f"{p['n']}: rows of {width} fields")
    days = [r[0] for r in rows]
    ok(days == sorted(set(days)), f"{p['n']}: one row per day, in order")
    ok(all(0 <= r[-1] <= 80 for r in rows), f"{p['n']}: ice time per game between 0 and 80 minutes")
    teams = {r[1] for r in rows}
    ok(all(r[1] in nhl["sched"] and r[2] in nhl["sched"] and r[1] != r[2] for r in rows), f"{p['n']}: team and opponent are NHL teams")
    ok(all(any(x[0] == r[0] and x[1] == r[2] and x[2] == r[3] for x in nhl["sched"].get(r[1], [])) for r in rows),
       f"{p['n']}: every game is on the NHL schedule (date, opponent, home/road)")
    y = p.get("ytd")
    if not y or (p.get("nt") in late) or (teams & late):
        continue
    checked += 1
    if G:
        got = [len(rows), sum(r[5] for r in rows), sum(r[8] for r in rows)]
        want = [y[0], y[1], y[4]]
    else:
        got = [len(rows)] + [sum(r[i] for r in rows) for i in range(4, 12)]
        want = [y[0], y[2], y[3], y[4], y[5], y[6], y[7], y[8], y[9]]
    if got == want:
        match += 1
    else:
        bad.append(f"{p['n']} log {got} vs season {want}")

ok(checked >= 300, f"at least 300 players comparable with their season line (got {checked})")
share = match / max(1, checked)
ok(share >= 0.97, f"97%+ of players' games add up to their season line (got {share:.1%}; e.g. {bad[:3]})")
for msg in fails:
    print("FAIL", msg)
print(f"{n - len(fails)}/{n} checks passed ({match}/{checked} players add up exactly)")
for msg in bad[:5]:
    print("  differs:", msg)
sys.exit(1 if fails else 0)
