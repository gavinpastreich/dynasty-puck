"""Checks for the World Juniors scores and pairings (tools/research/wjc_results.py) without network: the lines NHL.com had
for the 2026 tournament, day by day as its story stood, and the 2027 one as it stood before the first game.

    python tools/test/check_wjcresults.py
"""
import copy
import datetime as dt
import io
import json
import os
import sys
import tempfile
from contextlib import redirect_stdout

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "research"))
import wjc_results as R  # noqa: E402

fails, n = [], 0


def ok(cond, msg):
    global n
    n += 1
    if not cond:
        fails.append(msg)


# the 2026 tournament: NHL.com's own lines (two trailing spaces, and here and there a no-break one)
DONE = {
    "Dec. 26": ["Sweden 3, Slovakia 2", "Finland 6, Denmark 2", "United States 6, Germany 3", "Canada 7, Czechia 5"],
    "Dec. 27": ["Slovakia 4, Germany 1", "Canada 2, Latvia 1 (OT)", "United States\u00a02, Switzerland 1", "Czechia 7, Denmark 2"],
    "Dec. 28": ["Sweden 4, Switzerland 2", "Finland 8, Latvia 0"],
    "Dec. 29": ["Sweden 8, Germany 1", "Czechia 2, Finland 1 (OT)", "United States 6, Slovakia 5", "Canada 9, Denmark 1"],
    "Dec. 30": ["Switzerland 4, Germany 0", "Latvia 6, Denmark 3"],
    "Dec. 31": ["Switzerland 3, Slovakia 2", "Czechia 4, Latvia 2", "Sweden 6, United States 3", "Canada 7, Finland 4"],
    "Jan. 2": ["Relegation game: Germany 8, Denmark 4", "Quarterfinal 1: Sweden 6, Latvia 3", "Quarterfinal 2: Czechia 6, Switzerland 2",
               "Quarterfinal 3: Finland 4, United States 3 (OT)", "Quarterfinal 4: Canada 7, Slovakia 1"],
    "Jan. 4 (Grand Casino Arena)": ["Semifinal 1: Sweden 4, Finland 3 (SO)", "Semifinal 2: Czechia 6, Canada 4"],
    "Jan. 5 (Grand Casino Arena)": ["Third-place game: Canada 6, Finland 3", "Championship game: Sweden 4, Czechia 2"]}
story = lambda days, more="": {"parts": [{"type": "photo"}, {"type": "markdown", "content": "Sweden won the 2025 tournament with a 4-2 victory.\n\n"},
                                         {"type": "markdown", "content": "## RESULTS\n\n*All times ET*\n\n" + "\n\n".join(f"**{d}**\n\n" + "  \n".join(v) for d, v in days.items()) + more}]}
iso = lambda d: ("2025-12-" if d.startswith("Dec") else "2026-01-") + d.split()[1].zfill(2)
W = {"start": "2025-12-26", "end": "2026-01-05", "games": [], "playoffs": []}
for d, v in DONE.items():
    for i, ln in enumerate(v):
        m, t = R.RESULT.match(ln.replace("\u00a0", " ")), ["13:00", "15:30", "18:00", "20:30", "11:00"][i]
        if m.group(1):
            W["playoffs"].append({"d": iso(d), "t": t, "g": m.group(1), "v": "St. Paul"})
        else:   # the other way round than the story has them: the score has to follow
            W["games"].append({"d": iso(d), "t": t, "a": R.TEAM[m.group(4).lower()], "b": R.TEAM[m.group(2).lower()]})
at = lambda s: dt.datetime.fromisoformat(s).replace(tzinfo=dt.timezone.utc)
END = at("2026-01-06T06:00")

