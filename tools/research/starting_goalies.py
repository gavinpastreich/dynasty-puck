#!/usr/bin/env python3
"""Tonight's starting goalies from Daily Faceoff's public starting-goalies page (its __NEXT_DATA__ JSON), for the
live scoreboard, plus the record that tells us how far to trust each listing.

Daily Faceoff lists one goalie per team for each game with a news strength: "Confirmed" (the team or a beat reporter
said so), "Likely", or none yet. Its pages for past days are no test of that: once a game is played every listing
there reads "Confirmed" (checked 2026-11-22 to 12-11: 272 of 272 matched the NHL's actual starter). So the live job
keeps what it saw during the day, with the time it first saw each listing, and the nightly refresh files that away in
raw/<season>/startgoalies/<date>.json; `--check` scores those snapshots against the NHL's starters (the game logs).

    python tools/research/starting_goalies.py --date 2026-12-12       print one day's listings
    python tools/research/starting_goalies.py --archive [URL|FILE]    file the live file's listings (nightly; default
                                                                      the live file the site reads)
    python tools/research/starting_goalies.py --check                 how often each kind of listing was right

The live job (tools/scoreboard.py) calls listings() at most every 30 minutes while games are still to start.
Daily Faceoff's robots.txt allows these pages (it keeps out /api/ and /cms/ only).
"""
import datetime as dt
import json
import os
import re
import sys
import unicodedata
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
URL = "https://www.dailyfaceoff.com/starting-goalies/{}"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
ABBR_FIX = {"UTAH": "UTA", "UTM": "UTA", "LA": "LAK", "NJ": "NJD", "SJ": "SJS", "TB": "TBL", "VEG": "VGK", "MON": "MTL",
            "WAS": "WSH", "CLB": "CBJ", "CAL": "CGY", "NAS": "NSH", "WIN": "WPG"}
STRENGTH = {"Confirmed": "C", "Likely": "L"}   # anything else (none yet, "Unconfirmed") -> ""


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]+", "", s.replace("-", " ")).strip()


def goalie_index(players):
    """{normalized name: NHL id} and {(NHL team, last name): NHL id} for the goalies in the published player list."""
    full, last = {}, {}
    for p in players:
        if p.get("pos") != "G" or not p.get("nhl"):
            continue
        n = norm(p.get("n"))
        full[n] = p["nhl"]
        for t in {p.get("t"), p.get("nt")} - {None, ""}:
            last.setdefault((t, n.split()[-1] if n else ""), p["nhl"])
    return full, last


def published_players():
    with open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8") as f:
        src = f.read()
    return json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))


