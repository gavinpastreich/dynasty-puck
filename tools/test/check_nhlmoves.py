"""Checks for tools/research/nhl_moves.py (NHL roster moves): the diff, partial loads, same-day re-runs, the output file.

    python tools/test/check_nhlmoves.py
"""
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_moves as M  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


info = {"1": ["A One", "C"], "2": ["B Two", "D"], "3": ["C Three", "G"], "4": ["D Four", "L"]}
prev = {"BOS": [1, 2], "TOR": [3]}
cur = {"BOS": [1], "TOR": [3, 2], "MTL": [4]}
d = M.diff(prev, cur, info, info, "2026-12-13")
moves = {m[1]: (m[4], m[5]) for m in d}
ok(moves.get(2) == ("BOS", "TOR"), "a player on another roster tonight = moved between teams")
ok(4 not in moves, "a team that did not load last night tells us nothing (no fake call-up)")
ok(1 not in moves and 3 not in moves, "players who stayed put are not moves")
d = M.diff({"BOS": [1, 2], "TOR": [3]}, {"BOS": [1], "TOR": [3]}, info, info, "2026-12-13")
ok(d == [["2026-12-13", 2, "B Two", "D", "BOS", ""]], "off every roster = sent down / waived / released")
d = M.diff({"BOS": [1], "TOR": [3]}, {"BOS": [1, 4], "TOR": [3]}, info, info, "2026-12-13")
ok(d == [["2026-12-13", 4, "D Four", "L", "", "BOS"]], "new on a roster = called up / claimed / signed")
d = M.diff({"BOS": [1, 2], "TOR": [3]}, {"TOR": [3]}, info, info, "2026-12-13")
ok(d == [], "a team missing tonight does not send its whole roster down")

# end to end in a temp folder, with the NHL API stubbed
tmp = tempfile.mkdtemp()
M.RAW, M.LAST, M.LOG, M.OUT = tmp, os.path.join(tmp, "last.json"), os.path.join(tmp, "log.json"), os.path.join(tmp, "nhlmoves.js")
teams = list(M.API.NHL_TEAMS)
night = {}


def fake_get(url, key, max_age_days=None, retries=3):
    t = url.rstrip("/").split("/")[-2]
    ids = night.get(t)
    if ids is None:
        return None
    return {"forwards": [{"id": i, "firstName": {"default": "P"}, "lastName": {"default": str(i)}, "positionCode": "C"} for i in ids]}


M.API.get = fake_get
M.fantrax_ids = lambda: {101: "fx101"}
night = {t: [k * 100 + 1, k * 100 + 2] for k, t in enumerate(teams, start=1)}
os.environ["DP_TODAY"] = "2026-12-12"
M.main()
body = json.loads(open(M.OUT).read().split("DP.nhlmoves=")[1].rstrip(";\n"))
ok(body["ev"] == [] and body["teams"] == len(teams), "first night: snapshot only, no moves")
# next night: 101 leaves team 1 (sent down), 202 moves from team 2 to team 3, 999 joins team 4
night[teams[0]] = [102]
night[teams[1]] = [201]
night[teams[2]] = [301, 302, 202]
night[teams[3]] = [401, 402, 999]
os.environ["DP_TODAY"] = "2026-12-13"
M.main()
body = json.loads(open(M.OUT).read().split("DP.nhlmoves=")[1].rstrip(";\n"))
got = {m[1]: (m[4], m[5], m[6]) for m in body["ev"]}
ok(got.get(101) == (teams[0], "", "fx101"), "sent down, with his Fantrax id")
ok(got.get(202) == (teams[1], teams[2], ""), "moved between teams")
ok(got.get(999) == ("", teams[3], ""), "called up")
ok(len(body["ev"]) == 3, "only the three moves")
# a re-run the same day gives the same moves, not doubled and not lost
M.main()
body2 = json.loads(open(M.OUT).read().split("DP.nhlmoves=")[1].rstrip(";\n"))
ok(sorted(map(tuple, body2["ev"])) == sorted(map(tuple, body["ev"])), "same-day re-run: same moves")
# a night where most rosters fail to load changes nothing
keep = dict(night)
night = {t: v for t, v in list(night.items())[:10]}
os.environ["DP_TODAY"] = "2026-12-14"
M.main()
body3 = json.loads(open(M.OUT).read().split("DP.nhlmoves=")[1].rstrip(";\n"))
ok(body3["ev"] == body["ev"] and json.load(open(M.LAST))["date"] == "2026-12-13", "a failed fetch logs nothing and keeps the snapshot")
night = keep
M.main()
body4 = json.loads(open(M.OUT).read().split("DP.nhlmoves=")[1].rstrip(";\n"))
ok(len(body4["ev"]) == 3, "the next good night has no fake moves")

print(f"{n - fails}/{n} checks passed")
sys.exit(1 if fails else 0)
