"""Checks for the World Juniors log (tools/research/wjc_log.py) on made-up nights of the real schedule: no network, and
nothing outside a temporary folder is written. Then the files on disk, if the tournament has begun: every player's
changes have to add up to his total.

    python tools/test/check_wjclog.py
"""
import datetime as dt
import json
import os
import re
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
import wjc_log as L  # noqa: E402

fails, n = [], 0


def ok(cond, msg):
    global n
    n += 1
    if not cond:
        fails.append(msg)


REAL = json.load(open(L.WJC, encoding="utf-8"))
SEASON = L.API.SEASON
# the 2027 schedule's first days, kept here so the test says the same after wjc.json moves on to the next tournament
W = {"start": "2026-12-26", "end": "2027-01-05", "born": 2007,
     "games": [dict(zip("dtab", g.split())) for g in (
         "2026-12-26 13:00 CZE NOR", "2026-12-26 18:00 CAN CHE", "2026-12-26 20:30 USA DEU",
         "2026-12-27 13:00 LVA CZE", "2026-12-27 20:30 DEU FIN",
         "2026-12-28 15:30 SVK USA", "2026-12-28 18:00 CAN LVA",
         "2026-12-29 15:30 FIN USA", "2026-12-29 18:00 NOR CAN",
         "2026-12-31 18:00 CZE CAN", "2026-12-31 20:30 USA SWE")],
     "playoffs": [{"d": "2027-01-02", "t": "13:00", "g": "Quarterfinal 1"}, {"d": "2027-01-04", "t": "20:30", "g": "Semifinal 2"},
                  {"d": "2027-01-05", "t": "20:30", "g": "Championship game"}]}
at = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc)
NAME = {"CAN": "Canada", "USA": "USA", "CZE": "Czechia", "FIN": "Finland", "LVA": "Latvia", "SWE": "Sweden"}


def sk(c, gp, g, a, pim=0, pm=0, lg="WJC-20", season=SEASON):
    """A skater's player page with this line on it."""
    return {"position": "C", "seasonTotals": [{"season": season, "leagueAbbrev": "OHL", "gamesPlayed": 30, "goals": 9, "assists": 9, "points": 18},
                                              {"season": season, "leagueAbbrev": lg, "gamesPlayed": gp, "goals": g, "assists": a, "points": g + a,
                                               "pim": pim, "plusMinus": pm, "teamName": {"default": NAME[c] + " U20"}}]}


def gk(c, gp, w, ga, sa, mins, so=0):
    return {"position": "G", "seasonTotals": [{"season": SEASON, "leagueAbbrev": "WJC-20", "gamesPlayed": gp, "wins": w, "losses": gp - w,
                                               "goalsAgainst": ga, "shotsAgainst": sa, "shutouts": so, "timeOnIce": f"{mins}:30", "teamName": {"default": NAME[c] + " U20"}}]}


NONE = {"position": "D", "seasonTotals": [{"season": SEASON, "leagueAbbrev": "WHL", "gamesPlayed": 30, "goals": 1, "assists": 2, "points": 3}]}


def nights(*runs, W=W):
    """The readings of these runs [(UTC time, pages)], filed as the nightly files them -> ([(day, reading)], changes by day)."""
    files = {}
    for t, pages in runs:
        day, _ = L.reading_day(W, at(t))
        R = L.take(W, at(t), pages, SEASON, files.get(day))
        if R:
            files[day] = R
    snaps = sorted(files.items())
    return snaps, {e["d"]: e for e in L.changes(W, snaps)}


# ---- which day a run belongs to
for t, want in (("2026-12-25T10:17", (None, False)), ("2026-12-26T17:59", (None, False)), ("2026-12-26T18:00", ("2026-12-26", False)),
                ("2026-12-27T01:30", ("2026-12-26", False)), ("2026-12-27T05:17", ("2026-12-26", True)), ("2026-12-27T12:20", ("2026-12-26", True)),
                ("2026-12-27T22:00", ("2026-12-27", False)), ("2026-12-30T21:00", ("2026-12-29", True)), ("2027-01-06T04:00", ("2027-01-05", False)),
                ("2027-01-06T10:17", ("2027-01-05", True)), ("2027-01-08T10:17", ("2027-01-05", True))):
    ok(L.reading_day(W, at(t)) == want, f"a run at {t} UTC reads {want} (got {L.reading_day(W, at(t))})")
