"""Cor counted from NHL play-by-play: each skater's on-ice shot-attempt differential (his team's shots on goal, missed
and blocked shots and goals minus the other team's, while he is on the ice) at 5-on-5 and with a goalie pulled at
equal numbers of players (6 skaters against 5 and a goalie, ...). Shootouts and every other strength (power play,
4-on-4, 3-on-3) are left out.

Why this definition (docs/BUILD_NOTES.md "Cor from play-by-play"): against Fantrax's 2025-26 season Cor of every
full-season skater of three teams (CAR, EDM, NJD: 81 players) it misses by 7-8 attempts per player-season on average,
against 10-19 for 5-on-5 alone and 11-16 for the season model the build fits on the stats API (SAT + PP/SH ice time).
No definition matches exactly: Fantrax's stats provider keeps its own event and on-ice records. Rebuilding this
season's first ten weeks with it, the rebuilt matchup score agrees with Fantrax's official one in 68 of 70 matchups,
against 61 with the model.

On-ice players come from the NHL's shift charts when it has them, and otherwise (about 4 games in 10 this season, the
shift-chart report comes back empty) from the NHL's official HTML play-by-play report, which lists the skaters on the
ice at every event (www.nhl.com/scores/htmlreports; its robots.txt allows it). The two agree to within a few attempts
per player-season.

Finished game days are stored in raw/<season>/cor/<date>.json: {game id: {"src": "shifts" | "html", "pl": {NHL id:
Cor}}} with every dressed skater (0 included), so a date range can tell whether all of a player's games are counted.
A stored day is read again while it is REFETCH days old or less (scorers correct the play-by-play for a day or two).
"""
import datetime as dt
import gzip
import json
import os
import re
import time
import urllib.request
from collections import defaultdict

import nhl_api as API

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DONE = ("OFF", "FINAL")
REFETCH = 3
SHOTS = ("shot-on-goal", "missed-shot", "blocked-shot", "goal")
HTML_ABBR = {"L.A": "LAK", "N.J": "NJD", "S.J": "SJS", "T.B": "TBL"}   # older reports' short codes


def raw_dir():
    with open(os.path.join(ROOT, "config", "league.json"), encoding="utf-8") as f:
        return os.path.join(ROOT, *json.load(f).get("rawFolder", "raw/2026-27").split("/"), "cor")


def counted(aG, aS, hS, hG):
    """True for the strengths Fantrax's Cor is closest to: 5-on-5 with both goalies in, or equal numbers of players
    with a goalie pulled (6 skaters vs 5 + goalie, 5 vs 4 + goalie, ...). A penalty shot (one skater) is neither."""
    if aG == 1 and hG == 1:
        return aS == 5 and hS == 5
    return (aG == 0) != (hG == 0) and aG + aS == hG + hS and min(aS, hS) >= 3


def _sec(t):
    try:
        m, s = str(t).split(":")
        return int(m) * 60 + int(s)
    except Exception:
        return 0


def _text(url, key, max_age_days=None):
    """A text page (the HTML game reports), cached like nhl_api.get: tools/cache/<key>.html."""
    p = os.path.join(API.CACHE, re.sub(r"[^A-Za-z0-9_.-]+", "_", key) + ".html")
    if os.path.exists(p) and (max_age_days is None or time.time() - os.path.getmtime(p) < max_age_days * 86400):
        with open(p, encoding="utf-8") as f:
            return f.read()
    if API.OFFLINE:
        return None
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": API.UA, "Accept-Encoding": "gzip"})
            with urllib.request.urlopen(req, timeout=40) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    b = gzip.decompress(b)
            t = b.decode("utf-8", errors="replace")
            os.makedirs(API.CACHE, exist_ok=True)
            with open(p, "w", encoding="utf-8") as f:
                f.write(t)
            return t
        except Exception as e:
            if "404" in str(e):
                break
            time.sleep(1.5 * (i + 1))
    return None


_ROW = re.compile(r'<tr id="PL-\d+"[^>]*>(.*?)(?=<tr id="PL-|\Z)', re.S)
_ONICE = re.compile(r'title="([^"]+?) - [^"]*">(\d+)</font>')


def html_events(t):
    """[(period, team abbrev of the shooter, [(position, number)] away on ice, [...] home on ice)] for every shot
    attempt in the NHL's HTML play-by-play report."""
    out = []
    for r in _ROW.findall(t or ""):
        cells = re.split(r'<td class=" \+ bborder', r)
        if len(cells) < 8:
            continue
        txt = lambda c: re.sub(r"<[^>]+>", " ", c.split(">", 1)[-1]).strip()
        typ = txt(cells[4])
        if typ not in ("SHOT", "MISS", "BLOCK", "GOAL"):
            continue
        per, desc = txt(cells[1]), txt(cells[5])
        m = re.match(r"([A-Z.]{2,3})\b", desc)   # "BOS ONGOAL - #28 ...", "NSH #79 ... OPPONENT-BLOCKED BY BOS #17 ..."
        team = HTML_ABBR.get(m.group(1), m.group(1)) if m else None
        out.append((int(per) if per.isdigit() else 0, team, _ONICE.findall(cells[6]), _ONICE.findall(cells[7])))
    return out