o, notes = R.parse(story(DONE), W, END)
ok(len(o["games"]) == 20 and len(o["playoffs"]) == 9 and not notes, f"every game of 2026 read ({len(o['games'])}, {len(o['playoffs'])}, {notes})")
ok(o["games"]["2025-12-26 CZE CAN"] == {"s": [5, 7]} and o["games"]["2025-12-27 LVA CAN"] == {"s": [1, 2], "x": "OT"}, "scores follow the schedule's order, overtime kept")
ok(o["games"]["2025-12-27 CHE USA"] == {"s": [1, 2]}, "a no-break space in a line")
ok(o["playoffs"]["Semifinal 1"] == {"s": [4, 3], "x": "SO", "a": "SWE", "b": "FIN"}, "a shootout")
F = R.apply(copy.deepcopy(W), o)
ok(all(g.get("s") and g.get("a") for g in F["games"] + F["playoffs"]) and F["playoffs"][-1]["a"] == "SWE", "the schedule with its results in it")
ok(sum(g.get("x") == "OT" for g in F["games"] + F["playoffs"]) == 3 and sum(g.get("x") == "SO" for g in F["playoffs"]) == 1, "three overtimes and a shootout")

# a night in the group stage, then the pairings before the quarterfinals, then one quarterfinal played
first = {d: v for d, v in DONE.items() if d in ("Dec. 26", "Dec. 27")}
a, notes = R.parse(story(first), W, at("2025-12-28T06:00"))
ok(len(a["games"]) == 8 and not a["playoffs"] and not notes, "two nights in")
group = {d: v for d, v in DONE.items() if d.startswith("Dec")}
qf = ["Relegation game: Denmark vs. Germany, 3M Arena at Mariucci, 11 a.m. ET", "Quarterfinal 1: Sweden vs. Latvia, 3M Arena at Mariucci, 1 p.m. ET, NHLN",
      "Quarterfinal 2: Czechia vs. Switzerland, Grand Casino Arena, 3:30 p.m. ET, NHLN", "Finland vs. United States, 3M Arena at Mariucci, 6 p.m. ET, NHLN",
      "Quarterfinal 4: Canada vs. Slovakia, Grand Casino Arena, 8 p.m. ET, NHLN"]
w4 = [{**g, "t": {"Relegation game": "11:00", "Quarterfinal 1": "13:00", "Quarterfinal 2": "15:30", "Quarterfinal 3": "18:00", "Quarterfinal 4": "20:30"}.get(g["g"], g["t"])} for g in W["playoffs"]]
W4 = {**W, "playoffs": w4}
soon = {"Jan. 4 (Grand Casino Arena)": ["Semifinal 1, 4:30 p.m. ET, NHLN", "Semifinal 2: TBD vs. TBD, 8:30 p.m. ET, NHLN"], "Jan. 5": ["Championship game, 8:30 p.m. ET, NHLN"]}
b, notes = R.parse(story({**group, "Jan. 2": qf, **soon}), W4, at("2026-01-01T06:00"))
ok(sorted(b["playoffs"]) == ["Quarterfinal 1", "Quarterfinal 2", "Quarterfinal 3", "Quarterfinal 4", "Relegation game"] and not notes, f"the pairings, one of them only by its time ({sorted(b['playoffs'])}, {notes})")
ok(b["playoffs"]["Quarterfinal 3"] == {"a": "FIN", "b": "USA"} and b["playoffs"]["Quarterfinal 4"] == {"a": "CAN", "b": "SVK", "t": "20:00"}, "a start that moved")
c, _ = R.parse(story({**group, "Jan. 2": ["Quarterfinal 1: Sweden 6, Latvia 3"] + qf[2:]}), W4, at("2026-01-02T21:00"))
m = R.merge(R.merge(a, b), c)
ok(m["playoffs"]["Quarterfinal 1"] == {"a": "SWE", "b": "LVA", "s": [6, 3]} and "s" not in m["playoffs"]["Quarterfinal 2"] and m["playoffs"]["Relegation game"]["a"] == "DNK" and m["playoffs"]["Quarterfinal 4"]["t"] == "20:00", "one played, the others still to come")
G = R.apply(copy.deepcopy(W4), m)
ok(G["playoffs"][4]["t"] == "20:00" and G["playoffs"][1]["s"] == [6, 3] and "a" not in G["playoffs"][5], "in the schedule: the new start, the score, and nobody yet in the semifinal")

