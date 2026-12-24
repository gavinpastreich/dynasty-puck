"""Checks for Cor counted from NHL play-by-play (tools/pbp_cor.py) and its use in the scoreboard. No network: made-up
games, plus the stored days in raw/<season>/cor/. Exits non-zero on failure.
    python tools/test/check_pbpcor.py
"""
import datetime as dt
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402
import pbp_cor as PC  # noqa: E402
import scoreboard as SB  # noqa: E402

API.OFFLINE = True
n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


# ---- which strengths count (situation code digits: away goalie, away skaters, home skaters, home goalie)
for code, want, what in (("1551", True, "5-on-5"), ("0651", True, "away goalie pulled, 6 on 5"), ("1560", True, "home goalie pulled"),
                         ("1541", False, "power play"), ("1441", False, "4-on-4"), ("1331", False, "3-on-3 overtime"),
                         ("0431", True, "3-on-3 overtime with a goalie pulled (4 skaters vs 3 + goalie)"),
                         ("0101", False, "penalty shot"), ("1010", False, "penalty shot, other side"),
                         ("0541", True, "short-handed team pulls its goalie: 5 vs 4 + goalie"), ("0641", False, "goalie pulled on a power play: 6 vs 4 + goalie"),
                         ("0550", False, "both goalies out")):
    ok(PC.counted(*map(int, code)) == want, f"strength {code} ({what}) counts: {want}")

# ---- a made-up game: shift charts
AW, HM = 10, 20
spots = [{"playerId": 1, "teamId": AW, "positionCode": "C", "sweaterNumber": 11}, {"playerId": 2, "teamId": AW, "positionCode": "D", "sweaterNumber": 2},
         {"playerId": 3, "teamId": HM, "positionCode": "L", "sweaterNumber": 33}, {"playerId": 4, "teamId": HM, "positionCode": "D", "sweaterNumber": 4},
         {"playerId": 9, "teamId": AW, "positionCode": "G", "sweaterNumber": 30}, {"playerId": 8, "teamId": HM, "positionCode": "G", "sweaterNumber": 31},
         {"playerId": 5, "teamId": HM, "positionCode": "R", "sweaterNumber": 55}]


def ev(kind, per, t, sc, shooter=None, owner=None, ptype="REG"):
    d = {"eventOwnerTeamId": owner}
    if shooter:
        d["shootingPlayerId" if kind != "goal" else "scoringPlayerId"] = shooter
    return {"typeDescKey": kind, "periodDescriptor": {"number": per, "periodType": ptype}, "timeInPeriod": t, "situationCode": sc, "details": d}


plays = [ev("shot-on-goal", 1, "01:00", "1551", 1, AW),      # away shot at 5v5: 1, 2 +1; 3, 4 -1 (5 is on the bench)
         ev("missed-shot", 1, "02:00", "1551", 3, HM),       # home attempt: 3, 4 +1; 1, 2 -1
         ev("blocked-shot", 1, "03:00", "1541", 1, AW),      # away power play: not counted
         ev("goal", 1, "04:00", "0651", 2, AW),              # away goalie pulled, 6 on 5: counted
         ev("hit", 1, "05:00", "1551", 1, AW),               # not a shot attempt
         ev("shot-on-goal", 5, "00:00", "1551", 1, AW, "SO"),   # shootout: never
         ev("blocked-shot", 2, "01:00", "1551", 3, HM)]      # 2nd period, home attempt; only 5 and 2 on the ice
pbp = {"rosterSpots": spots, "awayTeam": {"id": AW, "abbrev": "AAA"}, "homeTeam": {"id": HM, "abbrev": "HHH"}, "plays": plays, "gameType": 2}
sh = lambda pid, per, a, b: {"typeCode": 517, "playerId": pid, "period": per, "startTime": a, "endTime": b}
rows = [sh(p, 1, "00:00", "20:00") for p in (1, 2, 3, 4)] + [sh(5, 2, "00:00", "20:00"), sh(2, 2, "00:00", "20:00")]
rows += [sh(9, 1, "00:00", "20:00")] * 40   # enough rows to count as a real shift chart (goalies' rows are ignored)
src, cor = PC.game_cor(1, pbp, rows)
ok(src == "shifts", "made-up game: counted from the shift charts")
ok(cor == {1: 1, 2: 0, 3: -1, 4: -1, 5: 1}, f"made-up game, shift charts: {cor}")
ok(set(cor) == {1, 2, 3, 4, 5}, "every dressed skater gets an entry (goalies none)")
# a skater on the roster without a single shift didn't play (the NHL gives him no game): no entry (L'Heureux, 2026-10-13)
pbp6 = dict(pbp, rosterSpots=spots + [{"playerId": 6, "teamId": HM, "positionCode": "C", "sweaterNumber": 66}])
src6, cor6 = PC.game_cor(1, pbp6, rows)
ok(src6 == "shifts" and 6 not in cor6 and cor6 == cor, f"a dressed skater with no shift gets no entry: {cor6}")

