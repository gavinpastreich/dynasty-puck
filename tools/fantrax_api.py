"""Fantrax sync for Dynasty Puck (league cbufqc8umo5xrjzu) via Fantrax's public read-only API.

Endpoints (no login; since Dec 16, 2026 every request needs an API key, the apiKey parameter, and a User-Agent naming
the program: https://www.fantrax.com/developer, checked 2026-12-18):
  /fxea/general/getLeagueInfo?leagueId=    teams + divisions, H2H matchups by period, lock times, roster rules
  /fxea/general/getTeamRosters?leagueId=   every rostered player: Fantrax id, slot, contract type, salary;
                                           plus each team's own salary cap (it moves when cap space is traded)
  /fxea/general/getDraftPicks?leagueId=    future league draft picks: current + original owner
  /fxea/general/getStandings?leagueId=     category W-L-T, rank, games back
  /fxea/general/getPlayerIds?sport=NHL     Fantrax id -> name, NHL team, position (for players added after the CSV exports)
  /fxea/general/getMatchupScores?leagueId=&period=   each matchup's category results (weeks the standings can't score)
  /fxea/general/getLeagueSeasons?leagueId=  the league's seasons and their ids (a renewed league gets a new id)

sync() writes a committed snapshot to raw/2026-27/fantrax/snapshot.json (so offline builds reproduce the
same data) and appends roster changes versus the previous snapshot to raw/2026-27/fantrax/moves.json. It also keeps
the standings as they stood after each finished week in raw/2026-27/fantrax/standings_weeks.json: one week's change in
a team's W-L-T is Fantrax's official score for its matchup that week (archive_week, week_scores). Weeks that can't be
scored that way (several weeks between two snapshots) come from getMatchupScores into matchup_weeks.json (fill_weeks).

A league that lives on the app's league server instead (tools/app-server): set DP_LEAGUE_SERVER to the server's
address and DP_LEAGUE_KEY to its feed key (the commissioner makes it on the app's League server page), and sync() reads
the same snapshot from the server's feed (tools/app-server/feed.js: rosters with each contract's years, lineup slots,
picks, team caps, standings, and each week's locked lineups) instead of Fantrax. Everything after that is unchanged.
"""
import datetime as dt
import email.utils
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

import nhl_api as API

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(os.path.dirname(HERE), "config", "league.json"), encoding="utf-8") as _f:
    _CFG = json.load(_f)
LEAGUE_ID = _CFG.get("fantraxLeagueId", "cbufqc8umo5xrjzu")
BASE = "https://www.fantrax.com/fxea/general/"
LEAGUE_URL = f"https://www.fantrax.com/fantasy/league/{LEAGUE_ID}/home"
DIR = os.path.join(os.path.dirname(HERE), *_CFG.get("rawFolder", "raw/2026-27").split("/"), "fantrax")
SNAP = os.path.join(DIR, "snapshot.json")
MOVES = os.path.join(DIR, "moves.json")
WEEKS = os.path.join(DIR, "standings_weeks.json")
MATCHUPS = os.path.join(DIR, "matchup_weeks.json")          # weeks scored from getMatchupScores (fill_weeks)
MATCHUPS_UNREAD = os.path.join(DIR, "matchup_unread.json")  # the last such answer that couldn't be read, to fix the reader
SLOTS = os.path.join(DIR, "minors_slots.json")  # where each MNR player was, from when (note_slots)
NCAT = 15  # category results per team per week (11 skater + 4 goalie categories)
SLOT = {"ACTIVE": "A", "RESERVE": "R", "MINORS": "M", "INJURED_RESERVE": "IR"}
# the app's league server, when the league lives there (see above); empty = Fantrax
LEAGUE_SERVER = os.environ.get("DP_LEAGUE_SERVER", "").strip().rstrip("/")
LEAGUE_KEY = os.environ.get("DP_LEAGUE_KEY", "").strip()


ADP_FILE = os.path.join(DIR, "adp.json")
MIN_ROSTERED = 100  # a whole league rosters 600+ players: a feed with fewer is an error or an outage, never the league
# Since Dec 16, 2026 Fantrax answers every fxea request without a key with HTTP 200 and
# {"error": {"message": "This API requires an API key. Request one at https://www.fantrax.com/developer"}}.
# The key (GitHub secret FANTRAX_API_KEY, passed to the nightly and live jobs) goes with every request, as a query
# parameter and a header; Fantrax's developer page says which one it reads (FANTRAX_KEY_PARAM / FANTRAX_KEY_HEADER
# change the names without a code change).
API_KEY = os.environ.get("FANTRAX_API_KEY", "").strip()
KEY_PARAM = (os.environ.get("FANTRAX_KEY_PARAM") or "").strip() or "apiKey"   # an unset repository variable arrives as ""
KEY_HEADER = (os.environ.get("FANTRAX_KEY_HEADER") or "").strip() or "X-API-Key"
if API_KEY and os.environ.get("GITHUB_ACTIONS") == "true":
    # GitHub hides the secret in the job logs only as written; the address carries it URL-encoded, so hide that form too
    for _form in {urllib.parse.quote_plus(API_KEY), urllib.parse.quote(API_KEY, safe="")} - {API_KEY}:
        print(f"::add-mask::{_form}")