# nothing known is lost: a story that is gone, rewritten, or that drops a day; and a corrected score comes through
e, _ = R.parse({"parts": [{"content": "The tournament was fun."}]}, W4, END)
ok(R.merge(m, e) == m and R.merge(None, e) == {"games": {}, "playoffs": {}}, "a rewritten story takes nothing away")
f, _ = R.parse(story({"Jan. 2": qf}), W4, END)
ok(R.merge(m, f)["playoffs"]["Quarterfinal 1"]["s"] == [6, 3], "a pairing line after the result keeps the score")
f, _ = R.parse(story({"Dec. 26": ["Canada 7, Czechia 6 (SO)"]}), W, END)
ok(R.merge(m, f)["games"]["2025-12-26 CZE CAN"] == {"s": [6, 7], "x": "SO"}, "a corrected score replaces the old one")
f, _ = R.parse(story({"Jan. 2": ["Quarterfinal 1: Canada vs. Latvia, 1 p.m. ET"]}), W4, END)
ok(R.merge(m, f)["playoffs"]["Quarterfinal 1"] == {"a": "CAN", "b": "LVA"}, "other countries: the old score goes")

# slips are left out, and said
bad = {"Dec. 26": ["Canada 7, Canada 5", "Sweden 3, Slovakia 3", "Sweden 3, Latvia 2", "Finland 62, Denmark 2"], "Dec. 31": ["Canada 7, Finland 4"],
       "Jan. 2": ["Quarterfinal 7: Canada 7, Slovakia 1", "Quarterfinal 1: Sweden 6, Latvia 3", "Quarterfinal 2: Sweden 6, Switzerland 2"]}
g, notes = R.parse(story(bad), W4, at("2026-01-03T06:00"))
ok(list(g["games"]) == ["2025-12-31 FIN CAN"] and not g["playoffs"] and len(notes) >= 5, f"slips left out ({g}, {len(notes)} notes)")
g, notes = R.parse(story({"Dec. 31": ["Canada 7, Finland 4"]}), W, at("2025-12-31T22:00"))
ok(not g["games"] and len(notes) == 1, "a score before the game can be over is left out")

# typed by hand in wjc.json: it wins, and gets the score when it is the same game
H = copy.deepcopy(W4)
H["playoffs"][1].update(a="LVA", b="SWE")
H["playoffs"][4].update(a="CAN", b="CHE")
with redirect_stdout(io.StringIO()) as said:
    R.apply(H, o)
ok(H["playoffs"][1]["s"] == [3, 6] and H["playoffs"][1]["a"] == "LVA" and "s" not in H["playoffs"][4] and H["playoffs"][4]["b"] == "CHE" and "typed" in said.getvalue(), "pairings typed by hand")
with redirect_stdout(io.StringIO()):
    ok(all(R.apply(copy.deepcopy(W4), x) for x in ({"games": []}, {"games": {"2025-12-26 CZE CAN": 5}}, {"playoffs": {"Quarterfinal 1": {"s": [1, 2]}}})), "a broken file breaks nothing")

# the 2027 story before the first game: its schedule agrees with wjc.json, and says nothing about results
REAL = json.load(open(R.WJC, encoding="utf-8"))
if REAL["end"] == "2027-01-05":
    NAME = {v: k for k, v in reversed(list(R.TEAM.items()))}
    days = {}
    for x in REAL["games"]:
        h = int(x["t"][:2])
        days.setdefault(("Dec. " if x["d"][5:7] == "12" else "Jan. ") + str(int(x["d"][8:])), []).append(f"{NAME[x['a']].title()} vs. {NAME[x['b']].title()}, Rogers Place, {h % 12 or 12}{x['t'][2:] if x['t'][3:] != '00' else ''} p.m. ET, NHLN")
    p, notes = R.parse(story(days), REAL, at("2026-12-26T12:00"))
    ok(p == {"games": {}, "playoffs": {}} and not notes, f"before the tournament: nothing ({p}, {notes})")