# ---- the same game from an HTML report (on-ice players listed on each event)


def html_row(i, per, typ, desc, away, home):
    cell = lambda ps: "".join(f'<td align="center"><table><tr><td align="center"><font style="cursor:hand;" title="{pos} - NAME">{no}</font></td></tr></table></td>' for pos, no in ps)
    return (f'<tr id="PL-{i}" class="evenColor">\n<td align="center" class=" + bborder">{i}</td>\n<td class=" + bborder" align="center">{per}</td>\n'
            f'<td class=" + bborder" align="center">EV</td>\n<td class=" + bborder" align="center">1:00<br>19:00</td>\n<td class=" + bborder" align="center">{typ}</td>\n'
            f'<td class=" + bborder">{desc}</td>\n<td class=" + bborder + rborder"><table><tr>{cell(away)}</tr></table></td>\n<td class=" + bborder"><table><tr>{cell(home)}</tr></table></td>\n</tr>\n')


A5 = [("Center", 11), ("Defense", 2), ("Left Wing", 91), ("Left Wing", 92), ("Defense", 93), ("Goalie", 30)]
H5 = [("Left Wing", 33), ("Defense", 4), ("Center", 94), ("Center", 95), ("Defense", 96), ("Goalie", 31)]
html = (html_row(1, 1, "SHOT", "AAA ONGOAL - #11 X, Wrist", A5, H5) + html_row(2, 1, "MISS", "HHH #33 Y, Wide", A5, H5)
        + html_row(3, 1, "BLOCK", "AAA #11 X OPPONENT-BLOCKED BY HHH #4 Z", A5[:4] + [A5[5]], H5)   # 4 on 5: not counted
        + html_row(4, 1, "GOAL", "AAA #2 W(1), Snap", A5[:5] + [("Center", 97)], H5)              # 6 on 5 with the goalie pulled
        + html_row(5, 1, "FAC", "AAA won", A5, H5)
        + html_row(6, 5, "SHOT", "AAA ONGOAL - #11 X", [("Center", 11)], [("Goalie", 31)])
        + html_row(7, 2, "BLOCK", "HHH #55 V OPPONENT-BLOCKED BY AAA #2 W", [("Defense", 2), ("Left Wing", 91), ("Left Wing", 92), ("Defense", 93), ("Center", 98), ("Goalie", 30)],
                   [("Right Wing", 55), ("Center", 94), ("Center", 95), ("Defense", 96), ("Center", 99), ("Goalie", 31)]))
src, cor = PC.game_cor(1, pbp, [], html)
ok(src == "html", "no shift charts: counted from the HTML report")
ok(cor == {1: 1, 2: 0, 3: -1, 4: -1, 5: 1}, f"made-up game, HTML report: {cor}")
ok(PC.game_cor(1, pbp, [], None) is None, "neither source: not counted (None), so the caller keeps the model")
ok(len(PC.html_events(html)) == 6, "the HTML parser reads the shot attempts and skips the faceoff")

# ---- the scoreboard's Cor: counted when the row carries it, else the model
f = SB.cor_fn([1.045, 0.103, -0.07, -0.027])
row = {"sat": 10, "pp": 2.0, "shtoi": 1.0, "gp": 3}
ok(abs(f(row) - (10.45 + 0.206 - 0.07 - 0.081)) < 1e-9, "no counted Cor: the model")
ok(f(dict(row, corx=7)) == 7, "counted Cor wins over the model")
ok(SB.count_cor({1: dict(row)}, "2026-10-01", "2026-10-01") == "model", "offline: count_cor leaves the model in place")

# ---- the stored days
folder = PC.raw_dir()
files = sorted(os.listdir(folder)) if os.path.isdir(folder) else []
ok(len(files) >= 60, f"stored days: {len(files)}")
games = 0
for fn in files:
    d = json.load(open(os.path.join(folder, fn), encoding="utf-8"))
    for gid, g in d.items():
        games += 1
        if not (g.get("src") in ("shifts", "html") and len(g.get("pl", {})) >= 30 and all(isinstance(v, int) for v in g["pl"].values())):
            ok(False, f"{fn} game {gid}: source and every dressed skater")
            break
        s = sum(g["pl"].values())
        if s % 5 != 0 and s % 6 != 0 and abs(s) > 400:
            ok(False, f"{fn} game {gid}: implausible total {s}")