class FantraxRefused(RuntimeError):
    """Fantrax answered, but with an error instead of the data (no key, a bad key, a private league)."""


def url(ep):
    """The full address of a Fantrax API request, with the key when there is one."""
    u = BASE + ep
    if API_KEY and KEY_PARAM:
        u += ("&" if "?" in u else "?") + urllib.parse.urlencode({KEY_PARAM: API_KEY})
    return u


def scrub(text):
    """A message with the API key blanked, as written or URL-encoded: an error may quote the request it answers."""
    text = str(text)
    for form in {API_KEY, urllib.parse.quote_plus(API_KEY), urllib.parse.quote(API_KEY, safe="")} - {""}:
        text = text.replace(form, "***")
    return text


def refused(data):
    """The error message if this Fantrax answer is a refusal ({"error": {...}}), else ''."""
    if isinstance(data, dict) and isinstance(data.get("error"), dict):
        return data["error"].get("message") or "Fantrax refused the request"
    return ""


PAUSE_MIN, PAUSE_MAX = 5 * 60, 60 * 60   # seconds without a request after an HTTP 429 (Retry-After, kept within these)
_pause = {"until": 0.0}


def pause_for(retry_after):
    """How long to leave Fantrax alone after an HTTP 429: its Retry-After (seconds or a date), 5 minutes to an hour."""
    s = str(retry_after or "").strip()
    try:
        wait = float(s) if s.replace(".", "", 1).isdigit() else email.utils.parsedate_to_datetime(s).timestamp() - time.time()
    except (TypeError, ValueError, OverflowError):
        wait = 0
    return max(PAUSE_MIN, min(wait, PAUSE_MAX))


def _fetch(ep):
    if _pause.get("off"):   # build_data.py --no-fantrax: the scoreboard's code asks through here too
        raise FantraxRefused("not asked (--no-fantrax)")
    left = _pause["until"] - time.time()
    if left > 0:   # Fantrax said to wait: no request, and the caller goes on without Fantrax (nothing sleeps here)
        raise FantraxRefused(f"waiting {left / 60:.0f} more min after HTTP 429 (too many requests)")
    h = {"User-Agent": API.UA, "Accept": "application/json"}
    if API_KEY and KEY_HEADER:
        h[KEY_HEADER] = API_KEY
    try:
        req = urllib.request.Request(url(ep), headers=h)
        with urllib.request.urlopen(req, timeout=40) as r:
            data = json.loads(r.read().decode("utf-8"))
    except Exception as e:
        if isinstance(e, urllib.error.HTTPError) and e.code == 429:
            _pause["until"] = time.time() + pause_for((e.headers or {}).get("Retry-After"))
        if scrub(e) != str(e):   # the message quotes the key (a key with a line break in it, say): never let it reach a log
            raise FantraxRefused(scrub(e)) from None
        raise
    why = refused(data)
    if why:
        raise FantraxRefused(scrub(why))
    return data


def _ask(ep, tries=3):
    """_fetch(), tried again when Fantrax didn't answer or answered with a server error or a web page: one time-out used
    to cost the night's rosters. A refusal, "too many requests" or any other 4xx is an answer and is not asked again."""
    for i in range(tries):
        try:
            return _fetch(ep)
        except Exception as e:
            code = getattr(e, "code", None)
            if isinstance(e, FantraxRefused) or (code and code < 500) or i == tries - 1:
                raise
            print(f"  ~ Fantrax {ep.split('?')[0]}: {type(e).__name__}; once more")
            time.sleep(5 * (i + 1))