def game_cor(gid, pbp, shifts=None, html=None, regular=True):
    """(source, {NHL id: Cor}) for one game from its JSON play-by-play plus the shift-chart rows (typeCode 517) or, if
    those are missing, the HTML report's text. Every dressed skater gets an entry. None when neither on-ice source
    is usable."""
    spots = pbp.get("rosterSpots") or []
    skaters = [r["playerId"] for r in spots if r.get("positionCode") != "G"]
    team_of = {r["playerId"]: r.get("teamId") for r in spots}
    aid, hid = (pbp.get("awayTeam") or {}).get("id"), (pbp.get("homeTeam") or {}).get("id")
    cor = {p: 0 for p in skaters}
    so = 5 if regular else 99   # a regular-season game's period 5 is the shootout
    rows = [r for r in (shifts or []) if r.get("typeCode") == 517 and r.get("startTime") and r.get("endTime")]
    if len(rows) > 40:
        on = defaultdict(list)
        for r in rows:
            on[r["playerId"]].append((r["period"], _sec(r["startTime"]), _sec(r["endTime"])))
        last = max((p, b) for lst in on.values() for p, a, b in lst)   # live: the shift charts trail the play-by-play
        for e in pbp.get("plays") or []:
            if e.get("typeDescKey") not in SHOTS:
                continue
            pd = e.get("periodDescriptor") or {}
            sc = str(e.get("situationCode") or "")
            if pd.get("periodType") == "SO" or len(sc) != 4 or not sc.isdigit() or not counted(*map(int, sc)):
                continue
            per, t, d = pd.get("number"), _sec(e.get("timeInPeriod")), e.get("details") or {}
            if (per, t) > last or per >= so:
                continue
            st = team_of.get(d.get("shootingPlayerId") or d.get("scoringPlayerId")) or d.get("eventOwnerTeamId")
            for p in skaters:
                if any(pp == per and a < t <= b for pp, a, b in on.get(p, ())):
                    cor[p] += 1 if team_of.get(p) == st else -1
        # a skater on the game's roster without a single shift didn't play (the NHL doesn't give him a game played):
        # no entry, so range_cor's games counted match the stats API's (Zachary L'Heureux, 2026-10-13)
        return "shifts", {p: v for p, v in cor.items() if p in on}
    evs = html_events(html) if html else []
    if not evs:
        return None
    ab = {(pbp.get("awayTeam") or {}).get("abbrev"): aid, (pbp.get("homeTeam") or {}).get("abbrev"): hid}
    num = {(r.get("teamId"), r.get("sweaterNumber")): r["playerId"] for r in spots}
    for per, team, away, home in evs:
        if not per or per >= so or team not in ab:
            continue
        aS = sum(1 for pos, _ in away if pos != "Goalie")
        hS = sum(1 for pos, _ in home if pos != "Goalie")
        if not counted(len(away) - aS, aS, hS, len(home) - hS):
            continue
        for side, tid in ((away, aid), (home, hid)):
            for pos, no in side:
                p = num.get((tid, int(no)))
                if pos != "Goalie" and p in cor:
                    cor[p] += 1 if ab[team] == tid else -1
    return "html", cor


def html_url(gid):
    s = str(gid)
    return f"https://www.nhl.com/scores/htmlreports/{s[:4]}{int(s[:4]) + 1}/PL{s[4:]}.HTM"


def fetch_game(gid, max_age_days=None):
    """game_cor() for a game, downloading what it needs (max_age_days=0: fresh, for games in progress)."""
    pbp = API.get(f"{API.WEB}/gamecenter/{gid}/play-by-play", f"cor_pbp_{gid}", max_age_days=max_age_days)
    if not pbp or not pbp.get("rosterSpots"):
        return None
    sd = API.get(f"{API.STATS}/shiftcharts?cayenneExp=gameId={gid}", f"cor_shifts_{gid}", max_age_days=max_age_days)
    rows = (sd or {}).get("data") or []
    html = None
    if sum(1 for r in rows if r.get("typeCode") == 517) <= 40:
        html = _text(html_url(gid), f"cor_html_{gid}", max_age_days=max_age_days)
    return game_cor(gid, pbp, rows, html, regular=pbp.get("gameType") != 3)


_MEMO = {}   # day -> (time, result): the live job asks every few minutes; a recent day is re-counted at most every 10


def day_cor(day, today=None, store=True):
    """{game id: {"src", "pl": {NHL id: Cor}}} for one game day's finished games, from raw/<season>/cor/<day>.json or
    the NHL. None if a game of the day isn't final yet or couldn't be counted (the caller then uses its model)."""
    day = str(day)
    m = _MEMO.get(day)
    if m and time.time() - m[0] < 600 and m[1] is not None:
        return m[1]
    r = _day_cor(day, today or dt.date.today(), store)
    _MEMO[day] = (time.time(), r)
    return r