ok(games >= 400, f"stored games: {games}")
# apply(): a player gets counted Cor only when every game of his in the range is counted
if files:
    last = next(f for f in reversed(files) if len(json.load(open(os.path.join(folder, f), encoding="utf-8"))))     # (a day without games, a holiday break, has an empty file)
    day = last[:-5]
    rec = json.load(open(os.path.join(folder, last), encoding="utf-8"))
    pid = int(next(iter(next(iter(rec.values()))["pl"])))
    val = sum(g["pl"].get(str(pid), 0) for g in rec.values())
    sk = {pid: {"gp": 1}, 999999999: {"gp": 1}}
    k, tot = PC.apply(sk, day, day, today=dt.date.fromisoformat(day) + dt.timedelta(days=30))
    ok(sk[pid].get("corx") == val and "corx" not in sk[999999999] and (k, tot) == (1, 2), "apply(): counted Cor for players whose games are all counted, none for the rest")
    sk = {pid: {"gp": 2}}
    PC.apply(sk, day, day, today=dt.date.fromisoformat(day) + dt.timedelta(days=30))
    ok("corx" not in sk[pid], "apply(): more games played than counted -> the model")
    # more games counted than played: fine when the extra ones are zeros (a stored day that still lists a skater
    # dressed without a shift, at Cor 0); not when they aren't
    zp = next((int(p) for g in rec.values() for p, v in g["pl"].items() if v == 0), None)
    if zp is not None:
        zv = sum(g["pl"].get(str(zp), 0) for g in rec.values()); zn = sum(1 for g in rec.values() if str(zp) in g["pl"])
        sk = {zp: {"gp": zn}}
        PC.ZEROS.clear()
        PC.apply(sk, day, day, today=dt.date.fromisoformat(day) + dt.timedelta(days=30))
        ok(sk[zp].get("corx") == zv, "apply(): games counted = games played -> counted")
    nz = next((int(p) for g in rec.values() for p, v in g["pl"].items() if v != 0), None)
    if nz is not None:
        sk = {nz: {"gp": 0.5}}   # fewer played than counted, and the extra game isn't a zero
        PC.apply(sk, day, day, today=dt.date.fromisoformat(day) + dt.timedelta(days=30))
        ok("corx" not in sk[nz], "apply(): an extra counted game that isn't a zero -> the model")
# the night's last game is counted from play-by-play before the NHL's reports have it (2026-12-21, CAR at VGK: 36 players
# had the game in their Cor and nowhere else until the morning): left out until the rest of the row has it
if len(files) > 7:
    lo, day = files[max(0, files.index(last) - 7)][:-5], last[:-5]
    late = dt.date.fromisoformat(day) + dt.timedelta(days=30)
    PC.ZEROS.clear()
    tot, cnt = PC.range_cor(lo, day, today=late)
    rec = json.load(open(os.path.join(folder, last), encoding="utf-8"))
    gid = sorted(rec)[-1]
    last = {int(p): v for p, v in rec[gid]["pl"].items()}
    sk = {p: {"gp": c - (p in last)} for p, c in cnt.items() if c > (p in last)}
    PC.apply(sk, lo, day, today=late)
    ok(all(h.get("corx") == tot[p] - last.get(p, 0) for p, h in sk.items()), f"apply(): game {gid}, not in the reports yet, is left out of the counted Cor")
    sk = {p: {"gp": c} for p, c in cnt.items()}
    PC.apply(sk, lo, day, today=late)
    ok(all(h.get("corx") == tot[p] for p, h in sk.items()), "apply(): and counted once they have it")
# the season: L'Heureux (3 NHL games) was listed dressed on 2026-10-13 without a shift; his counted Cor is used
tot, cnt = PC.range_cor("2026-10-07", "2026-10-13", today=dt.date(2026, 12, 13))
if cnt.get(8482742):
    sk = {8482742: {"gp": 3}}
    PC.apply(sk, "2026-10-07", "2026-10-13", today=dt.date(2026, 12, 13))
    ok(sk[8482742].get("corx") == tot[8482742], f"apply(): a skater dressed once without a shift keeps his counted Cor ({sk[8482742].get('corx')}, {cnt[8482742]} counted for 3 played)")

print(f"{n - fails}/{n} pbp-Cor checks passed")
sys.exit(1 if fails else 0)