def cached(ep, key, max_age_days=1, tries=3):
    """A Fantrax answer kept in tools/cache/<key>.json for max_age_days. It asks through _fetch, so the pause after an
    HTTP 429 holds here too (no request, no retry); a network error is tried again. When Fantrax can't be read, the
    last good answer on file, however old, or None. A refusal is never kept or returned."""
    path = API._path(key)
    try:
        old = _load(path, None)
    except ValueError:
        old = None
    if refused(old):
        old = None
    fresh = old is not None and time.time() - os.path.getmtime(path) < max_age_days * 86400
    if API.OFFLINE or (fresh and not any(key.startswith(r) for r in API.REFRESH)):
        return old
    for i in range(tries):
        try:
            data = _fetch(ep)
        except Exception as e:
            if isinstance(e, FantraxRefused) or _pause["until"] > time.time() or i == tries - 1:
                print(f"  ! Fantrax {ep.split('?')[0]} failed: {e}")
                break
            time.sleep(1.5 * (i + 1))
            continue
        os.makedirs(API.CACHE, exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, separators=(",", ":"))
        return data
    return old


ADP_MAX = 280  # Fantrax ADP from here up bunches at the end of drafts (rarely or never picked): not a draft position


def adp_map(rows, max_adp=ADP_MAX):
    """getAdp?sport=NHL rows -> {fantrax id: ADP} for players drafted on average before pick max_adp."""
    out = {}
    if not isinstance(rows, list):  # an error object instead of the list: no ADP tonight
        return out
    for r in rows:
        if not isinstance(r, dict):
            continue
        fid, a = r.get("id"), r.get("ADP")
        if fid and isinstance(a, (int, float)) and not isinstance(a, bool) and 0 < a < max_adp:
            out[fid] = round(float(a), 2)
    return out