for t, want in (("2026-12-25T03:00", False), ("2026-12-25T10:17", True), ("2027-01-08T10:17", True), ("2027-01-09T10:17", False)):
    ok(L.window(W, at(t)) is want, f"tournament on at {t}: {want}")

# ---- a line off a player page
ok(L.line(sk("CAN", 2, 1, 2, 4, -1), SEASON) == ("s", ["CAN", 2, 1, 2, 3, 4, -1]), "a skater's line")
ok(L.line(gk("USA", 2, 1, 5, 50, 119), SEASON) == ("g", ["USA", 2, 1, 1, 5, 50, 0, 119.5]), "a goalie's line")
ok(L.line(sk("CAN", 2, 1, 2, lg="WJC-20 D1A"), SEASON) is None, "the division below is another tournament")
ok(L.line(sk("CAN", 7, 1, 2, season=SEASON - 10001), SEASON) is None, "last year's tournament isn't this one")
ok(L.line(NONE, SEASON) is None and L.line({}, SEASON) is None, "no line")

# ---- before it begins, the first night, twice on one day
ok(nights(("2026-12-25T10:17", {1: NONE, 2: NONE}))[0] == [], "not begun: nothing filed")
blank = L.publish(W, [], SEASON)
ok('"days":[]' in blank and '"day":null' in blank, "not begun: an empty log")
one = {1: sk("CAN", 1, 1, 2, 2, 3), 2: NONE, 3: gk("USA", 1, 1, 2, 29, 60), 4: sk("CZE", 1, 0, 0)}
snaps, d = nights(("2026-12-27T05:17", {1: one[1], 2: NONE, 3: {"position": "G"}, 4: one[4]}), ("2026-12-27T10:17", one))
e = d["2026-12-26"]
ok(len(snaps) == 1 and e["s"] == {"1": {"c": "CAN", "l": [1, 1, 2, 3, 2, 3]}, "4": {"c": "CZE", "l": [1, 0, 0, 0, 0, 0]}}, f"first night: the whole line is the day's ({e['s']})")
ok(e["g"] == {"3": {"c": "USA", "l": [1, 1, 0, 2, 29, 0, 60.5]}} and "from" not in e and e["full"], "first night: a goalie whose page came later that morning")
ok(snaps[0][1]["none"] == ["2"], "a player without a line is on file as read")

# ---- the next night: only what changed; a second run that evening is a day of its own
two = {**one, 4: sk("CZE", 2, 1, 1, 2, 1)}
_, d = nights(("2026-12-27T10:17", one), ("2026-12-28T10:17", two))
ok(d["2026-12-27"]["s"] == {"4": {"c": "CZE", "l": [1, 1, 1, 2, 2, 1]}} and not d["2026-12-27"]["g"], f"second night: the change ({d['2026-12-27']})")
_, d = nights(("2026-12-27T10:17", one), ("2026-12-27T22:30", two), ("2026-12-28T03:00", two), ("2026-12-28T10:17", two))
ok(d["2026-12-27"]["full"] and len(d["2026-12-27"]["s"]) == 1 and len(d) == 2, "three runs on one day: the day once")
_, d = nights(("2026-12-27T10:17", one), ("2026-12-27T22:30", two))
ok(not d["2026-12-27"]["full"] and d["2026-12-27"]["s"]["4"]["l"][0] == 1, "an evening run: the day so far")

