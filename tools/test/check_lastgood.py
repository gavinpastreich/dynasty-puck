"""Checks for the nights on which a part of the NHL's data doesn't come: a player page, a team's schedule or an empty
report must not turn into a player with no career games or a team without games (last_build(), page_from_last()
in tools/build_data.py, stats_report() in tools/nhl_api.py). No network.

    python tools/test/check_lastgood.py

Found 2026-12-23 with an offline build in which one player page in eight, two rosters, a schedule and the draft list were
missing: Rasmus Dahlin had 105 career games instead of 614, Toronto no games to play and the draft class was empty, and the
data gate let it pass. With the last build to fall back on, the same holes give the same three files as a whole build.
"""
import json
import os
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import build_data as B  # noqa: E402
import nhl_api as API  # noqa: E402

n = fails = 0


def ok(cond, msg):
    global n, fails
    n += 1
    if not cond:
        fails += 1
        print("FAIL", msg)


def last(out=None, season=None):
    """last_build() on the files in `out` (else the published ones)."""
    was = B.OUT, B.SEASON_ID
    B.OUT, B.SEASON_ID = out or B.OUT, season or B.SEASON_ID
    B.last_build.cache_clear()
    try:
        return B.last_build()
    finally:
        B.OUT, B.SEASON_ID = was
        B.last_build.cache_clear()


L = last()
ok(len(L["players"]) > 1000 and len(L["nhl"].get("sched") or {}) == 32 and len(L["car"]) > 500 and len(L["picks"]) > 200,
   f"the published files are read whole ({len(L['players'])} players, {len(L['nhl'].get('sched') or {})} schedules, {len(L['car'])} careers, {len(L['picks'])} draftees)")
vets = [o for o in L["players"].values() if o.get("dob") and not o.get("cgps") and (o.get("cgp") or 0) > 300][:50]
bad = []
for o in vets:
    p = {"id": o["id"], "nhl": o["nhl"], "ytd": [(o.get("ytd") or [0])[0] + 2]}
    got = B.page_from_last(p, L)
    if not got or p["cgp"] != o["cgp"]:
        bad.append(o["n"])
        continue
    if p["cgp_pre"] + p["ytd"][0] != o["cgp"] + 2 or p["dob"] != o["dob"] or len(p["car"]) < len(o.get("car") or []) or p["nt"] != o.get("nt"):
        bad.append(o["n"])
ok(len(vets) == 50 and not bad, f"a page that didn't come: the last build's, plus the two games since ({bad[:3]})")
o = vets[0]
ok(not B.page_from_last({"id": o["id"], "nhl": 1}, L) and not B.page_from_last({"id": "nobody", "nhl": 1}, L), "another NHL id, or nobody there last time: nothing is taken over")

with tempfile.TemporaryDirectory() as tmp:
    def put(name, text):
        with open(os.path.join(tmp, name), "w", encoding="utf-8") as f:
            f.write(text)
    ok(last(tmp)["players"] == {}, "no files yet (a new league): nothing to fall back on, no error")
    put("league.js", "window.DP=window.DP||{};\nDP.meta=" + json.dumps({"seasonId": 20302031}) + ";\nDP.nhl=" + json.dumps({"sched": {"TOR": [1]}})
        + ";\nDP.players=" + json.dumps([{"id": "a", "nhl": 5, "cgp": 100, "dob": "2000-01-01", "ytd": [70]}]) + ";\n")
    same, new = last(tmp, 20302031), last(tmp, 20312032)
    ok(same["nhl"]["sched"] == {"TOR": [1]} and new["nhl"] == {}, "last season's schedules are never this season's")
    p = {"id": "a", "nhl": 5, "ytd": [3]}
    B.page_from_last(p, new)
    ok(p["cgp_pre"] + p["ytd"][0] == 103, f"... and the first games of a new season count on top ({p['cgp_pre']})")
    put("league.js", "window.DP=window.DP||{};\nDP.players=[{\"id\":\"a\"")
    ok(last(tmp)["players"] == {}, "a file cut short: nothing taken from it")

real, off, cache = API.get_paged, API.OFFLINE, API.CACHE
API.OFFLINE, API.CACHE = False, tempfile.mkdtemp()   # (an empty report takes last season's file out of the cache: not this checkout's, the next build without a network needs it)
try:
    API.get_paged = lambda *a, **k: {"data": [], "total": 0}
    try:
        API.stats_report("skater", "summary", API.SEASON - 10001)
        ok(False, "an empty report for a finished season stops the build")
    except API.IncompleteReport:
        ok(True, "an empty report for a finished season stops the build")
    ok(API.stats_report("skater", "summary", API.SEASON) == [], "... for this season it is just early")
finally:
    API.get_paged, API.OFFLINE, API.CACHE = real, off, cache

print(f"check_lastgood: {n - fails}/{n} ok")
sys.exit(1 if fails else 0)