def _load(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    return default


def _ts(s):
    s = s.replace(".0-", "-").replace(".0+", "+")
    return dt.datetime.strptime(s, "%Y-%m-%dT%H:%M:%S%z")


def missing_teams(rosters, teams):
    """The league's teams a getTeamRosters answer leaves out (or sends without a single player), by code: any missing
    team means a half answer, never a team without a roster, and using it would drop all of that team's players."""
    got = {tid for tid, t in (rosters or {}).items() if (t or {}).get("rosterItems")}
    return sorted(str((t or {}).get("code") or tid) for tid, t in (teams or {}).items() if tid not in got)


def other_period(answer, asked):
    """The period a getTeamRosters answer names when it isn't the one asked for, else None (none asked, none named).
    Fantrax names the period asked for: the next lock's in all 258 snapshots on file from September 26 to
    December 22, 2026 that hold one, before and after a lock, and the locked week's in the live job's read of December 23."""
    got = (answer or {}).get("period")
    return got if asked and got is not None and str(got) != str(asked) else None


def next_lock_period(periods, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    for p in periods:
        if _ts(p["startDate"]) > now:
            return p["number"]
    return periods[-1]["number"] if periods else None


def current_period(periods, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    cur = None
    for p in periods:
        if _ts(p["startDate"]) <= now:
            cur = p["number"]
    return cur


def fetch_snapshot():
    """Pull the live league state from Fantrax and reduce it to what the build needs."""
    info = _ask(f"getLeagueInfo?leagueId={LEAGUE_ID}")
    now = dt.datetime.now(dt.timezone.utc)   # one time for both periods: a lock passing between the two reads would skip a week
    period = next_lock_period(info.get("rosterPeriods", []), now)
    # the roster for the next lineup lock = the lineups teams have set and can still change
    rosters = _ask(f"getTeamRosters?leagueId={LEAGUE_ID}" + (f"&period={period}" if period else ""))
    # the period being played right now (weekly lock): whoever is Active there is scoring this week
    cur = current_period(info.get("rosterPeriods", []), now)
    cur_rosters = _ask(f"getTeamRosters?leagueId={LEAGUE_ID}&period={cur}") if cur and cur != period else None
    # the season's last week has no lock after it: the rosters just read are the lineups being played (until it ends)
    if cur and cur == period and any(q["number"] == cur and q.get("endDate") and now <= _ts(q["endDate"]) for q in info["rosterPeriods"]):
        cur_rosters = rosters
    picks = _ask(f"getDraftPicks?leagueId={LEAGUE_ID}")
    standings = _ask(f"getStandings?leagueId={LEAGUE_ID}")
    for what, r in (("next", rosters), ("current", cur_rosters)):   # a team left out would be logged as ~45 drops
        gone = missing_teams(r.get("rosters"), info.get("teamInfo")) if r is not None else []
        if gone:
            raise FantraxRefused(f"the {what} week's rosters came without {len(gone)} of {len(info.get('teamInfo') or {})} teams")
    # another week's rosters would undo or repeat every add, drop and trade made in between
    if other_period(rosters, period):
        raise FantraxRefused(f"asked for period {period}'s rosters, Fantrax sent period {rosters.get('period')}'s")
    ids = cached("getPlayerIds?sport=NHL", "fantrax_player_ids")
    short = {}  # Fantrax team id -> shortName (= the GM code used everywhere in the app)
    for per in info.get("matchups", []):
        for m in per.get("matchupList", []):
            for side in ("away", "home"):
                t = m.get(side) or {}
                if t.get("id") and t.get("shortName"):
                    short[t["id"]] = t["shortName"]
    teams = {tid: {"code": short.get(tid), "name": t.get("name"), "div": t.get("division")}
             for tid, t in (info.get("teamInfo") or {}).items()}
    code = lambda tid: (teams.get(tid) or {}).get("code") or tid
    ros, names, caps = {}, {}, {}
    for tid, t in (rosters.get("rosters") or {}).items():
        if t.get("salaryCap"):  # the team's own cap this season: the league cap plus or minus cap space it traded
            caps[code(tid)] = int(round(float(t["salaryCap"])))
        for it in t.get("rosterItems", []):
            ros[it["id"]] = {"gm": code(tid), "ct": (it.get("contract") or {}).get("name") or "",
                             "sal": int(round(float(it.get("salary") or 0))), "slot": SLOT.get(it.get("status"), it.get("status")),
                             "pos": it.get("position")}
            meta = (ids or {}).get(it["id"])
            if meta:
                names[it["id"]] = {"n": meta.get("name"), "t": meta.get("team"), "pos": meta.get("position")}
    pinfo = info.get("playerInfo") or {}
    elig = {pid: v["eligiblePos"] for pid, v in pinfo.items() if "," in (v.get("eligiblePos") or "")}  # multi-position only
    waivers = sorted(pid for pid, v in pinfo.items() if v.get("status") == "WW")
    st = []
    for r in standings if isinstance(standings, list) else []:
        w, l, t = ([int(x) for x in str(r.get("points", "0-0-0")).split("-")] + [0, 0, 0])[:3]
        st.append({"t": code(r.get("teamId")), "rank": r.get("rank"), "W": w, "L": l, "T": t,
                   "gb": r.get("gamesBack"), "pct": r.get("winPercentage")})
    periods = [{"n": p["number"], "start": p["startDate"], "end": p["endDate"]} for p in info.get("rosterPeriods", [])]
    fut = [{"year": p["year"], "round": p["round"], "orig": code(p["originalOwnerTeamId"]), "owner": code(p["currentOwnerTeamId"])}
           for p in picks.get("futureDraftPicks", [])]
    current = None
    if cur_rosters and other_period(cur_rosters, cur):
        # only the locked lineups of the week being played are missing: the rosters, picks and standings are good, so the
        # sync goes on with the last lineups on file (they carry their own period; the live scoreboard asks again itself)
        print(f"  ! asked Fantrax for period {cur}'s lineups, it sent period {cur_rosters.get('period')}'s: keeping the last ones on file")
        current = (_load(SNAP, None) or {}).get("current")
    elif cur_rosters:
        current = {"period": cur, "active": {}}
        for tid, t in (cur_rosters.get("rosters") or {}).items():
            current["active"][code(tid)] = sorted(it["id"] for it in t.get("rosterItems", []) if it.get("status") == "ACTIVE")
    return {
        "fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "period": rosters.get("period"), "current": current,
        # read with the API key: the live job (same key) publishes fx.json from now on, so the site looks for it
        "keyed": bool(API_KEY),
        "league": {"id": LEAGUE_ID, "name": info.get("leagueName"), "url": LEAGUE_URL, "season": info.get("seasonYear"),
                   "start": info.get("startDate"), "end": info.get("endDate"), "playoffs": info.get("playoffs"),
                   "roster": info.get("rosterInfo")},
        "teams": teams, "periods": periods, "rosters": ros, "names": names, "elig": elig, "waivers": waivers, "caps": caps,
        "picks": sorted(fut, key=lambda p: (p["year"], p["round"], p["orig"])), "standings": st,
    }


def check_feed(snap, min_rostered=100):
    """Refuse a feed that isn't the league server's or doesn't hold a whole league (a wiped or half-set-up server
    would otherwise drop every player in the nightly build). Returns the snapshot."""
    if not isinstance(snap, dict) or snap.get("source") != "league-server":
        raise ValueError("not a league server feed")
    for k in ("fetched", "league", "teams", "periods", "rosters", "names", "caps", "picks", "standings"):
        if k not in snap:
            raise ValueError(f"the feed has no {k}")
    teams = set(snap["teams"])
    bad = [fid for fid, r in snap["rosters"].items()
           if r.get("gm") not in teams or not isinstance(r.get("sal"), int) or r.get("slot") not in ("A", "R", "M", "IR")
           or not isinstance(r.get("cy"), list) or len(r["cy"]) != 7]
    if bad:
        raise ValueError(f"{len(bad)} rostered players in the feed have a team, salary, slot or contract years that don't fit "
                         f"(e.g. {bad[0]})")
    if len(snap["rosters"]) < min_rostered:
        raise ValueError(f"the feed has only {len(snap['rosters'])} rostered players")
    return snap


def fetch_league_server(url=None, key=None):
    """The league's state from the app's league server (GET /api/feed), in fetch_snapshot()'s shape."""
    url, key = (url or LEAGUE_SERVER).rstrip("/"), key or LEAGUE_KEY
    local = url.startswith(("http://localhost:", "http://127.0.0.1:"))
    if not (url.startswith("https://") or local):
        raise ValueError("DP_LEAGUE_SERVER must be an https:// address (the feed key goes with every request)")
    if not key:
        raise ValueError("DP_LEAGUE_KEY (the league server's feed key) is not set")
    req = urllib.request.Request(url + "/api/feed", headers={"User-Agent": API.UA, "Accept": "application/json",
                                                             "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return check_feed(json.loads(r.read().decode("utf-8")))


_FEED = {"at": 0.0, "feed": None}


def server_lineups(period, snap=None):
    """{team: [(fantrax id, slot position F/D/G)]} that locked for a period on the league server: from the build's
    snapshot, or a fresh read of the feed for a lock since then (the live scoreboard between builds; read again at most
    every 10 minutes while the week's lineups aren't there)."""
    lu = ((snap or {}).get("lineups") or {}).get(str(period))
    if lu is None and LEAGUE_SERVER and not API.OFFLINE:
        lu = ((_FEED["feed"] or {}).get("lineups") or {}).get(str(period))
        if lu is None and time.time() - _FEED["at"] > 600:
            _FEED["at"] = time.time()
            try:
                _FEED["feed"] = fetch_league_server()
            except Exception as e:
                print(f"  ! league server feed failed: {e}")
            lu = ((_FEED["feed"] or {}).get("lineups") or {}).get(str(period))
    return {c: [(fid, pos) for fid, pos in rows] for c, rows in lu.items()} if lu else None


def gap_days(a, b):
    """Days between two snapshot times (ISO, with or without a zone); 0 when either can't be read."""
    try:
        x, y = (dt.datetime.fromisoformat(str(v).replace("Z", "+00:00")) for v in (a, b))
        if (x.tzinfo is None) != (y.tzinfo is None):
            x, y = x.replace(tzinfo=None), y.replace(tzinfo=None)
        return (y - x).total_seconds() / 86400
    except (TypeError, ValueError):
        return 0


def diff_moves(old, new, when):
    """Roster events between two snapshots: add / drop / trade-or-claim move / contract or salary change."""
    ev = []
    a, b = (old or {}).get("rosters", {}), new.get("rosters", {})
    for pid in sorted(set(a) | set(b)):
        x, y = a.get(pid), b.get(pid)
        if x and not y:
            ev.append({"d": when, "id": pid, "type": "drop", "from": x["gm"], "ct": x["ct"], "sal": x["sal"]})
        elif y and not x:
            ev.append({"d": when, "id": pid, "type": "add", "to": y["gm"], "ct": y["ct"], "sal": y["sal"]})
        elif x["gm"] != y["gm"]:
            ev.append({"d": when, "id": pid, "type": "move", "from": x["gm"], "to": y["gm"], "ct": y["ct"], "sal": y["sal"]})
        elif x["ct"] != y["ct"] or x["sal"] != y["sal"]:
            ev.append({"d": when, "id": pid, "type": "contract", "to": y["gm"], "ct": y["ct"], "sal": y["sal"],
                       "was": [x["ct"], x["sal"]]})
    # draft picks changing hands (only happens in trades)
    op = {(p["year"], p["round"], p["orig"]): p["owner"] for p in (old or {}).get("picks", [])}
    for p in new.get("picks", []):
        k = (p["year"], p["round"], p["orig"])
        if k in op and op[k] != p["owner"]:
            ev.append({"d": when, "id": f"pick-{k[0]}-{k[1]}-{k[2]}", "type": "pick", "year": k[0], "round": k[1],
                       "orig": k[2], "from": op[k], "to": p["owner"]})
    if (old or {}).get("caps") and new.get("caps"):  # no caps in the older snapshot = nothing to compare against
        ev += cap_moves(old["caps"], new["caps"], when)
    return ev


def note_slots(snap, slots):
    """The Fantrax slot of every MNR player over time: {id: [[from when, team, slot], ...]}, a new entry only when the team
    or the slot changes. The graduation rule needs it: a graduated player who has been on the active roster can't go back
    down (build_data.py graduates()). True when something was added."""
    new = False
    for pid, p in snap["rosters"].items():
        if p["ct"] != "MNR":
            continue
        log = slots.setdefault(pid, [])
        if not log or log[-1][1:] != [p["gm"], p["slot"]]:
            log.append([snap["fetched"], p["gm"], p["slot"]])
            new = True
    return new


def cap_base(caps):
    """The league's cap = the figure most teams have (a team that traded cap space sits above or below it).
    Ties go to the figure nearest the average, since cap sent and cap received cancel out."""
    vals = list(caps.values())
    if not vals:
        return 0
    mean = sum(vals) / len(vals)
    return max(set(vals), key=lambda v: (vals.count(v), -abs(v - mean)))


def cap_moves(old, new, when):
    """Cap space changing hands between two snapshots. Fantrax moves the teams' own caps when cap is part of a trade:
    the sender's goes down and the receiver's up by the same amount. Equal amounts are paired first; anything left
    is split largest to largest; a change with no partner is logged one-sided (a commissioner adjustment)."""
    bo, bn = cap_base(old), cap_base(new)
    delta = {t: (new[t] - bn) - (old.get(t, bo) - bo) for t in new}
    give = sorted(([t, -d] for t, d in delta.items() if d < 0), key=lambda x: (-x[1], x[0]))
    take = sorted(([t, d] for t, d in delta.items() if d > 0), key=lambda x: (-x[1], x[0]))
    pairs = []
    for g in give:  # exact matches first
        for r in take:
            if r[1] and r[1] == g[1]:
                pairs.append((g[0], r[0], g[1]))
                g[1] = r[1] = 0
                break
    for g in give:
        for r in take:
            if not g[1]:
                break
            x = min(g[1], r[1])
            if x:
                pairs.append((g[0], r[0], x))
                g[1] -= x
                r[1] -= x
    ev = [{"d": when, "id": f"cap-{when}-{a}-{b}", "type": "cap", "from": a, "to": b, "amt": x} for a, b, x in pairs]
    ev += [{"d": when, "id": f"cap-{when}-{t}-", "type": "cap", "from": t, "to": None, "amt": x} for t, x in give if x]
    ev += [{"d": when, "id": f"cap-{when}--{t}", "type": "cap", "from": None, "to": t, "amt": x} for t, x in take if x]
    return ev


def standings_week(standings, ncat=NCAT):
    """How many weeks the standings cover (every team's W+L+T is ncat a week), or None if the teams disagree."""
    ns = {r["W"] + r["L"] + r["T"] for r in standings or []}
    if len(ns) != 1:
        return None
    n = ns.pop()
    return n // ncat if n and n % ncat == 0 else None


def archive_week(snap, weeks, ncat=NCAT):
    """File the snapshot's standings under the week count they cover; the latest snapshot for a count wins, so a stat
    correction posted before the next week is final lands on the right week. Returns the week number or None."""
    n = standings_week((snap or {}).get("standings"), ncat)
    if not n:
        return None
    weeks[str(n)] = {"at": snap["fetched"], "st": {r["t"]: [r["W"], r["L"], r["T"]] for r in snap["standings"]}}
    return n


def week_scores(weeks, ncat=NCAT):
    """{week: {team: [W, L, T]}}: each team's category score in that week's matchup, the change in its standings from
    the week before. Only weeks whose previous week is on file (week 1 starts from 0-0-0) and where every team's
    change adds up to one week."""
    out = {}
    for k in sorted(weeks, key=int):
        n = int(k)
        prev = {} if n == 1 else (weeks.get(str(n - 1)) or {}).get("st")
        if prev is None:
            continue
        cur = weeks[k]["st"]
        d = {t: [v[i] - (prev.get(t) or [0, 0, 0])[i] for i in range(3)] for t, v in cur.items()}
        if all(sum(x) == ncat and min(x) >= 0 for x in d.values()):
            out[n] = d
    return out


def matchup_record(data, code, nteams, ncat=NCAT):
    """getMatchupScores (one scoring period) -> {team code: [W, L, T]}, Fantrax's category record of each team in its
    matchup (categoryWins / categoryLosses / categoryTies), or None unless every team is there once with a whole week
    (ncat results). Fantrax's page names those fields but doesn't show where they sit, so any object that holds them
    with a team id (its own "id"/"teamId", or a "team" object's) counts."""
    out, bad = {}, []

    def walk(x):
        if isinstance(x, list):
            for v in x:
                walk(v)
        elif isinstance(x, dict):
            if "categoryWins" in x:
                team = x["team"] if isinstance(x.get("team"), dict) else {}
                tid = x.get("id") or x.get("teamId") or team.get("id")
                try:
                    rec = [int(x["categoryWins"]), int(x["categoryLosses"]), int(x["categoryTies"])]
                except (KeyError, TypeError, ValueError):
                    bad.append(x)
                    return
                if not tid or (code(tid) in out and out[code(tid)] != rec):
                    bad.append(x)
                    return
                out[code(tid)] = rec
                return
            for v in x.values():
                walk(v)

    walk(data)
    if bad or len(out) != nteams or any(sum(v) != ncat or min(v) < 0 for v in out.values()):
        return None
    return out


def missing_weeks(snap, weeks, have, ncat=NCAT):
    """Finished weeks (the snapshot's standings cover them) with no official score on file: neither the change in the
    standings (week_scores, which needs the week before on file too) nor a matchup-scores answer (`have`)."""
    done = standings_week((snap or {}).get("standings"), ncat) or 0
    sc = week_scores(weeks, ncat)
    return [n for n in range(1, done + 1) if n not in sc and str(n) not in have]


def fill_weeks(snap, weeks, log=print, fetch=None, now=None):
    """Fantrax's matchup scores for the finished weeks the standings can't score. The standings are filed once a night,
    so after nights with no snapshot (an outage; no API key from Dec 16, 2026) several weeks land in one change and
    can't be told apart: getMatchupScores?period=N gives each week's result on its own. One request per missing week,
    once; an answer that can't be read is kept in MATCHUPS_UNREAD and not asked again for 20 hours."""
    have = _load(MATCHUPS, {})
    todo = missing_weeks(snap, weeks, have)
    if not todo:
        return have
    now = now or dt.datetime.now(dt.timezone.utc)
    unread = _load(MATCHUPS_UNREAD, {})
    if unread.get("at") and (now - _ts(unread["at"])).total_seconds() < 20 * 3600:
        return have
    code = lambda tid: ((snap.get("teams") or {}).get(tid) or {}).get("code") or tid
    got = []
    for n in todo[:30]:
        try:
            data = (fetch or _fetch)(f"getMatchupScores?leagueId={LEAGUE_ID}&period={n}")
        except Exception as e:  # refused, down: the standings route still works for later weeks
            log(f"  ! Fantrax matchup scores for week {n}: {e}")
            break
        if other_period(data if isinstance(data, dict) else None, n):   # another week's scores would be filed as this one's
            log(f"  ! asked Fantrax for week {n}'s matchup scores, it sent week {data['period']}'s: not used")
            break
        rec = matchup_record(data, code, len(snap.get("teams") or {}))
        if rec is None:
            log(f"  ! Fantrax matchup scores for week {n} couldn't be read; the answer is in {os.path.relpath(MATCHUPS_UNREAD)}")
            with open(MATCHUPS_UNREAD, "w", encoding="utf-8") as f:
                json.dump({"at": now.isoformat(timespec="seconds"), "week": n, "answer": data}, f, indent=0)
            break
        have[str(n)] = {"at": snap["fetched"], "sc": rec}
        got.append(n)
    if got:
        with open(MATCHUPS, "w", encoding="utf-8") as f:
            json.dump(have, f, indent=0, sort_keys=True)
        log(f"Fantrax: matchup scores for week{'s' if len(got) > 1 else ''} {', '.join(map(str, got))} (no standings on file to score them)")
    return have


def newer_season(fetch=None):
    """{year, leagueId} when Fantrax lists a newer season of this league than the one in config/league.json (a league
    renewed for a new season gets a new id: getLeagueSeasons), else None. Never raises."""
    try:
        data = (fetch or _fetch)(f"getLeagueSeasons?leagueId={LEAGUE_ID}")
    except Exception:
        return None
    seasons = [s for s in (data.get("seasons") if isinstance(data, dict) else None) or []
               if isinstance(s, dict) and s.get("leagueId") and isinstance(s.get("year"), int)]
    mine = [s["year"] for s in seasons if s["leagueId"] == LEAGUE_ID]
    if not mine:
        return None
    new = max(seasons, key=lambda s: s["year"])
    return {"year": new["year"], "leagueId": new["leagueId"]} if new["year"] > mine[0] else None


def hold_season(prev, snap, year=None):
    """Summer: Fantrax has renewed the league and `fantraxLeagueId` points at the new one, while `season` is still last
    season's (the auction is set up from that season's books). Rosters, contracts and picks come from the new league. The
    calendar, the standings and that season's team caps stay as they were, or HQ would jump to a season without games
    and read every cap that went back to normal as a trade. The new league's team caps go under snap["ahead"]: cap
    space traded there is next season's. Returns the snapshot (changed in place)."""
    year = year or int(str(_CFG.get("season") or "0")[:4])
    got = (snap.get("league") or {}).get("season")
    if not prev or not year or not isinstance(got, int) or got <= year:
        return snap
    codes = lambda s: {t.get("code") for t in s["teams"].values()}
    if codes(snap) != codes(prev):   # no short names there yet (no schedule): every player would look traded
        raise FantraxRefused(f"the {got} league's teams don't have this league's short names yet")
    snap["ahead"] = {"year": got, "id": snap["league"].get("id"), "caps": snap["caps"]}
    for k in ("league", "periods", "period", "current", "standings", "caps"):
        snap[k] = prev.get(k)
    return snap


def sync(offline=False, log=print):
    """Return the league snapshot (live if reachable, else the committed one) and the moves log."""
    prev = _load(SNAP, None)
    moves = _load(MOVES, [])
    if offline or API.OFFLINE:
        if prev:
            log(f"Fantrax: offline, using snapshot from {prev['fetched']}")
        return prev, moves
    src = "League server" if LEAGUE_SERVER else "Fantrax"
    try:
        snap = fetch_league_server() if LEAGUE_SERVER else fetch_snapshot()
        # an answer without a whole league in it is an outage, not 600 drops (Dec 16, 2026: the key error became an
        # empty league, every rostered player was logged as dropped and the site showed no rosters for two days)
        if len(snap["rosters"]) < MIN_ROSTERED or not snap["teams"]:
            raise FantraxRefused(f"the feed holds {len(snap['rosters'])} rostered players and {len(snap['teams'])} teams, not a whole league")
        if not LEAGUE_SERVER:
            snap = hold_season(prev, snap)
    except Exception as e:  # Fantrax (or the league server) down, refused (no key), the league went private: keep the last good snapshot
        log(f"  ! {src} sync failed ({e}); using snapshot from {prev['fetched'] if prev else 'never'}")
        return prev, moves
    if prev:
        new = diff_moves(prev, snap, snap["fetched"][:10])
        # each change happened some time after the last good snapshot and by this one: keep both times, so a moment
        # that matters (the trade deadline, for the hometown discount) is checked against the real window, which after
        # nights with no snapshot (no key, an outage) can be days long, instead of the day the change was seen
        for e in new:
            e["prev"], e["seen"] = prev["fetched"], snap["fetched"]
        # carry names for players who left the league so the log can still show them
        for e in new:
            if e["type"] not in ("pick", "cap") and e["id"] not in snap["names"] and e["id"] in prev.get("names", {}):
                e["n"] = prev["names"][e["id"]]["n"]
        if new:
            log(f"{src}: {len(new)} roster changes since {prev['fetched']}")
            moves.extend(new)
    new_id = None if LEAGUE_SERVER else newer_season()  # a league on the server has no Fantrax seasons
    if new_id:  # shown on Data & Updates: the commissioner moves the site to it in config/league.json
        snap["newer"] = new_id
        log(f"  ! Fantrax lists a newer season of this league: {new_id['year']}, league id {new_id['leagueId']} (config/league.json has {LEAGUE_ID})")
    os.makedirs(DIR, exist_ok=True)
    with open(SNAP, "w", encoding="utf-8") as f:
        json.dump(snap, f, indent=0, sort_keys=True)
    with open(MOVES, "w", encoding="utf-8") as f:
        json.dump(moves, f, indent=0)
    weeks = _load(WEEKS, {})
    if archive_week(snap, weeks):
        with open(WEEKS, "w", encoding="utf-8") as f:
            json.dump(weeks, f, indent=0, sort_keys=True)
    slots = _load(SLOTS, {})
    if note_slots(snap, slots):
        with open(SLOTS, "w", encoding="utf-8") as f:
            json.dump(slots, f, indent=0, sort_keys=True)
    if not LEAGUE_SERVER and not snap.get("ahead"):  # Fantrax's matchup scores (a league on the server has its own weekly results)
        fill_weeks(snap, weeks, log=log)
    log(f"{src}: synced {len(snap['rosters'])} rostered players, {len(snap['picks'])} future picks, "
        f"{len(snap['standings'])} teams in standings")
    return snap, moves