# ---- a missed night: the change covers both days, and says which day where the schedule settles it
three = {**two, 1: sk("CAN", 2, 1, 2, 2, 2), 5: sk("LVA", 1, 1, 0), 6: sk("FIN", 1, 0, 1), 2: sk("CAN", 1, 0, 1)}
_, d = nights(("2026-12-27T10:17", {**one, 5: NONE, 6: NONE}), ("2026-12-29T10:17", three))
e = d["2026-12-28"]
ok(e["from"] == "2026-12-27" and "2026-12-27" not in d, "a missed night: two days in one")
ok(e["s"]["1"] == {"c": "CAN", "l": [1, 0, 0, 0, 0, -1]} and e["s"]["2"]["l"] == [1, 0, 1, 1, 0, 0], f"... Canada played on the last of them ({e['s']['1']})")
ok(e["s"]["4"]["on"] == ["2026-12-27"] and e["s"]["6"]["on"] == ["2026-12-27"], "... Czechia and Finland on the first")
ok(e["s"]["5"].get("from") == "2026-12-27" and "on" not in e["s"]["5"], "... Latvia on both, he in one: either day")
_, d = nights(("2026-12-30T10:17", three))
ok(d["2026-12-29"]["from"] == "2026-12-26" and d["2026-12-29"]["s"]["5"].get("from") == "2026-12-26" and d["2026-12-29"]["s"]["1"].get("from") == "2026-12-26", "the first nights missed: everything since opening day")

# ---- an evening run and then a failed night: the rest of that day comes with the next one
_, d = nights(("2026-12-27T10:17", one), ("2026-12-28T00:00", two), ("2026-12-29T10:17", three))
ok(d["2026-12-28"]["from"] == "2026-12-27" and d["2026-12-28"]["s"]["6"]["on"] == ["2026-12-27"], "half a day read, the rest a day later")

# ---- a page that couldn't be read
_, d = nights(("2026-12-27T10:17", one), ("2026-12-28T10:17", {**one, 4: None}), ("2026-12-29T10:17", two))
ok("4" not in d["2026-12-27"]["s"] and d["2026-12-28"]["s"]["4"]["on"] == ["2026-12-27"] and "from" not in d["2026-12-28"], "a page not read one night: his game a night later, with its date")
snaps, d = nights(("2026-12-27T03:00", {1: one[1], 2: NONE}), ("2026-12-27T10:17", {1: None, 2: None}))
ok(snaps[0][1]["s"]["1"][1] == 1 and snaps[0][1]["part"] == ["1"] and snaps[0][1]["none"] == [], "no page the second time: the evening's line stays, marked as such")
snaps, d = nights(("2026-12-27T05:17", one), ("2026-12-27T10:17", {k: None for k in one}))
ok("part" not in snaps[0][1] and len(d["2026-12-26"]["s"]) == 2 and snaps[0][1]["none"] == ["2"], "a run in which no page came: the night's earlier run stands")

# ---- a line that comes in a day late
late = dict(one); late.pop(3)
_, d = nights(("2026-12-27T10:17", {**late, 3: {"position": "G"}, 7: NONE}), ("2026-12-28T10:17", {**one, 7: sk("USA", 1, 1, 0)}))
ok(d["2026-12-27"]["s"]["7"]["on"] == ["2026-12-26"] and d["2026-12-27"]["g"]["3"]["on"] == ["2026-12-26"], "the USA had no game on the 27th: the lines are the 26th's")
can = lambda k: {1: sk("CAN", k, k, 0), 2: sk("CAN", k, 0, k)}
_, d = nights(("2026-12-27T10:17", can(1)), ("2026-12-29T10:17", can(1)), ("2026-12-30T10:17", can(2)), ("2027-01-01T10:17", can(4)))
ok(all(d["2026-12-29"]["s"][k].get("from") == "2026-12-28" for k in "12"), "Canada's game on the 28th wasn't in: the next change is one of two games")
_, d = nights(("2026-12-27T10:17", can(1)), ("2026-12-29T10:17", can(1)), ("2026-12-30T10:17", can(3)))
ok(d["2026-12-29"]["s"]["1"]["on"] == ["2026-12-28", "2026-12-29"], "... or both")
_, d = nights(("2026-12-27T10:17", {1: sk("CAN", 1, 0, 0), 2: gk("CAN", 0, 0, 0, 0, 0)}), ("2026-12-29T10:17", {1: sk("CAN", 1, 0, 0), 2: NONE}), ("2026-12-30T10:17", {1: sk("CAN", 1, 0, 0), 2: gk("CAN", 1, 1, 1, 20, 60)}))
ok(d["2026-12-29"]["g"]["2"] == {"c": "CAN", "l": [1, 1, 0, 1, 20, 0, 60.5]}, "one player who sat out the last game is not a late line")

