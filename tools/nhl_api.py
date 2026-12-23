"""Small cached client for the public NHL APIs used by build_data.py.

Every response is cached as JSON under tools/cache/ so rebuilds are fast and work offline.
Delete a cache file (or run build_data.py --refresh) to fetch it again.
"""
import json
import os
import re
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
UA = "Mozilla/5.0 (DynastyPuckHQ data build; github.com/gavinpastreich/dynasty-puck)"
OFFLINE = os.environ.get("DP_OFFLINE") == "1"
with open(os.path.join(os.path.dirname(HERE), "config", "league.json"), encoding="utf-8") as _f:
    _y0 = int(str(json.load(_f).get("season", "2026-27"))[:4])
SEASON = _y0 * 10000 + _y0 + 1   # the season the site is on, as the NHL writes it (20262027): `season` in config/league.json
REFRESH = set()  # cache-key prefixes to force-refresh


def redact(url):
    """The address with any key parameter's value blanked (apiKey=...), for printing: a Fantrax request carries its API key."""
    return re.sub(r"(?i)([?&][a-z_-]*key=)[^&#]*", r"\1***", str(url))


def _path(key):
    safe = re.sub(r"[^A-Za-z0-9_.-]+", "_", key)
    return os.path.join(CACHE, safe + ".json")


def get(url, key, max_age_days=None, retries=3):
    """Return parsed JSON for url, using tools/cache/<key>.json when present."""
    p = _path(key)
    fresh = os.path.exists(p)
    if fresh and max_age_days is not None:
        fresh = (time.time() - os.path.getmtime(p)) < max_age_days * 86400
    if fresh and any(key.startswith(r) for r in REFRESH):
        fresh = False
    if fresh or (OFFLINE and os.path.exists(p)):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    if OFFLINE:
        return None
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                data = json.loads(r.read().decode("utf-8"))
            os.makedirs(CACHE, exist_ok=True)
            with open(p, "w", encoding="utf-8") as f:
                json.dump(data, f, separators=(",", ":"))
            return data
        except Exception as e:  # network error, 404, bad JSON
            last = e
            if "404" in str(e):
                break
            time.sleep(1.5 * (i + 1))
    if os.path.exists(p):  # stale cache beats nothing
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    print(f"  ! fetch failed {redact(url)}: {last}")
    return None


def get_many(jobs, workers=8):
    """jobs: list of (url, key[, max_age_days]). Returns list of results in order."""
    def one(j):
        return get(*j)
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(one, jobs))


STATS = "https://api.nhle.com/stats/rest/en"
WEB = "https://api-web.nhle.com/v1"


PAGE = 100  # the stats API returns at most 100 rows per request (since 2026-11-19 it ignores limit=-1)
_SORT = urllib.parse.quote(json.dumps([{"property": "playerId", "direction": "ASC"}], separators=(",", ":")))


class IncompleteReport(RuntimeError):
    pass


def _fetch(url, retries=3):
    last = None
    for i in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=40) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:  # network error, 404, bad JSON
            last = e
            if "404" in str(e):
                break
            time.sleep(1.5 * (i + 1))
    raise IncompleteReport(f"fetch failed {url}: {last}")