ok(R.slug({"end": "2027-01-05"}) == "world-junior-championship-2027-schedule-results-television-tv" and R.slug({"end": "2028-01-05", "resultsStory": "x"}) == "x", "the story's address")

# the whole run on a saved story, in a folder of its own; outside the tournament it does nothing
with tempfile.TemporaryDirectory() as tmp:
    keep = R.folder, R.WJC
    R.folder, R.WJC = lambda: os.path.join(tmp, "wjc"), os.path.join(tmp, "wjc.json")
    json.dump(W4, open(R.WJC, "w"))
    json.dump(story(DONE), open(os.path.join(tmp, "story.json"), "w"))
    run = lambda *x: (lambda f: (redirect_stdout(f).__enter__(), R.main(list(x)), f.getvalue()))(io.StringIO())
    out = sys.stdout
    try:
        said = run(f"--file={tmp}/story.json", "--now=2025-12-20T06:00Z")[2]
        none = not os.path.exists(os.path.join(tmp, "wjc"))
        said2 = run(f"--file={tmp}/story.json", "--now=2026-01-06T06:00Z")[2]
        rec = R.stored()
        json.dump({"parts": []}, open(os.path.join(tmp, "story.json"), "w"))
        said3 = run(f"--file={tmp}/story.json", "--now=2026-01-06T09:00Z")[2]
        rec2 = R.stored()
    finally:
        sys.stdout = out
        R.folder, R.WJC = keep
    ok(none and "nothing to do" in said, "outside the tournament: nothing")
    ok(len(rec["games"]) == 20 and rec["src"].startswith("https://www.nhl.com/news/") and "29 of 29" in said2 and "::warning" not in said2, f"a whole run ({said2.strip()})")
    ok(rec2 == rec and "29 of 29" in said3, "an empty story later on: the file stays")

