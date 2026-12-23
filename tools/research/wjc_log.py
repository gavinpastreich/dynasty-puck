"""World Juniors, night by night: what each prospect did on each day of the tournament.

The NHL's player pages give a player's World Juniors line as one running total (seasonTotals, "WJC-20" in this season).
A total can't say what happened last night, so this keeps every night's totals and works out the change between them.
It asks nobody anything new: tools/build_data.py has just read the pages of every player young enough (landing_age()),
and this reads the copies it kept (a page missing there or more than six hours old is fetched).

    python tools/research/wjc_log.py     the nightly, after the build. Does nothing outside the tournament (the day
                                         before it starts to three days after it ends, tools/research/wjc.json)

Stores raw/<season>/wjc/<date>.json, one file per day with games:
  {"at": when it was read (UTC), "full": were the day's games over by then,
   "s": {nhl id: COLS_S row}, "g": {nhl id: COLS_G row}, "none": [nhl ids read, no line yet], "part": [see take()]}
A reading belongs to the last day whose first game had started: the runs after midnight and in the early morning
(Eastern) file yesterday's games, one in the evening files today's so far, and a later run on the same day replaces it.
On a day without games, and after the final, a reading replaces the last game day's file (stat corrections).

Publishes data/wjclog.js (DP.wjcLog), worked out again from all the files each time:
  {"start", "end", "at", "day": the last day read, "full", "now": {"s", "g"}: the totals,
   "days": [{"d": day, "from": first day it covers when a night was missed, "full", "s": {id: row}, "g": {id: row}, "fix": {id: row}}]}
  row = {"c": country, "l": the change (COLS_S / COLS_G without the country)} and, only when it isn't simply day d:
    "on": the dates of his games when the schedule settles them (a line that came in late, or after a missed night)
    "from": first day it can be from, when the schedule doesn't settle it
    "x": 1 when a number went down although he played: an earlier game was corrected too, so the change isn't one game's line
  "fix": the total changed without a new game (a stat correction).
Test: tools/test/check_wjclog.py (made-up nights, no network).
"""
import datetime as dt
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import nhl_api as API  # noqa: E402
import scoreboard as SB  # noqa: E402
sys.path.insert(0, HERE)
import wjc_results as WR  # noqa: E402