def get_paged(url, key, max_age_days=None, sort=None, uniq=("playerId", "seasonId")):
    """A stats API report, every row: pages of 100 sorted by playerId (stable), combined and cached under key like
    get(). If the pages don't add up to the report's 'total', the last complete cached copy is used, else it raises
    IncompleteReport so a build fails (and the site keeps its last good data) instead of publishing a partial report.
    Team reports pass their own stable sort (list of properties) and the fields that make a row unique."""
    p = _path(key)
    fresh = os.path.exists(p)
    if fresh and max_age_days is not None:
        fresh = (time.time() - os.path.getmtime(p)) < max_age_days * 86400
    if fresh and any(key.startswith(r) for r in REFRESH):
        fresh = False
    if fresh or (OFFLINE and os.path.exists(p)):
        with open(p, encoding="utf-8") as f:
            return json.load(f)
    if OFFLINE:
        return None
    sep = "&" if "?" in url else "?"
    srt = _SORT if not sort else urllib.parse.quote(json.dumps([{"property": k, "direction": "ASC"} for k in sort], separators=(",", ":")))
    page = lambda start: _fetch(f"{url}{sep}sort={srt}&start={start}&limit={PAGE}")
    try:
        first = page(0)
        total = int(first.get("total") or 0)
        rows = list(first.get("data", []))
        starts = list(range(PAGE, total, PAGE))
        with ThreadPoolExecutor(max_workers=4) as ex:
            for d in ex.map(page, starts):
                rows.extend(d.get("data", []))
        seen, kept = set(), []
        for r in rows:  # a row can repeat across pages if the report changes mid-fetch
            k = tuple(r.get(f) for f in uniq)
            if k not in seen:
                seen.add(k)
                kept.append(r)
        if total and len(kept) < total:
            raise IncompleteReport(f"{key}: {len(kept)} of {total} rows")
        data = {"data": kept, "total": total}
        os.makedirs(CACHE, exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            json.dump(data, f, separators=(",", ":"))
        return data
    except IncompleteReport as e:
        if os.path.exists(p):  # an older complete copy beats a partial one
            print(f"  ! {e}; using the cached copy")
            with open(p, encoding="utf-8") as f:
                return json.load(f)
        raise


# Since 2026-12-17 the stats API only answers queries shaped the way nhl.com/stats sends them ("Unsupported request
# (SEASON|GAME_DATE|CANONICAL_ORDER|PARAM|PAGINATION|SORT)" otherwise): isAggregate and isGame both given, a JSON sort,
# limit 100 at most, and the filter in nhl.com's order: "gameTypeId=2 and seasonId<=S and seasonId>=S" for a season,
# 'gameDate<="END 23:59:59" and gameDate>="START" and gameTypeId=2' for dates. Every query goes through these two.
def season_exp(season, game_type=2):
    return urllib.parse.quote(f"gameTypeId={game_type} and seasonId<={season} and seasonId>={season}")


def date_exp(start, end, game_type=2):
    return urllib.parse.quote(f'gameDate<="{end} 23:59:59" and gameDate>="{start}" and gameTypeId={game_type}')


def stats_report(kind, report, season, game_type=2):
    """Bulk season report, e.g. kind='skater', report='realtime', season=20252026 (every row, paged)."""
    url = f"{STATS}/{kind}/{report}?isAggregate=false&isGame=false&cayenneExp={season_exp(season, game_type)}"
    d = get_paged(url, f"stats_{kind}_{report}_{season}_{game_type}", max_age_days=None if season < SEASON else 1)
    rows = (d or {}).get("data", [])
    if not rows and season < SEASON and not OFFLINE:   # an answer with nothing in it: a finished season always has players
        if os.path.exists(_path(f"stats_{kind}_{report}_{season}_{game_type}")):   # (or the next try reads it from the file)
            os.remove(_path(f"stats_{kind}_{report}_{season}_{game_type}"))
        raise IncompleteReport(f"stats_{kind}_{report}_{season}: the NHL sent an empty report")
    return rows


def range_report(kind, report, start, end, game_type=2, max_age_days=0.02):
    """Per-player totals over a date range (aggregated over games), e.g. one fantasy week so far (every row, paged)."""
    url = f"{STATS}/{kind}/{report}?isAggregate=true&isGame=true&cayenneExp={date_exp(start, end, game_type)}"
    d = get_paged(url, f"range_{kind}_{report}_{start}_{end}", max_age_days=max_age_days)
    return (d or {}).get("data", [])


def team_games(season, report, game_type=2):
    """Per-game team rows for a season (one row per team per game), e.g. report='realtime' (hits, blocks, takeaways,
    shots, opponent, home/road) or 'summary' (goals for/against). Past seasons are cached for good."""
    url = f"{STATS}/team/{report}?isAggregate=false&isGame=true&cayenneExp={season_exp(season, game_type)}"
    d = get_paged(url, f"teamgames_{report}_{season}_{game_type}", max_age_days=None if season < SEASON else 0.25,
                  sort=("gameId", "teamId"), uniq=("gameId", "teamId"))
    return (d or {}).get("data", [])


def team_season(season, report, key, max_age_days=None, game_type=2):
    """One row per NHL team for a season (team summary/realtime), in the shape the stats API accepts."""
    url = f"{STATS}/team/{report}?isAggregate=false&isGame=false&cayenneExp={season_exp(season, game_type)}"
    return get_paged(url, key, max_age_days=max_age_days, sort=("teamId",), uniq=("teamId",))


def landing(pid, max_age_days=7):
    return get(f"{WEB}/player/{pid}/landing", f"landing_{pid}", max_age_days)


def search_player(name):
    q = urllib.parse.quote(name)
    url = f"https://search.d3.nhle.com/api/v1/search/player?culture=en-us&limit=20&q={q}"
    return get(url, "search_" + name.lower(), max_age_days=30) or []


def club_schedule(team, season=str(SEASON)):
    return get(f"{WEB}/club-schedule-season/{team}/{season}", f"sched_{team}_{season}", max_age_days=3)


def draft_picks(year):
    return get(f"{WEB}/draft/picks/{year}/all", f"draft_{year}", max_age_days=None if year < SEASON // 10000 else 14)


def roster(team, season=str(SEASON)):
    return get(f"{WEB}/roster/{team}/{season}", f"roster_{team}_{season}", max_age_days=3)


def prospects(team):
    return get(f"{WEB}/prospects/{team}", f"prospects_{team}", max_age_days=7)


NHL_TEAMS = ["ANA", "BOS", "BUF", "CAR", "CBJ", "CGY", "CHI", "COL", "DAL", "DET", "EDM", "FLA", "LAK",
             "MIN", "MTL", "NJD", "NSH", "NYI", "NYR", "OTT", "PHI", "PIT", "SEA", "SJS", "STL", "TBL",
             "TOR", "UTA", "VAN", "VGK", "WPG", "WSH"]