# ---- corrections
_, d = nights(("2026-12-27T10:17", one), ("2026-12-28T10:17", {**one, 1: sk("CAN", 1, 1, 1, 2, 3)}))
ok(d["2026-12-27"]["fix"] == {"1": {"c": "CAN", "l": [0, 0, -1, -1, 0, 0]}} and not d["2026-12-27"]["s"], "an assist taken away without a game: a correction")
snaps, d = nights(("2026-12-27T10:17", one), ("2026-12-29T10:17", {**one, 1: sk("CAN", 2, 0, 3)}))
ok(d["2026-12-28"]["s"]["1"]["x"] == 1, "a goal taken away and a game played: flagged, not one game's line")
_, d = nights(("2026-12-27T05:17", one), ("2026-12-27T10:17", {**one, 1: sk("CAN", 1, 0, 2)}))
ok(d["2026-12-26"]["s"]["1"]["l"][:4] == [1, 0, 2, 2] and not d["2026-12-26"]["fix"], "corrected the same night: just the right line")
_, d = nights(("2026-12-27T10:17", one), ("2026-12-28T10:17", {**one, 4: NONE}), ("2026-12-29T10:17", one))
ok(not any(d[x][k] for x in ("2026-12-27", "2026-12-28") for k in ("s", "g", "fix")), "a line gone for a night and back: nothing")

# ---- a day without games and the last day: corrections go into the last game day
_, d = nights(("2027-01-01T10:17", three), ("2027-01-02T10:17", {**three, 1: sk("CAN", 2, 2, 2, 2, 2)}))
ok(list(d) == ["2026-12-31"] and d["2026-12-31"]["s"]["1"]["l"][1] == 2, "New Year's Day: still the 31st's file")
qf = {**three, 1: sk("CAN", 3, 3, 2)}
_, d = nights(("2027-01-01T10:17", three), ("2027-01-03T10:17", qf))
ok(d["2027-01-02"]["s"]["1"] == {"c": "CAN", "l": [1, 2, 0, 2, -2, -2], "x": 1}, "a quarterfinal without countries in the file: the day's")
_, d = nights(("2027-01-01T10:17", three), ("2027-01-05T10:17", qf))
ok(d["2027-01-04"]["s"]["1"].get("from") == "2027-01-02", "... and after a missed night one of the days, no guess")
P = dict(W, playoffs=[dict(W["playoffs"][0], a="CAN", b="FIN")] + W["playoffs"][1:])
P["playoffs"][1] = dict(P["playoffs"][1], a="USA", b="SWE")
_, d = nights(("2027-01-01T10:17", three), ("2027-01-05T10:17", qf), W=P)
ok(d["2027-01-04"]["s"]["1"].get("on") == ["2027-01-02"], "... settled once the countries are filled in")

