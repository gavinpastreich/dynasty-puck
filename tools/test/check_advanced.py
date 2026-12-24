"""The advanced stats: all shot attempts in the shots projection (ROS_SOG_ATT in tools/build_data.py, the game logs' "att"),
how lines have done (mp_lines.py -> data/mplines.js), and the teams' shares of the shot attempts (nhl_teams.py ->
raw/<season>/teamshots) with the test that waits for February (goalie_share.py).

    python tools/test/check_advanced.py

Made-up players, no network: the attempts move the shots projection and nothing else; without them (the NHL's report
empty, without the column, or half there) the projection is the one from shots alone, and the build log says so. A lines file
that isn't one leaves the last good one alone. The page itself: advanced_check.js.
"""
import copy
import datetime as dt
import io
import contextlib
import json
import os
import random
import re
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path[:0] = [os.path.join(ROOT, "tools"), os.path.join(ROOT, "tools", "research")]
os.environ["DP_OFFLINE"] = "1"
import build_data as B  # noqa: E402
import game_log as GL  # noqa: E402
import mp_lines as ML  # noqa: E402
import nhl_teams as NT  # noqa: E402
n, fails = 0, []


def ok(cond, msg):
    global n
    n += 1
    if not cond:
        fails.append(msg)


# ---- 1. the shots projection
rnd = random.Random(4)
SK, PL = {}, {}
for i in range(1, 121):
    d, gp = i % 3 == 0, rnd.randint(8, 36)
    sog = round(gp * rnd.uniform(.6, 3.4)); att = round(sog / rnd.uniform(.38, .62))
    SK[i] = {"gp": gp, "g": sog // 11, "a": gp // 4, "pts": 0, "pim": 6, "sog": sog, "stp": 3, "hit": 20, "blk": 15, "tk": 7, "gv": 5, "sat": 4, "satf": 0, "sata": 0,
             "pp": gp * 1.5, "shtoi": gp * .5, "toi": gp * rnd.uniform(9, 24), "team": "AAA", "pos": "D" if d else "C", "att": att}
    PL[f"p{i}"] = {"id": f"p{i}", "n": f"Player {i}", "kind": "S", "pos": "D" if d else "F", "nhl": i, "t": "AAA", "nt": "AAA",
                   "p26": [75, 25 if d else 0, 12, 20, 30, 150, 10, 60, 50, 22, 5]}
HIST = {i: {B.SEASON_ID - 10001: {"gp": 80, "g": 15, "sog": 160, "pos": "D" if i % 3 == 0 else "C", "tk": 20, "toi": 1200, "pp": 100}} for i in SK}


