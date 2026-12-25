#!/usr/bin/env python3
"""A summer's rookie draft from the CSV the site writes (tools/draft_file.py): the Draft day page's file and the two of the draft room, all
three found by their names, and what happens to a line that can't be read. Made-up picks; no network, no build.
Run: python tools/test/check_draftfile.py"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.join(ROOT, "tools"))
import draft_file as D  # noqa: E402

n = bad = 0


def ok(c, what):
    global n, bad
    n += 1
    if not c:
        bad += 1
        print("  ✗ " + what)


with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
    CFG = json.load(f)
TEAMS = {t["name"]: t["code"] for t in CFG["teams"]}
NAMES, Y = list(TEAMS), int(CFG["season"][:4]) + 1
SEASON, WAS = f"{Y}-{(Y + 1) % 100:02d}", f"{Y - 1}-{Y % 100:02d}"
team = TEAMS.get
HEAD = "Pick,Overall,Round,Team,From,Player,Position,Club,Status"


def rows(k=42):   # pick 5 is traded, pick 8 given up
    out = []
    for i in range(k):
        t, frm = NAMES[(i + (3 if i == 4 else 0)) % 14], NAMES[i % 14] if i == 4 else ""
        out.append([f"{i // 14 + 1}.{i % 14 + 1:02d}", i + 1, i // 14 + 1, t, frm, "" if i == 7 else f"Östen Player{chr(97 + i % 26)}{chr(97 + i // 26)}", "C", "", "given up" if i == 7 else "picked"])
    return out


def text(rs, sep=","):
    return "\n".join([HEAD.replace(",", sep)] + [sep.join(str(x) for x in r) for r in rs]) + "\n"


tmp = tempfile.mkdtemp(prefix="draftfile-")
try:
    raw = os.path.join(tmp, "raw", SEASON)
    old = os.path.join(tmp, "raw", WAS)
    os.makedirs(os.path.join(raw, "league"))
    os.makedirs(os.path.join(old, "league"))

    def put(name, s, enc="utf-8"):
        p = os.path.join(raw, *name.split("/"))
        with open(p, "wb") as f:
            f.write(s.encode(enc))
        return p

    def one(s, enc="utf-8"):
        p = put("league/x.csv", s, enc)
        r = D.read(p, team)
        os.remove(p)
        return r

    # ---- the files as they come, by any of their names, in either folder, this season's or an earlier one's
    full, notes = one("\ufeff" + text(rows()))
    ok(len(full) == 41 and not notes and [p["ov"] for p in full] == [i for i in range(1, 43) if i != 8], f"41 picks, the one given up left out, nothing to say: {len(full)} {notes}")
    ok(full[4] == {"ov": 5, "rd": 1, "owner": team(NAMES[7]), "orig": team(NAMES[4]), "n": "Östen Playerea"} and all(p["owner"] == p["orig"] for p in full if p["ov"] != 5), f"a traded pick has both teams: {full[4]}")
    fx = [["Round", "Pick", "Team", "Player"]] + [[r[2], (r[1] - 1) % 14 + 1, r[3], r[5]] for r in rows() if r[5]]
    short, notes = one("\n".join(",".join(str(x) for x in r) for r in fx))
    ok([(p["ov"], p["rd"], p["owner"], p["n"]) for p in short] == [(p["ov"], p["rd"], p["owner"], p["n"]) for p in full] and not notes, f"the list for Fantrax has the same picks: {len(short)} {notes}")
    for name in (f"league/dynasty-puck-draft-{Y}.csv", f"league/draft-{Y}.csv", f"draft-{Y}.csv", f"league/draft-{Y}-fantrax.csv", f"league/draft-{Y} (1).csv"):
        p = put(name, text(rows()))
        ok(D.find(raw, Y) == [p], f"found: {name}")
        os.remove(p)
    p = put(f"league/draft-{Y}-history.csv", "Time (UTC),What happened,Taken back\n")
    ok(D.find(raw, Y) == [] and D.find(raw, Y - 1) == [], "the history isn't the draft")
    os.remove(p)
    a, b, c = put(f"league/draft-{Y}-fantrax.csv", "\n".join(",".join(str(x) for x in r) for r in fx)), put(f"league/draft-{Y}.csv", text(rows())), put(f"league/dynasty-puck-draft-{Y}.csv", text(rows(9)))
    got = D.load(D.find(raw, Y), team)
    ok(got[2] == b and len(got[0]) == 41, f"of three, the one with the most picks, and with the trades: {got[2]}")
    d = put(f"league/draft-{Y} (2).csv", text(rows()).replace("Playeraa", "Fixed"))
    ok(D.load(D.find(raw, Y), team)[0][0]["n"] == "Östen Fixed", "the latest download of two")
    for x in (a, b, c, d):
        os.remove(x)
    with open(os.path.join(old, "league", f"draft-{Y - 1}.csv"), "w", encoding="utf-8") as f:
        f.write(text(rows()))
    ok(len(D.find(raw, Y - 1)) == 1 and not D.find(raw, Y), "last summer's stays in last season's folder")

    # ---- saved again by a spreadsheet: other separators, other letters, 1.0 for 1
    for name, s, enc in (("semicolons", text(rows(), ";"), "utf-8-sig"), ("tabs, Unicode text", text(rows(), "\t"), "utf-16"), ("Windows letters", text(rows()), "cp1252"), ("Windows lines", text(rows()).replace("\n", "\r\n"), "utf-8"), ("1.0 for 1", text([[r[0], f"{r[1]}.0", f"{r[2]}.0"] + r[3:] for r in rows()]), "utf-8"), ("empty lines under it", text(rows()) + ",,,,,,,,\n\n", "utf-8")):
        got, notes = one(s, enc)
        ok(got == full and not notes, f"{name}: the same 41 picks: {len(got)} {notes}")

    # ---- a line that can't be read costs that line, and says which and why
    r = rows()
    r[1][1], r[2][2], r[3][3], r[4][4], r[9][1], r[10][5] = "two", "", "Nobody's Team", "Old Boys", 9, r[0][5]
    got, notes = one(text(r))
    said = " ".join(notes)
    ok(len(got) == 38 and [p["ov"] for p in got][:4] == [1, 4, 5, 6], f"three lines are left out, the rest is there: {len(got)}")
    for want in ('x.csv, line 3 (Östen Playerba) is left out: "two" under Overall is no number', 'line 4 (Östen Playerca) is left out: "" under Round', 'line 5: no team is called "Nobody\'s Team", so Östen Playerda is shown without one', 'line 6: no team is called "Old Boys" (under From)',
                 "line 11 (Östen Playerja) is left out: pick 9 is on line 10 already", "line 12: Östen Playeraa is on line 2 already"):
        ok(want in said, f"it says: {want}\n      {said}")
    ok(got[1]["owner"] is None and got[2]["owner"] and got[2]["orig"] is None, "a pick of an unknown team stays, without the team")
    got, notes = one(text([[x[0], "?"] + x[2:] for x in rows()]))
    ok(not got and len(notes) == D.MOST + 1 and "33 more lines" in notes[-1], f"a whole file of them: eight sentences and a number: {notes[-1:]}")
    got, notes = one(text([[x[0], 99] + x[2:] if x[1] == 3 else x for x in rows()]))
    ok(len(got) == 40 and '"99" under Overall' in notes[0], f"a pick the draft doesn't have: {notes}")

    # ---- the wrong file, or too early
    for name, s, want in (("another table", "Player,Team\nA,B\n", "no column Round"), ("a web page", "<!DOCTYPE html><html>sign in</html>", "no column Round and no Team and no Player"), ("no number of the pick", "Round,Team,Player\n1,A,B\n", "no column Overall"), ("an empty file", "", "no column Round"), ("only the first line", HEAD + "\n", "has no pick in it")):
        got, notes = one(s)
        ok(not got and len(notes) == 1 and want in notes[0] and "Download it again" in notes[0], f"{name}: {notes}")
    r = rows()
    for i in (40, 41):
        r[i][5], r[i][8] = "", "open"
    got, notes = one(text(r))
    ok(len(got) == 39 and notes == ["x.csv: 2 picks were still open when it was saved. Download it again once the draft is over."], f"saved before the end: {notes}")
    r[41] = rows()[41]
    ok(one(text(r))[1] == ["x.csv: pick 41 was still open when it was saved. Download it again once the draft is over."], "with one open")

    # ---- the draft room's own code writes a file this one reads
    js = "const A=require('./assets/js/draft-core.js'),N=%s;const S={pool:{},teams:N.map((n)=>({t:n[1],n:n[0],name:n[0]})),order:[]};for(let i=0;i<42;i++)S.order.push({r:Math.floor(i/14)+1,t:N[(i+(i===4?3:0))%%14][1],f:N[i%%14][1],p:i===7?null:'p'+i,x:i===7?2:0,n:i===7?'':(i===3?'D\\'Arcy, Jr. ':'Name ')+i,g:'C'});console.log(JSON.stringify([A.resultsCsv(S),A.toCsv(A.typeRows(S))]))" % json.dumps(list(TEAMS.items()))
    r = subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True)
    ok(r.returncode == 0, "the draft room's code runs: " + r.stderr[:300])
    if r.returncode == 0:
        a, b = [one(s) for s in json.loads(r.stdout)]
        ok(len(a[0]) == 41 and not a[1] and a[0][3]["n"] == "D'Arcy, Jr. 3" and a[0][4]["owner"] == team(NAMES[7]) and a[0][4]["orig"] == team(NAMES[4]), f"its long file: {len(a[0])} {a[1]} {a[0][3:5]}")
        ok([(p["ov"], p["owner"], p["n"]) for p in b[0]] == [(p["ov"], p["owner"], p["n"]) for p in a[0]] and not b[1], f"its list for Fantrax: {len(b[0])} {b[1]}")
finally:
    shutil.rmtree(tmp)
print(f"{'✓' if not bad else '✗'} {n - bad}/{n} checks of a draft's file passed")
sys.exit(1 if bad else 0)