# the day's scores for the site, between two nightlies (--live, started by tools/scoreboard.py): made-up evenings on the 2026 schedule
with tempfile.TemporaryDirectory() as tmp:
    keep = R.folder, R.WJC, R.fetch
    R.folder, R.WJC = lambda: os.path.join(tmp, "wjc"), os.path.join(tmp, "wjc.json")
    json.dump(W4, open(R.WJC, "w"))
    path, asked = os.path.join(tmp, "out.json"), []
    file = lambda: json.load(open(path)) if os.path.exists(path) else None

    def go(when, days, now_path=path):
        """One reading: did it write, and did it ask for the story at all?"""
        k = len(asked)
        wrote = R.live(now_path, W4, at(when), lambda: asked.append(when) or (story(days) if isinstance(days, dict) else days()))
        return wrote, len(asked) - k
    day1 = lambda k: {"Dec. 26": ["Sweden 3, Slovakia 2", "Finland 6, Denmark 2", "United States 6, Germany 3", "Canada 7, Czechia 5"][:k]}

    def down():
        raise OSError("no route to NHL.com")
    try:
        ok(go("2025-12-26T19:30", day1(1)) == (False, 0) and file() is None, "live: no game can be over yet: the story isn't asked for")
        ok(go("2025-12-26T20:05", {}) == (False, 1) and file() is None, "live: a game can be over, its score isn't in the story yet: no file")
        ok(go("2025-12-26T20:20", day1(1)) == (True, 1) and file()["games"] == {"2025-12-26 SVK SWE": {"s": [2, 3]}} and file()["start"] == "2025-12-26" and file()["at"] == "2025-12-26T20:20Z", f"live: the first score ({file()})")
        ok(go("2025-12-26T20:35", day1(1)) == (False, 0), "live: its score is in and nothing else can be over: not asked again")
        first = file()
        ok(go("2025-12-26T22:40", day1(1)) == (False, 1) and file() == first, "live: nothing new: the file and its time stay")
        try:
            go("2025-12-26T22:55", down)
            ok(False, "live: a story that can't be read is an error of this program")
        except OSError:
            ok(file() == first, "live: ... and the file stays")
        ok(go("2025-12-26T23:10", {}) == (False, 1) and file() == first, "live: an empty story takes nothing away")
        ok(go("2025-12-27T04:00", day1(4)) == (True, 1) and len(file()["games"]) == 4, "live: the other three at once")
        ok(go("2025-12-27T15:00", day1(4)) == (False, 0), "live: the next morning, everything known: not asked")
        # a new run of the job has no file yet; the nightly's scores (raw/) count as known
        os.remove(path)
        ok(go("2025-12-27T05:00", day1(4)) == (True, 1) and len(file()["games"]) == 4, "live: a run that starts at night reads them again")
        os.remove(path)
        os.makedirs(os.path.join(tmp, "wjc"))
        json.dump(R.parse(story(day1(4)), W4, END)[0], open(os.path.join(tmp, "wjc", "results.json"), "w"))
        ok(go("2025-12-27T05:00", day1(4)) == (False, 0) and file() is None, "live: the nightly has them: nothing to do")
        for bad in ('{"games": ', "[]", '{"start": "2025-12-26", "games": 5}', '{"start": "2024-12-26", "games": {"x": {}}, "playoffs": {}}'):
            open(path, "w").write(bad)
            wrote = go("2025-12-27T20:30", {**day1(4), "Dec. 27": ["Slovakia 4, Germany 1"]})
            ok(wrote == (True, 1) and sorted(file()) == ["at", "games", "playoffs", "src", "start"] and "x" not in file()["games"] and len(file()["games"]) == 5, f"live: a broken file, or another year's, is written anew ({bad[:20]})")
        # who meets whom: asked for once the last game of the round before can be over, until the next afternoon
        group = {d: v for d, v in DONE.items() if d.startswith("Dec")}
        json.dump(R.parse(story(group), W4, END)[0], open(os.path.join(tmp, "wjc", "results.json"), "w"))
        os.remove(path)
        last = lambda m: (max(R.start(g) for g in W4["games"]) + dt.timedelta(minutes=m)).astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M")
        ok(go(last(115), group) == (False, 0) and go(last(125), group) == (False, 1) and file() is None, "live: the group stage is over: the pairings are asked for")
        ok(go("2026-01-01T05:00", {"Jan. 2": ["Quarterfinal 1: Sweden vs. Latvia, Grand Casino Arena, 3:30 p.m. ET"]}) == (True, 1) and file()["playoffs"] == {"Quarterfinal 1": {"a": "SWE", "b": "LVA", "t": "15:30"}}, f"live: a pairing ({file()})")
        ok(go("2026-01-02T01:00", down) == (False, 0), "live: a day later it's the nightly's")
        for when in ("2025-12-25T23:00", "2026-01-06T10:00", "2026-03-01T03:00"):
            ok(go(when, down) == (False, 0), f"live: outside the tournament nothing is asked ({when})")
        ok(go("2026-01-06T04:30", DONE) == (True, 1) and file()["playoffs"]["Championship game"]["s"] == [4, 2], "live: the night of the final")
        # as the job starts it
        os.remove(path)
        json.dump(story(DONE), open(os.path.join(tmp, "story.json"), "w"))
        with redirect_stdout(io.StringIO()):
            R.main([f"--live={path}", f"--file={tmp}/story.json", "--now=2026-01-06T04:30:00.123456+00:00"])
        ok(len(file()["playoffs"]) == 9, "live: the command line")
        waits = []
        R.fetch = lambda W, timeout: waits.append(timeout) or story(DONE)
        os.remove(path)
        R.main([f"--live={path}", "--now=2026-01-06T04:30Z"])
        ok(waits == [5] and file(), "live: a short time-out for the request")
    finally:
        R.folder, R.WJC, R.fetch = keep

for x in fails:
    print("FAIL", x)
print(f"World Juniors results: {n - len(fails)}/{n} checks passed")
sys.exit(1 if fails else 0)
