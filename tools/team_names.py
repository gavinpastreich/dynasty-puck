#!/usr/bin/env python3
"""Which team a name on file belongs to: today's names and the old ones (config/league.json "teams" and "oldTeamNames"), and a
team renamed in the settings since the season's schedule was saved. The schedule and the trade file keep the names of their day;
changing only `name` stopped the nightly refresh, because nobody was called that in the schedule any more.

    old_names(cfg, raw folder) -> {"Old name": "CODE"}: the settings' list plus what the schedule shows, this season's and earlier ones'
    new_names(cfg, {"CODE": Fantrax's name}) -> {"CODE": "Name"}: the teams Fantrax calls something else than the settings do

And where the league's own files are: a new season starts with a new raw folder, and the trades, drafts and nightly log of the
seasons before stay in theirs.

    earlier(raw folder) -> the folders of the seasons before it, newest first
    league_files(raw folder) -> {file name: path} of <folder>/league/, the newest season's copy of each name"""
import json
import os
import re


def schedule_names(raw):
    """The team names in the league schedule on file (the playoffs' "Seed 1" and "Winner(...)" aren't teams)."""
    out, po = set(), False
    with open(os.path.join(raw, "h2h_schedule_fantrax.txt"), encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if re.match(r"(Scoring Period|Playoffs)", line):
                po = line.startswith("Playoffs")
            elif " vs " in line and not po:
                out |= {x.strip() for x in line.split(" vs ")}
    return out


def earlier(raw):
    up, me = os.path.split(os.path.normpath(raw))
    if not re.fullmatch(r"20\d\d-\d\d", me) or not os.path.isdir(up):
        return []
    return [os.path.join(up, d) for d in sorted(os.listdir(up), reverse=True) if re.fullmatch(r"20\d\d-\d\d", d) and d < me]


def league_files(raw):
    out = {}
    for folder in reversed([raw] + earlier(raw)):
        folder = os.path.join(folder, "league")
        for fn in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            out[fn] = os.path.join(folder, fn)
    return dict(sorted(out.items()))


def old_names(cfg, raw):
    old = _old_names(cfg, raw)
    now = {t["name"] for t in cfg["teams"]}
    for folder in earlier(raw):   # a team renamed for the new season: last season's trades and schedule have the old name
        try:
            was = _old_names(cfg, folder)
        except SystemExit:        # (more than one name nobody can place: only this season's schedule has to be read)
            continue
        old = {**{n: c for n, c in was.items() if n not in now}, **old}
    return old


def _old_names(cfg, raw):
    now, old = {t["name"]: t["code"] for t in cfg["teams"]}, dict(cfg.get("oldTeamNames") or {})
    try:
        names = schedule_names(raw)
    except OSError:
        return old
    lost = sorted(n for n in names if n not in now and n not in old)
    if not lost:
        return old
    # what Fantrax calls its teams (the last snapshot): there a rename often comes later, or not at all
    try:
        with open(os.path.join(raw, "fantrax", "snapshot.json"), encoding="utf-8") as f:
            fx = {t.get("name"): t.get("code") for t in (json.load(f).get("teams") or {}).values()}
    except (OSError, ValueError):
        fx = {}
    codes = {t["code"] for t in cfg["teams"]}
    old.update({n: fx[n] for n in lost if fx.get(n) in codes})
    lost = [n for n in lost if n not in old]
    # one name nobody has any more and one team that has no games: that's the one
    taken = {now.get(n) or old.get(n) for n in names}
    free = sorted(codes - taken)
    if len(lost) == 1 and len(free) == 1:
        old[lost[0]] = free[0]
    elif lost:
        raise SystemExit("config/league.json: the league schedule on file names %s, which no team in the settings is called. Add %s to "
                         "\"oldTeamNames\" with the team's code (without a team in the schedule: %s)."
                         % (" and ".join(lost), "it" if len(lost) == 1 else "them", ", ".join(free) or "none"))
    return old


def new_names(cfg, fx):
    """Which of the two changed first can't be told from here (the schedule on file has Fantrax's name either way), so Commissioner
    Checks says what to do for both. Not a name the settings list as an old one of the team: that's settled."""
    out = {}
    for t in cfg["teams"]:
        n = (fx.get(t["code"]) or "").strip()
        if n and n != t["name"] and (cfg.get("oldTeamNames") or {}).get(n) != t["code"]:
            out[t["code"]] = n[:60]
    return out
