#!/usr/bin/env python3
"""A summer's rookie draft from the CSV the site itself writes: Draft Center, Draft day, Results, CSV
(dynasty-puck-draft-<year>.csv), or the draft room's Results (draft-<year>.csv, draft-<year>-fantrax.csv).
    find(raw folder, year) -> the files of that name in the folder, in its league/ and in the seasons' folders before it
    load(paths, team_of, teams, rounds) -> (picks, notes, path) of the one with the most picks
A line that can't be read costs that line, never the build: each one is a sentence in `notes`, which Commissioner Checks shows
(DP.meta.draftNotes). Test: python tools/test/check_draftfile.py"""
import csv
import io
import os
import re

from team_names import earlier

MOST = 8   # sentences about single lines; the rest is a number
DOWNLOAD = "Draft day, Results, CSV"


def find(raw, year):
    # (a browser calls the second download "... (1).csv": the latest one first)
    want = re.compile(rf"(dynasty-puck-)?draft-{year}(-fantrax)?( ?\((\d+)\))?\.csv", re.I)
    out = []
    for season in [raw] + earlier(raw):
        for folder in (os.path.join(season, "league"), season):
            if os.path.isdir(folder):
                out += [os.path.join(folder, f) for f in sorted((f for f in os.listdir(folder) if want.fullmatch(f)), key=lambda f: (-int(want.fullmatch(f).group(4) or 0), f))]
    return out


def _text(path):
    with open(path, "rb") as f:
        b = f.read()
    if b[:2] in (b"\xff\xfe", b"\xfe\xff"):   # Excel's "Unicode text"
        return b.decode("utf-16", "replace")
    try:
        return b.decode("utf-8-sig")
    except UnicodeDecodeError:   # saved again by an Excel that doesn't write UTF-8
        return b.decode("cp1252", "replace")


def _whole(s):
    m = re.fullmatch(r"(\d{1,3})(?:[.,]0+)?", s)
    return int(m.group(1)) if m and int(m.group(1)) else None


def read(path, team_of, teams=14, rounds=3):
    """-> (picks, notes). A pick: {ov, rd, owner, orig, n}; owner or orig None: a team nobody knows by that name."""
    name, text = os.path.basename(path), _text(path)
    head = text.split("\n", 1)[0]
    rows = csv.reader(io.StringIO(text.replace("\0", "")), delimiter=max(",;\t", key=head.count))
    try:
        cols = [c.strip().lower() for c in next(rows, [])]
        need = [c for c in ("Round", "Team", "Player") if c.lower() not in cols]
        if not need and "overall" not in cols and "pick" not in cols:
            need = ["Overall"]
        if need:
            return [], [f"{name}: the first line has no column {' and no '.join(need)}, so none of it was read. Download it again ({DOWNLOAD})."]
        at = {c: cols.index(c) for c in ("overall", "round", "pick", "team", "from", "player", "status") if c in cols}
        picks, bad, still, seen, who = [], [], [], {}, {}
        for r in rows:
            g = lambda c: r[at[c]].strip() if c in at and at[c] < len(r) else ""   # noqa: E731
            line, player = rows.line_num, re.sub(r"^'(?=[=+@-])", "", g("player"))
            if not any(x.strip() for x in r):
                continue
            if not player:   # a pick given up or skipped has no player; one that is open: the draft wasn't over
                if g("status").lower().startswith("open") or "still to pick" in g("status").lower():
                    still.append(g("overall") or g("pick") or str(line))
                continue
            rd, ov = _whole(g("round")), _whole(g("overall"))
            if ov is None and "overall" not in at and rd and _whole(g("pick")):   # (the list for Fantrax: the pick within its round)
                ov = (rd - 1) * teams + _whole(g("pick"))
            if not rd or not ov or rd > rounds or ov > rounds * teams:
                c = "Round" if not rd or rd > rounds else "Overall" if "overall" in at else "Pick"
                bad.append(f'line {line} ({player}) is left out: "{g(c.lower())}" under {c} is no number this draft has')
                continue
            if ov in seen:
                bad.append(f"line {line} ({player}) is left out: pick {ov} is on line {seen[ov]} already")
                continue
            if player.lower() in who:
                bad.append(f"line {line}: {player} is on line {who[player.lower()]} already; both picks are shown")
            seen[ov] = who[player.lower()] = line
            team, frm = g("team"), g("from") or g("team")
            owner, orig = team_of(team), team_of(frm)
            for x, y in dict([(team, owner), (frm, orig)]).items():
                if not y:
                    bad.append(f'line {line}: no team is called "{x}", so {player} is shown without one' if x == team else f'line {line}: no team is called "{x}" (under From)')
            picks.append({"ov": ov, "rd": rd, "orig": orig, "owner": owner, "n": player})
    except csv.Error as e:
        return [], [f"{name} can't be read as a CSV ({e}). Download it again ({DOWNLOAD})."]
    notes = [f"{name}, {x}." for x in bad[:MOST]]
    if len(bad) > MOST:
        notes.append(f"{name}: {len(bad) - MOST} more lines with something wrong.")
    if still:
        notes.append(f"{name}: {len(still)} picks were still open when it was saved. Download it again once the draft is over." if len(still) > 1 else
                     f"{name}: pick {still[0]} was still open when it was saved. Download it again once the draft is over.")
    if not picks and not notes:
        notes.append(f"{name} has no pick in it. Download it again ({DOWNLOAD}).")
    return sorted(picks, key=lambda p: p["ov"]), notes


def load(paths, team_of, teams=14, rounds=3):
    """The file with the most picks, of the newest season's folder first; one with the traded picks (From) before one without."""
    best = ([], [], None)
    for p in sorted(paths, key=lambda p: "-fantrax" in p.lower()):
        picks, notes = read(p, team_of, teams, rounds)
        if best[2] is None or len(picks) > len(best[0]):
            best = (picks, notes, p)
    return best