# ---- the published file, and a whole run in a scratch folder
with tempfile.TemporaryDirectory() as tmp:
    L.RAW, L.OUT, was = os.path.join(tmp, "raw", "wjc"), os.path.join(tmp, "data", "wjclog.js"), (L.eligible, L.read_pages, L.WJC, os.environ.get("DP_NOW"), L.RAW, L.OUT)
    L.WJC = os.path.join(tmp, "wjc.json")
    json.dump(W, open(L.WJC, "w"))
    pages = {}
    L.eligible, L.read_pages = lambda W: sorted(pages), lambda ids: dict(pages)
    said, out = [], sys.stdout

    def run(t, p):
        pages.clear(), pages.update(p)
        os.environ["DP_NOW"] = t + ":00Z"
        sys.stdout = open(os.devnull, "w")
        try:
            L.main()
        finally:
            sys.stdout.close()
            sys.stdout = out
        if not os.path.exists(L.OUT):
            return None
        return json.loads(re.search(r"DP\.wjcLog=(\{.*\});\n$", open(L.OUT, encoding="utf-8").read(), re.S).group(1))
    ok(run("2026-12-20T10:17", one) is None and not os.path.exists(L.RAW), "run: a week before: no file")
    ok(run("2026-12-25T10:17", one)["days"] == [] and not os.path.exists(L.RAW), "run: the day before: an empty log, no reading")
    D = run("2026-12-27T10:17", one)
    ok(D["day"] == "2026-12-26" and D["full"] and len(D["now"]["s"]) == 2 and os.listdir(L.RAW) == ["2026-12-26.json"], "run: the first night")
    D2 = run("2026-12-27T10:17", one)
    ok(D2 == D, "run: again on the same day: the same")
    with open(os.path.join(L.RAW, "2026-12-27.json"), "w") as f:
        f.write('{"s": {"1"')
    D = run("2026-12-29T10:17", three)
    ok([x["d"] for x in D["days"]] == ["2026-12-26", "2026-12-28"] and D["days"][1]["from"] == "2026-12-27", "run: a broken file is a missed night")
    run("2027-01-06T10:17", qf)
    size = os.path.getmtime(L.OUT)
    D = run("2027-01-08T10:17", {**qf, 1: sk("CAN", 3, 3, 3)})
    ok(D["day"] == "2027-01-05" and D["now"]["s"]["1"][:5] == ["CAN", 3, 3, 3, 6], "run: a correction after the final")
    keep = open(L.OUT, encoding="utf-8").read()
    run("2027-01-20T10:17", {})
    ok(open(L.OUT, encoding="utf-8").read() == keep, "run: two weeks later: left alone")
    L.eligible, L.read_pages, L.WJC, now, L.RAW, L.OUT = was[0], was[1], was[2], was[3], *(was[4:])
    os.environ.pop("DP_NOW") if now is None else os.environ.__setitem__("DP_NOW", now)


def adds_up(D, what):
    """Every player's changes, corrections included, add up to his total."""
    tot = {}
    for e in D["days"]:
        for k in ("s", "g", "fix"):
            for pid, r in e[k].items():
                tot[pid] = [round((a or 0) + (b or 0), 1) for a, b in zip(tot.get(pid) or [0] * len(r["l"]), r["l"])]
    for k in ("s", "g"):
        for pid, row in D["now"][k].items():
            ok(tot.get(pid) == [round(x or 0, 1) for x in row[1:]], f"{what}: {pid}'s days add up to his total ({tot.get(pid)}, {row})")


adds_up(D, "made-up nights")

# ---- the tournament's real file and the nightly's lists
S = L.schedule(REAL)
ok(S and min(d for d, _, _, _ in S) == REAL["start"] and max(d for d, _, _, _ in S) == REAL["end"], "wjc.json: games from the first day to the last")
ok(all(c in L.TEAM.values() for _, _, a, b in S for c in (a, b) if c), "wjc.json: every country in the schedule has a name here")
yml = open(os.path.join(ROOT, ".github", "workflows", "refresh-data.yml"), encoding="utf-8").read()
ok(re.search(r"build_data\.py --refresh[\s\S]*wjc_log\.py \|\| echo", yml) and re.search(r"for d in [^;]*\bwjc\b", yml), "the nightly runs it after the build and commits its folder")
ok("data/wjclog.js" in open(os.path.join(ROOT, "tools", "data_gate.js"), encoding="utf-8").read(), "the data gate knows the file")
real = os.path.join(ROOT, "data", "wjclog.js")
if os.path.exists(real):
    D = json.loads(re.search(r"DP\.wjcLog=(\{.*\});\n$", open(real, encoding="utf-8").read(), re.S).group(1))
    adds_up(D, "data/wjclog.js")
    ok([e["d"] for e in D["days"]] == sorted({e["d"] for e in D["days"]}), "data/wjclog.js: one entry a day, in order")

for f in fails:
    print("FAIL", f)
print(f"{n - len(fails)}/{n} World Juniors log checks passed")
sys.exit(1 if fails else 0)