def _day_cor(day, today, store):
    path = os.path.join(raw_dir(), day + ".json")
    old = None
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            old = json.load(f)
        if API.OFFLINE or (today - dt.date.fromisoformat(day)).days > REFETCH:
            return old
    if API.OFFLINE:
        return None
    sc = API.get(f"{API.WEB}/score/{day}", f"cor_score_{day}", max_age_days=0.02)
    games = [g for g in (sc or {}).get("games", []) if g.get("gameType") in (2, 3) and g.get("gameScheduleState") in (None, "OK")]
    if not sc or any(g.get("gameState") not in DONE for g in games):
        return old
    out = {}
    age = 0.25 if (today - dt.date.fromisoformat(day)).days <= REFETCH else None
    for g in games:
        r = fetch_game(g["id"], max_age_days=age)
        if not r:
            return old
        out[str(g["id"])] = {"src": r[0], "pl": {str(k): v for k, v in sorted(r[1].items())}}
    if store and out != old:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(out, f, separators=(",", ":"), sort_keys=True)
    return out


def range_cor(start, end, today=None):
    """({NHL id: Cor}, {NHL id: games counted}) over the game days start..end (inclusive). A day that can't be counted
    simply adds nothing: apply() then sees the missing games and keeps the model for those players."""
    tot, n = defaultdict(int), defaultdict(int)
    d, end = dt.date.fromisoformat(str(start)), dt.date.fromisoformat(str(end))
    while d <= end:
        for g in (day_cor(d, today) or {}).values():
            for p, v in g["pl"].items():
                tot[int(p)] += v
                n[int(p)] += 1
                if v == 0:
                    ZEROS[int(p)] = ZEROS.get(int(p), 0) + 1
        d += dt.timedelta(days=1)
    return tot, n


ZEROS = {}   # NHL id -> games counted at Cor 0 by the last range_cor() (apply() reads it)


def apply(sk, start, end, today=None):
    """Puts the counted Cor ("corx") on every skater row of a stats-API range whose games over start..end are all
    counted (games played = games counted); the others keep the model. Returns (players counted, players in sk)."""
    if not sk:
        return 0, 0
    ZEROS.clear()
    tot, n = range_cor(start, end, today)
    # the night's last game can be missing from the NHL's reports for hours after it ends, while its play-by-play is
    # already counted: such a game has (nearly) all its players one game ahead of their rows. Leave it out until the
    # reports have it, so a row's Cor covers the same games as the rest of it
    for g in (day_cor(end, today) or {}).values():
        has = [int(p) for p in g["pl"] if (sk.get(int(p)) or {}).get("gp")]
        if len(has) >= 10 and sum(n[p] > sk[p]["gp"] for p in has) >= 0.9 * len(has):
            for p, v in g["pl"].items():
                tot[int(p)] -= v
                n[int(p)] -= 1
                if v == 0:
                    ZEROS[int(p)] -= 1
    k = 0
    for pid, h in sk.items():
        c, gp = n.get(int(pid)), h.get("gp")
        # more games counted than played: days stored before no-shift skaters were left out still list one dressed
        # without a shift, at Cor 0, so the total is right when the extra games are all zeros
        if gp and c and (c == gp or (c > gp and ZEROS.get(int(pid), 0) >= c - gp)):
            h["corx"] = tot[int(pid)]
            k += 1
    return k, len(sk)


def days_counted(start, end, today=None):
    """True when every game day start..end (inclusive) is counted (a day without NHL games counts as counted)."""
    d, end = dt.date.fromisoformat(str(start)), dt.date.fromisoformat(str(end))
    while d <= end:
        if day_cor(d, today) is None:
            return False
        d += dt.timedelta(days=1)
    return True


def main(argv):
    """python tools/pbp_cor.py --backfill 2026-09-29 2026-12-12   store every finished game day in the range
    python tools/pbp_cor.py --summary                             what the stored days hold"""
    import sys
    from concurrent.futures import ThreadPoolExecutor
    if "--backfill" in argv:
        i = argv.index("--backfill")
        d, end = dt.date.fromisoformat(argv[i + 1]), dt.date.fromisoformat(argv[i + 2])
        days = []
        while d <= end:
            days.append(d)
            d += dt.timedelta(days=1)
        with ThreadPoolExecutor(4) as ex:
            res = list(ex.map(lambda x: (x, day_cor(x)), days))
        bad = [str(x) for x, r in res if r is None]
        print(f"{len(days)} days: {sum(1 for _, r in res if r)} with games stored, {len(bad)} not counted" + (f" ({', '.join(bad)})" if bad else ""))
        return 1 if bad else 0
    src, n, days = defaultdict(int), 0, 0
    folder = raw_dir()
    for fn in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        with open(os.path.join(folder, fn), encoding="utf-8") as f:
            d = json.load(f)
        days += 1
        for g in d.values():
            src[g["src"]] += 1
            n += len(g["pl"])
    print(f"{days} days stored: {sum(src.values())} games ({dict(src)}), {n} skater-games")
    return 0


if __name__ == "__main__":
    import sys
    sys.exit(main(sys.argv[1:]))
