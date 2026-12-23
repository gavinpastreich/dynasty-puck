#!/usr/bin/env python3
"""A team that changes its name in the settings needs only that one line changed (tools/team_names.py): the schedule and the trade
file on file keep the old name, and the build finds out whose it was. Run: python tools/test/check_teamnames.py"""
import copy
import json
import os
import shutil
import sys
import tempfile

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.join(ROOT, "tools"))
from team_names import new_names, old_names, schedule_names  # noqa: E402

n = bad = 0


def ok(c, what):
    global n, bad
    n += 1
    if not c:
        bad += 1
        print("  ✗ " + what)


with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
    CFG = json.load(f)
RAW = os.path.join(ROOT, *CFG["rawFolder"].split("/"))
names = schedule_names(RAW)
ok(len(names) == len(CFG["teams"]), f"the schedule names {len(names)} teams")
base = old_names(CFG, RAW)
ok(set(CFG["oldTeamNames"].items()) <= set(base.items()), "the settings' own list is kept")


def renamed(*codes):
    c = copy.deepcopy(CFG)
    for t in c["teams"]:
        if t["code"] in codes:
            t["name"] = "New name of " + t["code"]
    return c


def whose(cfg, raw):
    old, now = old_names(cfg, raw), {t["name"]: t["code"] for t in cfg["teams"]}
    return {x: now.get(x) or old.get(x) for x in names}


right = whose(CFG, RAW)
ok(sorted(right.values()) == sorted(t["code"] for t in CFG["teams"]), "every team is in the schedule once")
bare = tempfile.mkdtemp(prefix="dp-names-")   # the schedule without a Fantrax snapshot
shutil.copy(os.path.join(RAW, "h2h_schedule_fantrax.txt"), bare)
for t in CFG["teams"]:
    ok(whose(renamed(t["code"]), RAW) == right, t["code"] + " renamed")
    ok(whose(renamed(t["code"]), bare) == right, t["code"] + " renamed, without the Fantrax snapshot")
a, b = CFG["teams"][0]["code"], CFG["teams"][1]["code"]
ok(whose(renamed(a, b), RAW) == right, "two renamed at once: Fantrax still has their names")
try:
    old_names(renamed(a, b), bare)
    ok(False, "two renamed and nothing to tell them apart: it guessed")
except SystemExit as e:
    ok("oldTeamNames" in str(e) and CFG["teams"][0]["name"] in str(e) and a in str(e), "the message says what to add: " + str(e))
c = renamed(a, b)
c["oldTeamNames"].update({CFG["teams"][0]["name"]: a})
ok(whose(c, bare) == right, "one of the two in the settings' list: the other follows")
ok(old_names(CFG, os.path.join(bare, "none")) == CFG["oldTeamNames"], "a new season without a schedule yet")
shutil.rmtree(bare)
# the name Fantrax shows when it isn't the settings' one: said, whichever changed first, until the old one is on the settings' list
fx = {t["code"]: t["name"] for t in CFG["teams"]}
ok(new_names(CFG, fx) == {}, "no team is called something else in Fantrax")
ok(new_names(CFG, dict(fx, **{a: "Brand New Name "})) == {a: "Brand New Name"}, "a new name in Fantrax is told")
c = renamed(a)
ok(new_names(c, fx) == {a: fx[a]}, "renamed in the settings first: the two differ too")
c["oldTeamNames"] = dict(c["oldTeamNames"], **{fx[a]: a})
ok(new_names(c, fx) == {}, "and the old name on the settings' list: settled")
print(f"check_teamnames: {n - bad}/{n} ok")
sys.exit(1 if bad else 0)