def fetch_page(day, timeout=30):
    req = urllib.request.Request(URL.format(day), headers={"User-Agent": UA, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        h = r.read().decode("utf-8", errors="replace")
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', h, re.S)
    if not m:
        raise ValueError("no __NEXT_DATA__ on the starting-goalies page")
    return (json.loads(m.group(1)).get("props") or {}).get("pageProps", {}).get("data") or []


def parse(games, index):
    """{NHL team: [goalie name, strength code, NHL id or None]} from the page's game list."""
    full, last = index
    out = {}
    for g in games:
        for side in ("away", "home"):
            t = g.get(side + "TeamAbbreviation")
            t = ABBR_FIX.get(t, t)
            name = (g.get(side + "GoalieName") or "").strip()
            if not t or not name:
                continue
            n = norm(name)
            gid = full.get(n) or last.get((t, n.split()[-1] if n else ""))
            out[t] = [name, STRENGTH.get(g.get(side + "NewsStrengthName") or "", ""), gid]
    return out


def listings(day, players=None, log=print):
    """Tonight's listings for one NHL game day, or None when the page can't be read (the live file then keeps what
    it had)."""
    try:
        games = fetch_page(str(day))
    except Exception as e:
        log(f"  ! starting goalies: {e}")
        return None
    return parse(games, goalie_index(players if players is not None else published_players()))


def merge(hist, cur, stamp):
    """Add the current listings to the day's history {team: [[HH:MM UTC first seen, name, code, id], ...]}: a new
    entry only when the name or the strength changed."""
    hist = {t: [list(e) for e in v] for t, v in (hist or {}).items()}
    for t, (name, code, gid) in (cur or {}).items():
        h = hist.setdefault(t, [])
        if not h or h[-1][1] != name or h[-1][2] != code:
            h.append([stamp, name, code, gid])
    return hist


# ----------------------------------------------------------------------------- archive + check
def raw_dir():
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        raw = json.load(f).get("rawFolder", "raw/2026-27")
    return os.path.join(ROOT, *raw.split("/"))


def archive(src, log=print):
    """File the live file's listings (live.sg, the day's history) under raw/<season>/startgoalies/<date>.json,
    merging with what is already there (the live file only holds the current day)."""
    if re.match(r"https?://", src):
        req = urllib.request.Request(src, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=30) as r:
            sc = json.loads(r.read().decode("utf-8"))
    else:
        with open(src, encoding="utf-8") as f:
            sc = json.load(f)
    lv = (sc or {}).get("live") or {}
    if not lv.get("sg") or not lv.get("date"):
        log("starting goalies: nothing to file (no listings in the live file)")
        return None
    d = os.path.join(raw_dir(), "startgoalies")
    os.makedirs(d, exist_ok=True)
    path = os.path.join(d, lv["date"] + ".json")
    old = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            old = json.load(f)
    games = {g["id"]: {"a": g["a"], "h": g["h"], "start": g.get("start")} for g in lv.get("games") or []}
    for gid, g in (old.get("games") or {}).items():
        games.setdefault(int(gid) if str(gid).isdigit() else gid, g)
    hist = {t: [list(e) for e in v] for t, v in (old.get("sg") or {}).items()}
    for t, entries in lv["sg"].items():
        h = hist.setdefault(t, [])
        for e in entries:
            if not any(x[:4] == e[:4] for x in h):
                h.append(list(e))
        h.sort(key=lambda e: e[0])
    out = {"date": lv["date"], "source": "Daily Faceoff starting goalies (dailyfaceoff.com), as seen by the live job",
           "games": {str(k): v for k, v in games.items()}, "sg": hist}
    if out != old:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(out, f, separators=(",", ":"), sort_keys=True)
        log(f"starting goalies: filed {sum(len(v) for v in hist.values())} listings for {lv['date']}")
    return out


def check(log=print):
    """How often a listing was right, by strength: every listing, and once per club, night and goalie (E.SG_HOLD in engine.js)."""
    d = os.path.join(raw_dir(), "startgoalies")
    gl_dir = os.path.join(raw_dir(), "gamelog")
    rows = []
    for fn in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        day = fn[:-5]
        glp = os.path.join(gl_dir, day + ".json")
        if not os.path.exists(glp):
            continue
        with open(os.path.join(d, fn), encoding="utf-8") as f:
            rec = json.load(f)
        with open(glp, encoding="utf-8") as f:
            gl = json.load(f).get("g") or {}
        started = {r[0]: str(pid) for pid, r in gl.items() if r[3]}   # team -> NHL id of the goalie who started
        start_at = {}
        for g in rec.get("games", {}).values():
            for t in (g["a"], g["h"]):
                start_at[t] = g.get("start")
        for t, entries in rec.get("sg", {}).items():
            if t not in started:
                continue
            for i, (stamp, name, code, gid) in enumerate(entries):
                rows.append({"day": day, "t": t, "gid": str(gid), "code": code or "-", "right": gid is not None and str(gid) == started[t],
                             "last": i == len(entries) - 1})
    if not rows:
        log("starting goalies: no filed listings with a game log yet")
        return {}
    out = {}
    for code in ("C", "L", "-"):
        r = [x for x in rows if x["code"] == code]
        if r:
            out[code] = {"n": len(r), "right": sum(x["right"] for x in r)}
            once = {(x["day"], x["t"], x["gid"]): x["right"] for x in r}
            out[code].update(once=len(once), once_right=sum(once.values()))
            log(f"  {code}: {out[code]['right']}/{out[code]['n']} right, once per club and night {out[code]['once_right']}/{out[code]['once']}")
    return out


def main(argv):
    if "--archive" in argv:
        i = argv.index("--archive")
        src = argv[i + 1] if i + 1 < len(argv) and not argv[i + 1].startswith("--") else None
        if not src:   # default: the live file the site reads (config/league.json -> live.url)
            with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
                src = (json.load(f).get("live") or {}).get("url")
        try:
            archive(src)
        except Exception as e:   # nightly: never fail the refresh over it
            print(f"starting goalies: could not file the live file's listings ({e})")
        return 0
    if "--check" in argv:
        check()
        return 0
    day = argv[argv.index("--date") + 1] if "--date" in argv else dt.date.today().isoformat()
    cur = listings(day)
    for t, v in sorted((cur or {}).items()):
        print(f"{t:4} {v[0]:26} {v[1] or '-':2} {v[2]}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