def build(sk, rule=(0.5, 200)):
    """season_to_date() on these players -> {id: p26}, what it logged, the mark for league.ros"""
    P, said, keep = copy.deepcopy(PL), [], (B.log, B.SB.range_stats, B.SB.count_cor, B.ROS_SOG_ATT, B.league_today)
    B.log, B.ROS_SOG_ATT = said.append, rule
    B.SB.range_stats, B.SB.count_cor = (lambda *a, **k: (copy.deepcopy(sk), {})), (lambda *a, **k: "model")
    B.league_today = lambda: dt.date(B.SEASON_ID // 10000, 12, 8)
    try:
        B.season_to_date(P, HIST, lambda h: float(h["sat"]), {"AAA": [[2 * k, "BBB", 1] for k in range(84)]}, dt.date(B.SEASON_ID // 10000, 9, 29))
    finally:
        B.log, B.SB.range_stats, B.SB.count_cor, B.ROS_SOG_ATT, B.league_today = keep
    return {k: p["p26"] for k, p in P.items()}, "\n".join(said), B.SOG_ATT["on"], {k: p["ytd"] for k, p in P.items()}


off, _, on0, y0 = build(SK, None)
new, said, on1, y1 = build(SK)
ok(not on0 and on1, "the mark for league.ros says whether the attempts were used")
ok(all(new[k][:5] + new[k][6:] == off[k][:5] + off[k][6:] for k in off), "nothing but shots moves")
ok(sum(new[k][5] != off[k][5] for k in off) > 100 and y0 == y1, "shots do, and what he has so far stays his real shots")
ok("x attempts x share on net (F 0." in said and "not used" not in said, "the build log says how shots are projected")
hi = [k for k in off if SK[int(k[1:])]["att"] * (.43 if PL[k]["pos"] == "D" else .5) > 1.12 * SK[int(k[1:])]["sog"]]
ok(len(hi) > 5 and all(new[k][5] > off[k][5] for k in hi), "who shoots a lot and rarely got through goes up")
for what, change in (("without the column", lambda h: h.pop("att")), ("all zeros", lambda h: h.update(att=0)), ("fewer than his shots", lambda h: h.update(att=h["sog"] // 2)),
                     ("too many to be true", lambda h: h.update(att=h["sog"] * 9))):
    sk = copy.deepcopy(SK)
    for h in sk.values():
        change(h)
    got, said, on, _ = build(sk)
    ok(got == off and not on, f"attempts {what}: the projection from shots alone")
    ok("Shot attempts not used tonight" in said and "shots evidence shots only" in said, f"attempts {what}: the build log says so")
sk = copy.deepcopy(SK)
for i in range(1, 21):
    sk[i]["att"] = 0
ok(build(sk)[0] == off, "attempts for some of the players only: shots alone for everyone")
sk = copy.deepcopy(SK); sk[7]["att"] = 0
one = build(sk)
ok(one[2] and B.shots_evidence(40, 0, .5) == 40 and B.shots_evidence(0, 0, .5) == 0, "one player without them: his own shots count")
ok(abs(B.shots_evidence(50, 100, .5) - 50) < 1e-9 and 50 < B.shots_evidence(50, 120, .5) < 60, "the evidence for shots, by hand")
ok(isinstance(B.on_net_share({}), tuple) and B.on_net_share({})[0] is None, "before the first shot of a season")

# ---- 2. the game logs: a day filed without attempts gets them, a report with a hole leaves it as it was
with tempfile.TemporaryDirectory() as T:
    f, row = os.path.join(T, "2030-01-01.json"), ["AAA", "BBB", 1, 1, 0, 0, 3, 0, 1, 1, 0, 5, 2.0, 0.0, 15.5]
    put = lambda s: json.dump({"s": s, "g": {}}, open(f, "w"))
    keep, asked = GL.day_report, []
    try:
        GL.day_report = lambda kind, rep, day, age=0: asked.append(rep) or {8: {"totalShotAttempts": 6}, 9: {"totalShotAttempts": 0}}
        put({"8": row, "9": row})
        ok(GL.patch_att(f, "2030-01-01") is True and [r[-1] for r in json.load(open(f))["s"].values()] == [6, 0], "older days get their attempts as the last column")
        ok(GL.patch_att(f, "2030-01-01") is None and asked == ["realtime"], "... once")
        put({"8": row, "10": row})
        ok(GL.patch_att(f, "2030-01-01") is False and all(len(r) == 15 for r in json.load(open(f))["s"].values()), "a player the report doesn't have: the day stays as it was")
    finally:
        GL.day_report = keep
ok(GL.COLS_S[-1] == "att" and len(GL.COLS_S) == 16, "the attempts are the last column, so older readers still find theirs")

# ---- 3. lines and pairs from MoneyPuck's file
TEAMS = [f"T{k:02d}" for k in range(32)]
YEAR = B.SEASON_ID // 10000


def table(rows, head=ML.NEED):
    return ",".join(head) + "\n" + "\n".join(",".join(str(r.get(c, "")) for c in head) for r in rows) + "\n"


def unit(k, sec, pair=False, **more):
    return dict({"lineId": "".join(str(8470000 + 3 * k + j) for j in range(2 if pair else 3)), "season": YEAR, "team": TEAMS[k % 32], "position": "pairing" if pair else "line",
                 "situation": "5on5", "games_played": 20.0, "icetime": sec, "goalsFor": 12.0, "xGoalsFor": 9.96, "goalsAgainst": 7.0, "xGoalsAgainst": 8.04}, **more)


rows = [unit(k, 60 * (20 + 4 * k), pair=k % 2 == 1) for k in range(64)] + [unit(70, 5999.0), unit(71, 6000.0, True)]
u, got = ML.units(table(rows), YEAR)
ok(got == 66 and len(u) == 45 and all(x[4] >= 100 for x in u), f"only lines with 100 full minutes are kept ({got}, {len(u)})")
ok([x[4] for x in u] == sorted((x[4] for x in u), reverse=True), "most minutes first")
ok(u[0] == ["D", TEAMS[31], [8470189, 8470190], 20, 272, 12, 10.0, 7, 8.0] and all(len(x[2]) == (3 if x[0] == "F" else 2) for x in u), f"a row, by hand ({u[0]})")
ok(len(ML.units(table(rows + [unit(90, 9000, situation="all"), unit(91, 9000, season=YEAR - 1)]), YEAR)[0]) == 45, "5 on 5 of this season only")


def refused(text):
    try:
        ML.units(text, YEAR)
    except SystemExit as e:
        return "keeping the previous file" in str(e)
    return False


ok(refused("") and refused("<html>busy</html>") and refused(table(rows, ML.NEED[:-1])), "an empty file, a web page, a column gone: refused")
ok(refused(table(rows[:20])) and refused(table([dict(r, season=YEAR - 1) for r in rows])), "half the teams, last season's file: refused")
with tempfile.TemporaryDirectory() as T:
    keep, argv = (ML.OUT, ML.MP.fetch), sys.argv
    ML.OUT, asked = os.path.join(T, "mplines.js"), []

    def run(*a):
        sys.argv = ["mp_lines.py", *a]
        with contextlib.redirect_stdout(io.StringIO()):
            ML.main()

    try:
        ML.MP.fetch = lambda url: asked.append(url) or table(rows)
        run()
        t = open(ML.OUT, encoding="utf-8").read(); d = ML.previous()
        ok(re.fullmatch(r"/\* .*MoneyPuck.* \*/\nwindow\.DP=window\.DP\|\|\{\};DP\.mpl=\{.*\};\n", t) and d["season"] == B.SEASON_ID and d["min"] == 100 and d["src"] == "MoneyPuck.com", "the published file names its source")
        ok(asked == [f"https://moneypuck.com/moneypuck/playerData/seasonSummary/{YEAR}/regular/lines.csv"], f"one request, for the listed season file ({asked})")
        run()
        ok(len(asked) == 1, "not asked again within 12 hours")

        def bad(url):
            raise RuntimeError("503")
        for f_ in (bad, lambda url: "<html></html>"):
            ML.MP.fetch = f_
            try:
                run("--force")
            except (RuntimeError, SystemExit):
                pass
            ok(open(ML.OUT, encoding="utf-8").read() == t, "a download that fails or is something else: the last good file stays")
    finally:
        (ML.OUT, ML.MP.fetch), sys.argv = keep, argv

# ---- 4. the teams' shares, filed a day at a time, and February's test
G = lambda i, day, a, b, s: [{"gameId": i, "gameDate": day, "opponentTeamAbbrev": b, "satPct": s}, {"gameId": i, "gameDate": day, "opponentTeamAbbrev": a, "satPct": round(1 - s, 4)}]
gs = G(1, "2030-10-01", "BOS", "NYR", .55) + G(2, "2030-10-02", "BOS", "DAL", .45) + G(3, "2030-10-03", "NYR", "DAL", .6)
ok(NT.game_shares(gs, "2030-10-02") == {"BOS": [2, .5], "NYR": [1, .45], "DAL": [1, .55]}, "a team's share is the average over its games so far")
with tempfile.TemporaryDirectory() as T:
    f = os.path.join(T, "x", "share.json")
    ok(NT.shares(gs, "2030-10-02", f) == ["2030-10-01", "2030-10-02"], "days are filed up to last night")
    first = json.load(open(f))
    gs2 = [dict(r, satPct=.5) if r["gameId"] == 1 else r for r in gs]
    ok(NT.shares(gs2, "2030-10-03", f) == ["2030-10-03"] and NT.shares(gs2, "2030-10-03", f) == [], "the next night adds its own day, once")
    d = json.load(open(f))
    ok(d["days"]["2030-10-02"] == first["days"]["2030-10-02"] and d["teams"][:2] == first["teams"][:2] and len(d["days"]["2030-10-03"]["sat"]) == len(d["teams"]) == 3, "a day on file stays as it was filed")
f = os.path.join(B.RAW, "teamshots", "share.json")
if os.path.exists(f):
    d = json.load(open(f, encoding="utf-8")); z = d["days"][max(d["days"])]
    ok(len(d["teams"]) == 32 and len(z["sat"]) == 32 and all(.35 < x < .65 for x in z["sat"]) and abs(sum(z["sat"]) / 32 - .5) < .01, "the shares on file: 32 teams around one half")
    r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "research", "goalie_share.py")], capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0 and len(re.findall(r"all together: \d\.\d{3} \(.*-> it (?:goes in|stays out)", r.stdout)) == 2, f"February's test runs with one command ({(r.stdout + r.stderr)[-300:]})")

print(f"{n - len(fails)}/{n} checks passed")
for x in fails:
    print("FAIL", x)
sys.exit(1 if fails else 0)