CFG = json.load(open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8"))
RAW = os.path.join(ROOT, *CFG.get("rawFolder", "raw/2026-27").split("/"), "wjc")
OUT = os.path.join(ROOT, "data", "wjclog.js")
WJC = os.path.join(HERE, "wjc.json")
LEAGUE = "WJC-20"                 # the top division only ("WJC-20 D1A" and so on are other tournaments)
GAME = dt.timedelta(hours=3.5)    # a game with overtime and a shootout is over by then
AFTER = 3                         # days after the final in which corrections are still read (as wjc_window() in the build)
COLS_S = ["c", "gp", "g", "a", "pts", "pim", "pm"]
COLS_G = ["c", "gp", "w", "l", "ga", "sa", "so", "min"]
TEAM = {"canada": "CAN", "usa": "USA", "united states": "USA", "sweden": "SWE", "finland": "FIN", "czechia": "CZE",
        "czech republic": "CZE", "slovakia": "SVK", "germany": "DEU", "switzerland": "CHE", "latvia": "LVA", "norway": "NOR",
        "denmark": "DNK", "austria": "AUT", "kazakhstan": "KAZ", "belarus": "BLR", "russia": "RUS", "slovenia": "SVN",
        "france": "FRA", "hungary": "HUN", "poland": "POL", "ukraine": "UKR", "italy": "ITA", "great britain": "GBR"}


# ----------------------------------------------------------------------------- the schedule
def schedule(W):
    """[(date, start as a time, country or None, country or None)] in order. Playoff games have no countries until
    NHL.com names them (wjc_results.py) or someone adds "a" and "b" to them in wjc.json. The file's times are Eastern."""
    out = []
    for g in (W.get("games") or []) + (W.get("playoffs") or []):
        at = dt.datetime.fromisoformat(f"{g['d']}T{g['t']}:00").replace(tzinfo=SB.ET)
        out.append((g["d"], at, g.get("a"), g.get("b")))
    return sorted(out, key=lambda x: x[1])


def reading_day(W, now):
    """(day, full): the last day whose first game had started by `now`, and whether all its games were over."""
    S = schedule(W)
    day = max((d for d, at, _, _ in S if at <= now), default=None)
    return (day, day is not None and now >= max(at for d, at, _, _ in S if d == day) + GAME)


def window(W, now):
    """Is the tournament on: the day before it starts to AFTER days after it ends (Eastern dates)."""
    d = now.astimezone(SB.ET).date()
    return dt.date.fromisoformat(W["start"]) - dt.timedelta(days=1) <= d <= dt.date.fromisoformat(W["end"]) + dt.timedelta(days=AFTER)


# ----------------------------------------------------------------------------- the readings
def line(page, season):
    """('s' or 'g', row) for a player's line at this World Juniors, or None."""
    for s in page.get("seasonTotals") or []:
        if s.get("season") != season or s.get("leagueAbbrev") != LEAGUE or not s.get("gamesPlayed"):
            continue
        nm = str((s.get("teamName") or {}).get("default") or "")
        c = TEAM.get(re.sub(r"\s*U-?20\s*$", "", nm).strip().lower())
        n = lambda k: s.get(k) or 0
        if page.get("position") != "G":
            return "s", [c, n("gamesPlayed"), n("goals"), n("assists"), n("points"), n("pim"), s.get("plusMinus")]
        m = re.match(r"(\d+):(\d\d)$", str(s.get("timeOnIce") or ""))
        return "g", [c, n("gamesPlayed"), n("wins"), n("losses") + n("otLosses"), s.get("goalsAgainst"), s.get("shotsAgainst"),
                     n("shutouts"), round(int(m.group(1)) + int(m.group(2)) / 60, 1) if m else None]
    return None


def take(W, now, pages, season, old=None):
    """A reading (the raw file's content) from {nhl id: player page, or None when it couldn't be read}, or None before
    the first game. `old` = the same day's file from an earlier run: a player whose page couldn't be read this time keeps
    the line he had there, and is listed in "part" when that one was read before the day's games were over."""
    day, full = reading_day(W, now)
    if not day:
        return None
    rec = {"at": now.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "full": full, "s": {}, "g": {}, "none": []}
    part, old = [], old or {}
    for pid, page in pages.items():
        pid = str(pid)
        x = line(page, season) if page else None
        if x:
            rec[x[0]][pid] = x[1]
        elif page:
            rec["none"].append(pid)
    have = set(rec["s"]) | set(rec["g"]) | set(rec["none"])
    for k in ("s", "g"):
        for pid, row in (old.get(k) or {}).items():
            if pid not in have:
                rec[k][pid] = row
                if full and (not old.get("full") or pid in (old.get("part") or [])):
                    part.append(pid)
    if old.get("full"):   # read, and no line, after the day's games: still true
        rec["none"] += [p for p in old.get("none") or [] if p not in have]
    rec["none"].sort(key=int)
    if part:
        rec["part"] = sorted(part, key=int)
    return rec


# ----------------------------------------------------------------------------- the change per day
def changes(W, snaps):
    """[{d, from?, full, s, g, fix}] from the readings [(day, reading)] in order: each player against the last reading
    he was in, so a missed night, or a page that couldn't be read, only makes his change cover more days."""
    S, out, last, seen = schedule(W), [], {}, {}
    played = lambda c, lo, hi: [d for d, _, a, b in S if c and c in (a, b) and lo <= d <= hi]   # the country's games, by date
    open_ = lambda lo, hi: any(a is None or b is None for d, _, a, b in S if lo <= d <= hi)     # playoff games not filled in
    gdays = sorted({d for d, _, _, _ in S})
    prev_day, prev_full, quiet = None, True, {}
    for day, R in snaps:
        after = lambda d, full: d if not full else next((x for x in gdays if x > d), d)
        first = after(prev_day, prev_full) if prev_day else W["start"]
        E = {"d": day, "full": bool(R.get("full")), "s": {}, "g": {}, "fix": {}}
        if first < day:
            E["from"] = first
        moved = {}
        for k in ("s", "g"):
            for pid, row in (R.get(k) or {}).items():
                c, now, was = row[0], row[1:], last.get(pid)
                old = was if was and len(was) == len(now) else [0] * len(now)
                diff = [None if a is None else round(a - (b or 0), 1) for a, b in zip(now, old)]
                last[pid] = now
                if now == old:
                    continue
                gp, count = diff[0], diff[1:-1]   # +/- and minutes can go down by themselves
                if gp <= 0:
                    E["fix"][pid] = {"c": c, "l": diff}
                    continue
                r = {"c": c, "l": diff}
                if any(x is not None and x < 0 for x in count):
                    r["x"] = 1
                lo = after(*seen[pid]) if pid in seen else W["start"]
                r["_"] = lo
                E[k][pid] = r
                moved[c] = moved.get(c, 0) + 1
        for k in ("s", "g"):
            for pid, r in E[k].items():
                lo, c, gp = r.pop("_"), r["c"], r["l"][0]
                # nobody of his country moved at its last game, and now two or more do: that game may have come in late,
                # so his can be either one
                if c in quiet and moved[c] > 1:
                    lo = min(lo, quiet[c])
                mine = played(c, lo, day)
                if open_(lo, day) or not c:
                    on = [day] if lo == day and gp == 1 else None
                elif gp < len(mine):
                    on = None
                else:
                    on = played(c, W["start"], day)[-gp:] or None
                if on is None and lo < day:
                    r["from"] = lo
                elif on and on != [day]:
                    r["on"] = on
        for c in {x for d, _, a, b in S if first <= d <= day for x in (a, b) if x}:
            if c in moved:
                quiet.pop(c, None)
            else:
                quiet.setdefault(c, played(c, first, day)[0])
        for pid in list(R.get("s") or {}) + list(R.get("g") or {}) + list(R.get("none") or []):
            seen[pid] = (day, bool(R.get("full")) and pid not in (R.get("part") or []))
        out.append(E)
        prev_day, prev_full = day, bool(R.get("full"))
    return out


def publish(W, snaps, season):
    """DP.wjcLog. The totals are each player's last line on file (a page that couldn't be read tonight keeps last night's)."""
    now = {"s": {}, "g": {}}
    for _, R in snaps:
        for k in now:
            now[k].update(R.get(k) or {})
    doc = {"season": season, "start": W["start"], "end": W["end"], "at": snaps[-1][1]["at"] if snaps else None,
           "day": snaps[-1][0] if snaps else None, "full": bool(snaps and snaps[-1][1].get("full")), "now": now, "days": changes(W, snaps)}
    return "window.DP=window.DP||{};\nDP.wjcLog=" + json.dumps(doc, separators=(",", ":"), ensure_ascii=False, sort_keys=True) + ";\n"


# ----------------------------------------------------------------------------- files
def write(path, text):
    """Whole or not at all: a run that dies here leaves the old file."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + ".tmp", "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(path + ".tmp", path)


def stored(folder, W):
    """[(day, reading)] of this tournament on file, in order. One that can't be read is left out (its day is then covered
    by the next one)."""
    out = []
    for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        m = re.match(r"(\d{4}-\d\d-\d\d)\.json$", f)
        if not m or not W["start"] <= m.group(1) <= W["end"]:
            continue
        try:
            with open(os.path.join(folder, f), encoding="utf-8") as fh:
                R = json.load(fh)
            if isinstance(R.get("s"), dict) and isinstance(R.get("g"), dict):
                out.append((m.group(1), R))
        except (OSError, ValueError, AttributeError) as e:
            print(f"  ! World Juniors reading {f} left out: {e}")
    return out


def eligible(W):
    """NHL ids of everyone on the site young enough: the league's players and this summer's draft class."""
    born, ids = f"{int(W.get('born', 2007))}-01-01", set()
    src = open(os.path.join(ROOT, "data", "league.js"), encoding="utf-8").read()
    ps = json.loads(re.search(r"DP\.players=(\[.*?\]);\n", src, re.S).group(1))
    try:
        src = open(os.path.join(ROOT, "data", "prospects.js"), encoding="utf-8").read()
        doc = json.loads(re.search(r"DP\.prospects=(\{.*?\});\n", src, re.S).group(1))
        ps += [r for k, v in doc.items() if re.match(r"draft\d", k) and isinstance(v, list) for r in v]
    except (OSError, ValueError, AttributeError) as e:
        print(f"  ! World Juniors: the draft class was not read ({e})")
    for p in ps:
        if p.get("nhl") and (p.get("dob") or "") >= born:
            ids.add(int(p["nhl"]))
    return sorted(ids)


def read_pages(ids, hours=6):
    """{nhl id: his page, or None}: the build's copy when it is fresh, else fetched. A copy the NHL couldn't refresh
    (API.get hands back the old one) counts as not read."""
    API.get_many([(f"{API.WEB}/player/{i}/landing", f"landing_{i}", hours / 24) for i in ids], workers=10)
    out = {}
    for i in ids:
        p = API._path(f"landing_{i}")
        try:
            fresh = API.OFFLINE or time.time() - os.path.getmtime(p) < (hours + 1) * 3600
            out[i] = json.load(open(p, encoding="utf-8")) if fresh else None
        except (OSError, ValueError):
            out[i] = None
    return out


def main():
    with open(WJC, encoding="utf-8") as f:
        W = WR.apply(json.load(f))   # (with the playoff pairings NHL.com has by now)
    now = SB.now_utc()
    if not window(W, now):
        print(f"World Juniors log: the tournament isn't on ({W['start']} to {W['end']}), nothing to do")
        return
    day, full = reading_day(W, now)
    if day:
        path, pages = os.path.join(RAW, day + ".json"), read_pages(eligible(W))
        R = take(W, now, pages, API.SEASON, dict(stored(RAW, W)).get(day))
        write(path, json.dumps(R, separators=(",", ":"), ensure_ascii=False, sort_keys=True) + "\n")
        unread = sum(p is None for p in pages.values())
        print(f"World Juniors log: {day}{'' if full else ' so far'}, {len(R['s'])} skaters and {len(R['g'])} goalies with games, "
              f"{len(pages) - unread} of {len(pages)} player pages read")
    else:
        print("World Juniors log: the tournament hasn't begun")
    snaps = stored(RAW, W)
    write(OUT, publish(W, snaps, API.SEASON))
    if snaps:
        E = changes(W, snaps)[-1]
        print(f"  {E.get('from', E['d'])}{'' if 'from' not in E else ' to ' + E['d']}: {len(E['s']) + len(E['g'])} players in games, {len(E['fix'])} stat corrections")


if __name__ == "__main__":
    main()
